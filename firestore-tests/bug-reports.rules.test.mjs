import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, beforeEach, test } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch
} from 'firebase/firestore';

const here = path.dirname(fileURLToPath(import.meta.url));
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-bece-hub-bug-rules',
    firestore: {
      rules: fs.readFileSync(path.resolve(here, '../firestore.rules'), 'utf8')
    }
  });
});

after(async () => {
  if (env) await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

const ownerCredentials = {
  pw1: 'owner-test-password-one',
  pw2: 'owner-test-password-two'
};

function report(overrides = {}) {
  return {
    uid: 'reporter-1',
    name: 'Reporter',
    cat: 'bug',
    title: 'A test report',
    text: 'A sufficiently long report description for the rules emulator.',
    priority: 'medium',
    tags: [],
    screen: 'home',
    device: 'Rules emulator browser',
    at: Timestamp.now(),
    status: 'received',
    requestedVisibility: 'private',
    visibility: 'private',
    visibilityLocked: false,
    publicationState: 'unpublished',
    attachmentCount: 0,
    hasScreenshot: false,
    ...overrides
  };
}

async function seedReport(id, fields = {}) {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'bugReports/' + id), report(fields));
  });
}

async function seedOwner() {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'config/owner'), ownerCredentials);
    await setDoc(doc(db, 'ownerSessions/owner-1'), {
      ...ownerCredentials,
      at: Timestamp.now()
    });
  });
}

async function seedAdmin() {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'staffRoster/admin-1'), {
      role: 'admin',
      appointed: true,
      at: Timestamp.now()
    });
    await setDoc(doc(db, 'adminSessions/admin-1'), { at: Timestamp.now() });
  });
}

function attachment() {
  const image = 'data:image/jpeg;base64,AAAA';
  return {
    originalData: image,
    annotatedData: image,
    mimeType: 'image/jpeg',
    redactedOriginal: true,
    width: 320,
    height: 200,
    createdAt: serverTimestamp()
  };
}

test('reporters can read their own private report, but other players cannot', async () => {
  await seedReport('private-report');
  const reporter = env.authenticatedContext('reporter-1').firestore();
  const other = env.authenticatedContext('other-player').firestore();

  await assertSucceeds(getDoc(doc(reporter, 'bugReports/private-report')));
  await assertFails(getDoc(doc(other, 'bugReports/private-report')));
});

test('public publication starts private and clients cannot publish directly', async () => {
  const db = env.authenticatedContext('new-reporter').firestore();

  await assertSucceeds(setDoc(doc(db, 'bugReports/requested-public'), report({
    uid: 'new-reporter',
    requestedVisibility: 'public',
    at: serverTimestamp()
  })));

  await assertFails(setDoc(doc(db, 'bugReports/forged-public'), report({
    uid: 'new-reporter',
    requestedVisibility: 'public',
    visibility: 'public',
    visibilityLocked: true,
    publicationState: 'published',
    at: serverTimestamp()
  })));

  await assertFails(updateDoc(doc(db, 'bugReports/requested-public'), {
    visibility: 'public',
    visibilityLocked: true,
    publicationState: 'published'
  }));
});

test('public comments always identify their author and support safe author/admin deletion', async () => {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'publicBugReports/public-1'), {
      title: 'Published report',
      visibility: 'public',
      visibilityLocked: true
    });
    await setDoc(doc(db, 'publicBugReports/private-1'), {
      title: 'Private projection',
      visibility: 'private',
      visibilityLocked: false
    });
    await setDoc(doc(db, 'players/community-member'), { displayName: 'Community Member' });
    await setDoc(doc(db, 'players/other-member'), { displayName: 'Other Member' });
    await setDoc(doc(db, 'players/admin-1'), { displayName: 'Admin Moderator' });
  });
  await seedAdmin();

  const member = env.authenticatedContext('community-member').firestore();
  const other = env.authenticatedContext('other-member').firestore();
  const admin = env.authenticatedContext('admin-1').firestore();
  const anonymous = env.unauthenticatedContext().firestore();
  const comments = 'publicBugReports/public-1/comments/';

  await assertSucceeds(getDoc(doc(member, 'publicBugReports/public-1')));
  await assertFails(getDoc(doc(member, 'publicBugReports/private-1')));
  await assertFails(getDoc(doc(anonymous, 'publicBugReports/public-1')));
  await assertFails(setDoc(doc(member, 'publicBugReports/forged'), {
    title: 'Forged',
    visibility: 'public'
  }));

  // Missing or partial identity must fail; public comments cannot be anonymous.
  await assertFails(setDoc(doc(member, comments + 'anonymous-comment'), {
    text: 'This must not be anonymous.',
    parentId: '',
    at: serverTimestamp()
  }));
  await assertFails(setDoc(doc(member, comments + 'partial-identity'), {
    uid: 'community-member',
    text: 'UID without a name must be rejected.',
    parentId: '',
    at: serverTimestamp()
  }));
  await assertFails(setDoc(doc(member, 'publicBugReports/private-1/comments/comment-1'), {
    uid: 'community-member',
    name: 'Community Member',
    text: 'This must stay private.',
    parentId: '',
    at: serverTimestamp()
  }));

  await assertSucceeds(getDoc(doc(member, 'players/community-member')));
  await assertSucceeds(setDoc(doc(member, comments + 'comment-1'), {
    uid: 'community-member',
    name: 'Community Member',
    text: 'This public report is reproducible.',
    parentId: '',
    at: serverTimestamp()
  }));
  await assertSucceeds(setDoc(doc(member, comments + 'nested-reply'), {
    uid: 'community-member',
    name: 'Community Member',
    text: 'This is a named nested reply.',
    parentId: 'comment-1',
    at: serverTimestamp()
  }));
  await assertFails(setDoc(doc(member, comments + 'forged-uid'), {
    uid: 'other-member',
    name: 'Other Member',
    text: 'This must not impersonate another player.',
    parentId: '',
    at: serverTimestamp()
  }));
  await assertFails(setDoc(doc(member, comments + 'forged-name'), {
    uid: 'community-member',
    name: 'Other Member',
    text: 'This must not use another profile name.',
    parentId: '',
    at: serverTimestamp()
  }));

  await assertSucceeds(setDoc(doc(other, comments + 'other-comment'), {
    uid: 'other-member',
    name: 'Other Member',
    text: 'A different player wrote this.',
    parentId: '',
    at: serverTimestamp()
  }));
  await assertFails(deleteDoc(doc(member, comments + 'other-comment')));
  await assertSucceeds(deleteDoc(doc(member, comments + 'comment-1')));

  // An active Admin can moderate another player's comment and delete their own.
  await assertSucceeds(setDoc(doc(member, comments + 'moderated-comment'), {
    uid: 'community-member',
    name: 'Community Member',
    text: 'This comment needs moderation.',
    parentId: '',
    at: serverTimestamp()
  }));
  await assertSucceeds(setDoc(doc(admin, comments + 'admin-own-comment'), {
    uid: 'admin-1',
    name: 'Admin Moderator',
    text: 'A named Admin comment.',
    parentId: '',
    at: serverTimestamp()
  }));
  await assertSucceeds(deleteDoc(doc(admin, comments + 'moderated-comment')));
  await assertSucceeds(deleteDoc(doc(admin, comments + 'admin-own-comment')));
});

