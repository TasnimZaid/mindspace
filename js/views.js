// Today, Flow, Tasks, Timeline and Graph pages.

import { h, icon, esc, relTime, fmtDate, toast, DAY, startOfDay, startOfWeek, debounce } from './util.js';
import {
  notesInWorkspace, parseNote, collections, getCollection, collectionColor, STAGES, createNote, updateNote,
  allTasks, toggleTask, settings, setSetting, currentWorkspace, getIndex, relatedNotes, getNote, appendToNote, on,
} from './store.js';
import { go, openNote } from './nav.js';
import { Graph } from './graph.js';

const mobileMenuBtn = () =>
  h('button', { class: 'icon-btn only-mobile', 'aria-label': 'Open menu', onClick: () => document.getElementById('app').classList.add('nav-open') }, icon('menu'));

const pageHead = (titleText, sub, ...extra) =>
  h('header', { class: 'page-head' }, mobileMenuBtn(), h('div', { class: 'page-head-text' }, h('h1', {}, titleText), sub ? h('p', { class: 'page-sub' }, sub) : null), ...extra);

const excerpt = (n, len = 160) => {
  if (n.locked) return 'Locked note';
  const t = parseNote(n).text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => (/[.!?:;,…؟،)]$/.test(l) || /^#/.test(l) ? l : `${l}.`))
    .join(' ');
  return t.length > len ? `${t.slice(0, len - 1).replace(/\s+\S*$/, '')}…` : t;
};

const ideasCollection = () => collections().find((c) => /^ideas?$/i.test(c.name))?.id || null;

/* =========================== TODAY =========================== */

