# Private Text-CAPTCHA Solver

For testing the strength of CAPTCHAs **you build yourself** on your own
sites — not for bypassing reCAPTCHA, Cloudflare, or anyone else's
protection (it can't; it's plain OCR, those use completely different,
much harder systems). Keep this repo and deployment **private** and set
an `API_KEY` — once deployed, the URL is on the public internet even
though nobody else knows about it.

## How it works
1. Image in (base64 JSON or file upload) → grayscale + a few contrast/
   threshold variants (`src/solve.js`) → OCR each variant with a local
   Tesseract engine (no internet calls, trained data is bundled in
   `data/tessdata/`) → the most confident result wins.
2. `src/generate.js` makes synthetic noisy-text captchas (not a real
   CAPTCHA library — just a stand-in for testing) so you can measure
   accuracy without needing your real site yet.

## Endpoints
All require `Authorization: Bearer <API_KEY>` (or header `x-api-key`) once
`API_KEY` is set as an environment variable — do set it.

- `POST /api/solve` — `{"image_base64": "data:image/png;base64,..."}` **or**
  multipart file field `image` (captcha.png/.jpg). Optional: `charset`
  (default: `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` — match it to your real
  CAPTCHA's actual character set for best results), `psm`, `minLen`,
  `maxLen`. Returns `{ text, confidence, variant, ms }`.
- `GET /api/sample?difficulty=easy|medium|hard&length=5` — a fresh test
  image + its ground-truth text.
- `POST /api/self-test` — `{"rounds":30,"difficulty":"medium","length":5}`
  — generates N samples, solves each, reports real `exactMatchRate` and
  `charAccuracy`. **Use at least 30-50 rounds** — smaller batches swing a
  lot just from which random characters happen to come up.

## Measured accuracy (this build, sandbox-tested, 50 rounds per difficulty — small batches of 10-15 swing a lot, so this is the more trustworthy number)
| Difficulty | Exact match | Character accuracy |
|---|---|---|
| Easy | ~45% | ~80% |
| Medium | ~28% | ~70% |
| Hard | ~24% | ~58% |

These numbers are *for my synthetic generator* (`src/generate.js`), which
deliberately mixes upper/lowercase-confusable letters and rotates/overlaps
them — it is not a guarantee for *your* real CAPTCHA design, which will
look different (often easier, since most real text CAPTCHAs use less
overlap and a single consistent case). Always run `/api/self-test` (use
30-50+ rounds for a stable number, not 10-15) or point `/api/solve`
straight at screenshots of your real CAPTCHA to get numbers that actually
matter for your design — and if solve accuracy against your own design
comes back high, that is useful signal your CAPTCHA may be too easy for
basic OCR-based bots.

## What this is not
- Not a reCAPTCHA/Cloudflare/hCaptcha bypass — those don't use plain
  distorted text and this tool has no code for them at all.
- Not a trained neural model — classical OCR + image preprocessing. Good
  enough to judge "is my text CAPTCHA too easy for basic bots", not a
  state-of-the-art solver.
- Segmentation-based per-character OCR (`src/segment.js`) is included but
  **not used by default** — in testing it did worse than whole-string OCR
  on rotated/overlapping letters (my generator's default style). It may
  do better on *your* captcha style if letters don't touch; feel free to
  experiment by wiring it into `solve.js` yourself.

## Deploy (Railway, Docker)
1. Push this folder to a **private** GitHub repo.
2. Railway → New Project → Deploy from GitHub repo → pick it → Dockerfile
   is auto-detected.
3. Set environment variable `API_KEY` to something long and random.
4. Railway's free trial gives a small monthly credit, not unlimited free
   hosting like Render's free tier — check your current usage in the
   Railway dashboard; if you outgrow it, the Hobby plan is the next step.
