"use client";

import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Github, CheckCircle, AlertCircle, RefreshCw } from "lucide-react";
import { GitHubConfig, DbtModel } from "@/data/mockData";

interface GitHubRepository {
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  updated_at: string;
  default_branch: string;
}

export function GitHubSettingsView() {
  const [config, setConfig] = useState<GitHubConfig>({
    owner: '',
    repo: '',
    branch: 'main',
    token: '',
    modelsPath: 'models',
    isConnected: false,
  });
  
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [repoInfo, setRepoInfo] = useState<GitHubRepository | null>(null);
  const [models, setModels] = useState<DbtModel[]>([]);

  const handleInputChange = (field: keyof GitHubConfig, value: string) => {
    // Clean up the input values
    let cleanValue = value.trim();
    
    // Remove backticks from token if present
    if (field === 'token') {
      cleanValue = cleanValue.replace(/^`+|`+$/g, '');
    }
    
    setConfig(prev => ({ ...prev, [field]: cleanValue }));
    setError('');
    setSuccess('');
  };

  const testConnection = async () => {
    if (!config.owner || !config.repo) {
      setError('Please enter both owner and repository name');
      return;
    }

    if (!config.token) {
      setError('Please enter your GitHub Personal Access Token');
      return;
    }

    // Additional validation
    if (config.token.includes('`')) {
      setError('Please remove backticks (`) from your token');
      return;
    }

    if (!config.token.startsWith('ghp_') && !config.token.startsWith('github_pat_')) {
      setError('Invalid token format. GitHub tokens should start with "ghp_" or "github_pat_"');
      return;
    }

    setIsLoading(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch(
        `/api/github/repos?owner=${encodeURIComponent(config.owner.trim())}&repo=${encodeURIComponent(config.repo.trim())}&branch=${config.branch}&token=${encodeURIComponent(config.token.trim())}`
      );
      
      const data = await response.json();
      
      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Invalid GitHub token. Please check your token and try again.');
        } else if (response.status === 404) {
          throw new Error('Repository not found. Please check the owner and repository name.');
        }
        throw new Error(data.error || 'Failed to connect to repository');
      }

      setRepoInfo(data.repository);
      setConfig(prev => ({ ...prev, isConnected: true, lastSync: new Date().toISOString() }));
      setSuccess(`Successfully connected to ${data.repository.full_name}`);
      
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An unknown error occurred');
      setConfig(prev => ({ ...prev, isConnected: false }));
    } finally {
      setIsLoading(false);
    }
  };

  const syncModels = async () => {
    if (!config.isConnected) {
      setError('Please test connection first');
      return;
    }

    if (!config.token) {
      setError('Please enter your GitHub Personal Access Token');
      return;
    }

    setIsSyncing(true);
    setError('');

    try {
      // Fetch both models and sources from GitHub
      const [modelsResponse, sourcesResponse] = await Promise.all([
        fetch(
          `/api/github/models?owner=${encodeURIComponent(config.owner.trim())}&repo=${encodeURIComponent(config.repo.trim())}&branch=${config.branch}&token=${encodeURIComponent(config.token.trim())}`
        ),
        fetch(
          `/api/github/sources?owner=${encodeURIComponent(config.owner.trim())}&repo=${encodeURIComponent(config.repo.trim())}&branch=${config.branch}&token=${encodeURIComponent(config.token.trim())}`
        )
      ]);
      
      const [modelsData, sourcesData] = await Promise.all([
        modelsResponse.json(),
        sourcesResponse.json()
      ]);
      
      if (!modelsResponse.ok) {
        if (modelsResponse.status === 401) {
          throw new Error('Invalid GitHub token. Please check your token and try again.');
        } else if (modelsResponse.status === 404) {
          throw new Error('Repository or models directory not found.');
        }
        throw new Error(modelsData.error || 'Failed to sync models');
      }

      // Sources API might return 404 if no source files exist, which is okay
      let sources = [];
      if (sourcesResponse.ok) {
        sources = sourcesData.sources || [];
      }

      // Store both models and sources server-side
      const storeResponse = await fetch('/api/models/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          models: modelsData.models || [],
          sources: sources,
          repository: `${config.owner.trim()}/${config.repo.trim()}`,
          branch: config.branch,
          owner: config.owner.trim(),
          repo: config.repo.trim(),
        }),
      });

      const storeData = await storeResponse.json();
      
      if (!storeResponse.ok) {
        throw new Error(storeData.error || 'Failed to store data');
      }

      setModels(modelsData.models || []);
      setConfig(prev => ({ ...prev, lastSync: new Date().toISOString() }));
      
      // Invalidate models cache since we just synced new data
      const { invalidateCache } = await import('@/lib/cache');
      invalidateCache.afterModelsSync();
      
      const modelsCount = modelsData.count || 0;
      const sourcesCount = sources.length;
      const totalCount = modelsCount + sourcesCount;
      
      setSuccess(`Successfully synced and stored ${modelsCount} dbt models and ${sourcesCount} source definitions (${totalCount} total)`);
      
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An unknown error occurred');
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">GitHub Integration</h1>
        <p className="text-muted-foreground">
          Connect your dbt repository to automatically sync models and lineage information.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Github className="w-5 h-5" />
            Repository Configuration
          </CardTitle>
          <CardDescription>
            Configure your GitHub repository containing dbt models
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="owner">Repository Owner</Label>
              <Input
                id="owner"
                placeholder="e.g., your-username or org-name"
                value={config.owner}
                onChange={(e) => handleInputChange('owner', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="repo">Repository Name</Label>
              <Input
                id="repo"
                placeholder="e.g., dbt-project"
                value={config.repo}
                onChange={(e) => handleInputChange('repo', e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="branch">Branch</Label>
              <Input
                id="branch"
                placeholder="main"
                value={config.branch}
                onChange={(e) => handleInputChange('branch', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="modelsPath">Models Path</Label>
              <Input
                id="modelsPath"
                placeholder="models"
                value={config.modelsPath}
                onChange={(e) => handleInputChange('modelsPath', e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="token">GitHub Personal Access Token</Label>
            <Input
              id="token"
              type="password"
              placeholder="github_pat_11XXXXXXXXXX... (without backticks)"
              value={config.token}
              onChange={(e) => handleInputChange('token', e.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              Create a token at{" "}
              <a 
                href="https://github.com/settings/tokens" 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline"
              >
                github.com/settings/tokens
              </a>{" "}
              with &apos;repo&apos; permissions. <strong>Do not include backticks (`) around the token.</strong>
            </p>
          </div>

          <div className="flex gap-2">
            <Button onClick={testConnection} disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Testing...
                </>
              ) : (
                'Test Connection'
              )}
            </Button>
            
            {config.isConnected && (
              <Button onClick={syncModels} disabled={isSyncing} variant="outline">
                {isSyncing ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Syncing...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Sync Models
                  </>
                )}
              </Button>
            )}
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {success && (
            <Alert>
              <CheckCircle className="h-4 w-4" />
              <AlertDescription>{success}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {repoInfo && (
        <Card>
          <CardHeader>
            <CardTitle>Repository Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-medium">Repository:</span>
              <a 
                href={repoInfo.html_url} 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline"
              >
                {repoInfo.full_name}
              </a>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-medium">Description:</span>
              <span className="text-muted-foreground">{repoInfo.description || 'No description'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-medium">Last Updated:</span>
              <span>{new Date(repoInfo.updated_at).toLocaleDateString()}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-medium">Connection Status:</span>
              <Badge variant={config.isConnected ? "default" : "secondary"}>
                {config.isConnected ? "Connected" : "Disconnected"}
              </Badge>
            </div>
            {config.lastSync && (
              <div className="flex items-center justify-between">
                <span className="font-medium">Last Sync:</span>
                <span>{new Date(config.lastSync).toLocaleString()}</span>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {models.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Synced dbt Models ({models.length})</CardTitle>
            <CardDescription>
              Models found in your repository
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {models.map((model, index) => (
                <div key={index} className="flex items-center justify-between p-3 border rounded-lg">
                  <div>
                    <h4 className="font-medium">{model.name}</h4>
                    <p className="text-sm text-muted-foreground">{model.description || 'No description'}</p>
                    <div className="flex gap-2 mt-1">
                      {model.materializations && (
                        <Badge variant="outline" className="text-xs">
                          {model.materializations}
                        </Badge>
                      )}
                      {model.tags.map((tag, tagIndex) => (
                        <Badge key={tagIndex} variant="secondary" className="text-xs">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="text-right text-sm text-muted-foreground">
                    <div>{model.columns.length} columns</div>
                    <div>{model.dependencies.length} dependencies</div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
} 