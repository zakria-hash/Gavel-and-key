'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { UserDto } from '@auction/contracts';
import { api } from '@/lib/api';

export function Header() {
  const [user, setUser] = useState<UserDto | null>(null);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    let alive = true;
    api<{ user: UserDto }>('/auth/me')
      .then((r) => {
        if (alive) setUser(r.user);
      })
      .catch(() => {
        if (alive) setUser(null);
      });
    return () => {
      alive = false;
    };
  }, [pathname]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  async function signOut() {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
    router.push('/');
    router.refresh();
  }

  const dashboard =
    user?.role === 'SELLER'
      ? { href: '/seller', label: 'Seller dashboard' }
      : user?.role === 'ADMIN'
        ? { href: '/admin', label: 'Admin' }
        : user?.role === 'BUYER'
          ? { href: '/buyer', label: 'My bids' }
          : null;

  return (
    <header className="site-header on-dark">
      <div className="container bar">
        <Link href="/" className="wordmark" aria-label="Gavel and Key home">
          <span className="brand-diamond" aria-hidden="true">
            <span>G</span>
          </span>
          <span className="brand-words">
            Gavel &amp; Key
            <small>Property Auction House</small>
          </span>
        </Link>
        <nav className="nav-desktop" aria-label="Main">
          <Link href="/listings">Auctions</Link>
          <Link href="/results">Results</Link>
          <Link href="/how-it-works">How it works</Link>
          <Link href="/sell">Sell</Link>
          <Link href="/fees">Fees</Link>
          {user ? (
            <span className="account">
              {dashboard ? <Link href={dashboard.href}>{dashboard.label}</Link> : null}
              <span className="small" aria-hidden="true">
                {user.fullName}
              </span>
              <button type="button" className="btn btn-sm btn-secondary" onClick={signOut}>
                Sign out
              </button>
            </span>
          ) : (
            <span className="account">
              <Link href="/login">Log in</Link>
              <Link href="/register" className="btn btn-sm btn-accent">
                Register to bid
              </Link>
            </span>
          )}
        </nav>
        <button
          type="button"
          className="menu-toggle"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Close' : 'Menu'}
        </button>
      </div>
      {open ? (
        <nav id="mobile-nav" className="mobile-panel" aria-label="Mobile">
          <Link href="/listings">Auctions</Link>
          <Link href="/results">Results</Link>
          <Link href="/how-it-works">How it works</Link>
          <Link href="/sell">Sell your property</Link>
          <Link href="/fees">Fee calculator</Link>
          {user ? (
            <>
              {dashboard ? <Link href={dashboard.href}>{dashboard.label}</Link> : null}
              <button type="button" onClick={signOut}>
                Sign out ({user.fullName})
              </button>
            </>
          ) : (
            <>
              <Link href="/login">Log in</Link>
              <Link href="/register">Register to bid</Link>
            </>
          )}
        </nav>
      ) : null}
    </header>
  );
}
