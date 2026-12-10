import { escapeHtml } from './sanitize.js';
import { setBackInterceptor } from '../core/router.js';
let _close = null;
export function isSafeVideoUrl(u) {
return typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(u.trim());
}
const svg = (d) => `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" fill="currentColor">${d}</svg>`;
const ICON = {
play:   svg('<path d="M8 5v14l11-7z"/>'),
pause:  svg('<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>'),
rotate: svg('<path d="M16.5 3.5 21 8l-4.5 4.5-1.4-1.4L17.2 9H10a4 4 0 0 0-4 4v1H4v-1a6 6 0 0 1 6-6h7.2l-2.1-2.1zM7.5 20.5 3 16l4.5-4.5 1.4 1.4L6.8 15H14a4 4 0 0 0 4-4v-1h2v1a6 6 0 0 1-6 6H6.8l2.1 2.1z"/>'),
close:  svg('<path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z"/>'),
};
function fmt(t) {
if (!Number.isFinite(t) || t < 0) t = 0;
const m = Math.floor(t / 60), s = Math.floor(t % 60);
return `${m}:${String(s).padStart(2, '0')}`;
}
export function openEventVideo({ videoUrl, posterUrl = '', title = '', youtubeLink = '' } = {}) {
if (!isSafeVideoUrl(videoUrl)) {
if (youtubeLink) window.open(youtubeLink, '_blank', 'noopener');
return;
}
closeEventVideo();
const poster = isSafeVideoUrl(posterUrl) ? posterUrl.trim() : '';
const root = document.createElement('div');
root.className = 'evp';
root.setAttribute('role', 'dialog');
root.setAttribute('aria-modal', 'true');
root.setAttribute('aria-label', title || 'فيديو');
root.innerHTML = `
    <div class="evp__top">
      <button type="button" class="evp__close" aria-label="إغلاق">
        <span class="evp__ico">${ICON.close}</span><span>إغلاق</span>
      </button>
      <h3 class="evp__title">${escapeHtml(title)}</h3>
    </div>
    <div class="evp__stage">
      <video class="evp__video" playsinline preload="metadata"
             ${poster ? `poster="${escapeHtml(poster)}"` : ''}
             src="${escapeHtml(videoUrl.trim())}"></video>
      <button type="button" class="evp__center" aria-label="تشغيل"><span class="evp__ico">${ICON.play}</span></button>
      <div class="evp__msg" hidden></div>
    </div>
    <div class="evp__bar" dir="ltr">
      <div class="evp__seekrow">
        <span class="evp__time evp__cur">0:00</span>
        <input type="range" class="evp__seek" min="0" max="1000" step="1" value="0" aria-label="مكان الفيديو">
        <span class="evp__time evp__dur">0:00</span>
      </div>
      <div class="evp__btns">
        <button type="button" class="evp__btn evp__btn--main evp__pp" aria-label="تشغيل">
          <span class="evp__ico">${ICON.play}</span>
        </button>
      </div>
      <div class="evp__extra" dir="rtl">
        <button type="button" class="evp__pill evp__rot">
          <span class="evp__ico evp__ico--sm">${ICON.rotate}</span><span>تدوير الشاشة</span>
        </button>
        ${youtubeLink ? `<a class="evp__pill evp__yt" href="${escapeHtml(youtubeLink)}" target="_blank" rel="noopener">فتح في يوتيوب</a>` : ''}
      </div>
    </div>
  `;
document.body.appendChild(root);
const $ = (s) => root.querySelector(s);
const video = $('.evp__video');
const msg = $('.evp__msg');
const center = $('.evp__center');
const pp = $('.evp__pp');
const seek = $('.evp__seek');
const cur = $('.evp__cur');
const dur = $('.evp__dur');
const showMsg = (t) => { msg.textContent = t; msg.hidden = false; };
const setPlayUi = (playing) => {
root.classList.toggle('evp--playing', playing);
const label = playing ? 'إيقاف مؤقت' : 'تشغيل';
pp.innerHTML = `<span class="evp__ico">${playing ? ICON.pause : ICON.play}</span>`;
pp.setAttribute('aria-label', label);
center.setAttribute('aria-label', label);
};
let wantPlay = true;
let lastTime = 0;
let recovering = false;
const srcUrl = videoUrl.trim();
const tryPlay = () => { const p = video.play(); if (p && p.catch) p.catch(() => {}); };
function recover() {
if (recovering || !root.isConnected) return;
recovering = true;
const t = lastTime;
msg.hidden = true;
const onMeta = () => {
video.removeEventListener('loadedmetadata', onMeta);
recovering = false;
try { if (t > 0) video.currentTime = t; } catch {   }
if (wantPlay) tryPlay();
};
video.addEventListener('loadedmetadata', onMeta);
video.src = srcUrl;
video.load();
setTimeout(() => { recovering = false; }, 15000);
}
const toggle = () => {
if (video.error) { wantPlay = true; recover(); return; }
if (video.paused || video.ended) { wantPlay = true; tryPlay(); }
else { wantPlay = false; video.pause(); }
};
pp.addEventListener('click', toggle);
center.addEventListener('click', toggle);
video.addEventListener('click', toggle);
video.addEventListener('play', () => { msg.hidden = true; setPlayUi(true); });
video.addEventListener('pause', () => setPlayUi(false));
video.addEventListener('ended', () => setPlayUi(false));
let dragging = false;
const syncTime = () => {
const d = video.duration;
if (!video.error && video.readyState >= 1 && video.currentTime > 0) lastTime = video.currentTime;
cur.textContent = fmt(video.currentTime);
dur.textContent = Number.isFinite(d) ? fmt(d) : '0:00';
if (!dragging && Number.isFinite(d) && d > 0) seek.value = String(Math.round((video.currentTime / d) * 1000));
};
video.addEventListener('timeupdate', syncTime);
video.addEventListener('loadedmetadata', syncTime);
video.addEventListener('durationchange', syncTime);
const endDrag = () => { dragging = false; };
seek.addEventListener('pointerdown', () => { dragging = true; });
seek.addEventListener('pointerup', endDrag);
seek.addEventListener('pointercancel', endDrag);
seek.addEventListener('change', endDrag);
seek.addEventListener('input', () => {
const d = video.duration;
if (!Number.isFinite(d) || d <= 0) return;
video.currentTime = (Number(seek.value) / 1000) * d;
cur.textContent = fmt(video.currentTime);
});
video.addEventListener('error', () => {
showMsg(navigator.onLine === false
? 'ما في نت هسّه. افتح النت وحاول تاني.'
: 'ما قدرنا نشغّل الفيديو. حاول تاني بعد شوية.' + (youtubeLink ? ' أو افتحه في يوتيوب.' : ''));
});
video.addEventListener('playing', () => { msg.hidden = true; });
video.addEventListener('waiting', () => { if (navigator.onLine === false) showMsg('النت انقطع. الفيديو بيكمّل لمّا يرجع.'); });
const onOnline = () => {
if (video.error) recover();
else if (wantPlay && video.paused && !video.ended) { msg.hidden = true; tryPlay(); }
else msg.hidden = true;
};
window.addEventListener('online', onOnline);
let landscape = false;
let cssLandscape = false;
const orient = () => (typeof screen !== 'undefined' && screen.orientation) || null;
const setCssLandscape = (on) => { cssLandscape = on; root.classList.toggle('evp--land', on); };
const isLand = () => {
const o = orient();
if (o && typeof o.type === 'string') return o.type.startsWith('landscape');
return window.innerWidth > window.innerHeight;
};
async function goLandscape() {
landscape = true;
try {
if (!document.fullscreenElement && root.requestFullscreen) await root.requestFullscreen();
} catch {   }
try {
if (!(orient() && orient().lock)) throw new Error('no-lock');
await orient().lock('landscape');
await new Promise((r) => setTimeout(r, 700));
if (!isLand()) throw new Error('not-rotated');
} catch {
if (landscape) {
setCssLandscape(true);
try { if (document.fullscreenElement && document.exitFullscreen) await document.exitFullscreen(); } catch {   }
}
}
}
function goPortrait() {
landscape = false;
setCssLandscape(false);
try {
const o = orient();
if (o && o.unlock) {
o.unlock();
if (isLand() && o.lock) o.lock('portrait').then(() => setTimeout(() => { try { o.unlock(); } catch {   } }, 400)).catch(() => {});
}
} catch {   }
try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch {   }
}
$('.evp__rot').addEventListener('click', () => { if (landscape) goPortrait(); else goLandscape(); });
const onFs = () => { if (landscape && !document.fullscreenElement && !cssLandscape) goPortrait(); };
document.addEventListener('fullscreenchange', onFs);
const onKey = (e) => { if (e.key === 'Escape') close(); };
function close() {
if (!root.isConnected) return;
try { video.pause(); video.removeAttribute('src'); video.load(); } catch {   }
if (landscape) goPortrait();
root.remove();
document.removeEventListener('keydown', onKey);
document.removeEventListener('fullscreenchange', onFs);
window.removeEventListener('online', onOnline);
setBackInterceptor(null);
_close = null;
}
_close = close;
document.addEventListener('keydown', onKey);
setBackInterceptor(() => {
if (root.isConnected) { close(); return true; }
setBackInterceptor(null);
return false;
});
$('.evp__close').addEventListener('click', close);
setPlayUi(false);
tryPlay();
}
export function closeEventVideo() { if (_close) _close(); }
