import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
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

// GET - Fetch column metadata for user's synced tables
export async function GET(_request: NextRequest) {
  try {
    const { userId: clerkUserId } = await auth();
    
    if (!clerkUserId) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    // Ensure user exists
    const user = await ensureUser(clerkUserId);

    // Fetch table metadata with their columns
    const { data: tableMetadata, error: tableError } = await supabaseAdmin
      .from('table_metadata')
      .select(`
        id,
        table_name,
        schema_name,
        table_type,
        row_count,
        size_bytes,
        description,
        is_used_in_dbt,
        is_source_table,
        database_connections!inner(
          id,
          name,
          host,
          database
        ),
        column_metadata(
          id,
          column_name,
          ordinal_position,
          data_type,
          character_maximum_length,
          numeric_precision,
          numeric_scale,
          is_nullable,
          column_default,
          description,
          distinct_count,
          null_count
        )
      `)
      .eq('database_connections.user_id', user.id)
      .order('schema_name')
      .order('table_name');

    if (tableError) {
      console.error('Error fetching table metadata:', tableError);
      return NextResponse.json(
        { error: 'Failed to fetch table metadata' },
        { status: 500 }
      );
    }

    // Transform data into a more usable format
    const enhancedTables = (tableMetadata || []).map((table: any) => ({
      id: table.id,
      name: table.table_name,
      schema: table.schema_name,
      tableType: table.table_type,
      rowCount: table.row_count ? Number(table.row_count) : null,
      sizeBytes: table.size_bytes ? Number(table.size_bytes) : null,
      description: table.description,
      isUsedInDbt: table.is_used_in_dbt,
      isSourceTable: table.is_source_table,
      database: {
        id: table.database_connections.id,
        name: table.database_connections.name,
        host: table.database_connections.host,
        database: table.database_connections.database
      },
      columns: (table.column_metadata || [])
        .sort((a: any, b: any) => a.ordinal_position - b.ordinal_position)
        .map((col: any) => ({
          id: col.id,
          name: col.column_name,
          ordinalPosition: col.ordinal_position,
          dataType: col.data_type,
          characterMaxLength: col.character_maximum_length,
          numericPrecision: col.numeric_precision,
          numericScale: col.numeric_scale,
          isNullable: col.is_nullable,
          columnDefault: col.column_default,
          description: col.description,
          distinctCount: col.distinct_count ? Number(col.distinct_count) : null,
          nullCount: col.null_count ? Number(col.null_count) : null
        }))
    }));

    // Separate tables by category
    const dbtTables = enhancedTables.filter(table => table.isUsedInDbt);
    const sourceTables = enhancedTables.filter(table => table.isSourceTable);
    const allTables = enhancedTables;

    return NextResponse.json({
      success: true,
      tables: {
        all: allTables,
        dbtTables,
        sourceTables
      },
      stats: {
        totalTables: allTables.length,
        dbtTables: dbtTables.length,
        sourceTables: sourceTables.length,
        totalColumns: allTables.reduce((sum, table) => sum + table.columns.length, 0)
      }
    });

  } catch (error: any) {
    console.error('Error in GET /api/column-metadata:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    );
  }
} 