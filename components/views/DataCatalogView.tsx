"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { mockDatasets, Dataset, Column, DbtModel } from "@/data/mockData";
import { Database, FileText, GitBranch, Search, Eye, Cable, CheckCircle } from "lucide-react";

interface DataCatalogViewProps {
  onViewColumn: (dataset: Dataset, column: Column) => void;
}

interface EnhancedTable {
  id: string;
  name: string;
  schema: string;
  tableType: string;
  rowCount: number | null;
  sizeBytes: number | null;
  description: string | null;
  isUsedInDbt: boolean;
  isSourceTable: boolean;
  database: {
    id: string;
    name: string;
    host: string;
    database: string;
  };
  columns: Array<{
    id: string;
    name: string;
    ordinalPosition: number;
    dataType: string;
    characterMaxLength: number | null;
    numericPrecision: number | null;
    numericScale: number | null;
    isNullable: boolean;
    columnDefault: string | null;
    description: string | null;
    distinctCount: number | null;
    nullCount: number | null;
  }>;
}

export function DataCatalogView({ onViewColumn }: DataCatalogViewProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [dbtModels, setDbtModels] = useState<DbtModel[]>([]);
  const [syncedTables, setSyncedTables] = useState<EnhancedTable[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [isLoadingTables, setIsLoadingTables] = useState(false);
  const [columnMetadataMap, setColumnMetadataMap] = useState<Map<string, EnhancedTable>>(new Map());

  // Fetch stored dbt models
  useEffect(() => {
    const fetchStoredModels = async () => {
      setIsLoadingModels(true);
      try {
        const response = await fetch('/api/models/sync');
        if (response.ok) {
          const data = await response.json();
          setDbtModels(data.models || []);
        }
      } catch (error) {
        console.error('Error fetching stored models:', error);
      } finally {
        setIsLoadingModels(false);
      }
    };

    fetchStoredModels();
  }, []);

  // Fetch synced table metadata
  useEffect(() => {
    const fetchSyncedTables = async () => {
      setIsLoadingTables(true);
      try {
        const response = await fetch('/api/column-metadata');
        if (response.ok) {
          const data = await response.json();
          setSyncedTables(data.tables?.all || []);
          
          // Create a map for quick lookups by table name
          const metadataMap = new Map<string, EnhancedTable>();
          (data.tables?.all || []).forEach((table: EnhancedTable) => {
            // Try multiple key formats to match dbt models
            metadataMap.set(`${table.schema}.${table.name}`, table);
            metadataMap.set(table.name, table);
            metadataMap.set(`${table.name.toLowerCase()}`, table);
          });
          setColumnMetadataMap(metadataMap);
        }
      } catch (error) {
        console.error('Error fetching synced tables:', error);
      } finally {
        setIsLoadingTables(false);
      }
    };

    fetchSyncedTables();
  }, []);

  // Convert synced table to dataset format
  const syncedTableToDataset = (table: EnhancedTable): Dataset => {
    return {
      id: table.id,
      name: table.name,
      database: table.database.database,
      description: table.description || `${table.tableType} in ${table.schema} schema`,
      owner: table.database.name,
      lastUpdated: new Date().toISOString().split('T')[0],
      rowCount: table.rowCount || 0,
      source: 'database',
      columns: table.columns.map((col) => ({
        id: col.id,
        name: col.name,
        type: formatDataType(col.dataType, col.characterMaxLength, col.numericPrecision, col.numericScale),
        description: col.description || '',
        businessDefinition: col.description || `Column ${col.name} of type ${col.dataType}`,
        isPrimaryKey: false, // Could be enhanced with primary key detection
        isNullable: col.isNullable,
        dataQuality: calculateDataQuality(col.nullCount, table.rowCount),
        lineage: [],
      })),
    };
  };

  // Enhanced dbt model to dataset conversion using real metadata
  const dbtModelToDataset = (model: DbtModel): Dataset => {
    console.log('Converting dbt model to dataset:', model.name);
    console.log('Model columns from dbt:', model.columns);
    
    // Try to find matching synced table metadata
    const tableMetadata = columnMetadataMap.get(model.name) || 
                         columnMetadataMap.get(`public.${model.name}`) ||
                         columnMetadataMap.get(model.name.toLowerCase());

    console.log('Found table metadata:', tableMetadata ? 'YES' : 'NO');
    if (tableMetadata) {
      console.log('Table metadata columns:', tableMetadata.columns);
    }

    const columns = tableMetadata ? 
      // Use real database metadata if available
      tableMetadata.columns.map((col) => ({
        id: `${model.id}_col_${col.ordinalPosition}`,
        name: col.name,
        type: formatDataType(col.dataType, col.characterMaxLength, col.numericPrecision, col.numericScale),
        description: col.description || model.columns.find(c => c.name === col.name)?.description || '',
        businessDefinition: col.description || model.columns.find(c => c.name === col.name)?.description || `Column ${col.name} of type ${col.dataType}`,
        isPrimaryKey: false,
        isNullable: col.isNullable,
        dataQuality: calculateDataQuality(col.nullCount, tableMetadata.rowCount),
        lineage: [],
      })) :
      // Fallback to parsed columns if no metadata available
      model.columns.map((col, index) => ({
        id: `${model.id}_col_${index}`,
        name: col.name,
        type: col.type || 'UNKNOWN',
        description: col.description,
        businessDefinition: col.description,
        isPrimaryKey: false,
        isNullable: true,
        dataQuality: 100,
        lineage: [],
      }));

    console.log('Final converted columns:', columns);

    return {
      id: model.id,
      name: model.name,
      database: 'dbt',
      description: model.description,
      owner: 'dbt',
      lastUpdated: model.lastUpdated,
      rowCount: tableMetadata?.rowCount || 0,
      source: 'dbt_model',
      githubInfo: {
        repo: model.repository,
        path: model.path,
        branch: model.branch,
        sha: model.sha,
        url: `https://github.com/${model.repository}/blob/${model.branch}/${model.path}`,
      },
      dbtInfo: {
        materializations: model.materializations,
        tags: model.tags,
        dependencies: model.dependencies,
        rawSql: model.rawSql,
      },
      columns,
    };
  };

  // Helper function to format data types nicely
  const formatDataType = (dataType: string, charLength?: number | null, precision?: number | null, scale?: number | null): string => {
    let formattedType = dataType.toUpperCase();
    
    if (charLength && (dataType.includes('varchar') || dataType.includes('char'))) {
      formattedType += `(${charLength})`;
    } else if (precision && dataType.includes('numeric')) {
      formattedType += scale ? `(${precision},${scale})` : `(${precision})`;
    }
    
    return formattedType;
  };

  // Helper function to calculate data quality score
  const calculateDataQuality = (nullCount?: number | null, totalCount?: number | null): number => {
    if (!totalCount || totalCount === 0) return 100;
    if (!nullCount) return 100;
    return Math.round(((totalCount - nullCount) / totalCount) * 100);
  };

  const filteredDatasets = mockDatasets.filter(dataset =>
    dataset.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    dataset.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredDbtModels = dbtModels.filter(model =>
    model.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    model.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
    model.tags.some(tag => tag.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const filteredSyncedTables = syncedTables.filter(table =>
    table.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    table.description?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    table.schema.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleViewDbtModel = (model: DbtModel) => {
    console.log('handleViewDbtModel called with model:', model);
    const dataset = dbtModelToDataset(model);
    console.log('Converted dataset:', dataset);
    console.log('Dataset columns length:', dataset.columns.length);
    
    // Always try to navigate, even if no columns
    if (dataset.columns.length > 0) {
      console.log('Navigating with first column:', dataset.columns[0]);
      onViewColumn(dataset, dataset.columns[0]);
    } else {
      // Create a placeholder column if none exist
      console.log('No columns found, creating placeholder column');
      const placeholderColumn: Column = {
        id: `${model.id}_placeholder`,
        name: 'No columns available',
        type: 'UNKNOWN',
        description: 'This dbt model has no column information available.',
        businessDefinition: 'Column information not available for this dbt model.',
        isPrimaryKey: false,
        isNullable: true,
        dataQuality: 100,
        lineage: [],
      };
      
      // Add the placeholder column to the dataset
      const datasetWithPlaceholder = {
        ...dataset,
        columns: [placeholderColumn]
      };
      
      console.log('Navigating with placeholder column');
      onViewColumn(datasetWithPlaceholder, placeholderColumn);
    }
  };

  const handleViewSyncedTable = (table: EnhancedTable) => {
    const dataset = syncedTableToDataset(table);
    if (dataset.columns.length > 0) {
      onViewColumn(dataset, dataset.columns[0]);
    }
  };

  const totalItems = filteredDatasets.length + filteredDbtModels.length + filteredSyncedTables.length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Data Catalog</h1>
          <p className="text-muted-foreground">
            Browse and explore your datasets, tables, and dbt models with enhanced metadata
          </p>
        </div>
      </div>

      <div className="flex items-center space-x-2">
        <Search className="w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Search datasets, models, tables, or descriptions..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="max-w-md"
        />
      </div>

      <Tabs defaultValue="all" className="w-full">
        <TabsList>
          <TabsTrigger value="all">All ({totalItems})</TabsTrigger>
          <TabsTrigger value="synced">Synced Tables ({filteredSyncedTables.length})</TabsTrigger>
          <TabsTrigger value="dbt">dbt Models ({filteredDbtModels.length})</TabsTrigger>
          <TabsTrigger value="databases">Sample Data ({filteredDatasets.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="all" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {/* Synced Database Tables */}
            {filteredSyncedTables.map((table) => (
              <Card key={`synced-${table.id}`} className="hover:shadow-md transition-shadow border-green-200">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Cable className="w-4 h-4 text-green-600" />
                      {table.name}
                    </CardTitle>
                    <div className="flex gap-1">
                      <Badge variant="secondary" className="bg-green-100 text-green-800">
                        <CheckCircle className="w-3 h-3 mr-1" />
                        Synced
                      </Badge>
                      {table.isUsedInDbt && (
                        <Badge variant="outline" className="text-xs">dbt</Badge>
                      )}
                    </div>
                  </div>
                  <CardDescription>{table.description || `${table.tableType} in ${table.schema}`}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Database:</span>
                      <span>{table.database.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Schema:</span>
                      <span>{table.schema}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Columns:</span>
                      <span>{table.columns.length}</span>
                    </div>
                    {table.rowCount && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Rows:</span>
                        <span>{table.rowCount.toLocaleString()}</span>
                      </div>
                    )}
                  </div>
                  <Button 
                    className="w-full mt-4" 
                    variant="outline" 
                    size="sm"
                    onClick={() => handleViewSyncedTable(table)}
                  >
                    <Eye className="w-4 h-4 mr-2" />
                    View Details
                  </Button>
                </CardContent>
              </Card>
            ))}

            {/* dbt Models */}
            {filteredDbtModels.map((model) => {
              const hasMetadata = columnMetadataMap.has(model.name) || 
                                 columnMetadataMap.has(`public.${model.name}`) ||
                                 columnMetadataMap.has(model.name.toLowerCase());
              
              return (
                <Card key={`dbt-${model.id}`} className={`hover:shadow-md transition-shadow ${hasMetadata ? 'border-blue-200' : ''}`}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <GitBranch className="w-4 h-4" />
                        {model.name}
                      </CardTitle>
                      <div className="flex gap-1">
                        <Badge variant="outline">dbt Model</Badge>
                        {hasMetadata && (
                          <Badge variant="secondary" className="bg-blue-100 text-blue-800">
                            <CheckCircle className="w-3 h-3 mr-1" />
                            Enhanced
                          </Badge>
                        )}
                      </div>
                    </div>
                    <CardDescription>{model.description || 'No description'}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Repository:</span>
                        <span className="text-xs">{model.repository}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Materialization:</span>
                        <Badge variant="secondary" className="text-xs">
                          {model.materializations || 'table'}
                        </Badge>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Columns:</span>
                        <span>{hasMetadata ? columnMetadataMap.get(model.name)?.columns.length || model.columns.length : model.columns.length}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Dependencies:</span>
                        <span>{model.dependencies.length}</span>
                      </div>
                      {model.tags.length > 0 && (
                        <div className="space-y-1">
                          <span className="text-muted-foreground text-xs">Tags:</span>
                          <div className="flex flex-wrap gap-1">
                            {model.tags.slice(0, 3).map((tag, index) => (
                              <Badge key={index} variant="outline" className="text-xs">
                                {tag}
                              </Badge>
                            ))}
                            {model.tags.length > 3 && (
                              <Badge variant="outline" className="text-xs">
                                +{model.tags.length - 3}
                              </Badge>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    <Button 
                      className="w-full mt-4" 
                      variant="outline" 
                      size="sm"
                      onClick={() => handleViewDbtModel(model)}
                    >
                      <Eye className="w-4 h-4 mr-2" />
                      View Model
                    </Button>
                  </CardContent>
                </Card>
              );
            })}

            {/* Sample Database Tables */}
            {filteredDatasets.map((dataset) => (
              <Card key={`mock-${dataset.id}`} className="hover:shadow-md transition-shadow">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Database className="w-4 h-4" />
                      {dataset.name}
                    </CardTitle>
                    <Badge variant="secondary">Sample</Badge>
                  </div>
                  <CardDescription>{dataset.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Database:</span>
                      <span>{dataset.database}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Owner:</span>
                      <span>{dataset.owner}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Columns:</span>
                      <span>{dataset.columns.length}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Rows:</span>
                      <span>{dataset.rowCount.toLocaleString()}</span>
                    </div>
                  </div>
                  <Button 
                    className="w-full mt-4" 
                    variant="outline" 
                    size="sm"
                    onClick={() => onViewColumn(dataset, dataset.columns[0])}
                  >
                    <Eye className="w-4 h-4 mr-2" />
                    View Details
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="synced" className="space-y-4">
          {isLoadingTables ? (
            <div className="flex items-center justify-center h-32">
              <div className="text-muted-foreground">Loading synced tables...</div>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredSyncedTables.map((table) => (
                <Card key={table.id} className="hover:shadow-md transition-shadow border-green-200">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <Cable className="w-4 h-4 text-green-600" />
                        {table.name}
                      </CardTitle>
                      <div className="flex gap-1">
                        <Badge variant="secondary" className="bg-green-100 text-green-800">
                          <CheckCircle className="w-3 h-3 mr-1" />
                          Synced
                        </Badge>
                        {table.isUsedInDbt && (
                          <Badge variant="outline" className="text-xs">dbt</Badge>
                        )}
                      </div>
                    </div>
                    <CardDescription>{table.description || `${table.tableType} in ${table.schema}`}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Database:</span>
                        <span>{table.database.name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Schema:</span>
                        <span>{table.schema}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Type:</span>
                        <span>{table.tableType.replace('_', ' ')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Columns:</span>
                        <span>{table.columns.length}</span>
                      </div>
                      {table.rowCount && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Rows:</span>
                          <span>{table.rowCount.toLocaleString()}</span>
                        </div>
                      )}
                    </div>
                    <Button 
                      className="w-full mt-4" 
                      variant="outline" 
                      size="sm"
                      onClick={() => handleViewSyncedTable(table)}
                    >
                      <Eye className="w-4 h-4 mr-2" />
                      View Details
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
          {!isLoadingTables && filteredSyncedTables.length === 0 && (
            <div className="text-center py-8">
              <Cable className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">No Synced Tables Found</h3>
              <p className="text-muted-foreground mb-4">
                Connect your database and sync metadata in Database Connections to see tables here.
              </p>
            </div>
          )}
        </TabsContent>

        <TabsContent value="dbt" className="space-y-4">
          {isLoadingModels ? (
            <div className="flex items-center justify-center h-32">
              <div className="text-muted-foreground">Loading dbt models...</div>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredDbtModels.map((model) => {
                const hasMetadata = columnMetadataMap.has(model.name) || 
                                   columnMetadataMap.has(`public.${model.name}`) ||
                                   columnMetadataMap.has(model.name.toLowerCase());
                
                return (
                  <Card key={model.id} className={`hover:shadow-md transition-shadow ${hasMetadata ? 'border-blue-200' : ''}`}>
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-lg flex items-center gap-2">
                          <GitBranch className="w-4 h-4" />
                          {model.name}
                        </CardTitle>
                        <div className="flex gap-1">
                          <Badge variant="outline">dbt Model</Badge>
                          {hasMetadata && (
                            <Badge variant="secondary" className="bg-blue-100 text-blue-800">
                              <CheckCircle className="w-3 h-3 mr-1" />
                              Enhanced
                            </Badge>
                          )}
                        </div>
                      </div>
                      <CardDescription>{model.description || 'No description'}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Repository:</span>
                          <span className="text-xs">{model.repository}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Materialization:</span>
                          <Badge variant="secondary" className="text-xs">
                            {model.materializations || 'table'}
                          </Badge>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Columns:</span>
                          <span>{hasMetadata ? columnMetadataMap.get(model.name)?.columns.length || model.columns.length : model.columns.length}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Dependencies:</span>
                          <span>{model.dependencies.length}</span>
                        </div>
                        {hasMetadata && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Data Source:</span>
                            <Badge variant="outline" className="text-xs bg-blue-50">
                              Database Synced
                            </Badge>
                          </div>
                        )}
                        {model.tags.length > 0 && (
                          <div className="space-y-1">
                            <span className="text-muted-foreground text-xs">Tags:</span>
                            <div className="flex flex-wrap gap-1">
                              {model.tags.slice(0, 3).map((tag, index) => (
                                <Badge key={index} variant="outline" className="text-xs">
                                  {tag}
                                </Badge>
                              ))}
                              {model.tags.length > 3 && (
                                <Badge variant="outline" className="text-xs">
                                  +{model.tags.length - 3}
                                </Badge>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                      <Button 
                        className="w-full mt-4" 
                        variant="outline" 
                        size="sm"
                        onClick={() => handleViewDbtModel(model)}
                      >
                        <Eye className="w-4 h-4 mr-2" />
                        View Model {hasMetadata && '(Enhanced)'}
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
          {!isLoadingModels && filteredDbtModels.length === 0 && (
            <div className="text-center py-8">
              <GitBranch className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">No dbt Models Found</h3>
              <p className="text-muted-foreground mb-4">
                Connect your GitHub repository in Settings to sync dbt models.
              </p>
            </div>
          )}
        </TabsContent>

        <TabsContent value="databases" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredDatasets.map((dataset) => (
              <Card key={dataset.id} className="hover:shadow-md transition-shadow">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Database className="w-4 h-4" />
                      {dataset.name}
                    </CardTitle>
                    <Badge variant="secondary">Sample</Badge>
                  </div>
                  <CardDescription>{dataset.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Database:</span>
                      <span>{dataset.database}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Owner:</span>
                      <span>{dataset.owner}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Columns:</span>
                      <span>{dataset.columns.length}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Rows:</span>
                      <span>{dataset.rowCount.toLocaleString()}</span>
                    </div>
                  </div>
                  <Button 
                    className="w-full mt-4" 
                    variant="outline" 
                    size="sm"
                    onClick={() => onViewColumn(dataset, dataset.columns[0])}
                  >
                    <Eye className="w-4 h-4 mr-2" />
                    View Details
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}