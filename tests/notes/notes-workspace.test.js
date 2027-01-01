'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const workspace = require('../../js/notes/notes-workspace.js');

function makeDom() {
  const document = {
    createElement(tagName) {
      return {
        tagName: String(tagName).toUpperCase(),
        children: [],
        attributes: {},
        listeners: {},
        className: '',
        style: {},
        textContent: '',
        hidden: false,
        id: '',
        setAttribute(name, value) { this.attributes[name] = String(value); },
        getAttribute(name) { return this.attributes[name] ?? null; },
        append(...nodes) { nodes.forEach(node => this.appendChild(node)); },
        appendChild(node) {
          if (node.parentNode && Array.isArray(node.parentNode.children)) {
            const previousIndex = node.parentNode.children.indexOf(node);
            if (previousIndex >= 0) node.parentNode.children.splice(previousIndex, 1);
          }
          this.children.push(node);
          node.parentNode = this;
          return node;
        },
        removeChild(node) {
          const index = this.children.indexOf(node);
          if (index >= 0) this.children.splice(index, 1);
          node.parentNode = null;
          return node;
        },
        replaceChildren(...nodes) {
          this.children.forEach(node => { node.parentNode = null; });
          this.children = [];
          nodes.forEach(node => this.appendChild(node));
        },
        addEventListener(type, handler) {
          this.listeners[type] = handler;
        },
        click() {
          this.listeners.click?.({ target: this, currentTarget: this, preventDefault() {} });
        },
        focus() { this.focused = true; }
      };
    }
  };
  document.createElementNS = (namespaceURI, tagName) => {
    const node = document.createElement(tagName);
    node.namespaceURI = namespaceURI;
    return node;
  };
  document.body = document.createElement('body');
  document.defaultView = { matchMedia: () => ({ matches: true }) };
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

function byClass(root, className) {
  return flatten(root).filter(node => String(node.className || '').split(/\s+/).includes(className));
}

function openClassAndSubject() {
  let state = workspace.createState();
  state = workspace.openPage(state, {
    id: 'class-jhs-1', level: 'Class', label: 'JHS 1', kind: 'subjects',
    payload: { levelId: 'jhs-1' }
  });
  state = workspace.openPage(state, {
    id: 'subject-mathematics-jhs-1', level: 'Subject', label: 'Mathematics',
    kind: 'strands', payload: { subjectId: 'mathematics', levelId: 'jhs-1' }
  });
  return state;
}

test('workspace starts at class selection before showing any subject', () => {
  const state = workspace.createState();
  assert.equal(state.pages.length, 1);
  assert.equal(state.pages[0].kind, 'class-picker');
  assert.equal(state.activePageId, state.pages[0].id);
  assert.equal(state.pages[0].parentId, null);
});

test('opening deeper levels records their parent and creates a usable curriculum path', () => {
  const state = openClassAndSubject();
  assert.deepEqual(workspace.getPath(state).map(page => page.id), [
    'notes-class-picker',
    'class-jhs-1',
    'subject-mathematics-jhs-1'
  ]);
  assert.equal(state.pages[2].parentId, 'class-jhs-1');
  assert.equal(state.activePageId, 'subject-mathematics-jhs-1');
});

test('back navigation follows the curriculum parent, not the most recently opened page', () => {
  let state = openClassAndSubject();
  state = workspace.openPage(state, {
    id: 'strand-number', level: 'Strand', label: 'Number', kind: 'sub-strands',
    payload: { strandId: 'number' }
  });
  state = workspace.selectPage(state, 'class-jhs-1');
  state = workspace.openPage(state, {
    id: 'class-jhs-2', level: 'Class', label: 'JHS 2', kind: 'subjects',
    payload: { levelId: 'jhs-2' }
  });
  state = workspace.selectPage(state, 'strand-number');
  state = workspace.goBack(state);
  assert.equal(state.activePageId, 'subject-mathematics-jhs-1');
});

test('opening an existing page selects it without duplicating or changing its parent', () => {
  let state = openClassAndSubject();
  state = workspace.openPage(state, {
    id: 'strand-number', level: 'Strand', label: 'Number', kind: 'sub-strands'
  });
  state = workspace.selectPage(state, 'class-jhs-1');
  state = workspace.openPage(state, {
    id: 'strand-number', level: 'Strand', label: 'Number', kind: 'sub-strands'
  });
  assert.equal(state.pages.filter(page => page.id === 'strand-number').length, 1);
  assert.equal(state.pages.find(page => page.id === 'strand-number').parentId, 'subject-mathematics-jhs-1');
  assert.equal(state.activePageId, 'strand-number');
});

test('closing an ancestor keeps the active descendant and reparents it safely', () => {
  let state = openClassAndSubject();
  state = workspace.openPage(state, {
    id: 'strand-number', level: 'Strand', label: 'Number', kind: 'sub-strands'
  });
  state = workspace.openPage(state, {
    id: 'topic-place-value', level: 'Topic', label: 'Place Value', kind: 'topic'
  });
  state = workspace.closePage(state, 'strand-number');
  assert.equal(state.activePageId, 'topic-place-value');
  assert.equal(state.pages.find(page => page.id === 'topic-place-value').parentId, 'subject-mathematics-jhs-1');
});

test('the root Classes page cannot be closed', () => {
  const state = workspace.createState();
  const next = workspace.closePage(state, 'notes-class-picker');
  assert.deepEqual(next.pages.map(page => page.id), ['notes-class-picker']);
});

test('invalid page records are dropped and legacy retained-tab preferences migrate safely', () => {
  const state = workspace.createState({
    tabs: [
      { id: 'notes-class-picker', level: 'Library', label: 'Classes', kind: 'class-picker' },
      { id: 'class-jhs-1', level: 'Class', label: 'JHS 1', kind: 'subjects' },
      { id: '../unsafe', level: 'Lesson', label: 'Bad', kind: 'lesson' },
      { id: 'broken', label: '', kind: 'lesson' }
    ],
    activeTabId: 'class-jhs-1'
  });
  assert.deepEqual(state.pages.map(page => page.id), ['notes-class-picker', 'class-jhs-1']);
  assert.equal(state.pages[1].parentId, 'notes-class-picker');
  assert.equal(state.activePageId, 'class-jhs-1');
});

test('workspace renders responsive page navigation rather than a tab interface', () => {
  const { root } = makeDom();
  const state = openClassAndSubject();
  workspace.renderWorkspace(root, state, (panel, page) => {
    const heading = root.ownerDocument.createElement('h1');
    heading.textContent = page.label;
    panel.appendChild(heading);
  });

  const nodes = flatten(root);
  assert.ok(byClass(root, 'notes-workspace-sidebar').length === 1);
  assert.ok(byClass(root, 'notes-workspace-topbar').length === 1);
  assert.ok(byClass(root, 'notes-workspace-breadcrumbs').length === 1);
  assert.ok(byClass(root, 'notes-workspace-panel').length === 1);
  assert.ok(nodes.some(node => node.tagName === 'NAV' &&
    node.getAttribute('aria-label') === 'Curriculum navigation'));
  assert.ok(nodes.some(node => node.tagName === 'NAV' &&
    node.getAttribute('aria-label') === 'Breadcrumb'));
  assert.equal(nodes.filter(node => node.getAttribute('role') === 'tab').length, 0);
  assert.equal(nodes.filter(node => node.getAttribute('role') === 'tablist').length, 0);
  assert.ok(nodes.some(node => node.getAttribute('aria-current') === 'page' &&
    node.textContent.includes('Mathematics')));
  assert.ok(byClass(root, 'is-ancestor').some(node => node.textContent.includes('JHS 1')),
    'the active page ancestors should remain visually traceable in the desktop tree');
});

test('mobile Open pages control reveals an accessible dialog and Escape closes it', () => {
  const { root } = makeDom();
  workspace.renderWorkspace(root, openClassAndSubject(), (panel, page) => {
    panel.textContent = page.label;
  });
  const trigger = byClass(root, 'notes-workspace-pages-trigger')[0];
  const dialog = byClass(root, 'notes-workspace-open-pages')[0];
  assert.ok(trigger);
  assert.ok(dialog);
  assert.equal(dialog.hidden, true);
  trigger.click();
  assert.equal(dialog.hidden, false);
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(dialog.getAttribute('role'), 'dialog');
  assert.equal(byClass(dialog, 'notes-workspace-path-page').length, 2);
  dialog.listeners.keydown({ key: 'Escape', preventDefault() {} });
  assert.equal(dialog.hidden, true);
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
});

test('selecting a breadcrumb invokes page navigation for its ancestor', () => {
  const { root } = makeDom();
  const selected = [];
  workspace.renderWorkspace(root, openClassAndSubject(), (panel, page) => {
    panel.textContent = page.label;
  }, { onSelect: pageId => selected.push(pageId) });
  const links = byClass(root, 'notes-workspace-breadcrumb-link');
  const classLink = links.find(node => node.textContent === 'JHS 1');
  assert.ok(classLink);
  classLink.click();
  assert.deepEqual(selected, ['class-jhs-1']);
});

test('only JHS 1 Mathematics is returned as a completed visible subject', () => {
  const subjects = [
    { id: 'mathematics' },
    { id: 'integrated-science' },
    { id: 'ict' }
  ];
  assert.deepEqual(workspace.visibleSubjects(subjects, 'jhs-1'), [{ id: 'mathematics' }]);
  assert.deepEqual(workspace.visibleSubjects(subjects, 'jhs-2'), []);
});

test('workspace preferences preserve recently opened pages without touching reader progress', () => {
  const stored = new Map();
  const storage = {
    readPreference(key, fallback) { return stored.has(key) ? stored.get(key) : fallback; },
    writePreference(key, value) { stored.set(key, value); return { saved: true }; }
  };
  const first = makeDom();
  const controller = workspace.mount(first.root, {
    storage,
    renderPage(panel, page) { panel.textContent = page.label; }
  });
  controller.openPage({
    id: 'class-jhs-1', level: 'Class', label: 'JHS 1', kind: 'subjects',
    payload: { levelId: 'jhs-1' }
  });
  controller.openPage({
    id: 'subject-mathematics-jhs-1', level: 'Subject', label: 'Mathematics',
    kind: 'strands', payload: { levelId: 'jhs-1', subjectId: 'mathematics' }
  });
  assert.equal(stored.get('workspace-tabs').activePageId, 'subject-mathematics-jhs-1');
  assert.equal(stored.has('reader.positions'), false);

  const second = makeDom();
  const restored = workspace.mount(second.root, {
    storage,
    renderPage(panel, page) { panel.textContent = page.label; }
  });
  assert.equal(restored.getState().activePageId, 'subject-mathematics-jhs-1');
  assert.equal(restored.getState().pages.length, 3);
  assert.deepEqual(workspace.getPath(restored.getState()).map(page => page.label), [
    'Classes', 'JHS 1', 'Mathematics'
  ]);
});


test('mobile Open pages is portalled above the screen stacking context and fixed app navigation', () => {
  const { document, root } = makeDom();
  workspace.renderWorkspace(root, openClassAndSubject(), (panel, page) => {
    panel.textContent = page.label;
  });
  const trigger = byClass(root, 'notes-workspace-pages-trigger')[0];
  const dialog = byClass(root, 'notes-workspace-open-pages')[0];

  trigger.click();

  assert.equal(dialog.hidden, false);
  assert.equal(dialog.parentNode, document.body,
    'the mobile overlay must escape the transformed app screen stacking context');
  assert.equal(document.body.style.overflow, 'hidden', 'background scrolling is locked while the sheet is open');

  byClass(dialog, 'notes-workspace-open-pages-close')[0].click();
  assert.equal(dialog.hidden, true);
  assert.notEqual(dialog.parentNode, document.body,
    'closing the sheet should return its portal node to its local workspace');
  assert.equal(document.body.style.overflow, '', 'background scrolling is restored when the sheet closes');
});

test('Open pages groups the active destination, its ancestors and other opened pages', () => {
  let state = openClassAndSubject();
  state = workspace.openPage(state, {
    id: 'strand-number',
    level: 'Strand',
    label: 'Number',
    kind: 'sub-strands'
  });
  state = workspace.openPage(state, {
    id: 'topic-place-value',
    level: 'Topic',
    label: 'Place Value',
    kind: 'topic'
  });
  state = workspace.openPage(state, {
    id: 'topic-number-operations',
    level: 'Topic',
    label: 'Number Operations',
    kind: 'topic',
    parentId: 'subject-mathematics-jhs-1'
  });
  state = workspace.selectPage(state, 'topic-place-value');

  const { root } = makeDom();
  workspace.renderWorkspace(root, state, (panel, page) => {
    panel.textContent = page.label;
  });

  const dialog = byClass(root, 'notes-workspace-open-pages')[0];
  const currentPage = byClass(dialog, 'notes-workspace-current-page')[0];
  const pathToggle = byClass(dialog, 'notes-workspace-path-toggle')[0];
  const pathList = byClass(dialog, 'notes-workspace-path-list')[0];
  const currentPageTitle = byClass(currentPage || dialog, 'notes-workspace-current-page-title')[0];
  const otherList = byClass(dialog, 'notes-workspace-other-pages-list')[0];
  const otherPageButtons = byClass(otherList || dialog, 'notes-workspace-open-page');

  assert.ok(currentPage);
  assert.ok(currentPageTitle);
  assert.match(currentPageTitle.textContent, /Place Value/);
  assert.ok(pathToggle);
  assert.equal(pathToggle.getAttribute('aria-expanded'), 'false');
  assert.equal(pathList.hidden, true,
    'ancestor pages should be grouped in a collapsed section by default');
  assert.equal(otherPageButtons.length, 1);
  assert.match(otherPageButtons[0].textContent, /Number Operations/);
  assert.equal(byClass(dialog, 'notes-workspace-path-page').length, 4,
    'the full path remains available inside its dedicated collapsed group');

  pathToggle.click();

  assert.equal(pathToggle.getAttribute('aria-expanded'), 'true');
  assert.equal(pathList.hidden, false);
  assert.equal(byClass(pathList, 'notes-workspace-open-page').length, 4,
    'all earlier destinations remain available when the path is expanded');
  assert.ok(byClass(pathList, 'notes-workspace-path-page').some(button => button.textContent === 'Classes'));
});

test('Atlas visual foundation styles define semantic destination and selection states', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const css = fs.readFileSync(path.join(__dirname, '../../css/notes.css'), 'utf8');
  [
    '.notes-atlas-page-heading',
    '.notes-atlas-location',
    '.notes-atlas-strand-visual',
    '.notes-atlas-destination',
    '.notes-atlas-destination.is-current',
    '.notes-atlas-divider'
  ].forEach(selector => assert.ok(css.includes(selector), selector + ' must have a visual rule'));
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});

