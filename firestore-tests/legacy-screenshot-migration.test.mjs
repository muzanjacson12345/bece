import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEGACY_SCREENSHOT_COPY_ID,
  buildLegacyScreenshotCopyFields,
  countModernAttachmentDocuments,
  legacyScreenshotCopyMatches,
  buildLegacyScreenshotRollbackPlan
} from '../workers/gems-api/src/legacy-screenshot-migration.mjs';

const image = 'data:image/jpeg;base64,AAAA';
function oldScreenshot(overrides = {}) {
  return {
    fields: {
      originalData: { stringValue: image },
      annotatedData: { stringValue: image },
      mimeType: { stringValue: 'image/jpeg' },
      redactedOriginal: { booleanValue: true },
      width: { integerValue: '320' },
      height: { integerValue: '200' },
      createdAt: { timestampValue: '2026-12-01T10:00:00.000Z' },
      ...overrides
    }
  };
}

test('legacy screenshots receive one stable migration destination', () => {
  assert.equal(LEGACY_SCREENSHOT_COPY_ID, 'legacy-screenshot-migrated');
});

test('migration preserves both image copies and the original dimensions', () => {
  const copy = buildLegacyScreenshotCopyFields(oldScreenshot());
  assert.equal(copy.originalData.stringValue, image);
  assert.equal(copy.annotatedData.stringValue, image);
  assert.equal(copy.width.integerValue, '320');
  assert.equal(copy.height.integerValue, '200');
  assert.equal(copy.redactedOriginal.booleanValue, true);
});

test('migration rejects malformed, oversized or incorrectly typed images', () => {
  assert.equal(buildLegacyScreenshotCopyFields(oldScreenshot({
    originalData: { stringValue: 'not-an-image' }
  })), null);
  assert.equal(buildLegacyScreenshotCopyFields(oldScreenshot({
    annotatedData: { stringValue: 'data:image/jpeg;base64,' + 'A'.repeat(320001) }
  })), null);
  assert.equal(buildLegacyScreenshotCopyFields(oldScreenshot({
    width: { integerValue: '0' }
  })), null);
  assert.equal(buildLegacyScreenshotCopyFields(oldScreenshot({
    height: { integerValue: '2001' }
  })), null);
});

test('missing legacy timestamps receive a valid migration timestamp', () => {
  const copy = buildLegacyScreenshotCopyFields(oldScreenshot({ createdAt: undefined }), '2026-12-12T12:00:00.000Z');
  assert.equal(copy.createdAt.timestampValue, '2026-12-12T12:00:00.000Z');
});

test('attachment counting excludes only the old fixed screenshot document', () => {
  const docs = [
    { name: 'projects/demo/databases/(default)/documents/bugReports/one/attachments/screenshot' },
    { name: 'projects/demo/databases/(default)/documents/bugReports/one/attachments/photo-1' },
    { name: 'projects/demo/databases/(default)/documents/bugReports/one/attachments/legacy-screenshot-migrated' }
  ];
  assert.equal(countModernAttachmentDocuments(docs), 2);
});

test('existing migrated copies are verified against the original screenshot bytes', () => {
  const source = oldScreenshot();
  const copy = { fields: buildLegacyScreenshotCopyFields(source) };
  assert.equal(legacyScreenshotCopyMatches(source, copy), true);
  copy.fields.originalData.stringValue = 'data:image/jpeg;base64,BBBB';
  assert.equal(legacyScreenshotCopyMatches(source, copy), false);
});

test('copy verification rejects changed dimensions or redaction metadata', () => {
  const source = oldScreenshot();
  const changedDimensions = { fields: buildLegacyScreenshotCopyFields(source) };
  changedDimensions.fields.width.integerValue = '640';
  assert.equal(legacyScreenshotCopyMatches(source, changedDimensions), false);

  const changedPrivacy = { fields: buildLegacyScreenshotCopyFields(source) };
  changedPrivacy.fields.redactedOriginal.booleanValue = false;
  assert.equal(legacyScreenshotCopyMatches(source, changedPrivacy), false);
});

test('rollback plan removes only the verified migration copy and preserves newer images', () => {
  const source = oldScreenshot();
  source.name = 'projects/demo/databases/(default)/documents/bugReports/report-1/attachments/screenshot';
  const copy = {
    name: 'projects/demo/databases/(default)/documents/bugReports/report-1/attachments/legacy-screenshot-migrated',
    fields: buildLegacyScreenshotCopyFields(source)
  };
  const newer = {
    name: 'projects/demo/databases/(default)/documents/bugReports/report-1/attachments/newer-shot',
    fields: {
      createdAt: { timestampValue: '2026-12-02T10:00:00.000Z' }
    }
  };
  const plan = buildLegacyScreenshotRollbackPlan({
    fields: {
      attachmentCount: { integerValue: '2' },
      hasScreenshot: { booleanValue: true },
      lastAttachmentId: { stringValue: 'newer-shot' }
    }
  }, [source, copy, newer]);

  assert.equal(plan.status, 'ready');
  assert.equal(plan.attachmentId, 'legacy-screenshot-migrated');
  assert.equal(plan.nextAttachmentCount, 1);
  assert.equal(plan.nextLastAttachmentId, 'newer-shot');
});

test('rollback is refused if the original screenshot is missing or altered', () => {
  const source = oldScreenshot();
  source.name = 'projects/demo/databases/(default)/documents/bugReports/report-2/attachments/screenshot';
  const copy = {
    name: 'projects/demo/databases/(default)/documents/bugReports/report-2/attachments/legacy-screenshot-migrated',
    fields: buildLegacyScreenshotCopyFields(source)
  };
  assert.equal(buildLegacyScreenshotRollbackPlan({
    fields: { attachmentCount: { integerValue: '1' }, hasScreenshot: { booleanValue: true } }
  }, [copy]).status, 'conflict');
  copy.fields.height.integerValue = '640';
  assert.equal(buildLegacyScreenshotRollbackPlan({
    fields: { attachmentCount: { integerValue: '1' }, hasScreenshot: { booleanValue: true } }
  }, [source, copy]).status, 'conflict');
});

test('rollback is refused if the report counter no longer matches its attachments', () => {
  const source = oldScreenshot();
  source.name = 'projects/demo/databases/(default)/documents/bugReports/report-3/attachments/screenshot';
  const copy = {
    name: 'projects/demo/databases/(default)/documents/bugReports/report-3/attachments/legacy-screenshot-migrated',
    fields: buildLegacyScreenshotCopyFields(source)
  };
  assert.equal(buildLegacyScreenshotRollbackPlan({
    fields: { attachmentCount: { integerValue: '4' }, hasScreenshot: { booleanValue: true } }
  }, [source, copy]).status, 'conflict');
});

test('rollback reports when a record was never migrated', () => {
  assert.equal(buildLegacyScreenshotRollbackPlan({ fields: {} }, []).status, 'notMigrated');
});
