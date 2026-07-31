import type { Metadata } from 'next';

import { LoginView } from '@/features/auth/login-view';

export const metadata: Metadata = {
  title: '登录',
};

function getSafeNextPath(value: string | string[] | undefined): string {
  const path = Array.isArray(value) ? value[0] : value;
  return path?.startsWith('/') && !path.startsWith('//') ? path : '/chat';
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  return <LoginView nextPath={getSafeNextPath(params.next)} />;
}
