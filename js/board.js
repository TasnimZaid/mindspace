// The notes board: colored cards laid out in balanced columns (masonry).
import { t, fmtWhen, fmtDays } from './i18n.js';
import { h, icon, iconBtn, toast } from './ui.js';
import * as S from './store.js';
import { imageUrl } from './images.js';
import { colorPicker, reminderPicker, pickImage, daysPicker } from './pickers.js';
import { thumbUrl } from './youtube.js';

const GAP = 16;
const MAX_ITEMS = 8;
let ro = null;
let current = null; // { host, grids, view, width }

/** sections: [{ title|null, notes, cls?, hint? }]. ctx: { view: 'grid'|'list', route, mode: 'notes'|'archive'|'trash', onOpen(id, opts), onLabel(id) } */
export function mountBoard(host, sections, ctx) {
  const grids = [];
  const nodes = sections.filter((s) => s.notes.length || s.hint).map((s) => {
    const head = s.title ? h('h2', { class: `sec-title${s.cls ? ` ${s.cls}` : ''}` }, s.title) : null;
    if (!s.notes.length) return h('section', { class: 'sec', 'aria-label': s.title || null }, head, h('p', { class: 'hint sec-hint' }, s.hint));
    const grid = h('div', { class: 'masonry' });
    grid._cards = s.notes.map((n) => card(n, ctx));
    grids.push(grid);
    return h('section', { class: 'sec', 'aria-label': s.title || null }, head, grid);
  });
  host.replaceChildren(...nodes);
  current = { host, grids, view: ctx.view, width: -1 };
  layout(true);
  ro ??= new ResizeObserver(() => layout(false));
  ro.disconnect();
  ro.observe(host);
  document.fonts?.ready.then(() => current?.host === host && layout(true));
}

function columns(width, view) {
  if (view === 'list') return 1;
  const min = width < 560 ? 150 : 232;
  return Math.max(1, Math.min(5, Math.floor((width + GAP) / (min + GAP))));
}

function layout(force) {
  if (!current || !current.host.isConnected) return;
  const width = current.host.clientWidth;
  if (!force && width === current.width) return;
  current.width = width;
  const n = columns(width, current.view);
  for (const grid of current.grids) {
    const cols = Array.from({ length: n }, () => h('div', { class: 'col' }));
    grid.replaceChildren(...cols);
    grid.classList.toggle('one', n === 1);
    // Each card goes into the shortest column, so columns stay level.
    for (const c of grid._cards) {
      let best = cols[0];
      for (const col of cols) if (col.offsetHeight < best.offsetHeight) best = col;
      best.append(c);
    }
  }
}

