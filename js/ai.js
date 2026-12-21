// Assistant: Claude (official Anthropic SDK, bring-your-own key) with offline fallbacks.
// The key is the user's own, kept in this browser's localStorage and sent only to api.anthropic.com.

import { settings, findNoteByTitle } from './store.js';
import { summarizeOffline, keywords, expandOffline, extractActionsOffline } from './text.js';
import { esc } from './util.js';

const SDK_URL = 'https://esm.sh/@anthropic-ai/sdk@1';

export const MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
];
// Server-side refusal fallbacks are offered for these models; Haiku has none.
const FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-sonnet-5-5']);

export const hasKey = () => !!settings().aiKey?.trim();
export const modelLabel = () => MODELS.find((m) => m.id === settings().aiModel)?.label || settings().aiModel;

let sdk = null;
let client = null;
let clientKey = null;

async function getClient() {
  const key = settings().aiKey.trim();
  if (!sdk) {
    try {
      sdk = (await import(SDK_URL)).default;
    } catch {
      throw new Error("Couldn't load the Claude SDK. Check your internet connection and try again.");
    }
  }
  if (!client || clientKey !== key) {
    client = new sdk({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 2 });
    clientKey = key;
  }
  return client;
}

function friendlyError(e) {
  if (sdk && e instanceof sdk.AuthenticationError) return 'Claude did not accept the API key. Check the key in Settings.';
  if (sdk && e instanceof sdk.PermissionDeniedError) return 'This API key is not allowed to use that model or to call the API from a browser.';
  if (sdk && e instanceof sdk.RateLimitError) return 'Too many requests right now. Wait a minute and try again.';
  if (sdk && e instanceof sdk.APIConnectionError) return "Couldn't reach Anthropic's API. Check your connection.";
  if (sdk && e instanceof sdk.APIError) return `Claude returned an error (${e.status ?? 'unknown'}): ${e.message}`;
  return e?.message || String(e);
}

const SYSTEM = [
  'You are the writing assistant inside MindSpace, a personal notes app.',
  'Work only from the note or notes the user gives you. Do not invent facts about the user.',
  'Reply in the same language as the note.',
  'Format with these markers only: "## " for a heading, "- " for a bullet, "[ ] " for a task, **bold** for emphasis.',
  'Write [[Exact note title]] when you refer to one of the provided notes.',
  'No preamble and no closing remarks.',
].join('\n');

const noteBlock = (title, text) => `<note title="${esc(title || 'Untitled')}">\n${text.slice(0, 12000)}\n</note>`;

const KINDS = {
  summarize: {
    label: 'Summary',
    effort: 'low',
    prompt: (t, x) => `${noteBlock(t, x)}\n\nSummarize this note in two to four short bullet points that keep its key ideas.`,
    offline: (t, x) => summarizeOffline(x, 3).map((s) => `- ${s}`).join('\n') || '- This note is empty.',
  },
  expand: {
    label: 'Expanded idea',
    effort: 'medium',
    prompt: (t, x) =>
      `${noteBlock(t, x)}\n\nHelp me develop this idea. Use these sections: ## Why it matters, ## Who it's for, ## Smallest first version, ## Open questions (two or three bullets each), then ## Next steps with three tasks written as "[ ] ".`,
    offline: (t, x) =>
      expandOffline(t, x)
        .map((s) => `## ${s.h}\n${s.items ? s.items.map((i) => `- ${i}`).join('\n') : s.tasks.map((i) => `[ ] ${i}`).join('\n')}`)
        .join('\n'),
  },
  tags: {
    label: 'Suggested tags',
    effort: 'low',
    prompt: (t, x) =>
      `${noteBlock(t, x)}\n\nSuggest three to five short tags for this note. Reply with only the tags on one line, separated by spaces, each starting with #, lowercase, words joined with hyphens.`,
    offline: (t, x) => keywords(`${t} ${x}`, 4).map((k) => `#${k}`).join(' '),
  },
  tasks: {
    label: 'Tasks found',
    effort: 'low',
    prompt: (t, x) =>
      `${noteBlock(t, x)}\n\nList the concrete action items this note implies, one per line, each starting with "[ ] ". If there are none, reply with exactly: none`,
    offline: (t, x) => {
      const a = extractActionsOffline(x);
      return a.length ? a.map((s) => `[ ] ${s}`).join('\n') : 'none';
    },
  },
};

