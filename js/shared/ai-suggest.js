import { loadQuestionBank } from './ai-question-bank.js';
import { cachedQuestions } from './ai-answer-cache.js';
const KEY = 'akdar-ai-asked-v1';
const MAX_ASKED = 300;
const norm = (s) => String(s || '')
.replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
.replace(/[^\u0621-\u064A\s]/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = new Set(['في', 'من', 'على', 'الي', 'عن', 'شنو', 'منو', 'كان', 'كانت', 'ده', 'دي', 'هذا', 'ما', 'لو', 'بعد', 'قبل', 'شبتوت', 'بحري', 'كم', 'وين', 'كيف', 'التي', 'الذي', 'هي', 'هل', 'تعرف']);
const words = (s) => norm(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w));
function readAsked() {
try {
const a = JSON.parse(localStorage.getItem(KEY) || '[]');
return Array.isArray(a) ? a : [];
} catch { return []; }
}
export function markAsked(q) {
const n = norm(q);
if (!n) return;
const list = [n, ...readAsked().filter((x) => x !== n)].slice(0, MAX_ASKED);
try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {   }
}
function wasAsked(q, asked) {
const w = words(q);
return asked.some((a) => {
if (a === norm(q)) return true;
const aw = new Set(words(a));
return w.length > 0 && w.filter((x) => aw.has(x)).length / w.length >= 0.6;
});
}
export async function pickSuggestions({ exclude = [], seed = '' } = {}) {
const asked = [...readAsked(), ...exclude.map(norm), ...cachedQuestions().map(norm)];
const sw = new Set(words(seed));
let best = null;
let bestScore = -1;
for (const { q } of await loadQuestionBank()) {
if (wasAsked(q, asked)) continue;
const s = words(q).filter((w) => sw.has(w)).length;
if (s > bestScore) { best = q; bestScore = s; }
}
return best ? [best] : [];
}
