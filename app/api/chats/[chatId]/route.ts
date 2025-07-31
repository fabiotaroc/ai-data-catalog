import { auth } from '@clerk/nextjs/server';
import { createClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import { getUserId } from '@/lib/user-utils';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// GET /api/chats/[chatId] - Get all messages for a specific chat session
export async function GET(
  req: NextRequest,
  context: any
) {
  try {
    const { chatId } = await context.params;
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

    // Verify the chat session belongs to this user
    const { data: sessionData, error: sessionError } = await supabase
      .from('chat_sessions')
      .select('id, title')
      .eq('id', chatId)
      .eq('user_id', userUuid)
      .single();

    if (sessionError || !sessionData) {
      return new Response(
        JSON.stringify({ error: 'Chat session not found' }), 
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Get all messages for this chat session, ordered by creation time
    const { data: messages, error: messagesError } = await supabase
      .from('chat_messages')
      .select('id, role, content, metadata, created_at')
      .eq('session_id', chatId)
      .order('created_at', { ascending: true });

    if (messagesError) {
      console.error('Error fetching chat messages:', messagesError);
      return new Response(
        JSON.stringify({ error: 'Failed to fetch chat messages' }), 
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ 
        session: sessionData,
        messages: messages || [] 
      }), 
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Unexpected error in GET /api/chats/[chatId]:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }), 
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}

// DELETE /api/chats/[chatId] - Delete a chat session and all its messages
export async function DELETE(
  req: NextRequest,
  context: any
) {
  try {
    const { chatId } = await context.params;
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

    // Delete the chat session (messages will be deleted automatically due to CASCADE)
    const { error: deleteError } = await supabase
      .from('chat_sessions')
      .delete()
      .eq('id', chatId)
      .eq('user_id', userUuid);

    if (deleteError) {
      console.error('Error deleting chat session:', deleteError);
      return new Response(
        JSON.stringify({ error: 'Failed to delete chat session' }), 
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ success: true }), 
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Unexpected error in DELETE /api/chats/[chatId]:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }), 
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}