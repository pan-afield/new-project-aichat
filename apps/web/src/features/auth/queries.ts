'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  changePassword,
  deleteAccount,
  getCurrentUser,
  login,
  logout,
  register,
  updateProfile,
} from './api';
import type {
  ChangePasswordPayload,
  DeleteAccountPayload,
  LoginPayload,
  RegisterPayload,
  UpdateProfilePayload,
} from './types';

export const authKeys = {
  all: ['auth'] as const,
  me: ['auth', 'me'] as const,
};

export function useCurrentUser() {
  return useQuery({
    queryKey: authKeys.me,
    queryFn: getCurrentUser,
  });
}

export function useLoginMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: LoginPayload) => login(payload),
    onSuccess: (user) => queryClient.setQueryData(authKeys.me, user),
  });
}

export function useRegisterMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: RegisterPayload) => register(payload),
    onSuccess: (user) => queryClient.setQueryData(authKeys.me, user),
  });
}

export function useUpdateProfileMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateProfilePayload) => updateProfile(payload),
    onSuccess: (user) => queryClient.setQueryData(authKeys.me, user),
  });
}

export function useChangePasswordMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ChangePasswordPayload) => changePassword(payload),
    onSuccess: (user) => queryClient.setQueryData(authKeys.me, user),
  });
}

export function useLogoutMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: logout,
    onSuccess: () => queryClient.removeQueries({ queryKey: authKeys.all }),
  });
}

export function useDeleteAccountMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: DeleteAccountPayload) => deleteAccount(payload),
    onSuccess: () => queryClient.removeQueries({ queryKey: authKeys.all }),
  });
}
