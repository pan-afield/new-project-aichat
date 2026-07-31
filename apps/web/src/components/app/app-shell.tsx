'use client';

import { App, Button, Drawer, Dropdown, Tooltip } from 'antd';
import type { MenuProps } from 'antd';
import {
  ChevronDown,
  LogOut,
  Menu,
  MessageSquareText,
  Settings,
  UserRound,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { ThemeToggle } from '@/components/theme/theme-toggle';
import { useLogoutMutation } from '@/features/auth/queries';
import type { AuthUser } from '@/features/auth/types';
import { getApiErrorMessage } from '@/lib/api-error';

interface AppShellProps {
  active: 'chat' | 'account';
  children: React.ReactNode;
  user: AuthUser;
}

function getInitial(user: AuthUser): string {
  const source = user.name?.trim() || user.email;
  return source.slice(0, 1).toUpperCase();
}

function Navigation({
  active,
  onNavigate,
}: {
  active: AppShellProps['active'];
  onNavigate?: () => void;
}) {
  const items = [
    { key: 'chat', href: '/chat', label: '对话', icon: MessageSquareText },
    { key: 'account', href: '/account', label: '账户', icon: Settings },
  ] as const;

  return (
    <nav aria-label="主导航" className="space-y-1">
      {items.map((item) => {
        const Icon = item.icon;
        const selected = active === item.key;
        return (
          <Link
            aria-current={selected ? 'page' : undefined}
            className={`flex h-11 items-center gap-3 border-l-2 px-4 text-sm font-bold transition-colors ${
              selected
                ? 'border-[var(--accent)] bg-[var(--surface-strong)] text-[var(--ink)]'
                : 'border-transparent text-[var(--muted)] hover:bg-[var(--surface-strong)] hover:text-[var(--ink)]'
            }`}
            href={item.href}
            key={item.key}
            onClick={onNavigate}
          >
            <Icon aria-hidden="true" size={18} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function Sidebar({
  active,
  onNavigate,
}: {
  active: AppShellProps['active'];
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col bg-[var(--surface)]">
      <div className="flex h-20 items-center border-b border-[var(--line)] px-6">
        <Link className="font-mono text-xs font-bold" href="/chat">
          WORKSPACE / AI
        </Link>
      </div>
      <div className="flex-1 px-3 py-5">
        <p className="mb-3 px-4 font-mono text-[11px] font-bold text-[var(--muted)]">
          WORKSPACE
        </p>
        <Navigation active={active} onNavigate={onNavigate} />
      </div>
      <div className="border-t border-[var(--line)] px-6 py-5">
        <p className="font-mono text-[11px] text-[var(--muted)]">STATUS / 01</p>
        <p className="mt-2 flex items-center gap-2 text-xs font-semibold">
          <i
            className="size-2 rounded-full bg-[var(--success)]"
            aria-hidden="true"
          />
          账户已连接
        </p>
      </div>
    </div>
  );
}

export function AppShell({ active, children, user }: AppShellProps) {
  const router = useRouter();
  const { message } = App.useApp();
  const logoutMutation = useLogoutMutation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await logoutMutation.mutateAsync();
      message.success('已安全退出');
      router.replace('/login');
    } catch (error) {
      message.error(getApiErrorMessage(error, '退出失败，请稍后重试。'));
    }
  };

  const menuItems: MenuProps['items'] = [
    {
      key: 'account',
      icon: <UserRound size={16} />,
      label: '个人账户',
      onClick: () => router.push('/account'),
    },
    { type: 'divider' },
    {
      key: 'logout',
      danger: true,
      icon: <LogOut size={16} />,
      label: '退出登录',
      onClick: () => void handleLogout(),
    },
  ];

  return (
    <main className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="fixed inset-y-0 left-0 hidden w-[248px] border-r border-[var(--line)] lg:block">
        <Sidebar active={active} />
      </aside>

      <Drawer
        classNames={{ body: '!p-0' }}
        closeIcon={false}
        onClose={() => setDrawerOpen(false)}
        open={drawerOpen}
        placement="left"
        styles={{ body: { padding: 0 } }}
        title={null}
        size={280}
      >
        <div className="relative h-full">
          <Tooltip title="关闭导航">
            <Button
              aria-label="关闭导航"
              className="!absolute right-4 top-[18px] z-10"
              icon={<X size={18} />}
              onClick={() => setDrawerOpen(false)}
              shape="circle"
              type="text"
            />
          </Tooltip>
          <Sidebar active={active} onNavigate={() => setDrawerOpen(false)} />
        </div>
      </Drawer>

      <div className="lg:col-start-2">
        <header className="sticky top-0 z-20 flex h-20 items-center justify-between border-b border-[var(--line)] bg-[color:var(--canvas)] px-4 sm:px-7 lg:px-10">
          <div className="flex items-center gap-3">
            <Tooltip title="打开导航">
              <Button
                aria-label="打开导航"
                className="lg:!hidden"
                icon={<Menu size={19} />}
                onClick={() => setDrawerOpen(true)}
                shape="circle"
                type="text"
              />
            </Tooltip>
            <div>
              <p className="font-mono text-[11px] font-bold text-[var(--muted)]">
                {active === 'chat' ? 'CONVERSATION' : 'ACCOUNT'}
              </p>
              <p className="text-sm font-bold">
                {active === 'chat' ? '个人工作区' : '账户设置'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Dropdown
              menu={{ items: menuItems }}
              placement="bottomRight"
              trigger={['click']}
            >
              <Button className="!h-11 !px-2 sm:!px-3" type="text">
                <span className="flex items-center gap-2">
                  <span className="flex size-8 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-bold text-white">
                    {getInitial(user)}
                  </span>
                  <span className="hidden max-w-36 truncate text-sm font-bold sm:block">
                    {user.name?.trim() || user.email}
                  </span>
                  <ChevronDown className="hidden sm:block" size={15} />
                </span>
              </Button>
            </Dropdown>
          </div>
        </header>
        {children}
      </div>
    </main>
  );
}
