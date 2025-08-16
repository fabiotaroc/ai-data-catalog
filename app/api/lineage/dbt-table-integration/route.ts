import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { supabaseAdmin } from '@/lib/supabase';
import { ensureUserExists } from '@/lib/user-utils';

interface DbtTableMapping {
  dbtModel: {
    id: string;
    name: string;
    description: string;
    materializations: string;
    targetSchema: string;
    targetDatabase: string;
    repository: string;
    path: string;
    dependencies: string[];
  };
  linkedTable?: {
    id: string;
    tableName: string;
    schemaName: string;
    tableType: string;
    rowCount: number;
    sizeBytes: number;
    database: string;
  };
  isLinked: boolean;
  suggestions?: Array<{
    id: string;
    tableName: string;
    schemaName: string;
    confidence: number;
    reason: string;
  }>;
}

export async function GET(request: NextRequest) {
  try {
    const { userId: clerkUserId } = await auth();
    
    if (!clerkUserId) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const userId = await ensureUserExists(clerkUserId);
    
    if (!userId) {
      return NextResponse.json(
        { error: 'Failed to get user' },
        { status: 500 }
      );
    }

    // Get all dbt models with their linked table metadata
    const { data: dbtModels, error: modelsError } = await supabaseAdmin
      .from('dbt_models')
      .select(`
        *,
        table_metadata(
          id,
          table_name,
          schema_name,
          table_type,
          row_count,
          size_bytes,
          database_connections(
            database,
            name
          )
        )
      `)
      .eq('user_id', userId)
      .order('name');

    if (modelsError) {
      console.error('Error fetching dbt models:', modelsError);
      return NextResponse.json(
        { error: 'Failed to fetch dbt models' },
        { status: 500 }
      );
    }

    // Get all available database tables for suggestions
    const { data: allTables, error: tablesError } = await supabaseAdmin
      .from('table_metadata')
      .select(`
        *,
        database_connections!inner(
          user_id,
          database,
          name
        )
      `)
      .eq('database_connections.user_id', userId);

    if (tablesError) {
      console.error('Error fetching database tables:', tablesError);
      return NextResponse.json(
        { error: 'Failed to fetch database tables' },
        { status: 500 }
      );
    }

    // Build mappings with suggestions
    const mappings: DbtTableMapping[] = dbtModels?.map((model: any) => {
      const isLinked = !!model.table_metadata;
      
      const mapping: DbtTableMapping = {
        dbtModel: {
          id: model.id,
          name: model.name,
          description: model.description || '',
          materializations: model.materializations || 'table',
          targetSchema: model.target_schema || '',
          targetDatabase: model.target_database || '',
          repository: model.repository,
          path: model.path,
          dependencies: model.dependencies || [],
        },
        isLinked,
      };

      if (isLinked && model.table_metadata) {
        mapping.linkedTable = {
          id: model.table_metadata.id,
          tableName: model.table_metadata.table_name,
          schemaName: model.table_metadata.schema_name,
          tableType: model.table_metadata.table_type,
          rowCount: model.table_metadata.row_count || 0,
          sizeBytes: model.table_metadata.size_bytes || 0,
          database: model.table_metadata.database_connections?.database || '',
        };
      } else {
        // Find suggestions for unlinked models
        mapping.suggestions = findTableSuggestions(model, allTables || []);
      }

      return mapping;
    }) || [];

    return NextResponse.json({
      success: true,
      mappings,
      stats: {
        totalModels: mappings.length,
        linkedModels: mappings.filter(m => m.isLinked).length,
        suggestionsAvailable: mappings.filter(m => !m.isLinked && m.suggestions && m.suggestions.length > 0).length,
      }
    });

  } catch (error: any) {
    console.error('dbt table integration error:', error);
    return NextResponse.json(
      { error: 'Failed to load dbt table integration', details: error.message },
      { status: 500 }
    );
  }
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

    const { action, modelId, tableId } = await request.json();
    
    if (!action || !modelId) {
      return NextResponse.json(
        { error: 'Missing required parameters' },
        { status: 400 }
      );
    }

    const userId = await ensureUserExists(clerkUserId);
    
    if (!userId) {
      return NextResponse.json(
        { error: 'Failed to get user' },
        { status: 500 }
      );
    }

    if (action === 'link') {
      if (!tableId) {
        return NextResponse.json(
          { error: 'tableId required for link action' },
          { status: 400 }
        );
      }

      // Link table to dbt model
      const { error } = await supabaseAdmin
        .from('dbt_models')
        .update({ table_metadata_id: tableId })
        .eq('id', modelId)
        .eq('user_id', userId);

      if (error) {
        console.error('Error linking table to model:', error);
        return NextResponse.json(
          { error: 'Failed to link table to model' },
          { status: 500 }
        );
      }

      // Mark table as used in dbt
      await supabaseAdmin
        .from('table_metadata')
        .update({ is_used_in_dbt: true })
        .eq('id', tableId);

      return NextResponse.json({
        success: true,
        message: 'Successfully linked table to dbt model',
      });

    } else if (action === 'unlink') {
      // Unlink table from dbt model
      const { error } = await supabaseAdmin
        .from('dbt_models')
        .update({ table_metadata_id: null })
        .eq('id', modelId)
        .eq('user_id', userId);

      if (error) {
        console.error('Error unlinking table from model:', error);
        return NextResponse.json(
          { error: 'Failed to unlink table from model' },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: 'Successfully unlinked table from dbt model',
      });

    } else {
      return NextResponse.json(
        { error: 'Invalid action. Use "link" or "unlink"' },
        { status: 400 }
      );
    }

  } catch (error: any) {
    console.error('dbt table integration action error:', error);
    return NextResponse.json(
      { error: 'Failed to perform action', details: error.message },
      { status: 500 }
    );
  }
}

