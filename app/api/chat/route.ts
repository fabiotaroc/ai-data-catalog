import { anthropic, AnthropicProviderOptions } from '@ai-sdk/anthropic';
import { convertToModelMessages, streamText, UIMessage } from 'ai';

// Allow streaming responses up to 30 seconds
export const maxDuration = 30;

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();

  const result = streamText({
    model: anthropic('claude-3-7-sonnet-20250219'),
    system: 'You are a helpful assistant.',
    messages: convertToModelMessages(messages),
    providerOptions: {
        anthropic: {
          thinking: { type: 'enabled', budgetTokens: 12000 },
        } satisfies AnthropicProviderOptions,
    },
  });

  return result.toUIMessageStreamResponse(
    {sendReasoning: true}
  );
}