'use client';

import { Button, Tooltip } from 'antd';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';

const emptySubscribe = () => () => undefined;

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const isDark = mounted && resolvedTheme === 'dark';
  const label = isDark ? '切换到明色主题' : '切换到暗色主题';

  return (
    <Tooltip title={label}>
      <Button
        aria-label={label}
        className="shrink-0"
        icon={isDark ? <Sun size={18} /> : <Moon size={18} />}
        onClick={() => setTheme(isDark ? 'light' : 'dark')}
        shape="circle"
        type="text"
      />
    </Tooltip>
  );
}
