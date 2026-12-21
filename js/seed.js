/* ==========================================================================
   seed.js — Default schema, behavior catalog, and realistic Arabic demo data
   ========================================================================== */
(function (global) {
  'use strict';

  const STP = (global.STP = global.STP || {});

  function defaultGradingSchema() {
    return {
      updatedAt: new Date().toISOString(),
      groups: {
        continuous: {
          id: 'continuous',
          title: 'التقويم المستمر',
          items: [
            { id: 'c_quiz1', name: 'اختبار قصير 1', maxScore: 10 },
            { id: 'c_oral', name: 'مشاركة شفوية', maxScore: 5 },
            { id: 'c_quiz2', name: 'اختبار قصير 2', maxScore: 10 },
            { id: 'c_hw', name: 'الواجبات', maxScore: 5 },
          ],
        },
        external: {
          id: 'external',
          title: 'الأنشطة الخارجية',
          items: [
            { id: 'e_project', name: 'مشروع ميداني', maxScore: 15 },
            { id: 'e_research', name: 'بحث وتقرير', maxScore: 10 },
            { id: 'e_team', name: 'عمل جماعي', maxScore: 5 },
          ],
        },
      },
    };
  }

  function defaultBehaviorCatalog() {
    const now = new Date().toISOString();
    return [
      { id: 'cat_pos_1', label: 'مشاركة صفية متميزة', type: 'positive', weight: 2, updatedAt: now },
      { id: 'cat_pos_2', label: 'مساعدة الزملاء والتعاون', type: 'positive', weight: 3, updatedAt: now },
      { id: 'cat_pos_3', label: 'التزام تام بالواجبات', type: 'positive', weight: 2, updatedAt: now },
      { id: 'cat_pos_4', label: 'مبادرة وإبداع في النشاط', type: 'positive', weight: 4, updatedAt: now },
      { id: 'cat_neg_1', label: 'عدم إحضار الأدوات المدرسية', type: 'negative', weight: 1, updatedAt: now },
      { id: 'cat_neg_2', label: 'أحاديث جانبية أثناء الشرح', type: 'negative', weight: 2, updatedAt: now },
      { id: 'cat_neg_3', label: 'تأخر في تسليم الواجب', type: 'negative', weight: 2, updatedAt: now },
      { id: 'cat_neg_4', label: 'تأخر متكرر عن الحصة', type: 'negative', weight: 3, updatedAt: now },
    ];
  }

  function buildDemoState() {
    const now = new Date().toISOString();
    const today = STP.todayISO();
    const d1 = STP.shiftDateISO(today, -1);
    const d2 = STP.shiftDateISO(today, -2);
    const d3 = STP.shiftDateISO(today, -3);

    const students = [
      { id: 'st_1', name: 'أحمد خالد المنصور', className: '7-1', dob: '2013-03-14', photo: '', updatedAt: now },
      { id: 'st_2', name: 'فاطمة محمد العلي', className: '7-1', dob: '2013-07-22', photo: '', updatedAt: now },
      { id: 'st_3', name: 'عمر سعيد الزهراني', className: '7-1', dob: '2012-11-05', photo: '', updatedAt: now },
      { id: 'st_4', name: 'مريم يوسف الحسن', className: '7-2', dob: '2013-01-19', photo: '', updatedAt: now },
      { id: 'st_5', name: 'راشد عبدالله الشامسي', className: '7-2', dob: '2013-05-08', photo: '', updatedAt: now },
      { id: 'st_6', name: 'نورة سالم القحطاني', className: '7-2', dob: '2012-12-30', photo: '', updatedAt: now },
      { id: 'st_7', name: 'يوسف إبراهيم الدوسري', className: '7-3', dob: '2013-09-12', photo: '', updatedAt: now },
      { id: 'st_8', name: 'سارة ناصر المطيري', className: '7-3', dob: '2013-04-27', photo: '', updatedAt: now },
    ];

    const attendance = {
      [d3]: { updatedAt: now, records: { st_1: 'present', st_2: 'present', st_3: 'late', st_4: 'present', st_5: 'present', st_6: 'excused', st_7: 'present', st_8: 'present' } },
      [d2]: { updatedAt: now, records: { st_1: 'present', st_2: 'present', st_3: 'present', st_4: 'present', st_5: 'absent', st_6: 'present', st_7: 'present', st_8: 'present' } },
      [d1]: { updatedAt: now, records: { st_1: 'present', st_2: 'present', st_3: 'present', st_4: 'late', st_5: 'present', st_6: 'present', st_7: 'absent', st_8: 'present' } },
      [today]: { updatedAt: now, records: { st_1: 'present', st_2: 'present', st_3: 'present', st_4: 'present', st_5: 'present', st_6: 'present', st_7: 'late', st_8: 'present' } },
    };

    const grades = {
      st_1: { updatedAt: now, scores: { c_quiz1: 9.5, c_oral: 5, c_quiz2: 9, c_hw: 5, e_project: 14, e_research: 9, e_team: 5 } },
      st_2: { updatedAt: now, scores: { c_quiz1: 10, c_oral: 5, c_quiz2: 9.5, c_hw: 5, e_project: 15, e_research: 10, e_team: 5 } },
      st_3: { updatedAt: now, scores: { c_quiz1: 7.5, c_oral: 4, c_quiz2: 8, c_hw: 4, e_project: 12, e_research: 7.5, e_team: 4 } },
      st_4: { updatedAt: now, scores: { c_quiz1: 8.5, c_oral: 4.5, c_quiz2: 9, c_hw: 5, e_project: 13.5, e_research: 8.5, e_team: 4.5 } },
      st_5: { updatedAt: now, scores: { c_quiz1: 6, c_oral: 3.5, c_quiz2: 6.5, c_hw: 3.5, e_project: 10, e_research: 7, e_team: 4 } },
      st_6: { updatedAt: now, scores: { c_quiz1: 9, c_oral: 4.5, c_quiz2: 8.5, c_hw: 5, e_project: 13, e_research: 9, e_team: 5 } },
      st_7: { updatedAt: now, scores: { c_quiz1: 5.5, c_oral: 3, c_quiz2: 6, c_hw: 3, e_project: 9, e_research: 6, e_team: 3.5 } },
      st_8: { updatedAt: now, scores: { c_quiz1: 9.5, c_oral: 5, c_quiz2: 9.5, c_hw: 5, e_project: 14.5, e_research: 9.5, e_team: 5 } },
    };

    const behaviorLogs = [
      {
        id: 'log_1',
        studentId: 'st_2',
        catalogId: 'cat_pos_4',
        label: 'مبادرة وإبداع في النشاط',
        type: 'positive',
        weight: 4,
        note: 'قدمت عرضاً منظماً ومبتكراً أمام الصف حول المشروع الميداني.',
        timestamp: new Date(Date.now() - 3600 * 1000 * 5).toISOString(),
        updatedAt: now,
      },
      {
        id: 'log_2',
        studentId: 'st_1',
        catalogId: 'cat_pos_1',
        label: 'مشاركة صفية متميزة',
        type: 'positive',
        weight: 2,
        note: 'إجابات دقيقة ومشاركة فعّالة خلال الحصة.',
        timestamp: new Date(Date.now() - 3600 * 1000 * 26).toISOString(),
        updatedAt: now,
      },
      {
        id: 'log_3',
        studentId: 'st_5',
        catalogId: 'cat_neg_3',
        label: 'تأخر في تسليم الواجب',
        type: 'negative',
        weight: 2,
        note: 'تم التذكير بتسليم واجب الوحدة الثانية غداً.',
        timestamp: new Date(Date.now() - 3600 * 1000 * 48).toISOString(),
        updatedAt: now,
      },
      {
        id: 'log_4',
        studentId: 'st_7',
        catalogId: 'cat_neg_4',
        label: 'تأخر متكرر عن الحصة',
        type: 'negative',
        weight: 3,
        note: 'حضر بعد بداية الحصة بـ 10 دقائق.',
        timestamp: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
        updatedAt: now,
      },
      {
        id: 'log_5',
        studentId: 'st_8',
        catalogId: 'cat_pos_2',
        label: 'مساعدة الزملاء والتعاون',
        type: 'positive',
        weight: 3,
        note: 'ساعدت مجموعتها في تنظيم التقرير النهائي.',
        timestamp: new Date(Date.now() - 3600 * 1000 * 18).toISOString(),
        updatedAt: now,
      },
    ];

    return {
      students,
      attendance,
      gradingSchema: defaultGradingSchema(),
      grades,
      behaviorCatalog: defaultBehaviorCatalog(),
      behaviorLogs,
      meta: {
        isDemo: true,
        updatedAt: now,
        schemaVersion: 1,
        excludePhotosFromCloud: false,
      },
    };
  }

  function buildEmptyState() {
    const now = new Date().toISOString();
    return {
      students: [],
      attendance: {},
      gradingSchema: defaultGradingSchema(),
      grades: {},
      behaviorCatalog: defaultBehaviorCatalog(),
      behaviorLogs: [],
      meta: {
        isDemo: false,
        updatedAt: now,
        schemaVersion: 1,
        excludePhotosFromCloud: false,
      },
    };
  }

  STP.defaultGradingSchema = defaultGradingSchema;
  STP.defaultBehaviorCatalog = defaultBehaviorCatalog;
  STP.buildDemoState = buildDemoState;
  STP.buildEmptyState = buildEmptyState;
})(window);