export const kindLabel = (kind) => KINDS[kind]?.label || 'Assistant';

async function streamClaude(userContent, effort, { onText, signal }) {
  const c = await getClient();
  const model = settings().aiModel;
  const params = {
    model,
    max_tokens: 8000,
    system: SYSTEM,
    output_config: { effort },
    messages: [{ role: 'user', content: userContent }],
  };
  const stream = FALLBACK_MODELS.has(model)
    ? c.beta.messages.stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, { signal })
    : c.messages.stream(params, { signal });
  let acc = '';
  stream.on('text', (t) => {
    acc += t;
    onText?.(acc);
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error('Claude declined this request. Try rephrasing the note or question.');
  return msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
}

/**
 * Run an assistant action on one note.
 * Returns {text, source: 'claude'|'offline', error?}.
 */
export async function assist(kind, title, text, { onText, signal } = {}) {
  const k = KINDS[kind];
  if (hasKey()) {
    try {
      const out = await streamClaude(k.prompt(title, text), k.effort, { onText, signal });
      return { text: out, source: 'claude' };
    } catch (e) {
      if (e?.name === 'AbortError' || (sdk && e instanceof sdk.APIUserAbortError)) throw e;
      return { text: k.offline(title, text), source: 'offline', error: friendlyError(e) };
    }
  }
  return { text: k.offline(title, text), source: 'offline' };
}

/** Answer a question across several notes (needs a key). */
export async function askNotes(question, notes, { onText, signal } = {}) {
  const blocks = notes.map((n) => noteBlock(n.title, n.text.slice(0, 4000))).join('\n\n');
  const content = `${blocks}\n\nMy question: ${question}\n\nAnswer from these notes only. If they don't contain the answer, say so in one sentence. Keep it short.`;
  try {
    return { text: await streamClaude(content, 'medium', { onText, signal }), source: 'claude' };
  } catch (e) {
    if (e?.name === 'AbortError' || (sdk && e instanceof sdk.APIUserAbortError)) throw e;
    return { text: '', source: 'claude', error: friendlyError(e) };
  }
}

/** Check a key with the free Models endpoint (no tokens used). */
export async function testKey() {
  try {
    const c = await getClient();
    await c.models.retrieve(settings().aiModel);
    return { ok: true };
  } catch (e) {
    if (sdk && e instanceof sdk.NotFoundError) return { ok: false, error: 'The key works, but this model isn’t available to it. Pick another model.' };
    return { ok: false, error: friendlyError(e) };
  }
}

/** Convert the assistant's small markdown subset into note HTML. */
export function mdLiteToHtml(md) {
  const inline = (s) =>
    esc(s)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/\[\[(.+?)\]\]/g, (m, title) => {
        const n = findNoteByTitle(title.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'"));
        return n ? `<a class="wikilink" data-note-id="${n.id}" contenteditable="false">${esc(n.title)}</a>` : title;
      });
  const out = [];
  let list = null; // 'ul' | 'ol' | 'check'
  const close = () => {
    if (list) out.push(list === 'ol' ? '</ol>' : '</ul>');
    list = null;
  };
  const open = (type) => {
    if (list === type) return;
    close();
    out.push(type === 'check' ? '<ul class="checklist">' : type === 'ol' ? '<ol>' : '<ul>');
    list = type;
  };
  for (const raw of (md || '').split('\n')) {
    const line = raw.trim();
    let m;
    if (!line) {
      close();
    } else if ((m = line.match(/^#{1,3}\s+(.*)/))) {
      close();
      out.push(`<h2>${inline(m[1])}</h2>`);
    } else if ((m = line.match(/^(?:[-*]\s+)?\[( |x|X)?\]\s*(.*)/))) {
      open('check');
      out.push(`<li data-checked="${m[1] && m[1] !== ' ' ? 'true' : 'false'}">${inline(m[2])}</li>`);
    } else if ((m = line.match(/^[-*•]\s+(.*)/))) {
      open('ul');
      out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = line.match(/^\d+[.)]\s+(.*)/))) {
      open('ol');
      out.push(`<li>${inline(m[1])}</li>`);
    } else {
      close();
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  close();
  return out.join('');
}
