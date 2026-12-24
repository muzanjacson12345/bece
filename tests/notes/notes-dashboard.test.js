'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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
