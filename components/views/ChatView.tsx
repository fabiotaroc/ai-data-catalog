'use client';

import { useChat } from '@ai-sdk/react';
import { useState } from 'react';
import { Spinner } from '@/components/ui/spinner';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Send, Square, AlertCircle, Clock } from 'lucide-react';
import { ReasoningBox } from '@/components/ui/reasoning-box';
import { SingleToolCall } from '@/components/ui/tool-calls-box';
import { TokenUsage } from '@/components/ui/token-usage';
import { Alert, AlertDescription } from '@/components/ui/alert';

export function ChatView() {
  const [rateLimitError, setRateLimitError] = useState<{ message: string; retryAfter?: number } | null>(null);
  const [messageUsage, setMessageUsage] = useState<Record<string, any>>({});
  
  const { messages, input, handleInputChange, handleSubmit, status, stop, error } = useChat({
    api: '/api/chat',
    onError: (error) => {
      console.error('Chat error:', error);
      
      // Check if it's a rate limit error
      if (error.message?.includes('rate limit') || error.message?.includes('Rate limit')) {
        try {
          const errorData = JSON.parse(error.message);
          if (errorData.type === 'rate_limit_error') {
            setRateLimitError({
              message: 'API rate limit exceeded. Please wait before sending another message.',
              retryAfter: errorData.retryAfter
            });
            return;
          }
        } catch (e) {
          // If parsing fails, treat as generic rate limit
          setRateLimitError({
            message: 'API rate limit exceeded. Please wait before sending another message.',
            retryAfter: 60
          });
          return;
        }
      }
      
      // Clear any existing rate limit errors for other types of errors
      setRateLimitError(null);
    },
    onFinish: (message, { usage, finishReason }) => {
      // Clear rate limit error on successful completion
      setRateLimitError(null);
      
      // Store usage information for this message
      if (usage && message.id) {
        console.log('💰 [USAGE] Token usage for message:', {
          messageId: message.id,
          usage,
          finishReason
        });
        
        setMessageUsage(prev => ({
          ...prev,
          [message.id]: {
            usage,
            finishReason,
            timestamp: new Date().toISOString()
          }
        }));
      }
    }
  });

  // Clear rate limit error when trying to send a new message
  const handleFormSubmit = (e: React.FormEvent) => {
    setRateLimitError(null);
    handleSubmit(e);
  };

  return (
    <Card className="w-full max-w-4xl mx-auto h-[900px] flex flex-col">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
          AI Data Catalog Assistant
        </CardTitle>
      </CardHeader>
      
      <CardContent className="flex-1 p-0 overflow-hidden">
        <ScrollArea className="h-full">
          <div className="space-y-4 px-6 py-4">
            {messages.length === 0 && (
              <div className="text-center text-muted-foreground py-8">
                <p className="text-lg">Start a conversation with the AI assistant</p>
                <p className="text-sm mt-2">Ask questions about your data catalog, databases, or get help with queries.</p>
              </div>
            )}
            
            {/* Rate limit error display */}
            {rateLimitError && (
              <Alert className="border-orange-200 bg-orange-50">
                <Clock className="h-4 w-4" />
                <AlertDescription className="text-orange-800">
                  {rateLimitError.message}
                  {rateLimitError.retryAfter && (
                    <span className="block mt-1 text-sm text-orange-600">
                      Please wait about {rateLimitError.retryAfter} seconds before trying again.
                    </span>
                  )}
                </AlertDescription>
              </Alert>
            )}
            
            {/* General error display */}
            {error && !rateLimitError && (
              <Alert className="border-red-200 bg-red-50">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="text-red-800">
                  {error.message || 'An error occurred while processing your request. Please try again.'}
                </AlertDescription>
              </Alert>
            )}
            
            {messages.map(message => (
              <div key={message.id} className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {message.role === 'assistant' && (
                  <Avatar className="w-8 h-8 mt-1">
                    <AvatarFallback className="bg-primary text-primary-foreground text-xs">AI</AvatarFallback>
                  </Avatar>
                )}
                
                <div className={`max-w-[70%] ${message.role === 'user' ? 'order-first' : ''}`}>
                  <div className={`rounded-lg p-3 ${
                    message.role === 'user' 
                      ? 'bg-primary text-primary-foreground ml-auto' 
                      : 'bg-muted'
                  }`}>
                    {message.role === 'assistant' && message.reasoning && (
                      <ReasoningBox reasoningText={message.reasoning} />
                    )}
                    
                    {message.role === 'assistant' && message.parts ? (
                      <div className="space-y-1">
                        {message.parts.map((part: any, index: number) => {
                          if (part.type === 'text') {
                            return (
                              <div key={index} className="whitespace-pre-wrap text-sm">
                                {part.text}
                              </div>
                            );
                          } else if (part.type === 'tool-invocation') {
                            return (
                              <SingleToolCall 
                                key={part.toolInvocation?.toolCallId || index}
                                toolInvocation={part.toolInvocation}
                                isCollapsedByDefault={true}
                              />
                            );
                          }
                          return null;
                        })}
                        {/* Fallback to message.content if no text parts found */}
                        {!message.parts.some((part: any) => part.type === 'text') && message.content && (
                          <div className="whitespace-pre-wrap text-sm">
                            {message.content}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="whitespace-pre-wrap text-sm">
                        {message.content}
                      </div>
                    )}
                  </div>
                  
                  <div className="mt-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">
                        {message.role === 'user' ? 'You' : 'AI Assistant'}
                      </Badge>
                      {message.createdAt && (
                        <span className="text-xs text-muted-foreground">
                          {new Date(message.createdAt).toLocaleTimeString()}
                        </span>
                      )}
                    </div>
                    {message.role === 'assistant' && messageUsage[message.id] && (
                      <TokenUsage 
                        usage={messageUsage[message.id].usage}
                        finishReason={messageUsage[message.id].finishReason}
                      />
                    )}
                  </div>
                </div>
                
                {message.role === 'user' && (
                  <Avatar className="w-8 h-8 mt-1">
                    <AvatarFallback className="bg-secondary text-secondary-foreground text-xs">U</AvatarFallback>
                  </Avatar>
                )}
              </div>
            ))}
            
            {(status === 'submitted' || status === 'streaming') && (
              <div className="flex gap-3 justify-start">
                <Avatar className="w-8 h-8 mt-1">
                  <AvatarFallback className="bg-primary text-primary-foreground text-xs">AI</AvatarFallback>
                </Avatar>
                
                <div className="max-w-[70%]">
                  <div className="rounded-lg p-3 bg-muted">
                    <div className="flex items-center gap-2">
                      {status === 'submitted' && <Spinner className="w-4 h-4" />}
                      <span className="text-sm text-muted-foreground">
                        {status === 'submitted' ? 'Thinking...' : 'Responding...'}
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant="outline" className="text-xs">AI Assistant</Badge>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => stop()}
                      className="h-6 px-2 text-xs"
                    >
                      <Square className="w-3 h-3 mr-1" />
                      Stop
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
      </CardContent>
      
      <CardFooter className="border-t">
        <form onSubmit={handleFormSubmit} className="flex w-full gap-2">
          <Input
            value={input}
            onChange={handleInputChange}
            disabled={status !== 'ready'}
            placeholder={rateLimitError ? "Please wait before sending another message..." : "Ask me anything about your data catalog..."}
            className="flex-1"
          />
          <Button 
            type="submit" 
            disabled={status !== 'ready' || !input.trim() || !!rateLimitError}
            size="icon"
          >
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </CardFooter>
    </Card>
  );
}