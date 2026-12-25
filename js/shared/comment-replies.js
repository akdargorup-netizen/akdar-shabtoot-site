import { getSupabase } from '../data/supabase-client.js';
import { ensureSession, getCurrentUser } from '../data/auth.js';
import { isAdminSessionUnlocked } from '../data/admin-auth.js';
import { formatRelativeTime } from './relative-time.js';
import { showToast } from './toast.js';
const ICON = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${d}"/></svg>`;
const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text || '' });
export function attachReplies(page, kind, postId) {
page._replies?.disconnect();
let rows = [];
const closed = new Set();
page.classList.add('creply-on');
const btn = (cls, text, run) => Object.assign(el('button', cls, text), { type: 'button', onclick: run });
let active = null;
const composer = () => page.querySelector('.occasion-detail-comment-form');
function tempComposer() {
const area = page.querySelector('#occasion-detail-comment-area');
if (!area) return null;
const form = el('form', 'occasion-detail-comment-form');
const row = el('div', 'occasion-detail-comment-form__row');
const input = Object.assign(el('textarea', 'occasion-detail-comment-form__input'), { rows: 1 });
const send = el('button', 'occasion-detail-comment-form__submit');
send.type = 'submit';
send.innerHTML = ICON('M22 2L11 13M22 2l-7 20-4-9-9-4z');
row.append(input, send);
form.append(row);
area.replaceChildren(form);
return form;
}
function closeReply(sent = false) {
if (!active) return;
const { form, input, bar, temp, draft, maxLength, placeholder, label } = active;
active = null;
bar.remove();
form.classList.remove('creply-mode');
if (temp) { form.remove(); return; }
Object.assign(input, { value: draft, maxLength, placeholder });
form.querySelector('[type="submit"]').setAttribute('aria-label', label);
if (sent) input.blur();
input.dispatchEvent(new Event('input', { bubbles: true }));
}
function openForm(commentId, name, replyId = null, edit = null) {
closeReply();
let form = composer();
const temp = !form;
if (temp) form = tempComposer();
if (!form) return;
const input = form.querySelector('textarea');
const submit = form.querySelector('[type="submit"]');
const bar = el('div', 'creply__bar');
const cancel = btn('creply__cancel', '×', () => closeReply());
cancel.setAttribute('aria-label', 'إلغاء الرد');
bar.append(el('span', 'creply__to', edit ? 'تعديل ردك' : `ترد على ${name}`), cancel);
active = { form, input, bar, temp, commentId, name, replyId, edit, draft: input.value, maxLength: input.maxLength, placeholder: input.placeholder, label: submit.getAttribute('aria-label') || 'إرسال' };
form.prepend(bar);
form.classList.add('creply-mode');
submit.setAttribute('aria-label', edit ? 'حفظ التعديل' : 'إرسال الرد');
Object.assign(input, { value: edit ? edit.text : '', maxLength: 300, placeholder: 'اكتب ردك…' });
input.dispatchEvent(new Event('input', { bubbles: true }));
input.focus();
}
async function sendReply() {
const { form, input, commentId, name, replyId, edit } = active;
const user = getCurrentUser(), text = input.value.trim();
if (!user) { showToast('سجّل الدخول عشان ترد.', 'error'); return; }
if (!text) return;
const send = form.querySelector('[type="submit"]');
send.disabled = true;
try {
await ensureSession();
const sb = await getSupabase();
if (edit) {
const { data: saved, error: failed } = await sb.from('comment_replies').update({ text }).eq('id', edit.id).select().single();
if (failed) throw failed;
Object.assign(edit, saved);
} else {
const { data, error } = await sb.from('comment_replies').insert({
kind, post_id: String(postId), comment_id: commentId, reply_to_name: name, reply_to_id: replyId,
uid: user.uid, author_name: user.displayName || user.name || 'عضو', text,
}).select().single();
if (error) throw error;
rows.push(data);
closed.delete(commentId);
}
if (active?.input === input && active.commentId === commentId) closeReply(true);
draw();
} catch (err) {
showToast(String(err?.message).includes('limit') ? 'وصلت حد الردود لليوم.' : 'ما قدرنا نحفظ الرد. جرّب تاني.', 'error');
} finally {
send.disabled = false;
}
}
page._repliesAbort?.abort();
page._repliesAbort = new AbortController();
page.addEventListener('submit', (e) => {
if (!active || e.target !== active.form) return;
e.preventDefault();
e.stopPropagation();
if (!active.form.querySelector('[type="submit"]').disabled) sendReply();
}, { capture: true, signal: page._repliesAbort.signal });
async function report(r, me) {
if (!window.confirm('تبلّغ عن الرد ده؟')) return;
await ensureSession();
const sb = await getSupabase();
const { error } = await sb.from('comment_reply_reports').insert({ reply_id: r.id, uid: me });
window.alert(!error || error.code === '23505' ? 'تم الإبلاغ' : 'تعذّر الإبلاغ');
}
async function remove(r) {
if (!window.confirm('تحذف الرد ده؟')) return;
await ensureSession();
const sb = await getSupabase();
const { error } = await sb.from('comment_replies').delete().eq('id', r.id);
if (!error) { rows = rows.filter((x) => x.id !== r.id); draw(); }
}
function replyButton(run) {
const b = btn('creply__reply', '', run);
b.innerHTML = `${ICON('M9 14L4 9l5-5M4 9h10a6 6 0 016 6v5')}<span>رد</span>`;
return b;
}
function replyRow(r, commentId) {
const me = getCurrentUser()?.uid, own = me === r.uid;
const row = el('div', 'occasion-bubble-row occasion-bubble-row--other');
const bubble = el('div', 'occasion-bubble'), top = el('div', 'occasion-bubble__top');
const text = el('p', 'occasion-bubble__text');
text.append(el('b', 'creply__at', `@${r.reply_to_name} `), r.text);
const actions = [];
if (own && !r.hidden) actions.push(['تعديل', () => openForm(commentId, r.reply_to_name, null, r)]);
if (me && !own) actions.push(['إبلاغ', () => report(r, me)]);
if (own || isAdminSessionUnlocked()) actions.push(['حذف', () => remove(r)]);
const menu = el('div', 'creply__menu'); menu.hidden = true;
for (const [label, run] of actions) menu.append(btn('creply__btn', label, () => { menu.hidden = true; run(); }));
top.append(el('p', 'occasion-bubble__author', r.author_name), el('span', 'creply__time', formatRelativeTime(r.created_at)));
if (actions.length) {
const dots = btn('creply__dots', '⋮', () => { menu.hidden = !menu.hidden; });
dots.setAttribute('aria-label', 'خيارات الرد');
top.append(dots);
}
bubble.append(top, menu, text);
if (r.hidden) bubble.append(el('p', 'creply__msg', 'قيد مراجعة المشرف بعد بلاغ'));
const foot = el('div', 'creply__foot');
foot.append(replyButton(() => openForm(commentId, r.author_name, r.id)));
bubble.append(foot);
row.append(el('span', 'avatar avatar--sm occasion-bubble-row__avatar', r.author_name.trim()[0]), bubble);
return row;
}
function draw() {
page.querySelectorAll('[data-action$="-comment-like"][data-comment-id]').forEach((like) => {
const id = like.dataset.commentId;
const host = like.closest('[class*="bubble-row"]');
if (!host) return;
const mine = rows.filter((r) => r.comment_id === id);
const open = !closed.has(id);
const sig = JSON.stringify([mine, open]);
let box = host.nextElementSibling;
if (!box?.classList.contains('creply')) { box = el('div', 'creply'); host.after(box); }
const meta = host.querySelector('.occasion-bubble__meta');
if (meta && !meta.querySelector('.creply__reply')) {
const author = host.querySelector('.occasion-bubble__author')?.firstChild?.textContent.trim() || 'عضو';
meta.append(replyButton(() => openForm(id, author)));
}
const footer = host.querySelector('.occasion-bubble__footer');
let count = footer?.querySelector('.creply__count');
if (footer && !count) {
count = btn('creply__count', '', () => { if (!closed.delete(id)) closed.add(id); draw(); });
footer.append(count);
}
if (count && (count.dataset.sig !== sig)) {
count.dataset.sig = sig; count.hidden = !mine.length;
count.setAttribute('aria-expanded', String(open));
count.innerHTML = `${ICON('M4 5h16v11H11l-5 4v-4H4z')}<span>${mine.length} رد</span>${ICON(open ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6')}`;
}
host.classList.toggle('creply-parent', open && mine.length > 0);
if (box.dataset.sig === sig) return;
box.dataset.sig = sig;
box.replaceChildren(...(open ? mine.map((r) => replyRow(r, id)) : []));
});
}
page._replies = new MutationObserver(draw);
page._replies.observe(page, { childList: true, subtree: true });
draw();
(async () => {
const sb = await getSupabase();
const { data } = await sb.from('comment_replies').select('*').eq('kind', kind).eq('post_id', String(postId)).order('created_at').limit(300);
if (data) { rows = data; draw(); }
})().catch(() => {});
}
