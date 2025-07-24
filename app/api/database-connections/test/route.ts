import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { Client } from 'pg';
import { decryptPassword } from '@/lib/encryption';
import { supabaseAdmin } from '@/lib/supabase';

// Ensure user exists in database
async function ensureUser(clerkUserId: string) {
  const { data: existingUser } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('clerk_id', clerkUserId)
    .single();

  if (existingUser) {
    return existingUser;
  }

  throw new Error('User not found');
}

// POST - Test a database connection
export async function POST(request: NextRequest) {
  try {
    const { userId: clerkUserId } = await auth();
    
    if (!clerkUserId) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { connectionId, connectionData } = body;

    // Ensure user exists
    const user = await ensureUser(clerkUserId);

    let testConnection: any;

    if (connectionId) {
      // Test existing connection
      const { data: connection, error } = await supabaseAdmin
        .from('database_connections')
        .select('*')
        .eq('id', connectionId)
        .eq('user_id', user.id)
        .single();

      if (error || !connection) {
        return NextResponse.json(
          { error: 'Connection not found' },
          { status: 404 }
        );
      }

      testConnection = {
        host: connection.host,
        port: connection.port,
        database: connection.database,
        user: connection.username,
        password: decryptPassword(connection.encrypted_password),
        ssl: connection.ssl_mode !== 'disable'
      };
    } else if (connectionData) {
      // Test new connection data
      testConnection = {
        host: connectionData.host,
        port: connectionData.port,
        database: connectionData.database,
        user: connectionData.username,
        password: connectionData.password,
        ssl: connectionData.sslMode !== 'disable'
      };
    } else {
      return NextResponse.json(
        { error: 'Either connectionId or connectionData is required' },
        { status: 400 }
      );
    }

    // Test the connection
    const client = new Client(testConnection);
    
    try {
      await client.connect();
      
      // Test with a simple query
      const result = await client.query('SELECT version() as version, current_database() as database');
      
      await client.end();

      // Update last_tested timestamp if testing existing connection
      if (connectionId) {
        await supabaseAdmin
          .from('database_connections')
          .update({ last_tested: new Date().toISOString() })
          .eq('id', connectionId)
          .eq('user_id', user.id);
      }

      return NextResponse.json({
        success: true,
        message: 'Connection successful',
        details: {
          version: result.rows[0]?.version,
          database: result.rows[0]?.database
        }
      });
    } catch (dbError: any) {
      await client.end().catch(() => {}); // Cleanup on error
      
      return NextResponse.json({
        success: false,
        error: 'Connection failed',
        details: dbError.message
      }, { status: 400 });
    }
  } catch (error: any) {
    console.error('Error in POST /api/database-connections/test:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    );
  }
} 