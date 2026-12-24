'use strict';

(function attachNotesMathCurriculum(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.BECE = root.BECE || {};
    root.BECE.NotesMathCurriculum = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function createNotesMathCurriculumApi() {
  const SOURCE = Object.freeze({
    issuer: 'National Council for Curriculum and Assessment (NaCCA), Ministry of Education, Ghana',
    document: 'Mathematics Common Core Programme Curriculum for JHS1 (B7)–JHS3 (B9)',
    edition: 'September 2020',
    url: 'https://nacca.gov.gh/wp-content/uploads/2023/06/MATHEMATICS.pdf'
  });

  function deepFreeze(value) {
    if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
    Object.keys(value).forEach(key => deepFreeze(value[key]));
    return Object.freeze(value);
  }

  function subStrand(id, title, number) {
    return {
      id,
      title,
      sourceOrder: number,
      availability: 'in-preparation',
      sourceAuditStatus: 'not-started',
      verifiedCurriculumReferences: [],
      topics: []
    };
  }

  const BASIC_7 = deepFreeze({
    schemaVersion: 1,
    subjectId: 'mathematics',
    levelId: 'jhs-1',
    sourceReferences: [SOURCE],
    strands: [
      {
        id: 'number',
        title: 'Number',
        sourceOrder: 1,
        subStrands: [
          {
            id: 'number-and-numeration-systems',
            title: 'Number and Numeration Systems',
            sourceOrder: 1,
            availability: 'in-preparation',
            sourceAuditStatus: 'in-progress',
            verifiedCurriculumReferences: [{
              contentStandard: 'B7.1.1.1',
              indicators: ['B7.1.1.1.1'],
              sourcePage: 3
            }],
            draftPreview: {
              title: 'Place Value and Large Numbers',
              lessonId: 'math-jhs1-place-value-large-numbers',
              status: 'draft'
            },
            topics: []
          },
          subStrand('number-operations', 'Number Operations', 2),
          subStrand('fractions-decimals-and-percentages', 'Fractions, Decimals and Percentages', 3),
          subStrand('number-ratios-and-proportion', 'Number: Ratios and Proportion', 4)
        ]
      },
      {
        id: 'algebra',
        title: 'Algebra',
        sourceOrder: 2,
        subStrands: [
          subStrand('patterns-and-relations', 'Patterns and Relations', 1),
          subStrand('algebraic-expressions', 'Algebraic Expressions', 2),
          subStrand('variables-and-equations', 'Variables and Equations', 3)
        ]
      },
      {
        id: 'geometry-and-measurement',
        title: 'Geometry and Measurement',
        sourceOrder: 3,
        subStrands: [
          subStrand('shape-and-space', 'Shape and Space', 1),
          subStrand('measurement', 'Measurement', 2),
          subStrand('position-and-transformation', 'Position and Transformation', 3)
        ]
      },
      {
        id: 'handling-data',
        title: 'Handling Data',
        sourceOrder: 4,
        subStrands: [
          subStrand('data', 'Data', 1),
          subStrand('chance-or-probability', 'Chance or Probability', 2)
        ]
      }
    ]
  });

  function getJhs1() {
    return BASIC_7;
  }

  function getSourceReference() {
    return SOURCE;
  }

  function getPublishedTopics(curriculum = BASIC_7) {
    if (!curriculum || !Array.isArray(curriculum.strands)) return [];
    const published = [];
    curriculum.strands.forEach(strand => {
      (Array.isArray(strand.subStrands) ? strand.subStrands : []).forEach(sub => {
        (Array.isArray(sub.topics) ? sub.topics : []).forEach(topic => {
          if (topic && topic.publicationState === 'published' && topic.lessonId) {
            published.push({
              strandId: strand.id,
              strandTitle: strand.title,
              subStrandId: sub.id,
              subStrandTitle: sub.title,
              ...topic
            });
          }
        });
      });
    });
    return published;
  }

  return Object.freeze({
    getJhs1,
    getSourceReference,
    getPublishedTopics
  });
});
