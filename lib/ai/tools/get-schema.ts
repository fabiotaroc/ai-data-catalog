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

export const getDatabaseSchemaTools = {
  getDatabaseOverview: tool({
    description: 'Get overview of connected databases with table counts, schemas, and statistics.',
    parameters: z.object({}),
    execute: async () => {
      const toolStartTime = Date.now();
      const toolId = Math.random().toString(36).substring(7);
      
      console.log('🏗️ [TOOL] getDatabaseOverview started:', {
        toolId,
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

        console.log('🔎 [TOOL] Querying database connections...');
        const queryStartTime = Date.now();
        
        // Get database connections with table counts
        const { data: databases, error: dbError } = await supabaseAdmin
          .from('database_connections')
          .select(`
            id,
            name,
            host,
            database,
            schema,
            is_active,
            last_sync,
            created_at
          `)
          .eq('user_id', user.id)
          .order('name');

        const queryDuration = Date.now() - queryStartTime;
        console.log('📊 [TOOL] Database connections query completed:', { 
          duration: `${queryDuration}ms`,
          resultCount: databases?.length || 0,
          hasError: !!dbError
        });

        if (dbError) {
          console.error('❌ [TOOL] Database connections error:', dbError);
          throw new Error('Failed to get databases');
        }

        if (!databases || databases.length === 0) {
          const noResultsMessage = 'No database connections found';
          console.log('📭 [TOOL] No database connections found');
          
          const result = {
            message: noResultsMessage,
            databases: []
          };
          
          const totalDuration = Date.now() - toolStartTime;
          console.log('✅ [TOOL] getDatabaseOverview completed (no databases):', {
            toolId,
            duration: `${totalDuration}ms`
          });
          
          return result;
        }

        console.log('🔄 [TOOL] Getting table statistics for each database...');

        // Get table statistics for each database
        const databasesWithStats = await Promise.all(
          databases.map(async (db: any, index: number) => {
            console.log(`📈 [TOOL] Getting stats for database ${index + 1}/${databases.length}: ${db.name}`);
            
            const { data: tableStats, error } = await supabaseAdmin
              .from('table_metadata')
              .select(`
                schema_name,
                table_type,
                row_count,
                size_bytes
              `)
              .eq('database_connection_id', db.id);

            if (error) {
              console.error(`❌ [TOOL] Error getting stats for database ${db.name}:`, error);
              return {
                ...db,
                tableCount: 0,
                schemas: [],
                totalRows: 0,
                totalSizeBytes: 0
              };
            }

            const schemas = [...new Set((tableStats || []).map((t: any) => t.schema_name))];
            const tableCount = tableStats?.length || 0;
            const totalRows = (tableStats || []).reduce((sum: number, t: any) => 
              sum + (t.row_count ? Number(t.row_count) : 0), 0
            );
            const totalSizeBytes = (tableStats || []).reduce((sum: number, t: any) => 
              sum + (t.size_bytes ? Number(t.size_bytes) : 0), 0
            );

            // Group by table type
            const tablesByType = (tableStats || []).reduce((acc: any, table: any) => {
              const type = table.table_type || 'unknown';
              acc[type] = (acc[type] || 0) + 1;
              return acc;
            }, {});

            console.log(`✅ [TOOL] Stats for ${db.name}:`, { 
              tableCount, 
              schemaCount: schemas.length, 
              totalRows, 
              totalSizeBytes 
            });

            return {
              name: db.name,
              host: db.host,
              database: db.database,
              schema: db.schema,
              isActive: db.is_active,
              lastSync: db.last_sync,
              createdAt: db.created_at,
              tableCount,
              schemas,
              schemaCount: schemas.length,
              totalRows,
              totalSizeBytes,
              tablesByType
            };
          })
        );

        // Overall statistics
        const totalTables = databasesWithStats.reduce((sum, db) => sum + db.tableCount, 0);
        const totalRows = databasesWithStats.reduce((sum, db) => sum + db.totalRows, 0);
        const totalSizeBytes = databasesWithStats.reduce((sum, db) => sum + db.totalSizeBytes, 0);

        const result = {
          message: `Found ${databases.length} database connection(s) with ${totalTables} total tables`,
          summary: {
            databaseCount: databases.length,
            totalTables,
            totalRows,
            totalSizeBytes,
            sizeMB: Math.round(totalSizeBytes / (1024 * 1024) * 100) / 100
          },
          databases: databasesWithStats
        };

        const totalDuration = Date.now() - toolStartTime;
        console.log('✅ [TOOL] getDatabaseOverview completed successfully:', {
          toolId,
          duration: `${totalDuration}ms`,
          databaseCount: databases.length,
          totalTables,
          totalRows,
          totalSizeBytes,
          resultSize: JSON.stringify(result).length
        });

        return result;

      } catch (error) {
        const totalDuration = Date.now() - toolStartTime;
        console.error('❌ [TOOL] getDatabaseOverview failed:', {
          toolId,
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          duration: `${totalDuration}ms`
        });
        throw new Error(`Failed to get database overview: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    },
  } as any),

  getSchemaDetails: tool({
    description: 'Get detailed info about a schema including all tables and column counts.',
    parameters: z.object({
      schemaName: z.string().describe('Schema name'),
      databaseName: z.string().optional().describe('Database name filter (optional)'),
    }),
    execute: async ({ schemaName, databaseName }: any) => {
      const toolStartTime = Date.now();
      const toolId = Math.random().toString(36).substring(7);
      
      console.log('🏗️ [TOOL] getSchemaDetails started:', {
        toolId,
        schemaName,
        databaseName,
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

        console.log('🔎 [TOOL] Building schema query:', { schemaName, databaseName });

        let query = supabaseAdmin
          .from('table_metadata')
          .select(`
            id,
            table_name,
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
            )
          `)
          .eq('schema_name', schemaName)
          .eq('database_connections.user_id', user.id)
          .order('table_name');

        if (databaseName) {
          query = query.ilike('database_connections.name', databaseName);
          console.log('🔍 [TOOL] Added database filter:', databaseName);
        }

        const queryStartTime = Date.now();
        const { data: tables, error } = await query;
        const queryDuration = Date.now() - queryStartTime;
        
        console.log('📊 [TOOL] Schema tables query completed:', { 
          duration: `${queryDuration}ms`,
          resultCount: tables?.length || 0,
          hasError: !!error
        });

        if (error) {
          console.error('❌ [TOOL] Database error:', error);
          throw new Error('Failed to get schema details');
        }

        if (!tables || tables.length === 0) {
          const noResultsMessage = `No tables found in schema "${schemaName}"${databaseName ? ` in database "${databaseName}"` : ''}`;
          console.log('📭 [TOOL] No tables found in schema:', { schemaName, databaseName });
          
          const result = {
            message: noResultsMessage,
            schema: null
          };
          
          const totalDuration = Date.now() - toolStartTime;
          console.log('✅ [TOOL] getSchemaDetails completed (no results):', {
            toolId,
            duration: `${totalDuration}ms`
          });
          
          return result;
        }

        console.log('🔢 [TOOL] Getting column counts for tables...');

        // Get column counts for each table
        const tablesWithColumnCounts = await Promise.all(
          tables.map(async (table: any) => {
            const { count: columnCount, error: countError } = await supabaseAdmin
              .from('column_metadata')
              .select('*', { count: 'exact' })
              .eq('table_metadata_id', table.id);

            if (countError) {
              console.error(`❌ [TOOL] Error getting column count for table ${table.table_name}:`, countError);
            }

            return {
              tableName: table.table_name,
              tableType: table.table_type,
              rowCount: table.row_count ? Number(table.row_count) : null,
              sizeBytes: table.size_bytes ? Number(table.size_bytes) : null,
              columnCount: columnCount || 0,
              description: table.description,
              isUsedInDbt: table.is_used_in_dbt,
              isSourceTable: table.is_source_table,
              database: {
                name: table.database_connections[0]?.name,
                host: table.database_connections[0]?.host,
                database: table.database_connections[0]?.database
              }
            };
          })
        );

        console.log('📊 [TOOL] Calculating schema statistics...');

        // Schema statistics
        const totalTables = tablesWithColumnCounts.length;
        const totalColumns = tablesWithColumnCounts.reduce((sum, table) => sum + table.columnCount, 0);
        const totalRows = tablesWithColumnCounts.reduce((sum, table) => sum + (table.rowCount || 0), 0);
        const totalSizeBytes = tablesWithColumnCounts.reduce((sum, table) => sum + (table.sizeBytes || 0), 0);

        // Group by table type
        const tablesByType = tablesWithColumnCounts.reduce((acc: any, table) => {
          const type = table.tableType || 'unknown';
          acc[type] = (acc[type] || 0) + 1;
          return acc;
        }, {});

        // Group by database
        const tablesByDatabase = tablesWithColumnCounts.reduce((acc: any, table) => {
          const dbName = table.database.name;
          if (!acc[dbName]) {
            acc[dbName] = [];
          }
          acc[dbName].push(table);
          return acc;
        }, {});

        const result = {
          message: `Schema "${schemaName}" contains ${totalTables} table(s) with ${totalColumns} total columns`,
          schema: {
            name: schemaName,
            statistics: {
              tableCount: totalTables,
              columnCount: totalColumns,
              totalRows,
              totalSizeBytes,
              sizeMB: Math.round(totalSizeBytes / (1024 * 1024) * 100) / 100,
              tablesByType
            },
            tablesByDatabase,
            tables: tablesWithColumnCounts
          }
        };

        const totalDuration = Date.now() - toolStartTime;
        console.log('✅ [TOOL] getSchemaDetails completed successfully:', {
          toolId,
          duration: `${totalDuration}ms`,
          schemaName,
          databaseName,
          totalTables,
          totalColumns,
          totalRows,
          resultSize: JSON.stringify(result).length
        });

        return result;

      } catch (error) {
        const totalDuration = Date.now() - toolStartTime;
        console.error('❌ [TOOL] getSchemaDetails failed:', {
          toolId,
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          duration: `${totalDuration}ms`,
          schemaName,
          databaseName
        });
        throw new Error(`Failed to get schema details: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    },
  } as any),
}; 