import { apiClient } from '@/lib/api';

import type {
  AuthUser,
  ChangePasswordPayload,
  DeleteAccountPayload,
  LoginPayload,
  RegisterPayload,
  UpdateProfilePayload,
  UserResponse,
} from './types';

export async function register(payload: RegisterPayload): Promise<AuthUser> {
  const { data } = await apiClient.post<UserResponse>('/auth/register', payload);
  return data.user;
}

export async function login(payload: LoginPayload): Promise<AuthUser> {
  const { data } = await apiClient.post<UserResponse>('/auth/login', payload);
  return data.user;
}

export async function getCurrentUser(): Promise<AuthUser> {
  const { data } = await apiClient.get<UserResponse>('/auth/me');
  return data.user;
}

export async function updateProfile(
  payload: UpdateProfilePayload,
): Promise<AuthUser> {
  const { data } = await apiClient.patch<UserResponse>('/auth/me', payload);
  return data.user;
}

export async function changePassword(
  payload: ChangePasswordPayload,
): Promise<AuthUser> {
  const { data } = await apiClient.patch<UserResponse>(
    '/auth/password',
    payload,
  );
  return data.user;
}

export async function logout(): Promise<void> {
  await apiClient.post('/auth/logout');
}

export async function deleteAccount(
  payload: DeleteAccountPayload,
): Promise<void> {
  await apiClient.delete('/auth/me', { data: payload });
}
