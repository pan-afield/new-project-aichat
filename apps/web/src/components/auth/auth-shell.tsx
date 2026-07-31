'use client';

import { motion, useReducedMotion } from 'framer-motion';

import { ThemeToggle } from '@/components/theme/theme-toggle';

interface AuthShellProps {
  mode: 'login' | 'register';
  children: React.ReactNode;
}

const authContent = {
  login: {
    index: '01',
    eyebrow: 'RETURN TO YOUR WORKSPACE',
    headline: '继续思考，\n从上次离开的地方。',
    supporting: '你的对话与账户设置都在这里，登录后即可继续。',
  },
  register: {
    index: '02',
    eyebrow: 'CREATE YOUR WORKSPACE',
    headline: '给每一个问题，\n留下一处清晰空间。',
    supporting: '建立个人工作区，准备开始第一段 AI 对话。',
  },
} as const;

export function AuthShell({ mode, children }: AuthShellProps) {
  const reduceMotion = useReducedMotion();
  const content = authContent[mode];

  return (
    <main className="relative min-h-screen overflow-hidden bg-[var(--canvas)] text-[var(--ink)]">
      <div className="editorial-grid absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto grid min-h-screen w-full max-w-[1440px] lg:grid-cols-[minmax(0,1.35fr)_minmax(400px,0.65fr)]">
        <motion.section
          animate={{ opacity: 1, y: 0 }}
          className="flex min-h-[45vh] flex-col border-b border-[var(--line)] px-6 py-6 sm:px-10 sm:py-8 lg:min-h-screen lg:border-r lg:border-b-0 lg:px-14 lg:py-10"
          initial={reduceMotion ? false : { opacity: 0, y: 16 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <header className="flex items-center justify-between border-b border-[var(--line)] pb-5">
            <p className="font-mono text-xs font-bold uppercase">
              WORKSPACE / AI
            </p>
            <div className="flex items-center gap-3">
              <span className="hidden items-center gap-2 text-xs font-semibold sm:flex">
                <i
                  className="size-2 rounded-full bg-[var(--success)]"
                  aria-hidden="true"
                />
                系统就绪
              </span>
              <ThemeToggle />
            </div>
          </header>

          <div className="flex flex-1 flex-col justify-center py-14 lg:py-20">
            <p className="mb-7 font-mono text-xs font-bold text-[var(--accent)]">
              {content.eyebrow}
            </p>
            <h1 className="max-w-4xl break-words whitespace-pre-line text-4xl font-semibold leading-[1.05] sm:text-5xl lg:text-7xl xl:text-8xl">
              {content.headline}
            </h1>
            <p className="mt-8 max-w-md text-sm leading-7 text-[var(--muted)] sm:text-base">
              {content.supporting}
            </p>
          </div>

          <footer className="flex items-center justify-between border-t border-[var(--line)] pt-5 font-mono text-xs text-[var(--muted)]">
            <span>AUTHENTICATION</span>
            <span>{content.index} / 02</span>
          </footer>
        </motion.section>

        <motion.section
          animate={{ opacity: 1, x: 0 }}
          className="flex min-h-[55vh] items-center bg-[var(--surface)] px-6 py-14 sm:px-10 lg:min-h-screen lg:px-14"
          initial={reduceMotion ? false : { opacity: 0, x: 24 }}
          transition={{
            delay: reduceMotion ? 0 : 0.08,
            duration: 0.5,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          <div className="mx-auto w-full max-w-md">{children}</div>
        </motion.section>
      </div>
    </main>
  );
}
