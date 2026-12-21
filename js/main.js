// App shell: sidebar, routing, theme, settings, keyboard shortcuts and reminders.

import { $, h, icon, relTime, debounce, toast, modal, confirmDialog, popMenu, download, modKey, DAY } from './util.js';
import {
  load, on, settings, setSetting, workspaces, currentWorkspace, switchWorkspace, createWorkspace, renameWorkspace, deleteWorkspace,
  collections, createCollection, renameCollection, deleteCollection, collectionColor, notesInWorkspace, createNote, getNote,
  getState, replaceAll, resetToDemo, allTasks, parseNote,
} from './store.js';
import { go, openNote, currentRoute } from './nav.js';
import { renderNote } from './editor.js';
import { renderToday, renderFlow, renderTasks, renderTimeline, renderGraph } from './views.js';
import { openPalette } from './search.js';
import { MODELS, testKey } from './ai.js';
import { forgetAll } from './vault.js';

load();

const app = $('#app');
const sidebar = $('#sidebar');
const main = $('#main');
let cleanup = () => {};
let selectedCollection = sessionStorage.getItem('ms.col') || 'all';

/* ---------------- theme ---------------- */
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const t = settings().theme;
  const dark = t === 'dark' || (t === 'system' && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.classList.toggle('is-dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1b1f29' : '#eceef2');
  window.dispatchEvent(new Event('ms:theme'));
}
darkQuery.addEventListener('change', () => settings().theme === 'system' && applyTheme());
applyTheme();

/* ---------------- palette ---------------- */
const commands = () => [
  { label: 'New note', icon: 'plus', hint: 'Alt N', run: newNote },
  { label: 'Go to Today', icon: 'today', run: () => go('/today') },
  { label: 'Open graph', icon: 'graph', run: () => go('/graph') },
  { label: 'Open flow board', icon: 'flow', run: () => go('/flow') },
  { label: 'Open tasks', icon: 'tasks', run: () => go('/tasks') },
  { label: 'Open timeline', icon: 'timeline', run: () => go('/timeline') },
  { label: 'Settings', icon: 'settings', run: openSettings },
];
const palette = (initial = '') => openPalette({ commands: commands(), onOpenNote: (id, q) => openNote(id, q), initial });
window.addEventListener('ms:palette', (e) => palette(e.detail || ''));

function newNote() {
  const col = selectedCollection !== 'all' && collections().some((c) => c.id === selectedCollection) ? selectedCollection : null;
  const n = createNote({ title: '', html: '', collectionId: col });
  openNote(n.id);
}

/* ---------------- routing ---------------- */
function route() {
  cleanup();
  cleanup = () => {};
  app.classList.remove('nav-open');
  const { view, id } = currentRoute();
  document.body.dataset.view = view;
  if (view === 'note' && id) {
    const n = getNote(id);
    if (n && n.workspaceId !== currentWorkspace().id) switchWorkspace(n.workspaceId);
    cleanup = renderNote(main, id, { onPalette: palette });
    if (n) {
      settings().lastNoteId = id;
      document.title = `${n.title || 'Untitled'} | MindSpace`;
    }
  } else if (view === 'graph') {
    cleanup = renderGraph(main, { currentNoteId: settings().lastNoteId });
    document.title = 'Graph | MindSpace';
  } else if (view === 'flow') {
    cleanup = renderFlow(main);
    document.title = 'Flow | MindSpace';
  } else if (view === 'tasks') {
    cleanup = renderTasks(main);
    document.title = 'Tasks | MindSpace';
  } else if (view === 'timeline') {
    cleanup = renderTimeline(main);
    document.title = 'Timeline | MindSpace';
  } else {
    cleanup = renderToday(main, { onPalette: palette });
    document.title = 'MindSpace';
  }
  renderSidebar();
  if (view !== 'note') main.focus({ preventScroll: true });
}
window.addEventListener('hashchange', route);

/* ---------------- sidebar ---------------- */
function navItem(path, label, ic, count) {
  const active = currentRoute().view === path.slice(1);
  return h('a', { class: `sb-nav-item${active ? ' active' : ''}`, href: `#${path}`, 'aria-current': active ? 'page' : null },
    icon(ic, 18), h('span', {}, label), count ? h('span', { class: 'count' }, String(count)) : null);
}

