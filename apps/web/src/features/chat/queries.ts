'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  createConversation,
  deleteConversation,
  listConversationMessages,
  listConversations,
} from './api';
import type { Conversation, CreateConversationPayload } from './types';

export const conversationKeys = {
  all: ['conversations'] as const,
  list: ['conversations', 'list'] as const,
  messages: (conversationId: string) =>
    ['conversations', conversationId, 'messages'] as const,
};

export function useConversationsQuery() {
  return useQuery({
    queryKey: conversationKeys.list,
    queryFn: listConversations,
  });
}

export function useConversationMessagesQuery(conversationId: string | null) {
  return useQuery({
    queryKey: conversationKeys.messages(conversationId ?? ''),
    queryFn: () => listConversationMessages(conversationId as string),
    enabled: Boolean(conversationId),
    staleTime: 60_000,
  });
}

export function useCreateConversationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateConversationPayload) =>
      createConversation(payload),
    onSuccess: (conversation) => {
      queryClient.setQueryData<Conversation[]>(
        conversationKeys.list,
        (current = []) => [
          conversation,
          ...current.filter((item) => item.id !== conversation.id),
        ],
      );
    },
  });
}

export function useDeleteConversationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (conversationId: string) => deleteConversation(conversationId),
    onSuccess: (_, conversationId) => {
      queryClient.setQueryData<Conversation[]>(
        conversationKeys.list,
        (current = []) =>
          current.filter((conversation) => conversation.id !== conversationId),
      );
      queryClient.removeQueries({
        queryKey: conversationKeys.messages(conversationId),
      });
    },
  });
}