export function renderToday(main, { onPalette }) {
  const now = new Date();
  const hr = now.getHours();
  const greeting = hr < 5 ? 'Still up' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const notes = notesInWorkspace();

  /* capture */
  const capture = h('textarea', { class: 'capture-input', rows: 2, dir: 'auto', placeholder: 'Capture a thought. Enter saves it to Ideas, Shift Enter adds a line.', 'aria-label': 'Capture a thought' });
  const saveCapture = () => {
    const raw = capture.value.trim();
    if (!raw) return;
    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    let titleText = lines[0];
    let rest = lines.slice(1);
    if (titleText.length > 80) {
      rest = [titleText, ...rest];
      titleText = `${titleText.slice(0, 60).replace(/\s+\S*$/, '')}…`;
    }
    const n = createNote({ title: titleText, html: rest.map((l) => `<p>${esc(l)}</p>`).join(''), collectionId: ideasCollection(), stage: 'idea' });
    capture.value = '';
    toast(`Saved “${n.title}” to Ideas`, { action: 'Open', onAction: () => openNote(n.id) });
  };
  capture.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      saveCapture();
    }
  });

  /* recall */
  const recallBox = h('section', { class: 'recall', 'aria-label': 'Daily recall' });
  const renderRecall = () => {
    const s = settings();
    const todayKey = new Date().toDateString();
    if (s.recallDay !== todayKey) {
      s.recallDay = todayKey;
      s.recallSkip = 0;
    }
    const pool = notesInWorkspace()
      .filter((n) => !n.locked && Date.now() - n.updatedAt > 7 * DAY && (!n.reviewedAt || Date.now() - n.reviewedAt > 21 * DAY))
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    if (!pool.length) {
      recallBox.replaceChildren(
        h('h2', { class: 'sec-title' }, 'Daily recall'),
        h('p', { class: 'muted' }, 'Each day this brings back one note you haven’t touched in a week or more. Come back once your notes have some age.'));
      return;
    }
    const dayNum = Math.floor(startOfDay() / DAY);
    const n = pool[(dayNum + s.recallSkip) % pool.length];
    recallBox.replaceChildren(
      h('h2', { class: 'sec-title' }, 'Daily recall', h('span', { class: 'sec-note' }, `written ${relTime(n.createdAt)}`)),
      h('button', { class: 'recall-title', dir: 'auto', onClick: () => openNote(n.id) }, h('span', { class: 'swipe' }, n.title || 'Untitled')),
      h('p', { class: 'recall-text', dir: 'auto' }, excerpt(n, 260)),
      h('div', { class: 'recall-actions' },
        h('button', { class: 'btn primary', onClick: () => openNote(n.id) }, 'Open note'),
        h('button', { class: 'btn', onClick: () => {
          updateNote(n.id, { reviewedAt: Date.now() }, { silent: true });
          toast('Marked as reviewed. It won’t come back for three weeks.');
          renderRecall();
        } }, 'Mark reviewed'),
        pool.length > 1 ? h('button', { class: 'btn ghost', onClick: () => { setSetting('recallSkip', s.recallSkip + 1); } }, icon('shuffle', 16), 'Show another') : null),
    );
  };

  /* reminders */
  const due = notes.filter((n) => n.reminder).sort((a, b) => a.reminder - b.reminder);
  const soon = due.filter((n) => n.reminder < Date.now() + 7 * DAY);

  /* tasks */
  const open = allTasks().filter((t) => !t.done);

  /* recent */
  const recent = [...notes].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5);

  /* flow */
  const counts = STAGES.map((s) => ({ ...s, n: notes.filter((x) => x.stage === s.id).length }));

  main.replaceChildren(
    h('div', { class: 'page today' },
      h('header', { class: 'today-head' },
        mobileMenuBtn(),
        h('div', {},
          h('p', { class: 'today-date' }, now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })),
          h('h1', { class: 'today-greet' }, greeting))),
      h('div', { class: 'capture' }, capture, h('button', { class: 'btn primary', onClick: saveCapture }, 'Save idea')),
      h('div', { class: 'today-grid' },
        h('div', { class: 'today-main' },
          recallBox,
          h('section', { class: 'today-sec' },
            h('h2', { class: 'sec-title' }, 'Continue writing'),
            h('ul', { class: 'plain-list' }, recent.map((n) => h('li', {},
              h('button', { class: 'row-link', onClick: () => openNote(n.id) },
                h('span', { class: 'dot', style: { background: collectionColor(n.collectionId) } }),
                h('span', { class: 'row-title', dir: 'auto' }, n.title || 'Untitled'),
                h('span', { class: 'row-meta' }, relTime(n.updatedAt)))))))),
        h('div', { class: 'today-side' },
          h('section', { class: 'today-sec' },
            h('h2', { class: 'sec-title' }, 'Reminders'),
            soon.length
              ? h('ul', { class: 'plain-list' }, soon.map((n) => h('li', {},
                  h('button', { class: `row-link${n.reminder <= Date.now() ? ' is-due' : ''}`, onClick: () => openNote(n.id) },
                    icon('bell', 15),
                    h('span', { class: 'row-title', dir: 'auto' }, n.title || 'Untitled'),
                    h('span', { class: 'row-meta' }, n.reminder <= Date.now() ? 'Due now' : relTime(n.reminder))))))
              : h('p', { class: 'muted small' }, 'Nothing due this week. Use the bell on any note to bring it back later.')),
          h('section', { class: 'today-sec' },
            h('h2', { class: 'sec-title' }, 'Open tasks', h('span', { class: 'count' }, String(open.length))),
            open.length
              ? h('ul', { class: 'task-list compact' }, open.slice(0, 6).map((t) => taskRow(t)))
              : h('p', { class: 'muted small' }, 'No open tasks. Type [] in a note to add one.'),
            open.length > 6 ? h('button', { class: 'btn ghost small', onClick: () => go('/tasks') }, `See all ${open.length} tasks`) : null),
          h('section', { class: 'today-sec' },
            h('h2', { class: 'sec-title' }, 'Flow'),
            h('ol', { class: 'flow-mini' }, counts.map((c) => h('li', {},
              h('button', { onClick: () => go('/flow') }, h('span', { class: 'fm-n' }, String(c.n)), h('span', { class: 'fm-l' }, c.label)))))))),
    ),
  );
  renderRecall();
  return on((evt) => {
    if (evt.type === 'settings' && evt.key === 'recallSkip') renderRecall();
  });
}

