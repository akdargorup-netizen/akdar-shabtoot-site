import { navigateTo } from '../core/router.js';
import { PROJECT_STATUSES, PROJECT_STATUS_ICON } from '../data/projects-data.js';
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
return `${n.toLocaleString('ar-EG')} ${escapeHtml(currency)}`;
}
function amountHtml(num, text, currency, { isGoal = false } = {}) {
if (text) return { html: escapeHtml(text), isText: true };
if (isGoal && !(Number(num) > 0)) return { html: 'لم يُحدد', isText: true };
return { html: formatAmount(Number(num) || 0, currency), isText: false };
}
function renderFinanceSection(finance) {
if (!finance) {
return emptyState({
icon:  'wallet',
title: 'لسع ما بدأ جمع التبرعات للمشروع دا',
desc:  'حنعرض التفاصيل المالية أول ما يبدأ جمع التبرعات فعليًا.',
});
}
const goalV   = amountHtml(finance.goalAmount, finance.goalText, finance.currency, { isGoal: true });
const raisedV = amountHtml(finance.raisedAmount, finance.raisedText, finance.currency);
const numeric = !goalV.isText && !raisedV.isText;
const percent   = numeric && finance.goalAmount > 0
? Math.min(100, Math.round((finance.raisedAmount / finance.goalAmount) * 100))
: 0;
const remaining = Math.max(0, finance.goalAmount - finance.raisedAmount);
return `
    <div class="project-finance">
      <p class="project-finance__notice">
        <i data-lucide="info"></i>
        <span>
          الأرقام دي كما وصلتنا من <strong>${escapeHtml(finance.sourceLabel)}</strong> —
          أخضر شبتوت بحري ينقلها بس، ما جهة تنفيذ أو تدقيق مالي.
        </span>
      </p>

      <div class="project-finance__amounts${(goalV.isText || raisedV.isText) ? ' project-finance__amounts--text' : ''}">
        <div class="project-finance__amount">
          <span class="project-finance__amount-label">اتجمع</span>
          <span class="project-finance__amount-value${raisedV.isText ? ' project-finance__amount-value--text' : ''}">${raisedV.html}</span>
        </div>
        <div class="project-finance__amount project-finance__amount--goal">
          <span class="project-finance__amount-label">المطلوب</span>
          <span class="project-finance__amount-value${goalV.isText ? ' project-finance__amount-value--text' : ''}">${goalV.html}</span>
        </div>
      </div>

      ${numeric ? `
      <div class="progress-bar project-finance__bar">
        <div class="progress-fill" style="width: ${percent}%;"></div>
      </div>
      <p class="project-finance__remaining">متبقي ${formatAmount(remaining, finance.currency)}</p>` : ''}

      ${renderExpensesSection(finance)}
      ${renderNeededMaterialsSection(finance.neededMaterials)}

      <div class="project-finance__meta">
        <span class="project-finance__updated">
          <i data-lucide="calendar"></i>
          آخر تحديث: ${escapeHtml(finance.lastUpdated)}
        </span>
        <button class="project-finance__report" data-action="report-error">
          <i data-lucide="flag"></i>
          في رقم غلط؟ بلّغنا
        </button>
      </div>
    </div>
  `;
}
function renderCompletedFinance(finance) {
if (!finance) return '';
return `
    <div class="project-finance">
      <p class="project-finance__notice">
        <i data-lucide="info"></i>
        <span>
          الأرقام دي كما وصلتنا من <strong>${escapeHtml(finance.sourceLabel)}</strong> —
          أخضر شبتوت بحري ينقلها بس، ما جهة تنفيذ أو تدقيق مالي.
        </span>
      </p>
      ${(finance.raisedAmount > 0 || finance.raisedText) ? `
      <div class="project-finance__amounts${finance.raisedText ? ' project-finance__amounts--text' : ''}">
        <div class="project-finance__amount">
          <span class="project-finance__amount-label">إجمالي ما اتجمع</span>
          <span class="project-finance__amount-value${finance.raisedText ? ' project-finance__amount-value--text' : ''}">${finance.raisedText ? escapeHtml(finance.raisedText) : formatAmount(finance.raisedAmount, finance.currency)}</span>
        </div>
      </div>` : ''}
      ${renderExpensesSection(finance)}
      ${finance.lastUpdated ? `
      <div class="project-finance__meta">
        <span class="project-finance__updated"><i data-lucide="calendar"></i>آخر تحديث: ${escapeHtml(finance.lastUpdated)}</span>
        <button class="project-finance__report" data-action="report-error"><i data-lucide="flag"></i>في رقم غلط؟ بلّغنا</button>
      </div>` : ''}
    </div>
  `;
}
function renderExpensesSection(finance) {
if (!finance.expenses?.length) return '';
const total = finance.expenses.reduce((sum, e) => sum + (e.amount || 0), 0);
return `
    <div class="project-finance__expenses">
      <h3 class="project-finance__subheading">
        <i data-lucide="receipt"></i>
        ماذا صرفنا؟
      </h3>
      <ul class="project-finance__expenses-list">
        ${finance.expenses.map(e => `
          <li class="project-finance__expense-row">
            <span class="project-finance__expense-desc">${escapeHtml(e.description)}</span>
            ${e.amount > 0 ? `<span class="project-finance__expense-amount">${formatAmount(e.amount, finance.currency)}</span>` : ''}
          </li>
        `).join('')}
      </ul>
      ${total > 0 ? `<p class="project-finance__expenses-total">إجمالي المصروفات: ${formatAmount(total, finance.currency)}</p>` : ''}
    </div>
  `;
}
function renderNeededMaterialsSection(neededMaterials) {
if (!neededMaterials?.length) return '';
return `
    <div class="project-finance__needed">
      <h3 class="project-finance__subheading">
        <i data-lucide="package-plus"></i>
        محتاجين كمان
      </h3>
      <ul class="project-finance__needed-list">
        ${neededMaterials.map(item => `
          <li class="project-finance__needed-item">
            <span class="project-finance__needed-bullet" aria-hidden="true"></span>
            <span>${escapeHtml(item)}</span>
          </li>
        `).join('')}
      </ul>
    </div>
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
      <p class="project-methods__note">
        <i data-lucide="shield-alert"></i>
        للمساهمة تواصل مع الجهة المنفذة مباشرة عبر الزر، وتأكد من بيانات التحويل منها قبل أي دفع.
      </p>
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
        </div>` : p.status === 'planned' ? '' : `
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

        ${done ? '' : `<section class="project-detail-section project-detail-section--contribute animate-fade-up animate-stagger-2">
          <h2 class="project-detail-section__title">
            <span class="project-detail-section__icon"><i data-lucide="heart-handshake"></i></span>
            ربط بطرق المساهمة
          </h2>
          <p class="project-detail-section__lead">
            أخضر شبتوت بحري تطبيق يسهّل عليك بس، ويربطك بطرق المساهمة في المشروع —
            ما جهة منفذة، وما مسؤول عن جمع الأموال أو صرفها. أي مساهمة مالية أو عينية تتم مباشرة مع الجهة المنفذة الموضحة تحت.
          </p>
          ${renderContributionMethods(p.contributionMethods)}
          <button class="cta-button cta-button--full project-detail-cta" data-action="contribute-project">
            <i data-lucide="message-circle"></i>
            ${(p.executorContacts?.length || p.contributionMethods?.length) ? 'تواصل مع المنفّذين للمساهمة' : 'تواصل واعرف طرق المساهمة'}
          </button>
        </section>`}

        ${done && !p.finance ? '' : `<section class="project-detail-section animate-fade-up animate-stagger-3">
          <h2 class="project-detail-section__title">
            <span class="project-detail-section__icon"><i data-lucide="wallet"></i></span>
            ${done ? 'الملخص المالي النهائي' : 'التفاصيل المالية'}
          </h2>
          ${done ? renderCompletedFinance(p.finance) : renderFinanceSection(p.finance)}
        </section>`}

        <section class="project-detail-section animate-fade-up animate-stagger-4">
          <h2 class="project-detail-section__title">
            <span class="project-detail-section__icon"><i data-lucide="building-2"></i></span>
            الجهة المنفذة
          </h2>
          ${renderExecutorsSection(p.executors)}
        </section>

        ${done && !p.contributors?.length ? '' : `<section class="project-detail-section animate-fade-up animate-stagger-5">
          <h2 class="project-detail-section__title">
            <span class="project-detail-section__icon"><i data-lucide="${done ? 'heart-handshake' : 'users'}"></i></span>
            ${done ? 'شكرًا لكل من ساهم' : 'المساهمون'}
          </h2>
          ${renderContributorsSection(p.contributors)}
        </section>`}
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
