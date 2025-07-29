import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { supabaseAdmin } from '@/lib/supabase';

// Ensure user exists and get their ID
async function ensureUser(clerkUserId: string) {
  const { data: existingUser, error: selectError } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('clerk_id', clerkUserId)
    .single();

  if (selectError && selectError.code !== 'PGRST116') {
    throw new Error(`Failed to check user: ${selectError.message}`);
  }

  if (existingUser) {
    return existingUser;
  }

  throw new Error('User not found');
}

// GET - Fetch unified models (dbt models joined with table metadata)
export async function GET(_request: NextRequest) {
  try {
    const { userId: clerkUserId } = await auth();
    
    if (!clerkUserId) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const user = await ensureUser(clerkUserId);

    // Fetch unified models using JOIN between dbt_models and table_metadata
    const { data: unifiedModels, error: unifiedError } = await supabaseAdmin
      .from('dbt_models')
      .select(`
        id,
        model_id,
        name,
        file_name,
        description,
        path,
        sha,
        materializations,
        tags,
        dependencies,
        columns,
        raw_sql,
        repository,
        branch,
        target_schema,
        target_database,
        table_metadata:table_metadata_id(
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
        )
      `)
      .eq('user_id', user.id)
      .order('name');

    if (unifiedError) {
      console.error('Error fetching unified models:', unifiedError);
      return NextResponse.json(
        { error: 'Failed to fetch unified models' },
        { status: 500 }
      );
    }

    // Get all table IDs that are linked to dbt models
    const { data: linkedTableIds } = await supabaseAdmin
      .from('dbt_models')
      .select('table_metadata_id')
      .eq('user_id', user.id)
      .not('table_metadata_id', 'is', null);

    const linkedIds = (linkedTableIds || []).map(row => row.table_metadata_id);

    // Fetch database-only tables (tables without corresponding dbt models)
    let databaseQuery = supabaseAdmin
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

    // Only filter out linked tables if there are any
    if (linkedIds.length > 0) {
      databaseQuery = databaseQuery.not('id', 'in', `(${linkedIds.join(',')})`);
    }

    const { data: databaseOnlyTables, error: databaseError } = await databaseQuery;

    if (databaseError) {
      console.error('Error fetching database-only tables:', databaseError);
      return NextResponse.json(
        { error: 'Failed to fetch database tables' },
        { status: 500 }
      );
    }

    // Transform unified models to frontend format
    const formattedUnifiedModels = (unifiedModels || []).map((model: any) => {
      const hasTableMetadata = !!model.table_metadata;
      
      return {
        id: model.model_id,
        name: model.name,
        description: model.description || (hasTableMetadata ? model.table_metadata.description : null),
        source: hasTableMetadata ? 'unified' : 'dbt_only',
        // dbt information
        dbtInfo: {
          repository: model.repository,
          path: model.path,
          branch: model.branch,
          sha: model.sha,
          materializations: model.materializations || 'table',
          tags: model.tags || [],
          dependencies: model.dependencies || [],
          rawSql: model.raw_sql,
          githubUrl: `https://github.com/${model.repository}/blob/${model.branch}/${model.path}`,
          columns: model.columns || [],
        },
        // database information (if available)
        databaseInfo: hasTableMetadata ? {
          schema: model.table_metadata.schema_name,
          tableType: model.table_metadata.table_type,
          rowCount: model.table_metadata.row_count ? Number(model.table_metadata.row_count) : null,
          sizeBytes: model.table_metadata.size_bytes ? Number(model.table_metadata.size_bytes) : null,
          isUsedInDbt: model.table_metadata.is_used_in_dbt,
          isSourceTable: model.table_metadata.is_source_table,
          database: {
            id: model.table_metadata.database_connections.id,
            name: model.table_metadata.database_connections.name,
            host: model.table_metadata.database_connections.host,
            database: model.table_metadata.database_connections.database,
          },
          columns: (model.table_metadata.column_metadata || [])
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
              nullCount: col.null_count ? Number(col.null_count) : null,
            })),
        } : undefined,
      };
    });

    // Transform database-only tables to frontend format
    const formattedDatabaseOnlyModels = (databaseOnlyTables || []).map((table: any) => ({
      id: table.id,
      name: table.table_name,
      description: table.description,
      source: 'database_only',
      databaseInfo: {
        schema: table.schema_name,
        tableType: table.table_type,
        rowCount: table.row_count ? Number(table.row_count) : null,
        sizeBytes: table.size_bytes ? Number(table.size_bytes) : null,
        isUsedInDbt: table.is_used_in_dbt,
        isSourceTable: table.is_source_table,
        database: {
          id: table.database_connections.id,
          name: table.database_connections.name,
          host: table.database_connections.host,
          database: table.database_connections.database,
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
            nullCount: col.null_count ? Number(col.null_count) : null,
          })),
      },
    }));

    // Combine all models
    const allModels = [...formattedUnifiedModels, ...formattedDatabaseOnlyModels];

    // Calculate statistics
    const stats = {
      total: allModels.length,
      unified: formattedUnifiedModels.filter(m => m.source === 'unified').length,
      dbtOnly: formattedUnifiedModels.filter(m => m.source === 'dbt_only').length,
      databaseOnly: formattedDatabaseOnlyModels.length,
    };

    return NextResponse.json({
      success: true,
      models: allModels,
      stats,
      lastUpdated: new Date().toISOString(),
    });

  } catch (error: any) {
    console.error('Error in GET /api/unified-models:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    );
  }
} 