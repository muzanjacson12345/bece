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
  assert.ok(lesson.estimatedMinutes >= 60 && lesson.estimatedMinutes <= 180);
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
  assert.ok(!blocks.some(block => block.type === 'table'), 'this first lesson should avoid a wide table in the mobile reader');
  assert.ok(blocks.some(block => block.type === 'multi-base-block-builder'));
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

test('Part 1 teaches the exact NaCCA multi-base values and models quantities above one billion', () => {
  const lesson = requireMathContent().getLessonById('math-jhs1-place-value-large-numbers');
  const part = lesson.parts[0];
  assert.equal(part.title, 'Building a billion with multi-base blocks');
  const blocks = part.sections.flatMap(section => section.blocks);
  const builder = blocks.find(block => block.type === 'multi-base-block-builder');
  assert.deepEqual({
    unitValue: builder.unitValue,
    maxBlocks: builder.maxBlocks,
    initialBlocks: builder.initialBlocks
  }, { unitValue: 100000000, maxBlocks: 15, initialBlocks: 0 });
  const valueText = blocks.filter(block => block.type === 'list')
    .flatMap(block => block.items).join(' ');
  assert.match(valueText, /cube represents 100,000/i);
  assert.match(valueText, /rod represents 10 cubes.*1,000,000/i);
  assert.match(valueText, /flat represents 10 rods.*10,000,000/i);
  assert.match(valueText, /large block represents 10 flats.*100,000,000/i);
  const billionExample = blocks.find(block => block.id === 'ten-blocks-worked-example');
  assert.match(billionExample.steps.map(step => step.text).join(' '), /10 large blocks make exactly one billion/i);
  const beyond = blocks.find(block => block.id === 'blocks-for-thirteen-hundred-million');
  assert.equal(beyond.correctOptionId, 'thirteen-blocks');
  assert.equal(beyond.solutionVisual.blockCount, 13);
  assert.equal(13 * 100000000, 1300000000);
});

test('the first lesson is paced for a substantial guided lesson rather than an 18-minute skim', () => {
  const lesson = requireMathContent().getLessonById('math-jhs1-place-value-large-numbers');
  assert.ok(lesson.estimatedMinutes >= 60);
  assert.ok(lesson.parts[0].sections.length >= 6);
  assert.match(lesson.summary, /multi-base block values/i);
});


test('every Mathematics lesson section begins with its own meaningful mathematical diagram', () => {
  const lesson = requireMathContent().getLessonById('math-jhs1-place-value-large-numbers');
  const sections = lesson.parts.flatMap(part => part.sections);
  const diagrams = sections.map(section => section.blocks[0]);
  assert.ok(sections.length >= 8);
  assert.ok(diagrams.every(block => block && block.type === 'diagram'));
  assert.equal(new Set(diagrams.map(block => block.variant)).size, sections.length);
  assert.ok(diagrams.every(block =>
    typeof block.title === 'string' && block.title.length > 5 &&
    typeof block.description === 'string' && block.description.length > 20
  ));
});


test('the greater-than-one-billion lesson section uses the same 1.2-billion example as its explanation', () => {
  const lesson = requireMathContent().getLessonById('math-jhs1-place-value-large-numbers');
  const section = lesson.parts[0].sections.find(item => item.id === 'model-greater-than-one-billion');
  const diagram = section.blocks.find(block => block.type === 'diagram');
  assert.equal(diagram.title, 'One billion plus two hundred million');
  assert.match(diagram.description, /two additional blocks make 200,000,000/);
});
