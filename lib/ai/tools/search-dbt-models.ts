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

export const searchDbtModelsTools = {
  searchDbtModelsBySQL: tool({
    description: 'Search dbt models by SQL content to find specific transformation logic, business rules, or references to tables/columns. Perfect for understanding data lineage and business logic.',
    parameters: z.object({
      searchTerm: z.string().describe('Search term to find in SQL content (table names, column names, functions, business logic keywords)'),
      searchType: z.enum(['sql_content', 'model_name', 'description', 'all']).optional().default('all').describe('What to search in: sql_content, model_name, description, or all'),
      includeFullSQL: z.boolean().optional().default(false).describe('Include full SQL content in results (useful for understanding complete transformation logic)'),
    }),
    execute: async ({ searchTerm, searchType = 'all', includeFullSQL = false }) => {
      const toolStartTime = Date.now();
      const toolId = Math.random().toString(36).substring(7);
      
      console.log('🔍 [TOOL] searchDbtModelsBySQL started:', {
        toolId,
        searchTerm: searchTerm.slice(0, 50),
        searchType,
        includeFullSQL,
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

        // Build search query based on search type
        console.log('🔎 [TOOL] Building search query for:', { searchType, searchTerm });
        
        let query = supabaseAdmin
          .from('dbt_models')
          .select(`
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
            target_database,
            created_at,
            updated_at,
            table_metadata!inner(
              table_name,
              schema_name,
              table_type,
              row_count,
              database_connections!inner(
                name,
                database
              )
            )
          `)
          .eq('user_id', user.id);

        // Apply search filters based on search type
        if (searchType === 'sql_content') {
          query = query.ilike('raw_sql', `%${searchTerm}%`);
        } else if (searchType === 'model_name') {
          query = query.ilike('name', `%${searchTerm}%`);
        } else if (searchType === 'description') {
          query = query.ilike('description', `%${searchTerm}%`);
        } else if (searchType === 'all') {
          // Search across multiple fields using OR logic
          query = query.or(`raw_sql.ilike.%${searchTerm}%,name.ilike.%${searchTerm}%,description.ilike.%${searchTerm}%`);
        }

        const queryStartTime = Date.now();
        const { data: models, error } = await query.order('updated_at', { ascending: false });
        const queryDuration = Date.now() - queryStartTime;
        
        console.log('📊 [TOOL] Search query completed:', { 
          duration: `${queryDuration}ms`,
          resultCount: models?.length || 0,
          hasError: !!error
        });

        if (error) {
          console.error('❌ [TOOL] Database error:', error);
          throw new Error('Failed to search dbt models');
        }

        if (!models || models.length === 0) {
          const noResultsMessage = `No dbt models found containing "${searchTerm}"`;
          console.log('📭 [TOOL] No results found:', { searchTerm, searchType });
          
          const result = {
            message: noResultsMessage,
            searchTerm,
            searchType,
            models: []
          };
          
          const totalDuration = Date.now() - toolStartTime;
          console.log('✅ [TOOL] searchDbtModelsBySQL completed (no results):', {
            toolId,
            duration: `${totalDuration}ms`
          });
          
          return result;
        }

        console.log('🔄 [TOOL] Processing search results...');

        // Process and format results
        const formattedModels = models.map((model: any) => {
          const sqlPreview = model.raw_sql 
            ? model.raw_sql.slice(0, 200).replace(/\s+/g, ' ').trim() + (model.raw_sql.length > 200 ? '...' : '')
            : null;

          // Find specific matches in SQL content for context
          let sqlMatches: string[] = [];
          if (model.raw_sql && searchType !== 'model_name') {
            const searchRegex = new RegExp(`.{0,50}${searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.{0,50}`, 'gi');
            const matches = model.raw_sql.match(searchRegex);
            sqlMatches = matches ? matches.slice(0, 3).map((match: string) => match.trim()) : [];
          }

          const baseModel = {
            name: model.name,
            fileName: model.file_name,
            description: model.description,
            path: model.path,
            materializations: model.materializations,
            tags: model.tags || [],
            dependencies: model.dependencies || [],
            repository: model.repository,
            branch: model.branch,
            targetSchema: model.target_schema,
            targetDatabase: model.target_database,
            sqlPreview,
            sqlMatches,
            sqlLength: model.raw_sql ? model.raw_sql.length : 0,
            sqlLineCount: model.raw_sql ? model.raw_sql.split('\n').length : 0,
            hasSQL: !!model.raw_sql,
            linkedTable: model.table_metadata ? {
              tableName: model.table_metadata.table_name,
              schemaName: model.table_metadata.schema_name,
              tableType: model.table_metadata.table_type,
              rowCount: model.table_metadata.row_count,
              database: {
                name: model.table_metadata.database_connections[0]?.name,
                database: model.table_metadata.database_connections[0]?.database
              }
            } : null,
            createdAt: model.created_at,
            updatedAt: model.updated_at
          };

          // Include full SQL if requested
          if (includeFullSQL) {
            return {
              ...baseModel,
              fullSQL: model.raw_sql
            };
          }

          return baseModel;
        });

        // Additional analysis
        const analysis = {
          totalModels: formattedModels.length,
          modelsWithSQL: formattedModels.filter(m => m.hasSQL).length,
          modelsWithLinkedTables: formattedModels.filter(m => m.linkedTable).length,
          uniqueRepositories: [...new Set(formattedModels.map(m => m.repository))],
          commonMaterializations: [...new Set(formattedModels.map(m => m.materializations).filter(Boolean))],
          averageSQLLength: formattedModels.filter(m => m.hasSQL).reduce((sum, m) => sum + m.sqlLength, 0) / 
                           Math.max(formattedModels.filter(m => m.hasSQL).length, 1)
        };

        const result = {
          message: `Found ${formattedModels.length} dbt model(s) matching "${searchTerm}"`,
          searchTerm,
          searchType,
          includeFullSQL,
          analysis,
          models: formattedModels
        };

        const totalDuration = Date.now() - toolStartTime;
        console.log('✅ [TOOL] searchDbtModelsBySQL completed successfully:', {
          toolId,
          duration: `${totalDuration}ms`,
          resultCount: formattedModels.length,
          searchTerm: searchTerm.slice(0, 30),
          searchType,
          resultSize: JSON.stringify(result).length,
          avgSQLLength: Math.round(analysis.averageSQLLength),
          uniqueRepos: analysis.uniqueRepositories.length
        });

        return result;

      } catch (error) {
        const totalDuration = Date.now() - toolStartTime;
        console.error('❌ [TOOL] searchDbtModelsBySQL failed:', {
          toolId,
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          duration: `${totalDuration}ms`,
          searchTerm: searchTerm.slice(0, 30),
          searchType
        });
        throw new Error(`Failed to search dbt models: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    },
  }),

  getDbtModelDetails: tool({
    description: 'Get comprehensive details for a specific dbt model including full SQL, dependencies, and linked table information.',
    parameters: z.object({
      modelName: z.string().describe('Name of the dbt model to get details for'),
      repository: z.string().optional().describe('Repository name to filter by (if multiple repos have same model name)'),
    }),
    execute: async ({ modelName, repository }) => {
      const toolStartTime = Date.now();
      const toolId = Math.random().toString(36).substring(7);
      
      console.log('📋 [TOOL] getDbtModelDetails started:', {
        toolId,
        modelName,
        repository,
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

        console.log('🔎 [TOOL] Searching for dbt model...');
        
        let query = supabaseAdmin
          .from('dbt_models')
          .select(`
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
            target_database,
            created_at,
            updated_at,
            table_metadata(
              id,
              table_name,
              schema_name,
              table_type,
              row_count,
              size_bytes,
              description,
              database_connections(
                name,
                host,
                database
              ),
              column_metadata(
                column_name,
                data_type,
                is_nullable,
                description
              )
            )
          `)
          .eq('user_id', user.id)
          .ilike('name', modelName);

        if (repository) {
          query = query.ilike('repository', repository);
        }

        const queryStartTime = Date.now();
        const { data: models, error } = await query;
        const queryDuration = Date.now() - queryStartTime;
        
        console.log('📊 [TOOL] Model details query completed:', { 
          duration: `${queryDuration}ms`,
          resultCount: models?.length || 0,
          hasError: !!error
        });

        if (error) {
          console.error('❌ [TOOL] Database error:', error);
          throw new Error('Failed to get dbt model details');
        }

        if (!models || models.length === 0) {
          const noResultsMessage = `No dbt model found with name "${modelName}"${repository ? ` in repository "${repository}"` : ''}`;
          console.log('📭 [TOOL] No model found:', { modelName, repository });
          
          const result = {
            message: noResultsMessage,
            model: null
          };
          
          const totalDuration = Date.now() - toolStartTime;
          console.log('✅ [TOOL] getDbtModelDetails completed (no results):', {
            toolId,
            duration: `${totalDuration}ms`
          });
          
          return result;
        }

        if (models.length > 1) {
          const modelList = models.map((m: any) => `${m.repository}/${m.name}`);
          console.log('⚠️ [TOOL] Multiple models found:', { modelList, count: models.length });
          
          const result = {
            message: `Multiple dbt models found with name "${modelName}". Please specify repository.`,
            matchingModels: modelList,
            model: null
          };
          
          const totalDuration = Date.now() - toolStartTime;
          console.log('✅ [TOOL] getDbtModelDetails completed (multiple matches):', {
            toolId,
            duration: `${totalDuration}ms`,
            matchCount: models.length
          });
          
          return result;
        }

        const model = models[0];
        console.log('✅ [TOOL] Model found, processing details...');

        // Parse dependencies if they exist
        const dependencies = Array.isArray(model.dependencies) ? model.dependencies : [];
        const tags = Array.isArray(model.tags) ? model.tags : [];

        // Analyze the SQL if it exists
        let sqlAnalysis = null;
        if (model.raw_sql) {
          const sqlLines = model.raw_sql.split('\n');
          const nonEmptyLines = sqlLines.filter((line: string) => line.trim().length > 0);
          
          sqlAnalysis = {
            totalLines: sqlLines.length,
            nonEmptyLines: nonEmptyLines.length,
            commentLines: sqlLines.filter((line: string) => line.trim().startsWith('--')).length,
            hasJoins: /\b(join|inner join|left join|right join|full join)\b/i.test(model.raw_sql),
            hasGroupBy: /\bgroup by\b/i.test(model.raw_sql),
            hasOrderBy: /\border by\b/i.test(model.raw_sql),
            hasWhere: /\bwhere\b/i.test(model.raw_sql),
            hasCTE: /\bwith\b/i.test(model.raw_sql),
            referencedTables: extractTableReferences(model.raw_sql),
            complexity: calculateSQLComplexity(model.raw_sql)
          };
        }

        const formattedModel = {
          name: model.name,
          fileName: model.file_name,
          description: model.description,
          path: model.path,
          materializations: model.materializations,
          tags,
          dependencies,
          repository: model.repository,
          branch: model.branch,
          targetSchema: model.target_schema,
          targetDatabase: model.target_database,
          fullSQL: model.raw_sql,
          sqlAnalysis,
          linkedTable: model.table_metadata && model.table_metadata[0] ? {
            tableName: model.table_metadata[0].table_name,
            schemaName: model.table_metadata[0].schema_name,
            tableType: model.table_metadata[0].table_type,
            rowCount: model.table_metadata[0].row_count,
            sizeBytes: model.table_metadata[0].size_bytes,
            description: model.table_metadata[0].description,
            database: model.table_metadata[0].database_connections && model.table_metadata[0].database_connections[0] ? {
              name: model.table_metadata[0].database_connections[0].name,
              host: model.table_metadata[0].database_connections[0].host,
              database: model.table_metadata[0].database_connections[0].database
            } : null,
            columns: (model.table_metadata[0].column_metadata || []).map((col: any) => ({
              name: col.column_name,
              dataType: col.data_type,
              isNullable: col.is_nullable,
              description: col.description
            }))
          } : null,
          createdAt: model.created_at,
          updatedAt: model.updated_at
        };

        const result = {
          message: `Details for dbt model "${model.name}"`,
          model: formattedModel
        };

        const totalDuration = Date.now() - toolStartTime;
        console.log('✅ [TOOL] getDbtModelDetails completed successfully:', {
          toolId,
          duration: `${totalDuration}ms`,
          modelName: model.name,
          repository: model.repository,
          hasSQL: !!model.raw_sql,
          sqlLength: model.raw_sql?.length || 0,
          hasLinkedTable: !!model.table_metadata,
          dependencyCount: dependencies.length,
          resultSize: JSON.stringify(result).length
        });

        return result;

      } catch (error) {
        const totalDuration = Date.now() - toolStartTime;
        console.error('❌ [TOOL] getDbtModelDetails failed:', {
          toolId,
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          duration: `${totalDuration}ms`,
          modelName,
          repository
        });
        throw new Error(`Failed to get dbt model details: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    },
  }),
};

// Helper function to extract table references from SQL
function extractTableReferences(sql: string): string[] {
  if (!sql) return [];
  
  // Simple regex to find table references after FROM and JOIN clauses
  const tableRegex = /(?:from|join)\s+([a-zA-Z_][a-zA-Z0-9_]*(?:\.[a-zA-Z_][a-zA-Z0-9_]*)?)/gi;
  const matches = [];
  let match;
  
  while ((match = tableRegex.exec(sql)) !== null) {
    matches.push(match[1]);
  }
  
  return [...new Set(matches)]; // Remove duplicates
}

// Helper function to calculate SQL complexity
function calculateSQLComplexity(sql: string): string {
  if (!sql) return 'unknown';
  
  const lines = sql.split('\n').filter(line => line.trim().length > 0).length;
  const hasMultipleJoins = (sql.match(/\bjoin\b/gi) || []).length > 2;
  const hasSubqueries = sql.includes('(') && sql.includes('select');
  const hasCTE = /\bwith\b/i.test(sql);
  const hasWindowFunctions = /\bover\s*\(/i.test(sql);
  
  if (lines > 100 || hasWindowFunctions || (hasSubqueries && hasMultipleJoins)) {
    return 'high';
  } else if (lines > 30 || hasCTE || hasMultipleJoins) {
    return 'medium';
  } else {
    return 'low';
  }
} 