/* ---------- a card ---------- */
function card(n, ctx) {
  const inTrash = ctx.mode === 'trash';
  const recipe = S.isRecipe(n);
  const el = h('article', {
    class: `card c-${n.color}${n.pinned ? ' is-pinned' : ''}${recipe ? ' recipe' : ''}`,
    tabindex: '0',
    'aria-label': n.title || t('untitled'),
    dataset: { id: n.id },
  });

  if (n.imageId) {
    const img = h('img', { class: 'card-img', alt: '', loading: 'lazy', style: { aspectRatio: `${n.imageW || 4} / ${n.imageH || 3}` } });
    imageUrl(n.imageId).then((u) => { if (u) img.src = u; });
    el.append(img);
  } else if (n.video) {
    // The thumbnail stands in for the video until the note is opened.
    el.append(h('div', { class: 'card-video' },
      h('img', { src: thumbUrl(n.video), alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }),
      inTrash ? null : h('button', { type: 'button', class: 'play', 'aria-label': `${t('playVideo')}: ${n.videoTitle || n.title || t('video')}`, onClick: () => ctx.onOpen(n.id, { play: true }) }, icon('play', 22))));
  }

  const body = h('div', { class: 'card-body' });
  if (n.title) body.append(h('h3', { class: 'card-title', dir: 'auto' }, n.title));
  const text = n.text ? h('p', { class: 'card-text', dir: 'auto' }, n.text) : null;
  // A recipe shows its ingredients first and a glimpse of the method after them.
  if (recipe) body.append(...[n.items?.length ? checklist(n, inTrash, 6) : null, text].filter(Boolean));
  else body.append(...[text, n.items?.length ? checklist(n, inTrash) : null].filter(Boolean));
  if (S.isEmpty(n)) body.append(h('p', { class: 'card-empty' }, t('emptyNote')));

  const badges = h('div', { class: 'badges' });
  if (recipe && ctx.route !== 'recipes') badges.append(h('span', { class: 'badge kind' }, icon('recipe', 14), t('recipe')));
  if (n.video && n.imageId) {
    badges.append(h('button', { type: 'button', class: 'badge', disabled: inTrash, onClick: () => ctx.onOpen(n.id, { play: true }) }, icon('video', 14), t('video')));
  }
  if (n.days?.length) {
    const today = n.days.includes(new Date().getDay());
    badges.append(h('button', {
      type: 'button',
      class: `badge days${today ? ' today' : ''}`,
      disabled: inTrash,
      'aria-label': `${t('days')}: ${fmtDays(n.days)}`,
      onClick: (e) => daysPicker(e.currentTarget, n.days, (days) => S.updateNote(n.id, { days }, { touch: false })),
    }, icon('calendar', 14), fmtDays(n.days)));
  }
  if (n.reminder) {
    const past = n.reminder <= Date.now();
    badges.append(h('button', {
      type: 'button',
      class: `badge reminder${past ? ' past' : ''}`,
      disabled: inTrash,
      'aria-label': `${t('remind')}: ${fmtWhen(n.reminder)}`,
      onClick: (e) => reminderPicker(e.currentTarget, n.reminder, (ts) => S.updateNote(n.id, { reminder: ts }, { touch: false })),
    }, icon('clock', 14), fmtWhen(n.reminder)));
  }
  for (const id of n.labels) {
    const l = S.getLabel(id);
    if (!l) continue;
    badges.append(h('button', { type: 'button', class: 'badge', disabled: inTrash, onClick: () => ctx.onLabel(id) }, S.labelName(l)));
  }
  if (badges.childElementCount) body.append(badges);
  el.append(body);

  if (!inTrash) {
    el.append(iconBtn('pin', n.pinned ? t('unpin') : t('pin'), () => S.updateNote(n.id, { pinned: !n.pinned }, { touch: false }),
      { class: `pin${n.pinned ? ' on' : ''}`, 'aria-pressed': String(n.pinned), size: 18 }));
  }
  el.append(actions(n, ctx));

  el.addEventListener('click', (e) => {
    if (e.target.closest('button, a, input')) return;
    if (window.getSelection()?.toString()) return;
    if (inTrash) {
      toast(t('trashedReadonly'), { action: t('restoreNote'), onAction: () => restore(n.id) });
      return;
    }
    ctx.onOpen(n.id);
  });
  el.addEventListener('keydown', (e) => {
    if (e.target !== el || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    el.click();
  });
  return el;
}

function checklist(n, readOnly, max = MAX_ITEMS) {
  const open = n.items.filter((i) => !i.done);
  const done = n.items.filter((i) => i.done);
  const shown = [...open, ...done].slice(0, max);
  const ul = h('ul', { class: 'card-list' },
    shown.map((it) => h('li', { class: it.done ? 'done' : '' },
      h('button', {
        type: 'button',
        class: 'cb',
        role: 'checkbox',
        'aria-checked': String(it.done),
        'aria-label': it.text || t('itemPh'),
        disabled: readOnly,
        onClick: () => S.toggleItem(n.id, it.id),
      }, it.done ? icon('check', 13) : null),
      h('span', { dir: 'auto' }, it.text))));
  const hidden = n.items.length - shown.length;
  const frag = [ul];
  if (hidden > 0) frag.push(h('p', { class: 'card-more' }, t('moreItems', { n: hidden })));
  return h('div', {}, frag);
}

function restore(id) {
  S.restoreNote(id);
  toast(t('noteRestored'));
}

export function trashWithUndo(id) {
  S.trashNote(id);
  toast(t('noteTrashed'), { action: t('undo'), onAction: () => S.restoreNote(id) });
}
export function archiveWithUndo(id, archived) {
  const wasPinned = !!S.getNote(id)?.pinned;
  S.updateNote(id, { archived, pinned: false }, { touch: false });
  toast(archived ? t('noteArchived') : t('noteUnarchived'), { action: t('undo'), onAction: () => S.updateNote(id, { archived: !archived, pinned: wasPinned }, { touch: false }) });
}

function actions(n, ctx) {
  const bar = h('div', { class: 'card-actions' });
  if (ctx.mode === 'trash') {
    bar.classList.add('always');
    bar.append(
      iconBtn('restore', t('restoreNote'), () => restore(n.id)),
      iconBtn('trash', t('deleteForever'), () => {
        S.deleteForever(n.id);
        toast(t('noteDeleted'));
      }),
    );
    return bar;
  }
  bar.append(
    iconBtn('bell', t('remind'), (e) => reminderPicker(e.currentTarget, n.reminder, (ts) => S.updateNote(n.id, { reminder: ts }, { touch: false }))),
    iconBtn('palette', t('color'), (e) => colorPicker(e.currentTarget, n.color, (c) => S.updateNote(n.id, { color: c }, { touch: false }))),
    iconBtn('image', t('addImage'), async () => {
      const img = await pickImage();
      if (!img) return;
      const old = n.imageId;
      S.updateNote(n.id, img);
      if (old) import('./images.js').then((m) => m.deleteImage(old));
    }),
    n.archived
      ? iconBtn('unarchive', t('unarchiveNote'), () => archiveWithUndo(n.id, false))
      : iconBtn('archive', t('archiveNote'), () => archiveWithUndo(n.id, true)),
    iconBtn('trash', t('deleteNote'), () => trashWithUndo(n.id)),
  );
  return bar;
}
