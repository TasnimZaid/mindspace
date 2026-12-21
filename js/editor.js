// The note editor: a dialog in the note's color. Saves as you type.
import { t, tn, fmtWhen, fmtAgo, fmtDays } from './i18n.js';
import { h, icon, iconBtn, toast, debounce, autoGrow, closePopover, uid, menu } from './ui.js';
import * as S from './store.js';
import { imageUrl, deleteImage } from './images.js';
import { colorPicker, reminderPicker, labelPicker, pickImage, videoPicker, daysPicker } from './pickers.js';
import { parseYouTube, thumbUrl, embedUrl, watchUrl, videoTitle } from './youtube.js';
import { trashWithUndo, archiveWithUndo } from './board.js';

let openDlg = null;
export const editorOpen = () => !!openDlg;

/** id: an existing note, or null for a new one (defaults fill its fields). play: start its video. */
export function openEditor(id, { defaults = {}, play = false } = {}) {
  if (openDlg) openDlg.close();
  let note = id ? S.getNote(id) : null;
  if (id && !note) return;
  const isNew = !note;
  // A new note is only stored once something is written in it.
  const draft = isNew ? { title: '', text: '', items: null, color: 'default', labels: [], pinned: false, reminder: null, imageId: null, kind: 'note', video: null, videoStart: null, videoTitle: '', days: [], ...defaults } : null;
  const cur = () => note || draft;
  // A recipe always has both parts: ingredients (a checklist) and the method (text).
  const recipe = cur().kind === 'recipe';
  const w = { title: cur().title, text: cur().text, items: cur().items ? cur().items.map((i) => ({ ...i })) : recipe ? [] : null };

  function commit(patch = {}, opts) {
    const full = { title: w.title, text: w.text, items: w.items ? w.items.map((i) => ({ ...i })) : null, ...patch };
    if (note) S.updateNote(note.id, full, opts);
    else {
      Object.assign(draft, full);
      if (!S.isEmpty(draft)) note = S.createNote(draft);
    }
    paint();
  }
  const save = debounce(() => commit(), 350);
  const saveNow = (patch, opts) => {
    save.cancel();
    commit(patch, opts);
  };

  /* ---------- elements ---------- */
  const dlg = h('dialog', { class: 'editor', 'aria-label': cur().title || t('newNote') });
  if (!isNew) dlg.setAttribute('autofocus', '');
  const imgWrap = h('div', { class: 'ed-img' });
  const vidWrap = h('div', { class: 'ed-video' });
  const titlePh = recipe ? t('recipeTitlePh') : t('titlePh');
  const title = h('textarea', { class: 'ed-title', rows: 1, dir: 'auto', placeholder: titlePh, 'aria-label': titlePh, maxlength: '200', autofocus: isNew });
  title.value = w.title;
  const pinBtn = iconBtn('pin', '', () => saveNow({ pinned: !cur().pinned }, { touch: false }), { class: 'pin ed-pin', size: 18 });
  const bodyPh = recipe ? t('methodPh') : t('bodyPh');
  const body = h('textarea', { class: 'ed-body', dir: 'auto', placeholder: bodyPh, 'aria-label': recipe ? t('method') : bodyPh });
  body.value = w.text;
  const list = h('div', { class: 'ed-list', 'aria-label': recipe ? t('ingredients') : null });
  const badges = h('div', { class: 'badges ed-badges' });
  const meta = h('p', { class: 'ed-meta' });
  const main = recipe
    ? h('div', { class: 'ed-main recipe' }, title, pinBtn,
      h('h3', { class: 'ed-sec' }, t('ingredients')), list,
      h('h3', { class: 'ed-sec' }, t('method')), body, badges, meta)
    : h('div', { class: 'ed-main' }, title, pinBtn, body, list, badges, meta);
  const scroll = h('div', { class: 'ed-scroll' }, imgWrap, vidWrap, main);

  const remindBtn = iconBtn('bell', t('remind'), (e) => reminderPicker(e.currentTarget, cur().reminder, (ts) => saveNow({ reminder: ts }, { touch: false })));
  const colorBtn = iconBtn('palette', t('color'), (e) => colorPicker(e.currentTarget, cur().color, (c) => saveNow({ color: c }, { touch: false })));
  const imageBtn = iconBtn('image', t('addImage'), async () => {
    const img = await pickImage();
    if (!img) return;
    const old = cur().imageId;
    saveNow(img);
    if (old) deleteImage(old);
  });
  const labelBtn = iconBtn('tag', t('labelsBtn'), (e) => labelPicker(e.currentTarget, cur().labels, (ids) => saveNow({ labels: ids }, { touch: false })));
  const daysBtn = iconBtn('calendar', t('days'), (e) => daysPicker(e.currentTarget, cur().days, (days) => saveNow({ days }, { touch: false })));
  const videoBtn = iconBtn('video', t('addVideo'), (e) => videoPicker(e.currentTarget, cur(), setVideo));
  const listBtn = recipe ? null : iconBtn('checklist', t('checklist'), toggleChecklist);
  const archive = () => {
    save.flush();
    if (!note) {
      if (S.isEmpty(draft)) return close();
      note = S.createNote(draft);
    }
    const id2 = note.id;
    const archived = !note.archived;
    close({ keep: true });
    archiveWithUndo(id2, archived);
  };
  const remove = () => {
    save.cancel();
    const id2 = note?.id;
    close({ keep: true });
    if (id2) trashWithUndo(id2);
  };
  const moreBtn = iconBtn('more', t('noteOptions'), (e) => menu(e.currentTarget, [
    { icon: note?.archived ? 'unarchive' : 'archive', label: note?.archived ? t('unarchiveNote') : t('archiveNote'), onClick: archive },
    { icon: 'trash', label: t('deleteNote'), danger: true, onClick: remove },
  ]), { 'aria-haspopup': 'menu' });
  const foot = h('footer', { class: 'ed-foot' },
    h('div', { class: 'ed-tools' }, remindBtn, daysBtn, colorBtn, imageBtn, videoBtn, labelBtn, listBtn, moreBtn),
    h('button', { type: 'button', class: 'btn btn-done', onClick: () => close() }, t('done')));

  /* ---------- video ---------- */
  function setVideo(v) {
    if (!v) {
      saveNow({ video: null, videoStart: null, videoTitle: '' });
      return;
    }
    saveNow({ video: v.id, videoStart: v.start, videoTitle: '' });
    // Fill in the video's title, and use it as the note's title when that is still empty.
    videoTitle(v.id).then((vt) => {
      if (!vt || cur().video !== v.id || !dlg.isConnected) return;
      const patch = { videoTitle: vt };
      if (!w.title.trim()) {
        w.title = vt;
        title.value = vt;
        autoGrow(title);
        patch.title = vt;
      }
      saveNow(patch);
    });
  }
  function playVideo() {
    const n = cur();
    const frame = vidWrap.querySelector('.ed-video-frame');
    if (!n.video || !frame) return;
    frame.replaceChildren(h('iframe', {
      src: embedUrl(n.video, n.videoStart),
      title: n.videoTitle || t('video'),
      allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share',
      allowfullscreen: true,
      referrerpolicy: 'strict-origin-when-cross-origin',
    }));
  }
  function pasteVideo(e) {
    const v = parseYouTube(e.clipboardData.getData('text'));
    if (!v || cur().video) return;
    e.preventDefault();
    setVideo(v);
    toast(t('videoAdded'));
  }
  dlg.append(scroll, foot);

  /* ---------- painting ---------- */
  function paint() {
    const n = cur();
    dlg.className = `editor c-${n.color}`;
    pinBtn.classList.toggle('on', !!n.pinned);
    pinBtn.setAttribute('aria-pressed', String(!!n.pinned));
    pinBtn.title = n.pinned ? t('unpin') : t('pin');
    pinBtn.setAttribute('aria-label', pinBtn.title);
    listBtn?.setAttribute('aria-pressed', String(!!w.items));
    videoBtn.setAttribute('aria-pressed', String(!!n.video));

    badges.replaceChildren();
    if (n.reminder) {
      badges.append(h('span', { class: `badge reminder${n.reminder <= Date.now() ? ' past' : ''}` },
        icon('clock', 14),
        h('button', { type: 'button', class: 'badge-main', onClick: (e) => reminderPicker(e.currentTarget, n.reminder, (ts) => saveNow({ reminder: ts }, { touch: false })) }, fmtWhen(n.reminder)),
        h('button', { type: 'button', class: 'badge-x', 'aria-label': t('removeReminder'), title: t('removeReminder'), onClick: () => saveNow({ reminder: null }, { touch: false }) }, icon('x', 12))));
    }
    if (n.days?.length) {
      badges.append(h('span', { class: `badge days${n.days.includes(new Date().getDay()) ? ' today' : ''}` },
        icon('calendar', 14),
        h('button', { type: 'button', class: 'badge-main', onClick: (e) => daysPicker(e.currentTarget, cur().days, (days) => saveNow({ days }, { touch: false })) }, fmtDays(n.days)),
        h('button', { type: 'button', class: 'badge-x', 'aria-label': t('removeDays'), title: t('removeDays'), onClick: () => saveNow({ days: [] }, { touch: false }) }, icon('x', 12))));
    }
    for (const lid of n.labels) {
      const l = S.getLabel(lid);
      if (!l) continue;
      badges.append(h('span', { class: 'badge' }, S.labelName(l),
        h('button', { type: 'button', class: 'badge-x', 'aria-label': `${t('deleteLabel')}: ${S.labelName(l)}`, title: t('deleteLabel'), onClick: () => saveNow({ labels: cur().labels.filter((x) => x !== lid) }, { touch: false }) }, icon('x', 12))));
    }
    badges.hidden = !badges.childElementCount;
    meta.textContent = note ? t('edited', { when: fmtAgo(note.updatedAt) }) : '';

    if (n.imageId !== imgWrap.dataset.id) {
      imgWrap.dataset.id = n.imageId || '';
      imgWrap.replaceChildren();
      if (n.imageId) {
        const img = h('img', { alt: '', style: { aspectRatio: `${n.imageW || 4} / ${n.imageH || 3}` } });
        imageUrl(n.imageId).then((u) => { if (u) img.src = u; });
        imgWrap.append(img, iconBtn('trash', t('removeImage'), () => {
          const old = cur().imageId;
          saveNow({ imageId: null, imageW: null, imageH: null });
          deleteImage(old);
        }, { class: 'ed-img-x', size: 18 }));
      }
    }

    const vkey = n.video ? `${n.video}:${n.videoStart || 0}` : '';
    if (vkey !== vidWrap.dataset.key) {
      vidWrap.dataset.key = vkey;
      vidWrap.replaceChildren();
      if (n.video) {
        // A thumbnail until play is pressed, so nothing loads from YouTube before then.
        const frame = h('div', { class: 'ed-video-frame' },
          h('img', { src: thumbUrl(n.video), alt: '', referrerpolicy: 'no-referrer' }),
          h('button', { type: 'button', class: 'play', 'aria-label': t('playVideo'), onClick: playVideo }, icon('play', 28)));
        vidWrap.append(frame,
          h('div', { class: 'ed-video-bar' },
            h('p', { class: 'ed-video-title', dir: 'auto' }),
            h('a', { class: 'btn btn-quiet', href: watchUrl(n.video, n.videoStart), target: '_blank', rel: 'noopener noreferrer' }, icon('external', 16), t('openYouTube')),
            iconBtn('trash', t('removeVideo'), () => setVideo(null), { size: 18 })));
      }
    }
    const vt = vidWrap.querySelector('.ed-video-title');
    if (vt) vt.textContent = n.videoTitle || '';
  }

  function renderBody() {
    body.hidden = !recipe && !!w.items && !w.text;
    list.hidden = !w.items;
    if (w.items) renderList();
    requestAnimationFrame(() => {
      autoGrow(title);
      if (!body.hidden) autoGrow(body);
    });
  }

  /* ---------- checklist ---------- */
  function renderList(focusId, caretEnd = true) {
    const open = w.items.filter((i) => !i.done);
    const done = w.items.filter((i) => i.done);
    const add = h('button', { type: 'button', class: 'ed-add', onClick: () => addItem(open.length ? w.items.indexOf(open[open.length - 1]) + 1 : 0) }, icon('plus', 18), recipe ? t('addIngredient') : t('addItem'));
    list.replaceChildren(...open.map(row), add);
    if (done.length) list.append(h('p', { class: 'ed-done-title' }, tn('checkedCount', done.length)), ...done.map(row));
    requestAnimationFrame(() => {
      list.querySelectorAll('textarea').forEach(autoGrow);
      if (focusId) {
        const ta = list.querySelector(`[data-id="${focusId}"] textarea`);
        if (ta) {
          ta.focus();
          const p = caretEnd ? ta.value.length : 0;
          ta.setSelectionRange(p, p);
        }
      }
    });
  }
  function addItem(index, text = '') {
    const it = { id: uid(), text, done: false };
    w.items.splice(index, 0, it);
    save();
    renderList(it.id);
    return it;
  }
  function row(it) {
    const itemPh = recipe ? t('ingredientPh') : t('itemPh');
    const ta = h('textarea', { class: 'ed-item', rows: 1, dir: 'auto', placeholder: itemPh, 'aria-label': itemPh });
    ta.value = it.text;
    ta.addEventListener('input', () => {
      it.text = ta.value.replace(/\n/g, ' ');
      autoGrow(ta);
      save();
    });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        const idx = w.items.indexOf(it);
        // Split the item at the caret, like a text editor.
        const after = ta.value.slice(ta.selectionEnd);
        it.text = ta.value.slice(0, ta.selectionStart);
        const next = addItem(idx + 1, after);
        renderList(next.id, false);
      } else if (e.key === 'Backspace' && ta.selectionStart === 0 && ta.selectionEnd === 0) {
        const vis = [...list.querySelectorAll('.ed-row')];
        const prevRow = vis[vis.findIndex((r) => r.dataset.id === it.id) - 1];
        if (!prevRow && ta.value) return;
        e.preventDefault();
        const prev = w.items.find((x) => x.id === prevRow?.dataset.id);
        if (prev) {
          const caret = prev.text.length;
          prev.text += ta.value;
          w.items = w.items.filter((x) => x !== it);
          save();
          renderList();
          requestAnimationFrame(() => {
            const pta = list.querySelector(`[data-id="${prev.id}"] textarea`);
            pta?.focus();
            pta?.setSelectionRange(caret, caret);
          });
        } else if (!ta.value) {
          w.items = w.items.filter((x) => x !== it);
          save();
          renderList();
          title.focus();
        }
      }
    });
    ta.addEventListener('paste', (e) => {
      const text = e.clipboardData.getData('text');
      if (!/\r?\n/.test(text)) return;
      e.preventDefault();
      const lines = text.split(/\r?\n/).map((s) => s.replace(/^\s*(?:[-*•]|\[[ xX]?\])\s*/, '').trim()).filter(Boolean);
      if (!lines.length) return;
      it.text = ta.value.slice(0, ta.selectionStart) + lines[0] + ta.value.slice(ta.selectionEnd);
      let idx = w.items.indexOf(it);
      let last = it;
      for (const line of lines.slice(1)) {
        last = { id: uid(), text: line, done: false };
        w.items.splice(++idx, 0, last);
      }
      save();
      renderList(last.id);
    });
    const cb = h('button', {
      type: 'button',
      class: 'cb',
      role: 'checkbox',
      'aria-checked': String(it.done),
      'aria-label': it.text || t('itemPh'),
      onClick: () => {
        it.done = !it.done;
        saveNow();
        renderList();
      },
    }, it.done ? icon('check', 13) : null);
    const rm = iconBtn('x', t('removeItem'), () => {
      w.items = w.items.filter((x) => x !== it);
      save();
      renderList();
    }, { class: 'ed-item-x', size: 16 });
    return h('div', { class: `ed-row${it.done ? ' done' : ''}`, dataset: { id: it.id } }, cb, ta, rm);
  }

  function toggleChecklist() {
    if (w.items) {
      const lines = w.items.map((i) => i.text.trim()).filter(Boolean);
      w.text = [w.text.trim(), ...lines].filter(Boolean).join('\n');
      w.items = null;
      body.value = w.text;
    } else {
      const lines = w.text.split('\n').map((s) => s.replace(/^\s*(?:[-*•]|\[[ xX]?\])\s*/, '').trim()).filter(Boolean);
      w.items = (lines.length ? lines : ['']).map((text) => ({ id: uid(), text, done: false }));
      w.text = '';
      body.value = '';
    }
    saveNow();
    renderBody();
    if (w.items) renderList(w.items[w.items.length - 1].id);
    else body.focus();
  }

  /* ---------- events ---------- */
  title.addEventListener('input', () => {
    w.title = title.value.replace(/\n/g, ' ');
    autoGrow(title);
    save();
  });
  title.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      if (w.items) {
        const first = list.querySelector('textarea');
        if (first) first.focus();
        else addItem(0);
      } else body.focus();
    }
  });
  body.addEventListener('input', () => {
    w.text = body.value;
    autoGrow(body);
    save();
  });
  title.addEventListener('paste', pasteVideo);
  body.addEventListener('paste', pasteVideo);
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      close();
    }
  });
  dlg.addEventListener('cancel', (e) => {
    if (closePopover()) e.preventDefault();
  });
  dlg.addEventListener('mousedown', (e) => {
    if (e.target === dlg) close();
  });

  let closing = false;
  let keepOnClose = false;
  function close({ keep = false } = {}) {
    keepOnClose = keep;
    if (dlg.open) dlg.close();
  }
  dlg.addEventListener('close', () => {
    if (closing) return;
    closing = true;
    closePopover();
    if (!keepOnClose) {
      save.flush();
      if (note && isNew && S.isEmpty(S.getNote(note.id) || note)) {
        S.deleteForever(note.id);
        note = null;
      }
    }
    const focusId = note?.id;
    dlg.remove();
    openDlg = null;
    requestAnimationFrame(() => (focusId && document.querySelector(`.card[data-id="${focusId}"]`))?.focus({ preventScroll: true }));
  });

  document.body.append(dlg);
  openDlg = dlg;
  paint();
  renderBody();
  dlg.showModal();
  if (isNew) title.focus();
  if (play) playVideo();
  return dlg;
}
