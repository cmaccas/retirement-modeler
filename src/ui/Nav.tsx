const BASE = import.meta.env.BASE_URL;

export const TOOLS = [
  { id: 'retirement', href: `${BASE}retirement/`, title: 'Traditional vs Roth 401(k)', short: '401(k): Traditional vs Roth' },
  { id: 'savings', href: `${BASE}savings/`, title: 'Where to keep your cash', short: 'Savings: after-tax yield' },
  { id: 'espp', href: `${BASE}espp/`, title: 'Employee stock purchase plan (ESPP)', short: 'ESPP: returns & taxes' },
] as const;

export function Nav({ active }: { active?: string }) {
  return (
    <nav className="site-nav" aria-label="Tools">
      <a className="brand" href={BASE}>Tax-Smart Money Tools</a>
      <div className="nav-links">
        {TOOLS.map((t) => (
          <a key={t.id} href={t.href} aria-current={active === t.id ? 'page' : undefined}>{t.short}</a>
        ))}
      </div>
    </nav>
  );
}
