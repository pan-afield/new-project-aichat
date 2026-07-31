'use client';

import { App, Button, Form, Input } from 'antd';
import { ArrowRight, LockKeyhole, Mail } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { AuthShell } from '@/components/auth/auth-shell';
import { GuestGuard } from '@/components/auth/auth-guard';
import { useLoginMutation } from '@/features/auth/queries';
import type { LoginPayload } from '@/features/auth/types';
import { getApiErrorMessage } from '@/lib/api-error';

export function LoginView({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const { message } = App.useApp();
  const loginMutation = useLoginMutation();

  const handleSubmit = async (values: LoginPayload) => {
    try {
      await loginMutation.mutateAsync(values);
      message.success('登录成功');
      router.replace(nextPath);
    } catch (error) {
      message.error(getApiErrorMessage(error, '登录失败，请稍后重试。'));
    }
  };

  return (
    <GuestGuard redirectPath={nextPath}>
      <AuthShell mode="login">
        <div className="mb-9">
          <p className="mb-3 font-mono text-xs font-bold text-[var(--accent)]">
            SIGN IN
          </p>
          <h2 className="text-3xl font-semibold">欢迎回来</h2>
          <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
            使用你的邮箱和密码进入个人工作区。
          </p>
        </div>

        <Form<LoginPayload>
          autoComplete="on"
          layout="vertical"
          name="login"
          onFinish={handleSubmit}
          requiredMark={false}
          size="large"
        >
          <Form.Item
            label="邮箱"
            name="email"
            rules={[
              { required: true, message: '请输入邮箱地址' },
              { type: 'email', message: '请输入有效的邮箱地址' },
              { max: 254, message: '邮箱最多 254 个字符' },
            ]}
          >
            <Input
              autoCapitalize="none"
              autoComplete="email"
              inputMode="email"
              name="email"
              placeholder="name@example.com"
              prefix={<Mail aria-hidden="true" size={17} />}
              spellCheck={false}
            />
          </Form.Item>

          <Form.Item
            label="密码"
            name="password"
            rules={[
              { required: true, message: '请输入密码' },
              { min: 8, message: '密码至少需要 8 个字符' },
              { max: 128, message: '密码最多 128 个字符' },
            ]}
          >
            <Input.Password
              autoComplete="current-password"
              name="password"
              placeholder="输入你的密码"
              prefix={<LockKeyhole aria-hidden="true" size={17} />}
            />
          </Form.Item>

          <Button
            block
            className="mt-3"
            htmlType="submit"
            icon={<ArrowRight size={18} />}
            iconPlacement="end"
            loading={loginMutation.isPending}
            type="primary"
          >
            登录工作区
          </Button>
        </Form>

        <p className="mt-8 border-t border-[var(--line)] pt-6 text-sm text-[var(--muted)]">
          还没有账户？{' '}
          <Link
            className="font-bold text-[var(--ink)] hover:text-[var(--accent)]"
            href="/register"
          >
            创建账户
          </Link>
        </p>
      </AuthShell>
    </GuestGuard>
  );
}
