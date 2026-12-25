import { renderSuggestBox } from '../shared/suggest-box.js';
import { getContactCategoriesWithContacts } from '../data/contact-directory-data.js';
import { errorState, bindErrorRetry } from '../shared/error-state.js';
import { showToast } from '../shared/toast.js';
import { escapeHtml } from '../shared/sanitize.js';
import { renderIcons } from '../shared/icons.js';
import { setBackInterceptor } from '../core/router.js';
const ARROW_SVG = `
  <svg viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M11 6L7 10L11 14" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
`;
function renderServiceCard({ variant = '', icon, title, desc, dataAttrs = '' }) {
const variantClass = variant ? ` service-card--${variant}` : '';
return `
    <article class="service-card${variantClass}" ${dataAttrs}>
      <div class="service-card__icon" data-icon="${icon}"></div>
      <div class="service-card__body">
        <div class="service-card__top">
          <span class="service-card__title">${title}</span>
        </div>
        <p class="service-card__desc">${desc}</p>
      </div>
      <div class="service-card__arrow" aria-hidden="true">${ARROW_SVG}</div>
    </article>
  `;
}
const EMERGENCY_KEY = 'emergency';
function waLink(phone) {
return `https://wa.me/${String(phone).replace(/\D/g, '')}`;
}
function renderEmergencyRow(contact) {
const name = escapeHtml(contact.name);
const hasPhone = !!contact.phone;
const actionsHtml = hasPhone ? `
        <a class="contact-row__call" href="tel:${escapeHtml(contact.phone)}" aria-label="اتصال بـ ${name}">
          <span data-icon="phone"></span>
          <span>اتصال</span>
        </a>
        <a class="contact-row__wa" href="${escapeHtml(waLink(contact.phone))}" target="_blank" rel="noopener" aria-label="واتساب ${name}">
          <span data-icon="message-circle"></span>
        </a>
  ` : `
        <button type="button" class="contact-row__call contact-row__call--disabled" data-no-phone aria-label="لم يتم إضافة رقم لـ ${name} بعد">
          <span data-icon="phone"></span>
          <span>اتصال</span>
        </button>
  `;
return `
    <div class="contact-row">
      <div class="contact-row__info">
        <span class="contact-row__name">${name}</span>
        ${contact.role ? `<span class="contact-row__role">${escapeHtml(contact.role)}</span>` : ''}
      </div>
      <div class="contact-row__actions">
        ${actionsHtml}
      </div>
    </div>
  `;
}
let _emergencyModal = null;
function closeEmergencyModal() {
if (!_emergencyModal) return;
_emergencyModal.remove();
_emergencyModal = null;
document.removeEventListener('keydown', _onEmergencyKey);
setBackInterceptor(null);
}
function _onEmergencyKey(e) {
if (e.key === 'Escape') closeEmergencyModal();
}
async function _fillEmergencyModal(body) {
body.innerHTML = `
    <div class="skeleton-line skeleton-line--lg" style="width:60%;"></div>
    <div class="skeleton-line" style="width:80%;"></div>
  `;
try {
const categories = await getContactCategoriesWithContacts();
if (!body.isConnected) return;
const contacts = categories.find(c => c.key === EMERGENCY_KEY)?.contacts || [];
body.innerHTML = contacts.length
? contacts.map(renderEmergencyRow).join('')
: `<div class="contact-empty">
           <span data-icon="phone-off"></span>
           <p>لسع ما اتضافت أرقام إسعاف هنا — لو الحالة مستعجلة اتصل بأقرب مركز صحي.</p>
         </div>`;
renderIcons(body);
body.querySelectorAll('[data-no-phone]').forEach(btn => {
btn.addEventListener('click', () => showToast('الرقم لسه ما اتضاف', 'info'));
});
} catch (err) {
console.error('[Services] فشل تحميل أرقام الإسعاف:', err);
if (!body.isConnected) return;
body.innerHTML = errorState({ subject: 'أرقام الإسعاف' });
renderIcons(body);
bindErrorRetry(body, () => _fillEmergencyModal(body));
}
}
function openEmergencyModal() {
if (_emergencyModal) return;
const b = document.createElement('div');
b.className = 'overlay-backdrop overlay-backdrop--center overlay-backdrop--blur';
b.innerHTML = `
    <div class="modal modal--center emergency-modal emergency-card" role="dialog" aria-modal="true" aria-label="الإسعاف">
      <div class="emergency-modal__head">
        <span class="emergency-modal__icon" data-icon="siren"></span>
        <h3 class="emergency-modal__title">الإسعاف</h3>
        <button type="button" class="emergency-modal__close" aria-label="إغلاق">
          <span data-icon="x"></span>
        </button>
      </div>
      <div class="emergency-modal__body"></div>
    </div>
  `;
document.body.appendChild(b);
_emergencyModal = b;
renderIcons(b);
b.querySelector('.emergency-modal__close').addEventListener('click', closeEmergencyModal);
b.addEventListener('click', e => { if (e.target === b) closeEmergencyModal(); });
document.addEventListener('keydown', _onEmergencyKey);
setBackInterceptor(() => {
if (_emergencyModal?.isConnected) { closeEmergencyModal(); return true; }
setBackInterceptor(null);
return false;
});
_fillEmergencyModal(b.querySelector('.emergency-modal__body'));
}
export function renderServices() {
const village = [
{
icon: 'lightbulb', title: 'مصنع الأفكار',
desc: 'شاركنا فكرة تفيد البلد، وخلّي الناس تأيدها وتناقشها.',
dataAttrs: 'data-page="idea-box"',
},
{
variant: 'featured', icon: 'phone', title: 'دليل البلد',
desc: 'جهات الاتصال والخدمات الأساسية لأبناء القرية.',
dataAttrs: 'data-section="contacts"',
},
{
icon: 'trending-up', title: 'متابعة المشاريع',
desc: 'المشاريع الرسمية الجارية والقادمة وتفاصيلها.',
dataAttrs: 'data-page="development-projects"',
},
{
icon: 'graduation-cap', title: 'خدمات الطلاب',
desc: 'كورسات، حصص فيديو، ونصائح أكاديمية.',
dataAttrs: 'data-page="student-services"',
},
];
const fun = [
{
variant: 'fun', icon: 'gamepad-2', title: 'تحدي التنجلاب',
desc: 'أسئلة وتحديات عن البلد — اجمع النجوم وكن البطل.',
dataAttrs: 'data-page="tanjalab"',
},
];
return `
    <section class="page services-page">
      <div class="services-group">
        <h3 class="services-group__label">عاجل</h3>
        <div class="services-sections">
          ${renderServiceCard({
variant: 'emergency', icon: 'siren', title: 'الإسعاف',
desc: 'أرقام الإسعاف والطوارئ — اتصال مباشر.',
dataAttrs: 'data-emergency-open role="button" tabindex="0"',
})}
        </div>
      </div>
      <div class="services-group">
        <h3 class="services-group__label">خدمات القرية</h3>
        <div class="services-sections">
          ${village.map(renderServiceCard).join('')}
        </div>
      </div>
      <div class="services-group">
        <h3 class="services-group__label">ترفيه</h3>
        <div class="services-sections">
          ${fun.map(renderServiceCard).join('')}
        </div>
      </div>
      ${renderSuggestBox({
text: 'عندك فكرة خدمة؟',
btnText: 'اقترح خدمة',
action: 'suggest-service',
})}
    </section>
  `;
}
export async function initServices() {
const emergencyCard = document.querySelector('.services-page [data-emergency-open]');
if (emergencyCard) {
emergencyCard.addEventListener('click', openEmergencyModal);
emergencyCard.addEventListener('keydown', e => {
if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openEmergencyModal(); }
});
}
const { refreshSectionBadges } = await import('../shared/section-badges.js');
await refreshSectionBadges();
}
