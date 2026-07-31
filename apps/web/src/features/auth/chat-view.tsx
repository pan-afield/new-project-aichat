'use client';

import { Button } from 'antd';
import { ArrowRight, MessageSquareText } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { useRouter } from 'next/navigation';

import { AppShell } from '@/components/app/app-shell';
import { AuthGuard } from '@/components/auth/auth-guard';

export function ChatView() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();

  return (
    <AuthGuard nextPath="/chat">
      {(user) => (
        <AppShell active="chat" user={user}>
          <section className="relative flex min-h-[calc(100vh-5rem)] items-center overflow-hidden px-6 py-14 sm:px-10 lg:px-14">
            <div className="absolute top-0 right-0 h-full w-px bg-[var(--line)] sm:right-10 lg:right-14" aria-hidden="true" />
            <motion.div
              animate={{ opacity: 1, y: 0 }}
              className="relative w-full max-w-4xl"
              initial={reduceMotion ? false : { opacity: 0, y: 18 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="mb-9 flex size-14 items-center justify-center border border-[var(--line-strong)] bg-[var(--surface)]">
                <MessageSquareText aria-hidden="true" size={24} />
              </div>
              <p className="mb-6 font-mono text-xs font-bold text-[var(--accent)]">
                CONVERSATION / 00
              </p>
              <h1 className="max-w-3xl text-5xl font-semibold leading-[1.06] sm:text-6xl lg:text-7xl">
                欢迎回来，
                <span className="text-[var(--accent)]">
                  {user.name?.trim() || '新的思考者'}
                </span>
                。
              </h1>
              <p className="mt-8 max-w-xl text-base leading-8 text-[var(--muted)]">
                个人工作区已经准备完成。你的账户资料、主题偏好和登录状态会在这里保持一致。
              </p>
              <Button
                className="mt-10"
                icon={<ArrowRight size={17} />}
                iconPlacement="end"
                onClick={() => router.push('/account')}
                type="primary"
              >
                管理个人资料
              </Button>
            </motion.div>
          </section>
        </AppShell>
      )}
    </AuthGuard>
  );
}
