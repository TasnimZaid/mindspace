// Notes, labels and settings, saved to localStorage. Images are in IndexedDB (images.js).
import { t, normalize } from './i18n.js';
import { uid } from './ui.js';
import { seedNotes } from './seed.js';
import { deleteImage, clearImages } from './images.js';

const KEY = 'mindspace.v2';
const OLD_KEY = 'mindspace.v1';
const TRASH_DAYS = 30;

export const COLORS = ['default', 'blue', 'sand', 'green', 'pink', 'lilac', 'coral', 'mint', 'gray'];
const DEFAULT_LABELS = () => [
  { id: 'work', key: 'labelWork', name: null },
  { id: 'home', key: 'labelHome', name: null },
];
const DEFAULT_SETTINGS = { lang: 'ar', theme: 'system', view: 'grid' };

let state = null;
const listeners = new Set();
let storageErrorHandler = null;

export const on = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const onStorageError = (fn) => (storageErrorHandler = fn);

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch (e) {
    storageErrorHandler?.(e);
    return false;
  }
}
function emit(kind = 'notes') {
  persist();
  for (const fn of listeners) fn(kind);
}

/* ---------- load ---------- */
export function load(lang) {
  try {
    state = JSON.parse(localStorage.getItem(KEY));
  } catch {
    state = null;
  }
  if (!state || !Array.isArray(state.notes)) {
    state = { version: 2, notes: [], labels: DEFAULT_LABELS(), settings: { ...DEFAULT_SETTINGS, ...(state?.settings || {}), lang } };
    const migrated = migrateV1();
    state.notes = migrated.length ? migrated : seedNotes(lang, uid);
    persist();
  }
  state.labels ||= DEFAULT_LABELS();
  state.settings = { ...DEFAULT_SETTINGS, ...state.settings };
  for (const n of state.notes) fillDefaults(n);
  purgeTrash();
  return state;
}

/** Bring over notes written in the first version of MindSpace (its demo notes are skipped). */
function migrateV1() {
  let old;
  try {
    old = JSON.parse(localStorage.getItem(OLD_KEY));
  } catch {
    return [];
  }
  if (!old || !Array.isArray(old.notes)) return [];
  const out = [];
  for (const n of old.notes) {
    if (!n || String(n.id).startsWith('n_') || n.locked) continue;
    const doc = new DOMParser().parseFromString(`<body>${n.html || ''}</body>`, 'text/html');
    const items = [...doc.querySelectorAll('ul.checklist > li')]
      .map((li) => ({ id: uid(), text: li.textContent.trim(), done: li.dataset.checked === 'true' }))
      .filter((i) => i.text);
    doc.querySelectorAll('ul.checklist').forEach((u) => u.remove());
    const text = blockText(doc.body).split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
    if (!n.title && !text && !items.length) continue;
    const col = (old.collections || []).find((c) => c.id === n.collectionId);
    out.push({
      id: uid(),
      title: n.title || '',
      text,
      items: items.length ? items : null,
      color: 'default',
      labels: col?.name ? [ensureLabelIn(col.name)] : [],
      pinned: !!n.pinned,
      archived: false,
      trashedAt: null,
      reminder: typeof n.reminder === 'number' ? n.reminder : null,
      reminderFired: typeof n.reminder === 'number' && n.reminder < Date.now(),
      imageId: null,
      createdAt: n.createdAt || Date.now(),
      updatedAt: n.updatedAt || Date.now(),
    });
  }
  return out;
}
function ensureLabelIn(name) {
  const found = state.labels.find((l) => normalize(labelName(l)) === normalize(name));
  if (found) return found.id;
  const l = { id: uid(), name };
  state.labels.push(l);
  return l.id;
}
function blockText(node) {
  let s = '';
  for (const c of node.childNodes) {
    if (c.nodeType === 3) s += c.textContent;
    else if (c.nodeType === 1) {
      const block = /^(P|DIV|H\d|LI|BLOCKQUOTE|PRE|UL|OL)$/.test(c.tagName);
      if (c.tagName === 'BR') s += '\n';
      else if (block) s += `\n${c.tagName === 'LI' ? '• ' : ''}${blockText(c)}\n`;
      else s += blockText(c);
    }
  }
  return s;
}

function purgeTrash() {
  const cutoff = Date.now() - TRASH_DAYS * 86400000;
  const old = state.notes.filter((n) => n.trashedAt && n.trashedAt < cutoff);
  if (!old.length) return;
  for (const n of old) deleteImage(n.imageId).catch(() => {});
  state.notes = state.notes.filter((n) => !old.includes(n));
  persist();
}

/* ---------- settings ---------- */
export const settings = () => state.settings;
export function setSetting(key, value) {
  state.settings[key] = value;
  emit('settings');
}

