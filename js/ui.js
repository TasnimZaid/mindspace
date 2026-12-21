// Small DOM helpers: elements, icons, toasts, popovers and confirm dialogs.
import { t } from './i18n.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Hyperscript: h('button', { class, onClick, dataset, style }, ...children). Skips null/false children. */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'style' && typeof v === 'object') {
      for (const [p, val] of Object.entries(v)) {
        if (p.startsWith('--')) el.style.setProperty(p, val);
        else el.style[p] = val;
      }
    } else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function debounce(fn, ms) {
  let id;
  const d = (...a) => {
    clearTimeout(id);
    id = setTimeout(() => fn(...a), ms);
  };
  d.flush = (...a) => {
    clearTimeout(id);
    fn(...a);
  };
  d.cancel = () => clearTimeout(id);
  return d;
}

export function autoGrow(ta) {
  ta.style.height = 'auto';
  ta.style.height = `${ta.scrollHeight}px`;
}

/* ---------- icons (24px grid, stroked) ---------- */
const P = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  note: '<path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5z"/><path d="M15 3v5a1 1 0 0 0 1 1h5"/>',
  tag: '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7.5" cy="7.5" r="1.3" fill="currentColor" stroke="none"/>',
  pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4"/>',
  unarchive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"/><path d="m9.5 14.5 2.5-2.5 2.5 2.5M12 12v6"/>',
  trash: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6M10 11v6M14 11v6"/>',
  restore: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  pin: '<path d="M9 3h6M10 3v6.5L7 14h10l-3-4.5V3M12 14v7"/>',
  palette: '<path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-1.8a2 2 0 0 0-1.4 3.4c.6.6.2 2.6-2.8 2.6z"/><circle cx="7.5" cy="11" r="1.3" fill="currentColor" stroke="none"/><circle cx="10.5" cy="7" r="1.3" fill="currentColor" stroke="none"/><circle cx="15" cy="7.5" r="1.3" fill="currentColor" stroke="none"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-4.5-4.5L6 21"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  checklist: '<path d="m3.5 6.5 1.5 1.5 3-3M3.5 16.5l1.5 1.5 3-3M12 7h9M12 17h9"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  upload: '<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  more: '<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
  video: '<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9.2 5 2.8-5 2.8z" fill="currentColor"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  recipe: '<path d="M4 11h16v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M2 11h20M9.5 7.5c0-1.3 1-1.3 1-2.6M13.5 7.5c0-1.3 1-1.3 1-2.6"/>',
};

