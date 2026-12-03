'use strict';
const sharp = require('sharp');

// Projection-profile character segmentation: binarize, find columns with ink, group
// consecutive "has-ink" columns (separated by background gaps) into character blobs.
async function segmentChars(buf, { threshold = 140, minGap = 2, minWidth = 4 } = {}) {
  const img = sharp(buf).grayscale().threshold(threshold);
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const inkCol = new Array(width).fill(false);
  for (let x = 0; x < width; x++) {
    let ink = 0;
    for (let y = 0; y < height; y++) if (data[y * width + x] < 128) ink++;
    inkCol[x] = ink > 0;
  }
  const blobs = []; let start = -1, gap = 0;
  for (let x = 0; x < width; x++) {
    if (inkCol[x]) { if (start === -1) start = x; gap = 0; }
    else if (start !== -1) { gap++; if (gap >= minGap) { blobs.push([start, x - gap]); start = -1; gap = 0; } }
  }
  if (start !== -1) blobs.push([start, width - 1]);
  return { blobs: blobs.filter(([a, b]) => b - a + 1 >= minWidth), width, height };
}

async function cropBlobs(buf, blobs, pad = 3) {
  const meta = await sharp(buf).metadata();
  const out = [];
  for (const [x0, x1] of blobs) {
    const left = Math.max(0, x0 - pad), right = Math.min(meta.width, x1 + pad);
    out.push(await sharp(buf).extract({ left, top: 0, width: right - left, height: meta.height }).resize({ height: 120 }).toBuffer());
  }
  return out;
}
module.exports = { segmentChars, cropBlobs };
