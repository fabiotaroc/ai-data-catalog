import { auth } from '@clerk/nextjs/server';
import { createClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import { getUserId } from '@/lib/user-utils';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// POST /api/chats/[chatId]/messages - Add messages to a chat session
export async function POST(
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

    const { messages } = await req.json();

    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Messages array is required' }), 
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

    // Verify the chat session belongs to this user
    const { data: sessionData, error: sessionError } = await supabase
      .from('chat_sessions')
      .select('id')
      .eq('id', chatId)
      .eq('user_id', userUuid)
      .single();

    if (sessionError || !sessionData) {
      return new Response(
        JSON.stringify({ error: 'Chat session not found' }), 
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Prepare messages for insertion
    const messagesToInsert = messages.map((msg: any) => ({
      session_id: chatId,
      role: msg.role,
      content: msg.content,
      metadata: msg.metadata || null
    }));

    console.log('💾 [DB] Preparing to save messages:', {
      chatId,
      messageCount: messagesToInsert.length,
      roles: messagesToInsert.map(m => m.role),
      contentPreview: messagesToInsert.map(m => m.content.slice(0, 50) + '...')
    });

    // Insert all messages
    const { data: insertedMessages, error: insertError } = await supabase
      .from('chat_messages')
      .insert(messagesToInsert)
      .select('id, role, content, metadata, created_at');

    if (insertError) {
      console.error('Error inserting chat messages:', insertError);
      return new Response(
        JSON.stringify({ error: 'Failed to save chat messages' }), 
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ messages: insertedMessages }), 
      { status: 201, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Unexpected error in POST /api/chats/[chatId]/messages:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }), 
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}