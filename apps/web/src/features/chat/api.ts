import { apiClient } from '@/lib/api';
import { ApiResponseError } from '@/lib/api-error';

import type {
  ChatMessage,
  Conversation,
  ConversationMessagesResponse,
  ConversationsResponse,
  CreateConversationPayload,
  CreateConversationResponse,
  SendConversationMessagePayload,
} from './types';

const apiBaseUrl = (
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'
).replace(/\/$/, '');

export async function createConversation(
  payload: CreateConversationPayload = {},
): Promise<Conversation> {
  const { data } = await apiClient.post<CreateConversationResponse>(
    '/conversations',
    payload,
  );
  return data.conversation;
}

export async function listConversations(): Promise<Conversation[]> {
  const { data } = await apiClient.get<ConversationsResponse>('/conversations');
  return data.conversations;
}

export async function listConversationMessages(
  conversationId: string,
): Promise<ChatMessage[]> {
  const { data } = await apiClient.get<ConversationMessagesResponse>(
    `/conversations/${conversationId}/messages`,
  );
  return data.messages;
}

function isApiErrorBody(value: unknown): value is {
  message: string | string[];
  error?: string;
  statusCode?: number;
} {
  if (!value || typeof value !== 'object') return false;
  const message = (value as { message?: unknown }).message;
  return (
    typeof message === 'string' ||
    (Array.isArray(message) &&
      message.every((item) => typeof item === 'string'))
  );
}

async function createStreamResponseError(
  response: Response,
): Promise<ApiResponseError> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }

  const apiBody = isApiErrorBody(body) ? body : undefined;
  return new ApiResponseError(
    `Request failed with status ${response.status}`,
    response.status,
    apiBody,
  );
}

export async function streamConversationMessage(
  conversationId: string,
  payload: SendConversationMessagePayload,
  onChunk: (text: string) => void | Promise<void>,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(
    `${apiBaseUrl}/conversations/${encodeURIComponent(conversationId)}/messages/stream`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
      signal,
    },
  );

  if (!response.ok) {
    throw await createStreamResponseError(response);
  }
  if (!response.body) {
    throw new ApiResponseError('回复流不可用。', response.status);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let receivedText = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const text = decoder.decode(value, { stream: true });
      if (text) {
        receivedText += text;
        await onChunk(text);
      }
    }

    const remainingText = decoder.decode();
    if (remainingText) {
      receivedText += remainingText;
      await onChunk(remainingText);
    }
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('回复流已中断。', { cause: error });
  } finally {
    reader.releaseLock();
  }

  if (!receivedText.trim()) {
    throw new ApiResponseError('AI 暂未返回有效内容。', response.status);
  }
}

export async function deleteConversation(
  conversationId: string,
): Promise<void> {
  await apiClient.delete(`/conversations/${conversationId}`);
}