test('only the Owner can assign reports, and targets must be authorised', async () => {
  await seedReport('owner-assigns');
  await seedReport('admin-cannot-assign');
  await seedOwner();
  await seedAdmin();

  const owner = env.authenticatedContext('owner-1').firestore();
  const admin = env.authenticatedContext('admin-1').firestore();

  await assertSucceeds(updateDoc(doc(owner, 'bugReports/owner-assigns'), {
    assignedToUid: 'admin-1',
    assignedByUid: 'owner-1',
    assignedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));

  await assertFails(updateDoc(doc(owner, 'bugReports/admin-cannot-assign'), {
    assignedToUid: 'unapproved-person',
    assignedByUid: 'owner-1',
    assignedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));

  await assertFails(updateDoc(doc(admin, 'bugReports/admin-cannot-assign'), {
    assignedToUid: 'admin-1',
    assignedByUid: 'admin-1',
    assignedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
});

test('selected team members can read assigned reports, but not unrelated reports', async () => {
  await seedReport('assigned-report', { assignedToUid: 'team-member' });
  await seedReport('unassigned-report');

  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'bugSettings/team'), {
      userIds: ['team-member'],
      updatedBy: 'owner-1',
      updatedAt: Timestamp.now()
    });
  });

  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'bugReports/assigned-report/attachments/assigned-shot'), {
      ...attachment(),
      createdAt: Timestamp.now()
    });
    await setDoc(doc(db, 'bugReports/unassigned-report/attachments/unassigned-shot'), {
      ...attachment(),
      createdAt: Timestamp.now()
    });
  });

  const teamMember = env.authenticatedContext('team-member').firestore();
  await assertSucceeds(getDoc(doc(teamMember, 'bugReports/assigned-report')));
  await assertFails(getDoc(doc(teamMember, 'bugReports/unassigned-report')));
  await assertSucceeds(getDoc(doc(teamMember, 'bugReports/assigned-report/attachments/assigned-shot')));
  await assertFails(getDoc(doc(teamMember, 'bugReports/unassigned-report/attachments/unassigned-shot')));
});

test('internal staff notes stay private from reporters', async () => {
  await seedReport('notes-report');
  await seedAdmin();

  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'bugReports/notes-report/internalNotes/existing'), {
      uid: 'admin-1',
      name: 'Admin',
      text: 'Private triage note',
      at: Timestamp.now()
    });
  });

  const reporter = env.authenticatedContext('reporter-1').firestore();
  const admin = env.authenticatedContext('admin-1').firestore();

  await assertFails(getDoc(doc(reporter, 'bugReports/notes-report/internalNotes/existing')));
  await assertSucceeds(getDoc(doc(admin, 'bugReports/notes-report/internalNotes/existing')));
  await assertSucceeds(setDoc(doc(admin, 'bugReports/notes-report/internalNotes/new'), {
    uid: 'admin-1',
    name: 'Admin',
    text: 'A second private staff note',
    at: serverTimestamp()
  }));
  await assertFails(setDoc(doc(reporter, 'bugReports/notes-report/internalNotes/forged'), {
    uid: 'reporter-1',
    name: 'Reporter',
    text: 'Attempted private note',
    at: serverTimestamp()
  }));
});

