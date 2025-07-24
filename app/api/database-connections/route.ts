import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { prisma } from '@/lib/prisma';
import { encryptPassword, decryptPassword, validateDatabaseConnection } from '@/lib/encryption';
import { supabaseAdmin } from '@/lib/supabase';

// Ensure user exists in database
async function ensureUser(clerkUserId: string, email?: string, name?: string) {
  const { data: existingUser } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('clerk_id', clerkUserId)
    .single();

  if (existingUser) {
    return existingUser;
  }

  const { data: newUser, error } = await supabaseAdmin
    .from('users')
    .insert({
      clerk_id: clerkUserId,
      email,
      name,
    })
    .select('id')
    .single();

  if (error) {
    console.error('Error creating user:', error);
    throw new Error('Failed to create user');
  }

  return newUser;
}

// GET - List all database connections for the user
export async function GET(request: NextRequest) {
  try {
    const { userId: clerkUserId } = await auth();
    
    if (!clerkUserId) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    // Ensure user exists
    const user = await ensureUser(clerkUserId);

    // Fetch connections using Supabase (for now, until we fully migrate to Prisma)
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
        created_at,
        updated_at
      `)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching connections:', error);
      return NextResponse.json(
        { error: 'Failed to fetch database connections' },
        { status: 500 }
      );
    }

    return NextResponse.json({ connections: connections || [] });
  } catch (error: any) {
    console.error('Error in GET /api/database-connections:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    );
  }
}

// POST - Create a new database connection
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
    const { name, host, port, database, username, password, schema, sslMode } = body;

    // Validate connection details
    const validation = validateDatabaseConnection({
      host,
      port: parseInt(port),
      database,
      username,
      password,
      schema,
      sslMode
    });

    if (!validation.isValid) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.errors },
        { status: 400 }
      );
    }

    // Ensure user exists
    const user = await ensureUser(clerkUserId);

    // Encrypt the password
    const encryptedPassword = encryptPassword(password);

    // Create the connection
    const { data: connection, error } = await supabaseAdmin
      .from('database_connections')
      .insert({
        user_id: user.id,
        name,
        host,
        port: parseInt(port),
        database,
        username,
        encrypted_password: encryptedPassword,
        schema: schema || 'public',
        ssl_mode: sslMode || 'prefer'
      })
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
        created_at,
        updated_at
      `)
      .single();

    if (error) {
      console.error('Error creating connection:', error);
      return NextResponse.json(
        { error: 'Failed to create database connection' },
        { status: 500 }
      );
    }

    return NextResponse.json({ 
      connection,
      message: 'Database connection created successfully'
    });
  } catch (error: any) {
    console.error('Error in POST /api/database-connections:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    );
  }
}

// DELETE - Delete a database connection
export async function DELETE(request: NextRequest) {
  try {
    const { userId: clerkUserId } = await auth();
    
    if (!clerkUserId) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const connectionId = searchParams.get('id');

    if (!connectionId) {
      return NextResponse.json(
        { error: 'Connection ID is required' },
        { status: 400 }
      );
    }

    // Ensure user exists
    const user = await ensureUser(clerkUserId);

    // Delete the connection (and cascade to related metadata)
    const { error } = await supabaseAdmin
      .from('database_connections')
      .delete()
      .eq('id', connectionId)
      .eq('user_id', user.id);

    if (error) {
      console.error('Error deleting connection:', error);
      return NextResponse.json(
        { error: 'Failed to delete database connection' },
        { status: 500 }
      );
    }

    return NextResponse.json({ 
      message: 'Database connection deleted successfully'
    });
  } catch (error: any) {
    console.error('Error in DELETE /api/database-connections:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    );
  }
} 