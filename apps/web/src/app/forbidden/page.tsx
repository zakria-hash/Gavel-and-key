import Link from 'next/link';

export const metadata = { title: 'Access denied' };

export default function ForbiddenPage() {
  return (
    <div className="container section" style={{ maxWidth: 640 }}>
      <h1>You do not have access to that page</h1>
      <p>
        Your account does not have permission to open this page. If you think this is a mistake,
        sign in with the right account.
      </p>
      <div className="row">
        <Link href="/" className="btn btn-primary">
          Go to home
        </Link>
        <Link href="/login" className="btn btn-secondary">
          Sign in
        </Link>
      </div>
    </div>
  );
}