export function icon(name, size = 20) {
  const span = document.createElement('span');
  span.className = 'ic';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`;
  return span;
}

/** Icon-only button with a visible tooltip (title) and an accessible name. */
export function iconBtn(name, label, onClick, { class: cls = '', size = 20, ...rest } = {}) {
  return h('button', { type: 'button', title: label, 'aria-label': label, onClick, ...rest, class: `icon-btn ${cls}`.trim() }, icon(name, size));
}

/* ---------- toasts ---------- */
function toastHost() {
  // A modal <dialog> sits in the top layer, so toasts go inside it while one is open.
  const owner = document.querySelector('dialog[open]') || document.body;
  let box = owner.querySelector(':scope > .toasts');
  if (!box) {
    box = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    owner.append(box);
  }
  return box;
}

export function toast(message, { action, onAction, ms = 5200 } = {}) {
  const el = h('div', { class: 'toast' }, h('span', {}, message));
  if (action) {
    el.append(h('button', { type: 'button', class: 'toast-btn', onClick: () => { onAction?.(); el.remove(); } }, action));
  }
  toastHost().append(el);
  setTimeout(() => el.remove(), ms);
  return el;
}

/* ---------- popovers ---------- */
let openPop = null;

export function closePopover() {
  if (!openPop) return false;
  const p = openPop;
  openPop = null;
  p.cleanup();
  return true;
}
export const popoverOpen = () => !!openPop;

export function popover(anchor, content, { onClose, label } = {}) {
  closePopover();
  const host = anchor.closest('dialog') || document.body;
  const el = h('div', { class: 'pop', role: 'dialog', 'aria-label': label || null }, content);
  host.append(el);
  place(el, anchor);
  const outside = (e) => {
    if (!el.contains(e.target) && !anchor.contains(e.target)) closePopover();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closePopover();
      anchor.focus();
    }
  };
  const reposition = () => place(el, anchor);
  setTimeout(() => document.addEventListener('pointerdown', outside, true));
  el.addEventListener('keydown', onKey);
  window.addEventListener('resize', reposition);
  openPop = {
    el,
    cleanup: () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('resize', reposition);
      el.remove();
      onClose?.();
    },
  };
  requestAnimationFrame(() => el.querySelector('input, button, [tabindex]')?.focus({ preventScroll: true }));
  return el;
}

function place(el, anchor) {
  const r = anchor.getBoundingClientRect();
  const w = el.offsetWidth;
  const ht = el.offsetHeight;
  const rtl = document.documentElement.dir === 'rtl';
  let left = rtl ? r.right - w : r.left;
  left = Math.max(8, Math.min(left, innerWidth - w - 8));
  let top = r.bottom + 6;
  if (top + ht > innerHeight - 8) top = Math.max(8, r.top - ht - 6);
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
}

/** A menu of choices inside a popover. items: [{label, icon, onClick, checked, danger}] */
export function menu(anchor, items, opts = {}) {
  const list = h('div', { class: 'menu', role: 'menu' },
    items.filter(Boolean).map((it) => it === 'sep'
      ? h('div', { class: 'menu-sep', role: 'separator' })
      : h('button', {
        type: 'button',
        role: it.checked == null ? 'menuitem' : 'menuitemradio',
        'aria-checked': it.checked == null ? null : String(!!it.checked),
        class: `menu-item${it.danger ? ' danger' : ''}`,
        onClick: () => { closePopover(); it.onClick(); },
      }, it.icon ? icon(it.icon, 18) : null, h('span', {}, it.label), it.hint ? h('span', { class: 'menu-hint' }, it.hint) : null,
      it.checked ? icon('check', 16) : null)));
  list.addEventListener('keydown', (e) => {
    const btns = [...list.querySelectorAll('button')];
    const i = btns.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length]?.focus(); }
  });
  return popover(anchor, list, opts);
}

/* ---------- dialogs ---------- */
export function modal({ title, body, footer, className = '', onClose }) {
  const dlg = h('dialog', { class: `modal ${className}`, 'aria-labelledby': 'modal-title' });
  const head = h('header', { class: 'modal-head' },
    h('h2', { id: 'modal-title' }, title),
    iconBtn('x', t('close'), () => close()));
  dlg.append(head, h('div', { class: 'modal-body' }, body));
  if (footer) dlg.append(h('footer', { class: 'modal-foot' }, footer));
  const close = () => dlg.open && dlg.close();
  dlg.addEventListener('cancel', (e) => {
    if (closePopover()) e.preventDefault();
  });
  dlg.addEventListener('close', () => {
    closePopover();
    dlg.remove();
    onClose?.();
  });
  dlg.addEventListener('mousedown', (e) => {
    if (e.target === dlg) close();
  });
  document.body.append(dlg);
  dlg.showModal();
  return { dlg, close };
}

export function confirmDialog({ title, body, confirm, danger = false }) {
  return new Promise((resolve) => {
    let ok = false;
    const { close } = modal({
      title,
      className: 'confirm',
      body: h('p', { class: 'modal-text' }, body),
      footer: [
        h('button', { type: 'button', class: 'btn', onClick: () => close() }, t('cancel')),
        h('button', { type: 'button', class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, onClick: () => { ok = true; close(); } }, confirm),
      ],
      onClose: () => resolve(ok),
    });
  });
}

export function download(filename, text) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: filename });
  document.body.append(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}