test('Mathematics Atlas resolves distinct strand identities from canonical curriculum IDs', () => {
  const ids = ['number', 'algebra', 'geometry-and-measurement', 'handling-data'];
  const visuals = ids.map(id => workspace.getStrandVisual(id));
  assert.ok(visuals.every(Boolean));
  assert.deepEqual(visuals.map(item => item.illustration), [
    'place-value', 'equation-balance', 'geometry-grid', 'data-distribution'
  ]);
  assert.equal(new Set(visuals.map(item => item.label)).size, 4);
  assert.equal(workspace.getStrandVisual('unknown-strand').illustration, 'neutral');
});

test('mobile workspace location identifies both the parent and current curriculum level', () => {
  const { root } = makeDom();
  workspace.renderWorkspace(root, openClassAndSubject(), (panel, page) => {
    panel.textContent = page.label;
  });
  const location = byClass(root, 'notes-atlas-location')[0];
  assert.ok(location);
  assert.ok(byClass(location, 'notes-atlas-location-parent').some(node => node.textContent === 'JHS 1'));
  assert.ok(byClass(location, 'notes-atlas-location-current').some(node => node.textContent === 'Mathematics'));
  assert.ok(byClass(location, 'notes-atlas-location-level').some(node => node.textContent === 'Subject'));
});

