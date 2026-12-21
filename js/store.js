/* ==========================================================================
   store.js — Central Reactive State Store & StorageAdapter Orchestration
   ========================================================================== */
(function (global) {
  'use strict';

  const STP = (global.STP = global.STP || {});

  const listeners = new Set();

  const localAdapter = new STP.LocalStorageAdapter();
  let cloudAdapter = null;

  const store = {
    state: STP.buildEmptyState(),
    ui: {
      activeView: 'students', // students | attendance | grades | behavior | excel | settings
      searchQuery: '',
      selectedClass: 'ALL',
      attendanceDate: STP.todayISO(),
      studentsDisplay: 'grid', // grid | table
      drawerStudentId: null,
      drawerTab: 'grades', // grades | attendance | behavior
      behaviorFilterType: 'all', // all | positive | negative
      behaviorFilterStudentId: '',
      showSchemaEditor: false,
      excelImport: null, // { filename, rawRows, headers, hasHeader, mapping }
      exportClassFilter: 'ALL',
    },
    firebaseConfig: null,
    sync: {
      mode: 'local', // local | cloud
      status: 'local', // local | online | pending | signedout
      pendingCount: 0,
      lastSyncAt: null,
      isOffline: !navigator.onLine,
      uid: null,
      email: null,
      provider: '',
      authInitialized: false,
      error: null,
    },
    migrationOffer: null, // { localCount, cloudCount, cloudUpdatedAt, localUpdatedAt }
    _saveTimer: null,
  };

  function emit(reason = 'change') {
    listeners.forEach((fn) => {
      try { fn(reason); } catch (e) { console.error('Store listener error:', e); }
    });
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function scheduleLocalSave() {
    clearTimeout(store._saveTimer);
    store._saveTimer = setTimeout(() => {
      localAdapter.saveState(store.state).catch((e) => console.warn('Local save error:', e));
    }, 120);
  }

  function touchMeta() {
    store.state.meta = store.state.meta || {};
    store.state.meta.updatedAt = new Date().toISOString();
    store.state.meta.isDemo = false;
  }

  function isCloudActive() {
    return Boolean(cloudAdapter && cloudAdapter.user && store.sync.mode === 'cloud');
  }

  // --- Cloud Adapter Callbacks ---
  function initCloudAdapterInstance() {
    if (cloudAdapter) return cloudAdapter;
    cloudAdapter = new STP.FirebaseStorageAdapter({
      onSyncState: (s) => {
        store.sync.status = store.firebaseConfig ? s.status : 'local';
        store.sync.mode = store.firebaseConfig ? 'cloud' : 'local';
        store.sync.pendingCount = s.pendingCount;
        store.sync.lastSyncAt = s.lastSyncAt || store.sync.lastSyncAt;
        store.sync.isOffline = s.isOffline;
        store.sync.uid = s.uid;
        store.sync.email = s.email;
        store.sync.provider = s.provider;
        emit('sync');
      },
      onAuthChange: async (user) => {
        if (user) {
          store.sync.authInitialized = true;
          store.sync.uid = user.uid;
          store.sync.email = user.email;
          store.sync.provider = cloudAdapter.getProviderLabel();
          store.sync.mode = 'cloud';
          cloudAdapter.excludePhotos = Boolean(store.state.meta?.excludePhotosFromCloud);
          // Check whether local data exists to offer safe one-time migration
          try {
            const summary = await cloudAdapter.fetchCloudMetaSummary();
            const hasLocalReal =
              localAdapter.hasMeaningfulData(store.state) && !store.state.meta?.migratedToUid;
            if (hasLocalReal && (!summary.exists || summary.studentCount === 0)) {
              store.migrationOffer = {
                localCount: store.state.students.length,
                cloudCount: summary.studentCount,
                cloudUpdatedAt: summary.updatedAt,
                localUpdatedAt: store.state.meta?.updatedAt || null,
                cloudIsNewer: false,
              };
            } else if (hasLocalReal && summary.exists) {
              const cloudTime = summary.updatedAt ? new Date(summary.updatedAt).getTime() : 0;
              const localTime = store.state.meta?.updatedAt ? new Date(store.state.meta.updatedAt).getTime() : 0;
              store.migrationOffer = {
                localCount: store.state.students.length,
                cloudCount: summary.studentCount,
                cloudUpdatedAt: summary.updatedAt,
                localUpdatedAt: store.state.meta?.updatedAt || null,
                cloudIsNewer: cloudTime > localTime,
              };
            } else {
              store.migrationOffer = null;
            }
          } catch (e) {
            console.warn('Could not check cloud summary:', e);
          }
          emit('auth');
        } else {
          // On sign-out, clear migration offer and revert sensitive in-memory cloud state safely
          store.migrationOffer = null;
          store.sync.uid = null;
          store.sync.email = null;
          store.sync.provider = '';
          store.sync.status = store.firebaseConfig ? 'signedout' : 'local';
          emit('auth');
        }
      },
      onCloudSnapshot: (cloudState) => {
        if (!cloudAdapter?.user) return;
        if (!cloudState.hasAnyCloudDoc) return;

        // Preserve local cached student photos if excludePhotosFromCloud is enabled
        const localPhotoMap = new Map(store.state.students.map((s) => [s.id, s.photo || '']));
        const mergedStudents = cloudState.students.map((s) => ({
          ...s,
          photo: s.photo || localPhotoMap.get(s.id) || '',
        }));

        store.state = {
          students: mergedStudents,
          attendance: cloudState.attendance || {},
          grades: cloudState.grades || {},
          gradingSchema: cloudState.gradingSchema || store.state.gradingSchema || STP.defaultGradingSchema(),
          behaviorCatalog:
            cloudState.behaviorCatalog && cloudState.behaviorCatalog.length > 0
              ? cloudState.behaviorCatalog
              : store.state.behaviorCatalog,
          behaviorLogs: cloudState.behaviorLogs || [],
          meta: {
            ...(store.state.meta || {}),
            ...(cloudState.meta || {}),
            excludePhotosFromCloud:
              typeof store.state.meta?.excludePhotosFromCloud === 'boolean'
                ? store.state.meta.excludePhotosFromCloud
                : Boolean(cloudState.meta?.excludePhotosFromCloud),
            isDemo: false,
          },
        };
        scheduleLocalSave();
        emit('data');
      },
    });
    return cloudAdapter;
  }

  // --- Bootstrap ---
  async function init() {
    await localAdapter.init();
    const saved = await localAdapter.loadState();
    if (saved) {
      store.state = saved;
    } else {
      store.state = STP.buildDemoState();
      await localAdapter.saveState(store.state);
    }

    const cfg = await localAdapter.loadFirebaseConfig();
    if (cfg && cfg.apiKey && cfg.projectId && cfg.appId && cfg.authDomain) {
      store.firebaseConfig = cfg;
      store.sync.mode = 'cloud';
      store.sync.status = 'signedout';
      initCloudAdapterInstance();
      cloudAdapter.excludePhotos = Boolean(store.state.meta?.excludePhotosFromCloud);
      if (!cloudAdapter.isFileProtocol()) {
        try {
          await cloudAdapter.initialize(cfg);
        } catch (err) {
          console.warn('Auto Firebase init failed:', err);
          store.sync.error = err.message;
        }
      }
    }
    emit('init');
  }

  // --- Firebase Settings & Auth Actions ---
  async function saveFirebaseConfig(config) {
    if (!config || !config.apiKey || !config.projectId || !config.appId || !config.authDomain) {
      throw new Error('يرجى إدخال apiKey و projectId و appId و authDomain كاملة.');
    }
    await localAdapter.saveFirebaseConfig(config);
    store.firebaseConfig = config;
    store.sync.mode = 'cloud';
    store.sync.status = 'signedout';
    store.sync.error = null;
    initCloudAdapterInstance();
    cloudAdapter.excludePhotos = Boolean(store.state.meta?.excludePhotosFromCloud);
    await cloudAdapter.initialize(config);
    emit('sync');
  }

  async function clearFirebaseConfig() {
    if (cloudAdapter) {
      if (cloudAdapter.user) await cloudAdapter.signOut();
      cloudAdapter.detachAllListeners();
    }
    await localAdapter.saveFirebaseConfig(null);
    store.firebaseConfig = null;
    store.sync.mode = 'local';
    store.sync.status = 'local';
    store.sync.uid = null;
    store.sync.email = null;
    store.sync.provider = '';
    store.sync.error = null;
    store.migrationOffer = null;
    emit('sync');
  }

  async function signInEmail(email, password) {
    initCloudAdapterInstance();
    if (!cloudAdapter.auth && store.firebaseConfig) await cloudAdapter.initialize(store.firebaseConfig);
    return await cloudAdapter.signInEmail(email, password);
  }

  async function signUpEmail(email, password, displayName) {
    initCloudAdapterInstance();
    if (!cloudAdapter.auth && store.firebaseConfig) await cloudAdapter.initialize(store.firebaseConfig);
    return await cloudAdapter.signUpEmail(email, password, displayName);
  }

  async function signInGoogle() {
    initCloudAdapterInstance();
    if (!cloudAdapter.auth && store.firebaseConfig) await cloudAdapter.initialize(store.firebaseConfig);
    return await cloudAdapter.signInGoogle();
  }

  async function signOut() {
    if (cloudAdapter) {
      await cloudAdapter.signOut();
    }
    // Reload clean local state after detaching listeners & clearing cloud memory
    const saved = await localAdapter.loadState();
    store.state = saved || STP.buildEmptyState();
    store.ui.drawerStudentId = null;
    emit('data');
    emit('sync');
  }

  async function migrateLocalToCloud() {
    if (!isCloudActive()) throw new Error('يجب تسجيل الدخول أولاً.');
    // Conflict check before overwriting newer cloud data
    const summary = await cloudAdapter.fetchCloudMetaSummary();
    if (summary.exists && summary.updatedAt) {
      const cloudTime = new Date(summary.updatedAt).getTime();
      const localTime = store.state.meta?.updatedAt ? new Date(store.state.meta.updatedAt).getTime() : 0;
      if (cloudTime > localTime) {
        const ok = await STP.confirmDialog({
          title: 'تعارض في البيانات السحابية',
          message: `توجد بيانات أحدث في السحابة (${summary.studentCount} طالب، آخر تحديث: ${STP.formatArabicDateTime(summary.updatedAt)}). هل تريد استبدالها بالبيانات المحلية الحالية؟`,
          confirmText: 'نعم، رفع المحلية فوق السحابة',
          cancelText: 'إلغاء والاحتفاظ بالسحابة',
          danger: true,
        });
        if (!ok) return false;
      }
    }
    store.state.meta = {
      ...(store.state.meta || {}),
      migratedToUid: cloudAdapter.user.uid,
      updatedAt: new Date().toISOString(),
    };
    await cloudAdapter.pushFullState(store.state);
    store.migrationOffer = null;
    scheduleLocalSave();
    emit('data');
    emit('sync');
    return true;
  }

  async function dismissMigrationOffer() {
    store.migrationOffer = null;
    emit('sync');
  }

  async function manualSyncNow() {
    if (!isCloudActive()) throw new Error('يجب تسجيل الدخول لتنفيذ المزامنة.');
    const summary = await cloudAdapter.fetchCloudMetaSummary();
    const cloudTime = summary.updatedAt ? new Date(summary.updatedAt).getTime() : 0;
    const localTime = store.state.meta?.updatedAt ? new Date(store.state.meta.updatedAt).getTime() : 0;

    if (!summary.exists) {
      await cloudAdapter.pushFullState(store.state);
      return 'pushed';
    }
    if (localTime > cloudTime + 1500) {
      await cloudAdapter.pushFullState(store.state);
      return 'pushed';
    }
    if (cloudTime > localTime + 1500) {
      const pulled = await cloudAdapter.pullFullState();
      if (pulled.hasAnyCloudDoc) {
        const localPhotoMap = new Map(store.state.students.map((s) => [s.id, s.photo || '']));
        store.state = {
          students: pulled.students.map((s) => ({ ...s, photo: s.photo || localPhotoMap.get(s.id) || '' })),
          attendance: pulled.attendance || {},
          grades: pulled.grades || {},
          gradingSchema: pulled.gradingSchema || store.state.gradingSchema,
          behaviorCatalog: pulled.behaviorCatalog.length ? pulled.behaviorCatalog : store.state.behaviorCatalog,
          behaviorLogs: pulled.behaviorLogs || [],
          meta: { ...(store.state.meta || {}), ...(pulled.meta || {}), isDemo: false },
        };
        scheduleLocalSave();
        emit('data');
      }
      return 'pulled';
    }
    // Equal or very close — push refresh cleanly
    await cloudAdapter.pullFullState();
    return 'synced';
  }

  async function forcePushLocalToCloud() {
    if (!isCloudActive()) throw new Error('يجب تسجيل الدخول أولاً.');
    const summary = await cloudAdapter.fetchCloudMetaSummary();
    if (summary.exists && summary.updatedAt) {
      const cloudTime = new Date(summary.updatedAt).getTime();
      const localTime = store.state.meta?.updatedAt ? new Date(store.state.meta.updatedAt).getTime() : 0;
      if (cloudTime > localTime) {
        const ok = await STP.confirmDialog({
          title: 'تأكيد استبدال بيانات السحابة',
          message: `بيانات السحابة أحدث من نسختك المحلية (آخر تحديث: ${STP.formatArabicDateTime(summary.updatedAt)}). هل أنت متأكد من الكتابة فوقها؟`,
          confirmText: 'استبدال السحابة',
          danger: true,
        });
        if (!ok) return false;
      }
    }
    await cloudAdapter.pushFullState(store.state);
    return true;
  }

  function setExcludePhotos(val) {
    store.state.meta = store.state.meta || {};
    store.state.meta.excludePhotosFromCloud = Boolean(val);
    store.state.meta.updatedAt = new Date().toISOString();
    if (cloudAdapter) cloudAdapter.excludePhotos = Boolean(val);
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.upsertMeta(store.state.meta).catch(console.warn);
    emit('sync');
  }

  // --- Data Mutations ---
  function addStudent(data) {
    const now = new Date().toISOString();
    const st = {
      id: STP.uid('st'),
      name: String(data.name || '').trim(),
      className: String(data.className || '').trim(),
      dob: data.dob ? (STP.parseDateFlexible(data.dob) || '') : '',
      photo: data.photo || '',
      updatedAt: now,
    };
    store.state.students.push(st);
    store.state.students.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.upsertStudent(st).catch(console.warn);
    emit('data');
    return st;
  }

  function bulkAddStudents(list) {
    const now = new Date().toISOString();
    const added = [];
    list.forEach((data) => {
      const st = {
        id: STP.uid('st'),
        name: String(data.name || '').trim(),
        className: String(data.className || '').trim(),
        dob: data.dob || '',
        photo: '',
        updatedAt: now,
      };
      store.state.students.push(st);
      added.push(st);
    });
    store.state.students.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) {
      added.forEach((s) => cloudAdapter.upsertStudent(s).catch(console.warn));
      cloudAdapter.upsertMeta(store.state.meta).catch(console.warn);
    }
    emit('data');
    return added.length;
  }

  function updateStudent(id, patch) {
    const st = store.state.students.find((s) => s.id === id);
    if (!st) return null;
    Object.assign(st, patch, { updatedAt: new Date().toISOString() });
    store.state.students.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.upsertStudent(st).catch(console.warn);
    emit('data');
    return st;
  }

  function deleteStudent(id) {
    store.state.students = store.state.students.filter((s) => s.id !== id);
    delete store.state.grades[id];
    Object.values(store.state.attendance).forEach((day) => {
      if (day.records && id in day.records) {
        delete day.records[id];
        day.updatedAt = new Date().toISOString();
      }
    });
    store.state.behaviorLogs = store.state.behaviorLogs.filter((l) => l.studentId !== id);
    if (store.ui.drawerStudentId === id) store.ui.drawerStudentId = null;
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.deleteStudent(id).catch(console.warn);
    emit('data');
  }

  // Attendance
  function setAttendance(dateISO, studentId, status) {
    if (!store.state.attendance[dateISO]) {
      store.state.attendance[dateISO] = { records: {}, updatedAt: new Date().toISOString() };
    }
    const day = store.state.attendance[dateISO];
    day.records[studentId] = status;
    day.updatedAt = new Date().toISOString();
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.upsertAttendanceDate(dateISO, day).catch(console.warn);
    emit('attendance');
  }

  function markAllPresent(dateISO, studentIds) {
    if (!store.state.attendance[dateISO]) {
      store.state.attendance[dateISO] = { records: {}, updatedAt: new Date().toISOString() };
    }
    const day = store.state.attendance[dateISO];
    studentIds.forEach((id) => { day.records[id] = 'present'; });
    day.updatedAt = new Date().toISOString();
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.upsertAttendanceDate(dateISO, day).catch(console.warn);
    emit('attendance');
  }

  // Dynamic Two-Group Grading Schema
  function addGradingItem(groupKey, name, maxScore) {
    const group = store.state.gradingSchema.groups[groupKey];
    if (!group) return null;
    const item = {
      id: STP.uid(groupKey === 'continuous' ? 'c' : 'e'),
      name: String(name || 'بند جديد').trim(),
      maxScore: Math.max(0.5, Number(maxScore) || 10),
    };
    group.items.push(item);
    store.state.gradingSchema.updatedAt = new Date().toISOString();
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.upsertGradingSchema(store.state.gradingSchema).catch(console.warn);
    emit('grades');
    return item;
  }

  function updateGradingItem(groupKey, itemId, patch) {
    const group = store.state.gradingSchema.groups[groupKey];
    if (!group) return;
    const item = group.items.find((x) => x.id === itemId);
    if (!item) return;
    if (patch.name !== undefined) item.name = String(patch.name).trim() || item.name;
    if (patch.maxScore !== undefined) item.maxScore = Math.max(0.5, Number(patch.maxScore) || item.maxScore);
    store.state.gradingSchema.updatedAt = new Date().toISOString();
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.upsertGradingSchema(store.state.gradingSchema).catch(console.warn);
    emit('grades');
  }

  function moveGradingItem(groupKey, itemId, delta) {
    const group = store.state.gradingSchema.groups[groupKey];
    if (!group) return;
    const idx = group.items.findIndex((x) => x.id === itemId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= group.items.length) return;
    const [moved] = group.items.splice(idx, 1);
    group.items.splice(target, 0, moved);
    store.state.gradingSchema.updatedAt = new Date().toISOString();
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.upsertGradingSchema(store.state.gradingSchema).catch(console.warn);
    emit('grades');
  }

  function deleteGradingItem(groupKey, itemId) {
    const group = store.state.gradingSchema.groups[groupKey];
    if (!group) return;
    group.items = group.items.filter((x) => x.id !== itemId);
    Object.values(store.state.grades).forEach((g) => {
      if (g.scores && itemId in g.scores) delete g.scores[itemId];
    });
    store.state.gradingSchema.updatedAt = new Date().toISOString();
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.upsertGradingSchema(store.state.gradingSchema).catch(console.warn);
    emit('grades');
  }

  function setStudentScore(studentId, itemId, rawValue) {
    if (!store.state.grades[studentId]) {
      store.state.grades[studentId] = { scores: {}, updatedAt: new Date().toISOString() };
    }
    const g = store.state.grades[studentId];
    if (rawValue === '' || rawValue === null || rawValue === undefined) {
      delete g.scores[itemId];
    } else {
      const n = Number(rawValue);
      if (Number.isFinite(n) && n >= 0) {
        g.scores[itemId] = n;
      }
    }
    g.updatedAt = new Date().toISOString();
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.upsertStudentGrades(studentId, g).catch(console.warn);
    emit('grade-cell');
  }

  // Behavior Catalog (editable without losing historical logs)
  function addCatalogItem({ label, type, weight }) {
    const item = {
      id: STP.uid('cat'),
      label: String(label || '').trim(),
      type: type === 'negative' ? 'negative' : 'positive',
      weight: Math.max(1, parseInt(weight, 10) || 1),
      updatedAt: new Date().toISOString(),
    };
    store.state.behaviorCatalog.push(item);
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.upsertCatalogItem(item).catch(console.warn);
    emit('behavior');
    return item;
  }

  function updateCatalogItem(id, patch) {
    const item = store.state.behaviorCatalog.find((c) => c.id === id);
    if (!item) return null;
    if (patch.label !== undefined) item.label = String(patch.label).trim() || item.label;
    if (patch.type !== undefined) item.type = patch.type === 'negative' ? 'negative' : 'positive';
    if (patch.weight !== undefined) item.weight = Math.max(1, parseInt(patch.weight, 10) || 1);
    item.updatedAt = new Date().toISOString();
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.upsertCatalogItem(item).catch(console.warn);
    emit('behavior');
    return item;
  }

  function deleteCatalogItem(id) {
    // Only removes from catalog; historical behaviorLogs retain snapshot label/type/weight
    store.state.behaviorCatalog = store.state.behaviorCatalog.filter((c) => c.id !== id);
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.deleteCatalogItem(id).catch(console.warn);
    emit('behavior');
  }

  // Behavior Logs
  function addBehaviorLog({ studentId, catalogId, label, type, weight, note, timestamp }) {
    const log = {
      id: STP.uid('log'),
      studentId,
      catalogId: catalogId || '',
      label: String(label || '').trim(),
      type: type === 'negative' ? 'negative' : 'positive',
      weight: Math.max(1, parseInt(weight, 10) || 1),
      note: String(note || '').trim(),
      timestamp: timestamp ? new Date(timestamp).toISOString() : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    store.state.behaviorLogs.unshift(log);
    store.state.behaviorLogs.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.upsertBehaviorLog(log).catch(console.warn);
    emit('behavior');
    return log;
  }

  function deleteBehaviorLog(logId) {
    store.state.behaviorLogs = store.state.behaviorLogs.filter((l) => l.id !== logId);
    touchMeta();
    scheduleLocalSave();
    if (isCloudActive()) cloudAdapter.deleteBehaviorLog(logId).catch(console.warn);
    emit('behavior');
  }

  // Reset / Demo / Backup Restore
  async function clearAllData() {
    store.state = STP.buildEmptyState();
    store.ui.selectedClass = 'ALL';
    store.ui.drawerStudentId = null;
    await localAdapter.saveState(store.state);
    emit('data');
  }

  async function loadDemoData() {
    store.state = STP.buildDemoState();
    store.ui.selectedClass = 'ALL';
    store.ui.drawerStudentId = null;
    await localAdapter.saveState(store.state);
    emit('data');
  }

  function exportJsonBackup() {
    return JSON.stringify(
      {
        app: 'smart-teacher-portal',
        version: 1,
        exportedAt: new Date().toISOString(),
        data: store.state,
      },
      null,
      2
    );
  }

  async function importJsonBackup(jsonText) {
    const parsed = JSON.parse(jsonText);
    const data = parsed.data || parsed;
    if (!Array.isArray(data.students) || !data.gradingSchema) {
      throw new Error('ملف النسخة الاحتياطية غير صالح أو تالف.');
    }
    store.state = {
      students: data.students,
      attendance: data.attendance || {},
      gradingSchema: data.gradingSchema,
      grades: data.grades || {},
      behaviorCatalog: Array.isArray(data.behaviorCatalog) ? data.behaviorCatalog : STP.defaultBehaviorCatalog(),
      behaviorLogs: Array.isArray(data.behaviorLogs) ? data.behaviorLogs : [],
      meta: { ...(data.meta || {}), isDemo: false, updatedAt: new Date().toISOString() },
    };
    await localAdapter.saveState(store.state);
    emit('data');
  }

  // --- Computed Helpers ---
  function getClasses() {
    const set = new Set();
    store.state.students.forEach((s) => {
      if (s.className) set.add(s.className);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar', { numeric: true }));
  }

  function getFilteredStudents(overrideClass = null, overrideQuery = null) {
    const cls = overrideClass !== null ? overrideClass : store.ui.selectedClass;
    const q = STP.normalizeText(overrideQuery !== null ? overrideQuery : store.ui.searchQuery);
    return store.state.students.filter((s) => {
      if (cls !== 'ALL' && s.className !== cls) return false;
      if (q) {
        const hay = STP.normalizeText(`${s.name} ${s.className} ${s.dob || ''}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function getAttendanceSummary(studentId) {
    let present = 0, absent = 0, excused = 0, late = 0;
    const history = [];
    Object.entries(store.state.attendance).forEach(([dateKey, day]) => {
      const status = day.records?.[studentId];
      if (!status) return;
      if (status === 'present') present++;
      else if (status === 'absent') absent++;
      else if (status === 'excused') excused++;
      else if (status === 'late') late++;
      history.push({ date: dateKey, status });
    });
    history.sort((a, b) => b.date.localeCompare(a.date));
    const total = present + absent + excused + late;
    const effectivePresent = present + late;
    const rate = total > 0 ? Math.round((effectivePresent / total) * 100) : null;
    return { present, absent, excused, late, total, rate, history };
  }

  function getGradeSummary(studentId) {
    const schema = store.state.gradingSchema.groups;
    const scores = store.state.grades[studentId]?.scores || {};

    const calcGroup = (g) => {
      let sum = 0;
      let max = 0;
      let hasAny = false;
      const items = (g.items || []).map((it) => {
        const m = Number(it.maxScore) || 0;
        max += m;
        const val = scores[it.id];
        if (val !== undefined && val !== null && val !== '' && Number.isFinite(Number(val))) {
          sum += Number(val);
          hasAny = true;
          return { ...it, score: Number(val), maxScore: m };
        }
        return { ...it, score: null, maxScore: m };
      });
      return { sum: Math.round(sum * 100) / 100, max: Math.round(max * 100) / 100, hasAny, items };
    };

    const continuous = calcGroup(schema.continuous);
    const external = calcGroup(schema.external);
    const total = Math.round((continuous.sum + external.sum) * 100) / 100;
    const maxTotal = Math.round((continuous.max + external.max) * 100) / 100;
    const hasAny = continuous.hasAny || external.hasAny;
    const pct = maxTotal > 0 && hasAny ? Math.round((total / maxTotal) * 1000) / 10 : null;
    const status = STP.gradeStatus(pct);
    return { continuous, external, total, maxTotal, pct, hasAny, status };
  }

  function getBehaviorSummary(studentId) {
    const logs = store.state.behaviorLogs.filter((l) => l.studentId === studentId);
    let posCount = 0, negCount = 0, posPts = 0, negPts = 0;
    logs.forEach((l) => {
      const w = Number(l.weight) || 1;
      if (l.type === 'positive') { posCount++; posPts += w; }
      else { negCount++; negPts += w; }
    });
    return { posCount, negCount, posPts, negPts, netPts: posPts - negPts, logs };
  }

  STP.store = Object.assign(store, {
    subscribe,
    emit,
    init,
    isCloudActive,
    saveFirebaseConfig,
    clearFirebaseConfig,
    signInEmail,
    signUpEmail,
    signInGoogle,
    signOut,
    migrateLocalToCloud,
    dismissMigrationOffer,
    manualSyncNow,
    forcePushLocalToCloud,
    setExcludePhotos,
    addStudent,
    bulkAddStudents,
    updateStudent,
    deleteStudent,
    setAttendance,
    markAllPresent,
    addGradingItem,
    updateGradingItem,
    moveGradingItem,
    deleteGradingItem,
    setStudentScore,
    addCatalogItem,
    updateCatalogItem,
    deleteCatalogItem,
    addBehaviorLog,
    deleteBehaviorLog,
    clearAllData,
    loadDemoData,
    exportJsonBackup,
    importJsonBackup,
    getClasses,
    getFilteredStudents,
    getAttendanceSummary,
    getGradeSummary,
    getBehaviorSummary,
  });
})(window);
