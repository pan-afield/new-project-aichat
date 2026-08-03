import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createOpenAI,
  type OpenAILanguageModelResponsesOptions,
} from '@ai-sdk/openai';
import { generateText, streamText } from 'ai';

import { type AiConfig, aiConfigSchema } from './ai.config';

export type AiConversationMessage =
  { role: 'user'; content: string } | { role: 'assistant'; content: string };

@Injectable()
export class AiProviderService {
  private readonly provider: ReturnType<typeof createOpenAI>;
  private readonly modelId: string;
  private readonly reasoningEffort: AiConfig['AI_REASONING_EFFORT'];

  constructor(configService: ConfigService) {
    const config = aiConfigSchema.parse({
      AI_API_KEY: configService.get<string>('AI_API_KEY'),
      AI_BASE_URL: configService.get<string>('AI_BASE_URL'),
      AI_MODEL: configService.get<string>('AI_MODEL'),
      AI_PROVIDER_NAME: configService.get<string>('AI_PROVIDER_NAME'),
      AI_REASONING_EFFORT: configService.get<string>('AI_REASONING_EFFORT'),
    });
    this.provider = createOpenAI({
      apiKey: config.AI_API_KEY,
      baseURL: config.AI_BASE_URL,
      name: config.AI_PROVIDER_NAME,
    });
    this.modelId = config.AI_MODEL;
    this.reasoningEffort = config.AI_REASONING_EFFORT;
  }

  streamReply(
    messages: AiConversationMessage[],
  ): ReturnType<typeof streamText> {
    return streamText({
      model: this.provider.responses(this.modelId),
      messages,
      maxOutputTokens: 1024,
      abortSignal: AbortSignal.timeout(60_000),
      instructions:
        'You are a helpful AI assistant. Answer the user clearly and concisely.',
      providerOptions: {
        openai: {
          store: false,
          reasoningEffort: this.reasoningEffort,
        } satisfies OpenAILanguageModelResponsesOptions,
      },
    });
  }

  async generateReply(messages: AiConversationMessage[]): Promise<string> {
    const result = await generateText({
      model: this.provider.responses(this.modelId),
      messages,
      maxOutputTokens: 1024,
      abortSignal: AbortSignal.timeout(60_000),
      instructions:
        'You are a helpful AI assistant. Answer the user clearly and concisely.',
      providerOptions: {
        openai: {
          store: false,
          reasoningEffort: this.reasoningEffort,
        } satisfies OpenAILanguageModelResponsesOptions,
      },
    });

    const reply = result.text.trim();

    if (!reply) {
      throw new Error('AI provider returned an empty response.');
    }

    return reply;
  }

  async probeCompatibility() {
    const result = await generateText({
      model: this.provider.responses(this.modelId),
      prompt: 'Reply with exactly OK and nothing else.',
      maxOutputTokens: 32,
      abortSignal: AbortSignal.timeout(30_000),
    });

    return {
      text: result.text,
      finishReason: result.finishReason,
      usage: result.usage,
    };
  }

  async probeStreamingCompatibility() {
    const result = streamText({
      model: this.provider.responses(this.modelId),
      prompt: 'Reply with exactly STREAM_OK and nothing else.',
      maxOutputTokens: 32,
      abortSignal: AbortSignal.timeout(30_000),
    });

    let text = '';
    let chunkCount = 0;

    for await (const textDelta of result.textStream) {
      text += textDelta;
      chunkCount += 1;
    }

    return {
      text,
      chunkCount,
      finishReason: await result.finishReason,
      usage: await result.usage,
    };
  }
}
