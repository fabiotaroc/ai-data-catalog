import { searchColumnsTools } from './search-columns';
import { searchTablesTools } from './search-tables';
import { getDatabaseSchemaTools } from './get-schema';
import { getTableDetailsTools } from './get-table-details';

export { searchColumnsTools, searchTablesTools, getDatabaseSchemaTools, getTableDetailsTools };

// Combine all tools into a single object for easy use
export const allDatabaseTools = {
  ...searchColumnsTools,
  ...searchTablesTools,
  ...getDatabaseSchemaTools,
  ...getTableDetailsTools,
}; 