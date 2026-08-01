'use client';

import { App, Button, Input, Tooltip } from 'antd';
import {
  Bot,
  MessageSquareText,
  RefreshCcw,
  Send,
  SquarePen,
  UserRound,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { AppShell } from '@/components/app/app-shell';
import { AuthGuard } from '@/components/auth/auth-guard';
import { authKeys } from '@/features/auth/queries';
import type { AuthUser } from '@/features/auth/types';
import { getApiErrorMessage, getApiStatus } from '@/lib/api-error';
import { useQueryClient } from '@tanstack/react-query';

import { useSendMessageMutation } from './queries';
import type { ChatMessage } from './types';

const suggestions = [
  '介绍一下你自己',
  '帮我拆解一个学习目标',
  '给我一个今天的开发建议',
];

let messageSequence = 0;

function createMessageId(role: ChatMessage['role']): string {
  messageSequence += 1;
  return `${role}-${Date.now()}-${messageSequence}`;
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
        CONVERSATION / 01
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

function MessageItem({
  message,
  onRetry,
}: {
  message: ChatMessage;
  onRetry: (message: ChatMessage) => void;
}) {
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
          } ${message.status === 'failed' ? 'border border-[var(--danger)]' : ''}`}
        >
          <p className="break-words whitespace-pre-wrap">{message.content}</p>
        </div>
        {message.status === 'failed' && (
          <div className="mt-2 flex items-center justify-end gap-2 text-xs text-[var(--danger)]">
            <span>{message.error}</span>
            <Button
              danger
              icon={<RefreshCcw size={13} />}
              onClick={() => onRetry(message)}
              size="small"
              type="text"
            >
              重新发送
            </Button>
          </div>
        )}
      </div>
    </motion.article>
  );
}

function PendingReply() {
  return (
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
  );
}

function ConversationWorkspace({ user }: { user: AuthUser }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { message: toast } = App.useApp();
  const reduceMotion = useReducedMotion();
  const sendMutation = useSendMessageMutation();
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const isSending = activeMessageId !== null;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [activeMessageId, messages, reduceMotion]);

  const requestReply = async (userMessage: ChatMessage) => {
    setActiveMessageId(userMessage.id);

    try {
      const response = await sendMutation.mutateAsync({
        message: userMessage.content,
      });
      setMessages((current) => [
        ...current,
        {
          id: createMessageId('assistant'),
          role: 'assistant',
          content: response.reply,
          status: 'sent',
        },
      ]);
    } catch (error) {
      if (getApiStatus(error) === 401) {
        queryClient.removeQueries({ queryKey: authKeys.all });
        router.replace('/login?next=%2Fchat');
        return;
      }

      const errorMessage = getApiErrorMessage(
        error,
        '消息发送失败，请稍后重试。',
      );
      setMessages((current) =>
        current.map((item) =>
          item.id === userMessage.id
            ? { ...item, status: 'failed', error: errorMessage }
            : item,
        ),
      );
    } finally {
      setActiveMessageId(null);
    }
  };

  const sendDraft = (value = draft) => {
    const content = value.trim();
    if (!content || isSending) {
      return;
    }
    if (content.length > 4000) {
      toast.error('消息最多 4000 个字符。');
      return;
    }

    const userMessage: ChatMessage = {
      id: createMessageId('user'),
      role: 'user',
      content,
      status: 'sent',
    };
    setMessages((current) => [...current, userMessage]);
    setDraft('');
    void requestReply(userMessage);
  };

  const retryMessage = (failedMessage: ChatMessage) => {
    if (isSending) {
      return;
    }
    const retriedMessage = { ...failedMessage, status: 'sent' as const, error: undefined };
    setMessages((current) =>
      current.map((item) =>
        item.id === failedMessage.id ? retriedMessage : item,
      ),
    );
    void requestReply(retriedMessage);
  };

  const clearConversation = () => {
    if (isSending) {
      return;
    }
    setMessages([]);
    setDraft('');
  };

  return (
    <section className="flex h-[calc(100dvh-5rem)] min-h-[32rem] flex-col overflow-hidden">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--line)] px-5 sm:px-8 lg:px-10">
        <div>
          <p className="font-mono text-[10px] font-bold text-[var(--muted)]">
            ACTIVE THREAD
          </p>
          <h1 className="mt-1 text-sm font-bold">当前对话</h1>
        </div>
        <Tooltip title="清空并开始新对话">
          <Button
            disabled={messages.length === 0 || isSending}
            icon={<SquarePen size={17} />}
            onClick={clearConversation}
          >
            <span className="hidden sm:inline">新对话</span>
          </Button>
        </Tooltip>
      </header>

      <div className="flex-1 overflow-y-auto px-5 sm:px-8 lg:px-10">
        {messages.length === 0 ? (
          <EmptyConversation
            name={user.name?.trim() || '你好'}
            onSuggestion={sendDraft}
          />
        ) : (
          <div className="mx-auto w-full max-w-3xl space-y-8 py-10">
            <AnimatePresence initial={false}>
              {messages.map((chatMessage) => (
                <MessageItem
                  key={chatMessage.id}
                  message={chatMessage}
                  onRetry={retryMessage}
                />
              ))}
            </AnimatePresence>
            {isSending && <PendingReply />}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <footer className="shrink-0 border-t border-[var(--line)] bg-[var(--surface)] px-4 py-4 sm:px-8 lg:px-10">
        <form
          className="mx-auto flex w-full max-w-3xl items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            sendDraft();
          }}
        >
          <div className="min-w-0 flex-1">
            <Input.TextArea
              aria-label="消息内容"
              autoSize={{ minRows: 1, maxRows: 6 }}
              maxLength={4000}
              onChange={(event) => setDraft(event.target.value)}
              onPressEnter={(event) => {
                if (!event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  sendDraft();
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
        </form>
      </footer>
    </section>
  );
}

export function ChatView() {
  return (
    <AuthGuard nextPath="/chat">
      {(user) => (
        <AppShell active="chat" user={user}>
          <ConversationWorkspace user={user} />
        </AppShell>
      )}
    </AuthGuard>
  );
}
