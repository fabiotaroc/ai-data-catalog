# Database Migration: dbt Models ↔ Table Metadata Relationship

## Problem Solved

Previously, the unification of dbt models and database table metadata was done entirely on the client-side in `DataCatalogView.tsx` by matching table names. This approach was:
- Fragile (relied on exact name matching)
- Inefficient (data processing on every page load)
- Limited (couldn't handle complex matching scenarios)

## Solution

Added a proper foreign key relationship between `dbt_models` and `table_metadata` tables in the database schema.

## Changes Made

### Schema Changes (`schema.sql`)

1. **Added columns to `dbt_models` table:**
   - `table_metadata_id` - Foreign key to `table_metadata.id`
   - `target_schema` - Schema where the dbt model materializes
   - `target_database` - Database where the dbt model materializes

2. **Added indexes for performance:**
   - `idx_dbt_models_table_metadata_id`
   - `idx_dbt_models_target_schema`
   - `idx_dbt_models_target_database`

### Migration Script (`migration_add_dbt_table_relationship.sql`)

Auto-populates the new relationships for existing data by matching model names to table names.

## How to Apply

### Option 1: Fresh Database
If starting fresh, simply run the updated `schema.sql`:
```bash
psql -d your_database -f database/schema.sql
```

### Option 2: Existing Database
For existing databases with data, run the migration script:
```bash
psql -d your_database -f database/migration_add_dbt_table_relationship.sql
```

## Backend Query Examples

After migration, you can query unified models directly from the database:

```sql
-- Get all unified models for a user
SELECT 
  dm.*,
  tm.table_name,
  tm.schema_name,
  tm.row_count,
  tm.size_bytes,
  dc.name as connection_name
FROM dbt_models dm 
LEFT JOIN table_metadata tm ON dm.table_metadata_id = tm.id 
LEFT JOIN database_connections dc ON tm.database_connection_id = dc.id
WHERE dm.user_id = $1;

-- Get only dbt models with database metadata
SELECT 
  dm.name,
  dm.description,
  tm.row_count,
  tm.size_bytes,
  tm.schema_name
FROM dbt_models dm 
INNER JOIN table_metadata tm ON dm.table_metadata_id = tm.id 
WHERE dm.user_id = $1;

-- Get database tables not linked to any dbt model
SELECT 
  tm.table_name,
  tm.schema_name,
  tm.row_count
FROM table_metadata tm 
LEFT JOIN dbt_models dm ON dm.table_metadata_id = tm.id
WHERE dm.id IS NULL 
  AND tm.database_connection_id IN (
    SELECT id FROM database_connections WHERE user_id = $1
  );
```

## Next Steps

1. **Update API endpoints** to use the new FK relationships instead of client-side matching
2. **Update the frontend** to consume pre-unified data from the backend
3. **Enhance the sync logic** to populate `target_schema` and `target_database` during dbt model imports
4. **Add validation** to ensure data integrity of the relationships

## Benefits

- ✅ **Performance**: Unification happens once during sync, not on every page load
- ✅ **Reliability**: Database-enforced relationships prevent orphaned references
- ✅ **Flexibility**: Can handle complex matching scenarios (schema qualification, etc.)
- ✅ **Scalability**: Efficient queries using indexes and JOINs
- ✅ **Data Integrity**: Foreign key constraints ensure consistent state 