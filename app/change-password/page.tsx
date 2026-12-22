'use client';

/**
 * Forced password change — shown on first login for accounts created with a
 * default password (or whose password an admin set). The backend rejects every
 * other request with 403 PASSWORD_CHANGE_REQUIRED until this succeeds.
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Form, Input, Button, Alert, Spin, Typography } from 'antd';
import { LockOutlined, LogoutOutlined } from '@ant-design/icons';
import { useAuth } from '@/context/AuthContext';
import { changePassword } from '@/lib/users';
import { silentRefresh } from '@/lib/auth';
import Logo from '@/components/auth/Logo';

const { Title, Text } = Typography;

interface Fields {
  current: string;
  next: string;
  confirm: string;
}

export default function ChangePasswordPage() {
  const { user, loading, login, logout } = useAuth();
  const router = useRouter();
  const [form] = Form.useForm<Fields>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Signed out → login. Nothing to change → dashboard.
  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login?next=/change-password');
    else if (!user.mustChangePassword) router.replace('/dashboard');
  }, [user, loading, router]);

  async function handleFinish(values: Fields) {
    if (!user) return;
    setSaving(true);
    setError(null);
    try {
      await changePassword(user.id, { currentPassword: values.current, newPassword: values.next });
      // The current access token still carries the flag: get a fresh one.
      const session = await silentRefresh();
      if (session) login(session.user, session.accessToken);
      router.replace('/dashboard');
    } catch (err: unknown) {
      const e = err as { title?: string; detail?: string };
      setError(e.title ?? e.detail ?? 'Could not change the password. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    await logout();
    router.replace('/login');
  }

  if (loading || !user || !user.mustChangePassword) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F3F4F6', padding: 16 }}>
      <div style={{ width: '100%', maxWidth: 440, background: '#fff', border: '1px solid #E5E7EB', borderRadius: 16, padding: 32, boxShadow: '0 4px 16px rgba(17,24,39,0.06)' }}>
        <div style={{ marginBottom: 24 }}><Logo /></div>

        <Title level={3} style={{ marginBottom: 4 }}>Set your own password</Title>
        <Text type="secondary" style={{ display: 'block', marginBottom: 20 }}>
          Welcome, {user.firstName}. Your account was created with a temporary password. Choose a new one to continue.
        </Text>

        {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}

        <Form form={form} layout="vertical" requiredMark={false} onFinish={handleFinish}>
          <Form.Item
            label="Temporary password"
            name="current"
            rules={[{ required: true, message: 'Enter the password you signed in with.' }]}
          >
            <Input.Password prefix={<LockOutlined />} autoComplete="current-password" autoFocus />
          </Form.Item>

          <Form.Item
            label="New password"
            name="next"
            rules={[
              { required: true, message: 'Enter a new password.' },
              { min: 8, message: 'At least 8 characters.' },
              { pattern: /[A-Z]/, message: 'Include an uppercase letter.' },
              { pattern: /[0-9]/, message: 'Include a digit.' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || value !== getFieldValue('current')) return Promise.resolve();
                  return Promise.reject(new Error('Choose a password different from the temporary one.'));
                },
              }),
            ]}
            extra="At least 8 characters, with an uppercase letter and a digit."
          >
            <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
          </Form.Item>

          <Form.Item
            label="Confirm new password"
            name="confirm"
            dependencies={['next']}
            rules={[
              { required: true, message: 'Confirm the new password.' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || value === getFieldValue('next')) return Promise.resolve();
                  return Promise.reject(new Error('Passwords do not match.'));
                },
              }),
            ]}
          >
            <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
          </Form.Item>

          <Button type="primary" htmlType="submit" block size="large" loading={saving}>
            Save and continue
          </Button>
        </Form>

        <Button type="link" icon={<LogoutOutlined />} onClick={handleLogout} style={{ marginTop: 12, paddingInline: 0 }}>
          Sign out
        </Button>
      </div>
    </main>
  );
}
