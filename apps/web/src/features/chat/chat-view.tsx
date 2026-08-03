'use client';

import { App, Button, Empty, Input, Spin, Tooltip } from 'antd';
import {
  Bot,
  CircleAlert,
  MessageSquareText,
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

import { listConversationMessages, streamConversationMessage } from './api';
import {
  conversationKeys,
  useConversationMessagesQuery,
  useConversationsQuery,
  useCreateConversationMutation,
  useDeleteConversationMutation,
} from './queries';
import type { ChatMessage, Conversation } from './types';

type StreamStatus = 'connecting' | 'streaming' | 'failed' | null;

const suggestions = [
  '介绍一下你自己',
  '帮我拆解一个学习目标',
  '给我一个今天的开发建议',
];
const emptyMessages: ChatMessage[] = [];
const streamRevealFrameMs = 20;

function waitForRevealFrame(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('The operation was aborted.', 'AbortError'));
      return;
    }

    const timeoutId = window.setTimeout(() => {
      signal.removeEventListener('abort', handleAbort);
      resolve();
    }, streamRevealFrameMs);
    const handleAbort = () => {
      window.clearTimeout(timeoutId);
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };
    signal.addEventListener('abort', handleAbort, { once: true });
  });
}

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

function WaitingDots() {
  return (
    <div className="flex h-6 items-center gap-1.5" aria-hidden="true">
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
  );
}

