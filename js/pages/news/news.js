import { getNews, getBreakingNews } from '../../data/db.js';
import { openReader }               from '../reader.js';
import { errorState, bindErrorRetry } from '../../shared/error-state.js';
import { emptyState } from '../../shared/empty-state.js';
import { escapeHtml } from '../../shared/sanitize.js';
import { stripMarkup } from '../../shared/article-markup.js';
import { thumbImgAttrs } from '../../shared/image-thumb.js';
import { getNewIds, markSeen } from '../../shared/content-freshness.js';
import { renderIcons } from '../../shared/icons.js';
let _allItems   = [];
let _newIds     = new Set();
export function renderNews() {
return `
    <section class="page news-page">

      <!-- Breaking News -->
      <section class="breaking-news" id="breaking-news-section">
        <div class="breaking-card breaking-card--skeleton">
        <div class="breaking-label">خبر عاجل</div>
          <div class="skeleton-line skeleton-line--lg"></div>
          <div class="skeleton-line"></div>
        </div>
      </section>

      <!-- News Feed — بدون فلاتر في الأعلى -->
      <section class="news-feed" id="news-feed">
        ${_renderSkeletonCards(3)}
      </section>

    </section>
  `;
}
export async function initNews() {
_bindFeedRefresh();
await Promise.all([_loadBreaking(), _loadFeed()]);
}
let _onRefreshed = null;
function _bindFeedRefresh() {
if (_onRefreshed) window.removeEventListener('akdar:data-refreshed', _onRefreshed);
const page = document.querySelector('.news-page');
_onRefreshed = (e) => {
if (!page?.isConnected) { window.removeEventListener('akdar:data-refreshed', _onRefreshed); _onRefreshed = null; return; }
if (e.detail?.collection !== 'news') return;
_loadFeed();
_refreshBreaking();
};
window.addEventListener('akdar:data-refreshed', _onRefreshed);
}
async function _loadBreaking() {
const section = document.getElementById('breaking-news-section');
if (!section) return;
await _renderBreaking(section);
}
async function _renderBreaking(section) {
try {
const item = await getBreakingNews();
section.innerHTML = item ? _renderBreakingCard(item) : '';
section.querySelector('[data-news-id]')
?.addEventListener('click', e => _openItem(e.currentTarget.dataset.newsId));
renderIcons();
} catch {
section.innerHTML = '';
}
}
async function _refreshBreaking() {
const section = document.getElementById('breaking-news-section');
if (!section) return;
await _renderBreaking(section);
}
async function _loadFeed() {
try {
_allItems = await getNews({ limit: 50 });
const fromSnapshot = _allItems.some(i => i.fromSnapshot);
_newIds = fromSnapshot ? new Set() : getNewIds('news', _allItems);
if (!fromSnapshot) markSeen('news', _allItems);
_renderPage();
} catch {
const feed = document.getElementById('news-feed');
if (feed) {
feed.innerHTML = errorState({ subject: 'الأخبار' });
renderIcons(feed);
bindErrorRetry(feed, _loadFeed);
}
}
}
function _renderPage() {
const feed = document.getElementById('news-feed');
if (!feed) return;
if (!_allItems.length) {
feed.innerHTML = emptyState({ icon: 'inbox', title: 'لسع ما في أخبار' });
renderIcons();
return;
}
feed.innerHTML = _allItems.map(_renderNewsCard).join('');
feed.querySelectorAll('[data-news-id]').forEach(el => {
el.addEventListener('click', () => _openItem(el.dataset.newsId));
});
renderIcons();
}
async function _openItem(id) {
const { getNewsItem } = await import('../../data/db.js');
const item = await getNewsItem(id);
if (item) openReader(item);
}
function _renderBreakingCard(item) {
return `
    <div class="breaking-card" data-news-id="${item.id}" style="cursor:pointer">
      <div class="breaking-label animate-breathe">خبر عاجل</div>
      <h2 class="breaking-title">${escapeHtml(item.title)}</h2>
      <p class="breaking-text">${escapeHtml(stripMarkup(item.body?.[0] || ''))}</p>
      <div class="breaking-meta">
        <span class="meta-item">${escapeHtml(item.date)}</span>
        <span class="meta-item">${escapeHtml(item.source)}</span>
      </div>
      <button class="primary-btn" data-news-id="${item.id}">قراءة المزيد</button>
    </div>
  `;
}
function _renderNewsCard(item) {
const categoryClass = item.categoryKey ? `news-card--${item.categoryKey}` : '';
const title = escapeHtml(item.title);
const isNew = _newIds.has(String(item.id));
const categoryChip = `<span class="news-category">${escapeHtml(item.category)}</span>`;
return `
    <article class="news-card ${categoryClass}" data-news-id="${item.id}" style="cursor:pointer">
      ${isNew ? '<span class="content-new-badge">جديد</span>' : ''}
      ${item.image ? `
        <div class="news-image">
          <img ${thumbImgAttrs(item.image)} alt="${title}" loading="lazy" />
          <span class="news-category news-category--overlay">${escapeHtml(item.category)}</span>
        </div>
      ` : ''}
      <div class="news-content">
        <div class="news-meta">
          
          ${item.image ? '' : categoryChip}
          <span class="news-time">${escapeHtml(item.date)}</span>
          ${item.source ? `<span class="news-source">${escapeHtml(item.source)}</span>` : ''}
        </div>
        <h3 class="news-title">${title}</h3>
        <p class="news-excerpt">${escapeHtml(stripMarkup(item.body?.[0] || ''))}</p>
        <button class="read-more" data-news-id="${item.id}">قراءة المزيد</button>
      </div>
    </article>
  `;
}
function _renderSkeletonCards(count) {
return Array.from({ length: count }, () => `
    <article class="news-card news-card--skeleton">
      <div class="news-image skeleton-block"></div>
      <div class="news-content">
        <div class="skeleton-line skeleton-line--sm"></div>
        <div class="skeleton-line skeleton-line--lg"></div>
        <div class="skeleton-line"></div>
      </div>
    </article>
  `).join('');
}
