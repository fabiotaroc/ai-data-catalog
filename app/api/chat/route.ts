import { anthropic, AnthropicProviderOptions } from '@ai-sdk/anthropic';
import { convertToCoreMessages, streamText, UIMessage } from 'ai';
import { allDatabaseTools } from '@/lib/ai/tools';

// Allow streaming responses up to 30 seconds
export const maxDuration = 30;

// Simple in-memory rate limiter with exponential backoff
let lastRequestTime = 0;
let consecutiveRateLimits = 0;
const BASE_REQUEST_INTERVAL = 2000; // 2 seconds base interval

async function enforceRateLimit() {
  const now = Date.now();
  const timeSinceLastRequest = now - lastRequestTime;
  
  // Calculate dynamic interval with exponential backoff
  const currentInterval = BASE_REQUEST_INTERVAL * Math.pow(2, consecutiveRateLimits);
  
  if (timeSinceLastRequest < currentInterval) {
    const waitTime = currentInterval - timeSinceLastRequest;
    console.log(`🕐 [RATE_LIMIT] Waiting ${waitTime}ms (backoff level: ${consecutiveRateLimits})`);
    await new Promise(resolve => setTimeout(resolve, waitTime));
  }
  
  lastRequestTime = Date.now();
}

function recordRateLimit() {
  consecutiveRateLimits = Math.min(consecutiveRateLimits + 1, 5); // Cap at 5 for max ~64s interval
}

function resetRateLimit() {
  consecutiveRateLimits = 0;
}



export async function POST(req: Request) {
  const startTime = Date.now();
  console.log('🚀 [CHAT] POST request received at:', new Date().toISOString());
  
  try {
    // Enforce rate limiting
    await enforceRateLimit();
    
    const { messages }: { messages: UIMessage[] } = await req.json();
    console.log('📥 [CHAT] Parsed request body:', {
      messageCount: messages.length,
      lastMessage: messages[messages.length - 1]?.content?.slice(0, 50) + '...',
      requestId: Math.random().toString(36).substring(7)
    });

    console.log('🔧 [CHAT] Initializing streamText');

    const result = streamText({
      model: anthropic('claude-3-7-sonnet-20250219'),
      system: `You are an AI Data Catalog Assistant for data engineers and analysts.

        Enhanced Capabilities:
        - Search columns by name across databases
        - Find tables and metadata (row counts, sizes, descriptions)  
        - Get detailed table info including columns and data types
        - Provide database schema overviews
        - Find related tables based on column patterns
        - Analyze data quality metrics
        - Execute SQL queries directly on databases (read-only)
        - Search dbt models by SQL content and business logic
        - Understand transformation logic and data lineage

        Advanced Tools:
        - executeSQL: Run SELECT queries to explore actual data
        - searchDbtModelsBySQL: Find transformation logic and business rules
        - getDbtModelDetails: Get complete dbt model SQL and dependencies
        - getTableDetails: Enhanced with linked dbt transformation info

        Usage patterns:
        - "What type is column X?" → searchColumnsByName
        - "What tables contain column Y?" → searchColumnsByName  
        - "Show me all columns for table Z" → getColumnsByTable or executeSQL
        - "What's in my database?" → getDatabaseOverview/listAllTables
        - "Tell me about table ABC" → getTableDetails (now includes dbt model info)
        - "Show me recent orders" → executeSQL with SELECT query
        - "How do we calculate revenue?" → searchDbtModelsBySQL
        - "What models use the events table?" → searchDbtModelsBySQL

        Always analyze tool results and provide comprehensive responses. After using tools, explain what you found and provide actionable insights.`,
      
      messages: convertToCoreMessages(messages),
      tools: allDatabaseTools,
      maxTokens: 8000,
      maxSteps: 5,
      providerOptions: {
        anthropic: {
          thinking: { type: 'enabled', budgetTokens: 3000 },
        } satisfies AnthropicProviderOptions,
      },
      onStepFinish: (step) => {
        console.log('🎯 [AGENT] Step finished:', {
          stepType: step.stepType,
          toolCalls: step.toolCalls?.length || 0,
          toolNames: step.toolCalls?.map(tc => tc.toolName) || [],
          duration: `${Date.now() - startTime}ms`
        });

        if (step.toolCalls && step.toolCalls.length > 0) {
          step.toolCalls.forEach((toolCall, index) => {
            console.log(`🔨 [TOOL] Call ${index + 1}:`, {
              toolName: toolCall.toolName,
              toolCallId: toolCall.toolCallId.slice(0, 8) + '...',
              argsKeys: Object.keys(toolCall.args || {})
            });
          });
        }
        
        if (step.toolResults && step.toolResults.length > 0) {
          step.toolResults.forEach((result, index) => {
            console.log(`✅ [TOOL] Result ${index + 1}:`, {
              toolCallId: result.toolCallId.slice(0, 8) + '...',
              resultType: typeof result.result,
              hasError: !!(result.result as any)?.error,
              resultSize: JSON.stringify(result.result).length
            });
          });
        }
      },
    });

    console.log('📤 [CHAT] Creating data stream response...');
    
    const response = result.toDataStreamResponse({
      sendReasoning: true,
      sendUsage: true,
    });

    console.log('✅ [CHAT] Request completed successfully in:', `${Date.now() - startTime}ms`);
    resetRateLimit(); // Reset backoff on successful request
    return response;

  } catch (error: any) {
    const duration = Date.now() - startTime;
    
    // Check if it's a rate limit error
    const isRateLimit = error?.status === 429 || 
                       error?.statusCode === 429 || 
                       error?.message?.includes('rate_limit_error');
    
    if (isRateLimit) {
      recordRateLimit(); // Increase backoff level
      console.error('🚨 [RATE_LIMIT] API rate limit exceeded:', {
        duration: `${duration}ms`,
        retryAfter: error?.responseHeaders?.['retry-after'],
        tokensRemaining: error?.responseHeaders?.['anthropic-ratelimit-input-tokens-remaining'],
        resetTime: error?.responseHeaders?.['anthropic-ratelimit-input-tokens-reset']
      });
      
      return new Response(
        JSON.stringify({ 
          error: 'Rate limit exceeded. Please wait a moment and try again.',
          retryAfter: error?.responseHeaders?.['retry-after'] || 60,
          type: 'rate_limit_error'
        }), 
        { 
          status: 429,
          headers: { 
            'Content-Type': 'application/json',
            'Retry-After': error?.responseHeaders?.['retry-after'] || '60'
          }
        }
      );
    }
    
    console.error('❌ [CHAT] Request failed:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack?.split('\n').slice(0, 5).join('\n') : undefined,
      duration: `${duration}ms`
    });
    
    return new Response(
      JSON.stringify({ 
        error: 'Failed to process chat request',
        details: error instanceof Error ? error.message : 'Unknown error'
      }), 
      { 
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
}