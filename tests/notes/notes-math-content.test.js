'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let mathContent = null;
try {
  mathContent = require('../../js/notes/content/mathematics/jhs-1.js');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

function requireMathContent() {
  assert.ok(mathContent, 'JHS 1 Mathematics content package must exist before it can be used');
  return mathContent;
}

test('the first Mathematics lesson has a stable identity and stays in review rather than published state', () => {
  const lesson = requireMathContent().getLessonById('math-jhs1-place-value-large-numbers');
  assert.ok(lesson);
  assert.equal(lesson.subjectId, 'mathematics');
  assert.equal(lesson.levelId, 'jhs-1');
  assert.equal(lesson.title, 'Place Value and Large Numbers');
  assert.equal(lesson.status, 'draft');
  assert.equal(requireMathContent().getLessonById('not-a-real-lesson'), null);
});

test('the lesson includes learning outcomes, a prior-knowledge bridge and realistic reading time', () => {
  const lesson = requireMathContent().getLessonById('math-jhs1-place-value-large-numbers');
  assert.ok(Array.isArray(lesson.learningOutcomes));
  assert.ok(lesson.learningOutcomes.length >= 3);
  assert.ok(lesson.learningOutcomes.every(outcome => typeof outcome === 'string' && outcome.length > 10));
  assert.match(lesson.priorKnowledge, /whole numbers|place value/i);
  assert.ok(Number.isInteger(lesson.estimatedMinutes));
  assert.ok(lesson.estimatedMinutes >= 8 && lesson.estimatedMinutes <= 30);
});

test('lesson provenance and NaCCA curriculum references are explicit and source tagged', () => {
  const lesson = requireMathContent().getLessonById('math-jhs1-place-value-large-numbers');
  assert.deepEqual(lesson.curriculumReferences, [{
    contentStandard: 'B7.1.1.1',
    indicators: ['B7.1.1.1.1'],
    sourcePage: 3
  }]);
  assert.deepEqual(lesson.sourceReferences[0], {
    issuer: 'National Council for Curriculum and Assessment (NaCCA), Ministry of Education, Ghana',
    document: 'Mathematics Common Core Programme Curriculum for JHS1 (B7)–JHS3 (B9)',
    edition: 'September 2020',
    url: 'https://nacca.gov.gh/wp-content/uploads/2023/06/MATHEMATICS.pdf'
  });
  assert.match(lesson.summary, /rounding|significant figures/i);
});

test('lesson is structured into ordered parts and sections with original mathematical examples', () => {
  const lesson = requireMathContent().getLessonById('math-jhs1-place-value-large-numbers');
  assert.ok(Array.isArray(lesson.parts) && lesson.parts.length >= 2);
  lesson.parts.forEach(part => {
    assert.ok(part.id && part.title);
    assert.ok(Array.isArray(part.sections) && part.sections.length > 0);
  });
  const blocks = lesson.parts.flatMap(part => part.sections.flatMap(section => section.blocks));
  assert.ok(blocks.some(block => block.type === 'table'));
  assert.ok(blocks.some(block => block.type === 'worked-example'));
  assert.ok(blocks.some(block => block.type === 'math'));
  assert.ok(blocks.some(block => block.type === 'place-value-explorer'));
  assert.ok(blocks.some(block => block.type === 'quick-check'));
  assert.ok(blocks.some(block => block.type === 'key-idea'));
  assert.ok(blocks.some(block => block.type === 'paragraph' && /rounding|significant figures/i.test(block.text)));
});

test('the large-number example and expanded form are arithmetically consistent', () => {
  const lesson = requireMathContent().getLessonById('math-jhs1-place-value-large-numbers');
  const explorer = lesson.parts
    .flatMap(part => part.sections.flatMap(section => section.blocks))
    .find(block => block.type === 'place-value-explorer');
  assert.equal(explorer.number, '3507204018');
  const digits = explorer.number.split('');
  const index = digits.indexOf('7');
  assert.equal(index, 3);
  const expectedValue = Number(digits[index]) * (10 ** (digits.length - index - 1));
  assert.equal(expectedValue, 7000000);
  assert.equal(
    3000000000 + 500000000 + 7000000 + 200000 + 4000 + 10 + 8,
    Number(explorer.number)
  );
});

test('every lesson is validated by the typed content validator before it is returned', () => {
  const validator = require('../../js/notes/notes-content-validation.js');
  requireMathContent().getLessons().forEach(lesson => {
    const result = validator.validateLesson(lesson);
    assert.deepEqual(result, { valid: true, errors: [] }, JSON.stringify(result.errors));
  });
});

test('curriculum lookup returns the exact reviewed reference without publishing a topic', () => {
  const reference = requireMathContent().getCurriculumReference();
  assert.deepEqual(reference, {
    subjectId: 'mathematics',
    levelId: 'jhs-1',
    strandId: 'number',
    subStrandId: 'number-and-numeration-systems',
    lessonId: 'math-jhs1-place-value-large-numbers',
    publicationState: 'draft'
  });
});
