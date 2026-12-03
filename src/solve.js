'use strict';
const path = require('path');
const sharp = require('sharp');
const { createWorker } = require('tesseract.js');

const TESSDATA_DIR = process.env.TESSDATA_DIR || path.join(__dirname, '..', 'data', 'tessdata');
let workerPromise = null;
function getWorker() {
  if (!workerPromise) workerPromise = createWorker('eng', 1, { langPath: TESSDATA_DIR, gzip: false, cachePath: TESSDATA_DIR, logger: () => {} });
  return workerPromise;
}

async function variants(buf) {
  const upscale = (img) => img.resize({ width: 480, kernel: 'lanczos3', withoutEnlargement: false });
  const out = [];
  out.push(['grayscale-upscale', await upscale(sharp(buf).grayscale()).normalise().sharpen().png().toBuffer()]);
  out.push(['threshold-120', await upscale(sharp(buf).grayscale().threshold(120)).png().toBuffer()]);
  out.push(['threshold-150-blur', await upscale(sharp(buf).grayscale().median(1).threshold(150)).png().toBuffer()]);
  out.push(['threshold-100-sharpen', await upscale(sharp(buf).grayscale().threshold(100).sharpen()).png().toBuffer()]);
  return out;
}

function cleanText(raw, charset) {
  const allowed = new Set([...charset]);
  return [...raw].filter((c) => allowed.has(c)).join('');
}

async function solveCaptcha(buf, { charset, psm = '7', minLen = 0, maxLen = 12 } = {}) {
  const worker = await getWorker();
  await worker.setParameters({ tessedit_pageseg_mode: psm, tessedit_char_whitelist: charset || '' });
  const tries = await variants(buf);
  let best = null;
  for (const [name, imgBuf] of tries) {
    const { data } = await worker.recognize(imgBuf);
    const text = cleanText((data.text || '').trim(), charset || 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789');
    if (text.length < minLen || text.length > maxLen) continue;
    const score = (data.confidence || 0) + text.length * 2;
    if (!best || score > best.score) best = { text, confidence: data.confidence, variant: name, score };
  }
  return best || { text: '', confidence: 0, variant: 'none' };
}
async function terminate() { if (workerPromise) { (await workerPromise).terminate(); } }
module.exports = { solveCaptcha, terminate, variants, getWorker };
