export const PROJECT_STATUSES = [
{ key: 'active',  label: 'شغالة' },
{ key: 'paused',  label: 'متوقفة' },
{ key: 'planned', label: 'قادمة' },
{ key: 'completed', label: 'مكتملة' },
];
export const PROJECT_STATUS_ICON = {
active:  'zap',
planned: 'calendar-clock',
paused:  'pause-circle',
completed: 'check-circle',
};
const _AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const _FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
export function parseAmountInput(raw) {
const t = String(raw ?? '').trim();
if (!t) return { num: 0, text: '' };
const latin = t
.replace(/[٠-٩]/g, d => String(_AR_DIGITS.indexOf(d)))
.replace(/[۰-۹]/g, d => String(_FA_DIGITS.indexOf(d)))
.replace(/[٬,\s]/g, '')
.replace(/٫/g, '.');
if (/^\d{1,3}(\.\d{3})+$/.test(latin)) return { num: Number(latin.replace(/\./g, '')), text: '' };
if (/^\d+(\.\d+)?$/.test(latin)) return { num: Number(latin), text: '' };
return { num: 0, text: t };
}
export function amountToInput(num, text) {
if (text) return String(text);
const n = Number(num);
return Number.isFinite(n) && n > 0 ? String(n) : (n === 0 && num !== undefined && num !== null && num !== '' ? '0' : '');
}
export const PROJECTS_DATA = [];
const _SEPARATOR = /^[\sـ_\-—–=]+$/;
const _AMOUNT_LINE = /^([\d٠-٩][\d٠-٩.,٬]*)\s*(?:جنيه)?$/;
export function parseExpenseAmount(raw) {
const t = String(raw ?? '')
.replace(/[٠-٩]/g, d => String(_AR_DIGITS.indexOf(d)))
.replace(/[\s,٬]/g, '');
if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ''));
return /^\d+(\.\d+)?$/.test(t) ? Number(t) : 0;
}
export function groupExpenses(expenses = []) {
if (!expenses.some(e => _SEPARATOR.test(e.description || ''))) return expenses;
const blocks = [[]];
expenses.forEach(e => (_SEPARATOR.test(e.description || '') ? blocks.push([]) : blocks[blocks.length - 1].push(e)));
return blocks.filter(b => b.length).flatMap(block => {
if (block.some(e => e.amount > 0)) return block;
const lines = block.map(e => e.description);
const found = lines.filter(l => _AMOUNT_LINE.test(l));
if (found.length === 1 && lines.length > 1) {
return [{ description: lines.filter(l => l !== found[0]).join('\n'), amount: parseExpenseAmount(found[0].match(_AMOUNT_LINE)[1]) }];
}
return [{ description: lines.join('\n'), amount: 0 }];
});
}
