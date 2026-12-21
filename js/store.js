// App state, persistence (localStorage) and the derived knowledge index:
// links, backlinks, tags, tasks and TF-IDF similarity.

import { uid, htmlToText, wordCount, toast } from './util.js';
import { buildIndex, cosine, sharedTerms } from './text.js';
import { seedState } from './seed.js';

const KEY = 'mindspace.v1';
export const STAGES = [
  { id: 'idea', label: 'Idea' },
  { id: 'shaping', label: 'Shaping' },
  { id: 'doing', label: 'Doing' },
  { id: 'done', label: 'Done' },
];
// Categorical slots in fixed order (validated palette); a collection keeps its slot for life.
export const COLLECTION_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const COLLECTION_COLORS_DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

const DEFAULT_SETTINGS = {
  theme: 'system',
  aiKey: '',
  aiModel: 'claude-opus-5-5',
  dictationLang: 'en-US',
  workspaceId: null,
  recallSkip: 0,
  recallDay: '',
};

let state = null;
let rev = 0;
const listeners = new Set();

export function load() {
  try {
    state = JSON.parse(localStorage.getItem(KEY));
  } catch {
    state = null;
  }
  if (!state || state.version !== 1 || !Array.isArray(state.notes)) {
    state = seedState();
    persist();
  }
  state.settings = { ...DEFAULT_SETTINGS, ...state.settings };
  if (!state.workspaces.some((w) => w.id === state.settings.workspaceId)) {
    state.settings.workspaceId = state.workspaces[0].id;
  }
  for (const n of state.notes) {
    n.versions ||= [];
    n.stage ??= null;
  }
  return state;
}

export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    toast('Your browser storage is full. Export your notes, then delete some old versions or notes.');
    console.error(e);
  }
}

export const getState = () => state;
export const settings = () => state.settings;