function taskRow(t, { showNote = true } = {}) {
  const box = h('input', { type: 'checkbox', checked: t.done, 'aria-label': t.done ? `Mark “${t.text}” as not done` : `Mark “${t.text}” as done` });
  box.addEventListener('change', () => toggleTask(t.note.id, t.index, box.checked));
  return h('li', { class: `task${t.done ? ' done' : ''}` },
    h('label', { class: 'task-check' }, box, h('span', { class: 'task-text', dir: 'auto' }, t.text)),
    showNote ? h('button', { class: 'task-note', onClick: () => openNote(t.note.id), dir: 'auto' }, t.note.title || 'Untitled') : null);
}

/* =========================== FLOW =========================== */

const STAGE_HELP = {
  idea: 'Worth keeping',
  shaping: 'Asking questions, adding detail',
  doing: 'Has tasks, in progress',
  done: 'Shipped, decided or learned',
};

export function renderFlow(main) {
  const render = () => {
    const notes = notesInWorkspace();
    const cols = STAGES.map((s, i) => {
      const items = notes.filter((n) => n.stage === s.id).sort((a, b) => b.updatedAt - a.updatedAt);
      const col = h('section', { class: `flow-col s-${s.id}`, 'aria-label': s.label },
        h('header', { class: 'flow-col-head' },
          h('span', { class: 'step' }, String(i + 1)),
          h('div', {}, h('h2', {}, s.label, h('span', { class: 'count' }, String(items.length))), h('p', {}, STAGE_HELP[s.id]))),
        h('div', { class: 'flow-cards' },
          items.length ? items.map((n) => flowCard(n, i)) : h('p', { class: 'flow-empty' }, i === 0 ? 'Capture an idea from Today, or add one here.' : 'Drag a note here.')),
        i === 0 ? h('button', { class: 'btn ghost small add-idea', onClick: () => {
          const n = createNote({ title: '', collectionId: ideasCollection(), stage: 'idea' });
          openNote(n.id);
        } }, icon('plus', 15), 'New idea') : null,
      );
      col.addEventListener('dragover', (e) => {
        e.preventDefault();
        col.classList.add('drop');
      });
      col.addEventListener('dragleave', (e) => {
        if (!col.contains(e.relatedTarget)) col.classList.remove('drop');
      });
      col.addEventListener('drop', (e) => {
        e.preventDefault();
        col.classList.remove('drop');
        const id = e.dataTransfer.getData('text/note-id');
        if (id) moveTo(id, s.id);
      });
      return col;
    });
    board.replaceChildren(...cols);
  };

  const moveTo = (id, stage) => {
    const n = getNote(id);
    if (!n || n.stage === stage) return;
    updateNote(id, { stage });
    toast(`Moved “${n.title || 'Untitled'}” to ${STAGES.find((s) => s.id === stage).label}`);
  };

  const flowCard = (n, i) => {
    const tasks = parseNote(n).tasks;
    const done = tasks.filter((t) => t.done).length;
    const card = h('article', { class: 'flow-card', draggable: 'true', style: { '--tab': collectionColor(n.collectionId) } },
      h('button', { class: 'fc-title', dir: 'auto', onClick: () => openNote(n.id) }, n.title || 'Untitled'),
      h('p', { class: 'fc-text', dir: 'auto' }, excerpt(n, 110)),
      tasks.length
        ? h('div', { class: 'fc-progress', title: `${done} of ${tasks.length} tasks done` },
            h('span', { class: 'bar' }, h('span', { style: { width: `${(done / tasks.length) * 100}%` } })),
            h('span', { class: 'fc-meta' }, `${done} of ${tasks.length} tasks`))
        : null,
      h('footer', { class: 'fc-foot' },
        h('span', { class: 'fc-meta' }, getCollection(n.collectionId)?.name || 'No collection', `, ${relTime(n.updatedAt)}`),
        h('span', { class: 'fc-move' },
          i > 0 ? h('button', { class: 'icon-btn tiny', 'aria-label': `Move back to ${STAGES[i - 1].label}`, title: `Back to ${STAGES[i - 1].label}`, onClick: () => moveTo(n.id, STAGES[i - 1].id) }, icon('back', 14)) : null,
          i < STAGES.length - 1 ? h('button', { class: 'icon-btn tiny', 'aria-label': `Move on to ${STAGES[i + 1].label}`, title: `On to ${STAGES[i + 1].label}`, onClick: () => moveTo(n.id, STAGES[i + 1].id) }, icon('arrow', 14)) : null)),
    );
    card.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/note-id', n.id);
      e.dataTransfer.effectAllowed = 'move';
      card.classList.add('dragging');
    });
    card.addEventListener('dragend', () => card.classList.remove('dragging'));
    return card;
  };

  const board = h('div', { class: 'flow-board' });
  main.replaceChildren(h('div', { class: 'page wide' },
    pageHead('Flow', 'From idea to done. Drag notes between stages, or use the arrows on each card.'),
    board));
  render();
  return on(debounce(render, 50));
}

