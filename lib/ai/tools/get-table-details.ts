import { tool } from 'ai';
import { z } from 'zod';
import { auth } from '@clerk/nextjs/server';
import { supabaseAdmin } from '@/lib/supabase';

// Ensure user exists helper
async function ensureUser(clerkUserId: string) {
  console.log('🔐 [AUTH] Ensuring user exists for Clerk ID:', clerkUserId);
  const startTime = Date.now();
  
  const { data: existingUser } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('clerk_id', clerkUserId)
    .single();

  const duration = Date.now() - startTime;
  
  if (existingUser) {
    console.log('✅ [AUTH] User found:', { userId: existingUser.id, duration: `${duration}ms` });
    return existingUser;
  }

  console.error('❌ [AUTH] User not found for Clerk ID:', clerkUserId);
  throw new Error('User not found');
}

export const getTableDetailsTools = {
  getTableDetails: tool({
    description: 'Get comprehensive table details including columns, data types, constraints, and metadata.',
    parameters: z.object({
      tableName: z.string().describe('Table name'),
      schemaName: z.string().optional().describe('Schema name (optional)'),
    }),
    execute: async ({ tableName, schemaName }: any) => {
      const toolStartTime = Date.now();
      const toolId = Math.random().toString(36).substring(7);
      
      console.log('📋 [TOOL] getTableDetails started:', {
        toolId,
        tableName,
        schemaName,
        timestamp: new Date().toISOString()
      });
      
      try {
        console.log('🔐 [TOOL] Getting authentication...');
        const { userId: clerkUserId } = await auth();
        
        if (!clerkUserId) {
          console.error('❌ [TOOL] Authentication failed - no user ID');
          throw new Error('Authentication required');
        }

        console.log('👤 [TOOL] Authenticated user:', clerkUserId);
        const user = await ensureUser(clerkUserId);

        console.log('🔎 [TOOL] Building table details query:', { tableName, schemaName });

        let query = supabaseAdmin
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
            ),
            dbt_models(
              id,
              name,
              file_name,
              description,
              path,
              materializations,
              tags,
              dependencies,
              raw_sql,
              repository,
              branch,
              target_schema,
              target_database
            )
          `)
          .ilike('table_name', tableName)
          .eq('database_connections.user_id', user.id);

        if (schemaName) {
          query = query.ilike('schema_name', schemaName);
          console.log('🔍 [TOOL] Added schema filter:', schemaName);
        }

        const queryStartTime = Date.now();
        const { data: tables, error } = await query;
        const queryDuration = Date.now() - queryStartTime;
        
        console.log('📊 [TOOL] Table details query completed:', { 
          duration: `${queryDuration}ms`,
          resultCount: tables?.length || 0,
          hasError: !!error
        });

        if (error) {
          console.error('❌ [TOOL] Database error:', error);
          throw new Error('Failed to get table details');
        }

        if (!tables || tables.length === 0) {
          const noResultsMessage = `No table found matching "${tableName}"${schemaName ? ` in schema "${schemaName}"` : ''}`;
          console.log('📭 [TOOL] No table found:', { tableName, schemaName });
          
          const result = {
            message: noResultsMessage,
            table: null
          };
          
          const totalDuration = Date.now() - toolStartTime;
          console.log('✅ [TOOL] getTableDetails completed (no results):', {
            toolId,
            duration: `${totalDuration}ms`
          });
          
          return result;
        }

        if (tables.length > 1) {
          const tableList = tables.map((t: any) => `${t.schema_name}.${t.table_name}`);
          console.log('⚠️ [TOOL] Multiple tables found:', { tableList, count: tables.length });
          
          const result = {
            message: `Multiple tables found matching "${tableName}". Please be more specific.`,
            matchingTables: tableList,
            table: null
          };
          
          const totalDuration = Date.now() - toolStartTime;
          console.log('✅ [TOOL] getTableDetails completed (multiple matches):', {
            toolId,
            duration: `${totalDuration}ms`,
            matchCount: tables.length
          });
          
          return result;
        }

        const table = tables[0];
        console.log('📊 [TOOL] Analyzing table data:', { 
          tableName: table.table_name, 
          schema: table.schema_name,
          columnCount: table.column_metadata?.length || 0
        });

        // Analyze column statistics
        const columns = (table.column_metadata || [])
          .sort((a: any, b: any) => a.ordinal_position - b.ordinal_position);

        const columnAnalysis = {
          totalColumns: columns.length,
          nullableColumns: columns.filter((c: any) => c.is_nullable).length,
          nonNullableColumns: columns.filter((c: any) => !c.is_nullable).length,
          columnsWithDefaults: columns.filter((c: any) => c.column_default).length,
          columnsWithDescriptions: columns.filter((c: any) => c.description).length,
          dataTypes: [...new Set(columns.map((c: any) => c.data_type))].sort(),
        };

        console.log('📈 [TOOL] Column analysis:', columnAnalysis);
        console.log('🔍 [TOOL] Calculating data quality insights...');

        // Data quality insights
        const dataQualityInsights = columns
          .filter((c: any) => c.distinct_count !== null || c.null_count !== null)
          .map((c: any) => {
            const totalRows = table.row_count ? Number(table.row_count) : null;
            const nullCount = c.null_count ? Number(c.null_count) : 0;
            const distinctCount = c.distinct_count ? Number(c.distinct_count) : null;
            
            let quality = 'unknown';
            if (totalRows && distinctCount) {
              const uniqueRatio = distinctCount / totalRows;
              const nullRatio = nullCount / totalRows;
              
              if (uniqueRatio > 0.95) quality = 'high_cardinality';
              else if (uniqueRatio < 0.01) quality = 'low_cardinality';
              else quality = 'medium_cardinality';
              
              if (nullRatio > 0.5) quality += '_high_nulls';
              else if (nullRatio > 0.1) quality += '_some_nulls';
              else quality += '_low_nulls';
            }

            return {
              columnName: c.column_name,
              dataType: c.data_type,
              distinctCount,
              nullCount,
              nullPercentage: totalRows ? Math.round((nullCount / totalRows) * 100) : null,
              uniquePercentage: totalRows && distinctCount ? Math.round((distinctCount / totalRows) * 100) : null,
              quality
            };
          });

        console.log('🔄 [TOOL] Formatting table result...');

        // Check if there are related dbt models
        const dbtModels = table.dbt_models || [];
        console.log('🔍 [TOOL] Found dbt models:', { count: dbtModels.length });

        const formattedTable = {
          name: table.table_name,
          schema: table.schema_name,
          type: table.table_type,
          rowCount: table.row_count ? Number(table.row_count) : null,
          sizeBytes: table.size_bytes ? Number(table.size_bytes) : null,
          sizeMB: table.size_bytes ? Math.round(Number(table.size_bytes) / (1024 * 1024) * 100) / 100 : null,
          description: table.description,
          isUsedInDbt: table.is_used_in_dbt,
          isSourceTable: table.is_source_table,
          database: {
            name: table.database_connections[0]?.name,
            host: table.database_connections[0]?.host,
            database: table.database_connections[0]?.database
          },
          columnAnalysis,
          dataQualityInsights,
          // Add dbt model information if available
          dbtModel: dbtModels.length > 0 ? {
            name: dbtModels[0].name,
            fileName: dbtModels[0].file_name,
            description: dbtModels[0].description,
            path: dbtModels[0].path,
            materializations: dbtModels[0].materializations,
            tags: dbtModels[0].tags || [],
            dependencies: dbtModels[0].dependencies || [],
            rawSQL: dbtModels[0].raw_sql,
            repository: dbtModels[0].repository,
            branch: dbtModels[0].branch,
            targetSchema: dbtModels[0].target_schema,
            targetDatabase: dbtModels[0].target_database,
            hasTransformationLogic: !!dbtModels[0].raw_sql,
            sqlLineCount: dbtModels[0].raw_sql ? dbtModels[0].raw_sql.split('\n').length : 0
          } : null,
          columns: columns.map((col: any) => ({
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
        };

        const result = {
          message: `Table details for "${table.schema_name}.${table.table_name}"`,
          table: formattedTable
        };

        const totalDuration = Date.now() - toolStartTime;
        console.log('✅ [TOOL] getTableDetails completed successfully:', {
          toolId,
          duration: `${totalDuration}ms`,
          tableName: table.table_name,
          schema: table.schema_name,
          columnCount: columns.length,
          rowCount: table.row_count,
          sizeBytes: table.size_bytes,
          qualityInsightCount: dataQualityInsights.length,
          resultSize: JSON.stringify(result).length
        });

        return result;

      } catch (error) {
        const totalDuration = Date.now() - toolStartTime;
        console.error('❌ [TOOL] getTableDetails failed:', {
          toolId,
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          duration: `${totalDuration}ms`,
          tableName,
          schemaName
        });
        throw new Error(`Failed to get table details: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    },
  } as any),

  findRelatedTables: tool({
    description: 'Find tables related to a given table based on similar columns, naming patterns, or dbt relationships.',
    parameters: z.object({
      tableName: z.string().describe('Table name to find related tables for'),
      schemaName: z.string().optional().describe('Schema name (optional)'),
    }),
    execute: async ({ tableName, schemaName }: any) => {
      const toolStartTime = Date.now();
      const toolId = Math.random().toString(36).substring(7);
      
      console.log('🔗 [TOOL] findRelatedTables started:', {
        toolId,
        tableName,
        schemaName,
        timestamp: new Date().toISOString()
      });
      
      try {
        console.log('🔐 [TOOL] Getting authentication...');
        const { userId: clerkUserId } = await auth();
        
        if (!clerkUserId) {
          console.error('❌ [TOOL] Authentication failed - no user ID');
          throw new Error('Authentication required');
        }

        console.log('👤 [TOOL] Authenticated user:', clerkUserId);
        const user = await ensureUser(clerkUserId);

        console.log('🔎 [TOOL] Finding target table...');

        // First, get the target table's columns
        let targetQuery = supabaseAdmin
          .from('table_metadata')
          .select(`
            id,
            table_name,
            schema_name,
            column_metadata(column_name, data_type)
          `)
          .ilike('table_name', tableName)
          .eq('database_connections.user_id', user.id);

        if (schemaName) {
          targetQuery = targetQuery.ilike('schema_name', schemaName);
          console.log('🔍 [TOOL] Added schema filter for target:', schemaName);
        }

        const queryStartTime = Date.now();
        const { data: targetTables, error: targetError } = await targetQuery;
        const targetQueryDuration = Date.now() - queryStartTime;
        
        console.log('📊 [TOOL] Target table query completed:', { 
          duration: `${targetQueryDuration}ms`,
          resultCount: targetTables?.length || 0,
          hasError: !!targetError
        });

        if (targetError || !targetTables || targetTables.length === 0) {
          const noResultsMessage = `Target table "${tableName}" not found`;
          console.log('📭 [TOOL] Target table not found:', { tableName, schemaName });
          
          const result = {
            message: noResultsMessage,
            relatedTables: []
          };
          
          const totalDuration = Date.now() - toolStartTime;
          console.log('✅ [TOOL] findRelatedTables completed (target not found):', {
            toolId,
            duration: `${totalDuration}ms`
          });
          
          return result;
        }

        const targetTable = targetTables[0];
        const targetColumns = (targetTable.column_metadata || []).map((c: any) => c.column_name.toLowerCase());
        
        console.log('✅ [TOOL] Target table found:', { 
          tableName: targetTable.table_name, 
          schema: targetTable.schema_name,
          columnCount: targetColumns.length 
        });
        console.log('🔍 [TOOL] Getting all other tables for comparison...');

        // Find tables with similar column names
        const allTablesQueryStart = Date.now();
        const { data: allTables, error: allTablesError } = await supabaseAdmin
          .from('table_metadata')
          .select(`
            id,
            table_name,
            schema_name,
            table_type,
            row_count,
            is_used_in_dbt,
            is_source_table,
            database_connections!inner(
              name,
              database
            ),
            column_metadata(column_name, data_type)
          `)
          .neq('id', targetTable.id)
          .eq('database_connections.user_id', user.id);

        const allTablesQueryDuration = Date.now() - allTablesQueryStart;
        console.log('📊 [TOOL] All tables query completed:', { 
          duration: `${allTablesQueryDuration}ms`,
          resultCount: allTables?.length || 0,
          hasError: !!allTablesError
        });

        if (allTablesError) {
          console.error('❌ [TOOL] Error getting tables for comparison:', allTablesError);
          throw new Error('Failed to get tables for comparison');
        }

        console.log('📊 [TOOL] Calculating similarity scores...');

        // Calculate similarity scores
        const relatedTables = (allTables || [])
          .map((table: any) => {
            const tableColumns = (table.column_metadata || []).map((c: any) => c.column_name.toLowerCase());
            
            // Calculate column overlap
            const commonColumns = targetColumns.filter(col => tableColumns.includes(col));
            const columnSimilarity = commonColumns.length / Math.max(targetColumns.length, tableColumns.length);
            
            // Check for naming patterns (same prefix/suffix)
            const namePattern = tableName.toLowerCase();
            const tableLower = table.table_name.toLowerCase();
            let nameSimilarity = 0;
            
            if (tableLower.includes(namePattern) || namePattern.includes(tableLower)) {
              nameSimilarity = 0.5;
            }
            
            // Look for common prefixes/suffixes
            const targetParts = namePattern.split('_');
            const tableParts = tableLower.split('_');
            const commonParts = targetParts.filter((part: string) => tableParts.includes(part));
            if (commonParts.length > 0) {
              nameSimilarity = Math.max(nameSimilarity, commonParts.length / Math.max(targetParts.length, tableParts.length) * 0.3);
            }

            // Combined similarity score
            const overallSimilarity = (columnSimilarity * 0.7) + (nameSimilarity * 0.3);

            return {
              tableName: table.table_name,
              schemaName: table.schema_name,
              tableType: table.table_type,
              rowCount: table.row_count ? Number(table.row_count) : null,
              isUsedInDbt: table.is_used_in_dbt,
              isSourceTable: table.is_source_table,
              database: {
                name: table.database_connections[0]?.name,
                database: table.database_connections[0]?.database
              },
              similarity: {
                overall: Math.round(overallSimilarity * 100) / 100,
                columnSimilarity: Math.round(columnSimilarity * 100) / 100,
                nameSimilarity: Math.round(nameSimilarity * 100) / 100,
                commonColumns: commonColumns.length,
                commonColumnNames: commonColumns
              }
            };
          })
          .filter(table => table.similarity.overall > 0.1) // Only show tables with some similarity
          .sort((a, b) => b.similarity.overall - a.similarity.overall)
          .slice(0, 20); // Limit to top 20 related tables

        const result = {
          message: `Found ${relatedTables.length} potentially related table(s) for "${targetTable.schema_name}.${targetTable.table_name}"`,
          targetTable: {
            name: targetTable.table_name,
            schema: targetTable.schema_name,
            columnCount: targetColumns.length
          },
          relatedTables
        };

        const totalDuration = Date.now() - toolStartTime;
        console.log('✅ [TOOL] findRelatedTables completed successfully:', {
          toolId,
          duration: `${totalDuration}ms`,
          targetTable: `${targetTable.schema_name}.${targetTable.table_name}`,
          targetColumns: targetColumns.length,
          tablesAnalyzed: allTables?.length || 0,
          relatedTablesFound: relatedTables.length,
          resultSize: JSON.stringify(result).length,
          topSimilarities: relatedTables.slice(0, 5).map(t => ({ 
            table: `${t.schemaName}.${t.tableName}`, 
            similarity: t.similarity.overall 
          }))
        });

        return result;

      } catch (error) {
        const totalDuration = Date.now() - toolStartTime;
        console.error('❌ [TOOL] findRelatedTables failed:', {
          toolId,
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          duration: `${totalDuration}ms`,
          tableName,
          schemaName
        });
        throw new Error(`Failed to find related tables: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    },
  } as any),
}; 