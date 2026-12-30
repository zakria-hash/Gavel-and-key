import Link from 'next/link';

export const metadata = { title: 'Terms (placeholder)' };

export default function TermsPage() {
  return (
    <div className="container section" style={{ maxWidth: 760 }}>
      <h1>Terms (placeholder)</h1>
      <p>
        This is a placeholder page for the demo. No real terms and conditions, contract, or sale
        agreement exists on this site. No real sales or payments take place.
      </p>
      <p>Before any real launch, a solicitor or qualified adviser must prepare the real terms.</p>
      <Link href="/">Back to home</Link>
    </div>
  );
}
