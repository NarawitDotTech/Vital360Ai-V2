# Frontend agent decisions

- Root layout: no `src/app/layout.tsx`. `src/app/[locale]/layout.tsx` is the root layout (`<html lang={locale}>`), and `/` is a second root layout in the `(root)` route group (`src/app/(root)/{layout,page}.tsx`) because a locale-less page needs its own `<html>`. `/` redirects client-side to `/th/` with visible links. Default `/_not-found` is Next's generic one (a localized global-not-found needs `experimental.globalNotFound`, a config change).
- i18n: typed dictionaries `src/i18n/{th,en}.ts` (`en: Dict = typeof th`), client context in `I18nProvider`; parity test in `src/i18n/i18n.test.ts`.
- Consent: pure `consentGate()` in `src/storage/consent-gate.ts` (version 1.0); `ConsentGate` wraps capture hub, capture pages and results. History and delete pages are not gated (users must always be able to delete).
- Storage: `src/storage/db.ts`, short-lived IndexedDB connections (so `deleteDatabase` never blocks). `deleteAllData()` also removes Cache Storage names starting `vitals360-` and `v360.*` session/local keys. Results travel between pages in sessionStorage (`src/session/`), summaries only; fusion is recomputed on the results page.
- Capture: heuristics in `src/capture/quality.ts` (brightness 40-228, Laplacian variance >= 20, ambient > -35 dBFS = noisy). Thresholds are guesses, tune on real phones. Audio uses ScriptProcessorNode (deprecated but universal, avoids a worklet file/CSP issue). Resp: 15 fps target on a 160 px canvas, chest box `CHEST_BOX` shared by guide and ROI, signal from `frameMotion` as is.
- PWA: `public/sw.js` precaches all page HTML for both locales at install and scans them (and one level of JS) for `/_next/static` assets, so no build step is needed. Registered in production only. Versioned caches `vitals360-shell-v1`, `vitals360-models-v1` (`/models/*` cache-first).
- Icons: `npm run icons` (`scripts/icons.mjs`), padding color equals the icon background `#fdfdfd`. Header logo is inlined from `public/icon.svg` at build (classes prefixed, ids stripped).
- Contrast (measured): #0b6e72 on white 6.0:1, white on #0b6e72 6.0:1, ink 16.6:1, tier text pairs >= 13:1; card borders #6b8186. Light theme only (`color-scheme: light`) for consistent high contrast.
- Dashboard reads `eval/metrics/*.json` at build time (schema in `eval/metrics/README.md`); `sample.json` is invented and flagged `isSample`.
- E2E: `playwright.config.ts` picks the pre-installed Chromium (build 1243 vs the 1248 Playwright 1.64.1 expects) via `PLAYWRIGHT_BROWSERS_PATH` or `CHROMIUM_PATH`. Run `npm run build` first; tests serve `out/` with `scripts/serve-out.mjs`.
- Not done: spoken prompts are manual (button), no usability test with older users, no real-device camera/mic test, Lighthouse not run.

