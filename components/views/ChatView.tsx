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
import { Send, Square, AlertCircle, Clock, MessageSquare, Plus, Trash2, History } from 'lucide-react';
import { ReasoningBox } from '@/components/ui/reasoning-box';
import { SingleToolCall } from '@/components/ui/tool-calls-box';
import { TokenUsage } from '@/components/ui/token-usage';
import { Markdown } from '@/components/ui/markdown';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useChatHistory, type ChatSession } from '@/hooks/use-chat-history';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Separator } from '@/components/ui/separator';

export function ChatView() {
  const [rateLimitError, setRateLimitError] = useState<{ message: string; retryAfter?: number } | null>(null);
  const [messageUsage, setMessageUsage] = useState<Record<string, { usage: { promptTokens: number; completionTokens: number; totalTokens: number; reasoningTokens?: number; toolTokens?: number }; finishReason: string; timestamp: string }>>({});
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [pendingUserMessage, setPendingUserMessage] = useState<string | null>(null);
  
  const {
    sessions,
    loading: historyLoading,
    error: _historyError,
    createSession,
    fetchChatHistory,
    saveMessages,
    deleteSession,
    generateTitle,
  } = useChatHistory();
  
  const { messages, input, handleInputChange, handleSubmit, status, stop, error, setMessages } = useChat({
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
        } catch (_e) {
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
    onFinish: async (message, { usage, finishReason }) => {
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
      
      // Save to database if we have a current session
      if (currentSessionId) {
        const messagesToSave = [];
        
        // Add user message if we have one pending
        if (pendingUserMessage) {
          messagesToSave.push({
            role: 'user' as const,
            content: pendingUserMessage,
            metadata: null
          });
          console.log('💾 [SAVE] Adding user message to save queue:', pendingUserMessage.slice(0, 50) + '...');
        } else {
          console.warn('⚠️ [SAVE] No pending user message found when saving assistant response');
        }
        
        // Add assistant message with complete structure
        messagesToSave.push({
          role: 'assistant' as const,
          content: message.content,
          metadata: {
            ...(usage ? { usage, finishReason } : {}),
            // Save the complete AI SDK message structure
            parts: message.parts || null,
            // Store any additional message properties that might be useful for reconstruction
            messageType:
              typeof (message as { messageType?: unknown }).messageType === 'string'
                ? (message as { messageType?: string }).messageType ?? null
                : null,
            annotations: (message as { annotations?: unknown }).annotations ?? null
          }
        });
        
        try {
          await saveMessages(currentSessionId, messagesToSave);
          console.log('✅ Messages saved to database');
        } catch (error) {
          console.error('❌ Failed to save messages:', error);
        }
        
        // Clear pending user message
        setPendingUserMessage(null);
      }
    }
  });

  // Handle starting a new chat
  const handleNewChat = async () => {
    setMessages([]);
    setCurrentSessionId(null);
    setPendingUserMessage(null);
    setIsHistoryOpen(false);
  };

  // Handle loading a past chat
  const handleLoadChat = async (session: ChatSession) => {
    const chatData = await fetchChatHistory(session.id);
    if (chatData) {
      setCurrentSessionId(session.id);
      setPendingUserMessage(null);
      // Convert database messages to the format expected by useChat
      const convertedMessages = chatData.messages.map((msg) => ({
        id: msg.id,
        role: msg.role,
        content: msg.content,
        createdAt: new Date(msg.created_at),
        // Restore the complete AI SDK message structure from metadata
        ...(msg.metadata?.parts && { parts: msg.metadata.parts }),
        ...(msg.metadata?.annotations && { annotations: msg.metadata.annotations }),
      }));
      setMessages(convertedMessages);
      setIsHistoryOpen(false);
    }
  };

  // Handle deleting a chat
  const handleDeleteChat = async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent triggering the load chat
    const success = await deleteSession(sessionId);
    if (success && currentSessionId === sessionId) {
      // If we deleted the current chat, start a new one
      handleNewChat();
    }
  };

  // Clear rate limit error when trying to send a new message
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRateLimitError(null);
    
    if (!input.trim()) return;
    
    // Store the user message for later saving
    const userMessage = input.trim();
    setPendingUserMessage(userMessage);
    console.log('📝 [SUBMIT] Stored pending user message:', userMessage.slice(0, 50) + '...');
    
    // If no current session, create one first
    if (!currentSessionId) {
      const title = generateTitle(input);
      const newSession = await createSession(title);
      if (newSession) {
        setCurrentSessionId(newSession.id);
        console.log('✅ Created new session:', newSession.id);
      } else {
        console.error('❌ Failed to create session');
        return;
      }
    }
    
    // Now submit the message
    handleSubmit(e);
  };

  return (
    <div className="w-full max-w-6xl mx-auto h-9/10 flex gap-4">
      {/* Chat History Sidebar - Desktop */}
      <div className="hidden lg:block w-1/3">
        <Card className="h-full flex flex-col">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg flex items-center gap-2">
                <History className="w-5 h-5" />
                Chat History
              </CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={handleNewChat}
                className="h-8 px-2"
              >
                <Plus className="w-4 h-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="flex-1 p-0 overflow-hidden">
            <ScrollArea className="h-full px-4 w-full max-w-full">
              {historyLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Spinner className="w-6 h-6" />
                </div>
              ) : sessions.length === 0 ? (
                <div className="text-center text-muted-foreground py-8 px-4">
                  <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No chat history yet</p>
                  <p className="text-xs mt-1">Start a conversation to see it here</p>
                </div>
              ) : (
                <div className="space-y-2 pb-4 w-full max-w-full overflow-hidden">
                  {sessions.map((session) => (
                    <div
                      key={session.id}
                      className={`group p-2.5 rounded-lg border cursor-pointer transition-all hover:bg-muted/50 w-full max-w-full overflow-hidden ${
                        currentSessionId === session.id 
                          ? 'bg-primary/10 border-primary/20' 
                          : 'hover:border-border'
                      }`}
                      onClick={() => handleLoadChat(session)}
                    >
                      <div className="flex items-start justify-between w-full max-w-full overflow-hidden">
                        <div className="flex-1 min-w-0 max-w-[calc(100%-3rem)]">
                          <p className="text-sm font-medium truncate leading-tight">
                            {session.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(session.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => handleDeleteChat(session.id, e)}
                          className="h-5 w-5 p-0 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>
      </div>

      {/* Main Chat Area */}
      <Card className="flex-1 h-full flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
            AI Data Catalog Assistant
            
            {/* Mobile Chat History Button */}
            <div className="ml-auto lg:hidden">
              <Sheet open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
                <SheetTrigger asChild>
                  <Button variant="outline" size="sm">
                    <History className="w-4 h-4" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-80">
                  <SheetHeader>
                    <SheetTitle className="flex items-center gap-2">
                      <History className="w-5 h-5" />
                      Chat History
                    </SheetTitle>
                    <SheetDescription>
                      Your previous conversations with the AI assistant
                    </SheetDescription>
                  </SheetHeader>
                  <div className="mt-6">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleNewChat}
                      className="w-full mb-4"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      New Chat
                    </Button>
                    <Separator className="mb-4" />
                    <ScrollArea className="h-[calc(100vh-200px)]">
                      {historyLoading ? (
                        <div className="flex items-center justify-center py-8">
                          <Spinner className="w-6 h-6" />
                        </div>
                      ) : sessions.length === 0 ? (
                        <div className="text-center text-muted-foreground py-8">
                          <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-50" />
                          <p className="text-sm">No chat history yet</p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {sessions.map((session) => (
                            <div
                              key={session.id}
                              className={`group p-2.5 rounded-lg border cursor-pointer transition-all hover:bg-muted/50 ${
                                currentSessionId === session.id 
                                  ? 'bg-primary/10 border-primary/20' 
                                  : 'hover:border-border'
                              }`}
                              onClick={() => handleLoadChat(session)}
                            >
                              <div className="flex items-start justify-between gap-1">
                                <div className="flex-1 min-w-0 pr-1">
                                  <p className="text-sm font-medium truncate leading-tight">
                                    {session.title}
                                  </p>
                                  <p className="text-xs text-muted-foreground mt-0.5">
                                    {new Date(session.created_at).toLocaleDateString()}
                                  </p>
                                </div>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => handleDeleteChat(session.id, e)}
                                  className="h-5 w-5 p-0 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </ScrollArea>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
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
                    {message.role === 'assistant' && message.parts ? (
                      <div className="space-y-1">
                        {message.parts.map((part, index: number) => {
                          switch (part.type) {
                            case 'text':
                              return (
                                <div key={index} className="text-sm">
                                  <Markdown>{part.text}</Markdown>
                                </div>
                              );
                            case 'tool-invocation':
                              return (
                                <SingleToolCall 
                                  key={part.toolInvocation?.toolCallId || index}
                                  toolInvocation={part.toolInvocation}
                                  isCollapsedByDefault={true}
                                />
                              );
                            case 'reasoning':
                              return (
                                <ReasoningBox 
                                  key={index}
                                  reasoningText={part.reasoning} 
                                />
                              );
                            default:
                              return null;
                          }
                        })}
                        {/* Fallback to message.content if no text parts found */}
                        {!message.parts.some((part: { type: string }) => part.type === 'text') && message.content && (
                          <div className="text-sm">
                            <Markdown>{message.content}</Markdown>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-sm">
                        {message.role === 'assistant' ? (
                          <Markdown>{message.content}</Markdown>
                        ) : (
                          <div className="whitespace-pre-wrap">{message.content}</div>
                        )}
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
    </div>
  );
}