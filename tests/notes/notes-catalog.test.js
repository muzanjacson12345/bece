'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const emptyCatalogue = require('./fixtures/catalogue-empty.js');

let catalogueApi = null;
try {
  catalogueApi = require('../../js/notes/notes-catalog.js');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

function requireCatalogueApi() {
  assert.ok(catalogueApi, 'Notes catalogue module must exist before its contract can be used');
  return catalogueApi;
}

test('catalogue validator accepts the deliberately empty versioned catalogue', () => {
  const api = requireCatalogueApi();
  assert.deepEqual(api.validateCatalogue(emptyCatalogue), { valid: true, errors: [] });
});

test('catalogue validator rejects an unsupported schema version', () => {
  const api = requireCatalogueApi();
  const result = api.validateCatalogue({ schemaVersion: 99, catalogueVersion: 'bad', subjects: [] });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(issue => issue.path === 'schemaVersion'));
});

test('catalogue validator rejects duplicate subject identifiers', () => {
  const api = requireCatalogueApi();
  const catalogue = {
    schemaVersion: 1,
    catalogueVersion: 'duplicate-subjects',
    subjects: [
      { id: 'mathematics', title: 'Mathematics', shortTitle: 'Maths', icon: 'calculator', levels: [] },
      { id: 'mathematics', title: 'Mathematics copy', shortTitle: 'Maths', icon: 'calculator', levels: [] }
    ]
  };
  const result = api.validateCatalogue(catalogue);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(issue => issue.path.includes('subjects')));
});

test('catalogue lookup returns null for an unknown subject', () => {
  const api = requireCatalogueApi();
  assert.equal(api.getSubjectById(emptyCatalogue, 'not-a-subject'), null);
});


function subject(overrides = {}) {
  return {
    id: 'mathematics',
    title: 'Mathematics',
    shortTitle: 'Maths',
    icon: 'calculator',
    levels: [],
    ...overrides
  };
}

function level(overrides = {}) {
  return { id: 'jhs-1', title: 'JHS 1', strands: [], ...overrides };
}

function strand(overrides = {}) {
  return { id: 'number', title: 'Number', ...overrides };
}

test('catalogue validator requires the versioned top-level contract', () => {
  const api = requireCatalogueApi();
  for (const invalid of [
    null,
    {},
    { schemaVersion: 1, catalogueVersion: 'missing-subjects' },
    { schemaVersion: 1, catalogueVersion: '', subjects: [] },
    { schemaVersion: 1, catalogueVersion: 'wrong-subject-type', subjects: {} }
  ]) {
    const result = api.validateCatalogue(invalid);
    assert.equal(result.valid, false);
    assert.ok(result.errors.length > 0);
  }
});

