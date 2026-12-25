import { onAuthChange, signInWithGoogle, signOut, deleteMyAccount, updateDisplayName, getCurrentUser, preloadGoogleSignIn, isOwner } from '../data/auth.js';
import { openConfirm } from '../shared/confirm-modal.js';
import { showToast } from '../shared/toast.js';
import { renderIcons } from '../shared/icons.js';
import { staffBadge } from '../shared/staff-badge.js';
import { getStaffRole } from '../data/admin-auth.js';
import { escapeHtml } from '../shared/sanitize.js';
import { fetchStaticJson } from '../data/hosts.js';
import { getBlockedUsers, unblockUser } from '../shared/user-blocks.js';
function bindAvatarFallback(root) {
const img = root && root.querySelector('.profile-header__avatar-img');
if (!img) return;
const fallback = () => {
const box = img.parentElement;
if (!box) return;
box.innerHTML = '<i data-lucide="user-round"></i>';
renderIcons();
};
img.addEventListener('error', fallback, { once: true });
if (img.complete && img.naturalWidth === 0) fallback();
}
function renderProfileHeaderInner(user) {
const loggedIn = user && !user.isAnonymous;
const avatar = user?.photoURL
? `<img src="${escapeHtml(user.photoURL)}" alt="" class="profile-header__avatar-img" data-img-skip referrerpolicy="no-referrer" decoding="async" />`
: `<i data-lucide="user-round"></i>`;
const rawName = loggedIn ? (user.displayName || '') : '';
const name    = escapeHtml(rawName);
const nameCls = rawName.length > 18 ? ' profile-header__name--long' : '';
const handle  = '';
const authBtn = loggedIn
? `
      <div class="profile-header__actions">
        <button class="profile-header__btn profile-header__btn--icon" data-auth-toggle="edit-name" type="button" aria-label="تعديل الاسم" title="تعديل الاسم"><i data-icon="pencil"></i></button>
        <button class="profile-header__btn profile-header__btn--icon profile-header__btn--signout" data-auth-toggle="signout" type="button" aria-label="تسجيل الخروج" title="تسجيل الخروج"><i data-icon="log-out"></i></button>
        <button class="profile-header__btn profile-header__btn--danger" data-auth-toggle="delete-account" type="button"><span>حذف حسابي</span><i data-icon="trash-2"></i></button>
      </div>
    `
: `<button class="profile-header__signin" data-auth-toggle="signin" type="button">تسجيل الدخول بحساب Google</button>`;
return `
    <div class="profile-header__cover" aria-hidden="true"></div>
    <div class="profile-header__avatar" aria-hidden="true">${avatar}</div>
    ${loggedIn ? `<p class="profile-header__name${nameCls}"><span class="profile-header__name-text">${name}</span>${staffBadge(getStaffRole())}</p>` : ''}
    ${handle}
    ${authBtn}
  `;
}
export function renderSettings() {
return `
    <section class="page settings-page">

      <!-- ── رأس الملف الشخصي ── -->
      <div class="profile-header" id="profile-header">
        ${renderProfileHeaderInner(null)}
      </div>

      <!-- ── العرض ── -->
      <div class="appearance-section-label">العرض</div>
      <section class="settings-list">

        <div class="settings-item" data-action="appearance" style="cursor:pointer">
          <div class="settings-icon"><span data-icon="moon"></span></div>
          <div class="settings-content">
            <h4>المظهر والخطوط</h4>
            <p>الثيم وحجم الخط</p>
          </div>
          <span data-icon="chevron-left" style="color:var(--text-muted)"></span>
        </div>

      </section>

      <!-- ── الرسائل ── -->
      <div class="appearance-section-label">الرسائل</div>
      <section class="settings-list">

        <div class="settings-item" data-action="settings-notifications" style="cursor:pointer">
          <div class="settings-icon"><span data-icon="bell"></span></div>
          <div class="settings-content">
            <h4>الرسائل</h4>
            <p>تحكّم في تصنيفات الإشعارات التي توصل ليك</p>
          </div>
          <span data-icon="chevron-left" style="color:var(--text-muted)"></span>
        </div>

      </section>

      <!-- ── المجتمع ── -->
      <div class="appearance-section-label">المجتمع</div>
      <section class="settings-list">

        <div class="settings-item" data-action="contribute" style="cursor:pointer">
          <div class="settings-icon"><span data-icon="book-open"></span></div>
          <div class="settings-content">
            <h4>المساهمات</h4>
            <p>صور وقصص ومعلومات وأفكار</p>
          </div>
          <span data-icon="chevron-left" style="color:var(--text-muted)"></span>
        </div>

        <div class="settings-item" data-action="report-error" style="cursor:pointer">
          <div class="settings-icon"><span data-icon="flag"></span></div>
          <div class="settings-content">
            <h4>الإبلاغ عن خطأ</h4>
            <p>شاركنا لو لاحظت غلطة</p>
          </div>
          <span data-icon="chevron-left" style="color:var(--text-muted)"></span>
        </div>

        <div class="settings-item" data-blocked-users style="cursor:pointer">
          <div class="settings-icon"><span data-icon="ban"></span></div>
          <div class="settings-content">
            <h4>الأعضاء المحظورون</h4>
            <p>أعضاء أخفيت مشاركاتهم — تقدر ترجّعهم</p>
          </div>
          <span data-icon="chevron-left" style="color:var(--text-muted)"></span>
        </div>

      </section>

      <!-- ── معلومات إضافية ── -->
      <div class="appearance-section-label">معلومات إضافية</div>
      <section class="settings-list">

        <a class="settings-item" href="https://akdar-shabtoot.web.app/privacy.html" target="_blank" rel="noopener" style="cursor:pointer;text-decoration:none;color:inherit">
          <div class="settings-icon"><span data-icon="shield-check"></span></div>
          <div class="settings-content">
            <h4>سياسة الخصوصية</h4>
            <p>ما نجمعه من بيانات وكيف تحذفها</p>
          </div>
          <span data-icon="chevron-left" style="color:var(--text-muted)"></span>
        </a>

        <div class="settings-item" data-community-rules style="cursor:pointer">
          <div class="settings-icon"><span data-icon="scroll-text"></span></div>
          <div class="settings-content">
            <h4>قواعد المجتمع</h4>
            <p>ما يُسمح وما لا يُسمح في التعليقات والمشاركات</p>
          </div>
          <span data-icon="chevron-left" style="color:var(--text-muted)"></span>
        </div>


        <div class="settings-item" data-action="share-app" style="cursor:pointer">
          <div class="settings-icon"><span data-icon="share-2"></span></div>
          <div class="settings-content">
            <h4>مشاركة التطبيق</h4>
            <p>وصّل التطبيق لأهل البلد</p>
          </div>
          <span data-icon="chevron-left" style="color:var(--text-muted)"></span>
        </div>

        <div class="settings-item" data-play-update style="cursor:pointer;display:none">
          <div class="settings-icon"><span data-icon="download"></span></div>
          <div class="settings-content">
            <h4>التحقق من التحديثات</h4>
            <p data-play-update-sub>تأكد أنك على آخر إصدار</p>
          </div>
          <span data-icon="chevron-left" style="color:var(--text-muted)"></span>
        </div>

        <div class="settings-item" data-action="about-app" style="cursor:pointer">
          <div class="settings-icon"><span data-icon="info"></span></div>
          <div class="settings-content">
            <h4>عن التطبيق</h4>
            <p>الفكرة، الرعاية، والمساهمون</p>
          </div>
          <span data-icon="chevron-left" style="color:var(--text-muted)"></span>
        </div>

      </section>

      <!-- ── تذييل ── -->
      <section class="settings-footer">
        <p class="app-name">أخضر شبتوت بحري</p>
        <p class="about-footer__copy">© 2027 جميع الحقوق محفوظة</p>
        <p class="app-version" id="app-version-line">نسخة أولية 1.0</p>
      </section>

    </section>
  `;
}
async function mirrorHealthLines() {
const ago = (iso) => {
const ms = Date.now() - Date.parse(iso);
if (!(ms >= 0)) return 'تاريخ غير معروف';
const h = Math.floor(ms / 3600000);
if (h < 1) return 'قبل أقل من ساعة';
if (h < 48) return h === 1 ? 'قبل ساعة' : h === 2 ? 'قبل ساعتين' : `قبل ${h} ${h <= 10 ? 'ساعات' : 'ساعة'}`;
const d = Math.floor(h / 24);
return `قبل ${d} ${d <= 10 ? 'أيام' : 'يومًا'}${ms > 8 * 86400000 ? ' ⚠ قديمة' : ''}`;
};
const lines = [];
try {
const [h, feed] = await Promise.all([
fetchStaticJson('content/mirror/_health.json', { timeoutMs: 6000, validate: (d) => d?.v === 1 && d.tables && typeof d.tables === 'object' }),
fetchStaticJson('content/feed-snapshot.json', { timeoutMs: 6000, validate: (d) => d?.version === 1 }),
]);
if (h) {
const entries = Object.entries(h.tables);
const bad = entries.filter(([, v]) => v?.kept);
lines.push(`المرآة: آخر تصدير ${ago(h.exportedAt)}`);
lines.push(entries.filter(([, v]) => !v?.kept).map(([t, v]) => `${t} ${v?.rows ?? 0}`).join(' · '));
for (const [t, v] of bad) lines.push(`⚠ ${t}: بقي القديم (${v.rows ?? 0} صفًا) — ${v.why || 'تعذّر التصدير'}`);
} else {
lines.push('المرآة: ما في ملف صحة منشور (يظهر بعد أول نشر بهذه النسخة، أو المضيف ما ردّ).');
}
if (feed) {
const n = feed.collections?.news?.docs?.length ?? 0;
const e = feed.collections?.events?.docs?.length ?? 0;
lines.push(`اللقطة: ${e} فعالية · ${n} خبر — ${ago(feed.exportedAt)}`);
}
} catch { lines.push('تعذّرت قراءة صحة المرآة.'); }
return lines.filter(Boolean);
}
function bindOwnerDiagnostics(el) {
if (!el || el.dataset.diagBound) return;
el.dataset.diagBound = '1';
let taps = 0, timer = null;
el.addEventListener('click', async () => {
taps += 1;
clearTimeout(timer);
timer = setTimeout(() => { taps = 0; }, 2500);
if (taps < 7) return;
taps = 0;
if (!isOwner()) return;
let line = 'ما في أي خطأ إرسال مسجّل.';
try {
const e = JSON.parse(localStorage.getItem('akdar_last_send_error_v1') || 'null');
if (e) {
const when = new Date(Number(e.at || 0)).toLocaleString('ar-EG');
line = `${e.code}${e.kind ? ` (${e.kind})` : ''}${e.msg ? ` — ${e.msg}` : ''} · ${when}`;
}
} catch {   }
const health = await mirrorHealthLines();
const copy = await openConfirm({
title: 'تشخيص (للمالك)',
message: `<span dir="ltr" style="display:block;text-align:left;word-break:break-word">${escapeHtml(line)}</span>`
+ `<span dir="rtl" style="display:block;margin-top:12px;text-align:right;word-break:break-word;line-height:1.9">${health.map(escapeHtml).join('<br>')}</span>`,
confirmLabel: 'نسخ', cancelLabel: 'إغلاق', icon: 'info',
});
if (copy) {
try { await navigator.clipboard.writeText([line, ...health].join('\n')); showToast('اتنسخ', 'success'); } catch {   }
}
});
}
async function fillVersionLine() {
const el = document.getElementById('app-version-line');
if (!el) return;
bindOwnerDiagnostics(el);
try {
const res = await fetch('./service-worker.js', { cache: 'no-store' });
const m = /CACHE_VERSION\s*=\s*['"]shabtoot-v(\d+)['"]/.exec((await res.text()).slice(0, 4000));
if (!m) return;
const digits = (v) => String(v).replace(/\D/g, '');
const parts = [`الإصدار <bdi dir="ltr">1.v${digits(m[1])}</bdi>`];
try {
const last = JSON.parse(localStorage.getItem('akdar_ota_last_v1') || 'null');
if (last && last.ok === false && Date.now() - Number(last.at || 0) < 24 * 3600 * 1000) parts.push('<bdi>⚠</bdi>');
} catch {   }
const html = parts.join(' · ');
if (document.getElementById('app-version-line') === el) el.innerHTML = html;
} catch {   }
}
function openBlockedUsers() {
const backdrop = document.createElement('div');
backdrop.className = 'overlay-backdrop overlay-backdrop--center';
const draw = () => {
const list = getBlockedUsers();
backdrop.innerHTML = `
      <div class="modal modal--center" role="dialog" aria-modal="true" aria-label="الأعضاء المحظورون">
        <div class="modal__handle"></div>
        <div class="modal__body" style="text-align:right;max-height:60vh;overflow:auto">
          <h3 class="modal__title">الأعضاء المحظورون</h3>
          ${list.length ? list.map(u => `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--border, rgba(128,128,128,.25))">
              <span>${escapeHtml(u.name || 'عضو')}</span>
              <button type="button" class="btn btn--secondary btn--sm" data-unblock="${escapeHtml(u.uid)}">إلغاء الحظر</button>
            </div>`).join('') : '<p>ما في أعضاء محظورين.</p>'}
        </div>
        <div class="modal__footer"><button type="button" class="btn btn--ghost btn--full" data-close>إغلاق</button></div>
      </div>`;
};
draw();
backdrop.addEventListener('click', e => {
const un = e.target.closest('[data-unblock]');
if (un) { unblockUser(un.dataset.unblock); showToast('اتفتح الحظر', 'success'); draw(); return; }
if (e.target === backdrop || e.target.closest('[data-close]')) backdrop.remove();
});
document.body.appendChild(backdrop);
}
let _notifHandler = null;
let _authUnsub     = null;
export function initSettings() {
preloadGoogleSignIn();
fillVersionLine();
import('../shared/play-update.js').then((m) => {
if (!m.isPlayBuild()) return;
const row = document.querySelector('[data-play-update]');
if (row) row.style.display = '';
}).catch(() => {});
if (_notifHandler) {
document.removeEventListener('click', _notifHandler);
_notifHandler = null;
}
if (_authUnsub) {
_authUnsub();
_authUnsub = null;
}
_notifHandler = function (e) {
if (e.target.closest('[data-play-update]')) {
const sub = document.querySelector('[data-play-update-sub]');
if (sub) sub.textContent = 'جارٍ التحقق…';
import('../shared/play-update.js').then(async (m) => {
const r = await m.manualCheck();
if (sub) sub.textContent = r === 'available' ? 'يتوفر إصدار جديد — اضغط «حدّث الآن» في الشريط' : r === 'latest' ? 'أنت على آخر إصدار ✓' : 'تعذّر التحقق الآن، جرّب لاحقًا';
}).catch(() => { if (sub) sub.textContent = 'تعذّر التحقق الآن، جرّب لاحقًا'; });
return;
}
if (e.target.closest('[data-blocked-users]')) { openBlockedUsers(); return; }
if (e.target.closest('[data-community-rules]')) { import('../shared/terms-gate.js').then(m => m.showRules()); return; }
const authBtn = e.target.closest('[data-auth-toggle]');
if (authBtn) {
const action = authBtn.dataset.authToggle;
if (action === 'signin') signInWithGoogle();
else if (action === 'signout') {
openConfirm({
title: 'تسجيل الخروج',
message: 'متأكد إنك داير تسجّل خروجك من حسابك؟',
confirmLabel: 'تسجيل الخروج',
cancelLabel: 'إلغاء',
danger: true,
icon: 'log-out',
}).then(confirmed => {
if (confirmed) signOut();
});
}
else if (action === 'delete-account') {
openConfirm({
title: 'حذف حسابي',
message: 'سيُحذف حسابك وكل ما كتبته (الأفكار والتعليقات والتصويتات والمناسبات والرسائل) نهائيًا، ولا يمكن التراجع. متأكد؟',
confirmLabel: 'احذف حسابي نهائيًا',
cancelLabel: 'إلغاء',
danger: true,
icon: 'trash-2',
}).then(async confirmed => {
if (!confirmed) return;
const r = await deleteMyAccount();
if (r.ok) showToast('تم حذف حسابك وبياناتك', 'success');
else if (r.error === 'owner') showToast('حساب المالك لا يُحذف من هنا. تواصل مع المطور.', 'error');
else if (r.error === 'network') showToast('الحذف يحتاج إنترنت. تأكد من الاتصال وجرّب مرة ثانية.', 'error');
else showToast(`ما اكتمل الحذف. جرّب بعد شوية، ولو تكرر راسل الإدارة.${isOwner() ? ` [${r.code || ''} ${r.detail || ''}]` : ''}`, 'error', 7000);
});
}
else if (action === 'edit-name') {
const current = getCurrentUser();
const name = (window.prompt('اكتب الاسم الداير يظهر لأهل البلد:', current?.displayName || '') || '').trim();
if (name) updateDisplayName(name);
}
return;
}
};
document.addEventListener('click', _notifHandler);
_authUnsub = onAuthChange((user) => {
const header = document.getElementById('profile-header');
if (!header) return;
header.innerHTML = renderProfileHeaderInner(user);
renderIcons();
bindAvatarFallback(header);
});
}
(function () {
if (localStorage.getItem('vision-enhanced') === 'true') {
document.documentElement.setAttribute('data-vision', 'enhanced');
}
})();