function promptDialog({ title, label, value = '', confirm = 'Save' }) {
  return new Promise((resolve) => {
    let result = null;
    const input = h('input', { class: 'field', value, dir: 'auto' });
    const submit = () => {
      if (!input.value.trim()) return;
      result = input.value.trim();
      close();
    };
    input.addEventListener('keydown', (e) => e.key === 'Enter' && submit());
    const { close } = modal({
      title,
      body: h('label', { class: 'field-label' }, label, input),
      actions: [h('button', { class: 'btn', onClick: () => close() }, 'Cancel'), h('button', { class: 'btn primary', onClick: submit }, confirm)],
      onClose: () => resolve(result),
    });
    setTimeout(() => input.select(), 30);
  });
}

function workspaceMenu(anchor) {
  const ws = currentWorkspace();
  popMenu(anchor, [
    { label: 'New workspace…', icon: 'plus', onClick: async () => {
      const name = await promptDialog({ title: 'New workspace', label: 'Name', confirm: 'Create workspace' });
      if (name) {
        createWorkspace(name);
        selectedCollection = 'all';
        go('/today');
        route();
      }
    } },
    { label: 'Rename workspace…', icon: 'note', onClick: async () => {
      const name = await promptDialog({ title: 'Rename workspace', label: 'Name', value: ws.name });
      if (name) renameWorkspace(ws.id, name);
    } },
    workspaces().length > 1 ? 'sep' : null,
    workspaces().length > 1 ? { label: 'Delete workspace…', icon: 'trash', danger: true, onClick: async () => {
      const count = notesInWorkspace(ws.id).length;
      const ok = await confirmDialog({ title: `Delete “${ws.name}”?`, message: `This deletes the workspace, its collections and ${count} ${count === 1 ? 'note' : 'notes'}. Export a backup first if you might need them.`, confirm: 'Delete workspace', danger: true });
      if (ok) {
        deleteWorkspace(ws.id);
        go('/today');
        route();
      }
    } } : null,
  ].filter(Boolean));
}

function collectionMenu(anchor, c) {
  popMenu(anchor, [
    { label: 'Rename…', icon: 'note', onClick: async () => {
      const name = await promptDialog({ title: 'Rename collection', label: 'Name', value: c.name });
      if (name) renameCollection(c.id, name);
    } },
    { label: 'Delete collection', icon: 'trash', danger: true, onClick: async () => {
      const ok = await confirmDialog({ title: `Delete “${c.name}”?`, message: 'Its notes are kept and moved out of the collection.', confirm: 'Delete collection', danger: true });
      if (ok) {
        deleteCollection(c.id);
        if (selectedCollection === c.id) selectedCollection = 'all';
      }
    } },
  ]);
}

