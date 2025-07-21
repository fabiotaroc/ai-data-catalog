import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Dataset, Column, mockDatasets } from "@/data/mockData";
import { Database, Table as TableIcon, Key, Info, ArrowRight } from "lucide-react";

interface DataCatalogViewProps {
  onViewColumn: (dataset: Dataset, column: Column) => void;
}

export function DataCatalogView({ onViewColumn }: DataCatalogViewProps) {
  const [selectedDataset, setSelectedDataset] = useState<Dataset | null>(null);

  const handleDatasetClick = (dataset: Dataset) => {
    setSelectedDataset(dataset);
  };

  const getQualityColor = (quality: number) => {
    if (quality >= 95) return "bg-green-500";
    if (quality >= 85) return "bg-yellow-500";
    return "bg-red-500";
  };

  return (
    <div className="space-y-6">
      <div>
        <h1>Data Catalog</h1>
        <p className="text-muted-foreground">
          Explore your organization's data assets, view column definitions, and understand data lineage.
        </p>
      </div>

      <Tabs defaultValue="datasets" className="space-y-4">
        <TabsList>
          <TabsTrigger value="datasets">Datasets</TabsTrigger>
          <TabsTrigger value="columns">Column Details</TabsTrigger>
        </TabsList>

        <TabsContent value="datasets" className="space-y-4">
          <div className="grid gap-4">
            {mockDatasets.map((dataset) => (
              <Card 
                key={dataset.id} 
                className="cursor-pointer hover:shadow-md transition-shadow"
                onClick={() => handleDatasetClick(dataset)}
              >
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2">
                      <Database className="w-5 h-5" />
                      {dataset.database}.{dataset.name}
                    </CardTitle>
                    <Badge variant="outline">
                      {dataset.rowCount.toLocaleString()} rows
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground mb-4">{dataset.description}</p>
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <span>Owner: {dataset.owner}</span>
                    <span>Last updated: {dataset.lastUpdated}</span>
                    <span>{dataset.columns.length} columns</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="columns" className="space-y-4">
          {selectedDataset ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Button 
                  variant="ghost" 
                  onClick={() => setSelectedDataset(null)}
                  className="p-0 h-auto"
                >
                  ← Back to datasets
                </Button>
              </div>
              
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <TableIcon className="w-5 h-5" />
                    {selectedDataset.database}.{selectedDataset.name}
                  </CardTitle>
                  <p className="text-muted-foreground">{selectedDataset.description}</p>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Column Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead>Quality</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedDataset.columns.map((column) => (
                        <TableRow key={column.id}>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              {column.isPrimaryKey && <Key className="w-4 h-4 text-yellow-500" />}
                              <span>{column.name}</span>
                              {!column.isNullable && <Badge variant="secondary" className="text-xs">NOT NULL</Badge>}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{column.type}</Badge>
                          </TableCell>
                          <TableCell>{column.description}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className={`w-3 h-3 rounded-full ${getQualityColor(column.dataQuality)}`} />
                              <span>{column.dataQuality}%</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Button 
                              variant="ghost" 
                              size="sm"
                              onClick={() => onViewColumn(selectedDataset, column)}
                            >
                              <Info className="w-4 h-4 mr-1" />
                              Details
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          ) : (
            <Card>
              <CardContent className="flex items-center justify-center h-40">
                <div className="text-center text-muted-foreground">
                  <TableIcon className="w-8 h-8 mx-auto mb-2" />
                  <p>Select a dataset to view its columns</p>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}