/* =========================== TASKS =========================== */

export function renderTasks(main) {
  let filter = 'open';
  const listHost = h('div', { class: 'tasks-host' });
  const tabs = h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Filter tasks' });
  const add = h('input', { class: 'field', placeholder: 'Add a task to your Inbox note', 'aria-label': 'New task', dir: 'auto' });
  add.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !add.value.trim()) return;
    let inbox = notesInWorkspace().find((n) => n.title === 'Inbox');
    if (!inbox) inbox = createNote({ title: 'Inbox', html: '<p>Quick tasks from the Tasks page.</p>' });
    appendToNote(inbox.id, `<ul class="checklist"><li data-checked="false">${esc(add.value.trim())}</li></ul>`);
    add.value = '';
    toast('Added to Inbox');
  });

  const render = () => {
    const all = allTasks();
    const shown = all.filter((t) => (filter === 'open' ? !t.done : filter === 'done' ? t.done : true));
    const counts = { open: all.filter((t) => !t.done).length, done: all.filter((t) => t.done).length, all: all.length };
    tabs.replaceChildren(...[['open', 'Open'], ['done', 'Done'], ['all', 'All']].map(([id, label]) =>
      h('button', { role: 'tab', 'aria-selected': String(filter === id), onClick: () => { filter = id; render(); } }, `${label} `, h('span', { class: 'count' }, String(counts[id])))));
    if (!shown.length) {
      listHost.replaceChildren(h('div', { class: 'empty-block' },
        h('p', {}, filter === 'open' ? 'Nothing open. Every checklist item in your notes shows up here.' : 'No tasks here yet.'),
        h('p', { class: 'muted small' }, 'In any note, type [] and a space at the start of a line.')));
      return;
    }
    const groups = new Map();
    for (const t of shown) {
      if (!groups.has(t.note.id)) groups.set(t.note.id, []);
      groups.get(t.note.id).push(t);
    }
    const ordered = [...groups.entries()].sort((a, b) => b[1][0].note.updatedAt - a[1][0].note.updatedAt);
    listHost.replaceChildren(...ordered.map(([id, ts]) => {
      const n = ts[0].note;
      return h('section', { class: 'task-group' },
        h('h2', {},
          h('span', { class: 'dot', style: { background: collectionColor(n.collectionId) } }),
          h('button', { class: 'linkish', dir: 'auto', onClick: () => openNote(id) }, n.title || 'Untitled'),
          n.stage ? h('span', { class: `stage-pill s-${n.stage}` }, STAGES.find((s) => s.id === n.stage).label) : null),
        h('ul', { class: 'task-list' }, ts.map((t) => taskRow(t, { showNote: false }))));
    }));
  };

  main.replaceChildren(h('div', { class: 'page' },
    pageHead('Tasks', 'Every checklist item from every note. Ticking one here ticks it in the note.'),
    h('div', { class: 'tasks-tools' }, tabs, add),
    listHost));
  render();
  return on(debounce(render, 50));
}

