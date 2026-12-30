import type { Metadata } from 'next';
import './globals.css';
import { Header } from '@/components/header';

export const metadata: Metadata = {
  title: {
    default: 'Gavel & Key — Property Auction House',
    template: '%s — Gavel & Key',
  },
  description:
    'Gavel & Key property auctions. Buy and sell property at auction online. Demo only: no real sales or payments.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Skip to main content
        </a>
        <Header />
        <main id="main">{children}</main>
        <footer className="site-footer">
          <div className="container foot-grid">
            <div>
              <strong>Gavel &amp; Key</strong>
              <p className="small" style={{ margin: '6px 0 0' }}>
                Property Auction House · Demo only — no real sales or payments. Example fees are not
                final.
                <br />
                Sample properties and photos are for demonstration. Market: England.
              </p>
            </div>
            <nav className="links" aria-label="Footer">
              <a href="/listings">Auctions</a>
              <a href="/results">Results</a>
              <a href="/how-it-works">How auctions work</a>
              <a href="/sell">Sell your property</a>
              <a href="/fees">Fee calculator</a>
              <a href="/terms">Terms (placeholder)</a>
              <a href="/privacy">Privacy (placeholder)</a>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
