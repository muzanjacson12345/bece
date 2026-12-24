'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let curriculumApi = null;
try {
  curriculumApi = require('../../js/notes/notes-math-curriculum.js');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

function requireCurriculumApi() {
  assert.ok(curriculumApi, 'Mathematics curriculum module must exist before its contract can be used');
  return curriculumApi;
}

const expectedStrands = [
  {
    title: 'Number',
    subStrands: [
      'Number and Numeration Systems',
      'Number Operations',
      'Fractions, Decimals and Percentages',
      'Number: Ratios and Proportion'
    ]
  },
  {
    title: 'Algebra',
    subStrands: [
      'Patterns and Relations',
      'Algebraic Expressions',
      'Variables and Equations'
    ]
  },
  {
    title: 'Geometry and Measurement',
    subStrands: [
      'Shape and Space',
      'Measurement',
      'Position and Transformation'
    ]
  },
  {
    title: 'Handling Data',
    subStrands: [
      'Data',
      'Chance or Probability'
    ]
  }
];

test('Basic 7 Mathematics exposes the four official strands and twelve sub-strands in source order', () => {
  const curriculum = requireCurriculumApi().getJhs1();
  assert.equal(curriculum.subjectId, 'mathematics');
  assert.equal(curriculum.levelId, 'jhs-1');
  assert.deepEqual(
    curriculum.strands.map(strand => ({
      title: strand.title,
      subStrands: strand.subStrands.map(subStrand => subStrand.title)
    })),
    expectedStrands
  );
  assert.equal(curriculum.strands.length, 4);
  assert.equal(curriculum.strands.reduce((total, strand) => total + strand.subStrands.length, 0), 12);
});

test('only Place Value and Large Numbers is published in the first Mathematics pilot map', () => {
  const curriculum = requireCurriculumApi().getJhs1();
  const published = [];
  curriculum.strands.forEach(strand => {
    strand.subStrands.forEach(subStrand => {
      (subStrand.topics || []).forEach(topic => {
        if (topic.publicationState === 'published') {
          published.push({
            strand: strand.title,
            subStrand: subStrand.title,
            title: topic.title,
            id: topic.id,
            lessonId: topic.lessonId
          });
        }
      });
    });
  });
  assert.deepEqual(published, [{
    strand: 'Number',
    subStrand: 'Number and Numeration Systems',
    title: 'Place Value and Large Numbers',
    id: 'place-value-and-large-numbers',
    lessonId: 'math-jhs1-place-value-large-numbers'
  }]);
  curriculum.strands.forEach(strand => {
    strand.subStrands.forEach(subStrand => {
      if (strand.title === 'Number' && subStrand.title === 'Number and Numeration Systems') return;
      assert.equal(subStrand.availability, 'in-preparation');
      assert.deepEqual(subStrand.topics, []);
    });
  });
});

test('the first pilot maps explicitly to NaCCA standard B7.1.1.1 and indicator B7.1.1.1.1', () => {
  const curriculum = requireCurriculumApi().getJhs1();
  const target = curriculum.strands[0].subStrands[0].topics[0];
  assert.deepEqual(target.curriculumReferences, {
    contentStandard: 'B7.1.1.1',
    indicators: ['B7.1.1.1.1']
  });
  assert.equal(curriculum.strands[0].subStrands[0].topics[0].title, 'Place Value and Large Numbers');
});

test('Mathematics curriculum provenance identifies the official NaCCA September 2020 source', () => {
  const curriculum = requireCurriculumApi().getJhs1();
  assert.deepEqual(curriculum.sourceReferences[0], {
    issuer: 'National Council for Curriculum and Assessment (NaCCA), Ministry of Education, Ghana',
    document: 'Mathematics Common Core Programme Curriculum for JHS1 (B7)–JHS3 (B9)',
    edition: 'September 2020',
    url: 'https://nacca.gov.gh/wp-content/uploads/2023/06/MATHEMATICS.pdf'
  });
});

test('the published topic, source references and nested curriculum records are immutable', () => {
  const curriculum = requireCurriculumApi().getJhs1();
  assert.ok(Object.isFrozen(curriculum));
  assert.ok(Object.isFrozen(curriculum.strands));
  assert.ok(Object.isFrozen(curriculum.strands[0]));
  assert.ok(Object.isFrozen(curriculum.strands[0].subStrands));
  assert.ok(Object.isFrozen(curriculum.sourceReferences));
  assert.ok(Object.isFrozen(curriculum.sourceReferences[0]));
  assert.ok(Object.isFrozen(curriculum.strands[0].subStrands[0].topics[0]));
});
