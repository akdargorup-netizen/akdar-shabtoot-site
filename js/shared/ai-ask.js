import { loadAiPool } from './ai-sources.js';
import { prepareQuery, normalizeText, scoreKey } from './arabic-search.js';
import { expandAliases, aliasBase, wordInText, VILLAGE_NAME_WORDS } from './ai-aliases.js';
import { getCachedAnswer, putCachedAnswer } from './ai-answer-cache.js';
import { askEndpoints, markAskDown, markAskUp, refreshRemoteConfig } from '../data/remote-config.js';
function getCid() {
try {
let id = localStorage.getItem('akdar_cid');
if (!id || !/^[A-Za-z0-9_-]{16,40}$/.test(id)) {
id = (crypto?.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2))).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 36);
if (id.length < 16) id = id.padEnd(16, 'x');
localStorage.setItem('akdar_cid', id);
}
return id;
} catch { return ''; }
}
async function askFetch(init) {
const eps = askEndpoints();
let lastErr = null;
for (let i = 0; i < eps.length; i++) {
const last = i === eps.length - 1;
try {
const res = await fetch(eps[i], init);
if (res.status < 500 || last) { if (res.status < 500) markAskUp(eps[i]); return res; }
markAskDown(eps[i]);
} catch (e) {
if (init?.signal?.aborted) throw e;
markAskDown(eps[i]);
lastErr = e;
if (last) throw e;
}
}
throw lastErr || new Error('network');
}
refreshRemoteConfig();
let _warmed = false;
export function warmAskFunction() {
if (_warmed) return;
const conn = navigator.connection;
if (conn && conn.saveData) return;
_warmed = true;
askFetch({
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ mode: 'warm' }),
keepalive: true,
}).catch(() => {});
}
const MAX_ARTICLES_FOR_AI = 4;
const MAX_INDEX = 180;
const MIN_PER_SOURCE = 12;
const MIN_ARTICLE_SCORE = 2.5;
const REL_FLOOR = 0.6;
const PARAS_PER_ARTICLE = 2;
const TEXT_PER_ARTICLE = 950;
const STOP = new Set([
'ما', 'ماذا', 'من', 'متي', 'اين', 'وين', 'كيف', 'ليش', 'لماذا', 'هل', 'ايش', 'شنو', 'مين', 'متى',
'في', 'علي', 'عن', 'الي', 'الى', 'مع', 'هو', 'هي', 'هذا', 'هذه', 'ده', 'دي', 'دا', 'ذلك', 'التي', 'الذي',
'كان', 'كانت', 'يكون', 'فيه', 'عندكم', 'عندنا', 'لو', 'ممكن', 'عايز', 'اريد', 'ابغي', 'اعرف', 'قول', 'قولي',
'لي', 'لنا', 'بتاع', 'بتاعت', 'تاع', 'كل', 'شي', 'شيء', 'بلد', 'البلد', 'قريه', 'القريه', 'شبتوت', 'بحري',
'عرفني', 'عرفنا', 'عرفيني', 'عرف', 'حدثني', 'احكي', 'احكيلي', 'اخبرني', 'اخبرنا', 'نبذه', 'لمحه', 'معلومات', 'معلومه', 'تعريف', 'اشرح', 'اشرحلي', 'تكلم', 'تكلمني', 'تحدث',
'اقول', 'نقول', 'يقال', 'تقال', 'نوبيه', 'النوبيه', 'بالنوبيه', 'انداندي', 'بالانداندي', 'ترجم', 'ترجمه',
...VILLAGE_NAME_WORDS,
].map(normalizeText));
function keywords(question) {
const pq = prepareQuery(question);
const seen = new Set();
return pq.tokens
.map((t) => t.stripped)
.filter((w) => w.length >= 2 && !STOP.has(w) && !(w.length > 3 && /^[بلكوف]/.test(w) && STOP.has(w.slice(1))) && !seen.has(w) && seen.add(w))
.slice(0, 5);
}
function searchWords(question) {
return expandAliases(keywords(question));
}
const _normCache = new Map();
function normalized(a) {
const paras = a.paras || [];
const key = `${a.type}|${a.id}`;
const len = paras.reduce((n, p) => n + p.length, 0);
const hit = _normCache.get(key);
if (hit && hit.len === len) return hit;
const rec = { len, title: normalizeText(a.title || ''), paras, norm: paras.map(normalizeText) };
_normCache.set(key, rec);
return rec;
}
function wordWeights(pool, words) {
const N = Math.max(pool.length, 1);
const w = {};
words.forEach((word) => {
const df = pool.reduce((n, a) => {
const r = normalized(a);
return n + (wordInText(r.title, word) || r.norm.some((p) => wordInText(p, word)) ? 1 : 0);
}, 0);
w[word] = df ? Math.log(1 + N / df) : 0;
});
return w;
}
function scoreArticle(a, words, weight, boost = 0) {
const rec = normalized(a);
let titleScore = 0;
words.forEach((w) => { if (wordInText(rec.title, w)) titleScore += 3 * weight[w]; });
const scores = rec.norm.map((p) => words.reduce((n, w) => n + (wordInText(p, w) ? weight[w] : 0), 0));
const sorted = [...scores].sort((x, y) => y - x);
let total = titleScore + (sorted[0] || 0) + 0.5 * (sorted[1] || 0);
if (boost && total > 0 && String(a.type).startsWith('nubian')) total += boost;
return { total, scores, rec };
}
function buildArticleItem(a, scored) {
const { scores, rec } = scored;
const idx = a.keepAll
? rec.paras.map((_, i) => i).slice(0, a.maxParas || PARAS_PER_ARTICLE)
: scores
.map((s, i) => ({ s, i }))
.sort((x, y) => y.s - x.s || x.i - y.i)
.slice(0, a.maxParas || PARAS_PER_ARTICLE)
.filter((x, k) => k === 0 || x.s > 0)
.map((x) => x.i)
.sort((x, y) => x - y);
let text = idx.map((i) => rec.paras[i]).join(' ');
if (text.length > TEXT_PER_ARTICLE) {
if (a.keepAll && idx.length > 1) {
const tail = idx.slice(1).map((i) => rec.paras[i]).join(' ');
const room = TEXT_PER_ARTICLE - tail.length - 1;
text = room >= 150 ? `${rec.paras[idx[0]].slice(0, room)} ${tail}` : text.slice(0, TEXT_PER_ARTICLE);
} else {
text = text.slice(0, TEXT_PER_ARTICLE);
}
}
if (a.date) text = `(بتاريخ ${a.date}) ${text}`;
if (a.source) text = `(المصدر: ${a.source}) ${text}`;
return { type: a.label || 'تاريخ', title: a.title, text };
}
async function loadPool() {
return loadAiPool();
}
function buildIndex(pool, words, boost = 0) {
if (pool.length <= MAX_INDEX) return pool;
const weight = wordWeights(pool, words);
const scored = pool.map((a, i) => ({ a, i, t: scoreArticle(a, words, weight, boost).total }));
const keep = new Set();
const bySource = new Map();
scored.forEach((x) => {
if (!bySource.has(x.a.type)) bySource.set(x.a.type, []);
bySource.get(x.a.type).push(x);
});
bySource.forEach((list) => {
list.sort((x, y) => y.t - x.t || x.i - y.i).slice(0, MIN_PER_SOURCE).forEach((x) => keep.add(x.i));
});
[...scored].sort((x, y) => y.t - x.t || x.i - y.i).forEach((x) => {
if (keep.size < MAX_INDEX) keep.add(x.i);
});
return pool.filter((_, i) => keep.has(i));
}
function rankLocal(pool, words, boost = 0) {
const weight = wordWeights(pool, words);
const ranked = pool
.map((a) => ({ a, sc: scoreArticle(a, words, weight, boost) }))
.filter((x) => x.sc.total >= MIN_ARTICLE_SCORE)
.sort((x, y) => y.sc.total - x.sc.total);
return { ranked, weight };
}
const ROUTE_TIMEOUT_MS = 2000;
const ROUTE_SKIP_SCORE = 10;
const ROUTE_PAUSE_MS = 10 * 60 * 1000;
let _routeOffUntil = 0;
async function routeWithModel(question, index) {
if (Date.now() < _routeOffUntil) return null;
const ctrl = new AbortController();
const timer = setTimeout(() => ctrl.abort(), ROUTE_TIMEOUT_MS);
try {
const res = await askFetch({
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ mode: 'route', question, titles: index.map((a) => `${a.label}: ${a.title}`), cid: getCid() }),
signal: ctrl.signal,
});
if (res.status === 429) {
const d = await res.json().catch(() => ({}));
if (d.error === 'daily-limit-site') _routeOffUntil = Date.now() + ROUTE_PAUSE_MS;
return null;
}
if (!res.ok) return null;
const data = await res.json();
if (data.disabled) { _routeOffUntil = Date.now() + 24 * 60 * 60 * 1000; return null; }
const idx = (Array.isArray(data.articles) ? data.articles : [])
.map((n) => Number(n) - 1)
.filter((i) => Number.isInteger(i) && i >= 0 && i < index.length);
const words = Array.isArray(data.words) ? data.words.map(String).slice(0, 6) : [];
return { idx, words };
} catch {
return null;
} finally {
clearTimeout(timer);
}
}
function nubianIntent(question) {
return /نوب|اندندي|انداندي|ترجم|(كيف|شلون) (اقول|نقول|يقال)/.test(normalizeText(question));
}
const OVERVIEW_TYPES = ['history', 'association'];
const OVERVIEW_TITLE_HINTS = [/قرية نوبية/, /حكاية المكان/, /نسيج اجتماعي/];
async function overviewContext() {
const pool = await loadPool();
const items = [];
const seen = new Set();
const add = (a) => {
if (!a || seen.has(a) || items.length >= MAX_ARTICLES_FOR_AI) return;
seen.add(a);
items.push(buildArticleItem(a, scoreArticle(a, [], {})));
};
const hist = pool.filter((a) => a.type === 'history');
OVERVIEW_TITLE_HINTS.forEach((rx) => { if (seen.size < 2) add(hist.find((a) => rx.test(a.title || ''))); });
hist.filter((a) => a.section === 'roots' && a.important).forEach((a) => { if (seen.size < 2) add(a); });
add(pool.find((a) => a.type === 'assoc-about'));
if (items.length < 3) OVERVIEW_TYPES.forEach((tp) => { pool.filter((a) => a.type === tp).slice(0, 2).forEach(add); });
return items.slice(0, MAX_ARTICLES_FOR_AI);
}
const MAX_NAME_DOCS = 5;
const MAX_NAME_PARAS = 3;
const LONG_PARA = 420;
const NAME_TITLES = new Set([
'شيخ', 'حاج', 'حاجه', 'استاذ', 'استاذه', 'دكتور', 'دكتوره', 'مهندس', 'بروفيسور', 'عم', 'خال', 'معلم',
'مرحوم', 'مرحومه', 'سيد', 'عمده', 'فقيه', 'ود',
].map(normalizeText));
const PERSON_LEAD_RE = /^(?:من|منو|مين)(?: (?:هو|هي|هذا|ده|دا|دي|هاذا))?(?: |$)|^(?:عرفني|عرفنا|حدثني|حدثنا|اخبرني|اخبرنا|احكي لي|احكي|قول لي|قولي|نبذه|سيره|ترجمه|قصه|هل تعرف|ماذا تعرف|شنو تعرف|ايش تعرف|ما تعرف|تعرف)(?: (?:عن|ب|بي))?(?: |$)/;
const LEAD_WORDS = new Set(['من', 'منو', 'مين', 'عرفني', 'عرفنا', 'حدثني', 'حدثنا', 'اخبرني', 'اخبرنا', 'احكي', 'قول', 'قولي', 'هل', 'ماذا', 'شنو', 'ايش', 'ما', 'تعرف',
'هو', 'هي', 'هذا', 'ده', 'دا', 'دي', 'عن', 'ب', 'بي', 'لي', 'نبذه', 'سيره', 'ترجمه', 'قصه', 'معلومات', 'لو', 'سمحت', 'ممكن'].map(normalizeText));
const INTERROGATIVES = new Set(['كيف', 'متي', 'متى', 'اين', 'وين', 'ليش', 'لماذا', 'كم', 'هل', 'ما', 'ماذا', 'ايش', 'شنو', 'عايز', 'اريد', 'ممكن'].map(normalizeText));
function nameIntent(question, pool) {
const lead = PERSON_LEAD_RE.test(normalizeText(question));
const all = prepareQuery(question).tokens.map((t) => t.stripped);
const names = all
.filter((t) => t.length >= 2 && !LEAD_WORDS.has(t) && !NAME_TITLES.has(t) && !NAME_TITLES.has(aliasBase(t)) && !STOP.has(t))
.slice(0, 4);
if (!names.length) return null;
if (!lead) {
if (names.length < 2 || all.length > 5 || all.some((t) => INTERROGATIVES.has(t))) return null;
} else if (names.length === 1) {
const w = names[0];
const df = pool.reduce((n, a) => { const r = normalized(a); return n + (r.title.includes(w) || r.norm.some((p) => p.includes(w)) ? 1 : 0); }, 0);
if (df < 1 || df > 3) return null;
}
return { groups: names.map((w) => expandAliases([w])) };
}
function paraMatches(p, groups) {
return groups.every((alts) => alts.some((w) => wordInText(p, w)));
}
function focusText(raw, norm, groups) {
if (raw.length <= LONG_PARA) return raw;
const sents = raw.split(/(?<=[.!؟?])\s+/);
const ns = sents.map(normalizeText);
const keep = new Set();
ns.forEach((n, i) => {
if (groups.some((alts) => alts.some((w) => wordInText(n, w)))) { if (i > 0) keep.add(i - 1); keep.add(i); }
});
if (!keep.size) return raw.slice(0, LONG_PARA);
return [...keep].sort((a, b) => a - b).map((i) => sents[i]).join(' ');
}
function buildNameItem(a, rec, hitIdx, groups, titleHit) {
let idx = hitIdx;
if (idx.length > MAX_NAME_PARAS) {
const count = (i) => groups.reduce((n, alts) => n + alts.reduce((m, w) => m + (wordInText(rec.norm[i], w) ? 1 : 0), 0), 0);
idx = [...idx].sort((x, y) => count(y) - count(x) || x - y).slice(0, MAX_NAME_PARAS).sort((x, y) => x - y);
}
if (!idx.length && titleHit) idx = rec.paras.map((_, i) => i).slice(0, 2);
let text = idx.map((i) => focusText(rec.paras[i], rec.norm[i], groups)).join(' ');
if (text.length > TEXT_PER_ARTICLE) text = text.slice(0, TEXT_PER_ARTICLE);
if (a.date) text = `(بتاريخ ${a.date}) ${text}`;
if (a.source) text = `(المصدر: ${a.source}) ${text}`;
return { type: a.label || 'تاريخ', title: a.title, text };
}
const FUZZY_MAX_PARAS = 6000;
function nameSearch(pool, nm) {
const { groups } = nm;
const found = [];
pool.forEach((a) => {
const rec = normalized(a);
const hitIdx = [];
rec.norm.forEach((p, i) => { if (paraMatches(p, groups)) hitIdx.push(i); });
const titleHit = paraMatches(rec.title, groups);
if (hitIdx.length || titleHit) found.push({ a, rec, hitIdx, titleHit, score: (titleHit ? 5 : 0) + hitIdx.length });
});
if (!found.length && pool.reduce((n, a) => n + (a.paras?.length || 0), 0) <= FUZZY_MAX_PARAS) {
const pq = prepareQuery(groups.map((alts) => alts[0]).join(' '));
pool.forEach((a) => {
const rec = normalized(a);
const hitIdx = [];
rec.norm.forEach((p, i) => { if (scoreKey(p, pq) > 0) hitIdx.push(i); });
const titleHit = scoreKey(rec.title, pq) > 0;
if (hitIdx.length || titleHit) found.push({ a, rec, hitIdx, titleHit, score: (titleHit ? 5 : 0) + hitIdx.length });
});
}
return found
.sort((x, y) => y.score - x.score)
.slice(0, MAX_NAME_DOCS)
.map((f) => buildNameItem(f.a, f.rec, f.hitIdx, groups, f.titleHit));
}
const NAME_SKIP = new Set(['من', 'منو', 'مين', 'هو', 'هي', 'عن', 'في', 'عرفني', 'حدثني', 'اخبرني', 'شبتوت', 'بحري', 'التنجلاب', 'الفحلاب', 'قريه', 'القريه', 'البلد'].map(normalizeText));
const NOT_A_SURNAME = new Set(('من في علي الي عن مع هو هي كان كانت قد ثم او ان الذي التي حيث بعد قبل عند هذا هذه ذلك كل بين حتي لقد وقد '
+ 'انه ان كما ايضا قال قام عمل تولي درس توفي ولد يعد يعتبر اول احد له لها به بها منذ خلال عام سنه رحمه الله').split(' ').map(normalizeText));
export async function namesakes(question) {
const lead = PERSON_LEAD_RE.test(normalizeText(question));
if (!lead && normalizeText(question).split(' ').length !== 1) return [];
const asked = normalizeText(question).split(' ')
.filter((w) => w && !NAME_SKIP.has(w) && !NAME_TITLES.has(w));
if (asked.length !== 1 || asked[0].length < 3 || asked[0].startsWith('ال')
|| INTERROGATIVES.has(asked[0]) || LEAD_WORDS.has(asked[0])) return [];
const [name] = asked;
const pool = await loadPool();
if (!lead) {
const article = `ال${name}`;
let n = 0;
for (const a of pool) for (const para of a.paras || []) n += normalizeText(para).split(' ').filter((w) => w === article).length;
if (n > 1) return [];
}
const found = new Map();
for (const a of pool) {
for (const para of a.paras || []) {
for (const chunk of String(para).split(/[^\u0621-\u065F\u0670-\u06D3 ]+/)) {
const raw = chunk.split(' ').filter(Boolean);
const norm = raw.map(normalizeText);
norm.forEach((w, i) => {
const next = norm[i + 1];
if (w !== name || !next || next.length < 3 || next.startsWith('و') || NOT_A_SURNAME.has(next)) return;
const len = next === 'عبد' && raw[i + 2] ? 3 : 2;
const hit = found.get(next) || { full: raw.slice(i, i + len).join(' '), n: 0 };
hit.n += 1;
found.set(next, hit);
});
}
}
}
const titles = pool.map((a) => ` ${normalizeText(a.title)} `);
const names = [...found].filter(([next]) => titles.some((t) => t.includes(` ${name} ${next} `))).map(([, h]) => h);
if (names.length < 2) return [];
return names.sort((x, y) => y.n - x.n).slice(0, 4).map((h) => `من هو ${h.full}؟`);
}
export async function gatherContext(question) {
const words = searchWords(question);
if (!words.length) {
return /شبتوت|بحري|تنجلاب|القريه|البلد/.test(normalizeText(question)) ? overviewContext() : [];
}
const boost = nubianIntent(question) ? 8 : 0;
const pool = await loadPool();
const nm = nameIntent(question, pool);
if (nm) {
const named = nameSearch(pool, nm);
if (named.length) return named;
}
const index = buildIndex(pool, words, boost);
const local = rankLocal(pool, words, boost);
const strongLocal = (local.ranked[0]?.sc.total || 0) >= ROUTE_SKIP_SCORE;
const flag = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const routeOff = flag('ai-route') === 'off';
let route = (index.length && !strongLocal && !routeOff) ? await routeWithModel(question, index) : null;
if (route && !route.idx.length && !route.words.length) route = null;
let articles = [];
if (route && route.idx.length) {
const extra = keywords(route.words.join(' '));
const allWords = [...new Set([...words, ...extra])];
const weight = wordWeights(pool, allWords);
const chosen = route.idx.map((i) => index[i]);
const items = chosen.map((a) => buildArticleItem(a, scoreArticle(a, allWords, weight, boost)));
const top = local.ranked[0];
if (top && top.sc.total >= 15 && !chosen.includes(top.a)) items.push(buildArticleItem(top.a, top.sc));
articles = items.slice(0, MAX_ARTICLES_FOR_AI);
} else {
let ranked = local.ranked;
if (route && route.words.length) {
const allWords = [...new Set([...words, ...expandAliases(keywords(route.words.join(' ')))])];
ranked = rankLocal(pool, allWords, boost).ranked;
}
if (ranked.length) {
const floor = ranked[0].sc.total * REL_FLOOR;
articles = ranked.filter((x) => x.sc.total >= floor)
.slice(0, MAX_ARTICLES_FOR_AI).map((x) => buildArticleItem(x.a, x.sc));
}
}
return articles;
}
function withItems(err, items, detail) {
err.items = items;
if (detail) err.detail = detail;
return err;
}
function fetchFailed(items) {
if (typeof navigator !== 'undefined' && navigator.onLine === false) return withItems(new Error('network'), items);
return withItems(new Error('unavailable'), items, 'fetch-failed');
}
const SOURCE_KIND = {
'تاريخ': 'مقالة', 'رابطة': 'مقالة', 'خبر': 'خبر', 'مشروع': 'مشروع',
'فيديو مناسبة': 'فيديو', 'فيديو ذاكرة': 'فيديو',
'قاموس نوبي': 'قاموس الكلمات', 'عبارات نوبية': 'تعلّم الكلام',
'جهة عامة': 'دليل الاتصال', 'معلومة': 'هل تعلم؟',
'نبذة الرابطة': '', 'الدستور': '', 'لوائح الرابطة': '', 'عن التطبيق': '',
};
function labelSources(sources, items) {
const list = Array.isArray(sources) ? sources : [];
return list.filter(Boolean).map((t) => {
const hit = (items || []).find((i) => i && i.title === t);
const kind = hit ? SOURCE_KIND[hit.type] : '';
return kind ? `${kind} «${t}»` : String(t);
});
}
const FINAL_FAILURES = new Set(['no-key', 'key-rejected', 'model-missing', 'quota', 'bad-request']);
export function isFollowUp(q) {
const n = normalizeText(q);
const words = n.split(' ');
return /^(و|طيب |طب )/.test(n) || words.length <= 2 && /^(متي|متين|وين|كيف|ليه|ليش|كم)/.test(n)
|| words.length <= 6 && (/(^| )(هو|هي|ده|دي|دا|عنه|عنها|فيه|فيها|بتاعه|بتاعو)( |$)/.test(n) || /(بناه|اسسه|عملو|توفي|مات|ولد|اتولد)( |$)/.test(n) && words.length <= 3);
}
async function contextFor(q, prev) {
const items = await gatherContext(q);
if (!prev) return items;
const before = await gatherContext(prev.q);
const seen = new Set();
return [...before.slice(0, 3), ...items].filter((x) => !seen.has(x.title + x.text) && seen.add(x.title + x.text)).slice(0, 6);
}
export async function understand(question, history) {
const ctrl = new AbortController();
const timer = setTimeout(() => ctrl.abort(), 5000);
try {
const res = await askFetch({
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ mode: 'understand', question, history, cid: getCid() }),
signal: ctrl.signal,
});
const d = res.ok ? await res.json() : null;
return d?.question || d?.reply ? d : null;
} catch {
return null;
} finally {
clearTimeout(timer);
}
}
async function postOnce(q, items) {
let res;
try {
res = await askFetch({
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ question: q, items, cid: getCid() }),
});
} catch {
throw fetchFailed(items);
}
const data = await res.json().catch(() => ({}));
if (!res.ok) {
const detail = data.detail || (data.error ? '' : `http-${res.status}`);
throw withItems(new Error(data.error || 'unavailable'), items, detail);
}
return { answer: data.answer, sources: labelSources(data.sources, items), items };
}
export async function askAkdar(question) {
const q = String(question || '').trim();
if (!q) throw new Error('empty');
const items = await gatherContext(q);
try {
return await postOnce(q, items);
} catch (err) {
const retryable = err.message === 'unavailable' && !FINAL_FAILURES.has(err.detail);
if (!retryable) throw err;
await new Promise((r) => setTimeout(r, 700));
return postOnce(q, items);
}
}
async function streamOnce(q, items, onText, history) {
let res;
try {
res = await askFetch({
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ question: q, items, history, stream: true, cid: getCid() }),
});
} catch {
throw fetchFailed(items);
}
const isSse = (res.headers.get('content-type') || '').includes('text/event-stream');
if (!isSse || !res.body) {
const data = await res.json().catch(() => ({}));
if (!res.ok) {
const detail = data.detail || (data.error ? '' : `http-${res.status}`);
throw withItems(new Error(data.error || 'unavailable'), items, detail);
}
return { answer: data.answer, sources: labelSources(data.sources, items), items };
}
const reader = res.body.getReader();
const dec = new TextDecoder();
let buf = '';
let text = '';
let final = null;
let errEvt = null;
const handle = (line) => {
if (!line.startsWith('data:')) return;
let ev;
try { ev = JSON.parse(line.slice(5)); } catch { return; }
if (typeof ev.t === 'string' && ev.t) { text += ev.t; if (onText) onText(text); }
else if (ev.done) final = ev;
else if (ev.error) errEvt = ev;
};
try {
for (;;) {
const { done, value } = await reader.read();
if (done) break;
buf += dec.decode(value, { stream: true });
let nl;
while ((nl = buf.indexOf('\n')) >= 0) {
handle(buf.slice(0, nl).replace(/\r$/, ''));
buf = buf.slice(nl + 1);
}
}
if (buf.trim()) handle(buf.replace(/\r$/, ''));
} catch {
if (!text && !final) throw withItems(new Error('network'), items);
}
if (final && final.answer) return { answer: final.answer, sources: labelSources(final.sources, items), items };
if (text.trim()) return { answer: text.trim(), sources: [], items };
throw withItems(new Error((errEvt && errEvt.error) || 'unavailable'), items, (errEvt && errEvt.detail) || 'empty-reply');
}
export async function askAkdarStream(question, { onText, previous } = {}) {
const q = String(question || '').trim();
if (!q) throw new Error('empty');
const prev = previous && isFollowUp(q) ? previous : null;
const history = prev ? { q: prev.q, a: String(prev.a || '').slice(0, 500) } : undefined;
const items = await contextFor(q, prev);
const local = prev ? null : getCachedAnswer(q, items);
if (local) return { answer: local.answer, sources: local.sources, items, cached: true };
if (typeof navigator !== 'undefined' && navigator.onLine === false) throw withItems(new Error('network'), items);
let res;
try {
res = await streamOnce(q, items, onText, history);
} catch (err) {
if (err.message !== 'network' && err.detail !== 'fetch-failed') throw err;
await new Promise((r) => setTimeout(r, 700));
res = await streamOnce(q, items, onText, history);
}
if (!prev) putCachedAnswer(q, items, res.answer, res.sources);
return res;
}
export function aiErrorMessage(code, detail) {
switch (code) {
case 'too-many-requests': return 'انتظر شوية وجرّب تاني';
case 'daily-limit-user':  return 'وصلت للحد اليومي للأسئلة — جرّب بكرة';
case 'daily-limit-site':  return 'المساعد وصل للحد اليومي لأسئلة كل المستخدمين — يتجدد كل يوم، جرّب بكرة بإذن الله';
case 'network':           return 'لا يوجد اتصال بالإنترنت';
default:
if (detail === 'quota') return 'في ضغط كبير على المساعد الآن — جرّب بعد ساعة تقريبًا';
return 'الذكاء الاصطناعي مشغول الآن — جرّب بعد شوية';
}
}
export function aiDiagCode(code, detail) {
if (code === 'network') return '';
if (code === 'unavailable' || !code) return detail || 'unavailable';
return '';
}
export function sendAiFeedback(question, answer, vote) {
try {
askFetch({
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ mode: 'feedback', question, answer, vote: vote === 'up' ? 'up' : 'down' }),
keepalive: true,
}).catch(() => {   });
} catch {   }
}
