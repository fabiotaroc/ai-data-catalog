import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { Client } from 'pg';
import { decryptPassword } from '@/lib/encryption';
import { supabaseAdmin } from '@/lib/supabase';

// Ensure user exists in database
async function ensureUser(clerkUserId: string) {
  const { data: existingUser } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('clerk_id', clerkUserId)
    .single();

  if (existingUser) {
    return existingUser;
  }

  throw new Error('User not found');
}

// Get list of tables used in dbt models and sources
async function getRelevantTables(userId: string): Promise<Set<string>> {
  const relevantTables = new Set<string>();

  try {
    // Get tables from dbt sources
    const { data: sources } = await supabaseAdmin
      .from('dbt_sources')
      .select('schema_name, tables')
      .eq('user_id', userId);

    sources?.forEach(source => {
      const tables = source.tables as any[];
      tables?.forEach(table => {
        relevantTables.add(`${source.schema_name}.${table.name}`);
      });
    });

    // Get dbt models and their references
    const { data: models } = await supabaseAdmin
      .from('dbt_models')
      .select('name, dependencies, raw_sql')
      .eq('user_id', userId);

    models?.forEach(model => {
      // **FIX: Add the model name itself as a relevant table (dbt creates output tables with model names)**
      // Try multiple schema combinations since we don't know exactly where the model output table is
      relevantTables.add(`public.${model.name}`);
      relevantTables.add(`${model.name}`); // For schema-less lookup
      
      // Add dependencies (ref() calls)
      const dependencies = model.dependencies as string[];
      dependencies?.forEach(dep => {
        relevantTables.add(`public.${dep}`); // Assume public schema for models
        relevantTables.add(`${dep}`); // Also add without schema for broader matching
      });

      // Parse raw SQL for direct table references
      if (model.raw_sql) {
        const sqlMatches = model.raw_sql.matchAll(/(?:FROM|JOIN)\s+([a-zA-Z_][a-zA-Z0-9_]*\.)?([a-zA-Z_][a-zA-Z0-9_]*)/gi);
        for (const match of sqlMatches) {
          const schema = match[1]?.replace('.', '') || 'public';
          const table = match[2];
          relevantTables.add(`${schema}.${table}`);
        }
      }
    });

    console.log('Relevant tables found:', Array.from(relevantTables));
    return relevantTables;
  } catch (error) {
    console.error('Error getting relevant tables:', error);
    return relevantTables;
  }
}

// Query information_schema.columns for metadata
const INFORMATION_SCHEMA_QUERY = `
  SELECT 
    t.table_name,
    t.table_schema,
    t.table_type,
    c.column_name,
    c.ordinal_position,
    c.data_type,
    c.character_maximum_length,
    c.numeric_precision,
    c.numeric_scale,
    c.is_nullable,
    c.column_default,
    pd.description as column_description
  FROM information_schema.tables t
  LEFT JOIN information_schema.columns c ON t.table_name = c.table_name AND t.table_schema = c.table_schema
  LEFT JOIN pg_catalog.pg_description pd ON pd.objoid = (
    SELECT oid FROM pg_catalog.pg_class WHERE relname = c.table_name AND relnamespace = (
      SELECT oid FROM pg_catalog.pg_namespace WHERE nspname = c.table_schema
    )
  ) AND pd.objsubid = c.ordinal_position
  WHERE t.table_schema NOT IN ('information_schema', 'pg_catalog', 'pg_toast')
    AND t.table_type IN ('BASE TABLE', 'VIEW', 'MATERIALIZED VIEW')
  ORDER BY t.table_schema, t.table_name, c.ordinal_position;
`;