/* =========================== TIMELINE =========================== */

export function renderTimeline(main) {
  const notes = notesInWorkspace();
  const WEEKS = 26;
  const end = startOfDay() + DAY;
  const start = startOfWeek(end - WEEKS * 7 * DAY);
  const days = Math.round((end - start) / DAY);

  // Edits per day: creation + every saved version.
  const perDay = new Array(days).fill(0);
  const bump = (t) => {
    const i = Math.floor((startOfDay(t) - start) / DAY);
    if (i >= 0 && i < days) perDay[i]++;
  };
  for (const n of notes) {
    bump(n.createdAt);
    for (const v of n.versions.slice(1)) bump(v.at);
  }
  const totalEdits = perDay.reduce((a, b) => a + b, 0);
  const level = (c) => (c === 0 ? 0 : c === 1 ? 1 : c <= 3 ? 2 : c <= 6 ? 3 : 4);

  const tip = h('div', { class: 'viz-tip', hidden: true, role: 'tooltip' });
  const showTip = (el, html) => {
    tip.hidden = false;
    tip.innerHTML = html;
    const r = el.getBoundingClientRect();
    const host = tip.offsetParent?.getBoundingClientRect() || { left: 0, top: 0 };
    tip.style.left = `${r.left - host.left + r.width / 2}px`;
    tip.style.top = `${r.top - host.top - 8}px`;
  };
  const hideTip = () => (tip.hidden = true);

  const heat = h('div', { class: 'heatmap', role: 'img', 'aria-label': `${totalEdits} edits over the last ${WEEKS} weeks` });
  for (let i = 0; i < days; i++) {
    const t = start + i * DAY;
    const c = perDay[i];
    const label = `${c} ${c === 1 ? 'edit' : 'edits'} on ${new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`;
    const cell = h('span', { class: `hm l${level(c)}`, 'aria-label': label, tabindex: c ? '0' : null });
    cell.style.gridRow = String(((new Date(t).getDay() + 6) % 7) + 1);
    cell.style.gridColumn = String(Math.floor(i / 7) + 2);
    cell.addEventListener('pointerenter', () => showTip(cell, `<strong>${c}</strong> ${c === 1 ? 'edit' : 'edits'}<br>${esc(new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }))}`));
    cell.addEventListener('focus', () => showTip(cell, esc(label)));
    cell.addEventListener('pointerleave', hideTip);
    cell.addEventListener('blur', hideTip);
    heat.append(cell);
  }
  ['Mon', '', 'Wed', '', 'Fri', '', ''].forEach((d, i) => {
    const l = h('span', { class: 'hm-day' }, d);
    l.style.gridRow = String(i + 1);
    l.style.gridColumn = '1';
    heat.append(l);
  });

  // Growth: cumulative notes and links per week.
  const linkTimes = [];
  for (const n of notes) {
    const out = parseNote(n).links;
    if (out.length) {
      // a link counts from the first version that contains it
      for (const target of out) {
        const v = n.versions.find((x) => x.html.includes(`data-note-id="${target}"`));
        linkTimes.push(v ? v.at : n.updatedAt);
      }
    }
  }
  const firstT = Math.min(...notes.map((n) => n.createdAt), Date.now());
  const weeksSpan = Math.max(4, Math.ceil((Date.now() - startOfWeek(firstT)) / (7 * DAY)));
  const pts = [];
  for (let w = 0; w <= weeksSpan; w++) {
    const t = Math.min(Date.now(), startOfWeek(firstT) + w * 7 * DAY + 7 * DAY - 1);
    pts.push({ t, notes: notes.filter((n) => n.createdAt <= t).length, links: linkTimes.filter((x) => x <= t).length });
  }
  const chart = growthChart(pts, { showTip, hideTip });

  // Monthly feed
  const byMonth = new Map();
  for (const n of [...notes].sort((a, b) => b.createdAt - a.createdAt)) {
    const d = new Date(n.createdAt);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    if (!byMonth.has(key)) byMonth.set(key, { label: d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), items: [] });
    byMonth.get(key).items.push(n);
  }

  const linkCount = linkTimes.length;
  main.replaceChildren(h('div', { class: 'page' },
    pageHead('Timeline', `${notes.length} notes, ${linkCount} links and ${totalEdits} edits in ${currentWorkspace().name} over the last six months.`),
    h('div', { class: 'viz-wrap' },
      h('section', { class: 'viz-card' },
        h('h2', { class: 'sec-title' }, 'Writing activity'),
        h('div', { class: 'heat-scroll' }, heat),
        h('div', { class: 'heat-legend', 'aria-hidden': 'true' }, 'Fewer', [0, 1, 2, 3, 4].map((l) => h('span', { class: `hm l${l}` })), 'More')),
      h('section', { class: 'viz-card' },
        h('h2', { class: 'sec-title' }, 'Knowledge over time'),
        chart),
      tip),
    h('section', { class: 'month-feed' },
      h('h2', { class: 'sec-title' }, 'Notes by month'),
      [...byMonth.values()].map((m) => h('div', { class: 'month' },
        h('h3', {}, m.label, h('span', { class: 'count' }, String(m.items.length))),
        h('ol', { class: 'month-list' }, m.items.map((n) => h('li', {},
          h('span', { class: 'ml-date' }, fmtDate(n.createdAt, { day: 'numeric', month: 'short' })),
          h('button', { class: 'row-link', onClick: () => openNote(n.id) },
            h('span', { class: 'dot', style: { background: collectionColor(n.collectionId) } }),
            h('span', { class: 'row-title', dir: 'auto' }, n.title || 'Untitled'),
            n.versions.length > 1 ? h('span', { class: 'row-meta' }, `${n.versions.length} versions`) : null)))))))));
  return () => {};
}

