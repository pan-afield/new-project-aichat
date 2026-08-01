import { apiClient } from '@/lib/api';

import type { SendMessagePayload, SendMessageResponse } from './types';

export async function sendMessage(
  payload: SendMessagePayload,
): Promise<SendMessageResponse> {
  const { data } = await apiClient.post<SendMessageResponse>(
    '/chat/messages',
    payload,
  );

  return data;
}
