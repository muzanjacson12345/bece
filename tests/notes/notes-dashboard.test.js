'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const emptyCatalogue = require('./fixtures/catalogue-empty.js');

let dashboardApi = null;
try {
  dashboardApi = require('../../js/notes/notes-dashboard.js');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

function requireDashboardApi() {
  assert.ok(dashboardApi, 'Notes dashboard module must exist before its contract can be used');
  return dashboardApi;
}

test('dashboard model represents an empty catalogue without inventing subjects', () => {
  const api = requireDashboardApi();
  const model = api.buildDashboardModel(emptyCatalogue, {}, {});
  assert.deepEqual(model.subjects, []);
  assert.equal(model.hasPublishedContent, false);
  assert.equal(model.emptyState, true);
});

test('dashboard does not offer a start action for a subject without published lessons', () => {
  const api = requireDashboardApi();
  const catalogue = {
    schemaVersion: 1,
    catalogueVersion: 'subject-without-lessons',
    subjects: [{
      id: 'mathematics', title: 'Mathematics', shortTitle: 'Maths', icon: 'calculator',
      levels: [{ id: 'jhs-1', title: 'JHS 1', strands: [] }]
    }]
  };
  const model = api.buildDashboardModel(catalogue, { selectedLevelId: 'jhs-1' }, {});
  assert.equal(model.subjects.length, 1);
  assert.equal(model.subjects[0].canStart, false);
});

test('dashboard model hides unavailable resume and revision destinations', () => {
  const api = requireDashboardApi();
  const model = api.buildDashboardModel(emptyCatalogue, {}, {});
  assert.equal(model.resume, null);
  assert.equal(model.revision, null);
});

function catalogueWithPublishedLesson(subjectOverrides = {}) {
  return {
    schemaVersion: 1,
    catalogueVersion: 'published-dashboard-fixture',
    subjects: [{
      id: 'mathematics',
      title: 'Mathematics',
      shortTitle: 'Maths',
      icon: 'calculator',
      levels: [{
        id: 'jhs-1',
        title: 'JHS 1',
        strands: [{
          id: 'number',
          title: 'Number',
          topics: [{
            id: 'whole-numbers',
            title: 'Whole Numbers',
            subtopics: [{
              id: 'place-value',
              title: 'Place Value',
              lessons: [{
                id: 'place-value-intro',
                title: 'Understanding Place Value',
                status: 'published'
              }]
            }]
          }]
        }]
      }],
      ...subjectOverrides
    }]
  };
}

function makeFakeDom() {
  function createElement(tagName) {
    return {
      tagName: String(tagName).toUpperCase(),
      children: [],
      attributes: {},
      className: '',
      textContent: '',
      value: '',
      disabled: false,
      setAttribute(name, value) { this.attributes[name] = String(value); },
      append(...nodes) { this.children.push(...nodes); },
      appendChild(node) { this.children.push(node); return node; },
      replaceChildren(...nodes) { this.children = [...nodes]; },
      addEventListener(type, handler) { this['on' + type] = handler; }
    };
  }
  const document = { createElement };
  const root = createElement('div');
  root.ownerDocument = document;
  return { document, root };
}

test('dashboard model exposes a truthful empty state with no invented progress', () => {
  const api = requireDashboardApi();
  const model = api.buildDashboardModel(emptyCatalogue, {}, {});
  assert.equal(model.emptyState, true);
  assert.equal(model.hasPublishedContent, false);
  assert.equal(model.subjects.length, 0);
  assert.equal(model.resume, null);
  assert.equal(model.revision, null);
  assert.equal(model.progress, null);
  assert.ok(model.emptyStateMessage.length > 0);
});

test('dashboard model counts only explicitly published lessons in the hierarchy', () => {
  const api = requireDashboardApi();
  const catalogue = catalogueWithPublishedLesson();
  catalogue.subjects[0].levels[0].strands[0].topics[0].subtopics[0].lessons.push({
    id: 'draft-lesson', title: 'Draft lesson', status: 'draft'
  });
  const model = api.buildDashboardModel(catalogue, { selectedLevelId: 'jhs-1' }, {});
  assert.equal(model.hasPublishedContent, true);
  assert.equal(model.emptyState, false);
  assert.equal(model.subjects[0].publishedLessonCount, 1);
  assert.equal(model.subjects[0].canStart, true);
});

test('dashboard preserves long subject titles and tolerates missing optional metadata', () => {
  const api = requireDashboardApi();
  const catalogue = catalogueWithPublishedLesson({
    title: 'A Very Long Subject Title That Must Remain Fully Readable',
    shortTitle: undefined,
    icon: undefined
  });
  const model = api.buildDashboardModel(catalogue, {}, {});
  assert.equal(model.subjects[0].title, 'A Very Long Subject Title That Must Remain Fully Readable');
  assert.equal(model.subjects[0].shortTitle, null);
  assert.equal(model.subjects[0].icon, null);
});

test('dashboard renderer shows an accessible empty state and no start action', () => {
  const api = requireDashboardApi();
  const { root } = makeFakeDom();
  const model = api.buildDashboardModel(emptyCatalogue, {}, {});
  api.renderDashboard(root, model, {});
  assert.equal(root.children.length, 1);
  const section = root.children[0];
  assert.equal(section.tagName, 'SECTION');
  assert.equal(section.attributes['aria-label'], 'Notes dashboard');
  const allText = JSON.stringify(section, (key, value) => key === 'ownerDocument' ? undefined : value);
  assert.match(allText, /No published lessons|being prepared|coming soon/i);
  assert.doesNotMatch(allText, /Start lesson/i);
});

test('dashboard renderer safely replaces its own content on repeated render', () => {
  const api = requireDashboardApi();
  const { root } = makeFakeDom();
  const model = api.buildDashboardModel(emptyCatalogue, {}, {});
  api.renderDashboard(root, model, {});
  const firstCount = root.children.length;
  api.renderDashboard(root, model, {});
  assert.equal(root.children.length, firstCount);
  assert.equal(firstCount, 1);
});

test('dashboard renderer offers subject navigation only when published lessons exist', () => {
  const api = requireDashboardApi();
  const { root } = makeFakeDom();
  const model = api.buildDashboardModel(catalogueWithPublishedLesson(), {}, {});
  let opened = null;
  api.renderDashboard(root, model, {
    openSubject(subjectId, levelId) { opened = { subjectId, levelId }; }
  });
  const section = root.children[0];
  const buttons = [];
  const walk = node => {
    if (node.tagName === 'BUTTON') buttons.push(node);
    (node.children || []).forEach(walk);
  };
  walk(section);
  assert.ok(buttons.some(button => button.textContent === 'Open subject'));
  const openButton = buttons.find(button => button.textContent === 'Open subject');
  openButton.onclick();
  assert.deepEqual(opened, { subjectId: 'mathematics', levelId: 'jhs-1' });
});

test('dashboard maps verified subjects to legacy selection keys without changing stable IDs', () => {
  const api = requireDashboardApi();
  const catalogue = require('../../js/notes/notes-catalog.js').getCatalogue();
  const model = api.buildDashboardModel(catalogue, { selectedSubjectId: 'social-studies' }, {});
  assert.equal(model.selectedSubjectId, 'social-studies');
  assert.equal(model.selectedSubject.title, 'Social Studies');
  assert.equal(model.subjects.find(item => item.id === 'social-studies').legacyKey, 'social');
});

test('dashboard preserves the Notes subject-selection and empty-reader contract', () => {
  const api = requireDashboardApi();
  const catalogue = require('../../js/notes/notes-catalog.js').getCatalogue();
  const model = api.buildDashboardModel(catalogue, { selectedSubjectId: 'social-studies' }, {});
  const { root } = makeFakeDom();
  let selected = null;
  api.renderDashboard(root, model, {
    selectSubject(subjectId) { selected = subjectId; }
  });

  const all = [];
  const walk = node => {
    all.push(node);
    (node.children || []).forEach(walk);
  };
  walk(root.children[0]);
  const socialButton = all.find(node => node.attributes?.['data-notes-sub'] === 'social');
  assert.ok(socialButton, 'Social Studies must retain its compatible subject selector');
  assert.equal(socialButton.attributes['aria-pressed'], 'true');
  const artsButton = all.find(node => node.attributes?.['data-notes-sub'] === 'arts');
  assert.ok(artsButton);
  artsButton.onclick();
  assert.equal(selected, 'creative-arts');

  assert.ok(all.some(node => node.attributes?.id === 'notes-sidebar'));
  assert.ok(all.some(node => node.attributes?.id === 'notes-current-heading'));
  assert.ok(all.some(node => node.attributes?.id === 'note-reader' && node.hidden === true));
  assert.ok(all.some(node => node.attributes?.id === 'note-body'));
  const emptyHeading = all.find(node => node.tagName === 'H3' && node.textContent === 'A fresh set of notes is on the way');
  assert.ok(emptyHeading);
  const emptyCopy = all.find(node => node.tagName === 'P' && /fresh set of revision notes/i.test(node.textContent));
  assert.ok(emptyCopy);
});

test('compact subject cards keep ordinary subject names intact instead of splitting words', () => {
  const css = fs.readFileSync(path.join(__dirname, '../../css/notes.css'), 'utf8');
  const compactRules = css.match(/@media\s*\(max-width:\s*399px\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(compactRules, 'compact mobile dashboard rules must exist');
  assert.match(compactRules[1], /\.notes-subject-select\s*\{[^}]*flex-direction:\s*column/s);
  assert.match(compactRules[1], /\.notes-subject-title\s*\{[^}]*overflow-wrap:\s*normal/s);
  assert.match(compactRules[1], /\.notes-subject-title\s*\{[^}]*word-break:\s*normal/s);
});


test('Mathematics stays unavailable on the dashboard until a real lesson is published', () => {
  const api = requireDashboardApi();
  const catalogue = require('../../js/notes/notes-catalog.js').getCatalogue();
  const model = api.buildDashboardModel(catalogue, {
    selectedSubjectId: 'mathematics',
    selectedLevelId: 'jhs-1'
  }, {});
  const mathematics = model.subjects.find(subject => subject.id === 'mathematics');
  assert.ok(mathematics);
  assert.equal(mathematics.publishedLessonCount, 0);
  assert.equal(mathematics.canStart, false);
  assert.equal(model.hasPublishedContent, false);
});


test('dashboard offers curriculum browsing for mapped Maths without advertising a draft lesson', () => {
  const api = requireDashboardApi();
  const catalogue = require('../../js/notes/notes-catalog.js').getCatalogue();
  const model = api.buildDashboardModel(catalogue, {
    selectedSubjectId: 'mathematics',
    selectedLevelId: 'jhs-1'
  }, {});
  const mathematics = model.subjects.find(subject => subject.id === 'mathematics');
  assert.equal(mathematics.publishedLessonCount, 0);
  assert.equal(mathematics.canStart, false);
  assert.equal(mathematics.canBrowse, true);
  assert.equal(mathematics.strandCount, 4);
  assert.equal(mathematics.subStrandCount, 12);
  const science = model.subjects.find(subject => subject.id === 'integrated-science');
  assert.equal(science.canBrowse, false);
});

test('dashboard curriculum action opens a map even when no lesson is published', () => {
  const api = requireDashboardApi();
  const catalogue = require('../../js/notes/notes-catalog.js').getCatalogue();
  const model = api.buildDashboardModel(catalogue, {
    selectedSubjectId: 'mathematics',
    selectedLevelId: 'jhs-1'
  }, {});
  const { root } = makeFakeDom();
  let opened = null;
  api.renderDashboard(root, model, {
    openSubject(subjectId, levelId) { opened = { subjectId, levelId }; }
  });
  const all = [];
  const walk = node => {
    all.push(node);
    (node.children || []).forEach(walk);
  };
  walk(root.children[0]);
  const button = all.find(node => node.tagName === 'BUTTON' && node.textContent === 'Explore curriculum');
  assert.ok(button, 'Maths should offer a curriculum-map action');
  button.onclick();
  assert.deepEqual(opened, { subjectId: 'mathematics', levelId: 'jhs-1' });
  assert.equal(all.some(node => node.tagName === 'BUTTON' && node.textContent === 'Start lesson'), false);
});