function findTableSuggestions(model: any, allTables: any[]): Array<{
  id: string;
  tableName: string;
  schemaName: string;
  confidence: number;
  reason: string;
}> {
  const suggestions: Array<{
    id: string;
    tableName: string;
    schemaName: string;
    confidence: number;
    reason: string;
  }> = [];

  const modelName = model.name.toLowerCase();
  const targetSchema = model.target_schema?.toLowerCase() || '';
  const targetDatabase = model.target_database?.toLowerCase() || '';

  allTables.forEach((table: any) => {
    const tableName = table.table_name.toLowerCase();
    const schemaName = table.schema_name.toLowerCase();
    const dbName = table.database_connections?.database?.toLowerCase() || '';

    let confidence = 0;
    let reasons: string[] = [];

    // Exact name match
    if (tableName === modelName) {
      confidence += 50;
      reasons.push('exact name match');
    }

    // Partial name match
    if (tableName.includes(modelName) || modelName.includes(tableName)) {
      confidence += 30;
      reasons.push('partial name match');
    }

    // Schema match
    if (targetSchema && schemaName === targetSchema) {
      confidence += 20;
      reasons.push('schema match');
    }

    // Database match
    if (targetDatabase && dbName === targetDatabase) {
      confidence += 15;
      reasons.push('database match');
    }

    // Naming patterns (e.g., fact_, dim_, etc.)
    const modelPrefix = modelName.split('_')[0];
    const tablePrefix = tableName.split('_')[0];
    if (modelPrefix === tablePrefix && modelPrefix.length > 2) {
      confidence += 10;
      reasons.push(`common prefix: ${modelPrefix}`);
    }

    // Only include suggestions with reasonable confidence
    if (confidence >= 30) {
      suggestions.push({
        id: table.id,
        tableName: table.table_name,
        schemaName: table.schema_name,
        confidence: Math.min(confidence, 100),
        reason: reasons.join(', '),
      });
    }
  });

  // Sort by confidence descending
  return suggestions.sort((a, b) => b.confidence - a.confidence).slice(0, 3);
}
