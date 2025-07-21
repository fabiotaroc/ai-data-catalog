"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { mockDatasets, Dataset, Column, DbtModel } from "@/data/mockData";
import { Database, FileText, GitBranch, Search, Eye } from "lucide-react";

interface DataCatalogViewProps {
  onViewColumn: (dataset: Dataset, column: Column) => void;
}

export function DataCatalogView({ onViewColumn }: DataCatalogViewProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [dbtModels, setDbtModels] = useState<DbtModel[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);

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

  // Convert dbt model to dataset format for viewing
  const dbtModelToDataset = (model: DbtModel): Dataset => {
    return {
      id: model.id,
      name: model.name,
      database: 'dbt',
      description: model.description,
      owner: 'dbt',
      lastUpdated: model.lastUpdated,
      rowCount: 0, // dbt models don't have row counts until materialized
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
      columns: model.columns.map((col, index) => ({
        id: `${model.id}_col_${index}`,
        name: col.name,
        type: col.type || 'UNKNOWN',
        description: col.description,
        businessDefinition: col.description,
        isPrimaryKey: false,
        isNullable: true,
        dataQuality: 100,
        lineage: [],
      })),
    };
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

  const handleViewDbtModel = (model: DbtModel) => {
    const dataset = dbtModelToDataset(model);
    if (dataset.columns.length > 0) {
      onViewColumn(dataset, dataset.columns[0]);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Data Catalog</h1>
          <p className="text-muted-foreground">
            Browse and explore your datasets, tables, and dbt models
          </p>
        </div>
      </div>

      <div className="flex items-center space-x-2">
        <Search className="w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Search datasets, models, or descriptions..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="max-w-md"
        />
      </div>

      <Tabs defaultValue="all" className="w-full">
        <TabsList>
          <TabsTrigger value="all">All ({filteredDatasets.length + filteredDbtModels.length})</TabsTrigger>
          <TabsTrigger value="databases">Database Tables ({filteredDatasets.length})</TabsTrigger>
          <TabsTrigger value="dbt">dbt Models ({filteredDbtModels.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="all" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {/* Database Tables */}
            {filteredDatasets.map((dataset) => (
              <Card key={dataset.id} className="hover:shadow-md transition-shadow">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Database className="w-4 h-4" />
                      {dataset.name}
                    </CardTitle>
                    <Badge variant="secondary">Table</Badge>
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

            {/* dbt Models */}
            {filteredDbtModels.map((model) => (
              <Card key={model.id} className="hover:shadow-md transition-shadow">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <GitBranch className="w-4 h-4" />
                      {model.name}
                    </CardTitle>
                    <Badge variant="outline">dbt Model</Badge>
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
                      <span>{model.columns.length}</span>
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
            ))}
          </div>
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
                    <Badge variant="secondary">Table</Badge>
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

        <TabsContent value="dbt" className="space-y-4">
          {isLoadingModels ? (
            <div className="flex items-center justify-center h-32">
              <div className="text-muted-foreground">Loading dbt models...</div>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredDbtModels.map((model) => (
                <Card key={model.id} className="hover:shadow-md transition-shadow">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <GitBranch className="w-4 h-4" />
                        {model.name}
                      </CardTitle>
                      <Badge variant="outline">dbt Model</Badge>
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
                        <span>{model.columns.length}</span>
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
              ))}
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
      </Tabs>
    </div>
  );
}