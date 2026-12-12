import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEGACY_SCREENSHOT_COPY_ID,
  buildLegacyScreenshotCopyFields,
  countModernAttachmentDocuments,
  legacyScreenshotCopyMatches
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
