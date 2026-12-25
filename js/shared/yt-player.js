import { escapeHtml } from './sanitize.js';
import { setBackInterceptor } from '../core/router.js';
import { thumb } from '../core/youtube.js';
import { ICON, fmt } from './event-video-player.js';
let _close = null;
let _api = null;
function loadApi() {
if (window.YT?.Player) return Promise.resolve();
if (_api) return _api;
_api = new Promise((resolve, reject) => {
const s = document.createElement('script');
const fail = () => { _api = null; s.remove(); reject(new Error('yt-api')); };
const timer = setTimeout(fail, 15000);
window.onYouTubeIframeAPIReady = () => { clearTimeout(timer); resolve(); };
s.onerror = () => { clearTimeout(timer); fail(); };
s.src = 'https://www.youtube.com/iframe_api';
document.head.appendChild(s);
});
return _api;
}
export function openYouTube({ id, title = '' } = {}) {
if (!/^[\w-]{11}$/.test(id || '')) return false;
if (_close) _close();
const opener = document.activeElement;
const root = document.createElement('div');
root.className = 'ytp';
root.setAttribute('role', 'dialog');
root.setAttribute('aria-modal', 'true');
root.setAttribute('aria-label', title || 'فيديو');
root.innerHTML = `
    <div class="ytp__top">
      <button type="button" class="evp__close"><span class="evp__ico">${ICON.close}</span><span>إغلاق</span></button>
      <h3 class="evp__title">${escapeHtml(title)}</h3>
    </div>
    <div class="ytp__screen"><div></div>
    </div>
    <div class="ytp__bar">
      <div class="evp__spin ytp__spin" aria-hidden="true">
        <svg viewBox="0 0 48 48"><circle class="evp__spin-track" cx="24" cy="24" r="20.5"/><circle class="evp__spin-arc" cx="24" cy="24" r="20.5"/></svg>
      </div>
      <p class="ytp__msg" role="status" hidden></p>
      <div class="evp__seekrow" dir="ltr">
        <span class="evp__time ytp__cur">0:00</span>
        <input type="range" class="evp__seek" min="0" max="1000" value="0" disabled aria-label="اسحب لتقديم أو تأخير الفيديو">
        <span class="evp__time ytp__dur">0:00</span>
      </div>
      <button type="button" class="evp__rot ytp__sound" hidden>تشغيل الصوت</button>
      <div class="evp__btns" dir="rtl">
        <button type="button" class="evp__pp" disabled aria-label="تشغيل"><span class="evp__ico">${ICON.play}</span></button>
        <button type="button" class="evp__rot ytp__rotate" aria-pressed="false" aria-label="تدوير الشاشة"><span class="evp__ico">${ICON.rotate}</span><span>تدوير الشاشة</span></button>
      </div>
    </div>`;
document.body.appendChild(root);
const $ = (s) => root.querySelector(s);
const pp = $('.evp__pp'), seek = $('.evp__seek'), msg = $('.ytp__msg');
$('.ytp__screen').style.setProperty('--thumb', `url("${thumb(id)}")`);
root.classList.add('ytp--wait');
let reveal = 0;
const show = () => { clearTimeout(reveal); root.classList.remove('ytp--wait'); };
let player = null, ready = false, dragging = false, tick = 0, loading = false, retry = 0;
const sound = $('.ytp__sound');
const say = (text) => { msg.textContent = text; msg.hidden = !text; $('.ytp__spin').hidden = Boolean(text); };
const setPlaying = (on) => {
pp.innerHTML = `<span class="evp__ico">${on ? ICON.pause : ICON.play}</span>`;
pp.setAttribute('aria-label', on ? 'إيقاف مؤقت' : 'تشغيل');
};
const sync = () => {
if (!ready || dragging) return;
const d = player.getDuration() || 0, t = player.getCurrentTime() || 0;
$('.ytp__cur').textContent = fmt(t);
$('.ytp__dur').textContent = fmt(d);
if (d > 0) seek.value = String(Math.round((t / d) * 1000));
};
const native = Boolean(window.Capacitor?.isNativePlatform?.());
const started = () => [1, 3].includes(player.getPlayerState());
const playMuted = () => {
clearTimeout(retry);
player.mute(); sound.hidden = false; player.playVideo();
retry = setTimeout(() => { if (!started()) { show(); say('اضغط زر التشغيل الأحمر على الفيديو.'); } }, 2000);
};
const start = () => {
clearTimeout(retry);
player.playVideo();
if (native) return;
retry = setTimeout(() => { if (!started()) playMuted(); }, 1500);
};
async function mount() {
if (player || loading) return;
if (navigator.onLine === false) { say('مافي إنترنت. الفيديو يبدأ أول ما يرجع الاتصال.'); return; }
loading = true; say('');
try { await loadApi(); } catch {
loading = false; say('تعذّر تحميل المشغّل. تأكد من الاتصال وافتح الفيديو مرة تانية.'); return;
}
loading = false;
if (!root.isConnected) return;
player = new window.YT.Player($('.ytp__screen > div'), {
videoId: id, host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%',
playerVars: { autoplay: 1, controls: 0, playsinline: 1, rel: 0, hl: 'ar', origin: location.origin },
events: {
onReady: () => {
ready = true; pp.disabled = false; seek.disabled = false;
reveal = setTimeout(show, 6000);
tick = setInterval(sync, 500); sync(); start();
},
onApiChange: () => player.unloadModule?.('captions'),
onAutoplayBlocked: () => { if (!native) playMuted(); },
onStateChange: (e) => { if (e.data === 1) { say(''); show(); player.unloadModule?.('captions'); } setPlaying(e.data === 1); sync(); },
onError: (e) => { show(); say(`تعذّر تشغيل الفيديو هنا (رمز ${e.data}). جرّب مرة تانية.`); },
},
});
}
pp.addEventListener('click', () => {
if (!ready) return;
if (player.getPlayerState() === 1) { clearTimeout(retry); player.pauseVideo(); } else start();
});
sound.addEventListener('click', () => {
if (!ready) return;
player.unMute(); sound.hidden = true; start();
});
seek.addEventListener('input', () => {
if (!ready) return;
dragging = true;
const t = (Number(seek.value) / 1000) * player.getDuration();
$('.ytp__cur').textContent = fmt(t);
player.seekTo(t, false);
});
seek.addEventListener('change', () => {
if (!ready) return;
player.seekTo((Number(seek.value) / 1000) * player.getDuration(), true);
dragging = false;
});
$('.ytp__rotate').addEventListener('click', (e) => {
e.currentTarget.setAttribute('aria-pressed', String(root.classList.toggle('ytp--land')));
});
const onHidden = () => { if (document.hidden && ready) { clearTimeout(retry); player.pauseVideo(); } };
const onKey = (e) => { if (e.key === 'Escape') close(); };
function close() {
clearInterval(tick); clearTimeout(retry); clearTimeout(reveal);
ready = false;
try { player?.destroy(); } catch {   }
root.remove();
window.removeEventListener('online', mount);
document.removeEventListener('visibilitychange', onHidden);
document.removeEventListener('keydown', onKey);
setBackInterceptor(null);
_close = null;
opener?.focus?.({ preventScroll: true });
}
_close = close;
window.addEventListener('online', mount);
document.addEventListener('visibilitychange', onHidden);
document.addEventListener('keydown', onKey);
setBackInterceptor(() => { if (!root.isConnected) return false; close(); return true; });
$('.evp__close').addEventListener('click', close);
root.tabIndex = -1;
root.focus({ preventScroll: true });
mount();
return true;
}
export function bindYouTubeLinks(root) {
if (navigator.onLine !== false && root.querySelector('a[data-yt]')) loadApi().catch(() => {});
root.querySelectorAll('a[data-yt]').forEach(a => a.addEventListener('click', (e) => {
if (openYouTube({ id: a.dataset.yt, title: a.dataset.title })) e.preventDefault();
}));
}
