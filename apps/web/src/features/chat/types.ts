export interface SendMessagePayload {
  message: string;
}

export interface SendMessageResponse {
  reply: string;
}

export type ChatMessageRole = 'user' | 'assistant';
export type ChatMessageStatus = 'sent' | 'failed';

export interface ChatMessage {
  id: string;
  role: ChatMessageRole;
  content: string;
  status: ChatMessageStatus;
  error?: string;
}
