// MindSpace: simple colorful notes for work and home. Arabic first, English available.
import { t, tn, setLang, getLang, LANGS, clockParts, normalize, dayName } from './i18n.js';
import * as S from './store.js';
import { h, icon, iconBtn, toast, menu, modal, confirmDialog, download, debounce, $ } from './ui.js';
import { mountBoard } from './board.js';
import { openEditor, editorOpen } from './editor.js';
import { exportImages, importImages } from './images.js';

/* ---------- boot ---------- */
setLang(document.documentElement.lang === 'en' ? 'en' : 'ar');
S.load(getLang());
setLang(S.settings().lang);
S.onStorageError(() => toast(t('storageFull'), { ms: 9000 }));

const ui = { query: '', filter: 'all' };
const app = $('#app');
const sidebar = $('#sidebar');
const panel = $('#panel');
let searchInput;
let clockEl;
let bellBtn;
let contentEl;

/* ---------- theme ---------- */
const darkMq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const pref = S.settings().theme;
  const dark = pref === 'dark' || (pref === 'system' && darkMq.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f1318' : '#eef0f3');
}
darkMq.addEventListener('change', applyTheme);
applyTheme();

/* ---------- routing ---------- */
function route() {
  const [view = 'all', id] = location.hash.replace(/^#\/?/, '').split('/');
  if (view === 'label' && S.getLabel(decodeURIComponent(id || ''))) return { view, id: decodeURIComponent(id) };
  if (['reminders', 'recipes', 'days', 'archive', 'trash'].includes(view)) return { view };
  return { view: 'all' };
}
const go = (hash) => {
  if (location.hash === hash) render();
  else location.hash = hash;
};
window.addEventListener('hashchange', () => {
  if (openNewFromHash()) return;
  closeDrawer();
  render();
  panel.scrollTop = 0;
});
/** The home-screen shortcut "New note" opens #/new. */
function openNewFromHash() {
  if (location.hash !== '#/new') return false;
  history.replaceState(null, '', '#/');
  render();
  openEditor(null);
  return true;
}

/* ---------- which notes ---------- */
function matches(n, q) {
  if (!q) return true;
  const hay = normalize([
    n.title, n.text, n.videoTitle,
    ...(n.items || []).map((i) => i.text),
    ...n.labels.map((id) => S.labelName(S.getLabel(id))),
    ...(n.days || []).map((d) => dayName(d)),
    S.isRecipe(n) ? t('recipe') : '',
  ].join(' '));
  return q.split(/\s+/).every((w) => hay.includes(w));
}
function visible(r) {
  const all = S.notes();
  let list;
  if (r.view === 'trash') list = all.filter((n) => n.trashedAt);
  else if (r.view === 'archive') list = all.filter((n) => !n.trashedAt && n.archived);
  else if (r.view === 'reminders') list = all.filter((n) => !n.trashedAt && n.reminder);
  else if (r.view === 'label') list = all.filter((n) => !n.trashedAt && !n.archived && n.labels.includes(r.id));
  else if (r.view === 'recipes') list = all.filter((n) => !n.trashedAt && !n.archived && S.isRecipe(n));
  else if (r.view === 'days') list = all.filter((n) => !n.trashedAt && !n.archived && n.days?.length);
  // Recipes have their own list; a search from All notes still finds them.
  else list = all.filter((n) => !n.trashedAt && !n.archived && (!S.isRecipe(n) || ui.query.trim()));
  const q = normalize(ui.query.trim());
  list = list.filter((n) => matches(n, q));
  if (ui.filter === 'lists') list = list.filter((n) => n.items?.length);
  if (ui.filter === 'reminders') list = list.filter((n) => n.reminder);
  if (ui.filter === 'images') list = list.filter((n) => n.imageId);
  if (ui.filter === 'videos') list = list.filter((n) => n.video);
  return list.sort((a, b) => b.createdAt - a.createdAt);
}
function sections(r, list) {
  if (r.view === 'days') {
    // A week that starts today: today, tomorrow, then the other days in order.
    const today = new Date().getDay();
    return Array.from({ length: 7 }, (_, i) => {
      const d = (today + i) % 7;
      const day = dayName(d);
      const notes = list.filter((n) => n.days.includes(d)).sort((a, b) => Number(b.pinned) - Number(a.pinned));
      return { title: i === 0 ? t('todayDay', { day }) : i === 1 ? t('tomorrowDay', { day }) : day, notes, cls: i === 0 ? 'today' : '', hint: i === 0 ? t('nothingToday') : null };
    });
  }
  if (r.view === 'reminders') {
    const now = Date.now();
    const up = list.filter((n) => n.reminder > now).sort((a, b) => a.reminder - b.reminder);
    const past = list.filter((n) => n.reminder <= now).sort((a, b) => b.reminder - a.reminder);
    return [{ title: up.length && past.length ? t('upcoming') : null, notes: up }, { title: past.length ? t('past') : null, notes: past }];
  }
  if (r.view === 'all' || r.view === 'label' || r.view === 'recipes') {
    const pinned = list.filter((n) => n.pinned);
    const rest = list.filter((n) => !n.pinned);
    return [{ title: pinned.length ? t('pinned') : null, notes: pinned }, { title: pinned.length && rest.length ? t('others') : null, notes: rest }];
  }
  return [{ title: null, notes: list }];
}
const viewInfo = (r) => ({
  all: { title: t('allNotes'), mark: 'lilac', empty: t('emptyAll') },
  reminders: { title: t('reminders'), mark: 'sand', empty: t('emptyReminders') },
  recipes: { title: t('recipes'), mark: 'green', empty: t('emptyRecipes'), count: 'recipesCount', newLabel: t('newRecipe') },
  days: { title: t('byDay'), mark: 'mint', empty: t('emptyDays') },
  archive: { title: t('archive'), mark: 'gray', empty: t('emptyArchive') },
  trash: { title: t('trash'), mark: 'coral', empty: t('emptyTrash') },
  label: { title: S.labelName(S.getLabel(r.id)), mark: 'blue', empty: t('emptyLabel') },
}[r.view]);

/* ---------- sidebar ---------- */
function renderSidebar() {
  const r = route();
  const live = S.notes().filter((n) => !n.trashedAt);
  const count = {
    all: live.filter((n) => !n.archived && !S.isRecipe(n)).length,
    reminders: live.filter((n) => n.reminder && n.reminder > Date.now()).length,
    recipes: live.filter((n) => !n.archived && S.isRecipe(n)).length,
    today: live.filter((n) => !n.archived && n.days?.includes(new Date().getDay())).length,
  };
  const item = (hash, ic, label, active, n) => h('a', { href: hash, class: `nav-item${active ? ' active' : ''}`, 'aria-current': active ? 'page' : null },
    icon(ic, 20), h('span', { class: 'nav-label' }, label), n ? h('span', { class: 'nav-count' }, n) : null);
  sidebar.replaceChildren(
    h('div', { class: 'brand' },
      h('img', { src: 'assets/icon.svg', alt: '', width: 36, height: 36 }),
      h('span', {}, t('appName')),
      iconBtn('x', t('close'), closeDrawer, { class: 'only-mobile drawer-x' })),
    h('nav', { class: 'nav', 'aria-label': t('menu') },
      item('#/', 'note', t('allNotes'), r.view === 'all', count.all),
      item('#/reminders', 'bell', t('reminders'), r.view === 'reminders', count.reminders),
      item('#/days', 'calendar', t('byDay'), r.view === 'days', count.today),
      item('#/recipes', 'recipe', t('recipes'), r.view === 'recipes', count.recipes),
      h('p', { class: 'nav-head' }, t('labels')),
      S.labels().map((l) => item(`#/label/${encodeURIComponent(l.id)}`, 'tag', S.labelName(l), r.view === 'label' && r.id === l.id,
        live.filter((n) => !n.archived && n.labels.includes(l.id)).length)),
      h('button', { type: 'button', class: 'nav-item', onClick: openLabels }, icon('pencil', 20), h('span', { class: 'nav-label' }, t('editLabels'))),
      h('div', { class: 'nav-sep' }),
      item('#/archive', 'archive', t('archive'), r.view === 'archive'),
      item('#/trash', 'trash', t('trash'), r.view === 'trash')),
    h('p', { class: 'sb-foot' }, t('savedLocally')));
}

/* ---------- header ---------- */
function buildHeader() {
  searchInput = h('input', { type: 'search', placeholder: t('search'), 'aria-label': t('search'), value: ui.query, enterkeyhint: 'search' });
  searchInput.addEventListener('input', debounce(() => {
    ui.query = searchInput.value;
    renderContent();
  }, 120));
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && searchInput.value) {
      e.preventDefault();
      searchInput.value = '';
      ui.query = '';
      renderContent();
    }
  });
  clockEl = h('div', { class: 'clock', 'aria-live': 'off' });
  bellBtn = h('button', { type: 'button', class: 'icon-btn bell', onClick: () => go('#/reminders') }, icon('bell', 22));
  return h('header', { class: 'top' },
    iconBtn('menu', t('menu'), openDrawer, { class: 'only-mobile', 'aria-controls': 'sidebar', 'aria-expanded': 'false' }),
    h('label', { class: 'search' }, icon('search', 20), searchInput),
    clockEl,
    bellBtn,
    iconBtn('gear', t('settings'), openSettings, { size: 22 }));
}
function tickClock() {
  if (!clockEl) return;
  const { time, date } = clockParts();
  clockEl.replaceChildren(h('span', { class: 'clock-time' }, time), h('span', { class: 'clock-date' }, date));
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = start.getTime() + 86400000;
  const today = S.notes().filter((n) => !n.trashedAt && n.reminder >= start.getTime() && n.reminder < end).length;
  bellBtn.title = tn('remindersToday', today);
  bellBtn.setAttribute('aria-label', `${t('reminders')}: ${tn('remindersToday', today)}`);
  bellBtn.querySelector('.dot')?.remove();
  if (today) bellBtn.append(h('span', { class: 'dot' }, today));
}

