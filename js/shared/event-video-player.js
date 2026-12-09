import { escapeHtml } from './sanitize.js';
import { renderIcons } from './icons.js';
import { setBackInterceptor } from '../core/router.js';
let _close = null;
export function isSafeVideoUrl(u) {
return typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(u.trim());
}
export function openEventVideo({ videoUrl, posterUrl = '', title = '', youtubeLink = '' } = {}) {
if (!isSafeVideoUrl(videoUrl)) {
if (youtubeLink) window.open(youtubeLink, '_blank', 'noopener');
return;
}
closeEventVideo();
const poster = isSafeVideoUrl(posterUrl) ? posterUrl.trim() : '';
const backdrop = document.createElement('div');
backdrop.className = 'overlay-backdrop overlay-backdrop--center event-video-backdrop';
backdrop.innerHTML = `
    <div class="event-video" role="dialog" aria-modal="true" aria-label="${escapeHtml(title || 'فيديو')}">
      <h3 class="event-video__title">${escapeHtml(title)}</h3>
      <div class="event-video__stage">
        <video class="event-video__el" controls playsinline preload="metadata"
               ${poster ? `poster="${escapeHtml(poster)}"` : ''}
               src="${escapeHtml(videoUrl.trim())}"></video>
        <div class="event-video__msg" hidden></div>
      </div>
      <div class="event-video__actions">
        ${youtubeLink ? `<a class="btn btn--ghost btn--full event-video__yt" href="${escapeHtml(youtubeLink)}" target="_blank" rel="noopener">فتح في يوتيوب</a>` : ''}
        <button type="button" class="btn btn--primary btn--full event-video__close">إغلاق</button>
      </div>
    </div>
  `;
document.body.appendChild(backdrop);
renderIcons(backdrop);
const video = backdrop.querySelector('video');
const msg = backdrop.querySelector('.event-video__msg');
const showMsg = (t) => { msg.textContent = t; msg.hidden = false; };
video.addEventListener('error', () => {
showMsg(navigator.onLine === false
? 'ما في نت هسّه. افتح النت وحاول تاني.'
: 'ما قدرنا نشغّل الفيديو. حاول تاني بعد شوية.' + (youtubeLink ? ' أو افتحه في يوتيوب.' : ''));
});
video.addEventListener('playing', () => { msg.hidden = true; });
video.addEventListener('waiting', () => { if (navigator.onLine === false) showMsg('النت انقطع. الفيديو بيكمّل لمّا يرجع.'); });
const onKey = (e) => { if (e.key === 'Escape') close(); };
function close() {
if (!backdrop.isConnected) return;
try { video.pause(); video.removeAttribute('src'); video.load(); } catch {   }
backdrop.remove();
document.removeEventListener('keydown', onKey);
setBackInterceptor(null);
_close = null;
}
_close = close;
document.addEventListener('keydown', onKey);
setBackInterceptor(() => {
if (backdrop.isConnected) { close(); return true; }
setBackInterceptor(null);
return false;
});
backdrop.querySelector('.event-video__close').addEventListener('click', close);
backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
}
export function closeEventVideo() { if (_close) _close(); }
