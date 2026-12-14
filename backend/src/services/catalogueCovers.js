import { coverUrl } from '../../../storefront.mjs';

const cache = new Map();
const maxBytes = 160 * 1024;
const maxTotal = 6 * 1024 * 1024;
const cacheEntries = 100;
const missTtl = 10 * 60_000;
let windowEnd = 0;
let remaining = 0;

// This budget is shared by all visitors in this process, including failed lookups.
function reserveLookup() {
  if (Date.now() >= windowEnd) {
    windowEnd = Date.now() + 60_000;
    remaining = 12;
  }
  if (remaining === 0) return false;
  remaining--;
  return true;
}

async function download(url, signal) {
  const response = await fetch(url, { signal, redirect: 'error', headers: { Accept: 'image/jpeg' } });
  if (!response.ok || !response.body || response.headers.get('content-type')?.split(';')[0] !== 'image/jpeg'
      || Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    return null;
  }

  let size = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > maxBytes) return null;
    chunks.push(chunk);
  }
  const image = Buffer.concat(chunks);
  if (image.length < 4 || image.readUInt16BE(0) !== 0xffd8 ||
      image.readUInt16BE(image.length - 2) !== 0xffd9) return null;
  return image;
}

export async function catalogueCovers(books) {
  const covers = new Map();
  const queue = new Set();
  let total = 0;
  function include(url, image) {
    if (!image || total + image.length > maxTotal) return;
    total += image.length;
    covers.set(url, image);
  }
  for (const { isbn } of books) {
    const url = coverUrl(isbn);
    if (!url || covers.has(url)) continue;
    const entry = cache.get(url);
    if (entry && entry.expires > Date.now()) include(url, entry.image);
    else queue.add(url);
  }

  // Never let a slow image provider hold up a complete catalogue.
  const deadline = AbortSignal.timeout(3500);
  const urls = queue.keys();
  async function worker() {
    for (const url of urls) {
      if (deadline.aborted || total >= maxTotal || !reserveLookup()) return;
      const signal = AbortSignal.any([deadline, AbortSignal.timeout(1500)]);
      const image = await download(url, signal).catch(() => null);
      cache.delete(url);
      if (cache.size >= cacheEntries) cache.delete(cache.keys().next().value);
      cache.set(url, { image, expires: Date.now() + (image ? 24 * 60 * 60_000 : missTtl) });
      include(url, image);
    }
  }
  await Promise.all([worker(), worker()]);
  return covers;
}