/* ---------- content ---------- */
function renderContent() {
  if (!contentEl) return;
  const r = route();
  const info = viewInfo(r);
  const list = visible(r);
  const filters = [['all', t('filterAll')], ['lists', t('filterLists')], ['reminders', t('filterReminders')], ['images', t('filterImages')], ['videos', t('filterVideos')]];
  const filterLabel = ui.filter === 'all' ? t('filter') : filters.find((f) => f[0] === ui.filter)[1];
  const view = S.settings().view;
  document.title = `${info.title} · ${t('appName')}`;

  const titleRow = h('div', { class: 'title-row' },
    h('span', { class: `title-mark c-${info.mark}`, 'aria-hidden': 'true' }),
    h('h1', {}, info.title),
    h('span', { class: 'count' }, tn(info.count || 'notesCount', list.length)),
    r.view !== 'trash' && r.view !== 'archive'
      ? h('button', { type: 'button', class: 'btn btn-primary new-note', onClick: newNote }, icon('plus', 20), h('span', {}, info.newLabel || t('newNote')))
      : null);

  const tools = h('div', { class: 'toolbar' },
    r.view === 'trash'
      ? h('p', { class: 'hint' }, t('trashHint'))
      : h('button', {
        type: 'button',
        class: `btn btn-quiet filter${ui.filter !== 'all' ? ' on' : ''}`,
        'aria-haspopup': 'menu',
        onClick: (e) => menu(e.currentTarget, filters.map(([id, label]) => ({ label, checked: ui.filter === id, onClick: () => { ui.filter = id; renderContent(); } }))),
      }, icon('filter', 18), h('span', {}, filterLabel), icon('chevron', 16)),
    h('div', { class: 'tool-end' },
      r.view === 'trash' && list.length
        ? h('button', { type: 'button', class: 'btn btn-quiet danger', onClick: emptyTrash }, icon('trash', 18), t('emptyTrashBtn'))
        : null,
      h('div', { class: 'seg', role: 'group' },
        iconBtn('list', t('listView'), () => S.setSetting('view', 'list'), { 'aria-pressed': String(view === 'list') }),
        iconBtn('grid', t('gridView'), () => S.setSetting('view', 'grid'), { 'aria-pressed': String(view === 'grid') }))));

  const boardHost = h('div', { class: `board ${view}`, id: 'board', tabindex: '-1' });
  contentEl.replaceChildren(titleRow, tools, boardHost);
  if (!list.length) {
    const q = ui.query.trim();
    if (r.view === 'days' && !q && ui.filter === 'all') {
      boardHost.append(h('div', { class: 'empty' }, icon('calendar', 40), h('p', {}, info.empty)));
      return;
    }
    boardHost.append(h('div', { class: 'empty' },
      icon(r.view === 'trash' ? 'trash' : r.view === 'archive' ? 'archive' : r.view === 'reminders' ? 'bell' : 'note', 40),
      h('p', {}, q ? t('emptySearch', { q }) : ui.filter !== 'all' ? t('emptyFilter') : info.empty)));
    return;
  }
  const secs = sections(r, list);
  mountBoard(boardHost, secs, {
    view,
    route: r.view,
    mode: r.view === 'trash' ? 'trash' : 'notes',
    onOpen: (id, opts) => openEditor(id, opts),
    onLabel: (id) => go(`#/label/${encodeURIComponent(id)}`),
  });
}

