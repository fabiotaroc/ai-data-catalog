import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { supabaseAdmin } from '@/lib/supabase';
import { ensureUserExists } from '@/lib/user-utils';

interface ColumnLineageNode {
  id: string;
  name: string;
  type: 'source' | 'transformation' | 'destination' | 'dbt_model';
  database: string;
  schema: string;
  table: string;
  column?: string;
  dataType?: string;
  isResolved: boolean;
}

export async function POST(request: NextRequest) {
  try {
    const { userId: clerkUserId } = await auth();
    
    if (!clerkUserId) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const { database, tableName, columnName } = await request.json();
    
    if (!database || !tableName || !columnName) {
      return NextResponse.json(
        { error: 'Missing required parameters: database, tableName, columnName' },
        { status: 400 }
      );
    }

    // Ensure user exists in database
    const userId = await ensureUserExists(clerkUserId);
    
    if (!userId) {
      return NextResponse.json(
        { error: 'Failed to get user' },
        { status: 500 }
      );
    }

    const lineageNodes: ColumnLineageNode[] = [];

    // 1. Check if this is a dbt model
    if (database === 'dbt') {
      const dbtLineage = await analyzeDbtModelColumnLineage(userId, tableName, columnName);
      lineageNodes.push(...dbtLineage);
    }

    // 2. Check for actual database table metadata
    const dbLineage = await analyzeDatabaseColumnLineage(userId, database, tableName, columnName);
    lineageNodes.push(...dbLineage);

    // 3. Look for column usage in dbt models SQL
    const sqlLineage = await analyzeColumnUsageInDbtSQL(userId, database, tableName, columnName);
    lineageNodes.push(...sqlLineage);

    // Remove duplicates and sort by type (source -> transformation -> destination)
    const uniqueNodes = lineageNodes.filter((node, index, self) => 
      index === self.findIndex(n => n.id === node.id)
    );

    const sortedNodes = uniqueNodes.sort((a, b) => {
      const typeOrder = { source: 0, transformation: 1, dbt_model: 2, destination: 3 };
      return typeOrder[a.type] - typeOrder[b.type];
    });

    return NextResponse.json({
      success: true,
      lineageNodes: sortedNodes,
      metadata: {
        totalNodes: sortedNodes.length,
        resolvedNodes: sortedNodes.filter(n => n.isResolved).length,
        analysisTimestamp: new Date().toISOString(),
      }
    });

  } catch (error: any) {
    console.error('Column lineage analysis error:', error);
    return NextResponse.json(
      { error: 'Failed to analyze column lineage', details: error.message },
      { status: 500 }
    );
  }
}

async function analyzeDbtModelColumnLineage(userId: string, modelName: string, columnName: string): Promise<ColumnLineageNode[]> {
  const nodes: ColumnLineageNode[] = [];

  try {
    // Get the dbt model details
    const { data: model, error } = await supabaseAdmin
      .from('dbt_models')
      .select(`
        *,
        table_metadata!inner(
          table_name,
          schema_name,
          database_connections!inner(
            database,
            name
          )
        )
      `)
      .eq('user_id', userId)
      .eq('name', modelName)
      .single();

    if (error || !model) {
      return nodes;
    }

    // Check if column exists in model definition
    const modelColumns = model.columns || [];
    const columnExists = modelColumns.some((col: any) => col.name === columnName);

    if (!columnExists) {
      return nodes;
    }

    // Analyze dependencies for this model
    const dependencies = model.dependencies || [];
    
    for (let i = 0; i < dependencies.length; i++) {
      const dep = dependencies[i];
      
      if (dep.includes('.')) {
        // Source table reference
        const [schema, table] = dep.split('.');
        nodes.push({
          id: `src_${model.id}_${i}`,
          name: table,
          type: 'source',
          database: schema,
          schema: schema,
          table: table,
          column: columnName,
          isResolved: true,
        });
      } else {
        // dbt model reference
        nodes.push({
          id: `dbt_${model.id}_${i}`,
          name: dep,
          type: 'dbt_model',
          database: 'dbt',
          schema: 'analytics',
          table: dep,
          column: columnName,
          isResolved: true,
        });
      }
    }

    // Add current model as destination
    nodes.push({
      id: `dest_${model.id}`,
      name: modelName,
      type: 'destination',
      database: model.table_metadata?.database_connections?.database || 'dbt',
      schema: model.table_metadata?.schema_name || 'analytics',
      table: model.table_metadata?.table_name || modelName,
      column: columnName,
      isResolved: true,
    });

  } catch (error) {
    console.error('Error analyzing dbt model lineage:', error);
  }

  return nodes;
}

async function analyzeDatabaseColumnLineage(userId: string, database: string, tableName: string, columnName: string): Promise<ColumnLineageNode[]> {
  const nodes: ColumnLineageNode[] = [];

  try {
    // Find the actual database table
    const { data: tableMetadata, error } = await supabaseAdmin
      .from('table_metadata')
      .select(`
        *,
        database_connections!inner(
          name,
          database
        ),
        column_metadata!inner(
          column_name,
          data_type,
          is_nullable
        )
      `)
      .eq('database_connections.user_id', userId)
      .ilike('database_connections.name', database)
      .eq('table_name', tableName)
      .eq('column_metadata.column_name', columnName)
      .single();

    if (error || !tableMetadata) {
      return nodes;
    }

    const columnMeta = tableMetadata.column_metadata[0];

    // Add current table as a node
    nodes.push({
      id: `db_${tableMetadata.id}`,
      name: tableName,
      type: 'destination',
      database: tableMetadata.database_connections.database,
      schema: tableMetadata.schema_name,
      table: tableMetadata.table_name,
      column: columnName,
      dataType: columnMeta.data_type,
      isResolved: true,
    });

  } catch (error) {
    console.error('Error analyzing database column lineage:', error);
  }

  return nodes;
}

async function analyzeColumnUsageInDbtSQL(userId: string, database: string, tableName: string, columnName: string): Promise<ColumnLineageNode[]> {
  const nodes: ColumnLineageNode[] = [];

  try {
    // Search for column usage in dbt model SQL
    const { data: models, error } = await supabaseAdmin
      .from('dbt_models')
      .select('*')
      .eq('user_id', userId)
      .ilike('raw_sql', `%${columnName}%`);

    if (error || !models) {
      return nodes;
    }

    models.forEach((model, index) => {
      // Check if the SQL contains references to our column
      const sql = model.raw_sql?.toLowerCase() || '';
      const columnRef = columnName.toLowerCase();
      
      if (sql.includes(columnRef)) {
        // Try to determine if this is a transformation
        const isTransformation = sql.includes('case ') || 
                               sql.includes('coalesce(') || 
                               sql.includes('concat(') ||
                               sql.includes('cast(') ||
                               sql.includes('::');

        nodes.push({
          id: `sql_usage_${model.id}_${index}`,
          name: model.name,
          type: isTransformation ? 'transformation' : 'dbt_model',
          database: 'dbt',
          schema: model.target_schema || 'analytics',
          table: model.name,
          column: columnName,
          isResolved: true,
        });
      }
    });

  } catch (error) {
    console.error('Error analyzing SQL column usage:', error);
  }

  return nodes;
}
