/* ==========================================================================
   utils.js — Shared helpers, date/age math, Arabic labels, toast & confirm
   ========================================================================== */
(function (global) {
  'use strict';

  const STP = (global.STP = global.STP || {});

  const AVATAR_GRADIENTS = [
    'linear-gradient(135deg,#0f766e,#14b8a6)',
    'linear-gradient(135deg,#0284c7,#38bdf8)',
    'linear-gradient(135deg,#4f46e5,#818cf8)',
    'linear-gradient(135deg,#d97706,#fbbf24)',
    'linear-gradient(135deg,#be123c,#fb7185)',
    'linear-gradient(135deg,#047857,#34d399)',
    'linear-gradient(135deg,#7c3aed,#a78bfa)',
    'linear-gradient(135deg,#0e7490,#22d3ee)',
  ];

  function uid(prefix = 'id') {
    const rand = Math.random().toString(36).slice(2, 8);
    return `${prefix}_${Date.now().toString(36)}_${rand}`;
  }

  function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function shiftDateISO(iso, days) {
    const d = iso ? new Date(iso + 'T12:00:00') : new Date();
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function parseDateFlexible(raw) {
    if (raw === null || raw === undefined || raw === '') return null;
    if (raw instanceof Date && !isNaN(raw.getTime())) {
      const y = raw.getFullYear();
      const m = String(raw.getMonth() + 1).padStart(2, '0');
      const d = String(raw.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    // Excel serial number support (days since 1899-12-30)
    if (typeof raw === 'number' && raw > 1000 && raw < 80000) {
      const utc = new Date(Date.UTC(1899, 11, 30) + Math.round(raw) * 86400000);
      const y = utc.getUTCFullYear();
      const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
      const d = String(utc.getUTCDate()).padStart(2, '0');
      return isValidYMD(y, +m, +d) ? `${y}-${m}-${d}` : null;
    }

    let s = String(raw).trim();
    if (!s) return null;
    // Normalize Arabic-Indic digits to Western digits
    s = s.replace(/[٠-٩]/g, (ch) => '٠١٢٣٤٥٦٧٨٩'.indexOf(ch));
    // Numeric string that looks like Excel serial date
    if (/^\d{5}(\.\d+)?$/.test(s)) {
      const num = parseFloat(s);
      if (num > 10000 && num < 80000) return parseDateFlexible(num);
    }

    // YYYY-MM-DD or YYYY/MM/DD
    let m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
    if (m) {
      const y = +m[1], mo = +m[2], d = +m[3];
      if (isValidYMD(y, mo, d)) return formatYMD(y, mo, d);
      return null;
    }

    // DD/MM/YYYY or DD-MM-YYYY
    m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
    if (m) {
      let d = +m[1], mo = +m[2], y = +m[3];
      // If month > 12 and day <= 12, swap
      if (mo > 12 && d <= 12) { const tmp = d; d = mo; mo = tmp; }
      if (isValidYMD(y, mo, d)) return formatYMD(y, mo, d);
      return null;
    }

    // ISO timestamp fallback
    const parsed = new Date(s);
    if (!isNaN(parsed.getTime())) {
      const y = parsed.getFullYear(), mo = parsed.getMonth() + 1, d = parsed.getDate();
      if (y >= 1950 && y <= 2100 && isValidYMD(y, mo, d)) return formatYMD(y, mo, d);
    }
    return null;
  }

  function isValidYMD(y, m, d) {
    if (y < 1950 || y > 2050 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  function formatYMD(y, m, d) {
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function calcAge(dobISO) {
    if (!dobISO) return null;
    const parsed = parseDateFlexible(dobISO);
    if (!parsed) return null;
    const [y, m, d] = parsed.split('-').map(Number);
    const now = new Date();
    let age = now.getFullYear() - y;
    const dm = now.getMonth() + 1 - m;
    if (dm < 0 || (dm === 0 && now.getDate() < d)) age--;
    return age >= 0 && age < 120 ? age : null;
  }

  function formatArabicDate(iso) {
    if (!iso) return '—';
    const d = iso.length === 10 ? new Date(iso + 'T12:00:00') : new Date(iso);
    if (isNaN(d.getTime())) return iso;
    try {
      return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(d);
    } catch {
      return iso;
    }
  }

  function formatArabicDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    try {
      return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(d);
    } catch {
      return d.toLocaleString();
    }
  }

  function nowLocalDateTimeInput() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatNum(val, decimals = 1) {
    const n = Number(val);
    if (!Number.isFinite(n)) return '0';
    return Number.isInteger(n) ? String(n) : n.toFixed(decimals).replace(/\.0$/, '');
  }

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'ط';
    if (parts.length === 1) return parts[0].slice(0, 2);
    return parts[0][0] + ' ' + parts[parts.length - 1][0];
  }

  function avatarBg(seed) {
    const s = String(seed || '');
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return AVATAR_GRADIENTS[h % AVATAR_GRADIENTS.length];
  }

  function renderAvatar(student, size = 'md', editable = false) {
    const cls = `avatar avatar-${size}${editable ? ' avatar-editable' : ''}`;
    const inner = student.photo
      ? `<img src="${esc(student.photo)}" alt="${esc(student.name)}" loading="lazy" />`
      : `<span>${esc(initials(student.name))}</span>`;
    const overlay = editable
      ? `<div class="avatar-overlay" title="تغيير الصورة">${STP.icon('camera')}</div>`
      : '';
    const bgStyle = student.photo ? '' : ` style="background:${avatarBg(student.id || student.name)}"`;
    return `<div class="${cls}"${bgStyle}${editable ? ` data-action="capture-photo" data-student-id="${esc(student.id)}"` : ''}>${inner}${overlay}</div>`;
  }

  function gradeStatus(pct) {
    if (pct === null || pct === undefined || !Number.isFinite(pct)) {
      return { label: 'بلا درجات', cls: 'badge-slate' };
    }
    if (pct >= 90) return { label: 'ممتاز', cls: 'badge-green' };
    if (pct >= 80) return { label: 'جيد جداً', cls: 'badge-teal' };
    if (pct >= 70) return { label: 'جيد', cls: 'badge-blue' };
    if (pct >= 60) return { label: 'مقبول', cls: 'badge-amber' };
    return { label: 'يحتاج متابعة', cls: 'badge-red' };
  }

  const ATTENDANCE_META = {
    present: { label: 'حاضر', short: 'ح', cls: 'badge-green', activeCls: 'active-present' },
    absent: { label: 'غائب', short: 'غ', cls: 'badge-red', activeCls: 'active-absent' },
    excused: { label: 'بعذر', short: 'ع', cls: 'badge-blue', activeCls: 'active-excused' },
    late: { label: 'متأخر', short: 'ت', cls: 'badge-amber', activeCls: 'active-late' },
  };

  function truncateUid(u) {
    if (!u) return '';
    return u.length <= 12 ? u : `${u.slice(0, 6)}…${u.slice(-4)}`;
  }

  function normalizeText(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/[\u064B-\u065F]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function debounce(fn, ms = 180) {
    let t = null;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), ms);
    };
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 300);
  }

  function pulseElement(el) {
    if (!el) return;
    el.classList.remove('num-pop');
    void el.offsetWidth;
    el.classList.add('num-pop');
  }

  // Toast notifications
  function toast(message, type = 'success', duration = 3400) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const iconName =
      type === 'error' ? 'alertTriangle' :
      type === 'warning' ? 'alertTriangle' :
      type === 'info' ? 'info' : 'checkCircle';
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `${STP.icon(iconName)}<div style="flex:1">${esc(message)}</div>`;
    container.appendChild(el);
    setTimeout(() => {
      el.classList.add('leaving');
      setTimeout(() => el.remove(), 220);
    }, duration);
  }

  // Accessible Confirmation Dialog returning Promise<boolean>
  function confirmDialog({ title = 'تأكيد الإجراء', message = '', confirmText = 'تأكيد', cancelText = 'إلغاء', danger = false }) {
    return new Promise((resolve) => {
      const root = document.getElementById('confirm-root');
      const dialog = document.getElementById('confirm-dialog');
      if (!root || !dialog) {
        resolve(window.confirm(`${title}\n${message}`));
        return;
      }

      dialog.innerHTML = `
        <div class="modal-header">
          <h3>${STP.icon(danger ? 'alertTriangle' : 'info')}<span>${esc(title)}</span></h3>
          <button class="icon-btn sm" data-confirm-cancel aria-label="إغلاق">${STP.icon('x')}</button>
        </div>
        <div class="modal-body">
          <p style="margin:0;color:var(--text-secondary);font-size:0.92rem;line-height:1.6">${esc(message)}</p>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary btn-sm" data-confirm-cancel>${esc(cancelText)}</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-sm" data-confirm-ok>${esc(confirmText)}</button>
        </div>
      `;

      root.classList.remove('hidden');
      root.setAttribute('aria-hidden', 'false');

      const cleanup = (val) => {
        root.classList.add('hidden');
        root.setAttribute('aria-hidden', 'true');
        document.removeEventListener('keydown', onKey);
        resolve(val);
      };

      const onKey = (e) => {
        if (e.key === 'Escape') cleanup(false);
      };
      document.addEventListener('keydown', onKey);

      dialog.querySelectorAll('[data-confirm-cancel]').forEach((b) => b.addEventListener('click', () => cleanup(false)));
      root.querySelector('[data-cancel-confirm]').onclick = () => cleanup(false);
      dialog.querySelector('[data-confirm-ok]').addEventListener('click', () => cleanup(true));
      setTimeout(() => dialog.querySelector('[data-confirm-ok]')?.focus(), 40);
    });
  }

  // Firebase Auth Arabic error mapping
  function firebaseAuthErrorArabic(err) {
    const code = err?.code || '';
    const map = {
      'auth/invalid-email': 'البريد الإلكتروني غير صالح.',
      'auth/user-disabled': 'تم تعطيل هذا الحساب.',
      'auth/user-not-found': 'لا يوجد حساب مرتبط بهذا البريد الإلكتروني.',
      'auth/wrong-password': 'كلمة المرور غير صحيحة.',
      'auth/invalid-credential': 'بيانات الدخول غير صحيحة. تأكد من البريد الإلكتروني وكلمة المرور.',
      'auth/email-already-in-use': 'هذا البريد الإلكتروني مسجل مسبقاً.',
      'auth/weak-password': 'كلمة المرور ضعيفة (يفضل 6 أحرف على الأقل).',
      'auth/popup-closed-by-user': 'تم إغلاق نافذة تسجيل الدخول قبل الإكمال.',
      'auth/popup-blocked': 'تم حظر النافذة المنبثقة من المتصفح. اسمح بالنوافذ المنبثقة وأعد المحاولة.',
      'auth/unauthorized-domain': 'هذا النطاق غير مضاف في Authorized Domains داخل Firebase Console.',
      'auth/network-request-failed': 'تعذر الاتصال بالشبكة. تحقق من اتصال الإنترنت.',
      'auth/too-many-requests': 'محاولات كثيرة متتالية. انتظر قليلاً ثم أعد المحاولة.',
      'auth/operation-not-allowed': 'طريقة تسجيل الدخول هذه غير مفعّلة في Firebase Authentication.',
      'auth/invalid-api-key': 'مفتاح API Key غير صالح. تحقق من إعدادات Firebase.',
    };
    return map[code] || (err?.message ? `خطأ في المصادقة: ${err.message}` : 'حدث خطأ غير متوقع أثناء تسجيل الدخول.');
  }

  Object.assign(STP, {
    uid,
    esc,
    todayISO,
    shiftDateISO,
    parseDateFlexible,
    calcAge,
    formatArabicDate,
    formatArabicDateTime,
    nowLocalDateTimeInput,
    formatNum,
    initials,
    avatarBg,
    renderAvatar,
    gradeStatus,
    ATTENDANCE_META,
    truncateUid,
    normalizeText,
    debounce,
    downloadBlob,
    pulseElement,
    toast,
    confirmDialog,
    firebaseAuthErrorArabic,
  });
})(window);
