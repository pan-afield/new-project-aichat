'use client';

import { App, Button, Form, Input } from 'antd';
import { ArrowRight, LockKeyhole, Mail, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { AuthShell } from '@/components/auth/auth-shell';
import { GuestGuard } from '@/components/auth/auth-guard';
import { useRegisterMutation } from '@/features/auth/queries';
import type { RegisterPayload } from '@/features/auth/types';
import { getApiErrorMessage } from '@/lib/api-error';

interface RegisterFormValues extends RegisterPayload {
  confirmPassword: string;
}

export function RegisterView() {
  const router = useRouter();
  const { message } = App.useApp();
  const registerMutation = useRegisterMutation();

  const handleSubmit = async (values: RegisterFormValues) => {
    const payload: RegisterPayload = {
      email: values.email,
      password: values.password,
      ...(values.name?.trim() ? { name: values.name.trim() } : {}),
    };

    try {
      await registerMutation.mutateAsync(payload);
      message.success('账户已创建');
      router.replace('/chat');
    } catch (error) {
      message.error(getApiErrorMessage(error, '注册失败，请稍后重试。'));
    }
  };

  return (
    <GuestGuard>
      <AuthShell mode="register">
        <div className="mb-8">
          <p className="mb-3 font-mono text-xs font-bold text-[var(--accent)]">
            CREATE ACCOUNT
          </p>
          <h2 className="text-3xl font-semibold">创建个人工作区</h2>
          <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
            姓名可以稍后补充，邮箱将作为登录凭证。
          </p>
        </div>

        <Form<RegisterFormValues>
          autoComplete="on"
          layout="vertical"
          name="register"
          onFinish={handleSubmit}
          requiredMark={false}
          size="large"
        >
          <Form.Item
            label="姓名（可选）"
            name="name"
            rules={[{ max: 100, message: '姓名最多 100 个字符' }]}
          >
            <Input
              autoComplete="name"
              name="name"
              placeholder="如何称呼你"
              prefix={<UserRound aria-hidden="true" size={17} />}
            />
          </Form.Item>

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
              autoComplete="new-password"
              name="password"
              placeholder="至少 8 个字符"
              prefix={<LockKeyhole aria-hidden="true" size={17} />}
            />
          </Form.Item>

          <Form.Item
            dependencies={['password']}
            label="确认密码"
            name="confirmPassword"
            rules={[
              { required: true, message: '请再次输入密码' },
              ({ getFieldValue }) => ({
                validator(_, value: string) {
                  if (!value || getFieldValue('password') === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error('两次输入的密码不一致'));
                },
              }),
            ]}
          >
            <Input.Password
              autoComplete="new-password"
              name="confirmPassword"
              placeholder="再次输入密码"
              prefix={<LockKeyhole aria-hidden="true" size={17} />}
            />
          </Form.Item>

          <Button
            block
            className="mt-2"
            htmlType="submit"
            icon={<ArrowRight size={18} />}
            iconPlacement="end"
            loading={registerMutation.isPending}
            type="primary"
          >
            创建并进入
          </Button>
        </Form>

        <p className="mt-7 border-t border-[var(--line)] pt-6 text-sm text-[var(--muted)]">
          已经有账户？{' '}
          <Link
            className="font-bold text-[var(--ink)] hover:text-[var(--accent)]"
            href="/login"
          >
            返回登录
          </Link>
        </p>
      </AuthShell>
    </GuestGuard>
  );
}
