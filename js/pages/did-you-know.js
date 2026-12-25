import { DID_YOU_KNOW_GROUPS } from '../data/did-you-know-data.js';
import { normalizeText } from '../shared/arabic-search.js';
const _EASTERN_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
function _toEasternDigits(n) {
return String(n).replace(/[0-9]/g, d => _EASTERN_DIGITS[Number(d)]);
}
function _refNumber(n) {
return _toEasternDigits(String(n).padStart(3, '0'));
}
const THEMES = [
{ id: 'land',    label: 'النيل والزراعة',    test: /فيضان|الساقية|المزارع|الموسم الزراعي|^الجزارة|^المشروع الزراعي|^الزراعة والسواقي|^ذاكرة المشروع الزراعي/ },
{ id: 'sport',   label: 'الرياضة',           test: /كرة القدم|^نادي|^بطولة|مدرب|لاعبو|نسناس/ },
{ id: 'faith',   label: 'المسجد والتعليم',   test: /^مسجد|الشيخ الأمين حامد|تعليم القرآن|^(خلاوي|مسيد)|أول خلوة منتظمة/ },
{ id: 'assoc',   label: 'الرابطة والمشاريع', test: /^رابطة|^مشروع/ },
{ id: 'village', label: 'القرية والمجتمع',   test: /الزواج|^سوق|^الخياطة|الولاية الشمالية|الموقع والاسم|التجارة النيلية|الذاكرة الاجتماعية|عاشن برو/ },
{ id: 'people',  label: 'أعلام وشخصيات',     test: null },
];
function _themeOf(category) {
const t = THEMES.find(th => th.test && th.test.test(category));
return (t || THEMES[THEMES.length - 1]).id;
}
export function renderDidYouKnow() {
const total = DID_YOU_KNOW_GROUPS.reduce((sum, g) => sum + g.items.length, 0);
if (!total) {
return `
      <section class="page dyk-page">
        <div class="dyk-empty">لسع ما في معلومات مضافة هنا — تابعونا قريبًا.</div>
      </section>
    `;
}
const byTheme = new Map(THEMES.map(th => [th.id, []]));
DID_YOU_KNOW_GROUPS.forEach(g => byTheme.get(_themeOf(g.category)).push(g));
let num = 0;
const themesHtml = THEMES.map(th => {
const groups = byTheme.get(th.id);
if (!groups.length) return '';
const runs = [];
groups.forEach(g => {
const src = g.source || '';
const last = runs[runs.length - 1];
if (last && last.source === src) last.groups.push(g);
else runs.push({ source: src, groups: [g] });
});
const runsHtml = runs.map(run => {
const items = run.groups.flatMap(g => g.items.map(it => ({ it, category: g.category })));
const itemsHtml = items.map(({ it, category }, i) => {
num += 1;
const key = normalizeText(`${it.text} ${category}`);
return _renderItem(it, num, key, i === items.length - 1);
}).join('');
const srcHtml = run.source ? `<p class="dyk-run__source">المصدر: ${run.source}</p>` : '';
return `<div class="dyk-run">${srcHtml}${itemsHtml}</div>`;
}).join('');
return `
      <section class="dyk-theme">
        <div class="dyk-theme__header">
          <h2 class="dyk-theme__title">${th.label}</h2>
          <span class="dyk-theme__rule"></span>
        </div>
        ${runsHtml}
      </section>
    `;
}).join('');
return `
    <section class="page dyk-page">

      <div class="search-bar dyk-search">
        <span class="search-bar__icon" data-icon="search"></span>
        <input
          type="text"
          id="dyk-search-input"
          class="search-bar__input"
          placeholder="فتّش في ${_toEasternDigits(total)} معلومة"
          autocomplete="off"
          enterkeyhint="search"
        />
      </div>

      <p class="dyk-source-notice">
        <i data-icon="info"></i>
        <span>المعلومات مبنية على روايات شفهية قد تختلف أحيانًا، وليست حقيقة تاريخية قاطعة. لو لاحظت خطأ، بلّغنا من «الإبلاغ عن خطأ».</span>
      </p>

      <p class="dyk-result-count" id="dyk-count" aria-live="polite" hidden></p>

      <div class="dyk-ledger" id="dyk-ledger">
        ${themesHtml}
      </div>

      <div class="dyk-empty" id="dyk-no-results" hidden>ما لقينا معلومة بهذا الاسم — جرّب كلمة تانية.</div>

    </section>
  `;
}
function _renderItem(item, num, key, isRunEnd) {
return `
    <div class="dyk-item${isRunEnd ? ' dyk-item--end' : ''}" data-key="${String(key).replace(/"/g, '&quot;')}">
      <span class="dyk-item__num">${_refNumber(num)}</span>
      <div class="dyk-item__body">
        <p class="dyk-item__text">${item.text}</p>
      </div>
    </div>
  `;
}
export function initDidYouKnow() {
const page = document.querySelector('.dyk-page');
const input = page && page.querySelector('#dyk-search-input');
const ledger = page && page.querySelector('#dyk-ledger');
if (!input || !ledger) return;
const countEl = page.querySelector('#dyk-count');
const noResults = page.querySelector('#dyk-no-results');
const items = Array.from(ledger.querySelectorAll('.dyk-item'));
const runs = Array.from(ledger.querySelectorAll('.dyk-run'));
const themes = Array.from(ledger.querySelectorAll('.dyk-theme'));
function apply() {
const tokens = normalizeText(input.value).split(' ').filter(Boolean)
.map(t => (t.length > 3 && t.startsWith('ال')) ? t.slice(2) : t);
const pq = { isEmpty: tokens.length === 0 };
let shown = 0;
items.forEach(el => {
const ok = pq.isEmpty || tokens.every(t => el.dataset.key.includes(t));
el.hidden = !ok;
if (ok) shown += 1;
});
runs.forEach(run => {
const vis = Array.from(run.querySelectorAll('.dyk-item:not([hidden])'));
run.hidden = vis.length === 0;
run.querySelectorAll('.dyk-item--end').forEach(e => e.classList.remove('dyk-item--end'));
if (vis.length) vis[vis.length - 1].classList.add('dyk-item--end');
});
themes.forEach(th => { th.hidden = !th.querySelector('.dyk-run:not([hidden])'); });
if (countEl) {
countEl.hidden = pq.isEmpty;
countEl.textContent = pq.isEmpty ? '' : `${_toEasternDigits(shown)} معلومة`;
}
if (noResults) noResults.hidden = pq.isEmpty || shown > 0;
}
input.addEventListener('input', apply);
}
