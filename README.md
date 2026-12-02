# Traditional vs Roth 401(k) Modeler

Static React + TypeScript site that compares Traditional and Roth 401(k) contributions,
accounting for where you live now, where you retire, income, and what you do with the
tax savings. See [SPEC.md](SPEC.md) for the model.

## Develop

```bash
npm install
npm run dev      # local site at http://localhost:5173
npm test         # engine unit tests
npm run build    # production build in dist/
```

## Structure

- `src/engine/` — pure calculation engine (no UI). `data/` holds 2026 federal and state tax data.
- `src/ui/` — inputs, charts, formatting, URL scenario sharing.
- `netlify.toml` — Netlify builds with `npm run build` and publishes `dist/`.
- `.github/workflows/pages.yml` — every push to `main` runs the tests, builds, and publishes to GitHub Pages (https://cmaccas.github.io/retirement-modeler/).

## Updating tax data each year

1. Federal: `src/engine/data/federal.ts` (IRS Rev. Proc. for brackets/deductions, IRS notice for 401(k) limits).
2. States: `src/engine/data/states.ts` (Tax Foundation annual state income tax table).
3. Bump `BASE_YEAR`, run `npm test`.
