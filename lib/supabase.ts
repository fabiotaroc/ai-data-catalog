import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// Client-side Supabase client (for browser usage)
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Server-side Supabase client with service role (for API routes)
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

// Database types
export interface DbtModelRecord {
  id: string;
  user_id: string;
  model_id: string;
  name: string;
  file_name: string;
  description: string;
  path: string;
  sha: string;
  materializations: string;
  tags: string[];
  dependencies: string[];
  columns: Array<{ name: string; description: string; type?: string }>;
  raw_sql: string;
  repository: string;
  branch: string;
  created_at: string;
  updated_at: string;
}

export interface UserRepository {
  id: string;
  user_id: string;
  owner: string;
  repo: string;
  branch: string;
  models_path: string;
  last_sync: string;
  created_at: string;
  updated_at: string;
} 