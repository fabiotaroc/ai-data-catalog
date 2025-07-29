'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { useState } from 'react';
import { Spinner } from '@/components/ui/spinner';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Send, Square } from 'lucide-react';
import { ReasoningBox } from '@/components/ui/reasoning-box';

export function ChatView() {
  const { messages, sendMessage, status, stop } = useChat({
    transport: new DefaultChatTransport({
      api: '/api/chat',
    }),
  });
  const [input, setInput] = useState('');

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
										
										{/* Render reasoning parts */}
											{message.parts
												.filter(part => part.type === 'reasoning')
												.map((part, index) => (
													<ReasoningBox key={`reasoning-${index}`} reasoningText={part.text} />
												))
											}

                    {/* Render text parts */}
                     	{message.parts
                       .filter(part => part.type === 'text')
                       .map((part, index) => (
                         <p key={index} className="text-sm leading-relaxed whitespace-pre-wrap">
                           {part.text}
                         </p>
                       ))
                    }
                  </div>
                  
                  <div className={`flex items-center gap-2 mt-1 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <Badge variant="outline" className="text-xs">
                      {message.role === 'user' ? 'You' : 'AI Assistant'}
                    </Badge>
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
        <form
          onSubmit={e => {
            e.preventDefault();
            if (input.trim()) {
              sendMessage({ text: input });
              setInput('');
            }
          }}
          className="flex w-full gap-2"
        >
          <Input
            value={input}
            onChange={e => setInput(e.target.value)}
            disabled={status !== 'ready'}
            placeholder="Ask me anything about your data catalog..."
            className="flex-1"
          />
          <Button 
            type="submit" 
            disabled={status !== 'ready' || !input.trim()}
            size="icon"
          >
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </CardFooter>
    </Card>
  );
}