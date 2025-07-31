import { useState, useEffect } from 'react';

export interface ChatSession {
  id: string;
  title: string;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  metadata?: any;
  created_at: string;
}

export interface ChatHistoryData {
  session: { id: string; title: string };
  messages: ChatMessage[];
}

export function useChatHistory() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch all chat sessions
  const fetchSessions = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch('/api/chats');
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch chat sessions');
      }
      
      setSessions(data.sessions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      console.error('Error fetching chat sessions:', err);
    } finally {
      setLoading(false);
    }
  };

  // Create a new chat session
  const createSession = async (title: string): Promise<ChatSession | null> => {
    try {
      const response = await fetch('/api/chats', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ title }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to create chat session');
      }
      
      // Add the new session to the list
      setSessions(prev => [data.session, ...prev]);
      return data.session;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      console.error('Error creating chat session:', err);
      return null;
    }
  };

  // Fetch a specific chat session with its messages
  const fetchChatHistory = async (chatId: string): Promise<ChatHistoryData | null> => {
    try {
      const response = await fetch(`/api/chats/${chatId}`);
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch chat history');
      }
      
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      console.error('Error fetching chat history:', err);
      return null;
    }
  };

  // Save messages to a chat session
  const saveMessages = async (chatId: string, messages: Omit<ChatMessage, 'id' | 'created_at'>[]): Promise<boolean> => {
    try {
      const response = await fetch(`/api/chats/${chatId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ messages }),
      });
      
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to save messages');
      }
      
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      console.error('Error saving messages:', err);
      return false;
    }
  };

  // Delete a chat session
  const deleteSession = async (chatId: string): Promise<boolean> => {
    try {
      const response = await fetch(`/api/chats/${chatId}`, {
        method: 'DELETE',
      });
      
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to delete chat session');
      }
      
      // Remove the session from the list
      setSessions(prev => prev.filter(session => session.id !== chatId));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      console.error('Error deleting chat session:', err);
      return false;
    }
  };

  // Auto-generate a title from the first user message
  const generateTitle = (firstMessage: string): string => {
    const cleaned = firstMessage.trim();
    if (cleaned.length <= 50) return cleaned;
    return cleaned.substring(0, 47) + '...';
  };

  useEffect(() => {
    fetchSessions();
  }, []);

  return {
    sessions,
    loading,
    error,
    fetchSessions,
    createSession,
    fetchChatHistory,
    saveMessages,
    deleteSession,
    generateTitle,
  };
}