test('catalogue validator rejects non-trimmed or blank display titles', () => {
  const api = requireCatalogueApi();
  const result = api.validateCatalogue({
    schemaVersion: 1,
    catalogueVersion: 'bad-title',
    subjects: [subject({ title: ' Mathematics ' })]
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(issue => String(issue.path).includes('title')));
});

test('catalogue validator enforces stable slug identifiers at each hierarchy level', () => {
  const api = requireCatalogueApi();
  const result = api.validateCatalogue({
    schemaVersion: 1,
    catalogueVersion: 'bad-ids',
    subjects: [subject({
      id: 'Mathematics!',
      levels: [level({
        id: 'JHS 1',
        strands: [strand({ id: 'Number & Algebra' })]
      })]
    })]
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(issue => String(issue.path).includes('id')));
});

test('catalogue validator rejects duplicate level identifiers within a subject', () => {
  const api = requireCatalogueApi();
  const result = api.validateCatalogue({
    schemaVersion: 1,
    catalogueVersion: 'duplicate-levels',
    subjects: [subject({
      levels: [level(), level({ title: 'JHS One duplicate' })]
    })]
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(issue => String(issue.path).includes('levels')));
});

test('catalogue validator rejects duplicate strand identifiers within a level', () => {
  const api = requireCatalogueApi();
  const result = api.validateCatalogue({
    schemaVersion: 1,
    catalogueVersion: 'duplicate-strands',
    subjects: [subject({
      levels: [level({
        strands: [strand(), strand({ title: 'Number copy' })]
      })]
    })]
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(issue => String(issue.path).includes('strands')));
});

test('catalogue validator accepts the same level and strand identifiers in separate scopes', () => {
  const api = requireCatalogueApi();
  const result = api.validateCatalogue({
    schemaVersion: 1,
    catalogueVersion: 'scoped-identifiers',
    subjects: [
      subject({ id: 'mathematics', levels: [level({ strands: [strand()] })] }),
      subject({ id: 'integrated-science', title: 'Integrated Science', shortTitle: 'Science', icon: 'flask',
        levels: [level({ strands: [strand()] })] })
    ]
  });
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test('catalogue lookup safely returns null for unknown subjects and levels', () => {
  const api = requireCatalogueApi();
  assert.equal(api.getSubjectById(emptyCatalogue, 'unknown'), null);
  assert.equal(api.getLevelById(subject(), 'unknown'), null);
});

test('catalogue lookup returns the matching subject and level by stable ID', () => {
  const api = requireCatalogueApi();
  const catalogue = {
    schemaVersion: 1,
    catalogueVersion: 'lookup-fixture',
    subjects: [subject({ levels: [level()] })]
  };
  assert.equal(api.getSubjectById(catalogue, 'mathematics').title, 'Mathematics');
  assert.equal(api.getLevelById(catalogue.subjects[0], 'jhs-1').title, 'JHS 1');
});

test('getCatalogue returns only the eight approved subject shells and three JHS levels', () => {
  const api = requireCatalogueApi();
  const catalogue = api.getCatalogue();
  assert.equal(catalogue.schemaVersion, 1);
  assert.equal(typeof catalogue.catalogueVersion, 'string');
  assert.deepEqual(catalogue.subjects.map(item => item.id), [
    'mathematics', 'integrated-science', 'ict', 'french',
    'creative-arts', 'rme', 'social-studies', 'career-technology'
  ]);
  const mathematics = api.getSubjectById(catalogue, 'mathematics');
  const mathsMap = require('../../js/notes/notes-math-curriculum.js').getJhs1();
  assert.deepEqual(mathematics.levels.map(level => level.id), ['jhs-1', 'jhs-2', 'jhs-3']);
  assert.deepEqual(api.getLevelById(mathematics, 'jhs-1').strands, mathsMap.strands);
  assert.deepEqual(api.getLevelById(mathematics, 'jhs-2').strands, []);
  assert.deepEqual(api.getLevelById(mathematics, 'jhs-3').strands, []);
  catalogue.subjects.filter(subject => subject.id !== 'mathematics').forEach(subject => {
    assert.deepEqual(subject.levels.map(level => level.id), ['jhs-1', 'jhs-2', 'jhs-3']);
    subject.levels.forEach(level => assert.deepEqual(level.strands, []));
  });
  assert.deepEqual(api.validateCatalogue(catalogue), { valid: true, errors: [] });
  assert.ok(Object.isFrozen(catalogue));
  assert.ok(Object.isFrozen(catalogue.subjects));
});


test('catalogue validator rejects malformed nested records without throwing', () => {
  const api = requireCatalogueApi();
  const result = api.validateCatalogue({
    schemaVersion: 1,
    catalogueVersion: 'malformed-nested',
    subjects: [subject({ levels: [null, level({ strands: [null] })] })]
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(issue => String(issue.path).includes('levels[0]')));
  assert.ok(result.errors.some(issue => String(issue.path).includes('strands[0]')));
});

test('catalogue validator permits omitted optional subject metadata', () => {
  const api = requireCatalogueApi();
  const result = api.validateCatalogue({
    schemaVersion: 1,
    catalogueVersion: 'optional-metadata',
    subjects: [subject({ shortTitle: undefined, icon: undefined })]
  });
  assert.deepEqual(result, { valid: true, errors: [] });
});


test('getCatalogue exposes only the verified JHS 1 Mathematics curriculum map', () => {
  const api = requireCatalogueApi();
  const maths = require('../../js/notes/notes-math-curriculum.js').getJhs1();
  const catalogue = api.getCatalogue();
  const mathematics = api.getSubjectById(catalogue, 'mathematics');
  assert.ok(mathematics);
  assert.deepEqual(api.getLevelById(mathematics, 'jhs-1').strands, maths.strands);
  assert.deepEqual(api.getLevelById(mathematics, 'jhs-2').strands, []);
  assert.deepEqual(api.getLevelById(mathematics, 'jhs-3').strands, []);
  catalogue.subjects.filter(subject => subject.id !== 'mathematics').forEach(subject => {
    subject.levels.forEach(level => assert.deepEqual(level.strands, []));
  });
  assert.deepEqual(api.validateCatalogue(catalogue), { valid: true, errors: [] });
});


test('Maths curriculum and content validator load in order and are included in the offline shell', () => {
  const index = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
  const serviceWorker = fs.readFileSync(path.join(__dirname, '../../sw.js'), 'utf8');
  const mathScript = index.indexOf('<script src="js/notes/notes-math-curriculum.js"></script>');
  const curriculumViewScript = index.indexOf('<script src="js/notes/notes-curriculum-view.js"></script>');
  const validationScript = index.indexOf('<script src="js/notes/notes-content-validation.js"></script>');
  const activitiesScript = index.indexOf('<script src="js/notes/notes-math-activities.js"></script>');
  const rendererScript = index.indexOf('<script src="js/notes/notes-content-renderer.js"></script>');
  const mathContentScript = index.indexOf('<script src="js/notes/content/mathematics/jhs-1.js"></script>');
  const catalogueScript = index.indexOf('<script src="js/notes/notes-catalog.js"></script>');
  const navigationScript = index.indexOf('<script src="js/notes/notes-navigation.js"></script>');
  const notesStateScript = index.indexOf('<script src="js/notes/notes-state.js"></script>');
  const readerStateScript = index.indexOf('<script src="js/notes/notes-reader-state.js"></script>');
  const readerScript = index.indexOf('<script src="js/notes/notes-reader.js"></script>');
  const coreScript = index.indexOf('<script src="js/notes/notes-core.js"></script>');
  assert.ok(mathScript >= 0, 'the Maths curriculum module must be loaded by the app shell');
  assert.ok(curriculumViewScript > mathScript, 'the Maths curriculum view must load after the curriculum map');
  assert.ok(validationScript > mathScript, 'the content validator must load after its curriculum dependency');
  assert.ok(activitiesScript > validationScript, 'Maths activity adapters must load after the validator');
  assert.ok(rendererScript > activitiesScript, 'the content renderer must load after Maths activity adapters');
  assert.ok(mathContentScript > validationScript, 'the Maths draft content must load after the validator');
  assert.ok(catalogueScript > mathScript, 'the Maths curriculum must load before the catalogue');
  assert.ok(navigationScript > catalogueScript, 'the navigation model must load after the validated catalogue');
  assert.ok(notesStateScript > navigationScript, 'Notes storage must load after the navigation model');
  assert.ok(readerStateScript > notesStateScript, 'reader state must load after Notes storage');
  assert.ok(readerScript > rendererScript && readerScript > readerStateScript, 'reader must load after renderer and state');
  assert.ok(coreScript > readerScript && coreScript > mathContentScript, 'Notes core must load after its content modules');
  assert.match(serviceWorker, /const CACHE = 'bece-v185';/);
  assert.match(serviceWorker, /'\.\/js\/notes\/notes-math-curriculum\.js'/);
  assert.match(serviceWorker, /'\.\/js\/notes\/notes-curriculum-view\.js'/);
  assert.match(serviceWorker, /'\.\/js\/notes\/notes-content-validation\.js'/);
  assert.match(serviceWorker, /'\.\/js\/notes\/notes-content-renderer\.js'/);
  assert.match(serviceWorker, /'\.\/js\/notes\/notes-reader-state\.js'/);
  assert.match(serviceWorker, /'\.\/js\/notes\/notes-reader\.js'/);
  assert.match(serviceWorker, /'\.\/js\/notes\/notes-navigation\.js'/);
  assert.match(serviceWorker, /'\.\/js\/notes\/notes-math-activities\.js'/);
  assert.match(serviceWorker, /'\.\/js\/notes\/content\/mathematics\/jhs-1\.js'/);
  assert.match(serviceWorker, /ks\.filter\(k => k !== CACHE\)/);
});
