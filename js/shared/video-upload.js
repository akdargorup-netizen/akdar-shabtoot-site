export const GH_OWNER = 'akdargorup-netizen';
export const GH_REPOS = ['akdar-videos'];
export const GH_FOLDER = 'videos';
export const MAX_REPO_KB = 800 * 1024;
export const MAX_FILE_BYTES = 95 * 1024 * 1024;
const TOKEN_KEY = 'akdar_gh_token';
const MEDIABUNNY_URL = 'https://cdn.jsdelivr.net/npm/mediabunny@1/+esm';
export function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } }
export function setToken(t) { try { localStorage.setItem(TOKEN_KEY, String(t || '').trim()); } catch {   } }
export function clearToken() { try { localStorage.removeItem(TOKEN_KEY); } catch {   } }
export function safeName(s, fallback = 'video') {
const base = String(s || '').replace(/\.[^./\\]+$/, '').toLowerCase()
.replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
return base || fallback;
}
export function pickRepoIndex(sizesKB, addBytes, maxKB = MAX_REPO_KB) {
const addKB = Math.ceil(addBytes / 1024);
for (let i = 0; i < sizesKB.length; i++) {
if (Number.isFinite(sizesKB[i]) && sizesKB[i] + addKB <= maxKB) return i;
}
return -1;
}
export function pagesUrl(repo, path, owner = GH_OWNER) {
return `https://${owner}.github.io/${repo}/${path}`;
}
async function gh(token, method, url, body) {
const res = await fetch('https://api.github.com' + url, {
method,
headers: {
'Accept': 'application/vnd.github+json',
'Authorization': 'Bearer ' + token,
'X-GitHub-Api-Version': '2022-11-28',
...(body ? { 'Content-Type': 'application/json' } : {}),
},
body: body ? JSON.stringify(body) : undefined,
});
return res;
}
function blobToBase64(blob) {
return new Promise((resolve, reject) => {
const r = new FileReader();
r.onload = () => resolve(String(r.result).split(',')[1] || '');
r.onerror = () => reject(new Error('تعذّرت قراءة الملف'));
r.readAsDataURL(blob);
});
}
async function repoSizeKB(token, repo) {
try {
const res = await gh(token, 'GET', `/repos/${GH_OWNER}/${repo}`);
if (!res.ok) return null;
const j = await res.json();
return Number(j.size);
} catch { return null; }
}
async function putFile(token, repo, path, blob, message) {
let finalPath = path;
for (let i = 0; i < 6; i++) {
const head = await gh(token, 'GET', `/repos/${GH_OWNER}/${repo}/contents/${finalPath}`);
if (head.status === 404) break;
if (head.status === 401 || head.status === 403) throw new Error('المفتاح غير صالح أو بلا صلاحية — راجع صلاحية Contents');
finalPath = path.replace(/(\.[^.]+)$/, `-${i + 2}$1`);
}
const content = await blobToBase64(blob);
const res = await gh(token, 'PUT', `/repos/${GH_OWNER}/${repo}/contents/${finalPath}`, { message, content });
if (res.status === 401 || res.status === 403) throw new Error('المفتاح غير صالح أو بلا صلاحية — راجع صلاحية Contents');
if (res.status === 404) throw new Error(`المستودع ${repo} غير موجود أو المفتاح لا يشمله`);
if (res.status === 422) throw new Error('رفضت GitHub الملف (الاسم أو الحجم)');
if (!res.ok) throw new Error('فشل الرفع إلى GitHub (' + res.status + ')');
return finalPath;
}
export async function waitUntilLive(url, { tries = 12, delayMs = 10000, onTick } = {}) {
for (let i = 0; i < tries; i++) {
try {
const r = await fetch(url, { method: 'HEAD', cache: 'no-store' });
if (r.ok) return true;
} catch {   }
onTick?.(i + 1, tries);
await new Promise(r => setTimeout(r, delayMs));
}
return false;
}
export function canCompress() {
return typeof VideoEncoder !== 'undefined' && typeof VideoDecoder !== 'undefined';
}
export const HEIGHT_BITRATE = { 360: 450_000, 480: 750_000, 720: 1_400_000 };
export const DEFAULT_HEIGHT = 480;
export async function compressVideo(file, { height = DEFAULT_HEIGHT, videoBitrate = HEIGHT_BITRATE[height] || 750_000, audioBitrate = 64_000, onProgress } = {}) {
if (!canCompress()) throw new Error('هذا المتصفح لا يدعم الضغط');
const mb = await import(  MEDIABUNNY_URL);
const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() });
const conversion = await mb.Conversion.init({
input, output,
video: { height, bitrate: videoBitrate, codec: 'avc' },
audio: { bitrate: audioBitrate, codec: 'aac' },
});
if (!conversion.isValid) throw new Error('تعذّر ضغط هذا الفيديو على هذا الجهاز');
if (onProgress) conversion.onProgress = onProgress;
await conversion.execute();
return new Blob([output.target.buffer], { type: 'video/mp4' });
}
export function capturePoster(blob) {
return new Promise((resolve) => {
const url = URL.createObjectURL(blob);
const v = document.createElement('video');
v.muted = true; v.playsInline = true; v.preload = 'metadata'; v.src = url;
const done = (out) => { URL.revokeObjectURL(url); resolve(out); };
v.onerror = () => done(null);
v.onloadedmetadata = () => { v.currentTime = Math.min(2, (v.duration || 0) * 0.1); };
v.onseeked = () => {
try {
const w = 640, h = Math.round(w * (v.videoHeight / (v.videoWidth || 1))) || 360;
const c = document.createElement('canvas'); c.width = w; c.height = h;
c.getContext('2d').drawImage(v, 0, 0, w, h);
c.toBlob(b => done(b), 'image/jpeg', 0.8);
} catch { done(null); }
};
});
}
export async function uploadEventVideo({ file, name, compress = true, height = DEFAULT_HEIGHT, onStatus = () => {} }) {
const token = getToken();
if (!token) throw new Error('أدخل مفتاح GitHub أولًا');
if (!file || !/^video\//.test(file.type || 'video/mp4')) throw new Error('اختر ملف فيديو');
let blob = file, compressed = false, warning = '';
if (compress) {
if (canCompress()) {
try {
onStatus('جارٍ الضغط… (قد يستغرق دقائق، أبقِ الشاشة مفتوحة)');
const out = await compressVideo(file, { height, onProgress: p => onStatus(`جارٍ الضغط… ${Math.round(p * 100)}%`) });
if (out.size < file.size || file.size > MAX_FILE_BYTES) { blob = out; compressed = true; }
else warning = 'الضغط لم يصغّر الملف فرُفع الأصلي';
} catch (e) {
console.warn('[video-upload] الضغط فشل:', e);
warning = 'تعذّر الضغط فرُفع الملف كما هو';
}
} else {
warning = 'الضغط غير مدعوم في هذا المتصفح فرُفع الملف كما هو';
}
}
if (blob.size > MAX_FILE_BYTES) {
throw new Error('حجم الفيديو أكبر من 95 ميجابايت — اضغطه خارج التطبيق أو جرّب متصفحًا يدعم الضغط');
}
if (!compressed && blob.type && blob.type !== 'video/mp4') {
warning = (warning ? warning + '، ' : '') + 'الصيغة ليست MP4 وقد لا تعمل على كل الأجهزة';
}
onStatus('جارٍ اختيار المستودع…');
const sizes = [];
for (const r of GH_REPOS) sizes.push(await repoSizeKB(token, r));
const idx = pickRepoIndex(sizes, blob.size);
if (idx < 0) throw new Error('لا يوجد مستودع بمساحة كافية (أو المفتاح لا يصل إليها) — أضف مستودعًا في GH_REPOS');
const repo = GH_REPOS[idx];
const base = safeName(name || file.name, 'video-' + Date.now().toString(36));
onStatus('جارٍ رفع الفيديو… (' + (blob.size / 1048576).toFixed(1) + ' ميجابايت)');
const vPath = await putFile(token, repo, `${GH_FOLDER}/${base}.mp4`, blob, 'video: ' + base);
let pPath = '';
const poster = await capturePoster(blob);
if (poster) {
onStatus('جارٍ رفع الصورة المصغّرة…');
try { pPath = await putFile(token, repo, vPath.replace(/\.mp4$/, '.jpg'), poster, 'poster: ' + base); }
catch (e) { console.warn('[video-upload] رفع الصورة فشل:', e); }
}
const videoUrl = pagesUrl(repo, vPath);
const posterUrl = pPath ? pagesUrl(repo, pPath) : '';
onStatus('تم الرفع. ننتظر ظهوره على الاستضافة…');
const live = await waitUntilLive(videoUrl, { onTick: (i, n) => onStatus(`ننتظر النشر… (${i}/${n})`) });
return { videoUrl, posterUrl, repo, live, compressed, sizeMB: +(blob.size / 1048576).toFixed(1), ...(warning ? { warning } : {}) };
}
