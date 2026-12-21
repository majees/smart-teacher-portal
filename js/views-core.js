/* ==========================================================================
   views-core.js — Students, Attendance, and Dynamic Two-Group Grading Views
   ========================================================================== */
(function (global) {
  'use strict';

  const STP = (global.STP = global.STP || {});

  function renderClassFilterChips(onSelect) {
    const classes = STP.store.getClasses();
    const cur = STP.store.ui.selectedClass;
    const allCount = STP.store.state.students.length;
    const counts = {};
    STP.store.state.students.forEach((s) => {
      counts[s.className] = (counts[s.className] || 0) + 1;
    });

    return `
      <div class="chip-row" role="tablist" aria-label="تصفية حسب الصف">
        <button type="button" class="chip ${cur === 'ALL' ? 'active' : ''}" data-class-chip="ALL">
          <span>الكل</span><span class="chip-count">${allCount}</span>
        </button>
        ${classes
          .map(
            (c) => `
          <button type="button" class="chip ${cur === c ? 'active' : ''}" data-class-chip="${STP.esc(c)}">
            <span>${STP.esc(c)}</span><span class="chip-count">${counts[c] || 0}</span>
          </button>`
          )
          .join('')}
      </div>
    `;
  }

  function bindClassChips(container, callback) {
    container.querySelectorAll('[data-class-chip]').forEach((btn) =>
      btn.addEventListener('click', () => {
        STP.store.ui.selectedClass = btn.dataset.classChip;
        callback();
      })
    );
  }

  function renderSearchBox(placeholder = 'ابحث باسم الطالب أو الصف...') {
    const q = STP.store.ui.searchQuery || '';
    return `
      <div class="search-box">
        <span class="search-icon">${STP.icon('search')}</span>
        <input type="search" class="input" id="global-view-search" value="${STP.esc(q)}" placeholder="${STP.esc(placeholder)}" autocomplete="off" />
        ${q ? `<button type="button" class="search-clear" id="search-clear-btn" aria-label="مسح البحث">${STP.icon('x')}</button>` : ''}
      </div>
    `;
  }

  // =========================================================================
  // 1. STUDENTS VIEW
  // =========================================================================
  function renderStudentsView(container) {
    const allStudents = STP.store.state.students;
    const students = STP.store.getFilteredStudents();
    const classes = STP.store.getClasses();
    const display = STP.store.ui.studentsDisplay || 'grid';

    // Aggregate KPIs
    let gradeSum = 0, gradeCount = 0, attSum = 0, attCount = 0;
    allStudents.forEach((s) => {
      const g = STP.store.getGradeSummary(s.id);
      if (g.pct !== null) { gradeSum += g.pct; gradeCount++; }
      const a = STP.store.getAttendanceSummary(s.id);
      if (a.rate !== null) { attSum += a.rate; attCount++; }
    });
    const avgGrade = gradeCount > 0 ? `${Math.round((gradeSum / gradeCount) * 10) / 10}%` : '—';
    const avgAtt = attCount > 0 ? `${Math.round(attSum / attCount)}%` : '—';

    container.innerHTML = `
      <div class="view-enter">
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-icon teal">${STP.icon('users')}</div>
            <div class="stat-info">
              <div class="stat-value">${allStudents.length}</div>
              <div class="stat-label">إجمالي الطلاب</div>
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-icon blue">${STP.icon('layers')}</div>
            <div class="stat-info">
              <div class="stat-value">${classes.length}</div>
              <div class="stat-label">الصفوف والشعب</div>
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-icon green">${STP.icon('calendarCheck')}</div>
            <div class="stat-info">
              <div class="stat-value">${avgAtt}</div>
              <div class="stat-label">متوسط نسبة الحضور</div>
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-icon amber">${STP.icon('award')}</div>
            <div class="stat-info">
              <div class="stat-value">${avgGrade}</div>
              <div class="stat-label">متوسط الدرجات العام</div>
            </div>
          </div>
        </div>

        <div class="toolbar">
          <div class="toolbar-group" style="flex:1;min-width:220px">
            ${renderSearchBox()}
          </div>
          <div class="toolbar-group">
            <div style="display:inline-flex;background:var(--surface-muted);padding:3px;border-radius:10px;border:1px solid var(--border)">
              <button type="button" class="icon-btn sm ${display === 'grid' ? 'bordered' : ''}" data-display="grid" title="عرض البطاقات">${STP.icon('grid')}</button>
              <button type="button" class="icon-btn sm ${display === 'table' ? 'bordered' : ''}" data-display="table" title="عرض الجدول">${STP.icon('list')}</button>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="st-view-import-btn">${STP.icon('fileSpreadsheet')}<span>استيراد Excel</span></button>
            <button type="button" class="btn btn-primary btn-sm" id="st-view-add-btn">${STP.icon('userPlus')}<span>إضافة طالب</span></button>
          </div>
        </div>

        <div style="margin-bottom:16px">
          ${renderClassFilterChips()}
        </div>

        ${
          allStudents.length === 0
            ? `<div class="empty-state">
                <div class="empty-state-icon">${STP.icon('users')}</div>
                <h4>لا يوجد طلاب مسجلون بعد</h4>
                <p>ابدأ بإضافة طلابك يدوياً، أو استورد قائمة صف كاملة من ملف Excel (.xlsx / .csv)، أو جرّب البيانات التجريبية.</p>
                <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
                  <button type="button" class="btn btn-primary" id="empty-add-st">${STP.icon('userPlus')}<span>إضافة أول طالب</span></button>
                  <button type="button" class="btn btn-soft" id="empty-import-st">${STP.icon('fileSpreadsheet')}<span>استيراد Excel</span></button>
                  <button type="button" class="btn btn-secondary" id="empty-demo-st">${STP.icon('sparkles')}<span>تحميل بيانات تجريبية</span></button>
                </div>
              </div>`
            : students.length === 0
            ? `<div class="empty-state">
                <div class="empty-state-icon">${STP.icon('search')}</div>
                <h4>لا توجد نتائج مطابقة</h4>
                <p>جرّب تعديل كلمة البحث أو اختيار "الكل" من شريط الصفوف.</p>
                <button type="button" class="btn btn-secondary btn-sm" id="reset-filters-btn">إعادة ضبط التصفية</button>
              </div>`
            : display === 'grid'
            ? `<div class="students-grid">
                ${students
                  .map((s) => {
                    const age = STP.calcAge(s.dob);
                    const att = STP.store.getAttendanceSummary(s.id);
                    const gr = STP.store.getGradeSummary(s.id);
                    const bh = STP.store.getBehaviorSummary(s.id);
                    return `
                      <article class="student-card" data-open-profile="${STP.esc(s.id)}">
                        <div class="student-card-top">
                          ${STP.renderAvatar(s, 'lg', true)}
                          <div class="student-card-info">
                            <h4 class="student-card-name">${STP.esc(s.name)}</h4>
                            <div class="student-card-meta">
                              <span class="badge badge-teal">${STP.esc(s.className)}</span>
                              ${age !== null ? `<span>${age} سنة</span>` : ''}
                            </div>
                          </div>
                        </div>

                        <div class="student-card-metrics">
                          <div class="mini-metric">
                            <strong style="color:${att.rate !== null && att.rate < 80 ? 'var(--danger)' : 'var(--success)'}">${att.rate !== null ? `${att.rate}%` : '—'}</strong>
                            <span>الحضور</span>
                          </div>
                          <div class="mini-metric">
                            <strong style="color:var(--primary)">${gr.pct !== null ? `${gr.pct}%` : '—'}</strong>
                            <span>الدرجات</span>
                          </div>
                          <div class="mini-metric">
                            <strong style="color:${bh.netPts > 0 ? 'var(--success)' : bh.netPts < 0 ? 'var(--danger)' : 'var(--text-secondary)'}">${bh.netPts > 0 ? `+${bh.netPts}` : bh.netPts}</strong>
                            <span>السلوك</span>
                          </div>
                        </div>

                        <div class="student-card-actions">
                          <button type="button" class="btn btn-soft btn-xs" data-open-profile="${STP.esc(s.id)}">عرض الملف</button>
                          <div style="display:flex;gap:4px">
                            <button type="button" class="icon-btn sm" data-action="capture-photo" data-student-id="${STP.esc(s.id)}" title="التقاط صورة">${STP.icon('camera')}</button>
                            <button type="button" class="icon-btn sm" data-edit-student="${STP.esc(s.id)}" title="تعديل">${STP.icon('edit')}</button>
                            <button type="button" class="icon-btn sm danger" data-del-student="${STP.esc(s.id)}" title="حذف">${STP.icon('trash')}</button>
                          </div>
                        </div>
                      </article>`;
                  })
                  .join('')}
              </div>`
            : `<div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th class="sticky-col">الطالب</th>
                      <th>الصف</th>
                      <th>تاريخ الميلاد</th>
                      <th>العمر</th>
                      <th style="text-align:center">الحضور</th>
                      <th style="text-align:center">الدرجات</th>
                      <th style="text-align:center">السلوك</th>
                      <th style="text-align:center">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${students
                      .map((s) => {
                        const age = STP.calcAge(s.dob);
                        const att = STP.store.getAttendanceSummary(s.id);
                        const gr = STP.store.getGradeSummary(s.id);
                        const bh = STP.store.getBehaviorSummary(s.id);
                        return `
                          <tr>
                            <td class="sticky-col">
                              <button type="button" class="student-cell-btn" data-open-profile="${STP.esc(s.id)}">
                                ${STP.renderAvatar(s, 'sm', false)}
                                <span class="student-cell-name">${STP.esc(s.name)}</span>
                              </button>
                            </td>
                            <td><span class="badge badge-teal">${STP.esc(s.className)}</span></td>
                            <td>${s.dob ? STP.esc(STP.formatArabicDate(s.dob)) : '—'}</td>
                            <td class="tabular">${age !== null ? `${age} سنة` : '—'}</td>
                            <td style="text-align:center">${att.rate !== null ? `<span class="badge ${att.rate >= 90 ? 'badge-green' : att.rate >= 75 ? 'badge-amber' : 'badge-red'}">${att.rate}%</span>` : '—'}</td>
                            <td style="text-align:center"><span class="badge ${gr.status.cls} tabular">${gr.pct !== null ? `${gr.pct}%` : '—'}</span></td>
                            <td style="text-align:center">
                              <span class="badge badge-green" title="إيجابي">+${bh.posCount}</span>
                              <span class="badge badge-red" title="سلبي">-${bh.negCount}</span>
                            </td>
                            <td style="text-align:center;white-space:nowrap">
                              <button type="button" class="icon-btn sm" data-action="capture-photo" data-student-id="${STP.esc(s.id)}" title="صورة">${STP.icon('camera')}</button>
                              <button type="button" class="icon-btn sm" data-edit-student="${STP.esc(s.id)}" title="تعديل">${STP.icon('edit')}</button>
                              <button type="button" class="icon-btn sm danger" data-del-student="${STP.esc(s.id)}" title="حذف">${STP.icon('trash')}</button>
                            </td>
                          </tr>`;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
        }
      </div>
    `;

    // Events
    const searchInput = container.querySelector('#global-view-search');
    if (searchInput) {
      const debounced = STP.debounce((val) => {
        STP.store.ui.searchQuery = val;
        renderStudentsView(container);
        const inp = container.querySelector('#global-view-search');
        if (inp) { inp.focus(); inp.setSelectionRange(val.length, val.length); }
      }, 150);
      searchInput.addEventListener('input', (e) => debounced(e.target.value));
    }
    container.querySelector('#search-clear-btn')?.addEventListener('click', () => {
      STP.store.ui.searchQuery = '';
      renderStudentsView(container);
    });

    bindClassChips(container, () => renderStudentsView(container));

    container.querySelectorAll('[data-display]').forEach((b) =>
      b.addEventListener('click', () => {
        STP.store.ui.studentsDisplay = b.dataset.display;
        renderStudentsView(container);
      })
    );

    container.querySelector('#st-view-add-btn')?.addEventListener('click', () => STP.ui.openStudentModal());
    container.querySelector('#empty-add-st')?.addEventListener('click', () => STP.ui.openStudentModal());
    container.querySelector('#st-view-import-btn')?.addEventListener('click', () => STP.navigate('excel'));
    container.querySelector('#empty-import-st')?.addEventListener('click', () => STP.navigate('excel'));
    container.querySelector('#empty-demo-st')?.addEventListener('click', () => {
      STP.store.loadDemoData();
      STP.toast('تم تحميل البيانات التجريبية.', 'success');
    });
    container.querySelector('#reset-filters-btn')?.addEventListener('click', () => {
      STP.store.ui.searchQuery = '';
      STP.store.ui.selectedClass = 'ALL';
      renderStudentsView(container);
    });

    container.querySelectorAll('[data-action="capture-photo"]').forEach((el) =>
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        STP.ui.openCameraModal(el.dataset.studentId);
      })
    );

    container.querySelectorAll('[data-edit-student]').forEach((el) =>
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        STP.ui.openStudentModal(el.dataset.editStudent);
      })
    );

    container.querySelectorAll('[data-del-student]').forEach((el) =>
      el.addEventListener('click', async (e) => {
        e.stopPropagation();
        const st = STP.store.state.students.find((s) => s.id === el.dataset.delStudent);
        if (!st) return;
        const ok = await STP.confirmDialog({
          title: 'حذف الطالب',
          message: `هل تريد حذف "${st.name}" وجميع سجلاته نهائياً؟`,
          confirmText: 'حذف',
          danger: true,
        });
        if (!ok) return;
        STP.store.deleteStudent(st.id);
        STP.toast('تم حذف الطالب.', 'info');
      })
    );

    container.querySelectorAll('[data-open-profile]').forEach((el) =>
      el.addEventListener('click', (e) => {
        if (e.target.closest('button[data-action], button[data-edit-student], button[data-del-student], .avatar-editable')) return;
        STP.ui.openProfileDrawer(el.dataset.openProfile, 'grades');
      })
    );
  }

  // =========================================================================
  // 2. ATTENDANCE VIEW
  // =========================================================================
  function renderAttendanceView(container) {
    const dateISO = STP.store.ui.attendanceDate || STP.todayISO();
    const students = STP.store.getFilteredStudents();
    const dayRecords = STP.store.state.attendance[dateISO]?.records || {};

    const countStatus = () => {
      let present = 0, absent = 0, excused = 0, late = 0, unmarked = 0;
      students.forEach((s) => {
        const st = dayRecords[s.id];
        if (st === 'present') present++;
        else if (st === 'absent') absent++;
        else if (st === 'excused') excused++;
        else if (st === 'late') late++;
        else unmarked++;
      });
      return { present, absent, excused, late, unmarked };
    };
    const c = countStatus();

    container.innerHTML = `
      <div class="view-enter">
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-icon green">${STP.icon('checkCircle')}</div>
            <div class="stat-info">
              <div class="stat-value" id="att-cnt-present">${c.present}</div>
              <div class="stat-label">حاضر</div>
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-icon red">${STP.icon('x')}</div>
            <div class="stat-info">
              <div class="stat-value" id="att-cnt-absent">${c.absent}</div>
              <div class="stat-label">غائب</div>
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-icon blue">${STP.icon('info')}</div>
            <div class="stat-info">
              <div class="stat-value" id="att-cnt-excused">${c.excused}</div>
              <div class="stat-label">بعذر</div>
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-icon amber">${STP.icon('clock')}</div>
            <div class="stat-info">
              <div class="stat-value" id="att-cnt-late">${c.late}</div>
              <div class="stat-label">متأخر</div>
            </div>
          </div>
        </div>

        <div class="toolbar">
          <div class="toolbar-group">
            <div class="date-control">
              <button type="button" class="icon-btn sm" id="att-prev-day" title="اليوم السابق">${STP.icon('chevronRight')}</button>
              <input type="date" id="att-date-picker" value="${STP.esc(dateISO)}" aria-label="اختر التاريخ" />
              <button type="button" class="icon-btn sm" id="att-next-day" title="اليوم التالي">${STP.icon('chevronLeft')}</button>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="att-today-btn">اليوم</button>
          </div>

          <div class="toolbar-group">
            ${students.length > 0 ? `
              <button type="button" class="btn btn-success btn-sm" id="att-mark-all-btn">
                ${STP.icon('check')}<span>تحضير الكل حاضر (${students.length})</span>
              </button>` : ''}
          </div>
        </div>

        <div class="toolbar" style="margin-bottom:14px">
          ${renderClassFilterChips()}
          ${renderSearchBox('بحث سريع في قائمة الحضور...')}
        </div>

        ${
          students.length === 0
            ? `<div class="empty-state">
                <div class="empty-state-icon">${STP.icon('calendarCheck')}</div>
                <h4>لا يوجد طلاب لتسجيل حضورهم</h4>
                <p>أضف طلاباً أو عدّل تصفية الصفوف للبدء بتسجيل الحضور ليوم ${STP.esc(STP.formatArabicDate(dateISO))}.</p>
                <button type="button" class="btn btn-primary btn-sm" id="att-goto-students">الانتقال للطلاب</button>
              </div>`
            : `<div class="att-row-list">
                ${students
                  .map((s) => {
                    const status = dayRecords[s.id] || '';
                    const summary = STP.store.getAttendanceSummary(s.id);
                    const rateBadgeCls =
                      summary.rate === null ? 'badge-slate' :
                      summary.rate >= 90 ? 'badge-green' :
                      summary.rate >= 75 ? 'badge-amber' : 'badge-red';
                    return `
                      <div class="att-row" data-att-row="${STP.esc(s.id)}">
                        <div class="att-row-left">
                          ${STP.renderAvatar(s, 'md', false)}
                          <div style="min-width:0;flex:1">
                            <button type="button" class="student-cell-name" data-open-profile="${STP.esc(s.id)}" style="text-align:start">${STP.esc(s.name)}</button>
                            <div class="student-card-meta">
                              <span class="badge badge-teal">${STP.esc(s.className)}</span>
                              <span class="badge ${rateBadgeCls} tabular" data-rate-badge="${STP.esc(s.id)}">
                                نسبة الحضور: ${summary.rate !== null ? `${summary.rate}%` : '—'}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div class="att-pills" role="group" aria-label="حالة حضور ${STP.esc(s.name)}">
                          ${['present', 'absent', 'excused', 'late']
                            .map((k) => {
                              const meta = STP.ATTENDANCE_META[k];
                              const active = status === k ? meta.activeCls : '';
                              return `<button type="button" class="att-pill ${active}" data-set-att="${k}" data-student-id="${STP.esc(s.id)}">${meta.label}</button>`;
                            })
                            .join('')}
                        </div>
                      </div>`;
                  })
                  .join('')}
              </div>`
        }
      </div>
    `;

    // Events
    bindClassChips(container, () => renderAttendanceView(container));
    container.querySelector('#att-date-picker')?.addEventListener('change', (e) => {
      if (e.target.value) {
        STP.store.ui.attendanceDate = e.target.value;
        renderAttendanceView(container);
      }
    });
    container.querySelector('#att-prev-day')?.addEventListener('click', () => {
      STP.store.ui.attendanceDate = STP.shiftDateISO(dateISO, -1);
      renderAttendanceView(container);
    });
    container.querySelector('#att-next-day')?.addEventListener('click', () => {
      STP.store.ui.attendanceDate = STP.shiftDateISO(dateISO, 1);
      renderAttendanceView(container);
    });
    container.querySelector('#att-today-btn')?.addEventListener('click', () => {
      STP.store.ui.attendanceDate = STP.todayISO();
      renderAttendanceView(container);
    });

    container.querySelector('#att-mark-all-btn')?.addEventListener('click', () => {
      STP.store.markAllPresent(dateISO, students.map((s) => s.id));
      STP.toast(`تم تسجيل ${students.length} طالب كحاضرين ليوم ${STP.formatArabicDate(dateISO)}.`, 'success');
      renderAttendanceView(container);
    });

    container.querySelector('#att-goto-students')?.addEventListener('click', () => STP.navigate('students'));

    const searchInput = container.querySelector('#global-view-search');
    if (searchInput) {
      const debounced = STP.debounce((val) => {
        STP.store.ui.searchQuery = val;
        renderAttendanceView(container);
        const inp = container.querySelector('#global-view-search');
        if (inp) { inp.focus(); inp.setSelectionRange(val.length, val.length); }
      }, 150);
      searchInput.addEventListener('input', (e) => debounced(e.target.value));
    }
    container.querySelector('#search-clear-btn')?.addEventListener('click', () => {
      STP.store.ui.searchQuery = '';
      renderAttendanceView(container);
    });

    // Instant in-place attendance toggle (no jump/flicker!)
    container.querySelectorAll('[data-set-att]').forEach((btn) =>
      btn.addEventListener('click', () => {
        const sid = btn.dataset.studentId;
        const st = btn.dataset.setAtt;
        STP.store.setAttendance(dateISO, sid, st);

        const row = container.querySelector(`[data-att-row="${sid}"]`);
        if (row) {
          row.querySelectorAll('.att-pill').forEach((p) => {
            p.classList.remove('active-present', 'active-absent', 'active-excused', 'active-late');
          });
          btn.classList.add(STP.ATTENDANCE_META[st].activeCls);

          const rateBadge = row.querySelector(`[data-rate-badge="${sid}"]`);
          const sum = STP.store.getAttendanceSummary(sid);
          if (rateBadge) {
            rateBadge.textContent = `نسبة الحضور: ${sum.rate !== null ? `${sum.rate}%` : '—'}`;
            rateBadge.className = `badge ${sum.rate >= 90 ? 'badge-green' : sum.rate >= 75 ? 'badge-amber' : 'badge-red'} tabular`;
            STP.pulseElement(rateBadge);
          }
        }

        // Update live counters smoothly
        const recs = STP.store.state.attendance[dateISO]?.records || {};
        const next = { present: 0, absent: 0, excused: 0, late: 0 };
        students.forEach((s) => { if (next[recs[s.id]] !== undefined) next[recs[s.id]]++; });
        ['present', 'absent', 'excused', 'late'].forEach((k) => {
          const el = container.querySelector(`#att-cnt-${k}`);
          if (el && el.textContent !== String(next[k])) {
            el.textContent = String(next[k]);
            STP.pulseElement(el);
          }
        });
      })
    );

    container.querySelectorAll('[data-open-profile]').forEach((el) =>
      el.addEventListener('click', () => STP.ui.openProfileDrawer(el.dataset.openProfile, 'attendance'))
    );
  }

  // =========================================================================
  // 3. DYNAMIC TWO-GROUP GRADING VIEW
  // =========================================================================
  function renderGradesView(container) {
    const schema = STP.store.state.gradingSchema.groups;
    const gA = schema.continuous;
    const gB = schema.external;
    const maxA = (gA.items || []).reduce((a, b) => a + (Number(b.maxScore) || 0), 0);
    const maxB = (gB.items || []).reduce((a, b) => a + (Number(b.maxScore) || 0), 0);
    const maxTotal = maxA + maxB;
    const students = STP.store.getFilteredStudents();
    const showEditor = STP.store.ui.showSchemaEditor;

    const renderSchemaCard = (groupKey, groupObj, cssClass) => `
      <div class="schema-group ${cssClass}">
        <div class="schema-group-header">
          <div class="schema-group-title">
            <h4>${STP.esc(groupObj.title)}</h4>
            <span class="badge ${cssClass === 'group-a' ? 'badge-teal' : 'badge-blue'} tabular">${STP.formatNum(groupKey === 'continuous' ? maxA : maxB)} درجة</span>
          </div>
          <button type="button" class="btn ${cssClass === 'group-a' ? 'btn-soft' : 'btn-accent-soft'} btn-xs" data-add-item="${groupKey}">
            ${STP.icon('plus')}<span>بند جديد</span>
          </button>
        </div>
        <div class="schema-items-list">
          ${(groupObj.items || []).length === 0 ? `<p class="field-hint" style="text-align:center;margin:8px 0">لا توجد بنود. اضغط "بند جديد" للإضافة.</p>` : ''}
          ${(groupObj.items || [])
            .map(
              (item, idx, arr) => `
            <div class="schema-item-row" data-group="${groupKey}" data-item-id="${STP.esc(item.id)}">
              <input type="text" class="input input-sm schema-item-name" value="${STP.esc(item.name)}" placeholder="اسم البند" />
              <div style="display:flex;align-items:center;gap:4px">
                <span class="field-hint">من</span>
                <input type="number" step="0.5" min="0.5" class="input input-sm schema-item-max" value="${STP.esc(item.maxScore)}" title="الدرجة العظمى" />
              </div>
              <div class="schema-item-controls">
                <button type="button" class="icon-btn sm" data-move-item="-1" ${idx === 0 ? 'disabled' : ''} title="تحريك لأعلى">${STP.icon('arrowUp')}</button>
                <button type="button" class="icon-btn sm" data-move-item="1" ${idx === arr.length - 1 ? 'disabled' : ''} title="تحريك لأسفل">${STP.icon('arrowDown')}</button>
                <button type="button" class="icon-btn sm danger" data-del-item title="حذف البند">${STP.icon('trash')}</button>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </div>
    `;

    container.innerHTML = `
      <div class="view-enter">
        <div class="toolbar">
          <div class="toolbar-group">
            ${renderClassFilterChips()}
          </div>
          <div class="toolbar-group">
            <button type="button" class="btn ${showEditor ? 'btn-primary' : 'btn-soft'} btn-sm" id="toggle-schema-btn">
              ${STP.icon('sliders')}<span>${showEditor ? 'إخفاء إدارة البنود' : 'إدارة بنود التقييم والأنشطة'}</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="grades-export-btn">
              ${STP.icon('download')}<span>تصدير Excel</span>
            </button>
          </div>
        </div>

        <div class="stats-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr))">
          <div class="stat-card">
            <div class="stat-icon teal">${STP.icon('bookOpen')}</div>
            <div class="stat-info">
              <div class="stat-value">${STP.formatNum(maxA)}</div>
              <div class="stat-label">${STP.esc(gA.title)} (${gA.items.length} بنود)</div>
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-icon blue">${STP.icon('layers')}</div>
            <div class="stat-info">
              <div class="stat-value">${STP.formatNum(maxB)}</div>
              <div class="stat-label">${STP.esc(gB.title)} (${gB.items.length} بنود)</div>
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-icon green">${STP.icon('award')}</div>
            <div class="stat-info">
              <div class="stat-value">${STP.formatNum(maxTotal)}</div>
              <div class="stat-label">الدرجة الكلية المعتمدة</div>
            </div>
          </div>
        </div>

        ${showEditor ? `<div class="schema-grid">${renderSchemaCard('continuous', gA, 'group-a')}${renderSchemaCard('external', gB, 'group-b')}</div>` : ''}

        <div style="margin-bottom:14px">${renderSearchBox('بحث عن طالب في سجل الدرجات...')}</div>

        ${
          students.length === 0
            ? `<div class="empty-state">
                <div class="empty-state-icon">${STP.icon('award')}</div>
                <h4>لا يوجد طلاب لعرض الدرجات</h4>
                <p>أضف طلاباً أو استورد ملف Excel للبدء برصد درجات التقويم المستمر والأنشطة الخارجية.</p>
                <button type="button" class="btn btn-primary btn-sm" id="grades-goto-students">إدارة الطلاب</button>
              </div>`
            : `<div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th rowspan="2" class="sticky-col" style="vertical-align:middle">الطالب</th>
                      ${gA.items.length > 0 ? `<th colspan="${gA.items.length + 1}" class="grade-group-th-a">${STP.esc(gA.title)}</th>` : ''}
                      ${gB.items.length > 0 ? `<th colspan="${gB.items.length + 1}" class="grade-group-th-b">${STP.esc(gB.title)}</th>` : ''}
                      <th colspan="3" class="grade-group-th-total">النتيجة النهائية</th>
                    </tr>
                    <tr>
                      ${gA.items.map((it) => `<th class="grade-col-th">${STP.esc(it.name)}<span class="grade-col-max">من ${STP.formatNum(it.maxScore)}</span></th>`).join('')}
                      ${gA.items.length > 0 ? `<th class="grade-col-th subtotal-cell a">مجموع<span class="grade-col-max">/${STP.formatNum(maxA)}</span></th>` : ''}
                      ${gB.items.map((it) => `<th class="grade-col-th">${STP.esc(it.name)}<span class="grade-col-max">من ${STP.formatNum(it.maxScore)}</span></th>`).join('')}
                      ${gB.items.length > 0 ? `<th class="grade-col-th subtotal-cell b">مجموع<span class="grade-col-max">/${STP.formatNum(maxB)}</span></th>` : ''}
                      <th class="grade-col-th subtotal-cell">الكلي<span class="grade-col-max">/${STP.formatNum(maxTotal)}</span></th>
                      <th class="grade-col-th subtotal-cell">النسبة</th>
                      <th class="grade-col-th subtotal-cell">التقدير</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${students
                      .map((s) => {
                        const gs = STP.store.getGradeSummary(s.id);
                        const scores = STP.store.state.grades[s.id]?.scores || {};
                        const renderInput = (it) => {
                          const v = scores[it.id];
                          const hasVal = v !== undefined && v !== null && v !== '';
                          const isOver = hasVal && Number(v) > Number(it.maxScore);
                          return `<td style="text-align:center">
                            <input type="number" step="0.5" min="0" max="${Number(it.maxScore)}"
                              class="grade-input ${isOver ? 'invalid' : ''}"
                              value="${hasVal ? STP.esc(v) : ''}"
                              data-score-student="${STP.esc(s.id)}"
                              data-score-item="${STP.esc(it.id)}"
                              data-score-max="${Number(it.maxScore)}"
                              placeholder="—" />
                          </td>`;
                        };
                        return `
                          <tr data-grade-row="${STP.esc(s.id)}">
                            <td class="sticky-col">
                              <button type="button" class="student-cell-btn" data-open-profile="${STP.esc(s.id)}">
                                ${STP.renderAvatar(s, 'sm', false)}
                                <div>
                                  <div class="student-cell-name">${STP.esc(s.name)}</div>
                                  <div class="student-cell-sub">الصف ${STP.esc(s.className)}</div>
                                </div>
                              </button>
                            </td>
                            ${gA.items.map(renderInput).join('')}
                            ${gA.items.length > 0 ? `<td class="subtotal-cell a" data-sub-a="${STP.esc(s.id)}">${STP.formatNum(gs.continuous.sum)}</td>` : ''}
                            ${gB.items.map(renderInput).join('')}
                            ${gB.items.length > 0 ? `<td class="subtotal-cell b" data-sub-b="${STP.esc(s.id)}">${STP.formatNum(gs.external.sum)}</td>` : ''}
                            <td class="subtotal-cell" data-sub-total="${STP.esc(s.id)}">${STP.formatNum(gs.total)}</td>
                            <td class="subtotal-cell" data-sub-pct="${STP.esc(s.id)}">${gs.pct !== null ? `${gs.pct}%` : '—'}</td>
                            <td style="text-align:center"><span class="badge ${gs.status.cls}" data-sub-status="${STP.esc(s.id)}">${STP.esc(gs.status.label)}</span></td>
                          </tr>`;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
        }
      </div>
    `;

    // Events
    bindClassChips(container, () => renderGradesView(container));
    container.querySelector('#toggle-schema-btn')?.addEventListener('click', () => {
      STP.store.ui.showSchemaEditor = !STP.store.ui.showSchemaEditor;
      renderGradesView(container);
    });
    container.querySelector('#grades-export-btn')?.addEventListener('click', () => STP.navigate('excel'));
    container.querySelector('#grades-goto-students')?.addEventListener('click', () => STP.navigate('students'));

    const searchInput = container.querySelector('#global-view-search');
    if (searchInput) {
      const debounced = STP.debounce((val) => {
        STP.store.ui.searchQuery = val;
        renderGradesView(container);
        const inp = container.querySelector('#global-view-search');
        if (inp) { inp.focus(); inp.setSelectionRange(val.length, val.length); }
      }, 150);
      searchInput.addEventListener('input', (e) => debounced(e.target.value));
    }
    container.querySelector('#search-clear-btn')?.addEventListener('click', () => {
      STP.store.ui.searchQuery = '';
      renderGradesView(container);
    });

    // Schema Editor events
    container.querySelectorAll('[data-add-item]').forEach((btn) =>
      btn.addEventListener('click', () => {
        const groupKey = btn.dataset.addItem;
        const count = STP.store.state.gradingSchema.groups[groupKey].items.length + 1;
        const defaultName = groupKey === 'continuous' ? `تقويم ${count}` : `نشاط ${count}`;
        STP.store.addGradingItem(groupKey, defaultName, 10);
        STP.toast('تمت إضافة بند تقييم جديد.', 'success');
        renderGradesView(container);
      })
    );

    container.querySelectorAll('.schema-item-row').forEach((row) => {
      const gk = row.dataset.group;
      const itemId = row.dataset.itemId;
      row.querySelector('.schema-item-name').addEventListener('change', (e) => {
        STP.store.updateGradingItem(gk, itemId, { name: e.target.value });
        renderGradesView(container);
      });
      row.querySelector('.schema-item-max').addEventListener('change', (e) => {
        STP.store.updateGradingItem(gk, itemId, { maxScore: e.target.value });
        renderGradesView(container);
      });
      row.querySelectorAll('[data-move-item]').forEach((b) =>
        b.addEventListener('click', () => {
          STP.store.moveGradingItem(gk, itemId, parseInt(b.dataset.moveItem, 10));
          renderGradesView(container);
        })
      );
      row.querySelector('[data-del-item]').addEventListener('click', async () => {
        const nm = row.querySelector('.schema-item-name').value;
        const ok = await STP.confirmDialog({
          title: 'حذف بند التقييم',
          message: `هل تريد حذف البند "${nm}"؟ سيتم حذف درجات هذا البند لجميع الطلاب.`,
          confirmText: 'حذف البند',
          danger: true,
        });
        if (!ok) return;
        STP.store.deleteGradingItem(gk, itemId);
        STP.toast('تم حذف بند التقييم.', 'info');
        renderGradesView(container);
      });
    });

    // Live grade input with smooth numeric transitions (zero re-render / zero focus loss)
    container.querySelectorAll('.grade-input').forEach((input) => {
      input.addEventListener('input', () => {
        const sid = input.dataset.scoreStudent;
        const itemId = input.dataset.scoreItem;
        const maxVal = Number(input.dataset.scoreMax) || 0;
        const raw = input.value.trim();

        if (raw !== '' && (Number(raw) > maxVal || Number(raw) < 0)) {
          input.classList.add('invalid');
          input.title = `الدرجة يجب أن تكون بين 0 و ${maxVal}`;
        } else {
          input.classList.remove('invalid');
          input.title = '';
        }

        STP.store.setStudentScore(sid, itemId, raw);
        const gs = STP.store.getGradeSummary(sid);

        const subA = container.querySelector(`[data-sub-a="${sid}"]`);
        const subB = container.querySelector(`[data-sub-b="${sid}"]`);
        const subT = container.querySelector(`[data-sub-total="${sid}"]`);
        const subP = container.querySelector(`[data-sub-pct="${sid}"]`);
        const subS = container.querySelector(`[data-sub-status="${sid}"]`);

        if (subA) { subA.textContent = STP.formatNum(gs.continuous.sum); STP.pulseElement(subA); }
        if (subB) { subB.textContent = STP.formatNum(gs.external.sum); STP.pulseElement(subB); }
        if (subT) { subT.textContent = STP.formatNum(gs.total); STP.pulseElement(subT); }
        if (subP) { subP.textContent = gs.pct !== null ? `${gs.pct}%` : '—'; STP.pulseElement(subP); }
        if (subS) { subS.textContent = gs.status.label; subS.className = `badge ${gs.status.cls}`; }
      });
    });

    container.querySelectorAll('[data-open-profile]').forEach((el) =>
      el.addEventListener('click', () => STP.ui.openProfileDrawer(el.dataset.openProfile, 'grades'))
    );
  }

  STP.views = STP.views || {};
  STP.views.students = renderStudentsView;
  STP.views.attendance = renderAttendanceView;
  STP.views.grades = renderGradesView;
})(window);