test('strand visual renderer returns labelled SVG artwork for every Mathematics strand', () => {
  const { document } = makeDom();
  ['number', 'algebra', 'geometry-and-measurement', 'handling-data'].forEach(id => {
    const svg = workspace.renderStrandVisual(document, id);
    assert.equal(svg.tagName, 'SVG');
    assert.equal(svg.getAttribute('role'), 'img');
    assert.ok(svg.getAttribute('aria-label'));
    assert.ok(svg.children.length > 1);
  });
});

test('Open pages dialog traps keyboard focus at its first and last controls', () => {
  const { root } = makeDom();
  workspace.renderWorkspace(root, workspace.createState(), panel => {
    panel.textContent = 'Classes';
  });
  const trigger = byClass(root, 'notes-workspace-pages-trigger')[0];
  const dialog = byClass(root, 'notes-workspace-open-pages')[0];
  const close = byClass(dialog, 'notes-workspace-open-pages-close')[0];
  trigger.click();
  let prevented = false;
  dialog.listeners.keydown({
    key: 'Tab',
    shiftKey: false,
    target: close,
    preventDefault() { prevented = true; }
  });
  assert.equal(prevented, true);
  assert.equal(close.focused, true);
});

test('Open pages limits recent destinations to five and excludes the active curriculum path', () => {
  let state = openClassAndSubject();
  for (let index = 1; index <= 8; index += 1) {
    state = workspace.openPage(state, {
      id: 'recent-topic-' + index,
      level: 'Topic',
      label: 'Recent topic ' + index,
      kind: 'topic',
      parentId: 'subject-mathematics-jhs-1'
    });
  }
  state = workspace.selectPage(state, 'recent-topic-1');

  const { root } = makeDom();
  workspace.renderWorkspace(root, state, (panel, page) => {
    panel.textContent = page.label;
  });

  const dialog = byClass(root, 'notes-workspace-open-pages')[0];
  const recentSection = byClass(dialog, 'notes-workspace-recent-pages-section')[0];
  const recentButtons = byClass(recentSection || dialog, 'notes-workspace-open-page');

  assert.ok(recentSection, 'recent destinations should have their own labelled group');
  assert.equal(recentSection.getAttribute('aria-label'), 'Recently opened pages');
  assert.equal(recentButtons.length, 5, 'the quick switcher should keep the recent list short');
  assert.deepEqual(recentButtons.map(button => button.textContent.trim().replace(/Topic$/, '').trim()), [
    'Recent topic 8', 'Recent topic 7', 'Recent topic 6', 'Recent topic 5', 'Recent topic 4'
  ]);
  assert.equal(recentButtons.some(button => button.getAttribute('data-page-id') === 'recent-topic-1'), false,
    'the active page must not be repeated in recent destinations');
});

