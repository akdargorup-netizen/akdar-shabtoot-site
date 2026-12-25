import { SUPABASE_URL, SUPABASE_KEY } from '../data/supabase-client.js';
import { getIdToken } from '../data/auth.js';
import { MIRROR_HOSTS } from '../data/hosts.js';
import { evaluate, badgeCount } from './monitor-logic.js';
const BASE = SUPABASE_URL.replace(/\/+$/, '');
function err(code, message) { return Object.assign(new Error(message || code), { code }); }
async function _token() {
let timer;
try {
const token = await Promise.race([
getIdToken(),
new Promise((_, rej) => { timer = setTimeout(() => rej(err('timeout', 'قراءة الجلسة تأخرت')), 8000); }),
]);
if (!token) throw err('no-token', 'سجّل دخول الإدارة أولًا');
return token;
} finally { clearTimeout(timer); }
}
async function _post(url, body, timeoutMs) {
const token = await _token();
const ctrl = new AbortController();
const timer = setTimeout(() => ctrl.abort(), timeoutMs);
try {
const res = await fetch(url, {
method: 'POST',
headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
body: JSON.stringify(body ?? {}),
signal: ctrl.signal,
});
const text = await res.text();
let data = null; try { data = JSON.parse(text); } catch {   }
if (!res.ok) {
const msg = String(data?.message || data?.reason || data?.error || text || res.statusText).slice(0, 200);
throw err(data?.code || data?.reason || `HTTP ${res.status}`, msg);
}
return data;
} catch (e) {
if (ctrl.signal.aborted) throw err('timeout', 'انتهت المهلة');
throw e;
} finally { clearTimeout(timer); }
}
const _rpc = (name, body, ms = 15000) => _post(`${BASE}/rest/v1/rpc/${name}`, body, ms);
const _fn = (body, ms = 20000) => _post(`${BASE}/functions/v1/admin-actions`, body, ms);
export const fetchMonitor = () => _rpc('akdar_admin_monitor', {});
export const saveLimits = (obj) => _rpc('akdar_admin_set_limits', { p: obj });
export const purgeNow = () => _rpc('akdar_admin_purge_now', {}, 30000);
export async function fetchJobs() {
const r = await _fn({ op: 'status' }, 25000);
return Array.isArray(r?.jobs) ? r.jobs : [];
}
export const runJob = (job) => _fn({ op: 'run', job });
export const setMediaMode = (mode) => _fn({ op: 'media', mode });
const HOST_NAMES = [
[/vercel\.app/i, 'Vercel'],
[/\.web\.app/i, 'Firebase'],
[/github\.io/i, 'GitHub Pages'],
];
const _nameOf = (u) => (HOST_NAMES.find(([re]) => re.test(u)) || [null, null])[1];
export async function probeHosts() {
const bases = [...new Set(MIRROR_HOSTS.map((b) => (b.endsWith('/') ? b : `${b}/`)))]
.map((b) => ({ base: b, name: _nameOf(b) }))
.filter((h) => h.name);
const results = await Promise.all(bases.map(async (h) => {
const t0 = performance.now();
const ctrl = new AbortController();
const timer = setTimeout(() => ctrl.abort(), 6000);
try {
const res = await fetch(`${h.base}content/remote-config.json?hc=${Date.now()}`, { cache: 'no-store', signal: ctrl.signal });
const ms = Math.round(performance.now() - t0);
if (!res.ok) return { ...h, state: 'down', ms, why: `HTTP ${res.status}` };
const j = await res.json();
if (typeof j?.v !== 'number') return { ...h, state: 'down', ms, why: 'رد غير متوقع' };
return { ...h, state: ms > 2500 ? 'slow' : 'ok', ms, v: j.v, media: j.media?.supabase === 'off' ? 'off' : 'auto' };
} catch (e) {
return { ...h, state: 'down', ms: Math.round(performance.now() - t0), why: ctrl.signal.aborted ? 'انتهت المهلة' : 'لا اتصال' };
} finally { clearTimeout(timer); }
}));
const live = results.filter((h) => h.state !== 'down' && typeof h.v === 'number').sort((a, b) => b.v - a.v)[0];
return { hosts: results, config: live ? { v: live.v, media: live.media } : null };
}
const BADGE_KEY = 'akdar:monitor:badge';
const BADGE_TTL = 10 * 60 * 1000;
export async function loadMonitorBadge() {
try {
const raw = sessionStorage.getItem(BADGE_KEY);
if (raw) { const o = JSON.parse(raw); if (Date.now() - o.t < BADGE_TTL) return o.n; }
} catch {   }
const snap = await fetchMonitor();
const n = badgeCount(evaluate(snap));
try { sessionStorage.setItem(BADGE_KEY, JSON.stringify({ t: Date.now(), n })); } catch {   }
return n;
}
export function clearMonitorBadgeCache() {
try { sessionStorage.removeItem(BADGE_KEY); } catch {   }
}
