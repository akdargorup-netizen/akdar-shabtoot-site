const BANNER_ID = 'play-update-banner';
const DISMISS_KEY = 'akdar_play_update_dismissed_v1';
const REMIND_AFTER_MS = 3 * 24 * 60 * 60 * 1000;
const MAX_DISMISSALS = 3;
const RECHECK_MS = 30 * 60 * 1000;
const AVAILABLE = 2;
const DOWNLOADING = 2, DOWNLOADED = 11, FAILED = 5, CANCELED = 6;
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {   } };
let _plugin;
const plugin = () => {
if (_plugin) return _plugin;
try {
const cap = window.Capacitor;
_plugin = (cap?.registerPlugin ? cap.registerPlugin('AppUpdate') : null) || cap?.Plugins?.AppUpdate || null;
} catch { _plugin = null; }
return _plugin;
};
export function isPlayBuild() {
try { return Boolean(window.Capacitor?.isNativePlatform?.()) && /AkdarPlay/.test(navigator.userAgent); } catch { return false; }
}
function readDismiss() {
try {
const d = JSON.parse(lsGet(DISMISS_KEY) || 'null');
return d && Number.isFinite(d.code) ? { code: d.code, at: Number(d.at) || 0, n: Number(d.n) || 1 } : null;
} catch { return null; }
}
export function shouldShowFor(code, dismissed, now = Date.now()) {
if (!dismissed || dismissed.code !== code) return true;
if (dismissed.n >= MAX_DISMISSALS) return false;
return now - dismissed.at >= REMIND_AFTER_MS;
}
let lastCheck = 0;
let busy = false;
let launchHandled = false;
let listenerAdded = false;
async function getInfo() {
const p = plugin();
if (!p) return null;
try { return await p.getAppUpdateInfo(); } catch { return null; }
}
function removeBanner() {
const b = document.getElementById(BANNER_ID);
if (!b) return;
b.classList.remove('update-banner--visible');
setTimeout(() => b.remove(), 350);
}
const ICON_DOWNLOAD = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0l-4-4m4 4l4-4M5 21h14"/></svg>`;
const ICON_CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
const toAr = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
function setProgress(b, progress) {
const bar = b.querySelector('.update-banner__progress');
if (!bar) return;
if (progress === undefined) { bar.hidden = true; return; }
bar.hidden = false;
const unknown = progress === null;
bar.classList.toggle('update-banner__progress--indeterminate', unknown);
if (unknown) {
bar.removeAttribute('aria-valuenow');
bar.style.removeProperty('--p');
bar.querySelector('.update-banner__pct').textContent = '';
} else {
const v = Math.max(0, Math.min(100, Math.round(progress)));
bar.setAttribute('aria-valuenow', String(v));
bar.style.setProperty('--p', v + '%');
bar.querySelector('.update-banner__pct').textContent = toAr(v) + '٪';
}
}
function ensureBanner() {
let b = document.getElementById(BANNER_ID);
if (b) return b;
b = document.createElement('div');
b.id = BANNER_ID;
b.className = 'update-banner';
b.setAttribute('role', 'status');
b.setAttribute('aria-live', 'polite');
b.innerHTML = `
    <div class="update-banner__icon">${ICON_DOWNLOAD}</div>
    <div class="update-banner__text">
      <strong class="update-banner__title"></strong>
      <span class="update-banner__sub"></span>
    </div>
    <button type="button" class="update-banner__close" aria-label="لاحقًا">
      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
    </button>
    <div class="update-banner__progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" hidden>
      <div class="update-banner__track"><div class="update-banner__fill"></div></div>
      <span class="update-banner__pct"></span>
    </div>
    <button type="button" class="update-banner__btn"><span class="update-banner__spinner" aria-hidden="true"></span><span class="update-banner__btn-label"></span></button>
  `;
document.body.appendChild(b);
requestAnimationFrame(() => b.classList.add('update-banner--visible'));
return b;
}
function setBanner(b, { title, sub, label, loading = false, disabled = false, progress, done = false, onClick, onClose }) {
b.querySelector('.update-banner__title').textContent = title;
b.querySelector('.update-banner__sub').textContent = sub;
b.querySelector('.update-banner__btn-label').textContent = label;
b.classList.toggle('update-banner--loading', loading);
b.classList.toggle('update-banner--done', done);
b.querySelector('.update-banner__icon').innerHTML = done ? ICON_CHECK : ICON_DOWNLOAD;
setProgress(b, progress);
const btn = b.querySelector('.update-banner__btn');
const close = b.querySelector('.update-banner__close');
btn.disabled = disabled;
const btn2 = btn.cloneNode(true); btn.replaceWith(btn2);
const close2 = close.cloneNode(true); close.replaceWith(close2);
btn2.addEventListener('click', () => onClick && onClick());
close2.addEventListener('click', () => onClose && onClose());
}
async function finishInstall() {
const p = plugin();
try { await p?.completeFlexibleUpdate?.(); } catch {   }
}
function showReady() {
const b = ensureBanner();
setBanner(b, {
title: 'اكتمل تنزيل الإصدار الجديد',
sub: 'أعد تشغيل التطبيق لإكمال التثبيت. وإن أجّلته يُثبَّت تلقائيًا عند فتحه المرة القادمة.',
label: 'أعد التشغيل الآن',
progress: 100,
done: true,
onClick: finishInstall,
onClose: removeBanner,
});
}
function showOffer(code) {
const b = ensureBanner();
setBanner(b, {
title: 'يتوفر إصدار جديد',
sub: 'ينزّل في الخلفية وأنت تكمل استخدام التطبيق.',
label: 'حدّث الآن',
onClick: () => startDownload(code),
onClose: () => {
const prev = readDismiss();
lsSet(DISMISS_KEY, JSON.stringify({ code, at: Date.now(), n: prev && prev.code === code ? prev.n + 1 : 1 }));
removeBanner();
},
});
}
function showDownloading(code, pct) {
const b = ensureBanner();
setBanner(b, {
title: 'جارٍ تنزيل الإصدار الجديد',
sub: 'يمكنك متابعة استخدام التطبيق',
progress: pct,
label: 'جارٍ التنزيل…',
loading: true,
disabled: true,
onClose: removeBanner,
});
}
async function startDownload(code) {
const p = plugin();
if (!p || busy) return;
busy = true;
showDownloading(code, null);
try {
if (!listenerAdded && p.addListener) {
listenerAdded = true;
p.addListener('onFlexibleUpdateStateChange', (s) => {
const st = Number(s?.installStatus);
if (st === DOWNLOADING) {
const total = Number(s.totalBytesToDownload) || 0;
showDownloading(code, total ? Math.min(99, Math.round((Number(s.bytesDownloaded) / total) * 100)) : null);
} else if (st === DOWNLOADED) { busy = false; showReady(); }
else if (st === FAILED || st === CANCELED) { busy = false; showOffer(code); }
});
}
await p.startFlexibleUpdate();
} catch {
busy = false;
showOffer(code);
}
}
export async function checkPlayUpdate({ force = false } = {}) {
try {
if (!isPlayBuild() || busy) return;
if (!force && Date.now() - lastCheck < RECHECK_MS) return;
lastCheck = Date.now();
const info = await getInfo();
if (!info) return;
if (Number(info.installStatus) === DOWNLOADED) {
if (!launchHandled) { launchHandled = true; await finishInstall(); return; }
showReady();
return;
}
launchHandled = true;
if (Number(info.updateAvailability) !== AVAILABLE || info.flexibleUpdateAllowed === false) return;
const code = Number(info.availableVersionCode);
if (!Number.isFinite(code)) return;
if (!shouldShowFor(code, readDismiss())) return;
showOffer(code);
} catch {   }
}
export async function manualCheck() {
try {
if (!isPlayBuild() || !plugin()) return 'unsupported';
const info = await getInfo();
if (!info) return 'unsupported';
if (Number(info.installStatus) === DOWNLOADED) { showReady(); return 'available'; }
if (Number(info.updateAvailability) === AVAILABLE && info.flexibleUpdateAllowed !== false) {
showOffer(Number(info.availableVersionCode));
return 'available';
}
return 'latest';
} catch { return 'unsupported'; }
}
export function initPlayUpdate() {
if (!isPlayBuild()) return;
setTimeout(() => { checkPlayUpdate({ force: true }); }, 8000);
document.addEventListener('visibilitychange', () => {
if (document.visibilityState === 'visible') checkPlayUpdate();
});
}