test('attachments require an atomic parent-counter update and cannot exceed 15', async () => {
  await seedReport('attachment-report');
  const reporter = env.authenticatedContext('reporter-1').firestore();
  const batch = writeBatch(reporter);

  batch.set(doc(reporter, 'bugReports/attachment-report/attachments/image-1'), attachment());
  batch.update(doc(reporter, 'bugReports/attachment-report'), {
    attachmentCount: 1,
    hasScreenshot: true,
    lastAttachmentId: 'image-1'
  });

  await assertSucceeds(batch.commit());
  await assertSucceeds(getDoc(doc(reporter, 'bugReports/attachment-report/attachments/image-1')));

  const outsider = env.authenticatedContext('other-player').firestore();
  await assertFails(getDoc(doc(outsider, 'bugReports/attachment-report/attachments/image-1')));

  await seedReport('attachment-limit', {
    attachmentCount: 15,
    hasScreenshot: true,
    lastAttachmentId: 'image-15'
  });

  const overLimit = writeBatch(reporter);
  overLimit.set(doc(reporter, 'bugReports/attachment-limit/attachments/image-16'), attachment());
  overLimit.update(doc(reporter, 'bugReports/attachment-limit'), {
    attachmentCount: 16,
    hasScreenshot: true,
    lastAttachmentId: 'image-16'
  });
  await assertFails(overLimit.commit());
});

test('reporters can request reopening, but only staff can approve and reopen atomically', async () => {
  await seedReport('reopen-report', { status: 'resolved' });
  await seedAdmin();

  const reporter = env.authenticatedContext('reporter-1').firestore();
  const admin = env.authenticatedContext('admin-1').firestore();
  const requestRef = doc(reporter, 'bugReports/reopen-report/reopenRequests/reporter-1');

  await assertSucceeds(setDoc(requestRef, {
    uid: 'reporter-1',
    reason: 'The same problem has returned after the fix.',
    at: serverTimestamp(),
    state: 'pending'
  }));

  await assertFails(updateDoc(requestRef, {
    state: 'approved',
    reviewedBy: 'reporter-1',
    reviewedAt: serverTimestamp(),
    reviewerNote: ''
  }));

  const approval = writeBatch(admin);
  approval.update(
    doc(admin, 'bugReports/reopen-report/reopenRequests/reporter-1'),
    {
      state: 'approved',
      reviewedBy: 'admin-1',
      reviewedAt: serverTimestamp(),
      reviewerNote: ''
    }
  );
  approval.update(doc(admin, 'bugReports/reopen-report'), {
    status: 'reopened',
    updatedAt: serverTimestamp(),
    doneAt: 0
  });
  await assertSucceeds(approval.commit());

  const reopened = await getDoc(doc(admin, 'bugReports/reopen-report'));
  if (!reopened.exists() || reopened.data().status !== 'reopened') {
    throw new Error('The approved reopen transaction did not update the report.');
  }
});

test('report notifications can only be created by staff and read by their recipient', async () => {
  await seedReport('notification-report');
  await seedAdmin();

  const admin = env.authenticatedContext('admin-1').firestore();
  const reporter = env.authenticatedContext('reporter-1').firestore();
  const other = env.authenticatedContext('other-player').firestore();
  const notification = {
    type: 'status_changed',
    reportId: 'notification-report',
    reportTitle: 'A test report',
    text: 'Your report is now under review.',
    status: 'reviewing',
    byUid: 'admin-1',
    byName: 'Admin',
    at: serverTimestamp(),
    read: false
  };

  await assertSucceeds(setDoc(doc(admin, 'bugNotifications/reporter-1/items/update-1'), notification));
  await assertSucceeds(getDoc(doc(reporter, 'bugNotifications/reporter-1/items/update-1')));
  await assertFails(getDoc(doc(other, 'bugNotifications/reporter-1/items/update-1')));
  await assertFails(setDoc(doc(reporter, 'bugNotifications/reporter-1/items/forged'), {
    ...notification,
    byUid: 'reporter-1'
  }));
});

