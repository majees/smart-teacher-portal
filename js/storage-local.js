/* ==========================================================================
   storage-local.js — LocalStorageAdapter (IndexedDB + localStorage fallback)
   Zero cloud setup required, full offline persistence including photos.
   ========================================================================== */
(function (global) {
  'use strict';

  const STP = (global.STP = global.STP || {});
  const DB_NAME = 'smart_teacher_portal_db';
  const DB_VERSION = 1;
  const STORE_NAME = 'kv';
  const STATE_KEY = 'portal_state_v1';
  const CONFIG_KEY = 'portal_firebase_config_v1';
  const LS_STATE_KEY = 'stp_state_fallback_v1';
  const LS_CONFIG_KEY = 'stp_firebase_config_v1';

  class LocalStorageAdapter {
    constructor() {
      this.mode = 'local';
      this.db = null;
      this.useFallback = false;
    }

    async init() {
      if (!global.indexedDB) {
        this.useFallback = true;
        return;
      }
      try {
        this.db = await new Promise((resolve, reject) => {
          let settled = false;
          const timer = setTimeout(() => {
            if (!settled) {
              settled = true;
              reject(new Error('IndexedDB open timeout'));
            }
          }, 500);
          const req = indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
              db.createObjectStore(STORE_NAME);
            }
          };
          req.onsuccess = () => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve(req.result);
            }
          };
          req.onerror = () => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              reject(req.error);
            }
          };
          req.onblocked = () => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              reject(new Error('IndexedDB blocked'));
            }
          };
        });
      } catch (err) {
        console.warn('IndexedDB unavailable, falling back to localStorage:', err);
        this.useFallback = true;
      }
    }

    async getRaw(key) {
      if (this.useFallback || !this.db) {
        try {
          const v = localStorage.getItem(key === STATE_KEY ? LS_STATE_KEY : LS_CONFIG_KEY);
          return v ? JSON.parse(v) : null;
        } catch {
          return null;
        }
      }
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    }

    async setRaw(key, value) {
      if (this.useFallback || !this.db) {
        localStorage.setItem(key === STATE_KEY ? LS_STATE_KEY : LS_CONFIG_KEY, JSON.stringify(value));
        return;
      }
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(STORE_NAME, 'readwrite');
        const req = tx.objectStore(STORE_NAME).put(value, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    }

    async loadState() {
      const saved = await this.getRaw(STATE_KEY);
      if (saved && Array.isArray(saved.students) && saved.gradingSchema) {
        return saved;
      }
      return null;
    }

    async saveState(state) {
      await this.setRaw(STATE_KEY, state);
    }

    async loadFirebaseConfig() {
      return await this.getRaw(CONFIG_KEY);
    }

    async saveFirebaseConfig(config) {
      await this.setRaw(CONFIG_KEY, config || null);
    }

    async clearState() {
      await this.setRaw(STATE_KEY, null);
    }

    hasMeaningfulData(state) {
      if (!state) return false;
      return (
        (state.students && state.students.length > 0) ||
        (state.behaviorLogs && state.behaviorLogs.length > 0) ||
        (state.attendance && Object.keys(state.attendance).length > 0)
      );
    }
  }

  STP.LocalStorageAdapter = LocalStorageAdapter;
})(window);
