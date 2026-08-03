'use client';

import { App, Button, Drawer, Dropdown, Tooltip } from 'antd';
import type { MenuProps } from 'antd';
import {
  ChevronDown,
  LoaderCircle,
  LogOut,
  Menu,
  MessageSquareText,
  Plus,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { ThemeToggle } from '@/components/theme/theme-toggle';
import { useLogoutMutation } from '@/features/auth/queries';
import type { AuthUser } from '@/features/auth/types';
import type { Conversation } from '@/features/chat/types';
import { getApiErrorMessage } from '@/lib/api-error';

interface ConversationNavigation {
  activeId: string | null;
  conversations: Conversation[];
  deletingId?: string | null;
  isInteractionLocked?: boolean;
  isLoading?: boolean;
  onDelete: (conversationId: string) => Promise<void>;
  onNew: () => void;
  onSelect: (conversationId: string) => void;
}

interface AppShellProps {
  active: 'chat' | 'account';
  children: React.ReactNode;
  conversationNavigation?: ConversationNavigation;
  conversationTitle?: string | null;
  user: AuthUser;
}

function getInitial(user: AuthUser): string {
  const source = user.name?.trim() || user.email;
  return source.slice(0, 1).toUpperCase();
}

function ConversationList({
  deleteCandidateId,
  navigation,
  onDeleteCancel,
  onDeleteConfirm,
  onDeleteRequest,
  onNavigate,
}: {
  deleteCandidateId: string | null;
  navigation?: ConversationNavigation;
  onDeleteCancel: () => void;
  onDeleteConfirm: (conversationId: string) => Promise<void>;
  onDeleteRequest: (conversation: Conversation) => void;
  onNavigate?: () => void;
}) {
  if (!navigation) {
    return (
      <Link
        className="flex h-11 items-center gap-3 border-l-2 border-transparent px-4 text-sm font-bold text-[var(--muted)] transition-colors hover:bg-[var(--surface-strong)] hover:text-[var(--ink)]"
        href="/chat"
        onClick={onNavigate}
      >
        <MessageSquareText aria-hidden="true" size={18} />
        返回对话
      </Link>
    );
  }

  return (
    <>
      <Button
        className="!mb-4 !h-11 !w-full !justify-start"
        disabled={navigation.isInteractionLocked}
        icon={<Plus size={17} />}
        onClick={() => {
          navigation.onNew();
          onNavigate?.();
        }}
      >
        新对话
      </Button>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {navigation.isLoading ? (
          <div
            className="flex h-16 items-center justify-center text-[var(--muted)]"
            role="status"
          >
            <LoaderCircle className="animate-spin" size={17} />
            <span className="sr-only">正在加载对话</span>
          </div>
        ) : navigation.conversations.length === 0 ? (
          <p className="px-3 py-5 text-xs leading-6 text-[var(--muted)]">
            还没有保存的对话
          </p>
        ) : (
          <ul className="space-y-1" aria-label="对话列表">
            {navigation.conversations.map((conversation) => {
              const selected = navigation.activeId === conversation.id;
              const isDeleting = navigation.deletingId === conversation.id;

              return (
                <li
                  className={`group flex min-h-11 flex-wrap items-center border-l-2 transition-colors ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--surface-strong)]'
                      : 'border-transparent hover:bg-[var(--surface-strong)]'
                  }`}
                  key={conversation.id}
                >
                  <button
                    aria-current={selected ? 'page' : undefined}
                    className={`min-w-0 flex-1 px-3 py-3 text-left text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
                      selected ? 'text-[var(--ink)]' : 'text-[var(--muted)]'
                    }`}
                    onClick={() => {
                      navigation.onSelect(conversation.id);
                      onNavigate?.();
                    }}
                    disabled={navigation.isInteractionLocked}
                    type="button"
                  >
                    <span className="block truncate">
                      {conversation.title || '未命名对话'}
                    </span>
                  </button>
                  <Button
                    aria-label={`删除对话：${conversation.title || '未命名对话'}`}
                    className="!mr-1 shrink-0 opacity-100 sm:opacity-0 sm:focus:opacity-100 sm:group-hover:opacity-100"
                    disabled={isDeleting || navigation.isInteractionLocked}
                    icon={
                      isDeleting ? (
                        <LoaderCircle className="animate-spin" size={15} />
                      ) : (
                        <Trash2 size={15} />
                      )
                    }
                    onClick={() => onDeleteRequest(conversation)}
                    size="small"
                    type="text"
                  />
                  {deleteCandidateId === conversation.id && (
                    <div className="flex w-full items-center justify-between border-t border-[var(--line)] px-3 py-2">
                      <span className="text-xs text-[var(--danger)]">
                        确定删除？
                      </span>
                      <span className="flex gap-1">
                        <Button
                          onClick={onDeleteCancel}
                          size="small"
                          type="text"
                        >
                          取消
                        </Button>
                        <Button
                          danger
                          disabled={navigation.isInteractionLocked}
                          loading={isDeleting}
                          onClick={() => void onDeleteConfirm(conversation.id)}
                          size="small"
                          type="text"
                        >
                          删除
                        </Button>
                      </span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

function Sidebar({
  conversationNavigation,
  deleteCandidateId,
  onDeleteCancel,
  onDeleteConfirm,
  onDeleteRequest,
  onNavigate,
}: {
  conversationNavigation?: ConversationNavigation;
  deleteCandidateId: string | null;
  onDeleteCancel: () => void;
  onDeleteConfirm: (conversationId: string) => Promise<void>;
  onDeleteRequest: (conversation: Conversation) => void;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col bg-[var(--surface)]">
      <div className="flex h-20 shrink-0 items-center border-b border-[var(--line)] px-6">
        <Link className="font-mono text-xs font-bold" href="/chat">
          WORKSPACE / AI
        </Link>
      </div>
      <div className="flex min-h-0 flex-1 flex-col px-3 py-5">
        <p className="mb-3 px-3 font-mono text-[11px] font-bold text-[var(--muted)]">
          CONVERSATIONS
        </p>
        <ConversationList
          deleteCandidateId={deleteCandidateId}
          navigation={conversationNavigation}
          onDeleteCancel={onDeleteCancel}
          onDeleteConfirm={onDeleteConfirm}
          onDeleteRequest={onDeleteRequest}
          onNavigate={onNavigate}
        />
      </div>
      <div className="shrink-0 border-t border-[var(--line)] px-6 py-5">
        <p className="font-mono text-[11px] text-[var(--muted)]">STATUS / 01</p>
        <p className="mt-2 flex items-center gap-2 text-xs font-semibold">
          <i
            className="size-2 rounded-full bg-[var(--success)]"
            aria-hidden="true"
          />
          工作区已连接
        </p>
      </div>
    </div>
  );
}

export function AppShell({
  active,
  children,
  conversationNavigation,
  conversationTitle,
  user,
}: AppShellProps) {
  const router = useRouter();
  const { message } = App.useApp();
  const logoutMutation = useLogoutMutation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState<Conversation | null>(
    null,
  );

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

  const pageTitle =
    active === 'account'
      ? '账户设置'
      : conversationTitle ||
        (conversationNavigation?.activeId ? '未命名对话' : '新对话');

  const requestConversationDelete = (conversation: Conversation) => {
    setDeleteCandidate(conversation);
  };

  const confirmConversationDelete = async (conversationId: string) => {
    if (conversationNavigation) {
      await conversationNavigation.onDelete(conversationId);
    }
    setDeleteCandidate(null);
  };

  return (
    <main className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      <aside className="fixed inset-y-0 left-0 hidden w-[264px] border-r border-[var(--line)] lg:block">
        <Sidebar
          conversationNavigation={conversationNavigation}
          deleteCandidateId={deleteCandidate?.id ?? null}
          onDeleteCancel={() => setDeleteCandidate(null)}
          onDeleteConfirm={confirmConversationDelete}
          onDeleteRequest={requestConversationDelete}
        />
      </aside>

      <Drawer
        classNames={{ body: '!p-0' }}
        closeIcon={false}
        onClose={() => setDrawerOpen(false)}
        open={drawerOpen}
        placement="left"
        styles={{ body: { padding: 0 } }}
        title={null}
        size={300}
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
          <Sidebar
            conversationNavigation={conversationNavigation}
            deleteCandidateId={deleteCandidate?.id ?? null}
            onDeleteCancel={() => setDeleteCandidate(null)}
            onDeleteConfirm={confirmConversationDelete}
            onDeleteRequest={requestConversationDelete}
            onNavigate={() => setDrawerOpen(false)}
          />
        </div>
      </Drawer>

      <div className="min-w-0 lg:col-start-2">
        <header className="sticky top-0 z-20 flex h-20 items-center justify-between border-b border-[var(--line)] bg-[color:var(--canvas)] px-4 sm:px-7 lg:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <Tooltip title="打开导航">
              <Button
                aria-label="打开导航"
                className="shrink-0 lg:!hidden"
                icon={<Menu size={19} />}
                onClick={() => setDrawerOpen(true)}
                shape="circle"
                type="text"
              />
            </Tooltip>
            <div className="min-w-0">
              <p className="font-mono text-[11px] font-bold text-[var(--muted)]">
                {active === 'chat' ? 'CONVERSATION' : 'ACCOUNT'}
              </p>
              <p className="truncate text-sm font-bold">{pageTitle}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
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
