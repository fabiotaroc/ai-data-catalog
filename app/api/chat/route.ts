import { anthropic, AnthropicProviderOptions } from '@ai-sdk/anthropic';
import { convertToCoreMessages, streamText, UIMessage } from 'ai';
import { allDatabaseTools } from '@/lib/ai/tools';

// Allow streaming responses up to 30 seconds
export const maxDuration = 30;

// Simple in-memory rate limiter with exponential backoff and Retry-After header support
let lastRequestTime = 0;
let consecutiveRateLimits = 0;
let nextAllowedRequestTime = 0; // Track when next request is allowed based on Retry-After
const BASE_REQUEST_INTERVAL = 2000; // 2 seconds base interval

async function enforceRateLimit() {
  const now = Date.now();
  const timeSinceLastRequest = now - lastRequestTime;
  
  // Calculate dynamic interval with exponential backoff
  const currentInterval = BASE_REQUEST_INTERVAL * Math.pow(2, consecutiveRateLimits);
  
  // Use the maximum of our backoff interval and the Retry-After based delay
  const backoffWaitTime = Math.max(0, currentInterval - timeSinceLastRequest);
  const retryAfterWaitTime = Math.max(0, nextAllowedRequestTime - now);
  const waitTime = Math.max(backoffWaitTime, retryAfterWaitTime);
  
  if (waitTime > 0) {
    const reason = retryAfterWaitTime > backoffWaitTime ? 'Retry-After header' : `backoff level ${consecutiveRateLimits}`;
    console.log(`🕐 [RATE_LIMIT] Waiting ${waitTime}ms (${reason})`);
    await new Promise(resolve => setTimeout(resolve, waitTime));
  }
  
  lastRequestTime = Date.now();
}

function recordRateLimit(retryAfterSeconds?: number) {
  consecutiveRateLimits = Math.min(consecutiveRateLimits + 1, 5); // Cap at 5 for max ~64s interval
  
  // If we have a Retry-After header, respect it
  if (retryAfterSeconds && retryAfterSeconds > 0) {
    nextAllowedRequestTime = Date.now() + (retryAfterSeconds * 1000);
    console.log(`⏱️ [RATE_LIMIT] Retry-After header suggests waiting ${retryAfterSeconds}s until ${new Date(nextAllowedRequestTime).toISOString()}`);
  }
}

function resetRateLimit() {
  consecutiveRateLimits = 0;
  nextAllowedRequestTime = 0; // Reset the Retry-After constraint
}



export async function POST(req: Request) {
  const startTime = Date.now();
  console.log('🚀 [CHAT] POST request received at:', new Date().toISOString());
  
  // Helper function to make the actual API call
  const makeStreamTextCall = async (messages: UIMessage[]) => {
    return streamText({
      model: anthropic('claude-4-sonnet-20250514'),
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
      maxRetries: 0,
      maxSteps: 10,
      providerOptions: {
        anthropic: {
          thinking: { type: 'enabled', budgetTokens: 5000 },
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
  };
  
  try {
    // Enforce rate limiting
    await enforceRateLimit();
    
    const { messages }: { messages: UIMessage[] } = await req.json();
    console.log('📥 [CHAT] Parsed request body:', {
      messageCount: messages.length,
      lastMessage: messages[messages.length - 1]?.content?.slice(0, 50) + '...',
      requestId: Math.random().toString(36).substring(7)
    });

    console.log('🔧 [CHAT] Initializing streamText with retry logic');

    let result;
    let retryCount = 0;
    const maxRetries = 3;

    while (retryCount <= maxRetries) {
      try {
        result = await makeStreamTextCall(messages);
        break; // Success, exit retry loop
      } catch (error: any) {
        const isRateLimit = error?.status === 429 || 
                           error?.statusCode === 429 || 
                           error?.message?.includes('rate_limit_error');
        
        if (isRateLimit && retryCount < maxRetries) {
          const retryAfterSeconds = error?.responseHeaders?.['retry-after'] 
            ? Number(error.responseHeaders['retry-after']) 
            : 15; // Default to 15s if no retry-after header
          
          console.log(`⏳ [RETRY] Rate limit hit, waiting ${retryAfterSeconds}s before retry ${retryCount + 1}/${maxRetries}`);
          console.log(`🔍 [RETRY] Rate limit details:`, {
            inputTokensRemaining: error?.responseHeaders?.['anthropic-ratelimit-input-tokens-remaining'],
            resetTime: error?.responseHeaders?.['anthropic-ratelimit-input-tokens-reset'],
            retryAfter: retryAfterSeconds
          });
          
          // Wait for the specified retry-after time
          await new Promise(resolve => setTimeout(resolve, retryAfterSeconds * 1000));
          retryCount++;
          continue;
        }
        
        // If it's not a rate limit error or we've exhausted retries, re-throw
        throw error;
      }
    }

    if (!result) {
      throw new Error('Failed to get result after all retries');
    }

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
      const retryAfterSeconds = error?.responseHeaders?.['retry-after'] 
        ? Number(error.responseHeaders['retry-after']) 
        : undefined;
      
      recordRateLimit(retryAfterSeconds); // Increase backoff level and respect Retry-After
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