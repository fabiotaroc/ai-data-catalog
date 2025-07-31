import { auth } from '@clerk/nextjs/server';
import { createClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import { getUserId } from '@/lib/user-utils';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// GET /api/chats - Get all chat sessions for the authenticated user
export async function GET() {
  try {
    const { userId } = await auth();
    
    if (!userId) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }), 
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Get or create the user's UUID from their Clerk ID
    const userUuid = await getUserId(userId);
    
    if (!userUuid) {
      return new Response(
        JSON.stringify({ error: 'User not found' }), 
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Get all chat sessions for this user, ordered by most recent
    const { data: sessions, error: sessionsError } = await supabase
      .from('chat_sessions')
      .select('id, title, created_at')
      .eq('user_id', userUuid)
      .order('created_at', { ascending: false });

    if (sessionsError) {
      console.error('Error fetching chat sessions:', sessionsError);
      return new Response(
        JSON.stringify({ error: 'Failed to fetch chat sessions' }), 
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ sessions: sessions || [] }), 
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Unexpected error in GET /api/chats:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }), 
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}

// POST /api/chats - Create a new chat session
export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    
    if (!userId) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }), 
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const { title } = await req.json();

    if (!title || typeof title !== 'string') {
      return new Response(
        JSON.stringify({ error: 'Title is required' }), 
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Get or create the user's UUID from their Clerk ID
    const userUuid = await getUserId(userId);
    
    if (!userUuid) {
      return new Response(
        JSON.stringify({ error: 'User not found' }), 
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Create new chat session
    const { data: session, error: sessionError } = await supabase
      .from('chat_sessions')
      .insert({
        user_id: userUuid,
        title: title.trim()
      })
      .select('id, title, created_at')
      .single();

    if (sessionError) {
      console.error('Error creating chat session:', sessionError);
      return new Response(
        JSON.stringify({ error: 'Failed to create chat session' }), 
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ session }), 
      { status: 201, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Unexpected error in POST /api/chats:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }), 
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}