test('Open pages orders recent destinations by last visit rather than original insertion order', () => {
  let state = openClassAndSubject();
  for (let index = 1; index <= 4; index += 1) {
    state = workspace.openPage(state, {
      id: 'recent-visit-topic-' + index,
      level: 'Topic',
      label: 'Recent visit topic ' + index,
      kind: 'topic',
      parentId: 'subject-mathematics-jhs-1'
    });
  }
  state = workspace.selectPage(state, 'recent-visit-topic-1');
  state = workspace.selectPage(state, 'recent-visit-topic-3');

  const { root } = makeDom();
  workspace.renderWorkspace(root, state, (panel, page) => {
    panel.textContent = page.label;
  });
  const dialog = byClass(root, 'notes-workspace-open-pages')[0];
  byClass(root, 'notes-workspace-pages-trigger')[0].click();

  const recentSection = byClass(dialog, 'notes-workspace-recent-pages-section')[0];
  const recentButtons = byClass(recentSection, 'notes-workspace-open-page');
  assert.deepEqual(recentButtons.map(button => button.getAttribute('data-page-id')), [
    'recent-visit-topic-1',
    'recent-visit-topic-4',
    'recent-visit-topic-2'
  ]);
});

test('Mathematics Atlas reader uses a focused editorial measure and safe-area-aware controls', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const css = fs.readFileSync(path.join(__dirname, '../../css/notes.css'), 'utf8');
  assert.match(css, /\.notes-reader-page\s*\{[^}]*max-width:\s*880px/s);
  assert.match(css, /\.notes-reader-body\s*\{[^}]*max-width:\s*74ch/s);
  assert.match(css, /\.notes-reader-topbar\s*\{[^}]*top:\s*env\(safe-area-inset-top,\s*0px\)/s);
  assert.match(css, /\.notes-workspace-topbar\s*\{[^}]*padding-top:\s*max\(9px,\s*env\(safe-area-inset-top,\s*0px\)\)/s);
  assert.match(css, /\.notes-workspace-card-open:focus-visible/);
});

