import { tool } from 'ai';
import { z } from 'zod';
import { auth } from '@clerk/nextjs/server';
import { supabaseAdmin } from '@/lib/supabase';
import { Client } from 'pg';
import { decryptPassword } from '@/lib/encryption';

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

// SQL safety validation
function validateSQLSafety(sql: string): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];
  const sqlLower = sql.toLowerCase().trim();
  
  // Block potentially dangerous operations
  const dangerousPatterns = [
    /\bdrop\s+/i,
    /\bdelete\s+/i,
    /\btruncate\s+/i,
    /\binsert\s+/i,
    /\bupdate\s+/i,
    /\balter\s+/i,
    /\bcreate\s+/i,
    /\bgrant\s+/i,
    /\brevoke\s+/i,
    /\bexec\s+/i,
    /\bexecute\s+/i,
    /\bcall\s+/i,
    /\bdo\s+\$\$/i,
    /\bpg_sleep\s*\(/i,
    /\bpg_read_file\s*\(/i,
    /\bpg_write_file\s*\(/i,
    /\bcopy\s+/i,
    /\\\\/i, // Backslash commands
  ];

  for (const pattern of dangerousPatterns) {
    if (pattern.test(sqlLower)) {
      errors.push(`Potentially dangerous SQL operation detected: ${pattern.source}`);
    }
  }

  // Must be a SELECT statement or common read-only operations
  if (!sqlLower.startsWith('select') && 
      !sqlLower.startsWith('with') && 
      !sqlLower.startsWith('show') &&
      !sqlLower.startsWith('describe') &&
      !sqlLower.startsWith('explain')) {
    errors.push('Only SELECT, WITH, SHOW, DESCRIBE, and EXPLAIN statements are allowed');
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

export const executeSQLTools = {
  executeSQL: tool({
    description: 'Execute SQL queries directly on user databases for data exploration and analysis. Only read-only queries (SELECT, WITH, SHOW, DESCRIBE, EXPLAIN) are allowed. Use this to explore table contents, find specific data, analyze patterns, or get detailed information that metadata alone cannot provide.',
    parameters: z.object({
      sql: z.string().describe('SQL query to execute (must be read-only: SELECT, WITH, SHOW, DESCRIBE, or EXPLAIN)'),
      connectionName: z.string().optional().describe('Name of database connection to use. If not provided, will use the first available connection.'),
      maxRows: z.number().optional().default(100).describe('Maximum number of rows to return (default: 100, max: 1000)'),
      includeMetadata: z.boolean().optional().default(true).describe('Include column metadata in results'),
    }),
    execute: async ({ sql, connectionName, maxRows = 100, includeMetadata = true }) => {
      const toolStartTime = Date.now();
      const toolId = Math.random().toString(36).substring(7);
      
      console.log('🔍 [TOOL] executeSQL started:', {
        toolId,
        sqlPreview: sql.slice(0, 100) + (sql.length > 100 ? '...' : ''),
        connectionName,
        maxRows,
        includeMetadata,
        timestamp: new Date().toISOString()
      });
      
      try {
        // Validate max rows limit
        const rowLimit = Math.min(maxRows, 1000);
        
        // Validate SQL safety
        const sqlValidation = validateSQLSafety(sql);
        if (!sqlValidation.isValid) {
          const errorMessage = `SQL validation failed: ${sqlValidation.errors.join(', ')}`;
          console.error('❌ [TOOL] SQL validation failed:', sqlValidation.errors);
          throw new Error(errorMessage);
        }
        
        console.log('🔐 [TOOL] Getting authentication...');
        const { userId: clerkUserId } = await auth();
        
        if (!clerkUserId) {
          console.error('❌ [TOOL] Authentication failed - no user ID');
          throw new Error('Authentication required');
        }

        console.log('👤 [TOOL] Authenticated user:', clerkUserId);
        const user = await ensureUser(clerkUserId);

        // Get database connection
        console.log('🔎 [TOOL] Finding database connection...');
        let query = supabaseAdmin
          .from('database_connections')
          .select('*')
          .eq('user_id', user.id)
          .eq('is_active', true);

        if (connectionName) {
          query = query.eq('name', connectionName);
        }

        const { data: connections, error: connectionError } = await query.order('created_at', { ascending: false });

        if (connectionError || !connections || connections.length === 0) {
          const errorMessage = connectionName 
            ? `Database connection "${connectionName}" not found or inactive`
            : 'No active database connections found';
          console.error('❌ [TOOL] Connection error:', errorMessage);
          throw new Error(errorMessage);
        }

        const connection = connections[0];
        console.log('✅ [TOOL] Using connection:', { 
          name: connection.name, 
          host: connection.host, 
          database: connection.database 
        });

        // Add LIMIT clause if not present
        let finalSQL = sql.trim();
        if (!finalSQL.toLowerCase().includes('limit ') && 
            (finalSQL.toLowerCase().startsWith('select') || finalSQL.toLowerCase().startsWith('with'))) {
          finalSQL += ` LIMIT ${rowLimit}`;
        }

        console.log('🔍 [TOOL] Final SQL:', { 
          sql: finalSQL.slice(0, 200) + (finalSQL.length > 200 ? '...' : ''),
          estimatedLength: finalSQL.length 
        });

        // Connect to user's database
        const client = new Client({
          host: connection.host,
          port: connection.port,
          database: connection.database,
          user: connection.username,
          password: decryptPassword(connection.encrypted_password),
          ssl: connection.ssl_mode !== 'disable',
          query_timeout: 30000, // 30 second timeout
          connectionTimeoutMillis: 10000, // 10 second connection timeout
        });

        let queryResult;
        const queryStartTime = Date.now();

        try {
          await client.connect();
          console.log('🔗 [TOOL] Connected to database');
          
          queryResult = await client.query(finalSQL);
          
          const queryDuration = Date.now() - queryStartTime;
          console.log('📊 [TOOL] Query executed successfully:', { 
            duration: `${queryDuration}ms`,
            rowCount: queryResult.rowCount,
            columnCount: queryResult.fields?.length || 0
          });

        } finally {
          await client.end();
          console.log('🔌 [TOOL] Database connection closed');
        }

        // Process results
        const rows = queryResult.rows || [];
        const fields = queryResult.fields || [];
        
        // Format column metadata if requested
        let columnInfo = undefined;
        if (includeMetadata && fields.length > 0) {
          columnInfo = fields.map(field => ({
            name: field.name,
            type: field.dataTypeID,
            typeName: getPostgresTypeName(field.dataTypeID),
            nullable: true, // pg doesn't provide this in basic query result
          }));
        }

        // Format the response
        const result = {
          success: true,
          message: `Query executed successfully. Retrieved ${rows.length} row(s) from ${connection.name}.${connection.database}`,
          data: {
            rows,
            rowCount: rows.length,
            totalRowsAffected: queryResult.rowCount,
            columns: columnInfo,
            executionTime: Date.now() - queryStartTime,
            connection: {
              name: connection.name,
              host: connection.host,
              database: connection.database,
              schema: connection.schema
            },
            query: {
              original: sql,
              executed: finalSQL,
              wasLimited: finalSQL !== sql
            }
          }
        };

        const totalDuration = Date.now() - toolStartTime;
        console.log('✅ [TOOL] executeSQL completed successfully:', {
          toolId,
          duration: `${totalDuration}ms`,
          rowCount: rows.length,
          columnCount: fields.length,
          resultSize: JSON.stringify(result).length,
          connectionUsed: connection.name
        });

        return result;

      } catch (error) {
        const totalDuration = Date.now() - toolStartTime;
        console.error('❌ [TOOL] executeSQL failed:', {
          toolId,
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          duration: `${totalDuration}ms`,
          sqlPreview: sql.slice(0, 100),
          connectionName
        });
        
        // Return structured error response
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error occurred',
          message: `Failed to execute SQL query: ${error instanceof Error ? error.message : 'Unknown error'}`,
          data: null
        };
      }
    },
  }),

  listDatabaseConnections: tool({
    description: 'List all available database connections for the user to help choose which connection to use for SQL execution.',
    parameters: z.object({}),
    execute: async () => {
      const toolStartTime = Date.now();
      const toolId = Math.random().toString(36).substring(7);
      
      console.log('📋 [TOOL] listDatabaseConnections started:', {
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

        // Get all database connections
        const { data: connections, error } = await supabaseAdmin
          .from('database_connections')
          .select(`
            id,
            name,
            host,
            port,
            database,
            username,
            schema,
            ssl_mode,
            is_active,
            last_tested,
            last_sync,
            created_at
          `)
          .eq('user_id', user.id)
          .order('name');

        if (error) {
          console.error('❌ [TOOL] Database error:', error);
          throw new Error('Failed to list database connections');
        }

        const result = {
          message: `Found ${connections?.length || 0} database connection(s)`,
          connections: (connections || []).map(conn => ({
            name: conn.name,
            host: conn.host,
            port: conn.port,
            database: conn.database,
            username: conn.username,
            schema: conn.schema,
            sslMode: conn.ssl_mode,
            isActive: conn.is_active,
            lastTested: conn.last_tested,
            lastSync: conn.last_sync,
            createdAt: conn.created_at
          }))
        };

        const totalDuration = Date.now() - toolStartTime;
        console.log('✅ [TOOL] listDatabaseConnections completed successfully:', {
          toolId,
          duration: `${totalDuration}ms`,
          connectionCount: connections?.length || 0
        });

        return result;

      } catch (error) {
        const totalDuration = Date.now() - toolStartTime;
        console.error('❌ [TOOL] listDatabaseConnections failed:', {
          toolId,
          error: error instanceof Error ? error.message : 'Unknown error',
          duration: `${totalDuration}ms`
        });
        throw new Error(`Failed to list database connections: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    },
  }),
};

// Helper function to get PostgreSQL type names
function getPostgresTypeName(typeId: number): string {
  const typeMap: Record<number, string> = {
    16: 'boolean',
    17: 'bytea',
    20: 'bigint',
    21: 'smallint',
    23: 'integer',
    25: 'text',
    700: 'real',
    701: 'double precision',
    1043: 'varchar',
    1082: 'date',
    1114: 'timestamp',
    1184: 'timestamptz',
    1700: 'numeric',
    2950: 'uuid',
    3802: 'jsonb',
    114: 'json',
  };
  
  return typeMap[typeId] || `type_${typeId}`;
} 