import { navigateTo } from '../core/router.js';
import { PROJECT_STATUSES, PROJECT_STATUS_ICON, groupExpenses } from '../data/projects-data.js';
import { emptyState } from '../shared/empty-state.js';
import { escapeHtml } from '../shared/sanitize.js';
import { renderIcons } from '../shared/icons.js';
let _currentProject = null;
export function openProjectDetail(project) {
_currentProject = project;
window.__projectDetailModule = { project };
navigateTo('project-detail');
}
function statusLabel(key) {
return PROJECT_STATUSES.find(s => s.key === key)?.label || key;
}
function formatAmount(n, currency) {
return `${n.toLocaleString('de-DE')} ${escapeHtml(currency)}`;
}
function amountHtml(num, text, currency, { isGoal = false } = {}) {
if (text) return { html: escapeHtml(text), isText: true };
if (isGoal && !(Number(num) > 0)) return { html: 'لم يُحدد', isText: true };
return { html: formatAmount(Number(num) || 0, currency), isText: false };
}
function splitCurrencies(text) {
const body = String(text).replace(/^\s*المبلغ الحالي\s*:?/, '');
const re = /([\d٠-٩][\d٠-٩.,٬]*)\s*(ريال|جنيه|دولار)/g;
const found = [...body.matchAll(re)].map(m => ({ value: m[1], unit: m[2] }));
const rest = body.replace(re, '').replace(/[\sو+،,.]/g, '');
return found.length && !rest ? found : null;
}
function renderRaised(finance, label) {
const { raisedText, raisedAmount, currency } = finance;
const tiles = raisedText
? splitCurrencies(raisedText)
: [{ value: (Number(raisedAmount) || 0).toLocaleString('de-DE'), unit: currency }];
return `
    <h2 class="project-detail-section__title">
      <span class="project-detail-section__icon"><i data-lucide="wallet"></i></span>
      ${label}
    </h2>
    ${tiles
? `<div class="pj-totals">${tiles.map(t => `<div class="pj-total"><b>${escapeHtml(t.value)}</b><span>${escapeHtml(t.unit)}</span></div>`).join('')}</div>`
: `<p class="pj-total-text">${escapeHtml(raisedText)}</p>`}`;
}
function renderSourceNotice(finance) {
return `<p class="pj-note">الأرقام كما وصلتنا من <strong>${escapeHtml(finance.sourceLabel)}</strong>. أخضر شبتوت بحري ينقلها فقط، وليس جهة تنفيذ أو تدقيق مالي.</p>`;
}
function renderFinanceSection(finance, done) {
if (!finance) {
return done ? '' : `<section class="project-detail-section">${emptyState({
icon:  'wallet',
title: 'لسع ما بدأ جمع التبرعات للمشروع دا',
desc:  'حنعرض التفاصيل المالية أول ما يبدأ جمع التبرعات فعليًا.',
})}</section>`;
}
const goalV = amountHtml(finance.goalAmount, finance.goalText, finance.currency, { isGoal: true });
const numeric = !done && !goalV.isText && !finance.raisedText;
const percent = numeric ? Math.min(100, Math.round((finance.raisedAmount / finance.goalAmount) * 100)) || 0 : 0;
const showRaised = !done || finance.raisedAmount > 0 || finance.raisedText;
return `
    <section class="project-detail-section animate-fade-up animate-stagger-2">
      ${showRaised ? renderRaised(finance, done ? 'إجمالي ما اتجمع' : 'اتجمع') : ''}
      ${done ? '' : `<p class="pj-goal"><span>المبلغ المطلوب</span><strong>${goalV.html}</strong></p>`}
      ${numeric ? `
      <div class="progress-bar project-finance__bar"><div class="progress-fill" style="width: ${percent}%;"></div></div>
      <p class="project-finance__remaining">متبقي ${formatAmount(Math.max(0, finance.goalAmount - finance.raisedAmount), finance.currency)}</p>` : ''}
      ${renderSourceNotice(finance)}
    </section>
    ${renderExpensesSection(finance)}`;
}
function renderExpenseRow(e, currency) {
const [main, ...rest] = String(e.description).split('\n');
return `
    <li class="pj-row">
      <p>${escapeHtml(main)}${rest.map(l => `<small>${escapeHtml(l)}</small>`).join('')}</p>
      ${e.amount > 0 ? `<b>${e.amount.toLocaleString('de-DE')}<small>${escapeHtml(currency)}</small></b>` : ''}
    </li>`;
}
function renderExpensesSection(finance) {
const items = groupExpenses(finance.expenses || []);
if (!items.length) return '';
const rows = list => `<ul class="pj-rows">${list.map(e => renderExpenseRow(e, finance.currency)).join('')}</ul>`;
const total = items.every(e => e.amount > 0) ? items.reduce((sum, e) => sum + e.amount, 0) : 0;
return `
    <section class="project-detail-section animate-fade-up animate-stagger-3">
      <h2 class="project-detail-section__title">
        <span class="project-detail-section__icon"><i data-lucide="receipt"></i></span>
        ماذا صرفنا؟
      </h2>
      ${rows(items)}
      ${total ? `<p class="project-finance__expenses-total">إجمالي المصروفات: ${formatAmount(total, finance.currency)}</p>` : ''}
    </section>`;
}
function renderNeededMaterialsSection(neededMaterials) {
if (!neededMaterials?.length) return '';
return `
    <section class="project-detail-section animate-fade-up animate-stagger-3">
      <h2 class="project-detail-section__title">
        <span class="project-detail-section__icon"><i data-lucide="package-plus"></i></span>
        محتاجين كمان
      </h2>
      <ul class="project-finance__needed-list">
        ${neededMaterials.map(item => `
          <li class="project-finance__needed-item">
            <span class="project-finance__needed-bullet" aria-hidden="true"></span>
            <span>${escapeHtml(item)}</span>
          </li>
        `).join('')}
      </ul>
    </section>
  `;
}
function renderExecutorsSection(executors) {
if (!executors || !executors.length) {
return emptyState({ icon: 'building-2', title: 'لسع ما تحددت الجهة المنفذة' });
}
return `
    <ul class="project-people-list">
      ${executors.map(name => `
        <li class="project-people-list__item">
          <span class="project-people-list__icon" aria-hidden="true"><i data-lucide="building-2"></i></span>
          <span>${escapeHtml(name)}</span>
        </li>
      `).join('')}
    </ul>
  `;
}
function renderContributorsSection(contributors) {
if (!contributors || !contributors.length) {
return emptyState({
icon:  'users',
title: 'لسع ما حد اتسجل كمساهم في المشروع دا',
desc:  'كن أول داعم ليه.',
});
}
return `
    <ul class="project-people-list">
      ${contributors.map(name => {
const initial = (name || '؟').trim().charAt(0);
return `
          <li class="project-people-list__item">
            <span class="avatar avatar--xs" aria-hidden="true">${escapeHtml(initial)}</span>
            <span>${escapeHtml(name)}</span>
          </li>
        `;
}).join('')}
    </ul>
  `;
}
function renderContributionMethods(methods) {
if (!methods?.length) return '';
return `
    <div class="project-methods">
      ${methods.map(m => `
        <div class="project-method">
          <div class="project-method__text">
            <h3 class="project-method__name">${escapeHtml(m.name)}</h3>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}
