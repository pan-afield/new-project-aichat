import type { Metadata } from 'next';

import { ChatView } from '@/features/chat/chat-view';

export const metadata: Metadata = {
  title: '工作区',
};

export default function ChatPage() {
  return <ChatView />;
}
