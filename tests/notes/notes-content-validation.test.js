'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let schemaApi = null;
try {
  schemaApi = require('../../js/notes/notes-content-validation.js');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

function requireSchemaApi() {
  assert.ok(schemaApi, 'Notes content validation module must exist before its contract can be used');
  return schemaApi;
}

function partWithSections(sections) {
  return [{ id: 'part-one', title: 'Part One', sections }];
}

function validLesson(overrides = {}) {
  return {
    schemaVersion: 1,
    id: 'math-jhs1-place-value-large-numbers',
    subjectId: 'mathematics',
    levelId: 'jhs-1',
    title: 'Place Value and Large Numbers',
    summary: 'Understand how digits represent different powers of ten.',
    contentVersion: '1.0.0',
    status: 'draft',
    curriculumReferences: [],
    sourceReferences: [],
    parts: partWithSections([{
      id: 'getting-started',
      title: 'Getting started',
      blocks: [{
        id: 'welcome',
        type: 'paragraph',
        text: 'A digit has a value determined by its position.'
      }]
    }]),
    ...overrides
  };
}

function resultFor(lesson) {
  return requireSchemaApi().validateLesson(lesson);
}

test('validator accepts a valid draft and a valid empty section outline inside a part', () => {
  assert.deepEqual(resultFor(validLesson()).errors, []);
  const emptyOutline = validLesson({ parts: partWithSections([]) });
  assert.deepEqual(resultFor(emptyOutline), { valid: true, errors: [] });
  assert.deepEqual(resultFor(validLesson({ parts: [] })), { valid: true, errors: [] });
});

test('validator rejects missing identity, unsupported schema version and invalid status', () => {
  for (const invalid of [
    validLesson({ schemaVersion: 99 }),
    validLesson({ id: 'Not a valid ID' }),
    validLesson({ title: '   ' }),
    validLesson({ contentVersion: '' }),
    validLesson({ status: 'live' }),
    validLesson({ parts: undefined })
  ]) {
    const result = resultFor(invalid);
    assert.equal(result.valid, false);
    assert.ok(result.errors.length > 0);
  }
});

test('validator rejects duplicate part IDs, section IDs and block IDs', () => {
  const duplicateParts = validLesson({
    parts: [
      { id: 'same-part', title: 'One', sections: [] },
      { id: 'same-part', title: 'Two', sections: [] }
    ]
  });
  const duplicateSections = validLesson({
    parts: partWithSections([
      { id: 'same-section', title: 'One', blocks: [] },
      { id: 'same-section', title: 'Two', blocks: [] }
    ])
  });
  const duplicateBlocks = validLesson({
    parts: partWithSections([{
      id: 'one',
      title: 'One',
      blocks: [
        { id: 'same-block', type: 'paragraph', text: 'First' },
        { id: 'same-block', type: 'paragraph', text: 'Second' }
      ]
    }])
  });
  assert.equal(resultFor(duplicateParts).valid, false);
  assert.equal(resultFor(duplicateSections).valid, false);
  assert.equal(resultFor(duplicateBlocks).valid, false);
});

test('published lessons require curriculum references and source provenance', () => {
  const result = resultFor(validLesson({ status: 'published' }));
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(issue => issue.path === 'curriculumReferences'));
  assert.ok(result.errors.some(issue => issue.path === 'sourceReferences'));
  const published = validLesson({
    status: 'published',
    curriculumReferences: [{
      contentStandard: 'B7.1.1.1',
      indicators: ['B7.1.1.1.1']
    }],
    sourceReferences: [{
      issuer: 'NaCCA',
      document: 'Mathematics CCP Curriculum',
      edition: 'September 2020',
      url: 'https://nacca.gov.gh/wp-content/uploads/2023/06/MATHEMATICS.pdf'
    }]
  });
  assert.equal(resultFor(published).valid, true);
});

test('validator accepts only the supported typed content blocks', () => {
  const lesson = validLesson({
    parts: partWithSections([{
      id: 'all-blocks',
      title: 'Supported blocks',
      blocks: [
        { id: 'p', type: 'paragraph', text: 'Text' },
        { id: 'h', type: 'heading', text: 'Heading', level: 3 },
        { id: 'k', type: 'key-idea', text: 'Remember this' },
        { id: 'l', type: 'list', items: ['One', 'Two'] },
        { id: 'w', type: 'worked-example', prompt: 'Find the value.', steps: [{ id: 's1', text: 'Read the digit.' }] },
        { id: 't', type: 'table', headers: ['Place', 'Value'], rows: [['Millions', '7,000,000']] },
        { id: 'm', type: 'math', mathml: { tag: 'mn', text: '10' }, textAlternative: 'ten' },
        { id: 'pv', type: 'place-value-explorer', number: '305', label: 'Explore 305' },
        { id: 'q', type: 'quick-check', prompt: 'Which digit is in the hundreds place?', options: [
          { id: 'a', text: '3' }, { id: 'b', text: '0' }
        ], correctOptionId: 'a', explanation: 'The 3 represents three hundreds.' }
      ]
    }])
  });
  assert.equal(resultFor(lesson).valid, true);
});

test('validator rejects unknown blocks and unsafe markup or event fields', () => {
  for (const block of [
    { id: 'unknown', type: 'html', html: '<script>alert(1)</script>' },
    { id: 'unsafe', type: 'paragraph', text: 'Hello', onclick: 'run()' },
    { id: 'markup', type: 'paragraph', text: 'Hello', innerHTML: '<b>unsafe</b>' }
  ]) {
    const result = resultFor(validLesson({
      parts: partWithSections([{ id: 'one', title: 'One', blocks: [block] }])
    }));
    assert.equal(result.valid, false);
  }
});

