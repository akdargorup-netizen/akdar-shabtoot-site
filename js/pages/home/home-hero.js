import { getGalleryItems } from '../../data/db.js';
import { normalizeCrop, applyCropCover } from '../../shared/image-crop.js';
import { setGalleryFocus } from '../../shared/gallery-focus.js';
const MAX_GALLERY = 8;
const INTERVAL_MS = 4500;
const FETCH_TIMEOUT_MS = 6000;
const MIN_WIDTH   = 320;
const FIT_MIN     = 0.8;
const FIT_MAX     = 1.4;
const CAT_WEIGHT = { places: 3, events: 3, old: 2.5, group: 2.5, recent: 2, figures: 1.5 };
const MAX_PER_CAT = 4;
const FRAME_RATIO = 2.3;
function _score(it) {
let sc = CAT_WEIGHT[it.category] ?? 1.5;
if (it.important) sc += 4;
const crop = normalizeCrop(it.imageCrop);
if (crop) sc += (crop.ratio >= FRAME_RATIO * 0.65 && crop.ratio <= FRAME_RATIO * 1.5) ? 2 : 1;
if (String(it.title || '').trim()) sc += 1;
return sc;
}
const _key = (t) => String(t || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/\s+/g, ' ').trim();
function _pick(items) {
const cands = items
.filter(i => i && i.image)
.map(i => ({ i, k: Math.pow(Math.random(), 1 / Math.exp(_score(i) / 2)) }))
.sort((a, b) => b.k - a.k);
const out = [], urls = new Set(), titles = new Set(), perCat = {};
for (const { i } of cands) {
const t = _key(i.title);
if (urls.has(i.image) || (t && titles.has(t))) continue;
const c = i.category || '_';
if ((perCat[c] || 0) >= MAX_PER_CAT) continue;
urls.add(i.image); if (t) titles.add(t); perCat[c] = (perCat[c] || 0) + 1;
out.push(i);
if (out.length >= MAX_GALLERY) break;
}
return out;
}
const _mem = { items: null, cur: 0, at: 0 };
const REFRESH_MS = 6 * 60 * 60 * 1000;
export async function initHomeHero() {
const hero  = document.getElementById('home-hero');
const track = document.getElementById('home-hero-track');
if (!hero || !track || hero.dataset.ready) return;
hero.dataset.ready = '1';
const baseSlide = track.querySelector('.home-hero__slide--base');
const skelSlide = track.querySelector('.home-hero__slide--skeleton');
const showFallback = () => {
skelSlide?.remove();
if (baseSlide) baseSlide.hidden = false;
};
if (navigator.connection?.saveData) { showFallback(); return; }
const reduceMotion = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
if (_mem.items && Date.now() - _mem.at >= REFRESH_MS) { _mem.items = null; _mem.cur = 0; }
let items = _mem.items;
if (!items) {
try {
const all = await Promise.race([
getGalleryItems(),
new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), FETCH_TIMEOUT_MS)),
]);
items = _pick(all);
} catch { if (hero.isConnected) showFallback(); return; }
if (!items.length) { if (hero.isConnected) showFallback(); return; }
_mem.items = items;
_mem.at = Date.now();
}
if (!hero.isConnected) return;
const slides = [];
for (const item of items) {
const el = document.createElement('div');
el.className = 'home-hero__slide is-loading';
track.appendChild(el);
slides.push({ el, item, state: 'idle', promise: null });
}
skelSlide?.remove();
const dotsBox = document.createElement('div');
dotsBox.className = 'home-hero__dots';
const dots = slides.map(() => {
const d = document.createElement('span');
d.className = 'home-hero__dot';
dotsBox.appendChild(d);
return d;
});
dots[0].classList.add('is-on');
hero.appendChild(dotsBox);
let cur = 0;
const alive = () => hero.isConnected;
function _fit(slide, fg) {
const w = slide.el.clientWidth, h = slide.el.clientHeight;
if (!w || !h || !fg.naturalWidth || !fg.naturalHeight) return;
const frameRatio = w / h;
const imgRatio   = fg.naturalWidth / fg.naturalHeight;
const crop = normalizeCrop(slide.item.imageCrop);
if (crop && applyCropCover(slide.el, fg, crop, frameRatio)) return;
const k = imgRatio / frameRatio;
if (k >= FIT_MIN && k <= FIT_MAX) return;
const bg = document.createElement('img');
bg.className = 'home-hero__slide-bg';
bg.alt = '';
bg.setAttribute('aria-hidden', 'true');
bg.src = fg.currentSrc || fg.src;
slide.el.insertBefore(bg, fg);
slide.el.classList.add('is-contain');
}
function _fail(i) {
const s = slides[i];
s.state = 'failed';
dots[i].hidden = true;
const live = slides.findIndex(x => x.state !== 'failed');
if (live < 0) {
s.el.remove();
slides.forEach(x => x.el.remove());
dotsBox.remove();
_mem.items = null; _mem.cur = 0; _mem.at = 0;
showFallback();
return;
}
if (i === cur) {
dots[cur].classList.remove('is-on');
cur = live; _mem.cur = cur;
dots[cur].classList.add('is-on');
if (slides[cur].state === 'idle') _load(cur);
}
const keep = slides[cur].el;
s.el.remove();
if (keep.isConnected) _center(cur, 'auto');
}
function _load(i) {
const s = slides[i];
if (!s || s.state === 'failed') return Promise.resolve(false);
if (s.promise) return s.promise;
s.promise = new Promise(resolve => {
const fg = new Image();
fg.className = 'home-hero__slide-fg';
fg.alt = '';
fg.decoding = 'async';
fg.onload = () => {
if (!alive()) { resolve(false); return; }
if (fg.naturalWidth < MIN_WIDTH) { _fail(i); resolve(false); return; }
s.el.appendChild(fg);
_fit(s, fg);
if (s.item.title) {
const ttl = document.createElement('span');
ttl.className = 'home-hero__title';
ttl.textContent = s.item.title;
s.el.append(ttl);
}
s.el.classList.remove('is-loading');
s.el.classList.add('has-caption');
s.state = 'ready';
resolve(true);
};
fg.onerror = () => { if (alive()) _fail(i); resolve(false); };
fg.src = s.item.image;
});
return s.promise;
}
function _preloadAround() {
if (cur + 1 < slides.length) _load(cur + 1);
if (cur - 1 >= 0)           _load(cur - 1);
}
function _center(i, behavior) {
const s = slides[i];
if (!s || !s.el.isConnected) return;
const cs  = getComputedStyle(track);
const pad = parseFloat(cs.paddingInlineStart) || 0;
const tr  = track.getBoundingClientRect();
const sr  = s.el.getBoundingClientRect();
const d   = cs.direction === 'rtl' ? sr.right - (tr.right - pad) : sr.left - (tr.left + pad);
if (Math.abs(d) < 1) return;
track.scrollBy({ left: d, behavior: behavior || (reduceMotion ? 'auto' : 'smooth') });
}
function _setCurrent(i) {
if (i === cur) return;
dots[cur].classList.remove('is-on');
cur = i;
dots[cur].classList.add('is-on');
_mem.cur = cur;
_preloadAround();
}
let raf = 0;
track.addEventListener('scroll', () => {
if (raf) return;
raf = requestAnimationFrame(() => {
raf = 0;
const tr = track.getBoundingClientRect();
let best = cur, bestVis = -1;
slides.forEach((s, i) => {
if (s.state === 'failed' || !s.el.isConnected) return;
const r = s.el.getBoundingClientRect();
const vis = Math.min(r.right, tr.right) - Math.max(r.left, tr.left);
if (vis > bestVis) { bestVis = vis; best = i; }
});
_setCurrent(best);
});
}, { passive: true });
let lastTouch = 0;
let onScreen = true;
const touched = () => { lastTouch = Date.now(); };
['touchstart', 'pointerdown', 'wheel'].forEach(ev =>
track.addEventListener(ev, touched, { passive: true }));
if ('IntersectionObserver' in window) {
new IntersectionObserver(es => { onScreen = es[es.length - 1].isIntersecting; }, { threshold: 0.4 })
.observe(hero);
}
async function _next() {
for (let step = 1; step <= slides.length; step++) {
const i = (cur + step) % slides.length;
if (slides[i].state === 'failed') continue;
if (i === cur) return;
const ok = slides[i].state === 'ready' ? true : await _load(i);
if (!alive()) return;
if (ok) { _center(i, i < cur ? 'auto' : undefined); return; }
}
}
function _tick() {
setTimeout(async () => {
if (!alive()) return;
const idle = Date.now() - lastTouch >= INTERVAL_MS;
if (idle && onScreen && !document.hidden) await _next();
_tick();
}, INTERVAL_MS);
}
hero.addEventListener('click', (e) => {
const el = e.target.closest?.('.home-hero__slide');
const i = slides.findIndex(s => s.el === el);
if (i < 0) return;
if (i !== cur) {
e.preventDefault();
e.stopImmediatePropagation();
touched();
if (slides[i].state === 'ready') _center(i);
return;
}
setGalleryFocus(slides[i].item?.id ?? null);
}, true);
const saved = Math.min(_mem.cur, slides.length - 1);
if (saved > 0 && slides[saved].state !== 'failed') {
dots[0].classList.remove('is-on');
dots[saved].classList.add('is-on');
cur = saved;
_center(saved, 'auto');
}
_load(cur);
_preloadAround();
if (!reduceMotion) _tick();
}
