import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Nav, TOOLS } from '../ui/Nav';
import '../styles.css';

// Old shared 401(k) links pointed at the site root with the scenario in the hash.
if (window.location.hash.length > 1) {
  window.location.replace(`${import.meta.env.BASE_URL}retirement/${window.location.hash}`);
}

const BLURBS: Record<string, string> = {
  retirement: 'Which leaves you richer, given where you live now, where you retire, your income, and whether you invest the tax savings.',
  savings: 'High-yield savings vs. Treasury bills, money market funds, munis and I bonds, after federal, state and city taxes.',
};

function Hub() {
  return (
    <div className="app">
      <Nav />
      <header className="hub-head">
        <h1>What your money decisions are worth after taxes</h1>
        <p className="muted">Free calculators that use 2026 federal, state (all 50 + DC) and NYC tax rules. Everything runs in your browser; nothing you enter is sent anywhere.</p>
      </header>
      <div className="hub-grid">
        {TOOLS.map((t) => (
          <a className="card hub-card" key={t.id} href={t.href}>
            <h2>{t.title}</h2>
            <p className="muted">{BLURBS[t.id]}</p>
            <span className="hub-go">Open →</span>
          </a>
        ))}
        <div className="card hub-card soon">
          <h2>Employee stock purchase plan (ESPP)</h2>
          <p className="muted">Returns with a discount and lookback, and what holding for the lower tax rate is worth versus the risk.</p>
          <span className="hub-go muted">Coming soon</span>
        </div>
      </div>
      <p className="muted small hub-foot">For education only, not tax or investment advice.</p>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Hub /></StrictMode>);
