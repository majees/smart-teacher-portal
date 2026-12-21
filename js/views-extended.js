/* ==========================================================================
   views-extended.js — Behavior Log, Excel Import/Export, Settings & Cloud Sync
   ========================================================================== */
(function (global) {
  'use strict';

  const STP = (global.STP = global.STP || {});

  // =========================================================================
  // 4. BEHAVIOR VIEW
  // =========================================================================
  let behaviorFormType = 'positive';

  function renderBehaviorView(container) {
    const students = STP.store.state.students;
    const filteredStudents = STP.store.getFilteredStudents();
    const filteredIds = new Set(filteredStudents.map((s) => s.id));
    const catalog = STP.store.state.behaviorCatalog.filter((c) => c.type === behaviorFormType);
    const typeFilter = STP.store.ui.behaviorFilterType || 'all';
    const studentFilter = STP.store.ui.behaviorFilterStudentId || '';

    const allLogs = STP.store.state.behaviorLogs;
    const visibleLogs = allLogs.filter((l) => {
      if (STP.store.ui.selectedClass !== 'ALL' && !filteredIds.has(l.studentId)) return false;
      if (typeFilter !== 'all' && l.type !== typeFilter) return false;
      if (studentFilter && l.studentId !== studentFilter) return false;
      return true;
    });

    const totalPos = allLogs.filter((l) => l.type === 'positive').length;
    const totalNeg = allLogs.filter((l) => l.type === 'negative').length;
    const netPts = allLogs.reduce((acc, l) => acc + (l.type === 'positive' ? 1 : -1) * (Number(l.weight) || 1), 0);

    const stMap = new Map(students.map((s) => [s.id, s]));

    container.innerHTML = `
      <div class="view-enter">
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-icon green">${STP.icon('star')}</div>
            <div class="stat-info">
              <div class="stat-value">${totalPos}</div>
              <div class="stat-label">ملاحظات إيجابية</div>
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-icon red">${STP.icon('shieldAlert')}</div>
            <div class="stat-info">
              <div class="stat-value">${totalNeg}</div>
              <div class="stat-label">مخالفات وتنبيهات</div>
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-icon teal">${STP.icon('sparkles')}</div>
            <div class="stat-info">
              <div class="stat-value">${netPts > 0 ? `+${netPts}` : netPts}</div>
              <div class="stat-label">صافي نقاط الصف</div>
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-icon blue">${STP.icon('sliders')}</div>
            <div class="stat-info">
              <div class="stat-value">${STP.store.state.behaviorCatalog.length}</div>
              <div class="stat-label">بنود دليل السلوك</div>
            </div>
          </div>
        </div>

        <div class="behavior-split">
          <!-- Add Note Form -->
          <div class="card">
            <div class="card-header">
              <h3>${STP.icon('plus')}<span>تسجيل ملاحظة سلوكية</span></h3>
              <button type="button" class="btn btn-soft btn-xs" id="open-catalog-btn">
                ${STP.icon('sliders')}<span>إدارة المخالفات</span>
              </button>
            </div>
            <div class="card-body">
              <form id="behavior-log-form" style="display:flex;flex-direction:column;gap:12px">
                <div class="segment-control">
                  <button type="button" class="segment-btn ${behaviorFormType === 'positive' ? 'active-pos' : ''}" data-btype="positive">
                    ${STP.icon('star')}<span>إيجابي / تعزيز</span>
                  </button>
                  <button type="button" class="segment-btn ${behaviorFormType === 'negative' ? 'active-neg' : ''}" data-btype="negative">
                    ${STP.icon('shieldAlert')}<span>مخالفة / تنبيه</span>
                  </button>
                </div>

                <div class="field">
                  <label class="field-label" for="bh-student">الطالب *</label>
                  <select id="bh-student" class="select" required>
                    <option value="">اختر الطالب...</option>
                    ${students.map((s) => `<option value="${STP.esc(s.id)}" ${studentFilter === s.id ? 'selected' : ''}>${STP.esc(s.name)} — (${STP.esc(s.className)})</option>`).join('')}
                  </select>
                </div>

                <div class="field">
                  <label class="field-label" for="bh-catalog">التصنيف (من الدليل القابل للتعديل) *</label>
                  <select id="bh-catalog" class="select">
                    ${catalog.map((c) => `<option value="${STP.esc(c.id)}" data-weight="${c.weight}" data-label="${STP.esc(c.label)}">${STP.esc(c.label)} (${behaviorFormType === 'positive' ? `+${c.weight}` : `-${c.weight}`} نقاط)</option>`).join('')}
                    <option value="__custom__">أخرى (كتابة وصف مخصص)...</option>
                  </select>
                </div>

                <div class="field ${catalog.length === 0 ? '' : 'hidden'}" id="bh-custom-wrap">
                  <label class="field-label" for="bh-custom-label">وصف مخصص *</label>
                  <input id="bh-custom-label" class="input" type="text" placeholder="اكتب اسم الملاحظة أو المخالفة..." />
                </div>

                <div class="form-grid">
                  <div class="field">
                    <label class="field-label" for="bh-weight">الوزن (النقاط)</label>
                    <input id="bh-weight" class="input" type="number" min="1" max="20" value="${catalog[0]?.weight || 2}" />
                  </div>
                  <div class="field">
                    <label class="field-label" for="bh-time">التاريخ والوقت</label>
                    <input id="bh-time" class="input" type="datetime-local" value="${STP.nowLocalDateTimeInput()}" />
                  </div>
                </div>

                <div class="field">
                  <label class="field-label" for="bh-note">ملاحظة إضافية (اختياري)</label>
                  <textarea id="bh-note" class="textarea" placeholder="تفاصيل الموقف أو الإجراء المتخذ..."></textarea>
                </div>

                <button type="submit" class="btn ${behaviorFormType === 'positive' ? 'btn-success' : 'btn-danger'}" style="width:100%" ${students.length === 0 ? 'disabled' : ''}>
                  ${STP.icon('check')}<span>${behaviorFormType === 'positive' ? 'تسجيل ملاحظة إيجابية' : 'تسجيل مخالفة / تنبيه'}</span>
                </button>
              </form>
            </div>
          </div>

          <!-- Timeline -->
          <div class="card">
            <div class="card-header">
              <h3>${STP.icon('clock')}<span>سجل السلوك والملاحظات (${visibleLogs.length})</span></h3>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <select id="bh-filter-type" class="select select-sm" style="width:auto">
                  <option value="all" ${typeFilter === 'all' ? 'selected' : ''}>الكل</option>
                  <option value="positive" ${typeFilter === 'positive' ? 'selected' : ''}>إيجابية فقط</option>
                  <option value="negative" ${typeFilter === 'negative' ? 'selected' : ''}>مخالفات فقط</option>
                </select>
                <select id="bh-filter-student" class="select select-sm" style="width:auto;max-width:190px">
                  <option value="">جميع الطلاب</option>
                  ${students.map((s) => `<option value="${STP.esc(s.id)}" ${studentFilter === s.id ? 'selected' : ''}>${STP.esc(s.name)}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="card-body">
              ${
                visibleLogs.length === 0
                  ? `<div class="empty-state" style="padding:32px 16px;border:none;background:transparent">
                      <div class="empty-state-icon">${STP.icon('sparkles')}</div>
                      <h4>لا توجد ملاحظات مسجلة</h4>
                      <p>استخدم النموذج لتوثيق الملاحظات الإيجابية والمخالفات لكل طالب.</p>
                    </div>`
                  : `<div class="timeline">
                      ${visibleLogs
                        .map((l) => {
                          const st = stMap.get(l.studentId);
                          return `
                            <div class="timeline-item ${l.type}">
                              <div class="timeline-icon ${l.type}">${STP.icon(l.type === 'positive' ? 'star' : 'shieldAlert')}</div>
                              <div class="timeline-body">
                                <div class="timeline-title-row">
                                  <span class="timeline-title">${STP.esc(l.label)}</span>
                                  <span class="badge ${l.type === 'positive' ? 'badge-green' : 'badge-red'}">${l.type === 'positive' ? `+${l.weight}` : `-${l.weight}`}</span>
                                </div>
                                ${l.note ? `<p class="timeline-note">${STP.esc(l.note)}</p>` : ''}
                                <div class="timeline-meta">
                                  ${st ? `<button type="button" style="font-weight:600;color:var(--primary)" data-open-profile="${STP.esc(st.id)}">${STP.esc(st.name)} (${STP.esc(st.className)})</button>` : '<span>طالب محذوف</span>'}
                                  <span>•</span>
                                  <span>${STP.esc(STP.formatArabicDateTime(l.timestamp))}</span>
                                  <button type="button" class="btn-ghost" data-del-log="${STP.esc(l.id)}" style="margin-inline-start:auto;color:var(--danger);font-size:0.75rem">حذف</button>
                                </div>
                              </div>
                            </div>`;
                        })
                        .join('')}
                    </div>`
              }
            </div>
          </div>
        </div>
      </div>
    `;

    // Events
    container.querySelector('#open-catalog-btn')?.addEventListener('click', () => STP.ui.openCatalogModal());

    container.querySelectorAll('[data-btype]').forEach((btn) =>
      btn.addEventListener('click', () => {
        behaviorFormType = btn.dataset.btype;
        renderBehaviorView(container);
      })
    );

    const catSelect = container.querySelector('#bh-catalog');
    const customWrap = container.querySelector('#bh-custom-wrap');
    const weightInput = container.querySelector('#bh-weight');

    catSelect?.addEventListener('change', () => {
      if (catSelect.value === '__custom__') {
        customWrap.classList.remove('hidden');
      } else {
        customWrap.classList.add('hidden');
        const opt = catSelect.options[catSelect.selectedIndex];
        if (opt?.dataset.weight) weightInput.value = opt.dataset.weight;
      }
    });

    container.querySelector('#behavior-log-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const studentId = container.querySelector('#bh-student').value;
      if (!studentId) { STP.toast('يرجى اختيار الطالب.', 'warning'); return; }
      const isCustom = catSelect.value === '__custom__';
      const opt = catSelect.options[catSelect.selectedIndex];
      const label = isCustom
        ? container.querySelector('#bh-custom-label').value.trim()
        : (opt?.dataset.label || '');
      if (!label) { STP.toast('يرجى إدخال وصف الملاحظة.', 'warning'); return; }
      const weight = parseInt(weightInput.value, 10) || 1;
      const note = container.querySelector('#bh-note').value.trim();
      const timeVal = container.querySelector('#bh-time').value;

      STP.store.addBehaviorLog({
        studentId,
        catalogId: isCustom ? '' : catSelect.value,
        label,
        type: behaviorFormType,
        weight,
        note,
        timestamp: timeVal ? new Date(timeVal).toISOString() : new Date().toISOString(),
      });
      STP.toast(behaviorFormType === 'positive' ? 'تم تسجيل النجمة / الملاحظة الإيجابية.' : 'تم تسجيل المخالفة / التنبيه.', 'success');
      renderBehaviorView(container);
    });

    container.querySelector('#bh-filter-type')?.addEventListener('change', (e) => {
      STP.store.ui.behaviorFilterType = e.target.value;
      renderBehaviorView(container);
    });
    container.querySelector('#bh-filter-student')?.addEventListener('change', (e) => {
      STP.store.ui.behaviorFilterStudentId = e.target.value;
      renderBehaviorView(container);
    });

    container.querySelectorAll('[data-open-profile]').forEach((el) =>
      el.addEventListener('click', () => STP.ui.openProfileDrawer(el.dataset.openProfile, 'behavior'))
    );

    container.querySelectorAll('[data-del-log]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const ok = await STP.confirmDialog({
          title: 'حذف السجل',
          message: 'هل تريد حذف هذه الملاحظة السلوكية نهائياً؟',
          confirmText: 'حذف',
          danger: true,
        });
        if (!ok) return;
        STP.store.deleteBehaviorLog(btn.dataset.delLog);
        STP.toast('تم حذف الملاحظة.', 'info');
        renderBehaviorView(container);
      })
    );
  }

  // =========================================================================
  // 5. EXCEL IMPORT / EXPORT VIEW
  // =========================================================================
  function validateImportRows(imp) {
    if (!imp || !imp.rawRows || imp.rawRows.length === 0) return { rows: [], validCount: 0, errorCount: 0, dupCount: 0 };
    const startIdx = imp.hasHeader ? 1 : 0;
    const dataRows = imp.rawRows.slice(startIdx);
    const existingKeys = new Set(
      STP.store.state.students.map((s) => `${STP.normalizeText(s.name)}|${STP.normalizeText(s.className)}`)
    );
    const seenKeys = new Set();

    let validCount = 0, errorCount = 0, dupCount = 0;
    const rows = dataRows.map((raw, i) => {
      const name = String(imp.mapping.name >= 0 ? (raw[imp.mapping.name] ?? '') : '').trim();
      const className = String(imp.mapping.className >= 0 ? (raw[imp.mapping.className] ?? '') : '').trim();
      const rawDob = imp.mapping.dob >= 0 ? (raw[imp.mapping.dob] ?? '') : '';
      const parsedDob = rawDob !== '' ? STP.parseDateFlexible(rawDob) : '';
      const issues = [];

      if (!name) issues.push('الاسم مفقود');
      if (!className) issues.push('الصف/الشعبة مفقودة');
      if (rawDob !== '' && !parsedDob) issues.push(`تاريخ ميلاد غير صالح (${rawDob})`);

      const key = `${STP.normalizeText(name)}|${STP.normalizeText(className)}`;
      const isDuplicate = name && className && (existingKeys.has(key) || seenKeys.has(key));
      if (name && className) seenKeys.add(key);

      let status = 'valid';
      if (issues.length > 0) { status = 'error'; errorCount++; }
      else if (isDuplicate) { status = 'duplicate'; dupCount++; validCount++; }
      else { validCount++; }

      return { rowNum: startIdx + i + 1, name, className, rawDob, dob: parsedDob || '', issues, isDuplicate, status };
    });

    return { rows, validCount, errorCount, dupCount };
  }

  function buildExportPayload(classFilter) {
    const schema = STP.store.state.gradingSchema.groups;
    const gA = schema.continuous.items || [];
    const gB = schema.external.items || [];

    const students = STP.store.state.students.filter((s) => classFilter === 'ALL' || s.className === classFilter);

    const headers = [
      'اسم الطالب',
      'الصف / الشعبة',
      'تاريخ الميلاد',
      'العمر',
      'أيام الحضور',
      'أيام الغياب',
      'بعذر',
      'متأخر',
      'نسبة الحضور %',
      ...gA.map((it) => `${schema.continuous.title}: ${it.name} (/${it.maxScore})`),
      `مجموع ${schema.continuous.title}`,
      ...gB.map((it) => `${schema.external.title}: ${it.name} (/${it.maxScore})`),
      `مجموع ${schema.external.title}`,
      'المجموع الكلي',
      'النسبة %',
      'التقدير',
      'ملاحظات إيجابية',
      'مخالفات سلبية',
      'صافي نقاط السلوك',
    ];

    const rows = students.map((s) => {
      const age = STP.calcAge(s.dob);
      const att = STP.store.getAttendanceSummary(s.id);
      const gr = STP.store.getGradeSummary(s.id);
      const bh = STP.store.getBehaviorSummary(s.id);
      const scores = STP.store.state.grades[s.id]?.scores || {};

      return [
        s.name,
        s.className,
        s.dob || '',
        age !== null ? age : '',
        att.present,
        att.absent,
        att.excused,
        att.late,
        att.rate !== null ? att.rate : '',
        ...gA.map((it) => (scores[it.id] !== undefined && scores[it.id] !== '' ? Number(scores[it.id]) : '')),
        gr.continuous.sum,
        ...gB.map((it) => (scores[it.id] !== undefined && scores[it.id] !== '' ? Number(scores[it.id]) : '')),
        gr.external.sum,
        gr.total,
        gr.pct !== null ? gr.pct : '',
        gr.status.label,
        bh.posCount,
        bh.negCount,
        bh.netPts,
      ];
    });

    return { headers, rows, count: students.length };
  }

  function downloadSampleTemplate(format = 'xlsx') {
    const headers = ['اسم الطالب', 'الصف / الشعبة', 'تاريخ الميلاد'];
    const rows = [
      ['محمد علي السالم', '7-1', '2013-04-12'],
      ['عائشة أحمد النعيمي', '7-1', '2013-08-25'],
      ['خالد سعيد البريكي', '7-2', '2012-11-30'],
      ['لطيفة راشد المهيري', '7-3', '2013-02-14'],
    ];
    if (format === 'csv') {
      STP.downloadBlob(STP.xlsx.generateCsvBlob({ headers, rows }), 'نموذج-قائمة-الطلاب.csv');
    } else {
      STP.downloadBlob(STP.xlsx.generateXlsxBlob({ sheetName: 'قائمة الطلاب', headers, rows, rtl: true }), 'نموذج-قائمة-الطلاب.xlsx');
    }
    STP.toast('تم تنزيل النموذج التجريبي.', 'success');
  }

  function renderExcelView(container) {
    const imp = STP.store.ui.excelImport;
    const classes = STP.store.getClasses();
    const expFilter = STP.store.ui.exportClassFilter || 'ALL';
    const exportPreview = buildExportPayload(expFilter);
    const val = imp ? validateImportRows(imp) : null;

    container.innerHTML = `
      <div class="view-enter">
        <div class="two-col-grid" style="margin-bottom:18px">
          <!-- Import Card -->
          <div class="card">
            <div class="card-header">
              <h3>${STP.icon('upload')}<span>استيراد الطلاب (.xlsx / .csv)</span></h3>
              <div style="display:flex;gap:6px">
                <button type="button" class="btn btn-soft btn-xs" id="dl-sample-xlsx">${STP.icon('download')}<span>نموذج Excel</span></button>
                <button type="button" class="btn btn-secondary btn-xs" id="dl-sample-csv">CSV</button>
              </div>
            </div>
            <div class="card-body">
              <div class="dropzone" id="excel-dropzone">
                <div class="dropzone-icon">${STP.icon('fileSpreadsheet')}</div>
                <h4>اسحب ملف Excel أو CSV هنا</h4>
                <p>أو اضغط للاختيار من جهازك — الأعمدة: الاسم، الصف/الشعبة، تاريخ الميلاد</p>
                <label class="btn btn-primary btn-sm" style="cursor:pointer">
                  ${STP.icon('upload')}<span>اختيار ملف</span>
                  <input type="file" id="excel-file-input" accept=".xlsx,.csv,.txt" class="sr-only" />
                </label>
              </div>
              <p class="field-hint" style="margin-top:10px;text-align:center">
                تتم قراءة الملف محلياً على جهازك بالكامل بدون رفع أي بيانات لخادم خارجي (دعم كامل للعربية و RTL).
              </p>
            </div>
          </div>

          <!-- Export Card -->
          <div class="card">
            <div class="card-header">
              <h3>${STP.icon('download')}<span>تصدير التقرير الشامل (.xlsx)</span></h3>
              <span class="badge badge-teal tabular">${exportPreview.count} طالب</span>
            </div>
            <div class="card-body" style="display:flex;flex-direction:column;gap:14px">
              <div class="field">
                <label class="field-label" for="export-class-sel">نطاق التصدير</label>
                <select id="export-class-sel" class="select">
                  <option value="ALL" ${expFilter === 'ALL' ? 'selected' : ''}>جميع الصفوف (${STP.store.state.students.length} طالب)</option>
                  ${classes.map((c) => `<option value="${STP.esc(c)}" ${expFilter === c ? 'selected' : ''}>الصف ${STP.esc(c)}</option>`).join('')}
                </select>
              </div>

              <div class="alert alert-info">
                ${STP.icon('info')}
                <div>
                  <strong>الأعمدة المضمّنة في الملف (${exportPreview.headers.length} عمود):</strong><br/>
                  بيانات الطلاب + العمر + ملخص الحضور والنسبة + جميع بنود التقويم المستمر والأنشطة الخارجية + المجاميع الفرعية والكلية + التقدير + عدد الإيجابي والسلبي وصافي السلوك.
                </div>
              </div>

              <div style="display:flex;gap:10px;flex-wrap:wrap">
                <button type="button" class="btn btn-primary" id="export-xlsx-btn" style="flex:1" ${exportPreview.count === 0 ? 'disabled' : ''}>
                  ${STP.icon('fileSpreadsheet')}<span>تصدير Excel (.xlsx)</span>
                </button>
                <button type="button" class="btn btn-secondary" id="export-csv-btn" ${exportPreview.count === 0 ? 'disabled' : ''}>
                  ${STP.icon('download')}<span>CSV</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        ${
          imp
            ? `<div class="card">
                <div class="card-header">
                  <div>
                    <h3>${STP.icon('checkCircle')}<span>مطابقة الأعمدة والتحقق: ${STP.esc(imp.filename)}</span></h3>
                    <p>تمت قراءة ${val.rows.length} صف — صالح: ${val.validCount} • أخطاء: ${val.errorCount} • مكرر: ${val.dupCount}</p>
                  </div>
                  <button type="button" class="btn btn-secondary btn-xs" id="cancel-import-btn">${STP.icon('x')}<span>إلغاء الملف</span></button>
                </div>
                <div class="card-body">
                  <div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));margin-bottom:14px">
                    <div class="field">
                      <label class="field-label">عمود اسم الطالب *</label>
                      <select class="select select-sm" data-map="name">
                        <option value="-1">— غير محدد —</option>
                        ${imp.headers.map((h, i) => `<option value="${i}" ${imp.mapping.name === i ? 'selected' : ''}>${STP.esc(h || `عمود ${i + 1}`)}</option>`).join('')}
                      </select>
                    </div>
                    <div class="field">
                      <label class="field-label">عمود الصف / الشعبة *</label>
                      <select class="select select-sm" data-map="className">
                        <option value="-1">— غير محدد —</option>
                        ${imp.headers.map((h, i) => `<option value="${i}" ${imp.mapping.className === i ? 'selected' : ''}>${STP.esc(h || `عمود ${i + 1}`)}</option>`).join('')}
                      </select>
                    </div>
                    <div class="field">
                      <label class="field-label">عمود تاريخ الميلاد</label>
                      <select class="select select-sm" data-map="dob">
                        <option value="-1">— بدون —</option>
                        ${imp.headers.map((h, i) => `<option value="${i}" ${imp.mapping.dob === i ? 'selected' : ''}>${STP.esc(h || `عمود ${i + 1}`)}</option>`).join('')}
                      </select>
                    </div>
                    <div class="field" style="justify-content:flex-end">
                      <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;cursor:pointer;padding:7px 0">
                        <input type="checkbox" id="imp-has-header" ${imp.hasHeader ? 'checked' : ''} />
                        <span>الصف الأول يحتوي على العناوين</span>
                      </label>
                    </div>
                  </div>

                  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
                    <span class="badge badge-green">صفوف صالحة: ${val.validCount - val.dupCount}</span>
                    ${val.dupCount > 0 ? `<span class="badge badge-amber">مكررة (تحذير): ${val.dupCount}</span>` : ''}
                    ${val.errorCount > 0 ? `<span class="badge badge-red">تحتوي على أخطاء: ${val.errorCount}</span>` : ''}
                  </div>

                  <div class="table-wrap" style="max-height:360px;overflow-y:auto;margin-bottom:16px">
                    <table class="data-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>اسم الطالب</th>
                          <th>الصف</th>
                          <th>تاريخ الميلاد</th>
                          <th>الحالة والملاحظات</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${val.rows
                          .slice(0, 150)
                          .map((r) => `
                            <tr class="${r.status === 'error' ? 'row-invalid' : r.status === 'duplicate' ? 'row-warning' : ''}">
                              <td class="tabular">${r.rowNum}</td>
                              <td>${r.name ? STP.esc(r.name) : '<em style="color:var(--danger)">مفقود</em>'}</td>
                              <td>${r.className ? `<span class="badge badge-teal">${STP.esc(r.className)}</span>` : '<em style="color:var(--danger)">مفقود</em>'}</td>
                              <td class="tabular">${r.dob ? STP.esc(r.dob) : r.rawDob ? `<span style="color:var(--danger)">${STP.esc(r.rawDob)}</span>` : '—'}</td>
                              <td>
                                ${
                                  r.status === 'error'
                                    ? `<span class="badge badge-red">${STP.esc(r.issues.join(' • '))}</span>`
                                    : r.status === 'duplicate'
                                    ? `<span class="badge badge-amber">مكرر (الاسم والصف موجودان)</span>`
                                    : `<span class="badge badge-green">جاهز للاستيراد</span>`
                                }
                              </td>
                            </tr>`)
                          .join('')}
                      </tbody>
                    </table>
                  </div>

                  <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                    <label style="display:flex;align-items:center;gap:8px;font-size:0.85rem;cursor:pointer">
                      <input type="checkbox" id="imp-skip-dups" checked />
                      <span>تجاهل الأسماء المكررة تلقائياً</span>
                    </label>
                    <button type="button" class="btn btn-primary" id="confirm-import-btn" ${val.validCount === 0 ? 'disabled' : ''}>
                      ${STP.icon('check')}<span>استيراد الصفوف الصالحة الآن</span>
                    </button>
                  </div>
                </div>
              </div>`
            : ''
        }
      </div>
    `;

    // Events
    container.querySelector('#dl-sample-xlsx')?.addEventListener('click', () => downloadSampleTemplate('xlsx'));
    container.querySelector('#dl-sample-csv')?.addEventListener('click', () => downloadSampleTemplate('csv'));

    const handleFile = async (file) => {
      if (!file) return;
      try {
        const rawRows = await STP.xlsx.parseSpreadsheetFile(file);
        if (!rawRows || rawRows.length === 0) {
          STP.toast('الملف فارغ أو لا يحتوي على صفوف مقروءة.', 'warning');
          return;
        }
        const headers = rawRows[0];
        const mapping = STP.xlsx.detectColumns(headers);
        STP.store.ui.excelImport = { filename: file.name, rawRows, headers, hasHeader: true, mapping };
        STP.toast(`تمت قراءة "${file.name}" بنجاح. راجع مطابقة الأعمدة أدناه.`, 'success');
        renderExcelView(container);
      } catch (err) {
        STP.toast(err.message || 'تعذر قراءة الملف.', 'error', 5000);
      }
    };

    const dropzone = container.querySelector('#excel-dropzone');
    const fileInput = container.querySelector('#excel-file-input');
    fileInput?.addEventListener('change', (e) => handleFile(e.target.files?.[0]));
    dropzone?.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
    dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone?.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      handleFile(e.dataTransfer.files?.[0]);
    });

    container.querySelector('#export-class-sel')?.addEventListener('change', (e) => {
      STP.store.ui.exportClassFilter = e.target.value;
      renderExcelView(container);
    });

    container.querySelector('#export-xlsx-btn')?.addEventListener('click', () => {
      const { headers, rows } = buildExportPayload(STP.store.ui.exportClassFilter);
      const clsSuffix = STP.store.ui.exportClassFilter === 'ALL' ? 'الكل' : STP.store.ui.exportClassFilter;
      const blob = STP.xlsx.generateXlsxBlob({ sheetName: `تقرير ${clsSuffix}`, headers, rows, rtl: true });
      STP.downloadBlob(blob, `دفتر-المعلم-${clsSuffix}-${STP.todayISO()}.xlsx`);
      STP.toast('تم تصدير ملف Excel بنجاح.', 'success');
    });

    container.querySelector('#export-csv-btn')?.addEventListener('click', () => {
      const { headers, rows } = buildExportPayload(STP.store.ui.exportClassFilter);
      const clsSuffix = STP.store.ui.exportClassFilter === 'ALL' ? 'الكل' : STP.store.ui.exportClassFilter;
      STP.downloadBlob(STP.xlsx.generateCsvBlob({ headers, rows }), `دفتر-المعلم-${clsSuffix}-${STP.todayISO()}.csv`);
      STP.toast('تم تصدير ملف CSV بنجاح.', 'success');
    });

    if (imp) {
      container.querySelector('#cancel-import-btn')?.addEventListener('click', () => {
        STP.store.ui.excelImport = null;
        renderExcelView(container);
      });
      container.querySelectorAll('[data-map]').forEach((sel) =>
        sel.addEventListener('change', () => {
          imp.mapping[sel.dataset.map] = parseInt(sel.value, 10);
          renderExcelView(container);
        })
      );
      container.querySelector('#imp-has-header')?.addEventListener('change', (e) => {
        imp.hasHeader = e.target.checked;
        renderExcelView(container);
      });
      container.querySelector('#confirm-import-btn')?.addEventListener('click', () => {
        const skipDups = container.querySelector('#imp-skip-dups')?.checked;
        const fresh = validateImportRows(imp);
        const toAdd = fresh.rows.filter((r) => r.status === 'valid' || (r.status === 'duplicate' && !skipDups));
        if (toAdd.length === 0) {
          STP.toast('لا توجد صفوف جديدة صالحة للاستيراد.', 'warning');
          return;
        }
        const added = STP.store.bulkAddStudents(toAdd);
        STP.store.ui.excelImport = null;
        STP.toast(`تم استيراد ${added} طالب بنجاح!`, 'success');
        STP.navigate('students');
      });
    }
  }

  // =========================================================================
  // 6. SETTINGS, FIREBASE AUTH & UID-BOUND CLOUD SYNC VIEW
  // =========================================================================
  let authMode = 'signin'; // signin | signup

  function syncStatusMeta(status) {
    switch (status) {
      case 'online': return { label: 'متصل', cls: 'online', sub: 'المزامنة السحابية مفعّلة ومحدثة' };
      case 'pending': return { label: 'مزامنة معلقة', cls: 'pending', sub: 'سيتم الرفع تلقائياً عند توفر الاتصال' };
      case 'signedout': return { label: 'غير مسجل الدخول', cls: 'signedout', sub: 'سجّل الدخول لتفعيل المزامنة السحابية' };
      default: return { label: 'محلي فقط', cls: 'local', sub: 'حفظ تلقائي آمن داخل الجهاز (IndexedDB)' };
    }
  }

  function renderSettingsView(container) {
    const sync = STP.store.sync;
    const cfg = STP.store.firebaseConfig || {};
    const meta = syncStatusMeta(sync.status);
    const isFileProto = window.location.protocol === 'file:';
    const migration = STP.store.migrationOffer;
    const excludePhotos = Boolean(STP.store.state.meta?.excludePhotosFromCloud);
    const isSignedIn = Boolean(sync.uid);

    container.innerHTML = `
      <div class="view-enter">
        <!-- Sync Status Hero -->
        <div class="card" style="margin-bottom:18px">
          <div class="card-body" style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap">
            <div style="display:flex;align-items:center;gap:14px">
              <div class="stat-icon ${sync.status === 'online' ? 'green' : sync.status === 'pending' ? 'amber' : sync.status === 'signedout' ? 'red' : 'blue'}">
                ${STP.icon(sync.status === 'online' || sync.status === 'pending' ? 'cloud' : 'database')}
              </div>
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <strong style="font-size:1.02rem">حالة التخزين والمزامنة:</strong>
                  <span class="status-pill ${meta.cls}">
                    <span class="status-dot"></span>
                    <span>${meta.label}</span>
                  </span>
                </div>
                <p style="margin:3px 0 0;font-size:0.82rem;color:var(--text-muted)">
                  ${meta.sub}${sync.lastSyncAt ? ` • آخر مزامنة: ${STP.esc(STP.formatArabicDateTime(sync.lastSyncAt))}` : ''}
                </p>
              </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              ${isSignedIn ? `
                <button type="button" class="btn btn-primary btn-sm" id="manual-sync-btn">${STP.icon('refresh')}<span>مزامنة الآن</span></button>
                <button type="button" class="btn btn-secondary btn-sm" id="force-push-btn">${STP.icon('upload')}<span>رفع للسحابة</span></button>
              ` : ''}
            </div>
          </div>
        </div>

        ${
          migration && isSignedIn
            ? `<div class="alert alert-warning" style="margin-bottom:18px;align-items:center;justify-content:space-between;flex-wrap:wrap">
                <div style="display:flex;gap:10px;align-items:flex-start;flex:1;min-width:240px">
                  ${STP.icon('cloud')}
                  <div>
                    <strong>تم العثور على بيانات محلية (${migration.localCount} طالب)</strong><br/>
                    ${
                      migration.cloudIsNewer
                        ? `تنبيه: حسابك السحابي يحتوي على بيانات أحدث (${migration.cloudCount} طالب). سيتم طلب تأكيدك قبل أي استبدال.`
                        : 'يمكنك رفع بياناتك المحلية لمرة واحدة إلى حسابك السحابي المربوط بـ UID الخاص بك.'
                    }
                  </div>
                </div>
                <div style="display:flex;gap:8px">
                  <button type="button" class="btn btn-primary btn-sm" id="migrate-upload-btn">${STP.icon('upload')}<span>رفع البيانات المحلية إلى حسابي</span></button>
                  <button type="button" class="btn btn-secondary btn-sm" id="migrate-dismiss-btn">تجاهل</button>
                </div>
              </div>`
            : ''
        }

        ${
          isFileProto
            ? `<div class="alert alert-info" style="margin-bottom:18px">
                ${STP.icon('info')}
                <div>
                  التطبيق يعمل حالياً عبر بروتوكول <code>file://</code> لذلك يعمل وضع <strong>محلي فقط (IndexedDB)</strong> بكفاءة تامة. لتفعيل تسجيل الدخول عبر Firebase Auth و Firestore Offline Cache، افتح التطبيق عبر خادم محلي (<code>http://localhost</code>) أو استضافة HTTPS.
                </div>
              </div>`
            : ''
        }

        <div class="settings-grid">
          <!-- Firebase Auth / Account -->
          <div class="card">
            <div class="card-header">
              <h3>${STP.icon('shield')}<span>حساب المعلم والمصادقة (Firebase Auth)</span></h3>
              ${isSignedIn ? `<span class="badge badge-green">مقيد بـ UID</span>` : ''}
            </div>
            <div class="card-body">
              ${
                !STP.store.firebaseConfig
                  ? `<div class="empty-state" style="padding:24px 14px;border:none;background:transparent">
                      <div class="empty-state-icon">${STP.icon('cloudOff')}</div>
                      <h4>العمل في الوضع المحلي حالياً</h4>
                      <p>أدخل إعدادات مشروع Firebase على اليسار لتمكين تسجيل الدخول والمزامنة السحابية الآمنة عبر أجهزة متعددة.</p>
                    </div>`
                  : isSignedIn
                  ? `<div class="account-card" style="margin-bottom:14px">
                      <div class="avatar avatar-lg" style="background:linear-gradient(135deg,#0f766e,#0284c7)">${STP.esc((sync.email || 'م')[0].toUpperCase())}</div>
                      <div style="flex:1;min-width:180px">
                        <strong style="display:block;font-size:0.95rem">${STP.esc(sync.email || 'حساب معلم')}</strong>
                        <div style="display:flex;gap:6px;align-items:center;margin-top:5px;flex-wrap:wrap">
                          <span class="badge badge-teal">${STP.esc(sync.provider || 'Firebase')}</span>
                          <button type="button" class="uid-badge" id="copy-uid-btn" title="نسخ المعرف الكامل">
                            <span>UID: ${STP.esc(STP.truncateUid(sync.uid))}</span>
                            ${STP.icon('copy')}
                          </button>
                        </div>
                      </div>
                      <button type="button" class="btn btn-danger-soft btn-sm" id="signout-btn">${STP.icon('logOut')}<span>تسجيل الخروج</span></button>
                    </div>
                    <div class="alert alert-success">
                      ${STP.icon('shield')}
                      <div>
                        جميع القراءات والكتابات والمستمعات مربوطة تلقائياً بمعرّف حسابك:<br/>
                        <code style="direction:ltr;display:inline-block;margin-top:4px;font-size:0.78rem">teachers/${STP.esc(STP.truncateUid(sync.uid))}/*</code>
                      </div>
                    </div>`
                  : `<div>
                      <div class="segment-control" style="margin-bottom:14px">
                        <button type="button" class="segment-btn ${authMode === 'signin' ? 'active-pos' : ''}" data-amode="signin">تسجيل الدخول</button>
                        <button type="button" class="segment-btn ${authMode === 'signup' ? 'active-pos' : ''}" data-amode="signup">إنشاء حساب جديد</button>
                      </div>
                      <div id="auth-error-box" class="alert alert-danger hidden" style="margin-bottom:12px"></div>
                      <form id="fb-auth-form" style="display:flex;flex-direction:column;gap:11px">
                        ${authMode === 'signup' ? `
                          <div class="field">
                            <label class="field-label" for="auth-name">اسم المعلم</label>
                            <input id="auth-name" class="input" type="text" placeholder="مثال: أ. محمد الأحمد" />
                          </div>` : ''}
                        <div class="field">
                          <label class="field-label" for="auth-email">البريد الإلكتروني</label>
                          <input id="auth-email" class="input ltr-input" type="email" required placeholder="teacher@example.com" />
                        </div>
                        <div class="field">
                          <label class="field-label" for="auth-pass">كلمة المرور</label>
                          <input id="auth-pass" class="input ltr-input" type="password" required minlength="6" placeholder="••••••••" />
                        </div>
                        <button type="submit" class="btn btn-primary" id="auth-submit-btn">
                          ${STP.icon('logIn')}<span>${authMode === 'signin' ? 'تسجيل الدخول بالبريد' : 'إنشاء الحساب'}</span>
                        </button>
                      </form>
                      <div class="divider-text">أو</div>
                      <button type="button" class="btn btn-secondary" id="google-signin-btn" style="width:100%">
                        <span>المتابعة بحساب Google</span>
                      </button>
                    </div>`
              }
            </div>
          </div>

          <!-- Firebase Config -->
          <div class="card">
            <div class="card-header">
              <h3>${STP.icon('settings')}<span>إعدادات مشروع Firebase</span></h3>
              ${STP.store.firebaseConfig ? `<button type="button" class="btn btn-danger-soft btn-xs" id="fb-disconnect-btn">العودة لمحلي فقط</button>` : ''}
            </div>
            <div class="card-body">
              <form id="fb-config-form" class="form-grid">
                <div class="field full">
                  <label class="field-label" for="fb-paste">لصق سريع لإعدادات Firebase (اختياري)</label>
                  <textarea id="fb-paste" class="textarea ltr-input" style="min-height:60px;font-size:0.78rem" placeholder='{ "apiKey": "...", "authDomain": "...", "projectId": "...", "appId": "..." }'></textarea>
                </div>
                <div class="field">
                  <label class="field-label" for="fb-apiKey">apiKey *</label>
                  <input id="fb-apiKey" class="input input-sm ltr-input" value="${STP.esc(cfg.apiKey || '')}" placeholder="AIzaSy..." required />
                </div>
                <div class="field">
                  <label class="field-label" for="fb-projectId">projectId *</label>
                  <input id="fb-projectId" class="input input-sm ltr-input" value="${STP.esc(cfg.projectId || '')}" placeholder="my-school-app" required />
                </div>
                <div class="field">
                  <label class="field-label" for="fb-authDomain">authDomain *</label>
                  <input id="fb-authDomain" class="input input-sm ltr-input" value="${STP.esc(cfg.authDomain || '')}" placeholder="my-school-app.firebaseapp.com" required />
                </div>
                <div class="field">
                  <label class="field-label" for="fb-appId">appId *</label>
                  <input id="fb-appId" class="input input-sm ltr-input" value="${STP.esc(cfg.appId || '')}" placeholder="1:123456:web:abc" required />
                </div>
                <div class="full" style="display:flex;gap:8px;justify-content:flex-end;margin-top:4px">
                  <button type="submit" class="btn btn-primary btn-sm" id="fb-save-cfg-btn">
                    ${STP.icon('check')}<span>حفظ وتفعيل المزامنة</span>
                  </button>
                </div>
              </form>
              <p class="field-hint" style="margin:12px 0 0">
                تُفعّل تلقائياً ذاكرة Firestore المحلية متعددة علامات التبويب (Offline Persistence) للعمل بدون إنترنت ثم المزامنة عند عودة الاتصال.
              </p>
            </div>
          </div>

          <!-- Storage & Cloud Options -->
          <div class="card">
            <div class="card-header">
              <h3>${STP.icon('database')}<span>خيارات التخزين والنسخ الاحتياطي</span></h3>
            </div>
            <div class="card-body">
              <div class="setting-row">
                <div>
                  <strong>استبعاد صور الطلاب من المزامنة السحابية</strong>
                  <p>تبقى الصور محفوظة محلياً على جهازك فقط للبقاء بأمان تحت حد 1 MB لكل مستند في Firestore.</p>
                </div>
                <label class="switch">
                  <input type="checkbox" id="toggle-exclude-photos" ${excludePhotos ? 'checked' : ''} />
                  <span class="switch-track"><span class="switch-thumb"></span></span>
                </label>
              </div>

              <div class="setting-row">
                <div>
                  <strong>نسخة احتياطية كاملة (JSON)</strong>
                  <p>تشمل جميع الطلاب والصور والحضور والدرجات ودليل السلوك والسجلات.</p>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                  <button type="button" class="btn btn-secondary btn-xs" id="backup-export-btn">${STP.icon('download')}<span>تصدير JSON</span></button>
                  <label class="btn btn-soft btn-xs" style="cursor:pointer">
                    ${STP.icon('upload')}<span>استعادة</span>
                    <input type="file" id="backup-import-input" accept=".json,application/json" class="sr-only" />
                  </label>
                </div>
              </div>

              <div class="setting-row">
                <div>
                  <strong>البيانات التجريبية</strong>
                  <p>تحميل صف تجريبي جاهز لاختبار جميع المزايا فوراً.</p>
                </div>
                <button type="button" class="btn btn-secondary btn-xs" id="settings-demo-btn">${STP.icon('sparkles')}<span>تحميل تجريبية</span></button>
              </div>

              <div class="setting-row">
                <div>
                  <strong style="color:var(--danger)">مسح جميع البيانات المحلية</strong>
                  <p>حذف كافة السجلات المحفوظة على هذا الجهاز والبدء من دفتر فارغ.</p>
                </div>
                <button type="button" class="btn btn-danger-soft btn-xs" id="settings-reset-btn">${STP.icon('trash')}<span>مسح الكل</span></button>
              </div>
            </div>
          </div>

          <!-- Architecture / Security Note -->
          <div class="card">
            <div class="card-header">
              <h3>${STP.icon('bookOpen')}<span>قواعد أمان Firestore الموصى بها</span></h3>
            </div>
            <div class="card-body">
              <p class="field-hint" style="margin:0 0 10px">
                أضف هذه القواعد في Firebase Console لضمان عزل بيانات كل معلم تلقائياً حسب <code>request.auth.uid</code>:
              </p>
              <pre dir="ltr" style="margin:0;padding:12px 14px;border-radius:12px;background:#0f172a;color:#e2e8f0;font-size:0.75rem;overflow-x:auto;line-height:1.5">rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /teachers/{uid}/{document=**} {
      allow read, write: if request.auth != null
                         && request.auth.uid == uid;
    }
  }
}</pre>
            </div>
          </div>
        </div>
      </div>
    `;

    // Events
    container.querySelector('#toggle-exclude-photos')?.addEventListener('change', (e) => {
      STP.store.setExcludePhotos(e.target.checked);
      STP.toast(e.target.checked ? 'سيتم استبعاد الصور من الرفع السحابي مع إبقائها محلياً.' : 'تم تفعيل مزامنة الصور المضغوطة سحابياً.', 'info');
    });

    container.querySelector('#manual-sync-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        const res = await STP.store.manualSyncNow();
        STP.toast(
          res === 'pushed' ? 'تم رفع أحدث التعديلات إلى السحابة.' :
          res === 'pulled' ? 'تم جلب أحدث البيانات من السحابة.' :
          'بياناتك متزامنة ومحدثة بالكامل.',
          'success'
        );
      } catch (err) {
        STP.toast(err.message || 'تعذرت المزامنة.', 'error');
      } finally {
        btn.disabled = false;
      }
    });

    container.querySelector('#force-push-btn')?.addEventListener('click', async () => {
      try {
        const ok = await STP.store.forcePushLocalToCloud();
        if (ok) STP.toast('تم رفع البيانات المحلية إلى السحابة.', 'success');
      } catch (err) {
        STP.toast(err.message || 'تعذر الرفع.', 'error');
      }
    });

    container.querySelector('#migrate-upload-btn')?.addEventListener('click', async () => {
      try {
        const ok = await STP.store.migrateLocalToCloud();
        if (ok) STP.toast('تم رفع بياناتك المحلية إلى حسابك السحابي بنجاح!', 'success');
        renderSettingsView(container);
      } catch (err) {
        STP.toast(err.message || 'فشل رفع البيانات المحلية.', 'error');
      }
    });

    container.querySelector('#migrate-dismiss-btn')?.addEventListener('click', () => {
      STP.store.dismissMigrationOffer();
      renderSettingsView(container);
    });

    container.querySelector('#copy-uid-btn')?.addEventListener('click', () => {
      if (navigator.clipboard && sync.uid) {
        navigator.clipboard.writeText(sync.uid).then(() => STP.toast('تم نسخ المعرّف (UID).', 'info', 1800));
      }
    });

    container.querySelector('#signout-btn')?.addEventListener('click', async () => {
      const ok = await STP.confirmDialog({
        title: 'تسجيل الخروج',
        message: 'سيتم فصل جميع مستمعات المزامنة السحابية فوراً ومسح الذاكرة السحابية المؤقتة. هل تريد المتابعة؟',
        confirmText: 'تسجيل الخروج',
      });
      if (!ok) return;
      await STP.store.signOut();
      STP.toast('تم تسجيل الخروج بأمان.', 'info');
      renderSettingsView(container);
    });

    container.querySelectorAll('[data-amode]').forEach((b) =>
      b.addEventListener('click', () => {
        authMode = b.dataset.amode;
        renderSettingsView(container);
      })
    );

    const showAuthErr = (msg) => {
      const box = container.querySelector('#auth-error-box');
      if (box) {
        box.innerHTML = `${STP.icon('alertTriangle')}<div>${STP.esc(msg)}</div>`;
        box.classList.remove('hidden');
      }
    };

    container.querySelector('#fb-auth-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = container.querySelector('#auth-email').value.trim();
      const pass = container.querySelector('#auth-pass').value;
      const btn = container.querySelector('#auth-submit-btn');
      btn.disabled = true;
      try {
        if (authMode === 'signup') {
          const name = container.querySelector('#auth-name')?.value || '';
          await STP.store.signUpEmail(email, pass, name);
          STP.toast('تم إنشاء الحساب وتسجيل الدخول بنجاح!', 'success');
        } else {
          await STP.store.signInEmail(email, pass);
          STP.toast('تم تسجيل الدخول بنجاح!', 'success');
        }
        renderSettingsView(container);
      } catch (err) {
        showAuthErr(STP.firebaseAuthErrorArabic(err));
      } finally {
        btn.disabled = false;
      }
    });

    container.querySelector('#google-signin-btn')?.addEventListener('click', async () => {
      try {
        await STP.store.signInGoogle();
        STP.toast('تم تسجيل الدخول بحساب Google!', 'success');
        renderSettingsView(container);
      } catch (err) {
        showAuthErr(STP.firebaseAuthErrorArabic(err));
      }
    });

    // Quick JSON paste helper for Firebase config
    container.querySelector('#fb-paste')?.addEventListener('input', (e) => {
      const txt = e.target.value;
      const grab = (k) => {
        const m = txt.match(new RegExp(`["']?${k}["']?\\s*[:=]\\s*["']([^"']+)["']`));
        return m ? m[1] : '';
      };
      const apiKey = grab('apiKey');
      const projectId = grab('projectId');
      const authDomain = grab('authDomain');
      const appId = grab('appId');
      if (apiKey) container.querySelector('#fb-apiKey').value = apiKey;
      if (projectId) container.querySelector('#fb-projectId').value = projectId;
      if (authDomain) container.querySelector('#fb-authDomain').value = authDomain;
      if (appId) container.querySelector('#fb-appId').value = appId;
    });

    container.querySelector('#fb-config-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const config = {
        apiKey: container.querySelector('#fb-apiKey').value.trim(),
        projectId: container.querySelector('#fb-projectId').value.trim(),
        authDomain: container.querySelector('#fb-authDomain').value.trim(),
        appId: container.querySelector('#fb-appId').value.trim(),
      };
      const btn = container.querySelector('#fb-save-cfg-btn');
      btn.disabled = true;
      try {
        await STP.store.saveFirebaseConfig(config);
        STP.toast('تم حفظ إعدادات Firebase وتفعيل وضع المزامنة!', 'success');
        renderSettingsView(container);
      } catch (err) {
        STP.toast(err.message || 'تعذر تهيئة Firebase.', 'error', 5500);
      } finally {
        btn.disabled = false;
      }
    });

    container.querySelector('#fb-disconnect-btn')?.addEventListener('click', async () => {
      const ok = await STP.confirmDialog({
        title: 'العودة إلى الوضع المحلي فقط',
        message: 'سيتم تسجيل الخروج وحذف إعدادات Firebase من هذا المتصفح مع الاحتفاظ ببياناتك المحلية.',
        confirmText: 'العودة لمحلي فقط',
        danger: true,
      });
      if (!ok) return;
      await STP.store.clearFirebaseConfig();
      STP.toast('تم التحويل إلى وضع محلي فقط.', 'info');
      renderSettingsView(container);
    });

    container.querySelector('#backup-export-btn')?.addEventListener('click', () => {
      const blob = new Blob([STP.store.exportJsonBackup()], { type: 'application/json;charset=utf-8' });
      STP.downloadBlob(blob, `نسخة-احتياطية-دفتر-المعلم-${STP.todayISO()}.json`);
      STP.toast('تم تنزيل النسخة الاحتياطية (JSON).', 'success');
    });

    container.querySelector('#backup-import-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const ok = await STP.confirmDialog({
        title: 'استعادة نسخة احتياطية',
        message: 'سيتم استبدال البيانات المحلية الحالية بمحتويات ملف JSON المختار. هل تريد المتابعة؟',
        confirmText: 'استعادة البيانات',
        danger: true,
      });
      if (!ok) { e.target.value = ''; return; }
      try {
        const text = await file.text();
        await STP.store.importJsonBackup(text);
        STP.toast('تمت استعادة النسخة الاحتياطية بنجاح!', 'success');
      } catch (err) {
        STP.toast(err.message || 'تعذر استعادة النسخة الاحتياطية.', 'error');
      }
      e.target.value = '';
    });

    container.querySelector('#settings-demo-btn')?.addEventListener('click', async () => {
      const ok = await STP.confirmDialog({
        title: 'تحميل البيانات التجريبية',
        message: 'سيتم استبدال البيانات الحالية بصف تجريبي (8 طلاب عبر 3 شعب). هل تريد المتابعة؟',
        confirmText: 'تحميل',
      });
      if (!ok) return;
      await STP.store.loadDemoData();
      STP.toast('تم تحميل البيانات التجريبية.', 'success');
    });

    container.querySelector('#settings-reset-btn')?.addEventListener('click', async () => {
      const ok = await STP.confirmDialog({
        title: 'مسح جميع البيانات المحلية',
        message: 'تحذير: سيتم حذف جميع الطلاب والدرجات وسجلات الحضور والسلوك من هذا الجهاز نهائياً.',
        confirmText: 'نعم، مسح الكل',
        danger: true,
      });
      if (!ok) return;
      await STP.store.clearAllData();
      STP.toast('تم مسح جميع البيانات المحلية.', 'info');
    });
  }

  STP.views = STP.views || {};
  STP.views.behavior = renderBehaviorView;
  STP.views.excel = renderExcelView;
  STP.views.settings = renderSettingsView;
})(window);
