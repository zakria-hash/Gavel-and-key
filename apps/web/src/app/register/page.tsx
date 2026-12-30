'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { UserDto } from '@auction/contracts';
import { api, ApiError } from '@/lib/api';
import { Alert } from '@/components/auction-ui';

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'BUYER' | 'SELLER'>('BUYER');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const res = await api<{ user: UserDto }>('/auth/register', {
        method: 'POST',
        body: { fullName, email, password, role },
      });
      router.push(res.user.role === 'SELLER' ? '/seller' : '/buyer');
    } catch (e: unknown) {
      if (e instanceof ApiError) {
        setError(e.message);
        setFields(e.fields ?? {});
      } else {
        setError('Could not create the account.');
      }
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <h1>Create an account</h1>
        <p className="muted">Demo only — use sample details, not real personal data.</p>
        {error ? <Alert kind="error">{error}</Alert> : null}
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="reg-name">Full name</label>
            <input
              id="reg-name"
              className="input"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              aria-invalid={Boolean(fields.fullName)}
              aria-describedby={fields.fullName ? 'reg-name-err' : undefined}
              required
            />
            {fields.fullName ? (
              <span id="reg-name-err" className="error-text">
                {fields.fullName}
              </span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="reg-email">Email</label>
            <input
              id="reg-email"
              className="input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(fields.email)}
              aria-describedby={fields.email ? 'reg-email-err' : undefined}
              required
            />
            {fields.email ? (
              <span id="reg-email-err" className="error-text">
                {fields.email}
              </span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="reg-password">Password</label>
            <input
              id="reg-password"
              className="input"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(fields.password)}
              aria-describedby="reg-password-help"
              minLength={10}
              required
            />
            <span id="reg-password-help" className="help">
              At least 10 characters. Paste and password managers are welcome.
            </span>
            {fields.password ? (
              <span className="error-text" role="alert">
                {fields.password}
              </span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="reg-role">I want to</label>
            <select
              id="reg-role"
              className="select"
              value={role}
              onChange={(e) => setRole(e.target.value as 'BUYER' | 'SELLER')}
            >
              <option value="BUYER">Bid on properties (Buyer)</option>
              <option value="SELLER">List a property (Seller)</option>
            </select>
          </div>
          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? 'Creating account…' : 'Create account'}
          </button>
        </form>
        <p className="small muted mt-4">
          Already have an account? <Link href="/login">Sign in</Link>.
        </p>
      </div>
    </div>
  );
}
