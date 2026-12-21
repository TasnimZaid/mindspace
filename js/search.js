// Recall: plain-language search ("ideas from last month", "#reading", "tasks this week")
// and the Ctrl K palette, with an optional "Ask Claude" answer over the top matches.

import { h, esc, icon, DAY, startOfDay, startOfWeek, startOfMonth, relTime, debounce } from './util.js';
import { notesInWorkspace, parseNote, getCollection, collectionColor, STAGES, getIndex, currentWorkspace } from './store.js';
import { tokenize } from './text.js';
import { hasKey, askNotes, mdLiteToHtml, modelLabel } from './ai.js';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const STAGE_WORDS = {
  idea: 'idea', ideas: 'idea',
  shaping: 'shaping', developing: 'shaping',
  doing: 'doing', 'in progress': 'doing', 'working on': 'doing',
  done: 'done', finished: 'done', completed: 'done',
};
const FILLER = new Set(
  'what was that which where when did do i me my wrote write written note notes about the a an from in on of for to with it is find show all some something thing those these any have had there ago remember called anything search look looking whats what\'s'.split(' '),
);

/** Turn a plain question into filters + search terms. */
export function parseQuery(raw, now = Date.now()) {
  let q = ` ${raw.toLowerCase().trim()} `;
  const chips = [];
  let from = null;
  let to = null;
  let stage = null;
  let tasksOnly = false;
  const tags = [];

  const take = (re, fn) => {
    q = q.replace(re, (...m) => {
      fn(...m);
      return ' ';
    });
  };

  take(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu, (m, t) => {
    tags.push(t);
    chips.push(`#${t}`);
  });

  const sod = startOfDay(now);
  const range = (f, t, label) => {
    if (from !== null) return;
    from = f;
    to = t;
    chips.push(label);
  };
  take(/\b(today)\b/, () => range(sod, now + 1, 'Today'));
  take(/\b(yesterday)\b/, () => range(sod - DAY, sod, 'Yesterday'));
  take(/\b(this week)\b/, () => range(startOfWeek(now), now + 1, 'This week'));
  take(/\b(last week)\b/, () => range(startOfWeek(now) - 7 * DAY, startOfWeek(now), 'Last week'));
  take(/\b(this month)\b/, () => range(startOfMonth(now), now + 1, 'This month'));
  take(/\b(last month)\b/, () => range(startOfMonth(now, -1), startOfMonth(now), 'Last month'));
  take(/\b(this year)\b/, () => range(new Date(new Date(now).getFullYear(), 0, 1).getTime(), now + 1, 'This year'));
  take(/\b(last year)\b/, () => {
    const y = new Date(now).getFullYear() - 1;
    range(new Date(y, 0, 1).getTime(), new Date(y + 1, 0, 1).getTime(), `${y}`);
  });
  take(/\b(?:last|past)\s+(\d{1,3})\s+(day|days|week|weeks|month|months)\b/, (m, n, unit) => {
    const mult = unit.startsWith('day') ? DAY : unit.startsWith('week') ? 7 * DAY : 30 * DAY;
    range(now - Number(n) * mult, now + 1, `Last ${n} ${unit}`);
  });
  take(/\b(recent|recently|lately)\b/, () => range(now - 14 * DAY, now + 1, 'Last 2 weeks'));
  take(new RegExp(`\\b(?:in\\s+)?(${MONTHS.join('|')}|${MONTHS.map((m) => m.slice(0, 3)).join('|')})\\b`), (m, mon) => {
    if (mon === 'may' && !/\bin\s+may\b/.test(raw.toLowerCase())) return; // "may" is usually a verb
    const idx = MONTHS.findIndex((x) => x.startsWith(mon));
    const d = new Date(now);
    const year = idx > d.getMonth() ? d.getFullYear() - 1 : d.getFullYear();
    range(new Date(year, idx, 1).getTime(), new Date(year, idx + 1, 1).getTime(), `${MONTHS[idx][0].toUpperCase()}${MONTHS[idx].slice(1)} ${year}`);
  });

  for (const [word, st] of Object.entries(STAGE_WORDS)) {
    const re = new RegExp(`\\b${word}\\b`);
    if (!stage && re.test(q)) {
      stage = st;
      q = q.replace(re, ' ');
      chips.push(`${STAGES.find((s) => s.id === st).label} stage`);
    }
  }
  take(/\b(tasks?|todos?|to-dos?|open tasks)\b/, () => {
    if (!tasksOnly) chips.push('Has open tasks');
    tasksOnly = true;
  });

  const words = (q.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).filter((w) => !FILLER.has(w));
  const terms = tokenize(words.join(' '));
  if (words.length) chips.push(...words.filter((w) => tokenize(w).length).map((w) => `“${w}”`));
  return { terms, from, to, stage, tasksOnly, tags, chips };
}

