const _GALLERY_COLS = ['id', 'key', 'lite', 'title', 'source', 'excerpt', 'category', 'label', 'image', 'imageCrop', 'created_at', 'updated_at'];
const _ARTICLE_SKIP = ['id', 'key', 'lite', 'type', 'section', 'category', 'title', 'source', 'date', 'image',
'body', 'important', 'imageCrop', 'bodyPartial', 'linkedEvent', 'created_at', 'updated_at'];
const _extrasOf = (fresh, skip) => {
const set = new Set(skip);
const out = {};
for (const [k, v] of Object.entries(fresh || {})) if (!set.has(k)) out[k] = v;
return out;
};
export async function persistArticleCrop(id, crop) {
const { getHistoryArticle, updateHistoryArticle } = await import('../data/db.js');
const fresh = await getHistoryArticle(id);
if (!fresh) throw new Error('تعذّرت قراءة المقال من القاعدة — القصّ ما اتحفظ');
const payload = _extrasOf(fresh, _ARTICLE_SKIP);
payload.imageCrop = crop || null;
await updateHistoryArticle(id, payload);
}
export async function persistGalleryCrop(id, crop) {
const { getGalleryItem, updateGalleryItem } = await import('../data/db.js');
const fresh = await getGalleryItem(id);
if (!fresh) throw new Error('تعذّرت قراءة الصورة من القاعدة — القصّ ما اتحفظ');
const payload = _extrasOf(fresh, _GALLERY_COLS);
payload.imageCrop = crop || null;
await updateGalleryItem(id, payload);
}
const _sameUrl = (a, b) => typeof a === 'string' && typeof b === 'string' && a.trim() !== '' && a.trim() === b.trim();
export async function syncCropEverywhere(imageUrl, crop, { exceptGalleryId = null, exceptArticleId = null } = {}) {
const res = { gallery: 0, articles: 0, failed: 0 };
if (!imageUrl) return res;
const db = await import('../data/db.js');
const jobs = [];
try {
const items = (await db.getGalleryItems()).filter(g => _sameUrl(g.image, imageUrl) && String(g.id) !== String(exceptGalleryId));
for (const g of items) jobs.push(persistGalleryCrop(g.id, crop).then(() => { res.gallery++; }));
} catch { res.failed++; }
try {
const arts = (await db.getHistoryArticles()).filter(a => _sameUrl(a.image, imageUrl) && String(a.id) !== String(exceptArticleId));
for (const a of arts) jobs.push(persistArticleCrop(a.id, crop).then(() => { res.articles++; }));
} catch { res.failed++; }
const settled = await Promise.allSettled(jobs);
res.failed += settled.filter(r => r.status === 'rejected').length;
return res;
}
export function describeSync(r, crop) {
const base = crop ? 'اتحفظ القصّ' : 'رجعت الصورة بلا قصّ';
const parts = [];
if (r.gallery) parts.push('«صورنا»');
if (r.articles) parts.push(r.articles === 1 ? 'مقال آخر' : `${r.articles} مقالات أخرى`);
let msg = parts.length ? `${base} — وانطبق على ${parts.join(' و')}` : base;
if (r.failed) msg += ' (بعض الأماكن ما اتحدّثت، جرّب تاني)';
return msg;
}
