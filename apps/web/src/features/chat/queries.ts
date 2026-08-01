'use client';

import { useMutation } from '@tanstack/react-query';

import { sendMessage } from './api';

export function useSendMessageMutation() {
  return useMutation({ mutationFn: sendMessage });
}
