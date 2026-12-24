'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let readerStateApi = null;
try {
  readerStateApi = require('../../js/notes/notes-reader-state.js');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

function requireReaderState() {
  assert.ok(readerStateApi, 'Notes reader state module must exist before its contract can be used');
  return readerStateApi;
}

function createFakeStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  const calls = [];
  return {
    values,
    calls,
    readPreference(key, fallback) {
      calls.push(['read', key]);
      return values.has(key) ? values.get(key) : fallback;
    },
    writePreference(key, value) {
      calls.push(['write', key, value]);
      values.set(key, value);
      return { saved: true };
    },
    clearPreference(key) {
      calls.push(['clear', key]);
      values.delete(key);
    }
  };
}

test('reader state provides safe defaults and validated font-size presets', () => {
  const storage = createFakeStorage();
  const api = requireReaderState().createReaderStateApi(storage);
  const state = api.getLessonState('math-jhs1-place-value-large-numbers');
  assert.equal(state.fontSize, 'normal');
  assert.equal(state.bookmarked, false);
  assert.equal(state.lastReadSectionId, null);
  assert.deepEqual(state.annotations, []);
  assert.equal(api.setFontSize('large').saved, true);
  assert.equal(api.getFontSize(), 'large');
  assert.equal(api.setFontSize('enormous').saved, false);
});

test('reader position is stored locally and stale section IDs are rejected when a section list is supplied', () => {
  const storage = createFakeStorage();
  const api = requireReaderState().createReaderStateApi(storage);
  assert.equal(api.setPosition('math-jhs1-place-value-large-numbers', 'powers-of-ten', [
    'start-with-place-value', 'powers-of-ten'
  ]).saved, true);
  assert.equal(api.setPosition('math-jhs1-place-value-large-numbers', 'deleted-section', [
    'start-with-place-value', 'powers-of-ten'
  ]).saved, false);
  const state = api.getLessonState('math-jhs1-place-value-large-numbers');
  assert.equal(state.lastReadSectionId, 'powers-of-ten');
});

test('bookmark toggling adds and removes only the requested lesson ID', () => {
  const storage = createFakeStorage();
  const api = requireReaderState().createReaderStateApi(storage);
  assert.deepEqual(api.toggleBookmark('math-jhs1-place-value-large-numbers'), {
    bookmarked: true, saved: true
  });
  assert.deepEqual(api.toggleBookmark('math-jhs1-place-value-large-numbers'), {
    bookmarked: false, saved: true
  });
  assert.deepEqual(api.getBookmarks(), []);
});

test('annotations are anchored to lesson and section IDs and can be removed', () => {
  const storage = createFakeStorage();
  const api = requireReaderState().createReaderStateApi(storage);
  assert.equal(api.saveAnnotation(
    'math-jhs1-place-value-large-numbers',
    'powers-of-ten',
    'Remember that each place is ten times the one to its right.'
  ).saved, true);
  assert.deepEqual(api.getLessonState('math-jhs1-place-value-large-numbers').annotations, [{
    sectionId: 'powers-of-ten',
    text: 'Remember that each place is ten times the one to its right.'
  }]);
  assert.equal(api.removeAnnotation('math-jhs1-place-value-large-numbers', 'powers-of-ten').saved, true);
  assert.deepEqual(api.getLessonState('math-jhs1-place-value-large-numbers').annotations, []);
});

test('reader state rejects invalid IDs, empty annotations and oversized annotation text', () => {
  const storage = createFakeStorage();
  const api = requireReaderState().createReaderStateApi(storage);
  assert.equal(api.setPosition('../lesson', 'section').saved, false);
  assert.equal(api.toggleBookmark('constructor').saved, false);
  assert.equal(api.saveAnnotation('lesson-one', 'section-one', '   ').saved, false);
  assert.equal(api.saveAnnotation('lesson-one', 'section-one', 'x'.repeat(1500)).saved, false);
});

test('reader state is namespaced under the existing Notes storage boundary and never calls Firebase', () => {
  const storage = createFakeStorage();
  const api = requireReaderState().createReaderStateApi(storage);
  api.setFontSize('large');
  api.setPosition('lesson-one', 'section-one');
  api.toggleBookmark('lesson-one');
  api.saveAnnotation('lesson-one', 'section-one', 'A note.');
  const keys = storage.calls.filter(call => call[0] === 'write').map(call => call[1]);
  assert.deepEqual([...new Set(keys)].sort(), [
    'reader.annotations',
    'reader.bookmarks',
    'reader.font-size',
    'reader.positions'
  ]);
  assert.equal(storage.calls.every(call => !/firestore|firebase|profile|players/i.test(call[1])), true);
});
