'use client';

import { useState } from 'react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ChevronDown, ChevronRight, Brain } from 'lucide-react';

interface ReasoningBoxProps {
  reasoningText: string;
}

export function ReasoningBox({ reasoningText }: ReasoningBoxProps) {
  const [isOpen, setIsOpen] = useState(false);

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
              <Brain className="w-3 h-3" />
              <span className="text-xs font-medium">
                View reasoning
              </span>
            </div>
          </Button>
        </CollapsibleTrigger>
        
        <CollapsibleContent className="mt-2">
          <Card className="border-l-4 border-l-blue-500/20 bg-muted/30">
            <CardContent className="px-3 py-0">
              <pre className="text-xs leading-relaxed whitespace-pre-wrap font-mono text-foreground/80">
                {reasoningText}
              </pre>
            </CardContent>
          </Card>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
} 