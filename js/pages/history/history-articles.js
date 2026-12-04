import { sortByImportance } from '../../shared/importance.js';
import { getHistoryArticles, getHistoryArticle } from '../../data/db.js';
import { showToast }         from '../../shared/toast.js';
import { HISTORY_SECTIONS }   from '../../data/history-data.js';
import { openReader }         from '../reader.js';
import { emptyState }         from '../../shared/empty-state.js';
import { renderSuggestBox } from '../../shared/suggest-box.js';
import { errorState, bindErrorRetry } from '../../shared/error-state.js';
import { renderIcons } from '../../shared/icons.js';
import { escapeHtml } from '../../shared/sanitize.js';
import { isPolicyArticle, maybeShowPolicyPrompt } from '../../shared/editorial-policy.js';
import { prepareQuery, buildKey, matchesKey } from '../../shared/arabic-search.js';
const CATEGORY_META = Object.fromEntries(
HISTORY_SECTIONS.map(s => [s.key, { label: s.label }])
);
const LABEL_TO_KEY = Object.fromEntries(HISTORY_SECTIONS.map(s => [s.label, s.key]));
const sectionOf = a => (CATEGORY_META[a.section] ? a.section : (LABEL_TO_KEY[a.category] || a.section));
const searchKeyOf = a => buildKey(a.title, CATEGORY_META[sectionOf(a)]?.label || a.category, a.source, a.date);
let _articles = [];
let _policy = null;
let _filterKey = 'all';
let _query = '';
let _policyOpening = false;
async function _openPolicy() {
if (!_policy || _policyOpening) return;
if (!_policy.lite) { openReader(_policy); return; }
_policyOpening = true;
try {
const full = await getHistoryArticle(_policy.id);
if (full) openReader(full); else showToast('سياسة التحرير ما عادت موجودة', 'error');
} catch {
showToast('ما قدرنا نفتح سياسة التحرير — تأكد من النت وجرّب تاني', 'error');
} finally {
_policyOpening = false;
}
}
function renderSkeletonRows(n = 5) {
return Array.from({ length: n }, () => `
    <div class="article-item article-item--skeleton" aria-hidden="true">
      <span class="article-number article-number--skeleton"></span>
      <span class="article-content">
        <span class="page-skeleton__line page-skeleton__line--sm" style="width:38%;"></span>
        <span class="page-skeleton__line page-skeleton__line--lg" style="width:78%;"></span>
      </span>
    </div>
  `).join('');
}
function renderArticleRow(article, index, total) {
const badge = CATEGORY_META[sectionOf(article)]?.label || article.category || '';
const title = escapeHtml(article.title);
return `
    <button class="article-item" data-id="${article.id}" aria-label="اقرأ: ${title}">
      <span class="article-number" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
      <span class="article-content">
        <span class="article-tags">
          ${badge ? `<span class="article-badge">${escapeHtml(badge)}</span>` : ''}
        </span>
        <span class="article-title">${title}</span>
      </span>
      <span class="article-arrow" aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" class="article-arrow__svg">
          <circle cx="14" cy="14" r="13" stroke="currentColor" stroke-width="1.2" class="article-arrow__ring"/>
          <path d="M15.5 10L11 14L15.5 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="article-arrow__chevron"/>
          <path d="M11 14H18" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" class="article-arrow__line"/>
        </svg>
      </span>
    </button>
    ${index < total - 1 ? '<div class="article-divider" aria-hidden="true"></div>' : ''}
  `;
}
export function renderHistoryArticles() {
return `
    <section class="page history-articles-page">
      <div class="article-search" id="article-search" style="display:none;">
        <div class="search-bar">
          <span class="search-bar__icon" data-icon="search"></span>
          <input
            type="text"
            id="article-search-input"
            class="search-bar__input"
            placeholder="ابحث في المقالات"
            aria-label="ابحث في المقالات"
            enterkeyhint="search"
            autocomplete="off"
          />
        </div>
      </div>
      <div class="article-filters" id="article-filters" style="display:none;"></div>
      <section class="article-list" id="article-list" role="list" aria-label="مقالاتنا">
        ${renderSkeletonRows()}
      </section>

      ${renderSuggestBox({
text: 'عندك مقال نحفظو هنا أو تصحيح؟',
btnText: 'ساهم معانا',
action: 'contact-admin',
btnIcon: 'plus-circle',
})}
    </section>
  `;
}
export async function initHistoryArticles() {
const page = document.querySelector('.history-articles-page');
if (!page) return;
renderIcons(page);
const list = page.querySelector('#article-list');
if (!list) return;
try {
_articles = await getHistoryArticles();
_articles = sortByImportance(_articles);
_policy = _articles.find(isPolicyArticle) || null;
if (_policy) _articles = _articles.filter(a => a !== _policy);
_filterKey = 'all';
_query = '';
_renderSearch();
_renderFilters();
_renderList();
if (_policy) maybeShowPolicyPrompt(() => _openPolicy());
} catch (err) {
console.error('[HistoryArticles] فشل تحميل المقالات:', err);
list.innerHTML = errorState({ subject: 'المقالات' });
renderIcons(list);
bindErrorRetry(list, initHistoryArticles);
}
}
function _renderSearch() {
const wrap = document.getElementById('article-search');
const input = document.getElementById('article-search-input');
if (!wrap || !input) return;
if (!_articles.length) { wrap.style.display = 'none'; return; }
wrap.style.display = '';
input.value = '';
input.oninput = () => {
_query = input.value;
_renderList();
};
}
function _renderFilters() {
const bar = document.getElementById('article-filters');
if (!bar) return;
const usedKeys = new Set(_articles.map(sectionOf));
const cats = Object.keys(CATEGORY_META).filter(key => usedKeys.has(key));
if (cats.length < 2) {
bar.style.display = 'none';
bar.innerHTML = '';
return;
}
bar.style.display = 'flex';
bar.innerHTML = `
    <button class="filter-chip active" data-filter="all">الكل</button>
    ${cats.map(key => `<button class="filter-chip" data-filter="${key}">${CATEGORY_META[key].label}</button>`).join('')}
  `;
bar.querySelectorAll('.filter-chip').forEach(chip => {
chip.addEventListener('click', () => {
bar.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
chip.classList.add('active');
_filterKey = chip.dataset.filter;
_renderList();
});
});
}
function _renderList() {
const list = document.getElementById('article-list');
if (!list) return;
const byCategory = (_filterKey === 'all')
? _articles
: _articles.filter(a => sectionOf(a) === _filterKey);
const pq = prepareQuery(_query);
const searching = Boolean(_query.trim());
const visible = searching
? byCategory.filter(a => matchesKey(searchKeyOf(a), pq))
: byCategory;
if (!visible.length) {
list.innerHTML = searching
? emptyState({
icon: 'search-x',
title: 'ما لقينا مقال بالاسم دا',
desc: 'جرّب كلمة تانية، أو غيّر التصنيف.',
})
: emptyState({
icon: 'scroll-text',
title: 'لسع ما في مقالات',
desc: 'تابعنا هنا أول ما ننشر مقال جديد في التصنيف دا.',
});
renderIcons(list);
return;
}
list.innerHTML = visible.map((a, i) => renderArticleRow(a, i, visible.length)).join('');
renderIcons(list);
list.querySelectorAll('.article-item[data-id]').forEach(btn => {
btn.addEventListener('click', async () => {
const article = visible.find(a => String(a.id) === btn.dataset.id);
if (!article) {
console.warn(`[HistoryArticles] مقال غير موجود: "${btn.dataset.id}"`);
return;
}
if (!article.lite) { openReader(article); return; }
if (btn.dataset.loading) return;
btn.dataset.loading = '1';
try {
const full = await getHistoryArticle(article.id);
if (full) openReader(full); else showToast('المقال دا ما عاد موجود', 'error');
} catch {
showToast('ما قدرنا نفتح المقال — تأكد من النت وجرّب تاني', 'error');
} finally {
delete btn.dataset.loading;
}
});
});
}
