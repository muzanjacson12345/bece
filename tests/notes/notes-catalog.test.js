'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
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
