"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Badge } from "../ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Alert, AlertDescription } from "../ui/alert";
import { Separator } from "../ui/separator";
import { Switch } from "../ui/switch";
import { 
  Database, 
  Plus, 
  TestTube, 
  RefreshCcw, 
  Trash2, 
  CheckCircle, 
  XCircle, 
  Clock, 
  AlertCircle,
  Edit
} from "lucide-react";
import { getCachedDatabaseConnections, invalidateCache } from "@/lib/cache";

interface DatabaseConnection {
  id: string;
  name: string;
  host: string;
  port: number;
  database: string;
  username: string;
  schema: string;
  ssl_mode: string;
  is_active: boolean;
  last_tested: string | null;
  last_sync: string | null;
  created_at: string;
  updated_at: string;
}

interface ConnectionFormData {
  name: string;
  host: string;
  port: string;
  database: string;
  username: string;
  password: string;
  schema: string;
  sslMode: string;
}

export function DatabaseConnectionsView() {
  const [connections, setConnections] = useState<DatabaseConnection[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingConnection, setEditingConnection] = useState<DatabaseConnection | null>(null);
  const [testingConnection, setTestingConnection] = useState<string | null>(null);
  const [syncingConnection, setSyncingConnection] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [formData, setFormData] = useState<ConnectionFormData>({
    name: '',
    host: '',
    port: '5432',
    database: '',
    username: '',
    password: '',
    schema: 'public',
    sslMode: 'prefer'
  });

  // Fetch connections on component mount
  useEffect(() => {
    fetchConnections();
  }, []);

  const fetchConnections = async () => {
    setIsLoading(true);
    try {
      const data = await getCachedDatabaseConnections();
      setConnections(data.connections || []);
    } catch (error) {
      setError('Error fetching database connections');
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (field: keyof ConnectionFormData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const resetForm = () => {
    setFormData({
      name: '',
      host: '',
      port: '5432',
      database: '',
      username: '',
      password: '',
      schema: 'public',
      sslMode: 'prefer'
    });
  };

  const handleCreateConnection = async () => {
    setError(null);
    setIsLoading(true);

    try {
      const response = await fetch('/api/database-connections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      const data = await response.json();

      if (response.ok) {
        setSuccess('Database connection created successfully');
        setIsDialogOpen(false);
        resetForm();
        invalidateCache.afterConnectionCreate();
        fetchConnections();
      } else {
        setError(data.error || 'Failed to create database connection');
      }
    } catch (error) {
      setError('Error creating database connection');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEditConnection = (connection: DatabaseConnection) => {
    setEditingConnection(connection);
    setFormData({
      name: connection.name,
      host: connection.host,
      port: connection.port.toString(),
      database: connection.database,
      username: connection.username,
      password: '', // Don't pre-fill password for security
      schema: connection.schema,
      sslMode: connection.ssl_mode
    });
    setIsEditDialogOpen(true);
  };

  const handleUpdateConnection = async () => {
    if (!editingConnection) return;
    
    setError(null);
    setIsLoading(true);

    try {
      const response = await fetch('/api/database-connections', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingConnection.id,
          ...formData
        })
      });

      const data = await response.json();

      if (response.ok) {
        setSuccess('Database connection updated successfully');
        setIsEditDialogOpen(false);
        setEditingConnection(null);
        resetForm();
        invalidateCache.afterConnectionUpdate();
        fetchConnections();
      } else {
        setError(data.error || 'Failed to update database connection');
      }
    } catch (error) {
      setError('Error updating database connection');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTestConnection = async (connectionId?: string) => {
    setError(null);
    setTestingConnection(connectionId || 'new');

    try {
      const response = await fetch('/api/database-connections/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          connectionId 
            ? { connectionId }
            : { connectionData: formData }
        )
      });

      const data = await response.json();

      if (data.success) {
        setSuccess(`Connection successful! Database: ${data.details?.database}`);
        if (connectionId) {
          fetchConnections(); // Refresh to update last_tested
        }
      } else {
        setError(`Connection failed: ${data.details || data.error}`);
      }
    } catch (error) {
      setError('Error testing database connection');
    } finally {
      setTestingConnection(null);
    }
  };

  const handleSyncMetadata = async (connectionId: string) => {
    setError(null);
    setSyncingConnection(connectionId);

    try {
      const response = await fetch('/api/database-connections/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectionId })
      });

      const data = await response.json();

      if (data.success) {
        setSuccess(`Metadata sync completed! ${data.stats?.tablesProcessed} tables, ${data.stats?.columnsProcessed} columns processed`);
        invalidateCache.afterMetadataSync();
        fetchConnections(); // Refresh to update last_sync
      } else {
        setError(`Sync failed: ${data.details || data.error}`);
      }
    } catch (error) {
      setError('Error syncing metadata');
    } finally {
      setSyncingConnection(null);
    }
  };

  const handleDeleteConnection = async (connectionId: string) => {
    if (!confirm('Are you sure you want to delete this database connection? This will also delete all associated metadata.')) {
      return;
    }

    setError(null);
    try {
      const response = await fetch(`/api/database-connections?id=${connectionId}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        setSuccess('Database connection deleted successfully');
        invalidateCache.afterConnectionDelete();
        fetchConnections();
      } else {
        setError('Failed to delete database connection');
      }
    } catch (error) {
      setError('Error deleting database connection');
    }
  };

  const formatTimestamp = (timestamp: string | null) => {
    if (!timestamp) return 'Never';
    return new Date(timestamp).toLocaleString();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Database className="h-8 w-8" />
            Database Connections
          </h1>
          <p className="text-muted-foreground mt-2">
            Connect to your data warehouses to sync column metadata from information_schema
          </p>
        </div>

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Add Connection
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Add Database Connection</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="name">Connection Name</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => handleInputChange('name', e.target.value)}
                  placeholder="e.g., Production Data Warehouse"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="host">Host</Label>
                  <Input
                    id="host"
                    value={formData.host}
                    onChange={(e) => handleInputChange('host', e.target.value)}
                    placeholder="localhost"
                  />
                </div>
                <div>
                  <Label htmlFor="port">Port</Label>
                  <Input
                    id="port"
                    type="number"
                    value={formData.port}
                    onChange={(e) => handleInputChange('port', e.target.value)}
                    placeholder="5432"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="database">Database</Label>
                <Input
                  id="database"
                  value={formData.database}
                  onChange={(e) => handleInputChange('database', e.target.value)}
                  placeholder="postgres"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="username">Username</Label>
                  <Input
                    id="username"
                    value={formData.username}
                    onChange={(e) => handleInputChange('username', e.target.value)}
                    placeholder="postgres"
                  />
                </div>
                <div>
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    value={formData.password}
                    onChange={(e) => handleInputChange('password', e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="schema">Schema</Label>
                  <Input
                    id="schema"
                    value={formData.schema}
                    onChange={(e) => handleInputChange('schema', e.target.value)}
                    placeholder="public"
                  />
                </div>
                <div>
                  <Label htmlFor="sslMode">SSL Mode</Label>
                  <Select value={formData.sslMode} onValueChange={(value) => handleInputChange('sslMode', value)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="disable">Disable</SelectItem>
                      <SelectItem value="allow">Allow</SelectItem>
                      <SelectItem value="prefer">Prefer</SelectItem>
                      <SelectItem value="require">Require</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex gap-2 pt-4">
                <Button
                  variant="outline"
                  onClick={() => handleTestConnection()}
                  disabled={testingConnection === 'new' || isLoading}
                  className="flex-1"
                >
                  {testingConnection === 'new' ? (
                    <Clock className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <TestTube className="h-4 w-4 mr-2" />
                  )}
                  Test Connection
                </Button>
                <Button
                  onClick={handleCreateConnection}
                  disabled={isLoading}
                  className="flex-1"
                >
                  Create Connection
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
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

      {isLoading && connections.length === 0 ? (
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <Clock className="h-8 w-8 animate-spin mx-auto mb-2" />
            <p className="text-muted-foreground">Loading connections...</p>
          </div>
        </div>
      ) : connections.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center h-64">
            <Database className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No Database Connections</h3>
            <p className="text-muted-foreground text-center mb-4">
              Add your first database connection to start syncing column metadata
            </p>
            <Button onClick={() => setIsDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Connection
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6">
          {connections.map((connection) => (
            <Card key={connection.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Database className="h-5 w-5" />
                    <div>
                      <CardTitle className="text-lg">{connection.name}</CardTitle>
                      <p className="text-sm text-muted-foreground">
                        {connection.username}@{connection.host}:{connection.port}/{connection.database}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {connection.is_active ? (
                      <Badge variant="secondary">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Active
                      </Badge>
                    ) : (
                      <Badge variant="outline">
                        <XCircle className="h-3 w-3 mr-1" />
                        Inactive
                      </Badge>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <p className="text-sm font-medium">Last Tested</p>
                    <p className="text-sm text-muted-foreground">
                      {formatTimestamp(connection.last_tested)}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-medium">Last Sync</p>
                    <p className="text-sm text-muted-foreground">
                      {formatTimestamp(connection.last_sync)}
                    </p>
                  </div>
                </div>

                <Separator className="my-4" />

                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleTestConnection(connection.id)}
                    disabled={testingConnection === connection.id}
                  >
                    {testingConnection === connection.id ? (
                      <Clock className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <TestTube className="h-4 w-4 mr-2" />
                    )}
                    Test
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleSyncMetadata(connection.id)}
                    disabled={syncingConnection === connection.id}
                  >
                    {syncingConnection === connection.id ? (
                      <Clock className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <RefreshCcw className="h-4 w-4 mr-2" />
                    )}
                    Sync Metadata
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleEditConnection(connection)}
                  >
                    <Edit className="h-4 w-4 mr-2" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDeleteConnection(connection.id)}
                    className="ml-auto text-destructive hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Edit Connection Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Database Connection</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="edit-name">Connection Name</Label>
              <Input
                id="edit-name"
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                placeholder="e.g., Production Data Warehouse"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="edit-host">Host</Label>
                <Input
                  id="edit-host"
                  value={formData.host}
                  onChange={(e) => handleInputChange('host', e.target.value)}
                  placeholder="localhost"
                />
              </div>
              <div>
                <Label htmlFor="edit-port">Port</Label>
                <Input
                  id="edit-port"
                  type="number"
                  value={formData.port}
                  onChange={(e) => handleInputChange('port', e.target.value)}
                  placeholder="5432"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="edit-database">Database</Label>
              <Input
                id="edit-database"
                value={formData.database}
                onChange={(e) => handleInputChange('database', e.target.value)}
                placeholder="postgres"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="edit-username">Username</Label>
                <Input
                  id="edit-username"
                  value={formData.username}
                  onChange={(e) => handleInputChange('username', e.target.value)}
                  placeholder="postgres"
                />
              </div>
              <div>
                <Label htmlFor="edit-password">Password</Label>
                <Input
                  id="edit-password"
                  type="password"
                  value={formData.password}
                  onChange={(e) => handleInputChange('password', e.target.value)}
                  placeholder="Enter new password (leave blank to keep current)"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="edit-schema">Schema</Label>
                <Input
                  id="edit-schema"
                  value={formData.schema}
                  onChange={(e) => handleInputChange('schema', e.target.value)}
                  placeholder="public"
                />
              </div>
              <div>
                <Label htmlFor="edit-sslMode">SSL Mode</Label>
                <Select value={formData.sslMode} onValueChange={(value) => handleInputChange('sslMode', value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="disable">Disable</SelectItem>
                    <SelectItem value="allow">Allow</SelectItem>
                    <SelectItem value="prefer">Prefer</SelectItem>
                    <SelectItem value="require">Require</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex gap-2 pt-4">
              <Button
                variant="outline"
                onClick={() => handleTestConnection()}
                disabled={testingConnection === 'new' || isLoading}
                className="flex-1"
              >
                {testingConnection === 'new' ? (
                  <Clock className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <TestTube className="h-4 w-4 mr-2" />
                )}
                Test Connection
              </Button>
              <Button
                onClick={handleUpdateConnection}
                disabled={isLoading}
                className="flex-1"
              >
                Update Connection
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
} 