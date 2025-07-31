-- Table to store chat sessions, linking them to a user
CREATE TABLE public.chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  title TEXT NOT NULL -- Can be generated from the first message
);

-- Table to store individual messages within a session
CREATE TABLE public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.chat_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata JSONB -- Optional: for storing tool calls, token usage, etc.
);

-- ---- Indexes for better query performance ----
CREATE INDEX idx_chat_sessions_user_id ON public.chat_sessions(user_id);
CREATE INDEX idx_chat_messages_session_id ON public.chat_messages(session_id);

-- ---- Row Level Security (RLS) for data protection ----
-- Optional but recommended: These policies ensure users can only access their own data.
-- This requires configuring Supabase to work with your Clerk JWTs.

-- Enable RLS
ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- Policies for chat_sessions
CREATE POLICY "Users can manage their own chat sessions"
ON public.chat_sessions
FOR ALL
USING ( user_id IN (
  SELECT id FROM public.users 
  WHERE clerk_id = (SELECT auth.jwt() ->> 'sub')
) );

-- Policies for chat_messages
CREATE POLICY "Users can manage messages in their own sessions"
ON public.chat_messages
FOR ALL
USING ( session_id IN (SELECT id FROM chat_sessions) );