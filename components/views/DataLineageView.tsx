"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { mockDatasets, DbtModel, DbtSource } from "@/data/mockData";
import { GitBranch, Database, ArrowRight, Zap, Eye, ExternalLink } from "lucide-react";
import { getCachedModelsSync, getCachedUnifiedModels } from "@/lib/cache";
import { ColumnLineageAnalyzer } from "../lineage/ColumnLineageAnalyzer";
import { DbtTableIntegration } from "../lineage/DbtTableIntegration";
import { ColumnTransformationTracker } from "../lineage/ColumnTransformationTracker";
import { DownstreamDependencyTracker } from "../lineage/DownstreamDependencyTracker";

// Unified data structure that matches the backend API response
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

export function DataLineageView() {
  const [selectedTable, setSelectedTable] = useState<string>("");
  const [selectedColumn, setSelectedColumn] = useState<string>("");
  const [dbtModels, setDbtModels] = useState<DbtModel[]>([]);
  const [dbtSources, setDbtSources] = useState<DbtSource[]>([]);
  const [unifiedModels, setUnifiedModels] = useState<UnifiedDataModel[]>([]);

  // Fetch stored dbt models, sources, and unified models using cache
  useEffect(() => {
    const fetchStoredData = async () => {
      try {
        // Fetch dbt models and sources
        const dbtData = await getCachedModelsSync();
        setDbtModels(dbtData.models || []);
        setDbtSources(dbtData.sources || []);
        
        // Fetch unified models with actual column metadata
        const unifiedData = await getCachedUnifiedModels();
        setUnifiedModels(unifiedData.models || []);
      } catch (error) {
        console.error('Error fetching stored data:', error);
      }
    };

    fetchStoredData();
  }, []);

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

  // Combine mock datasets, unified models, dbt models, and source tables for selection
  const allDatasets = [
    // Mock datasets for demo purposes
    ...mockDatasets.map(d => ({
      id: d.id,
      name: d.name,
      database: d.database,
      type: 'table' as const,
      columns: d.columns,
      source: d
    })),
    // Unified models with real column metadata
    ...unifiedModels.map(model => {
      // Use database columns if available, otherwise fall back to dbt columns
      let columns: any[] = [];
      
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

      return {
        id: model.id,
        name: model.name,
        database: model.databaseInfo?.database.database || 'dbt',
        type: model.source === 'database_only' ? 'table' as const : 'model' as const,
        columns,
        source: model
      };
    }),
    // Legacy dbt models (only if not already in unified models)
    ...dbtModels.filter(m => !unifiedModels.some(um => um.name === m.name)).map(m => ({
      id: m.id,
      name: m.name,
      database: 'dbt',
      type: 'model' as const,
      columns: m.columns.map((col, index) => ({
        id: `${m.id}_col_${index}`,
        name: col.name,
        type: col.type || 'UNKNOWN',
        description: col.description,
        businessDefinition: col.description,
        isPrimaryKey: false,
        isNullable: true,
        dataQuality: 100,
        lineage: [],
      })),
      source: m
    })),
    // Legacy source tables (only if not already in unified models)
    ...dbtSources.flatMap(s => 
      s.tables.filter(table => !unifiedModels.some(um => um.name === table.name)).map(table => ({
        id: `${s.id}_${table.name}`,
        name: table.name,
        database: s.schema,
        type: 'source' as const,
        columns: table.columns.map((col, index) => ({
          id: `${s.id}_${table.name}_col_${index}`,
          name: col.name,
          type: col.type || 'UNKNOWN',
          description: col.description,
          businessDefinition: col.description,
          isPrimaryKey: false,
          isNullable: true,
          dataQuality: 100,
          lineage: [],
        })),
        source: { ...s, tableName: table.name, tableData: table }
      }))
    )
  ];

  const getSelectedDataset = () => {
    return allDatasets.find(d => `${d.database}.${d.name}` === selectedTable);
  };

  const getSelectedColumnData = () => {
    const dataset = getSelectedDataset();
    return dataset?.columns.find(c => c.name === selectedColumn);
  };

  const getDbtModelDependencies = (modelName: string): Array<{id: string, name: string, type: string, sourceType?: string, isResolved?: boolean}> => {
    const model = dbtModels.find(m => m.name === modelName);
    if (!model) return [];
    
    const deps: Array<{id: string, name: string, type: string, sourceType?: string, isResolved?: boolean}> = [];
    
    // Add ref() and source() dependencies
    (model.dependencies ?? []).forEach((dep, index) => {
      // Check if this is a source reference (contains a dot and matches a source table)
      if (dep.includes('.')) {
        const [schemaName, tableName] = dep.split('.');
        
        // Look for matching source table
        const sourceTable = dbtSources.find(s => 
          s.schema === schemaName && s.tables.some(t => t.name === tableName)
        );
        
        if (sourceTable) {
          deps.push({
            id: `source_${index}`,
            name: dep,
            type: 'source',
            sourceType: 'source_table',
            isResolved: true
          });
        } else {
          // Direct table reference (not defined in sources.yml)
          deps.push({
            id: `direct_${index}`,
            name: dep,
            type: 'direct_table',
            sourceType: 'direct_reference',
            isResolved: false
          });
        }
      } else {
        // dbt model reference
        const referencedModel = dbtModels.find(m => m.name === dep);
        deps.push({
          id: `ref_${index}`,
          name: dep,
          type: 'dbt_model',
          sourceType: 'dbt_ref',
          isResolved: !!referencedModel
        });
      }
    });
    
    return deps;
  };

  const getLineageIcon = (type: string) => {
    switch (type) {
      case 'source': return <Database className="w-5 h-5 text-blue-500" />;
      case 'transformation': return <Zap className="w-5 h-5 text-orange-500" />;
      case 'destination': return <Database className="w-5 h-5 text-green-500" />;
      case 'dbt_model': return <GitBranch className="w-5 h-5 text-purple-500" />;
      case 'direct_table': return <Database className="w-5 h-5 text-amber-600" />;
      default: return <Database className="w-5 h-5" />;
    }
  };

  const getTypeLabel = (dep: {type: string, sourceType?: string}) => {
    switch (dep.type) {
      case 'dbt_model': return 'dbt Model';
      case 'source': return 'Source Table';
      case 'direct_table': return 'Direct Reference';
      default: return dep.type;
    }
  };

  const getTypeBadgeVariant = (type: string) => {
    switch (type) {
      case 'dbt_model': return 'default';
      case 'source': return 'secondary';
      case 'direct_table': return 'outline';
      default: return 'outline';
    }
  };

  const columnData = getSelectedColumnData();
  const selectedDataset = getSelectedDataset();
  const isDbtModel = selectedDataset?.type === 'model';
  const modelDependencies = isDbtModel ? (((selectedDataset?.source as DbtModel)?.dependencies) ?? []) : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2">
          <GitBranch className="w-6 h-6" />
          Data Lineage
        </h1>
        <p className="text-muted-foreground">
          Visualize how data flows through your systems from source to destination, including dbt model dependencies.
        </p>
      </div>

      {/* Selection Controls */}
      <Card>
        <CardHeader>
          <CardTitle>Select Data Element</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm mb-2">Table/Model</label>
              <Select value={selectedTable} onValueChange={setSelectedTable}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a table or dbt model" />
                </SelectTrigger>
                <SelectContent>
                  <div className="space-y-1">
                    {/* Unified Models */}
                    {unifiedModels.length > 0 && (
                      <>
                        <div className="px-2 py-1 text-xs font-medium text-muted-foreground">Unified Models (Database + dbt)</div>
                        {unifiedModels.filter(model => model.source === 'unified').map((model) => (
                          <SelectItem key={model.id} value={`${model.databaseInfo?.database.database || 'dbt'}.${model.name}`}>
                            <div className="flex items-center gap-2">
                              <GitBranch className="w-4 h-4 text-blue-600" />
                              {model.databaseInfo?.database.database || 'dbt'}.{model.name}
                              <Badge variant="secondary" className="text-xs bg-blue-100 text-blue-800">unified</Badge>
                            </div>
                          </SelectItem>
                        ))}
                      </>
                    )}
                    
                    {/* Database-Only Tables */}
                    {unifiedModels.filter(model => model.source === 'database_only').length > 0 && (
                      <>
                        <div className="px-2 py-1 text-xs font-medium text-muted-foreground">Database Tables</div>
                        {unifiedModels.filter(model => model.source === 'database_only').map((model) => (
                          <SelectItem key={model.id} value={`${model.databaseInfo?.database.database}.${model.name}`}>
                            <div className="flex items-center gap-2">
                              <Database className="w-4 h-4 text-green-600" />
                              {model.databaseInfo?.database.database}.{model.name}
                              <Badge variant="outline" className="text-xs">database</Badge>
                            </div>
                          </SelectItem>
                        ))}
                      </>
                    )}
                    
                    {/* dbt-Only Models */}
                    {unifiedModels.filter(model => model.source === 'dbt_only').length > 0 && (
                      <>
                        <div className="px-2 py-1 text-xs font-medium text-muted-foreground">dbt Models</div>
                        {unifiedModels.filter(model => model.source === 'dbt_only').map((model) => (
                          <SelectItem key={model.id} value={`dbt.${model.name}`}>
                            <div className="flex items-center gap-2">
                              <GitBranch className="w-4 h-4" />
                              dbt.{model.name}
                              <Badge variant="outline" className="text-xs">dbt</Badge>
                            </div>
                          </SelectItem>
                        ))}
                      </>
                    )}
                    
                    {/* Legacy Mock Data */}
                    {mockDatasets.length > 0 && (
                      <>
                        <div className="px-2 py-1 text-xs font-medium text-muted-foreground">Sample Data</div>
                        {mockDatasets.map((dataset) => (
                          <SelectItem key={dataset.id} value={`${dataset.database}.${dataset.name}`}>
                            <div className="flex items-center gap-2">
                              <Database className="w-4 h-4" />
                              {dataset.database}.{dataset.name}
                              <Badge variant="secondary" className="text-xs">sample</Badge>
                            </div>
                          </SelectItem>
                        ))}
                      </>
                    )}
                    
                    {/* Legacy dbt Models (only if not in unified) */}
                    {dbtModels.filter(m => !unifiedModels.some(um => um.name === m.name)).length > 0 && (
                      <>
                        <div className="px-2 py-1 text-xs font-medium text-muted-foreground">Legacy dbt Models</div>
                        {dbtModels.filter(m => !unifiedModels.some(um => um.name === m.name)).map((model) => (
                          <SelectItem key={model.id} value={`dbt.${model.name}`}>
                            <div className="flex items-center gap-2">
                              <GitBranch className="w-4 h-4" />
                              dbt.{model.name}
                            </div>
                          </SelectItem>
                        ))}
                      </>
                    )}
                    
                    {/* Legacy Source Tables (only if not in unified) */}
                    {dbtSources.flatMap(s => s.tables.filter(t => !unifiedModels.some(um => um.name === t.name))).length > 0 && (
                      <>
                        <div className="px-2 py-1 text-xs font-medium text-muted-foreground">Legacy Source Tables</div>
                        {dbtSources.flatMap((source) =>
                          source.tables.filter(table => !unifiedModels.some(um => um.name === table.name)).map((table) => (
                            <SelectItem key={`${source.id}_${table.name}`} value={`${source.schema}.${table.name}`}>
                              <div className="flex items-center gap-2">
                                <Database className="w-4 h-4 text-blue-500" />
                                {source.schema}.{table.name}
                                <Badge variant="outline" className="text-xs">source</Badge>
                              </div>
                            </SelectItem>
                          ))
                        )}
                      </>
                    )}
                  </div>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="block text-sm mb-2">Column</label>
              <Select 
                value={selectedColumn} 
                onValueChange={setSelectedColumn}
                disabled={!selectedTable}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a column" />
                </SelectTrigger>
                <SelectContent>
                  {getSelectedDataset()?.columns.map((column) => (
                    <SelectItem key={column.id} value={column.name}>
                      <div className="flex items-center justify-between w-full">
                        <span>{column.name}</span>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-xs">
                            {column.type}
                          </Badge>
                          {column.dataQuality && column.dataQuality < 100 && (
                            <Badge variant="outline" className="text-xs text-amber-600">
                              {column.dataQuality}% quality
                            </Badge>
                          )}
                          {!column.isNullable && (
                            <Badge variant="outline" className="text-xs text-green-600">
                              NOT NULL
                            </Badge>
                          )}
                        </div>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Model-Level Dependencies for dbt models */}
      {selectedDataset && isDbtModel && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GitBranch className="w-5 h-5" />
              dbt Model Dependencies: {selectedDataset.name}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {/* Model Info */}
              <div className="p-4 bg-muted rounded-lg">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-medium">{selectedDataset.name}</h3>
                  {(selectedDataset.source as DbtModel).repository && (
                    <Button variant="outline" size="sm" asChild>
                      <a 
                        href={`https://github.com/${(selectedDataset.source as DbtModel).repository}/blob/${(selectedDataset.source as DbtModel).branch}/${(selectedDataset.source as DbtModel).path}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        View on GitHub
                      </a>
                    </Button>
                  )}
                </div>
                <p className="text-sm text-muted-foreground mb-3">
                  {(selectedDataset.source as DbtModel).description || 'No description'}
                </p>
                <div className="flex gap-2">
                  <Badge variant="outline">
                    {(selectedDataset.source as DbtModel).materializations || 'table'}
                  </Badge>
                  <Badge variant="secondary">
                    {modelDependencies.length} dependencies
                  </Badge>
                  <Badge variant="secondary">
                    {selectedDataset.columns.length} columns
                  </Badge>
                </div>
              </div>

              {/* Dependencies Flow */}
              {modelDependencies.length > 0 ? (
                <div className="space-y-4">
                  <h4 className="font-medium">Model Dependencies</h4>
                  <div className="overflow-x-auto">
                    <div className="flex items-center gap-4 pb-4 min-w-max">
                      {getDbtModelDependencies(selectedDataset.name).map((dep) => (
                        <div key={dep.id} className="flex items-center gap-4">
                          <Card className={`min-w-[200px] ${
                            dep.type === 'source' 
                              ? 'border-blue-200 bg-blue-50' 
                              : dep.type === 'dbt_model' 
                                ? 'border-purple-200 bg-purple-50'
                                : 'border-amber-200 bg-amber-50'
                          }`}>
                            <CardContent className="p-4">
                              <div className="flex items-center gap-2 mb-2">
                                {getLineageIcon(dep.type)}
                                <Badge variant={getTypeBadgeVariant(dep.type)} className="capitalize">
                                  {getTypeLabel(dep)}
                                </Badge>
                                {!dep.isResolved && (
                                  <Badge variant="outline" className="text-red-600 border-red-200">
                                    Unresolved
                                  </Badge>
                                )}
                              </div>
                              <h5 className="font-medium">{dep.name}</h5>
                              <p className="text-sm text-muted-foreground">
                                {dep.type === 'dbt_model' ? `dbt.${dep.name}` : dep.name}
                              </p>
                              {dep.type === 'source' && dep.isResolved && (
                                <p className="text-xs text-blue-600 mt-1">
                                  Defined in sources.yml
                                </p>
                              )}
                            </CardContent>
                          </Card>
                          <ArrowRight className="w-6 h-6 text-muted-foreground flex-shrink-0" />
                        </div>
                      ))}
                      {/* Current Model */}
                      <Card className="min-w-[200px] border-green-200 bg-green-50">
                        <CardContent className="p-4">
                          <div className="flex items-center gap-2 mb-2">
                            <GitBranch className="w-4 h-4 text-green-600" />
                            <Badge variant="default" className="bg-green-600">
                              Current Model
                            </Badge>
                          </div>
                          <h5 className="font-medium">{selectedDataset.name}</h5>
                          <p className="text-sm text-muted-foreground">
                            dbt.{selectedDataset.name}
                          </p>
                        </CardContent>
                      </Card>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <GitBranch className="w-8 h-8 mx-auto mb-2" />
                  <p>This model has no upstream dependencies</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Enhanced Column-Level Lineage */}
      {selectedTable && selectedColumn ? (
        <ColumnLineageAnalyzer 
          selectedTable={selectedTable}
          selectedColumn={selectedColumn}
        />
      ) : (
        <Card>
          <CardContent className="flex items-center justify-center h-40">
            <div className="text-center text-muted-foreground">
              <GitBranch className="w-8 h-8 mx-auto mb-2" />
              <p>Select a table/model and column to view its data lineage</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Column Transformation Discovery */}
      {selectedTable && selectedColumn && (
        <ColumnTransformationTracker 
          selectedTable={selectedTable}
          selectedColumn={selectedColumn}
        />
      )}

      {/* dbt Model Table Integration */}
      <DbtTableIntegration 
        selectedModel={isDbtModel ? selectedDataset?.name : undefined}
      />

      {/* Downstream Dependency Analysis */}
      {selectedTable && (
        <DownstreamDependencyTracker 
          selectedModel={selectedTable}
        />
      )}

      {/* Enhanced Legend */}
      <Card>
        <CardHeader>
          <CardTitle>Legend</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-medium mb-2">Column Lineage Types</h4>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-blue-500" />
                  <span className="text-sm">Source System</span>
                </div>
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-orange-500" />
                  <span className="text-sm">Transformation</span>
                </div>
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-green-500" />
                  <span className="text-sm">Destination</span>
                </div>
                <div className="flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-purple-500" />
                  <span className="text-sm">dbt Model</span>
                </div>
              </div>
            </div>
            <div>
              <h4 className="text-sm font-medium mb-2">dbt Dependency Types</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-purple-500" />
                  <span className="text-sm">dbt ref() - Model Reference</span>
                </div>
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-blue-500" />
                  <span className="text-sm">dbt source() - Source Table</span>
                </div>
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-amber-600" />
                  <span className="text-sm">Direct SQL - schema.table</span>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">
              {unifiedModels.filter(m => m.source === 'unified').length}
            </div>
            <p className="text-sm text-muted-foreground">Unified Models</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">
              {unifiedModels.filter(m => m.source === 'database_only').length + mockDatasets.length}
            </div>
            <p className="text-sm text-muted-foreground">Database Tables</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">
              {unifiedModels.filter(m => m.source === 'dbt_only').length + dbtModels.filter(m => !unifiedModels.some(um => um.name === m.name)).length}
            </div>
            <p className="text-sm text-muted-foreground">dbt Models</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">
              {allDatasets.reduce((sum, d) => sum + d.columns.length, 0)}
            </div>
            <p className="text-sm text-muted-foreground">Total Columns</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">
              {dbtModels.reduce((sum, m) => sum + ((m.dependencies ?? []).length), 0)}
            </div>
            <p className="text-sm text-muted-foreground">Dependencies</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}