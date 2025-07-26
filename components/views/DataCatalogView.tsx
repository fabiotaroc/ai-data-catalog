"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { mockDatasets, Dataset, Column, DbtModel } from "@/data/mockData";
import { Database, GitBranch, Search, Eye, Cable, CheckCircle } from "lucide-react";
import { getCachedModelsSync, getCachedColumnMetadata } from "@/lib/cache";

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

// Unified data structure that combines dbt models with database metadata
interface UnifiedDataModel {
  id: string;
  name: string;
  description: string | null;
  source: 'dbt_only' | 'database_only' | 'unified';
  // dbt model information
  dbtInfo?: {
    repository: string;
    path: string;
    branch: string;
    sha: string;
    materializations: string;
    tags: string[];
    dependencies: string[];
    rawSql: string;
    githubUrl: string;
    columns: Array<{ name: string; description: string; type?: string }>;
  };
  // database metadata information
  databaseInfo?: {
    schema: string;
    tableType: string;
    rowCount: number | null;
    sizeBytes: number | null;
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
  };
}

export function DataCatalogView({ onViewColumn }: DataCatalogViewProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [dbtModels, setDbtModels] = useState<DbtModel[]>([]);
  const [syncedTables, setSyncedTables] = useState<EnhancedTable[]>([]);
  const [unifiedModels, setUnifiedModels] = useState<UnifiedDataModel[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [isLoadingTables, setIsLoadingTables] = useState(false);

  // Fetch stored dbt models using cache
  useEffect(() => {
    const fetchStoredModels = async () => {
      setIsLoadingModels(true);
      try {
        const data = await getCachedModelsSync();
        setDbtModels(data.models || []);
      } catch (error) {
        console.error('Error fetching stored models:', error);
      } finally {
        setIsLoadingModels(false);
      }
    };

    fetchStoredModels();
  }, []);

  // Fetch synced table metadata using cache
  useEffect(() => {
    const fetchSyncedTables = async () => {
      setIsLoadingTables(true);
      try {
        const data = await getCachedColumnMetadata();
        setSyncedTables(data.tables?.all || []);
      } catch (error) {
        console.error('Error fetching synced tables:', error);
      } finally {
        setIsLoadingTables(false);
      }
    };

    fetchSyncedTables();
  }, []);

  // Create unified models when both dbt models and synced tables are loaded
  useEffect(() => {
    if (!isLoadingModels && !isLoadingTables) {
      const unified = createUnifiedModels(dbtModels, syncedTables);
      setUnifiedModels(unified);
    }
  }, [dbtModels, syncedTables, isLoadingModels, isLoadingTables]);

  // Function to create unified models by merging dbt models with database metadata
  const createUnifiedModels = (dbtModels: DbtModel[], syncedTables: EnhancedTable[]): UnifiedDataModel[] => {
    const unifiedMap = new Map<string, UnifiedDataModel>();
    
    // Process dbt models first
    dbtModels.forEach(model => {
      const unified: UnifiedDataModel = {
        id: model.id,
        name: model.name,
        description: model.description,
        source: 'dbt_only',
        dbtInfo: {
          repository: model.repository,
          path: model.path,
          branch: model.branch,
          sha: model.sha,
          materializations: model.materializations || 'table',
          tags: model.tags,
          dependencies: model.dependencies,
          rawSql: model.rawSql,
          githubUrl: `https://github.com/${model.repository}/blob/${model.branch}/${model.path}`,
          columns: model.columns,
        },
      };
      unifiedMap.set(model.name.toLowerCase(), unified);
    });

    // Process synced tables and merge with existing dbt models
    syncedTables.forEach(table => {
      const key = table.name.toLowerCase();
      const existing = unifiedMap.get(key);
      
      if (existing) {
        // Merge with existing dbt model
        existing.source = 'unified';
        existing.databaseInfo = {
          schema: table.schema,
          tableType: table.tableType,
          rowCount: table.rowCount,
          sizeBytes: table.sizeBytes,
          isUsedInDbt: table.isUsedInDbt,
          isSourceTable: table.isSourceTable,
          database: table.database,
          columns: table.columns,
        };
        // Use database description if dbt description is empty
        if (!existing.description && table.description) {
          existing.description = table.description;
        }
      } else {
        // Create new entry for database-only table
        const unified: UnifiedDataModel = {
          id: table.id,
          name: table.name,
          description: table.description,
          source: 'database_only',
          databaseInfo: {
            schema: table.schema,
            tableType: table.tableType,
            rowCount: table.rowCount,
            sizeBytes: table.sizeBytes,
            isUsedInDbt: table.isUsedInDbt,
            isSourceTable: table.isSourceTable,
            database: table.database,
            columns: table.columns,
          },
        };
        unifiedMap.set(key, unified);
      }
    });

    return Array.from(unifiedMap.values());
  };

  // Convert unified model to dataset format
  const unifiedModelToDataset = (model: UnifiedDataModel): Dataset => {
    // Use database columns if available, otherwise fall back to dbt columns
    let columns: Column[] = [];
    
    if (model.databaseInfo?.columns) {
      columns = model.databaseInfo.columns.map((col) => ({
        id: col.id,
        name: col.name,
        type: formatDataType(col.dataType, col.characterMaxLength, col.numericPrecision, col.numericScale),
        description: col.description || model.dbtInfo?.columns.find(c => c.name === col.name)?.description || '',
        businessDefinition: col.description || model.dbtInfo?.columns.find(c => c.name === col.name)?.description || `Column ${col.name} of type ${col.dataType}`,
        isPrimaryKey: false,
        isNullable: col.isNullable,
        dataQuality: calculateDataQuality(col.nullCount, model.databaseInfo?.rowCount),
        lineage: [],
      }));
    } else if (model.dbtInfo?.columns) {
      columns = model.dbtInfo.columns.map((col, index) => ({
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
    }

    // Handle case where no columns are available
    if (columns.length === 0) {
      columns = [{
        id: `${model.id}_placeholder`,
        name: 'No columns available',
        type: 'UNKNOWN',
        description: 'Column information not available for this model.',
        businessDefinition: 'Column information not available for this model.',
        isPrimaryKey: false,
        isNullable: true,
        dataQuality: 100,
        lineage: [],
      }];
    }

    return {
      id: model.id,
      name: model.name,
      database: model.databaseInfo?.database.database || 'dbt',
      description: model.description || `${model.source === 'unified' ? 'dbt model with database metadata' : model.source === 'dbt_only' ? 'dbt model' : 'Database table'} - ${model.name}`,
      owner: model.databaseInfo?.database.name || 'dbt',
      lastUpdated: new Date().toISOString().split('T')[0],
      rowCount: model.databaseInfo?.rowCount || 0,
      source: model.source === 'database_only' ? 'database' : 'dbt_model',
      githubInfo: model.dbtInfo ? {
        repo: model.dbtInfo.repository,
        path: model.dbtInfo.path,
        branch: model.dbtInfo.branch,
        sha: model.dbtInfo.sha,
        url: model.dbtInfo.githubUrl,
      } : undefined,
      dbtInfo: model.dbtInfo ? {
        materializations: model.dbtInfo.materializations,
        tags: model.dbtInfo.tags,
        dependencies: model.dbtInfo.dependencies,
        rawSql: model.dbtInfo.rawSql,
      } : undefined,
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

  const filteredUnifiedModels = unifiedModels.filter(model =>
    model.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    model.description?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    model.dbtInfo?.tags.some(tag => tag.toLowerCase().includes(searchTerm.toLowerCase())) ||
    model.databaseInfo?.schema.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleViewUnifiedModel = (model: UnifiedDataModel) => {
    const dataset = unifiedModelToDataset(model);
    if (dataset.columns.length > 0) {
      onViewColumn(dataset, dataset.columns[0]);
    }
  };

  const totalItems = filteredDatasets.length + filteredUnifiedModels.length;
  const unifiedCount = filteredUnifiedModels.filter(m => m.source === 'unified').length;
  const dbtOnlyCount = filteredUnifiedModels.filter(m => m.source === 'dbt_only').length;
  const databaseOnlyCount = filteredUnifiedModels.filter(m => m.source === 'database_only').length;

  // Render unified model card
  const renderUnifiedModelCard = (model: UnifiedDataModel) => {
    const getSourceBadge = () => {
      switch (model.source) {
        case 'unified':
          return (
            <Badge variant="secondary" className="bg-blue-100 text-blue-800">
              <CheckCircle className="w-3 h-3 mr-1" />
              Unified
            </Badge>
          );
        case 'dbt_only':
          return <Badge variant="outline">dbt Model</Badge>;
        case 'database_only':
          return (
            <Badge variant="secondary" className="bg-green-100 text-green-800">
              <Cable className="w-3 h-3 mr-1" />
              Database
            </Badge>
          );
      }
    };

    const getIcon = () => {
      switch (model.source) {
        case 'unified':
          return <GitBranch className="w-4 h-4 text-blue-600" />;
        case 'dbt_only':
          return <GitBranch className="w-4 h-4" />;
        case 'database_only':
          return <Cable className="w-4 h-4 text-green-600" />;
      }
    };

    const getBorderClass = () => {
      switch (model.source) {
        case 'unified':
          return 'border-blue-200';
        case 'dbt_only':
          return '';
        case 'database_only':
          return 'border-green-200';
      }
    };

    const columnCount = model.databaseInfo?.columns.length || model.dbtInfo?.columns.length || 0;

    return (
      <Card key={model.id} className={`hover:shadow-md transition-shadow ${getBorderClass()}`}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg flex items-center gap-2">
              {getIcon()}
              {model.name}
            </CardTitle>
            <div className="flex gap-1">
              {getSourceBadge()}
              {model.databaseInfo?.isUsedInDbt && model.source === 'database_only' && (
                <Badge variant="outline" className="text-xs">dbt</Badge>
              )}
            </div>
          </div>
          <CardDescription>
            {model.description || `${model.source.replace('_', ' ')} - ${model.name}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 text-sm">
            {/* Database information */}
            {model.databaseInfo && (
              <>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Database:</span>
                  <span>{model.databaseInfo.database.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Schema:</span>
                  <span>{model.databaseInfo.schema}</span>
                </div>
                {model.databaseInfo.rowCount && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Rows:</span>
                    <span>{model.databaseInfo.rowCount.toLocaleString()}</span>
                  </div>
                )}
              </>
            )}
            
            {/* dbt information */}
            {model.dbtInfo && (
              <>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Repository:</span>
                  <span className="text-xs">{model.dbtInfo.repository}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Materialization:</span>
                  <Badge variant="secondary" className="text-xs">
                    {model.dbtInfo.materializations}
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Dependencies:</span>
                  <span>{model.dbtInfo.dependencies.length}</span>
                </div>
              </>
            )}
            
            <div className="flex justify-between">
              <span className="text-muted-foreground">Columns:</span>
              <span>{columnCount}</span>
            </div>

            {/* Tags for dbt models */}
            {model.dbtInfo?.tags && model.dbtInfo.tags.length > 0 && (
              <div className="space-y-1">
                <span className="text-muted-foreground text-xs">Tags:</span>
                <div className="flex flex-wrap gap-1">
                  {model.dbtInfo.tags.slice(0, 3).map((tag, index) => (
                    <Badge key={index} variant="outline" className="text-xs">
                      {tag}
                    </Badge>
                  ))}
                  {model.dbtInfo.tags.length > 3 && (
                    <Badge variant="outline" className="text-xs">
                      +{model.dbtInfo.tags.length - 3}
                    </Badge>
                  )}
                </div>
              </div>
            )}

            {/* Data source indicator */}
            {model.source === 'unified' && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Data Source:</span>
                <Badge variant="outline" className="text-xs bg-blue-50">
                  dbt + Database
                </Badge>
              </div>
            )}
          </div>
          <Button 
            className="w-full mt-4" 
            variant="outline" 
            size="sm"
            onClick={() => handleViewUnifiedModel(model)}
          >
            <Eye className="w-4 h-4 mr-2" />
            View {model.source === 'unified' ? 'Unified Model' : model.source === 'dbt_only' ? 'dbt Model' : 'Table Details'}
          </Button>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Data Catalog</h1>
          <p className="text-muted-foreground">
            Browse and explore your datasets, tables, and dbt models with unified metadata views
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
          <TabsTrigger value="unified">Unified Models ({unifiedCount})</TabsTrigger>
          <TabsTrigger value="dbt">dbt Only ({dbtOnlyCount})</TabsTrigger>
          <TabsTrigger value="database">Database Only ({databaseOnlyCount})</TabsTrigger>
          <TabsTrigger value="samples">Sample Data ({filteredDatasets.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="all" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {/* Unified Models */}
            {filteredUnifiedModels.map(renderUnifiedModelCard)}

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

        <TabsContent value="unified" className="space-y-4">
          {isLoadingModels || isLoadingTables ? (
            <div className="flex items-center justify-center h-32">
              <div className="text-muted-foreground">Loading unified models...</div>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredUnifiedModels
                .filter(model => model.source === 'unified')
                .map(renderUnifiedModelCard)}
            </div>
          )}
          {!isLoadingModels && !isLoadingTables && unifiedCount === 0 && (
            <div className="text-center py-8">
              <GitBranch className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">No Unified Models Found</h3>
              <p className="text-muted-foreground mb-4">
                Connect both GitHub repository and database to see unified models that combine dbt and database metadata.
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
              {filteredUnifiedModels
                .filter(model => model.source === 'dbt_only')
                .map(renderUnifiedModelCard)}
            </div>
          )}
          {!isLoadingModels && dbtOnlyCount === 0 && (
            <div className="text-center py-8">
              <GitBranch className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">No dbt-Only Models Found</h3>
              <p className="text-muted-foreground mb-4">
                All dbt models have been enhanced with database metadata. Check the "Unified Models" tab.
              </p>
            </div>
          )}
        </TabsContent>

        <TabsContent value="database" className="space-y-4">
          {isLoadingTables ? (
            <div className="flex items-center justify-center h-32">
              <div className="text-muted-foreground">Loading database tables...</div>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredUnifiedModels
                .filter(model => model.source === 'database_only')
                .map(renderUnifiedModelCard)}
            </div>
          )}
          {!isLoadingTables && databaseOnlyCount === 0 && (
            <div className="text-center py-8">
              <Cable className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">No Database-Only Tables Found</h3>
              <p className="text-muted-foreground mb-4">
                All database tables have been linked with dbt models. Check the "Unified Models" tab.
              </p>
            </div>
          )}
        </TabsContent>

        <TabsContent value="samples" className="space-y-4">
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