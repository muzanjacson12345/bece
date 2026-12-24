'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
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