function render() {
  renderSidebar();
  renderContent();
  tickClock();
}
function renderAll() {
  document.querySelector('.skip').textContent = t('skip');
  contentEl = h('div', { class: 'content' });
  panel.replaceChildren(buildHeader(), contentEl);
  render();
}

let pending = false;
S.on((kind) => {
  if (kind === 'settings') applyTheme();
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    render();
  });
});

/* ---------- actions ---------- */
function newNote() {
  const r = route();
  const defaults = r.view === 'label' ? { labels: [r.id] }
    : r.view === 'recipes' ? { kind: 'recipe', items: [], color: 'sand' }
      : r.view === 'days' ? { days: [new Date().getDay()] }
        : {};
  openEditor(null, { defaults });
}

async function emptyTrash() {
  const ok = await confirmDialog({ title: t('emptyTrashConfirm'), body: t('cantUndo'), confirm: t('emptyTrashBtn'), danger: true });
  if (!ok) return;
  S.emptyTrash();
  toast(t('trashEmptied'));
}

/* ---------- drawer (phones) ---------- */
function openDrawer() {
  app.classList.add('drawer-open');
  $('#scrim').hidden = false;
  panel.querySelector('[aria-controls="sidebar"]')?.setAttribute('aria-expanded', 'true');
  sidebar.querySelector('.nav-item')?.focus();
}
function closeDrawer() {
  if (!app.classList.contains('drawer-open')) return;
  app.classList.remove('drawer-open');
  $('#scrim').hidden = true;
  panel.querySelector('[aria-controls="sidebar"]')?.setAttribute('aria-expanded', 'false');
}
$('#scrim').addEventListener('click', closeDrawer);

