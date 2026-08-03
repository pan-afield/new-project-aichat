import axios from 'axios';

import type { ApiErrorBody } from '@/features/auth/types';

export class ApiResponseError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: ApiErrorBody,
  ) {
    super(message);
    this.name = 'ApiResponseError';
  }
}

const errorTranslations: Record<string, string> = {
  'Email is already registered.': '该邮箱已注册，请直接登录。',
  'Invalid email or password.': '邮箱或密码不正确。',
  'Authentication required.': '登录状态已失效，请重新登录。',
  'Invalid or expired authentication token.': '登录状态已失效，请重新登录。',
  'Authentication token is no longer valid.': '登录状态已失效，请重新登录。',
  'At least one profile field is required.': '请至少修改一项个人资料。',
  'Current password is incorrect.': '当前密码不正确。',
  'New password must be different from current password.':
    '新密码不能与当前密码相同。',
  'AI service is temporarily unavailable.': 'AI 服务暂时不可用，请稍后再试。',
  'AI service returned an empty response.': 'AI 暂未返回有效内容。',
};

function translateMessage(message: string): string {
  if (errorTranslations[message]) {
    return errorTranslations[message];
  }

  if (message.includes('email must be an email')) {
    return '请输入有效的邮箱地址。';
  }
  if (message.includes('password must be longer than or equal to 8')) {
    return '密码至少需要 8 个字符。';
  }
  if (message.includes('message must be longer than or equal to 1')) {
    return '请输入消息内容。';
  }
  if (message.includes('message must be shorter than or equal to 4000')) {
    return '消息最多 4000 个字符。';
  }
  if (message.includes('should not exist')) {
    return '请求包含不支持的字段。';
  }

  return message;
}

export function getApiErrorMessage(
  error: unknown,
  fallback = '请求未完成，请稍后重试。',
): string {
  if (error instanceof ApiResponseError) {
    const responseMessage = error.body?.message;
    if (Array.isArray(responseMessage)) {
      return responseMessage.map(translateMessage).join('；');
    }
    if (typeof responseMessage === 'string') {
      return translateMessage(responseMessage);
    }
    return error.message || fallback;
  }

  if (!axios.isAxiosError<ApiErrorBody>(error)) {
    return fallback;
  }

  const responseMessage = error.response?.data?.message;
  if (Array.isArray(responseMessage)) {
    return responseMessage.map(translateMessage).join('；');
  }
  if (typeof responseMessage === 'string') {
    return translateMessage(responseMessage);
  }
  if (error.code === 'ECONNABORTED') {
    return '请求超时，请检查网络后重试。';
  }
  if (!error.response) {
    return '无法连接到服务，请确认后端已经启动。';
  }

  return fallback;
}

export function getApiStatus(error: unknown): number | undefined {
  if (error instanceof ApiResponseError) {
    return error.status;
  }
  return axios.isAxiosError(error) ? error.response?.status : undefined;
}
