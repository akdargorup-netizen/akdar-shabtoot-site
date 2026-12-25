export const WARN_PCT = 70;
export const CRIT_PCT = 90;
export const EGRESS_STALE_DAYS = 7;
export const JOB_STALE_DAYS = { 'refresh-mirror': 3, 'quota-check': 3, 'db-backup': 10, keepalive: 6 };
export const DEFAULT_LIMITS = {
egress_limit_gb: 5,
db_limit_mb: 500,
storage_limit_mb: 1024,
mau_limit: 50000,
};
const MB = 1024 * 1024;
const GB = 1024 * MB;
export function pctOf(value, limit) {
const v = Number(value), l = Number(limit);
if (!Number.isFinite(v) || !Number.isFinite(l) || l <= 0 || v < 0) return null;
return Math.round((v / l) * 1000) / 10;
}
export function levelOf(pct) {
if (pct == null) return 'unknown';
if (pct >= CRIT_PCT) return 'crit';
if (pct >= WARN_PCT) return 'warn';
return 'ok';
}
const _rank = { unknown: 0, ok: 0, warn: 1, crit: 2 };
export const worst = (a, b) => (_rank[b] > _rank[a] ? b : a);
export function fmtBytes(n) {
const v = Number(n) || 0;
if (v >= GB) return `${(v / GB).toFixed(2)} GB`;
if (v >= MB) return `${(v / MB).toFixed(1)} MB`;
if (v >= 1024) return `${Math.round(v / 1024)} KB`;
return `${v} B`;
}
export function limitsFrom(manual) {
const m = manual || {};
const pick = (k) => (Number(m[k]) > 0 ? Number(m[k]) : DEFAULT_LIMITS[k]);
return {
egress_limit_gb: pick('egress_limit_gb'),
db_limit_mb: pick('db_limit_mb'),
storage_limit_mb: pick('storage_limit_mb'),
mau_limit: pick('mau_limit'),
};
}
const daysSince = (iso, now) => {
const t = Date.parse(iso || '');
return Number.isFinite(t) ? (now - t) / 86400000 : Infinity;
};
export function evaluate(snap, { hosts = null, jobs = null, now = Date.now() } = {}) {
const s = snap || {};
const limits = limitsFrom(s.manual);
const users = s.users || {};
const metrics = [];
const alerts = [];
const addMetric = (m) => { metrics.push(m); return m; };
const alert = (a) => alerts.push(a);
const dbLimit = limits.db_limit_mb * MB;
const dbPct = pctOf(s.db_bytes, dbLimit);
const dbLevel = levelOf(dbPct);
addMetric({ key: 'db', label: 'قاعدة البيانات', value: fmtBytes(s.db_bytes), limit: fmtBytes(dbLimit), pct: dbPct, level: dbLevel });
if (dbLevel !== 'ok' && dbLevel !== 'unknown') {
alert({
key: 'db', level: dbLevel,
title: `قاعدة البيانات ${dbPct}% من حدها`,
hint: 'نظّف المحتوى المؤرشف القديم الآن، وراجع «لوحة الاستهلاك» لمعرفة أكبر الجداول. إن تكرر فارفع الخطة.',
actions: [{ act: 'purge', label: 'تنظيف المؤرشف الآن' }],
});
}
const stLimit = limits.storage_limit_mb * MB;
const stPct = pctOf(s.storage_bytes, stLimit);
const stLevel = levelOf(stPct);
addMetric({ key: 'storage', label: 'الملفات (الصور)', value: fmtBytes(s.storage_bytes), limit: fmtBytes(stLimit), pct: stPct, level: stLevel, note: `${Number(s.storage_files) || 0} ملف` });
if (stLevel !== 'ok' && stLevel !== 'unknown') {
alert({
key: 'storage', level: stLevel,
title: `الملفات ${stPct}% من حدها`,
hint: 'احذف الصور غير المستخدمة من «لوحة الاستهلاك»، ويتحوّل الفائض تلقائيًا إلى مشروع التخزين الثاني إن كان مفعّلًا.',
actions: [],
});
}
const manual = s.manual || {};
const egressEntered = Number.isFinite(Number(manual.egress_gb)) && manual.egress_gb !== undefined && manual.egress_gb !== null && manual.egress_gb !== '';
const egPct = egressEntered ? pctOf(manual.egress_gb, limits.egress_limit_gb) : null;
const egStale = egressEntered && daysSince(manual.egress_updated_at, now) > EGRESS_STALE_DAYS;
const egLevel = egressEntered ? levelOf(egPct) : 'unknown';
addMetric({
key: 'egress', label: 'نقل البيانات (Egress)',
value: egressEntered ? `${Number(manual.egress_gb)} GB` : 'لم يُدخَل',
limit: `${limits.egress_limit_gb} GB`, pct: egPct, level: egLevel, manual: true,
stale: !!egStale, updatedAt: manual.egress_updated_at || null,
});
if (egLevel === 'warn' || egLevel === 'crit') {
alert({
key: 'egress', level: egLevel,
title: `نقل البيانات ${egPct}% من حده`,
hint: 'فعّل «وضع طوارئ الصور» ليتوقف Supabase عن خدمة الصور والصوت، وهي أكبر استهلاك. وإن استمر الارتفاع فرقّ الخطة.',
actions: [{ act: 'media-off', label: 'وضع طوارئ الصور' }],
});
}
if (!egressEntered || egStale) {
alert({
key: 'egress-stale', level: 'info',
title: !egressEntered ? 'لم تُدخل رقم Egress بعد' : `رقم Egress قديم (${Math.floor(daysSince(manual.egress_updated_at, now))} يومًا)`,
hint: 'Supabase لا تتيح هذا الرقم للتطبيق. افتح Dashboard ← Usage وأدخل Egress الحالي أدناه.',
actions: [],
});
}
const active = (Number(users.active30_real) || 0) + (Number(users.active30_anon) || 0);
const mauPct = pctOf(active, limits.mau_limit);
const mauLevel = levelOf(mauPct);
addMetric({ key: 'mau', label: 'النشطون (30 يومًا)', value: String(active), limit: String(limits.mau_limit), pct: mauPct, level: mauLevel, note: `${Number(users.active30_real) || 0} حساب · ${Number(users.active30_anon) || 0} مجهول` });
if (mauLevel === 'warn' || mauLevel === 'crit') {
alert({ key: 'mau', level: mauLevel, title: `النشطون ${mauPct}% من حد خطتك`, hint: 'قارب الحد الشهري للمستخدمين النشطين. راجع الخطة قبل بلوغه.', actions: [] });
}
if (Number(users.signup_cap) > 0) {
const capPct = pctOf(users.real, users.signup_cap);
const capLevel = levelOf(capPct);
addMetric({ key: 'signup', label: 'سقف حسابات التسجيل', value: String(Number(users.real) || 0), limit: String(users.signup_cap), pct: capPct, level: capLevel });
if (capLevel === 'warn' || capLevel === 'crit') {
alert({ key: 'signup', level: capLevel, title: `الحسابات ${capPct}% من سقف التسجيل`, hint: 'عند بلوغ السقف يتحوّل الجدد إلى Firebase تلقائيًا (إن فعّلت خطاف التسجيل).', actions: [] });
}
}
if (Array.isArray(hosts) && hosts.length) {
const down = hosts.filter((h) => h.state === 'down');
const slow = hosts.filter((h) => h.state === 'slow');
let level = 'ok';
if (down.length === hosts.length) level = 'crit';
else if (down.length) level = 'warn';
else if (slow.length) level = 'warn';
addMetric({ key: 'hosts', label: 'الاستضافات', value: `${hosts.length - down.length}/${hosts.length} تعمل`, pct: null, level, hosts });
if (down.length) {
alert({
key: 'hosts', level,
title: `${down.map((h) => h.name).join('، ')} لا ${down.length > 1 ? 'تستجيب' : 'يستجيب'}`,
hint: down.length === hosts.length
? 'لا مضيف يرد من جهازك. تحقق من اتصالك أولًا. إن كان سليمًا فالمشكلة عامة.'
: 'التطبيق يتحوّل تلقائيًا للمضيفات الباقية. جدّد المرآة لتتأكد أن المحتوى منشور على الجميع.',
actions: down.length === hosts.length ? [] : [{ act: 'run:refresh-mirror', label: 'تجديد المرآة' }],
});
}
}
if (Array.isArray(jobs)) {
for (const j of jobs) {
if (j.state !== 'ok') continue;
const failed = j.status === 'completed' && j.conclusion && j.conclusion !== 'success' && j.conclusion !== 'cancelled';
const staleMax = JOB_STALE_DAYS[j.job];
const stale = staleMax && j.status === 'completed' && daysSince(j.updated_at, now) > staleMax;
const canRun = ['refresh-mirror', 'quota-check', 'db-backup', 'keepalive'].includes(j.job);
if (failed) {
alert({
key: `job-${j.job}`, level: 'warn',
title: `«${j.label}» فشلت في آخر تشغيل`,
hint: 'افتح التشغيل وراجع السبب. قد يكون سرًّا ناقصًا أو حصة منتهية.',
actions: [...(canRun ? [{ act: `run:${j.job}`, label: 'أعد التشغيل' }] : []), { act: `open:${j.url || ''}`, label: 'افتح السجل' }],
});
} else if (stale) {
alert({
key: `job-stale-${j.job}`, level: 'warn',
title: `«${j.label}» لم تعمل منذ ${Math.floor(daysSince(j.updated_at, now))} يومًا`,
hint: 'المهمة المجدولة متأخرة عن موعدها. شغّلها الآن وتحقق من Actions.',
actions: canRun ? [{ act: `run:${j.job}`, label: 'شغّلها الآن' }] : [],
});
}
}
}
if (s.purge_last && s.purge_last.status && s.purge_last.status !== 'succeeded') {
alert({ key: 'purge', level: 'warn', title: 'آخر تنظيف تلقائي لم ينجح', hint: 'شغّل التنظيف يدويًا وراجع إعداد pg_cron في Supabase.', actions: [{ act: 'purge', label: 'تنظيف الآن' }] });
}
const order = { crit: 0, warn: 1, info: 2 };
alerts.sort((a, b) => order[a.level] - order[b.level]);
const level = alerts.some((a) => a.level === 'crit') ? 'crit' : alerts.some((a) => a.level === 'warn') ? 'warn' : 'ok';
return { metrics, alerts, level, limits };
}
export function badgeCount(result) {
return (result?.alerts || []).filter((a) => a.level === 'warn' || a.level === 'crit').length;
}
