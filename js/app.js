/* ==========================================================================
   app.js — Application Bootstrap, Navigation Shell & Reactive Wiring
   ========================================================================== */
(function (global) {
  'use strict';

  const STP = (global.STP = global.STP || {});

  const NAV_ITEMS = [
    { id: 'students', label: 'الطلاب', shortLabel: 'الطلاب', icon: 'users', subtitle: 'إدارة قوائم الطلاب والصور والملفات الفردية' },
    { id: 'attendance', label: 'الحضور', shortLabel: 'الحضور', icon: 'calendarCheck', subtitle: 'تسجيل الحضور اليومي ومتابعة نسب الالتزام' },
    { id: 'grades', label: 'الدرجات', shortLabel: 'الدرجات', icon: 'award', subtitle: 'التقويم المستمر والأنشطة الخارجية بنظام البنود المرنة' },
    { id: 'behavior', label: 'السلوك', shortLabel: 'السلوك', icon: 'sparkles', subtitle: 'الملاحظات الإيجابية والمخالفات ودليل السلوك المرن' },
    { id: 'excel', label: 'الاستيراد والتصدير', shortLabel: 'Excel', icon: 'fileSpreadsheet', subtitle: 'استيراد وتصدير قوائم الطلاب والتقارير بصيغة .xlsx / .csv' },
    { id: 'settings', label: 'الإعدادات', shortLabel: 'الإعدادات', icon: 'settings', subtitle: 'حساب المعلم، المزامنة السحابية (Firebase) والنسخ الاحتياطي' },
  ];

  function renderNav() {
    const sidebarNav = document.getElementById('sidebar-nav');
    const mobileNav = document.getElementById('mobile-nav');
    const active = STP.store.ui.activeView;
    const stCount = STP.store.state.students.length;
    const logCount = STP.store.state.behaviorLogs.length;

    sidebarNav.innerHTML = NAV_ITEMS.map((item) => {
      const badge = item.id === 'students' ? stCount : item.id === 'behavior' ? logCount : null;
      return `
        <button type="button" class="nav-item ${active === item.id ? 'active' : ''}" data-nav="${item.id}" aria-current="${active === item.id ? 'page' : 'false'}">
          <span class="nav-icon">${STP.icon(item.icon)}</span>
          <span>${item.label}</span>
          ${badge !== null ? `<span class="nav-badge tabular">${badge}</span>` : ''}
        </button>`;
    }).join('');

    mobileNav.innerHTML = NAV_ITEMS.map((item) => `
      <button type="button" class="mobile-nav-item ${active === item.id ? 'active' : ''}" data-nav="${item.id}">
        ${STP.icon(item.icon)}
        <span>${item.shortLabel}</span>
      </button>
    `).join('');

    document.querySelectorAll('[data-nav]').forEach((btn) =>
      btn.addEventListener('click', () => {
        navigate(btn.dataset.nav);
        closeMobileSidebar();
      })
    );
  }

  function updateChrome() {
    const active = NAV_ITEMS.find((n) => n.id === STP.store.ui.activeView) || NAV_ITEMS[0];
    document.getElementById('page-title').textContent = active.label;
    document.getElementById('page-subtitle').textContent = active.subtitle;

    // Sidebar counts
    document.getElementById('sidebar-students-count').textContent = `${STP.store.state.students.length} طالب`;
    document.getElementById('sidebar-classes-count').textContent = `${STP.store.getClasses().length} صف`;

    // Sync indicators
    const st = STP.store.sync.status;
    const labelMap = {
      online: { label: 'متصل', sub: STP.store.sync.email || 'متزامن سحابياً' },
      pending: { label: 'مزامنة معلقة', sub: 'جارٍ الحفظ / بانتظار الاتصال' },
      signedout: { label: 'غير مسجل الدخول', sub: 'اضغط لتسجيل الدخول' },
      local: { label: 'محلي فقط', sub: 'حفظ تلقائي على الجهاز' },
    };
    const info = labelMap[st] || labelMap.local;

    const dot = document.getElementById('sidebar-sync-dot');
    dot.className = `sync-dot ${st}`;
    document.getElementById('sidebar-sync-label').textContent = info.label;
    document.getElementById('sidebar-sync-sub').textContent = info.sub;

    const pill = document.getElementById('quick-sync-pill');
    pill.className = `status-pill ${st}`;
    pill.querySelector('.status-label').textContent = info.label;

    // Demo banner
    const demoBanner = document.getElementById('demo-banner');
    demoBanner.classList.toggle('hidden', !STP.store.state.meta?.isDemo);

    renderNav();
  }

  function renderActiveView() {
    const container = document.getElementById('view-container');
    if (!container) return;
    const viewFn = STP.views[STP.store.ui.activeView] || STP.views.students;
    viewFn(container);
    if (STP.store.ui.drawerStudentId) {
      STP.ui.renderProfileDrawer();
    }
  }

  function navigate(viewId) {
    if (!STP.views[viewId]) return;
    STP.store.ui.activeView = viewId;
    window.location.hash = viewId;
    updateChrome();
    renderActiveView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openMobileSidebar() {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sidebar-backdrop').classList.remove('hidden');
  }

  function closeMobileSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-backdrop').classList.add('hidden');
  }

  async function bootstrap() {
    // Hydrate static chrome icons
    document.getElementById('menu-toggle-btn').innerHTML = STP.icon('menu');
    document.getElementById('sidebar-close-btn').innerHTML = STP.icon('x');
    document.getElementById('sidebar-sync-icon').innerHTML = STP.icon('chevronLeft');
    document.getElementById('quick-catalog-icon').innerHTML = STP.icon('sliders');
    document.getElementById('quick-add-icon').innerHTML = STP.icon('plus');

    // Bind chrome buttons
    document.getElementById('menu-toggle-btn').addEventListener('click', openMobileSidebar);
    document.getElementById('sidebar-close-btn').addEventListener('click', closeMobileSidebar);
    document.getElementById('sidebar-backdrop').addEventListener('click', closeMobileSidebar);

    document.getElementById('quick-add-student-btn').addEventListener('click', () => STP.ui.openStudentModal());
    document.getElementById('quick-catalog-btn').addEventListener('click', () => STP.ui.openCatalogModal());
    document.getElementById('quick-sync-pill').addEventListener('click', () => navigate('settings'));
    document.getElementById('sidebar-sync-card').addEventListener('click', () => navigate('settings'));
    document.getElementById('sidebar-sync-card').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('settings'); }
    });

    document.getElementById('demo-import-btn').addEventListener('click', () => navigate('excel'));
    document.getElementById('demo-clear-btn').addEventListener('click', async () => {
      const ok = await STP.confirmDialog({
        title: 'مسح البيانات التجريبية',
        message: 'هل تريد مسح الصف التجريبي والبدء بدفتر فارغ لإضافة أو استيراد طلابك؟',
        confirmText: 'مسح والبدء من جديد',
        danger: true,
      });
      if (!ok) return;
      await STP.store.clearAllData();
      STP.toast('تم مسح البيانات التجريبية. يمكنك الآن إضافة طلابك أو استيراد Excel.', 'success');
    });

    // Respect initial hash route if present
    const hash = window.location.hash.replace('#', '');
    if (hash && STP.views[hash]) {
      STP.store.ui.activeView = hash;
    }

    // Subscribe to reactive store updates
    STP.store.subscribe((reason) => {
      if (reason === 'grade-cell' || reason === 'attendance') {
        // Keep focus & scroll smooth; only update lightweight chrome
        return;
      }
      if (reason === 'sync') {
        updateChrome();
        return;
      }
      updateChrome();
      renderActiveView();
    });

    // Quick keyboard shortcut: "/" focuses search input when not typing
    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) {
        const searchEl = document.getElementById('global-view-search');
        if (searchEl) {
          e.preventDefault();
          searchEl.focus();
        }
      }
    });

    try {
      await STP.store.init();
    } catch (err) {
      console.error('Store init error:', err);
      STP.store.state = STP.buildDemoState();
    }
    updateChrome();
    renderActiveView();
  }

  STP.navigate = navigate;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window);
