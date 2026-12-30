import Link from 'next/link';

export const metadata = { title: 'Sell your property' };

export default function SellPage() {
  return (
    <div className="container section" style={{ maxWidth: 860 }}>
      <p className="breadcrumb">
        <Link href="/">Home</Link> / Sell your property
      </p>
      <span className="eyebrow" style={{ display: 'inline-block', marginBottom: 4 }}>
        For sellers
      </span>
      <h1>Submit your property</h1>
      <p className="muted">
        You provide the property details, photos and your private reserve. An admin reviews every
        listing before it opens. This is a demo: seller fees and completion are not part of this
        version.
      </p>

      <div className="steps" style={{ marginTop: 24 }}>
        <div className="step">
          <span className="step-num">1</span>
          <h3>Create a seller account</h3>
          <p className="muted small" style={{ margin: 0 }}>
            Register with your name, email and a password of at least 10 characters.
          </p>
        </div>
        <div className="step">
          <span className="step-num">2</span>
          <h3>Build your listing</h3>
          <p className="muted small" style={{ margin: 0 }}>
            Add title, address, guide price, starting bid, private reserve, bid step, photos and
            auction dates. Save a draft as often as you like.
          </p>
        </div>
        <div className="step">
          <span className="step-num">3</span>
          <h3>Send for admin review</h3>
          <p className="muted small" style={{ margin: 0 }}>
            When you submit, editing locks until an admin approves or rejects it. A rejected listing
            shows the reason and can be edited and resubmitted.
          </p>
        </div>
        <div className="step">
          <span className="step-num">4</span>
          <h3>Go live</h3>
          <p className="muted small" style={{ margin: 0 }}>
            Approved lots get a lot number and open at their start time. Bidders’ full names and
            emails are never shown to you in public.
          </p>
        </div>
      </div>

      <div className="row" style={{ marginTop: 28 }}>
        <Link href="/register" className="btn btn-primary">
          Register as a seller
        </Link>
        <Link href="/login?next=/seller/new" className="btn btn-secondary">
          I already have a seller account
        </Link>
      </div>
    </div>
  );
}