/* ---------- labels ---------- */
function openLabels() {
  closeDrawer();
  const listEl = h('div', { class: 'label-rows' });
  const renderRows = () => {
    listEl.replaceChildren(...S.labels().map((l) => {
      const input = h('input', { type: 'text', class: 'field', value: S.labelName(l), 'aria-label': t('renameLabel'), maxlength: '40', dir: 'auto' });
      const commit = () => {
        const v = input.value.trim();
        if (!v || v === S.labelName(l)) {
          input.value = S.labelName(l);
          return;
        }
        if (!S.renameLabel(l.id, v)) {
          toast(t('labelExists', { name: v }));
          input.value = S.labelName(l);
        }
      };
      input.addEventListener('change', commit);
      input.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), input.blur()));
      return h('div', { class: 'label-row' }, icon('tag', 18), input,
        iconBtn('trash', t('deleteLabel'), async () => {
          const ok = await confirmDialog({ title: t('deleteLabelConfirm', { name: S.labelName(l) }), body: t('deleteLabelDesc'), confirm: t('deleteLabel'), danger: true });
          if (!ok) return;
          if (route().view === 'label' && route().id === l.id) go('#/');
          S.deleteLabel(l.id);
          renderRows();
        }));
    }));
    if (!S.labels().length) listEl.append(h('p', { class: 'hint' }, t('noLabels')));
  };
  const newInput = h('input', { type: 'text', class: 'field', placeholder: t('newLabelPh'), 'aria-label': t('newLabelPh'), maxlength: '40', dir: 'auto' });
  const add = () => {
    const v = newInput.value.trim();
    if (!v) return;
    if (S.findLabelByName(v)) {
      toast(t('labelExists', { name: v }));
      return;
    }
    S.createLabel(v);
    newInput.value = '';
    renderRows();
    newInput.focus();
  };
  newInput.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), add()));
  renderRows();
  modal({
    title: t('editLabels'),
    className: 'labels-modal',
    body: [h('div', { class: 'label-new' }, icon('plus', 18), newInput, h('button', { type: 'button', class: 'btn btn-primary', onClick: add }, t('add'))), listEl],
    footer: null,
  });
  newInput.focus();
}

