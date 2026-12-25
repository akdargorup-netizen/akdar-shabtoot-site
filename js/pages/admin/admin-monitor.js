import {
fetchMonitor, saveLimits, purgeNow, fetchJobs, runJob, setMediaMode, probeHosts, clearMonitorBadgeCache,
} from '../../shared/admin-monitor.js';
import { evaluate, limitsFrom } from '../../shared/monitor-logic.js';
import { escapeHtml } from '../../shared/sanitize.js';
import { renderIcons } from '../../shared/icons.js';
import { showToast } from '../../shared/toast.js';
import { confirmAction } from '../../shared/admin-ui.js';
import { logAdminAction } from '../../shared/admin-activity.js';
const SUPABASE_DASH = 'https://supabase.com/dashboard/project/rtgrkugcokqxseedzunr';
const ERR_TEXT = {
'no-token': 'سجّل دخول الإدارة أولًا',
timeout: 'انتهت المهلة — جرّب تاني',
not_allowed: 'هذه الصفحة للمالك فقط',
unauthorized: 'الجلسة منتهية أو الحساب ليس مالكًا',
'token-not-configured': 'سر GITHUB_DISPATCH_TOKEN غير مضبوط في Supabase',
'github-error': 'GitHub رفض الطلب — راجع صلاحيات التوكن',
'too-fast': 'انتظر لحظات قبل تكرار نفس الإجراء',
'network-error': 'تعذّر الوصول إلى GitHub',
};
const _errText = (e) => ERR_TEXT[e?.code] || (e?.message ? String(e.message).slice(0, 120) : 'حصل خطأ غير متوقع');
const JOB_LABEL = { 'refresh-mirror': 'تجديد المرآة', 'quota-check': 'فحص الحصص', 'db-backup': 'نسخة احتياطية', keepalive: 'منع الإيقاف' };
let _state = { snap: null, hosts: null, config: null, jobs: null, jobsError: null, result: null };
let _busy = false;
export function renderAdminMonitor() {
return `
    <section class="page admin-monitor-page">

      <div class="admin-content-toolbar">
        <p>
          صحة النظام في مكان واحد: الحصص والاستضافات والمهام، وتنبيه عند اقتراب أي حد،
          ومعه الإجراء السريع. الأرقام الحية تُقرأ من الخادم لحظة فتح الصفحة.
        </p>
      </div>

      <div class="admin-group">
        <div class="admin-group__label-row">
          <span class="admin-group__label">الملخص</span>
          <button class="btn btn--secondary btn--sm" id="mon-refresh">حدّث</button>
        </div>
        <div id="mon-banner" class="mon-banner" aria-live="polite">قاعدين نجمع القياسات...</div>
        <div id="mon-alerts" class="mon-alerts"></div>
      </div>

      <div class="admin-group">
        <div class="admin-group__label-row"><span class="admin-group__label">الحصص والاستهلاك</span></div>
        <div id="mon-metrics" class="mon-metrics"></div>
        <div id="mon-users" class="settings-list"></div>
      </div>

      <div class="admin-group">
        <div class="admin-group__label-row"><span class="admin-group__label">نقل البيانات (Egress) وحدود الخطة</span></div>
        <p class="admin-section-note">
          Supabase لا تتيح رقم Egress لأي تطبيق، فأدخله بنفسك من
          <a href="${SUPABASE_DASH}" target="_blank" rel="noopener noreferrer">لوحة Supabase</a>
          (Organization ← Usage). نذكّرك إن مرّ عليه أكثر من 7 أيام.
        </p>
        <form id="mon-egress-form" class="mon-form" autocomplete="off">
          <label class="mon-field">
            <span>Egress الحالي (GB)</span>
            <input id="mon-egress" type="number" inputmode="decimal" min="0" step="0.01" placeholder="مثال: 1.8">
          </label>
          <button class="btn btn--primary btn--sm" type="submit">احفظ</button>
        </form>
        <details class="mon-details">
          <summary>حدود خطتك (عدّلها عند الترقية)</summary>
          <form id="mon-limits-form" class="mon-form mon-form--grid" autocomplete="off">
            <label class="mon-field"><span>حد Egress (GB)</span><input name="egress_limit_gb" type="number" min="1" step="1"></label>
            <label class="mon-field"><span>حد القاعدة (MB)</span><input name="db_limit_mb" type="number" min="1" step="1"></label>
            <label class="mon-field"><span>حد الملفات (MB)</span><input name="storage_limit_mb" type="number" min="1" step="1"></label>
            <label class="mon-field"><span>حد النشطين شهريًا</span><input name="mau_limit" type="number" min="1" step="1"></label>
            <button class="btn btn--primary btn--sm" type="submit">احفظ الحدود</button>
          </form>
        </details>
      </div>

      <div class="admin-group">
        <div class="admin-group__label-row"><span class="admin-group__label">الاستضافات</span></div>
        <div id="mon-hosts" class="settings-list"></div>
      </div>

      <div class="admin-group">
        <div class="admin-group__label-row"><span class="admin-group__label">مهام GitHub</span></div>
        <div id="mon-jobs" class="settings-list"></div>
        <p class="admin-section-note" id="mon-jobs-note"></p>
      </div>

      <div class="admin-group">
        <div class="admin-group__label-row"><span class="admin-group__label">إجراءات سريعة</span></div>
        <div class="settings-list">
          <div class="settings-item mon-action" style="cursor:default">
            <div class="settings-content">
              <h4>وضع طوارئ الصور</h4>
              <p id="mon-media-state">قاعدين نفحص الوضع الحالي...</p>
              <p class="mon-action__note">يوقف خدمة الصور والصوت من Supabase (أكبر مستهلك للـEgress) ويعتمد على المضيفات الثلاثة. الصور التي ليست في المرآة تتعطل مؤقتًا. يصل التغيير للأجهزة خلال نحو 15 دقيقة.</p>
            </div>
            <button class="btn btn--secondary btn--sm" id="mon-media-toggle" disabled>—</button>
          </div>
          <div class="settings-item mon-action" style="cursor:default">
            <div class="settings-content">
              <h4>تنظيف المحتوى المؤرشف القديم</h4>
              <p>يحذف ما انتهت مدة احتفاظه (مع مهلة الأمان) فورًا بدل انتظار تنظيف الأحد. لا يمسّ ما حددتَه «مُستعاد».</p>
              <p class="mon-action__note" id="mon-purge-result"></p>
            </div>
            <button class="btn btn--secondary btn--sm" id="mon-purge">نظّف الآن</button>
          </div>
        </div>
      </div>

    </section>
  `;
}
export async function initAdminMonitor() {
const page = document.querySelector('.admin-monitor-page');
if (!page) return;
page.querySelector('#mon-refresh')?.addEventListener('click', () => _loadAll(page));
page.querySelector('#mon-egress-form')?.addEventListener('submit', (e) => { e.preventDefault(); _saveEgress(page); });
page.querySelector('#mon-limits-form')?.addEventListener('submit', (e) => { e.preventDefault(); _saveLimitsForm(page); });
page.querySelector('#mon-purge')?.addEventListener('click', () => _doPurge(page));
page.querySelector('#mon-media-toggle')?.addEventListener('click', () => _toggleMedia(page));
page.addEventListener('click', (e) => {
const b = e.target.closest('[data-mon-act]');
if (b) _dispatchAct(page, b.getAttribute('data-mon-act'), b);
});
renderIcons?.();
await _loadAll(page);
}
async function _loadAll(page) {
if (_busy) return;
_busy = true;
const btn = page.querySelector('#mon-refresh');
if (btn) btn.disabled = true;
_state = { snap: null, hosts: null, config: null, jobs: null, jobsError: null, result: null, snapError: null };
await Promise.all([
fetchMonitor().then((s) => { _state.snap = s; }).catch((e) => { _state.snapError = e; }),
probeHosts().then((r) => { _state.hosts = r.hosts; _state.config = r.config; }).catch(() => { _state.hosts = []; }),
fetchJobs().then((j) => { _state.jobs = j; }).catch((e) => { _state.jobsError = e; }),
]);
_busy = false;
if (btn) btn.disabled = false;
_render(page);
}
function _render(page) {
const { snap, snapError } = _state;
const banner = page.querySelector('#mon-banner');
if (!snap) {
banner.className = 'mon-banner mon-banner--crit';
banner.textContent = `ما قدرنا نقرأ القياسات: ${_errText(snapError)}`;
page.querySelector('#mon-alerts').innerHTML = '';
page.querySelector('#mon-metrics').innerHTML = '';
page.querySelector('#mon-users').innerHTML = '';
_renderHosts(page);
_renderJobs(page);
_renderMedia(page);
return;
}
const result = evaluate(snap, {
hosts: (_state.hosts || []).map((h) => ({ name: h.name, state: h.state, ms: h.ms })),
jobs: _state.jobs || [],
});
_state.result = result;
const act = result.alerts.filter((a) => a.level === 'warn' || a.level === 'crit').length;
banner.className = `mon-banner mon-banner--${result.level}`;
banner.textContent = result.level === 'ok'
? 'كل شيء بخير — لا حدّ قريب.'
: `${act} ${act === 1 ? 'تنبيه' : 'تنبيهات'} تحتاج نظرك${result.level === 'crit' ? ' — فيها خطر' : ''}.`;
page.querySelector('#mon-alerts').innerHTML = result.alerts.map((a) => `
    <div class="mon-alert mon-alert--${a.level}">
      <h4>${escapeHtml(a.title)}</h4>
      <p>${escapeHtml(a.hint)}</p>
      ${a.actions?.length ? `<div class="mon-alert__actions">${a.actions.map((x) => {
const attr = escapeHtml(x.act);
return `<button class="btn btn--secondary btn--sm" data-mon-act="${attr}">${escapeHtml(x.label)}</button>`;
}).join('')}</div>` : ''}
    </div>`).join('');
page.querySelector('#mon-metrics').innerHTML = result.metrics
.filter((m) => m.key !== 'hosts')
.map((m) => `
      <div class="mon-metric mon-metric--${m.level}">
        <div class="mon-metric__head"><span>${escapeHtml(m.label)}</span><strong>${m.pct == null ? '—' : `${m.pct}%`}</strong></div>
        <div class="mon-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${m.pct == null ? 0 : Math.min(100, m.pct)}" aria-label="${escapeHtml(m.label)}">
          <span style="width:${m.pct == null ? 0 : Math.min(100, m.pct)}%"></span>
        </div>
        <div class="mon-metric__foot"><bdi dir="ltr">${escapeHtml(m.value)}</bdi> من <bdi dir="ltr">${escapeHtml(m.limit)}</bdi>${m.note ? ` · ${escapeHtml(m.note)}` : ''}${m.stale ? ' · الرقم قديم' : ''}</div>
      </div>`).join('');
_renderUsers(page, snap);
const man = snap.manual || {};
const lim = limitsFrom(man);
const eg = page.querySelector('#mon-egress');
if (eg && document.activeElement !== eg) eg.value = man.egress_gb ?? '';
const form = page.querySelector('#mon-limits-form');
if (form) for (const k of ['egress_limit_gb', 'db_limit_mb', 'storage_limit_mb', 'mau_limit']) {
const el = form.elements[k];
if (el && document.activeElement !== el) el.value = lim[k];
}
_renderHosts(page);
_renderJobs(page);
_renderMedia(page);
renderIcons?.();
}
function _row(title, sub, right = '') {
return `<div class="settings-item" style="cursor:default"><div class="settings-content"><h4>${title}</h4>${sub ? `<p>${sub}</p>` : ''}</div>${right}</div>`;
}
function _renderUsers(page, snap) {
const u = snap.users || {};
const p = snap.push || {};
const ai = snap.ai_today || {};
const rows = [
_row('الحسابات', `${Number(u.total) || 0} إجمالًا · ${Number(u.real) || 0} حساب Google · ${Number(u.anonymous) || 0} جلسة مجهولة`),
_row('جدد آخر 7 أيام', `${Number(u.new7_real) || 0} حساب · ${Number(u.new7_anon) || 0} مجهول`),
_row('اشتراكات الإشعارات', `${Number(p.total) || 0} جهاز · ${Number(p.with_owner) || 0} منها مربوطة بحساب (تصلها الإشعارات الشخصية)`),
_row('رسائل واردة جديدة', `${Number(snap.inbox_new) || 0} تنتظر المراجعة`),
_row('المساعد اليوم', ai.ask != null ? `${Number(ai.ask) || 0} إجابة · ${Number(ai.route) || 0} توجيه · ${Number(ai.cache_hit) || 0} من الكاش` : 'لا استعمال مسجَّل اليوم'),
_row('آخر تنظيف تلقائي', snap.purge_last?.start_time ? `${_ago(snap.purge_last.start_time)} — ${snap.purge_last.status === 'succeeded' ? 'نجح' : snap.purge_last.status === 'failed' ? 'فشل' : escapeHtml(String(snap.purge_last.status || ''))}` : 'غير معروف (pg_cron غير مفعّل أو لم يعمل بعد)'),
];
page.querySelector('#mon-users').innerHTML = rows.join('');
}
function _stateChip(state) {
const map = { ok: ['تعمل', 'ok'], slow: ['بطيئة', 'warn'], down: ['لا تستجيب', 'crit'] };
const [t, c] = map[state] || ['—', 'ok'];
return `<span class="mon-chip mon-chip--${c}">${t}</span>`;
}
function _renderHosts(page) {
const box = page.querySelector('#mon-hosts');
const hosts = _state.hosts || [];
if (!hosts.length) { box.innerHTML = _row('لا نتيجة', 'تعذّر فحص المضيفات من هذا الجهاز.'); return; }
box.innerHTML = hosts.map((h) => _row(
escapeHtml(h.name),
h.state === 'down' ? escapeHtml(h.why || '') : `<bdi dir="ltr">${h.ms} ms</bdi>${typeof h.v === 'number' ? ` · إعداد <bdi dir="ltr">v${h.v}</bdi>` : ''}`,
_stateChip(h.state),
)).join('');
}
function _ago(iso) {
const t = Date.parse(iso || '');
if (!Number.isFinite(t)) return 'غير معروف';
const m = Math.max(0, Math.round((Date.now() - t) / 60000));
if (m < 1) return 'قبل لحظات';
if (m < 60) return `قبل ${m} دقيقة`;
const h = Math.round(m / 60);
if (h < 24) return `قبل ${h} ساعة`;
return `قبل ${Math.round(h / 24)} يوم`;
}
function _renderJobs(page) {
const box = page.querySelector('#mon-jobs');
const note = page.querySelector('#mon-jobs-note');
note.textContent = '';
if (_state.jobsError) {
box.innerHTML = _row('حالة المهام غير متاحة', escapeHtml(_errText(_state.jobsError)));
box.innerHTML += Object.entries(JOB_LABEL).map(([job, label]) =>
_row(escapeHtml(label), '', `<button class="btn btn--secondary btn--sm" data-mon-act="run:${job}">شغّل</button>`)).join('');
return;
}
const jobs = _state.jobs || [];
const denied = jobs.length && jobs.every((j) => j.state === 'denied');
box.innerHTML = jobs.map((j) => {
const runnable = Object.prototype.hasOwnProperty.call(JOB_LABEL, j.job);
let sub = 'لا تفاصيل';
let chip = '';
if (j.state === 'none') sub = 'لم تعمل بعد';
else if (j.state === 'ok') {
const done = j.status === 'completed';
const okRun = done && j.conclusion === 'success';
chip = `<span class="mon-chip mon-chip--${!done ? 'warn' : okRun ? 'ok' : (j.conclusion === 'cancelled' ? 'warn' : 'crit')}">${!done ? 'تعمل الآن' : okRun ? 'نجحت' : (j.conclusion === 'cancelled' ? 'أُلغيت' : 'فشلت')}</span>`;
sub = _ago(j.updated_at);
}
const run = runnable ? `<button class="btn btn--secondary btn--sm" data-mon-act="run:${j.job}">شغّل</button>` : '';
return _row(escapeHtml(j.label || j.job), escapeHtml(sub), `${chip}${run}`);
}).join('');
if (denied) {
note.textContent = 'لعرض آخر تشغيل أضف لتوكن GITHUB_DISPATCH_TOKEN صلاحية Actions: Read-only (Fine-grained token). أزرار التشغيل تعمل بدونها.';
}
}
function _renderMedia(page) {
const stateEl = page.querySelector('#mon-media-state');
const btn = page.querySelector('#mon-media-toggle');
const cfg = _state.config;
if (!cfg) { stateEl.textContent = 'تعذّر قراءة الوضع الحالي (لا مضيف يستجيب).'; btn.disabled = true; btn.textContent = '—'; return; }
const off = cfg.media === 'off';
stateEl.innerHTML = off
? `الوضع الحالي: <strong>طوارئ</strong> — Supabase لا يخدم الصور (إعداد <bdi dir="ltr">v${cfg.v}</bdi>)`
: `الوضع الحالي: <strong>عادي</strong> — المضيفات أولًا وSupabase احتياط (إعداد <bdi dir="ltr">v${cfg.v}</bdi>)`;
btn.disabled = false;
btn.dataset.next = off ? 'auto' : 'off';
btn.textContent = off ? 'عُد للوضع العادي' : 'فعّل الطوارئ';
}
async function _dispatchAct(page, act, btn) {
if (!act) return;
if (act === 'purge') return _doPurge(page, btn);
if (act === 'media-off') return _toggleMedia(page, 'off', btn);
if (act.startsWith('run:')) return _doRun(page, act.slice(4), btn);
if (act.startsWith('open:')) {
const url = act.slice(5);
if (/^https:\/\/github\.com\//.test(url)) window.open(url, '_blank', 'noopener,noreferrer');
}
}
async function _withBusy(btn, fn) {
if (btn) btn.disabled = true;
try { return await fn(); } finally { if (btn) btn.disabled = false; }
}
async function _doRun(page, job, btn) {
if (!Object.prototype.hasOwnProperty.call(JOB_LABEL, job)) return;
const label = JOB_LABEL[job];
const ok = await confirmAction({ title: `تشغيل «${label}»؟`, message: 'سيبدأ التشغيل على GitHub الآن، وتظهر النتيجة هنا بعد دقائق.', confirmLabel: 'شغّل' });
if (!ok) return;
await _withBusy(btn, async () => {
try {
await runJob(job);
showToast(`بدأ تشغيل «${label}» — حدّث بعد دقيقتين`, 'success');
logAdminAction('تشغيل مهمة', label);
setTimeout(() => fetchJobs().then((j) => { _state.jobs = j; _state.jobsError = null; _render(page); }).catch(() => {}), 8000);
} catch (e) { showToast(`ما تم: ${_errText(e)}`, 'error'); }
});
}
async function _toggleMedia(page, forced, btn) {
const trigger = btn || page.querySelector('#mon-media-toggle');
const next = forced || trigger?.dataset.next;
if (next !== 'auto' && next !== 'off') return;
const ok = await confirmAction({
title: next === 'off' ? 'تفعيل وضع طوارئ الصور؟' : 'العودة للوضع العادي؟',
message: next === 'off'
? 'سيتوقف Supabase عن خدمة الصور والصوت لتوفير Egress. الصور غير الموجودة في المرآة قد لا تظهر لحين العودة للوضع العادي. يصل التغيير للأجهزة خلال نحو 15 دقيقة من اكتمال النشر.'
: 'ستعود الصور تُخدَم من المضيفات أولًا وSupabase احتياطًا. يصل التغيير للأجهزة خلال نحو 15 دقيقة.',
confirmLabel: next === 'off' ? 'فعّل الطوارئ' : 'عُد للعادي',
danger: next === 'off',
});
if (!ok) return;
await _withBusy(trigger, async () => {
try {
await setMediaMode(next);
showToast('أُرسل الطلب — ينشر GitHub المرآة الآن (دقائق)، ثم يصل الأجهزة', 'success');
logAdminAction('وضع الصور', next === 'off' ? 'طوارئ' : 'عادي');
} catch (e) { showToast(`ما تم: ${_errText(e)}`, 'error'); }
});
}
async function _doPurge(page, btn) {
const trigger = btn || page.querySelector('#mon-purge');
const ok = await confirmAction({
title: 'تنظيف المؤرشف الآن؟',
message: 'يُحذف نهائيًا كل ما انتهت مدة احتفاظه ومهلة الأمان. لا رجعة فيه (النسخة الاحتياطية الأسبوعية هي الاحتياط).',
confirmLabel: 'نظّف', danger: true,
});
if (!ok) return;
await _withBusy(trigger, async () => {
try {
const r = await purgeNow();
const total = r && typeof r === 'object' ? Object.values(r).reduce((a, b) => a + (Number(b) || 0), 0) : 0;
const detail = r && typeof r === 'object'
? Object.entries(r).filter(([, v]) => Number(v) > 0).map(([k, v]) => `${k}: ${v}`).join(' · ') : '';
page.querySelector('#mon-purge-result').textContent = total ? `اتحذف ${total} عنصر (${detail})` : 'ما في شيء محتاج تنظيف.';
showToast(total ? `اتحذف ${total} عنصر` : 'ما في شيء محتاج تنظيف', 'success');
logAdminAction('تنظيف المؤرشف (مركز المراقبة)', String(total));
clearMonitorBadgeCache();
fetchMonitor().then((s) => { _state.snap = s; _render(page); }).catch(() => {});
} catch (e) { showToast(`ما تم: ${_errText(e)}`, 'error'); }
});
}
async function _saveEgress(page) {
const input = page.querySelector('#mon-egress');
const v = Number(String(input.value).replace(',', '.'));
if (input.value === '' || !Number.isFinite(v) || v < 0 || v > 100000) { showToast('اكتب رقمًا صحيحًا بالجيجابايت', 'error'); return; }
const btn = page.querySelector('#mon-egress-form button[type="submit"]');
await _withBusy(btn, async () => {
try {
const man = await saveLimits({ egress_gb: v });
if (_state.snap) _state.snap.manual = man;
clearMonitorBadgeCache();
showToast('اتحفظ رقم Egress', 'success');
_render(page);
} catch (e) { showToast(`ما اتحفظ: ${_errText(e)}`, 'error'); }
});
}
async function _saveLimitsForm(page) {
const form = page.querySelector('#mon-limits-form');
const payload = {};
for (const k of ['egress_limit_gb', 'db_limit_mb', 'storage_limit_mb', 'mau_limit']) {
const v = Number(form.elements[k].value);
if (!Number.isFinite(v) || v <= 0) { showToast('الحدود لازم تكون أرقامًا أكبر من صفر', 'error'); return; }
payload[k] = v;
}
const btn = form.querySelector('button[type="submit"]');
await _withBusy(btn, async () => {
try {
const man = await saveLimits(payload);
if (_state.snap) _state.snap.manual = man;
clearMonitorBadgeCache();
showToast('اتحفظت حدود الخطة', 'success');
logAdminAction('حدود الخطة (مركز المراقبة)', '');
_render(page);
} catch (e) { showToast(`ما اتحفظت: ${_errText(e)}`, 'error'); }
});
}
