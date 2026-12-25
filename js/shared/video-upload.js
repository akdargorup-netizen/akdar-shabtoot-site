export const GH_OWNER = 'akdargorup-netizen';
export const GH_REPOS = ['akdar-videos'];
export const GH_FOLDER = 'videos';
export const MAX_REPO_KB = 800 * 1024;
export const MAX_FILE_BYTES = 95 * 1024 * 1024;
const TOKEN_KEY = 'akdar_gh_token';
const SKIP_COMPRESS_BYTES = 10 * 1024 * 1024;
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
async function gh(token, method, url, body, timeoutMs = 60000) {
const ctrl = new AbortController();
const timer = setTimeout(() => ctrl.abort(), timeoutMs);
try {
return await fetch('https://api.github.com' + url, {
method,
headers: {
'Accept': 'application/vnd.github+json',
'Authorization': 'Bearer ' + token,
'X-GitHub-Api-Version': '2022-11-28',
...(body ? { 'Content-Type': 'application/json' } : {}),
},
body: body ? (body instanceof Blob ? body : JSON.stringify(body)) : undefined,
signal: ctrl.signal,
});
} finally { clearTimeout(timer); }
}
export async function buildPutBody(blob, message) {
const parts = ['{"message":' + JSON.stringify(message) + ',"content":"'];
const CH = 3 * 1024 * 1024;
for (let o = 0; o < blob.size; o += CH) {
const buf = new Uint8Array(await blob.slice(o, o + CH).arrayBuffer());
let bin = '';
for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
parts.push(btoa(bin));
}
parts.push('"}');
return new Blob(parts, { type: 'application/json' });
}
async function repoSizeKB(token, repo) {
try {
const res = await gh(token, 'GET', `/repos/${GH_OWNER}/${repo}`);
if (!res.ok) return null;
const j = await res.json();
return Number(j.size);
} catch { return null; }
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function putFile(token, repo, path, blob, message, { onRetry } = {}) {
let finalPath = path;
for (let i = 0; i < 6; i++) {
const head = await gh(token, 'GET', `/repos/${GH_OWNER}/${repo}/contents/${finalPath}`);
if (head.status === 404) break;
if (head.status === 401 || head.status === 403) throw new Error('المفتاح غير صالح أو بلا صلاحية — راجع صلاحية Contents');
finalPath = path.replace(/(\.[^.]+)$/, `-${i + 2}$1`);
}
const body = await buildPutBody(blob, message);
const MAX_TRIES = 3;
let lastErr = null;
for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
try {
const res = await gh(token, 'PUT', `/repos/${GH_OWNER}/${repo}/contents/${finalPath}`, body, 300000);
if (res.status === 401 || res.status === 403) throw Object.assign(new Error('المفتاح غير صالح أو بلا صلاحية — راجع صلاحية Contents'), { fatal: true });
if (res.status === 404) throw Object.assign(new Error(`المستودع ${repo} غير موجود أو المفتاح لا يشمله`), { fatal: true });
if (res.status === 422) throw Object.assign(new Error('رفضت GitHub الملف (الاسم أو الحجم)'), { fatal: true });
if (res.ok) return finalPath;
lastErr = new Error('فشل الرفع إلى GitHub (' + res.status + ')');
} catch (e) {
if (e.fatal) throw e;
lastErr = e.name === 'AbortError' ? new Error('انتهت مهلة الرفع (الشبكة بطيئة)') : (lastErr = e);
}
if (attempt < MAX_TRIES) {
try {
const chk = await gh(token, 'GET', `/repos/${GH_OWNER}/${repo}/contents/${finalPath}`);
if (chk.ok && Number((await chk.json()).size) === blob.size) return finalPath;
} catch {   }
onRetry?.(attempt + 1, MAX_TRIES);
await sleep(3000 * attempt);
}
}
throw lastErr || new Error('فشل الرفع إلى GitHub');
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
let finished = false;
const done = (out) => { if (finished) return; finished = true; clearTimeout(guard); URL.revokeObjectURL(url); resolve(out); };
const guard = setTimeout(() => done(null), 10000);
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
let lock = null;
try { lock = await navigator.wakeLock?.request('screen'); } catch { lock = null; }
try {
return await _uploadFlow({ file, name, compress, height, onStatus, token });
} finally { try { await lock?.release(); } catch {   } }
}
async function _uploadFlow({ file, name, compress, height, onStatus, token }) {
let blob = file, compressed = false, warning = '';
const isSmallMp4 = file.type === 'video/mp4' && file.size <= SKIP_COMPRESS_BYTES;
if (compress && isSmallMp4) {
warning = 'الفيديو صغير أصلًا فرُفع دون ضغط';
} else if (compress) {
if (canCompress()) {
const ladder = height > 360 ? [height, 360] : [height];
let lastErr = null;
for (let i = 0; i < ladder.length && !compressed; i++) {
try {
const h = ladder[i];
onStatus(`جارٍ الضغط (${h}p)… (قد يستغرق دقائق، أبقِ الشاشة مفتوحة)`);
const out = await compressVideo(file, { height: h, onProgress: p => onStatus(`جارٍ الضغط (${h}p)… ${Math.round(p * 100)}%`) });
if (out.size < file.size || file.size > MAX_FILE_BYTES) { blob = out; compressed = true; }
else { warning = 'الضغط لم يصغّر الملف فرُفع الأصلي'; break; }
} catch (e) {
lastErr = e;
console.warn('[video-upload] الضغط فشل:', e);
}
}
if (!compressed && !warning) warning = 'تعذّر الضغط فرُفع الملف كما هو' + (lastErr ? ' (' + String(lastErr.message || lastErr).slice(0, 80) + ')' : '');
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
const onRetry = (n, m) => onStatus(`تعثّر الرفع — إعادة المحاولة (${n}/${m})…`);
const vPath = await putFile(token, repo, `${GH_FOLDER}/${base}.mp4`, blob, 'video: ' + base, { onRetry });
let pPath = '';
const poster = await capturePoster(blob);
if (poster) {
onStatus('جارٍ رفع الصورة المصغّرة…');
try { pPath = await putFile(token, repo, vPath.replace(/\.mp4$/, '.jpg'), poster, 'poster: ' + base, { onRetry }); }
catch (e) { console.warn('[video-upload] رفع الصورة فشل:', e); }
}
const videoUrl = pagesUrl(repo, vPath);
const posterUrl = pPath ? pagesUrl(repo, pPath) : '';
onStatus('تم الرفع. ننتظر ظهوره على الاستضافة…');
const live = await waitUntilLive(videoUrl, { onTick: (i, n) => onStatus(`ننتظر النشر… (${i}/${n})`) });
return { videoUrl, posterUrl, repo, live, compressed, sizeMB: +(blob.size / 1048576).toFixed(1), ...(warning ? { warning } : {}) };
}
