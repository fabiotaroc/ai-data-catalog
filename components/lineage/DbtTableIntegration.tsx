"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Database, GitBranch, Link, CheckCircle, XCircle, AlertTriangle, ExternalLink, Loader2 } from "lucide-react";

interface DbtTableMapping {
  dbtModel: {
    id: string;
    name: string;
    description: string;
    materializations: string;
    targetSchema: string;
    targetDatabase: string;
    repository: string;
    path: string;
    dependencies: string[];
  };
  linkedTable?: {
    id: string;
    tableName: string;
    schemaName: string;
    tableType: string;
    rowCount: number;
    sizeBytes: number;
    database: string;
  };
  isLinked: boolean;
  suggestions?: Array<{
    id: string;
    tableName: string;
    schemaName: string;
    confidence: number;
    reason: string;
  }>;
}

interface DbtTableIntegrationProps {
  selectedModel?: string;
  onLinkingComplete?: () => void;
}

export function DbtTableIntegration({ selectedModel, onLinkingComplete }: DbtTableIntegrationProps) {
  const [mappings, setMappings] = useState<DbtTableMapping[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadDbtTableMappings();
  }, [selectedModel]);

  const loadDbtTableMappings = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch('/api/lineage/dbt-table-integration', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Failed to load dbt table mappings');
      }

      const data = await response.json();
      
      // Filter by selected model if provided
      const filteredMappings = selectedModel 
        ? data.mappings.filter((m: DbtTableMapping) => m.dbtModel.name === selectedModel)
        : data.mappings;
        
      setMappings(filteredMappings);
    } catch (err) {
      console.error('Error loading dbt table mappings:', err);
      setError(err instanceof Error ? err.message : 'Failed to load mappings');
    } finally {
      setLoading(false);
    }
  };

  const linkTableToModel = async (modelId: string, tableId: string) => {
    try {
      const response = await fetch('/api/lineage/dbt-table-integration', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'link',
          modelId,
          tableId,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to link table to model');
      }

      // Refresh mappings
      await loadDbtTableMappings();
      onLinkingComplete?.();
    } catch (err) {
      console.error('Error linking table to model:', err);
      setError(err instanceof Error ? err.message : 'Failed to link table');
    }
  };

  const unlinkTableFromModel = async (modelId: string) => {
    try {
      const response = await fetch('/api/lineage/dbt-table-integration', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'unlink',
          modelId,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to unlink table from model');
      }

      // Refresh mappings
      await loadDbtTableMappings();
      onLinkingComplete?.();
    } catch (err) {
      console.error('Error unlinking table from model:', err);
      setError(err instanceof Error ? err.message : 'Failed to unlink table');
    }
  };

  const getStatusIcon = (mapping: DbtTableMapping) => {
    if (mapping.isLinked) {
      return <CheckCircle className="w-5 h-5 text-green-500" />;
    } else if (mapping.suggestions && mapping.suggestions.length > 0) {
      return <AlertTriangle className="w-5 h-5 text-amber-500" />;
    } else {
      return <XCircle className="w-5 h-5 text-red-500" />;
    }
  };

  const getStatusText = (mapping: DbtTableMapping) => {
    if (mapping.isLinked) {
      return 'Linked';
    } else if (mapping.suggestions && mapping.suggestions.length > 0) {
      return 'Suggestions Available';
    } else {
      return 'Not Linked';
    }
  };

  const getStatusVariant = (mapping: DbtTableMapping) => {
    if (mapping.isLinked) {
      return 'default';
    } else if (mapping.suggestions && mapping.suggestions.length > 0) {
      return 'secondary';
    } else {
      return 'outline';
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Link className="w-5 h-5" />
            dbt Model ↔ Database Table Integration
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Loading dbt table mappings...</span>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Link className="w-5 h-5" />
          dbt Model ↔ Database Table Integration
          <Button 
            variant="outline" 
            size="sm" 
            onClick={loadDbtTableMappings}
            className="ml-auto"
          >
            Refresh Mappings
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {error && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-red-800">{error}</p>
            </div>
          )}

          {mappings.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Database className="w-8 h-8 mx-auto mb-2" />
              <p>No dbt models found</p>
              <p className="text-xs mt-2">
                Sync your dbt repository to see model integrations
              </p>
            </div>
          ) : (
            <div className="grid gap-4">
              {mappings.map((mapping) => (
                <Card key={mapping.dbtModel.id} className="border-l-4 border-l-blue-500">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <GitBranch className="w-4 h-4 text-purple-500" />
                          <h3 className="font-medium">{mapping.dbtModel.name}</h3>
                          <Badge variant={getStatusVariant(mapping)} className="flex items-center gap-1">
                            {getStatusIcon(mapping)}
                            {getStatusText(mapping)}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground mb-2">
                          {mapping.dbtModel.description || 'No description'}
                        </p>
                        <div className="flex gap-2 text-xs">
                          <Badge variant="outline">{mapping.dbtModel.materializations}</Badge>
                          <Badge variant="outline">
                            {mapping.dbtModel.targetDatabase}.{mapping.dbtModel.targetSchema}
                          </Badge>
                          <Badge variant="outline">
                            {mapping.dbtModel.dependencies.length} deps
                          </Badge>
                        </div>
                      </div>
                      <Button variant="ghost" size="sm" asChild>
                        <a 
                          href={`https://github.com/${mapping.dbtModel.repository}/blob/main/${mapping.dbtModel.path}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          View Source
                        </a>
                      </Button>
                    </div>

                    {/* Linked Table Section */}
                    {mapping.isLinked && mapping.linkedTable ? (
                      <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <Database className="w-4 h-4 text-green-600" />
                              <span className="font-medium text-green-800">
                                {mapping.linkedTable.database}.{mapping.linkedTable.schemaName}.{mapping.linkedTable.tableName}
                              </span>
                            </div>
                            <div className="flex gap-2 text-xs">
                              <Badge variant="outline" className="bg-white">
                                {mapping.linkedTable.tableType}
                              </Badge>
                              <Badge variant="outline" className="bg-white">
                                {mapping.linkedTable.rowCount?.toLocaleString() || '0'} rows
                              </Badge>
                              <Badge variant="outline" className="bg-white">
                                {mapping.linkedTable.sizeBytes ? `${(mapping.linkedTable.sizeBytes / 1024 / 1024).toFixed(1)} MB` : '0 MB'}
                              </Badge>
                            </div>
                          </div>
                          <Button 
                            variant="outline" 
                            size="sm" 
                            onClick={() => unlinkTableFromModel(mapping.dbtModel.id)}
                            className="text-red-600 border-red-200 hover:bg-red-50"
                          >
                            Unlink
                          </Button>
                        </div>
                      </div>
                    ) : (
                      /* Suggestions Section */
                      mapping.suggestions && mapping.suggestions.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="text-sm font-medium text-amber-800">Suggested Table Matches:</h4>
                          {mapping.suggestions.map((suggestion) => (
                            <div 
                              key={suggestion.id} 
                              className="p-3 bg-amber-50 border border-amber-200 rounded-lg"
                            >
                              <div className="flex items-center justify-between">
                                <div>
                                  <div className="flex items-center gap-2 mb-1">
                                    <Database className="w-4 h-4 text-amber-600" />
                                    <span className="font-medium text-amber-800">
                                      {suggestion.schemaName}.{suggestion.tableName}
                                    </span>
                                    <Badge variant="outline" className="bg-white">
                                      {suggestion.confidence}% match
                                    </Badge>
                                  </div>
                                  <p className="text-xs text-amber-700">{suggestion.reason}</p>
                                </div>
                                <Button 
                                  variant="outline" 
                                  size="sm" 
                                  onClick={() => linkTableToModel(mapping.dbtModel.id, suggestion.id)}
                                  className="text-green-600 border-green-200 hover:bg-green-50"
                                >
                                  Link
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )
                    )}

                    {!mapping.isLinked && (!mapping.suggestions || mapping.suggestions.length === 0) && (
                      <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg text-center">
                        <p className="text-sm text-gray-600">
                          No matching database tables found. This model may create a new table or reference external data.
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Summary Stats */}
          {mappings.length > 0 && (
            <div className="grid grid-cols-3 gap-4 pt-4 border-t">
              <div className="text-center">
                <div className="text-lg font-bold text-green-600">
                  {mappings.filter(m => m.isLinked).length}
                </div>
                <div className="text-xs text-muted-foreground">Linked Models</div>
              </div>
              <div className="text-center">
                <div className="text-lg font-bold text-amber-600">
                  {mappings.filter(m => !m.isLinked && m.suggestions && m.suggestions.length > 0).length}
                </div>
                <div className="text-xs text-muted-foreground">Suggestions Available</div>
              </div>
              <div className="text-center">
                <div className="text-lg font-bold text-red-600">
                  {mappings.filter(m => !m.isLinked && (!m.suggestions || m.suggestions.length === 0)).length}
                </div>
                <div className="text-xs text-muted-foreground">Unlinked Models</div>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
