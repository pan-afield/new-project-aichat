import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiClient } from '@/lib/api';
import { server } from '@/test/server';

import {
  changePassword,
  deleteAccount,
  getCurrentUser,
  login,
  logout,
  register,
  updateProfile,
} from './api';
import type { AuthUser } from './types';

const apiUrl = '/api';
const user: AuthUser = {
  id: 'user-1',
  email: 'learner@example.com',
  name: 'Learner',
  createdAt: '2026-07-31T00:00:00.000Z',
  updatedAt: '2026-07-31T00:00:00.000Z',
};

describe('auth api', () => {
  it('always sends credentialed requests', () => {
    expect(apiClient.defaults.withCredentials).toBe(true);
  });

  it('uses the register and login contracts', async () => {
    server.use(
      http.post(`${apiUrl}/auth/register`, async ({ request }) => {
        expect(await request.json()).toEqual({
          email: user.email,
          name: user.name,
          password: 'password123',
        });
        return HttpResponse.json({ user }, { status: 201 });
      }),
      http.post(`${apiUrl}/auth/login`, async ({ request }) => {
        expect(await request.json()).toEqual({
          email: user.email,
          password: 'password123',
        });
        return HttpResponse.json({ user });
      }),
    );

    await expect(
      register({
        email: user.email,
        name: user.name ?? undefined,
        password: 'password123',
      }),
    ).resolves.toEqual(user);
    await expect(
      login({ email: user.email, password: 'password123' }),
    ).resolves.toEqual(user);
  });

  it('restores and updates the current user', async () => {
    const updatedUser = { ...user, name: 'Updated Learner' };
    server.use(
      http.get(`${apiUrl}/auth/me`, () => HttpResponse.json({ user })),
      http.patch(`${apiUrl}/auth/me`, async ({ request }) => {
        expect(await request.json()).toEqual({ name: 'Updated Learner' });
        return HttpResponse.json({ user: updatedUser });
      }),
    );

    await expect(getCurrentUser()).resolves.toEqual(user);
    await expect(updateProfile({ name: 'Updated Learner' })).resolves.toEqual(
      updatedUser,
    );
  });

  it('changes password, logs out, and deletes with a request body', async () => {
    server.use(
      http.patch(`${apiUrl}/auth/password`, async ({ request }) => {
        expect(await request.json()).toEqual({
          currentPassword: 'password123',
          newPassword: 'newPassword123',
        });
        return HttpResponse.json({ user });
      }),
      http.post(
        `${apiUrl}/auth/logout`,
        () => new HttpResponse(null, { status: 204 }),
      ),
      http.delete(`${apiUrl}/auth/me`, async ({ request }) => {
        expect(await request.json()).toEqual({
          currentPassword: 'password123',
        });
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await expect(
      changePassword({
        currentPassword: 'password123',
        newPassword: 'newPassword123',
      }),
    ).resolves.toEqual(user);
    await expect(logout()).resolves.toBeUndefined();
    await expect(
      deleteAccount({ currentPassword: 'password123' }),
    ).resolves.toBeUndefined();
  });
});