export function on(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit(evt) {
  rev++;
  persist();
  for (const fn of listeners) fn(evt);
}

/* ---------- settings ---------- */
export function setSetting(key, value) {
  state.settings[key] = value;
  emit({ type: 'settings', key });
}

/* ---------- workspaces & collections ---------- */
export const workspaces = () => state.workspaces;
export const currentWorkspace = () => state.workspaces.find((w) => w.id === state.settings.workspaceId) || state.workspaces[0];
export const collections = (wsId = currentWorkspace().id) => state.collections.filter((c) => c.workspaceId === wsId);
export const getCollection = (id) => state.collections.find((c) => c.id === id);

export function collectionColor(id) {
  const c = getCollection(id);
  if (!c) return 'var(--graphite)';
  const dark = document.documentElement.classList.contains('is-dark');
  return (dark ? COLLECTION_COLORS_DARK : COLLECTION_COLORS)[c.colorSlot % 8];
}

export function createWorkspace(name) {
  const ws = { id: uid(), name };
  state.workspaces.push(ws);
  state.settings.workspaceId = ws.id;
  emit({ type: 'workspace' });
  return ws;
}
export function renameWorkspace(id, name) {
  const ws = state.workspaces.find((w) => w.id === id);
  if (ws) ws.name = name;
  emit({ type: 'workspace' });
}
export function deleteWorkspace(id) {
  if (state.workspaces.length < 2) return false;
  state.notes = state.notes.filter((n) => n.workspaceId !== id);
  state.collections = state.collections.filter((c) => c.workspaceId !== id);
  state.workspaces = state.workspaces.filter((w) => w.id !== id);
  state.settings.workspaceId = state.workspaces[0].id;
  emit({ type: 'workspace' });
  return true;
}
export function switchWorkspace(id) {
  state.settings.workspaceId = id;
  emit({ type: 'workspace' });
}

export function createCollection(name, wsId = currentWorkspace().id) {
  const used = state.collections.length;
  const c = { id: uid(), workspaceId: wsId, name, colorSlot: used % 8 };
  state.collections.push(c);
  emit({ type: 'collection' });
  return c;
}
export function renameCollection(id, name) {
  const c = getCollection(id);
  if (c) c.name = name;
  emit({ type: 'collection' });
}
export function deleteCollection(id) {
  state.collections = state.collections.filter((c) => c.id !== id);
  for (const n of state.notes) if (n.collectionId === id) n.collectionId = null;
  emit({ type: 'collection' });
}

/* ---------- notes ---------- */
export const allNotes = () => state.notes;
export const notesInWorkspace = (wsId = currentWorkspace().id) => state.notes.filter((n) => n.workspaceId === wsId);
export const getNote = (id) => state.notes.find((n) => n.id === id);
export const findNoteByTitle = (title) => {
  const t = title.trim().toLowerCase();
  return notesInWorkspace().find((n) => n.title.trim().toLowerCase() === t) || state.notes.find((n) => n.title.trim().toLowerCase() === t);
};

export function createNote({ title = '', html = '', collectionId = null, stage = null, workspaceId, createdAt } = {}) {
  const now = Date.now();
  const note = {
    id: uid(),
    workspaceId: workspaceId || currentWorkspace().id,
    collectionId,
    title,
    html,
    stage,
    pinned: false,
    reminder: null,
    locked: false,
    cipher: null,
    createdAt: createdAt || now,
    updatedAt: createdAt || now,
    reviewedAt: null,
    versions: [],
  };
  if (html || title) note.versions.push({ at: note.createdAt, title, html, words: wordCount(htmlToText(html)) });
  state.notes.unshift(note);
  emit({ type: 'note:create', id: note.id });
  return note;
}

const VERSION_GAP = 3 * 60 * 1000;
const MAX_VERSIONS = 60;

/** Update a note. Content edits are snapshotted; edits within 3 minutes merge into one version. */
export function updateNote(id, patch, { silent = false, snapshot = true } = {}) {
  const note = getNote(id);
  if (!note) return null;
  const contentChanged = ('html' in patch && patch.html !== note.html) || ('title' in patch && patch.title !== note.title);
  Object.assign(note, patch);
  if (contentChanged) {
    note.updatedAt = Date.now();
    if (snapshot && !note.locked) {
      const last = note.versions[note.versions.length - 1];
      const v = { at: note.updatedAt, title: note.title, html: note.html, words: wordCount(htmlToText(note.html)) };
      if (last && note.updatedAt - last.at < VERSION_GAP && !last.pinned) Object.assign(last, v);
      else note.versions.push(v);
      if (note.versions.length > MAX_VERSIONS) note.versions.splice(0, note.versions.length - MAX_VERSIONS);
    }
  }
  if (silent) {
    rev++;
    persist();
  } else emit({ type: 'note:update', id, contentChanged });
  return note;
}

/** Marks the current state as its own version (used before restores). */
export function sealVersion(id) {
  const note = getNote(id);
  if (!note || note.locked) return;
  note.versions.push({ at: Date.now(), title: note.title, html: note.html, words: wordCount(htmlToText(note.html)), pinned: true });
  persist();
}

let lastDeleted = null;
export function deleteNote(id) {
  const idx = state.notes.findIndex((n) => n.id === id);
  if (idx < 0) return;
  lastDeleted = { note: state.notes[idx], idx };
  state.notes.splice(idx, 1);
  emit({ type: 'note:delete', id });
}
export function undoDelete() {
  if (!lastDeleted) return null;
  state.notes.splice(lastDeleted.idx, 0, lastDeleted.note);
  const n = lastDeleted.note;
  lastDeleted = null;
  emit({ type: 'note:create', id: n.id });
  return n;
}

export function replaceAll(newState) {
  state = newState;
  state.settings = { ...DEFAULT_SETTINGS, ...state.settings };
  if (!state.workspaces.some((w) => w.id === state.settings.workspaceId)) state.settings.workspaceId = state.workspaces[0].id;
  parseCache.clear();
  emit({ type: 'reset' });
}

export function resetToDemo() {
  const keep = { aiKey: state.settings.aiKey, aiModel: state.settings.aiModel, theme: state.settings.theme };
  replaceAll(seedState());
  Object.assign(state.settings, keep);
  persist();
}

/* ---------- derived index ---------- */
const parser = new DOMParser();
const parseCache = new Map();
const TAG_RE = /(?:^|[\s(])#([\p{L}\p{N}_-]{2,40})/gu;

/** Parse one note: plain text, outgoing links, tags, tasks. Cached by updatedAt. */
export function parseNote(note) {
  const key = `${note.updatedAt}:${note.locked}:${note.html.length}`;
  const hit = parseCache.get(note.id);
  if (hit && hit.key === key) return hit.data;
  const data = { text: '', words: 0, links: [], tags: [], tasks: [] };
  if (!note.locked) {
    const doc = parser.parseFromString(`<body>${note.html}</body>`, 'text/html');
    data.links = [...new Set([...doc.querySelectorAll('a.wikilink[data-note-id]')].map((a) => a.dataset.noteId))];
    let i = 0;
    for (const li of doc.querySelectorAll('ul.checklist > li')) {
      const text = li.textContent.trim();
      if (text) data.tasks.push({ index: i, text, done: li.dataset.checked === 'true' });
      i++;
    }
    doc.querySelectorAll('p,div,li,h1,h2,h3,blockquote,pre,br').forEach((el) => el.append('\n'));
    data.text = doc.body.textContent.replace(/\n{3,}/g, '\n\n').trim();
    data.words = wordCount(data.text);
    const tags = new Set();
    for (const m of data.text.matchAll(TAG_RE)) tags.add(m[1].toLowerCase());
    data.tags = [...tags];
  }
  parseCache.set(note.id, { key, data });
  return data;
}

let indexCache = { rev: -1 };
/** Workspace-wide graph: backlinks, tag map, TF-IDF vectors. Rebuilt lazily after changes. */
export function getIndex() {
  if (indexCache.rev === rev) return indexCache;
  const backlinks = new Map();
  const tagMap = new Map();
  const docs = [];
  for (const n of state.notes) {
    const p = parseNote(n);
    for (const target of p.links) {
      if (!backlinks.has(target)) backlinks.set(target, new Set());
      backlinks.get(target).add(n.id);
    }
    for (const t of p.tags) {
      if (!tagMap.has(t)) tagMap.set(t, new Set());
      tagMap.get(t).add(n.id);
    }
    if (!n.locked) docs.push({ id: n.id, title: n.title, text: p.text });
  }
  const tfidf = buildIndex(docs);
  indexCache = { rev, backlinks, tagMap, tfidf };
  return indexCache;
}

export const backlinksOf = (id) => [...(getIndex().backlinks.get(id) || [])].map(getNote).filter(Boolean);

/** Smart connections: similar notes in the same workspace that are not linked yet. */
export function relatedNotes(id, k = 5) {
  const note = getNote(id);
  if (!note) return [];
  const { tfidf, backlinks } = getIndex();
  const v = tfidf.vectors.get(id);
  if (!v) return [];
  const linked = new Set([...parseNote(note).links, ...(backlinks.get(id) || [])]);
  const out = [];
  for (const other of state.notes) {
    if (other.id === id || other.workspaceId !== note.workspaceId || other.locked) continue;
    const ov = tfidf.vectors.get(other.id);
    const score = cosine(v, ov);
    if (score > 0.06) out.push({ note: other, score, linked: linked.has(other.id), why: sharedTerms(v, ov) });
  }
  return out.sort((a, b) => b.score - a.score).filter((r) => !r.linked).slice(0, k);
}

/** All checklist items in a workspace. */
export function allTasks(wsId = currentWorkspace().id) {
  const out = [];
  for (const n of notesInWorkspace(wsId)) {
    for (const t of parseNote(n).tasks) out.push({ ...t, note: n });
  }
  return out;
}

/** Toggle the nth checklist item inside a note's HTML. */
export function toggleTask(noteId, index, done) {
  const note = getNote(noteId);
  if (!note || note.locked) return;
  const doc = parser.parseFromString(`<body>${note.html}</body>`, 'text/html');
  const li = doc.querySelectorAll('ul.checklist > li')[index];
  if (!li) return;
  li.dataset.checked = done ? 'true' : 'false';
  updateNote(noteId, { html: doc.body.innerHTML });
}

/** Append HTML to the end of a note. */
export function appendToNote(noteId, html) {
  const note = getNote(noteId);
  if (!note || note.locked) return;
  updateNote(noteId, { html: `${note.html}${html}` });
}

export const linkChip = (note) =>
  `<a class="wikilink" data-note-id="${note.id}" contenteditable="false">${note.title.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]) || 'Untitled'}</a>`;
