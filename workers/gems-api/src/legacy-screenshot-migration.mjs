export const LEGACY_SCREENSHOT_COPY_ID = 'legacy-screenshot-migrated';

function stringField(fields, name) {
  const value = fields && fields[name];
  return value && typeof value.stringValue === 'string' ? value.stringValue : '';
}

function numberField(fields, name) {
  const value = fields && fields[name];
  const raw = value && (value.integerValue !== undefined ? value.integerValue : value.doubleValue);
  const number = Number(raw);
  return Number.isSafeInteger(number) ? number : 0;
}

function validDimension(value) {
  return Number.isSafeInteger(value) && value >= 1 && value <= 2000;
}

/**
 * Builds a minimal new-format attachment from the legacy fixed screenshot.
 * Image bytes and dimensions are retained. Invalid images are never rewritten.
 */
export function buildLegacyScreenshotCopyFields(document, fallbackCreatedAt = new Date().toISOString()) {
  const fields = document && document.fields ? document.fields : {};
  const originalData = stringField(fields, 'originalData');
  const annotatedData = stringField(fields, 'annotatedData');
  const mimeType = stringField(fields, 'mimeType') || 'image/jpeg';
  const width = numberField(fields, 'width');
  const height = numberField(fields, 'height');

  if (mimeType !== 'image/jpeg'
    || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(originalData)
    || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(annotatedData)
    || originalData.length > 320000
    || annotatedData.length > 320000
    || !validDimension(width)
    || !validDimension(height)) {
    return null;
  }

  const createdAt = fields.createdAt && typeof fields.createdAt.timestampValue === 'string'
    ? fields.createdAt.timestampValue : fallbackCreatedAt;
  if (!Number.isFinite(Date.parse(createdAt))) return null;

  return {
    originalData: { stringValue: originalData },
    annotatedData: { stringValue: annotatedData },
    mimeType: { stringValue: 'image/jpeg' },
    redactedOriginal: {
      booleanValue: !!(fields.redactedOriginal && fields.redactedOriginal.booleanValue === true)
    },
    width: { integerValue: String(width) },
    height: { integerValue: String(height) },
    createdAt: { timestampValue: new Date(createdAt).toISOString() }
  };
}

export function countModernAttachmentDocuments(documents) {
  return (Array.isArray(documents) ? documents : [])
    .filter(document => String(document && document.name || '').split('/').pop() !== 'screenshot')
    .length;
}

export function legacyScreenshotCopyMatches(source, copy) {
  const sourceFields = source && source.fields ? source.fields : {};
  const copyFields = copy && copy.fields ? copy.fields : {};
  return !!copy
    && stringField(sourceFields, 'originalData') === stringField(copyFields, 'originalData')
    && stringField(sourceFields, 'annotatedData') === stringField(copyFields, 'annotatedData')
    && (stringField(sourceFields, 'mimeType') || 'image/jpeg') === stringField(copyFields, 'mimeType')
    && numberField(sourceFields, 'width') === numberField(copyFields, 'width')
    && numberField(sourceFields, 'height') === numberField(copyFields, 'height')
    && !!(sourceFields.redactedOriginal && sourceFields.redactedOriginal.booleanValue === true)
      === !!(copyFields.redactedOriginal && copyFields.redactedOriginal.booleanValue === true);
}

function documentId(document) {
  return String(document && document.name || '').split('/').pop();
}

function createdAtMillis(document) {
  const value = document && document.fields && document.fields.createdAt;
  const raw = value && value.timestampValue;
  const parsed = raw ? Date.parse(raw) : 0;
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Creates a guarded, non-destructive rollback plan. The original legacy
 * attachment must still exist and match the migration copy. The caller must
 * commit deletion of the copy and the parent counter update atomically.
 */
export function buildLegacyScreenshotRollbackPlan(report, attachments) {
  const fields = report && report.fields ? report.fields : {};
  const documents = Array.isArray(attachments) ? attachments : [];
  const target = documents.find(document => documentId(document) === LEGACY_SCREENSHOT_COPY_ID);
  if (!target) return { status: 'notMigrated' };

  const legacy = documents.find(document => documentId(document) === 'screenshot');
  if (!legacy || !legacyScreenshotCopyMatches(legacy, target)) {
    return { status: 'conflict' };
  }

  const modernCount = countModernAttachmentDocuments(documents);
  const storedCount = numberField(fields, 'attachmentCount');
  if (storedCount !== modernCount || modernCount < 1 || modernCount > 15
    || !(fields.hasScreenshot && fields.hasScreenshot.booleanValue === true)) {
    return { status: 'conflict' };
  }

  const remaining = documents.filter(document => {
    const id = documentId(document);
    return id !== 'screenshot' && id !== LEGACY_SCREENSHOT_COPY_ID;
  });
  const currentLast = stringField(fields, 'lastAttachmentId');
  const currentLastStillExists = remaining.some(document => documentId(document) === currentLast);
  const newest = remaining.slice().sort((a, b) => createdAtMillis(b) - createdAtMillis(a))[0];
  const nextLastAttachmentId = currentLastStillExists
    ? currentLast
    : (newest ? documentId(newest) : '');

  return {
    status: 'ready',
    attachmentId: LEGACY_SCREENSHOT_COPY_ID,
    nextAttachmentCount: modernCount - 1,
    nextLastAttachmentId
  };
}
