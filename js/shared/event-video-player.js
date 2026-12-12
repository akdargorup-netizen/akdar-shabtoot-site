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
rotate: svg('<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="9" width="12" height="12" rx="2.5"/><path d="M13 3a8 8 0 0 1 8 8M13 3l3-1.5M13 3l2.5 2.5"/></g>'),
close:  svg('<path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z"/>'),
};
function fmt(t) {
if (!Number.isFinite(t) || t < 0) t = 0;
const m = Math.floor(t / 60), s = Math.floor(t % 60);
return `${m}:${String(s).padStart(2, '0')}`;
}
export function openEventVideo({ videoUrl, posterUrl = '', title = '' } = {}) {
if (!isSafeVideoUrl(videoUrl)) {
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
    <div class="evp__top evp__ctl">
      <button type="button" class="evp__close" aria-label="إغلاق">
        <span class="evp__ico">${ICON.close}</span><span>إغلاق</span>
      </button>
      <h3 class="evp__title">${escapeHtml(title)}</h3>
    </div>
    <div class="evp__stage">
      <video class="evp__video" playsinline preload="metadata"
             ${poster ? `poster="${escapeHtml(poster)}"` : ''}
             src="${escapeHtml(videoUrl.trim())}"></video>
      <div class="evp__spin" aria-hidden="true" hidden></div>
      <div class="evp__msg" role="status" hidden>ما قدرنا نشغّل الفيديو</div>
    </div>
    <div class="evp__bar evp__ctl">
      <div class="evp__seekrow" dir="ltr">
        <span class="evp__time evp__cur">0:00</span>
        <input type="range" class="evp__seek" min="0" max="1000" step="1" value="0" aria-label="اسحب لتقديم أو تأخير الفيديو">
        <span class="evp__time evp__dur">0:00</span>
      </div>
      <div class="evp__btns" dir="rtl">
        <button type="button" class="evp__pp" aria-label="تشغيل"><span class="evp__ico">${ICON.play}</span></button>
        <button type="button" class="evp__rot"><span class="evp__ico">${ICON.rotate}</span><span>تدوير الشاشة</span></button>
      </div>
    </div>
  `;
document.body.appendChild(root);
const $ = (s) => root.querySelector(s);
const video = $('.evp__video');
const msg = $('.evp__msg');
const pp = $('.evp__pp');
const spin = $('.evp__spin');
const seek = $('.evp__seek');
const cur = $('.evp__cur');
const dur = $('.evp__dur');
let hideTimer = 0;
const armHide = () => {
clearTimeout(hideTimer);
hideTimer = setTimeout(() => {
if (!video.paused && !video.error && !dragging) root.classList.add('evp--clean');
}, 3000);
};
const showControls = () => { root.classList.remove('evp--clean'); armHide(); };
let spinTimer = 0, retryTimer = 0;
const stopSpin = () => { clearTimeout(spinTimer); clearTimeout(retryTimer); spin.hidden = true; };
const startSpin = () => { clearTimeout(spinTimer); spinTimer = setTimeout(() => { spin.hidden = false; }, 600); };
let dragging = false;
const setPlayUi = (playing) => {
root.classList.toggle('evp--playing', playing);
const label = playing ? 'إيقاف مؤقت' : 'تشغيل';
pp.innerHTML = `<span class="evp__ico">${playing ? ICON.pause : ICON.play}</span>`;
pp.setAttribute('aria-label', label);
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
pp.addEventListener('click', () => { toggle(); showControls(); });
$('.evp__stage').addEventListener('click', (e) => {
if (root.classList.contains('evp--clean')) showControls();
else { clearTimeout(hideTimer); root.classList.add('evp--clean'); }
});
video.addEventListener('play', () => { setPlayUi(true); armHide(); });
const onStopped = () => {
if (recovering || video.error) return;
stopSpin(); setPlayUi(false); showControls();
};
video.addEventListener('pause', onStopped);
video.addEventListener('ended', onStopped);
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
const endDrag = () => { dragging = false; armHide(); };
seek.addEventListener('pointerdown', () => { dragging = true; showControls(); });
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
recovering = false;
clearTimeout(retryTimer);
if (navigator.onLine === false || video.error?.code === 2) {
startSpin();
retryTimer = setTimeout(recover, 5000);
} else {
stopSpin(); setPlayUi(false); showControls();
msg.hidden = false;
}
});
video.addEventListener('waiting', startSpin);
const onReady = () => { stopSpin(); msg.hidden = true; };
video.addEventListener('playing', onReady);
video.addEventListener('canplay', onReady);
const onOnline = () => {
if (video.error || (wantPlay && !video.ended && video.readyState < 3)) { startSpin(); recover(); }
else if (wantPlay && video.paused && !video.ended) tryPlay();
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
$('.evp__rot').addEventListener('click', () => { if (landscape) goPortrait(); else goLandscape(); showControls(); });
const onFs = () => { if (landscape && !document.fullscreenElement && !cssLandscape) goPortrait(); };
document.addEventListener('fullscreenchange', onFs);
const onKey = (e) => { if (e.key === 'Escape') close(); };
function close() {
if (!root.isConnected) return;
try { video.pause(); video.removeAttribute('src'); video.load(); } catch {   }
if (landscape) goPortrait();
root.remove();
clearTimeout(hideTimer); stopSpin();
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
startSpin();
tryPlay();
}
export function closeEventVideo() { if (_close) _close(); }
