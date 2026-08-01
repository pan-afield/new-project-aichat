import { AxiosError, type AxiosResponse } from 'axios';
import { describe, expect, it } from 'vitest';

import { getApiErrorMessage } from './api-error';

function createError(message: string | string[], status = 400) {
  return new AxiosError(
    'Request failed',
    'ERR_BAD_REQUEST',
    undefined,
    undefined,
    {
      config: { headers: {} },
      data: { message, statusCode: status },
      headers: {},
      status,
      statusText: 'Bad Request',
    } as AxiosResponse,
  );
}

describe('getApiErrorMessage', () => {
  it('translates known server errors', () => {
    expect(getApiErrorMessage(createError('Invalid email or password.', 401))).toBe(
      '邮箱或密码不正确。',
    );
  });

  it('normalizes validation arrays', () => {
    expect(
      getApiErrorMessage(
        createError([
          'email must be an email',
          'password must be longer than or equal to 8 characters',
        ]),
      ),
    ).toBe('请输入有效的邮箱地址。；密码至少需要 8 个字符。');
  });

  it('translates chat message length validation', () => {
    expect(
      getApiErrorMessage(
        createError('message must be shorter than or equal to 4000 characters'),
      ),
    ).toBe('消息最多 4000 个字符。');
  });
});
