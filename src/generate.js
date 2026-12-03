'use strict';
// Generates a synthetic "noisy text CAPTCHA" image for self-testing the solver — not meant to
// be a production-grade CAPTCHA generator, just a realistic stand-in (random chars, wavy
// placement, noise lines, speckle) so accuracy can be measured honestly before you point this
// at your own real CAPTCHA images.
const sharp = require('sharp');
const crypto = require('crypto');

const DEFAULT_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // uppercase + digits only, no 0/O/1/I, common real-world choice (avoids case-ambiguous letters like v/V, s/S, w/W, x/X)
function randInt(n) { return crypto.randomInt(n); }
function pick(s) { return s[randInt(s.length)]; }

function genText(length, charset) { let t = ''; for (let i = 0; i < length; i++) t += pick(charset); return t; }

function svgFor(text, { width, height, noiseLines, dotNoise, rotateDeg }) {
  const n = text.length;
  const cellW = width / (n + 1.3);
  const colors = ['#1a1a2e', '#16213e', '#0f3460', '#222', '#2b2b2b'];
  let letters = '';
  for (let i = 0; i < n; i++) {
    const x = cellW * (i + 0.8);
    const y = height / 2 + (randInt(13) - 6);
    const rot = (randInt(rotateDeg * 2 + 1) - rotateDeg);
    const size = Math.round(height * (0.52 + Math.random() * 0.14));
    const color = colors[randInt(colors.length)];
    letters += `<text x="${x}" y="${y}" font-size="${size}" font-family="DejaVu Sans, Arial, sans-serif" font-weight="bold" fill="${color}" transform="rotate(${rot} ${x} ${y})">${text[i]}</text>`;
  }
  let lines = '';
  for (let i = 0; i < noiseLines; i++) {
    const y1 = randInt(height), y2 = randInt(height), x1 = randInt(width), x2 = randInt(width);
    lines += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#888" stroke-width="${1 + Math.random()}" opacity="0.5"/>`;
  }
  let dots = '';
  for (let i = 0; i < dotNoise; i++) dots += `<circle cx="${randInt(width)}" cy="${randInt(height)}" r="${1 + Math.random()}" fill="#999" opacity="0.5"/>`;
  return `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#f2f2f2"/>${lines}${letters}${dots}</svg>`;
}

// difficulty: 'easy' | 'medium' | 'hard'
async function generateCaptcha({ length = 5, charset = DEFAULT_CHARSET, difficulty = 'medium', width = 220, height = 80 } = {}) {
  const text = genText(length, charset);
  const cfg = { easy: { noiseLines: 2, dotNoise: 40, rotateDeg: 6 }, medium: { noiseLines: 4, dotNoise: 90, rotateDeg: 12 }, hard: { noiseLines: 8, dotNoise: 220, rotateDeg: 22 } }[difficulty] || {};
  const svg = svgFor(text, { width, height, ...cfg });
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return { text, png };
}
module.exports = { generateCaptcha, DEFAULT_CHARSET };
