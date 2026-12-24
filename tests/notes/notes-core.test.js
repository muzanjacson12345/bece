'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let notesCore = null;
try {
  notesCore = require('../../js/notes/notes-core.js');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

function requireNotesCore() {
  assert.ok(notesCore, 'Notes lifecycle module must exist before its contract can be used');
  return notesCore;
}

test('Notes initialization is safe to call repeatedly', () => {
  const api = requireNotesCore();
  const first = api.init({});
  const second = api.init({});
  assert.equal(first.initialized, true);
  assert.equal(second.initialized, true);
});

test('Notes route changes are safe before and after initialization', () => {
  const api = requireNotesCore();
  assert.doesNotThrow(() => api.onRouteChange({ route: 'notes' }));
  api.init({});
  assert.doesNotThrow(() => api.onRouteChange({ route: 'notes', view: 'essays' }));
});

test('Notes destroy is safe when called more than once', () => {
  const api = requireNotesCore();
  api.init({});
  assert.doesNotThrow(() => api.destroy());
  assert.doesNotThrow(() => api.destroy());
});
