-- Create users table (extends Clerk user data)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clerk_id TEXT UNIQUE NOT NULL,
  email TEXT,
  name TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create user_repositories table to track GitHub repos per user
CREATE TABLE IF NOT EXISTS user_repositories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  owner TEXT NOT NULL,
  repo TEXT NOT NULL,
  branch TEXT NOT NULL DEFAULT 'main',
  models_path TEXT NOT NULL DEFAULT 'models',
  last_sync TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, owner, repo, branch)
);

-- Create dbt_models table to store parsed dbt models
CREATE TABLE IF NOT EXISTS dbt_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  repository_id UUID REFERENCES user_repositories(id) ON DELETE CASCADE,
  model_id TEXT NOT NULL, -- Generated ID from GitHub repo + model name
  name TEXT NOT NULL,
  file_name TEXT NOT NULL,
  description TEXT,
  path TEXT NOT NULL,
  sha TEXT NOT NULL,
  materializations TEXT,
  tags JSONB DEFAULT '[]',
  dependencies JSONB DEFAULT '[]',
  columns JSONB DEFAULT '[]',
  raw_sql TEXT,
  repository TEXT NOT NULL, -- owner/repo format
  branch TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, repository_id, model_id)
);

-- Create dbt_sources table to store parsed dbt source definitions
CREATE TABLE IF NOT EXISTS dbt_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  repository_id UUID REFERENCES user_repositories(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL, -- Generated ID from GitHub repo + source name
  name TEXT NOT NULL, -- Source name (e.g., 'bluelagoon_skincare')
  schema_name TEXT NOT NULL, -- Schema/database name
  description TEXT,
  file_name TEXT NOT NULL,
  path TEXT NOT NULL,
  sha TEXT NOT NULL,
  tables JSONB DEFAULT '[]', -- Array of table definitions
  raw_yaml TEXT,
  repository TEXT NOT NULL, -- owner/repo format
  branch TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, repository_id, source_id)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_users_clerk_id ON users(clerk_id);
CREATE INDEX IF NOT EXISTS idx_user_repositories_user_id ON user_repositories(user_id);
CREATE INDEX IF NOT EXISTS idx_dbt_models_user_id ON dbt_models(user_id);
CREATE INDEX IF NOT EXISTS idx_dbt_models_repository_id ON dbt_models(repository_id);
CREATE INDEX IF NOT EXISTS idx_dbt_models_name ON dbt_models(name);
CREATE INDEX IF NOT EXISTS idx_dbt_sources_user_id ON dbt_sources(user_id);
CREATE INDEX IF NOT EXISTS idx_dbt_sources_repository_id ON dbt_sources(repository_id);
CREATE INDEX IF NOT EXISTS idx_dbt_sources_name ON dbt_sources(name);

-- Enable Row Level Security (RLS)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_repositories ENABLE ROW LEVEL SECURITY;
ALTER TABLE dbt_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE dbt_sources ENABLE ROW LEVEL SECURITY;

-- RLS Policies for users table
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can view own data') THEN
    CREATE POLICY "Users can view own data" ON users
      FOR SELECT USING (clerk_id = auth.jwt() ->> 'sub');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can update own data') THEN
    CREATE POLICY "Users can update own data" ON users
      FOR UPDATE USING (clerk_id = auth.jwt() ->> 'sub');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can insert own data') THEN
    CREATE POLICY "Users can insert own data" ON users
      FOR INSERT WITH CHECK (clerk_id = auth.jwt() ->> 'sub');
  END IF;
END $$;

-- RLS Policies for user_repositories table
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can view own repositories') THEN
    CREATE POLICY "Users can view own repositories" ON user_repositories
      FOR ALL USING (user_id IN (SELECT id FROM users WHERE clerk_id = auth.jwt() ->> 'sub'));
  END IF;
END $$;

-- RLS Policies for dbt_models table  
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can view own models') THEN
    CREATE POLICY "Users can view own models" ON dbt_models
      FOR ALL USING (user_id IN (SELECT id FROM users WHERE clerk_id = auth.jwt() ->> 'sub'));
  END IF;
END $$;

-- RLS Policies for dbt_sources table  
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can view own sources') THEN
    CREATE POLICY "Users can view own sources" ON dbt_sources
      FOR ALL USING (user_id IN (SELECT id FROM users WHERE clerk_id = auth.jwt() ->> 'sub'));
  END IF;
END $$;

-- Function to automatically update updated_at timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers to auto-update timestamps
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_user_repositories_updated_at ON user_repositories;
CREATE TRIGGER update_user_repositories_updated_at BEFORE UPDATE ON user_repositories
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_dbt_models_updated_at ON dbt_models;
CREATE TRIGGER update_dbt_models_updated_at BEFORE UPDATE ON dbt_models
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_dbt_sources_updated_at ON dbt_sources;
CREATE TRIGGER update_dbt_sources_updated_at BEFORE UPDATE ON dbt_sources
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column(); 