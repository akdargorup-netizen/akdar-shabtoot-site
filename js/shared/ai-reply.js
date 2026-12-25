import { normalizeText } from './arabic-search.js';
const YES = /^(نعم|ايوه|ايوا|ايوي|اي|اه|اها|اكيد|طيب|تمام|ماشي|ياريت|يا ريت|بالتاكيد|صاح|صح|موافق)( (نعم|اريد|داير|كلمني|ياريت|من فضلك))*$/;
const NO = /^(لا|لالا|لا شكرا|لا ما داير|ابدا)$/;
const OFFER = /(?:فاسألني عن|اسألني عن|هل تقصد|تعرف (?:المزيد )?عن|المزيد عن)\s+([^.؟?!\n]+)/;
export const isYes = (t) => YES.test(normalizeText(t));
export const isNo = (t) => NO.test(normalizeText(t));
export function offeredTopics(answer) {
const m = String(answer || '').match(OFFER);
if (!m) return [];
return m[1].split(/\s+(?:أو|او)\s+(?:عن\s+)?|،\s*(?:أو|او)\s+/).map((x) => x.replace(/[«»"*]/g, '').trim()).filter((x) => x.length > 2).slice(0, 2);
}
export function resolveReply(text, last) {
if (!last) return null;
const yes = isYes(text), no = isNo(text);
if (!yes && !no) return null;
if (last.suggest) {
if (yes) return { ask: last.suggest[0] };
return last.text === 'هل تقصد:' ? { ask: last.suggest[last.suggest.length - 1] } : { say: 'طيب، وضّح لي تقصد شنو.' };
}
if (no) return { say: 'طيب، اسألني عن الحاجة الدايرها.' };
const topics = offeredTopics(last.text);
if (topics.length > 1) return { options: topics.map((t) => `عرفني عن ${t}`) };
if (topics.length) return { ask: `عرفني عن ${topics[0]}` };
return last.q && /^(نعم|ايوه|ايوا|اي|اه)/.test(normalizeText(text)) ? { ask: `${last.q} (تفاصيل أكثر)` } : null;
}
