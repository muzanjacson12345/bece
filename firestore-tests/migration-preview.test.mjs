import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyMigrationCandidate } from '../workers/gems-api/src/migration-preview.mjs';

test('a new report explicitly saved as private stays private even if a stale GitHub link exists', () => {
  assert.equal(classifyMigrationCandidate({
    reportId: 'private-report-1',
    issueNumber: 321,
    issueUrl: 'https://github.com/muzanjacson12345/bece/issues/321',
    requestedVisibility: 'private',
    publicReport: false
  }), 'privateSkipped');
});

test('a valid legacy GitHub-linked report is preserved without creating another issue', () => {
  assert.equal(classifyMigrationCandidate({
    reportId: 'legacy-report-1',
    issueNumber: 321,
    issueUrl: 'https://github.com/muzanjacson12345/bece/issues/321',
    requestedVisibility: '',
    publicReport: false
  }), 'legacyLinkedToPreserve');
});

test('an intentionally published report without a GitHub link is counted for sync', () => {
  assert.equal(classifyMigrationCandidate({
    reportId: 'public-report-1',
    requestedVisibility: 'public',
    publicReport: true
  }), 'wouldSync');
});

test('an unlinked private report is skipped', () => {
  assert.equal(classifyMigrationCandidate({
    reportId: 'private-report-2',
    requestedVisibility: 'private',
    publicReport: false
  }), 'privateSkipped');
});

test('a report with no publication evidence is never promoted by preview classification', () => {
  assert.equal(classifyMigrationCandidate({
    reportId: 'unknown-report-1',
    requestedVisibility: '',
    publicReport: false
  }), 'privateSkipped');
});

test('malformed report IDs are counted separately and never treated as sync candidates', () => {
  for (const reportId of ['', '../bad', 'report with spaces', 'x'.repeat(151), null]) {
    assert.equal(classifyMigrationCandidate({
      reportId,
      issueNumber: 999,
      issueUrl: 'https://github.com/muzanjacson12345/bece/issues/999',
      publicReport: true
    }), 'malformed');
  }
});
