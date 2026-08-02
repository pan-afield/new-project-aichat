'use client';

import { App, Button, Empty, Input, Spin, Tooltip } from 'antd';
import {
  Bot,
  MessageSquareText,
  RefreshCcw,
  Send,
  UserRound,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { AppShell } from '@/components/app/app-shell';
import { AuthGuard } from '@/components/auth/auth-guard';
import { authKeys } from '@/features/auth/queries';
import type { AuthUser } from '@/features/auth/types';
import { getApiErrorMessage, getApiStatus } from '@/lib/api-error';

import {
  conversationKeys,
  useConversationMessagesQuery,
  useConversationsQuery,
  useCreateConversationMutation,
  useDeleteConversationMutation,
  useSendConversationMessageMutation,
} from './queries';
import type { ChatMessage, Conversation } from './types';

const suggestions = [
  '介绍一下你自己',
  '帮我拆解一个学习目标',
  '给我一个今天的开发建议',
];
const emptyMessages: ChatMessage[] = [];

function createConversationTitle(content: string): string {
  const firstLine = content.split(/\r?\n/, 1)[0].trim();
  return firstLine.length > 36 ? `${firstLine.slice(0, 36)}…` : firstLine;
}

function EmptyConversation({
  name,
  onSuggestion,
}: {
  name: string;
  onSuggestion: (message: string) => void;
}) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col justify-center py-12">
      <div className="mb-8 flex size-14 items-center justify-center border border-[var(--line-strong)] bg-[var(--surface)]">
        <MessageSquareText aria-hidden="true" size={24} />
      </div>
      <p className="mb-5 font-mono text-xs font-bold text-[var(--accent)]">
        NEW CONVERSATION
      </p>
      <h1 className="max-w-2xl text-4xl font-semibold leading-[1.08] sm:text-5xl lg:text-6xl">
        {name}，从一个问题开始。
      </h1>
      <p className="mt-6 max-w-xl text-sm leading-7 text-[var(--muted)] sm:text-base">
        把正在推进的问题留在这里，一步步继续。
      </p>
      <div className="mt-9 flex flex-wrap gap-2" aria-label="建议问题">
        {suggestions.map((suggestion) => (
          <Button key={suggestion} onClick={() => onSuggestion(suggestion)}>
            {suggestion}
          </Button>
        ))}
      </div>
    </div>
  );
}

function MessageItem({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';

  return (
    <motion.article
      animate={{ opacity: 1, y: 0 }}
      className={`flex gap-3 sm:gap-4 ${isUser ? 'flex-row-reverse' : ''}`}
      initial={{ opacity: 0, y: 10 }}
      layout
      transition={{ duration: 0.24 }}
    >
      <div
        className={`flex size-8 shrink-0 items-center justify-center rounded-full ${
          isUser
            ? 'bg-[var(--accent)] text-white'
            : 'border border-[var(--line)] bg-[var(--surface)]'
        }`}
        aria-hidden="true"
      >
        {isUser ? <UserRound size={15} /> : <Bot size={16} />}
      </div>
      <div className={`max-w-[min(42rem,85%)] ${isUser ? 'text-right' : ''}`}>
        <p className="mb-2 font-mono text-[10px] font-bold text-[var(--muted)]">
          {isUser ? 'YOU' : 'WORKSPACE AI'}
        </p>
        <div
          className={`rounded-[4px] px-4 py-3 text-left text-sm leading-7 sm:px-5 sm:text-base ${
            isUser
              ? 'bg-[var(--accent)] text-white'
              : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)]'
          }`}
        >
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </div>
    </motion.article>
  );
}

function PendingExchange({ content }: { content: string }) {
  return (
    <>
      <div className="flex flex-row-reverse gap-3 opacity-70 sm:gap-4">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
          <UserRound aria-hidden="true" size={15} />
        </div>
        <div className="max-w-[min(42rem,85%)] text-right">
          <p className="mb-2 font-mono text-[10px] font-bold text-[var(--muted)]">
            YOU
          </p>
          <div className="rounded-[4px] bg-[var(--accent)] px-4 py-3 text-left text-sm leading-7 text-white sm:px-5 sm:text-base">
            <p className="whitespace-pre-wrap break-words">{content}</p>
          </div>
        </div>
      </div>
      <motion.div
        animate={{ opacity: 1, y: 0 }}
        className="flex gap-3 sm:gap-4"
        initial={{ opacity: 0, y: 8 }}
      >
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)]">
          <Bot aria-hidden="true" size={16} />
        </div>
        <div>
          <p className="mb-2 font-mono text-[10px] font-bold text-[var(--muted)]">
            WORKSPACE AI
          </p>
          <div
            aria-label="正在等待回复"
            className="flex h-12 items-center gap-1.5 rounded-[4px] border border-[var(--line)] bg-[var(--surface)] px-5"
            role="status"
          >
            {[0, 1, 2].map((index) => (
              <motion.i
                animate={{ opacity: [0.3, 1, 0.3], y: [0, -2, 0] }}
                className="size-1.5 rounded-full bg-[var(--muted)]"
                key={index}
                transition={{
                  delay: index * 0.14,
                  duration: 0.9,
                  repeat: Infinity,
                }}
              />
            ))}
          </div>
        </div>
      </motion.div>
    </>
  );
}

