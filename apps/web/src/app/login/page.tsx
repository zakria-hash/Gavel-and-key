'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import type { UserDto } from '@auction/contracts';
import { api, ApiError } from '@/lib/api';
import { Alert } from '@/components/auction-ui';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ user: UserDto }>('/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      if (next && next.startsWith('/') && !next.startsWith('//')) {
        router.push(next);
      } else if (res.user.role === 'SELLER') {
        router.push('/seller');
      } else if (res.user.role === 'ADMIN') {
        router.push('/admin');
      } else {
        router.push('/buyer');
      }
    } catch (e: unknown) {
      setError(e instanceof ApiError ? e.message : 'Could not sign in.');
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <h1>Sign in</h1>
        <p className="muted">Use your demo account to bid, list a property or review lots.</p>
        {error ? <Alert kind="error">{error}</Alert> : null}
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              className="input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="small muted mt-4">
          No account? <Link href="/register">Register as a buyer or seller</Link>.
        </p>
        <div className="alert small mt-4">
          <strong>Demo accounts (password: DemoPass123!)</strong>
          <br />
          Buyer: buyer1@example.com or buyer2@example.com
          <br />
          Seller: seller1@example.com
          <br />
          Admin: admin@example.com (password from ADMIN_PASSWORD; default demo-admin-pass-2026)
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="container section">Loading…</div>}>
      <LoginForm />
    </Suspense>
  );
}