function snippet(text, terms) {
  const lower = text.toLowerCase();
  let at = -1;
  for (const t of terms) {
    const i = lower.indexOf(t);
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  const start = Math.max(0, at < 0 ? 0 : at - 50);
  let s = text.slice(start, start + 150).replace(/\s+/g, ' ');
  if (start > 0) s = `…${s}`;
  if (start + 150 < text.length) s += '…';
  let html = esc(s);
  for (const t of terms) {
    if (t.length < 2) continue;
    html = html.replace(new RegExp(`(${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\p{L}]*)`, 'giu'), '<mark>$1</mark>');
  }
  return html;
}

/** Ranked search across the current workspace. */
export function searchNotes(raw, { limit = 30 } = {}) {
  const pq = parseQuery(raw);
  const { tfidf } = getIndex();
  const now = Date.now();
  const run = (useStage) => {
    const out = [];
    for (const n of notesInWorkspace()) {
      const p = parseNote(n);
      if (pq.from !== null) {
        const inRange = (t) => t >= pq.from && t < pq.to;
        if (!inRange(n.createdAt) && !inRange(n.updatedAt) && !n.versions.some((v) => inRange(v.at))) continue;
      }
      if (useStage && pq.stage && n.stage !== pq.stage && !p.tags.includes(pq.stage)) continue;
      if (pq.tasksOnly && !p.tasks.some((t) => !t.done)) continue;
      if (pq.tags.length && !pq.tags.every((t) => p.tags.some((nt) => nt.startsWith(t)))) continue;
      let score = 0;
      if (pq.terms.length) {
        const titleToks = tokenize(n.title);
        const bodyToks = n.locked ? [] : tokenize(p.text);
        for (const t of pq.terms) {
          const idf = tfidf.idf(t);
          const inTitle = titleToks.some((w) => w.startsWith(t));
          const hits = bodyToks.filter((w) => w.startsWith(t)).length;
          if (!inTitle && !hits) continue;
          score += idf * ((inTitle ? 3 : 0) + Math.min(4, hits));
        }
        if (score === 0) continue;
      }
      const ageDays = (now - n.updatedAt) / DAY;
      score += 1 / (1 + ageDays / 30); // gentle recency boost
      if (pq.stage && n.stage === pq.stage) score += 1;
      out.push({ note: n, score, snippet: n.locked ? 'Locked note' : snippet(p.text, pq.terms) });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, limit);
  };
  let results = run(true);
  let relaxed = false;
  if (!results.length && pq.stage) {
    results = run(false);
    relaxed = true;
  }
  return { results, parsed: pq, relaxed };
}

/* ---------- palette ---------- */

let paletteOpen = false;

export function openPalette({ commands = [], onOpenNote, initial = '' }) {
  if (paletteOpen) return;
  paletteOpen = true;
  let selected = 0;
  let items = [];
  let abort = null;

  const input = h('input', {
    class: 'palette-input',
    type: 'search',
    placeholder: 'Search or ask: “ideas from last month”',
    'aria-label': 'Search notes',
    autocomplete: 'off',
    spellcheck: 'false',
    dir: 'auto',
    value: initial,
  });
  const understood = h('div', { class: 'palette-understood', 'aria-live': 'polite' });
  const list = h('div', { class: 'palette-list', role: 'listbox' });
  const answer = h('div', { class: 'palette-answer', hidden: true });
  const askBtn = h('button', { class: 'btn ask-btn', type: 'button' }, icon('spark', 16), h('span', {}, 'Ask Claude'));
  const foot = h('div', { class: 'palette-foot' },
    h('span', { class: 'hint' }, h('kbd', {}, '↑'), h('kbd', {}, '↓'), ' to move, ', h('kbd', {}, 'Enter'), ' to open'),
    askBtn);

  const dialog = h('dialog', { class: 'palette', 'aria-label': 'Search' },
    h('div', { class: 'palette-top' }, icon('search', 18), input),
    understood, list, answer, foot);
  document.body.append(dialog);
  dialog.showModal();
  input.focus();

  const close = () => dialog.close();
  dialog.addEventListener('close', () => {
    abort?.abort();
    dialog.remove();
    paletteOpen = false;
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });

  const select = (i) => {
    selected = Math.max(0, Math.min(items.length - 1, i));
    [...list.children].forEach((el, j) => el.setAttribute('aria-selected', j === selected ? 'true' : 'false'));
    list.children[selected]?.scrollIntoView({ block: 'nearest' });
  };

  const activate = (item) => {
    if (!item) return;
    close();
    item.run();
  };

  const render = () => {
    const q = input.value.trim();
    list.replaceChildren();
    items = [];
    answer.hidden = true;
    understood.replaceChildren();
    if (!q) {
      for (const c of commands) items.push({ ...c, kind: 'cmd' });
      const recent = [...notesInWorkspace()].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6);
      for (const n of recent) items.push({ kind: 'note', note: n, snippet: `Edited ${relTime(n.updatedAt)}`, run: () => onOpenNote(n.id) });
    } else {
      const { results, parsed, relaxed } = searchNotes(q);
      if (parsed.chips.length) {
        understood.append(
          h('span', { class: 'label' }, 'Looking for'),
          ...parsed.chips.map((c) => h('span', { class: 'chip' }, c)),
        );
        if (relaxed) understood.append(h('span', { class: 'label' }, '(no notes at that stage, so showing all stages)'));
      }
      const ql = q.toLowerCase();
      for (const c of commands) if (c.label.toLowerCase().includes(ql)) items.push({ ...c, kind: 'cmd' });
      for (const r of results) items.push({ kind: 'note', note: r.note, snippet: r.snippet, html: true, run: () => onOpenNote(r.note.id, q) });
      if (!results.length) {
        list.append(h('p', { class: 'palette-empty' }, `No notes in ${currentWorkspace().name} match. Try fewer words, or a wider time like “this year”.`));
      }
    }
    items.forEach((it, i) => {
      const el =
        it.kind === 'cmd'
          ? h('button', { class: 'palette-item cmd', role: 'option', type: 'button' }, icon(it.icon || 'arrow', 16), h('span', { class: 'pi-title' }, it.label), it.hint ? h('kbd', {}, it.hint) : null)
          : h('button', { class: 'palette-item', role: 'option', type: 'button' },
              h('span', { class: 'dot', style: { background: collectionColor(it.note.collectionId) } }),
              h('span', { class: 'pi-main' },
                h('span', { class: 'pi-title', dir: 'auto' }, it.note.title || 'Untitled'),
                h('span', { class: 'pi-snippet', dir: 'auto', html: it.html ? it.snippet : esc(it.snippet) })),
              h('span', { class: 'pi-meta' }, [getCollection(it.note.collectionId)?.name, it.note.locked ? 'Locked' : null].filter(Boolean).join(', ')));
      el.addEventListener('click', () => activate(it));
      el.addEventListener('pointermove', () => selected !== i && select(i));
      list.append(el);
    });
    select(0);
    askBtn.disabled = !q;
  };

  const doAsk = async () => {
    const q = input.value.trim();
    if (!q) return;
    answer.hidden = false;
    if (!hasKey()) {
      answer.replaceChildren(h('p', {}, 'Add a Claude API key in Settings to ask questions across your notes. Search above already understands dates, stages and tags without a key.'));
      return;
    }
    let { results } = searchNotes(q, { limit: 8 });
    if (!results.length) {
      // Fall back to most recent notes so Claude still has context.
      results = [...notesInWorkspace()].filter((n) => !n.locked).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8).map((note) => ({ note }));
    }
    const notes = results.filter((r) => !r.note.locked).map((r) => ({ title: r.note.title, text: parseNote(r.note).text }));
    abort?.abort();
    abort = new AbortController();
    const body = h('div', { class: 'prose small' }, h('p', { class: 'muted' }, `Reading ${notes.length} notes…`));
    answer.replaceChildren(h('div', { class: 'answer-head' }, icon('spark', 16), h('span', {}, modelLabel())), body);
    try {
      const res = await askNotes(q, notes, { signal: abort.signal, onText: (t) => (body.innerHTML = mdLiteToHtml(t)) });
      if (res.error) body.replaceChildren(h('p', { class: 'error' }, res.error));
      else {
        body.innerHTML = mdLiteToHtml(res.text);
        body.querySelectorAll('a.wikilink').forEach((a) => a.addEventListener('click', () => {
          close();
          onOpenNote(a.dataset.noteId);
        }));
      }
    } catch {
      /* aborted */
    }
  };
  askBtn.addEventListener('click', doAsk);

  input.addEventListener('input', debounce(render, 90));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      select(selected + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      select(selected - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) doAsk();
      else activate(items[selected]);
    }
  });
  render();
}
