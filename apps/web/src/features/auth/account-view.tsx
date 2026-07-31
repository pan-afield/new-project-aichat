'use client';

import { App, Button, Form, Input, Modal, Tabs } from 'antd';
import type { TabsProps } from 'antd';
import {
  KeyRound,
  LogOut,
  Mail,
  Save,
  ShieldAlert,
  Trash2,
  UserRound,
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { AppShell } from '@/components/app/app-shell';
import { AuthGuard } from '@/components/auth/auth-guard';
import {
  useChangePasswordMutation,
  useDeleteAccountMutation,
  useLogoutMutation,
  useUpdateProfileMutation,
} from '@/features/auth/queries';
import type { AuthUser } from '@/features/auth/types';
import { getApiErrorMessage } from '@/lib/api-error';

type AccountSection = 'profile' | 'security';

interface ProfileFormValues {
  email: string;
  name: string;
}

interface PasswordFormValues {
  confirmPassword: string;
  currentPassword: string;
  newPassword: string;
}

function ProfilePanel({ user }: { user: AuthUser }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<ProfileFormValues>();
  const updateMutation = useUpdateProfileMutation();

  useEffect(() => {
    form.setFieldsValue({ email: user.email, name: user.name ?? '' });
  }, [form, user.email, user.name]);

  const handleSubmit = async (values: ProfileFormValues) => {
    const nextEmail = values.email.trim();
    const nextName = values.name.trim();
    const payload = {
      ...(nextEmail !== user.email ? { email: nextEmail } : {}),
      ...(nextName !== (user.name ?? '') ? { name: nextName } : {}),
    };

    if (Object.keys(payload).length === 0) {
      message.info('资料没有发生变化');
      return;
    }

    try {
      const updatedUser = await updateMutation.mutateAsync(payload);
      form.setFieldsValue({
        email: updatedUser.email,
        name: updatedUser.name ?? '',
      });
      message.success('个人资料已更新');
    } catch (error) {
      message.error(getApiErrorMessage(error, '资料更新失败，请稍后重试。'));
    }
  };

  return (
    <section aria-labelledby="profile-heading" className="max-w-2xl py-2">
      <div className="mb-8 border-b border-[var(--line)] pb-6">
        <p className="mb-2 font-mono text-xs font-bold text-[var(--accent)]">
          PROFILE / 01
        </p>
        <h2 id="profile-heading" className="text-2xl font-semibold">
          个人资料
        </h2>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          姓名用于界面称呼，邮箱是你的登录凭证。
        </p>
      </div>

      <Form<ProfileFormValues>
        form={form}
        layout="vertical"
        onFinish={handleSubmit}
        requiredMark={false}
        size="large"
      >
        <Form.Item
          label="姓名"
          name="name"
          rules={[{ max: 100, message: '姓名最多 100 个字符' }]}
        >
          <Input
            autoComplete="name"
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
            autoComplete="email"
            prefix={<Mail aria-hidden="true" size={17} />}
          />
        </Form.Item>
        <Button
          htmlType="submit"
          icon={<Save size={17} />}
          loading={updateMutation.isPending}
          type="primary"
        >
          保存修改
        </Button>
      </Form>

      <dl className="mt-12 grid gap-px border border-[var(--line)] bg-[var(--line)] sm:grid-cols-2">
        <div className="bg-[var(--surface)] p-5">
          <dt className="font-mono text-[11px] text-[var(--muted)]">CREATED</dt>
          <dd className="mt-2 text-sm font-semibold">
            {new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium' }).format(
              new Date(user.createdAt),
            )}
          </dd>
        </div>
        <div className="bg-[var(--surface)] p-5">
          <dt className="font-mono text-[11px] text-[var(--muted)]">UPDATED</dt>
          <dd className="mt-2 text-sm font-semibold">
            {new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium' }).format(
              new Date(user.updatedAt),
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function SecurityPanel() {
  const router = useRouter();
  const { message } = App.useApp();
  const [passwordForm] = Form.useForm<PasswordFormValues>();
  const [deleteForm] = Form.useForm<{ currentPassword: string }>();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const changePasswordMutation = useChangePasswordMutation();
  const deleteMutation = useDeleteAccountMutation();
  const logoutMutation = useLogoutMutation();

  const handlePasswordSubmit = async ({
    currentPassword,
    newPassword,
  }: PasswordFormValues) => {
    try {
      await changePasswordMutation.mutateAsync({
        currentPassword,
        newPassword,
      });
      passwordForm.resetFields();
      message.success('密码已更新，其他登录状态已失效');
    } catch (error) {
      message.error(getApiErrorMessage(error, '密码修改失败，请稍后重试。'));
    }
  };

  const handleLogout = async () => {
    try {
      await logoutMutation.mutateAsync();
      message.success('已安全退出');
      router.replace('/login');
    } catch (error) {
      message.error(getApiErrorMessage(error, '退出失败，请稍后重试。'));
    }
  };

  const handleDelete = async () => {
    try {
      const values = await deleteForm.validateFields();
      await deleteMutation.mutateAsync(values);
      setDeleteOpen(false);
      message.success('账户已删除');
      router.replace('/register');
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) {
        return;
      }
      message.error(getApiErrorMessage(error, '账户删除失败，请稍后重试。'));
    }
  };

  return (
    <div className="max-w-2xl py-2">
      <section aria-labelledby="password-heading">
        <div className="mb-8 border-b border-[var(--line)] pb-6">
          <p className="mb-2 font-mono text-xs font-bold text-[var(--accent)]">
            SECURITY / 02
          </p>
          <h2 id="password-heading" className="text-2xl font-semibold">
            修改密码
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            修改成功后，旧的认证凭证将立即失效。
          </p>
        </div>

        <Form<PasswordFormValues>
          form={passwordForm}
          layout="vertical"
          onFinish={handlePasswordSubmit}
          requiredMark={false}
          size="large"
        >
          <Form.Item
            label="当前密码"
            name="currentPassword"
            rules={[{ required: true, message: '请输入当前密码' }]}
          >
            <Input.Password
              autoComplete="current-password"
              prefix={<KeyRound aria-hidden="true" size={17} />}
            />
          </Form.Item>
          <Form.Item
            label="新密码"
            name="newPassword"
            rules={[
              { required: true, message: '请输入新密码' },
              { min: 8, message: '密码至少需要 8 个字符' },
              { max: 128, message: '密码最多 128 个字符' },
              ({ getFieldValue }) => ({
                validator(_, value: string) {
                  if (!value || value !== getFieldValue('currentPassword')) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error('新密码不能与当前密码相同'));
                },
              }),
            ]}
          >
            <Input.Password
              autoComplete="new-password"
              prefix={<KeyRound aria-hidden="true" size={17} />}
            />
          </Form.Item>
          <Form.Item
            dependencies={['newPassword']}
            label="确认新密码"
            name="confirmPassword"
            rules={[
              { required: true, message: '请再次输入新密码' },
              ({ getFieldValue }) => ({
                validator(_, value: string) {
                  if (!value || value === getFieldValue('newPassword')) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error('两次输入的密码不一致'));
                },
              }),
            ]}
          >
            <Input.Password
              autoComplete="new-password"
              prefix={<KeyRound aria-hidden="true" size={17} />}
            />
          </Form.Item>
          <Button
            htmlType="submit"
            icon={<KeyRound size={17} />}
            loading={changePasswordMutation.isPending}
            type="primary"
          >
            更新密码
          </Button>
        </Form>
      </section>

      <section
        aria-labelledby="session-heading"
        className="mt-14 border-t border-[var(--line)] pt-8"
      >
        <h2 id="session-heading" className="text-xl font-semibold">
          当前会话
        </h2>
        <div className="mt-5 flex flex-col items-start justify-between gap-4 border border-[var(--line)] bg-[var(--surface)] p-5 sm:flex-row sm:items-center">
          <div>
            <p className="font-semibold">退出这台设备</p>
            <p className="mt-1 text-sm text-[var(--muted)]">账户资料不会被删除。</p>
          </div>
          <Button
            icon={<LogOut size={17} />}
            loading={logoutMutation.isPending}
            onClick={() => void handleLogout()}
          >
            退出登录
          </Button>
        </div>
      </section>

      <section
        aria-labelledby="danger-heading"
        className="mt-14 border-t border-[var(--danger)] pt-8"
      >
        <div className="flex items-center gap-3 text-[var(--danger)]">
          <ShieldAlert aria-hidden="true" size={21} />
          <h2 id="danger-heading" className="text-xl font-semibold">
            危险操作
          </h2>
        </div>
        <div className="mt-5 flex flex-col items-start justify-between gap-4 border border-[var(--danger)] p-5 sm:flex-row sm:items-center">
          <div>
            <p className="font-semibold">永久删除账户</p>
            <p className="mt-1 text-sm text-[var(--muted)]">此操作无法撤销。</p>
          </div>
          <Button
            danger
            icon={<Trash2 size={17} />}
            onClick={() => setDeleteOpen(true)}
          >
            删除账户
          </Button>
        </div>
      </section>

      <Modal
        cancelText="取消"
        destroyOnHidden
        okButtonProps={{ danger: true, loading: deleteMutation.isPending }}
        okText="永久删除"
        onCancel={() => {
          setDeleteOpen(false);
          deleteForm.resetFields();
        }}
        onOk={() => void handleDelete()}
        open={deleteOpen}
        title="确认删除账户"
      >
        <p className="mb-5 leading-6 text-[var(--muted)]">
          删除后将立即退出，账户数据无法恢复。请输入当前密码确认。
        </p>
        <Form form={deleteForm} layout="vertical" requiredMark={false}>
          <Form.Item
            label="当前密码"
            name="currentPassword"
            rules={[{ required: true, message: '请输入当前密码' }]}
          >
            <Input.Password
              autoComplete="current-password"
              prefix={<KeyRound aria-hidden="true" size={17} />}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export function AccountView({ initialSection }: { initialSection: AccountSection }) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();

  return (
    <AuthGuard nextPath={`/account?section=${initialSection}`}>
      {(user) => {
        const tabItems: TabsProps['items'] = [
          {
            key: 'profile',
            label: '个人资料',
            children: <ProfilePanel user={user} />,
          },
          {
            key: 'security',
            label: '账户安全',
            children: <SecurityPanel />,
          },
        ];

        return (
          <AppShell active="account" user={user}>
            <motion.section
              animate={{ opacity: 1, y: 0 }}
              className="mx-auto w-full max-w-5xl px-6 py-10 sm:px-10 lg:px-14 lg:py-14"
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="mb-10 border-b border-[var(--line)] pb-8">
                <p className="mb-4 font-mono text-xs font-bold text-[var(--accent)]">
                  ACCOUNT SETTINGS
                </p>
                <h1 className="text-4xl font-semibold sm:text-5xl">管理你的账户</h1>
              </div>
              <Tabs
                activeKey={initialSection}
                items={tabItems}
                onChange={(key) =>
                  router.replace(`/account?section=${key}`, { scroll: false })
                }
                tabBarGutter={28}
              />
            </motion.section>
          </AppShell>
        );
      }}
    </AuthGuard>
  );
}