## shadcn/ui restyle (decisions)
- CLI: `npx shadcn@4.23.0 init -t next -b radix -p vega` (the CLI requires a preset; vega = classic look, neutral base, CSS variables, lucide). Added button, card, badge, alert, separator, progress, checkbox, label, accordion, table into `src/components/ui`. Deps pinned exact: radix-ui, class-variance-authority, lucide-react, tw-animate-css, shadcn (for `shadcn/tailwind.css`), clsx, tailwind-merge.
- The CLI wires `cn` (shadcn's own package) in `lib/utils`; it added ~2 KB gz over clsx + tailwind-merge, so `lib/utils.ts` uses those and `cn` was removed.
- Theme in `globals.css`: primary #0b6e72, ring #0f8f94 (teal #23c2c6 darkened to >= 3:1 as a focus ring; #23c2c6 itself fails), `--input` #78898f for control outlines (>= 3:1), radius 0.75rem, base 17px (106.25%). Light only; `.dark` block removed, `@custom-variant dark` kept so inherited `dark:` classes stay inert. Tier colours are `--tier-*` tokens (soft tint + icon + word).
- Edited the generated ui files: every button size is h-12 (>= 48px at 17px root); outline uses `border-input`; destructive is solid; Alert has `success`/`warning` variants and no default `role` (callers set `note`/`status`/`alert`); Card uses a 1px border + shadow-sm; Checkbox is size-7.
- Alerts: demo notice = amber `MockNotice`, urgent guide = red-tinted Alert (all items kept), disclaimer = muted Alert. Details accordion lives in `ResultDetails`, loaded with `next/dynamic` (collapsed by default) to keep results initial JS under 200 KB. `MockNotice` split from `ResultCard` so history does not bundle the accordion.
- Wording: th "เริ่มคัดกรอง", "ประวัติการคัดกรอง" and the other screening nouns/verbs (kept "ตรวจ" for verify/doctor's exam); en "Screening history", "Screen something else", etc. Key parity kept. E2E link name updated to "เริ่มคัดกรอง".
- Removed dead CSS (.btn, .card, .notice, .tier, table.data, details, progress, .stack, .page).
- Gzip of all scripts in each page's HTML (incl. the ~39 KB nomodule polyfill chunk, as in the earlier report): before 174.5-179.3 KB, after 187.3-194.9 KB (results is the max).

## QA pass (polish)
- History: entries now come before the disclaimer/urgent guide (the long red box pushed the list below the fold); after a delete, focus moves to the "deleted" notice (the button vanished with its row).
- Results save uses stable ids per modality, so retrying after a partial failure overwrites instead of duplicating.
- Dashboard tables: scroll container is keyboard focusable (axe scrollable-region-focusable).
- audio.ts: resume a suspended AudioContext (Safari/iOS) so recording cannot hang.
- Open: the unmatched-route 404 page is Next's default (English, unstyled, no link home). Needs `experimental.globalNotFound` in next.config.ts plus src/app/global-not-found.tsx.
- e2e/qa.spec.ts covers the above.

## Fingertip heart-rate check (hr)
- DSP in `src/inference/hr.ts` (pure): mean-red signal -> 2 s settle dropped -> FFT band-pass 0.7-3.5 Hz -> motion gate (1 s windows with p2p > 3x median) -> FFT peak + SNR quality (harmonics count as signal) -> cross-check with peak-interval bpm (must agree within max(5, 8%) else quality capped => uncertain). Finger coverage is per frame (`frameStats`/`isFingerFrame`: red >= 110, red > 1.5x green/blue, red spread <= 35), >= 80% of frames required.
- `hr` has a built-in ModelEntry in engine.ts (public/models is not ours to edit). Version `dsp-1.0.0`, so no demo notice. Fusion skips it.
- Issues: noFinger and motion keep the user on the capture page with a retry message (nothing stored); weak signal becomes an uncertain result whose next step says how to retry.
- HR-specific tier wording lives in `t.hr.tier` via `components/tierText.ts` (red: rest 5 min, re-measure, 1669 for chest pain / fainting / breathlessness).
- Flash: `CameraControls` got `autoTorch`, `hideFlip`, `onAutoTorch`. No torch support => "sit near bright light" notice.
- e2e: separate `chromium-hr` project in playwright.config.ts feeds `e2e/fixtures/hr-72bpm.y4m` (695 KB, regenerate with `make-hr-y4m.mjs`).
- Migration `supabase/migrations/20261128000000_add_hr_modality.sql` (enum check + heart_bpm column).

## Skin spot tracking + doctor report
- IndexedDB v2 adds the `spots` store (upgrade only adds stores, history/consent survive; tested v1 -> v2). A spot embeds its check-ins; thumbnails are JPEG data URLs (<= 256 px) so they are plain strings and wiped by `deleteAllData` (drops the DB).
- Crop thumbnail + stats go from SkinCapture to ResultsView through sessionStorage (`v360.skincrop`); "re-check" target in `v360.recheck` (1 h TTL). Tracking is opt-in (TrackSpotCard).
- Comparison is pure (`src/capture/spot-{stats,compare}.ts`): dark share (pixels > 20 L* below the crop's 75th percentile), mean Lab dE76. Different if dark area grew >= 25% rel and >= 3 pts abs, or dE >= 10, or tier rose to amber/red.
- Spot detail is `/spots/view/?id=` (static export has no dynamic ids). Report `/report/` is built from history + spots, printed with `window.print()`; print CSS in globals.css hides chrome. Unknown modalities render generically (`components/report.ts`).

## Live camera pre-check (skin / breathing / heart rate)
- Pure measurements: `src/capture/precheck.ts` (reuses `IMAGE_LIMITS`/`measureImage`/`luma` from quality.ts and `isFingerFrame` from inference/hr.ts; tests in `precheck.test.ts`). Hook `usePrecheck` (components/capture) samples a tiny canvas every 200 ms, an item turns amber only after 2 bad frames, stops when the stream is gone. `Precheck.tsx` = checklist (icon + word + Thai hint), polite live region for headline changes only.
- Buttons unlock after Ready held 1 s; after 8 s without Ready a "Take anyway" text button appears; the post-capture checks still run. Ready pulses the button (`.precheck-pulse`, off under reduced motion).
- HR `hold` range limit is 60 because the e2e fake video exaggerates the pulse to about +-22; real pulses are a few units.
- Chromium's default fake camera keeps moving, so skin e2e uses "Take anyway"; `e2e/precheck.spec.ts` injects a still textured stream to reach Ready honestly.