export function renderProjectDetail() {
const p = _currentProject;
if (!p) {
return `
      <section class="page project-detail-page">
        <p class="error-state">المشروع دا مش موجود هسّع — ممكن يكون اتحذف</p>
      </section>
    `;
}
const title = escapeHtml(p.title);
const done  = p.status === 'completed';
const icon  = PROJECT_STATUS_ICON[p.status] || 'flag';
const breathe = p.status === 'active' ? ' animate-breathe' : '';
return `
    <section class="page project-detail-page">

      <article class="project-detail-hero animate-fade-up" data-status="${p.status}">
        ${p.image
? `<img src="${escapeHtml(p.image)}" alt="${title}" class="project-detail-hero__img" loading="lazy" />`
: `<div class="project-detail-hero__img project-detail-hero__img--empty" aria-hidden="true"></div>`
}
        <div class="project-detail-hero__scrim" aria-hidden="true"></div>
        <span class="project-status ${p.status}${breathe}">
          <i data-lucide="${icon}"></i>
          ${escapeHtml(statusLabel(p.status))}
        </span>
      </article>

      <div class="project-detail-body">
        <h1 class="project-detail-title animate-fade-up animate-stagger-1">${title}</h1>

        ${done ? `
        <div class="project-done project-done--detail animate-fade-up animate-stagger-1">
          <span class="project-done__seal"><i data-lucide="check-circle"></i>اكتمل المشروع</span>
          ${p.completedAt ? `<span class="project-done__date"><i data-lucide="calendar"></i>${escapeHtml(p.completedAt)}</span>` : ''}
        </div>` : (p.status === 'planned' || !(p.progress > 0)) ? '' : `
        <div class="project-progress project-detail-progress animate-fade-up animate-stagger-1">
          <div class="progress-info">
            <span class="progress-label">وصلنا</span>
            <span class="progress-value">${p.progress}%</span>
          </div>
          <div class="progress-bar">
            <div class="progress-fill" style="width: ${p.progress}%;"></div>
          </div>
        </div>`}

        ${p.description ? `<p class="project-detail-desc animate-fade-up animate-stagger-2">${escapeHtml(p.description)}</p>` : ''}

        ${done && p.outcome ? `
        <section class="project-detail-section project-detail-section--outcome animate-fade-up animate-stagger-2">
          <h2 class="project-detail-section__title">
            <span class="project-detail-section__icon"><i data-lucide="trophy"></i></span>
            ما الذي تحقق
          </h2>
          <p class="project-detail-desc">${escapeHtml(p.outcome)}</p>
        </section>` : ''}

        ${renderFinanceSection(p.finance, done)}
        ${done ? '' : renderNeededMaterialsSection(p.finance?.neededMaterials)}

        <section class="project-detail-section${done ? '' : ' project-detail-section--contribute'} animate-fade-up animate-stagger-4">
          <h2 class="project-detail-section__title">
            <span class="project-detail-section__icon"><i data-lucide="${done ? 'building-2' : 'heart-handshake'}"></i></span>
            ${done ? 'الجهة المنفذة' : 'ساهم في المشروع'}
          </h2>
          ${renderExecutorsSection(p.executors)}
          ${done ? '' : `
          ${renderContributionMethods(p.contributionMethods)}
          <button class="cta-button cta-button--full project-detail-cta" data-action="contribute-project">
            <i data-lucide="message-circle"></i>
            ${(p.executorContacts?.length || p.contributionMethods?.length) ? 'تواصل مع المنفّذين للمساهمة' : 'تواصل واعرف طرق المساهمة'}
          </button>
          <p class="pj-note">التطبيق لا يجمع الأموال ولا يصرفها، وليس جهة منفذة. أي مساهمة مالية أو عينية تتم مباشرة مع الجهة المنفذة، فتأكد من بيانات التحويل منها قبل أي دفع.</p>`}
        </section>

        ${done && !p.contributors?.length ? '' : `<section class="project-detail-section animate-fade-up animate-stagger-5">
          <h2 class="project-detail-section__title">
            <span class="project-detail-section__icon"><i data-lucide="${done ? 'heart-handshake' : 'users'}"></i></span>
            ${done ? 'شكرًا لكل من ساهم' : 'المساهمون'}
          </h2>
          ${renderContributorsSection(p.contributors)}
        </section>`}

        ${p.finance?.lastUpdated ? `
        <div class="project-finance__meta">
          <span class="project-finance__updated"><i data-lucide="calendar"></i>آخر تحديث: ${escapeHtml(p.finance.lastUpdated)}</span>
          <button class="project-finance__report" data-action="report-error"><i data-lucide="flag"></i>في رقم غلط؟ بلّغنا</button>
        </div>` : ''}
      </div>

    </section>
  `;
}
export function initProjectDetail() {
}
function _waUrl(phone, projectTitle) {
const digits = String(phone || '').replace(/\D/g, '');
const text = encodeURIComponent(`السلام عليكم، أود المساهمة في مشروع «${projectTitle}» (من تطبيق أخضر شبتوت بحري).`);
return `https://wa.me/${digits}?text=${text}`;
}
export function openContributeModal(project = _currentProject) {
const p = project || _currentProject;
const contacts = (p?.executorContacts || []).filter(c => c && c.phone);
if (!contacts.length) { navigateTo('contact-directory'); return; }
document.querySelectorAll('.project-contact-backdrop').forEach(n => n.remove());
const backdrop = document.createElement('div');
backdrop.className = 'overlay-backdrop project-contact-backdrop';
backdrop.innerHTML = `
    <div class="modal project-contact-modal" role="dialog" aria-modal="true" aria-label="التواصل للمساهمة">
      <div class="modal__handle"></div>
      <div class="modal__header">
        <h3 class="modal__title">تواصل للمساهمة</h3>
      </div>
      <div class="modal__body">
        <p class="project-contact-modal__lead">هؤلاء المنفّذون للمشروع — تواصل معهم مباشرة عبر واتساب للمساهمة، وتأكد من بيانات التحويل منهم قبل أي دفع.</p>
        <ul class="project-contact-list">
          ${contacts.map(c => `
            <li class="project-contact-row">
              <span class="project-contact-row__name">${escapeHtml(c.name || 'منفّذ المشروع')}</span>
              <a class="project-contact-row__wa" href="${escapeHtml(_waUrl(c.phone, p.title))}" target="_blank" rel="noopener" aria-label="واتساب ${escapeHtml(c.name || '')}">
                <i data-lucide="message-circle"></i>
                <span>واتساب</span>
              </a>
            </li>`).join('')}
        </ul>
      </div>
      <div class="modal__footer">
        <button class="btn btn--ghost" type="button" data-contact-close>إغلاق</button>
      </div>
    </div>
  `;
document.body.appendChild(backdrop);
renderIcons(backdrop);
const close = () => backdrop.remove();
backdrop.querySelector('[data-contact-close]').addEventListener('click', close);
backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
}
