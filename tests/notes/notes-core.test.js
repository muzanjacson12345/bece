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

test.beforeEach(() => {
  if (notesCore) notesCore.destroy();
});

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


function makeFakeRoot() {
  const listeners = new Map();
  const document = {
    createElement(tagName) {
      return {
        tagName: String(tagName).toUpperCase(),
        attributes: {},
        hidden: false,
        setAttribute(name, value) { this.attributes[name] = String(value); }
      };
    }
  };
  const root = {
    ownerDocument: document,
    children: [],
    addCalls: [],
    addEventListener(type, handler) {
      this.addCalls.push({ type, handler });
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(handler);
    },
    removeEventListener(type, handler) {
      listeners.get(type)?.delete(handler);
    },
    appendChild(child) {
      if (!this.children.includes(child)) this.children.push(child);
      child.parentNode = this;
      return child;
    },
    removeChild(child) {
      this.children = this.children.filter(item => item !== child);
      child.parentNode = null;
      return child;
    },
    listeners
  };
  return root;
}

test('repeated mount does not duplicate rendered root content', () => {
  const api = requireNotesCore();
  const root = makeFakeRoot();
  api.init({});
  api.mount(root, { route: 'notes' });
  const firstRenderCount = root.children.length;
  assert.ok(firstRenderCount > 0, 'mount should render a root state');
  api.mount(root, { route: 'notes' });
  assert.equal(root.children.length, firstRenderCount);
});

test('mount and route changes do not register duplicate delegated handlers', () => {
  const api = requireNotesCore();
  const root = makeFakeRoot();
  api.init({});
  api.mount(root, { route: 'notes' });
  api.mount(root, { route: 'notes', view: 'essays' });
  api.onRouteChange({ route: 'notes' });
  api.onRouteChange({ route: 'notes', view: 'essays' });
  const clickRegistrations = root.addCalls.filter(entry => entry.type === 'click');
  assert.equal(clickRegistrations.length, 1, 'Notes should register one delegated click handler per root');
});

test('destroy removes Notes-owned listeners but preserves unrelated root listeners', () => {
  const api = requireNotesCore();
  const root = makeFakeRoot();
  const unrelatedHandler = () => {};
  root.addEventListener('click', unrelatedHandler);
  api.init({});
  api.mount(root, { route: 'notes' });
  const beforeDestroy = root.listeners.get('click');
  assert.ok(beforeDestroy?.size > 1, 'the test root should contain unrelated and Notes-owned listeners');
  api.destroy();
  const afterDestroy = root.listeners.get('click');
  assert.ok(afterDestroy?.has(unrelatedHandler), 'unrelated listener must remain registered');
  assert.equal(afterDestroy?.size, 1, 'all Notes-owned listeners must be removed');
});


let notesStateApi = null;
try {
  notesStateApi = require('../../js/notes/notes-state.js');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

function requireNotesState() {
  assert.ok(notesStateApi, 'Notes preference storage module must exist before its contract can be used');
  return notesStateApi;
}

function installFakeLocalStorage(options = {}) {
  const data = new Map(Object.entries(options.initial || {}));
  const calls = [];
  const storage = {
    getItem(key) {
      calls.push(['getItem', key]);
      if (options.getError) throw options.getError;
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      calls.push(['setItem', key]);
      if (options.setError) throw options.setError;
      data.set(key, String(value));
    },
    removeItem(key) {
      calls.push(['removeItem', key]);
      if (options.removeError) throw options.removeError;
      data.delete(key);
    },
    data,
    calls
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: storage
  });
  return {
    storage,
    restore() {
      if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
      else delete globalThis.localStorage;
    }
  };
}

test('Notes preferences return caller-provided defaults when unset', () => {
  const api = requireNotesState();
  const fake = installFakeLocalStorage();
  try {
    assert.equal(api.readPreference('font-size', 'comfortable'), 'comfortable');
  } finally {
    fake.restore();
  }
});

test('Notes preferences use only the bece.notes.v1 namespace', () => {
  const api = requireNotesState();
  const fake = installFakeLocalStorage();
  try {
    assert.deepEqual(api.writePreference('selected-level', 'jhs-2'), { saved: true });
    assert.equal(fake.storage.data.get('bece.notes.v1.selected-level'), JSON.stringify('jhs-2'));
    assert.equal(api.readPreference('selected-level', 'jhs-1'), 'jhs-2');
  } finally {
    fake.restore();
  }
});

test('Notes preferences reject unsafe or empty keys', () => {
  const api = requireNotesState();
  const fake = installFakeLocalStorage();
  try {
    assert.deepEqual(api.writePreference('../bece_studied', []), { saved: false });
    assert.equal(api.readPreference('../bece_studied', 'fallback'), 'fallback');
    assert.equal(fake.storage.calls.length, 0);
  } finally {
    fake.restore();
  }
});

test('Notes preferences fall back safely when stored JSON is malformed', () => {
  const api = requireNotesState();
  const fake = installFakeLocalStorage({
    initial: { 'bece.notes.v1.font-size': '{not-json' }
  });
  try {
    assert.equal(api.readPreference('font-size', 'base'), 'base');
  } finally {
    fake.restore();
  }
});

test('Notes preferences use in-memory fallback when storage writes fail', () => {
  const api = requireNotesState();
  const fake = installFakeLocalStorage({ setError: new Error('quota exceeded') });
  try {
    assert.deepEqual(api.writePreference('reading-size', 'large'), { saved: false });
    assert.equal(api.readPreference('reading-size', 'base'), 'large');
  } finally {
    fake.restore();
  }
});

test('Notes preferences remain usable when localStorage is unavailable', () => {
  const api = requireNotesState();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw new Error('storage blocked'); }
  });
  try {
    assert.equal(api.readPreference('theme', 'auto'), 'auto');
    assert.deepEqual(api.writePreference('theme', 'dark'), { saved: false });
    assert.equal(api.readPreference('theme', 'auto'), 'dark');
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});

test('clearing Notes preferences never touches legacy learner data keys', () => {
  const api = requireNotesState();
  const fake = installFakeLocalStorage({
    initial: {
      bece_studied: JSON.stringify(['legacy-topic']),
      bece_quiz_history: JSON.stringify([{ score: 9 }]),
      bece_bookmarks: JSON.stringify(['legacy-question']),
      bece_essay_draft: JSON.stringify('legacy draft')
    }
  });
  try {
    api.writePreference('font-size', 'large');
    api.clearPreference('font-size');
    for (const key of ['bece_studied', 'bece_quiz_history', 'bece_bookmarks', 'bece_essay_draft']) {
      assert.ok(fake.storage.data.has(key), key + ' must remain untouched');
      assert.equal(fake.storage.calls.some(call => call[1] === key), false);
    }
  } finally {
    fake.restore();
  }
});
