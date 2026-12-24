'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let viewApi = null;
try {
  viewApi = require('../../js/notes/notes-curriculum-view.js');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

function requireView() {
  assert.ok(viewApi, 'Notes curriculum view must exist before its contract can be used');
  return viewApi;
}

function makeDom() {
  const document = {
    createElement(tagName) {
      return {
        tagName: String(tagName).toUpperCase(),
        children: [],
        attributes: {},
        className: '',
        textContent: '',
        listeners: {},
        setAttribute(name, value) { this.attributes[name] = String(value); },
        getAttribute(name) { return this.attributes[name] ?? null; },
        append(...nodes) { nodes.forEach(node => this.appendChild(node)); },
        appendChild(node) { this.children.push(node); node.parentNode = this; return node; },
        replaceChildren(...nodes) { this.children = []; nodes.forEach(node => this.appendChild(node)); },
        addEventListener(type, fn) { this.listeners[type] = fn; },
        click() { this.listeners.click?.({ target: this, currentTarget: this }); }
      };
    }
  };
  const root = document.createElement('div');
  root.ownerDocument = document;
  return { document, root };
}

function flatten(root) {
  const result = [];
  const visit = node => { result.push(node); (node.children || []).forEach(visit); };
  visit(root);
  return result;
}

test('curriculum view renders all four Basic 7 Maths strands and all twelve official sub-strands in order', () => {
  const { document, root } = makeDom();
  const curriculum = require('../../js/notes/notes-math-curriculum.js').getJhs1();
  requireView().renderCurriculumView(root, curriculum);
  const nodes = flatten(root.children[0]);
  const headings = nodes.filter(node => node.tagName === 'H2' && node.className === 'notes-curriculum-strand-title');
  assert.deepEqual(headings.map(node => node.textContent), [
    'Number', 'Algebra', 'Geometry and Measurement', 'Handling Data'
  ]);
  const subStrands = nodes.filter(node => node.className === 'notes-curriculum-substrand-title');
  assert.equal(subStrands.length, 12);
  assert.deepEqual(subStrands.map(node => node.textContent), [
    'Number and Numeration Systems', 'Number Operations',
    'Fractions, Decimals and Percentages', 'Number: Ratios and Proportion',
    'Patterns and Relations', 'Algebraic Expressions', 'Variables and Equations',
    'Shape and Space', 'Measurement', 'Position and Transformation',
    'Data', 'Chance or Probability'
  ]);
});

test('curriculum view displays clear preparation status and source audit codes without publishing a draft lesson', () => {
  const { root } = makeDom();
  const curriculum = require('../../js/notes/notes-math-curriculum.js').getJhs1();
  requireView().renderCurriculumView(root, curriculum);
  const nodes = flatten(root.children[0]);
  const text = nodes.map(node => node.textContent).join(' ');
  assert.match(text, /In preparation/i);
  assert.match(text, /B7\.1\.1\.1/);
  assert.match(text, /B7\.1\.1\.1\.1/);
  assert.match(text, /content is being prepared/i);
  assert.doesNotMatch(text, /Start lesson|Published lesson/i);
});

test('curriculum view provides an accessible Back action and safe fallback for invalid maps', () => {
  const { root } = makeDom();
  let backCount = 0;
  const valid = require('../../js/notes/notes-math-curriculum.js').getJhs1();
  requireView().renderCurriculumView(root, valid, { onBack() { backCount += 1; } });
  const back = flatten(root.children[0]).find(node => node.tagName === 'BUTTON' && node.getAttribute('data-action') === 'back');
  assert.ok(back);
  assert.equal(back.getAttribute('aria-label'), 'Back to Notes dashboard');
  back.click();
  assert.equal(backCount, 1);

  requireView().renderCurriculumView(root, null);
  assert.match(flatten(root.children[0]).map(node => node.textContent).join(' '), /curriculum is unavailable/i);
});


test('the curriculum keeps the first lesson as a draft but permits an explicit draft preview', () => {
  const { root } = makeDom();
  const curriculum = require('../../js/notes/notes-math-curriculum.js').getJhs1();
  let opened = null;
  requireView().renderCurriculumView(root, curriculum, {
    onOpenDraftPreview(lessonId) { opened = lessonId; }
  });
  const preview = flatten(root.children[0]).find(node =>
    node.tagName === 'BUTTON' && node.getAttribute('data-action') === 'preview-draft'
  );
  assert.ok(preview);
  assert.equal(preview.textContent, 'Preview draft lesson');
  preview.click();
  assert.equal(opened, 'math-jhs1-place-value-large-numbers');
  assert.match(flatten(root.children[0]).map(node => node.textContent).join(' '), /not published/i);
});

test('invalid navigation models render a safe unavailable state', () => {
  const { root } = makeDom();
  requireView().renderCurriculumView(root, { valid: false, strands: [] }, {});
  const nodes = flatten(root.children[0]);
  assert.ok(nodes.some(node => node.getAttribute?.('role') === 'status'));
  assert.ok(nodes.some(node => /unavailable/i.test(node.textContent)));
});


test('curriculum view renders nested published topics and only opens validated lessons', () => {
  const { root } = makeDom();
  let opened = null;
  const curriculum = {
    valid: true,
    sourceReferences: [],
    strands: [
      {
        id: 'number',
        title: 'Number',
        subStrands: [{
          id: 'numeration',
          title: 'Number and Numeration Systems',
          topics: [{
            id: 'place-value',
            title: 'Place Value',
            publicationState: 'published',
            lessonId: 'place-value-lesson',
            lessons: [],
            subtopics: [{
              id: 'large-numbers',
              title: 'Large Numbers',
              lessons: [{
                lessonId: 'place-value-lesson',
                title: 'Place Value and Large Numbers',
                openable: true
              }]
            }]
          }]
        }]
      },
      { id: 'algebra', title: 'Algebra', subStrands: [] },
      { id: 'geometry', title: 'Geometry and Measurement', subStrands: [] },
      { id: 'data', title: 'Handling Data', subStrands: [] }
    ]
  };
  requireView().renderCurriculumView(root, curriculum, {
    openLesson(lessonId) { opened = lessonId; }
  });
  const nodes = flatten(root.children[0]);
  assert.ok(nodes.some(node => node.className === 'notes-curriculum-topic-title' && node.textContent === 'Place Value'));
  assert.ok(nodes.some(node => node.className === 'notes-curriculum-subtopic-title' && node.textContent === 'Large Numbers'));
  const open = nodes.find(node => node.getAttribute?.('data-action') === 'open-lesson');
  assert.ok(open);
  open.click();
  assert.equal(opened, 'place-value-lesson');
});
