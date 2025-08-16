"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Database, ArrowRight, Zap, Eye, AlertCircle, Loader2 } from "lucide-react";

interface ColumnLineageNode {
  id: string;
  name: string;
  type: 'source' | 'transformation' | 'destination' | 'dbt_model';
  database: string;
  schema: string;
  table: string;
  column?: string;
  dataType?: string;
  isResolved: boolean;
}

interface ColumnLineageAnalyzerProps {
  selectedTable: string;
  selectedColumn: string;
  onRefresh?: () => void;
}

export function ColumnLineageAnalyzer({ selectedTable, selectedColumn, onRefresh }: ColumnLineageAnalyzerProps) {
  const [lineageNodes, setLineageNodes] = useState<ColumnLineageNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedTable && selectedColumn) {
      analyzeColumnLineage();
    }
  }, [selectedTable, selectedColumn]);

  const analyzeColumnLineage = async () => {
    setLoading(true);
    setError(null);
    
    try {
      // Parse table identifier
      const [database, tableName] = selectedTable.split('.');
      
      // Fetch column lineage data from the API
      const response = await fetch('/api/lineage/column-analysis', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          database,
          tableName,
          columnName: selectedColumn,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to analyze column lineage');
      }

      const data = await response.json();
      setLineageNodes(data.lineageNodes || []);
    } catch (err) {
      console.error('Column lineage analysis error:', err);
      setError(err instanceof Error ? err.message : 'Failed to analyze column lineage');
      
      // Fallback to generate sample lineage based on column name patterns
      generateSampleLineage();
    } finally {
      setLoading(false);
    }
  };

  const generateSampleLineage = () => {
    // Generate intelligent sample lineage based on column naming patterns
    const sampleNodes: ColumnLineageNode[] = [];
    const columnLower = selectedColumn.toLowerCase();
    const [database, tableName] = selectedTable.split('.');

    // Common patterns for different column types
    if (columnLower.includes('id') || columnLower.includes('key')) {
      sampleNodes.push({
        id: 'src_1',
        name: 'source_system',
        type: 'source',
        database: 'source_db',
        schema: 'public',
        table: 'raw_data',
        column: selectedColumn,
        dataType: 'INTEGER',
        isResolved: true,
      });
    }

    if (columnLower.includes('email') || columnLower.includes('name') || columnLower.includes('address')) {
      sampleNodes.push({
        id: 'trans_1',
        name: 'data_cleaning',
        type: 'transformation',
        database: 'staging',
        schema: 'clean',
        table: 'normalized_data',
        column: selectedColumn,
        dataType: 'VARCHAR',
        isResolved: true,
      });
    }

    if (columnLower.includes('created') || columnLower.includes('updated') || columnLower.includes('date')) {
      sampleNodes.push({
        id: 'trans_2',
        name: 'timestamp_conversion',
        type: 'transformation',
        database: 'staging',
        schema: 'processed',
        table: 'time_normalized',
        column: selectedColumn,
        dataType: 'TIMESTAMP',
        isResolved: true,
      });
    }

    // Add current column as destination
    sampleNodes.push({
      id: 'dest_1',
      name: tableName,
      type: 'destination',
      database,
      schema: database === 'dbt' ? 'analytics' : 'public',
      table: tableName,
      column: selectedColumn,
      isResolved: true,
    });

    setLineageNodes(sampleNodes);
  };

  const getLineageIcon = (type: string) => {
    switch (type) {
      case 'source': return <Database className="w-5 h-5 text-blue-500" />;
      case 'transformation': return <Zap className="w-5 h-5 text-orange-500" />;
      case 'destination': return <Database className="w-5 h-5 text-green-500" />;
      case 'dbt_model': return <Database className="w-5 h-5 text-purple-500" />;
      default: return <Database className="w-5 h-5" />;
    }
  };

  const getTypeBadgeVariant = (type: string) => {
    switch (type) {
      case 'source': return 'secondary';
      case 'transformation': return 'outline';
      case 'destination': return 'default';
      case 'dbt_model': return 'default';
      default: return 'outline';
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Eye className="w-5 h-5" />
            Column Lineage Analysis: {selectedTable}.{selectedColumn}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Analyzing column lineage...</span>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Eye className="w-5 h-5" />
            Column Lineage Analysis: {selectedTable}.{selectedColumn}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between p-4 bg-amber-50 border border-amber-200 rounded-lg">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-600" />
              <div>
                <p className="font-medium text-amber-800">Analysis Partially Available</p>
                <p className="text-sm text-amber-700">
                  Real-time lineage analysis failed. Showing pattern-based lineage.
                </p>
              </div>
            </div>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={analyzeColumnLineage}
              className="border-amber-300 text-amber-700 hover:bg-amber-100"
            >
              Retry Analysis
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Eye className="w-5 h-5" />
          Enhanced Column Lineage: {selectedTable}.{selectedColumn}
          <Button 
            variant="outline" 
            size="sm" 
            onClick={analyzeColumnLineage}
            className="ml-auto"
          >
            Refresh Analysis
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          {/* Column Info */}
          <div className="p-4 bg-muted rounded-lg">
            <h3 className="font-medium mb-2">{selectedColumn}</h3>
            <p className="text-sm text-muted-foreground mb-3">
              Column lineage analysis showing data flow and transformations
            </p>
            <div className="flex gap-2">
              <Badge variant="outline">
                {lineageNodes.find(n => n.column === selectedColumn)?.dataType || 'UNKNOWN'}
              </Badge>
              <Badge variant="secondary">
                {lineageNodes.length} lineage node{lineageNodes.length !== 1 ? 's' : ''}
              </Badge>
            </div>
          </div>

          {/* Enhanced Lineage Flow */}
          {lineageNodes.length > 0 ? (
            <div className="space-y-4">
              <h4 className="font-medium">Column Data Flow</h4>
              <div className="overflow-x-auto">
                <div className="flex items-center gap-4 pb-4 min-w-max">
                  {lineageNodes.map((node, index) => (
                    <div key={node.id} className="flex items-center gap-4">
                      <Card className={`min-w-[220px] ${
                        node.type === 'source' 
                          ? 'border-blue-200 bg-blue-50' 
                          : node.type === 'transformation' 
                            ? 'border-orange-200 bg-orange-50'
                            : node.type === 'dbt_model'
                              ? 'border-purple-200 bg-purple-50'
                              : 'border-green-200 bg-green-50'
                      }`}>
                        <CardContent className="p-4">
                          <div className="flex items-center gap-2 mb-2">
                            {getLineageIcon(node.type)}
                            <Badge variant={getTypeBadgeVariant(node.type)} className="capitalize">
                              {node.type.replace('_', ' ')}
                            </Badge>
                            {!node.isResolved && (
                              <Badge variant="outline" className="text-red-600 border-red-200">
                                Unresolved
                              </Badge>
                            )}
                          </div>
                          <h5 className="font-medium mb-1">{node.name}</h5>
                          <p className="text-sm text-muted-foreground mb-2">
                            {node.database}.{node.schema}.{node.table}
                            {node.column && `.${node.column}`}
                          </p>
                          {node.dataType && (
                            <Badge variant="outline" className="text-xs">
                              {node.dataType}
                            </Badge>
                          )}
                        </CardContent>
                      </Card>
                      {index < lineageNodes.length - 1 && (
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
              <p className="text-xs mt-2">
                Try connecting more data sources or adding dbt documentation
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
