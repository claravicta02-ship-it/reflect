// Reads text from screenshots inside the browser (Tesseract, running on the iPad).
// The images never leave the device.

import { groupIntoLines } from './parser.js';

const base = new URL('../vendor/tesseract/', import.meta.url).href;
let workerPromise = null;
let progressListener = null;

function getWorker() {
  if (!workerPromise) {
    workerPromise = Tesseract.createWorker(['eng', 'ind'], 1, {
      workerPath: base + 'worker.min.js',
      corePath: base + 'core',
      langPath: base + 'lang',
      workerBlobURL: false,
      logger: (m) => progressListener && progressListener(m),
    })
      .then(async (worker) => {
        await worker.setParameters({
          tessedit_pageseg_mode: '11', // sparse text: app screens are scattered labels, not paragraphs
          preserve_interword_spaces: '1',
        });
        return worker;
      })
      .catch((err) => {
        workerPromise = null;
        throw err;
      });
  }
  return workerPromise;
}

/** Scale up and turn the screenshot into dark text on a white background. */
async function prepare(file) {
  const bitmap = await createImageBitmap(file);
  const targetWidth = Math.min(2400, Math.max(1600, bitmap.width));
  // Safari limits canvases to about 16 million pixels.
  const scale = Math.min(targetWidth / bitmap.width, Math.sqrt(15e6 / (bitmap.width * bitmap.height)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();

  // Make every kind of text dark on white: measure how far each pixel is from the
  // background colour. Works for dark mode and for coloured amounts (green "+Rp").
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const lum = new Float32Array(d.length / 4);
  const hist = new Uint32Array(256);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    lum[p] = y;
    hist[y | 0]++;
  }
  let half = lum.length / 2;
  let bg = 0;
  for (let v = 0; v < 256; v++) {
    half -= hist[v];
    if (half <= 0) { bg = v; break; }
  }
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const v = Math.max(0, Math.min(255, 255 - Math.abs(lum[p] - bg) * 3));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function wordsFromTSV(tsv) {
  const words = [];
  for (const line of tsv.split('\n')) {
    const c = line.split('\t');
    if (c.length < 12 || c[0] !== '5') continue;
    const text = c.slice(11).join(' ').trim();
    if (!text || Number(c[10]) < 0) continue;
    const left = Number(c[6]);
    const top = Number(c[7]);
    words.push({ text, x0: left, y0: top, x1: left + Number(c[8]), y1: top + Number(c[9]) });
  }
  return words;
}

/** Returns the screenshot's text as visual lines (top to bottom). */
export async function readLines(file, onProgress) {
  progressListener = onProgress;
  try {
    const worker = await getWorker();
    const canvas = await prepare(file);
    const { data } = await worker.recognize(canvas, {}, { tsv: true, text: true });
    const words = wordsFromTSV(data.tsv || '');
    if (!words.length && data.text) return data.text.split('\n');
    return groupIntoLines(words);
  } finally {
    progressListener = null;
  }
}
