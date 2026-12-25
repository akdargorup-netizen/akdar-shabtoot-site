import { getInboxMessages, markInboxMessageReviewed, markInboxMessageAccepted, deleteInboxMessage, getContactRecipients, setContactRecipients } from '../../data/db.js';
import { emptyState } from '../../shared/empty-state.js';
import { errorState, bindErrorRetry } from '../../shared/error-state.js';
import { showToast } from '../../shared/toast.js';
import { logAdminAction } from '../../shared/admin-activity.js';
import { renderIcons } from '../../shared/icons.js';
import { escapeHtml } from '../../shared/sanitize.js';
import { canHardDelete, confirmDelete, confirmAction, enhanceAdminPage, rowTitle } from '../../shared/admin-ui.js';
const TYPE_META = {
contribution:  { label: 'مساهمة', icon: 'book-open' },
error_report:  { label: 'بلاغ خطأ',      icon: 'flag' },
join_request:  { label: 'طلب انضمام',    icon: 'user-plus' },
course_request: { label: 'طلب كورس من الأمانة', icon: 'graduation-cap' },
};
const ACCEPTABLE = {
contribution: { what: 'المساهمة', reply: 'تم قبول مساهمتك، جزاك الله خيرًا ونفع بك شبتوت بحري وأهلها.' },
join_request: { what: 'طلب الانضمام', reply: 'تم قبول طلب انضمامك إلى الرابطة، وسيتواصل معك أعضاء المكتب التنفيذي قريبًا.' },
};
const _statusLabel = (s) => (s === 'new' ? 'جديدة' : s === 'accepted' ? 'تم القبول' : 'خلصت المراجعة');
const _statusBadge = (s) => (s === 'new' ? 'badge--warning' : s === 'accepted' ? 'badge--brand' : 'badge--default');
async function _acceptMessage(id, type, title) {
const cfg = ACCEPTABLE[type];
if (!cfg) return false;
const ok = await confirmAction({
title: `قبول ${cfg.what}؟`,
message: `سيصل المرسل هذا الإشعار:\n«${cfg.reply}»`,
confirmLabel: 'قبول وإرسال',
icon: 'check-circle',
});
if (!ok) return false;
await markInboxMessageAccepted(id);
showToast('تم القبول وأُرسل الرد', 'success');
logAdminAction(`قبول ${cfg.what} من الرسائل الواردة`, title || String(id));
return true;
}
let _activeFilter = '';
export function renderAdminInbox() {
return `
    <section class="page admin-inbox-page">

      <div class="admin-content-toolbar">
        <p>
          المساهمات (توثيق وتطوير واقتراح خدمات وكلمات آنداندي) وبلاغات الأخطاء وطلبات الانضمام
          وطلبات كورس الأمانة الأكاديمية التي أرسلها الأهالي من التطبيق. الرد الفعلي على
          المساهمات/بلاغات الأخطاء يوصل ليك على واتساب/إيميل كما هو — وهنا سجل مراجعة
          تقدر تعلّم عليه "خلصت المراجعة" أو تحذفه.
        </p>
      </div>

      <!-- جهات الاستلام: رقم واتساب "مساهمة في التوثيق والتطوير" (ويستقبل اقتراح الخدمات وكلمات آنداندي) + بريد "الإبلاغ عن خطأ" -->
      <div class="admin-recipients-card" id="admin-inbox-recipients"></div>

      <div class="admin-content-filters">
        <select class="input" id="admin-inbox-filter-type">
          <option value="">كل الأنواع</option>
          <option value="contribution">المساهمات</option>
          <option value="error_report">بلاغات أخطاء</option>
          <option value="join_request">طلبات انضمام</option>
          <option value="course_request">طلبات كورس الأمانة الأكاديمية</option>
        </select>
      </div>

      <div class="admin-content-list" id="admin-content-list">
        <div class="admin-content-preview" style="height:74px;"></div>
        <div class="admin-content-preview" style="height:74px;"></div>
      </div>

    </section>
  `;
}
export async function initAdminInbox() {
const page = document.querySelector('.admin-inbox-page');
if (!page) return;
enhanceAdminPage(page);
page.querySelector('#admin-inbox-filter-type')?.addEventListener('change', (e) => {
_activeFilter = e.target.value;
_loadList(page);
});
await Promise.all([_loadList(page), _loadRecipients(page)]);
}
async function _loadRecipients(page) {
const slot = page.querySelector('#admin-inbox-recipients');
if (!slot) return;
const r = await getContactRecipients().catch(() => null);
if (!r) { slot.innerHTML = ''; return; }
slot.innerHTML = `
    <h4 class="admin-recipients-card__title"><i data-lucide="send"></i> جهات الاستلام</h4>
    <div class="input-group">
      <label class="input-label" for="recipient-whatsapp">رقم واتساب المساهمات</label>
      <input class="input" type="tel" inputmode="numeric" dir="ltr" id="recipient-whatsapp" placeholder="249xxxxxxxxx" value="${escapeHtml(r.contributionWhatsapp || '')}">
      <span class="input-hint">بصيغة دولية بدون + أو مسافات (مثال: 249912345678)</span>
    </div>
    <div class="input-group">
      <label class="input-label" for="recipient-email">بريد بلاغات الأخطاء</label>
      <input class="input" type="email" dir="ltr" id="recipient-email" placeholder="name@example.com" value="${escapeHtml(r.reportEmail || '')}">
    </div>
    <p class="input-error-msg hidden" id="recipient-error"></p>
    <button class="btn btn--primary btn--full" id="recipient-save">حفظ المستلمين</button>
  `;
renderIcons(slot);
const errorEl = slot.querySelector('#recipient-error');
slot.querySelector('#recipient-save').addEventListener('click', async (e) => {
const btn = e.currentTarget;
const phone = slot.querySelector('#recipient-whatsapp').value.replace(/\D/g, '');
const email = slot.querySelector('#recipient-email').value.trim();
if (phone.length < 8 || phone.length > 15) {
errorEl.textContent = 'رقم الواتساب غير صحيح — اكتبه بصيغة دولية بدون + أو مسافات';
errorEl.classList.remove('hidden');
return;
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
errorEl.textContent = 'البريد الإلكتروني غير صحيح';
errorEl.classList.remove('hidden');
return;
}
errorEl.classList.add('hidden');
btn.disabled = true;
try {
await setContactRecipients({ contributionWhatsapp: phone, reportEmail: email });
showToast('المستلمين اتحفظوا', 'success');
logAdminAction('تغيير جهات استلام المساهمات والبلاغات', `${phone} / ${email}`);
} catch (err) {
console.error('[AdminInbox] فشل حفظ المستلمين:', err);
errorEl.textContent = 'الحفظ لسع ما تم — حاول مرة أخرى';
errorEl.classList.remove('hidden');
} finally {
btn.disabled = false;
}
});
}
async function _loadList(page) {
const list = page.querySelector('#admin-content-list');
if (!list) return;
try {
const items = (await getInboxMessages(_activeFilter ? { type: _activeFilter } : {}))
.filter(i => TYPE_META[i.type]);
if (!items.length) {
list.innerHTML = emptyState({
icon: 'inbox',
title: 'مافي رسائل واردة',
desc: 'أي مساهمة أو بلاغ خطأ من صفحة التواصل حيظهر هنا.',
});
renderIcons();
return;
}
const itemsById = new Map(items.map(i => [String(i.id), i]));
list.innerHTML = items.map(_renderRow).join('');
renderIcons();
list.querySelectorAll('[data-action="view-message"]').forEach(el => {
const open = () => {
const item = itemsById.get(String(el.dataset.id));
if (item) _openMessageModal(item);
};
el.addEventListener('click', open);
el.addEventListener('keydown', e => {
if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
});
});
list.querySelectorAll('[data-action="review-message"]').forEach(btn => {
btn.addEventListener('click', async () => {
await markInboxMessageReviewed(btn.dataset.id);
showToast('اتعلّمت كمراجعة', 'success');
logAdminAction('تعليم رسالة واردة كمُراجَعة', btn.dataset.title || String(btn.dataset.id));
await _loadList(page);
});
});
list.querySelectorAll('[data-action="accept-message"]').forEach(btn => {
btn.addEventListener('click', async () => {
try {
if (await _acceptMessage(btn.dataset.id, btn.dataset.type, btn.dataset.title)) await _loadList(page);
} catch (err) {
console.error('[AdminInbox] فشل القبول:', err);
showToast('ما تم القبول — حاول مرة أخرى', 'error');
}
});
});
list.querySelectorAll('[data-action="delete-message"]').forEach(btn => {
btn.addEventListener('click', async () => {
if (!await confirmDelete({ what: 'الرسالة', name: rowTitle(btn) })) return;
await deleteInboxMessage(btn.dataset.id);
showToast('الرسالة اتمسحت', 'success');
logAdminAction('حذف رسالة واردة', btn.dataset.title || String(btn.dataset.id));
await _loadList(page);
});
});
} catch (err) {
console.error('[AdminInbox] فشل التحميل:', err);
list.innerHTML = errorState({ subject: 'الرسائل' });
renderIcons(list);
bindErrorRetry(list, () => _loadList(page));
}
}
function _renderRow(item) {
const meta = TYPE_META[item.type] || { label: item.type, icon: 'mail' };
const dateLabel = new Date(item.createdAt).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
const isNew = item.status === 'new';
const canAccept = !!ACCEPTABLE[item.type] && item.status !== 'accepted';
return `
    <div class="admin-content-row">
      <div class="admin-content-preview" data-action="view-message" data-id="${item.id}" role="button" tabindex="0">
        <div class="admin-content-preview__thumb"><i data-lucide="${meta.icon}"></i></div>
        <div class="admin-content-preview__body">
          <div class="admin-content-preview__head">
            <h4 class="admin-content-preview__title">${escapeHtml(item.body)}</h4>
            <span class="badge ${_statusBadge(item.status)}">${_statusLabel(item.status)}</span>
          </div>
          <span class="admin-content-preview__meta">
            ${meta.label} · ${escapeHtml(item.authorName || 'زائر')} · ${dateLabel}
          </span>
        </div>
      </div>
      <div class="admin-content-row__actions">
        ${canAccept ? `
          <button class="btn btn--sm btn--primary admin-action-btn" data-action="accept-message" data-id="${item.id}" data-type="${item.type}" data-title="${escapeHtml((item.body || '').slice(0, 40))}">
            <i data-lucide="check-circle"></i><span>قبول</span>
          </button>
        ` : ''}
        ${isNew ? `
          <button class="btn btn--sm btn--ghost admin-action-btn" data-action="review-message" data-id="${item.id}" data-title="${escapeHtml((item.body || '').slice(0, 40))}">
            <i data-lucide="check"></i><span>تمت المراجعة</span>
      </button>
        ` : ''}
        ${canHardDelete() ? `<button class="btn btn--sm btn--danger admin-action-btn" data-action="delete-message" data-id="${item.id}" data-title="${escapeHtml((item.body || '').slice(0, 40))}">
          <i data-lucide="trash-2"></i><span>حذف</span>
      </button>` : ''}
      </div>
    </div>
  `;
}
function _openMessageModal(item) {
const meta = TYPE_META[item.type] || { label: item.type, icon: 'mail' };
const dateLabel = new Date(item.createdAt).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
const isNew = item.status === 'new';
const backdrop = document.createElement('div');
backdrop.className = 'overlay-backdrop';
backdrop.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(meta.label)}">
      <div class="modal__handle"></div>
      <div class="modal__header">
        <h3 class="modal__title">${escapeHtml(meta.label)}</h3>
        <span class="badge ${_statusBadge(item.status)}">${_statusLabel(item.status)}</span>
      </div>
      <div class="modal__body">
        <p class="admin-inbox-detail__meta">
          <i data-lucide="user"></i>
          ${escapeHtml(item.authorName || 'زائر')}
          <span class="admin-inbox-detail__meta-dot">·</span>
          ${dateLabel}
        </p>
        <p class="admin-inbox-detail__body">${escapeHtml(item.body)}</p>
      </div>
      <div class="modal__footer">
        ${ACCEPTABLE[item.type] && item.status !== 'accepted' ? `<button class="btn btn--primary" id="inbox-detail-accept"><i data-lucide="check-circle"></i>قبول</button>` : ''}
        ${isNew ? `<button class="btn btn--ghost" id="inbox-detail-review"><i data-lucide="check"></i>خلصت المراجعة</button>` : ''}
        ${canHardDelete() ? `<button class="btn btn--danger" id="inbox-detail-delete"><i data-lucide="trash-2"></i>حذف</button>` : ''}
      </div>
    </div>
  `;
document.body.appendChild(backdrop);
renderIcons();
const close = () => backdrop.remove();
backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
backdrop.querySelector('#inbox-detail-review')?.addEventListener('click', async () => {
await markInboxMessageReviewed(item.id);
showToast('اتعلّمت كمراجعة', 'success');
logAdminAction('تعليم رسالة واردة كمُراجَعة', (item.body || '').slice(0, 40));
close();
const page = document.querySelector('.admin-inbox-page');
if (page) _loadList(page);
});
backdrop.querySelector('#inbox-detail-accept')?.addEventListener('click', async () => {
try {
if (!await _acceptMessage(item.id, item.type, (item.body || '').slice(0, 40))) return;
} catch (err) {
console.error('[AdminInbox] فشل القبول:', err);
showToast('ما تم القبول — حاول مرة أخرى', 'error');
return;
}
backdrop.remove();
const page = document.querySelector('.admin-inbox-page');
if (page) await _loadList(page);
});
backdrop.querySelector('#inbox-detail-delete')?.addEventListener('click', async () => {
if (!await confirmDelete({ what: 'الرسالة', name: (item.body || '').slice(0, 40) })) return;
await deleteInboxMessage(item.id);
showToast('الرسالة اتمسحت', 'success');
logAdminAction('حذف رسالة واردة', (item.body || '').slice(0, 40));
close();
const page = document.querySelector('.admin-inbox-page');
if (page) _loadList(page);
});
}
