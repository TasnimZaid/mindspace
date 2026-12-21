// Language helpers that run fully offline: tokenizing, TF-IDF similarity,
// extractive summaries, keyword picks and idea prompts.

const STOP = new Set(
  (
    'a about above after again against all am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves also get got make made like one two use using used way much many well really thing things want need still even every let lets ' +
    'من في على إلى الى عن مع هذا هذه ذلك تلك التي الذي الذين ما لا لم لن أن ان إن كان كانت يكون هو هي هم نحن أنا انا كل بعض أو او ثم قد كما بين عند حتى لكن ف و ب ل'
  ).split(/\s+/),
);

export function stem(w) {
  if (!/^[a-z]+$/.test(w) || w.length < 5) return w;
  if (w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.endsWith('ing') && w.length > 6) return w.slice(0, -3);
  if (w.endsWith('ed') && w.length > 5) return w.slice(0, -2);
  if (w.endsWith('es') && w.length > 5 && /(ss|x|ch|sh)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

export function tokenize(text, { keepStop = false } = {}) {
  const words = (text || '').toLowerCase().match(/[\p{L}][\p{L}\p{N}'’-]*/gu) || [];
  const out = [];
  for (let w of words) {
    w = w.replace(/['’-]+$/g, '');
    if (w.length < 2) continue;
    if (!keepStop && STOP.has(w)) continue;
    out.push(stem(w));
  }
  return out;
}

/** Build TF-IDF vectors for a list of docs [{id, text, title}]. */
export function buildIndex(docs) {
  const df = new Map();
  const tfs = docs.map((d) => {
    const toks = [...tokenize(d.title), ...tokenize(d.title), ...tokenize(d.title), ...tokenize(d.text)];
    const tf = new Map();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
    return { id: d.id, tf, len: toks.length };
  });
  const N = docs.length || 1;
  const idf = (t) => Math.log(1 + N / (df.get(t) || 1));
  const vectors = new Map();
  for (const { id, tf } of tfs) {
    const v = new Map();
    let norm = 0;
    for (const [t, c] of tf) {
      const w = (1 + Math.log(c)) * idf(t);
      v.set(t, w);
      norm += w * w;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [t, w] of v) v.set(t, w / norm);
    vectors.set(id, v);
  }
  return { vectors, idf, df, N };
}

export function cosine(a, b) {
  if (!a || !b) return 0;
  const [s, l] = a.size < b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [t, w] of s) {
    const o = l.get(t);
    if (o) dot += w * o;
  }
  return dot;
}

/** Shared terms that explain why two notes are similar. */
export function sharedTerms(a, b, k = 3) {
  if (!a || !b) return [];
  const out = [];
  for (const [t, w] of a) {
    const o = b.get(t);
    if (o) out.push([t, w * o]);
  }
  return out.sort((x, y) => y[1] - x[1]).slice(0, k).map((x) => x[0]);
}

export function splitSentences(text) {
  return (text || '')
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?؟।])\s+|\n+/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);
}

/** Extractive summary: picks the highest-weighted sentences, kept in original order. */
export function summarizeOffline(text, maxSentences = 3) {
  const lines = (text || '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const sentences = lines.flatMap(splitSentences);
  if (sentences.length <= maxSentences) return sentences;
  const freq = new Map();
  for (const t of tokenize(text)) freq.set(t, (freq.get(t) || 0) + 1);
  const scored = sentences.map((s, i) => {
    const toks = tokenize(s);
    const score = toks.reduce((acc, t) => acc + (freq.get(t) || 0), 0) / Math.sqrt(toks.length + 1);
    const pos = i === 0 ? 1.25 : 1;
    return { s, i, score: score * pos };
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSentences)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.s);
}

/** Top keywords for tags (raw words, not stems, for readability). */
export function keywords(text, k = 5, exclude = []) {
  const words = (text || '').toLowerCase().match(/[\p{L}][\p{L}\p{N}-]{2,}/gu) || [];
  const freq = new Map();
  for (const w of words) {
    if (STOP.has(w) || exclude.includes(w)) continue;
    freq.set(w, (freq.get(w) || 0) + 1);
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, k)
    .map((x) => x[0]);
}

/** Offline "Idea expansion": structured questions built from the idea's own words. */
export function expandOffline(title, text) {
  const keys = keywords(`${title} ${text}`, 3);
  const subject = title || keys.join(', ') || 'this idea';
  return [
    { h: 'Who is it for?', items: [`Name one real person who would use “${subject}”.`, 'What are they doing today instead?'] },
    { h: 'Why does it matter?', items: ['What gets easier, cheaper or more fun once it exists?', 'What happens if you never build it?'] },
    { h: 'Smallest version', items: ['What could you try in one afternoon?', 'What would you leave out of the first version?'] },
    { h: 'Risks and questions', items: ['What is the riskiest assumption?', keys[1] ? `What do you still need to learn about ${keys[1]}?` : 'What do you still need to learn?'] },
    { h: 'Next steps', tasks: ['Write the one-sentence pitch', 'Talk to one person who would use it', 'Sketch the first version'] },
  ];
}

const VERBS = 'call|email|text|send|buy|book|write|finish|fix|review|plan|schedule|read|prepare|ask|check|update|try|make|draft|set up|sketch|talk to|find|test|build|start|clean|pay|order|research|share|post|reply|follow up|cancel|renew|print|learn|practi[cs]e|visit|meet|list|pick|bring|collect|submit';
const IMPERATIVE_RE = new RegExp(`^(?:please\\s+)?(?:${VERBS})\\b`, 'i');
const OBLIGATION_RE = /\b(?:need to|needs to|have to|has to|must|should|remember to|don't forget to|do not forget to|todo:?|to-do:?)\s+(.+)/i;
const AR_RE = /(?:لازم|يجب|بدي|بدنا|لا تنسى|لا تنس|تذكير:?)\s+(.+)/;

/** Offline "Find tasks": keeps sentences that read as something to do. */
export function extractActionsOffline(text) {
  const out = [];
  for (const raw of splitSentences(text)) {
    if (raw.length > 160) continue;
    const s = raw.replace(/^[-*•]\s*/, '').trim();
    let t = null;
    if (IMPERATIVE_RE.test(s)) t = s;
    else t = s.match(OBLIGATION_RE)?.[1] || s.match(AR_RE)?.[1] || null;
    if (!t) continue;
    t = t.replace(/\s#[\p{L}\p{N}_-]+/gu, '').replace(/[.!؛;]+$/, '').trim();
    if (t.length < 3) continue;
    t = t.charAt(0).toUpperCase() + t.slice(1);
    if (!out.includes(t)) out.push(t);
  }
  return out.slice(0, 8);
}