/* ---------- settings ---------- */
function seg(name, options, value, onPick) {
  return h('div', { class: 'seg wide', role: 'radiogroup', 'aria-label': name },
    options.map(([id, label]) => h('button', {
      type: 'button',
      role: 'radio',
      'aria-checked': String(value === id),
      onClick: (e) => {
        e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget)));
        onPick(id);
      },
    }, label)));
}

function openSettings() {
  closeDrawer();
  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  fileInput.addEventListener('change', () => importBackup(fileInput.files?.[0]));
  const { close } = modal({
    title: t('settings'),
    className: 'settings',
    body: [
      h('section', { class: 'set' },
        h('h3', {}, t('language')),
        seg(t('language'), LANGS.map((l) => [l.id, l.label]), getLang(), (id) => {
          S.setSetting('lang', id);
          setLang(id);
          close();
          renderAll();
          openSettings();
        })),
      h('section', { class: 'set' },
        h('h3', {}, t('appearance')),
        seg(t('appearance'), [['system', t('themeSystem')], ['light', t('themeLight')], ['dark', t('themeDark')]], S.settings().theme, (id) => S.setSetting('theme', id))),
      h('section', { class: 'set' },
        h('h3', {}, t('backup')),
        h('p', { class: 'hint' }, t('backupDesc')),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn', onClick: exportBackup }, icon('download', 18), t('exportBackup')),
          h('button', { type: 'button', class: 'btn', onClick: () => fileInput.click() }, icon('upload', 18), t('importBackup')),
          fileInput)),
      appSection(),
      h('section', { class: 'set only-desktop' },
        h('h3', {}, t('shortcuts')),
        h('dl', { class: 'keys' },
          h('dt', {}, h('kbd', {}, 'N')), h('dd', {}, t('scNew')),
          h('dt', {}, h('kbd', {}, '/')), h('dd', {}, t('scSearch')),
          h('dt', {}, h('kbd', {}, 'Esc')), h('dd', {}, t('scClose')))),
      h('section', { class: 'set' },
        h('h3', {}, t('startOver')),
        h('button', {
          type: 'button',
          class: 'btn danger',
          onClick: async () => {
            const ok = await confirmDialog({ title: t('deleteAllConfirm'), body: t('deleteAllDesc'), confirm: t('deleteAllBtn'), danger: true });
            if (!ok) return;
            await S.deleteEverything();
            close();
            go('#/');
            toast(t('allDeleted'));
          },
        }, icon('trash', 18), t('deleteAll'))),
    ],
  });
}

