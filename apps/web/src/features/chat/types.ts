export interface Conversation {
  id: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ChatMessageRole = 'user' | 'assistant';

export interface ChatMessage {
  id: string;
  role: ChatMessageRole;
  content: string;
  createdAt: string;
}

export interface CreateConversationPayload {
  title?: string;
}

export interface CreateConversationResponse {
  conversation: Conversation;
}

export interface ConversationsResponse {
  conversations: Conversation[];
}

export interface ConversationMessagesResponse {
  messages: ChatMessage[];
}

export interface SendConversationMessagePayload {
  message: string;
}

export interface SendConversationMessageResponse {
  messages: [ChatMessage, ChatMessage];
}
