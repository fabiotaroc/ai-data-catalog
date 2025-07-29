-- Migration: Add relationship between dbt_models and table_metadata
-- Run this after applying the schema.sql changes

-- Step 1: Add the new columns to dbt_models table
ALTER TABLE dbt_models 
ADD COLUMN IF NOT EXISTS table_metadata_id UUID REFERENCES table_metadata(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS target_schema TEXT,
ADD COLUMN IF NOT EXISTS target_database TEXT;

-- Step 2: Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_dbt_models_table_metadata_id ON dbt_models(table_metadata_id);
CREATE INDEX IF NOT EXISTS idx_dbt_models_target_schema ON dbt_models(target_schema);
CREATE INDEX IF NOT EXISTS idx_dbt_models_target_database ON dbt_models(target_database);

-- Step 3: Auto-populate the linking for existing data
-- This attempts to match dbt models to tables by name within the same user's connections
UPDATE dbt_models 
SET table_metadata_id = tm.id,
    target_schema = tm.schema_name,
    target_database = dc.database
FROM table_metadata tm
JOIN database_connections dc ON tm.database_connection_id = dc.id
JOIN users u ON dc.user_id = u.id
WHERE dbt_models.user_id = u.id
  AND LOWER(dbt_models.name) = LOWER(tm.table_name)
  AND dbt_models.table_metadata_id IS NULL;

-- Step 4: Update the is_used_in_dbt flag on table_metadata
UPDATE table_metadata 
SET is_used_in_dbt = true 
WHERE id IN (
  SELECT DISTINCT table_metadata_id 
  FROM dbt_models 
  WHERE table_metadata_id IS NOT NULL
);

-- Step 5: Verify the migration
DO $$
DECLARE
  total_models INTEGER;
  linked_models INTEGER;
  link_percentage NUMERIC;
BEGIN
  SELECT COUNT(*) INTO total_models FROM dbt_models;
  SELECT COUNT(*) INTO linked_models FROM dbt_models WHERE table_metadata_id IS NOT NULL;
  
  IF total_models > 0 THEN
    link_percentage := (linked_models::NUMERIC / total_models::NUMERIC) * 100;
    RAISE NOTICE 'Migration completed: % out of % dbt models linked (%.1f%%)', 
                 linked_models, total_models, link_percentage;
  ELSE
    RAISE NOTICE 'Migration completed: No dbt models found to link';
  END IF;
END $$;

-- Optional: Query to see unlinked models for manual review
-- SELECT 
--   dm.name as model_name,
--   dm.target_schema,
--   dm.target_database,
--   'No matching table found' as issue
-- FROM dbt_models dm 
-- WHERE dm.table_metadata_id IS NULL; 