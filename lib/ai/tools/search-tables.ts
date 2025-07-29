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

export const searchTablesTools = {
  searchTablesByName: tool({
    description: 'Search tables by name across databases. Returns table metadata including row counts and descriptions.',
    parameters: z.object({
      tableName: z.string().describe('Table name to search (supports partial matches)'),
      exactMatch: z.boolean().optional().describe('Exact match only (default: false)'),
    }),
    execute: async ({ tableName, exactMatch = false }: any) => {
      const toolStartTime = Date.now();
      const toolId = Math.random().toString(36).substring(7);
      
      console.log('🔍 [TOOL] searchTablesByName started:', {
        toolId,
        tableName,
        exactMatch,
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

        const searchPattern = exactMatch ? tableName : `%${tableName}%`;
        console.log('🔎 [TOOL] Searching tables with pattern:', { searchPattern, exactMatch });
        
        const queryStartTime = Date.now();
        
        const { data: tables, error } = await supabaseAdmin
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
            )
          `)
          .ilike('table_name', searchPattern)
          .eq('database_connections.user_id', user.id)
          .order('schema_name')
          .order('table_name');

        const queryDuration = Date.now() - queryStartTime;
        console.log('📊 [TOOL] Database query completed:', { 
          duration: `${queryDuration}ms`,
          resultCount: tables?.length || 0,
          hasError: !!error
        });

        if (error) {
          console.error('❌ [TOOL] Database error:', error);
          throw new Error('Failed to search tables');
        }

        if (!tables || tables.length === 0) {
          const noResultsMessage = `No tables found matching "${tableName}"`;
          console.log('📭 [TOOL] No results found:', { tableName, searchPattern });
          
          const result = {
            message: noResultsMessage,
            tables: []
          };
          
          const totalDuration = Date.now() - toolStartTime;
          console.log('✅ [TOOL] searchTablesByName completed (no results):', {
            toolId,
            duration: `${totalDuration}ms`,
            resultSize: JSON.stringify(result).length
          });
          
          return result;
        }

        console.log('🔄 [TOOL] Formatting table results:', { tableCount: tables.length });

        // Format the results
        const formattedTables = tables.map((table: any) => ({
          tableName: table.table_name,
          schemaName: table.schema_name,
          tableType: table.table_type,
          rowCount: table.row_count ? Number(table.row_count) : null,
          sizeBytes: table.size_bytes ? Number(table.size_bytes) : null,
          description: table.description,
          isUsedInDbt: table.is_used_in_dbt,
          isSourceTable: table.is_source_table,
          database: {
            name: table.database_connections.name,
            host: table.database_connections.host,
            database: table.database_connections.database
          }
        }));

        const result = {
          message: `Found ${formattedTables.length} table(s) matching "${tableName}"`,
          tables: formattedTables
        };

        const totalDuration = Date.now() - toolStartTime;
        console.log('✅ [TOOL] searchTablesByName completed successfully:', {
          toolId,
          duration: `${totalDuration}ms`,
          resultCount: formattedTables.length,
          resultSize: JSON.stringify(result).length,
          tableNames: formattedTables.map(t => t.tableName),
          schemas: [...new Set(formattedTables.map(t => t.schemaName))],
          databases: [...new Set(formattedTables.map(t => t.database.name))]
        });

        return result;

      } catch (error) {
        const totalDuration = Date.now() - toolStartTime;
        console.error('❌ [TOOL] searchTablesByName failed:', {
          toolId,
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          duration: `${totalDuration}ms`,
          tableName,
          exactMatch
        });
        throw new Error(`Failed to search tables: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    },
  } as any),

  listAllTables: tool({
    description: 'List all tables across databases with basic metadata. Useful for data overview.',
    parameters: z.object({
      schemaFilter: z.string().optional().describe('Filter by schema name (optional)'),
      tableType: z.enum(['base_table', 'view', 'materialized_view']).optional().describe('Filter by table type (optional)'),
      limit: z.number().optional().describe('Limit results (default: 50, max: 200)'),
    }),
    execute: async ({ schemaFilter, tableType, limit = 50 }: any) => {
      const toolStartTime = Date.now();
      const toolId = Math.random().toString(36).substring(7);
      
      console.log('📋 [TOOL] listAllTables started:', {
        toolId,
        schemaFilter,
        tableType,
        limit,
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

        // Ensure limit is reasonable
        const queryLimit = Math.min(limit, 200);
        console.log('🔢 [TOOL] Applied query limit:', { originalLimit: limit, queryLimit });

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
            )
          `)
          .eq('database_connections.user_id', user.id)
          .order('schema_name')
          .order('table_name')
          .limit(queryLimit);

        if (schemaFilter) {
          query = query.ilike('schema_name', schemaFilter);
          console.log('🔍 [TOOL] Added schema filter:', schemaFilter);
        }

        if (tableType) {
          query = query.eq('table_type', tableType);
          console.log('🔍 [TOOL] Added table type filter:', tableType);
        }

        const queryStartTime = Date.now();
        const { data: tables, error } = await query;
        const queryDuration = Date.now() - queryStartTime;
        
        console.log('📊 [TOOL] Database query completed:', { 
          duration: `${queryDuration}ms`,
          resultCount: tables?.length || 0,
          hasError: !!error,
          filters: { schemaFilter, tableType, limit: queryLimit }
        });

        if (error) {
          console.error('❌ [TOOL] Database error:', error);
          throw new Error('Failed to list tables');
        }

        if (!tables || tables.length === 0) {
          const noResultsMessage = 'No tables found with the specified criteria';
          console.log('📭 [TOOL] No results found:', { schemaFilter, tableType, queryLimit });
          
          const result = {
            message: noResultsMessage,
            tables: [],
            filters: { schemaFilter, tableType, limit: queryLimit }
          };
          
          const totalDuration = Date.now() - toolStartTime;
          console.log('✅ [TOOL] listAllTables completed (no results):', {
            toolId,
            duration: `${totalDuration}ms`
          });
          
          return result;
        }

        console.log('🔄 [TOOL] Organizing tables by database and schema...');

        // Group by database and schema for better organization
        const tablesByDatabase = tables.reduce((acc: any, table: any) => {
          const dbKey = `${table.database_connections[0]?.name} (${table.database_connections[0]?.database})`;
          const schemaKey = table.schema_name;
          
          if (!acc[dbKey]) {
            acc[dbKey] = {};
          }
          
          if (!acc[dbKey][schemaKey]) {
            acc[dbKey][schemaKey] = [];
          }
          
          acc[dbKey][schemaKey].push({
            tableName: table.table_name,
            tableType: table.table_type,
            rowCount: table.row_count ? Number(table.row_count) : null,
            sizeBytes: table.size_bytes ? Number(table.size_bytes) : null,
            description: table.description,
            isUsedInDbt: table.is_used_in_dbt,
            isSourceTable: table.is_source_table
          });
          
          return acc;
        }, {});

        const result = {
          message: `Found ${tables.length} table(s)${limit < tables.length ? ' (limited)' : ''}`,
          tablesByDatabase,
          totalCount: tables.length,
          filters: { schemaFilter, tableType, limit: queryLimit }
        };

        const totalDuration = Date.now() - toolStartTime;
        console.log('✅ [TOOL] listAllTables completed successfully:', {
          toolId,
          duration: `${totalDuration}ms`,
          resultCount: tables.length,
          resultSize: JSON.stringify(result).length,
          databaseCount: Object.keys(tablesByDatabase).length,
          schemaCount: Object.values(tablesByDatabase).reduce((sum: number, db: any) => sum + Object.keys(db).length, 0),
          filters: { schemaFilter, tableType, limit: queryLimit }
        });

        return result;

      } catch (error) {
        const totalDuration = Date.now() - toolStartTime;
        console.error('❌ [TOOL] listAllTables failed:', {
          toolId,
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          duration: `${totalDuration}ms`,
          schemaFilter,
          tableType,
          limit
        });
        throw new Error(`Failed to list tables: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    },
  } as any),
}; 