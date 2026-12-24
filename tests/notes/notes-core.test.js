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
