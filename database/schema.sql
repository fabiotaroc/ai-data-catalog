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
  -- NEW: Link to the actual database table this model creates/references
  table_metadata_id UUID REFERENCES table_metadata(id) ON DELETE SET NULL,
  -- NEW: Schema and database info to help with matching
  target_schema TEXT, -- The schema where this model materializes
  target_database TEXT, -- The database where this model materializes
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

-- NEW: Database connection management for user data warehouses
CREATE TABLE IF NOT EXISTS database_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, -- User-friendly name for the connection
  host TEXT NOT NULL,
  port INTEGER DEFAULT 5432,
  database TEXT NOT NULL,
  username TEXT NOT NULL,
  encrypted_password TEXT NOT NULL, -- Password will be encrypted
  schema TEXT DEFAULT 'public',
  ssl_mode TEXT DEFAULT 'prefer',
  is_active BOOLEAN DEFAULT true,
  last_tested TIMESTAMP WITH TIME ZONE,
  last_sync TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, name)
);

-- NEW: Table metadata from information_schema
CREATE TABLE IF NOT EXISTS table_metadata (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  database_connection_id UUID REFERENCES database_connections(id) ON DELETE CASCADE,
  table_name TEXT NOT NULL,
  schema_name TEXT NOT NULL,
  table_type TEXT NOT NULL, -- 'table', 'view', 'materialized_view'
  row_count BIGINT,
  size_bytes BIGINT,
  description TEXT,
  is_used_in_dbt BOOLEAN DEFAULT false, -- Tracks if this table is referenced in dbt models/sources
  is_source_table BOOLEAN DEFAULT false, -- Tracks if this table is defined as a dbt source
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(database_connection_id, schema_name, table_name)
);

-- NEW: Column metadata from information_schema.columns
CREATE TABLE IF NOT EXISTS column_metadata (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  database_connection_id UUID REFERENCES database_connections(id) ON DELETE CASCADE,
  table_metadata_id UUID REFERENCES table_metadata(id) ON DELETE CASCADE,
  column_name TEXT NOT NULL,
  ordinal_position INTEGER NOT NULL,
  data_type TEXT NOT NULL,
  character_maximum_length INTEGER,
  numeric_precision INTEGER,
  numeric_scale INTEGER,
  is_nullable BOOLEAN NOT NULL,
  column_default TEXT,
  description TEXT,
  distinct_count BIGINT,
  null_count BIGINT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(table_metadata_id, column_name)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_users_clerk_id ON users(clerk_id);
CREATE INDEX IF NOT EXISTS idx_user_repositories_user_id ON user_repositories(user_id);
CREATE INDEX IF NOT EXISTS idx_dbt_models_user_id ON dbt_models(user_id);
CREATE INDEX IF NOT EXISTS idx_dbt_models_repository_id ON dbt_models(repository_id);
CREATE INDEX IF NOT EXISTS idx_dbt_models_name ON dbt_models(name);
-- NEW: Index for the foreign key to table_metadata
CREATE INDEX IF NOT EXISTS idx_dbt_models_table_metadata_id ON dbt_models(table_metadata_id);
-- NEW: Indexes for better matching performance
CREATE INDEX IF NOT EXISTS idx_dbt_models_target_schema ON dbt_models(target_schema);
CREATE INDEX IF NOT EXISTS idx_dbt_models_target_database ON dbt_models(target_database);
CREATE INDEX IF NOT EXISTS idx_dbt_sources_user_id ON dbt_sources(user_id);
CREATE INDEX IF NOT EXISTS idx_dbt_sources_repository_id ON dbt_sources(repository_id);
CREATE INDEX IF NOT EXISTS idx_dbt_sources_name ON dbt_sources(name);

-- NEW: Indexes for database metadata tables
CREATE INDEX IF NOT EXISTS idx_database_connections_user_id ON database_connections(user_id);
CREATE INDEX IF NOT EXISTS idx_table_metadata_connection_id ON table_metadata(database_connection_id);
CREATE INDEX IF NOT EXISTS idx_table_metadata_schema_table ON table_metadata(schema_name, table_name);
CREATE INDEX IF NOT EXISTS idx_column_metadata_connection_id ON column_metadata(database_connection_id);
CREATE INDEX IF NOT EXISTS idx_column_metadata_table_id ON column_metadata(table_metadata_id);

-- Enable Row Level Security (RLS)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_repositories ENABLE ROW LEVEL SECURITY;
ALTER TABLE dbt_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE dbt_sources ENABLE ROW LEVEL SECURITY;

-- NEW: Enable RLS for metadata tables
ALTER TABLE database_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE table_metadata ENABLE ROW LEVEL SECURITY;
ALTER TABLE column_metadata ENABLE ROW LEVEL SECURITY;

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

-- NEW: RLS Policies for database metadata tables
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can manage own database connections') THEN
    CREATE POLICY "Users can manage own database connections" ON database_connections
      FOR ALL USING (user_id IN (SELECT id FROM users WHERE clerk_id = auth.jwt() ->> 'sub'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can view own table metadata') THEN
    CREATE POLICY "Users can view own table metadata" ON table_metadata
      FOR ALL USING (database_connection_id IN (
        SELECT id FROM database_connections 
        WHERE user_id IN (SELECT id FROM users WHERE clerk_id = auth.jwt() ->> 'sub')
      ));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can view own column metadata') THEN
    CREATE POLICY "Users can view own column metadata" ON column_metadata
      FOR ALL USING (database_connection_id IN (
        SELECT id FROM database_connections 
        WHERE user_id IN (SELECT id FROM users WHERE clerk_id = auth.jwt() ->> 'sub')
      ));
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

-- NEW: Triggers for metadata tables
DROP TRIGGER IF EXISTS update_database_connections_updated_at ON database_connections;
CREATE TRIGGER update_database_connections_updated_at BEFORE UPDATE ON database_connections
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_table_metadata_updated_at ON table_metadata;
CREATE TRIGGER update_table_metadata_updated_at BEFORE UPDATE ON table_metadata
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_column_metadata_updated_at ON column_metadata;
CREATE TRIGGER update_column_metadata_updated_at BEFORE UPDATE ON column_metadata
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- MIGRATION NOTES for dbt_models <-> table_metadata relationship:
-- 
-- The following changes were made to support backend unification of dbt models and database tables:
-- 
-- 1. Added 'table_metadata_id' column to dbt_models table to link each dbt model to its corresponding database table
-- 2. Added 'target_schema' and 'target_database' columns to dbt_models for better matching logic
-- 3. Added indexes for performance on the new columns
-- 
-- MIGRATION STEPS:
-- 1. Run this schema migration to add the new columns
-- 2. Update your dbt model sync logic to populate the new fields:
--    - Set target_schema and target_database based on dbt model configuration
--    - Match and link dbt models to table_metadata records using schema.table_name matching
-- 3. Update API endpoints to use the FK relationship instead of client-side name matching
-- 4. Update frontend to consume unified data from backend instead of doing client-side merging
--
-- Example query to get unified models after migration:
-- SELECT 
--   dm.*,
--   tm.* 
-- FROM dbt_models dm 
-- LEFT JOIN table_metadata tm ON dm.table_metadata_id = tm.id 
-- WHERE dm.user_id = $1; 