# Prism Health

Thai and English web app for on-device skin photo analysis, fingertip pulse estimation, [cough sound detection](docs/model-cards/yamnet.md) and [breathing rate estimation](docs/model-cards/resp.md).

These features are experimental. Clinical accuracy has not been established. Cough and breathing measurements do not contribute to disease risk ratings. The combined prediction model is disabled.

## Run
```bash
npm ci
npm run dev            # http://localhost:3000/th/
npm run build          # static site in out/
npm run lint && npm run typecheck && npm test
npx playwright test    # smoke test against out/
npm run icons          # regenerate icons from assets/icon.svg
```

Deploy: upload `out/` to Cloudflare Pages (headers in `public/_headers`). Optional Supabase backend: `supabase/README.md`.

Docs: `docs/plan.md` (scope and decisions), `docs/agents/*.md` (per-area notes), `docs/brief/` (original brief).
