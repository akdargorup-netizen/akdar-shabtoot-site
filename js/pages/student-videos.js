import { sortByImportance } from '../shared/importance.js';
import { getStudyVideos } from '../data/db.js';
import { stageLabel } from '../data/study-data.js';
import { thumb, ytLink } from '../core/youtube.js';
import { emptyState } from '../shared/empty-state.js';
import { escapeHtml } from '../shared/sanitize.js';
import { errorState, bindErrorRetry } from '../shared/error-state.js';
import { renderIcons } from '../shared/icons.js';
import { bindCardTap } from '../shared/card-tap.js';
import { bindYouTubeLinks } from '../shared/yt-player.js';
function renderVideoCard(v) {
const link  = ytLink(v.youtubeId);
const title = escapeHtml(v.title);
return `
    <article class="event-card">
      <a class="event-media" data-yt="${escapeHtml(v.youtubeId)}" data-title="${title}" href="${link}" target="_blank" rel="noopener">
        <div class="event-thumbnail">
          <img src="${thumb(v.youtubeId)}" alt="${title}" loading="lazy" />
          <div class="play-overlay">
            <span data-icon="play"></span>
          </div>
        </div>
      </a>

      <div class="event-content">
        <h3 class="event-title">${title}</h3>
        ${(v.teacher || v.subject) ? `<div class="event-meta">
          ${v.teacher ? `<span class="event-time">${escapeHtml(v.teacher)}</span>` : ''}
          ${v.subject ? `<span class="event-time">${escapeHtml(v.subject)}</span>` : ''}
        </div>` : ''}
        ${v.excerpt ? `<p class="event-excerpt">${escapeHtml(v.excerpt)}</p>` : ''}
        <div class="event-actions">
          <a class="watch-btn" data-yt="${escapeHtml(v.youtubeId)}" data-title="${title}" href="${link}" target="_blank" rel="noopener"><span data-icon="play"></span>شاهد</a>
          <div class="event-actions-icons">
            <button class="icon-btn share-btn" data-action="share-video" data-url="${link}" data-title="${title}">
              <span data-icon="share-2"></span>
            </button>
          </div>
        </div>
      </div>
    </article>
  `;
}
function renderSkeletonCards(n = 3) {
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
function _render(stage) {
return `
    <section class="page events-page student-videos-page" data-stage="${stage}">
      <section class="events-feed" id="study-video-feed">${renderSkeletonCards()}</section>
    </section>
  `;
}
async function _init(stage) {
const page = document.querySelector(`.student-videos-page[data-stage="${stage}"]`);
if (page) await _loadFeed(page, stage);
}
async function _loadFeed(page, stage) {
const feed = page.querySelector('#study-video-feed');
if (!feed) return;
try {
const items = sortByImportance((await getStudyVideos()).filter(v => v.stage === stage));
if (!items.length) {
feed.innerHTML = emptyState({
icon: 'video-off',
title: `لسع ما في حصص ${stageLabel(stage)}`,
desc: 'تابعنا هنا أول ما تنزل حصص جديدة.',
});
renderIcons();
return;
}
feed.innerHTML = items.map(renderVideoCard).join('');
renderIcons();
bindYouTubeLinks(feed);
bindCardTap(feed, '.event-card', '.watch-btn');
feed.querySelectorAll('[data-action="share-video"]').forEach(btn => {
btn.addEventListener('click', () => {
const { url, title } = btn.dataset;
if (navigator.share) {
navigator.share({ title, url }).catch(() => {});
} else {
navigator.clipboard?.writeText(url);
}
});
});
} catch (err) {
console.error('[StudentVideos] فشل تحميل الحصص:', err);
feed.innerHTML = errorState({ subject: 'الحصص' });
renderIcons(feed);
bindErrorRetry(feed, () => _loadFeed(page, stage));
}
}
export const renderStudentVideosIntermediate = () => _render('intermediate');
export const initStudentVideosIntermediate   = () => _init('intermediate');
export const renderStudentVideosSecondary    = () => _render('secondary');
export const initStudentVideosSecondary      = () => _init('secondary');
