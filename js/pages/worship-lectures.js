import { sortByImportance } from '../shared/importance.js';
import { getWorshipLectures } from '../data/db.js';
import { thumb, ytLink } from '../core/youtube.js';
import { emptyState } from '../shared/empty-state.js';
import { escapeHtml } from '../shared/sanitize.js';
import { errorState, bindErrorRetry } from '../shared/error-state.js';
import { renderIcons } from '../shared/icons.js';
import { bindCardTap } from '../shared/card-tap.js';
import { bindYouTubeLinks } from '../shared/yt-player.js';
function renderCard(l) {
const link  = ytLink(l.youtubeId);
const title = escapeHtml(l.title);
return `
    <article class="event-card">
      <a class="event-media" data-yt="${escapeHtml(l.youtubeId)}" data-title="${title}" href="${link}" target="_blank" rel="noopener">
        <div class="event-thumbnail">
          <img src="${thumb(l.youtubeId)}" alt="${title}" loading="lazy" />
          <div class="play-overlay">
            <span data-icon="play"></span>
          </div>
        </div>
      </a>

      <div class="event-content">
        <h3 class="event-title">${title}</h3>
        ${l.speaker ? `<div class="event-meta"><span class="event-time">${escapeHtml(l.speaker)}</span></div>` : ''}
        ${l.excerpt ? `<p class="event-excerpt">${escapeHtml(l.excerpt)}</p>` : ''}
        <div class="event-actions">
          <a class="watch-btn" data-yt="${escapeHtml(l.youtubeId)}" data-title="${title}" href="${link}" target="_blank" rel="noopener"><span data-icon="play"></span>شاهد</a>
          <div class="event-actions-icons">
            <button class="icon-btn share-btn" data-action="share-lecture" data-url="${link}" data-title="${title}">
              <span data-icon="share-2"></span>
            </button>
          </div>
        </div>
      </div>
    </article>
  `;
}
function renderSkeleton(n = 3) {
return Array.from({ length: n }, () => `
    <article class="event-card event-card--skeleton" aria-hidden="true">
      <div class="page-skeleton__thumb"></div>
      <div class="page-skeleton__line page-skeleton__line--lg"></div>
      <div class="page-skeleton__line"></div>
      <div class="page-skeleton__actions">
        <div class="page-skeleton__pill"></div>
        <div class="page-skeleton__pill page-skeleton__pill--icon"></div>
      </div>
    </article>
  `).join('');
}
export function renderWorshipLectures() {
return `
    <section class="page events-page worship-lectures-page">
      <section class="events-feed" id="worship-lectures-feed">${renderSkeleton()}</section>
    </section>
  `;
}
export async function initWorshipLectures() {
const page = document.querySelector('.worship-lectures-page');
if (page) await _loadFeed(page);
}
async function _loadFeed(page) {
const feed = page.querySelector('#worship-lectures-feed');
if (!feed) return;
try {
const items = sortByImportance(await getWorshipLectures());
if (!items.length) {
feed.innerHTML = emptyState({
icon: 'headphones',
title: 'لسع ما في محاضرات منشورة',
desc: 'تابعنا هنا أول ما ننشر محاضرة جديدة.',
});
renderIcons();
return;
}
feed.innerHTML = items.map(renderCard).join('');
renderIcons();
bindYouTubeLinks(feed);
bindCardTap(feed, '.event-card', '.watch-btn');
feed.querySelectorAll('[data-action="share-lecture"]').forEach(btn => {
btn.addEventListener('click', () => {
const { url, title } = btn.dataset;
if (navigator.share) navigator.share({ title, url }).catch(() => {});
else navigator.clipboard?.writeText(url);
});
});
} catch (err) {
console.error('[WorshipLectures] فشل تحميل المحاضرات:', err);
feed.innerHTML = errorState({ subject: 'المحاضرات' });
renderIcons(feed);
bindErrorRetry(feed, () => _loadFeed(page));
}
}