/* ---------- notes ---------- */
export const notes = () => state.notes;
export const getNote = (id) => state.notes.find((n) => n.id === id);

export const isEmpty = (n) => !n.title.trim() && !n.text.trim() && !(n.items || []).some((i) => i.text.trim()) && !n.imageId && !n.video;
export const isRecipe = (n) => n.kind === 'recipe';

/** Fields added after the first release of this version: kind, video, days. */
const EXTRA = () => ({ kind: 'note', video: null, videoStart: null, videoTitle: '', days: [] });
function fillDefaults(n) {
  for (const [k, v] of Object.entries(EXTRA())) if (n[k] === undefined) n[k] = v;
  if (!Array.isArray(n.days)) n.days = [];
  n.days = [...new Set(n.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))];
  if (n.kind !== 'recipe') n.kind = 'note';
  return n;
}

export function createNote(data = {}) {
  const now = Date.now();
  const n = {
    id: uid(),
    title: '',
    text: '',
    items: null,
    color: 'default',
    labels: [],
    pinned: false,
    archived: false,
    trashedAt: null,
    reminder: null,
    reminderFired: false,
    imageId: null,
    ...EXTRA(),
    createdAt: now,
    updatedAt: now,
    ...data,
  };
  fillDefaults(n);
  state.notes.push(n);
  emit();
  return n;
}

export function updateNote(id, patch, { touch = true } = {}) {
  const n = getNote(id);
  if (!n) return null;
  Object.assign(n, patch);
  if ('reminder' in patch) n.reminderFired = false;
  if (touch) n.updatedAt = Date.now();
  emit();
  return n;
}

export function toggleItem(noteId, itemId) {
  const n = getNote(noteId);
  const it = n?.items?.find((i) => i.id === itemId);
  if (!it) return;
  it.done = !it.done;
  n.updatedAt = Date.now();
  emit();
}

export const trashNote = (id) => updateNote(id, { trashedAt: Date.now(), pinned: false }, { touch: false });
export const restoreNote = (id) => updateNote(id, { trashedAt: null }, { touch: false });

export function deleteForever(id) {
  const n = getNote(id);
  if (!n) return;
  deleteImage(n.imageId).catch(() => {});
  state.notes = state.notes.filter((x) => x.id !== id);
  emit();
}

export function emptyTrash() {
  for (const n of state.notes.filter((x) => x.trashedAt)) deleteImage(n.imageId).catch(() => {});
  state.notes = state.notes.filter((n) => !n.trashedAt);
  emit();
}

export function markReminderFired(id) {
  const n = getNote(id);
  if (!n) return;
  n.reminderFired = true;
  emit();
}

/* ---------- labels ---------- */
export const labels = () => state.labels;
export const getLabel = (id) => state.labels.find((l) => l.id === id);
export const labelName = (l) => (l ? l.name || t(l.key) : '');

export function findLabelByName(name) {
  const k = normalize(name.trim());
  return state.labels.find((l) => normalize(labelName(l)) === k) || null;
}
export function createLabel(name) {
  const clean = name.trim().slice(0, 40);
  if (!clean) return null;
  const existing = findLabelByName(clean);
  if (existing) return existing;
  const l = { id: uid(), name: clean };
  state.labels.push(l);
  emit('labels');
  return l;
}
export function renameLabel(id, name) {
  const l = getLabel(id);
  const clean = name.trim().slice(0, 40);
  if (!l || !clean) return false;
  const other = findLabelByName(clean);
  if (other && other.id !== id) return false;
  l.name = clean;
  emit('labels');
  return true;
}
export function deleteLabel(id) {
  state.labels = state.labels.filter((l) => l.id !== id);
  for (const n of state.notes) n.labels = n.labels.filter((x) => x !== id);
  emit('labels');
}

/* ---------- backup ---------- */
export const snapshot = () => JSON.parse(JSON.stringify(state));

export function replaceAll(data) {
  const keepSettings = state.settings;
  const base = { text: '', items: null, color: 'default', labels: [], pinned: false, archived: false, trashedAt: null, reminder: null, reminderFired: false, imageId: null, createdAt: Date.now(), updatedAt: Date.now() };
  state = {
    version: 2,
    notes: data.notes.map((n) => fillDefaults({ ...base, ...n, color: COLORS.includes(n.color) ? n.color : 'default' })),
    labels: Array.isArray(data.labels) ? data.labels : DEFAULT_LABELS(),
    settings: { ...keepSettings },
  };
  emit('all');
}

export async function deleteEverything() {
  await clearImages().catch(() => {});
  state = { version: 2, notes: [], labels: DEFAULT_LABELS(), settings: { ...state.settings } };
  emit('all');
}

/** Loose validation of a backup file's note list. */
export function validNotes(list) {
  return Array.isArray(list) && list.every((n) => n && typeof n.id === 'string' && typeof n.title === 'string');
}
