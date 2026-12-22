# Bio-Genetic Terminal — Cloudflare Pages Deployment Guide

## 1. Local Verification & Smoke Test
```bash
python3 verify_release.py
npx wrangler pages dev .
```
Open `http://127.0.0.1:8788` on desktop and mobile emulators and verify:
- Cold boot loads `src/data/MANIFEST.json` and all 9 JSON datasets (zero console errors).
- `FIT: PIC` (Allometry), `RAREF: q=15` / `q=40` (Chrono-Archive), Pathfinder `CLADOGRAM` / `CHRONOGRAM (Ma)`, and Paleo-Globe GPlates coastlines render cleanly.
- `CSV ↓`, `README ↓`, `NWK ↓`, `SVG ↓`, and `DATA & LICENCES -> COPY LAB CITATION & MANIFEST SNAPSHOT` work.

## 2. Configure Your Domain
Replace `https://YOUR-DOMAIN.example` in:
- `robots.txt`
- `sitemap.xml`
- `wrangler.toml` (only needed if deploying the standalone `worker/index.js` instead of Pages Functions)

## 3. Deploy to Cloudflare Pages (Recommended — Zero CORS Setup)
```bash
npx wrangler pages deploy . --project-name bio-genetic-terminal
```
Cloudflare Pages automatically serves:
- `index.html`, `src/styles.css`, `src/config.js`, `src/app.js`, and `src/data/*.json`
- `_headers` (strict CSP without `script-src 'unsafe-inline'` + caching)
- `functions/api/xenocanto.js` and `functions/api/health.js` (same-origin API routes)

**Optional Xeno-canto v3 key:** In Cloudflare Pages -> *Settings* -> *Environment Variables*, add secret `XENO_CANTO_KEY`. Without it, `/api/xenocanto` returns `{ "recordings": [], "disabled": true }` and Bio-Acoustics falls back to Wikimedia Commons and iNaturalist.

## 4. Custom Domain, Analytics & Monetisation Checklist
- Bind your custom domain in Cloudflare Pages (automatic HTTPS).
- Before enabling display ads or third-party analytics in the UK/EU, add a CMP consent banner and publish a Privacy Policy alongside `LICENCES_AND_PRIVACY.md`.
- Keep Non-Commercial (`CC BY-NC`) third-party media out of any paid institutional or commercial embed tiers.
