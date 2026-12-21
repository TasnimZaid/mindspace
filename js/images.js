// Note images live in IndexedDB (localStorage is too small for photos).
// Photos are shrunk to at most 1600px and stored as JPEG.

const DB_NAME = 'mindspace-images';
const STORE = 'images';
let dbp = null;
const urls = new Map();

function db() {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tr = d.transaction(STORE, mode);
    const req = fn(tr.objectStore(STORE));
    tr.oncomplete = () => resolve(req?.result);
    tr.onerror = () => reject(tr.error);
    tr.onabort = () => reject(tr.error);
  });
}

export const putImage = (id, blob) => tx('readwrite', (s) => s.put(blob, id));
export const getImage = (id) => tx('readonly', (s) => s.get(id));
export const imageIds = () => tx('readonly', (s) => s.getAllKeys());

export async function deleteImage(id) {
  if (!id) return;
  const u = urls.get(id);
  if (u) URL.revokeObjectURL(u);
  urls.delete(id);
  await tx('readwrite', (s) => s.delete(id));
}

export async function clearImages() {
  for (const u of urls.values()) URL.revokeObjectURL(u);
  urls.clear();
  await tx('readwrite', (s) => s.clear());
}

/** An object URL for a stored image (cached), or null. */
export async function imageUrl(id) {
  if (urls.has(id)) return urls.get(id);
  const blob = await getImage(id).catch(() => null);
  if (!blob) return null;
  const u = URL.createObjectURL(blob);
  urls.set(id, u);
  return u;
}

/** Shrink and re-encode a picked file. Returns {blob, width, height}. */
export async function compress(file, max = 1600) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const width = Math.max(1, Math.round(bmp.width * k));
  const height = Math.max(1, Math.round(bmp.height * k));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; // transparent PNGs get a white background, not black
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bmp, 0, 0, width, height);
  bmp.close?.();
  const blob = await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/jpeg', 0.84));
  return { blob, width, height };
}

const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

/** For backups: {id: dataURL} for the given image ids. */
export async function exportImages(ids) {
  const out = {};
  for (const id of ids) {
    const b = await getImage(id).catch(() => null);
    if (b) out[id] = await blobToDataUrl(b);
  }
  return out;
}

export async function importImages(map) {
  await clearImages();
  for (const [id, dataUrl] of Object.entries(map || {})) {
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) continue;
    const blob = await (await fetch(dataUrl)).blob();
    await putImage(id, blob);
  }
}