function renderSidebar() {
  const ws = currentWorkspace();
  const notes = notesInWorkspace();
  const cols = collections();
  if (selectedCollection !== 'all' && selectedCollection !== 'none' && !cols.some((c) => c.id === selectedCollection)) selectedCollection = 'all';
  const openTasks = allTasks().filter((t) => !t.done).length;
  const { view, id } = currentRoute();

  const wsSelect = h('select', { class: 'ws-select', 'aria-label': 'Workspace' }, workspaces().map((w) => h('option', { value: w.id, selected: w.id === ws.id }, w.name)));
  wsSelect.addEventListener('change', () => {
    switchWorkspace(wsSelect.value);
    selectedCollection = 'all';
    if (currentRoute().view === 'note') go('/today');
    else route();
  });

  const colBtn = (key, label, count, color, c) =>
    h('div', { class: `sb-col${selectedCollection === key ? ' active' : ''}` },
      h('button', { class: 'sb-col-btn', 'aria-pressed': String(selectedCollection === key), onClick: () => {
        selectedCollection = key;
        sessionStorage.setItem('ms.col', key);
        renderSidebar();
      } },
      color ? h('span', { class: 'dot', style: { background: color } }) : icon('note', 15),
      h('span', { class: 'sb-col-name', dir: 'auto' }, label),
      h('span', { class: 'count' }, String(count))),
      c ? h('button', { class: 'icon-btn tiny sb-col-more', 'aria-label': `${c.name} options`, onClick: (e) => collectionMenu(e.currentTarget, c) }, icon('more', 15)) : null);

  const shown = notes
    .filter((n) => selectedCollection === 'all' || (selectedCollection === 'none' ? !n.collectionId : n.collectionId === selectedCollection))
    .sort((a, b) => (b.pinned - a.pinned) || b.updatedAt - a.updatedAt);
  const noneCount = notes.filter((n) => !n.collectionId).length;

  sidebar.replaceChildren(
    h('div', { class: 'sb-top' },
      h('a', { class: 'brand', href: '#/today', 'aria-label': 'MindSpace, go to Today' },
        h('span', { class: 'brand-mark', html: '<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><rect width="32" height="32" rx="8" fill="currentColor"/><path d="M9 21.5 15.5 10l7.5 9" fill="none" stroke="var(--paper)" stroke-width="2" stroke-linecap="round"/><circle cx="9" cy="21.5" r="3" fill="var(--hl-solid)"/><circle cx="15.5" cy="10" r="3" fill="var(--paper)"/><circle cx="23" cy="19" r="3" fill="var(--paper)"/></svg>' }),
        h('span', { class: 'brand-name' }, 'MindSpace')),
      h('button', { class: 'icon-btn only-mobile', 'aria-label': 'Close menu', onClick: () => app.classList.remove('nav-open') }, icon('x'))),
    h('button', { class: 'sb-search', onClick: () => palette() }, icon('search', 17), h('span', {}, 'Search or ask'), h('kbd', {}, `${modKey} K`)),
    h('button', { class: 'sb-new', onClick: newNote }, icon('plus', 17), h('span', {}, 'New note'), h('kbd', {}, 'Alt N')),
    h('nav', { class: 'sb-nav', 'aria-label': 'Views' },
      navItem('/today', 'Today', 'today'),
      navItem('/graph', 'Graph', 'graph'),
      navItem('/flow', 'Flow', 'flow'),
      navItem('/tasks', 'Tasks', 'tasks', openTasks),
      navItem('/timeline', 'Timeline', 'timeline')),
    h('div', { class: 'sb-ws' },
      wsSelect,
      h('button', { class: 'icon-btn', 'aria-label': 'Workspace options', onClick: (e) => workspaceMenu(e.currentTarget) }, icon('more', 16))),
    h('div', { class: 'sb-section' },
      h('div', { class: 'sb-section-head' },
        h('h2', {}, 'Collections'),
        h('button', { class: 'icon-btn tiny', 'aria-label': 'New collection', title: 'New collection', onClick: async () => {
          const name = await promptDialog({ title: 'New collection', label: 'Name', confirm: 'Create collection' });
          if (name) {
            const c = createCollection(name);
            selectedCollection = c.id;
            renderSidebar();
          }
        } }, icon('plus', 15))),
      colBtn('all', 'All notes', notes.length),
      cols.map((c) => colBtn(c.id, c.name, notes.filter((n) => n.collectionId === c.id).length, collectionColor(c.id), c)),
      noneCount ? colBtn('none', 'Not in a collection', noneCount) : null),
    h('div', { class: 'sb-notes', role: 'list', 'aria-label': 'Notes' },
      shown.length
        ? shown.map((n) => {
            const active = view === 'note' && id === n.id;
            return h('a', { class: `sb-note${active ? ' active' : ''}`, href: `#/note/${n.id}`, role: 'listitem', 'aria-current': active ? 'page' : null },
              h('span', { class: 'sb-note-title', dir: 'auto' }, n.pinned ? icon('pin', 13) : null, n.locked ? icon('lock', 13) : null, n.title || 'Untitled'),
              h('span', { class: 'sb-note-meta' }, relTime(n.updatedAt)));
          })
        : h('p', { class: 'sb-empty' }, 'No notes here yet.')),
    h('div', { class: 'sb-foot' },
      h('button', { class: 'sb-foot-btn', onClick: openSettings }, icon('settings', 17), h('span', {}, 'Settings')),
      h('button', {
        class: 'icon-btn', 'aria-label': 'Switch light or dark theme', title: 'Light or dark',
        onClick: () => {
          const dark = document.documentElement.dataset.theme === 'dark';
          setSetting('theme', dark ? 'light' : 'dark');
          applyTheme();
          if (currentRoute().view !== 'note') route();
          else renderSidebar();
        },
      }, icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon', 17))),
  );
  sidebar.querySelector('.sb-note.active')?.scrollIntoView({ block: 'nearest' });
}

/* ---------------- settings ---------------- */
function openSettings() {
  const s = settings();
  const seg = (name, value, options, onChange) =>
    h('div', { class: 'seg', role: 'radiogroup', 'aria-label': name },
      options.map(([v, label]) => h('button', {
        role: 'radio', 'aria-checked': String(v === value), type: 'button',
        onClick: (e) => {
          e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', 'false'));
          e.currentTarget.setAttribute('aria-checked', 'true');
          onChange(v);
        },
      }, label)));

  const key = h('input', { class: 'field', type: 'password', value: s.aiKey, placeholder: 'sk-ant-…', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Claude API key' });
  const showKey = h('button', { class: 'btn small', type: 'button', onClick: () => {
    key.type = key.type === 'password' ? 'text' : 'password';
    showKey.textContent = key.type === 'password' ? 'Show' : 'Hide';
  } }, 'Show');
  const model = h('select', { class: 'field' }, MODELS.map((m) => h('option', { value: m.id, selected: m.id === s.aiModel }, m.label)));
  const keyStatus = h('p', { class: 'small', 'aria-live': 'polite' });
  const lang = h('select', { class: 'field' },
    [['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['ar-JO', 'Arabic (Jordan)'], ['ar-SA', 'Arabic (Saudi Arabia)'], ['ar-EG', 'Arabic (Egypt)'], ['fr-FR', 'French'], ['es-ES', 'Spanish'], ['de-DE', 'German']]
      .map(([v, l]) => h('option', { value: v, selected: v === s.dictationLang }, l)));

  const saveAi = () => {
    setSetting('aiKey', key.value.trim());
    setSetting('aiModel', model.value);
  };
  key.addEventListener('change', saveAi);
  model.addEventListener('change', saveAi);
  lang.addEventListener('change', () => setSetting('dictationLang', lang.value));

  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data?.version !== 1 || !Array.isArray(data.notes) || !Array.isArray(data.workspaces) || !data.workspaces.length) throw new Error('Not a MindSpace backup');
      const ok = await confirmDialog({ title: 'Replace your notes with this backup?', message: `The backup has ${data.notes.length} notes in ${data.workspaces.length} ${data.workspaces.length === 1 ? 'workspace' : 'workspaces'}. Your current notes will be replaced.`, confirm: 'Replace notes', danger: true });
      if (!ok) return;
      data.settings = { ...data.settings, aiKey: settings().aiKey };
      forgetAll();
      replaceAll(data);
      close();
      go('/today');
      route();
      toast(`Imported ${data.notes.length} notes`);
    } catch (e) {
      toast(`That file couldn’t be imported: ${e.message}`);
    }
  });

  const { close } = modal({
    title: 'Settings',
    wide: true,
    body: h('div', { class: 'settings' },
      h('section', {},
        h('h3', {}, 'Appearance'),
        seg('Theme', s.theme, [['system', 'Match system'], ['light', 'Light'], ['dark', 'Dark']], (v) => {
          setSetting('theme', v);
          applyTheme();
          renderSidebar();
        })),
      h('section', {},
        h('h3', {}, 'Claude assistant'),
        h('p', { class: 'muted small' }, 'Optional. Without a key, the assistant runs offline in your browser. With your own Claude API key it writes summaries, expands ideas and answers questions across your notes.'),
        h('label', { class: 'field-label' }, 'API key', h('div', { class: 'row' }, key, showKey)),
        h('label', { class: 'field-label' }, 'Model', model),
        h('div', { class: 'row' },
          h('button', { class: 'btn', type: 'button', onClick: async () => {
            saveAi();
            if (!key.value.trim()) {
              keyStatus.textContent = 'Paste a key first.';
              return;
            }
            keyStatus.textContent = 'Checking…';
            const r = await testKey();
            keyStatus.textContent = r.ok ? 'Connected. The assistant will use Claude.' : r.error;
            keyStatus.className = `small ${r.ok ? 'ok' : 'error'}`;
          } }, 'Test key'),
          h('a', { class: 'btn ghost', href: 'https://console.anthropic.com/settings/keys', target: '_blank', rel: 'noopener noreferrer' }, 'Get a key')),
        keyStatus,
        h('p', { class: 'muted small' }, 'The key is saved only in this browser and sent only to api.anthropic.com. Anyone using this browser profile can read it. Create a key in a separate workspace with a spending limit, and remove it here when you’re done.')),
      h('section', {},
        h('h3', {}, 'Dictation'),
        h('label', { class: 'field-label' }, 'Language for voice notes', lang)),
      h('section', {},
        h('h3', {}, 'Your data'),
        h('p', { class: 'muted small' }, 'Notes live in this browser’s storage, not on a server. Export a backup now and then, and before clearing your browser data.'),
        h('div', { class: 'row wrap' },
          h('button', { class: 'btn', onClick: () => {
            const data = JSON.parse(JSON.stringify(getState()));
            data.settings.aiKey = '';
            download(`mindspace-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2));
          } }, icon('download', 16), 'Export backup'),
          h('button', { class: 'btn', onClick: () => fileInput.click() }, 'Import backup'),
          fileInput),
        h('div', { class: 'row wrap danger-zone' },
          h('button', { class: 'btn', onClick: async () => {
            const ok = await confirmDialog({ title: 'Restore the demo notes?', message: 'This replaces all your notes with the starter guide and examples.', confirm: 'Restore demo', danger: true });
            if (ok) {
              forgetAll();
              resetToDemo();
              close();
              go('/today');
              route();
            }
          } }, 'Restore demo notes'),
          h('button', { class: 'btn danger', onClick: async () => {
            const ok = await confirmDialog({ title: 'Start with an empty space?', message: 'This deletes every note, collection and workspace in this browser. It can’t be undone unless you exported a backup.', confirm: 'Delete everything', danger: true });
            if (ok) {
              forgetAll();
              replaceAll({ version: 1, workspaces: [{ id: 'ws_main', name: 'My mind' }], collections: [], notes: [], settings: { ...settings() } });
              createCollection('Ideas');
              close();
              go('/today');
              route();
            }
          } }, 'Delete everything'))),
      h('section', {},
        h('h3', {}, 'Keyboard'),
        h('dl', { class: 'keys' },
          h('dt', {}, h('kbd', {}, `${modKey} K`)), h('dd', {}, 'Search or ask'),
          h('dt', {}, h('kbd', {}, 'Alt N')), h('dd', {}, 'New note'),
          h('dt', {}, h('kbd', {}, `${modKey} Shift F`)), h('dd', {}, 'Focus mode'),
          h('dt', {}, h('kbd', {}, '[[')), h('dd', {}, 'Link a note'),
          h('dt', {}, h('kbd', {}, '[] ')), h('dd', {}, 'Start a task'),
          h('dt', {}, h('kbd', {}, '# ')), h('dd', {}, 'Heading')))),
    onClose: () => renderSidebar(),
  });
}

/* ---------------- keyboard ---------------- */
document.addEventListener('keydown', (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    palette();
  } else if (e.altKey && e.code === 'KeyN') {
    e.preventDefault();
    newNote();
  } else if (!typing && e.key === '/' && !document.querySelector('dialog[open]')) {
    e.preventDefault();
    palette();
  } else if (e.key === 'Escape' && app.classList.contains('nav-open')) {
    app.classList.remove('nav-open');
  }
});
app.addEventListener('click', (e) => {
  if (app.classList.contains('nav-open') && !sidebar.contains(e.target) && !e.target.closest('.only-mobile')) app.classList.remove('nav-open');
});

/* ---------------- reminders ---------------- */
const notified = new Set();
function checkReminders() {
  const now = Date.now();
  for (const n of getState().notes) {
    if (!n.reminder || n.reminder > now || now - n.reminder > 2 * DAY || notified.has(n.id)) continue;
    notified.add(n.id);
    toast(`Reminder: ${n.title || 'Untitled'}`, { action: 'Open', onAction: () => openNote(n.id), timeout: 9000 });
    if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
      const notif = new Notification('MindSpace reminder', { body: n.title || 'Untitled', tag: n.id });
      notif.onclick = () => {
        window.focus();
        openNote(n.id);
      };
    }
  }
}
setInterval(checkReminders, 60 * 1000);
setTimeout(checkReminders, 1500);

/* ---------------- live updates ---------------- */
const refreshSidebar = debounce(renderSidebar, 120);
const refreshPage = debounce(() => {
  if (!['today', 'timeline'].includes(currentRoute().view)) return;
  const a = document.activeElement;
  // Don't wipe something the person is still typing.
  if (a && main.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.value.trim()) return;
  const refocus = a?.classList.contains('capture-input');
  route();
  if (refocus) main.querySelector('.capture-input')?.focus();
}, 150);
on((evt) => {
  if (evt.type === 'workspace' || evt.type === 'reset') return;
  if (evt.type === 'collection') {
    if (currentRoute().view !== 'note') route();
    else renderSidebar();
    return;
  }
  refreshSidebar();
  if (evt.type.startsWith('note')) refreshPage();
});

/* ---------------- boot ---------------- */
if (!location.hash) {
  history.replaceState(null, '', getState().notes.some((n) => n.id === 'n_welcome') && !sessionStorage.getItem('ms.seen') ? '#/note/n_welcome' : '#/today');
  sessionStorage.setItem('ms.seen', '1');
}
route();

// Small console handle for debugging.
window.mindspace = { state: getState, parseNote };
