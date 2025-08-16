"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { GitBranch, ArrowDownRight, Users, Calendar, ExternalLink, Loader2, AlertCircle } from "lucide-react";

interface DownstreamDependency {
  id: string;
  name: string;
  type: 'dbt_model' | 'dashboard' | 'report' | 'api_endpoint';
  description: string;
  repository?: string;
  path?: string;
  materializations?: string;
  lastUpdated: string;
  dependencyType: 'direct' | 'indirect';
  dependencyPath?: string[];
  impact: 'high' | 'medium' | 'low';
  owners?: string[];
  tags?: string[];
}

interface DownstreamImpactAnalysis {
  totalDownstream: number;
  directDependencies: number;
  indirectDependencies: number;
  criticalDependencies: number;
  lastImpactAnalysis: string;
}

interface DownstreamDependencyTrackerProps {
  selectedModel: string;
  onImpactAnalysisComplete?: (analysis: DownstreamImpactAnalysis) => void;
}

export function DownstreamDependencyTracker({ selectedModel, onImpactAnalysisComplete }: DownstreamDependencyTrackerProps) {
  const [dependencies, setDependencies] = useState<DownstreamDependency[]>([]);
  const [impactAnalysis, setImpactAnalysis] = useState<DownstreamImpactAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedModel) {
      analyzeDownstreamDependencies();
    }
  }, [selectedModel]);

  const analyzeDownstreamDependencies = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const [database, modelName] = selectedModel.split('.');
      
      const response = await fetch('/api/lineage/downstream-analysis', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          database,
          modelName: modelName || selectedModel,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to analyze downstream dependencies');
      }

      const data = await response.json();
      setDependencies(data.dependencies || []);
      setImpactAnalysis(data.impactAnalysis);
      onImpactAnalysisComplete?.(data.impactAnalysis);
    } catch (err) {
      console.error('Downstream analysis error:', err);
      setError(err instanceof Error ? err.message : 'Failed to analyze downstream dependencies');
      
      // Generate sample data for demonstration
      generateSampleDownstreamData();
    } finally {
      setLoading(false);
    }
  };

  const generateSampleDownstreamData = () => {
    const modelName = selectedModel.split('.').pop() || selectedModel;
    const sampleDeps: DownstreamDependency[] = [];

    // Generate some realistic downstream dependencies
    if (modelName.includes('customer') || modelName.includes('user')) {
      sampleDeps.push({
        id: 'dep_1',
        name: 'customer_lifetime_value',
        type: 'dbt_model',
        description: 'Calculates customer lifetime value metrics',
        repository: 'analytics/dbt-models',
        path: 'models/marts/customer_lifetime_value.sql',
        materializations: 'table',
        lastUpdated: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
        dependencyType: 'direct',
        impact: 'high',
        owners: ['analytics-team'],
        tags: ['customer', 'revenue'],
      });

      sampleDeps.push({
        id: 'dep_2',
        name: 'revenue_dashboard',
        type: 'dashboard',
        description: 'Executive revenue dashboard in Looker',
        lastUpdated: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
        dependencyType: 'indirect',
        dependencyPath: [modelName, 'customer_lifetime_value', 'revenue_dashboard'],
        impact: 'high',
        owners: ['executive-team'],
        tags: ['dashboard', 'executive'],
      });
    }

    if (modelName.includes('order') || modelName.includes('transaction')) {
      sampleDeps.push({
        id: 'dep_3',
        name: 'daily_sales_report',
        type: 'report',
        description: 'Automated daily sales report sent to stakeholders',
        lastUpdated: new Date().toISOString(),
        dependencyType: 'direct',
        impact: 'medium',
        owners: ['sales-team'],
        tags: ['report', 'automated'],
      });

      sampleDeps.push({
        id: 'dep_4',
        name: 'inventory_model',
        type: 'dbt_model',
        description: 'Inventory management and forecasting model',
        repository: 'analytics/dbt-models',
        path: 'models/marts/inventory_model.sql',
        materializations: 'view',
        lastUpdated: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
        dependencyType: 'indirect',
        dependencyPath: [modelName, 'sales_aggregation', 'inventory_model'],
        impact: 'medium',
        owners: ['operations-team'],
        tags: ['inventory', 'forecasting'],
      });
    }

    setDependencies(sampleDeps);
    
    const analysis: DownstreamImpactAnalysis = {
      totalDownstream: sampleDeps.length,
      directDependencies: sampleDeps.filter(d => d.dependencyType === 'direct').length,
      indirectDependencies: sampleDeps.filter(d => d.dependencyType === 'indirect').length,
      criticalDependencies: sampleDeps.filter(d => d.impact === 'high').length,
      lastImpactAnalysis: new Date().toISOString(),
    };
    
    setImpactAnalysis(analysis);
    onImpactAnalysisComplete?.(analysis);
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'dbt_model': return <GitBranch className="w-4 h-4 text-purple-500" />;
      case 'dashboard': return <Users className="w-4 h-4 text-blue-500" />;
      case 'report': return <Calendar className="w-4 h-4 text-green-500" />;
      case 'api_endpoint': return <ArrowDownRight className="w-4 h-4 text-orange-500" />;
      default: return <ArrowDownRight className="w-4 h-4" />;
    }
  };

  const getImpactBadgeVariant = (impact: string) => {
    switch (impact) {
      case 'high': return 'destructive';
      case 'medium': return 'secondary';
      case 'low': return 'outline';
      default: return 'outline';
    }
  };

  const getDependencyTypeBadgeVariant = (type: string) => {
    switch (type) {
      case 'direct': return 'default';
      case 'indirect': return 'secondary';
      default: return 'outline';
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ArrowDownRight className="w-5 h-5" />
            Downstream Impact Analysis: {selectedModel}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Analyzing downstream dependencies...</span>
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
          <ArrowDownRight className="w-5 h-5" />
          Downstream Impact Analysis: {selectedModel}
          <Button 
            variant="outline" 
            size="sm" 
            onClick={analyzeDownstreamDependencies}
            className="ml-auto"
          >
            Refresh Analysis
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          {error && (
            <div className="flex items-center justify-between p-4 bg-amber-50 border border-amber-200 rounded-lg">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-amber-600" />
                <div>
                  <p className="font-medium text-amber-800">Analysis Partially Available</p>
                  <p className="text-sm text-amber-700">
                    Real-time analysis failed. Showing sample downstream dependencies.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Impact Summary */}
          {impactAnalysis && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card className="border-blue-200 bg-blue-50">
                <CardContent className="p-3 text-center">
                  <div className="text-lg font-bold text-blue-700">{impactAnalysis.totalDownstream}</div>
                  <div className="text-xs text-blue-600">Total Dependencies</div>
                </CardContent>
              </Card>
              <Card className="border-green-200 bg-green-50">
                <CardContent className="p-3 text-center">
                  <div className="text-lg font-bold text-green-700">{impactAnalysis.directDependencies}</div>
                  <div className="text-xs text-green-600">Direct</div>
                </CardContent>
              </Card>
              <Card className="border-amber-200 bg-amber-50">
                <CardContent className="p-3 text-center">
                  <div className="text-lg font-bold text-amber-700">{impactAnalysis.indirectDependencies}</div>
                  <div className="text-xs text-amber-600">Indirect</div>
                </CardContent>
              </Card>
              <Card className="border-red-200 bg-red-50">
                <CardContent className="p-3 text-center">
                  <div className="text-lg font-bold text-red-700">{impactAnalysis.criticalDependencies}</div>
                  <div className="text-xs text-red-600">Critical Impact</div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Dependencies List */}
          {dependencies.length > 0 ? (
            <div className="space-y-4">
              <h4 className="font-medium">Downstream Dependencies</h4>
              <div className="space-y-3">
                {dependencies.map((dep) => (
                  <Card key={dep.id} className="border-l-4 border-l-orange-500">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            {getTypeIcon(dep.type)}
                            <h5 className="font-medium">{dep.name}</h5>
                            <Badge variant={getDependencyTypeBadgeVariant(dep.dependencyType)}>
                              {dep.dependencyType}
                            </Badge>
                            <Badge variant={getImpactBadgeVariant(dep.impact)}>
                              {dep.impact} impact
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground mb-2">
                            {dep.description}
                          </p>
                          <div className="flex gap-1 flex-wrap">
                            <Badge variant="outline" className="text-xs">
                              {dep.type.replace('_', ' ')}
                            </Badge>
                            {dep.materializations && (
                              <Badge variant="outline" className="text-xs">
                                {dep.materializations}
                              </Badge>
                            )}
                            {dep.owners?.map((owner) => (
                              <Badge key={owner} variant="outline" className="text-xs">
                                {owner}
                              </Badge>
                            ))}
                          </div>
                        </div>
                        {dep.repository && (
                          <Button variant="ghost" size="sm" asChild>
                            <a 
                              href={`https://github.com/${dep.repository}/blob/main/${dep.path}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" />
                              View Source
                            </a>
                          </Button>
                        )}
                      </div>

                      {/* Dependency Path for indirect dependencies */}
                      {dep.dependencyType === 'indirect' && dep.dependencyPath && (
                        <div className="pt-2 border-t">
                          <div className="text-xs text-muted-foreground mb-1">Dependency Path:</div>
                          <div className="flex items-center gap-2 text-sm">
                            {dep.dependencyPath.map((step, index) => (
                              <div key={index} className="flex items-center gap-2">
                                <span className="px-2 py-1 bg-muted rounded text-xs font-mono">
                                  {step}
                                </span>
                                {index < dep.dependencyPath!.length - 1 && (
                                  <ArrowDownRight className="w-3 h-3 text-muted-foreground" />
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Tags */}
                      {dep.tags && dep.tags.length > 0 && (
                        <div className="pt-2 border-t">
                          <div className="flex gap-1 flex-wrap">
                            {dep.tags.map((tag) => (
                              <Badge key={tag} variant="outline" className="text-xs">
                                #{tag}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              <ArrowDownRight className="w-8 h-8 mx-auto mb-2" />
              <p>No downstream dependencies found</p>
              <p className="text-xs mt-2">
                This model may be a final output or not yet used by other models
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
