import { loadAiPool } from './ai-sources.js';
import { normalizeText } from './arabic-search.js';
const NEAR = ['قغك', 'ذزظ', 'ثستصش', 'ضظد', 'حهخ', 'تط', 'اع'];
const near = (a, b) => NEAR.some((g) => g.includes(a) && g.includes(b));
const COMMON = new Set(('متين متين وين شنو منو كيف ليش كام عايز داير ممكن عرفني حدثني احكي اخبرني معلومات تاريخ قصه سيره '
+ 'اعرف نعرف تعرف كلمني كلمنا قولي ورينا وريني شوف عاوز دايره دايرين الشغاله حاليا بناه بنا اسس عمل حصل كانت يكون هسي زمان قريه بلد رقم تلفون مكان وقت سنه عدد اسم اسماء منهم عنهم فيها عليه لماذا متى ماذا').split(' ').map(normalizeText));
export function distance(a, b) {
const d = [Array.from({ length: b.length + 1 }, (_, j) => j)];
for (let i = 1; i <= a.length; i++) {
d[i] = [i];
for (let j = 1; j <= b.length; j++) {
const x = a[i - 1], y = b[j - 1];
let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (x === y ? 0 : near(x, y) ? 0.5 : 1));
if (i > 1 && j > 1 && x === b[j - 2] && a[i - 2] === y) v = Math.min(v, d[i - 2][j - 2] + 1);
d[i][j] = v;
}
}
return d[a.length][b.length];
}
const PRE = /^(?:[وف]?(?:لل|[بك]?ال))/;
const forms = (w) => { const s = w.replace(PRE, ''); return s !== w && s.length >= 3 ? [w, s] : [w]; };
export function buildVocab(pool) {
const v = new Map();
pool.forEach((a) => normalizeText([a.title, ...(a.paras || [])].join(' ')).split(' ').forEach((w) => {
if (w.length < 3) return;
forms(w).forEach((f) => v.set(f, (v.get(f) || 0) + 1));
}));
return v;
}
export function correct(question, vocab) {
const parts = String(question).split(/([^\p{L}\p{M}\p{N}]+)/u);
let changed = false;
let doubt = null;
parts.forEach((raw, i) => {
const w = normalizeText(raw);
if (w.length < 4 || /[^\u0621-\u064A]/.test(w) || forms(w).some((f) => vocab.has(f) || COMMON.has(f))) return;
const forms_ = forms(w);
const core = forms_[forms_.length - 1];
if (core.length < 4) return;
const max = core.length >= 7 ? 2 : 1;
const found = [];
vocab.forEach((n, cand) => {
if (Math.abs(cand.length - core.length) > 2 || PRE.test(cand) && vocab.has(cand.replace(PRE, ''))) return;
const c = distance(core, cand);
if (c <= max) found.push({ cand, c, n });
});
if (!found.length) return;
found.sort((x, y) => x.c - y.c || y.n - x.n);
if (core.length === 4 && found[0].c > 0.5 && !PRE.test(raw)) return;
const [a, b] = found;
const article = raw.match(PRE)?.[0] || '';
const show = (cand) => article + shown(cand);
if (a.c <= 1 && (!b || b.c - a.c >= 0.5 || a.n >= b.n * 4)) { parts[i] = show(a.cand); changed = true; }
else if (!doubt) doubt = { i, words: found.slice(0, 3).map((f) => show(f.cand)) };
});
if (doubt) {
return { fixed: null, options: doubt.words.map((x) => { const p = [...parts]; p[doubt.i] = x; return p.join(''); }) };
}
return { fixed: changed ? parts.join('') : null, options: [] };
}
let _shown = new Map();
const shown = (w) => _shown.get(w) || w;
let _cache = null;
export function nameOptions(question, pairs) {
if (!/(منو|مين|من هو|الشيخ|الحاج|الأستاذ|العمدة|عرفني)/.test(question)) return [];
const raw = String(question).split(' ');
const n = raw.map((w) => normalizeText(w));
for (let i = 1; i < n.length; i++) {
const next = pairs.get(n[i - 1]);
if (!next || n[i].length < 3 || next.has(n[i])) continue;
const close = [...next.keys()].filter((c) => c.length >= 3 && distance(n[i], c) <= 1).slice(0, 2);
if (close.length) return close.map((c) => raw.map((w, k) => (k === i ? next.get(c) : w)).join(' '));
}
return [];
}
export function buildPairs(pool) {
const pairs = new Map();
pool.forEach((a) => [a.title, ...(a.paras || [])].forEach((t) => {
const r = String(t || '').split(/[^\p{L}\p{M}]+/u).filter(Boolean);
for (let i = 1; i < r.length; i++) {
const p = normalizeText(r[i - 1]);
if (!pairs.has(p)) pairs.set(p, new Map());
pairs.get(p).set(normalizeText(r[i]), r[i]);
}
}));
return pairs;
}
export async function checkSpelling(question) {
try {
const pool = await loadAiPool();
const sig = pool.length;
if (!_cache || _cache.sig !== sig) {
_shown = new Map();
pool.forEach((a) => [a.title, ...(a.paras || [])].join(' ').split(/[^\p{L}\p{M}]+/u).forEach((r) => {
forms(normalizeText(r)).forEach((f, k) => { if (!_shown.has(f)) _shown.set(f, k ? r.replace(PRE, '') : r); });
}));
_cache = { sig, vocab: buildVocab(pool), pairs: buildPairs(pool) };
}
const res = correct(question, _cache.vocab);
if (res.options.length) return res;
const names = nameOptions(res.fixed || question, _cache.pairs);
return names.length ? { fixed: null, options: names } : res;
} catch { return { fixed: null, options: [] }; }
}
