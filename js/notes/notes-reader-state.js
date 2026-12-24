'use strict';

(function attachNotesReaderState(root, factory) {
  const storageApi = typeof module === 'object' && module.exports
    ? require('./notes-state.js')
    : root && root.BECE && root.BECE.NotesStorage;
  const api = factory(storageApi);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.BECE = root.BECE || {};
    root.BECE.NotesReaderState = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function createNotesReaderStateApi(storageApi) {
  const FONT_SIZES = new Set(['small', 'normal', 'large', 'extra-large']);
  const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const ANNOTATION_LIMIT = 1200;
  const RESERVED_IDS = new Set(['constructor', 'prototype']);
  const memory = new Map();

  function fallbackStorage() {
    return {
      readPreference(key, fallback) {
        return memory.has(key) ? memory.get(key) : fallback;
      },
      writePreference(key, value) {
        memory.set(key, value);
        return { saved: true };
      },
      clearPreference(key) {
        memory.delete(key);
      }
    };
  }

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function validId(value) {
    return typeof value === 'string' && ID_PATTERN.test(value) && !RESERVED_IDS.has(value);
  }

  function safeRead(storage, key, fallback) {
    try {
      const value = storage.readPreference(key, fallback);
      return value === undefined || value === null ? fallback : value;
    } catch {
      return fallback;
    }
  }

  function safeWrite(storage, key, value) {
    try {
      const result = storage.writePreference(key, value);
      return { saved: !!(result && result.saved) };
    } catch {
      return { saved: false };
    }
  }

  function createReaderStateApi(storage = storageApi || fallbackStorage()) {
    const adapter = storage && typeof storage.readPreference === 'function' &&
      typeof storage.writePreference === 'function'
      ? storage
      : fallbackStorage();

    function getFontSize() {
      const size = safeRead(adapter, 'reader.font-size', 'normal');
      return FONT_SIZES.has(size) ? size : 'normal';
    }

    function setFontSize(size) {
      if (!FONT_SIZES.has(size)) return { saved: false };
      return safeWrite(adapter, 'reader.font-size', size);
    }

    function getBookmarks() {
      const values = safeRead(adapter, 'reader.bookmarks', []);
      return Array.isArray(values) ? values.filter(validId) : [];
    }

    function toggleBookmark(lessonId) {
      if (!validId(lessonId)) return { bookmarked: false, saved: false };
      const bookmarks = getBookmarks();
      const existing = bookmarks.includes(lessonId);
      const next = existing
        ? bookmarks.filter(id => id !== lessonId)
        : [...bookmarks, lessonId];
      const result = safeWrite(adapter, 'reader.bookmarks', next);
      return { bookmarked: !existing, saved: result.saved };
    }

    function getPositions() {
      const positions = safeRead(adapter, 'reader.positions', {});
      return isRecord(positions) ? positions : {};
    }

    function setPosition(lessonId, sectionId, allowedSectionIds) {
      if (!validId(lessonId) || !validId(sectionId)) return { saved: false };
      if (Array.isArray(allowedSectionIds) && !allowedSectionIds.includes(sectionId)) {
        return { saved: false };
      }
      const positions = { ...getPositions() };
      positions[lessonId] = { sectionId };
      return safeWrite(adapter, 'reader.positions', positions);
    }

    function getAnnotations() {
      const annotations = safeRead(adapter, 'reader.annotations', {});
      return isRecord(annotations) ? annotations : {};
    }

    function saveAnnotation(lessonId, sectionId, text) {
      if (!validId(lessonId) || !validId(sectionId) ||
          typeof text !== 'string' || !text.trim() || text.trim().length > ANNOTATION_LIMIT) {
        return { saved: false };
      }
      const annotations = { ...getAnnotations() };
      const lessonAnnotations = isRecord(annotations[lessonId])
        ? { ...annotations[lessonId] }
        : {};
      lessonAnnotations[sectionId] = text.trim();
      annotations[lessonId] = lessonAnnotations;
      return safeWrite(adapter, 'reader.annotations', annotations);
    }

    function removeAnnotation(lessonId, sectionId) {
      if (!validId(lessonId) || !validId(sectionId)) return { saved: false };
      const annotations = { ...getAnnotations() };
      const lessonAnnotations = isRecord(annotations[lessonId])
        ? { ...annotations[lessonId] }
        : {};
      if (!Object.prototype.hasOwnProperty.call(lessonAnnotations, sectionId)) {
        return { saved: true };
      }
      delete lessonAnnotations[sectionId];
      if (Object.keys(lessonAnnotations).length) annotations[lessonId] = lessonAnnotations;
      else delete annotations[lessonId];
      return safeWrite(adapter, 'reader.annotations', annotations);
    }

    function getLessonState(lessonId) {
      if (!validId(lessonId)) {
        return {
          fontSize: getFontSize(),
          bookmarked: false,
          lastReadSectionId: null,
          annotations: []
        };
      }
      const position = getPositions()[lessonId];
      const lessonAnnotations = getAnnotations()[lessonId];
      const annotationEntries = isRecord(lessonAnnotations)
        ? Object.keys(lessonAnnotations)
          .filter(validId)
          .map(sectionId => ({ sectionId, text: lessonAnnotations[sectionId] }))
          .filter(entry => typeof entry.text === 'string' && entry.text.length <= ANNOTATION_LIMIT)
        : [];
      return {
        fontSize: getFontSize(),
        bookmarked: getBookmarks().includes(lessonId),
        lastReadSectionId: isRecord(position) && validId(position.sectionId)
          ? position.sectionId
          : null,
        annotations: annotationEntries
      };
    }

    return Object.freeze({
      getLessonState,
      getFontSize,
      setFontSize,
      getBookmarks,
      toggleBookmark,
      setPosition,
      saveAnnotation,
      removeAnnotation
    });
  }

  return Object.freeze({
    createReaderStateApi,
    FONT_SIZES: Object.freeze(Array.from(FONT_SIZES))
  });
});
