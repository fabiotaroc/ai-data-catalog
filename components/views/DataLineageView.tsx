"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { mockDatasets, DbtModel, DbtSource } from "@/data/mockData";
import { GitBranch, Database, ArrowRight, Zap, Eye, ExternalLink } from "lucide-react";

export function DataLineageView() {
  const [selectedTable, setSelectedTable] = useState<string>("");
  const [selectedColumn, setSelectedColumn] = useState<string>("");
  const [dbtModels, setDbtModels] = useState<DbtModel[]>([]);
  const [dbtSources, setDbtSources] = useState<DbtSource[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);

  // Fetch stored dbt models and sources
  useEffect(() => {
    const fetchStoredData = async () => {
      setIsLoadingModels(true);
      try {
        const response = await fetch('/api/models/sync');
        if (response.ok) {
          const data = await response.json();
          setDbtModels(data.models || []);
          setDbtSources(data.sources || []);
        }
      } catch (error) {
        console.error('Error fetching stored data:', error);
      } finally {
        setIsLoadingModels(false);
      }
    };

    fetchStoredData();
  }, []);

  // Combine mock datasets, dbt models, and source tables for selection
  const allDatasets = [
    ...mockDatasets.map(d => ({
      id: d.id,
      name: d.name,
      database: d.database,
      type: 'table' as const,
      columns: d.columns,
      source: d
    })),
    ...dbtModels.map(m => ({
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
    // Add source tables as individual datasets
    ...dbtSources.flatMap(s => 
      s.tables.map(table => ({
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
    model.dependencies.forEach((dep, index) => {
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
                    <div className="px-2 py-1 text-xs font-medium text-muted-foreground">Database Tables</div>
                    {mockDatasets.map((dataset) => (
                      <SelectItem key={dataset.id} value={`${dataset.database}.${dataset.name}`}>
                        <div className="flex items-center gap-2">
                          <Database className="w-4 h-4" />
                          {dataset.database}.{dataset.name}
                        </div>
                      </SelectItem>
                    ))}
                    {dbtModels.length > 0 && (
                      <>
                        <div className="px-2 py-1 text-xs font-medium text-muted-foreground">dbt Models</div>
                        {dbtModels.map((model) => (
                          <SelectItem key={model.id} value={`dbt.${model.name}`}>
                            <div className="flex items-center gap-2">
                              <GitBranch className="w-4 h-4" />
                              dbt.{model.name}
                            </div>
                          </SelectItem>
                        ))}
                      </>
                    )}
                    {dbtSources.length > 0 && (
                      <>
                        <div className="px-2 py-1 text-xs font-medium text-muted-foreground">Source Tables</div>
                        {dbtSources.flatMap((source) =>
                          source.tables.map((table) => (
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
                      {column.name} ({column.type})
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
                    {(selectedDataset.source as DbtModel).dependencies.length} dependencies
                  </Badge>
                  <Badge variant="secondary">
                    {selectedDataset.columns.length} columns
                  </Badge>
                </div>
              </div>

              {/* Dependencies Flow */}
              {(selectedDataset.source as DbtModel).dependencies.length > 0 ? (
                <div className="space-y-4">
                  <h4 className="font-medium">Model Dependencies</h4>
                  <div className="overflow-x-auto">
                    <div className="flex items-center gap-4 pb-4 min-w-max">
                      {getDbtModelDependencies(selectedDataset.name).map((dep, index) => (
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

      {/* Column-Level Lineage */}
      {columnData ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Eye className="w-5 h-5" />
              Column Lineage: {selectedTable}.{selectedColumn}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {/* Column Info */}
              <div className="p-4 bg-muted rounded-lg">
                <h3 className="font-medium mb-2">{columnData.name}</h3>
                <p className="text-sm text-muted-foreground mb-3">{columnData.businessDefinition}</p>
                <div className="flex gap-2">
                  <Badge variant="outline">{columnData.type}</Badge>
                  <Badge variant={columnData.isPrimaryKey ? "default" : "secondary"}>
                    {columnData.isPrimaryKey ? "Primary Key" : "Column"}
                  </Badge>
                </div>
              </div>

              {/* Traditional Lineage Flow (for database tables) */}
              {columnData.lineage.length > 0 ? (
                <div className="space-y-4">
                  <h4 className="font-medium">Column Data Flow</h4>
                  <div className="overflow-x-auto">
                    <div className="flex items-center gap-4 pb-4 min-w-max">
                      {columnData.lineage.map((node, index) => (
                        <div key={node.id} className="flex items-center gap-4">
                          <Card className="min-w-[200px]">
                            <CardContent className="p-4">
                              <div className="flex items-center gap-2 mb-2">
                                {getLineageIcon(node.type)}
                                <Badge variant="outline" className="capitalize">
                                  {node.type}
                                </Badge>
                              </div>
                              <h5 className="font-medium">{node.name}</h5>
                              <p className="text-sm text-muted-foreground">
                                {node.database}.{node.table}
                                {node.column && `.${node.column}`}
                              </p>
                            </CardContent>
                          </Card>
                          {index < columnData.lineage.length - 1 && (
                            <ArrowRight className="w-6 h-6 text-muted-foreground flex-shrink-0" />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <Eye className="w-8 h-8 mx-auto mb-2" />
                  <p>No column-level lineage data available</p>
                  {isDbtModel && <p className="text-xs">dbt model dependencies are shown above</p>}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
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
            <div className="text-2xl font-bold">{mockDatasets.length}</div>
            <p className="text-sm text-muted-foreground">Database Tables</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">{dbtModels.length}</div>
            <p className="text-sm text-muted-foreground">dbt Models</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">
              {dbtSources.reduce((sum, s) => sum + s.tables.length, 0)}
            </div>
            <p className="text-sm text-muted-foreground">Source Tables</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">
              {mockDatasets.reduce((sum, d) => sum + d.columns.length, 0) + 
               dbtModels.reduce((sum, m) => sum + m.columns.length, 0) +
               dbtSources.reduce((sum, s) => sum + s.tables.reduce((tSum, t) => tSum + t.columns.length, 0), 0)}
            </div>
            <p className="text-sm text-muted-foreground">Total Columns</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">
              {dbtModels.reduce((sum, m) => sum + m.dependencies.length, 0)}
            </div>
            <p className="text-sm text-muted-foreground">Dependencies</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}