test('validator checks malformed MathML trees and requires a text alternative', () => {
  for (const block of [
    { id: 'bad-tag', type: 'math', mathml: { tag: 'script', text: 'bad' }, textAlternative: 'bad' },
    { id: 'bad-attribute', type: 'math', mathml: { tag: 'mi', text: 'x', attributes: { onclick: 'run()' } }, textAlternative: 'x' },
    { id: 'missing-alt', type: 'math', mathml: { tag: 'mn', text: '7' } },
    { id: 'bad-child', type: 'math', mathml: { tag: 'mfrac', children: [{ tag: 'mn', text: '2' }] }, textAlternative: 'two over something' }
  ]) {
    const result = resultFor(validLesson({
      parts: partWithSections([{ id: 'one', title: 'One', blocks: [block] }])
    }));
    assert.equal(result.valid, false);
  }
});

test('validator bounds MathML nesting, nodes and content length', () => {
  let deep = { tag: 'mn', text: '1' };
  for (let index = 0; index < 20; index += 1) {
    deep = { tag: 'mrow', children: [deep] };
  }
  const tooDeep = resultFor(validLesson({
    parts: partWithSections([{ id: 'one', title: 'One', blocks: [{
      id: 'deep-math', type: 'math', mathml: deep, textAlternative: 'one'
    }] }])
  }));
  const tooLong = resultFor(validLesson({ title: 'x'.repeat(300) }));
  assert.equal(tooDeep.valid, false);
  assert.equal(tooLong.valid, false);
});

test('quick checks require unique option IDs and an existing correct answer', () => {
  const invalid = validLesson({
    parts: partWithSections([{ id: 'one', title: 'One', blocks: [{
      id: 'q', type: 'quick-check', prompt: 'Pick one.',
      options: [{ id: 'a', text: 'A' }, { id: 'a', text: 'Duplicate' }],
      correctOptionId: 'missing',
      explanation: 'Review the place-value chart.'
    }] }])
  });
  assert.equal(resultFor(invalid).valid, false);
});

test('validator returns structured errors and never throws for malformed roots', () => {
  for (const invalid of [
    null, undefined, [], 4, 'lesson',
    { schemaVersion: 1, parts: [{ id: 'part-one', title: 'Part One', sections: [null] }] }
  ]) {
    assert.doesNotThrow(() => {
      const result = resultFor(invalid);
      assert.equal(result.valid, false);
      assert.ok(Array.isArray(result.errors));
    });
  }
});


test('validator supports sourced curriculum metadata and optional ordered lists', () => {
  const lesson = validLesson({
    learningOutcomes: [
      'Explain how a digit position determines its value.',
      'Represent large numbers in expanded form.',
      'Round numbers to specified decimal places and significant figures.'
    ],
    priorKnowledge: 'Learners can read and compare whole numbers.',
    estimatedMinutes: 18,
    curriculumReferences: [{
      contentStandard: 'B7.1.1.1',
      indicators: ['B7.1.1.1.1'],
      sourcePage: 3
    }],
    parts: partWithSections([{
      id: 'ordered-list',
      title: 'Steps',
      blocks: [{ id: 'steps', type: 'list', ordered: true, items: ['Read the number.', 'Find the place.'] }]
    }])
  });
  assert.deepEqual(resultFor(lesson), { valid: true, errors: [] });

  const invalid = validLesson({
    learningOutcomes: ['x'],
    priorKnowledge: '',
    estimatedMinutes: 1000,
    curriculumReferences: [{
      contentStandard: 'B7.1.1.1',
      indicators: ['B7.1.1.1.1'],
      sourcePage: 0
    }],
    parts: partWithSections([{
      id: 'bad-list',
      title: 'Bad list',
      blocks: [{ id: 'steps', type: 'list', ordered: 'yes', items: ['One'] }]
    }])
  });
  const result = resultFor(invalid);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(issue => issue.path === 'learningOutcomes'));
  assert.ok(result.errors.some(issue => issue.path === 'priorKnowledge'));
  assert.ok(result.errors.some(issue => issue.path === 'estimatedMinutes'));
  assert.ok(result.errors.some(issue => issue.path === 'curriculumReferences[0].sourcePage'));
  assert.ok(result.errors.some(issue => issue.path === 'parts[0].sections[0].blocks[0].ordered'));
});


test('published lessons require at least one real content block inside their parts', () => {
  const references = {
    curriculumReferences: [{ contentStandard: 'B7.1.1.1', indicators: ['B7.1.1.1.1'], sourcePage: 3 }],
    sourceReferences: [{
      issuer: 'NaCCA',
      document: 'Mathematics CCP Curriculum',
      edition: 'September 2020',
      url: 'https://nacca.gov.gh/wp-content/uploads/2023/06/MATHEMATICS.pdf'
    }]
  };
  const emptyParts = resultFor(validLesson({ ...references, status: 'published', parts: [] }));
  const emptySections = resultFor(validLesson({
    ...references,
    status: 'published',
    parts: partWithSections([{ id: 'empty', title: 'Empty section', blocks: [] }])
  }));
  assert.equal(emptyParts.valid, false);
  assert.equal(emptySections.valid, false);
  assert.ok(emptyParts.errors.some(issue => issue.path === 'parts'));
  assert.ok(emptySections.errors.some(issue => issue.path === 'parts'));
});
