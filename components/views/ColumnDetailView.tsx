"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dataset, Column } from "@/data/mockData";
import { 
  ArrowLeft, 
  Key, 
  Database, 
  GitBranch, 
  ExternalLink, 
  FileText, 
  Tag,
  Code2
} from "lucide-react";

interface ColumnDetailViewProps {
  dataset: Dataset;
  column: Column;
  onBack: () => void;
}

export function ColumnDetailView({ dataset, column, onBack }: ColumnDetailViewProps) {
  const getQualityColor = (quality: number) => {
    if (quality >= 95) return "bg-green-500";
    if (quality >= 85) return "bg-yellow-500";
    return "bg-red-500";
  };

  const isDbtModel = dataset.source === 'dbt_model';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={onBack} className="flex items-center gap-2">
            <ArrowLeft className="w-4 h-4" />
            Back to Catalog
          </Button>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              {isDbtModel ? <GitBranch className="w-6 h-6" /> : <Database className="w-6 h-6" />}
              {dataset.name}
            </h1>
            <p className="text-muted-foreground">
              {isDbtModel ? 'dbt Model' : `${dataset.database} table`} • {dataset.columns.length} columns
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Badge variant={isDbtModel ? "outline" : "secondary"}>
            {isDbtModel ? 'dbt Model' : 'Database Table'}
          </Badge>
          {isDbtModel && dataset.githubInfo && (
            <Button variant="outline" size="sm" asChild>
              <a 
                href={dataset.githubInfo.url} 
                target="_blank" 
                rel="noopener noreferrer"
                className="flex items-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                View on GitHub
              </a>
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Dataset Overview */}
        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Dataset Overview</CardTitle>
              <CardDescription>{dataset.description}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-sm font-medium text-muted-foreground">Owner</span>
                  <p>{dataset.owner}</p>
                </div>
                <div>
                  <span className="text-sm font-medium text-muted-foreground">Last Updated</span>
                  <p>{new Date(dataset.lastUpdated).toLocaleDateString()}</p>
                </div>
                {!isDbtModel && (
                  <div>
                    <span className="text-sm font-medium text-muted-foreground">Row Count</span>
                    <p>{dataset.rowCount.toLocaleString()}</p>
                  </div>
                )}
                <div>
                  <span className="text-sm font-medium text-muted-foreground">Columns</span>
                  <p>{dataset.columns.length}</p>
                </div>
              </div>

              {/* dbt-specific information */}
              {isDbtModel && dataset.dbtInfo && (
                <>
                  <Separator />
                  <div className="space-y-3">
                    <h4 className="font-medium">dbt Model Information</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <span className="text-sm font-medium text-muted-foreground">Materialization</span>
                        <p>
                          <Badge variant="secondary">
                            {dataset.dbtInfo.materializations || 'table'}
                          </Badge>
                        </p>
                      </div>
                      <div>
                        <span className="text-sm font-medium text-muted-foreground">Dependencies</span>
                        <p>{dataset.dbtInfo.dependencies.length} models</p>
                      </div>
                    </div>
                    
                    {dataset.dbtInfo.tags.length > 0 && (
                      <div>
                        <span className="text-sm font-medium text-muted-foreground">Tags</span>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {dataset.dbtInfo.tags.map((tag, index) => (
                            <Badge key={index} variant="outline" className="text-xs">
                              <Tag className="w-3 h-3 mr-1" />
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {dataset.dbtInfo.dependencies.length > 0 && (
                      <div>
                        <span className="text-sm font-medium text-muted-foreground">Dependencies</span>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {dataset.dbtInfo.dependencies.map((dep, index) => (
                            <Badge key={index} variant="outline" className="text-xs">
                              <GitBranch className="w-3 h-3 mr-1" />
                              {dep}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* GitHub information */}
              {dataset.githubInfo && (
                <>
                  <Separator />
                  <div className="space-y-3">
                    <h4 className="font-medium">GitHub Information</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <span className="text-sm font-medium text-muted-foreground">Repository</span>
                        <p className="text-sm">{dataset.githubInfo.repo}</p>
                      </div>
                      <div>
                        <span className="text-sm font-medium text-muted-foreground">Branch</span>
                        <p className="text-sm">{dataset.githubInfo.branch}</p>
                      </div>
                      <div className="col-span-2">
                        <span className="text-sm font-medium text-muted-foreground">File Path</span>
                        <p className="text-sm font-mono bg-muted p-2 rounded">
                          {dataset.githubInfo.path}
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* SQL Code for dbt models */}
          {isDbtModel && dataset.dbtInfo?.rawSql && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Code2 className="w-5 h-5" />
                  SQL Code
                </CardTitle>
                <CardDescription>dbt model SQL definition</CardDescription>
              </CardHeader>
              <CardContent>
                <pre className="bg-muted p-4 rounded-lg overflow-x-auto text-sm">
                  <code>{dataset.dbtInfo.rawSql}</code>
                </pre>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Column Details Sidebar */}
        <div>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {column.isPrimaryKey && <Key className="w-4 h-4 text-yellow-500" />}
                {column.name}
              </CardTitle>
              <CardDescription>{column.type}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <span className="text-sm font-medium text-muted-foreground">Description</span>
                <p className="text-sm mt-1">{column.description}</p>
              </div>

              <div>
                <span className="text-sm font-medium text-muted-foreground">Business Definition</span>
                <p className="text-sm mt-1">{column.businessDefinition}</p>
              </div>

              <Separator />

              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-sm font-medium text-muted-foreground">Primary Key</span>
                  <Badge variant={column.isPrimaryKey ? "default" : "secondary"}>
                    {column.isPrimaryKey ? "Yes" : "No"}
                  </Badge>
                </div>

                <div className="flex justify-between">
                  <span className="text-sm font-medium text-muted-foreground">Nullable</span>
                  <Badge variant={column.isNullable ? "secondary" : "default"}>
                    {column.isNullable ? "Yes" : "No"}
                  </Badge>
                </div>

                <div className="flex justify-between">
                  <span className="text-sm font-medium text-muted-foreground">Data Quality</span>
                  <div className="flex items-center gap-2">
                    <div className={`w-3 h-3 rounded-full ${getQualityColor(column.dataQuality)}`} />
                    <span className="text-sm">{column.dataQuality}%</span>
                  </div>
                </div>
              </div>

              {column.lineage.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <span className="text-sm font-medium text-muted-foreground">Data Lineage</span>
                    <div className="mt-2 space-y-2">
                      {column.lineage.map((node, index) => (
                        <div key={node.id} className="flex items-center gap-2 text-xs">
                          <Badge 
                            variant={
                              node.type === 'source' ? 'default' : 
                              node.type === 'transformation' ? 'secondary' : 'outline'
                            }
                            className="text-xs"
                          >
                            {node.type}
                          </Badge>
                          <span className="text-muted-foreground">
                            {node.database}.{node.table}
                            {node.column && `.${node.column}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* All Columns Table */}
      <Card>
        <CardHeader>
          <CardTitle>All Columns</CardTitle>
          <CardDescription>Complete column listing for this {isDbtModel ? 'model' : 'table'}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3">
            {dataset.columns.map((col) => (
              <div 
                key={col.id} 
                className={`p-3 border rounded-lg transition-colors ${
                  col.id === column.id ? 'bg-muted border-primary' : 'hover:bg-muted/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {col.isPrimaryKey && <Key className="w-4 h-4 text-yellow-500" />}
                    <span className="font-medium">{col.name}</span>
                    <Badge variant="outline" className="text-xs">{col.type}</Badge>
                    {!col.isNullable && <Badge variant="secondary" className="text-xs">NOT NULL</Badge>}
                  </div>
                  <div className="flex items-center gap-2">
                    <div className={`w-3 h-3 rounded-full ${getQualityColor(col.dataQuality)}`} />
                    <span className="text-sm text-muted-foreground">{col.dataQuality}%</span>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground mt-1">{col.description}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}