test('Notes curriculum levels use distinct editorial layouts rather than repeating the same card grid', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const css = fs.readFileSync(path.join(__dirname, '../../css/notes.css'), 'utf8');

  assert.match(css, /\.notes-workspace-panel\[data-page-kind="class-picker"\]\s*\{/);
  assert.match(css, /\.notes-workspace-panel\[data-page-kind="class-picker"\] \.notes-workspace-card\s*\{[^}]*grid-template-areas:/s);

  assert.match(css, /\.notes-workspace-panel\[data-page-kind="subjects"\]\s*\{/);
  assert.match(css, /\.notes-workspace-panel\[data-page-kind="subjects"\] \.notes-atlas-destination\s*\{/);

  assert.match(css, /\.notes-workspace-panel\[data-page-kind="sub-strands"\]\s*\{/);
  assert.match(css, /\.notes-workspace-panel\[data-page-kind="sub-strands"\] \.notes-workspace-card\s*\{[^}]*border-bottom:/s);

  assert.match(css, /\.notes-workspace-panel\[data-page-kind="lesson"\]\s*\{/);
  assert.match(css, /\.notes-workspace-panel\[data-page-kind="lesson"\] \.notes-workspace-card\s*\{[^}]*grid-template-areas:/s);
});

test('Open pages exposes modal semantics only on compact layouts and locks the phone background', () => {
  const phone = makeDom();
  const phoneBackground = phone.document.createElement('div');
  phoneBackground.inert = false;
  phone.document.body.appendChild(phoneBackground);
  workspace.renderWorkspace(phone.root, openClassAndSubject(), (panel, page) => {
    panel.textContent = page.label;
  });
  const phoneTrigger = byClass(phone.root, 'notes-workspace-pages-trigger')[0];
  const phoneDialog = byClass(phone.root, 'notes-workspace-open-pages')[0];

  assert.equal(phoneDialog.getAttribute('aria-modal'), 'true');
  phoneTrigger.click();
  assert.equal(phoneBackground.inert, true, 'the mobile sheet must make the background inert');

  let phoneEscapePrevented = false;
  phoneDialog.listeners.keydown({
    key: 'Escape',
    target: byClass(phoneDialog, 'notes-workspace-open-pages-close')[0],
    preventDefault() { phoneEscapePrevented = true; }
  });
  assert.equal(phoneEscapePrevented, true);
  assert.equal(phoneBackground.inert, false, 'closing the mobile sheet restores prior background state');

  const desktop = makeDom();
  desktop.document.defaultView.matchMedia = () => ({ matches: false });
  const desktopBackground = desktop.document.createElement('div');
  desktopBackground.inert = false;
  desktop.document.body.appendChild(desktopBackground);
  workspace.renderWorkspace(desktop.root, openClassAndSubject(), (panel, page) => {
    panel.textContent = page.label;
  });
  const desktopTrigger = byClass(desktop.root, 'notes-workspace-pages-trigger')[0];
  const desktopDialog = byClass(desktop.root, 'notes-workspace-open-pages')[0];
  assert.equal(desktopDialog.getAttribute('aria-modal'), 'false',
    'the anchored desktop page picker must not claim to be modal');

  desktopTrigger.click();
  assert.equal(desktopBackground.inert, false, 'the desktop popover leaves the rest of the page available');
  let desktopTabPrevented = false;
  const desktopPathToggle = byClass(desktopDialog, 'notes-workspace-path-toggle')[0];
  desktopDialog.listeners.keydown({
    key: 'Tab',
    shiftKey: false,
    target: desktopPathToggle,
    preventDefault() { desktopTabPrevented = true; }
  });
  assert.equal(desktopTabPrevented, false, 'the desktop popover must not trap the page tab sequence');
});

test('the Mathematics subject entry stacks its action below readable copy on narrow phones', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const css = fs.readFileSync(path.join(__dirname, '../../css/notes.css'), 'utf8');

  assert.match(css, /@media\s*\(max-width:\s*600px\)/);
  assert.match(css, /\.notes-workspace-panel\[data-page-kind="subjects"\] \.notes-atlas-destination\s*\{[^}]*grid-template-areas:\s*"visual copy"\s*"action action"/s);
  assert.match(css, /\.notes-workspace-panel\[data-page-kind="subjects"\] \.notes-atlas-destination-copy\s*\{[^}]*grid-area:\s*copy/s);
  assert.match(css, /\.notes-workspace-panel\[data-page-kind="subjects"\] \.notes-workspace-card-open\s*\{[^}]*grid-area:\s*action/s);
});
