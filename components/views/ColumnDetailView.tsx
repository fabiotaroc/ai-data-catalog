import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Separator } from "../ui/separator";
import { Dataset, Column } from "@/data/mockData";
import { ArrowLeft, Key, GitBranch, Database, ArrowRight } from "lucide-react";

interface ColumnDetailViewProps {
  dataset: Dataset;
  column: Column;
  onBack: () => void;
}

export function ColumnDetailView({ dataset, column, onBack }: ColumnDetailViewProps) {
  const getLineageIcon = (type: string) => {
    switch (type) {
      case 'source': return <Database className="w-4 h-4 text-blue-500" />;
      case 'transformation': return <GitBranch className="w-4 h-4 text-orange-500" />;
      case 'destination': return <Database className="w-4 h-4 text-green-500" />;
      default: return <Database className="w-4 h-4" />;
    }
  };

  const getQualityColor = (quality: number) => {
    if (quality >= 95) return "text-green-600 bg-green-50";
    if (quality >= 85) return "text-yellow-600 bg-yellow-50";
    return "text-red-600 bg-red-50";
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" onClick={onBack} className="p-0 h-auto">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to catalog
        </Button>
      </div>

      <div>
        <h1 className="flex items-center gap-2">
          {column.isPrimaryKey && <Key className="w-6 h-6 text-yellow-500" />}
          {column.name}
        </h1>
        <p className="text-muted-foreground">
          {dataset.database}.{dataset.name}.{column.name}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Column Information */}
        <Card>
          <CardHeader>
            <CardTitle>Column Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="block text-sm mb-1">Data Type</label>
              <Badge variant="outline">{column.type}</Badge>
            </div>
            
            <div>
              <label className="block text-sm mb-1">Description</label>
              <p>{column.description}</p>
            </div>

            <Separator />

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm mb-1">Primary Key</label>
                <Badge variant={column.isPrimaryKey ? "default" : "secondary"}>
                  {column.isPrimaryKey ? "Yes" : "No"}
                </Badge>
              </div>
              <div>
                <label className="block text-sm mb-1">Nullable</label>
                <Badge variant={column.isNullable ? "secondary" : "default"}>
                  {column.isNullable ? "Yes" : "No"}
                </Badge>
              </div>
            </div>

            <div>
              <label className="block text-sm mb-1">Data Quality Score</label>
              <div className={`inline-flex items-center px-2 py-1 rounded-md ${getQualityColor(column.dataQuality)}`}>
                {column.dataQuality}%
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Business Definition */}
        <Card>
          <CardHeader>
            <CardTitle>Business Definition</CardTitle>
          </CardHeader>
          <CardContent>
            <p>{column.businessDefinition}</p>
          </CardContent>
        </Card>
      </div>

      {/* Data Lineage */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GitBranch className="w-5 h-5" />
            Data Lineage
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Trace the journey of this data from source to destination
            </p>
            
            <div className="flex flex-wrap items-center gap-2">
              {column.lineage.map((node, index) => (
                <div key={node.id} className="flex items-center gap-2">
                  <div className="flex items-center gap-2 px-3 py-2 border rounded-lg bg-card">
                    {getLineageIcon(node.type)}
                    <div className="text-sm">
                      <div className="font-medium">{node.name}</div>
                      <div className="text-muted-foreground">
                        {node.database}.{node.table}
                        {node.column && `.${node.column}`}
                      </div>
                    </div>
                  </div>
                  {index < column.lineage.length - 1 && (
                    <ArrowRight className="w-4 h-4 text-muted-foreground" />
                  )}
                </div>
              ))}
            </div>

            <div className="flex gap-4 text-sm">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-blue-500" />
                <span>Source</span>
              </div>
              <div className="flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-orange-500" />
                <span>Transformation</span>
              </div>
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-green-500" />
                <span>Destination</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}