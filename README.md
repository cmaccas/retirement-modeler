# Tax-Smart Money Tools

Static React + TypeScript site of calculators that share one tax engine (2026 federal,
all 50 states + DC, NYC). Live at https://cmaccas.github.io/retirement-modeler/

- `/` — hub page
- `/retirement/` — Traditional vs Roth 401(k) (see [SPEC.md](SPEC.md))
- `/savings/` — where to keep cash: HYSA vs Treasuries, money market funds, munis, I bonds after tax
- `/espp/` — employee stock purchase plan: returns and taxes by sale strategy, simulated outcome ranges

## Develop

```bash
npm install
npm run dev      # local site at http://localhost:5173
npm test         # engine unit tests
npm run build    # production build in dist/
```

## Structure

- `src/engine/` — pure calculation engine (no UI). `data/` holds 2026 federal and state tax data; `savings.ts` is the savings tool's engine.
- `index.html`, `retirement/index.html`, `savings/index.html`, `espp/index.html` — one HTML entry per page (Vite multi-page build).
- `src/ui/` — inputs, charts, formatting, URL scenario sharing.
- `netlify.toml` — Netlify builds with `npm run build` and publishes `dist/`.
- `.github/workflows/pages.yml` — every push to `main` runs the tests, builds, and publishes to GitHub Pages (https://cmaccas.github.io/retirement-modeler/).

## Updating tax data each year

1. Federal: `src/engine/data/federal.ts` (IRS Rev. Proc. for brackets/deductions, IRS notice for 401(k) limits).
2. States: `src/engine/data/states.ts` (Tax Foundation annual state income tax table).
3. Bump `BASE_YEAR`, run `npm test`.
