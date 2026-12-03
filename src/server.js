#!/usr/bin/env node
'use strict';
// Private text-CAPTCHA solving API. For testing the strength of your OWN CAPTCHA designs
// before you use them on your own sites. Keep API_KEY secret — this is not meant to be public.
const express = require('express');
const multer = require('multer');
const { solveCaptcha, terminate } = require('./solve');
const { generateCaptcha, DEFAULT_CHARSET } = require('./generate');

const PORT = +(process.env.PORT || 8090);
const API_KEY = process.env.API_KEY || '';
const MAX_MB = +(process.env.MAX_MB || 8);

const app = express();
app.use(express.json({ limit: '12mb' }));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_MB * 1024 * 1024 } });

function auth(req, res, next) {
  if (!API_KEY) return next(); // no key configured = open (fine for strictly local/dev use only)
  const got = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.headers['x-api-key'];
  if (got !== API_KEY) return res.status(401).json({ error: 'Missing or wrong API key.' });
  next();
}

function decodeImage(req) {
  if (req.file) return req.file.buffer;
  const b64 = req.body && (req.body.image_base64 || req.body.image);
  if (!b64) return null;
  const cleaned = String(b64).replace(/^data:image\/\w+;base64,/, '');
  try { return Buffer.from(cleaned, 'base64'); } catch { return null; }
}

app.get('/health', (req, res) => res.json({ ok: true }));

app.post('/api/solve', auth, upload.single('image'), async (req, res) => {
  try {
    const buf = decodeImage(req);
    if (!buf || buf.length < 8) return res.status(400).json({ error: 'Provide a file upload field "image" (captcha.png/.jpg) OR JSON {"image_base64": "..."}.' });
    const charset = (req.body && req.body.charset) || req.query.charset || DEFAULT_CHARSET;
    const psm = (req.body && req.body.psm) || req.query.psm || '7';
    const t0 = Date.now();
    const r = await solveCaptcha(buf, { charset, psm, minLen: +(req.query.minLen || req.body?.minLen || 0), maxLen: +(req.query.maxLen || req.body?.maxLen || 12) });
    res.json({ text: r.text, confidence: Math.round(r.confidence || 0), variant: r.variant, ms: Date.now() - t0 });
  } catch (e) { console.error('solve error', e); const badImage = /unsupported image format|Input buffer/i.test(e.message || ''); res.status(badImage ? 400 : 500).json({ error: badImage ? 'That is not a readable image. Make sure it is a valid PNG/JPG, base64-encoded correctly.' : 'Could not process this image.' }); }
});

// Get a fresh sample CAPTCHA (image + its own ground truth) to try your pipeline against,
// or to feed into your own site while you're building your real generator.
app.get('/api/sample', auth, async (req, res) => {
  try {
    const difficulty = ['easy', 'medium', 'hard'].includes(req.query.difficulty) ? req.query.difficulty : 'medium';
    const length = Math.min(Math.max(+(req.query.length || 5), 3), 10);
    const { text, png } = await generateCaptcha({ difficulty, length });
    res.json({ text, image_base64: 'data:image/png;base64,' + png.toString('base64') });
  } catch (e) { res.status(500).json({ error: 'Could not generate a sample.' }); }
});

// Runs N generate+solve rounds and reports real accuracy — use this to check how strong a
// particular style/difficulty actually is against a generic OCR solver like this one.
app.post('/api/self-test', auth, async (req, res) => {
  try {
    const n = Math.min(Math.max(+(req.body.rounds || 20), 1), 100);
    const difficulty = ['easy', 'medium', 'hard'].includes(req.body.difficulty) ? req.body.difficulty : 'medium';
    const length = Math.min(Math.max(+(req.body.length || 5), 3), 10);
    let exact = 0, charOk = 0, totalChars = 0; const samples = [];
    for (let i = 0; i < n; i++) {
      const { text, png } = await generateCaptcha({ difficulty, length });
      const r = await solveCaptcha(png, { charset: DEFAULT_CHARSET, minLen: 3, maxLen: length + 2 });
      const ok = r.text === text; if (ok) exact++;
      let cm = 0; for (let j = 0; j < Math.min(text.length, r.text.length); j++) if (text[j] === r.text[j]) cm++;
      charOk += cm; totalChars += text.length;
      samples.push({ text, guess: r.text, ok });
    }
    res.json({ rounds: n, difficulty, exactMatchRate: +(exact / n * 100).toFixed(1), charAccuracy: +(charOk / totalChars * 100).toFixed(1), samples });
  } catch (e) { console.error('self-test error', e); res.status(500).json({ error: 'Self-test failed.' }); }
});

app.listen(PORT, '0.0.0.0', async () => {
  console.log(`\nCaptcha Solver (private) listening on :${PORT}`);
  console.log(API_KEY ? 'API key required (set).' : '⚠️  No API_KEY set — anyone with the URL can use this. Set API_KEY before exposing it publicly.');
  console.log('Warming up the OCR engine...');
  await solveCaptcha(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')).catch(() => {});
  console.log('Ready.\n');
});
process.on('SIGINT', async () => { await terminate(); process.exit(0); });
