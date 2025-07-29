import { searchColumnsTools } from './search-columns';
import { searchTablesTools } from './search-tables';
import { getDatabaseSchemaTools } from './get-schema';
import { getTableDetailsTools } from './get-table-details';
import { executeSQLTools } from './execute-sql';
import { searchDbtModelsTools } from './search-dbt-models';

export { searchColumnsTools, searchTablesTools, getDatabaseSchemaTools, getTableDetailsTools, executeSQLTools, searchDbtModelsTools };

// Combine all tools into a single object for easy use
export const allDatabaseTools = {
  ...searchColumnsTools,
  ...searchTablesTools,
  ...getDatabaseSchemaTools,
  ...getTableDetailsTools,
  ...executeSQLTools,
  ...searchDbtModelsTools,
}; 