function TransientExchange({
  content,
  reply,
  status,
}: {
  content: string | null;
  reply: string;
  status: Exclude<StreamStatus, null>;
}) {
  const isFailed = status === 'failed';
  const showAssistant = status !== 'failed' || Boolean(reply);

  return (
    <>
      {content && (
        <div className="flex flex-row-reverse gap-3 opacity-75 sm:gap-4">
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
      )}

      {showAssistant && (
        <motion.div
          animate={{ opacity: 1, y: 0 }}
          className="flex gap-3 sm:gap-4"
          initial={{ opacity: 0, y: 8 }}
        >
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)]">
            <Bot aria-hidden="true" size={16} />
          </div>
          <div className="max-w-[min(42rem,85%)]">
            <p className="mb-2 font-mono text-[10px] font-bold text-[var(--muted)]">
              WORKSPACE AI
            </p>
            <div
              aria-label={isFailed ? '回复中断' : '正在生成回复'}
              className={`min-h-12 rounded-[4px] border bg-[var(--surface)] px-5 py-3 text-sm leading-7 sm:text-base ${
                isFailed ? 'border-[var(--danger)]' : 'border-[var(--line)]'
              }`}
              role="status"
            >
              {status === 'connecting' ? (
                <WaitingDots />
              ) : (
                <p className="whitespace-pre-wrap break-words">
                  {reply}
                  {status === 'streaming' && (
                    <motion.i
                      animate={{ opacity: [0.25, 1, 0.25] }}
                      aria-hidden="true"
                      className="ml-1 inline-block h-4 w-0.5 translate-y-0.5 bg-[var(--accent)]"
                      transition={{ duration: 0.8, repeat: Infinity }}
                    />
                  )}
                </p>
              )}
              {isFailed && (
                <p className="mt-2 border-t border-[var(--line)] pt-2 font-mono text-[10px] font-bold text-[var(--danger)]">
                  REPLY INTERRUPTED / NOT SAVED
                </p>
              )}
            </div>
          </div>
        </motion.div>
      )}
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
  const deleteMutation = useDeleteConversationMutation();
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const messagesQuery = useConversationMessagesQuery(activeConversationId);
  const [draft, setDraft] = useState('');
  const [pendingContent, setPendingContent] = useState<string | null>(null);
  const [streamingReply, setStreamingReply] = useState('');
  const [streamStatus, setStreamStatus] = useState<StreamStatus>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingMessageBaseline, setPendingMessageBaseline] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);
  const activeStreamControllerRef = useRef<AbortController | null>(null);

  const conversations = conversationsQuery.data ?? [];
  const messages = messagesQuery.data ?? emptyMessages;
  const isStreamActive =
    streamStatus === 'connecting' || streamStatus === 'streaming';
  const hasTransientExchange =
    pendingContent !== null ||
    (streamStatus === 'failed' && Boolean(streamingReply));
  const isComposerLocked =
    isStreamActive ||
    deletingId !== null ||
    Boolean(activeConversationId && messagesQuery.isPending);
  const displayedMessages = isStreamActive
    ? messages.slice(0, pendingMessageBaseline)
    : messages;
  const activeConversation = conversations.find(
    (conversation) => conversation.id === activeConversationId,
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      activeStreamControllerRef.current?.abort();
    };
  }, []);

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
  }, [messages, pendingContent, reduceMotion, streamingReply]);

  const clearTransientExchange = () => {
    setPendingContent(null);
    setStreamingReply('');
    setStreamStatus(null);
    setPendingMessageBaseline(0);
  };

  const handleAuthOrUnavailable = (
    error: unknown,
    unavailableConversationId = activeConversationId,
  ): boolean => {
    const status = getApiStatus(error);
    if (status === 401) {
      queryClient.removeQueries({ queryKey: authKeys.all });
      queryClient.removeQueries({ queryKey: conversationKeys.all });
      router.replace('/login?next=%2Fchat');
      return true;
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
        queryClient.removeQueries({
          queryKey: conversationKeys.messages(unavailableConversationId),
        });
      }
      setActiveConversationId(null);
      toast.error('这个对话已不存在或无法访问。');
      return true;
    }
    return false;
  };

  const syncPersistedMessages = async (
    conversationId: string,
  ): Promise<ChatMessage[]> => {
    const queryKey = conversationKeys.messages(conversationId);
    await queryClient.cancelQueries({ queryKey });
    const persistedMessages = await listConversationMessages(conversationId);
    queryClient.setQueryData<ChatMessage[]>(queryKey, persistedMessages);
    return persistedMessages;
  };

  const sendDraft = async (value = draft) => {
    const content = value.trim();
    if (!content || isStreamActive || deletingId) return;
    if (content.length > 4000) {
      toast.error('消息最多 4000 个字符。');
      return;
    }

    setPendingContent(content);
    setStreamingReply('');
    setStreamStatus('connecting');
    setSendError(null);
    setPendingMessageBaseline(messages.length);

    let conversationId = activeConversationId;
    let receivedReply = '';
    let revealedReply = '';
    let streamController: AbortController | null = null;

    try {
      if (!conversationId) {
        const conversation = await createMutation.mutateAsync({
          title: createConversationTitle(content),
        });
        conversationId = conversation.id;
        if (!mountedRef.current) return;
        setActiveConversationId(conversationId);
      }

      const controller = new AbortController();
      streamController = controller;
      activeStreamControllerRef.current = controller;
      await streamConversationMessage(
        conversationId,
        { message: content },
        async (chunk) => {
          if (!mountedRef.current) return;
          receivedReply += chunk;
          setStreamStatus('streaming');

          while (revealedReply.length < receivedReply.length) {
            const remainingLength = receivedReply.length - revealedReply.length;
            const charactersPerFrame = Math.max(
              1,
              Math.ceil(remainingLength / 60),
            );
            revealedReply = receivedReply.slice(
              0,
              revealedReply.length + charactersPerFrame,
            );
            setStreamingReply(revealedReply);
            await waitForRevealFrame(controller.signal);
            if (!mountedRef.current) return;
          }
        },
        controller.signal,
      );

      const persistedMessages = await syncPersistedMessages(conversationId);
      await queryClient.invalidateQueries({ queryKey: conversationKeys.list });
      if (!mountedRef.current) return;

      queryClient.setQueryData(
        conversationKeys.messages(conversationId),
        persistedMessages,
      );
      setDraft('');
      clearTransientExchange();
    } catch (error) {
      if (!mountedRef.current || streamController?.signal.aborted) return;

      if (handleAuthOrUnavailable(error, conversationId)) {
        clearTransientExchange();
        return;
      }

      let persistedMessages: ChatMessage[] | null = null;
      if (conversationId) {
        try {
          persistedMessages = await syncPersistedMessages(conversationId);
        } catch (syncError) {
          if (handleAuthOrUnavailable(syncError, conversationId)) {
            clearTransientExchange();
            return;
          }
        }
      }
      if (!mountedRef.current) return;

      const latestUserMessage = persistedMessages
        ?.filter((message) => message.role === 'user')
        .at(-1);
      const userMessageWasSaved = latestUserMessage?.content === content;
      const latestUserIndex = persistedMessages?.findLastIndex(
        (message) => message.role === 'user',
      );
      const assistantMessageWasSaved =
        typeof latestUserIndex === 'number' && latestUserIndex >= 0
          ? persistedMessages
              ?.slice(latestUserIndex + 1)
              .some((message) => message.role === 'assistant')
          : false;

      if (userMessageWasSaved && assistantMessageWasSaved) {
        await queryClient.invalidateQueries({
          queryKey: conversationKeys.list,
        });
        if (!mountedRef.current) return;
        setDraft('');
        clearTransientExchange();
        return;
      }

      setPendingContent(null);
      setStreamStatus('failed');
      if (userMessageWasSaved) {
        setDraft('');
        const errorMessage = getApiErrorMessage(error, '回复生成失败。');
        setSendError(
          receivedReply
            ? '回复中断，用户消息已保存；上方未完成的回复不会保留。'
            : `${errorMessage} 用户消息已保存。`,
        );
      } else {
        setDraft(content);
        setSendError('消息状态暂时无法确认，请刷新后查看。');
      }
    } finally {
      if (activeStreamControllerRef.current === streamController) {
        activeStreamControllerRef.current = null;
      }
    }
  };

  const selectConversation = (conversationId: string) => {
    if (isStreamActive || conversationId === activeConversationId) return;
    setActiveConversationId(conversationId);
    setDraft('');
    setSendError(null);
    clearTransientExchange();
  };

  const startNewConversation = () => {
    if (isStreamActive) return;
    setActiveConversationId(null);
    setDraft('');
    setSendError(null);
    clearTransientExchange();
  };

  const removeConversation = async (conversationId: string) => {
    if (isStreamActive || deletingId) return;
    setDeletingId(conversationId);
    try {
      await deleteMutation.mutateAsync(conversationId);
      if (conversationId === activeConversationId) {
        const nextConversation = conversations.find(
          (conversation) => conversation.id !== conversationId,
        );
        setActiveConversationId(nextConversation?.id ?? null);
        clearTransientExchange();
      }
      toast.success('对话已删除');
    } catch (error) {
      if (getApiStatus(error) === 404) {
        queryClient.setQueryData<Conversation[]>(
          conversationKeys.list,
          (current = []) =>
            current.filter(
              (conversation) => conversation.id !== conversationId,
            ),
        );
        if (conversationId === activeConversationId) {
          setActiveConversationId(null);
          clearTransientExchange();
        }
        toast.warning('这个对话已经不存在。');
      } else if (!handleAuthOrUnavailable(error, conversationId)) {
        setSendError(getApiErrorMessage(error, '删除对话失败，请稍后重试。'));
      }
    } finally {
      setDeletingId(null);
    }
  };

  const navigation = {
    activeId: activeConversationId,
    conversations,
    deletingId,
    isInteractionLocked: isStreamActive,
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
          ) : !activeConversationId && !hasTransientExchange ? (
            <EmptyConversation
              name={user.name?.trim() || '你好'}
              onSuggestion={(suggestion) => void sendDraft(suggestion)}
            />
          ) : messagesQuery.isPending && !hasTransientExchange ? (
            <div
              className="flex min-h-full items-center justify-center gap-3 font-mono text-xs text-[var(--muted)]"
              role="status"
            >
              <Spin size="small" />
              正在加载消息
            </div>
          ) : messagesQuery.isError &&
            !hasTransientExchange ? null : messages.length === 0 &&
            !hasTransientExchange ? (
            <div className="flex min-h-full items-center justify-center">
              <Empty
                description="这个对话还没有消息"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            </div>
          ) : (
            <div
              aria-label="消息列表"
              className="mx-auto w-full max-w-3xl space-y-8 py-10"
            >
              <AnimatePresence initial={false}>
                {displayedMessages.map((chatMessage) => (
                  <MessageItem key={chatMessage.id} message={chatMessage} />
                ))}
              </AnimatePresence>
              {hasTransientExchange && streamStatus && (
                <TransientExchange
                  content={pendingContent}
                  reply={streamingReply}
                  status={streamStatus}
                />
              )}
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
                className="mb-3 flex items-start gap-2 border-l-2 border-[var(--danger)] bg-[var(--canvas)] px-3 py-2 text-xs leading-5 text-[var(--danger)]"
                role="alert"
              >
                <CircleAlert className="mt-0.5 shrink-0" size={14} />
                <span>{sendError}</span>
              </div>
            )}
            <div className="flex items-end gap-3">
              <div className="min-w-0 flex-1">
                <Input.TextArea
                  aria-label="消息内容"
                  autoSize={{ minRows: 1, maxRows: 6 }}
                  disabled={isComposerLocked}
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
                  placeholder={
                    isStreamActive ? '正在生成回复...' : '输入消息...'
                  }
                  value={draft}
                />
                <p className="mt-1 text-right font-mono text-[10px] text-[var(--muted)]">
                  {draft.length} / 4000
                </p>
              </div>
              <Tooltip title={isStreamActive ? '正在生成回复' : '发送消息'}>
                <Button
                  aria-label="发送消息"
                  className="!size-11 shrink-0"
                  disabled={!draft.trim() || isComposerLocked}
                  htmlType="submit"
                  icon={<Send size={18} />}
                  loading={isStreamActive}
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
