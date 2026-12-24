'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const catalogueApi = require('../../js/notes/notes-catalog.js');
const mathCurriculumApi = require('../../js/notes/notes-math-curriculum.js');
const mathContentApi = require('../../js/notes/content/mathematics/jhs-1.js');
const validationApi = require('../../js/notes/notes-content-validation.js');

let navigationApi = null;
try {
  navigationApi = require('../../js/notes/notes-navigation.js');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

function requireNavigation() {
  assert.ok(navigationApi, 'Notes navigation model must exist before its contract can be used');
  return navigationApi;
}

function makeIndex(lessons) {
  const lessonsById = Object.create(null);
  (lessons || []).forEach(lesson => { lessonsById[lesson.id] = lesson; });
  return { lessonsById };
}

function publishedLesson(id = 'published-maths-lesson') {
  return {
    schemaVersion: 1,
    id,
    subjectId: 'mathematics',
    levelId: 'jhs-1',
    title: 'Published Maths Lesson',
    summary: 'A source-backed lesson for testing the published navigation path.',
    contentVersion: '1.0.0',
    status: 'published',
    curriculumReferences: [{
      contentStandard: 'B7.1.1.1',
      indicators: ['B7.1.1.1.1'],
      sourcePage: 3
    }],
    sourceReferences: [{
      issuer: 'NaCCA',
      document: 'Mathematics CCP Curriculum',
      edition: 'September 2020',
      url: 'https://nacca.gov.gh/wp-content/uploads/2023/06/MATHEMATICS.pdf'
    }],
    parts: [{
      id: 'part-one',
      title: 'Part One',
      sections: [{
        id: 'section-one',
        title: 'Section One',
        blocks: [{ id: 'paragraph-one', type: 'paragraph', text: 'This is a verified lesson paragraph.' }]
      }]
    }]
  };
}

function singleTopicCatalogue(lessonId = 'published-maths-lesson', status = 'published', contentVersion = '1.0.0') {
  return {
    schemaVersion: 1,
    catalogueVersion: 'test-catalogue-v1',
    subjects: [{
      id: 'mathematics',
      title: 'Mathematics',
      levels: [{
        id: 'jhs-1',
        title: 'JHS 1',
        strands: [{
          id: 'number',
          title: 'Number',
          subStrands: [{
            id: 'number-and-numeration-systems',
            title: 'Number and Numeration Systems',
            topics: [{
              id: 'place-value',
              title: 'Place Value',
              subtopics: [{
                id: 'large-numbers',
                title: 'Large Numbers',
                lessons: [{
                  id: lessonId,
                  title: 'Published Maths Lesson',
                  status,
                  contentVersion
                }]
              }]
            }]
          }]
        }]
      }]
    }]
  };
}

function build(catalogue, contentIndex, subjectId = 'mathematics', levelId = 'jhs-1', options = {}) {
  return requireNavigation().buildTree(catalogue, contentIndex, subjectId, levelId, {
    validateLesson: validationApi.validateLesson,
    ...options
  });
}

test('builds the source-backed JHS 1 Mathematics tree in curriculum order and validates its draft preview', () => {
  const catalogue = catalogueApi.getCatalogue();
  const curriculum = mathCurriculumApi.getJhs1();
  const lessons = mathContentApi.getLessons();
  const tree = build(catalogue, makeIndex(lessons), 'mathematics', 'jhs-1', { curriculum });

  assert.equal(tree.subjectTitle, 'Mathematics');
  assert.equal(tree.levelTitle, 'JHS 1');
  assert.deepEqual(tree.strands.map(strand => strand.id), ['number', 'algebra', 'geometry-and-measurement', 'handling-data']);
  assert.equal(tree.strands.length, 4);
  assert.equal(tree.strands.reduce((sum, strand) => sum + strand.subStrands.length, 0), 12);
  assert.equal(tree.draftPreviewCount, 1);
  assert.equal(tree.publishedLessonCount, 0);
  assert.equal(tree.strands[0].subStrands[0].draftPreview.lessonId, 'math-jhs1-place-value-large-numbers');
  assert.equal(tree.strands[0].subStrands[0].draftPreview.status, 'draft');
  assert.deepEqual(tree.sourceReferences, curriculum.sourceReferences);
  assert.deepEqual(tree.issues, []);
});

test('empty subjects and levels remain honestly empty instead of receiving fabricated curriculum nodes', () => {
  const catalogue = catalogueApi.getCatalogue();
  const mathJhs2 = build(catalogue, makeIndex([]), 'mathematics', 'jhs-2');
  const scienceJhs1 = build(catalogue, makeIndex([]), 'integrated-science', 'jhs-1');
  assert.deepEqual(mathJhs2.strands, []);
  assert.deepEqual(scienceJhs1.strands, []);
  assert.equal(mathJhs2.publishedLessonCount, 0);
  assert.equal(scienceJhs1.draftPreviewCount, 0);
  assert.equal(mathJhs2.emptyState, 'curriculum-not-mapped');
});

test('unknown subjects and levels return structured errors without throwing', () => {
  const catalogue = catalogueApi.getCatalogue();
  const missingSubject = build(catalogue, makeIndex([]), 'not-a-subject', 'jhs-1');
  const missingLevel = build(catalogue, makeIndex([]), 'mathematics', 'jhs-9');
  assert.equal(missingSubject.valid, false);
  assert.equal(missingLevel.valid, false);
  assert.ok(missingSubject.issues.some(issue => issue.path === 'subjectId'));
  assert.ok(missingLevel.issues.some(issue => issue.path === 'levelId'));
});

test('draft previews are omitted when the referenced lesson is missing, mismatched or invalid', () => {
  const curriculum = {
    subjectId: 'mathematics',
    levelId: 'jhs-1',
    sourceReferences: [],
    strands: [{
      id: 'number',
      title: 'Number',
      subStrands: [{
        id: 'numeration',
        title: 'Number and Numeration Systems',
        topics: [],
        draftPreview: { lessonId: 'missing-lesson', title: 'Missing', status: 'draft' }
      }]
    }]
  };
  const missing = build(singleTopicCatalogue(), makeIndex([]), 'mathematics', 'jhs-1', { curriculum });
  assert.equal(missing.draftPreviewCount, 0);
  assert.ok(missing.issues.some(issue => issue.path.includes('draftPreview')));

  const invalidLesson = { ...publishedLesson('draft-maths-lesson'), status: 'draft', parts: [] };
  const invalidCurriculum = {
    ...curriculum,
    strands: [{
      ...curriculum.strands[0],
      subStrands: [{
        ...curriculum.strands[0].subStrands[0],
        draftPreview: { lessonId: 'draft-maths-lesson', title: 'Draft', status: 'draft' }
      }]
    }]
  };
  const invalid = build(singleTopicCatalogue(), makeIndex([invalidLesson]), 'mathematics', 'jhs-1', { curriculum: invalidCurriculum });
  assert.equal(invalid.draftPreviewCount, 0);
  assert.ok(invalid.issues.some(issue => issue.path.includes('draftPreview')));
});

test('only published lessons with matching versions and successful validation become openable', () => {
  const catalogue = singleTopicCatalogue();
  const lesson = publishedLesson();
  const tree = build(catalogue, makeIndex([lesson]));
  const topic = tree.strands[0].subStrands[0].topics[0];
  const subtopic = topic.subtopics[0];
  assert.equal(tree.publishedLessonCount, 1);
  assert.equal(subtopic.lessons[0].openable, true);
  assert.equal(subtopic.lessons[0].lessonId, lesson.id);

  const invalid = build(singleTopicCatalogue('published-maths-lesson', 'published'), makeIndex([
    { ...lesson, parts: [] }
  ]));
  assert.equal(invalid.publishedLessonCount, 0);
  assert.ok(invalid.issues.some(issue => issue.path.includes('lessons')));
});

test('lesson references with stale versions or draft status are never exposed as published', () => {
  const stale = build(singleTopicCatalogue('published-maths-lesson', 'published', '9.9.9'), makeIndex([
    publishedLesson()
  ]));
  assert.equal(stale.publishedLessonCount, 0);
  const draft = build(singleTopicCatalogue('published-maths-lesson', 'published'), makeIndex([
    { ...publishedLesson(), status: 'draft' }
  ]));
  assert.equal(draft.publishedLessonCount, 0);
});

test('duplicate and reserved hierarchy IDs are rejected without prototype-key lookups', () => {
  const catalogue = {
    schemaVersion: 1,
    catalogueVersion: 'test-v1',
    subjects: [{
      id: 'mathematics',
      title: 'Mathematics',
      levels: [{
        id: 'jhs-1',
        title: 'JHS 1',
        strands: [
          { id: 'number', title: 'Number', subStrands: [] },
          { id: 'number', title: 'Duplicate Number', subStrands: [] },
          { id: 'constructor', title: 'Reserved', subStrands: [] }
        ]
      }]
    }]
  };
  const tree = build(catalogue, makeIndex([]));
  assert.equal(tree.valid, false);
  assert.ok(tree.issues.some(issue => issue.message.toLowerCase().includes('unique')));
  assert.ok(tree.issues.some(issue => issue.message.toLowerCase().includes('reserved')));
});

test('navigation tree is immutable, preserves source ordering and does not mutate its inputs', () => {
  const catalogue = catalogueApi.getCatalogue();
  const curriculum = mathCurriculumApi.getJhs1();
  const contentIndex = makeIndex(mathContentApi.getLessons());
  const before = JSON.stringify({ catalogue, curriculum, contentIndex });
  const tree = build(catalogue, contentIndex, 'mathematics', 'jhs-1', { curriculum });
  assert.ok(Object.isFrozen(tree));
  assert.ok(Object.isFrozen(tree.strands));
  assert.ok(Object.isFrozen(tree.strands[0].subStrands));
  assert.equal(JSON.stringify({ catalogue, curriculum, contentIndex }), before);
});

test('malformed roots and content indexes return structured errors instead of throwing', () => {
  for (const args of [
    [null, null, 'mathematics', 'jhs-1'],
    [catalogueApi.getCatalogue(), null, 'mathematics', 'jhs-1'],
    [catalogueApi.getCatalogue(), { lessonsById: null }, 'mathematics', 'jhs-1']
  ]) {
    assert.doesNotThrow(() => {
      const result = build(...args);
      assert.equal(result.valid, false);
      assert.ok(Array.isArray(result.issues));
    });
  }
});
