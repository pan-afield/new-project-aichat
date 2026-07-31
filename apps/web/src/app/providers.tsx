'use client';

import { App as AntdApp, ConfigProvider, theme as antdTheme } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider as NextThemeProvider, useTheme } from 'next-themes';
import { useState } from 'react';

function AppProviders({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            retry: false,
            staleTime: 60_000,
          },
          mutations: {
            retry: false,
          },
        },
      }),
  );

  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        algorithm: isDark
          ? antdTheme.darkAlgorithm
          : antdTheme.defaultAlgorithm,
        cssVar: { key: 'workspace-ai' },
        token: {
          colorPrimary: isDark ? '#f2643f' : '#d84b2a',
          colorInfo: isDark ? '#f2643f' : '#d84b2a',
          colorSuccess: '#00b879',
          colorError: '#d9382c',
          colorBgBase: isDark ? '#11120f' : '#f1f0ea',
          colorBgContainer: isDark ? '#191a16' : '#f8f7f2',
          colorTextBase: isDark ? '#f2f0e8' : '#161714',
          colorBorder: isDark ? '#373832' : '#cfcec6',
          borderRadius: 4,
          borderRadiusLG: 6,
          controlHeight: 44,
          fontFamily: 'var(--font-sans), sans-serif',
        },
        components: {
          Button: {
            fontWeight: 700,
            primaryShadow: 'none',
          },
          Input: {
            activeShadow: '0 0 0 2px color-mix(in srgb, var(--accent) 18%, transparent)',
          },
          Modal: {
            borderRadiusLG: 6,
          },
        },
      }}
    >
      <QueryClientProvider client={queryClient}>
        <AntdApp>{children}</AntdApp>
      </QueryClientProvider>
    </ConfigProvider>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <NextThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      storageKey="workspace-ai-theme"
    >
      <AppProviders>{children}</AppProviders>
    </NextThemeProvider>
  );
}
