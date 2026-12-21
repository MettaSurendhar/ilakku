// Turns an uploaded file into pages of text. Scanned pages are read with
// Tesseract on this computer, which is free and has no daily limit.

import { PDFiumLibrary } from '@hyzyla/pdfium';
import JSZip from 'jszip';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { createWorker } from 'tesseract.js';

export class FileError extends Error {}

let pdfium;
const library = () => (pdfium ??= PDFiumLibrary.init());

const letters = (s) => (s.match(/\p{L}/gu) ?? []).length;

/** True when a PDF's own text is usable: enough of it, and not a legacy font's wrong characters. */
export function goodText(text, lang) {
  const n = letters(text);
  if (n < 40) return false;
  const odd = (text.match(/[\uFFFD\u00A0-\u024F\uE000-\uF8FF]/gu) ?? []).length;
  if (odd / n > 0.15) return false;
  return lang !== 'tam' || /[\u0B80-\u0BFF]/.test(text);
}

/** Joins wrapped lines, keeps paragraphs, and drops repeated spaces. */
export function tidy(text) {
  return text
    .replace(/\r/g, '')
    .replace(/[\u200B\u200C\uFEFF\u0000]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const pageImage = async (page, scale) => {
  const r = await page.render({ scale, render: 'bitmap' });
  return sharp(r.data, { raw: { width: r.width, height: r.height, channels: 4 } }).grayscale().normalise();
};

class OcrPool {
  constructor(lang) {
    this.langs = lang === 'eng' ? ['eng'] : ['eng', 'tam'];
    this.idle = [];
    this.waiting = [];
    this.workers = [];
  }
  async start(size) {
    const cachePath = path.resolve(import.meta.dirname, '../.data/ocr');
    await fs.mkdir(cachePath, { recursive: true });
    this.workers = await Promise.all(Array.from({ length: size }, () => createWorker(this.langs, 1, { cachePath })));
    this.idle = [...this.workers];
  }
  async read(image) {
    const worker = this.idle.pop() ?? (await new Promise((r) => this.waiting.push(r)));
    try {
      return (await worker.recognize(image)).data.text;
    } finally {
      const next = this.waiting.shift();
      if (next) next(worker);
      else this.idle.push(worker);
    }
  }
  stop() {
    return Promise.all(this.workers.map((w) => w.terminate()));
  }
}

const xmlText = (xml) =>
  xml
    .replace(/<\/(?:a|w):p>/g, '\n')
    .replace(/<w:tab\/>|<\/w:tc>/g, '\t')
    .replace(/<(?:a|w):br[^>]*\/>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** Word files have no fixed pages, so they are cut into readable parts at paragraph breaks. */
export function splitParts(text, size = 2200) {
  const parts = [];
  let cur = '';
  for (const p of text.split('\n')) {
    if (cur && cur.length + p.length > size) {
      parts.push(cur);
      cur = '';
    }
    cur += (cur ? '\n' : '') + p;
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}

async function officePages(buffer, ext) {
  const zip = await JSZip.loadAsync(buffer).catch(() => {
    throw new FileError('This file is damaged or password-protected.');
  });
  if (ext === '.docx') {
    const doc = zip.file('word/document.xml');
    if (!doc) throw new FileError('This is not a Word document.');
    return splitParts(tidy(xmlText(await doc.async('string'))));
  }
  const slides = Object.keys(zip.files)
    .map((f) => /^ppt\/slides\/slide(\d+)\.xml$/.exec(f))
    .filter(Boolean)
    .sort((a, b) => a[1] - b[1]);
  if (!slides.length) throw new FileError('This is not a PowerPoint presentation.');
  return Promise.all(slides.map(async (m) => tidy(xmlText(await zip.file(m[0]).async('string')))));
}

export const SUPPORTED = ['.pdf', '.docx', '.pptx', '.txt', '.jpg', '.jpeg', '.png', '.webp'];

/**
 * Opens a file. `unit` is what a page is called; `read(i)` gives a page's text
 * and whether it had to be recognised; `image(i, height)` gives a picture of it.
 */
export async function openFile(file, name, lang) {
  const ext = path.extname(name).toLowerCase();
  if (['.doc', '.ppt'].includes(ext)) throw new FileError(`Old ${ext} files are not supported. Save it as ${ext}x or PDF first.`);
  if (!SUPPORTED.includes(ext)) throw new FileError('This file type is not supported. Use PDF, Word, PowerPoint, text or a photo.');
  const buffer = await fs.readFile(file);
  let pool;
  const ocr = async (image) => {
    // Created on first use, so files with real text never load the recogniser.
    pool ??= (async () => {
      const p = new OcrPool(lang);
      await p.start(3);
      return p;
    })();
    return tidy(await (await pool).read(image));
  };
  const close = async () => {
    if (pool) await (await pool).stop();
  };

  if (['.docx', '.pptx', '.txt'].includes(ext)) {
    const parts = ext === '.txt' ? splitParts(tidy(buffer.toString('utf8'))) : await officePages(buffer, ext);
    if (!parts.some((p) => p.trim())) throw new FileError('No text was found in this file.');
    return { count: parts.length, unit: ext === '.pptx' ? 'slide' : 'part', read: async (i) => ({ text: parts[i], scanned: false }), close };
  }
  if (ext !== '.pdf') {
    const img = sharp(buffer).rotate().grayscale().normalise();
    await img.metadata().catch(() => {
      throw new FileError('This picture could not be opened.');
    });
    return {
      count: 1,
      unit: 'page',
      read: async () => ({ text: await ocr(await img.clone().resize({ width: 2000, withoutEnlargement: true }).png().toBuffer()), scanned: true }),
      image: (_i, height) => img.clone().resize({ height }).toBuffer({ resolveWithObject: true }),
      close,
    };
  }
  let doc;
  try {
    doc = await (await library()).loadDocument(buffer);
  } catch {
    throw new FileError('This PDF could not be opened. It may be damaged or password-protected.');
  }
  return {
    count: doc.getPageCount(),
    unit: 'page',
    read: async (i) => {
      const page = doc.getPage(i);
      const own = tidy(page.getText());
      if (goodText(own, lang)) return { text: own, scanned: false };
      const text = await ocr(await (await pageImage(page, 2.2)).png().toBuffer());
      return { text, scanned: true };
    },
    image: async (i, height) => (await pageImage(doc.getPage(i), 1.6)).resize({ height }).toBuffer({ resolveWithObject: true }),
    close: async () => {
      await close();
      doc.destroy();
    },
  };
}

/** The top and bottom halves of a page, overlapping a little, for small print. */
export async function halves(file, page, height = 2400) {
  const { data, info } = await file.image(page, height);
  const part = Math.round(info.height * 0.54);
  const crop = (top) => sharp(data, { raw: info }).extract({ left: 0, top, width: info.width, height: part }).jpeg({ quality: 80 }).toBuffer();
  return (await Promise.all([crop(0), crop(info.height - part)])).map((b) => `data:image/jpeg;base64,${b.toString('base64')}`);
}

/** Puts up to four pages in one picture, read left to right then down. Groq charges per picture, not per page. */
export async function tilePages(file, pages, height = 1130) {
  const ims = await Promise.all(pages.map((i) => file.image(i, height)));
  const width = Math.max(...ims.map((x) => x.info.width));
  const cols = ims.length > 1 ? 2 : 1;
  const jpeg = await sharp({ create: { width: width * cols, height: height * Math.ceil(ims.length / 2), channels: 3, background: 'white' } })
    .composite(ims.map((x, k) => ({ input: x.data, raw: x.info, left: (k % 2) * width, top: Math.floor(k / 2) * height })))
    .jpeg({ quality: 75 })
    .toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
}
