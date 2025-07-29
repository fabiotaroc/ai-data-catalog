'use client';

import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Zap, Brain, Wrench } from 'lucide-react';

interface TokenUsageProps {
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    reasoningTokens?: number;
    toolTokens?: number;
  };
  finishReason?: string;
}

export function TokenUsage({ usage, finishReason }: TokenUsageProps) {
  if (!usage) return null;

  const formatNumber = (num: number) => {
    if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'k';
    }
    return num.toString();
  };

  return (
    <TooltipProvider>
      <div className="flex items-center gap-2 text-xs text-muted-foreground mt-2 flex-wrap">
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge variant="outline" className="text-xs gap-1">
              <Zap className="w-3 h-3" />
              {formatNumber(usage.totalTokens)} tokens
            </Badge>
          </TooltipTrigger>
          <TooltipContent>
            <div className="text-xs space-y-1">
              <div>Prompt: {usage.promptTokens.toLocaleString()}</div>
              <div>Completion: {usage.completionTokens.toLocaleString()}</div>
              {usage.reasoningTokens && (
                <div>Reasoning: {usage.reasoningTokens.toLocaleString()}</div>
              )}
              {usage.toolTokens && (
                <div>Tools: {usage.toolTokens.toLocaleString()}</div>
              )}
              <div className="border-t pt-1 font-medium">
                Total: {usage.totalTokens.toLocaleString()}
              </div>
            </div>
          </TooltipContent>
        </Tooltip>

        {usage.reasoningTokens && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge variant="outline" className="text-xs gap-1">
                <Brain className="w-3 h-3" />
                {formatNumber(usage.reasoningTokens)} reasoning
              </Badge>
            </TooltipTrigger>
            <TooltipContent>
              <div className="text-xs">
                Reasoning tokens: {usage.reasoningTokens.toLocaleString()}
              </div>
            </TooltipContent>
          </Tooltip>
        )}

        {usage.toolTokens && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge variant="outline" className="text-xs gap-1">
                <Wrench className="w-3 h-3" />
                {formatNumber(usage.toolTokens)} tools
              </Badge>
            </TooltipTrigger>
            <TooltipContent>
              <div className="text-xs">
                Tool tokens: {usage.toolTokens.toLocaleString()}
              </div>
            </TooltipContent>
          </Tooltip>
        )}

        {finishReason && finishReason !== 'stop' && (
          <Badge variant="secondary" className="text-xs">
            {finishReason}
          </Badge>
        )}
      </div>
    </TooltipProvider>
  );
} 