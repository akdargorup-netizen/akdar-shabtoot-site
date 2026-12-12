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
if (/^\d+(\.\d+)?$/.test(latin)) return { num: Number(latin), text: '' };
return { num: 0, text: t };
}
export function amountToInput(num, text) {
if (text) return String(text);
const n = Number(num);
return Number.isFinite(n) && n > 0 ? String(n) : (n === 0 && num !== undefined && num !== null && num !== '' ? '0' : '');
}
export const PROJECTS_DATA = [];
