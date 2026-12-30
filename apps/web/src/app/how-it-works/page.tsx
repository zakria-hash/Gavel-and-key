import Link from 'next/link';

export const metadata = { title: 'How auctions work' };

const STEPS: { title: string; body: string }[] = [
  {
    title: '1. Register and sign in',
    body: 'Create a free buyer or seller account with your name, email and a password of at least 10 characters. In this demo, identity and anti-money-laundering checks are not yet included: they are required before any real launch.',
  },
  {
    title: '2. Read the lot details',
    body: 'Each lot page shows the guide price, starting bid, photos, property details and the public bid history. Legal pack documents are not yet provided in this demo and must be added before any real sale.',
  },
  {
    title: '3. Place a bid',
    body: 'Bids must be at least the minimum and go up in the fixed step for that lot. Before your bid is confirmed, the site shows the example buyer reservation fee. Only registered buyers can bid, and a seller cannot bid on their own lot.',
  },
  {
    title: '4. Reserve price',
    body: 'Each seller sets a private reserve: the lowest price they will accept. It is never shown to buyers. A lot sells only if the highest bid when the clock runs out reaches the reserve. If it does not, the lot ends unsold.',
  },
  {
    title: '5. Soft close',
    body: 'If someone bids in the last two minutes, the end time moves to two minutes after that bid. This gives everyone a fair chance to respond and stops last-second sniping.',
  },
  {
    title: '6. If you win',
    body: 'The highest bidder at the end wins if the reserve is met. The winner then pays the example buyer reservation fee (4.8% of the winning bid including VAT, minimum £6,000) within 24 hours. Once paid, the lot shows “Deposit paid”. This demo takes test payments only, never real money.',
  },
  {
    title: '7. If you sell',
    body: 'Create a listing with photos, a guide price, a starting bid and your private reserve. An admin reviews each listing before it goes live. Once approved it gets a lot number and opens at its start time. Edits are locked while a listing is under review.',
  },
];

export default function HowItWorksPage() {
  return (
    <div className="container section" style={{ maxWidth: 820 }}>
      <p className="breadcrumb">
        <Link href="/">Home</Link> / How auctions work
      </p>
      <span className="eyebrow" style={{ display: 'inline-block', marginBottom: 4 }}>
        How auctions work
      </span>
      <h1>A winning bid is a binding contract</h1>
      <p className="muted">
        Read this page before you bid. It explains each step in plain English, from registration to
        paying the reservation fee. This is a demo: some real-world steps are not built yet and are
        marked below.
      </p>

      <div className="stack mt-4">
        {STEPS.map((s) => (
          <article key={s.title} className="card" style={{ padding: 18 }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: 6 }}>{s.title}</h2>
            <p style={{ margin: 0 }}>{s.body}</p>
          </article>
        ))}
      </div>

      <div className="row mt-4">
        <Link href="/fees" className="btn btn-primary">
          Open fee calculator
        </Link>
        <Link href="/listings" className="btn btn-secondary">
          Browse auctions
        </Link>
      </div>
    </div>
  );
}
