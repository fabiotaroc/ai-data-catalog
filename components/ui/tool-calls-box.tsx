'use client';

import { useState } from 'react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChevronDown, ChevronRight, Wrench, Play, CheckCircle, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

interface ToolInvocation {
  state: 'partial-call' | 'call' | 'result';
  toolCallId: string;
  toolName: string;
  args: Record<string, unknown>;
  result?: Record<string, unknown>;
}

interface ToolCallsBoxProps {
  toolInvocations: ToolInvocation[];
}

interface SingleToolCallProps {
  toolInvocation: ToolInvocation;
  isCollapsedByDefault?: boolean;
}

export function SingleToolCall({ toolInvocation, isCollapsedByDefault = true }: SingleToolCallProps) {
  const [isOpen, setIsOpen] = useState(!isCollapsedByDefault);

  const getStateIcon = (state: string) => {
    switch (state) {
      case 'partial-call':
        return <Clock className="w-3 h-3 text-yellow-500" />;
      case 'call':
        return <Play className="w-3 h-3 text-blue-500" />;
      case 'result':
        return <CheckCircle className="w-3 h-3 text-green-500" />;
      default:
        return <Wrench className="w-3 h-3" />;
    }
  };

  const getStateLabel = (state: string) => {
    switch (state) {
      case 'partial-call':
        return 'Preparing';
      case 'call':
        return 'Executing';
      case 'result':
        return 'Completed';
      default:
        return 'Unknown';
    }
  };

  return (
    <div className="my-2">
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start p-0 h-auto text-muted-foreground hover:text-foreground transition-colors"
          >
            <div className="flex items-center gap-2 py-1">
              {isOpen ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronRight className="w-3 h-3" />
              )}
              {getStateIcon(toolInvocation.state)}
              <span className="text-xs font-medium font-mono text-purple-700 dark:text-purple-300">
                {toolInvocation.toolName}
              </span>
              <Badge variant="outline" className="text-xs">
                {getStateLabel(toolInvocation.state)}
              </Badge>
            </div>
          </Button>
        </CollapsibleTrigger>
        
        <CollapsibleContent className="mt-1">
          <Card className="border-l-4 border-l-purple-500/20 bg-muted/30">
            <CardContent className="px-3 py-2">
              <div className="border rounded-md p-2 bg-background/50">
                {toolInvocation.args && (
                  <div className="mb-2">
                    <p className="text-xs font-medium text-muted-foreground mb-1">Arguments:</p>
                    <pre className="text-xs bg-muted/50 p-2 rounded border overflow-x-auto">
                      {JSON.stringify(toolInvocation.args, null, 2)}
                    </pre>
                  </div>
                )}
                
                {toolInvocation.state === 'result' && toolInvocation.result && (
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1">Result:</p>
                    <pre className="text-xs bg-green-50 dark:bg-green-950/20 p-2 rounded border overflow-auto max-h-32">
                      {JSON.stringify(toolInvocation.result, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}

export function ToolCallsBox({ toolInvocations }: ToolCallsBoxProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (!toolInvocations || toolInvocations.length === 0) {
    return null;
  }

  const getStateIcon = (state: string) => {
    switch (state) {
      case 'partial-call':
        return <Clock className="w-3 h-3 text-yellow-500" />;
      case 'call':
        return <Play className="w-3 h-3 text-blue-500" />;
      case 'result':
        return <CheckCircle className="w-3 h-3 text-green-500" />;
      default:
        return <Wrench className="w-3 h-3" />;
    }
  };

  const getStateLabel = (state: string) => {
    switch (state) {
      case 'partial-call':
        return 'Preparing';
      case 'call':
        return 'Executing';
      case 'result':
        return 'Completed';
      default:
        return 'Unknown';
    }
  };

  return (
    <div className="mb-3">
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start p-0 h-auto text-muted-foreground hover:text-foreground transition-colors"
          >
            <div className="flex items-center gap-2 py-2">
              {isOpen ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronRight className="w-3 h-3" />
              )}
              <Wrench className="w-3 h-3" />
              <span className="text-xs font-medium">
                View tool calls ({toolInvocations.length})
              </span>
            </div>
          </Button>
        </CollapsibleTrigger>
        
        <CollapsibleContent className="mt-2">
          <Card className="border-l-4 border-l-purple-500/20 bg-muted/30">
            <CardContent className="px-3 py-3 space-y-3">
              {toolInvocations.map((invocation, index) => (
                <div key={invocation.toolCallId || index} className="border rounded-md p-3 bg-background/50">
                  <CardHeader className="p-0 pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      {getStateIcon(invocation.state)}
                      <span className="font-mono text-purple-700 dark:text-purple-300">
                        {invocation.toolName}
                      </span>
                      <Badge variant="outline" className="text-xs">
                        {getStateLabel(invocation.state)}
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  
                  {invocation.args && (
                    <div className="mb-2">
                      <p className="text-xs font-medium text-muted-foreground mb-1">Arguments:</p>
                      <pre className="text-xs bg-muted/50 p-2 rounded border overflow-x-auto">
                        {JSON.stringify(invocation.args, null, 2)}
                      </pre>
                    </div>
                  )}
                  
                  {invocation.state === 'result' && invocation.result && (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground mb-1">Result:</p>
                      <pre className="text-xs bg-green-50 dark:bg-green-950/20 p-2 rounded border overflow-auto max-h-32">
                        {JSON.stringify(invocation.result, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
} 