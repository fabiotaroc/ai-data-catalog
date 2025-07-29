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

export const searchColumnsTools = {
  searchColumnsByName: tool({
    description: 'Search columns by name across databases. Returns column types, tables, and metadata.',
    parameters: z.object({
      columnName: z.string().describe('Column name to search (supports partial matches)'),
      exactMatch: z.boolean().optional().describe('Exact match only (default: false)'),
    }),
    execute: async ({ columnName, exactMatch = false }: any) => {
      const toolStartTime = Date.now();
      const toolId = Math.random().toString(36).substring(7);
      
      console.log('🔍 [TOOL] searchColumnsByName started:', {
        toolId,
        columnName,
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

        // Search for columns with the given name
        const searchPattern = exactMatch ? columnName : `%${columnName}%`;
        console.log('🔎 [TOOL] Searching columns with pattern:', { searchPattern, exactMatch });
        
        const queryStartTime = Date.now();
        
        const { data: columns, error } = await supabaseAdmin
          .from('column_metadata')
          .select(`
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
            null_count,
            table_metadata!inner(
              id,
              table_name,
              schema_name,
              table_type,
              row_count,
              size_bytes,
              description,
              database_connections!inner(
                id,
                name,
                host,
                database
              )
            )
          `)
          .ilike('column_name', searchPattern)
          .eq('table_metadata.database_connections.user_id', user.id);

        const queryDuration = Date.now() - queryStartTime;
        console.log('📊 [TOOL] Database query completed:', { 
          duration: `${queryDuration}ms`,
          resultCount: columns?.length || 0,
          hasError: !!error
        });

        if (error) {
          console.error('❌ [TOOL] Database error:', error);
          throw new Error('Failed to search columns');
        }

        if (!columns || columns.length === 0) {
          const noResultsMessage = `No columns found matching "${columnName}"`;
          console.log('📭 [TOOL] No results found:', { columnName, searchPattern });
          
          const result = {
            message: noResultsMessage,
            columns: []
          };
          
          const totalDuration = Date.now() - toolStartTime;
          console.log('✅ [TOOL] searchColumnsByName completed (no results):', {
            toolId,
            duration: `${totalDuration}ms`,
            resultSize: JSON.stringify(result).length
          });
          
          return result;
        }

        console.log('🔄 [TOOL] Formatting results:', { columnCount: columns.length });
        
        // Format the results
        const formattedColumns = columns.map((col: any) => ({
          columnName: col.column_name,
          dataType: col.data_type,
          isNullable: col.is_nullable,
          characterMaxLength: col.character_maximum_length,
          numericPrecision: col.numeric_precision,
          numericScale: col.numeric_scale,
          columnDefault: col.column_default,
          description: col.description,
          distinctCount: col.distinct_count,
          nullCount: col.null_count,
          ordinalPosition: col.ordinal_position,
          table: {
            name: col.table_metadata.table_name,
            schema: col.table_metadata.schema_name,
            type: col.table_metadata.table_type,
            rowCount: col.table_metadata.row_count,
            description: col.table_metadata.description,
            database: {
              name: col.table_metadata.database_connections[0]?.name,
              host: col.table_metadata.database_connections[0]?.host,
              database: col.table_metadata.database_connections[0]?.database
            }
          }
        }));

        const result = {
          message: `Found ${formattedColumns.length} column(s) matching "${columnName}"`,
          columns: formattedColumns
        };

        const totalDuration = Date.now() - toolStartTime;
        console.log('✅ [TOOL] searchColumnsByName completed successfully:', {
          toolId,
          duration: `${totalDuration}ms`,
          resultCount: formattedColumns.length,
          resultSize: JSON.stringify(result).length,
          columnNames: formattedColumns.map(c => c.columnName),
          tables: [...new Set(formattedColumns.map(c => `${c.table.schema}.${c.table.name}`))]
        });

        return result;

      } catch (error) {
        const totalDuration = Date.now() - toolStartTime;
        console.error('❌ [TOOL] searchColumnsByName failed:', {
          toolId,
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          duration: `${totalDuration}ms`,
          columnName,
          exactMatch
        });
        throw new Error(`Failed to search columns: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    },
  }),

  getColumnsByTable: tool({
    description: 'Get all columns for a specific table with metadata and data types.',
    parameters: z.object({
      tableName: z.string().describe('Table name'),
      schemaName: z.string().optional().describe('Schema name (optional)'),
    }),
    execute: async ({ tableName, schemaName }: any) => {
      const toolStartTime = Date.now();
      const toolId = Math.random().toString(36).substring(7);
      
      console.log('📊 [TOOL] getColumnsByTable started:', {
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

        console.log('🔎 [TOOL] Building table query:', { tableName, schemaName });
        
        // Build the query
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
          .ilike('table_name', tableName)
          .eq('database_connections.user_id', user.id);

        if (schemaName) {
          query = query.ilike('schema_name', schemaName);
          console.log('🔍 [TOOL] Added schema filter:', schemaName);
        }

        const queryStartTime = Date.now();
        const { data: tables, error } = await query;
        const queryDuration = Date.now() - queryStartTime;
        
        console.log('📊 [TOOL] Table query completed:', { 
          duration: `${queryDuration}ms`,
          resultCount: tables?.length || 0,
          hasError: !!error
        });

        if (error) {
          console.error('❌ [TOOL] Database error:', error);
          throw new Error('Failed to get table columns');
        }

        if (!tables || tables.length === 0) {
          const noResultsMessage = `No table found matching "${tableName}"${schemaName ? ` in schema "${schemaName}"` : ''}`;
          console.log('📭 [TOOL] No tables found:', { tableName, schemaName });
          
          const result = {
            message: noResultsMessage,
            tables: []
          };
          
          const totalDuration = Date.now() - toolStartTime;
          console.log('✅ [TOOL] getColumnsByTable completed (no results):', {
            toolId,
            duration: `${totalDuration}ms`
          });
          
          return result;
        }

        console.log('🔄 [TOOL] Formatting table results:', { tableCount: tables.length });

        // Format the results
        const formattedTables = tables.map((table: any) => ({
          tableName: table.table_name,
          schemaName: table.schema_name,
          tableType: table.table_type,
          rowCount: table.row_count,
          sizeBytes: table.size_bytes,
          description: table.description,
          database: {
            name: table.database_connections[0]?.name,
            host: table.database_connections[0]?.host,
            database: table.database_connections[0]?.database
          },
          columns: (table.column_metadata || [])
            .sort((a: any, b: any) => a.ordinal_position - b.ordinal_position)
            .map((col: any) => ({
              name: col.column_name,
              ordinalPosition: col.ordinal_position,
              dataType: col.data_type,
              characterMaxLength: col.character_maximum_length,
              numericPrecision: col.numeric_precision,
              numericScale: col.numeric_scale,
              isNullable: col.is_nullable,
              columnDefault: col.column_default,
              description: col.description,
              distinctCount: col.distinct_count,
              nullCount: col.null_count
            }))
        }));

        const result = {
          message: `Found ${formattedTables.length} table(s) matching "${tableName}"`,
          tables: formattedTables
        };

        const totalDuration = Date.now() - toolStartTime;
        console.log('✅ [TOOL] getColumnsByTable completed successfully:', {
          toolId,
          duration: `${totalDuration}ms`,
          resultCount: formattedTables.length,
          resultSize: JSON.stringify(result).length,
          tables: formattedTables.map(t => `${t.schemaName}.${t.tableName}`),
          totalColumns: formattedTables.reduce((sum, t) => sum + t.columns.length, 0)
        });

        return result;

      } catch (error) {
        const totalDuration = Date.now() - toolStartTime;
        console.error('❌ [TOOL] getColumnsByTable failed:', {
          toolId,
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          duration: `${totalDuration}ms`,
          tableName,
          schemaName
        });
        throw new Error(`Failed to get table columns: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    },
  }),
}; 