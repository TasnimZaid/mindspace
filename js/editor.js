// The note page: rich-text editor, [[links]], checklists, markdown shortcuts,
// focus mode, dictation, reminders, private vault, history and the assistant panel.

import {
  h, icon, esc, debounce, relTime, fmtDateTime, fmtDate, sanitize, toast, modal, confirmDialog, popMenu, download, wordCount, modKey,
} from './util.js';
import {
  getNote, updateNote, createNote, deleteNote, undoDelete, notesInWorkspace, collections, getCollection, collectionColor,
  STAGES, parseNote, backlinksOf, relatedNotes, sealVersion, settings, currentWorkspace, workspaces, linkChip, on, findNoteByTitle,
} from './store.js';
import { assist, kindLabel, mdLiteToHtml, hasKey, modelLabel } from './ai.js';
import { lockContent, unlockContent, reseal, isUnlocked, forget } from './vault.js';
import { go, openNote } from './nav.js';

const TAG_RE = /(?:^|[\s(])#([\p{L}\p{N}_-]{2,40})/gu;
const supportsHighlights = typeof CSS !== 'undefined' && 'highlights' in CSS;

export function renderNote(main, noteId, { onPalette }) {
  const note = getNote(noteId);
  if (!note) {
    main.replaceChildren(
      h('div', { class: 'empty-state' },
        h('h1', {}, 'This note is gone'),
        h('p', {}, 'It may have been deleted, or it belongs to a workspace that no longer exists.'),
        h('button', { class: 'btn primary', onClick: () => go('/today') }, 'Go to Today')),
    );
    return () => {};
  }

  const cleanups = [];
  let workingHtml = note.locked ? null : note.html; // decrypted copy for locked notes
  let activeTab = 'links';
  let recognition = null;

  /* ---------- skeleton ---------- */
  const view = h('section', { class: 'note-view' });
  const scroll = h('div', { class: 'note-scroll' });
  const bar = h('header', { class: 'note-bar' });
  const page = h('div', { class: 'note-page' });
  const context = h('aside', { class: 'context', 'aria-label': 'Note connections and tools' });
  scroll.append(bar, page);
  view.append(scroll, context);
  main.replaceChildren(view);

  const title = h('textarea', { class: 'note-title', rows: 1, placeholder: 'Untitled', dir: 'auto', 'aria-label': 'Note title', spellcheck: 'true' });
  title.value = note.title;
  const meta = h('div', { class: 'note-meta' });
  const editor = h('div', {
    class: 'prose editor', contenteditable: 'true', dir: 'auto', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Note body',
    spellcheck: 'true', 'data-placeholder': 'Start writing. Type [[ to link a note, [] for a task, # for a heading.',
  });
  const toolbar = h('div', { class: 'toolbar', role: 'toolbar', 'aria-label': 'Formatting' });
  const focusFoot = h('div', { class: 'focus-foot' });

  const autoGrow = () => {
    title.style.height = 'auto';
    title.style.height = `${title.scrollHeight}px`;
  };

  /* ---------- saving ---------- */
  const saveNow = async () => {
    const n = getNote(noteId);
    if (!n) return;
    const html = /^(<br>|<p><br><\/p>)?$/.test(editor.innerHTML) ? '' : editor.innerHTML;
    if (n.locked) {
      if (!isUnlocked(noteId)) return;
      workingHtml = html;
      const cipher = await reseal(noteId, html);
      updateNote(noteId, { cipher, title: title.value, updatedAt: Date.now() });
    } else {
      updateNote(noteId, { html, title: title.value });
    }
    status.textContent = 'Saved';
  };
  const save = debounce(saveNow, 450);
  const status = h('span', { class: 'save-status', 'aria-live': 'polite' }, '');
  const markDirty = () => {
    status.textContent = 'Saving…';
    save();
    paintHighlights();
    updateWordCount();
  };
  cleanups.push(() => save.flush());

  /* ---------- bar ---------- */
  function renderBar() {
    const n = getNote(noteId);
    const colSelect = h('select', { class: 'quiet-select', 'aria-label': 'Collection' },
      h('option', { value: '' }, 'No collection'),
      collections(n.workspaceId).map((c) => h('option', { value: c.id, selected: c.id === n.collectionId }, c.name)));
    colSelect.addEventListener('change', () => updateNote(noteId, { collectionId: colSelect.value || null }));
    const stageSelect = h('select', { class: 'quiet-select stage-select', 'aria-label': 'Flow stage' },
      h('option', { value: '' }, 'No stage'),
      STAGES.map((s) => h('option', { value: s.id, selected: s.id === n.stage }, s.label)));
    stageSelect.addEventListener('change', () => {
      updateNote(noteId, { stage: stageSelect.value || null });
      renderMeta();
    });
    const ws = workspaces().find((w) => w.id === n.workspaceId);
    bar.replaceChildren(
      h('button', { class: 'icon-btn only-mobile', 'aria-label': 'Open menu', onClick: () => document.getElementById('app').classList.add('nav-open') }, icon('menu')),
      h('div', { class: 'crumbs' },
        h('span', { class: 'crumb-ws' }, ws?.name || ''),
        h('span', { class: 'crumb-sep', 'aria-hidden': 'true' }, '/'),
        h('span', { class: 'dot', style: { background: collectionColor(n.collectionId) } }),
        colSelect),
      h('div', { class: 'note-actions' },
        status,
        stageSelect,
        h('button', { class: 'icon-btn', title: 'Remind me', 'aria-label': 'Set a reminder', onClick: openReminder }, icon('bell')),
        h('button', { class: 'icon-btn', title: `Focus mode (${modKey} Shift F)`, 'aria-label': 'Focus mode', onClick: toggleFocus }, icon('focus')),
        h('button', { class: 'icon-btn', title: 'More', 'aria-label': 'More actions', onClick: (e) => moreMenu(e.currentTarget) }, icon('more'))),
    );
  }

  /* ---------- meta row ---------- */
  function renderMeta() {
    const n = getNote(noteId);
    const p = parseNote(n);
    const tags = n.locked ? tagsFromHtml(workingHtml || '') : p.tags;
    const items = [];
    if (n.stage) items.push(h('span', { class: `stage-pill s-${n.stage}` }, STAGES.find((s) => s.id === n.stage).label));
    if (n.pinned) items.push(h('span', { class: 'meta-item' }, icon('pin', 14), 'Pinned'));
    if (n.locked) items.push(h('span', { class: 'meta-item' }, icon('lock', 14), 'Locked'));
    if (n.reminder) {
      const due = n.reminder <= Date.now();
      items.push(h('button', { class: `meta-item reminder${due ? ' due' : ''}`, onClick: openReminder }, icon('bell', 14), `${due ? 'Due' : 'Remind'} ${fmtDateTime(n.reminder)}`));
    }
    for (const t of tags) items.push(h('button', { class: 'tag-chip', onClick: () => onPalette(`#${t}`) }, `#${t}`));
    items.push(h('span', { class: 'meta-item muted words' }));
    items.push(h('span', { class: 'meta-item muted' }, `Edited ${relTime(n.updatedAt)}`));
    meta.replaceChildren(...items);
    updateWordCount();
  }
  function updateWordCount() {
    const wc = wordCount(editor.innerText || '');
    const el = meta.querySelector('.words');
    if (el) el.textContent = `${wc} ${wc === 1 ? 'word' : 'words'}`;
    focusFoot.textContent = `${wc} ${wc === 1 ? 'word' : 'words'}`;
  }
  const tagsFromHtml = (html) => {
    const d = document.createElement('div');
    d.innerHTML = html;
    return [...new Set([...d.textContent.matchAll(TAG_RE)].map((m) => m[1].toLowerCase()))];
  };

  /* ---------- toolbar ---------- */
  const exec = (cmd, val = null) => {
    editor.focus();
    document.execCommand(cmd, false, val);
    markDirty();
  };
  const tb = (name, label, fn, extra = {}) => {
    const b = h('button', { class: 'tb', type: 'button', title: label, 'aria-label': label, ...extra }, icon(name, 17));
    b.addEventListener('mousedown', (e) => e.preventDefault()); // keep the editor selection
    b.addEventListener('click', fn);
    return b;
  };
  const block = (tag) => () => {
    const cur = currentBlock();
    exec('formatBlock', cur && cur.tagName === tag.toUpperCase() ? 'p' : tag);
  };
  const boldBtn = tb('bold', `Bold (${modKey} B)`, () => exec('bold'), { 'aria-pressed': 'false' });
  const italicBtn = tb('italic', `Italic (${modKey} I)`, () => exec('italic'), { 'aria-pressed': 'false' });
  const micBtn = tb('mic', 'Dictate', toggleDictation, { 'aria-pressed': 'false' });
  toolbar.append(
    h('div', { class: 'tb-group' }, boldBtn, italicBtn, tb('highlight', 'Highlight', toggleMark)),
    h('div', { class: 'tb-group' }, tb('h1', 'Heading', block('h1')), tb('h2', 'Subheading', block('h2')), tb('quote', 'Quote', block('blockquote')), tb('code', 'Code block', block('pre'))),
    h('div', { class: 'tb-group' }, tb('list', 'Bulleted list', () => exec('insertUnorderedList')), tb('olist', 'Numbered list', () => exec('insertOrderedList')), tb('check', 'Task list', makeChecklist)),
    h('div', { class: 'tb-group' },
      tb('link', 'Link a note ([[)', startLink),
      tb('extract', 'Extract selection to a new note', extractSelection),
      micBtn),
    h('div', { class: 'tb-group tb-end' },
      h('button', { class: 'tb tb-text', type: 'button', onClick: () => showTab('assistant') }, icon('spark', 16), h('span', {}, 'Assistant'))),
  );

  const onSelection = () => {
    if (!editor.contains(document.getSelection()?.anchorNode)) return;
    boldBtn.setAttribute('aria-pressed', String(document.queryCommandState('bold')));
    italicBtn.setAttribute('aria-pressed', String(document.queryCommandState('italic')));
  };
  document.addEventListener('selectionchange', onSelection);
  cleanups.push(() => document.removeEventListener('selectionchange', onSelection));

  /* ---------- editor helpers ---------- */
  function currentBlock() {
    let n = document.getSelection()?.anchorNode;
    while (n && n !== editor) {
      if (n.nodeType === 1 && /^(P|DIV|H1|H2|H3|LI|BLOCKQUOTE|PRE)$/.test(n.tagName)) return n;
      n = n.parentNode;
    }
    return null;
  }
  function currentLi() {
    let n = document.getSelection()?.anchorNode;
    while (n && n !== editor) {
      if (n.nodeType === 1 && n.tagName === 'LI') return n;
      n = n.parentNode;
    }
    return null;
  }
  function makeChecklist() {
    editor.focus();
    const li0 = currentLi();
    if (li0?.parentElement.classList.contains('checklist')) {
      exec('insertUnorderedList');
      return;
    }
    if (!li0 || li0.parentElement.tagName !== 'UL') document.execCommand('insertUnorderedList');
    const ul = currentLi()?.parentElement;
    if (ul) {
      liftList(ul);
      ul.classList.add('checklist');
      ul.querySelectorAll(':scope > li').forEach((l) => {
        if (!l.dataset.checked) l.dataset.checked = 'false';
      });
    }
    markDirty();
  }
  // Chrome sometimes builds <p><ul>…</ul></p>; lift the list out, keeping the caret.
  function liftList(list) {
    const p = list?.parentElement;
    if (!p || p === editor || p.tagName !== 'P') return;
    const sel = document.getSelection();
    const r = sel.rangeCount ? sel.getRangeAt(0) : null;
    const node = r?.startContainer;
    const off = r?.startOffset;
    p.replaceWith(...p.childNodes);
    if (node && editor.contains(node)) {
      const nr = document.createRange();
      nr.setStart(node, off);
      nr.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nr);
    }
  }
  // Text typed straight into the editor root gets a paragraph, so block shortcuts work.
  function ensureBlock() {
    const sel = document.getSelection();
    const n = sel?.anchorNode;
    if (!n || !editor.contains(n) || currentBlock()) return;
    if (n === editor || n.parentNode === editor) document.execCommand('formatBlock', false, 'p');
  }
  function toggleMark() {
    editor.focus();
    const sel = document.getSelection();
    let n = sel.anchorNode;
    while (n && n !== editor) {
      if (n.nodeType === 1 && n.tagName === 'MARK') {
        n.replaceWith(...n.childNodes);
        markDirty();
        return;
      }
      n = n.parentNode;
    }
    if (sel.isCollapsed) {
      toast('Select some text to highlight it.');
      return;
    }
    const d = document.createElement('div');
    d.append(sel.getRangeAt(0).cloneContents());
    exec('insertHTML', `<mark>${sanitize(d.innerHTML)}</mark>`);
  }
  function placeCaretAfter(node) {
    const r = document.createRange();
    r.setStartAfter(node);
    r.collapse(true);
    const sel = document.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
  }
  function chipNode(n) {
    const t = document.createElement('template');
    t.innerHTML = linkChip(n);
    return t.content.firstChild;
  }

  /* ---------- markdown shortcuts ---------- */
  function shortcut() {
    const sel = document.getSelection();
    if (!sel.isCollapsed || sel.anchorNode?.nodeType !== 3) return false;
    const blk = currentBlock() || editor;
    if (blk.tagName === 'LI' || blk.tagName === 'PRE') return false;
    const pre = document.createRange();
    pre.setStart(blk, 0);
    pre.setEnd(sel.anchorNode, sel.anchorOffset);
    const before = pre.toString();
    const rules = [
      [/^#\s$/, () => document.execCommand('formatBlock', false, 'h1')],
      [/^##\s$/, () => document.execCommand('formatBlock', false, 'h2')],
      [/^###\s$/, () => document.execCommand('formatBlock', false, 'h3')],
      [/^[-*]\s$/, () => { document.execCommand('insertUnorderedList'); liftList(currentLi()?.parentElement); }],
      [/^1[.)]\s$/, () => { document.execCommand('insertOrderedList'); liftList(currentLi()?.parentElement); }],
      [/^\[\s?\]\s$/, () => makeChecklist()],
      [/^>\s$/, () => document.execCommand('formatBlock', false, 'blockquote')],
      [/^```$/, () => document.execCommand('formatBlock', false, 'pre')],
    ];
    for (const [re, fn] of rules) {
      if (re.test(before)) {
        sel.removeAllRanges();
        sel.addRange(pre);
        document.execCommand('delete');
        fn();
        return true;
      }
    }
    return false;
  }

  /* ---------- [[ link autocomplete ---------- */
  let ac = null; // {query, el, items, index}
  function detectLinkTrigger() {
    const sel = document.getSelection();
    if (!sel.isCollapsed || sel.anchorNode?.nodeType !== 3) return closeAc();
    const text = sel.anchorNode.textContent.slice(0, sel.anchorOffset);
    const m = text.match(/\[\[([^[\]\n]{0,48})$/);
    if (!m) return closeAc();
    openAc(m[1]);
  }
  function openAc(query) {
    const q = query.trim().toLowerCase();
    const pool = notesInWorkspace().filter((n) => n.id !== noteId);
    const matches = pool
      .filter((n) => !q || n.title.toLowerCase().includes(q))
      .sort((a, b) => (a.title.toLowerCase().startsWith(q) ? -1 : 0) - (b.title.toLowerCase().startsWith(q) ? -1 : 0) || b.updatedAt - a.updatedAt)
      .slice(0, 7);
    const items = matches.map((n) => ({ note: n }));
    if (q && !pool.some((n) => n.title.toLowerCase() === q)) items.push({ create: query.trim() });
    if (!ac) {
      ac = { el: h('div', { class: 'suggest', role: 'listbox', 'aria-label': 'Link to note' }), index: 0 };
      document.body.append(ac.el);
    }
    ac.query = query;
    ac.items = items;
    ac.index = Math.min(ac.index, Math.max(0, items.length - 1));
    ac.el.replaceChildren(
      ...(items.length
        ? items.map((it, i) => {
            const b = h('button', { type: 'button', role: 'option', 'aria-selected': String(i === ac.index) },
              it.note ? h('span', { class: 'dot', style: { background: collectionColor(it.note.collectionId) } }) : icon('plus', 14),
              h('span', { dir: 'auto' }, it.note ? it.note.title || 'Untitled' : `Create “${it.create}”`));
            b.addEventListener('mousedown', (e) => {
              e.preventDefault();
              chooseAc(i);
            });
            return b;
          })
        : [h('p', { class: 'suggest-empty' }, 'Type a title to link or create a note')]),
    );
    const sel = document.getSelection();
    const r = sel.getRangeAt(0).cloneRange();
    let rect = r.getBoundingClientRect();
    if (!rect.width && !rect.height) {
      const node = sel.anchorNode;
      const rr = document.createRange();
      rr.setStart(node, Math.max(0, sel.anchorOffset - 1));
      rr.setEnd(node, sel.anchorOffset);
      rect = rr.getBoundingClientRect();
    }
    ac.el.style.left = `${Math.min(window.innerWidth - 300, rect.left)}px`;
    ac.el.style.top = `${rect.bottom + 6}px`;
  }
  function closeAc() {
    ac?.el.remove();
    ac = null;
  }
  function chooseAc(i) {
    const it = ac?.items[i];
    if (!it) return;
    let target = it.note;
    if (it.create) {
      target = findNoteByTitle(it.create) || createNote({ title: it.create, collectionId: getNote(noteId).collectionId });
      toast(`Created “${target.title}”`);
    }
    const sel = document.getSelection();
    const node = sel.anchorNode;
    const off = sel.anchorOffset;
    const r = document.createRange();
    r.setStart(node, off - (ac.query.length + 2));
    r.setEnd(node, off);
    r.deleteContents();
    const space = document.createTextNode('\u00a0');
    r.insertNode(space);
    const chip = chipNode(target);
    r.insertNode(chip);
    placeCaretAfter(space);
    closeAc();
    markDirty();
  }
  function startLink() {
    editor.focus();
    document.execCommand('insertText', false, '[[');
    detectLinkTrigger();
  }
  cleanups.push(closeAc);

  /* ---------- extract to note ---------- */
  function extractSelection() {
    const sel = document.getSelection();
    if (sel.isCollapsed || !editor.contains(sel.anchorNode)) {
      toast('Select the text you want to move into its own note.');
      return;
    }
    const text = sel.toString().trim();
    const d = document.createElement('div');
    d.append(sel.getRangeAt(0).cloneContents());
    const firstLine = text.split(/\n/)[0];
    const short = firstLine.length <= 70;
    const parent = getNote(noteId);
    const n = createNote({
      title: short ? firstLine : `${firstLine.slice(0, 60).replace(/\s+\S*$/, '')}…`,
      html: `${short && !text.includes('\n') ? '' : sanitize(d.innerHTML)}<p>From ${linkChip(parent)}</p>`,
      collectionId: parent.collectionId,
      stage: 'idea',
    });
    editor.focus();
    const r = sel.getRangeAt(0);
    r.deleteContents();
    const chip = chipNode(n);
    r.insertNode(chip);
    placeCaretAfter(chip);
    markDirty();
    toast(`Moved to a new note: “${n.title}”`, { action: 'Open', onAction: () => openNote(n.id) });
  }

  /* ---------- dictation ---------- */
  function toggleDictation() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      toast('Dictation needs Chrome, Edge or Safari.');
      return;
    }
    if (recognition) {
      recognition.stop();
      return;
    }
    editor.focus();
    recognition = new SR();
    recognition.lang = settings().dictationLang || 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    const pill = h('div', { class: 'dictation-pill', role: 'status' }, h('span', { class: 'rec-dot' }), h('span', { class: 'interim' }, 'Listening…'));
    page.append(pill);
    micBtn.setAttribute('aria-pressed', 'true');
    recognition.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          editor.focus();
          document.execCommand('insertText', false, `${r[0].transcript.trim()} `);
          markDirty();
        } else interim += r[0].transcript;
      }
      pill.querySelector('.interim').textContent = interim || 'Listening…';
    };
    recognition.onerror = (e) => {
      if (e.error === 'not-allowed') toast('Microphone access is blocked. Allow it in the browser’s site settings.');
      else if (e.error !== 'aborted' && e.error !== 'no-speech') toast(`Dictation stopped: ${e.error}`);
    };
    recognition.onend = () => {
      pill.remove();
      micBtn.setAttribute('aria-pressed', 'false');
      recognition = null;
    };
    recognition.start();
  }
  cleanups.push(() => recognition?.abort());

  /* ---------- editor events ---------- */
  editor.addEventListener('input', (e) => {
    if (e.inputType === 'insertText') {
      ensureBlock();
      if (e.data === ' ' || e.data === '\u00a0' || e.data === '`') shortcut();
    }
    if (e.inputType === 'insertParagraph') {
      const li = currentLi();
      if (li?.parentElement.classList.contains('checklist') && !li.textContent.trim()) li.dataset.checked = 'false';
    }
    editor.querySelectorAll('ul.checklist > li:not([data-checked])').forEach((l) => (l.dataset.checked = 'false'));
    detectLinkTrigger();
    markDirty();
  });
  editor.addEventListener('keydown', (e) => {
    if (ac && ac.items.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        ac.index = (ac.index + (e.key === 'ArrowDown' ? 1 : -1) + ac.items.length) % ac.items.length;
        openAc(ac.query);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        chooseAc(ac.index);
        return;
      }
    }
    if (e.key === 'Escape' && ac) {
      e.preventDefault();
      closeAc();
    }
  });
  editor.addEventListener('click', (e) => {
    const link = e.target.closest('a.wikilink');
    if (link) {
      e.preventDefault();
      const id = link.dataset.noteId;
      if (getNote(id)) openNote(id);
      else toast('That note was deleted. Remove the link or undo the delete.');
      return;
    }
    const ext = e.target.closest('a[href]');
    if (ext && (e.ctrlKey || e.metaKey)) {
      window.open(ext.href, '_blank', 'noopener');
      return;
    }
    const li = e.target.closest('ul.checklist > li');
    if (li && e.target === li) {
      const r = li.getBoundingClientRect();
      const rtl = getComputedStyle(li).direction === 'rtl';
      const x = rtl ? r.right - e.clientX : e.clientX - r.left;
      if (x < 30) {
        li.dataset.checked = li.dataset.checked === 'true' ? 'false' : 'true';
        markDirty();
      }
    }
  });
  editor.addEventListener('paste', (e) => {
    e.preventDefault();
    const html = e.clipboardData.getData('text/html');
    const text = e.clipboardData.getData('text/plain');
    if (html) document.execCommand('insertHTML', false, sanitize(html));
    else document.execCommand('insertText', false, text);
  });
  editor.addEventListener('blur', () => setTimeout(closeAc, 150));

  title.addEventListener('input', () => {
    autoGrow();
    markDirty();
  });
  title.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      editor.focus();
      const r = document.createRange();
      r.selectNodeContents(editor);
      r.collapse(true);
      document.getSelection().removeAllRanges();
      document.getSelection().addRange(r);
    }
  });

  /* ---------- highlights (tags + search terms) without touching the DOM ---------- */
  const findTerms = (sessionStorage.getItem('ms.find') || '')
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2 && !/^(the|and|was|that|what|from|last|this|week|month|year|idea|ideas|wrote|about|with|tasks?)$/.test(w));
  sessionStorage.removeItem('ms.find');
  const paintHighlights = debounce(() => {
    if (!supportsHighlights) return;
    const tagRanges = [];
    const findRanges = [];
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const t = node.textContent;
      for (const m of t.matchAll(TAG_RE)) {
        const start = m.index + m[0].indexOf('#');
        const r = new Range();
        r.setStart(node, start);
        r.setEnd(node, start + m[1].length + 1);
        tagRanges.push(r);
      }
      const lower = t.toLowerCase();
      for (const w of findTerms) {
        let i = lower.indexOf(w);
        while (i >= 0) {
          const r = new Range();
          r.setStart(node, i);
          r.setEnd(node, i + w.length);
          findRanges.push(r);
          i = lower.indexOf(w, i + w.length);
        }
      }
    }
    CSS.highlights.set('ms-tag', new Highlight(...tagRanges));
    CSS.highlights.set('ms-find', new Highlight(...findRanges));
  }, 120);
  cleanups.push(() => {
    if (supportsHighlights) {
      CSS.highlights.delete('ms-tag');
      CSS.highlights.delete('ms-find');
    }
  });

  /* ---------- focus mode ---------- */
  const app = document.getElementById('app');
  function toggleFocus(force) {
    const on = typeof force === 'boolean' ? force : !app.classList.contains('focus');
    app.classList.toggle('focus', on);
    if (on) {
      editor.focus();
      toast('Focus mode. Press Esc to leave.', { timeout: 2200 });
    }
  }
  const focusKeys = (e) => {
    if (e.key === 'Escape' && app.classList.contains('focus') && !document.querySelector('dialog[open]')) toggleFocus(false);
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFocus();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      save.flush();
    }
  };
  document.addEventListener('keydown', focusKeys);
  cleanups.push(() => {
    document.removeEventListener('keydown', focusKeys);
    app.classList.remove('focus');
  });

  /* ---------- reminders ---------- */
  function openReminder() {
    const n = getNote(noteId);
    const toLocal = (ts) => {
      const d = new Date(ts);
      const p = (x) => String(x).padStart(2, '0');
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
    };
    const at = (days, hour = 9) => {
      const d = new Date(Date.now() + days * 864e5);
      d.setHours(hour, 0, 0, 0);
      return d.getTime();
    };
    const input = h('input', { type: 'datetime-local', class: 'field', value: toLocal(n.reminder || at(1)) });
    const set = (ts) => {
      updateNote(noteId, { reminder: ts });
      if (ts && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
      renderMeta();
      close();
      toast(ts ? `Reminder set for ${fmtDateTime(ts)}` : 'Reminder removed');
    };
    const { close } = modal({
      title: 'Remind me about this note',
      body: h('div', { class: 'stack' },
        h('div', { class: 'quick-picks' },
          h('button', { class: 'btn', onClick: () => set(at(1)) }, 'Tomorrow morning'),
          h('button', { class: 'btn', onClick: () => set(at(7)) }, 'Next week'),
          h('button', { class: 'btn', onClick: () => set(at(30)) }, 'In a month')),
        h('label', { class: 'field-label' }, 'Or pick a date and time', input),
        h('p', { class: 'muted small' }, 'Due notes show on the Today page. If you allow notifications, you’ll also get one while MindSpace is open.')),
      actions: [
        n.reminder ? h('button', { class: 'btn', onClick: () => set(null) }, 'Remove reminder') : null,
        h('button', { class: 'btn primary', onClick: () => input.value && set(new Date(input.value).getTime()) }, 'Set reminder'),
      ],
    });
  }

  /* ---------- more menu ---------- */
  function moreMenu(anchor) {
    const n = getNote(noteId);
    popMenu(anchor, [
      { label: n.pinned ? 'Unpin' : 'Pin to top', icon: 'pin', onClick: () => { updateNote(noteId, { pinned: !n.pinned }); renderMeta(); } },
      { label: 'History', icon: 'history', onClick: () => showTab('history') },
      { label: 'Move to workspace…', icon: 'folder', onClick: moveWorkspace },
      n.locked
        ? { label: 'Remove lock', icon: 'unlock', onClick: removeLock }
        : { label: 'Lock with passphrase…', icon: 'lock', onClick: lockNote },
      n.locked && isUnlocked(noteId) ? { label: 'Lock now', icon: 'lock', onClick: () => { save.flush(); forget(noteId); renderNote(main, noteId, { onPalette }); } } : null,
      { label: 'Export as Markdown', icon: 'download', onClick: exportMd },
      'sep',
      { label: 'Delete note', icon: 'trash', danger: true, onClick: removeNote },
    ].filter(Boolean));
  }

  function moveWorkspace() {
    const n = getNote(noteId);
    const sel = h('select', { class: 'field' }, workspaces().map((w) => h('option', { value: w.id, selected: w.id === n.workspaceId }, w.name)));
    const { close } = modal({
      title: 'Move note to another workspace',
      body: h('label', { class: 'field-label' }, 'Workspace', sel),
      actions: [h('button', { class: 'btn primary', onClick: () => {
        if (sel.value !== n.workspaceId) {
          updateNote(noteId, { workspaceId: sel.value, collectionId: null });
          toast(`Moved to ${workspaces().find((w) => w.id === sel.value).name}`);
          renderBar();
        }
        close();
      } }, 'Move note')],
    });
  }

  async function removeNote() {
    save.flush();
    const n = getNote(noteId);
    deleteNote(noteId);
    go('/today');
    toast(`Deleted “${n.title || 'Untitled'}”`, { action: 'Undo', onAction: () => { const r = undoDelete(); if (r) openNote(r.id); }, timeout: 7000 });
  }

  function exportMd() {
    const n = getNote(noteId);
    const md = htmlToMarkdown(editor.innerHTML);
    download(`${(n.title || 'note').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60)}.md`, `# ${n.title}\n\n${md}\n`, 'text/markdown');
  }

  function lockNote() {
    const p1 = h('input', { type: 'password', class: 'field', autocomplete: 'new-password', minlength: 6 });
    const p2 = h('input', { type: 'password', class: 'field', autocomplete: 'new-password' });
    const err = h('p', { class: 'error', hidden: true });
    const { close } = modal({
      title: 'Lock this note',
      body: h('div', { class: 'stack' },
        h('p', { class: 'modal-text' }, 'The note’s text is encrypted in your browser with this passphrase. The title stays visible. If you forget the passphrase, the text cannot be recovered. Earlier versions of this note are deleted.'),
        h('label', { class: 'field-label' }, 'Passphrase (at least 6 characters)', p1),
        h('label', { class: 'field-label' }, 'Type it again', p2),
        err),
      actions: [h('button', { class: 'btn primary', onClick: async () => {
        if (p1.value.length < 6) {
          err.hidden = false;
          err.textContent = 'Use at least 6 characters.';
          return;
        }
        if (p1.value !== p2.value) {
          err.hidden = false;
          err.textContent = 'The two passphrases are different.';
          return;
        }
        save.flush();
        const html = editor.innerHTML;
        const cipher = await lockContent(noteId, p1.value, html);
        workingHtml = html;
        updateNote(noteId, { locked: true, cipher, html: '', versions: [] }, { snapshot: false });
        close();
        renderMeta();
        toast('Note locked. It stays open until you reload or choose Lock now.');
      } }, 'Lock note')],
    });
    p1.focus();
  }

  async function removeLock() {
    if (!isUnlocked(noteId)) {
      toast('Unlock the note first.');
      return;
    }
    const ok = await confirmDialog({ title: 'Remove the lock?', message: 'The text will be stored unencrypted in this browser again.', confirm: 'Remove lock' });
    if (!ok) return;
    save.flush();
    const html = editor.innerHTML;
    forget(noteId);
    updateNote(noteId, { locked: false, cipher: null, html });
    workingHtml = html;
    renderMeta();
    toast('Lock removed');
  }

  /* ---------- context panel ---------- */
  const tabs = [
    { id: 'links', label: 'Connections' },
    { id: 'history', label: 'History' },
    { id: 'assistant', label: 'Assistant' },
  ];
  const tabBar = h('div', { class: 'tabs', role: 'tablist' });
  const tabBody = h('div', { class: 'tab-body', role: 'tabpanel' });
  context.append(tabBar, tabBody);
  function showTab(id) {
    activeTab = id;
    if (window.matchMedia('(max-width: 1100px)').matches) context.scrollIntoView({ behavior: 'smooth', block: 'start' });
    renderContext();
  }
  function renderContext() {
    tabBar.replaceChildren(...tabs.map((t) => h('button', {
      role: 'tab', class: 'tab', 'aria-selected': String(t.id === activeTab),
      onClick: () => { activeTab = t.id; renderContext(); },
    }, t.label)));
    if (activeTab === 'links') renderLinks();
    else if (activeTab === 'history') renderHistory();
    else renderAssistant();
  }

  function noteRow(n, sub, extra) {
    return h('div', { class: 'ctx-row' },
      h('button', { class: 'ctx-link', onClick: () => openNote(n.id) },
        h('span', { class: 'dot', style: { background: collectionColor(n.collectionId) } }),
        h('span', { class: 'ctx-title', dir: 'auto' }, n.title || 'Untitled')),
      sub ? h('p', { class: 'ctx-sub', dir: 'auto' }, sub) : null,
      extra || null);
  }

  function renderLinks() {
    const n = getNote(noteId);
    const back = backlinksOf(noteId);
    const outIds = n.locked ? [] : parseNote(n).links;
    const out = outIds.map(getNote).filter(Boolean);
    const related = n.locked ? [] : relatedNotes(noteId, 5);
    const sec = (titleText, count, body, help) => h('section', { class: 'ctx-sec' },
      h('h3', {}, titleText, count != null ? h('span', { class: 'count' }, String(count)) : null),
      help ? h('p', { class: 'ctx-help' }, help) : null,
      body);
    tabBody.replaceChildren(
      sec('Backlinks', back.length,
        back.length ? back.map((b) => noteRow(b, contextSnippet(b, noteId))) : h('p', { class: 'ctx-empty' }, 'No notes link here yet. Type [[ in another note to link to this one.')),
      sec('Links from this note', out.length,
        out.length ? out.map((o) => noteRow(o)) : h('p', { class: 'ctx-empty' }, 'Type [[ to link a note.')),
      sec('Suggested connections', null,
        related.length
          ? related.map((r) => noteRow(r.note, r.why.length ? `Both mention ${r.why.map((w) => `“${w}”`).join(', ')}` : null,
              h('button', { class: 'btn small', onClick: () => linkTo(r.note) }, icon('link', 14), 'Link')))
          : h('p', { class: 'ctx-empty' }, n.locked ? 'Suggestions are off for locked notes.' : 'Write a little more and similar notes will appear here.'),
        'Notes that use similar words but aren’t linked yet.'),
    );
  }

  function contextSnippet(fromNote, toId) {
    if (fromNote.locked) return null;
    const d = document.createElement('div');
    d.innerHTML = fromNote.html;
    const a = d.querySelector(`a.wikilink[data-note-id="${CSS.escape(toId)}"]`);
    const blk = a?.closest('p,li,h1,h2,h3,blockquote');
    const t = (blk || a)?.textContent.trim();
    return t ? (t.length > 120 ? `${t.slice(0, 118)}…` : t) : null;
  }

  function linkTo(target) {
    const last = editor.lastElementChild;
    const chip = linkChip(target);
    if (last && last.tagName === 'P' && last.dataset.related === 'true') last.insertAdjacentHTML('beforeend', `, ${chip}`);
    else editor.insertAdjacentHTML('beforeend', `<p data-related="true">Related: ${chip}</p>`);
    markDirty();
    save.flush();
    renderContext();
    toast(`Linked to “${target.title}”`);
  }

  function renderHistory() {
    const n = getNote(noteId);
    if (n.locked) {
      tabBody.replaceChildren(h('p', { class: 'ctx-empty' }, 'History is off while a note is locked, so no unencrypted copies are kept.'));
      return;
    }
    const versions = [...n.versions].reverse();
    if (!versions.length) {
      tabBody.replaceChildren(h('p', { class: 'ctx-empty' }, 'Versions appear here as you write. Edits within a few minutes are grouped together.'));
      return;
    }
    const maxWords = Math.max(1, ...versions.map((v) => v.words || 0));
    tabBody.replaceChildren(
      h('p', { class: 'ctx-help' }, `${versions.length} ${versions.length === 1 ? 'version' : 'versions'}. Bars show how long the note was at each point.`),
      h('ol', { class: 'history' },
        versions.map((v, i) => {
          const prev = versions[i + 1];
          const delta = prev ? (v.words || 0) - (prev.words || 0) : null;
          return h('li', { class: i === 0 ? 'current' : '' },
            h('div', { class: 'hist-head' },
              h('span', { class: 'hist-when' }, i === 0 ? 'Latest' : fmtDateTime(v.at)),
              h('span', { class: 'hist-words' }, `${v.words || 0} words${delta ? ` (${delta > 0 ? '+' : ''}${delta})` : ''}`)),
            h('div', { class: 'hist-bar' }, h('span', { style: { width: `${Math.max(3, ((v.words || 0) / maxWords) * 100)}%` } })),
            i > 0 ? h('button', { class: 'btn small', onClick: () => previewVersion(v) }, 'View') : h('span', { class: 'muted small' }, relTime(v.at)));
        })),
    );
  }

  function previewVersion(v) {
    const { close } = modal({
      title: `Version from ${fmtDateTime(v.at)}`,
      wide: true,
      body: h('div', {}, h('h2', { class: 'preview-title', dir: 'auto' }, v.title || 'Untitled'), h('div', { class: 'prose preview', dir: 'auto', html: sanitize(v.html) })),
      actions: [h('button', { class: 'btn primary', onClick: () => {
        save.flush();
        sealVersion(noteId);
        updateNote(noteId, { html: v.html, title: v.title });
        close();
        renderNote(main, noteId, { onPalette });
        toast('Version restored. The text you replaced is saved in History.');
      } }, 'Restore this version')],
    });
  }

  let assistAbort = null;
  function renderAssistant() {
    const out = h('div', { class: 'assist-out', 'aria-live': 'polite' });
    const btn = (kind, label, ic) => h('button', { class: 'assist-btn', onClick: () => runAssist(kind, out) }, icon(ic, 16), h('span', {}, label));
    tabBody.replaceChildren(
      h('p', { class: 'ctx-help' }, hasKey() ? `Using ${modelLabel()} with your API key.` : 'Running offline in your browser. Add a Claude API key in Settings for written summaries and plans.'),
      h('div', { class: 'assist-grid' },
        btn('summarize', 'Summarize', 'note'),
        btn('expand', 'Expand idea', 'spark'),
        btn('tags', 'Suggest tags', 'highlight'),
        btn('tasks', 'Find tasks', 'check')),
      out,
    );
  }

  async function runAssist(kind, out) {
    const n = getNote(noteId);
    const text = editor.innerText.trim();
    if (!text && !title.value.trim()) {
      out.replaceChildren(h('p', { class: 'ctx-empty' }, 'Write something first, even one sentence.'));
      return;
    }
    assistAbort?.abort();
    assistAbort = new AbortController();
    const body = h('div', { class: 'prose small' }, h('p', { class: 'muted' }, hasKey() ? 'Asking Claude…' : 'Working…'));
    const head = h('div', { class: 'assist-head' }, h('strong', {}, kindLabel(kind)));
    out.replaceChildren(head, body);
    let res;
    try {
      res = await assist(kind, n.title, text, { signal: assistAbort.signal, onText: (t) => (body.innerHTML = mdLiteToHtml(t)) });
    } catch {
      return;
    }
    head.append(h('span', { class: `source ${res.source}` }, res.source === 'claude' ? modelLabel() : 'Offline'));
    if (res.error) out.insertBefore(h('p', { class: 'error' }, `${res.error} Showing the offline result instead.`), body);
    const clean = res.text.trim();
    if (kind === 'tasks' && /^none\.?$/i.test(clean)) {
      body.replaceChildren(h('p', { class: 'ctx-empty' }, 'No action items found in this note.'));
      return;
    }
    const html = kind === 'tags' ? null : mdLiteToHtml(clean);
    if (kind === 'tags') {
      const tags = [...new Set((clean.match(/#[\p{L}\p{N}_-]+/gu) || []).map((t) => t.toLowerCase()))];
      body.replaceChildren(h('div', { class: 'tag-row' }, tags.map((t) => h('span', { class: 'tag-chip static' }, t))));
      out.append(h('div', { class: 'assist-actions' },
        h('button', { class: 'btn primary small', onClick: () => {
          const existing = tagsFromHtml(editor.innerHTML).map((t) => `#${t}`);
          const add = tags.filter((t) => !existing.includes(t));
          if (!add.length) return toast('Those tags are already in the note.');
          editor.insertAdjacentHTML('beforeend', `<p>${esc(add.join(' '))}</p>`);
          markDirty();
          renderMeta();
          toast(`Added ${add.length} ${add.length === 1 ? 'tag' : 'tags'}`);
        } }, 'Add tags to note')));
      return;
    }
    body.innerHTML = html;
    out.append(h('div', { class: 'assist-actions' },
      h('button', { class: 'btn primary small', onClick: () => {
        const label = { summarize: 'Summary', expand: 'Developing this idea', tasks: 'Next steps' }[kind];
        editor.insertAdjacentHTML('beforeend', `<h2>${label}</h2>${html}`);
        markDirty();
        editor.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        toast('Added to the end of the note');
      } }, 'Add to note'),
      h('button', { class: 'btn small', onClick: async () => {
        await navigator.clipboard.writeText(clean);
        toast('Copied');
      } }, 'Copy')));
  }
  cleanups.push(() => assistAbort?.abort());

  /* ---------- locked view ---------- */
  function renderLocked() {
    const pass = h('input', { type: 'password', class: 'field', autocomplete: 'current-password', 'aria-label': 'Passphrase' });
    const err = h('p', { class: 'error', hidden: true }, 'That passphrase doesn’t open this note.');
    const tryUnlock = async () => {
      try {
        workingHtml = await unlockContent(noteId, pass.value, getNote(noteId).cipher);
        renderUnlocked();
      } catch {
        err.hidden = false;
        pass.select();
      }
    };
    pass.addEventListener('keydown', (e) => e.key === 'Enter' && tryUnlock());
    page.replaceChildren(
      title,
      meta,
      h('div', { class: 'locked-card' },
        icon('lock', 28),
        h('h2', {}, 'This note is locked'),
        h('p', {}, 'Enter the passphrase to read and edit it. It stays unlocked until you reload the page.'),
        h('div', { class: 'unlock-row' }, pass, h('button', { class: 'btn primary', onClick: tryUnlock }, 'Unlock')),
        err),
    );
    title.readOnly = true;
    renderMeta();
    setTimeout(() => pass.focus(), 50);
  }

  function renderUnlocked() {
    title.readOnly = false;
    editor.innerHTML = refreshChips(sanitize(workingHtml ?? getNote(noteId).html)) || '<p><br></p>';
    page.replaceChildren(title, meta, toolbar, editor, focusFoot);
    renderMeta();
    paintHighlights();
    requestAnimationFrame(autoGrow);
  }

  function refreshChips(html) {
    const d = document.createElement('div');
    d.innerHTML = html;
    d.querySelectorAll('a.wikilink').forEach((a) => {
      const t = getNote(a.dataset.noteId);
      a.classList.toggle('broken', !t);
      if (t) a.textContent = t.title || 'Untitled';
      a.setAttribute('contenteditable', 'false');
    });
    return d.innerHTML;
  }

  /* ---------- first paint ---------- */
  document.execCommand('defaultParagraphSeparator', false, 'p');
  renderBar();
  if (note.locked && !isUnlocked(noteId)) renderLocked();
  else if (note.locked) {
    // Unlocked earlier this session: decrypt again with the cached key.
    import('./vault.js').then(async (v) => {
      workingHtml = (await v.decryptWithSession(noteId, note.cipher)) ?? '';
      renderUnlocked();
    });
  } else renderUnlocked();
  renderContext();
  if (!note.title && !note.html) {
    if (title.isConnected) title.focus();
    setTimeout(() => document.activeElement !== editor && title.focus(), 30);
  }

  // Keep the context panel fresh when other notes change.
  const refreshCtx = debounce(() => {
    if (!getNote(noteId)) return;
    renderContext();
  }, 600);
  cleanups.push(on((evt) => {
    if (evt.type === 'note:update' && evt.id === noteId && activeTab === 'assistant') return;
    if (evt.type === 'note:update' && evt.id === noteId) {
      if (activeTab === 'history') refreshCtx();
      return;
    }
    refreshCtx();
  }));

  return () => cleanups.forEach((fn) => fn());
}

/** Minimal HTML → Markdown for export. */
export function htmlToMarkdown(html) {
  const d = document.createElement('div');
  d.innerHTML = html;
  const walk = (node, ctx = {}) => {
    if (node.nodeType === 3) return node.textContent.replace(/\u00a0/g, ' ');
    if (node.nodeType !== 1) return '';
    const kids = () => [...node.childNodes].map((c) => walk(c, ctx)).join('');
    switch (node.tagName) {
      case 'H1': return `\n## ${kids()}\n\n`;
      case 'H2': return `\n### ${kids()}\n\n`;
      case 'H3': return `\n#### ${kids()}\n\n`;
      case 'P': case 'DIV': return `${kids()}\n\n`;
      case 'BR': return '\n';
      case 'B': case 'STRONG': return `**${kids()}**`;
      case 'I': case 'EM': return `*${kids()}*`;
      case 'MARK': return `==${kids()}==`;
      case 'CODE': return `\`${kids()}\``;
      case 'PRE': return `\n\`\`\`\n${node.textContent}\n\`\`\`\n\n`;
      case 'BLOCKQUOTE': return `> ${kids().trim().replace(/\n/g, '\n> ')}\n\n`;
      case 'A': return node.classList.contains('wikilink') ? `[[${node.textContent}]]` : `[${kids()}](${node.getAttribute('href') || ''})`;
      case 'UL': case 'OL': {
        const check = node.classList.contains('checklist');
        return `${[...node.children].map((li, i) => {
          const mark = check ? `- [${li.dataset.checked === 'true' ? 'x' : ' '}] ` : node.tagName === 'OL' ? `${i + 1}. ` : '- ';
          return `${mark}${walk(li).trim()}`;
        }).join('\n')}\n\n`;
      }
      default: return kids();
    }
  };
  return walk(d).replace(/\n{3,}/g, '\n\n').trim();
}
