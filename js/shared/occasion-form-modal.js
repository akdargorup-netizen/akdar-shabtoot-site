import { addOccasion } from '../data/db.js';
import { getCurrentUser } from '../data/auth.js';
import { staffRoleField } from './staff-badge.js';
import { OCCASION_CATEGORIES, getOccasionCategory, buildOccasionTitle } from '../data/occasion-categories.js';
import { showToast } from './toast.js';
import { isTransientFailure, BUSY_HINT } from './transient-error.js';
import { SubmissionGuardError } from './submission-guard.js';
import { renderIcons } from './icons.js';
let _cleanup = null;
const MAX = { title: 100, owner: 60, when: 100, text: 300 };
const COUNTER_FROM = 0.8;
export function openAddOccasionModal(onSuccess) {
closeAddOccasionModal();
const tiles = OCCASION_CATEGORIES.map(c => `
    <button type="button" class="occasion-form__tile${c.key === 'other' ? ' occasion-form__tile--wide' : ''}" data-cat="${c.key}">
      <i data-icon="${c.icon}"></i>
      <span>${c.key === 'other' ? 'مناسبة أخرى' : c.label}</span>
    </button>`).join('');
const backdrop = document.createElement('div');
backdrop.className = 'overlay-backdrop';
backdrop.innerHTML = `
    <div class="modal occasion-modal" role="dialog" aria-modal="true" aria-label="ضيف مناسبتك">
      <div class="modal__handle"></div>
      <div class="modal__header">
        <h3 class="modal__title">ما المناسبة؟</h3>
        <button type="button" class="occasion-modal__close" id="occasion-form-cancel" aria-label="إلغاء">✕</button>
      </div>
      <div class="modal__body">

        <div id="occasion-form-picker">
          <div class="occasion-form__grid">${tiles}</div>
        </div>

        <div id="occasion-form-fields" class="hidden">
          <button type="button" class="occasion-form__badge" id="occasion-form-change" aria-label="تغيير نوع المناسبة">
            <span id="occasion-form-badge-icon" class="occasion-form__badge-icon"></span>
            <span id="occasion-form-badge-label"></span>
            <span class="occasion-form__badge-x" aria-hidden="true">✕</span>
          </button>

          <div class="input-group hidden" id="occasion-form-title-group">
            <label class="input-label input-label--required" for="occasion-form-title">ما المناسبة؟</label>
            <input class="input" id="occasion-form-title" type="text" maxlength="${MAX.title}" placeholder="مثلاً: حفل تخرج الروضة" />
            <p class="occasion-form__counter hidden" data-counter-for="occasion-form-title"></p>
          </div>

          <div class="input-group">
            <label class="input-label input-label--required" id="occasion-form-owner-label" for="occasion-form-owner">الاسم</label>
            <input class="input" id="occasion-form-owner" type="text" maxlength="${MAX.owner}" />
            <p class="occasion-form__counter hidden" data-counter-for="occasion-form-owner"></p>
          </div>

          <div class="input-group">
            <label class="input-label" for="occasion-form-when"><span id="occasion-form-when-label">الزمان والمكان</span> <small class="occasion-form__optional">(اختياري)</small></label>
            <input class="input" id="occasion-form-when" type="text" maxlength="${MAX.when}" />
            <p class="occasion-form__counter hidden" data-counter-for="occasion-form-when"></p>
          </div>

          <div class="input-group">
            <label class="input-label" for="occasion-form-text">كلمة <small class="occasion-form__optional">(اختياري)</small></label>
            <textarea class="input" id="occasion-form-text" rows="3" maxlength="${MAX.text}" placeholder="مثلاً: الله يبارك لهم ويجمع بينهما في خير"></textarea>
            <p class="occasion-form__counter hidden" data-counter-for="occasion-form-text"></p>
          </div>

          <p class="input-error-msg hidden" id="occasion-form-error"></p>
        </div>
      </div>
      <div class="modal__footer hidden">
        <button class="btn btn--primary hidden" id="occasion-form-submit" type="button">نشر المناسبة</button>
      </div>
    </div>
  `;
document.body.appendChild(backdrop);
renderIcons(backdrop);
const $ = sel => backdrop.querySelector(sel);
const pickerEl     = $('#occasion-form-picker');
const fieldsEl     = $('#occasion-form-fields');
const badgeIconEl  = $('#occasion-form-badge-icon');
const badgeLabelEl = $('#occasion-form-badge-label');
const titleGroupEl = $('#occasion-form-title-group');
const titleEl      = $('#occasion-form-title');
const ownerEl      = $('#occasion-form-owner');
const ownerLabelEl = $('#occasion-form-owner-label');
const whenEl       = $('#occasion-form-when');
const whenLabelEl  = $('#occasion-form-when-label');
const textEl       = $('#occasion-form-text');
const errorEl      = $('#occasion-form-error');
const submitBtn    = $('#occasion-form-submit');
const bodyEl       = $('.modal__body');
let category = null;
function _updateCounter(el) {
const counter = backdrop.querySelector(`[data-counter-for="${el.id}"]`);
if (!counter) return;
const max = el.maxLength;
const len = el.value.length;
if (max > 0 && len >= max * COUNTER_FROM) {
counter.textContent = `${len} من ${max}`;
counter.classList.toggle('occasion-form__counter--full', len >= max);
counter.classList.remove('hidden');
} else {
counter.classList.add('hidden');
}
}
[titleEl, ownerEl, whenEl, textEl].forEach(el => el.addEventListener('input', () => _updateCounter(el)));
function _applyCategory(key) {
const cat = getOccasionCategory(key);
category = cat.key;
badgeIconEl.innerHTML = `<i data-icon="${cat.icon}"></i>`;
renderIcons(badgeIconEl);
badgeLabelEl.textContent = cat.label;
ownerLabelEl.textContent = cat.ownerLabel;
ownerEl.placeholder      = cat.ownerPlaceholder;
whenLabelEl.textContent = cat.whenLabel || cat.dateLabel;
whenEl.placeholder      = cat.whenPlaceholder || cat.datePlaceholder;
titleGroupEl.classList.toggle('hidden', cat.key !== 'other');
pickerEl.classList.add('hidden');
fieldsEl.classList.remove('hidden');
submitBtn.classList.remove('hidden');
$('.modal__footer').classList.remove('hidden');
$('.modal__title').textContent = 'ضيف مناسبتك';
errorEl.classList.add('hidden');
bodyEl.scrollTop = 0;
}
function _showPicker() {
category = null;
fieldsEl.classList.add('hidden');
submitBtn.classList.add('hidden');
$('.modal__footer').classList.add('hidden');
$('.modal__title').textContent = 'ما المناسبة؟';
pickerEl.classList.remove('hidden');
bodyEl.scrollTop = 0;
}
backdrop.querySelectorAll('.occasion-form__tile').forEach(btn => {
btn.addEventListener('click', () => _applyCategory(btn.dataset.cat));
});
$('#occasion-form-change').addEventListener('click', _showPicker);
const close = () => closeAddOccasionModal();
const submit = async () => {
if (!category) return;
const cat = getOccasionCategory(category);
const ownerName = ownerEl.value.trim();
const customTitle = cat.key === 'other' ? titleEl.value.trim() : '';
if (!ownerName || (cat.key === 'other' && !customTitle)) {
errorEl.textContent = cat.key === 'other'
? 'لو سمحت اكتب ما المناسبة و' + cat.ownerLabel
: `لو سمحت اكتب ${cat.ownerLabel}`;
errorEl.classList.remove('hidden');
return;
}
errorEl.classList.add('hidden');
const user = getCurrentUser();
submitBtn.disabled = true;
submitBtn.textContent = 'قاعدين ننشر...';
try {
const occasion = await addOccasion({
title: buildOccasionTitle(cat, ownerName, customTitle),
ownerName,
category: cat.key,
eventDate: whenEl.value.trim(),
eventLocation: '',
text: textEl.value.trim(),
authorUid: user?.uid,
authorName: user?.displayName || 'مستخدم',
...staffRoleField(),
});
close();
if (occasion?.moderation !== 'pending') showToast('مناسبتك اتنشرت تمام', 'success');
onSuccess?.(occasion);
} catch (err) {
submitBtn.disabled = false;
submitBtn.textContent = 'نشر المناسبة';
errorEl.textContent = err instanceof SubmissionGuardError ? err.message : (isTransientFailure(err) ? BUSY_HINT : 'المناسبة لسع ما اتنشرت — جرّب تاني بعد لحظات');
errorEl.classList.remove('hidden');
}
};
$('#occasion-form-cancel').addEventListener('click', close);
backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
submitBtn.addEventListener('click', submit);
_cleanup = () => backdrop.remove();
}
export function closeAddOccasionModal() {
if (_cleanup) {
_cleanup();
_cleanup = null;
}
}