// POST - Sync metadata from user's database
export async function POST(request: NextRequest) {
  try {
    const { userId: clerkUserId } = await auth();
    
    if (!clerkUserId) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { connectionId } = body;

    if (!connectionId) {
      return NextResponse.json(
        { error: 'Connection ID is required' },
        { status: 400 }
      );
    }

    // Ensure user exists
    const user = await ensureUser(clerkUserId);

    // Get connection details
    const { data: connection, error: connectionError } = await supabaseAdmin
      .from('database_connections')
      .select('*')
      .eq('id', connectionId)
      .eq('user_id', user.id)
      .single();

    if (connectionError || !connection) {
      return NextResponse.json(
        { error: 'Connection not found' },
        { status: 404 }
      );
    }

    // Get list of relevant tables from dbt models/sources
    const relevantTables = await getRelevantTables(user.id);

    // Connect to user's database
    const client = new Client({
      host: connection.host,
      port: connection.port,
      database: connection.database,
      user: connection.username,
      password: decryptPassword(connection.encrypted_password),
      ssl: connection.ssl_mode !== 'disable'
    });

    let tablesProcessed = 0;
    let columnsProcessed = 0;

    try {
      await client.connect();
      
      // Query metadata from information_schema
      const result = await client.query(INFORMATION_SCHEMA_QUERY);
      
      await client.end();

      // Group results by table
      const tableMap = new Map();
      result.rows.forEach(row => {
        const tableKey = `${row.table_schema}.${row.table_name}`;
        
        if (!tableMap.has(tableKey)) {
          tableMap.set(tableKey, {
            table_name: row.table_name,
            schema_name: row.table_schema,
            table_type: row.table_type.toLowerCase().replace(' ', '_'),
            columns: []
          });
        }
        
        if (row.column_name) {
          tableMap.get(tableKey).columns.push({
            column_name: row.column_name,
            ordinal_position: row.ordinal_position,
            data_type: row.data_type,
            character_maximum_length: row.character_maximum_length,
            numeric_precision: row.numeric_precision,
            numeric_scale: row.numeric_scale,
            is_nullable: row.is_nullable === 'YES',
            column_default: row.column_default,
            description: row.column_description
          });
        }
      });

      // Clear existing metadata for this connection
      await Promise.all([
        supabaseAdmin
          .from('column_metadata')
          .delete()
          .eq('database_connection_id', connectionId),
        supabaseAdmin
          .from('table_metadata')
          .delete()
          .eq('database_connection_id', connectionId)
      ]);

      // Process tables and their columns
      for (const [tableKey, tableData] of tableMap) {
        // Improved relevance checking - check both full name and table name only
        const isRelevant = relevantTables.has(tableKey) || 
                          relevantTables.has(tableData.table_name) || 
                          relevantTables.size === 0; // If no relevant tables found, sync all
        
        // Check if this table is a dbt model output by checking if table name matches any model name
        const isDbtModelTable = relevantTables.has(tableData.table_name) || 
                               relevantTables.has(`public.${tableData.table_name}`);
        
        // Debug logging
        console.log(`Processing table: ${tableKey} (${tableData.table_name})`);
        console.log(`  - isRelevant: ${isRelevant}`);
        console.log(`  - isDbtModelTable: ${isDbtModelTable}`);
        console.log(`  - relevantTables contains tableKey: ${relevantTables.has(tableKey)}`);
        console.log(`  - relevantTables contains table_name: ${relevantTables.has(tableData.table_name)}`);
        
        // Insert table metadata
        const { data: tableMetadata, error: tableError } = await supabaseAdmin
          .from('table_metadata')
          .insert({
            database_connection_id: connectionId,
            table_name: tableData.table_name,
            schema_name: tableData.schema_name,
            table_type: tableData.table_type,
            is_used_in_dbt: isRelevant,
            is_source_table: relevantTables.has(tableKey)
          })
          .select('id')
          .single();

        if (tableError) {
          console.error('Error inserting table metadata:', tableError);
          continue;
        }

        tablesProcessed++;

        // Insert column metadata only for relevant tables or if filtering is disabled
        if (isRelevant && tableData.columns.length > 0) {
          console.log(`  - Syncing ${tableData.columns.length} columns for ${tableData.table_name}`);
          const columnInserts = tableData.columns.map((col: any) => ({
            database_connection_id: connectionId,
            table_metadata_id: tableMetadata.id,
            column_name: col.column_name,
            ordinal_position: col.ordinal_position,
            data_type: col.data_type,
            character_maximum_length: col.character_maximum_length,
            numeric_precision: col.numeric_precision,
            numeric_scale: col.numeric_scale,
            is_nullable: col.is_nullable,
            column_default: col.column_default,
            description: col.description
          }));

          const { error: columnsError } = await supabaseAdmin
            .from('column_metadata')
            .insert(columnInserts);

          if (columnsError) {
            console.error('Error inserting column metadata:', columnsError);
          } else {
            columnsProcessed += columnInserts.length;
          }
        } else if (!isRelevant) {
          console.log(`  - Skipping columns for ${tableData.table_name} (not relevant)`);
        } else if (tableData.columns.length === 0) {
          console.log(`  - No columns found for ${tableData.table_name}`);
        }
      }

      // Update connection's last_sync timestamp
      await supabaseAdmin
        .from('database_connections')
        .update({ last_sync: new Date().toISOString() })
        .eq('id', connectionId);

      return NextResponse.json({
        success: true,
        message: 'Metadata sync completed successfully',
        stats: {
          tablesProcessed,
          columnsProcessed,
          relevantTablesFound: relevantTables.size
        }
      });

    } catch (dbError: any) {
      await client.end().catch(() => {});
      
      return NextResponse.json({
        success: false,
        error: 'Database query failed',
        details: dbError.message
      }, { status: 500 });
    }

  } catch (error: any) {
    console.error('Error in POST /api/database-connections/sync:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    );
  }
} 