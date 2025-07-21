import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { mockDatasets } from "@/data/mockData";
import { GitBranch, Database, ArrowRight, Zap, Eye } from "lucide-react";

export function DataLineageView() {
  const [selectedTable, setSelectedTable] = useState<string>("");
  const [selectedColumn, setSelectedColumn] = useState<string>("");

  const getSelectedDataset = () => {
    return mockDatasets.find(d => `${d.database}.${d.name}` === selectedTable);
  };

  const getSelectedColumnData = () => {
    const dataset = getSelectedDataset();
    return dataset?.columns.find(c => c.name === selectedColumn);
  };

  const getLineageIcon = (type: string) => {
    switch (type) {
      case 'source': return <Database className="w-5 h-5 text-blue-500" />;
      case 'transformation': return <Zap className="w-5 h-5 text-orange-500" />;
      case 'destination': return <Database className="w-5 h-5 text-green-500" />;
      default: return <Database className="w-5 h-5" />;
    }
  };

  const columnData = getSelectedColumnData();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2">
          <GitBranch className="w-6 h-6" />
          Data Lineage
        </h1>
        <p className="text-muted-foreground">
          Visualize how data flows through your systems from source to destination.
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
              <label className="block text-sm mb-2">Table</label>
              <Select value={selectedTable} onValueChange={setSelectedTable}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a table" />
                </SelectTrigger>
                <SelectContent>
                  {mockDatasets.map((dataset) => (
                    <SelectItem key={dataset.id} value={`${dataset.database}.${dataset.name}`}>
                      {dataset.database}.{dataset.name}
                    </SelectItem>
                  ))}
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

      {/* Lineage Visualization */}
      {columnData ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Eye className="w-5 h-5" />
              Lineage for {selectedTable}.{selectedColumn}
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

              {/* Lineage Flow */}
              <div className="space-y-4">
                <h4 className="font-medium">Data Flow</h4>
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

              {/* Legend */}
              <div className="border-t pt-4">
                <h4 className="font-medium mb-3">Legend</h4>
                <div className="flex flex-wrap gap-4">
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
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex items-center justify-center h-40">
            <div className="text-center text-muted-foreground">
              <GitBranch className="w-8 h-8 mx-auto mb-2" />
              <p>Select a table and column to view its data lineage</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">{mockDatasets.length}</div>
            <p className="text-sm text-muted-foreground">Total Tables</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">
              {mockDatasets.reduce((sum, d) => sum + d.columns.length, 0)}
            </div>
            <p className="text-sm text-muted-foreground">Total Columns</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">3</div>
            <p className="text-sm text-muted-foreground">Data Sources</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}