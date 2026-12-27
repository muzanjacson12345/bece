'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let workspace = null;
try {
  workspace = require('../../js/notes/notes-workspace.js');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

function api() {
  assert.ok(workspace, 'Notes workspace module must exist before its behavior can be tested');
  return workspace;
}

function makeDom() {
  const document = {
    createElement(tagName) {
      return {
        tagName: String(tagName).toUpperCase(),
        children: [],
        attributes: {},
        listeners: {},
        className: '',
        textContent: '',
        hidden: false,
        setAttribute(name, value) { this.attributes[name] = String(value); },
        getAttribute(name) { return this.attributes[name] ?? null; },
        append(...nodes) { nodes.forEach(node => this.appendChild(node)); },
        appendChild(node) { this.children.push(node); node.parentNode = this; return node; },
        replaceChildren(...nodes) { this.children = []; nodes.forEach(node => this.appendChild(node)); },
        addEventListener(type, handler) { this.listeners[type] = handler; },
        click() { this.listeners.click?.({ target: this, currentTarget: this }); }
      };
    }
  };
  const root = document.createElement('main');
  root.ownerDocument = document;
  return { document, root };
}

function flatten(node) {
  const result = [];
  const visit = current => {
    result.push(current);
    (current.children || []).forEach(visit);
  };
  visit(node);
  return result;
}

test('workspace starts at class selection before showing any subject', () => {
  const state = api().createState();
  assert.equal(state.tabs.length, 1);
  assert.equal(state.tabs[0].kind, 'class-picker');
  assert.equal(state.activeTabId, state.tabs[0].id);
});

test('opening a deeper level adds a retained tab and selects it', () => {
  const workspaceApi = api();
  let state = workspaceApi.createState();
  state = workspaceApi.openTab(state, {
    id: 'class-jhs-1', level: 'Class', label: 'JHS 1', kind: 'subjects',
    payload: { levelId: 'jhs-1' }
  });
  state = workspaceApi.openTab(state, {
    id: 'subject-mathematics-jhs-1', level: 'Subject', label: 'Mathematics',
    kind: 'strands', payload: { subjectId: 'mathematics', levelId: 'jhs-1' }
  });
  assert.deepEqual(state.tabs.map(tab => tab.id), [
    'notes-class-picker', 'class-jhs-1', 'subject-mathematics-jhs-1'
  ]);
  assert.equal(state.activeTabId, 'subject-mathematics-jhs-1');
});

test('opening an existing tab selects it instead of duplicating it', () => {
  const workspaceApi = api();
  let state = workspaceApi.createState();
  const tab = { id: 'class-jhs-1', level: 'Class', label: 'JHS 1', kind: 'subjects', payload: { levelId: 'jhs-1' } };
  state = workspaceApi.openTab(state, tab);
  state = workspaceApi.openTab(state, tab);
  assert.equal(state.tabs.filter(item => item.id === tab.id).length, 1);
  assert.equal(state.activeTabId, tab.id);
  assert.equal(state.tabs.find(item => item.id === tab.id).payload.levelId, 'jhs-1');
});

test('closing the active tab returns to the nearest earlier retained tab', () => {
  const workspaceApi = api();
  let state = workspaceApi.createState();
  state = workspaceApi.openTab(state, { id: 'class-jhs-1', level: 'Class', label: 'JHS 1', kind: 'subjects' });
  state = workspaceApi.openTab(state, { id: 'subject-maths', level: 'Subject', label: 'Mathematics', kind: 'strands' });
  state = workspaceApi.closeTab(state, 'subject-maths');
  assert.equal(state.activeTabId, 'class-jhs-1');
  assert.deepEqual(state.tabs.map(tab => tab.id), ['notes-class-picker', 'class-jhs-1']);
});

test('the root class-selection tab cannot be closed', () => {
  const workspaceApi = api();
  const state = workspaceApi.createState();
  const next = workspaceApi.closeTab(state, 'notes-class-picker');
  assert.deepEqual(next.tabs.map(tab => tab.id), ['notes-class-picker']);
});

test('tab selection ignores unknown ids and preserves the active tab', () => {
  const workspaceApi = api();
  const state = workspaceApi.createState();
  const next = workspaceApi.selectTab(state, 'not-a-real-tab');
  assert.equal(next.activeTabId, state.activeTabId);
});

test('workspace renders a semantic tablist and one selected tab panel', () => {
  const workspaceApi = api();
  const { root } = makeDom();
  const state = workspaceApi.createState();
  workspaceApi.renderWorkspace(root, state, (panel, tab) => {
    const heading = root.ownerDocument.createElement('h1');
    heading.textContent = tab.label;
    panel.appendChild(heading);
  });
  const nodes = flatten(root);
  assert.ok(nodes.some(node => node.attributes.role === 'tablist'));
  assert.ok(nodes.some(node => node.attributes.role === 'tab' && node.attributes['aria-selected'] === 'true'));
  assert.ok(nodes.some(node => node.attributes.role === 'tabpanel'));
  assert.match(nodes.map(node => node.textContent).join(' '), /Classes/i);
});

test('workspace state sanitisation drops malformed or unsafe tab records', () => {
  const state = api().createState({
    tabs: [
      { id: 'notes-class-picker', level: 'Library', label: 'Notes', kind: 'class-picker' },
      { id: '../unsafe', level: 'Lesson', label: 'Bad', kind: 'lesson' },
      { id: 'broken', label: '', kind: 'lesson' }
    ],
    activeTabId: '../unsafe'
  });
  assert.deepEqual(state.tabs.map(tab => tab.id), ['notes-class-picker']);
  assert.equal(state.activeTabId, 'notes-class-picker');
});

test('reopening an existing solution tab refreshes its saved attempt without duplicating it', () => {
  const workspaceApi = api();
  let state = workspaceApi.createState();
  state = workspaceApi.openTab(state, {
    id: 'solution-quick-check', level: 'Solution', label: 'Solution',
    kind: 'solution', payload: { selectedOptionId: 'a' }
  });
  state = workspaceApi.openTab(state, {
    id: 'solution-quick-check', level: 'Solution', label: 'Solution',
    kind: 'solution', payload: { selectedOptionId: 'b' }
  });
  assert.equal(state.tabs.length, 2);
  assert.equal(state.tabs[1].payload.selectedOptionId, 'b');
  assert.equal(state.activeTabId, 'solution-quick-check');
});

test('only JHS 1 Mathematics is returned as a completed visible subject', () => {
  const subjects = [
    { id: 'mathematics' },
    { id: 'integrated-science' },
    { id: 'ict' }
  ];
  assert.deepEqual(api().visibleSubjects(subjects, 'jhs-1'), [{ id: 'mathematics' }]);
  assert.deepEqual(api().visibleSubjects(subjects, 'jhs-2'), []);
});

test('every open tab controls an existing hidden or active tab panel', () => {
  const workspaceApi = api();
  const { root } = makeDom();
  let state = workspaceApi.createState();
  state = workspaceApi.openTab(state, {
    id: 'class-jhs-1', level: 'Class', label: 'JHS 1',
    kind: 'subjects', payload: { levelId: 'jhs-1' }
  });
  workspaceApi.renderWorkspace(root, state, (panel, tab) => {
    panel.textContent = tab.label;
  });
  const nodes = flatten(root);
  const ids = new Set(nodes.map(node => node.id).filter(Boolean));
  const tabs = nodes.filter(node => node.attributes.role === 'tab');
  assert.equal(tabs.length, 2);
  tabs.forEach(tab => assert.ok(ids.has(tab.attributes['aria-controls'])));
  assert.ok(nodes.some(node => node.attributes.role === 'tabpanel' && node.hidden === true));
});

test('workspace tabs persist through the Notes preference adapter without touching reader progress', () => {
  const workspaceApi = api();
  const stored = new Map();
  const storage = {
    readPreference(key, fallback) { return stored.has(key) ? stored.get(key) : fallback; },
    writePreference(key, value) { stored.set(key, value); return { saved: true }; }
  };
  const first = makeDom();
  const controller = workspaceApi.mount(first.root, {
    storage,
    renderPage(panel, tab) { panel.textContent = tab.label; }
  });
  controller.openTab({
    id: 'subject-mathematics-jhs-1',
    level: 'Subject',
    label: 'Mathematics',
    kind: 'strands',
    payload: { levelId: 'jhs-1', subjectId: 'mathematics' }
  });
  assert.equal(stored.get('workspace-tabs').activeTabId, 'subject-mathematics-jhs-1');
  assert.equal(stored.has('reader.positions'), false);
  const second = makeDom();
  const restored = workspaceApi.mount(second.root, {
    storage,
    renderPage(panel, tab) { panel.textContent = tab.label; }
  });
  assert.equal(restored.getState().activeTabId, 'subject-mathematics-jhs-1');
  assert.equal(restored.getState().tabs.length, 2);
});
