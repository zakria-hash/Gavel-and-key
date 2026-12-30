import Link from 'next/link';

export const metadata = { title: 'Privacy (placeholder)' };

export default function PrivacyPage() {
  return (
    <div className="container section" style={{ maxWidth: 760 }}>
      <h1>Privacy (placeholder)</h1>
      <p>
        This is a placeholder page for the demo. The demo holds sample accounts only. Do not enter
        real personal data, real property details or real payment details.
      </p>
      <p>
        Before any real launch, the business needs a real privacy notice, a lawful basis for
        processing, retention rules and an ICO registration check where needed.
      </p>
      <Link href="/">Back to home</Link>
    </div>
  );
}
