/* ==========================================================================
   storage-firebase.js — FirebaseStorageAdapter (UID-Bound, Offline-First)
   - Dynamic modular Firebase v10 SDK import (zero build step)
   - Strictly binds ALL paths to auth.currentUser.uid (no manual override)
   - Persistent local cache (multi-tab where available)
   - Immediate listener detach on sign-out BEFORE clearing cloud state
   - Conflict detection via updatedAt timestamps
   - Optional photo exclusion to stay safely below 1 MB Firestore doc limit
   ========================================================================== */
(function (global) {
  'use strict';

  const STP = (global.STP = global.STP || {});
  const FB_VERSION = '10.14.1';

  class FirebaseStorageAdapter {
    constructor(callbacks = {}) {
      this.mode = 'cloud';
      this.callbacks = callbacks; // { onAuthChange, onCloudSnapshot, onSyncState }
      this.sdk = null;
      this.app = null;
      this.auth = null;
      this.db = null;
      this.config = null;
      this.user = null;
      this.unsubscribers = [];
      this.authUnsub = null;
      this.pendingCount = 0;
      this.isOffline = !navigator.onLine;
      this.lastSyncAt = null;
      this.excludePhotos = false;
      this._cloudCache = this._emptyCollections();

      window.addEventListener('online', () => {
        this.isOffline = false;
        this._emitSyncState();
      });
      window.addEventListener('offline', () => {
        this.isOffline = true;
        this._emitSyncState();
      });
    }

    _emptyCollections() {
      return {
        students: new Map(),
        attendance: new Map(),
        grades: new Map(),
        behaviorCatalog: new Map(),
        behaviorLogs: new Map(),
        gradingSchema: null,
        meta: null,
        rootUpdatedAt: null,
      };
    }

    isFileProtocol() {
      return window.location.protocol === 'file:';
    }

    validateConfig(cfg) {
      if (!cfg || typeof cfg !== 'object') return false;
      return Boolean(cfg.apiKey && cfg.projectId && cfg.appId && cfg.authDomain);
    }

    async loadSdk() {
      if (this.sdk) return this.sdk;
      if (this.isFileProtocol()) {
        throw new Error('لا يمكن تشغيل مصادقة Firebase مباشرة عبر بروتوكول file://. يرجى فتح التطبيق عبر خادم محلي (http://localhost) أو استضافة HTTPS.');
      }
      const base = `https://www.gstatic.com/firebasejs/${FB_VERSION}`;
      const [appMod, authMod, fsMod] = await Promise.all([
        import(`${base}/firebase-app.js`),
        import(`${base}/firebase-auth.js`),
        import(`${base}/firebase-firestore.js`),
      ]);
      this.sdk = { appMod, authMod, fsMod };
      return this.sdk;
    }

    async initialize(config) {
      if (!this.validateConfig(config)) {
        throw new Error('بيانات إعداد Firebase غير مكتملة (apiKey, projectId, appId, authDomain مطلوبة).');
      }
      const { appMod, authMod, fsMod } = await this.loadSdk();

      // Tear down previous listeners cleanly if re-initializing
      this.detachAllListeners();
      if (this.authUnsub) {
        this.authUnsub();
        this.authUnsub = null;
      }

      const prevProjectId = this.config?.projectId;
      const appName = `stp_${config.projectId}`;
      const existing = appMod.getApps().find((a) => a.name === appName);
      this.app = existing || appMod.initializeApp(config, appName);
      this.config = config;
      this.auth = authMod.getAuth(this.app);

      try {
        await authMod.setPersistence(this.auth, authMod.browserLocalPersistence);
      } catch (e) {
        console.warn('Auth persistence fallback:', e);
      }

      // Initialize Firestore with offline persistent local cache (multi-tab where available)
      if (!this.db || prevProjectId !== config.projectId) {
        this.db = null;
        try {
          if (fsMod.initializeFirestore && fsMod.persistentLocalCache) {
            const tabManager = fsMod.persistentMultipleTabManager
              ? fsMod.persistentMultipleTabManager()
              : undefined;
            this.db = fsMod.initializeFirestore(this.app, {
              localCache: fsMod.persistentLocalCache(tabManager ? { tabManager } : {}),
            });
          } else {
            this.db = fsMod.getFirestore(this.app);
          }
        } catch (err) {
          console.warn('Multi-tab persistent cache unavailable, falling back:', err);
          try {
            this.db = fsMod.initializeFirestore(this.app, {
              localCache: fsMod.persistentLocalCache ? fsMod.persistentLocalCache() : undefined,
            });
          } catch {
            this.db = fsMod.getFirestore(this.app);
          }
        }
      }

      // Bind Auth state observer
      this.authUnsub = authMod.onAuthStateChanged(this.auth, async (user) => {
        if (user) {
          this.user = user;
          try {
            await this.ensureTeacherRootDoc();
            this.attachScopedListeners();
          } catch (err) {
            console.warn('Error initializing teacher root doc:', err);
          }
          this._emitSyncState();
          if (this.callbacks.onAuthChange) this.callbacks.onAuthChange(user);
        } else {
          // Immediately detach all listeners BEFORE clearing in-memory cloud state
          this.detachAllListeners();
          this._cloudCache = this._emptyCollections();
          this.user = null;
          this.pendingCount = 0;
          this.lastSyncAt = null;
          this._emitSyncState();
          if (this.callbacks.onAuthChange) this.callbacks.onAuthChange(null);
        }
      });

      this._emitSyncState();
      return true;
    }

    /**
     * Strictly resolves paths bound ONLY to auth.currentUser.uid.
     * Never accepts manual teacherId or workspace override.
     */
    _requireUid() {
      const uid = this.auth?.currentUser?.uid;
      if (!uid) {
        throw new Error('يجب تسجيل الدخول أولاً للوصول إلى البيانات السحابية.');
      }
      return uid;
    }

    _teacherDocRef() {
      const uid = this._requireUid();
      return this.sdk.fsMod.doc(this.db, 'teachers', uid);
    }

    _colRef(collectionName) {
      const uid = this._requireUid();
      return this.sdk.fsMod.collection(this.db, 'teachers', uid, collectionName);
    }

    _docRef(collectionName, docId) {
      const uid = this._requireUid();
      return this.sdk.fsMod.doc(this.db, 'teachers', uid, collectionName, String(docId));
    }

    _emitSyncState() {
      let status = 'signedout';
      if (!this.auth || !this.user) {
        status = 'signedout';
      } else if (this.isOffline || this.pendingCount > 0) {
        status = 'pending';
      } else {
        status = 'online';
      }
      if (this.callbacks.onSyncState) {
        this.callbacks.onSyncState({
          status,
          pendingCount: this.pendingCount,
          lastSyncAt: this.lastSyncAt,
          isOffline: this.isOffline,
          uid: this.user?.uid || null,
          email: this.user?.email || null,
          provider: this.getProviderLabel(),
        });
      }
    }

    getProviderLabel() {
      if (!this.user) return '';
      const pid = this.user.providerData?.[0]?.providerId || 'password';
      if (pid === 'google.com') return 'Google';
      if (pid === 'password') return 'البريد الإلكتروني';
      return pid;
    }

    // --- Authentication ---
    async signInEmail(email, password) {
      if (!this.auth) throw new Error('لم يتم تهيئة Firebase بعد.');
      const res = await this.sdk.authMod.signInWithEmailAndPassword(this.auth, email.trim(), password);
      return res.user;
    }

    async signUpEmail(email, password, displayName) {
      if (!this.auth) throw new Error('لم يتم تهيئة Firebase بعد.');
      const res = await this.sdk.authMod.createUserWithEmailAndPassword(this.auth, email.trim(), password);
      if (displayName && this.sdk.authMod.updateProfile) {
        await this.sdk.authMod.updateProfile(res.user, { displayName: displayName.trim() });
      }
      return res.user;
    }

    async signInGoogle() {
      if (!this.auth) throw new Error('لم يتم تهيئة Firebase بعد.');
      const provider = new this.sdk.authMod.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const res = await this.sdk.authMod.signInWithPopup(this.auth, provider);
      return res.user;
    }

    async signOut() {
      // 1. Immediately detach all Firestore listeners first
      this.detachAllListeners();
      // 2. Clear sensitive in-memory cloud state
      this._cloudCache = this._emptyCollections();
      this.pendingCount = 0;
      this.lastSyncAt = null;
      // 3. Sign out from Firebase Auth
      if (this.auth) {
        await this.sdk.authMod.signOut(this.auth);
      }
      this.user = null;
      this._emitSyncState();
    }

    // --- Root doc initialization ---
    async ensureTeacherRootDoc() {
      const uid = this._requireUid();
      const { setDoc, serverTimestamp } = this.sdk.fsMod;
      const rootRef = this._teacherDocRef();
      await setDoc(
        rootRef,
        {
          uid,
          email: this.auth.currentUser.email || '',
          displayName: this.auth.currentUser.displayName || '',
          provider: this.getProviderLabel(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    // --- Real-time UID-scoped Listeners ---
    detachAllListeners() {
      while (this.unsubscribers.length > 0) {
        const unsub = this.unsubscribers.pop();
        try {
          if (typeof unsub === 'function') unsub();
        } catch (e) {
          console.warn('Listener detach error:', e);
        }
      }
    }

    _trackSnapMeta(snap) {
      const hasPending = Boolean(snap.metadata?.hasPendingWrites);
      this.pendingCount = hasPending ? Math.max(1, this.pendingCount) : Math.max(0, this.pendingCount - 1);
      if (!hasPending && !snap.metadata?.fromCache) {
        this.lastSyncAt = new Date().toISOString();
      }
      this._emitSyncState();
    }

    _tsToISO(val) {
      if (!val) return null;
      if (typeof val === 'string') return val;
      if (typeof val.toDate === 'function') return val.toDate().toISOString();
      if (val.seconds) return new Date(val.seconds * 1000).toISOString();
      return null;
    }

    attachScopedListeners() {
      this.detachAllListeners();
      if (!this.auth?.currentUser) return;
      const { onSnapshot } = this.sdk.fsMod;

      const emit = () => {
        if (this.callbacks.onCloudSnapshot) {
          this.callbacks.onCloudSnapshot(this.buildStateFromCache());
        }
      };

      const collections = ['students', 'attendance', 'grades', 'behaviorCatalog', 'behaviorLogs'];
      collections.forEach((colName) => {
        const unsub = onSnapshot(
          this._colRef(colName),
          { includeMetadataChanges: true },
          (snap) => {
            const map = this._cloudCache[colName];
            map.clear();
            snap.forEach((d) => {
              const data = d.data();
              map.set(d.id, { ...data, id: data.id || d.id, updatedAt: this._tsToISO(data.updatedAt) || data.clientUpdatedAt || null });
            });
            this._trackSnapMeta(snap);
            emit();
          },
          (err) => {
            console.warn(`Firestore listener error [${colName}]:`, err);
            this._emitSyncState();
          }
        );
        this.unsubscribers.push(unsub);
      });

      // gradingSchema/main
      this.unsubscribers.push(
        onSnapshot(
          this._docRef('gradingSchema', 'main'),
          { includeMetadataChanges: true },
          (snap) => {
            if (snap.exists()) {
              const d = snap.data();
              this._cloudCache.gradingSchema = { ...d, updatedAt: this._tsToISO(d.updatedAt) || d.clientUpdatedAt || null };
            }
            this._trackSnapMeta(snap);
            emit();
          },
          (err) => console.warn('gradingSchema listener error:', err)
        )
      );

      // meta/app
      this.unsubscribers.push(
        onSnapshot(
          this._docRef('meta', 'app'),
          { includeMetadataChanges: true },
          (snap) => {
            if (snap.exists()) {
              const d = snap.data();
              this._cloudCache.meta = { ...d, updatedAt: this._tsToISO(d.updatedAt) || d.clientUpdatedAt || null };
            }
            this._trackSnapMeta(snap);
            emit();
          },
          (err) => console.warn('meta listener error:', err)
        )
      );
    }

    buildStateFromCache() {
      const students = Array.from(this._cloudCache.students.values()).sort((a, b) =>
        String(a.name || '').localeCompare(String(b.name || ''), 'ar')
      );
      const attendance = {};
      this._cloudCache.attendance.forEach((val, key) => {
        attendance[key] = { records: val.records || {}, updatedAt: val.updatedAt };
      });
      const grades = {};
      this._cloudCache.grades.forEach((val, key) => {
        grades[key] = { scores: val.scores || {}, updatedAt: val.updatedAt };
      });
      const behaviorCatalog = Array.from(this._cloudCache.behaviorCatalog.values());
      const behaviorLogs = Array.from(this._cloudCache.behaviorLogs.values()).sort(
        (a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
      );
      return {
        students,
        attendance,
        grades,
        behaviorCatalog,
        behaviorLogs,
        gradingSchema: this._cloudCache.gradingSchema,
        meta: this._cloudCache.meta,
        hasAnyCloudDoc:
          students.length > 0 ||
          behaviorLogs.length > 0 ||
          Object.keys(attendance).length > 0 ||
          Boolean(this._cloudCache.meta),
      };
    }

    // --- Cloud Metadata / Conflict Check ---
    async fetchCloudMetaSummary() {
      this._requireUid();
      const { getDoc, getDocs } = this.sdk.fsMod;
      const [metaSnap, studentsSnap] = await Promise.all([
        getDoc(this._docRef('meta', 'app')),
        getDocs(this._colRef('students')),
      ]);
      const meta = metaSnap.exists() ? metaSnap.data() : null;
      return {
        studentCount: studentsSnap.size,
        updatedAt: meta ? (this._tsToISO(meta.updatedAt) || meta.clientUpdatedAt || null) : null,
        exists: metaSnap.exists() || studentsSnap.size > 0,
      };
    }

    // --- Granular UID-bound Writes ---
    _sanitizeStudentForCloud(st) {
      const copy = { ...st };
      if (this.excludePhotos) {
        copy.photo = '';
      } else if (copy.photo && copy.photo.length > 750000) {
        // Safety guard against Firestore 1 MB document limit
        copy.photo = '';
      }
      return copy;
    }

    async writeDoc(collectionName, docId, payload) {
      this._requireUid();
      const { setDoc, serverTimestamp } = this.sdk.fsMod;
      this.pendingCount++;
      this._emitSyncState();
      try {
        await setDoc(this._docRef(collectionName, docId), {
          ...payload,
          clientUpdatedAt: payload.updatedAt || new Date().toISOString(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(this._teacherDocRef(), { updatedAt: serverTimestamp() }, { merge: true });
      } finally {
        this.pendingCount = Math.max(0, this.pendingCount - 1);
        this.lastSyncAt = new Date().toISOString();
        this._emitSyncState();
      }
    }

    async deleteDocById(collectionName, docId) {
      this._requireUid();
      const { deleteDoc, setDoc, serverTimestamp } = this.sdk.fsMod;
      this.pendingCount++;
      this._emitSyncState();
      try {
        await deleteDoc(this._docRef(collectionName, docId));
        await setDoc(this._teacherDocRef(), { updatedAt: serverTimestamp() }, { merge: true });
      } finally {
        this.pendingCount = Math.max(0, this.pendingCount - 1);
        this.lastSyncAt = new Date().toISOString();
        this._emitSyncState();
      }
    }

    async upsertStudent(student) {
      await this.writeDoc('students', student.id, this._sanitizeStudentForCloud(student));
    }

    async deleteStudent(studentId) {
      await this.deleteDocById('students', studentId);
      await this.deleteDocById('grades', studentId).catch(() => {});
    }

    async upsertAttendanceDate(dateKey, dayObj) {
      await this.writeDoc('attendance', dateKey, { date: dateKey, records: dayObj.records || {} });
    }

    async upsertGradingSchema(schema) {
      await this.writeDoc('gradingSchema', 'main', { groups: schema.groups });
    }

    async upsertStudentGrades(studentId, gradeObj) {
      await this.writeDoc('grades', studentId, { scores: gradeObj.scores || {} });
    }

    async upsertCatalogItem(item) {
      await this.writeDoc('behaviorCatalog', item.id, item);
    }

    async deleteCatalogItem(itemId) {
      await this.deleteDocById('behaviorCatalog', itemId);
    }

    async upsertBehaviorLog(log) {
      await this.writeDoc('behaviorLogs', log.id, log);
    }

    async deleteBehaviorLog(logId) {
      await this.deleteDocById('behaviorLogs', logId);
    }

    async upsertMeta(meta) {
      await this.writeDoc('meta', 'app', { ...meta, excludePhotosFromCloud: Boolean(this.excludePhotos) });
    }

    /**
     * Push complete local state to Firestore under teachers/{uid} using writeBatch chunks.
     * Used for one-time migration and explicit conflict-resolved push.
     */
    async pushFullState(state) {
      this._requireUid();
      const { writeBatch, serverTimestamp } = this.sdk.fsMod;
      const ops = [];

      (state.students || []).forEach((s) => {
        ops.push({ ref: this._docRef('students', s.id), data: { ...this._sanitizeStudentForCloud(s), clientUpdatedAt: s.updatedAt || new Date().toISOString(), updatedAt: serverTimestamp() } });
      });
      Object.entries(state.attendance || {}).forEach(([dateKey, dayObj]) => {
        ops.push({ ref: this._docRef('attendance', dateKey), data: { date: dateKey, records: dayObj.records || {}, clientUpdatedAt: dayObj.updatedAt || new Date().toISOString(), updatedAt: serverTimestamp() } });
      });
      Object.entries(state.grades || {}).forEach(([stId, g]) => {
        ops.push({ ref: this._docRef('grades', stId), data: { scores: g.scores || {}, clientUpdatedAt: g.updatedAt || new Date().toISOString(), updatedAt: serverTimestamp() } });
      });
      (state.behaviorCatalog || []).forEach((c) => {
        ops.push({ ref: this._docRef('behaviorCatalog', c.id), data: { ...c, clientUpdatedAt: c.updatedAt || new Date().toISOString(), updatedAt: serverTimestamp() } });
      });
      (state.behaviorLogs || []).forEach((l) => {
        ops.push({ ref: this._docRef('behaviorLogs', l.id), data: { ...l, clientUpdatedAt: l.updatedAt || new Date().toISOString(), updatedAt: serverTimestamp() } });
      });
      if (state.gradingSchema) {
        ops.push({ ref: this._docRef('gradingSchema', 'main'), data: { groups: state.gradingSchema.groups, clientUpdatedAt: state.gradingSchema.updatedAt || new Date().toISOString(), updatedAt: serverTimestamp() } });
      }
      ops.push({
        ref: this._docRef('meta', 'app'),
        data: {
          ...(state.meta || {}),
          excludePhotosFromCloud: Boolean(this.excludePhotos),
          clientUpdatedAt: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        },
      });
      ops.push({
        ref: this._teacherDocRef(),
        data: {
          uid: this._requireUid(),
          email: this.auth.currentUser.email || '',
          displayName: this.auth.currentUser.displayName || '',
          provider: this.getProviderLabel(),
          updatedAt: serverTimestamp(),
        },
      });

      this.pendingCount++;
      this._emitSyncState();
      try {
        // Firestore batches support up to 500 ops; chunk at 350 for safety
        for (let i = 0; i < ops.length; i += 350) {
          const batch = writeBatch(this.db);
          ops.slice(i, i + 350).forEach((op) => batch.set(op.ref, op.data, { merge: true }));
          await batch.commit();
        }
        this.lastSyncAt = new Date().toISOString();
      } finally {
        this.pendingCount = Math.max(0, this.pendingCount - 1);
        this._emitSyncState();
      }
    }

    /**
     * Manual pull/sync refresh from Firestore server/cache
     */
    async pullFullState() {
      this._requireUid();
      const { getDocs, getDoc } = this.sdk.fsMod;
      const [stSnap, attSnap, grSnap, catSnap, logSnap, schemaSnap, metaSnap] = await Promise.all([
        getDocs(this._colRef('students')),
        getDocs(this._colRef('attendance')),
        getDocs(this._colRef('grades')),
        getDocs(this._colRef('behaviorCatalog')),
        getDocs(this._colRef('behaviorLogs')),
        getDoc(this._docRef('gradingSchema', 'main')),
        getDoc(this._docRef('meta', 'app')),
      ]);

      const readMap = (snap) => {
        const m = new Map();
        snap.forEach((d) => {
          const data = d.data();
          m.set(d.id, { ...data, id: data.id || d.id, updatedAt: this._tsToISO(data.updatedAt) || data.clientUpdatedAt || null });
        });
        return m;
      };

      this._cloudCache.students = readMap(stSnap);
      this._cloudCache.attendance = readMap(attSnap);
      this._cloudCache.grades = readMap(grSnap);
      this._cloudCache.behaviorCatalog = readMap(catSnap);
      this._cloudCache.behaviorLogs = readMap(logSnap);
      this._cloudCache.gradingSchema = schemaSnap.exists()
        ? { ...schemaSnap.data(), updatedAt: this._tsToISO(schemaSnap.data().updatedAt) || schemaSnap.data().clientUpdatedAt || null }
        : null;
      this._cloudCache.meta = metaSnap.exists()
        ? { ...metaSnap.data(), updatedAt: this._tsToISO(metaSnap.data().updatedAt) || metaSnap.data().clientUpdatedAt || null }
        : null;

      this.lastSyncAt = new Date().toISOString();
      this._emitSyncState();
      return this.buildStateFromCache();
    }
  }

  STP.FirebaseStorageAdapter = FirebaseStorageAdapter;
})(window);
