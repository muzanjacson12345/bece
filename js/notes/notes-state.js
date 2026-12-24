'use strict';

(function attachNotesState(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.BECE = root.BECE || {};
    root.BECE.NotesStorage = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function createNotesStateApi() {
  const PREFIX = 'bece.notes.v1.';
  const memory = new Map();
  const KEY_PATTERN = /^[a-z0-9][a-z0-9._-]{0,79}$/i;

  function storageKey(key) {
    if (typeof key !== 'string') return null;
    const normalized = key.trim();
    if (!KEY_PATTERN.test(normalized) || normalized.includes('..')) return null;
    return PREFIX + normalized;
  }

  function getStorage() {
    try {
      const storage = globalThis.localStorage;
      return storage && typeof storage.getItem === 'function' &&
        typeof storage.setItem === 'function' &&
        typeof storage.removeItem === 'function'
        ? storage
        : null;
    } catch {
      return null;
    }
  }

  function readPreference(key, fallback) {
    const fullKey = storageKey(key);
    if (!fullKey) return fallback;
    const storage = getStorage();
    if (storage) {
      try {
        const raw = storage.getItem(fullKey);
        if (raw !== null) {
          const value = JSON.parse(raw);
          memory.set(fullKey, value);
          return value;
        }
      } catch {
        if (memory.has(fullKey)) return memory.get(fullKey);
        return fallback;
      }
    }
    return memory.has(fullKey) ? memory.get(fullKey) : fallback;
  }

  function writePreference(key, value) {
    const fullKey = storageKey(key);
    if (!fullKey) return { saved: false };
    let serialized;
    try {
      serialized = JSON.stringify(value);
    } catch {
      return { saved: false };
    }

    memory.set(fullKey, value);
    const storage = getStorage();
    if (!storage) return { saved: false };
    try {
      storage.setItem(fullKey, serialized);
      return { saved: true };
    } catch {
      return { saved: false };
    }
  }

  function clearPreference(key) {
    const fullKey = storageKey(key);
    if (!fullKey) return;
    memory.delete(fullKey);
    const storage = getStorage();
    if (!storage) return;
    try {
      storage.removeItem(fullKey);
    } catch {
      // The in-memory copy is still cleared even when browser storage is blocked.
    }
  }

  return Object.freeze({ readPreference, writePreference, clearPreference });
});