async function exportBackup() {
  const data = S.snapshot();
  const ids = data.notes.map((n) => n.imageId).filter(Boolean);
  const images = await exportImages(ids);
  const stamp = new Date().toISOString().slice(0, 10);
  download(`mindspace-backup-${stamp}.json`, JSON.stringify({ app: 'mindspace', version: 2, exportedAt: new Date().toISOString(), notes: data.notes, labels: data.labels, images }));
  toast(t('exportDone'));
}

async function importBackup(file) {
  if (!file) return;
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    data = null;
  }
  if (!data || data.app !== 'mindspace' || !S.validNotes(data.notes)) {
    toast(t('importFailed'));
    return;
  }
  const ok = await confirmDialog({ title: t('importConfirm'), body: t('importDesc'), confirm: t('replace') });
  if (!ok) return;
  await importImages(data.images || {});
  S.replaceAll(data);
  document.querySelector('dialog.settings')?.close();
  go('#/');
  toast(t('importDone'));
}

/* ---------- reminders ---------- */
function checkReminders() {
  const now = Date.now();
  for (const n of S.notes()) {
    if (!n.reminder || n.reminderFired || n.trashedAt || n.reminder > now) continue;
    S.markReminderFired(n.id);
    const title = n.title || n.text.split('\n')[0] || t('untitled');
    toast(t('reminderFired', { title }), { action: t('open'), onAction: () => openEditor(n.id), ms: 15000 });
    if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
      try {
        const note = new Notification(t('reminderFired', { title }), { body: n.text.slice(0, 120), icon: 'assets/icon.svg', tag: n.id, lang: getLang(), dir: document.dir });
        note.onclick = () => {
          window.focus();
          openEditor(n.id);
          note.close();
        };
      } catch { /* some browsers only allow notifications from a service worker */ }
    }
  }
}

/* ---------- keyboard ---------- */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && app.classList.contains('drawer-open')) {
    closeDrawer();
    return;
  }
  const typing = e.target.closest?.('input, textarea, select, [contenteditable="true"]');
  if (typing || e.ctrlKey || e.metaKey || e.altKey || editorOpen() || document.querySelector('dialog[open]')) return;
  if (e.code === 'KeyN') {
    e.preventDefault();
    if (route().view !== 'trash' && route().view !== 'archive') newNote();
  } else if (e.code === 'Slash' || e.key === '/') {
    e.preventDefault();
    searchInput?.focus();
  }
});

/* ---------- install as an app ---------- */
let installEvent = null;
window.addEventListener('beforeinstallprompt', (e) => {
  installEvent = e;
});
window.addEventListener('appinstalled', () => {
  installEvent = null;
  toast(t('appInstalled'));
});
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function appSection() {
  const sec = h('section', { class: 'set' }, h('h3', {}, t('appSection')));
  if (standalone()) {
    sec.append(h('p', { class: 'hint' }, t('installedNote')));
    if (isIos()) sec.append(h('p', { class: 'hint' }, t('iosStorageNote')));
    return sec;
  }
  sec.append(h('p', { class: 'hint' }, t('installDesc')));
  if (installEvent) {
    sec.append(h('div', { class: 'row' }, h('button', {
      type: 'button',
      class: 'btn btn-primary',
      onClick: async () => {
        const evt = installEvent;
        installEvent = null;
        evt.prompt();
        await evt.userChoice.catch(() => null);
        document.querySelector('dialog.settings')?.close();
      },
    }, icon('download', 18), t('installBtn'))));
  } else if (isIos()) {
    sec.append(h('p', { class: 'hint install-how' }, t('installIos')), h('p', { class: 'hint' }, t('iosStorageNote')));
  } else {
    sec.append(h('p', { class: 'hint install-how' }, t('installOther')));
  }
  return sec;
}

/* ---------- start ---------- */
renderAll();
openNewFromHash();
if ('serviceWorker' in navigator && window.isSecureContext) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
setInterval(tickClock, 20000);
setInterval(checkReminders, 15000);
setTimeout(checkReminders, 1500);
window.mindspace = { S };
