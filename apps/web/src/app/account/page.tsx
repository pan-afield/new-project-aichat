import type { Metadata } from 'next';

import { AccountView } from '@/features/auth/account-view';

export const metadata: Metadata = {
  title: '账户设置',
};

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const params = await searchParams;
  const initialSection = params.section === 'security' ? 'security' : 'profile';
  return <AccountView initialSection={initialSection} />;
}
