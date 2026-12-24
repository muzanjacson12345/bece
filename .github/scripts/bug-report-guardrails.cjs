'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const read = path => fs.readFileSync(path, 'utf8');
const worker = read('workers/gems-api/src/index.js');
const app = read('js/08-app-module.js');
const capture = read('js/11-bug-capture.js');
const rules = read('firestore.rules');
const html = read('index.html');
const styles = read('css/app.css');
const responsiveAudit = read('.github/scripts/responsive-ui-audit.cjs');
const sw = read('sw.js');

function section(source, startMarker, endMarker, label) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, label + ' section markers must exist');
  return source.slice(start, end);
}

// A retry must search for the exact immutable report marker and verify the
// marker in the returned issue body before reusing an existing GitHub issue.
const createIssue = section(
  worker,
  'async function createOrFindGithubBugIssue',
  'async function handleBugSync',
  'GitHub issue creation'
);
assert.match(createIssue, /const marker = 'BECE_REPORT_ID:' \+ reportId/);
assert.match(createIssue, /in:body/);
assert.match(createIssue, /found\.items\.find\(item => String\(item\.body \|\| ''\)\.includes\('<\!-- ' \+ marker \+ ' -->'\)\)/);
assert.match(createIssue, /'- Report reference: ' \+ marker/);
assert.match(createIssue, /repo:muzanjacson12345\/bece is:issue in:body/);
const searchStart = createIssue.indexOf("const query = 'repo:muzanjacson12345/bece is:issue in:body");
const createAfterSearch = createIssue.indexOf('if (!issue) {', searchStart);
assert.ok(searchStart >= 0 && createAfterSearch > searchStart, 'the exact-marker search must happen before issue creation');
assert.ok(
  !createIssue.slice(searchStart, createAfterSearch).includes('catch'),
  'GitHub search failures must fail closed instead of creating a possible duplicate'
);

// Public GitHub issues contain only anonymised tracking metadata, not the
// player's free-text description, Firebase UID, display name, or screenshots.
const publicBody = section(createIssue, 'const body = [', "].join('\\n');", 'public GitHub issue body');
for (const privateField of [
  "bugStringField(report, 'text'",
  "bugStringField(report, 'uid'",
  "bugStringField(report, 'name'",
  'originalData',
  'annotatedData'
]) {
  assert.ok(!publicBody.includes(privateField), 'public issue body must not expose ' + privateField);
}
assert.match(publicBody, /Original BECE status/);
assert.match(publicBody, /Current BECE status/);
assert.match(worker, /async function syncGithubBugStatus/);
assert.match(worker, /action === 'syncStatus'/);
assert.match(worker, /if \(role !== 'owner'\)/);

