// First-run content: a short, linked guide plus a few example notes, so every
// view (graph, flow, tasks, timeline, recall) has something to show.

import { htmlToText, wordCount } from './util.js';

const L = (id, title) => `<a class="wikilink" data-note-id="${id}" contenteditable="false">${title}</a>`;
const task = (text, done = false) => `<li data-checked="${done}">${text}</li>`;
const tasks = (...items) => `<ul class="checklist">${items.join('')}</ul>`;

export function seedState() {
  const now = Date.now();
  const ago = (days, hours = 0) => now - days * 864e5 - hours * 36e5;
  const tomorrow9 = new Date(now + 864e5);
  tomorrow9.setHours(9, 0, 0, 0);

  const workspaces = [
    { id: 'ws_mind', name: 'My mind' },
    { id: 'ws_study', name: 'Study' },
  ];
  const collections = [
    { id: 'c_start', workspaceId: 'ws_mind', name: 'Getting started', colorSlot: 0 },
    { id: 'c_ideas', workspaceId: 'ws_mind', name: 'Ideas', colorSlot: 1 },
    { id: 'c_projects', workspaceId: 'ws_mind', name: 'Projects', colorSlot: 2 },
    { id: 'c_reading', workspaceId: 'ws_mind', name: 'Reading', colorSlot: 3 },
    { id: 'c_journal', workspaceId: 'ws_mind', name: 'Journal', colorSlot: 4 },
    { id: 'c_courses', workspaceId: 'ws_study', name: 'Courses', colorSlot: 5 },
  ];

  const T = {
    welcome: 'Welcome to MindSpace',
    tools: 'Tools in every note',
    linking: 'Linking your thoughts',
    flow: 'From idea to done',
    finding: 'Finding anything',
    ai: 'Ask Claude about your notes',
    swap: 'Neighbourhood book swap',
    review: 'Weekly review ritual',
    site: 'Launch personal website',
    atomic: 'Atomic notes',
    time: 'Making time to think',
    sunday: 'A slow Sunday',
    autumn: 'What I learned this autumn',
    grad: 'أفكار لمشروع التخرج',
    spaced: 'Spaced repetition',
    exam: 'Exam plan: statistics',
  };

  const defs = [
    {
      id: 'n_welcome', c: 'c_start', created: ago(0, 1), pinned: true, title: T.welcome,
      html:
        `<p>MindSpace is a place to think. Write a note, link it to other notes, turn the good parts into tasks, and find it again months later.</p>` +
        `<h2>Capture, connect, recall</h2>` +
        `<ul><li><b>Capture</b> a thought from the Today page, or press Alt N for a new note. Notes can move through a flow: idea, shaping, doing, done. See ${L('n_flow', T.flow)}.</li>` +
        `<li><b>Connect</b> notes by typing [[ and picking a title. See ${L('n_linking', T.linking)}.</li>` +
        `<li><b>Recall</b> anything with search that understands plain questions, like “ideas from last month”. See ${L('n_finding', T.finding)}.</li></ul>` +
        `<h2>Try these first</h2>` +
        tasks(task('Open this note', true), task('Press Ctrl K and search for “book swap”'), task('Open the graph and drag a few notes around'), task('Write your first note')) +
        `<p>More in ${L('n_tools', T.tools)}. Your notes are saved in this browser only; use Settings to export a backup. #start</p>`,
    },
    {
      id: 'n_tools', c: 'c_start', created: ago(0, 2), title: T.tools,
      html:
        `<p>Besides formatting, each note has a few tools:</p>` +
        `<ul><li><b>Focus</b> hides everything but the page. Press Esc to come back.</li>` +
        `<li><b>History</b> keeps earlier versions of a note, so you can see how an idea grew and restore any of them.</li>` +
        `<li><b>Remind me</b> brings a note back on a date you choose.</li>` +
        `<li><b>Lock</b> encrypts a note with a passphrase. Without the passphrase nobody can read it, including you, so keep it safe.</li>` +
        `<li><b>Dictate</b> turns speech into text in Chrome and Edge.</li>` +
        `<li><b>Assistant</b> summarizes, expands ideas, suggests tags and pulls out tasks. See ${L('n_ai', T.ai)}.</li></ul>` +
        `<p>Formatting shortcuts work at the start of a line: # for a heading, - for a list, [] for a task, &gt; for a quote. #start</p>`,
    },
    {
      id: 'n_linking', c: 'c_start', created: ago(2), title: T.linking,
      html:
        `<p>A link says “these two ideas belong together”. Type [[, start typing a title, and press Enter. If the note doesn't exist yet, MindSpace creates it.</p>` +
        `<p>Every link works both ways. The panel on the right lists <b>backlinks</b>: notes that point here. Below them, <b>suggested connections</b> lists notes that use similar words but aren't linked yet. One click links them.</p>` +
        `<p>Open the <b>Graph</b> to see the whole picture. Notes with more links are drawn bigger, and colours show collections.</p>` +
        `<p>${L('n_atomic', T.atomic)} explains why small notes link better than long ones. Back to ${L('n_welcome', T.welcome)}.</p>`,
    },
    {
      id: 'n_flow', c: 'c_start', created: ago(2, 1), title: T.flow,
      html:
        `<p>Ideas rarely arrive finished. Give a note a stage and it appears on the <b>Flow</b> board:</p>` +
        `<ol><li><b>Idea</b>: a thought worth keeping.</li><li><b>Shaping</b>: you're asking questions and adding detail.</li><li><b>Doing</b>: there are tasks and you're working through them.</li><li><b>Done</b>: shipped, decided or learned.</li></ol>` +
        `<p>Any checklist item in any note is a task. Type [] and a space at the start of a line to start one. The <b>Tasks</b> page collects them from every note, and ticking one there ticks it in the note too.</p>` +
        `<p>Select a sentence and choose <b>Extract</b> to move it into its own note, linked back here. ${L('n_swap', T.swap)} is an idea waiting to be shaped.</p>`,
    },
    {
      id: 'n_finding', c: 'c_start', created: ago(2, 2), title: T.finding,
      html:
        `<p>Press Ctrl K and ask the way you'd ask a friend. Search understands:</p>` +
        `<ul><li>Time: <i>today, yesterday, this week, last month, in March, last 10 days</i></li><li>Stages: <i>ideas, shaping, doing, done</i></li><li>Tags: <i>#reading</i></li><li>Open tasks: <i>tasks</i> or <i>todo</i></li></ul>` +
        `<p>Try “what was that idea I wrote last month?”. Search shows how it read your question, so you can adjust it.</p>` +
        `<p>Every day the Today page brings back one older note. Rereading old notes is how they turn into new ideas.</p>`,
    },
    {
      id: 'n_ai', c: 'c_start', created: ago(1), title: T.ai,
      html:
        `<p>The Assistant works in two ways.</p>` +
        `<p><b>Without a key</b> it runs in your browser: it picks the key sentences for a summary, suggests tags from your own words, finds action items, and gives you questions to grow an idea.</p>` +
        `<p><b>With a Claude API key</b>, Claude writes the summary, expands an idea into a plan, and answers questions across your notes from the search box. Add a key in Settings. It is stored only in this browser and sent only to Anthropic's API. Use a key from a separate workspace with a spending limit.</p>`,
    },
    {
      id: 'n_swap', c: 'c_ideas', stage: 'idea', title: T.swap,
      history: [
        [34, `<p>A tiny app for swapping books with people on your street.</p>`],
        [33, `<p>A tiny app for swapping books with people on your street. Shelf photo in, list of books out. Neighbours ask to borrow; the app reminds both sides when it's time to return.</p>`],
        [31, `<p>A tiny app for swapping books with people on your street. Shelf photo in, list of books out. Neighbours ask to borrow; the app reminds both sides when it's time to return.</p><p>Could start as a shared spreadsheet before it becomes an app. #idea #community</p>`],
      ],
    },
    {
      id: 'n_review', c: 'c_ideas', stage: 'shaping', created: ago(20), title: T.review,
      html:
        `<p>Thirty minutes every Friday to close open loops. Inspired by ${L('n_atomic', T.atomic)}: small, linked, revisited.</p>` +
        tasks(task('Pick a fixed time on Friday', true), task('Write a short checklist for the review'), task('Try it for four weeks and note what changes')) +
        `<p>#habits</p>`,
    },
    {
      id: 'n_site', c: 'c_projects', stage: 'doing', title: T.site, reminder: tomorrow9.getTime(),
      history: [
        [45, `<p>A simple site with my projects and a short bio.</p>` + tasks(task('Pick a domain name'), task('Write the bio'))],
        [30, `<p>A simple site with my projects, a short bio, and a few notes published from here.</p>` + tasks(task('Pick a domain name', true), task('Write the bio'), task('Choose three projects to show'))],
        [6, `<p>A simple site with my projects, a short bio, and a few notes published from here.</p>` + tasks(task('Pick a domain name', true), task('Write the bio', true), task('Choose three projects to show'), task('Publish on GitHub Pages'), task('Share with five friends for feedback')) + `<p>${L('n_swap', T.swap)} could be the first project page. #project</p>`],
      ],
    },
    {
      id: 'n_atomic', c: 'c_reading', created: ago(70), title: T.atomic,
      html:
        `<p>One idea per note. Small notes are easier to link, reuse and find. A long note hides its ideas; a set of short, linked notes shows them.</p>` +
        `<p>Write each note in your own words, as if explaining it to someone. If you can't, you haven't understood it yet.</p>` +
        `<p>Links matter more than folders: a note sits in one collection but can connect to many ideas. #reading #thinking</p>`,
    },
    {
      id: 'n_time', c: 'c_reading', created: ago(40), title: T.time,
      html:
        `<p>Long blocks of uninterrupted time produce better work than many short ones. Batch messages twice a day and keep the mornings for writing.</p>` +
        `<p>Rest is part of the work: ideas often arrive when you stop pushing, like on ${L('n_sunday', T.sunday)}. #reading #thinking</p>`,
    },
    {
      id: 'n_sunday', c: 'c_journal', created: ago(96), title: T.sunday,
      html:
        `<p>Walked without headphones for an hour. Three ideas came back that I had dropped weeks ago. Boredom seems to be where my best thinking starts.</p>` +
        `<p>Note to self: protect one empty afternoon each week. #reflection</p>`,
    },
    {
      id: 'n_autumn', c: 'c_journal', created: ago(25), title: T.autumn,
      html:
        `<p>Finishing small things beats starting big ones. The ${L('n_review', T.review)} idea came from noticing how many half-done tasks I carry around.</p>` +
        `<p>I want fewer projects and deeper ones next year. #reflection</p>`,
    },
    {
      id: 'n_grad', c: 'c_ideas', stage: 'idea', created: ago(8), title: T.grad,
      html:
        `<p>تطبيق يساعد الطلاب على تحويل ملاحظات المحاضرات إلى أسئلة مراجعة قصيرة، مع تذكير يومي.</p>` +
        tasks(task('مقابلة خمسة طلاب لفهم طريقة مراجعتهم'), task('رسم النسخة الأولى من الواجهة')) +
        `<p>#فكرة</p>`,
    },
    {
      id: 'n_spaced', ws: 'ws_study', c: 'c_courses', created: ago(50), title: T.spaced,
      html:
        `<p>Review something just before you would forget it. Each successful review pushes the next one further out: one day, three days, a week, a month.</p>` +
        tasks(task('Turn lecture notes into ten questions'), task('Review them on day 1, 3, 7 and 30')) +
        `<p>#learning</p>`,
    },
    {
      id: 'n_exam', ws: 'ws_study', c: 'c_courses', stage: 'doing', created: ago(12), title: T.exam,
      html:
        `<p>Three weeks until the exam. Start with hypothesis testing and regression; they carry most of the marks.</p>` +
        tasks(task('Collect past papers', true), task('Summarise each chapter on one page'), task('Practise two past papers under time')) +
        `<p>Use ${L('n_spaced', T.spaced)} for the formulas. #exam</p>`,
    },
  ];

  const notes = defs.map((d) => {
    let versions;
    let html;
    let created;
    if (d.history) {
      versions = d.history.map(([days, vh]) => ({ at: ago(days), title: d.title, html: vh, words: wordCount(htmlToText(vh)) }));
      html = d.history[d.history.length - 1][1];
      created = versions[0].at;
    } else {
      html = d.html;
      created = d.created;
      versions = [{ at: created, title: d.title, html, words: wordCount(htmlToText(html)) }];
    }
    return {
      id: d.id,
      workspaceId: d.ws || 'ws_mind',
      collectionId: d.c,
      title: d.title,
      html,
      stage: d.stage || null,
      pinned: !!d.pinned,
      reminder: d.reminder || null,
      locked: false,
      cipher: null,
      createdAt: created,
      updatedAt: versions[versions.length - 1].at,
      reviewedAt: null,
      versions,
    };
  });

  notes.sort((a, b) => b.updatedAt - a.updatedAt);
  return {
    version: 1,
    workspaces,
    collections,
    notes,
    settings: { workspaceId: 'ws_mind', lastNoteId: 'n_welcome' },
  };
}
