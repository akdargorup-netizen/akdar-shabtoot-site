import { navigateTo, hasPage }   from './js/core/router.js';
import { initAuth }              from './js/data/auth.js';
import { installBlockFilter }    from './js/shared/user-blocks.js';
import { refreshNotifBadge }     from './js/shared/notif-badge.js';
import { initSectionBadges }     from './js/shared/section-badges.js';
import { initIOSInstallPrompt }  from './js/shared/ios-install-prompt.js';
import { initPermissionOnboarding } from './js/shared/permission-onboarding.js';
import { listenForMessages, syncPushSubscription } from './js/shared/push.js';
import { initKeyboardScroll }    from './js/shared/keyboard-scroll.js';
import { initAppSplash }         from './js/shared/app-splash.js';
import { initTheme }             from './js/shared/theme.js';
import { initHostFailover }      from './js/data/hosts.js';
import { refreshRemoteConfig }    from './js/data/remote-config.js';
initAppSplash();
initAuth();
installBlockFilter();
initHostFailover();
refreshRemoteConfig();
(function applyStoredSettings() {
const textSize = localStorage.getItem('app-text-size');
const vision   = localStorage.getItem('vision-enhanced') === 'true';
initTheme();
const normalizedTextSize = (textSize === 'large' || textSize === 'xlarge') ? 'large' : (textSize === 'normal' ? 'normal' : 'small');
document.documentElement.setAttribute('data-text-size', normalizedTextSize);
if (vision) document.documentElement.setAttribute('data-vision', 'enhanced');
})();
function initNavMetrics() {
try {
const nav = document.getElementById('app-bottom-nav');
if (!nav || typeof ResizeObserver === 'undefined') return;
const root = document.documentElement;
const apply = () => {
const h = Math.round(nav.getBoundingClientRect().height);
if (h > 0) root.style.setProperty('--nav-total', `${h}px`);
};
new ResizeObserver(apply).observe(nav, { box: 'border-box' });
apply();
} catch {   }
}
function initHeaderInset() {
try {
const root = document.documentElement;
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:var(--safe-top-raw)';
document.body.appendChild(probe);
const evaluate = () => {
const a = document.activeElement;
if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
const inset = parseFloat(getComputedStyle(probe).paddingTop) || 0;
const outside = (window.screen && window.screen.height ? window.screen.height : 0) - window.innerHeight;
const under = inset > 0 && outside >= 0 && outside < 10;
root.style.setProperty('--header-inset', under ? `${Math.round(inset)}px` : '0px');
};
evaluate();
[400, 1500, 4000].forEach((ms) => setTimeout(evaluate, ms));
window.addEventListener('orientationchange', () => setTimeout(evaluate, 500));
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(evaluate, 300); });
} catch {   }
}
const _insetState = { source: 'default', value: null, rawTop: 0, rawBottom: 0, outside: 0 };
function initBottomInset() {
try {
const root = document.documentElement;
const isNative = !!window.Capacitor?.isNativePlatform?.();
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:var(--safe-top-raw);padding-bottom:var(--safe-bottom-raw)';
document.body.appendChild(probe);
const evaluate = () => {
try {
const a = document.activeElement;
if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
const cs = getComputedStyle(probe);
const t = parseFloat(cs.paddingTop) || 0;
const b = parseFloat(cs.paddingBottom) || 0;
const o = (window.screen && window.screen.height ? window.screen.height : 0) - window.innerHeight;
let value = null;
let source = 'default';
const n = window.__akdarNativeInset;
if (isNative && n && Number.isFinite(n.bottom) && n.bottom >= 0 && n.bottom <= 200) {
value = Math.round(n.bottom);
source = 'native';
} else if (isNative && b > 0 && o >= 10) {
const tol = 6;
const ambiguous = Math.abs(o - t) <= tol && Math.abs(t - b) <= 2 * tol;
if (!ambiguous && (Math.abs(o - b) <= tol || Math.abs(o - (t + b)) <= tol)) { value = 0; source = 'js'; }
}
Object.assign(_insetState, { source, value, rawTop: t, rawBottom: b, outside: o });
if (value === null) root.style.removeProperty('--bottom-inset-measured');
else root.style.setProperty('--bottom-inset-measured', `${value}px`);
} catch {   }
};
evaluate();
[400, 1500, 4000].forEach((ms) => setTimeout(evaluate, ms));
window.addEventListener('resize', () => setTimeout(evaluate, 200));
window.addEventListener('orientationchange', () => setTimeout(evaluate, 500));
window.addEventListener('akdar-native-inset', evaluate);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(evaluate, 300); });
window.__akdarInsetInfo = () => ({ ..._insetState, native: window.__akdarNativeInset || null, isNative });
} catch {   }
}
function initInsetDebug() {
try {
let timer = null;
let panel = null;
let sx = 0;
let sy = 0;
const show = () => {
if (panel) { panel.remove(); panel = null; return; }
const info = window.__akdarInsetInfo ? window.__akdarInsetInfo() : {};
const nav = document.getElementById('app-bottom-nav');
const nat = info.native;
const rows = [
['source', info.source],
['applied', document.documentElement.style.getPropertyValue('--bottom-inset-measured') || '(unset = old behaviour)'],
['native bottom / nav', nat ? `${nat.bottom} / ${nat.nav}` : '(none)'],
['reported top / bottom', `${Math.round(info.rawTop || 0)} / ${Math.round(info.rawBottom || 0)}`],
['screen.height', window.screen && window.screen.height],
['innerHeight', window.innerHeight],
['outside', Math.round(info.outside || 0)],
['header-inset', getComputedStyle(document.documentElement).getPropertyValue('--header-inset').trim()],
['nav bar height', nav ? Math.round(nav.getBoundingClientRect().height) : 0],
['dpr', window.devicePixelRatio],
['isNative', String(!!info.isNative)],
];
panel = document.createElement('div');
panel.setAttribute('dir', 'ltr');
panel.style.cssText = 'position:fixed;top:72px;left:12px;right:12px;z-index:2147483000;background:rgba(0,0,0,.88);color:#fff;font:12px/1.5 monospace;padding:10px 12px;border-radius:10px;white-space:pre-wrap';
panel.textContent = 'inset debug (tap to close)\n' + rows.map(([k, v]) => `${k}: ${v}`).join('\n');
panel.addEventListener('click', () => { panel.remove(); panel = null; });
document.body.appendChild(panel);
};
const cancel = () => { clearTimeout(timer); timer = null; };
document.addEventListener('pointerdown', (e) => {
if (!e.target || !e.target.closest || !e.target.closest('#app-header')) return;
sx = e.clientX; sy = e.clientY;
cancel();
timer = setTimeout(show, 2500);
}, { passive: true });
document.addEventListener('pointermove', (e) => { if (timer && (Math.abs(e.clientX - sx) > 12 || Math.abs(e.clientY - sy) > 12)) cancel(); }, { passive: true });
document.addEventListener('pointerup', cancel, { passive: true });
document.addEventListener('pointercancel', cancel, { passive: true });
} catch {   }
}
const APP_TEXT_ZOOM = 1.18;
function lockTextZoom() {
try {
const cap = window.Capacitor;
const tz = (cap?.registerPlugin ? cap.registerPlugin('TextZoom') : null) || cap?.Plugins?.TextZoom;
tz?.set?.({ value: APP_TEXT_ZOOM })?.catch?.(() => {});
} catch {   }
}
lockTextZoom();
document.addEventListener('visibilitychange', () => { if (!document.hidden) lockTextZoom(); });
const _onReady = (fn) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn, { once: true }) : fn());
_onReady(() => {
const hash      = location.hash.replace('#', '').trim();
const startPage = (hash && hasPage(hash)) ? hash : 'home';
navigateTo(startPage, false);
initKeyboardScroll();
initNavMetrics();
initHeaderInset();
initBottomInset();
initInsetDebug();
const runSecondaryInit = () => {
window.__akdarReady = true;
refreshNotifBadge();
initSectionBadges();
initPermissionOnboarding();
initIOSInstallPrompt();
listenForMessages();
import('./js/data/section-gates.js').then((m) => m.initSectionGates()).catch(() => {});
syncPushSubscription();
try { if (window.Capacitor?.isNativePlatform?.()) import('./js/shared/native-back.js').then((m) => m.initNativeBack()).catch(() => {}); } catch {   }
try {
if (window.Capacitor?.isNativePlatform?.()) import('./js/shared/ota-update.js').then((m) => m.initOta()).catch(() => {});
} catch {   }
try {
if (window.Capacitor?.isNativePlatform?.() && !/AkdarPlay/.test(navigator.userAgent)) setTimeout(() => import('./js/shared/apk-update.js').then((m) => m.checkApkUpdate()).catch(() => {}), 6000);
} catch {   }
try {
if (window.Capacitor?.isNativePlatform?.() && /AkdarPlay/.test(navigator.userAgent)) import('./js/shared/play-update.js').then((m) => m.initPlayUpdate()).catch(() => {});
} catch {   }
try {
const q = localStorage.getItem('sbb:admin-batch-queue');
if (q && q.length > 2) import('./js/shared/admin-batch.js').catch(() => {});
} catch {   }
try {
const pending = ['akdar_occasion_comment_outbox', 'akdar_idea_comment_outbox'].some((k) => (localStorage.getItem(k) || '{}').length > 2);
if (pending) import('./js/shared/comment-outbox.js').catch(() => {});
} catch {   }
try {
if ((localStorage.getItem('akdar_reaction_outbox') || '{}').length > 2) import('./js/shared/reaction-outbox.js').catch(() => {});
} catch {   }
};
setTimeout(() => {
if ('requestIdleCallback' in window) requestIdleCallback(runSecondaryInit, { timeout: 1500 });
else runSecondaryInit();
}, 1000);
scheduleOfflineWarmup();
requestPersistentStorage();
});
function _warmDue() {
try {
const today = new Date().toLocaleDateString('en-CA');
let first = localStorage.getItem('akdar:first-day');
if (!first) {
first = localStorage.getItem('akdar:sessions') ? '0000-00-00' : today;
localStorage.setItem('akdar:first-day', first);
}
return first !== today;
} catch { return false; }
}
function requestPersistentStorage() {
try {
if (!navigator.storage || !navigator.storage.persist) return;
const ask = async () => {
window.removeEventListener('pointerdown', ask, true);
try { if (!(await navigator.storage.persisted())) await navigator.storage.persist(); } catch {   }
};
window.addEventListener('pointerdown', ask, { once: true, capture: true, passive: true });
} catch {   }
}
function scheduleOfflineWarmup() {
const fullWarm = _warmDue();
if (!fullWarm) return;
if (!('serviceWorker' in navigator)) return;
const conn = navigator.connection;
if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) return;
const send = (type) => navigator.serviceWorker.ready
.then(reg => { if (reg.active) reg.active.postMessage(type === 'WARM_CACHE' ? { type, full: fullWarm } : { type }); })
.catch(() => {   });
let started = false;
let paused = false;
let resumeTimer = null;
const onActivity = () => {
if (!started) return;
if (!paused) { paused = true; send('WARM_PAUSE'); }
clearTimeout(resumeTimer);
resumeTimer = setTimeout(() => { paused = false; send('WARM_RESUME'); }, 6000);
};
['pointerdown', 'touchstart', 'keydown', 'scroll'].forEach(ev =>
window.addEventListener(ev, onActivity, { passive: true, capture: true }));
const go = () => { started = true; send('WARM_CACHE'); };
setTimeout(() => {
if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 5000 });
else go();
}, 8000);
}
function syncSearchClear(e) {
const input = e.target;
if (!input.classList?.contains('search-bar__input')) return;
const bar = input.closest('.search-bar');
let btn = bar.querySelector('.search-bar__clear');
if (btn && !btn.dataset.auto) return;
if (!btn) {
btn = document.createElement('button');
btn.type = 'button';
btn.className = 'search-bar__clear';
btn.dataset.auto = '1';
btn.setAttribute('aria-label', 'مسح البحث');
btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
btn.addEventListener('click', () => {
input.value = '';
input.dispatchEvent(new Event('input', { bubbles: true }));
input.focus();
});
bar.append(btn);
}
btn.hidden = !input.value;
}
document.addEventListener('input', syncSearchClear);
document.addEventListener('focusin', syncSearchClear);