function ConversationWorkspace({ user }: { user: AuthUser }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { message: toast } = App.useApp();
  const reduceMotion = useReducedMotion();
  const conversationsQuery = useConversationsQuery();
  const createMutation = useCreateConversationMutation();
  const sendMutation = useSendConversationMessageMutation();
  const deleteMutation = useDeleteConversationMutation();
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const messagesQuery = useConversationMessagesQuery(activeConversationId);
  const [draft, setDraft] = useState('');
  const [pendingContent, setPendingContent] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const conversations = conversationsQuery.data ?? [];
  const messages = messagesQuery.data ?? emptyMessages;
  const isSending = pendingContent !== null;
  const activeConversation = conversations.find(
    (conversation) => conversation.id === activeConversationId,
  );

  useEffect(() => {
    const error = conversationsQuery.error ?? messagesQuery.error;
    if (error && getApiStatus(error) === 401) {
      queryClient.removeQueries({ queryKey: authKeys.all });
      queryClient.removeQueries({ queryKey: conversationKeys.all });
      router.replace('/login?next=%2Fchat');
    }
  }, [conversationsQuery.error, messagesQuery.error, queryClient, router]);

  useEffect(() => {
    if (
      activeConversationId &&
      messagesQuery.error &&
      getApiStatus(messagesQuery.error) === 404
    ) {
      const unavailableId = activeConversationId;
      const timer = window.setTimeout(() => {
        queryClient.setQueryData<Conversation[]>(
          conversationKeys.list,
          (current = []) =>
            current.filter((conversation) => conversation.id !== unavailableId),
        );
        queryClient.removeQueries({
          queryKey: conversationKeys.messages(unavailableId),
        });
        setActiveConversationId(null);
        toast.warning('这个对话已不存在或无法访问。');
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [activeConversationId, messagesQuery.error, queryClient, toast]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages, pendingContent, reduceMotion]);

  const handleRequestError = (
    error: unknown,
    fallback: string,
    unavailableConversationId = activeConversationId,
  ) => {
    const status = getApiStatus(error);
    if (status === 401) {
      queryClient.removeQueries({ queryKey: authKeys.all });
      queryClient.removeQueries({ queryKey: conversationKeys.all });
      router.replace('/login?next=%2Fchat');
      return;
    }
    if (status === 404) {
      if (unavailableConversationId) {
        queryClient.setQueryData<Conversation[]>(
          conversationKeys.list,
          (current = []) =>
            current.filter(
              (conversation) => conversation.id !== unavailableConversationId,
            ),
        );
      }
      setActiveConversationId(null);
      toast.error('这个对话已不存在或无法访问。');
      return;
    }
    setSendError(getApiErrorMessage(error, fallback));
  };

  const sendDraft = async (value = draft) => {
    const content = value.trim();
    if (!content || isSending) {
      return;
    }
    if (content.length > 4000) {
      toast.error('消息最多 4000 个字符。');
      return;
    }

    setPendingContent(content);
    setSendError(null);
    let conversationId = activeConversationId;

    try {
      if (!conversationId) {
        const conversation = await createMutation.mutateAsync({
          title: createConversationTitle(content),
        });
        conversationId = conversation.id;
      }

      await sendMutation.mutateAsync({
        conversationId,
        payload: { message: content },
      });
      setActiveConversationId(conversationId);
      setDraft('');
    } catch (error) {
      const status = getApiStatus(error);
      if (
        conversationId &&
        !activeConversationId &&
        status !== 401 &&
        status !== 404
      ) {
        setActiveConversationId(conversationId);
      }
      handleRequestError(error, '消息发送失败，请稍后重试。', conversationId);
    } finally {
      setPendingContent(null);
    }
  };

  const selectConversation = (conversationId: string) => {
    if (isSending || conversationId === activeConversationId) {
      return;
    }
    setActiveConversationId(conversationId);
    setDraft('');
    setSendError(null);
  };

  const startNewConversation = () => {
    if (isSending) {
      return;
    }
    setActiveConversationId(null);
    setDraft('');
    setSendError(null);
  };

  const removeConversation = async (conversationId: string) => {
    if (deletingId) {
      return;
    }
    setDeletingId(conversationId);
    try {
      await deleteMutation.mutateAsync(conversationId);
      if (conversationId === activeConversationId) {
        const nextConversation = conversations.find(
          (conversation) => conversation.id !== conversationId,
        );
        setActiveConversationId(nextConversation?.id ?? null);
      }
      toast.success('对话已删除');
    } catch (error) {
      const status = getApiStatus(error);
      if (status === 404) {
        queryClient.setQueryData<Conversation[]>(
          conversationKeys.list,
          (current = []) =>
            current.filter(
              (conversation) => conversation.id !== conversationId,
            ),
        );
        if (conversationId === activeConversationId) {
          setActiveConversationId(null);
        }
        toast.warning('这个对话已经不存在。');
      } else {
        handleRequestError(error, '删除对话失败，请稍后重试。');
      }
    } finally {
      setDeletingId(null);
    }
  };

  const navigation = {
    activeId: activeConversationId,
    conversations,
    deletingId,
    isLoading: conversationsQuery.isPending,
    onDelete: removeConversation,
    onNew: startNewConversation,
    onSelect: selectConversation,
  };

  return (
    <AppShell
      active="chat"
      conversationNavigation={navigation}
      conversationTitle={activeConversation?.title}
      user={user}
    >
      <section className="flex h-[calc(100dvh-5rem)] min-h-[32rem] flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto px-5 sm:px-8 lg:px-10">
          {conversationsQuery.isError &&
          getApiStatus(conversationsQuery.error) !== 401 ? (
            <div className="flex min-h-full items-center justify-center">
              <Empty
                description="暂时无法加载对话"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              >
                <Button onClick={() => void conversationsQuery.refetch()}>
                  重新加载
                </Button>
              </Empty>
            </div>
          ) : !activeConversationId ? (
            <EmptyConversation
              name={user.name?.trim() || '你好'}
              onSuggestion={(suggestion) => void sendDraft(suggestion)}
            />
          ) : messagesQuery.isPending ? (
            <div
              className="flex min-h-full items-center justify-center gap-3 font-mono text-xs text-[var(--muted)]"
              role="status"
            >
              <Spin size="small" />
              正在加载消息
            </div>
          ) : messagesQuery.isError ? null : messages.length === 0 &&
            !isSending ? (
            <div className="flex min-h-full items-center justify-center">
              <Empty
                description="这个对话还没有消息"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            </div>
          ) : (
            <div className="mx-auto w-full max-w-3xl space-y-8 py-10">
              <AnimatePresence initial={false}>
                {messages.map((chatMessage) => (
                  <MessageItem key={chatMessage.id} message={chatMessage} />
                ))}
              </AnimatePresence>
              {pendingContent && <PendingExchange content={pendingContent} />}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <footer className="shrink-0 border-t border-[var(--line)] bg-[var(--surface)] px-4 py-4 sm:px-8 lg:px-10">
          <form
            className="mx-auto w-full max-w-3xl"
            onSubmit={(event) => {
              event.preventDefault();
              void sendDraft();
            }}
          >
            {sendError && (
              <div
                className="mb-3 flex items-center justify-between gap-3 border-l-2 border-[var(--danger)] bg-[var(--canvas)] px-3 py-2 text-xs text-[var(--danger)]"
                role="alert"
              >
                <span>{sendError}</span>
                <Button
                  danger
                  icon={<RefreshCcw size={13} />}
                  onClick={() => void sendDraft()}
                  size="small"
                  type="text"
                >
                  重新发送
                </Button>
              </div>
            )}
            <div className="flex items-end gap-3">
              <div className="min-w-0 flex-1">
                <Input.TextArea
                  aria-label="消息内容"
                  autoSize={{ minRows: 1, maxRows: 6 }}
                  maxLength={4000}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    if (sendError) setSendError(null);
                  }}
                  onPressEnter={(event) => {
                    if (!event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      void sendDraft();
                    }
                  }}
                  placeholder="输入消息..."
                  value={draft}
                />
                <p className="mt-1 text-right font-mono text-[10px] text-[var(--muted)]">
                  {draft.length} / 4000
                </p>
              </div>
              <Tooltip title="发送消息">
                <Button
                  aria-label="发送消息"
                  className="!size-11 shrink-0"
                  disabled={!draft.trim() || isSending}
                  htmlType="submit"
                  icon={<Send size={18} />}
                  loading={isSending}
                  shape="circle"
                  type="primary"
                />
              </Tooltip>
            </div>
          </form>
        </footer>
      </section>
    </AppShell>
  );
}

export function ChatView() {
  return (
    <AuthGuard nextPath="/chat">
      {(user) => <ConversationWorkspace user={user} />}
    </AuthGuard>
  );
}
