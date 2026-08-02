import { apiClient } from '@/lib/api';

import type {
  ChatMessage,
  Conversation,
  ConversationMessagesResponse,
  ConversationsResponse,
  CreateConversationPayload,
  CreateConversationResponse,
  SendConversationMessagePayload,
  SendConversationMessageResponse,
} from './types';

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

export async function sendConversationMessage(
  conversationId: string,
  payload: SendConversationMessagePayload,
): Promise<[ChatMessage, ChatMessage]> {
  const { data } = await apiClient.post<SendConversationMessageResponse>(
    `/conversations/${conversationId}/messages`,
    payload,
  );
  return data.messages;
}

export async function deleteConversation(
  conversationId: string,
): Promise<void> {
  await apiClient.delete(`/conversations/${conversationId}`);
}
