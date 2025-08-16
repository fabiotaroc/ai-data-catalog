import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { supabaseAdmin } from '@/lib/supabase';
import { ensureUserExists } from '@/lib/user-utils';

interface ColumnTransformation {
  id: string;
  sourceColumn: {
    name: string;
    table: string;
    schema: string;
    database: string;
    dataType: string;
  };
  targetColumn: {
    name: string;
    table: string;
    schema: string;
    database: string;
    dataType: string;
  };
  transformation: {
    type: 'cast' | 'concat' | 'case' | 'coalesce' | 'extract' | 'regex' | 'function' | 'direct' | 'calculated';
    description: string;
    sqlPattern: string;
    confidence: number;
  };
  modelName: string;
  repository?: string;
  path?: string;
  lineNumber?: number;
}

interface TransformationSummary {
  totalTransformations: number;
  byType: Record<string, number>;
  highConfidence: number;
  needsReview: number;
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
    
    if (!tableName || !columnName) {
      return NextResponse.json(
        { error: 'Missing required parameters: tableName, columnName' },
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

    const transformations: ColumnTransformation[] = [];

    // 1. Find transformations in dbt models that create this column
    const dbtTransformations = await findDbtColumnTransformations(userId, database, tableName, columnName);
    transformations.push(...dbtTransformations);

    // 2. Find SQL transformations that reference this column
    const sqlTransformations = await findSQLColumnTransformations(userId, columnName);
    transformations.push(...sqlTransformations);

    // 3. Find data type transformations
    const typeTransformations = await findDataTypeTransformations(userId, tableName, columnName);
    transformations.push(...typeTransformations);

    // Remove duplicates and sort by confidence
    const uniqueTransformations = transformations
      .filter((trans, index, self) => index === self.findIndex(t => t.id === trans.id))
      .sort((a, b) => b.transformation.confidence - a.transformation.confidence);

    // Calculate summary
    const summary: TransformationSummary = {
      totalTransformations: uniqueTransformations.length,
      byType: uniqueTransformations.reduce((acc, t) => {
        acc[t.transformation.type] = (acc[t.transformation.type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      highConfidence: uniqueTransformations.filter(t => t.transformation.confidence >= 90).length,
      needsReview: uniqueTransformations.filter(t => t.transformation.confidence < 80).length,
    };

    return NextResponse.json({
      success: true,
      transformations: uniqueTransformations,
      summary,
      metadata: {
        searchedTable: tableName,
        searchedColumn: columnName,
        analysisTimestamp: new Date().toISOString(),
      }
    });

  } catch (error: any) {
    console.error('Column transformation discovery error:', error);
    return NextResponse.json(
      { error: 'Failed to discover column transformations', details: error.message },
      { status: 500 }
    );
  }
}

async function findDbtColumnTransformations(userId: string, database: string, tableName: string, columnName: string): Promise<ColumnTransformation[]> {
  const transformations: ColumnTransformation[] = [];

  try {
    // Find dbt models that might create this column
    const { data: models, error } = await supabaseAdmin
      .from('dbt_models')
      .select('*')
      .eq('user_id', userId)
      .or(`name.eq.${tableName},target_schema.eq.${database}`);

    if (error || !models) {
      return transformations;
    }

    for (const model of models) {
      const sql = model.raw_sql?.toLowerCase() || '';
      const columnPattern = columnName.toLowerCase();

      // Look for column definitions in SELECT statements
      const selectMatches = findSelectColumnPatterns(sql, columnPattern);
      
      selectMatches.forEach((match, index) => {
        const transformation = analyzeTransformationPattern(match);
        
        if (transformation) {
          transformations.push({
            id: `dbt_${model.id}_${index}`,
            sourceColumn: {
              name: transformation.sourceColumn || 'unknown',
              table: 'source_table',
              schema: 'source_schema',
              database: 'source_db',
              dataType: 'unknown',
            },
            targetColumn: {
              name: columnName,
              table: model.name,
              schema: model.target_schema || 'analytics',
              database: model.target_database || 'dbt',
              dataType: 'unknown',
            },
            transformation: {
              type: transformation.type,
              description: transformation.description,
              sqlPattern: match.sql,
              confidence: transformation.confidence,
            },
            modelName: model.name,
            repository: model.repository,
            path: model.path,
            lineNumber: match.lineNumber,
          });
        }
      });
    }

  } catch (error) {
    console.error('Error in findDbtColumnTransformations:', error);
  }

  return transformations;
}

async function findSQLColumnTransformations(userId: string, columnName: string): Promise<ColumnTransformation[]> {
  const transformations: ColumnTransformation[] = [];

  try {
    // Find models that reference this column
    const { data: models, error } = await supabaseAdmin
      .from('dbt_models')
      .select('*')
      .eq('user_id', userId)
      .ilike('raw_sql', `%${columnName}%`);

    if (error || !models) {
      return transformations;
    }

    models.forEach((model, modelIndex) => {
      const sql = model.raw_sql?.toLowerCase() || '';
      const columnPattern = columnName.toLowerCase();

      // Find WHERE clauses, JOIN conditions, and function calls
      const patterns = [
        { regex: new RegExp(`where\\s+.*${columnPattern}`, 'gi'), type: 'filter' },
        { regex: new RegExp(`join\\s+.*on\\s+.*${columnPattern}`, 'gi'), type: 'join' },
        { regex: new RegExp(`(\\w+)\\(.*${columnPattern}.*\\)`, 'gi'), type: 'function' },
      ];

      patterns.forEach((pattern, patternIndex) => {
        const matches = sql.match(pattern.regex);
        if (matches) {
          matches.forEach((match, matchIndex) => {
            transformations.push({
              id: `sql_${model.id}_${patternIndex}_${matchIndex}`,
              sourceColumn: {
                name: columnName,
                table: 'source_table',
                schema: 'source_schema',
                database: 'source_db',
                dataType: 'unknown',
              },
              targetColumn: {
                name: 'result_column',
                table: model.name,
                schema: model.target_schema || 'analytics',
                database: model.target_database || 'dbt',
                dataType: 'unknown',
              },
              transformation: {
                type: pattern.type as any,
                description: `${pattern.type} operation using ${columnName}`,
                sqlPattern: match,
                confidence: 70,
              },
              modelName: model.name,
              repository: model.repository,
              path: model.path,
            });
          });
        }
      });
    });

  } catch (error) {
    console.error('Error in findSQLColumnTransformations:', error);
  }

  return transformations;
}

async function findDataTypeTransformations(userId: string, tableName: string, columnName: string): Promise<ColumnTransformation[]> {
  const transformations: ColumnTransformation[] = [];

  try {
    // Find the target column's data type
    const { data: targetColumn, error: targetError } = await supabaseAdmin
      .from('column_metadata')
      .select(`
        *,
        table_metadata!inner(
          table_name,
          schema_name,
          database_connections!inner(
            user_id,
            name,
            database
          )
        )
      `)
      .eq('table_metadata.database_connections.user_id', userId)
      .eq('table_metadata.table_name', tableName)
      .eq('column_name', columnName)
      .single();

    if (targetError || !targetColumn) {
      return transformations;
    }

    // Find similar column names in other tables with different data types
    const { data: similarColumns, error: similarError } = await supabaseAdmin
      .from('column_metadata')
      .select(`
        *,
        table_metadata!inner(
          table_name,
          schema_name,
          database_connections!inner(
            user_id,
            name,
            database
          )
        )
      `)
      .eq('table_metadata.database_connections.user_id', userId)
      .ilike('column_name', `%${columnName}%`)
      .neq('data_type', targetColumn.data_type);

    if (similarError || !similarColumns) {
      return transformations;
    }

    similarColumns.forEach((sourceCol, index) => {
      const transformationType = determineTransformationType(sourceCol.data_type, targetColumn.data_type);
      
      if (transformationType) {
        transformations.push({
          id: `type_trans_${sourceCol.id}_${index}`,
          sourceColumn: {
            name: sourceCol.column_name,
            table: sourceCol.table_metadata.table_name,
            schema: sourceCol.table_metadata.schema_name,
            database: sourceCol.table_metadata.database_connections.database,
            dataType: sourceCol.data_type,
          },
          targetColumn: {
            name: targetColumn.column_name,
            table: targetColumn.table_metadata.table_name,
            schema: targetColumn.table_metadata.schema_name,
            database: targetColumn.table_metadata.database_connections.database,
            dataType: targetColumn.data_type,
          },
          transformation: transformationType,
          modelName: 'data_type_conversion',
        });
      }
    });

  } catch (error) {
    console.error('Error in findDataTypeTransformations:', error);
  }

  return transformations;
}

function findSelectColumnPatterns(sql: string, columnName: string) {
  const patterns = [];
  const lines = sql.split('\n');
  
  lines.forEach((line, index) => {
    const trimmedLine = line.trim().toLowerCase();
    
    // Look for column definitions in SELECT statements
    if (trimmedLine.includes('select') || trimmedLine.includes(',')) {
      const columnPattern = new RegExp(`(.*?)\\s+as\\s+${columnName}`, 'i');
      const match = trimmedLine.match(columnPattern);
      
      if (match) {
        patterns.push({
          sql: match[1].trim(),
          lineNumber: index + 1,
          originalLine: line,
        });
      }
    }
  });
  
  return patterns;
}

function analyzeTransformationPattern(match: { sql: string; lineNumber: number; originalLine: string }) {
  const sql = match.sql.toLowerCase();
  
  // Cast operations
  if (sql.includes('cast(') || sql.includes('::')) {
    return {
      type: 'cast' as const,
      description: 'Data type conversion using CAST or :: operator',
      confidence: 95,
      sourceColumn: extractSourceColumn(sql),
    };
  }
  
  // Concatenation operations
  if (sql.includes('concat(') || sql.includes('||')) {
    return {
      type: 'concat' as const,
      description: 'String concatenation operation',
      confidence: 90,
      sourceColumn: extractSourceColumn(sql),
    };
  }
  
  // Case statements
  if (sql.includes('case ') && sql.includes('when')) {
    return {
      type: 'case' as const,
      description: 'Conditional logic using CASE statement',
      confidence: 88,
      sourceColumn: extractSourceColumn(sql),
    };
  }
  
  // Coalesce operations
  if (sql.includes('coalesce(') || sql.includes('isnull(') || sql.includes('nvl(')) {
    return {
      type: 'coalesce' as const,
      description: 'Null handling using COALESCE or similar function',
      confidence: 92,
      sourceColumn: extractSourceColumn(sql),
    };
  }
  
  // Extract operations (SUBSTRING, LEFT, RIGHT, etc.)
  if (sql.includes('substring(') || sql.includes('left(') || sql.includes('right(') || sql.includes('split_part(')) {
    return {
      type: 'extract' as const,
      description: 'String extraction or substring operation',
      confidence: 85,
      sourceColumn: extractSourceColumn(sql),
    };
  }
  
  // Regular expression operations
  if (sql.includes('regexp_') || sql.includes('regex_')) {
    return {
      type: 'regex' as const,
      description: 'Regular expression pattern matching or extraction',
      confidence: 80,
      sourceColumn: extractSourceColumn(sql),
    };
  }
  
  // Function operations
  if (sql.includes('(') && sql.includes(')')) {
    return {
      type: 'function' as const,
      description: 'Function-based transformation',
      confidence: 75,
      sourceColumn: extractSourceColumn(sql),
    };
  }
  
  // Direct column reference
  return {
    type: 'direct' as const,
    description: 'Direct column reference without transformation',
    confidence: 60,
    sourceColumn: sql.trim(),
  };
}

function extractSourceColumn(sql: string): string {
  // Simple extraction of column names from SQL
  const patterns = [
    /(\w+\.\w+)/g, // table.column
    /(\w+)/g, // column
  ];
  
  for (const pattern of patterns) {
    const matches = sql.match(pattern);
    if (matches && matches.length > 0) {
      return matches[0];
    }
  }
  
  return 'unknown';
}

function determineTransformationType(sourceType: string, targetType: string) {
  const source = sourceType.toLowerCase();
  const target = targetType.toLowerCase();
  
  // String to number conversions
  if ((source.includes('varchar') || source.includes('text') || source.includes('char')) &&
      (target.includes('int') || target.includes('decimal') || target.includes('numeric') || target.includes('float'))) {
    return {
      type: 'cast' as const,
      description: `Convert ${sourceType} to ${targetType}`,
      sqlPattern: `CAST(column AS ${targetType})`,
      confidence: 85,
    };
  }
  
  // Number to string conversions
  if ((source.includes('int') || source.includes('decimal') || source.includes('numeric') || source.includes('float')) &&
      (target.includes('varchar') || target.includes('text') || target.includes('char'))) {
    return {
      type: 'cast' as const,
      description: `Convert ${sourceType} to ${targetType}`,
      sqlPattern: `CAST(column AS ${targetType})`,
      confidence: 85,
    };
  }
  
  // Date/time conversions
  if ((source.includes('varchar') || source.includes('text')) && 
      (target.includes('timestamp') || target.includes('date') || target.includes('time'))) {
    return {
      type: 'cast' as const,
      description: `Parse ${sourceType} to ${targetType}`,
      sqlPattern: `CAST(column AS ${targetType})`,
      confidence: 80,
    };
  }
  
  return null;
}
