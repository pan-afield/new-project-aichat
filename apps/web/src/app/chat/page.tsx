import type { Metadata } from 'next';

import { ChatView } from '@/features/auth/chat-view';

export const metadata: Metadata = {
  title: '工作区',
};

export default function ChatPage() {
  return <ChatView />;
}