function growthChart(pts, { showTip, hideTip }) {
  const W = 640;
  const H = 220;
  const M = { l: 34, r: 74, t: 14, b: 26 };
  const maxY = Math.max(4, ...pts.map((p) => Math.max(p.notes, p.links)));
  const niceMax = Math.ceil(maxY / 5) * 5;
  const x = (i) => M.l + (i / Math.max(1, pts.length - 1)) * (W - M.l - M.r);
  const y = (v) => H - M.b - (v / niceMax) * (H - M.t - M.b);
  const path = (key) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join('');
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'growth');
  svg.setAttribute('role', 'img');
  const last = pts[pts.length - 1];
  svg.setAttribute('aria-label', `Cumulative notes and links. Now ${last.notes} notes and ${last.links} links.`);
  const ticks = [0, niceMax / 2, niceMax];
  let inner = ticks.map((v) => `<line class="grid" x1="${M.l}" x2="${W - M.r}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${M.l - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
  const labelEvery = Math.ceil(pts.length / 5);
  inner += pts.map((p, i) => (i % labelEvery === 0 ? `<text class="axis" x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(new Date(p.t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))}</text>` : '')).join('');
  inner += `<path class="line s1" d="${path('notes')}"/><path class="line s2" d="${path('links')}"/>`;
  // Direct labels at line ends (nudged apart if close).
  let yn = y(last.notes);
  let yl = y(last.links);
  if (Math.abs(yn - yl) < 14) {
    if (yn <= yl) yl = yn + 14;
    else yn = yl + 14;
  }
  inner += `<circle class="end s1" cx="${x(pts.length - 1)}" cy="${y(last.notes)}" r="4"/><circle class="end s2" cx="${x(pts.length - 1)}" cy="${y(last.links)}" r="4"/>`;
  inner += `<text class="end-label" x="${x(pts.length - 1) + 10}" y="${yn + 4}">Notes ${last.notes}</text><text class="end-label" x="${x(pts.length - 1) + 10}" y="${yl + 4}">Links ${last.links}</text>`;
  inner += `<line class="cross" x1="0" x2="0" y1="${M.t}" y2="${H - M.b}" visibility="hidden"/>`;
  inner += `<rect class="hit" x="${M.l}" y="${M.t}" width="${W - M.l - M.r}" height="${H - M.t - M.b}" fill="transparent"/>`;
  svg.innerHTML = inner;
  const cross = svg.querySelector('.cross');
  const hit = svg.querySelector('.hit');
  hit.addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(pts.length - 1, Math.round(((px - M.l) / (W - M.l - M.r)) * (pts.length - 1))));
    cross.setAttribute('x1', x(i));
    cross.setAttribute('x2', x(i));
    cross.setAttribute('visibility', 'visible');
    const p = pts[i];
    const fake = { getBoundingClientRect: () => ({ left: r.left + (x(i) / W) * r.width, top: r.top + (y(Math.max(p.notes, p.links)) / H) * r.height, width: 0 }) };
    showTip(fake, `<strong>Week of ${esc(new Date(p.t - 6 * DAY).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))}</strong><br><span class="key s1"></span>Notes ${p.notes}<br><span class="key s2"></span>Links ${p.links}`);
  });
  hit.addEventListener('pointerleave', () => {
    cross.setAttribute('visibility', 'hidden');
    hideTip();
  });
  const table = h('details', { class: 'table-view' },
    h('summary', {}, 'Show as table'),
    h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Week ending'), h('th', {}, 'Notes'), h('th', {}, 'Links'))),
      h('tbody', {}, pts.map((p) => h('tr', {}, h('td', {}, fmtDate(p.t)), h('td', {}, String(p.notes)), h('td', {}, String(p.links)))))));
  return h('div', { class: 'growth-wrap' }, svg, table);
}

/* =========================== GRAPH =========================== */

export function renderGraph(main, { currentNoteId } = {}) {
  let showTags = false;
  let showSuggest = true;
  let group = null;
  const canvas = h('canvas', { class: 'graph-canvas', 'aria-label': 'Knowledge graph. Use the list of most connected notes for keyboard access.' });
  const tooltip = h('div', { class: 'graph-tip', hidden: true });
  const stage = h('div', { class: 'graph-stage' }, canvas, tooltip);
  const legend = h('div', { class: 'graph-legend' });
  const top = h('ol', { class: 'graph-top' });

  const graph = new Graph(canvas, {
    tooltip,
    onOpen: (n) => {
      if (n.kind === 'tag') {
        window.dispatchEvent(new CustomEvent('ms:palette', { detail: n.label }));
      } else openNote(n.id);
    },
  });

  const build = () => {
    const notes = notesInWorkspace();
    const ids = new Set(notes.map((n) => n.id));
    const edges = [];
    const seen = new Set();
    const degree = new Map(notes.map((n) => [n.id, 0]));
    for (const n of notes) {
      for (const t of parseNote(n).links) {
        if (!ids.has(t) || t === n.id) continue;
        const key = [n.id, t].sort().join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({ s: n.id, t, kind: 'link' });
        degree.set(n.id, degree.get(n.id) + 1);
        degree.set(t, degree.get(t) + 1);
      }
    }
    const nodes = notes.map((n) => {
      const d = degree.get(n.id);
      const col = getCollection(n.collectionId);
      return {
        id: n.id,
        kind: 'note',
        label: n.title || 'Untitled',
        color: collectionColor(n.collectionId),
        group: n.collectionId || 'none',
        degree: d,
        r: 6 + Math.sqrt(d) * 3,
        current: n.id === currentNoteId,
        tip: () => [
          h('strong', { dir: 'auto' }, n.title || 'Untitled'),
          h('span', {}, `${col?.name || 'No collection'}, ${d} ${d === 1 ? 'link' : 'links'}`),
          n.stage ? h('span', {}, `${STAGES.find((s) => s.id === n.stage).label} stage`) : null,
        ],
      };
    });
    if (showTags) {
      const { tagMap } = getIndex();
      for (const [tag, set] of tagMap) {
        const members = [...set].filter((id) => ids.has(id));
        if (members.length < 1) continue;
        nodes.push({ id: `tag:${tag}`, kind: 'tag', label: `#${tag}`, group: 'tag', degree: members.length, r: 4.5, color: '', tip: () => [h('strong', {}, `#${tag}`), h('span', {}, `${members.length} ${members.length === 1 ? 'note' : 'notes'}`)] });
        for (const m of members) edges.push({ s: m, t: `tag:${tag}`, kind: 'tag' });
      }
    }
    if (showSuggest) {
      for (const n of notes) {
        const best = relatedNotes(n.id, 1)[0];
        if (best && best.score > 0.14) {
          const key = [n.id, best.note.id].sort().join('|');
          if (!seen.has(key)) {
            seen.add(key);
            edges.push({ s: n.id, t: best.note.id, kind: 'suggest' });
          }
        }
      }
    }
    graph.setData(nodes, edges);

    const cols = collections();
    legend.replaceChildren(
      h('p', { class: 'legend-title' }, 'Collections'),
      ...cols.map((c) => {
        const count = notes.filter((n) => n.collectionId === c.id).length;
        return h('button', {
          class: 'legend-item', 'aria-pressed': String(group === c.id),
          onClick: () => {
            group = group === c.id ? null : c.id;
            graph.setHighlightGroup(group);
            legend.querySelectorAll('.legend-item').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === group)));
          },
          dataset: { id: c.id },
        }, h('span', { class: 'dot', style: { background: collectionColor(c.id) } }), h('span', {}, c.name), h('span', { class: 'count' }, String(count)));
      }),
      h('div', { class: 'legend-keys' },
        h('span', {}, h('i', { class: 'k-line' }), 'Link'),
        showSuggest ? h('span', {}, h('i', { class: 'k-dash' }), 'Suggested') : null,
        showTags ? h('span', {}, h('i', { class: 'k-tag' }), 'Tag') : null),
    );
    const ranked = nodes.filter((n) => n.kind === 'note').sort((a, b) => b.degree - a.degree).slice(0, 8);
    top.replaceChildren(...ranked.map((n) => h('li', {},
      h('button', { class: 'row-link', onClick: () => openNote(n.id) },
        h('span', { class: 'dot', style: { background: n.color } }),
        h('span', { class: 'row-title', dir: 'auto' }, n.label),
        h('span', { class: 'row-meta' }, `${n.degree}`)))));
  };

  const toggle = (label, getter, setter) => {
    const box = h('input', { type: 'checkbox', checked: getter() });
    box.addEventListener('change', () => {
      setter(box.checked);
      build();
    });
    return h('label', { class: 'switch' }, box, h('span', {}, label));
  };

  main.replaceChildren(h('div', { class: 'graph-page' },
    stage,
    h('div', { class: 'graph-panel' },
      h('header', { class: 'graph-head' }, mobileMenuBtn(), h('h1', {}, 'Graph')),
      h('p', { class: 'page-sub' }, `${currentWorkspace().name}. Drag notes to arrange them, scroll to zoom, click to open.`),
      h('div', { class: 'graph-controls' },
        toggle('Suggested links', () => showSuggest, (v) => (showSuggest = v)),
        toggle('Tags', () => showTags, (v) => (showTags = v)),
        h('div', { class: 'zoom-btns' },
          h('button', { class: 'icon-btn', 'aria-label': 'Zoom in', onClick: () => graph.zoom(1.25) }, icon('plus', 16)),
          h('button', { class: 'icon-btn', 'aria-label': 'Zoom out', onClick: () => graph.zoom(0.8) }, h('span', { class: 'minus', 'aria-hidden': 'true' }, '−')),
          h('button', { class: 'btn small', onClick: () => graph.fit(true) }, 'Fit'))),
      legend,
      h('h2', { class: 'sec-title' }, 'Most connected'),
      top)));
  build();

  const onTheme = () => {
    graph.readColors();
    build();
  };
  window.addEventListener('ms:theme', onTheme);
  const off = on(debounce((evt) => {
    if (evt.type !== 'settings') build();
  }, 200));
  return () => {
    graph.destroy();
    off();
    window.removeEventListener('ms:theme', onTheme);
  };
}
