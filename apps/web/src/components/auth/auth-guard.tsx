'use client';

import { Button, Spin } from 'antd';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { useCurrentUser } from '@/features/auth/queries';
import type { AuthUser } from '@/features/auth/types';
import { getApiStatus } from '@/lib/api-error';

function SessionLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--canvas)] text-[var(--ink)]">
      <div className="flex items-center gap-3 font-mono text-xs uppercase text-[var(--muted)]">
        <Spin size="small" />
        正在确认工作区
      </div>
    </main>
  );
}

export function AuthGuard({
  children,
  nextPath,
}: {
  children: (user: AuthUser) => React.ReactNode;
  nextPath: string;
}) {
  const router = useRouter();
  const currentUser = useCurrentUser();
  const isUnauthorized =
    currentUser.isError && getApiStatus(currentUser.error) === 401;

  useEffect(() => {
    if (isUnauthorized) {
      router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
    }
  }, [isUnauthorized, nextPath, router]);

  if (currentUser.isPending || isUnauthorized) {
    return <SessionLoading />;
  }

  if (currentUser.isError || !currentUser.data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--canvas)] px-6 text-center text-[var(--ink)]">
        <div>
          <p className="font-mono text-xs font-bold text-[var(--accent)]">
            CONNECTION ERROR
          </p>
          <h1 className="mt-4 text-3xl font-semibold">暂时无法连接工作区</h1>
          <p className="mt-3 text-sm text-[var(--muted)]">
            请确认后端服务状态，然后重新尝试。
          </p>
          <Button className="mt-6" onClick={() => void currentUser.refetch()}>
            重新连接
          </Button>
        </div>
      </main>
    );
  }

  return children(currentUser.data);
}

export function GuestGuard({
  children,
  redirectPath = '/chat',
}: {
  children: React.ReactNode;
  redirectPath?: string;
}) {
  const router = useRouter();
  const currentUser = useCurrentUser();

  useEffect(() => {
    if (currentUser.isSuccess) {
      router.replace(redirectPath);
    }
  }, [currentUser.isSuccess, redirectPath, router]);

  if (currentUser.isPending || currentUser.isSuccess) {
    return <SessionLoading />;
  }

  return children;
}