// The expanded workflow uses one canonical vocabulary across the client,
// Worker and staff-only Firestore updates while keeping historical aliases readable.
const workflowStatuses = [
  'received', 'reviewing', 'confirmed', 'planned', 'in_progress',
  'blocked', 'waiting_for_reporter', 'ready_for_testing',
  'resolved', 'closed', 'duplicate', 'wont_fix', 'reopened'
];
for (const status of workflowStatuses) {
  assert.ok(app.includes("'" + status + "'"), 'client must know workflow status ' + status);
  assert.ok(worker.includes("'" + status + "'"), 'Worker must normalize workflow status ' + status);
  assert.ok(rules.includes("'" + status + "'"), 'Firestore must allow staff workflow status ' + status);
}
const adminBugTab = section(app, 'const tabList = () =>', 'const view =', 'Admin navigation tabs');
assert.match(adminBugTab, /BUG_TERMINAL\.has\(bugStatusKey\(b\.status \|\| 'open'\)\)/);
assert.doesNotMatch(adminBugTab, /\['received', 'reviewing', 'accepted', 'in_progress', 'testing', 'reopened'\]/);
assert.match(app, /async function bugChooseStatus\(b\)/);
assert.match(app, /status === 'duplicate'[\s\S]*duplicateOf/);
assert.match(app, /status === 'wont_fix'[\s\S]*statusReason/);
assert.match(worker, /accepted: 'confirmed'/);
assert.match(worker, /testing: 'ready_for_testing'/);
assert.match(worker, /wontfix: 'wont_fix'/);
assert.match(worker, /return \['resolved', 'closed', 'duplicate', 'wont_fix'\]\.includes\(status\) \? 'closed' : 'open'/);
assert.match(rules, /request\.resource\.data\.status != 'duplicate'/);
assert.match(rules, /request\.resource\.data\.status != 'wont_fix'/);
assert.match(app, /status === 'reopened'\) return App\.toast/);
assert.match(app, /if \(S\.isAdmin \|\| S\.isOwner\) \{\s*acts\.push\(btn\('Review reopen'/);
assert.match(app, /Your request to reopen the report was approved/);
assert.match(rules, /getAfter\(\/databases\/\$\(database\)\/documents\/bugReports\/\$\(id\)\/reopenRequests\/\$\(resource\.data\.uid\)\)/);
assert.match(rules, /get\(parentReportPath\(\)\)\.data\.get\('status', ''\) in \[/);
assert.match(rules, /get\('reviewedAt', request\.time\) == request\.time/);
assert.match(app, /const reportSnapshot = await transaction\.get\(reportRef\)/);
assert.match(app, /REPORT_NOT_REOPENABLE/);
assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/bugReports\/\$\(request\.resource\.data\.duplicateOf\)\)/);

// Owner/Admin actions are validated with live Firestore sessions, and the
// legacy migration iterates Firestore pages rather than the latest-200 UI feed.
assert.match(worker, /ownerSessions\//);
assert.match(worker, /adminSessions\//);
assert.match(worker, /config\/owner/);
assert.match(worker, /config\/admin/);
assert.match(worker, /nextPageToken/);

assert.match(worker, /if \(payload\.dryRun === true\)/);
assert.match(worker, /wouldSync: 0/);
assert.match(worker, /legacyLinkedToPreserve: 0/);
assert.match(worker, /privateSkipped: 0/);
assert.match(worker, /malformed: 0/);
assert.match(worker, /dryRun: true/);
const migrationHandlerStart = worker.indexOf('async function handleBugSync');
const migrationPreviewStart = worker.indexOf('if (payload.dryRun === true)', migrationHandlerStart);
const migrationPreviewEnd = worker.indexOf('const totals = { scanned: 0, synced: 0, skipped: 0, failed: 0 };', migrationPreviewStart);
assert.ok(migrationPreviewStart >= 0 && migrationPreviewEnd > migrationPreviewStart, 'migration preview must return before the write-enabled migration loop');
const migrationPreview = worker.slice(migrationPreviewStart, migrationPreviewEnd);
assert.doesNotMatch(migrationPreview, /saveBugPublicationState|createOrFindGithubBugIssue|ensurePublicBugReport|firestoreRequest\([^)]*PATCH/);


assert.match(worker, /action === 'migrateLegacyScreenshots'/);
assert.match(worker, /role !== 'owner'.*Only the Owner can migrate legacy screenshots/);
assert.match(worker, /payload\.backupConfirmed === true/);
assert.match(worker, /LEGACY_SCREENSHOT_COPY_ID/);
assert.match(worker, /legacyScreenshotCopyMatches/);
assert.doesNotMatch(worker.slice(worker.indexOf('async function migrateLegacyScreenshotRecord'), worker.indexOf('async function handleLegacyScreenshotMigration')), /method: 'DELETE'/);
assert.match(app, /async function downloadFullBugBackup/);
assert.match(app, /BECE_HUB_BUG_REPORT_BACKUP/);
assert.match(app, /Download full report backup/);
assert.ok(app.includes("collection('internalNotes')"));
assert.ok(app.includes("collection('attachments')"));
assert.ok(app.includes('orderBy(firebase.firestore.FieldPath.documentId())'));
assert.ok(app.includes("if (!S.isOwner || !S.db) throw new Error('OWNER_REQUIRED')"));

assert.match(app, /Preview & migrate old screenshots/);
assert.match(app, /Type BACKUP VERIFIED after checking your backup/);
assert.match(app, /original old screenshot documents will NOT be deleted/);

assert.match(worker, /GITHUB_SYNC_NOT_CONFIGURED/);
assert.match(worker, /env\.GITHUB_TOKEN/);

// Public reports are a separate, Worker-written projection. The public
// collection deliberately excludes reporter identity, device metadata,
// assignments, private notes and screenshot payloads.
const publicProjection = section(
  worker,
  'async function savePublicBugProjection',
  '// Existing links were already public',
  'public report projection'
);
assert.match(publicProjection, /documents\/publicBugReports\//);
for (const privateField of [
  "bugStringField(report, 'uid'",
  "bugStringField(report, 'name'",
  "bugStringField(report, 'device'",
  'assignedToUid',
  'originalData',
  'annotatedData'
]) {
  assert.ok(!publicProjection.includes(privateField), 'public projection must not contain ' + privateField);
}
assert.match(worker, /await savePublicBugProjection\(reportId, publishedReport, accessToken\)/);
assert.match(publicProjection, /visibilityLocked: \{ booleanValue: true \}/);
const reporterDiscussion = section(app, 'async function openDiscussion(report)', 'async function openActivity(report)', 'reporter discussion');

assert.match(app, /const bugCategoryLabel = category =>/);
assert.doesNotMatch(reporterDiscussion, /\bbugCat\s*\(/, 'reporter discussion must not depend on the Admin-only bugCat helper');
assert.match(reporterDiscussion, /bugCategoryLabel\(report\.cat\)/);

assert.match(reporterDiscussion, /const publicDiscussion = arguments\[2\] === true \|\| \(report\.visibility === 'public' && report\.visibilityLocked === true\)/);
assert.match(reporterDiscussion, /returnToPublicFeed/);
const publicFeed = section(app, 'function openPublic()', "document.addEventListener('click', e =>", 'public feed handoff');
assert.match(publicFeed, /openDiscussion\(publicReport, false, true, \{[\s\S]*returnToPublicFeed: true,[\s\S]*reuseOverlay: ov[\s\S]*\}\)/);
assert.match(publicFeed, /discussionOpening/);
assert.match(publicFeed, /opening = openDiscussion\(publicReport, false, true, \{[\s\S]*reuseOverlay: ov[\s\S]*\}\)/);
assert.match(publicFeed, /document\.removeEventListener\('keydown', onKey\)/);
const publicDiscussionHandoff = section(publicFeed, 'const openPublicDiscussion = () => {', 'item.tabIndex =', 'public discussion handoff');
assert.doesNotMatch(publicDiscussionHandoff, /close\(false/);
assert.match(reporterDiscussion, /overlay\.replaceChildren\(card\)/);
assert.match(publicFeed, /publicFeedState\.scrollTop/);
assert.match(reporterDiscussion, /App\.dismissOverlay\(overlay, \(\) => \{/);
assert.match(reporterDiscussion, /const staffMode = arguments\[1\] === true/);
assert.match(reporterDiscussion, /S\.db\.collection\('publicBugReports'\)/);
assert.match(reporterDiscussion, /S\.db\.collection\('bugReports'\)/);
assert.match(reporterDiscussion, /if \(publicDiscussion\) \{[\s\S]*commentData\.uid = S\.uid[\s\S]*commentData\.name = profileName/);
assert.match(reporterDiscussion, /else \{[\s\S]*commentData\.uid = S\.uid/);
assert.match(reporterDiscussion, /commentsRef\.orderBy\('at', 'desc'\)\.limit\(100\)\.onSnapshot/);
assert.match(reporterDiscussion, /bug-chat-composer/);

assert.match(reporterDiscussion, /buildBugCommentTree\(comments, timeValue\)/);

assert.match(app, /parentId: String\(comment\.parentId \|\| comment\.replyTo \|\| ''\)/);
assert.match(app, /const seen = new Set\(\[comment\.id\]\)/);
assert.match(reporterDiscussion, /const parentComment = comment\.parentId \? commentById\.get\(comment\.parentId\) : null/);
assert.match(reporterDiscussion, /pendingScrollCommentId = replyTargetId \|\| commentRef\.id/);
assert.match(reporterDiscussion, /target\.scrollIntoView\(\{ block: 'nearest', behavior: 'smooth' \}\)/);
assert.match(reporterDiscussion, /while \(ancestor && safetyDepth\+\+ < 64\)/);
assert.match(styles, /Threaded community comments: clearer YouTube-style reply branches/);

assert.match(reporterDiscussion, /renderComment\(child, depth \+ 1\)/);
assert.match(reporterDiscussion, /item\.dataset\.depth = String\(Math\.min\(depth, 3\)\)/);
assert.match(reporterDiscussion, /const loadOlderComments = async/);
assert.match(app, /App\.dismissOverlay\(m, \(\) => \{ if \(returnFocus && returnFocus\.isConnected/);

assert.match(reporterDiscussion, /View ' \+ childReplies\.length \+ ' replies/);
assert.match(reporterDiscussion, /startAfter\(olderCursor\)\.limit\(100\)/);
assert.match(reporterDiscussion, /hydrateMissingParents/);
assert.match(reporterDiscussion, /openCommenterProfile\(comment\.uid, author\)/);
assert.match(reporterDiscussion, /comment && comment\.name/);
assert.ok(reporterDiscussion.indexOf('const olderButton =') < reporterDiscussion.indexOf('list.append(olderButton, message, empty)'), 'older comment control must be declared before the list is mounted');
assert.match(styles, /\.bug-chat-replies/);
assert.match(styles, /\.bug-chat-author-link/);
assert.match(styles, /body:has\(\.bug-thread-ov\) \.friend-modal/);

// Exercise the actual production tree builder with a reply-to-reply fixture.
// Replies must remain beneath their direct parent, and each level is ordered by time.
const commentTreeSource = section(app, 'function buildBugCommentTree(', 'const bugCategoryLabel = category =>', 'nested comment tree builder').trim();
const buildTree = vm.runInNewContext('(' + commentTreeSource + ')');
const testTree = buildTree([
  { id: 'root', parentId: '', at: 100 },
  { id: 'reply-later', parentId: 'root', at: 300 },
  { id: 'reply-first', parentId: 'root', at: 200 },
  { id: 'reply-to-reply', parentId: 'reply-later', at: 400 },
  { id: 'another-root', parentId: '', at: 500 }
], value => Number(value || 0));
const treeSnapshot = JSON.parse(JSON.stringify({
  roots: testTree.roots.map(node => node.id),
  firstRootChildren: testTree.byId.get('root').children.map(node => node.id),
  nestedChildren: testTree.byId.get('reply-later').children.map(node => node.id)
}));
assert.deepEqual(treeSnapshot, {
  roots: ['root', 'another-root'],
  firstRootChildren: ['reply-first', 'reply-later'],
  nestedChildren: ['reply-to-reply']
});

const staffDiscussion = section(app, 'async function bugDiscussion(b)', 'async function bugInternalNote(b)', 'staff discussion');
assert.match(staffDiscussion, /return openDiscussion\(b, true\)/);
assert.doesNotMatch(app, /Bug Team assignments/);
assert.match(styles, /bug-chat-composer/);
assert.match(styles, /grid-template-rows:minmax\(140px,1fr\) auto/);
assert.match(styles, /\.toasts\s*\{[^}]*z-index:\s*10200/);
assert.match(styles, /\.bug-thread-ov \{ z-index:10120/);
assert.match(styles, /\.bug-public-ov \{ z-index:10090/);
assert.match(styles, /\.bug-studio-viewport \{ height:100%; min-height:0; max-height:none;/);
assert.match(responsiveAudit, /const coverGeometry = await page\.evaluate/);
assert.match(responsiveAudit, /darkCoverBakedIn/);
const publicRules = section(rules, 'match /publicBugReports/{id}', 'match /bugReports/{id}', 'public report rules');
assert.match(publicRules, /allow read: if signedIn\(\)/);
assert.match(publicRules, /allow create, update, delete: if false/);
assert.match(publicRules, /keys\(\)\.hasOnly\(\['text', 'parentId', 'at', 'uid', 'name'\]\)/);
assert.match(publicRules, /function publicCommentIdentityIsValid\(\)/);
assert.match(publicRules, /keys\(\)\.hasAll\(\['uid', 'name'\]\)/);
assert.match(publicRules, /request\.resource\.data\.get\('uid', ''\) == request\.auth\.uid/);
assert.match(publicRules, /players\/\$\(request\.auth\.uid\)/);
assert.match(publicRules, /get\('displayName', ''\)/);
assert.match(publicRules, /allow delete: if signedIn\(\)[\s\S]*isStaff\(\)[\s\S]*resource\.data\.get\('uid', ''\) == request\.auth\.uid/);
assert.match(publicRules, /exists\(publicProjectionPath\(\)\)[\s\S]*visibility', 'private'\) == 'public'/);
const privateReportRules = section(rules, 'match /bugReports/{id}', 'match /players/{id}', 'private bug report rules');
const privateReadRule = section(privateReportRules, 'allow read: if signedIn()', 'allow create:', 'private report read rule');
assert.doesNotMatch(privateReadRule, /visibility/);
assert.match(app, /S\.db\.collection\('publicBugReports'\)\s*\.where\('visibility', '==', 'public'\)/);
const publicThread = section(app, 'async function openDiscussion(report)', 'async function openActivity(report)', 'public discussion');
assert.match(publicThread, /collection\('publicBugReports'\)/);
assert.doesNotMatch(publicThread, /showPublicIdentity|identityControl/);
assert.match(publicThread, /if \(publicDiscussion\)[\s\S]*commentData\.uid = S\.uid[\s\S]*commentData\.name = profileName/);
assert.match(publicThread, /S\.isAdmin \|\| S\.isOwner/);
assert.match(publicThread, /commentsRef\.doc\(comment\.id\)\.delete\(\)/);
assert.match(publicThread, /reply\.textContent = 'Reply'/);
assert.doesNotMatch(publicThread, /reply\.append\(bugUiMakeIcon\('reply'\)\)/);
assert.match(publicThread, /remove\.append\(bugUiMakeIcon\('trash'\)\)/);
assert.match(publicThread, /send\.append\(bugUiMakeIcon\('send'\)\)/);
assert.match(publicThread, /const commentRef = pendingComment\.ref/);
assert.match(publicThread, /await commentRef\.set\(pendingComment\.data\)/);
assert.match(publicThread, /commentRef\.get\(\{ source: 'server' \}\)/);
assert.match(publicThread, /liveCommentDocs\.get\(commentRef\.id\)/);
assert.match(publicThread, /connection interrupted confirmation/);
assert.match(publicThread, /pendingComment = null/);
assert.match(publicThread, /messageSaved = true/);
assert.match(publicThread, /Message was sent, but its follow-up notification could not be delivered/);
assert.doesNotMatch(publicThread, /send\.textContent = 'Sending/);
assert.match(app, /collection\('publicBugReports'\)\.doc\(b\.id\)\.collection\('comments'\)/);
const publicStaffReply = section(app, 'async function bugReply(b)', 'async function bugDiscussion(b)', 'staff public reply');
assert.match(publicStaffReply, /uid: S\.uid/);
assert.match(publicStaffReply, /name: staffName/);

// Capture metadata follows the page actually captured. All privacy effects
// (opaque cover, blur and pixelation) are locked into the safe original copy
// before private storage; the marked-up copy also includes those effects.
assert.match(capture, /sourceMeta\.screen/);
assert.match(capture, /sourceMeta\.route/);
assert.ok(capture.includes("const isPrivacyLayer = stroke => ['cover', 'blur', 'pixelate'].includes(stroke.tool)"));
assert.ok(capture.includes('const privacyStrokes = strokes.filter(stroke => isPrivacyLayer(stroke))'));
assert.ok(capture.includes('privacyStrokes.forEach(stroke => drawStroke(originalContext, { ...stroke, visible: true }, privacyBase))'));
assert.match(capture, /originalData: original\.data/);
assert.match(capture, /annotatedData: annotated\.data/);
assert.match(app, /screen: String\(\(screenshots\[0\] && screenshots\[0\]\.screen\) \|\| App\.screen/);

const disabledLiveCapture = section(capture, 'function start()', 'function openStudio()', 'disabled live capture');
assert.match(disabledLiveCapture, /function start\(\)\s*\{\s*return false;\s*\}/);
assert.doesNotMatch(disabledLiveCapture, /bug-capture-bubble|html2canvas/);
assert.match(capture, /Capture this app screen · Coming soon/);
assert.match(capture, /captureButton\.disabled = true/);
assert.match(capture, /const uploadButton = el\('button', 'btn btn-ghost', 'Upload an image'\)/);
assert.match(capture, /uploadButton\.addEventListener\('click', \(\) => fileInput\.click\(\)/);
assert.match(capture, /function editFile\(file, onDone, onCancel\)/);
assert.match(app, /Show on App · Coming soon/);
assert.match(app, /showAppBtn\.disabled = true/);
assert.doesNotMatch(app, /showAppBtn\.onclick/);
assert.match(app, /const attachBtn = elx\('button', 'btn btn-ghost btn-sm', 'Upload screenshot'\)/);
assert.match(app, /const cameraBtn = elx\('button', 'btn btn-ghost btn-sm', 'Take photo'\)/);
const reportSubmission = section(app, 'f.onsubmit = async e => {', 'ov.append(f)', 'bug report submission');
assert.match(reportSubmission, /attachmentCount: 0/);
assert.match(reportSubmission, /hasScreenshot: false/);
assert.match(reportSubmission, /for \(const shot of screenshots\)/);
assert.doesNotMatch(reportSubmission, /if \(!screenshots\.length\)/);
// New report creation must not read a fresh, non-existent document first.
// The first attempt writes directly; retries verify a possibly committed write.
assert.match(reportSubmission, /reportSaveAttempted = true/);
assert.match(reportSubmission, /await savedReportRef\.set\(savedReportData\)/);
assert.match(reportSubmission, /await savedReportRef\.get\(\)/);
assert.match(reportSubmission, /lookupError\.code !== 'permission-denied'/);
assert.doesNotMatch(reportSubmission, /runTransaction/);
const imageNavigation = section(capture, 'function createImageNavigator', 'function openEditor', 'image navigation');
assert.match(imageNavigation, /viewport\.style\.touchAction = 'none'/);
assert.match(imageNavigation, /viewport\.addEventListener\('pointerdown', pointerDown\)/);
assert.match(imageNavigation, /viewport\.addEventListener\('pointermove', pointerMove\)/);
assert.match(imageNavigation, /function beginGesture\(\)/);
assert.match(imageNavigation, /function updateGesture\(\)/);
assert.match(imageNavigation, /Math\.hypot\(dx, dy\)/);
assert.match(imageNavigation, /addEventListener\('wheel'/);
assert.match(imageNavigation, /state\.zoom = clamp\(nextZoom, 0\.25, 4\)/);
assert.ok(capture.includes("['move', 'Move', 'Select, move, resize and rotate annotations']"), 'Screenshot Studio exposes the Move tool and its transform instructions');
assert.ok(capture.includes('bug-studio-rotate-group') && capture.includes('bug-studio-flip-group') && capture.includes('bug-studio-transform-reset'), 'Screenshot Studio groups rotate, flip and reset controls');
assert.ok(capture.includes("['move', 'move', 'Move'") && capture.includes("['resize', 'resize', 'Resize'")
  && capture.includes("['rotate', 'rotateRight', 'Rotate'"), 'Screenshot Studio provides distinct layer movement, resize and rotation modes');
assert.match(styles, /\.bug-studio-transform-mode-button\[aria-pressed="true"\]/);
assert.match(capture, /function viewAttachment\(input\)/);
assert.match(capture, /Array\.isArray\(input\)/);
assert.match(capture, /previous\.addEventListener\('click'/);
assert.match(capture, /next\.addEventListener\('click'/);
assert.match(capture, /bug-image-viewer-viewport/);
assert.match(capture, /navigator\.setImage\((?:selected\.naturalWidth, selected\.naturalHeight|navigationWidth, navigationHeight)\)/);
const screenshotViewer = section(capture, 'function viewAttachment(input)', 'window.BeceBugCapture', 'screenshot comparison viewer');
assert.match(screenshotViewer, /const compareButton = el\('button', 'bug-tool-button', 'Compare slider'\)/);
assert.match(screenshotViewer, /const sideBySideButton = el\('button', 'bug-tool-button', 'Side by side'\)/);
assert.match(screenshotViewer, /const compareSlider = document\.createElement\('input'\)/);
assert.match(screenshotViewer, /const sideBySideWrap = el\('div', 'bug-image-viewer-side-by-side'\)/);
assert.match(screenshotViewer, /sideBySideButton\.addEventListener\('click'/);
assert.match(screenshotViewer, /sideBySideWrap\.hidden = !sideBySide/);
assert.match(screenshotViewer, /navigationWidth = width \* 2 \+ gap/);
assert.match(screenshotViewer, /compareOriginal\.style\.clipPath = 'inset\(0 '/);
assert.match(screenshotViewer, /compareDivider\.style\.left = value \+ '%'/);
assert.match(screenshotViewer, /compareButton\.addEventListener\('click'/);
assert.match(screenshotViewer, /compareSlider\.addEventListener\('input', updateCompare\)/);
assert.match(screenshotViewer, /compareWrap\.hidden = !comparing/);
assert.match(screenshotViewer, /compareControls\.hidden = !comparing/);
assert.match(styles, /\.bug-image-viewer-compare-original/);
assert.match(styles, /\.bug-image-viewer-compare-divider::after/);
assert.match(styles, /\.bug-viewer-compare-slider/);
assert.match(styles, /\.bug-image-viewer-side-by-side/);
assert.match(styles, /\.bug-image-viewer-side-pane figcaption/);
assert.match(responsiveAudit, /draggable before-and-after comparison/);
assert.match(responsiveAudit, /Before-and-after divider did not update both screenshot layers/);
assert.match(responsiveAudit, /Side-by-side viewer did not show both screenshot versions/);

// Image transformations must affect the preview and both privacy-safe and annotated exports.
assert.match(capture, /const artboard = el\('div', 'bug-studio-artboard'\)/);
assert.match(capture, /const imageEdits = \{ rotation: 0, flipX: false, flipY: false, brightness: 100, contrast: 100, saturation: 100 \}/);
assert.match(capture, /const updateArtboardTransform = \(\) =>/);
assert.match(capture, /controls\.mapPoint\(event, point\)/);
assert.match(capture, /const imageFilter = \(\) =>/);
assert.match(capture, /const applyImageOrientation = sourceCanvas =>/);
assert.match(capture, /const applyExportResize = sourceCanvas =>/);
assert.match(capture, /const prepareExportCanvas = sourceCanvas =>/);
assert.match(capture, /out\.filter = imageFilter\(\)/);
assert.match(capture, /originalContext\.filter = imageFilter\(\)/);
assert.match(capture, /const imageControls = el\('section', 'bug-studio-adjustments'\)/);
assert.match(capture, /const rotateRight = setStudioButtonFace\(el\('button', 'bug-tool-button'\), 'rotateRight', 'Rotate \+90°'\)/);
assert.match(capture, /const setStudioButtonFace = \(button, iconName, label\) =>/);
assert.match(capture, /const animateStudioButton = \(button, motionName\) =>/);
assert.match(capture, /close\.setAttribute\('aria-label', 'Close screenshot editor'\)/);
assert.match(capture, /editLayerButton\.setAttribute\('aria-label', 'Edit selected layer properties'\)/);
assert.match(capture, /rotateLeft: \[/);
assert.match(capture, /rotateRight: \[/);
assert.match(capture, /flipHorizontal: \[/);
assert.match(capture, /flipVertical: \[/);
assert.ok(capture.includes("const markLayer = document.createElement('canvas')"));
assert.ok(capture.includes('out.drawImage(markLayer, 0, 0)'));
assert.match(styles, /@keyframes bug-studio-history-undo/);
assert.match(styles, /@keyframes bug-studio-history-redo/);
assert.match(styles, /@keyframes bug-studio-rotate-left/);
assert.match(styles, /@keyframes bug-studio-rotate-right/);
assert.match(styles, /@media \(prefers-reduced-motion:reduce\)/);
assert.match(capture, /const resizeWidth = document\.createElement\('input'\)/);
assert.match(styles, /\.bug-studio-adjustments/);
assert.match(styles, /\.bug-studio-artboard/);
assert.match(responsiveAudit, /image rotate, flip, adjustments and resize/);
assert.match(responsiveAudit, /const redactionPixel = await page\.evaluate/);
assert.match(responsiveAudit, /rotatedX = dx \* cosine - dy \* sine/);
assert.match(responsiveAudit, /Privacy cover was not baked into the unmarked original/);

// Private attachment access, upload restrictions, and cleanup are enforced
// both in Firestore rules and in the Owner deletion actions.
assert.match(rules, /match \/attachments\/\{attachmentId\}/);
const attachmentRules = section(rules, 'match /attachments/{attachmentId}', 'match /comments/{commentId}', 'report attachment rules');
const attachmentRead = section(attachmentRules, 'allow read: if signedIn()', '// Compatibility path for older clients that still create attachments/screenshot.', 'report attachment read access');
assert.ok(attachmentRead.includes("get(parentReportPath()).data.get('uid', '') == request.auth.uid"));
assert.ok(attachmentRead.includes("get(parentReportPath()).data.get('assignedToUid', '') == request.auth.uid"));
assert.ok(attachmentRead.includes('isStaff()'));
assert.match(rules, /request\.resource\.data\.originalData\.size\(\) <= 320000/);
assert.match(rules, /request\.resource\.data\.annotatedData\.size\(\) <= 320000/);
assert.match(rules, /request\.resource\.data\.redactedOriginal is bool/);
assert.match(app, /attachments\.docs\.forEach\(doc => batch\.delete\(doc\.ref\)\)/);
assert.match(app, /attachments\.docs\.forEach\(doc => deletes\.push\(batch => batch\.delete\(doc\.ref\)\)\)/);
assert.match(app, /async function saveScreenshotAttachment\(reportRef, screenshot\)/);
assert.match(app, /if \(count >= 15\)/);
assert.match(app, /attachmentSnapshot\.exists/);
assert.match(rules, /request\.resource\.data\.attachmentCount <= 15/);
assert.match(rules, /getAfter\(parentReportPath\(\)\)/);
assert.match(worker, /async function getBugScreenshotDocument\(reportId, accessToken, requiredNonce = ''\)/);

// Startup performance: the normal Home load reads only the signed-in player's
// profile. The full player collection listener is started only on social screens
// and is detached (with its in-memory cache cleared) when returning to study.
const appInit = section(app, 'async function init() {', '\n}\ninit();', 'app startup');
assert.match(appInit, /S\.db\.doc\('players\/' \+ S\.uid\)\.onSnapshot/);
assert.doesNotMatch(appInit, /S\.db\.collection\('players'\)\.onSnapshot/);
assert.match(app, /function startPlayersListener\(\)/);
assert.match(app, /S\.db\.collection\('players'\)\.onSnapshot/);
assert.match(app, /if \(SOCIAL_SCREENS\.has\(s\)\)/);
assert.match(app, /function stopPlayersListener\(\)/);
assert.match(app, /S\.playersUnsub\(\)/);
assert.match(app, /S\.players = \[\]/);
assert.match(app, /!S\.playersReady \|\| S\.playersError/);
assert.match(app, /publicTimer: null/);
assert.match(app, /D\.publicTimer = setInterval\(calc, 15000\)/);
assert.match(app, /if \(D\.os\) \{ D\.os\(\); D\.os = null; \}/);
assert.match(app, /clearInterval\(D\.publicTimer\); D\.publicTimer = null/);
assert.match(app, /if \(s === 'duels'\) Duel\.start\(\);\s*else Duel\.stop\(\);/);

// Bug updates are stored as a private per-user inbox, not a single
// overwrite-only notices/{uid} document. Only the recipient can read/mark read.
assert.match(app, /async function addBugNotification\(targetUid, report, type, text, status\)/);
assert.match(app, /async function openUpdates\(\)/);
assert.match(app, /collection\('bugNotifications'\)\.doc\(S\.uid\)\.collection\('items'\)/);
assert.match(app, /updatesButton\.onclick = \(\) => Bugs\.openUpdates\(\)/);
assert.match(app, /async function openUpdates\(\)[\s\S]*orderBy\('at', 'desc'\)\.limit\(50\)/);
const bulkWorkflow = section(app, 'function bugsTab() {', 'const csvCell', 'bulk report actions');
assert.match(bulkWorkflow, /const selectedIds = new Set\(\)/);
assert.match(bulkWorkflow, /selectedIds\.size >= 30/);
assert.match(bulkWorkflow, /async \(\) => \{[\s\S]*transaction\.set\(activityRef/);
assert.match(bulkWorkflow, /BUG_TERMINAL\.has\(previous\) && !BUG_TERMINAL\.has\(targetStatus\)/);
assert.match(bulkWorkflow, /Bugs\.addNotification\([\s\S]*'status_changed'/);
assert.match(bulkWorkflow, /Bugs\.syncStatus\(report\.id\)/);
assert.match(bulkWorkflow, /bulkBar/);
const statusNotification = section(app, 'async function bugSet(b, status, extra = {})', 'async function bugChooseStatus(b)', 'status notification');
assert.match(statusNotification, /Bugs\.addNotification\(b\.uid, b, 'status_changed'/);
assert.doesNotMatch(statusNotification, /notices\//);
const assignmentNotification = section(app, 'async function bugAssign(b)', 'async function bugReviewReopen(b)', 'assignment notification');
assert.match(assignmentNotification, /Bugs\.addNotification\(target, b, 'assigned'/);
assert.doesNotMatch(assignmentNotification, /notices\//);
const reopenNotification = section(app, 'async function bugReviewReopen(b)', 'async function bugDelete(b)', 'reopen notification');
assert.match(reopenNotification, /Bugs\.addNotification\([\s\S]*'reopen_approved' : 'reopen_declined'/);
const duplicateChooser = section(app, 'async function bugChooseStatus(b)', 'async function bugReply(b)', 'duplicate suggestions');
assert.match(duplicateChooser, /Possible matches based on title, description and category/);
assert.match(duplicateChooser, /shared\.length >= 2/);
assert.match(duplicateChooser, /Original report ID/);
assert.doesNotMatch(reopenNotification, /notices\//);
const publicReplyNotification = section(app, 'async function bugReply(b)', 'async function bugDiscussion(b)', 'public staff reply notification');
assert.match(publicReplyNotification, /Bugs\.addNotification\(b\.uid, b, 'staff_reply'/);
const privateReplyNotification = section(app, 'async function openDiscussion(report)', 'async function bugInternalNote(b)', 'shared reporter and staff discussion notification');
assert.match(privateReplyNotification, /if \(staffMode && report\.uid && report\.uid !== S\.uid\)/);
assert.match(privateReplyNotification, /addBugNotification\([\s\S]*'staff_reply'/);
const notificationRules = section(rules, 'match /bugNotifications/{uid}', '// ---------- Private staff-to-player notices', 'private report notification rules');
assert.match(notificationRules, /allow read: if signedIn\(\) && request\.auth\.uid == uid/);
assert.match(notificationRules, /allow create: if isStaff\(\)/);
assert.match(notificationRules, /function sourceReportPath\(\)/);
assert.match(notificationRules, /get\(sourceReportPath\(\)\)\.data\.get\('uid', ''\) == uid/);
assert.match(notificationRules, /get\(sourceReportPath\(\)\)\.data\.get\('assignedToUid', ''\) == uid/);
assert.match(notificationRules, /'status_changed', 'staff_reply', 'assigned'/);
assert.match(notificationRules, /request\.resource\.data\.read == false/);
assert.match(notificationRules, /request\.resource\.data\.byUid == request\.auth\.uid/);
assert.match(notificationRules, /request\.resource\.data\.type in \[/);
assert.match(notificationRules, /allow update: if signedIn\(\)[\s\S]*affectedKeys\(\)\.hasOnly\(\['read', 'readAt'\]\)/);
assert.match(notificationRules, /allow delete: if signedIn\(\) && request\.auth\.uid == uid/);

// Screenshot Studio history stores full editor snapshots and has a bounded 20-step cap.
assert.match(capture, /const MAX_EDITOR_HISTORY = 20/);
assert.match(capture, /if \(undoStack\.length > MAX_EDITOR_HISTORY\) undoStack\.shift\(\)/);
assert.match(capture, /if \(redoStack\.length > MAX_EDITOR_HISTORY\) redoStack\.shift\(\)/);
assert.match(responsiveAudit, /bounded long-session undo and redo/);
assert.match(responsiveAudit, /22-action drawing session/);
assert.match(responsiveAudit, /Undo history did not stop at 20 steps/);
assert.match(responsiveAudit, /Redo did not restore the complete long-session drawing state/);

// Screenshot Studio is a single editor with three compact mobile categories.
assert.doesNotMatch(capture, /bece-screenshot-studio-mode|editorMode|modeButton|simpleTools|mobilePaintMode|data-editor-mode|applyEditorMode|mobileMoreToggle|mobileMorePanel|mobileMoreToolsPanel|primaryMobileTools/);
assert.match(capture, /const mobileEditor = !!\(window\.matchMedia/);
assert.match(capture, /const toolGroups = \[[\s\S]*\['Essentials'/);
assert.match(capture, /\['Privacy', \['blur', 'pixelate', 'cover', 'eraser'\]\]/);
assert.match(capture, /\['Focus & frame', \['spotlight', 'crop'\]\]/);
assert.match(capture, /group\.dataset\.expanded = groupName === 'Essentials' \? 'true' : 'false'/);
assert.match(capture, /toolbar\.dataset\.expandedGroup = 'essentials'/);
assert.match(capture, /if \(!keys\.includes\(currentTool\)\)/);
assert.match(capture, /Selected ' \+ groupName \+ ' tools/);
assert.match(capture, /projectLibraryButton\.title = 'Saved screenshots'/);
assert.match(capture, /projectLibraryButton\.setAttribute\('aria-label', 'Open saved screenshots'\)/);
assert.match(capture, /templatesButton\.title = 'Screenshot templates'/);
assert.match(capture, /headerActions\.insertBefore\(undo, projectLibraryButton\)/);
assert.match(capture, /headerActions\.insertBefore\(redo, projectLibraryButton\)/);
assert.match(capture, /stroke\.tool === 'spotlight'/);
assert.match(capture, /ctx\.fill\('evenodd'\)/);
assert.match(capture, /spotlight: 'Spotlight'/);
assert.match(capture, /'spotlight', 'Spotlight', 'Dim the screenshot outside a focused area'/);
assert.match(capture, /\['line', 'arrow', 'rect', 'ellipse', 'spotlight', 'crop'\]\.includes\(activeStroke\.tool\)/);
assert.match(capture, /const exportFormatLabel = el\('label', 'bug-studio-export-format'\)/);
assert.ok(capture.includes("output.toDataURL(mimeType, mimeType === 'image/jpeg' ? 0.92 : undefined)"));
assert.ok(capture.includes("new ClipboardItemClass({ 'image/png': blobPromise })"));
assert.match(capture, /const ClipboardItemClass = window\.ClipboardItem/);
assert.match(capture, /const blobPromise = new Promise\(\(resolve, reject\) => \{/);
assert.match(capture, /new ClipboardItemClass\(\{ 'image\/png': blobPromise \}\)/);
assert.match(capture, /const writePromise = clipboard\.write\(\[item\]\)/);
assert.match(capture, /copyImageButton\.addEventListener\('click', copyImage\)/);
assert.doesNotMatch(capture, /strokes\.length > 80/, 'Screenshot Studio must not silently discard older layers at an arbitrary limit');
assert.match(styles, /\.bug-studio-export-format/);
assert.match(styles, /\.bug-studio-actions \.bug-studio-export-format \{ grid-column:1 \/ -1/);
assert.match(capture, /groupToggle\.addEventListener\('click'/);
assert.match(styles, /grid-template-areas:[\s\S]*"controls"/);
assert.match(styles, /\.bug-studio-tool-group\[data-expanded=["']false["']\]>\.bug-studio-tool-buttons/);
assert.match(responsiveAudit, /three compact categories and Essentials selected/);
assert.match(responsiveAudit, /Privacy should open with Blur selected/);
assert.match(responsiveAudit, /Focus & frame should show Spotlight and Crop/);
assert.match(responsiveAudit, /The compact phone editor has horizontal overflow/);
assert.match(responsiveAudit, /A category tab is clipped on this phone/);
assert.match(capture, /let currentTool = mobileEditor \? 'pen' : 'move'/);
assert.match(styles, /Screenshot Studio r91 — one compact editor with three interactive tool categories/);
assert.match(styles, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
assert.match(styles, /grid-template-rows:36px auto/);
assert.match(styles, /grid-template-rows:40px minmax\(170px,1fr\) minmax\(0,min\(240px,34dvh\)\) 48px/);
assert.match(styles, /Screenshot Studio r92 — canvas-first mobile layout, compact tools and visible icons/);
assert.match(styles, /bug-studio-tool-button \.bug-studio-tool-icon/);
assert.doesNotMatch(styles, /bug-studio-more-toggle|bug-studio-primary-tool|bug-studio-mobile-more-panel/);

// Touch editing, the responsive editor shell, and the test-only release boundaries.
assert.match(capture, /points: \['line', 'arrow', 'rect', 'ellipse', 'spotlight', 'crop'\]\.includes\(currentTool\)/);
assert.match(capture, /handleRadius: 13 \/ Math\.max\(0\.05, scale\)/);
assert.match(capture, /const radius = Math\.max\(26 \/ Math\.max\(0\.05, scale\), 14\)/);
assert.match(capture, /const mobileDrawer = el\('div', 'bug-studio-mobile-drawer'\)/);
assert.match(capture, /if \(!mobileEditor\) workspace\.append\(layerPanel\)/);
assert.match(capture, /history\.append\(exportToggle\)/);
assert.match(capture, /mobileDrawer\.append\(toolbar, options, zoomBar, history, imageControls, layerPanel, help, secondaryActions\)/);
assert.match(capture, /studioIconPaths = Object\.freeze/);
assert.match(capture, /button\.replaceChildren\(makeStudioIcon\(key\), el\('span', 'bug-studio-tool-label', label\)\)/);
assert.match(styles, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
assert.match(styles, /\.bug-studio-tool-group\[data-expanded=['"]false['"]\]\s*>\s*\.bug-studio-tool-buttons/);
assert.match(styles, /\.bug-studio-layers\[data-mobile-expanded="true"\]/);
assert.match(styles, /#bece-test-preview-banner\s*\{[\s\S]*pointer-events:none !important/);
assert.match(styles, /body:has\(\.bug-editor-overlay\) #bece-test-preview-banner[\s\S]*display:none !important/);
assert.match(responsiveAudit, /The phone editor should open with three compact categories and Essentials selected/);
assert.match(responsiveAudit, /Selecting Crop from Focus & frame must keep the selected tool active/);
assert.match(responsiveAudit, /Every one of the 14 editing tools must be reachable in the one editor/);
assert.match(html, /id="bece-test-preview-banner"[^>]*data-bug-capture-ignore/);
assert.match(html, /bece-me-tools-mobile-r103-2026-12-19/);
assert.match(sw, /bece-v185/);
assert.match(sw, /\.\/css\/notes\.css/);
assert.match(sw, /\.\/js\/notes\/notes-catalog\.js/);
assert.match(sw, /\.\/js\/notes\/notes-state\.js/);
assert.match(sw, /\.\/js\/notes\/notes-core\.js/);
assert.match(sw, /\.\/js\/notes\/notes-dashboard\.js/);
assert.match(sw, /\.\/js\/notes\/notes-math-curriculum\.js/);
assert.match(sw, /\.\/js\/notes\/notes-content-validation\.js/);
assert.match(sw, /\.\/js\/notes\/notes-content-renderer\.js/);
assert.match(sw, /ks\.filter\(k => k !== CACHE/);
assert.match(styles, /\.bug-project-cloud-details\s*\{[\s\S]*background:var\(--surface-2\)/);
assert.match(styles, /\.bug-project-thumb\s*\{[\s\S]*object-fit:cover/);
assert.match(styles, /\.bug-project-row-menu\[hidden\]\s*\{ display:none !important; \}/);
assert.match(responsiveAudit, /Projects and Templates must be reachable from the one-editor header/);
assert.match(responsiveAudit, /screenshot-studio-r92-default\.png/);
assert.match(responsiveAudit, /screenshot-studio-r92-categories\.png/);
assert.match(responsiveAudit, /const drawShapeWithTouch = async/);
assert.match(responsiveAudit, /Touching and dragging a visible resize handle did not resize the new shape/);
assert.match(styles, /#screen-admin \.adm \.adm-subs\s*\{[\s\S]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
assert.match(styles, /#screen-admin \.bug-board-filters\s*\{[\s\S]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
assert.match(responsiveAudit, /Mobile Bug Reports has overlapping or clipped navigation, filters, metrics, charts, cards or actions/);
assert.match(responsiveAudit, /route\.screen === 'me' && viewport\.width <= 430/);
assert.match(capture, /layerPanel\.dataset\.mobileExpanded = 'true'/);
assert.match(capture, /saveNameInput\.value/);
assert.match(capture, /bug-project-save-row/);
assert.match(capture, /bug-project-cloud-details/);
assert.match(capture, /cloudDetails\.addEventListener\('toggle'/);
assert.doesNotMatch(capture, /await renderProjects\(\);\s*await renderCloudInvitations\(\);\s*await renderCloudProjects\(\);/);
assert.match(capture, /if \(!cloudDetails\.open \|\| cloudLibraryLoaded\) return/);
assert.match(capture, /saveNameInput\.value\.trim\(\)\.slice\(0, 80\)/);
assert.match(capture, /closeLibrary\.setAttribute\('aria-label', 'Close saved screenshots'\)/);
assert.match(capture, /overlayLibrary\.addEventListener\('keydown'/);
assert.match(capture, /if \(event\.key === 'Escape'\)/);
assert.match(capture, /saveNameInput\.focus\(\)/);
assert.match(capture, /returnFocus\.focus\(\)/);
assert.match(capture, /bug-project-thumb/);
assert.match(capture, /bug-project-row-menu/);
assert.match(capture, /list\.querySelectorAll\('\.bug-project-row-menu'\)/);
assert.match(responsiveAudit, /expanded screenshot options overflow horizontally/);
assert.match(styles, /\.adm-bug \.adm-btns \{[\s\S]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
assert.match(styles, /\.adm-btns > \.btn \{[\s\S]*overflow-wrap:anywhere/);
assert.doesNotMatch(styles, /\.bug-studio-mode-toggle/);
assert.doesNotMatch(styles, /data-editor-mode/);
assert.doesNotMatch(capture, /\.bug-studio-mode-toggle/);
assert.match(styles, /\.bug-studio-tools \[hidden\] \{ display:none !important; \}/);
assert.match(styles, /height:100%;[\s\S]*max-height:100%;[\s\S]*min-height:0;/);
assert.match(styles, /grid-template-rows:minmax\(120px,1fr\) auto/);
assert.match(responsiveAudit, /Screenshot Studio must have one editor mode and no Simple\/Advanced switch/);
assert.match(responsiveAudit, /Screenshot canvas overlaps or intercepts the Use screenshot action/);
assert.match(responsiveAudit, /'Circle', 'Spotlight', 'Cover'/);
assert.match(responsiveAudit, /bugCaptureStage = 'draw spotlight focus'/);
assert.match(responsiveAudit, /Spotlight did not create an editable annotation layer/);
const reportSyncButton = section(app, "acts.push(btn('Sync to GitHub'", "const issueInfo", 'report sync button');
assert.ok(reportSyncButton.includes('Number.isSafeInteger(issueNumber)'));
assert.ok(reportSyncButton.includes('b.githubIssueNumber = issueNumber'));
assert.ok(reportSyncButton.includes('b.githubIssueUrl = issueUrl.href'));
assert.ok(reportSyncButton.includes('Adm.paint(true)'));
assert.ok(reportSyncButton.includes('Linked existing GitHub issue #'));
assert.ok(reportSyncButton.includes('Created and linked GitHub issue #'));

// Shared Screenshot Studio templates are annotation recipes only. Players can
// read published templates; only the active Owner session can create, update,
// or delete them. Keep them bounded and exclude screenshots/private masks.
const screenshotTemplateRules = section(
  rules,
  'match /screenshotTemplates/{templateId}',
  '// All other documents are denied by default',
  'Screenshot Studio shared template rules'
);
assert.match(screenshotTemplateRules, /allow read: if isOwner\(\)[\s\S]*resource\.data\.get\('active', false\) == true/);
assert.match(screenshotTemplateRules, /allow create: if isOwner\(\)/);
assert.match(screenshotTemplateRules, /allow update: if isOwner\(\)/);
assert.match(screenshotTemplateRules, /allow delete: if isOwner\(\)/);
assert.doesNotMatch(screenshotTemplateRules, /ownerUid/);
assert.match(screenshotTemplateRules, /layersJson\.size\(\) <= 220000/);
assert.match(capture, /const TEMPLATE_TOOLS = new Set\(\[/);
assert.match(capture, /function validateScreenshotTemplateLayers\(layers\)/);
assert.match(app, /window\.BECE_STAFF_CONTEXT = \(\) =>/);
assert.match(capture, /const readContext = window\.BECE_STAFF_CONTEXT/);
assert.match(capture, /const BUILTIN_SCREENSHOT_TEMPLATES = Object\.freeze\(\[/);
assert.match(capture, /Privacy masks, crop frames and eraser strokes are not saved in templates/);
assert.match(capture, /collection\('screenshotTemplates'\)\.add\(/);
assert.match(capture, /if \(!currentAccount\.isOwner \|\| !currentAccount\.db \|\| !currentAccount\.uid\)/);
assert.match(capture, /template\.active \? 'Unpublish' : 'Publish'/);
assert.match(responsiveAudit, /threeBuiltInsAvailable/);
assert.match(responsiveAudit, /ownerPublishingControlHiddenForPlayer/);
assert.match(responsiveAudit, /isolatedOwnerFixtureCanPublish/);
assert.match(responsiveAudit, /noOwnerUidOrScreenshotPayloadPublished/);
assert.match(responsiveAudit, /Owner template publishing and management passed — isolated mock only/);
assert.match(responsiveAudit, /ownerCanUnpublishTemplate/);
assert.match(responsiveAudit, /ownerCanRepublishTemplate/);
assert.match(responsiveAudit, /ownerCanDeleteTemplate/);
assert.match(responsiveAudit, /Owner template publishing and management passed — isolated mock only/);
assert.match(responsiveAudit, /Screenshot template library passed/);
assert.match(capture, /Edit selected layer properties/);
assert.match(capture, /const refreshLayerProperties = \(\) =>/);
assert.match(capture, /propertyColour\.disabled = privacy \|\| isCrop \|\| isEraser/);
assert.match(capture, /propertyWidth\.disabled = privacy \|\| isCrop \|\| isText/);
assert.match(capture, /Publish this template to all signed-in BECE Hub players/);
assert.match(capture, /bug-template-delete-button/);
assert.match(responsiveAudit, /drawingColourAndWidthEditable/);
assert.match(responsiveAudit, /textAndFontSizeEditable/);
assert.match(capture, /selectLayerAtPoint/);
assert.match(capture, /moveSelectedLayer/);
assert.match(capture, /finishSelectedLayerMove/);
assert.match(capture, /This privacy layer is protected and cannot be moved on the canvas/);
assert.match(responsiveAudit, /directCanvasSelectAndMove/);
assert.match(responsiveAudit, /privacyCoverLocked/);


assert.match(rules, /match \/\{path=\*\*\}\/collaborators\/\{collaboratorUid\}/);
assert.match(rules, /resource\.data\.get\('uid', ''\) == request\.auth\.uid/);
// Screenshot Studio remains available for manual uploads and editing. Live capture is paused.
for (const [source, required] of [
  [capture, 'function openStudio()'],
  [capture, 'Capture this app screen · Coming soon'],
  [capture, 'captureButton.disabled = true'],
  [capture, 'editFile(file, finish, () => {})'],
  [capture, "uploadButton.addEventListener('click', () => fileInput.click())"],
  [capture, 'openStudio,'],
  [app, 'Screenshot Studio'],
  [app, 'window.BeceBugCapture.openStudio()'],
  [app, 'bece:screenshot-studio-finished'],
  [responsiveAudit, 'separate Screenshot Studio entry is missing'],
  [responsiveAudit, 'live capture should be disabled as Coming soon while manual image upload remains enabled']
]) assert.ok(source.includes(required), 'Standalone Screenshot Studio feature is missing: ' + required);

// A player may share their own personal cloud project; this is not a platform-Owner-only feature.
assert.match(capture, /if \(remote\.ownerUid !== cloudAccount\.uid\)/);
assert.doesNotMatch(capture, /if \(!cloudAccount\.isOwner \|\| remote\.ownerUid !== cloudAccount\.uid\)/);

// Revocable project links use a high-entropy token, a bounded expiry and a
// server-enforced membership check. Recipients must be signed in and accept.
for (const [source, required] of [
  [capture, 'function createScreenshotShareToken()'],
  [capture, 'function buildScreenshotShareUrl(projectId, token)'],
  [capture, 'async function handleShareLink()'],
  [capture, 'shareRef.get()'],
  [capture, "const shareMatch = !earlyLink"],
  [capture, 'async function hashScreenshotShareToken(token)'],
  [capture, 'const bytes = new Uint8Array(32)'],
  [capture, 'window.crypto.getRandomValues(bytes)'],
  [capture, "window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))"],
  [capture, 'shareLinkId: tokenHash'],
  [capture, "projectRef.collection('shareLinks').doc(tokenHash).set({"],
  [capture, "else if (existing.status === 'active')"],
  [html, 'window.__BECE_STUDIO_SHARE_LINK__ = { token, projectId };'],
  [html, "url.searchParams.delete('beceProjectShare')"],
  [capture, 'projectRef.collection(\'shareLinks\')'],
  [app, 'window.BeceBugCapture.handleShareLink()'],
  [rules, 'function activeShareLink(tokenId, expectedRole)'],
  [rules, 'match /shareLinks/{tokenId}'],
  [rules, "tokenId.matches('^[a-f0-9]{64}$')"],
  [rules, "duration.value(30, 'd')"],
  [rules, "request.resource.data.active == false"],
  [rules, "get(shareLinkPath(tokenId)).data.expiresAt > request.time"]
]) assert.ok(source.includes(required), 'Screenshot Studio share-link security is missing: ' + required);
const shareUrlBuilder = section(capture, 'function buildScreenshotShareUrl', 'function getScreenshotStudioAccount', 'Screenshot Studio share URL builder');
assert.match(shareUrlBuilder, /url\.hash = 'bece-share\/' \+ encodeURIComponent\(projectId\) \+ '\/' \+ token/);
assert.doesNotMatch(shareUrlBuilder, /searchParams\.set\('beceProjectShare'/);
assert.match(html, /url\.hash\.match\(\/\^#bece-share/);
assert.match(html, /if \(shareMatch\) url\.hash = ''/);
assert.match(capture, /currentUrl\.hash\.match\(\/\^#bece-share/);

assert.ok(
  rules.includes("allow create: if signedIn()\n          && !isBanned()\n          && exists(projectDocPath())"),
  'banned accounts must not redeem a Screenshot Studio share link'
);

// Keep the signed-out project-library privacy promise and its browser audit in sync.
assert.match(capture, /Sign in to your BECE Hub account to back up your screenshots privately or share them/);
assert.match(capture, /your local projects stay on this device and are not uploaded or shared/);
assert.match(responsiveAudit, /signedOutCloudInfo\.includes\('revocable share links'\)/);

// Direct Screenshot Studio collaboration requires invite acceptance and owner-controlled grants.
assert.match(rules, /match \/collaborators\/\{collaboratorUid\}/);
assert.match(rules, /request.resource.data.status in \['active', 'declined'\]/);
assert.match(rules, /request.resource.data.role in \['view', 'edit'\]/);
assert.match(rules, /function canEditProjectData\(\)/);
assert.match(rules, /function isActiveCollaborator\(\)/);
// Private cloud project storage uses bounded image chunks and private owner-only rules.
// Private cloud project storage uses bounded image chunks and private owner-only rules.
assert.match(capture, /CLOUD_PROJECT_CHUNK_CHARS = 180000/);
assert.match(capture, /CLOUD_PROJECT_MAX_ASSET_CHARS = 4 \* 1024 \* 1024/);
assert.match(capture, /CLOUD_PROJECT_MAX_STATE_CHARS = 450000/);
assert.match(capture, /async function saveScreenshotProjectToCloud/);
assert.match(capture, /async function restoreScreenshotCloudProject/);
assert.match(capture, /async function deleteScreenshotCloudProject/);
assert.match(capture, /cloudSyncEnabled/);
assert.ok(rules.includes('match /screenshotProjects/{projectId}'));
assert.ok(rules.includes("request.resource.data.visibility == 'private'"));
assert.ok(rules.includes('request.resource.data.data.size() <= 180000'));
assert.ok(rules.includes('request.resource.data.stateJson.size() <= 450000'));
assert.ok(capture.includes('Backup saved. New edits sync when you are online'));

// A new report's explicit private setting overrides any stale/legacy GitHub link.
const migrationClassifier = read('workers/gems-api/src/migration-preview.mjs');
assert.match(migrationClassifier, /requestedVisibility === 'private' && publicReport !== true/);
assert.match(migrationClassifier, /return 'legacyLinkedToPreserve'/);
assert.match(migrationClassifier, /return publicReport === true \? 'wouldSync' : 'privateSkipped'/);
assert.match(migrationClassifier, /return 'malformed'/);
assert.ok(read('firestore-tests/migration-preview.test.mjs').includes('explicitly saved as private'));

// The dry-run classification is tested independently with explicit privacy cases.
assert.match(worker, /import \{ classifyMigrationCandidate \} from '\.\/migration-preview\.mjs'/);
assert.match(worker, /const classification = classifyMigrationCandidate\(/);
assert.match(worker, /preview\[classification\]\+\+/);
assert.ok(read('firestore-tests/package.json').includes('migration-preview.test.mjs'));

// Legacy report migration must be previewed read-only and explicitly confirmed.
assert.match(app, /async function previewMigration\(onProgress\)/);
assert.match(app, /previewMigration, migrateExisting/);
assert.ok(styles.includes('.bug-project-share-links {'), 'Screenshot Studio share panel must have its own responsive styling');
assert.ok(styles.includes('.bug-project-share-link-row {'), 'Screenshot Studio share rows must have a responsive layout');
assert.ok(styles.includes('.bug-project-share-link-row .bug-tool-button {'), 'share link actions need usable touch targets');

assert.match(app, /dryRun: true/);
assert.match(app, /result\.dryRun !== true/);
assert.match(app, /Preview & migrate existing reports/);
assert.match(app, /title: 'Review report migration'/);
assert.match(app, /value\.confirm\.trim\(\) === 'MIGRATE'/);
const migrationButtonStart = app.indexOf("const migrate = btn('Preview & migrate existing reports'");
const migrationButtonEnd = app.indexOf("w.append(elx('div', 'adm-card'", migrationButtonStart);
assert.ok(migrationButtonStart >= 0 && migrationButtonEnd > migrationButtonStart, 'Owner migration UI must exist');
const migrationButton = app.slice(migrationButtonStart, migrationButtonEnd);
assert.ok(
  migrationButton.indexOf('Bugs.previewMigration') < migrationButton.indexOf("title: 'Review report migration'")
    && migrationButton.indexOf("title: 'Review report migration'") < migrationButton.indexOf('Bugs.migrateExisting'),
  'migration preview and typed confirmation must happen before the write-enabled migration'
);

// Admins receive a guided, whitelisted profile editor. Only the Owner may use the
// advanced full-record JSON editor or restore versioned backups.
for (const required of [
  'async function editProfile(p)',
  'async function readFreshPlayerRecord(player)',
  'const PROFILE_SUPPORTED_FIELDS = [',
  'function isSafeProfileData(value, depth = 0)',
  "if (!S.isOwner || !canAct(p)) return App.toast('Owner access is required for the advanced player record editor.'",
  'function exportSupportedPlayerBackup()',
  'function exportOwnerBagsBackup()',
  'async function restoreOwnerBackup(bagOnly)',
  "format: 'bece-player-backup', version: 1",
  "format: 'bece-bag-backup', version: 1",
  "id !== S.uid && roleOf(id) === 'owner'",
  "value.confirm.trim() === 'RESTORE'",
  'currentPlayers.has(id)',
  'function ownerBagRestorePatch(data)',
  'allowedIds.has(title)'
]) assert.ok(app.includes(required), 'Owner profile/backup control is missing: ' + required);
const staffPlayerControls = section(app, 'function controls(p)', '/* ---------- tabs ---------- */', 'staff player controls');
assert.ok(staffPlayerControls.includes('Guided profile editor'));
assert.ok(staffPlayerControls.includes('S.isOwner ? [btn(') && staffPlayerControls.includes('Advanced JSON editor'));
const advancedEditor = section(app, 'async function editRecord(p)', 'async function setBagItem(p', 'Owner advanced record editor');
assert.ok(advancedEditor.includes("if (!S.isOwner || !canAct(p))"), 'advanced JSON editor must be Owner-only');


assert.match(capture, /resizeHeading\.prepend\(makeStudioIcon\('resize'\)\)/);
assert.match(capture, /resizeWidthLabel\.prepend\(makeStudioIcon\('width'\)\)/);
assert.match(capture, /resizeHeightLabel\.prepend\(makeStudioIcon\('height'\)\)/);
assert.match(capture, /aspectLockLabel\.prepend\(makeStudioIcon\('aspect'\)\)/);
assert.match(capture, /svg\.dataset\.studioIcon = key/);
assert.match(styles, /button\.bug-studio-adjust-toggle\.bug-studio-icon-button/);
assert.match(styles, /bug-studio-adjustment-control > input\[type='range'\]/);
assert.match(styles, /grid-template-rows:auto auto/);
assert.match(styles, /button\.bug-studio-history-more\.bug-studio-icon-button/);
assert.match(app, /const bugUiMakeIcon = key =>/);
assert.match(app, /bugUiDecorateAction\(attachBtn, 'upload'\)/);
assert.match(app, /bugUiDecorateAction\(cameraBtn, 'camera'\)/);
assert.match(app, /bugUiDecorateAction\(showAppBtn, 'capture'\)/);
assert.match(app, /acts\.forEach\(action =>/);
assert.match(app, /bug-board-filter/);
assert.match(styles, /bug-board-filter-label/);
assert.match(styles, /prefers-reduced-motion:reduce/);
assert.match(responsiveAudit, /const EXPECTED_BUILD = 'bece-me-tools-mobile-r103-2026-12-19'/);
assert.match(responsiveAudit, /missingImageIcons/);
assert.match(responsiveAudit, /Mobile Export shortcut is hidden/);
assert.match(responsiveAudit, /bug-studio-export-toggle/);
assert.match(responsiveAudit, /Mobile Adjust image shortcut is hidden/);
const mobileCopyPenStart = responsiveAudit.indexOf("bugCaptureStage = 'copy edited image'");
const mobileCopyPenEnd = responsiveAudit.indexOf("bugCaptureStage = 'pan and pinch navigation'", mobileCopyPenStart);
const mobileCopyPenFlow = responsiveAudit.slice(mobileCopyPenStart, mobileCopyPenEnd);
assert.ok(
  mobileCopyPenFlow.indexOf('await essentialsToggle.click') >= 0
    && mobileCopyPenFlow.indexOf('await essentialsToggle.click') < mobileCopyPenFlow.indexOf('await penTool.click'),
  'mobile copy-image verification must reopen Essentials before selecting Pen'
);
assert.match(responsiveAudit, /process\.env\.UI_AUDIT_OUTPUT_DIR/);
assert.match(responsiveAudit, /Mobile History > More must expose an enabled Clear action/);
assert.match(responsiveAudit, /emptyCanvasInk !== 0/);
assert.match(responsiveAudit, /fingerprintBeforeDraw/);
assert.match(responsiveAudit, /fingerprintAfterUndo !== fingerprintBeforeDraw/);
assert.match(responsiveAudit, /fingerprintAfterRedo !== fingerprintAfterDraw/);

// Phone-first Me shortcuts and editor Fit control must remain independently accessible.
assert.match(app, /bugUiDecorateAction\(bb, 'bug'\)/);
assert.match(app, /bugUiDecorateAction\(studioButton, 'image'\)/);
assert.match(app, /bugUiDecorateAction\(publicButton, 'eye'\)/);
assert.match(app, /main\.append\(bugRow, tiles, meter\)/);
assert.match(styles, /#screen-me \.profile-card \.pc-main \.pc-bug-actions/);
assert.match(styles, /\.bug-studio-zoom \.bug-zoom-fit \.bug-studio-action-label \{[\s\S]*display:none!important/);
assert.match(responsiveAudit, /shortcuts are missing icons, overflow, sit below the profile stats, or are covered by the fixed navigation/);
assert.match(responsiveAudit, /Phone Fit control is not an icon-only control inside the zoom row/);

console.log('Performance and bug-report guardrails passed: exact-marker fail-closed sync, public/private data boundary, live staff sessions, migration paging, screenshot redaction, attachment access/cleanup, and Owner-only template publishing.');

assert.match(styles, /\.bug-chat-delete-action\s*\{[\s\S]*width:40px !important/);
assert.match(styles, /\.bug-chat-message\.is-own\s*\{[\s\S]*align-self:flex-end/);
assert.match(styles, /\.bug-chat-context-chips\s*\{[\s\S]*overflow-x:auto/);
assert.match(publicThread, /remove\.dataset\.action = 'delete-comment'/);

assert.match(styles, /Social comment bubbles v172/);
assert.match(styles, /\.bug-chat-message\s*\{[\s\S]*width:100%[\s\S]*align-self:stretch/);
assert.match(styles, /\.bug-chat-message\.is-own\s*\{[\s\S]*width:100%[\s\S]*background:/);
assert.match(styles, /\.bug-chat-message\.is-own > \.bug-chat-avatar\s*\{[^}]*display:grid/);
assert.match(styles, /\.bug-chat-replies\s*\{[\s\S]*grid-column:1\s*\/\s*-1/);
assert.match(responsiveAudit, /commentFeedWidth/);
assert.match(responsiveAudit, /commentTextIsPlain/);

assert.match(styles, /Discussion Studio v173/);
assert.match(styles, /\.bug-chat-message-text\s*\{[\s\S]*border-radius:7px 18px 18px 18px !important/);
assert.match(styles, /\.bug-chat-message\.is-own \.bug-chat-message-text\s*\{[\s\S]*background:linear-gradient/);
assert.match(styles, /\.bug-chat-stream-head::before\s*\{[\s\S]*COMMUNITY DISCUSSION/);
assert.match(responsiveAudit, /commentTextIsPlain/);

assert.match(styles, /Quiet Flow v174/);
assert.match(styles, /\.bug-chat-message-text\s*\{[\s\S]*display:table[\s\S]*width:fit-content[\s\S]*border:0 !important/);
assert.match(styles, /\.bug-chat-reply-action,[\s\S]*\.bug-chat-delete-action\s*\{[\s\S]*border:0 !important[\s\S]*background:transparent !important/);
assert.match(styles, /\.bug-chat-input\s*\{[\s\S]*border:0 !important[\s\S]*border-radius:999px/);
assert.match(styles, /\.bug-chat-send\s*\{[\s\S]*border-radius:50% !important/);
assert.match(responsiveAudit, /commentItemIsFlat/);
assert.match(responsiveAudit, /replyUsesReadableText/);
assert.match(responsiveAudit, /composerFeelsSoft/);

assert.match(styles, /Comment Flow v175/);
assert.match(app, /reply\.textContent = 'Reply'/);
assert.doesNotMatch(app, /reply\.append\(bugUiMakeIcon\('reply'\)\)/);
assert.match(styles, /\.bug-chat-message-text,[\s\S]*\.bug-chat-message\.is-own \.bug-chat-message-text,[\s\S]*background:transparent !important/);
assert.match(styles, /\.bug-chat-reply-action\s*\{[\s\S]*font-size:11px !important[\s\S]*background:transparent !important/);
assert.match(responsiveAudit, /replyUsesReadableText/);
assert.match(responsiveAudit, /commentTextIsPlain/);