test('Screenshot Studio templates are Owner-managed and only active templates are player-readable', async () => {
  await seedOwner();

  const owner = env.authenticatedContext('owner-1').firestore();
  const player = env.authenticatedContext('template-player').firestore();
  const ownerRef = doc(owner, 'screenshotTemplates/owner-template');
  const playerRef = doc(player, 'screenshotTemplates/owner-template');
  const playerForgedRef = doc(player, 'screenshotTemplates/player-forged-template');
  const template = {
    name: 'Bug pointer',
    description: 'A simple arrow and label for reporting a problem.',
    layersJson: '[]',
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  await assertFails(setDoc(playerForgedRef, template));
  await assertSucceeds(setDoc(ownerRef, template));
  await assertSucceeds(getDoc(playerRef));
  await assertFails(updateDoc(playerRef, {
    active: false,
    updatedAt: serverTimestamp()
  }));

  const savedTemplate = await getDoc(ownerRef);
  await assertSucceeds(updateDoc(ownerRef, {
    active: false,
    createdAt: savedTemplate.data().createdAt,
    updatedAt: serverTimestamp()
  }));
  await assertFails(getDoc(playerRef));
  await assertSucceeds(getDoc(ownerRef));
  await assertSucceeds(deleteDoc(ownerRef));
});
test('private cloud projects, image chunks and drafts are readable only by their owner', async () => {
  const owner = env.authenticatedContext('cloud-owner').firestore();
  const other = env.authenticatedContext('cloud-other').firestore();
  const projectRef = doc(owner, 'screenshotProjects/shot-cloud-private-12345678');
  const assetRef = doc(owner, 'screenshotProjects/shot-cloud-private-12345678/assets/asset-image');
  const chunkRef = doc(owner, 'screenshotProjects/shot-cloud-private-12345678/assets/asset-image/chunks/000');
  const draftRef = doc(owner, 'screenshotProjects/shot-cloud-private-12345678/drafts/current');

  await assertSucceeds(setDoc(projectRef, {
    ownerUid: 'cloud-owner',
    projectId: 'shot-cloud-private-12345678',
    name: 'Private screenshot project',
    format: 'BECEHUB_SCREENSHOT_PROJECT',
    schemaVersion: 1,
    visibility: 'private',
    syncState: 'uploading',
    revision: 0,
    assetChars: 0,
    sourceAssetId: '',
    privacyAssetId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));

  const assetBatch = writeBatch(owner);
  assetBatch.set(assetRef, {
    ownerUid: 'cloud-owner',
    sha256: 'a'.repeat(64),
    mimeType: 'image/jpeg',
    charCount: 26,
    chunkCount: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  assetBatch.set(chunkRef, {
    ownerUid: 'cloud-owner',
    index: 0,
    total: 1,
    data: 'data:image/jpeg;base64,AAAA'
  });
  await assertSucceeds(assetBatch.commit());

  await assertSucceeds(setDoc(draftRef, {
    ownerUid: 'cloud-owner',
    name: 'Private screenshot project',
    format: 'BECEHUB_SCREENSHOT_PROJECT',
    schemaVersion: 1,
    version: 1,
    stateJson: '{"strokes":[]}',
    updatedAt: serverTimestamp()
  }));

  await assertSucceeds(updateDoc(projectRef, {
    syncState: 'ready',
    revision: 1,
    assetChars: 26,
    sourceAssetId: 'asset-image',
    privacyAssetId: '',
    updatedAt: serverTimestamp()
  }));
  await assertSucceeds(updateDoc(draftRef, {
    stateJson: '{"strokes":[{"tool":"pen"}]}',
    updatedAt: serverTimestamp()
  }));

  await assertSucceeds(getDoc(doc(owner, 'screenshotProjects/shot-cloud-private-12345678')));
  await assertSucceeds(getDoc(doc(owner, 'screenshotProjects/shot-cloud-private-12345678/assets/asset-image')));
  await assertSucceeds(getDoc(doc(owner, 'screenshotProjects/shot-cloud-private-12345678/assets/asset-image/chunks/000')));
  await assertSucceeds(getDoc(doc(owner, 'screenshotProjects/shot-cloud-private-12345678/drafts/current')));

  await assertFails(getDoc(doc(other, 'screenshotProjects/shot-cloud-private-12345678')));
  await assertFails(getDoc(doc(other, 'screenshotProjects/shot-cloud-private-12345678/assets/asset-image')));
  await assertFails(getDoc(doc(other, 'screenshotProjects/shot-cloud-private-12345678/assets/asset-image/chunks/000')));
  await assertFails(getDoc(doc(other, 'screenshotProjects/shot-cloud-private-12345678/drafts/current')));
  await assertFails(updateDoc(doc(other, 'screenshotProjects/shot-cloud-private-12345678'), {
    syncState: 'ready',
    revision: 2,
    assetChars: 26,
    sourceAssetId: 'asset-image',
    privacyAssetId: '',
    updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(doc(other, 'screenshotProjects/shot-cloud-private-12345678/drafts/current'), {
    stateJson: '{"strokes":[{"tool":"cover"}]}',
    updatedAt: serverTimestamp()
  }));
});

test('cloud screenshot projects reject public records, oversized chunks and oversized editable drafts', async () => {
  const owner = env.authenticatedContext('cloud-owner').firestore();
  await assertFails(setDoc(doc(owner, 'screenshotProjects/shot-cloud-public-12345678'), {
    ownerUid: 'cloud-owner',
    projectId: 'shot-cloud-public-12345678',
    name: 'Accidentally public project',
    format: 'BECEHUB_SCREENSHOT_PROJECT',
    schemaVersion: 1,
    visibility: 'public',
    syncState: 'uploading',
    revision: 0,
    assetChars: 0,
    sourceAssetId: '',
    privacyAssetId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));

  const projectRef = doc(owner, 'screenshotProjects/shot-cloud-private-12345678');
  await seedCloudProjectForOversizeTest(owner);
  await assertFails(setDoc(doc(owner, 'screenshotProjects/shot-cloud-private-12345678/assets/asset-image/chunks/oversized'), {
    ownerUid: 'cloud-owner',
    index: 0,
    total: 1,
    data: 'x'.repeat(180001)
  }));
  await assertFails(setDoc(doc(owner, 'screenshotProjects/shot-cloud-private-12345678/drafts/current'), {
    ownerUid: 'cloud-owner',
    name: 'Private screenshot project',
    format: 'BECEHUB_SCREENSHOT_PROJECT',
    schemaVersion: 1,
    version: 1,
    stateJson: 'x'.repeat(450001),
    updatedAt: serverTimestamp()
  }));
});

async function seedCloudProjectForOversizeTest(context) {
  await env.withSecurityRulesDisabled(async disabled => {
    const db = disabled.firestore();
    await setDoc(doc(db, 'screenshotProjects/shot-cloud-private-12345678'), {
      ownerUid: 'cloud-owner',
      projectId: 'shot-cloud-private-12345678',
      name: 'Private screenshot project',
      format: 'BECEHUB_SCREENSHOT_PROJECT',
      schemaVersion: 1,
      visibility: 'private',
      syncState: 'ready',
      revision: 1,
      assetChars: 26,
      sourceAssetId: 'asset-image',
      privacyAssetId: '',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    });
    await setDoc(doc(db, 'screenshotProjects/shot-cloud-private-12345678/assets/asset-image'), {
      ownerUid: 'cloud-owner',
      sha256: 'a'.repeat(64),
      mimeType: 'image/jpeg',
      charCount: 26,
      chunkCount: 1,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    });
  });
}



test('direct collaborator invitations require acceptance and obey view/edit roles and owner revocation', async () => {
  const owner = env.authenticatedContext('cloud-owner').firestore();
  const viewer = env.authenticatedContext('cloud-viewer').firestore();
  const editor = env.authenticatedContext('cloud-editor').firestore();
  const outsider = env.authenticatedContext('cloud-outsider').firestore();
  const projectId = 'shot-cloud-collab-12345678';
  const projectRef = doc(owner, 'screenshotProjects/' + projectId);

  let stage = 'create project';
  try {
  await assertSucceeds(setDoc(projectRef, {
    ownerUid: 'cloud-owner',
    projectId,
    name: 'Shared privately',
    format: 'BECEHUB_SCREENSHOT_PROJECT',
    schemaVersion: 1,
    visibility: 'private',
    syncState: 'uploading',
    revision: 0,
    assetChars: 0,
    sourceAssetId: '',
    privacyAssetId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));

  const viewerInvite = doc(owner, 'screenshotProjects/' + projectId + '/collaborators/cloud-viewer');
  const editorInvite = doc(owner, 'screenshotProjects/' + projectId + '/collaborators/cloud-editor');
  stage = "create viewer invitation";
  await assertSucceeds(setDoc(viewerInvite, {
    uid: 'cloud-viewer',
    role: 'view',
    status: 'pending',
    invitedBy: 'cloud-owner',
    projectName: 'Shared privately',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
  stage = "create editor invitation";
  await assertSucceeds(setDoc(editorInvite, {
    uid: 'cloud-editor',
    role: 'edit',
    status: 'pending',
    invitedBy: 'cloud-owner',
    projectName: 'Shared privately',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));

  stage = "read pending invitation";
  await assertSucceeds(getDoc(doc(viewer, 'screenshotProjects/' + projectId + '/collaborators/cloud-viewer')));
  stage = "deny project read before acceptance";
  stage = "deny project read after revocation";
  await assertFails(getDoc(doc(viewer, 'screenshotProjects/' + projectId)));
  stage = "deny draft read before acceptance";
  await assertFails(getDoc(doc(viewer, 'screenshotProjects/' + projectId + '/drafts/current')));
  stage = "deny outsider project read";
  await assertFails(getDoc(doc(outsider, 'screenshotProjects/' + projectId)));

  stage = "deny self-upgrade while accepting";
  await assertFails(updateDoc(doc(viewer, 'screenshotProjects/' + projectId + '/collaborators/cloud-viewer'), {
    status: 'active',
    acceptedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    role: 'edit'
  }));
  stage = "accept viewer invitation";
  await assertSucceeds(updateDoc(doc(viewer, 'screenshotProjects/' + projectId + '/collaborators/cloud-viewer'), {
    status: 'active',
    acceptedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
  stage = "accept editor invitation";
  await assertSucceeds(updateDoc(doc(editor, 'screenshotProjects/' + projectId + '/collaborators/cloud-editor'), {
    status: 'active',
    acceptedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));

  stage = "query viewer active memberships";
  const viewerMemberships = await viewer.collectionGroup('collaborators')
    .where('uid', '==', 'cloud-viewer')
    .where('status', '==', 'active')
    .get();
  if (viewerMemberships.size !== 1) throw new Error('The active collaborator index query did not return exactly one membership.');
  stage = "query editor active memberships";
  const editorMemberships = await editor.collectionGroup('collaborators')
    .where('uid', '==', 'cloud-editor')
    .where('status', '==', 'active')
    .get();
  if (editorMemberships.size !== 1) throw new Error('The editor collaborator index query did not return exactly one membership.');

  stage = "seed shared draft";
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'screenshotProjects/' + projectId + '/drafts/current'), {
      ownerUid: 'cloud-owner',
      name: 'Shared privately',
      format: 'BECEHUB_SCREENSHOT_PROJECT',
      schemaVersion: 1,
      version: 1,
      stateJson: '{"layers":[]}',
      updatedAt: Timestamp.now()
    });
  });

  stage = "allow viewer draft read";
  await assertSucceeds(getDoc(doc(viewer, 'screenshotProjects/' + projectId + '/drafts/current')));
  stage = "deny viewer draft edit";
  await assertFails(updateDoc(doc(viewer, 'screenshotProjects/' + projectId + '/drafts/current'), {
    stateJson: '{"layers":[{"tool":"pen"}]}',
    updatedAt: serverTimestamp()
  }));
  stage = "allow editor draft edit";
  await assertSucceeds(updateDoc(doc(editor, 'screenshotProjects/' + projectId + '/drafts/current'), {
    stateJson: '{"layers":[{"tool":"pen"}]}',
    updatedAt: serverTimestamp()
  }));
  stage = "deny editor project delete";
  await assertFails(deleteDoc(doc(editor, 'screenshotProjects/' + projectId)));

  stage = "owner revoke viewer";
  await assertSucceeds(deleteDoc(doc(owner, 'screenshotProjects/' + projectId + '/collaborators/cloud-viewer')));
  await assertFails(getDoc(doc(viewer, 'screenshotProjects/' + projectId)));
  stage = "owner delete project";
  await assertSucceeds(deleteDoc(projectRef));
  } catch (error) {
    throw new Error('Collaborator access test failed during "' + stage + '": ' + (error && error.message ? error.message : String(error)));
  }
});

test('only the project owner can invite collaborators or change their role', async () => {
  const owner = env.authenticatedContext('cloud-owner').firestore();
  const editor = env.authenticatedContext('cloud-editor').firestore();
  await seedCloudProjectForOversizeTest(owner);
  const invite = doc(owner, 'screenshotProjects/shot-cloud-private-12345678/collaborators/cloud-new');

  await assertFails(setDoc(doc(editor, 'screenshotProjects/shot-cloud-private-12345678/collaborators/cloud-new'), {
    uid: 'cloud-new',
    role: 'view',
    status: 'pending',
    invitedBy: 'cloud-editor',
    projectName: 'Private screenshot project',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
  await assertSucceeds(setDoc(invite, {
    uid: 'cloud-new',
    role: 'view',
    status: 'pending',
    invitedBy: 'cloud-owner',
    projectName: 'Shared privately',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
  await assertSucceeds(updateDoc(invite, {
    role: 'edit',
    status: 'pending',
    updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(doc(editor, 'screenshotProjects/shot-cloud-private-12345678/collaborators/cloud-new'), {
    role: 'edit',
    status: 'active',
    acceptedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
});

test('revocable Screenshot Studio share links require acceptance and enforce owner revocation', async () => {
  const owner = env.authenticatedContext('share-owner').firestore();
  const viewer = env.authenticatedContext('share-viewer').firestore();
  const outsider = env.authenticatedContext('share-outsider').firestore();
  const anonymous = env.unauthenticatedContext().firestore();
  const projectId = 'shot-share-link-12345678';
  const token = 'a'.repeat(64);
  const rootPath = 'screenshotProjects/' + projectId;
  const sharePath = rootPath + '/shareLinks/' + token;
  const memberPath = rootPath + '/collaborators/share-viewer';

  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, rootPath), {
      ownerUid: 'share-owner',
      projectId,
      name: 'Shared screenshot project',
      format: 'BECEHUB_SCREENSHOT_PROJECT',
      schemaVersion: 1,
      visibility: 'private',
      syncState: 'ready',
      revision: 1,
      assetChars: 20,
      sourceAssetId: '',
      privacyAssetId: '',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    });
    await setDoc(doc(db, rootPath + '/drafts/current'), {
      ownerUid: 'share-owner',
      name: 'Shared screenshot project',
      format: 'BECEHUB_SCREENSHOT_PROJECT',
      schemaVersion: 1,
      version: 1,
      stateJson: '{"layers":[]}',
      updatedAt: Timestamp.now()
    });
  });

  const link = doc(owner, sharePath);
  await assertFails(setDoc(doc(outsider, sharePath), {
    ownerUid: 'share-owner',
    projectId,
    projectName: 'Shared screenshot project',
    role: 'view',
    active: true,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 7 * 86400000)
  }));
  await assertFails(setDoc(doc(owner, rootPath + '/shareLinks/' + 'b'.repeat(64)), {
    ownerUid: 'share-owner',
    projectId,
    projectName: 'Shared screenshot project',
    role: 'view',
    active: true,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 31 * 86400000)
  }));
  await assertSucceeds(setDoc(link, {
    ownerUid: 'share-owner',
    projectId,
    projectName: 'Shared screenshot project',
    role: 'view',
    active: true,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 7 * 86400000)
  }));
  await assertSucceeds(getDoc(doc(viewer, sharePath)));
  await assertSucceeds(getDoc(doc(outsider, sharePath)));
  await assertFails(getDoc(doc(anonymous, sharePath)));
  await assertFails(getDoc(doc(viewer, rootPath)));
  await assertFails(setDoc(doc(outsider, rootPath + '/collaborators/share-outsider'), {
    uid: 'share-outsider',
    role: 'view',
    status: 'active',
    invitedBy: 'share-owner',
    projectName: 'Shared screenshot project',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    acceptedAt: serverTimestamp(),
    shareLinkId: 'd'.repeat(64)
  }));

  await assertSucceeds(setDoc(doc(viewer, memberPath), {
    uid: 'share-viewer',
    role: 'view',
    status: 'active',
    invitedBy: 'share-owner',
    projectName: 'Shared screenshot project',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    acceptedAt: serverTimestamp(),
    shareLinkId: token
  }));
  await assertSucceeds(getDoc(doc(viewer, rootPath)));
  await assertSucceeds(getDoc(doc(viewer, rootPath + '/drafts/current')));
  await assertFails(updateDoc(doc(viewer, rootPath + '/drafts/current'), {
    ownerUid: 'share-owner',
    name: 'Shared screenshot project',
    format: 'BECEHUB_SCREENSHOT_PROJECT',
    schemaVersion: 1,
    version: 2,
    stateJson: '{"layers":[{"x":1}]}',
    updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(doc(viewer, memberPath), {
    role: 'edit',
    updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(doc(viewer, sharePath), {
    active: false,
    revokedAt: serverTimestamp()
  }));

  await assertSucceeds(updateDoc(link, {
    active: false,
    revokedAt: serverTimestamp()
  }));
  await assertFails(getDoc(doc(viewer, sharePath)));
  await assertFails(getDoc(doc(viewer, rootPath)));
  await assertFails(getDoc(doc(viewer, rootPath + '/drafts/current')));
});

test('an expired Screenshot Studio share link cannot be redeemed or preserve collaborator access', async () => {
  const owner = env.authenticatedContext('expired-share-owner').firestore();
  const viewer = env.authenticatedContext('expired-share-viewer').firestore();
  const projectId = 'shot-expired-share-12345678';
  const token = 'c'.repeat(64);
  const rootPath = 'screenshotProjects/' + projectId;
  const sharePath = rootPath + '/shareLinks/' + token;
  const memberPath = rootPath + '/collaborators/expired-share-viewer';

  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, rootPath), {
      ownerUid: 'expired-share-owner',
      projectId,
      name: 'Expired shared screenshot',
      format: 'BECEHUB_SCREENSHOT_PROJECT',
      schemaVersion: 1,
      visibility: 'private',
      syncState: 'ready',
      revision: 1,
      assetChars: 20,
      sourceAssetId: '',
      privacyAssetId: '',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    });
    await setDoc(doc(db, rootPath + '/drafts/current'), {
      ownerUid: 'expired-share-owner',
      name: 'Expired shared screenshot',
      format: 'BECEHUB_SCREENSHOT_PROJECT',
      schemaVersion: 1,
      version: 1,
      stateJson: '{"layers":[]}',
      updatedAt: Timestamp.now()
    });
    await setDoc(doc(db, sharePath), {
      ownerUid: 'expired-share-owner',
      projectId,
      projectName: 'Expired shared screenshot',
      role: 'edit',
      active: true,
      createdAt: Timestamp.now(),
      expiresAt: Timestamp.fromMillis(Date.now() - 60000)
    });
    await setDoc(doc(db, memberPath), {
      uid: 'expired-share-viewer',
      role: 'edit',
      status: 'active',
      invitedBy: 'expired-share-owner',
      projectName: 'Expired shared screenshot',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      acceptedAt: Timestamp.now(),
      shareLinkId: token
    });
  });

  await assertFails(getDoc(doc(viewer, sharePath)));
  await assertFails(getDoc(doc(viewer, rootPath)));
  await assertFails(getDoc(doc(viewer, rootPath + '/drafts/current')));
  await assertFails(setDoc(doc(viewer, rootPath + '/collaborators/another-viewer'), {
    uid: 'another-viewer',
    role: 'edit',
    status: 'active',
    invitedBy: 'expired-share-owner',
    projectName: 'Expired shared screenshot',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    acceptedAt: serverTimestamp(),
    shareLinkId: token
  }));
  await assertSucceeds(getDoc(doc(owner, sharePath)));
});

test('an accepted Screenshot Studio edit link grants draft writes without granting Owner access', async () => {
  const owner = env.authenticatedContext('edit-share-owner').firestore();
  const editor = env.authenticatedContext('edit-share-editor').firestore();
  const outsider = env.authenticatedContext('edit-share-outsider').firestore();
  const projectId = 'shot-edit-share-12345678';
  const tokenHash = 'e'.repeat(64);
  const rootPath = 'screenshotProjects/' + projectId;
  const sharePath = rootPath + '/shareLinks/' + tokenHash;
  const memberPath = rootPath + '/collaborators/edit-share-editor';
  const draftPath = rootPath + '/drafts/current';

  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, rootPath), {
      ownerUid: 'edit-share-owner',
      projectId,
      name: 'Editable screenshot project',
      format: 'BECEHUB_SCREENSHOT_PROJECT',
      schemaVersion: 1,
      visibility: 'private',
      syncState: 'ready',
      revision: 1,
      assetChars: 20,
      sourceAssetId: '',
      privacyAssetId: '',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    });
    await setDoc(doc(db, draftPath), {
      ownerUid: 'edit-share-owner',
      name: 'Editable screenshot project',
      format: 'BECEHUB_SCREENSHOT_PROJECT',
      schemaVersion: 1,
      version: 1,
      stateJson: '{"layers":[]}',
      updatedAt: Timestamp.now()
    });
  });

  await assertSucceeds(setDoc(doc(owner, sharePath), {
    ownerUid: 'edit-share-owner',
    projectId,
    projectName: 'Editable screenshot project',
    role: 'edit',
    active: true,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 7 * 86400000)
  }));
  await assertSucceeds(getDoc(doc(editor, sharePath)));
  await assertSucceeds(setDoc(doc(editor, memberPath), {
    uid: 'edit-share-editor',
    role: 'edit',
    status: 'active',
    invitedBy: 'edit-share-owner',
    projectName: 'Editable screenshot project',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    acceptedAt: serverTimestamp(),
    shareLinkId: tokenHash
  }));
  await assertSucceeds(getDoc(doc(editor, rootPath)));
  await assertSucceeds(updateDoc(doc(editor, draftPath), {
    ownerUid: 'edit-share-owner',
    name: 'Editable screenshot project',
    format: 'BECEHUB_SCREENSHOT_PROJECT',
    schemaVersion: 1,
    version: 2,
    stateJson: '{"layers":[{"x":1}]}',
    updatedAt: serverTimestamp()
  }));
  await assertFails(getDoc(doc(outsider, rootPath)));
  await assertFails(updateDoc(doc(editor, memberPath), {
    role: 'view',
    updatedAt: serverTimestamp()
  }));
});

test('banned collaborators lose access to both direct and share-link Screenshot Studio projects', async () => {
  const owner = env.authenticatedContext('banned-share-owner').firestore();
  const bannedLinkUser = env.authenticatedContext('banned-link-user').firestore();
  const bannedDirectUser = env.authenticatedContext('banned-direct-user').firestore();
  const projectId = 'shot-banned-share-12345678';
  const tokenHash = 'f'.repeat(64);
  const rootPath = 'screenshotProjects/' + projectId;
  const sharePath = rootPath + '/shareLinks/' + tokenHash;

  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, rootPath), {
      ownerUid: 'banned-share-owner',
      projectId,
      name: 'Banned access test project',
      format: 'BECEHUB_SCREENSHOT_PROJECT',
      schemaVersion: 1,
      visibility: 'private',
      syncState: 'ready',
      revision: 1,
      assetChars: 20,
      sourceAssetId: '',
      privacyAssetId: '',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    });
    await setDoc(doc(db, rootPath + '/drafts/current'), {
      ownerUid: 'banned-share-owner',
      name: 'Banned access test project',
      format: 'BECEHUB_SCREENSHOT_PROJECT',
      schemaVersion: 1,
      version: 1,
      stateJson: '{"layers":[]}',
      updatedAt: Timestamp.now()
    });
    await setDoc(doc(db, sharePath), {
      ownerUid: 'banned-share-owner',
      projectId,
      projectName: 'Banned access test project',
      role: 'view',
      active: true,
      createdAt: Timestamp.now(),
      expiresAt: Timestamp.fromMillis(Date.now() + 7 * 86400000)
    });
    await setDoc(doc(db, rootPath + '/collaborators/banned-link-user'), {
      uid: 'banned-link-user',
      role: 'view',
      status: 'active',
      invitedBy: 'banned-share-owner',
      projectName: 'Banned access test project',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      acceptedAt: Timestamp.now(),
      shareLinkId: tokenHash
    });
    await setDoc(doc(db, rootPath + '/collaborators/banned-direct-user'), {
      uid: 'banned-direct-user',
      role: 'view',
      status: 'active',
      invitedBy: 'banned-share-owner',
      projectName: 'Banned access test project',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      acceptedAt: Timestamp.now()
    });
    await setDoc(doc(db, 'bans/banned-link-user'), { until: 0 });
    await setDoc(doc(db, 'bans/banned-direct-user'), { until: 0 });
  });

  await assertSucceeds(getDoc(doc(owner, sharePath)));
  await assertFails(getDoc(doc(bannedLinkUser, sharePath)));
  await assertFails(getDoc(doc(bannedLinkUser, rootPath)));
  await assertFails(getDoc(doc(bannedLinkUser, rootPath + '/drafts/current')));
  await assertFails(getDoc(doc(bannedDirectUser, rootPath)));
  await assertFails(getDoc(doc(bannedDirectUser, rootPath + '/drafts/current')));
});

test('Admins can edit ordinary player profiles but cannot edit staff or protected service fields', async () => {
  await seedAdmin();
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'players/profile-target'), {
      displayName: 'Original player',
      bio: 'Before edit',
      avatar: '📘',
      gems: 0,
      gemOps: {},
      gemCosmetics: {},
      equippedGemCosmetic: ''
    });
    await setDoc(doc(db, 'staffRoster/staff-target'), {
      role: 'admin',
      appointed: true,
      at: Timestamp.now()
    });
    await setDoc(doc(db, 'adminSessions/staff-target'), { at: Timestamp.now() });
    await setDoc(doc(db, 'players/staff-target'), {
      displayName: 'Protected staff account',
      bio: 'Do not edit from another Admin session'
    });
  });

  const admin = env.authenticatedContext('admin-1').firestore();
  await assertSucceeds(updateDoc(doc(admin, 'players/profile-target'), {
    displayName: 'Updated player',
    bio: 'Guided profile editor test',
    avatar: '📚'
  }));
  await assertFails(updateDoc(doc(admin, 'players/profile-target'), { gems: 50 }));
  await assertFails(updateDoc(doc(admin, 'players/profile-target'), { gemOps: { forged: true } }));
  await assertFails(updateDoc(doc(admin, 'players/profile-target'), { gemCosmetics: { 'profile-ring-gold': true } }));
  await assertFails(updateDoc(doc(admin, 'players/profile-target'), { equippedGemCosmetic: 'profile-ring-gold' }));
  await assertFails(updateDoc(doc(admin, 'players/staff-target'), {
    displayName: 'Changed by another Admin'
  }));
});


test('player can submit a private report, attach a screenshot and track it safely', async () => {
  const player = env.authenticatedContext('submission-player').firestore();
  const reportRef = doc(player, 'bugReports/end-to-end-private');
  const reportData = report({
    uid: 'submission-player',
    title: 'The report form saved my issue',
    text: 'This test checks the complete private report and screenshot submission path.',
    requestedVisibility: 'private',
    visibility: 'private',
    visibilityLocked: false,
    publicationState: 'unpublished',
    at: serverTimestamp()
  });

  await assertSucceeds(setDoc(reportRef, reportData));
  const savedReport = await getDoc(reportRef);
  assert.equal(savedReport.data().visibility, 'private');
  assert.equal(savedReport.data().publicationState, 'unpublished');

  const upload = writeBatch(player);
  upload.set(doc(player, 'bugReports/end-to-end-private/attachments/first-shot'), attachment());
  upload.update(reportRef, {
    attachmentCount: 1,
    hasScreenshot: true,
    lastAttachmentId: 'first-shot'
  });
  await assertSucceeds(upload.commit());

  const verifiedReport = await getDoc(reportRef);
  const verifiedImage = await getDoc(doc(player, 'bugReports/end-to-end-private/attachments/first-shot'));
  assert.equal(verifiedReport.data().attachmentCount, 1);
  assert.equal(verifiedReport.data().hasScreenshot, true);
  assert.equal(verifiedImage.data().originalData, 'data:image/jpeg;base64,AAAA');

  const otherPlayer = env.authenticatedContext('submission-outsider').firestore();
  await assertFails(getDoc(doc(otherPlayer, 'bugReports/end-to-end-private')));
  await assertFails(getDoc(doc(otherPlayer, 'bugReports/end-to-end-private/attachments/first-shot')));
});
