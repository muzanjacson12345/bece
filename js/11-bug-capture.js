/* BECE Hub bug capture: floating in-app capture + touch/mouse annotation.
   Screenshots are rendered from the current BECE Hub document only. They do not
   capture browser chrome, other tabs, other apps, or the user's whole device. */
(() => {
  'use strict';

  const HTML2CANVAS_URL = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
  const MAX_FILE_BYTES = 8 * 1024 * 1024;
  const MAX_IMAGE_CHARS = 320000;
  const PROJECT_DB_NAME = 'bece-hub-screenshot-projects';
  const PROJECT_DB_VERSION = 1;
  const PROJECT_STORE_NAME = 'projects';
  const PROJECT_FORMAT = 'BECEHUB_SCREENSHOT_PROJECT';
  const MAX_PROJECT_FILE_BYTES = 32 * 1024 * 1024;
  const MAX_PROJECT_DOCUMENT_CHARS = 30000000;
  const PROJECT_IMAGE_PATTERN = /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i;
  const PROJECT_TOOLS = new Set([
    'pen', 'highlight', 'arrow', 'line', 'rect', 'ellipse', 'spotlight',
    'text', 'cover', 'blur', 'pixelate', 'eraser', 'crop'
  ]);
  const TEMPLATE_TOOLS = new Set([
    'pen', 'highlight', 'arrow', 'line', 'rect', 'ellipse', 'spotlight', 'text'
  ]);
  const BUILTIN_SCREENSHOT_TEMPLATES = Object.freeze([
    Object.freeze({
      id: 'builtin-bug-highlight',
      name: 'Highlight a problem',
      description: 'Circle the area and point to it with an arrow.',
      layers: Object.freeze([
        Object.freeze({ tool: 'ellipse', color: '#f59e0b', width: 9, points: Object.freeze([{ x: 560, y: 300 }, { x: 890, y: 610 }]) }),
        Object.freeze({ tool: 'arrow', color: '#ef4444', width: 10, points: Object.freeze([{ x: 300, y: 760 }, { x: 610, y: 570 }]) }),
        Object.freeze({ tool: 'text', color: '#ef4444', width: 2, fontSize: 48, text: 'Problem area', points: Object.freeze([{ x: 90, y: 830 }]) })
      ])
    }),
    Object.freeze({
      id: 'builtin-step-by-step',
      name: 'Step by step',
      description: 'Add three numbered markers to show a sequence.',
      layers: Object.freeze([
        Object.freeze({ tool: 'ellipse', color: '#2563eb', width: 10, points: Object.freeze([{ x: 140, y: 160 }, { x: 270, y: 290 }]) }),
        Object.freeze({ tool: 'text', color: '#2563eb', width: 2, fontSize: 65, text: '1', points: Object.freeze([{ x: 178, y: 176 }]) }),
        Object.freeze({ tool: 'ellipse', color: '#2563eb', width: 10, points: Object.freeze([{ x: 435, y: 435 }, { x: 565, y: 565 }]) }),
        Object.freeze({ tool: 'text', color: '#2563eb', width: 2, fontSize: 65, text: '2', points: Object.freeze([{ x: 473, y: 450 }]) }),
        Object.freeze({ tool: 'ellipse', color: '#2563eb', width: 10, points: Object.freeze([{ x: 730, y: 700 }, { x: 860, y: 830 }]) }),
        Object.freeze({ tool: 'text', color: '#2563eb', width: 2, fontSize: 65, text: '3', points: Object.freeze([{ x: 768, y: 715 }]) })
      ])
    }),
    Object.freeze({
      id: 'builtin-focus-area',
      name: 'Focus area',
      description: 'Draw attention to one part of the screenshot.',
      layers: Object.freeze([
        Object.freeze({ tool: 'spotlight', color: '#ffffff', width: 5, points: Object.freeze([{ x: 280, y: 260 }, { x: 720, y: 720 }]) })
      ])
    })
  ]);

  function createScreenshotShareToken() {
    if (!window.crypto || typeof window.crypto.getRandomValues !== 'function') {
      throw new Error('Secure random link generation is not available in this browser.');
    }
    const bytes = new Uint8Array(32);
    window.crypto.getRandomValues(bytes);
    let binary = '';
    bytes.forEach(value => { binary += String.fromCharCode(value); });
    return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  async function hashScreenshotShareToken(token) {
    if (!window.crypto || !window.crypto.subtle || typeof window.crypto.subtle.digest !== 'function') {
      throw new Error('Secure share-link verification is not available in this browser.');
    }
    const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  function buildScreenshotShareUrl(projectId, token) {
    const url = new URL(window.location.href);
    url.searchParams.delete('beceProjectShare');
    url.searchParams.delete('beceProjectId');
    url.hash = 'bece-share/' + encodeURIComponent(projectId) + '/' + token;
    return url.href;
  }

  function getScreenshotStudioAccount() {
    try {
      const readContext = window.BECE_STAFF_CONTEXT;
      if (typeof readContext === 'function') {
        const account = readContext();
        if (account && typeof account === 'object') {
          return {
            db: account.db || null,
            uid: typeof account.uid === 'string' ? account.uid : '',
            isOwner: account.isOwner === true,
            players: Array.isArray(account.players)
              ? account.players.filter(player => player && typeof player.uid === 'string' && player.uid)
                .map(player => ({
                  uid: player.uid.slice(0, 128),
                  displayName: String(player.displayName || 'Player').slice(0, 40)
                }))
              : []
          };
        }
      }
    } catch {}
    return { db: null, uid: '', isOwner: false };
  }

  function validateScreenshotTemplateLayers(layers) {
    if (!Array.isArray(layers) || layers.length < 1 || layers.length > 30) return false;
    let totalPoints = 0;
    for (const layer of layers) {
      const allowedLayerKeys = new Set(['tool', 'color', 'width', 'fontSize', 'text', 'rotation', 'points']);
      if (!layer || typeof layer !== 'object' || Array.isArray(layer)
        || Object.keys(layer).some(key => !allowedLayerKeys.has(key))
        || !TEMPLATE_TOOLS.has(layer.tool)
        || !Array.isArray(layer.points) || layer.points.length < 1 || layer.points.length > 200) return false;
      totalPoints += layer.points.length;
      if (totalPoints > 2000) return false;
      if (layer.points.some(point => !point || typeof point !== 'object' || Array.isArray(point)
        || Object.keys(point).some(key => key !== 'x' && key !== 'y')
        || !Number.isFinite(point.x) || !Number.isFinite(point.y)
        || point.x < 0 || point.x > 1000 || point.y < 0 || point.y > 1000)) return false;
      if (layer.color !== undefined && !/^#[0-9a-f]{6}$/i.test(String(layer.color))) return false;
      if (layer.width !== undefined && (!Number.isFinite(layer.width) || layer.width < 0.5 || layer.width > 100)) return false;
      if (layer.fontSize !== undefined && (!Number.isFinite(layer.fontSize) || layer.fontSize < 10 || layer.fontSize > 150)) return false;
      if (layer.text !== undefined && (typeof layer.text !== 'string' || layer.text.length > 120)) return false;
      if (layer.rotation !== undefined && (!Number.isFinite(layer.rotation) || Math.abs(layer.rotation) > Math.PI)) return false;
    }
    return true;
  }

  const CLOUD_PROJECT_CHUNK_CHARS = 180000;
  const CLOUD_PROJECT_MAX_ASSET_CHARS = 4 * 1024 * 1024;
  const CLOUD_PROJECT_MAX_CHUNKS = 24;
  const CLOUD_PROJECT_MAX_STATE_CHARS = 450000;

  function cloudServerTimestamp() {
    const sdk = window.firebase;
    if (!sdk || !sdk.firestore || !sdk.firestore.FieldValue) {
      throw new Error('Cloud backup is unavailable because Firebase is not ready.');
    }
    return sdk.firestore.FieldValue.serverTimestamp();
  }

  async function screenshotCloudHash(value) {
    if (!window.crypto || !window.crypto.subtle || typeof TextEncoder !== 'function') {
      throw new Error('Secure cloud backup needs a supported secure browser context. Your local draft is still available.');
    }
    const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  function screenshotCloudMimeType(value) {
    const match = new RegExp('^data:image/(jpeg|png|webp);base64,', 'i').exec(String(value || ''));
    return match ? match[1].toLowerCase() : '';
  }

  async function uploadScreenshotCloudAsset(db, projectRef, ownerUid, asset) {
    const assetRef = projectRef.collection('assets').doc(asset.id);
    const existing = await assetRef.get();
    if (existing.exists) {
      const saved = existing.data() || {};
      if (saved.ownerUid !== ownerUid || saved.sha256 !== asset.sha256
        || saved.charCount !== asset.data.length || saved.mimeType !== asset.mimeType) {
        throw new Error('A cloud image asset did not match its saved integrity record. The local project was not changed.');
      }
      return asset.id;
    }
    const chunks = [];
    for (let offset = 0; offset < asset.data.length; offset += CLOUD_PROJECT_CHUNK_CHARS) {
      chunks.push(asset.data.slice(offset, offset + CLOUD_PROJECT_CHUNK_CHARS));
    }
    if (!chunks.length || chunks.length > CLOUD_PROJECT_MAX_CHUNKS) {
      throw new Error('This image is too large for the private cloud backup limit. Keep the full project locally or export an editable project file.');
    }
    const batch = db.batch();
    const stamp = cloudServerTimestamp();
    batch.set(assetRef, {
      ownerUid,
      sha256: asset.sha256,
      mimeType: asset.mimeType,
      charCount: asset.data.length,
      chunkCount: chunks.length,
      createdAt: stamp,
      updatedAt: stamp
    });
    chunks.forEach((part, index) => {
      batch.set(assetRef.collection('chunks').doc(String(index).padStart(3, '0')), {
        ownerUid,
        index,
        total: chunks.length,
        data: part
      });
    });
    await batch.commit();
    return asset.id;
  }

  async function readScreenshotCloudAsset(db, projectRef, ownerUid, assetId) {
    if (!assetId) return null;
    const assetRef = projectRef.collection('assets').doc(assetId);
    const metadataSnapshot = await assetRef.get();
    if (!metadataSnapshot.exists) throw new Error('A cloud project image is missing. Your local files have not been changed.');
    const metadata = metadataSnapshot.data() || {};
    if (metadata.ownerUid !== ownerUid || !Number.isSafeInteger(metadata.chunkCount)
      || metadata.chunkCount < 1 || metadata.chunkCount > CLOUD_PROJECT_MAX_CHUNKS
      || !Number.isSafeInteger(metadata.charCount) || metadata.charCount < 1
      || metadata.charCount > CLOUD_PROJECT_MAX_ASSET_CHARS
      || !/^[a-f0-9]{64}$/i.test(String(metadata.sha256 || ''))
      || !['image/jpeg', 'image/png', 'image/webp'].includes(String(metadata.mimeType || ''))) {
      throw new Error('A cloud project image record failed its integrity checks.');
    }
    const snapshot = await assetRef.collection('chunks').orderBy('index', 'asc').get();
    if (snapshot.size !== metadata.chunkCount) throw new Error('A cloud project image is incomplete. Try again after it has synced.');
    let data = '';
    snapshot.docs.forEach((document, index) => {
      const part = document.data() || {};
      if (part.ownerUid !== ownerUid || part.index !== index || part.total !== metadata.chunkCount
        || typeof part.data !== 'string' || part.data.length > CLOUD_PROJECT_CHUNK_CHARS) {
        throw new Error('A cloud project image chunk failed its integrity checks.');
      }
      data += part.data;
    });
    if (data.length !== metadata.charCount || await screenshotCloudHash(data) !== metadata.sha256
      || screenshotCloudMimeType(data) !== metadata.mimeType) {
      throw new Error('A cloud project image failed its integrity check. The incomplete copy was not restored.');
    }
    return data;
  }

  async function saveScreenshotProjectToCloud(db, ownerUid, project) {
    if (!db || typeof ownerUid !== 'string' || !ownerUid || project.ownerUid !== ownerUid) {
      throw new Error('Sign in to the same BECE Hub account before backing up this project.');
    }
    if (!validateScreenshotProject(project)) throw new Error('This editable project is not valid for cloud backup.');
    const imageData = String(project.imageData || '');
    const privacyData = typeof project.privacyBaseData === 'string' ? project.privacyBaseData : '';
    const assetChars = imageData.length + privacyData.length;
    if (assetChars < 1 || assetChars > CLOUD_PROJECT_MAX_ASSET_CHARS) {
      throw new Error('Private cloud backup supports up to 4 MiB of combined image data per project. This project remains available in your local library and can still be exported.');
    }
    const state = {
      version: Number.isSafeInteger(project.version) ? project.version : 0,
      manualSaved: project.manualSaved === true,
      imageWidth: project.imageWidth,
      imageHeight: project.imageHeight,
      sourceMeta: project.sourceMeta || {},
      imageEdits: project.imageEdits || {},
      strokes: Array.isArray(project.strokes) ? project.strokes : [],
      toolSettings: project.toolSettings || {},
      exportSettings: project.exportSettings || {}
    };
    const stateJson = JSON.stringify(state);
    if (stateJson.length > CLOUD_PROJECT_MAX_STATE_CHARS) {
      throw new Error('This project has too many editable layers for the cloud draft limit. Keep editing locally or export the full project file.');
    }
    const projectId = String(project.projectId || '');
    if (!/^shot-[a-z0-9-]{8,80}$/i.test(projectId)) throw new Error('The screenshot project ID is not valid for cloud backup.');
    const sourceHash = await screenshotCloudHash(imageData);
    const privacyHash = privacyData ? await screenshotCloudHash(privacyData) : '';
    const sourceMimeType = screenshotCloudMimeType(imageData);
    const privacyMimeType = privacyData ? screenshotCloudMimeType(privacyData) : '';
    if (!sourceMimeType || (privacyData && !privacyMimeType)) throw new Error('The original or privacy-safe image format is not supported for cloud backup.');
    const sourceAsset = { id: 'asset-' + sourceHash, sha256: sourceHash, mimeType: sourceMimeType, data: imageData };
    const privacyAsset = privacyData
      ? { id: 'asset-' + privacyHash, sha256: privacyHash, mimeType: privacyMimeType, data: privacyData }
      : null;
    const projectRef = db.collection('screenshotProjects').doc(projectId);
    const draftRef = projectRef.collection('drafts').doc('current');
    let baseRevision = 0;
    let cloudOwnerUid = ownerUid;
    await db.runTransaction(async transaction => {
      const existing = await transaction.get(projectRef);
      if (existing.exists) {
        const record = existing.data() || {};
        if (typeof record.ownerUid !== 'string' || !record.ownerUid) {
          throw new Error('This cloud project has no valid owner record.');
        }
        // Firestore rules verify the caller's accepted edit membership. Stored
        // ownership remains the original owner's namespace for all assets.
        cloudOwnerUid = record.ownerUid;
        if (record.syncState === 'uploading' && project.cloudRevision === undefined) {
          baseRevision = Number(record.revision) || 0;
          return;
        }
        if (!Number.isSafeInteger(project.cloudRevision)
          || Number(record.revision) !== project.cloudRevision) {
          const error = new Error('This project has a newer cloud version. Restore the cloud copy before uploading again.');
          error.code = 'PROJECT_CLOUD_CONFLICT';
          throw error;
        }
        baseRevision = Number(record.revision) || 0;
      } else {
        if (Number.isSafeInteger(project.cloudRevision)) {
          const error = new Error('The cloud project was removed. Create a new backup to continue.');
          error.code = 'PROJECT_CLOUD_REMOVED';
          throw error;
        }
        transaction.set(projectRef, {
          ownerUid,
          projectId,
          name: String(project.name || 'Untitled screenshot project').slice(0, 80),
          format: PROJECT_FORMAT,
          schemaVersion: 1,
          visibility: 'private',
          syncState: 'uploading',
          revision: 0,
          assetChars,
          sourceAssetId: '',
          privacyAssetId: '',
          createdAt: cloudServerTimestamp(),
          updatedAt: cloudServerTimestamp()
        });
        baseRevision = 0;
        cloudOwnerUid = ownerUid;
      }
    });
    const uniqueAssets = new Map([[sourceAsset.id, sourceAsset]]);
    if (privacyAsset) uniqueAssets.set(privacyAsset.id, privacyAsset);
    for (const asset of uniqueAssets.values()) {
      await uploadScreenshotCloudAsset(db, projectRef, cloudOwnerUid, asset);
    }
    const stamp = cloudServerTimestamp();
    await db.runTransaction(async transaction => {
      const existing = await transaction.get(projectRef);
      if (!existing.exists) throw new Error('The cloud project record disappeared during upload.');
      const record = existing.data() || {};
      if (record.ownerUid !== cloudOwnerUid) throw new Error('The project owner changed during upload.');
      if (Number(record.revision) !== baseRevision) {
        const error = new Error('This project changed in another tab or device during cloud sync. Restore the latest cloud copy before retrying.');
        error.code = 'PROJECT_CLOUD_CONFLICT';
        throw error;
      }
      transaction.set(draftRef, {
        ownerUid: cloudOwnerUid,
        name: String(project.name || 'Untitled screenshot project').slice(0, 80),
        format: PROJECT_FORMAT,
        schemaVersion: 1,
        version: state.version,
        stateJson,
        updatedAt: stamp
      });
      transaction.update(projectRef, {
        name: String(project.name || 'Untitled screenshot project').slice(0, 80),
        sourceAssetId: sourceAsset.id,
        privacyAssetId: privacyAsset ? privacyAsset.id : '',
        assetChars,
        syncState: 'ready',
        revision: baseRevision + 1,
        updatedAt: stamp
      });
    });
    return baseRevision + 1;
  }
  async function listScreenshotCloudProjects(db, ownerUid) {
    if (!db || !ownerUid) return [];
    const ownSnapshot = await db.collection('screenshotProjects')
      .where('ownerUid', '==', ownerUid)
      .where('syncState', '==', 'ready')
      .orderBy('updatedAt', 'desc')
      .limit(30)
      .get();
    const projects = new Map(ownSnapshot.docs.map(document => [document.id, {
      id: document.id,
      ...document.data(),
      collaboratorRole: 'owner',
      sharedWithMe: false
    }]));
    const memberships = await db.collectionGroup('collaborators')
      .where('uid', '==', ownerUid)
      .where('status', '==', 'active')
      .limit(40)
      .get();
    for (const membership of memberships.docs) {
      const member = membership.data() || {};
      if (!['view', 'edit'].includes(member.role) || !membership.ref.parent.parent) continue;
      const projectRef = membership.ref.parent.parent;
      if (projects.has(projectRef.id)) continue;
      if (member.shareLinkId) {
        try {
          const linkSnapshot = await projectRef.collection('shareLinks').doc(String(member.shareLinkId)).get();
          const link = linkSnapshot.exists ? linkSnapshot.data() || {} : {};
          const expiresAt = link.expiresAt && typeof link.expiresAt.toMillis === 'function'
            ? link.expiresAt.toMillis() : Date.parse(link.expiresAt || '');
          if (!linkSnapshot.exists || link.active !== true || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) continue;
        } catch {
          // Revoked or expired links are deliberately unreadable to recipients.
          continue;
        }
      }
      let snapshot;
      try { snapshot = await projectRef.get(); }
      catch (error) {
        if (error && (error.code === 'permission-denied' || error.code === 'firestore/permission-denied')) continue;
        throw error;
      }
      if (!snapshot.exists) continue;
      const project = snapshot.data() || {};
      if (project.syncState !== 'ready') continue;
      projects.set(projectRef.id, {
        id: projectRef.id,
        ...project,
        collaboratorRole: member.role,
        sharedWithMe: true
      });
    }
    return [...projects.values()].sort((a, b) => {
      const aTime = a.updatedAt && typeof a.updatedAt.toMillis === 'function' ? a.updatedAt.toMillis() : 0;
      const bTime = b.updatedAt && typeof b.updatedAt.toMillis === 'function' ? b.updatedAt.toMillis() : 0;
      return bTime - aTime;
    }).slice(0, 40);
  }

  async function listScreenshotCloudInvitations(db, uid) {
    if (!db || !uid) return [];
    const snapshot = await db.collectionGroup('collaborators')
      .where('uid', '==', uid)
      .where('status', '==', 'pending')
      .limit(30)
      .get();
    const invitations = [];
    for (const invitation of snapshot.docs) {
      const projectRef = invitation.ref.parent.parent;
      if (!projectRef) continue;
      const inviteData = invitation.data() || {};
      invitations.push({
        id: invitation.id,
        projectId: projectRef.id,
        role: inviteData.role,
        ownerUid: inviteData.invitedBy,
        projectName: String(inviteData.projectName || 'Shared screenshot project').slice(0, 80),
        ref: invitation.ref
      });
    }
    return invitations;
  }
  async function restoreScreenshotCloudProject(db, ownerUid, projectId, collaboratorRole = 'owner') {
    const projectRef = db.collection('screenshotProjects').doc(projectId);
    const [projectSnapshot, draftSnapshot] = await Promise.all([
      projectRef.get(),
      projectRef.collection('drafts').doc('current').get()
    ]);
    if (!projectSnapshot.exists || !draftSnapshot.exists) throw new Error('This cloud project does not have a complete saved draft.');
    const record = projectSnapshot.data() || {};
    const draft = draftSnapshot.data() || {};
    // Firestore rules decide whether the signed-in owner or collaborator may read.
    if (typeof record.ownerUid !== 'string' || !record.ownerUid || draft.ownerUid !== record.ownerUid
      || record.syncState !== 'ready' || record.visibility !== 'private'
      || record.format !== PROJECT_FORMAT || draft.format !== PROJECT_FORMAT) {
      throw new Error('This cloud project is not available to the signed-in account.');
    }
    const role = ['view', 'edit'].includes(collaboratorRole) ? collaboratorRole : 'owner';
    const [imageData, privacyBaseData] = await Promise.all([
      readScreenshotCloudAsset(db, projectRef, record.ownerUid, record.sourceAssetId),
      record.privacyAssetId ? readScreenshotCloudAsset(db, projectRef, record.ownerUid, record.privacyAssetId) : Promise.resolve(null)
    ]);
    let state;
    try { state = JSON.parse(draft.stateJson); }
    catch { throw new Error('The cloud project draft could not be decoded.'); }
    const project = {
      ...state,
      format: PROJECT_FORMAT,
      schemaVersion: 1,
      id: createScreenshotProjectId(),
      projectId: record.projectId || projectId,
      version: Number(draft.version) || 0,
      revisionToken: null,
      cloudRevision: Number(record.revision) || 0,
      cloudSyncEnabled: role !== 'view',
      cloudRole: role,
      cloudOwnerUid: record.ownerUid,
      ownerUid,
      name: String(record.name || draft.name || 'Cloud screenshot project').slice(0, 80),
      manualSaved: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      imageData,
      privacyBaseData
    };
    if (!validateScreenshotProject(project)) throw new Error('The restored cloud project did not pass its editable-project validation.');
    return project;
  }
  async function deleteScreenshotCloudProject(db, ownerUid, projectId) {
    const projectRef = db.collection('screenshotProjects').doc(projectId);
    const projectSnapshot = await projectRef.get();
    if (!projectSnapshot.exists || (projectSnapshot.data() || {}).ownerUid !== ownerUid) {
      throw new Error('This cloud project is not available to the signed-in account.');
    }
    const assets = await projectRef.collection('assets').get();
    const deletes = [];
    for (const assetDoc of assets.docs) {
      const chunks = await assetDoc.ref.collection('chunks').get();
      chunks.docs.forEach(chunk => deletes.push(chunk.ref));
      deletes.push(assetDoc.ref);
    }
    const drafts = await projectRef.collection('drafts').get();
    drafts.docs.forEach(draft => deletes.push(draft.ref));
    const collaborators = await projectRef.collection('collaborators').get();
    collaborators.docs.forEach(collaborator => deletes.push(collaborator.ref));
    deletes.push(projectRef);
    for (let start = 0; start < deletes.length; start += 400) {
      const batch = db.batch();
      deletes.slice(start, start + 400).forEach(ref => batch.delete(ref));
      await batch.commit();
    }
  }

  let projectDatabasePromise = null;

  function currentScreenshotProjectOwnerUid() {
    try {
      const sdk = window.firebase;
      const auth = sdk && typeof sdk.auth === 'function' ? sdk.auth() : null;
      const user = auth && auth.currentUser;
      if (user && typeof user.uid === 'string' && user.uid.length > 0) return user.uid.slice(0, 128);
    } catch {}
    return 'local-device-guest';
  }

  function createScreenshotProjectId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return 'shot-' + window.crypto.randomUUID();
    }
    return 'shot-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  function createScreenshotRevisionToken() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return 'rev-' + window.crypto.randomUUID();
    }
    return 'rev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  function openScreenshotProjectDatabase() {
    if (!window.indexedDB) return Promise.reject(new Error('Offline project storage is not available in this browser.'));
    if (projectDatabasePromise) return projectDatabasePromise;
    projectDatabasePromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(PROJECT_DB_NAME, PROJECT_DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(PROJECT_STORE_NAME)) {
          const store = database.createObjectStore(PROJECT_STORE_NAME, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open local project storage.'));
      request.onblocked = () => reject(new Error('Local project storage is busy in another BECE Hub tab. Close the other tab and try again.'));
    }).catch(error => {
      projectDatabasePromise = null;
      throw error;
    });
    return projectDatabasePromise;
  }

  async function putScreenshotProject(project, expectedRevisionToken = null) {
    const database = await openScreenshotProjectDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(PROJECT_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(PROJECT_STORE_NAME);
      const request = store.get(project.id);
      let revisionConflict = false;
      request.onsuccess = () => {
        const existing = request.result;
        const conflict = expectedRevisionToken
          ? (!existing || existing.revisionToken !== expectedRevisionToken)
          : !!existing;
        if (conflict) {
          revisionConflict = true;
          try { transaction.abort(); } catch {}
          return;
        }
        store.put(project);
      };
      request.onerror = () => {
        try { transaction.abort(); } catch {}
      };
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => {
        if (!revisionConflict) reject(transaction.error || new Error('Could not save the local project.'));
      };
      transaction.onabort = () => {
        const error = revisionConflict
          ? Object.assign(new Error('PROJECT_VERSION_CONFLICT'), { code: 'PROJECT_VERSION_CONFLICT' })
          : (transaction.error || new Error('The local project save was cancelled.'));
        reject(error);
      };
    });
  }

  async function getScreenshotProjects() {
    const database = await openScreenshotProjectDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(PROJECT_STORE_NAME, 'readonly');
      const request = transaction.objectStore(PROJECT_STORE_NAME).getAll();
      let result = [];
      request.onsuccess = () => { result = Array.isArray(request.result) ? request.result : []; };
      request.onerror = () => reject(request.error || new Error('Could not read local projects.'));
      transaction.oncomplete = () => {
        const ownerUid = currentScreenshotProjectOwnerUid();
        resolve(result.filter(project => project && project.ownerUid === ownerUid));
      };
      transaction.onerror = () => reject(transaction.error || new Error('Could not read local projects.'));
    });
  }

  async function deleteScreenshotProject(id) {
    if (typeof id !== 'string' || !/^shot-[a-z0-9-]{8,80}$/i.test(id)) {
      throw new Error('That project ID is not valid.');
    }
    const database = await openScreenshotProjectDatabase();
    const ownerUid = currentScreenshotProjectOwnerUid();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(PROJECT_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(PROJECT_STORE_NAME);
      const lookup = store.get(id);
      let ownershipConflict = false;
      lookup.onsuccess = () => {
        const project = lookup.result;
        if (!project || project.ownerUid !== ownerUid) {
          ownershipConflict = true;
          try { transaction.abort(); } catch {}
          return;
        }
        store.delete(id);
      };
      lookup.onerror = () => {
        try { transaction.abort(); } catch {}
      };
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => {
        if (!ownershipConflict) reject(transaction.error || new Error('Could not delete the local project.'));
      };
      transaction.onabort = () => reject(ownershipConflict
        ? new Error('This project is not available in the current player library.')
        : (transaction.error || new Error('The local project delete was cancelled.')));
    });
  }

  function validateScreenshotProject(project) {
    if (!project || typeof project !== 'object' || Array.isArray(project)
      || project.format !== PROJECT_FORMAT || project.schemaVersion !== 1
      || typeof project.id !== 'string' || !/^shot-[a-z0-9-]{8,80}$/i.test(project.id)
      || typeof project.name !== 'string' || project.name.length > 80
      || (project.projectId !== undefined
        && (typeof project.projectId !== 'string' || !/^shot-[a-z0-9-]{8,80}$/i.test(project.projectId)))
      || (project.version !== undefined
        && (!Number.isSafeInteger(project.version) || project.version < 0 || project.version > 10000))
      || (project.revisionToken !== undefined
        && (typeof project.revisionToken !== 'string' || !/^rev-[a-z0-9-]{8,80}$/i.test(project.revisionToken)))
      || typeof project.imageData !== 'string' || project.imageData.length > MAX_PROJECT_DOCUMENT_CHARS
      || !PROJECT_IMAGE_PATTERN.test(project.imageData)
      || !(project.privacyBaseData === null || project.privacyBaseData === undefined
        || (typeof project.privacyBaseData === 'string'
          && project.privacyBaseData.length <= MAX_PROJECT_DOCUMENT_CHARS
          && PROJECT_IMAGE_PATTERN.test(project.privacyBaseData)))) return false;
    if (!Number.isSafeInteger(project.imageWidth) || !Number.isSafeInteger(project.imageHeight)
      || project.imageWidth < 1 || project.imageHeight < 1
      || project.imageWidth > 20000 || project.imageHeight > 20000
      || project.imageWidth * project.imageHeight > 100000000) return false;
    if (!Array.isArray(project.strokes) || project.strokes.length > 3000) return false;
    let totalPoints = 0;
    for (const stroke of project.strokes) {
      if (!stroke || typeof stroke !== 'object' || !PROJECT_TOOLS.has(stroke.tool)
        || !Array.isArray(stroke.points) || stroke.points.length < 1
        || stroke.points.length > 10000) return false;
      totalPoints += stroke.points.length;
      if (totalPoints > 50000) return false;
      if (stroke.points.some(point => !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)
        || Math.abs(point.x) > 20000 || Math.abs(point.y) > 20000)) return false;
      if (stroke.color !== undefined && !/^#[0-9a-f]{6}$/i.test(String(stroke.color))) return false;
      if (stroke.width !== undefined && (!Number.isFinite(stroke.width) || stroke.width < 0.1 || stroke.width > 500)) return false;
      if (stroke.pixelSize !== undefined && (!Number.isFinite(stroke.pixelSize) || stroke.pixelSize < 1 || stroke.pixelSize > 256)) return false;
      if (stroke.text !== undefined && (typeof stroke.text !== 'string' || stroke.text.length > 120)) return false;
      if (stroke.name !== undefined && (typeof stroke.name !== 'string' || stroke.name.length > 80)) return false;
      if (stroke.visible !== undefined && typeof stroke.visible !== 'boolean') return false;
      if (stroke.fontSize !== undefined && (!Number.isFinite(stroke.fontSize) || stroke.fontSize < 10 || stroke.fontSize > 1600)) return false;
      if (stroke.rotation !== undefined && (!Number.isFinite(stroke.rotation)
        || Math.abs(stroke.rotation) > Math.PI
        || ['cover', 'blur', 'pixelate'].includes(stroke.tool))) return false;
    }
    const edits = project.imageEdits;
    if (!edits || typeof edits !== 'object'
      || ![-360,-270,-180,-90,0,90,180,270,360].includes(edits.rotation)
      || typeof edits.flipX !== 'boolean' || typeof edits.flipY !== 'boolean'
      || !Number.isFinite(edits.brightness) || edits.brightness < 50 || edits.brightness > 150
      || !Number.isFinite(edits.contrast) || edits.contrast < 50 || edits.contrast > 150
      || !Number.isFinite(edits.saturation) || edits.saturation < 0 || edits.saturation > 200) return false;
    if (project.sourceMeta && (typeof project.sourceMeta !== 'object'
      || String(project.sourceMeta.screen || '').length > 30
      || String(project.sourceMeta.route || '').length > 120)) return false;
    return true;
  }

  function normalizeProjectImageData(source, image) {
    if (typeof source === 'string' && PROJECT_IMAGE_PATTERN.test(source)) return source;
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Project image data could not be prepared.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  function downloadScreenshotProject(project) {
    if (!validateScreenshotProject(project)) throw new Error('This project is not valid and cannot be exported.');
    const exportProject = { ...project };
    delete exportProject.ownerUid;
    const blob = new Blob([JSON.stringify(exportProject, null, 2)], {
      type: 'application/vnd.becehub.screenshot-project+json'
    });
    if (blob.size > MAX_PROJECT_FILE_BYTES) throw new Error('This project file is too large to export.');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = String(project.name || 'screenshot-project')
      .toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'screenshot-project';
    link.download = safeName + '.beceproject';
    link.href = url;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  let session = null;
  let libraryPromise = null;

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function loadCaptureLibrary() {
    if (typeof window.html2canvas === 'function') return Promise.resolve(window.html2canvas);
    if (libraryPromise) return libraryPromise;
    libraryPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = HTML2CANVAS_URL;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => typeof window.html2canvas === 'function'
        ? resolve(window.html2canvas)
        : reject(new Error('SCREEN_CAPTURE_LIBRARY_UNAVAILABLE'));
      script.onerror = () => reject(new Error('SCREEN_CAPTURE_LIBRARY_UNAVAILABLE'));
      document.head.append(script);
    }).catch(error => {
      libraryPromise = null;
      throw error;
    });
    return libraryPromise;
  }

  function normaliseCaptureCssColours(clonedDocument) {
    if (!clonedDocument || !clonedDocument.documentElement) return;
    const view = clonedDocument.defaultView || window;
    const colourCanvas = clonedDocument.createElement('canvas');
    colourCanvas.width = 1;
    colourCanvas.height = 1;
    const colourContext = colourCanvas.getContext('2d', { willReadFrequently: true });
    if (!colourContext) throw new Error('SCREEN_CAPTURE_COLOUR_NORMALISATION_UNAVAILABLE');

    const colourToRgba = token => {
      colourContext.fillStyle = '#ff00fe';
      const sentinel = colourContext.fillStyle;
      try {
        colourContext.fillStyle = token;
      } catch {
        throw new Error('SCREEN_CAPTURE_COLOUR_NORMALISATION_FAILED');
      }
      if (colourContext.fillStyle === sentinel) {
        throw new Error('SCREEN_CAPTURE_COLOUR_NORMALISATION_FAILED');
      }
      colourContext.clearRect(0, 0, 1, 1);
      colourContext.fillStyle = token;
      colourContext.fillRect(0, 0, 1, 1);
      const pixel = colourContext.getImageData(0, 0, 1, 1).data;
      return 'rgba(' + pixel[0] + ', ' + pixel[1] + ', ' + pixel[2] + ', '
        + Number((pixel[3] / 255).toFixed(3)) + ')';
    };
    const convertValue = value => String(value).replace(/\bcolor\([^()]*\)/gi, colourToRgba);
    const pseudoRules = [];
    let pseudoIndex = 0;

    clonedDocument.querySelectorAll('*').forEach(node => {
      const computed = view.getComputedStyle(node);
      for (let index = 0; index < computed.length; index += 1) {
        const property = computed.item(index);
        const value = computed.getPropertyValue(property);
        if (!/\bcolor\(/i.test(value)) continue;
        const converted = convertValue(value);
        if (converted !== value) node.style.setProperty(property, converted, 'important');
      }

      ['::before', '::after'].forEach(pseudo => {
        const pseudoStyle = view.getComputedStyle(node, pseudo);
        if (!pseudoStyle || !pseudoStyle.length) return;
        const declarations = [];
        for (let index = 0; index < pseudoStyle.length; index += 1) {
          const property = pseudoStyle.item(index);
          const value = pseudoStyle.getPropertyValue(property);
          if (!/\bcolor\(/i.test(value)) continue;
          const converted = convertValue(value);
          if (converted !== value) declarations.push(property + ':' + converted + ' !important');
        }
        if (!declarations.length) return;
        const key = node.getAttribute('data-bece-capture-colour-node')
          || ('capture-colour-' + (++pseudoIndex));
        node.setAttribute('data-bece-capture-colour-node', key);
        pseudoRules.push('[data-bece-capture-colour-node="' + key + '"]' + pseudo
          + '{' + declarations.join(';') + '}');
      });
    });

    if (pseudoRules.length) {
      const style = clonedDocument.createElement('style');
      style.setAttribute('data-bece-capture-colour-normaliser', '');
      style.textContent = pseudoRules.join('\\n');
      (clonedDocument.head || clonedDocument.documentElement).append(style);
    }
  }

  function readFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/i.test(file.type || '')) {
        reject(new Error('Choose a JPG, PNG, WEBP, GIF, AVIF or compatible HEIC/HEIF image.'));
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        reject(new Error('That image is larger than 8 MB. Choose a smaller image.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('The image could not be read.'));
      reader.readAsDataURL(file);
    });
  }

  function loadImage(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('The image could not be opened.'));
      image.src = source;
    });
  }

  async function jpegData(source, maxChars = MAX_IMAGE_CHARS) {
    const image = await loadImage(source);
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    const scales = longest > 1280
      ? [1280 / longest, 1120 / longest, 960 / longest, 800 / longest]
      : [1, 0.9, 0.8];
    let best = '';
    for (const scale of scales) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('Image editing is unavailable in this browser.');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.72, 0.64, 0.56, 0.48, 0.4]) {
        const value = canvas.toDataURL('image/jpeg', quality);
        best = value;
        if (value.length <= maxChars) {
          return { data: value, width: canvas.width, height: canvas.height };
        }
      }
    }
    if (best && best.length <= maxChars + 25000) {
      const smaller = await loadImage(best);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(smaller.naturalWidth * 0.8));
      canvas.height = Math.max(1, Math.round(smaller.naturalHeight * 0.8));
      const context = canvas.getContext('2d', { alpha: false });
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(smaller, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', 0.38);
      if (data.length <= maxChars) return { data, width: canvas.width, height: canvas.height };
    }
    throw new Error('This image is too detailed to attach safely. Use a smaller crop or a lower-resolution screenshot.');
  }

  function drawStroke(ctx, stroke, sourceImage) {
    if (!stroke || !stroke.points || !stroke.points.length || stroke.visible === false) return;
    const points = stroke.points;
    const first = points[0];
    const last = points[points.length - 1];
    const left = Math.min(first.x, last.x);
    const top = Math.min(first.y, last.y);
    const w = Math.max(1, Math.abs(last.x - first.x));
    const h = Math.max(1, Math.abs(last.y - first.y));
    ctx.save();
    const rotation = Number.isFinite(stroke.rotation) ? stroke.rotation : 0;
    if (rotation) {
      let boundLeft = Infinity, boundTop = Infinity, boundRight = -Infinity, boundBottom = -Infinity;
      points.forEach(point => {
        boundLeft = Math.min(boundLeft, point.x); boundTop = Math.min(boundTop, point.y);
        boundRight = Math.max(boundRight, point.x); boundBottom = Math.max(boundBottom, point.y);
      });
      if (stroke.tool === 'text') {
        const fontSize = Math.max(10, Number(stroke.fontSize) || 24);
        ctx.font = '700 ' + fontSize + 'px system-ui, sans-serif';
        const rows = String(stroke.text || '').split(String.fromCharCode(10)).slice(0, 8);
        boundRight = Math.max(boundRight, boundLeft + rows.reduce((maximum, row) =>
          Math.max(maximum, ctx.measureText(row.slice(0, 120)).width), 30));
        boundBottom = Math.max(boundBottom, boundTop + Math.max(fontSize, rows.length * fontSize * 1.25));
      }
      const centerX = (boundLeft + boundRight) / 2, centerY = (boundTop + boundBottom) / 2;
      ctx.translate(centerX, centerY); ctx.rotate(rotation); ctx.translate(-centerX, -centerY);
    }
    ctx.globalAlpha = stroke.tool === 'highlight' ? 0.3 : 1;
    ctx.lineWidth = stroke.width * (stroke.tool === 'highlight' ? 3.4 : 1);
    ctx.strokeStyle = stroke.color || '#e53935';
    ctx.fillStyle = stroke.color || '#e53935';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (stroke.tool === 'pixelate' || stroke.tool === 'blur') {
      if (!sourceImage || w < 2 || h < 2) {
        ctx.restore();
        return;
      }
      ctx.beginPath();
      ctx.rect(left, top, w, h);
      ctx.clip();
      if (stroke.tool === 'blur') {
        ctx.filter = 'blur(' + Math.max(5, Number(stroke.width) * 1.5) + 'px)';
        ctx.drawImage(sourceImage, left, top, w, h, left, top, w, h);
        ctx.filter = 'none';
      } else {
        const block = Math.max(5, Math.min(32, Number(stroke.pixelSize) || 14));
        const small = document.createElement('canvas');
        small.width = Math.max(2, Math.ceil(w / block));
        small.height = Math.max(2, Math.ceil(h / block));
        const smallContext = small.getContext('2d');
        if (smallContext) {
          smallContext.imageSmoothingEnabled = true;
          smallContext.drawImage(sourceImage, left, top, w, h, 0, 0, small.width, small.height);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(small, 0, 0, small.width, small.height, left, top, w, h);
          ctx.imageSmoothingEnabled = true;
        }
      }
    } else if (stroke.tool === 'spotlight') {
      // Dim the full screenshot while leaving an elliptical aperture clear.
      // even-odd fill keeps the focus area transparent without erasing layers.
      const centerX = (first.x + last.x) / 2;
      const centerY = (first.y + last.y) / 2;
      const radiusX = Math.max(12, w / 2);
      const radiusY = Math.max(12, h / 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(0,0,0,0.62)';
      ctx.beginPath();
      ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, Math.PI * 2);
      ctx.fill('evenodd');
      ctx.beginPath();
      ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(2, Number(stroke.width) * 1.4);
      ctx.strokeStyle = stroke.color || '#ffffff';
      ctx.stroke();
    } else if (stroke.tool === 'cover') {
      ctx.globalAlpha = 1;
      ctx.fillStyle = stroke.color || '#111111';
      ctx.fillRect(left, top, w, h);
    } else if (stroke.tool === 'rect') {
      ctx.strokeRect(left, top, w, h);
    } else if (stroke.tool === 'ellipse' || stroke.tool === 'circle') {
      ctx.beginPath();
      ctx.ellipse((first.x + last.x) / 2, (first.y + last.y) / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (stroke.tool === 'line') {
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    } else if (stroke.tool === 'arrow') {
      const angle = Math.atan2(last.y - first.y, last.x - first.x);
      const head = Math.max(12, stroke.width * 5);
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      ctx.lineTo(last.x, last.y);
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(last.x - head * Math.cos(angle - Math.PI / 6), last.y - head * Math.sin(angle - Math.PI / 6));
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(last.x - head * Math.cos(angle + Math.PI / 6), last.y - head * Math.sin(angle + Math.PI / 6));
      ctx.stroke();
    } else if (stroke.tool === 'text') {
      const fontSize = Math.max(10, Number(stroke.fontSize) || 24);
      ctx.globalAlpha = 1;
      ctx.font = '700 ' + fontSize + 'px system-ui, sans-serif';
      ctx.textBaseline = 'top';
      const rows = String(stroke.text || '').split(/\r?\n/).slice(0, 8);
      rows.forEach((row, index) => ctx.fillText(row.slice(0, 120), first.x, first.y + index * fontSize * 1.25, Math.max(40, Number(stroke.maxWidth) || 900)));
    } else {
      if (stroke.tool === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
      if (points.length === 1) ctx.lineTo(first.x + 0.1, first.y + 0.1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function createImageNavigator(viewport, stage, width, height, getMode, onDrawStart, onDrawMove, onDrawEnd, controls = {}) {
    const state = { width, height, fitScale: 1, zoom: 1, panX: 0, panY: 0 };
    const pointers = new Map();
    let interaction = null;
    let gesture = null;
    let resizeObserver = null;
    let lastViewportWidth = 0;
    let lastViewportHeight = 0;

    viewport.style.position = 'relative';
    viewport.style.overflow = 'hidden';
    viewport.style.padding = '0';
    viewport.style.touchAction = 'none';
    viewport.tabIndex = 0;
    stage.style.position = 'absolute';
    stage.style.left = '0';
    stage.style.top = '0';
    stage.style.margin = '0';
    stage.style.transformOrigin = '0 0';
    stage.style.willChange = 'transform';
    stage.style.userSelect = 'none';

    function clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    }
    function viewSize() {
      return { width: Math.max(1, viewport.clientWidth), height: Math.max(1, viewport.clientHeight) };
    }
    function displayScale() {
      return state.fitScale * state.zoom;
    }
    function setControls() {
      if (controls.slider) controls.slider.value = String(Math.round(state.zoom * 100));
      if (controls.readout) controls.readout.textContent = Math.round(state.zoom * 100) + '%';
    }
    function clampPan() {
      const size = viewSize();
      const scale = displayScale();
      const displayWidth = state.width * scale;
      const displayHeight = state.height * scale;
      const minVisible = Math.min(56, Math.max(18, Math.min(size.width, size.height) * 0.14));
      state.panX = clamp(state.panX, minVisible - displayWidth, size.width - minVisible);
      state.panY = clamp(state.panY, minVisible - displayHeight, size.height - minVisible);
    }
    function render() {
      clampPan();
      const scale = displayScale();
      stage.style.width = state.width + 'px';
      stage.style.height = state.height + 'px';
      stage.style.transform = 'translate3d(' + state.panX + 'px,' + state.panY + 'px,0) scale(' + scale + ')';
      setControls();
    }
    function fitScaleFor(size) {
      const availableWidth = Math.max(1, size.width - 24);
      const availableHeight = Math.max(1, size.height - 24);
      return Math.max(0.01, Math.min(1, availableWidth / state.width, availableHeight / state.height));
    }
    function fit() {
      const size = viewSize();
      lastViewportWidth = size.width;
      lastViewportHeight = size.height;
      state.fitScale = fitScaleFor(size);
      state.zoom = 1;
      state.panX = (size.width - state.width * state.fitScale) / 2;
      state.panY = (size.height - state.height * state.fitScale) / 2;
      render();
    }
    function resizeViewport() {
      const size = viewSize();
      if (Math.abs(size.width - lastViewportWidth) < 1 && Math.abs(size.height - lastViewportHeight) < 1) return;
      const previousWidth = lastViewportWidth || size.width;
      const previousHeight = lastViewportHeight || size.height;
      const previousScale = Math.max(0.01, displayScale());
      const imageAtCenterX = (previousWidth / 2 - state.panX) / previousScale;
      const imageAtCenterY = (previousHeight / 2 - state.panY) / previousScale;
      state.fitScale = fitScaleFor(size);
      const nextScale = displayScale();
      state.panX = size.width / 2 - imageAtCenterX * nextScale;
      state.panY = size.height / 2 - imageAtCenterY * nextScale;
      lastViewportWidth = size.width;
      lastViewportHeight = size.height;
      render();
    }
    function pointInViewport(event) {
      const rect = viewport.getBoundingClientRect();
      return {
        x: event.clientX - rect.left - viewport.clientLeft,
        y: event.clientY - rect.top - viewport.clientTop
      };
    }
    function imagePoint(event) {
      // Use the rendered stage bounds as the source of truth for pointer mapping.
      // This keeps drawing aligned with the actual CSS transform at fractional
      // responsive viewport sizes, even if a ResizeObserver update occurs.
      const rect = stage.getBoundingClientRect();
      const scaleX = rect.width / Math.max(1, state.width);
      const scaleY = rect.height / Math.max(1, state.height);
      let point;
      if (!(scaleX > 0) || !(scaleY > 0)) {
        const position = pointInViewport(event);
        const scale = Math.max(0.0001, displayScale());
        point = {
          x: (position.x - state.panX) / scale,
          y: (position.y - state.panY) / scale
        };
      } else {
        point = {
          x: (event.clientX - rect.left) / scaleX,
          y: (event.clientY - rect.top) / scaleY
        };
      }
      return typeof controls.mapPoint === 'function' ? controls.mapPoint(event, point) : point;
    }
    function zoomTo(nextZoom, anchor) {
      const size = viewSize();
      const center = anchor || { x: size.width / 2, y: size.height / 2 };
      const oldScale = displayScale();
      const imageX = (center.x - state.panX) / oldScale;
      const imageY = (center.y - state.panY) / oldScale;
      state.zoom = clamp(nextZoom, 0.25, 4);
      const nextScale = displayScale();
      state.panX = center.x - imageX * nextScale;
      state.panY = center.y - imageY * nextScale;
      render();
    }
    function setImage(nextWidth, nextHeight) {
      state.width = Math.max(1, Number(nextWidth) || 1);
      state.height = Math.max(1, Number(nextHeight) || 1);
      fit();
    }
    function beginGesture() {
      const pair = Array.from(pointers.values()).slice(0, 2);
      if (pair.length < 2) return;
      const center = { x: (pair[0].x + pair[1].x) / 2, y: (pair[0].y + pair[1].y) / 2 };
      const dx = pair[1].x - pair[0].x;
      const dy = pair[1].y - pair[0].y;
      const scale = displayScale();
      gesture = {
        distance: Math.max(1, Math.hypot(dx, dy)),
        zoom: state.zoom,
        anchorX: (center.x - state.panX) / scale,
        anchorY: (center.y - state.panY) / scale
      };
      interaction = null;
      viewport.classList.add('is-dragging');
    }
    function updateGesture() {
      const pair = Array.from(pointers.values()).slice(0, 2);
      if (pair.length < 2 || !gesture) return;
      const center = { x: (pair[0].x + pair[1].x) / 2, y: (pair[0].y + pair[1].y) / 2 };
      const dx = pair[1].x - pair[0].x;
      const dy = pair[1].y - pair[0].y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      state.zoom = clamp(gesture.zoom * distance / gesture.distance, 0.25, 4);
      const scale = displayScale();
      state.panX = center.x - gesture.anchorX * scale;
      state.panY = center.y - gesture.anchorY * scale;
      render();
    }
    function pointerDown(event) {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, type: event.pointerType });
      try { viewport.setPointerCapture(event.pointerId); } catch {}
      if (pointers.size >= 2) {
        if (interaction && interaction.type === 'draw' && onDrawEnd) onDrawEnd(event);
        if (interaction && interaction.type === 'move-layer' && controls.finishLayerMove) controls.finishLayerMove(interaction);
        if (interaction && (interaction.type === 'resize-layer' || interaction.type === 'rotate-layer')
          && controls.finishLayerTransform) controls.finishLayerTransform(interaction);
        viewport.classList.remove('is-moving-layer', 'is-transforming-layer');
        beginGesture();
        return;
      }
      if (getMode() === 'move') {
        const point = imagePoint(event);
        const transformHandle = typeof controls.hitTestTransformHandle === 'function'
          ? controls.hitTestTransformHandle(point, displayScale()) : null;
        if (transformHandle) {
          interaction = {
            ...transformHandle, id: event.pointerId, startPoint: point,
            historyBefore: typeof controls.captureHistoryState === 'function' ? controls.captureHistoryState() : null
          };
          viewport.classList.add('is-transforming-layer');
          return;
        }
        const pointBounds = typeof controls.pointBounds === 'function'
          ? controls.pointBounds()
          : { width: state.width, height: state.height };
        const insideImage = point.x >= 0 && point.y >= 0
          && point.x <= pointBounds.width && point.y <= pointBounds.height;
        const target = insideImage && typeof controls.selectLayerAtPoint === 'function'
          ? controls.selectLayerAtPoint(event, point, displayScale())
          : null;
        if (target && target.id !== undefined && target.id !== null) {
          interaction = {
            type: target.locked
              || (typeof controls.getTransformMode === 'function' && controls.getTransformMode() !== 'move')
              ? 'select-layer' : 'move-layer',
            id: event.pointerId,
            layerId: target.id,
            startPoint: point,
            startPoints: Array.isArray(target.points)
              ? target.points.map(item => ({ x: item.x, y: item.y }))
              : [],
            historyBefore: typeof controls.captureHistoryState === 'function' ? controls.captureHistoryState() : null,
            moved: false
          };
          if (!target.locked) viewport.classList.add('is-moving-layer');
          return;
        }
        if (typeof controls.clearLayerSelection === 'function') controls.clearLayerSelection();
        interaction = {
          type: 'pan',
          id: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          panX: state.panX,
          panY: state.panY
        };
        viewport.classList.add('is-dragging');
      } else {
        const point = imagePoint(event);
        // mapPoint may convert from the rotated artboard back into the source
        // screenshot's intrinsic pixel space. Pan/zoom uses oriented dimensions,
        // but the drawing canvas still uses the source image dimensions.
        const pointBounds = typeof controls.pointBounds === 'function'
          ? controls.pointBounds()
          : { width: state.width, height: state.height };
        if (point.x < 0 || point.y < 0 || point.x > pointBounds.width || point.y > pointBounds.height) return;
        interaction = { type: 'draw', id: event.pointerId };
        if (onDrawStart && onDrawStart(event, point, displayScale()) === false) interaction = null;
      }
    }
    function pointerMove(event) {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, type: event.pointerType });
      if (pointers.size >= 2 && gesture) {
        event.preventDefault();
        updateGesture();
        return;
      }
      if (!interaction || interaction.id !== event.pointerId) return;
      event.preventDefault();
      if (interaction.type === 'pan') {
        state.panX = interaction.panX + event.clientX - interaction.startX;
        state.panY = interaction.panY + event.clientY - interaction.startY;
        render();
      } else if (interaction.type === 'move-layer' && typeof controls.moveSelectedLayer === 'function') {
        const point = imagePoint(event);
        if (Math.hypot(point.x - interaction.startPoint.x, point.y - interaction.startPoint.y) > 0.5) {
          interaction.moved = true;
          controls.moveSelectedLayer(interaction, point);
        }
      } else if ((interaction.type === 'resize-layer' || interaction.type === 'rotate-layer')
        && typeof controls.transformSelectedLayer === 'function') {
        const point = imagePoint(event);
        if (Math.hypot(point.x - interaction.startPoint.x, point.y - interaction.startPoint.y) > 0.5) {
          controls.transformSelectedLayer(interaction, point);
        }
      } else if (interaction.type === 'draw' && onDrawMove) {
        onDrawMove(event, imagePoint(event), displayScale());
      }
    }
    function pointerFinish(event) {
      if (!pointers.has(event.pointerId)) return;
      const wasGesture = !!gesture;
      const finished = interaction;
      pointers.delete(event.pointerId);
      if (wasGesture) {
        if (pointers.size >= 2) beginGesture();
        else {
          gesture = null;
          interaction = null;
          if (pointers.size === 1 && getMode() === 'move') {
            const remaining = Array.from(pointers.entries())[0];
            interaction = {
              type: 'pan', id: remaining[0],
              startX: remaining[1].x, startY: remaining[1].y,
              panX: state.panX, panY: state.panY
            };
          }
        }
      } else if (finished && finished.id === event.pointerId) {
        interaction = null;
        if (finished.type === 'draw' && onDrawEnd) onDrawEnd(event);
        else if (finished.type === 'move-layer' && controls.finishLayerMove) controls.finishLayerMove(finished);
        else if ((finished.type === 'resize-layer' || finished.type === 'rotate-layer')
          && controls.finishLayerTransform) controls.finishLayerTransform(finished);
      }
      if (!pointers.size) {
        gesture = null;
        interaction = null;
        viewport.classList.remove('is-dragging', 'is-moving-layer', 'is-transforming-layer');
      }
    }

    viewport.addEventListener('pointerdown', pointerDown);
    viewport.addEventListener('pointermove', pointerMove);
    viewport.addEventListener('pointerup', pointerFinish);
    viewport.addEventListener('pointercancel', pointerFinish);
    viewport.addEventListener('wheel', event => {
      event.preventDefault();
      const point = pointInViewport(event);
      zoomTo(state.zoom * Math.exp(-event.deltaY * 0.0015), point);
    }, { passive: false });

    if (controls.slider) {
      controls.slider.min = '25';
      controls.slider.max = '400';
      controls.slider.step = '5';
      controls.slider.value = '100';
      controls.slider.addEventListener('input', () => zoomTo(Number(controls.slider.value) / 100));
    }
    if (controls.zoomIn) controls.zoomIn.addEventListener('click', () => zoomTo(state.zoom * 1.2));
    if (controls.zoomOut) controls.zoomOut.addEventListener('click', () => zoomTo(state.zoom / 1.2));
    if (controls.fit) controls.fit.addEventListener('click', fit);

    if (typeof ResizeObserver === 'function') {
      // A late first ResizeObserver notification must not reset a pinch or drag
      // that has already started. Recalculate the fit scale while preserving
      // the user's zoom factor and the image point at the viewport centre.
      resizeObserver = new ResizeObserver(() => resizeViewport());
      resizeObserver.observe(viewport);
    } else {
      window.addEventListener('resize', resizeViewport);
    }
    setImage(width, height);
    return {
      fit,
      setImage,
      zoomTo,
      getScale: displayScale,
      destroy() {
        if (resizeObserver) resizeObserver.disconnect();
        else window.removeEventListener('resize', resizeViewport);
        viewport.removeEventListener('pointerdown', pointerDown);
        viewport.removeEventListener('pointermove', pointerMove);
        viewport.removeEventListener('pointerup', pointerFinish);
        viewport.removeEventListener('pointercancel', pointerFinish);
      }
    };
  }

  function openEditor(source, onDone, onCancel, sourceMeta = {}, editorOptions = {}) {
    Promise.all([
      loadImage(source),
      editorOptions.privacyBaseData ? loadImage(editorOptions.privacyBaseData) : Promise.resolve(null)
    ]).then(([image, privacyBaseImage]) => {
      const overlay = el('section', 'bug-editor-overlay bug-studio-overlay');
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', 'BECE screenshot studio');
      overlay.setAttribute('data-bug-capture-ignore', '');

      const shell = el('div', 'bug-editor-shell bug-studio-shell');
      const header = el('header', 'bug-editor-header bug-studio-header');
      const brand = el('div', 'bug-studio-brand');
      const brandIcon = el('span', 'bug-studio-brand-icon', '✦');
      const heading = el('div', 'bug-editor-heading');
      heading.append(
        el('strong', '', 'Screenshot Studio'),
        el('span', '', 'Edit, mark, crop and protect your screenshot before attaching it.')
      );
      brand.append(brandIcon, heading);
      const headerActions = el('div', 'bug-studio-header-actions');
      const studioIconPaths = Object.freeze({
        projects: ['M3 5.5h18v15H3z', 'M7 5.5V3h10v2.5', 'M7 10h10', 'M7 14h7'],
        templates: ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
        undo: ['M9 14 4 9l5-5', 'M4 9h9a7 7 0 0 1 7 7v3'],
        redo: ['m15 14 5-5-5-5', 'M20 9h-9a7 7 0 0 0-7 7v3'],
        essentials: ['M4 18.5 5.5 14 16 3.5a2.1 2.1 0 0 1 3 3L8.5 17z', 'm14.5 5 4.5 4.5', 'M4 21h16'],
        privacy: ['M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z', 'm9 12 2 2 4-4'],
        focus: ['M4 9V4h5', 'M15 4h5v5', 'M20 15v5h-5', 'M9 20H4v-5', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'],
        move: ['M12 2v20', 'M2 12h20', 'm8 6 4-4 4 4', 'm8 18 4 4 4-4', 'm6 8-4 4 4 4', 'm18 8 4 4-4 4'],
        pen: ['m4 20 4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11z', 'm14.5 6.5 3 3', 'M4 20h6'],
        highlight: ['m5 16 9-9 5 5-9 9H5z', 'm12 9 5 5', 'M4 20h15'],
        arrow: ['M4 18 19 5', 'm10 5 9 0 0 9'],
        line: ['M4 20 20 4', 'M4 16v4h4', 'M16 4h4v4'],
        rect: ['M4 5h16v14H4z'],
        ellipse: ['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z'],
        text: ['M4 5h16', 'M12 5v14', 'M8 19h8'],
        blur: ['M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6z', 'M12 10v4', 'M10 12h4'],
        pixelate: ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
        cover: ['M12 3 20 6v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z', 'M8 12h8'],
        eraser: ['m4 15 9-10a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3l-7 7H8z', 'm11 9 7 7', 'M13 19h7'],
        crop: ['M7 3v14a3 3 0 0 0 3 3h11', 'M3 7h14a3 3 0 0 1 3 3v11'],
        spotlight: ['M12 3v3', 'M12 18v3', 'M3 12h3', 'M18 12h3', 'M7 7l2 2', 'm15 15 2 2', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'],
        close: ['M6 6l12 12', 'M18 6 6 18'],
        rotateLeft: ['M4 10H1l4-4 4 4H6v2a6 6 0 0 0 10.2 4.2', 'M4 14v-2'],
        rotateRight: ['M20 10h3l-4-4-4 4h3v2a6 6 0 0 1-10.2 4.2', 'M20 14v-2'],
        flipHorizontal: ['M12 3v18', 'M4 7v10l6-5z', 'M20 7v10l-6-5z'],
        flipVertical: ['M3 12h18', 'M7 4h10l-5 6z', 'M7 20h10l-5-6z'],
        reset: ['M20 7v5h-5', 'M4 17v-5h5', 'M5 9a7.5 7.5 0 0 1 13-2l2 2', 'M4 15l2 2a7.5 7.5 0 0 0 13-2'],
        zoomOut: ['M5 12h14'], zoomIn: ['M12 5v14', 'M5 12h14'],
        fit: ['M8 3H3v5', 'M16 3h5v5', 'M3 16v5h5', 'M21 16v5h-5'],
        clear: ['M4 7h16', 'M9 7V4h6v3', 'm6 7 1 14h10l1-14', 'M10 11v6', 'M14 11v6'],
        layers: ['m12 3 9 5-9 5-9-5 9-5', 'M3 12l9 5 9-5', 'M3 16l9 5 9-5'],
        edit: ['m4 20 4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16z', 'm14.5 6.5 3 3', 'M4 20h6'],
        eye: ['M2.5 12s3.3-7 9.5-7 9.5 7 9.5 7-3.3 7-9.5 7-9.5-7-9.5-7z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
        eyeOff: ['m3 3 18 18', 'M10.6 10.6a2 2 0 0 0 2.8 2.8', 'M9.9 5.2A10.8 10.8 0 0 1 12 5c5.2 0 8.5 4.2 9.5 7-.4 1.1-1.2 2.4-2.4 3.6', 'M6.2 6.2C3.9 7.7 2.8 9.9 2.5 12c.4 1.1 1.2 2.5 2.5 3.8A10.2 10.2 0 0 0 12 19c1 0 2-.2 2.9-.5'],
        lock: ['M5 10h14v11H5z', 'M8 10V7a4 4 0 0 1 8 0v3'],
        chevronUp: ['m6 15 6-6 6 6'], chevronDown: ['m6 9 6 6 6-6'],
        download: ['M12 3v12', 'm7 10 5 5 5-5', 'M4 17v4h16v-4'],
        copy: ['M8 8h12v13H8z', 'M4 16H3V3h13v2'], check: ['m5 12 4 4 10-10'],
        adjust: ['M4 7h10', 'M18 7h2', 'M14 4v6', 'M4 17h2', 'M10 17h10', 'M7 14v6'],
        export: ['M12 3v12', 'm7 10 5 5 5-5', 'M4 18v3h16v-3'],
        more: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
        resize: ['M4 4h7v7H4z', 'M13 13h7v7h-7z', 'M13 4h7v7', 'M4 13v7h7'],
        width: ['M3 12h18', 'm7 8-4 4 4 4', 'm17 8 4 4-4 4'],
        height: ['M12 3v18', 'm8 7 4-4 4 4', 'm8 17 4 4 4-4'],
        aspect: ['M4 4h16v16H4z', 'm7 17 10-10'],
        brightness: ['M12 3v2', 'M12 19v2', 'M3 12h2', 'M19 12h2', 'm5.6 5.6 1.4 1.4', 'm17 17 1.4 1.4', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'],
        contrast: ['M12 3a9 9 0 1 0 0 18z', 'M12 3v18'],
        saturation: ['M12 3s-6.5 7-6.5 11a6.5 6.5 0 0 0 13 0c0-4-6.5-11-6.5-11z', 'M9 15a3 3 0 0 0 3 3'],
        info: ['M12 11v5', 'M12 7h.01', 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z']
      });
      const makeStudioIcon = key => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '1.8');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        svg.classList.add('bug-studio-tool-icon');
        svg.dataset.studioIcon = key;
        (studioIconPaths[key] || []).forEach(d => {
          const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          path.setAttribute('d', d);
          svg.append(path);
        });
        return svg;
      };
      const setStudioButtonFace = (button, iconName, label) => {
        button.replaceChildren(makeStudioIcon(iconName), el('span', 'bug-studio-action-label', label));
        button.classList.add('bug-studio-icon-button');
        button.dataset.studioIcon = iconName;
        button.title = label;
        button.setAttribute('aria-label', label);
        return button;
      };
      const updateStudioButtonLabel = (button, label) => {
        const textNode = button.querySelector('.bug-studio-action-label');
        if (textNode) textNode.textContent = label;
        else button.textContent = label;
        button.title = label;
        button.setAttribute('aria-label', label);
      };
      const animateStudioButton = (button, motionName) => {
        if (!button) return;
        button.dataset.studioMotion = motionName || button.dataset.studioIcon || 'tap';
        button.classList.remove('is-animating');
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        void button.offsetWidth;
        button.classList.add('is-animating');
      };
      const resolution = el('span', 'bug-studio-resolution', image.naturalWidth + ' × ' + image.naturalHeight);
      const projectLibraryButton = el('button', 'bug-studio-projects-button', 'Projects');
      projectLibraryButton.replaceChildren(makeStudioIcon('projects'), el('span', 'bug-studio-header-label', 'Projects'));
      projectLibraryButton.type = 'button';
      projectLibraryButton.setAttribute('aria-label', 'Open saved screenshots');
      projectLibraryButton.title = 'Saved screenshots';
      const templatesButton = el('button', 'bug-studio-templates-button', 'Templates');
      templatesButton.type = 'button';
      templatesButton.replaceChildren(makeStudioIcon('templates'), el('span', 'bug-studio-header-label', 'Templates'));
      templatesButton.setAttribute('aria-label', 'Open screenshot templates');
      templatesButton.title = 'Screenshot templates';
      const mobileEditor = !!(window.matchMedia && window.matchMedia('(max-width:700px)').matches);
      const close = setStudioButtonFace(el('button', 'bug-editor-close'), 'close', 'Close');
      close.type = 'button';
      close.setAttribute('aria-label', 'Close screenshot editor');
      close.title = 'Close screenshot editor';
      close.addEventListener('click', () => animateStudioButton(close, 'tap'));
      headerActions.append(resolution, projectLibraryButton, templatesButton, close);
      header.append(brand, headerActions);

      const tools = [
        ['move', 'Move', 'Select, move, resize and rotate annotations'],
        ['pen', 'Pen', 'Freehand pen'],
        ['highlight', 'Highlight', 'Transparent highlighter'],
        ['arrow', 'Arrow', 'Point to a detail'],
        ['line', 'Line', 'Straight line'],
        ['rect', 'Rectangle', 'Rectangle outline'],
        ['ellipse', 'Circle', 'Circle or ellipse outline'],
        ['spotlight', 'Spotlight', 'Dim the screenshot outside a focused area'],
        ['text', 'Text', 'Add a text label'],
        ['blur', 'Blur', 'Blur private details'],
        ['pixelate', 'Pixelate', 'Pixelate private details'],
        ['cover', 'Cover', 'Opaque privacy cover'],
        ['eraser', 'Eraser', 'Erase annotation marks'],
        ['crop', 'Crop', 'Choose an export crop']
      ];
      let currentTool = mobileEditor ? 'pen' : 'move';
      let selectedLayerId = null;
      let activeTransformMode = 'move';
      let redrawSelectionOverlay = () => {};
      let nextLayerId = 1;
      const toolButtons = new Map();
      const toolbar = el('div', 'bug-editor-toolbar bug-studio-tools');
      const toolGroups = [
        ['Essentials', ['move', 'pen', 'highlight', 'arrow', 'line', 'rect', 'ellipse', 'text']],
        ['Privacy', ['blur', 'pixelate', 'cover', 'eraser']],
        ['Focus & frame', ['spotlight', 'crop']]
      ];
      toolGroups.forEach(([groupName, keys]) => {
        const group = el('div', 'bug-studio-tool-group');
        const groupKey = groupName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        group.dataset.group = groupKey;
        group.dataset.expanded = groupName === 'Essentials' ? 'true' : 'false';
        group.append(el('span', 'bug-studio-tool-group-title', groupName));
        const groupToggle = el('button', 'bug-studio-tool-group-toggle');
        const groupLabel = el('span', 'bug-studio-group-label', groupName);
        const groupIcon = makeStudioIcon(groupKey === 'essentials' ? 'essentials'
          : groupKey === 'privacy' ? 'privacy' : 'focus');
        groupToggle.replaceChildren(groupIcon, groupLabel);
        groupToggle.type = 'button';
        groupToggle.setAttribute('aria-expanded', String(group.dataset.expanded === 'true'));
        groupToggle.setAttribute('aria-label', (group.dataset.expanded === 'true' ? 'Selected ' : 'Show ') + groupName + ' tools');
        groupToggle.addEventListener('click', () => {
          if (!mobileEditor) return;
          toolbar.querySelectorAll('.bug-studio-tool-group').forEach(other => {
            const selected = other === group;
            other.dataset.expanded = String(selected);
            const toggle = other.querySelector('.bug-studio-tool-group-toggle');
            if (toggle) {
              toggle.setAttribute('aria-expanded', String(selected));
              toggle.setAttribute('aria-label', (selected ? 'Selected ' : 'Show ')
                + (other.dataset.group || 'tool') + ' tools');
            }
          });
          toolbar.dataset.expandedGroup = groupKey;
          shell.dataset.activeToolGroup = groupKey;
          if (!keys.includes(currentTool)) {
            const defaultButton = toolButtons.get(keys[0]);
            if (defaultButton) defaultButton.click();
          }
        });
        const buttons = el('div', 'bug-studio-tool-buttons');
        tools.filter(item => keys.includes(item[0])).forEach(([key, label, description]) => {
          const button = el('button', 'bug-tool-button bug-studio-tool-button');
          button.replaceChildren(makeStudioIcon(key), el('span', 'bug-studio-tool-label', label));
          button.type = 'button';
          button.dataset.tool = key;
          button.title = description;
          button.setAttribute('aria-label', label + ': ' + description);
          button.setAttribute('aria-pressed', String(key === currentTool));
          button.addEventListener('click', () => {
            animateStudioButton(button, 'tap');
            currentTool = key;
            groupLabel.textContent = groupName;
            groupToggle.setAttribute('aria-label', 'Selected ' + groupName + ' tools');
            toolButtons.forEach((node, name) => node.setAttribute('aria-pressed', String(name === key)));
            viewport.dataset.navigationMode = key;
            help.textContent = description + (key === 'move'
              ? '. Tap a mark to select it. Drag inside to move, a corner handle to resize, or the purple handle above it to rotate. Drag empty space to pan; pinch to zoom.'
              : '. Draw on the image. Two fingers still pan and zoom.');
            textInput.disabled = key !== 'text';
            fontSize.disabled = key !== 'text';
            if (key === 'cover') {
              colour.value = '#111827';
              help.textContent = 'Privacy cover: drag over names, emails, account details or private messages. Covers are permanently applied to both saved copies.';
            }
            if (key === 'blur' || key === 'pixelate') {
              help.textContent = description + '. These privacy effects are baked into both the private-safe copy and the marked-up copy.';
            }
            if (key === 'crop') help.textContent = 'Crop: drag a rectangle around the area to keep. The crop is applied when you use the screenshot.';
            options.hidden = !['pen', 'highlight', 'arrow', 'line', 'rect', 'ellipse', 'text'].includes(key);
            textLabel.hidden = key !== 'text';
            fontLabel.hidden = key !== 'text';
          });
          toolButtons.set(key, button);
          buttons.append(button);
        });
        group.append(groupToggle, buttons);
        toolbar.append(group);
      });
      toolbar.dataset.expandedGroup = 'essentials';
      shell.dataset.activeToolGroup = 'essentials';

      const options = el('div', 'bug-editor-options bug-studio-options');
      const colourLabel = el('label', 'bug-editor-control bug-studio-option', 'Colour');
      const colour = document.createElement('input');
      colour.type = 'color';
      colour.value = '#e53935';
      colour.setAttribute('aria-label', 'Annotation colour');
      colourLabel.append(colour);
      const widthLabel = el('label', 'bug-editor-control bug-studio-option', 'Brush size');
      const width = document.createElement('input');
      width.type = 'range';
      width.min = '2';
      width.max = '30';
      width.value = '7';
      width.setAttribute('aria-label', 'Brush size');
      widthLabel.append(width);
      const textLabel = el('label', 'bug-editor-control bug-studio-text-option', 'Text to insert');
      const textInput = document.createElement('input');
      textInput.type = 'text';
      textInput.maxLength = 120;
      textInput.placeholder = 'Type a label, then tap the image';
      textInput.setAttribute('aria-label', 'Text to insert');
      textInput.disabled = true;
      textLabel.append(textInput);
      const fontLabel = el('label', 'bug-editor-control bug-studio-font-option', 'Text size');
      const fontSize = document.createElement('input');
      fontSize.type = 'range';
      fontSize.min = '14';
      fontSize.max = '64';
      fontSize.value = '28';
      fontSize.setAttribute('aria-label', 'Text size');
      fontSize.disabled = true;
      fontLabel.append(fontSize);
      options.append(colourLabel, widthLabel, textLabel, fontLabel);
      options.hidden = !['pen', 'highlight', 'arrow', 'line', 'rect', 'ellipse', 'text'].includes(currentTool);
      textLabel.hidden = true;
      fontLabel.hidden = true;

      const imageControls = el('section', 'bug-studio-adjustments');
      imageControls.hidden = true;
      imageControls.setAttribute('aria-label', 'Image adjustment controls');
      const orientationRow = el('div', 'bug-studio-adjustment-row bug-studio-orientation-row');
      orientationRow.setAttribute('aria-label', 'Rotate, flip and reset image');
      const rotateGroup = el('div', 'bug-studio-transform-group bug-studio-rotate-group');
      rotateGroup.append(el('span', 'bug-studio-transform-heading', 'Rotate'));
      const rotateLeft = setStudioButtonFace(el('button', 'bug-tool-button'), 'rotateLeft', 'Rotate −90°');
      const rotateRight = setStudioButtonFace(el('button', 'bug-tool-button'), 'rotateRight', 'Rotate +90°');
      const flipGroup = el('div', 'bug-studio-transform-group bug-studio-flip-group');
      flipGroup.append(el('span', 'bug-studio-transform-heading', 'Flip'));
      const flipHorizontal = setStudioButtonFace(el('button', 'bug-tool-button'), 'flipHorizontal', 'Flip horizontal');
      const flipVertical = setStudioButtonFace(el('button', 'bug-tool-button'), 'flipVertical', 'Flip vertical');
      const resetGroup = el('div', 'bug-studio-transform-group bug-studio-transform-reset');
      resetGroup.append(el('span', 'bug-studio-transform-heading', 'Reset'));
      const resetImageEdits = setStudioButtonFace(el('button', 'bug-tool-button'), 'reset', 'Reset image');
      [rotateLeft, rotateRight, flipHorizontal, flipVertical, resetImageEdits]
        .forEach(button => { button.type = 'button'; });
      rotateGroup.append(rotateLeft, rotateRight);
      flipGroup.append(flipHorizontal, flipVertical);
      resetGroup.append(resetImageEdits);
      orientationRow.append(rotateGroup, flipGroup, resetGroup);
      rotateLeft.addEventListener('click', () => animateStudioButton(rotateLeft, 'rotateLeft'));
      rotateRight.addEventListener('click', () => animateStudioButton(rotateRight, 'rotateRight'));
      flipHorizontal.addEventListener('click', () => animateStudioButton(flipHorizontal, 'flipHorizontal'));
      flipVertical.addEventListener('click', () => animateStudioButton(flipVertical, 'flipVertical'));
      resetImageEdits.addEventListener('click', () => animateStudioButton(resetImageEdits, 'reset'));

      const filterRow = el('div', 'bug-studio-filter-row');
      const makeFilterControl = (labelText, min, max, value, ariaLabel) => {
        const label = el('label', 'bug-editor-control bug-studio-adjustment-control', el('span', 'bug-studio-adjustment-label-text', labelText));
        const adjustmentIcon = ariaLabel === 'Image brightness' ? 'brightness'
          : (ariaLabel === 'Image contrast' ? 'contrast' : 'saturation');
        label.prepend(makeStudioIcon(adjustmentIcon));
        const input = document.createElement('input');
        input.type = 'range';
        input.min = String(min);
        input.max = String(max);
        input.step = '5';
        input.value = String(value);
        input.setAttribute('aria-label', ariaLabel);
        const readout = el('output', 'bug-studio-adjustment-value', value + '%');
        label.append(readout, input);
        input.addEventListener('input', () => {
          if (!suppressInspectorHistory) beginInspectorHistory();
          readout.textContent = input.value + '%';
          if (ariaLabel === 'Image brightness') imageEdits.brightness = Number(input.value);
          if (ariaLabel === 'Image contrast') imageEdits.contrast = Number(input.value);
          if (ariaLabel === 'Image saturation') imageEdits.saturation = Number(input.value);
          updateImagePreview();
        });
        filterRow.append(label);
        return input;
      };
      const brightnessInput = makeFilterControl('Brightness', 50, 150, 100, 'Image brightness');
      const contrastInput = makeFilterControl('Contrast', 50, 150, 100, 'Image contrast');
      const saturationInput = makeFilterControl('Saturation', 0, 200, 100, 'Image saturation');
      [brightnessInput, contrastInput, saturationInput].forEach(input => {
        input.addEventListener('change', () => commitPendingInspectorHistory());
        input.addEventListener('blur', () => commitPendingInspectorHistory());
      });

      const resizeRow = el('div', 'bug-studio-resize-row');
      const resizeHeading = el('strong', 'bug-studio-resize-heading', 'Export size');
      resizeHeading.prepend(makeStudioIcon('resize'));
      const resizeWidthLabel = el('label', 'bug-editor-control bug-studio-resize-control', 'Width');
      resizeWidthLabel.prepend(makeStudioIcon('width'));
      const resizeWidth = document.createElement('input');
      resizeWidth.type = 'number';
      resizeWidth.min = '1';
      resizeWidth.max = '4096';
      resizeWidth.step = '1';
      resizeWidth.placeholder = 'Auto';
      resizeWidth.inputMode = 'numeric';
      resizeWidth.setAttribute('aria-label', 'Export image width');
      resizeWidthLabel.append(resizeWidth);
      const resizeHeightLabel = el('label', 'bug-editor-control bug-studio-resize-control', 'Height');
      resizeHeightLabel.prepend(makeStudioIcon('height'));
      const resizeHeight = document.createElement('input');
      resizeHeight.type = 'number';
      resizeHeight.min = '1';
      resizeHeight.max = '4096';
      resizeHeight.step = '1';
      resizeHeight.placeholder = 'Auto';
      resizeHeight.inputMode = 'numeric';
      resizeHeight.setAttribute('aria-label', 'Export image height');
      resizeHeightLabel.append(resizeHeight);
      const aspectLockLabel = el('label', 'bug-studio-aspect-lock');
      aspectLockLabel.prepend(makeStudioIcon('aspect'));
      const aspectLock = document.createElement('input');
      aspectLock.type = 'checkbox';
      aspectLock.checked = true;
      aspectLock.setAttribute('aria-label', 'Lock export aspect ratio');
      aspectLockLabel.append(aspectLock, document.createTextNode('Lock aspect ratio'));
      const resizeHint = el('span', 'bug-studio-resize-hint', 'Blank width and height keeps the cropped image size.');
      resizeHint.prepend(makeStudioIcon('info'));
      resizeRow.append(resizeHeading, resizeWidthLabel, resizeHeightLabel, aspectLockLabel, resizeHint);
      imageControls.append(orientationRow, filterRow, resizeRow);

      const history = el('div', 'bug-studio-history');
      const undo = setStudioButtonFace(el('button', 'bug-tool-button'), 'undo', 'Undo');
      const redo = setStudioButtonFace(el('button', 'bug-tool-button'), 'redo', 'Redo');
      const clear = setStudioButtonFace(el('button', 'bug-tool-button bug-studio-history-clear'), 'clear', 'Clear');
      const resetCrop = setStudioButtonFace(el('button', 'bug-tool-button bug-studio-history-reset-crop'), 'reset', 'Reset crop');
      const adjustImage = setStudioButtonFace(el('button', 'bug-tool-button bug-studio-adjust-toggle'), 'adjust', 'Adjust image');
      [undo, redo, clear, resetCrop, adjustImage].forEach(button => { button.type = 'button'; });
      if (mobileEditor) {
        undo.classList.add('bug-studio-quick-history');
        redo.classList.add('bug-studio-quick-history');
      }
      adjustImage.setAttribute('aria-expanded', 'false');
      adjustImage.addEventListener('click', () => {
        imageControls.hidden = !imageControls.hidden;
        adjustImage.setAttribute('aria-expanded', String(!imageControls.hidden));
        updateStudioButtonLabel(adjustImage, imageControls.hidden ? 'Adjust image' : 'Hide image tools');
        animateStudioButton(adjustImage, 'tap');
      });
      history.dataset.mobileExpanded = 'false';
      const historyMore = setStudioButtonFace(el('button', 'bug-tool-button bug-studio-history-more'), 'more', 'More');
      historyMore.type = 'button';
      historyMore.setAttribute('aria-expanded', 'false');
      historyMore.addEventListener('click', () => {
        const expanded = history.dataset.mobileExpanded !== 'true';
        history.dataset.mobileExpanded = String(expanded);
        updateStudioButtonLabel(historyMore, expanded ? 'Less' : 'More');
        animateStudioButton(historyMore, 'tap');
        historyMore.setAttribute('aria-expanded', String(expanded));
      });
      history.append(undo, redo, clear, resetCrop, adjustImage, historyMore);
      undo.addEventListener('click', () => animateStudioButton(undo, 'undo'));
      redo.addEventListener('click', () => animateStudioButton(redo, 'redo'));
      clear.addEventListener('click', () => animateStudioButton(clear, 'tap'));
      resetCrop.addEventListener('click', () => animateStudioButton(resetCrop, 'reset'));
      adjustImage.addEventListener('click', () => animateStudioButton(adjustImage, 'tap'));
      if (mobileEditor) {
        undo.classList.add('bug-studio-quick-history');
        redo.classList.add('bug-studio-quick-history');
        undo.setAttribute('aria-label', 'Undo');
        redo.setAttribute('aria-label', 'Redo');
        undo.title = 'Undo last edit';
        redo.title = 'Redo last edit';
        headerActions.insertBefore(undo, projectLibraryButton);
        headerActions.insertBefore(redo, projectLibraryButton);
      }

      const zoomBar = el('div', 'bug-editor-zoombar bug-studio-zoom');
      const zoomLabel = el('label', 'bug-editor-zoom', 'Zoom');
      const zoomOut = setStudioButtonFace(el('button', 'bug-zoom-button'), 'zoomOut', 'Zoom out');
      const zoom = document.createElement('input');
      zoom.type = 'range';
      zoom.setAttribute('aria-label', 'Screenshot zoom');
      const zoomReadout = el('output', 'bug-zoom-readout', '100%');
      const zoomIn = setStudioButtonFace(el('button', 'bug-zoom-button'), 'zoomIn', 'Zoom in');
      const fitButton = setStudioButtonFace(el('button', 'bug-zoom-button bug-zoom-fit'), 'fit', 'Fit');
      [zoomOut, zoomIn, fitButton].forEach(button => { button.type = 'button'; });
      zoomLabel.append(zoom);
      zoomBar.append(zoomLabel, zoomOut, zoomReadout, zoomIn, fitButton);
      [zoomOut, zoomIn, fitButton].forEach(button => button.addEventListener('click', () => animateStudioButton(button, 'tap')));

      const workspace = el('div', 'bug-editor-workspace bug-studio-workspace');
      const viewport = el('div', 'bug-editor-viewport bug-studio-viewport');
      viewport.dataset.navigationMode = currentTool;
      const stage = el('div', 'bug-editor-stage bug-studio-stage');
      const artboard = el('div', 'bug-studio-artboard');
      const baseImage = el('img', 'bug-editor-image');
      baseImage.alt = 'Screenshot being edited';
      baseImage.src = source;
      baseImage.draggable = false;
      baseImage.style.width = image.naturalWidth + 'px';
      baseImage.style.height = image.naturalHeight + 'px';
      const canvas = document.createElement('canvas');
      canvas.className = 'bug-editor-drawing';
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.setAttribute('aria-label', 'Screenshot annotation surface');
      canvas.style.width = image.naturalWidth + 'px';
      canvas.style.height = image.naturalHeight + 'px';
      const cropCanvas = document.createElement('canvas');
      cropCanvas.className = 'bug-studio-crop-overlay';
      cropCanvas.width = image.naturalWidth;
      cropCanvas.height = image.naturalHeight;
      cropCanvas.style.width = image.naturalWidth + 'px';
      cropCanvas.style.height = image.naturalHeight + 'px';
      const selectionCanvas = document.createElement('canvas');
      selectionCanvas.className = 'bug-studio-selection-overlay';
      selectionCanvas.width = image.naturalWidth;
      selectionCanvas.height = image.naturalHeight;
      selectionCanvas.style.width = image.naturalWidth + 'px';
      selectionCanvas.style.height = image.naturalHeight + 'px';
      selectionCanvas.setAttribute('aria-hidden', 'true');
      selectionCanvas.setAttribute('aria-label', 'Selected layer resize and rotation handles');
      selectionCanvas.title = 'Drag a corner dot to resize. Drag the purple rotate handle above the selection to rotate. Drag inside the selected mark to move it.';
      artboard.style.width = image.naturalWidth + 'px';
      artboard.style.height = image.naturalHeight + 'px';
      artboard.append(baseImage, canvas, cropCanvas, selectionCanvas);
      stage.append(artboard);
      viewport.append(stage);

      const layerPanel = el('aside', 'bug-editor-layers bug-studio-layers');
      const layerHead = el('div', 'bug-studio-layers-head');
      const layerCount = el('span', 'bug-studio-layer-count', '0');
      const editLayerButton = setStudioButtonFace(el('button', 'bug-tool-button bug-studio-layer-edit-toggle'), 'edit', 'Edit');
      editLayerButton.type = 'button';
      editLayerButton.disabled = true;
      editLayerButton.setAttribute('aria-label', 'Edit selected layer properties');
      editLayerButton.setAttribute('aria-expanded', 'false');
      const layerToggle = setStudioButtonFace(el('button', 'bug-tool-button bug-studio-layer-toggle'), 'layers', 'Show layers');
      layerToggle.type = 'button';
      layerToggle.setAttribute('aria-expanded', 'false');
      layerToggle.setAttribute('aria-label', 'Show screenshot layers');
      layerPanel.dataset.mobileExpanded = 'false';
      layerToggle.addEventListener('click', () => {
        const expanded = layerPanel.dataset.mobileExpanded !== 'true';
        layerPanel.dataset.mobileExpanded = String(expanded);
        updateStudioButtonLabel(layerToggle, expanded ? 'Hide layers' : 'Show layers');
        animateStudioButton(layerToggle, 'tap');
        layerToggle.setAttribute('aria-expanded', String(expanded));
        layerToggle.setAttribute('aria-label', expanded ? 'Hide screenshot layers' : 'Show screenshot layers');
      });
      layerHead.append(el('strong', '', 'Layers'), layerCount, layerToggle, editLayerButton);
      const layerHint = el('p', 'bug-studio-layer-hint', 'Select a mark to move it, resize it or rotate it.');
      const transformBar = el('section', 'bug-studio-transform-bar');
      transformBar.hidden = true;
      transformBar.setAttribute('aria-label', 'Selected mark movement and transform controls');
      const transformBarTitle = el('strong', 'bug-studio-transform-bar-title', 'Selected mark');
      const transformModeButtons = new Map();
      const transformModeHint = el('p', 'bug-studio-transform-mode-hint',
        'Drag the mark itself to move it.');
      const transformModeRow = el('div', 'bug-studio-transform-mode-row');
      [
        ['move', 'move', 'Move', 'Drag the selected mark itself to reposition it.'],
        ['resize', 'resize', 'Resize', 'Choose Resize, then drag a corner dot.'],
        ['rotate', 'rotateRight', 'Rotate', 'Choose Rotate, then drag the purple handle.']
      ].forEach(([mode, icon, label, hint]) => {
        const button = setStudioButtonFace(
          el('button', 'bug-tool-button bug-studio-transform-mode-button'),
          icon,
          label
        );
        button.type = 'button';
        button.dataset.transformMode = mode;
        button.setAttribute('aria-label', label + ' selected mark');
        button.setAttribute('aria-pressed', String(mode === activeTransformMode));
        button.addEventListener('click', () => {
          activeTransformMode = mode;
          transformBar.dataset.mode = mode;
          transformModeButtons.forEach((item, key) => {
            item.setAttribute('aria-pressed', String(key === mode));
          });
          transformModeHint.textContent = hint;
          redrawSelectionOverlay();
          animateStudioButton(button, 'tap');
        });
        transformModeButtons.set(mode, button);
        transformModeRow.append(button);
      });
      transformBar.append(transformBarTitle, transformModeRow, transformModeHint);
      const layerList = el('div', 'bug-studio-layer-list');
      const layerProperties = el('section', 'bug-studio-layer-properties');
      layerProperties.hidden = true;
      layerProperties.setAttribute('aria-label', 'Selected layer properties');
      const layerPropertiesHead = el('div', 'bug-studio-layer-properties-head');
      layerPropertiesHead.append(el('strong', '', 'Selected layer'));
      const closeLayerProperties = setStudioButtonFace(el('button', 'bug-tool-button'), 'close', 'Close');
      closeLayerProperties.type = 'button';
      closeLayerProperties.setAttribute('aria-label', 'Close layer properties');
      layerPropertiesHead.append(closeLayerProperties);
      const layerPropertiesHint = el('p', 'bug-studio-layer-properties-hint', 'Select a layer to edit its properties.');
      const layerPropertiesGrid = el('div', 'bug-studio-layer-properties-grid');
      const propertyColourLabel = el('label', 'bug-studio-layer-property', 'Colour');
      const propertyColour = document.createElement('input');
      propertyColour.type = 'color';
      propertyColour.value = '#e53935';
      propertyColour.setAttribute('aria-label', 'Selected layer colour');
      propertyColourLabel.append(propertyColour);
      const propertyWidthLabel = el('label', 'bug-studio-layer-property', 'Stroke width');
      const propertyWidth = document.createElement('input');
      propertyWidth.type = 'range';
      propertyWidth.min = '1';
      propertyWidth.max = '80';
      propertyWidth.step = '1';
      propertyWidth.value = '7';
      propertyWidth.setAttribute('aria-label', 'Selected layer stroke width');
      propertyWidthLabel.append(propertyWidth);
      const propertyTextLabel = el('label', 'bug-studio-layer-property', 'Text');
      const propertyText = document.createElement('input');
      propertyText.type = 'text';
      propertyText.maxLength = 120;
      propertyText.setAttribute('aria-label', 'Selected layer text');
      propertyTextLabel.append(propertyText);
      const propertyFontLabel = el('label', 'bug-studio-layer-property', 'Text size');
      const propertyFont = document.createElement('input');
      propertyFont.type = 'range';
      propertyFont.min = '10';
      propertyFont.max = '200';
      propertyFont.step = '1';
      propertyFont.value = '28';
      propertyFont.setAttribute('aria-label', 'Selected layer font size');
      propertyFontLabel.append(propertyFont);
      layerPropertiesGrid.append(propertyColourLabel, propertyWidthLabel, propertyTextLabel, propertyFontLabel);
      layerProperties.append(layerPropertiesHead, layerPropertiesHint, layerPropertiesGrid);
      layerPanel.append(layerHead, layerHint, transformBar, layerList, layerProperties);
      workspace.append(viewport);
      if (!mobileEditor) workspace.append(layerPanel);

      const help = el('div', 'bug-editor-help bug-studio-help',
        'Tap a mark to select it. Then choose Move, Resize or Rotate in the Selected mark controls. Drag empty space to pan; pinch to zoom.');

      // Every tool lives in one of the three always-accessible categories.

      const footer = el('footer', 'bug-editor-footer bug-studio-footer');
      const note = el('p', 'bug-editor-note bug-studio-note',
        'Your private-safe copy and marked-up copy stay separate. Blur, pixelate and cover are baked into both copies.');
      note.setAttribute('aria-live', 'polite');
      const cancel = setStudioButtonFace(el('button', 'btn btn-ghost'), 'close', 'Cancel');
      const exportFormatLabel = el('label', 'bug-studio-export-format');
      const exportFormatCaption = el('span', '', 'Export format');
      const exportFormat = document.createElement('select');
      exportFormat.className = 'adm-sel';
      exportFormat.setAttribute('aria-label', 'Download image format');
      exportFormat.append(new Option('PNG', 'image/png'), new Option('JPEG', 'image/jpeg'));
      exportFormatLabel.append(exportFormatCaption, exportFormat);
      const download = setStudioButtonFace(el('button', 'btn btn-ghost bug-studio-download'), 'download', 'Download image');
      const copyImageButton = setStudioButtonFace(el('button', 'btn btn-ghost bug-studio-copy'), 'copy', 'Copy image');
      const save = setStudioButtonFace(el('button', 'btn btn-primary'), 'check', 'Use screenshot');
      [cancel, download, copyImageButton, save].forEach(button => { button.type = 'button'; });
      const actions = el('div', 'bug-editor-actions bug-studio-actions');
      const secondaryActions = el('div', 'bug-studio-secondary-actions');
      secondaryActions.dataset.expanded = 'false';
      secondaryActions.append(exportFormatLabel, download, copyImageButton);
      const exportToggle = setStudioButtonFace(el('button', 'bug-tool-button bug-studio-export-toggle'), 'export', 'More options');
      exportToggle.type = 'button';
      exportToggle.setAttribute('aria-expanded', 'false');
      if (mobileEditor) {
        updateStudioButtonLabel(exportToggle, 'Export');
        exportToggle.title = 'Download or copy this screenshot';
      }
      exportToggle.addEventListener('click', () => {
        const expanded = secondaryActions.dataset.expanded !== 'true';
        secondaryActions.dataset.expanded = String(expanded);
        updateStudioButtonLabel(exportToggle, expanded ? 'Hide options' : 'More options');
        animateStudioButton(exportToggle, 'tap');
        exportToggle.setAttribute('aria-expanded', String(expanded));
      });
      if (mobileEditor) actions.append(cancel, save);
      else actions.append(cancel, save, exportToggle, secondaryActions);
      footer.append(note, actions);
      [cancel, download, copyImageButton, save].forEach(button => {
        button.addEventListener('click', () => animateStudioButton(button, button === save ? 'check' : 'tap'));
      });

      const mobileDrawer = el('div', 'bug-studio-mobile-drawer');
      mobileDrawer.setAttribute('role', 'region');
      mobileDrawer.setAttribute('aria-label', 'Screenshot editing tools and settings');
      if (mobileEditor) {
        history.append(exportToggle);
        mobileDrawer.append(toolbar, options, zoomBar, history, imageControls, layerPanel, help, secondaryActions);
      } else {
        mobileDrawer.append(toolbar, history, options, imageControls, zoomBar, help);
      }
      shell.append(header, workspace, mobileDrawer, footer);
      overlay.append(shell);
      document.body.append(overlay);
      overlay.tabIndex = -1;
      overlay.focus();

      const ctx = canvas.getContext('2d');
      const cropCtx = cropCanvas.getContext('2d');
      const selectionCtx = selectionCanvas.getContext('2d');
      if (!ctx || !cropCtx || !selectionCtx) {
        overlay.remove();
        onCancel && onCancel();
        return;
      }
      let strokes = [];
      const MAX_EDITOR_HISTORY = 20;
      let undoStack = [];
      let redoStack = [];
      let activeStroke = null;
      let navigator = null;
      let pendingInspectorHistory = null;
      let suppressInspectorHistory = false;
      const imageEdits = { rotation: 0, flipX: false, flipY: false, brightness: 100, contrast: 100, saturation: 100 };
      const cloneEditorStrokes = items => (Array.isArray(items) ? items : []).map(stroke => ({
        ...stroke,
        points: Array.isArray(stroke.points) ? stroke.points.map(point => ({ x: point.x, y: point.y })) : []
      }));
      const captureEditorHistoryState = () => ({
        strokes: cloneEditorStrokes(strokes),
        selectedLayerId,
        imageEdits: { ...imageEdits },
        exportSettings: { width: resizeWidth.value, height: resizeHeight.value,
          aspectLock: aspectLock.checked, mimeType: exportFormat.value },
        toolSettings: { color: colour.value, brushSize: width.value, fontSize: fontSize.value, text: textInput.value }
      });
      const refreshHistoryButtons = () => {
        undo.disabled = undoStack.length === 0;
        redo.disabled = redoStack.length === 0;
        clear.disabled = strokes.length === 0;
      };
      const recordEditorHistorySnapshot = before => {
        if (!before || suppressInspectorHistory) return;
        undoStack.push(before);
        if (undoStack.length > MAX_EDITOR_HISTORY) undoStack.shift();
        redoStack.length = 0;
        refreshHistoryButtons();
      };
      const beginInspectorHistory = () => {
        if (!suppressInspectorHistory && !pendingInspectorHistory) pendingInspectorHistory = captureEditorHistoryState();
      };
      const commitPendingInspectorHistory = () => {
        if (!pendingInspectorHistory) return;
        const before = pendingInspectorHistory;
        pendingInspectorHistory = null;
        recordEditorHistorySnapshot(before);
      };
      const applyEditorHistoryState = state => {
        if (!state || typeof state !== 'object') return;
        suppressInspectorHistory = true;
        try {
          strokes = cloneEditorStrokes(state.strokes);
          selectedLayerId = state.selectedLayerId !== undefined && strokes.some(stroke => stroke.id === state.selectedLayerId)
            ? state.selectedLayerId : null;
          Object.assign(imageEdits, state.imageEdits || {});
          const savedExport = state.exportSettings || {};
          resizeWidth.value = typeof savedExport.width === 'string' ? savedExport.width : '';
          resizeHeight.value = typeof savedExport.height === 'string' ? savedExport.height : '';
          aspectLock.checked = savedExport.aspectLock !== false;
          if (savedExport.mimeType === 'image/jpeg' || savedExport.mimeType === 'image/png') exportFormat.value = savedExport.mimeType;
          const settings = state.toolSettings || {};
          if (typeof settings.color === 'string') colour.value = settings.color;
          if (settings.brushSize !== undefined) width.value = String(settings.brushSize);
          if (settings.fontSize !== undefined) fontSize.value = String(settings.fontSize);
          if (typeof settings.text === 'string') textInput.value = settings.text;
          brightnessInput.value = String(imageEdits.brightness);
          contrastInput.value = String(imageEdits.contrast);
          saturationInput.value = String(imageEdits.saturation);
          [brightnessInput, contrastInput, saturationInput].forEach(input => {
            const output = input.parentElement && input.parentElement.querySelector('output');
            if (output) output.textContent = input.value + '%';
          });
        } finally {
          suppressInspectorHistory = false;
        }
        updateArtboardTransform();
        updateImagePreview();
        redraw();
      };
      const projectImageData = normalizeProjectImageData(source, image);
      const projectPrivacyBaseData = privacyBaseImage
        ? normalizeProjectImageData(privacyBaseImage.src, privacyBaseImage) : null;
      const projectId = editorOptions.project && typeof editorOptions.project.projectId === 'string'
        ? editorOptions.project.projectId
        : (editorOptions.project && typeof editorOptions.project.id === 'string'
          ? editorOptions.project.id : createScreenshotProjectId());
      let projectRecordId = editorOptions.project && typeof editorOptions.project.id === 'string'
        ? editorOptions.project.id : projectId;
      let projectVersion = editorOptions.project && Number.isSafeInteger(editorOptions.project.version)
        ? editorOptions.project.version : 0;
      let projectRevisionToken = editorOptions.project
        && typeof editorOptions.project.revisionToken === 'string'
        ? editorOptions.project.revisionToken : null;
      let projectName = editorOptions.project && typeof editorOptions.project.name === 'string'
        ? editorOptions.project.name.slice(0, 80) : 'Untitled screenshot project';
      let projectManualSaved = !!(editorOptions.project && editorOptions.project.manualSaved);
      let cloudSyncEnabled = !!(editorOptions.project && editorOptions.project.cloudSyncEnabled);
      let cloudRole = editorOptions.project && ['owner', 'view', 'edit'].includes(editorOptions.project.cloudRole)
        ? editorOptions.project.cloudRole : 'owner';
      let cloudRevision = editorOptions.project && Number.isSafeInteger(editorOptions.project.cloudRevision)
        ? editorOptions.project.cloudRevision : undefined;
      let cloudSyncTimer = null;
      let cloudSyncBusy = false;
      const projectCreatedAt = editorOptions.project && Number.isFinite(editorOptions.project.createdAt)
        ? editorOptions.project.createdAt : Date.now();
      let projectAutosaveReady = false;
      let projectDirty = false;
      let projectAutosaveTimer = null;
      const buildProjectSnapshot = () => ({
        format: PROJECT_FORMAT,
        schemaVersion: 1,
        id: projectRecordId,
        projectId,
        version: projectVersion,
        ownerUid: currentScreenshotProjectOwnerUid(),
        name: projectName,
        manualSaved: projectManualSaved,
        cloudSyncEnabled,
        cloudRole,
        ...(Number.isSafeInteger(cloudRevision) ? { cloudRevision } : {}),
        createdAt: projectCreatedAt,
        updatedAt: Date.now(),
        imageData: projectImageData,
        privacyBaseData: projectPrivacyBaseData,
        imageWidth: image.naturalWidth,
        imageHeight: image.naturalHeight,
        sourceMeta: {
          screen: String(sourceMeta.screen || '').slice(0, 30),
          route: String(sourceMeta.route || '').slice(0, 120)
        },
        imageEdits: { ...imageEdits },
        strokes: strokes.map(stroke => ({
          id: stroke.id,
          tool: stroke.tool,
          color: stroke.color,
          width: stroke.width,
          pixelSize: stroke.pixelSize,
          text: stroke.text,
          fontSize: stroke.fontSize,
          rotation: stroke.rotation,
          visible: stroke.visible !== false,
          name: stroke.name,
          points: Array.isArray(stroke.points)
            ? stroke.points.map(point => ({ x: point.x, y: point.y }))
            : []
        })),
        toolSettings: {
          color: colour.value,
          brushSize: Number(width.value) || 7,
          fontSize: Number(fontSize.value) || 28,
          text: String(textInput.value || '').slice(0, 120)
        },
        exportSettings: {
          width: resizeWidth.value || '',
          height: resizeHeight.value || '',
          aspectLock: !!aspectLock.checked,
          mimeType: exportFormat.value || 'image/png'
        }
      });
      const persistProjectRecord = async project => {
        if (project.ownerUid !== currentScreenshotProjectOwnerUid()) {
          throw new Error('This project belongs to a different player profile on this device.');
        }
        if (!validateScreenshotProject(project)) {
          throw new Error('This screenshot cannot be saved as a supported editable project.');
        }
        const serialized = JSON.stringify(project);
        if (serialized.length > MAX_PROJECT_DOCUMENT_CHARS) {
          throw new Error('This project is too large to save locally. Try a smaller screenshot.');
        }
        const expectedRevision = project.id === projectRecordId ? projectRevisionToken : null;
        project.revisionToken = createScreenshotRevisionToken();
        await putScreenshotProject(project, expectedRevision);
        if (project.id === projectRecordId) projectRevisionToken = project.revisionToken;
      };
      const syncProjectCloudNow = async (showMessage = true) => {
        if (cloudRole === 'view') throw new Error('This shared project is view-only. Your local copy remains available, but it cannot be synced to the shared cloud project.');
        const account = getScreenshotStudioAccount();
        if (!account.db || !account.uid || account.uid !== currentScreenshotProjectOwnerUid()) {
          throw new Error('Sign in to the same BECE Hub account to use private cloud backup.');
        }
        if (cloudSyncBusy) return false;
        cloudSyncBusy = true;
        try {
          const snapshot = buildProjectSnapshot();
          snapshot.cloudRevision = cloudRevision;
          const nextRevision = await saveScreenshotProjectToCloud(account.db, account.uid, snapshot);
          cloudRevision = nextRevision;
          cloudSyncEnabled = true;
          await persistProjectRecord(buildProjectSnapshot());
          if (showMessage) note.textContent = 'Private cloud backup saved. Future edits will sync automatically when you are online.';
          return true;
        } finally {
          cloudSyncBusy = false;
        }
      };
      const scheduleCloudProjectAutosave = () => {
        if (!cloudSyncEnabled) return;
        if (cloudSyncTimer) window.clearTimeout(cloudSyncTimer);
        cloudSyncTimer = window.setTimeout(async () => {
          cloudSyncTimer = null;
          try {
            await syncProjectCloudNow(false);
            note.textContent = 'Local draft saved. Private cloud backup is up to date.';
          } catch (error) {
            note.textContent = error && error.message ? error.message : 'Cloud backup could not sync. Your local draft is still saved.';
          }
        }, 12000);
      };
      const flushCloudProjectAutosave = async (force = false) => {
        const scheduled = !!cloudSyncTimer;
        if (cloudSyncTimer) {
          window.clearTimeout(cloudSyncTimer);
          cloudSyncTimer = null;
        }
        if (cloudSyncEnabled && (force || scheduled)) {
          try {
            return await syncProjectCloudNow(false);
          } catch (error) {
            note.textContent = error && error.message ? error.message : 'Cloud backup could not sync. Your local draft is still saved.';
            return false;
          }
        }
        return true;
      };
      const flushProjectAutosave = async () => {
        if (projectAutosaveTimer) {
          window.clearTimeout(projectAutosaveTimer);
          projectAutosaveTimer = null;
        }
        if (!projectAutosaveReady || !projectDirty) return flushCloudProjectAutosave();
        try {
          await persistProjectRecord(buildProjectSnapshot());
          projectDirty = false;
          if (cloudSyncEnabled && !(await flushCloudProjectAutosave(true))) return false;
          return true;
        } catch (error) {
          note.textContent = error && error.message ? error.message : 'The local draft could not be saved on this device.';
          return false;
        }
      };
      const scheduleProjectAutosave = () => {
        if (!projectAutosaveReady) return;
        projectDirty = true;
        if (projectManualSaved) {
          // Editing a saved version starts a separate draft; never overwrite the
          // saved version until the user explicitly saves a new version.
          projectRecordId = createScreenshotProjectId();
          projectVersion = 0;
          projectRevisionToken = null;
          projectManualSaved = false;
        }
        if (projectAutosaveTimer) window.clearTimeout(projectAutosaveTimer);
        projectAutosaveTimer = window.setTimeout(async () => {
          projectAutosaveTimer = null;
          try {
            await persistProjectRecord(buildProjectSnapshot());
            projectDirty = false;
            note.textContent = projectManualSaved
              ? 'Project saved locally on this device.'
              : 'Draft saved locally on this device.';
            if (cloudSyncEnabled) scheduleCloudProjectAutosave();
          } catch (error) {
            note.textContent = error && error.code === 'PROJECT_VERSION_CONFLICT'
              ? 'This project changed in another tab. Your edits are still open; save them as a separate version or export a copy.'
              : (error && error.message ? error.message : 'Local draft saving is unavailable in this browser.');
          }
        }, 750);
      };
      const isPrivacyLayer = stroke => ['cover', 'blur', 'pixelate'].includes(stroke.tool);
      const latestCrop = () => {
        for (let i = strokes.length - 1; i >= 0; i--) {
          if (strokes[i].tool === 'crop' && strokes[i].visible !== false) return strokes[i];
        }
        return null;
      };
      const normalizeRotation = () => ((imageEdits.rotation % 360) + 360) % 360;
      const orientedDimensions = (width = image.naturalWidth, height = image.naturalHeight) => {
        const rotation = normalizeRotation();
        return rotation === 90 || rotation === 270
          ? { width: height, height: width }
          : { width, height };
      };
      const cropDimensions = () => {
        const crop = latestCrop();
        if (!crop) return { width: image.naturalWidth, height: image.naturalHeight };
        const first = crop.points[0];
        const last = crop.points[crop.points.length - 1] || first;
        return {
          width: Math.max(1, Math.ceil(Math.max(first.x, last.x)) - Math.floor(Math.min(first.x, last.x))),
          height: Math.max(1, Math.ceil(Math.max(first.y, last.y)) - Math.floor(Math.min(first.y, last.y)))
        };
      };
      const exportBaseDimensions = () => {
        const cropped = cropDimensions();
        return orientedDimensions(cropped.width, cropped.height);
      };
      const imageFilter = () => 'brightness(' + imageEdits.brightness + '%) contrast('
        + imageEdits.contrast + '%) saturate(' + imageEdits.saturation + '%)';
      const updateResizeHint = () => {
        const base = exportBaseDimensions();
        let widthValue = Number(resizeWidth.value) || 0;
        let heightValue = Number(resizeHeight.value) || 0;
        if (aspectLock.checked) {
          if (widthValue) heightValue = Math.max(1, Math.round(widthValue * base.height / base.width));
          else if (heightValue) widthValue = Math.max(1, Math.round(heightValue * base.width / base.height));
        }
        resizeHint.textContent = widthValue || heightValue
          ? 'Exporting at ' + (widthValue || base.width) + ' × ' + (heightValue || base.height) + ' px.'
          : 'Automatic size: ' + base.width + ' × ' + base.height + ' px after crop and rotation.';
      };
      const updateImagePreview = () => {
        baseImage.style.filter = imageFilter();
        updateResizeHint();
        scheduleProjectAutosave();
      };
      const updateArtboardTransform = () => {
        const display = orientedDimensions();
        artboard.style.left = ((display.width - image.naturalWidth) / 2) + 'px';
        artboard.style.top = ((display.height - image.naturalHeight) / 2) + 'px';
        artboard.style.transform = 'rotate(' + normalizeRotation() + 'deg) scale('
          + (imageEdits.flipX ? -1 : 1) + ',' + (imageEdits.flipY ? -1 : 1) + ')';
        artboard.dataset.rotation = String(normalizeRotation());
        artboard.dataset.flipX = String(imageEdits.flipX);
        artboard.dataset.flipY = String(imageEdits.flipY);
        if (navigator) navigator.setImage(display.width, display.height);
        updateResizeHint();
        scheduleProjectAutosave();
      };
      const mapEditorPoint = event => {
        const display = orientedDimensions();
        const stageRect = stage.getBoundingClientRect();
        const artboardRect = artboard.getBoundingClientRect();
        const scale = stageRect.width / Math.max(1, display.width);
        if (!(scale > 0)) return { x: 0, y: 0 };
        const visualX = (event.clientX - artboardRect.left - artboardRect.width / 2) / scale;
        const visualY = (event.clientY - artboardRect.top - artboardRect.height / 2) / scale;
        const radians = normalizeRotation() * Math.PI / 180;
        const cosine = Math.cos(radians);
        const sine = Math.sin(radians);
        let localX = visualX * cosine + visualY * sine;
        let localY = -visualX * sine + visualY * cosine;
        if (imageEdits.flipX) localX = -localX;
        if (imageEdits.flipY) localY = -localY;
        return {
          x: localX + image.naturalWidth / 2,
          y: localY + image.naturalHeight / 2
        };
      };
      updateImagePreview();

      const applyImageOrientation = sourceCanvas => {
        const rotation = normalizeRotation();
        if (!rotation && !imageEdits.flipX && !imageEdits.flipY) return sourceCanvas;
        const dimensions = orientedDimensions(sourceCanvas.width, sourceCanvas.height);
        const output = document.createElement('canvas');
        output.width = dimensions.width;
        output.height = dimensions.height;
        const outputContext = output.getContext('2d', { alpha: false });
        if (!outputContext) throw new Error('Image transformation is unavailable in this browser.');
        outputContext.fillStyle = '#ffffff';
        outputContext.fillRect(0, 0, output.width, output.height);
        outputContext.translate(output.width / 2, output.height / 2);
        outputContext.rotate(rotation * Math.PI / 180);
        outputContext.scale(imageEdits.flipX ? -1 : 1, imageEdits.flipY ? -1 : 1);
        outputContext.drawImage(sourceCanvas, -sourceCanvas.width / 2, -sourceCanvas.height / 2);
        return output;
      };
      const applyExportResize = sourceCanvas => {
        const baseWidth = sourceCanvas.width;
        const baseHeight = sourceCanvas.height;
        let targetWidth = Number(resizeWidth.value) || 0;
        let targetHeight = Number(resizeHeight.value) || 0;
        if (aspectLock.checked) {
          if (targetWidth) targetHeight = Math.max(1, Math.round(targetWidth * baseHeight / baseWidth));
          else if (targetHeight) targetWidth = Math.max(1, Math.round(targetHeight * baseWidth / baseHeight));
        }
        targetWidth = targetWidth || baseWidth;
        targetHeight = targetHeight || baseHeight;
        if (!Number.isSafeInteger(targetWidth) || !Number.isSafeInteger(targetHeight)
          || targetWidth < 1 || targetHeight < 1 || targetWidth > 4096 || targetHeight > 4096
          || targetWidth * targetHeight > 16000000) {
          throw new Error('Choose an export size up to 4096 px per side and 16 megapixels total.');
        }
        if (targetWidth === baseWidth && targetHeight === baseHeight) return sourceCanvas;
        const output = document.createElement('canvas');
        output.width = targetWidth;
        output.height = targetHeight;
        const outputContext = output.getContext('2d', { alpha: false });
        if (!outputContext) throw new Error('Image resizing is unavailable in this browser.');
        outputContext.drawImage(sourceCanvas, 0, 0, targetWidth, targetHeight);
        return output;
      };
      const prepareExportCanvas = sourceCanvas => applyExportResize(
        applyImageOrientation(cropCanvasIfNeeded(sourceCanvas))
      );
      const syncResizeFromWidth = () => {
        const base = exportBaseDimensions();
        if (aspectLock.checked && resizeWidth.value) {
          resizeHeight.value = String(Math.max(1, Math.round(Number(resizeWidth.value) * base.height / base.width)));
        }
        updateResizeHint();
      };
      const syncResizeFromHeight = () => {
        const base = exportBaseDimensions();
        if (aspectLock.checked && resizeHeight.value) {
          resizeWidth.value = String(Math.max(1, Math.round(Number(resizeHeight.value) * base.width / base.height)));
        }
        updateResizeHint();
      };
      const updateImageTransformState = (kind, value) => {
        commitPendingInspectorHistory();
        const historyBefore = captureEditorHistoryState();
        if (kind === 'rotate') imageEdits.rotation = normalizeRotation() + value;
        if (kind === 'flipX') imageEdits.flipX = !imageEdits.flipX;
        if (kind === 'flipY') imageEdits.flipY = !imageEdits.flipY;
        if (kind === 'reset') {
          imageEdits.rotation = 0;
          imageEdits.flipX = false;
          imageEdits.flipY = false;
          imageEdits.brightness = 100;
          imageEdits.contrast = 100;
          imageEdits.saturation = 100;
          brightnessInput.value = '100';
          contrastInput.value = '100';
          saturationInput.value = '100';
          suppressInspectorHistory = true;
          try {
            brightnessInput.dispatchEvent(new Event('input'));
            contrastInput.dispatchEvent(new Event('input'));
            saturationInput.dispatchEvent(new Event('input'));
          } finally {
            suppressInspectorHistory = false;
          }
          resizeWidth.value = '';
          resizeHeight.value = '';
        }
        updateArtboardTransform();
        updateImagePreview();
        recordEditorHistorySnapshot(historyBefore);
      };
      rotateLeft.addEventListener('click', () => updateImageTransformState('rotate', -90));
      rotateRight.addEventListener('click', () => updateImageTransformState('rotate', 90));
      flipHorizontal.addEventListener('click', () => updateImageTransformState('flipX'));
      flipVertical.addEventListener('click', () => updateImageTransformState('flipY'));
      resetImageEdits.addEventListener('click', () => updateImageTransformState('reset'));
      resizeWidth.addEventListener('input', syncResizeFromWidth);
      resizeHeight.addEventListener('input', syncResizeFromHeight);
      [colour, width, fontSize, textInput, exportFormat].forEach(input => {
        input.addEventListener('input', scheduleProjectAutosave);
        input.addEventListener('change', scheduleProjectAutosave);
      });
      aspectLock.addEventListener('change', () => {
        if (resizeWidth.value) syncResizeFromWidth();
        else if (resizeHeight.value) syncResizeFromHeight();
        else updateResizeHint();
        scheduleProjectAutosave();
      });
      const restoreProjectState = project => {
        if (!validateScreenshotProject(project)) return;
        const savedEdits = project.imageEdits || {};
        imageEdits.rotation = savedEdits.rotation;
        imageEdits.flipX = savedEdits.flipX;
        imageEdits.flipY = savedEdits.flipY;
        imageEdits.brightness = savedEdits.brightness;
        imageEdits.contrast = savedEdits.contrast;
        imageEdits.saturation = savedEdits.saturation;
        strokes = project.strokes.map(stroke => ({
          ...stroke,
          points: stroke.points.map(point => ({ x: point.x, y: point.y }))
        }));
        nextLayerId = Math.max(1, ...strokes.map(stroke => Number(stroke.id) || 0)) + 1;
        const settings = project.toolSettings || {};
        if (typeof settings.color === 'string') colour.value = settings.color;
        if (Number.isFinite(settings.brushSize)) width.value = String(settings.brushSize);
        if (Number.isFinite(settings.fontSize)) fontSize.value = String(settings.fontSize);
        if (typeof settings.text === 'string') textInput.value = settings.text.slice(0, 120);
        const savedExport = project.exportSettings || {};
        resizeWidth.value = savedExport.width || '';
        resizeHeight.value = savedExport.height || '';
        aspectLock.checked = savedExport.aspectLock !== false;
        if (savedExport.mimeType === 'image/jpeg') exportFormat.value = 'image/jpeg';
        brightnessInput.value = String(imageEdits.brightness);
        contrastInput.value = String(imageEdits.contrast);
        saturationInput.value = String(imageEdits.saturation);
        suppressInspectorHistory = true;
        try {
          [brightnessInput, contrastInput, saturationInput].forEach(input => input.dispatchEvent(new Event('input')));
        } finally {
          suppressInspectorHistory = false;
        }
        undoStack.length = 0;
        redoStack.length = 0;
        pendingInspectorHistory = null;
        updateArtboardTransform();
        updateImagePreview();
        selectedLayerId = strokes.length ? strokes[strokes.length - 1].id : null;
        refreshHistoryButtons();
      };
      if (editorOptions.project) restoreProjectState(editorOptions.project);
      const strokeLabel = stroke => ({
        pen: 'Pen', highlight: 'Highlighter', arrow: 'Arrow', line: 'Line',
        rect: 'Rectangle', ellipse: 'Ellipse', spotlight: 'Spotlight', text: 'Text',
        cover: 'Privacy cover', blur: 'Blur mask', pixelate: 'Pixelation',
        eraser: 'Eraser', crop: 'Crop frame'
      })[stroke.tool] || 'Annotation';

      const rotateLayerPoint = (point, center, angle) => {
        const dx = point.x - center.x, dy = point.y - center.y;
        const cosine = Math.cos(angle), sine = Math.sin(angle);
        return { x: center.x + dx * cosine - dy * sine, y: center.y + dx * sine + dy * cosine };
      };
      const getLayerGeometry = (stroke, scale = 1) => {
        if (!stroke || !Array.isArray(stroke.points) || !stroke.points.length) return null;
        const points = stroke.points.filter(point => point && Number.isFinite(point.x) && Number.isFinite(point.y));
        if (!points.length) return null;
        let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
        points.forEach(point => {
          left = Math.min(left, point.x); top = Math.min(top, point.y);
          right = Math.max(right, point.x); bottom = Math.max(bottom, point.y);
        });
        if (stroke.tool === 'text') {
          const fontSize = Math.max(10, Number(stroke.fontSize) || 24);
          ctx.save();
          ctx.font = '700 ' + fontSize + 'px system-ui, sans-serif';
          const rows = String(stroke.text || '').split(/\r?\n/).slice(0, 8);
          right = Math.max(right, left + rows.reduce((maximum, row) =>
            Math.max(maximum, ctx.measureText(row.slice(0, 120)).width), 30));
          bottom = Math.max(bottom, top + Math.max(fontSize, rows.length * fontSize * 1.25));
          ctx.restore();
        }
        if (right - left < 16) { const mid = (left + right) / 2; left = mid - 8; right = mid + 8; }
        if (bottom - top < 16) { const mid = (top + bottom) / 2; top = mid - 8; bottom = mid + 8; }
        const padding = Math.max(5, (Number(stroke.width) || 1) * (stroke.tool === 'highlight' ? 1.8 : 1.1));
        left -= padding; top -= padding; right += padding; bottom += padding;
        const center = { x: (left + right) / 2, y: (top + bottom) / 2 };
        const rotation = Number.isFinite(stroke.rotation) ? stroke.rotation : 0;
        const rawCorners = [
          { x: left, y: top }, { x: right, y: top },
          { x: right, y: bottom }, { x: left, y: bottom }
        ];
        const corners = rawCorners.map(point => rotateLayerPoint(point, center, rotation));
        const topMiddle = rotateLayerPoint({ x: center.x, y: top }, center, rotation);
        let outwardX = topMiddle.x - center.x, outwardY = topMiddle.y - center.y;
        const length = Math.hypot(outwardX, outwardY) || 1;
        outwardX /= length; outwardY /= length;
        const distance = 28 / Math.max(0.05, scale);
        return {
          bounds: { left, top, right, bottom }, center, rotation, corners,
          rotateHandle: { x: topMiddle.x + outwardX * distance, y: topMiddle.y + outwardY * distance },
          handleRadius: 13 / Math.max(0.05, scale)
        };
      };
      const findSelectedLayer = () => strokes.find(stroke => stroke.id === selectedLayerId) || null;
      const hitTestTransformHandle = (point, scale) => {
        const selected = findSelectedLayer();
        if (!selected || isPrivacyLayer(selected) || selected.tool === 'crop') return null;
        const geometry = getLayerGeometry(selected, scale);
        if (!geometry) return null;
        const radius = Math.max(26 / Math.max(0.05, scale), 14);
        const common = {
          id: selected.id, layerId: selected.id, center: geometry.center,
          startPoints: selected.points.map(item => ({ x: item.x, y: item.y })),
          startFontSize: Number(selected.fontSize) || 24,
          startWidth: Number(selected.width) || 1, moved: false
        };
        if (activeTransformMode === 'rotate') {
          if (Math.hypot(point.x - geometry.rotateHandle.x, point.y - geometry.rotateHandle.y) > radius) return null;
          return {
            ...common, type: 'rotate-layer', startRotation: geometry.rotation,
            startAngle: Math.atan2(point.y - geometry.center.y, point.x - geometry.center.x)
          };
        }
        if (activeTransformMode !== 'resize') return null;
        const names = ['nw', 'ne', 'se', 'sw'];
        const rawCorners = [
          { x: geometry.bounds.left, y: geometry.bounds.top },
          { x: geometry.bounds.right, y: geometry.bounds.top },
          { x: geometry.bounds.right, y: geometry.bounds.bottom },
          { x: geometry.bounds.left, y: geometry.bounds.bottom }
        ];
        for (let index = 0; index < geometry.corners.length; index++) {
          const handle = geometry.corners[index];
          if (Math.hypot(point.x - handle.x, point.y - handle.y) <= radius) {
            return {
              ...common, type: 'resize-layer', handle: names[index],
              rotation: geometry.rotation, cornerStart: rawCorners[index],
              anchor: rawCorners[(index + 2) % 4]
            };
          }
        }
        return null;
      };
      redrawSelectionOverlay = () => {
        if (!selectionCtx) return;
        selectionCtx.clearRect(0, 0, selectionCanvas.width, selectionCanvas.height);
        const selected = findSelectedLayer();
        selectionCanvas.dataset.selectedLayerId = selected ? String(selected.id) : '';
        selectionCanvas.dataset.locked = selected && isPrivacyLayer(selected) ? 'true' : 'false';
        const canTransform = !!selected && !isPrivacyLayer(selected) && selected.tool !== 'crop'
          && selected.visible !== false;
        const scale = navigator && navigator.getScale ? navigator.getScale() : 1;
        const geometry = selected && selected.visible !== false && selected.tool !== 'crop'
          ? getLayerGeometry(selected, scale) : null;
        selectionCanvas.dataset.selectedLayerCenter = geometry ? JSON.stringify(geometry.center) : '';
        const handles = {};
        selectionCanvas.dataset.transformMode = activeTransformMode;
        if (geometry && canTransform && activeTransformMode === 'resize') {
          ['nw', 'ne', 'se', 'sw'].forEach((name, index) => { handles[name] = geometry.corners[index]; });
        }
        if (geometry && canTransform && activeTransformMode === 'rotate') {
          handles.rotate = geometry.rotateHandle;
        }
        if (geometry && canTransform) handles.center = geometry.center;
        selectionCanvas.dataset.transformHandles = JSON.stringify(handles);
        if (!geometry) return;
        selectionCtx.save();
        selectionCtx.lineWidth = Math.max(2, image.naturalWidth / 900);
        selectionCtx.setLineDash([Math.max(5, image.naturalWidth / 120), Math.max(3, image.naturalWidth / 220)]);
        selectionCtx.strokeStyle = isPrivacyLayer(selected) ? '#ffbf5c' : '#62d7ff';
        selectionCtx.shadowColor = 'rgba(0,0,0,.85)';
        selectionCtx.shadowBlur = Math.max(2, image.naturalWidth / 500);
        selectionCtx.beginPath();
        selectionCtx.moveTo(geometry.corners[0].x, geometry.corners[0].y);
        for (let index = 1; index < geometry.corners.length; index++) selectionCtx.lineTo(geometry.corners[index].x, geometry.corners[index].y);
        selectionCtx.closePath(); selectionCtx.stroke();
        selectionCtx.restore();
        if (!canTransform || activeTransformMode === 'move') return;
        const radius = geometry.handleRadius;
        selectionCtx.save();
        selectionCtx.lineWidth = Math.max(1.5, image.naturalWidth / 1100);
        selectionCtx.setLineDash([]);
        if (activeTransformMode === 'resize') {
          selectionCtx.strokeStyle = '#07566d';
          selectionCtx.fillStyle = '#f4fcff';
          geometry.corners.forEach(point => {
            selectionCtx.beginPath();
            selectionCtx.arc(point.x, point.y, radius * 0.76, 0, Math.PI * 2);
            selectionCtx.fill();
            selectionCtx.stroke();
            selectionCtx.beginPath();
            selectionCtx.arc(point.x, point.y, Math.max(1.5, radius * 0.2), 0, Math.PI * 2);
            selectionCtx.fillStyle = '#167d9a';
            selectionCtx.fill();
            selectionCtx.fillStyle = '#f4fcff';
          });
        } else if (activeTransformMode === 'rotate') {
          selectionCtx.beginPath();
          selectionCtx.moveTo((geometry.corners[0].x + geometry.corners[1].x) / 2,
            (geometry.corners[0].y + geometry.corners[1].y) / 2);
          selectionCtx.lineTo(geometry.rotateHandle.x, geometry.rotateHandle.y);
          selectionCtx.strokeStyle = '#d2a8ff';
          selectionCtx.stroke();
          selectionCtx.beginPath();
          selectionCtx.arc(geometry.rotateHandle.x, geometry.rotateHandle.y, radius * 0.96, 0, Math.PI * 2);
          selectionCtx.fillStyle = '#a66be8';
          selectionCtx.fill();
          selectionCtx.strokeStyle = '#3d1f5c';
          selectionCtx.stroke();
          selectionCtx.fillStyle = '#ffffff';
          selectionCtx.font = '700 ' + Math.max(13, radius * 1.35) + 'px system-ui,sans-serif';
          selectionCtx.textAlign = 'center';
          selectionCtx.textBaseline = 'middle';
          selectionCtx.fillText('↻', geometry.rotateHandle.x, geometry.rotateHandle.y + radius * 0.03);
        }
        selectionCtx.restore();
      };
      const setLayerPropertiesOpen = open => {
        const shouldOpen = Boolean(open && findSelectedLayer());
        layerProperties.hidden = !shouldOpen;
        layerProperties.classList.toggle('is-open', shouldOpen);
        if (shouldOpen && mobileEditor) {
          // The compact layer strip expands automatically when its inspector opens.
          layerPanel.dataset.mobileExpanded = 'true';
          updateStudioButtonLabel(layerToggle, 'Hide layers');
          layerToggle.setAttribute('aria-expanded', 'true');
          layerToggle.setAttribute('aria-label', 'Hide screenshot layers');
        }
        editLayerButton.setAttribute('aria-expanded', String(shouldOpen));
        updateStudioButtonLabel(editLayerButton, shouldOpen ? 'Done' : 'Edit');
        editLayerButton.setAttribute('aria-label', 'Edit selected layer properties');
      };
      const refreshLayerProperties = () => {
        const selected = findSelectedLayer();
        editLayerButton.disabled = !selected;
        if (!selected) {
          setLayerPropertiesOpen(false);
          layerPropertiesHint.textContent = 'Select a layer to edit its properties.';
          propertyColour.disabled = true;
          propertyWidth.disabled = true;
          propertyText.disabled = true;
          propertyFont.disabled = true;
          return;
        }
        const privacy = isPrivacyLayer(selected);
        const isText = selected.tool === 'text';
        const isCrop = selected.tool === 'crop';
        const isEraser = selected.tool === 'eraser';
        layerPropertiesHint.textContent = privacy
          ? 'Privacy layers are protected: their style and visibility cannot be changed here.'
          : isCrop
            ? 'Crop frames are adjusted with the Crop tool on the canvas.'
            : 'Changes apply only to the selected layer and are saved in your editable draft.';
        propertyColourLabel.hidden = privacy || isCrop || isEraser;
        propertyWidthLabel.hidden = privacy || isCrop || isText;
        propertyTextLabel.hidden = !isText;
        propertyFontLabel.hidden = !isText;
        propertyColour.disabled = privacy || isCrop || isEraser;
        propertyWidth.disabled = privacy || isCrop || isText;
        propertyText.disabled = privacy || !isText;
        propertyFont.disabled = privacy || !isText;
        if (/^#[0-9a-f]{6}$/i.test(String(selected.color || ''))) propertyColour.value = selected.color;
        propertyWidth.value = String(Math.max(1, Math.min(80, Math.round(Number(selected.width) || 7))));
        if (document.activeElement !== propertyText) propertyText.value = isText ? String(selected.text || '').slice(0, 120) : '';
        propertyFont.value = String(Math.max(10, Math.min(200, Math.round(Number(selected.fontSize) || 28))));
        updateStudioButtonLabel(editLayerButton, layerProperties.hidden ? 'Edit' : 'Done');
        editLayerButton.setAttribute('aria-label', 'Edit selected layer properties');
        editLayerButton.setAttribute('aria-expanded', String(!layerProperties.hidden));
      };
      editLayerButton.addEventListener('click', () => setLayerPropertiesOpen(layerProperties.hidden));
      closeLayerProperties.addEventListener('click', () => setLayerPropertiesOpen(false));
      propertyColour.addEventListener('input', () => {
        beginInspectorHistory();
        const selected = findSelectedLayer();
        if (!selected || isPrivacyLayer(selected) || selected.tool === 'crop' || selected.tool === 'eraser') return;
        selected.color = propertyColour.value;
        redraw();
      });
      propertyWidth.addEventListener('input', () => {
        beginInspectorHistory();
        const selected = findSelectedLayer();
        if (!selected || isPrivacyLayer(selected) || selected.tool === 'crop' || selected.tool === 'text') return;
        selected.width = Math.max(1, Math.min(80, Number(propertyWidth.value) || 1));
        redraw();
      });
      propertyText.addEventListener('input', () => {
        beginInspectorHistory();
        const selected = findSelectedLayer();
        if (!selected || selected.tool !== 'text' || isPrivacyLayer(selected)) return;
        selected.text = propertyText.value.slice(0, 120);
        redraw();
      });
      propertyFont.addEventListener('input', () => {
        beginInspectorHistory();
        const selected = findSelectedLayer();
        if (!selected || selected.tool !== 'text' || isPrivacyLayer(selected)) return;
        selected.fontSize = Math.max(10, Math.min(200, Number(propertyFont.value) || 10));
        redraw();
      });
      [propertyColour, propertyWidth, propertyText, propertyFont].forEach(input => {
        input.addEventListener('change', () => commitPendingInspectorHistory());
        input.addEventListener('blur', () => commitPendingInspectorHistory());
      });

      let lastLayerListSignature = null;
      const refreshLayers = () => {
        layerHead.querySelector('.bug-studio-layer-count').textContent = String(strokes.length);
        canvas.dataset.selectedLayerId = selectedLayerId === null ? '' : String(selectedLayerId);
        const selectedForData = findSelectedLayer();
        canvas.dataset.selectedLayerRotation = selectedForData ? String(Number(selectedForData.rotation) || 0) : '';
        canvas.dataset.selectedLayerFontSize = selectedForData && selectedForData.tool === 'text'
          ? String(Number(selectedForData.fontSize) || 24) : '';
        const canTransform = !!selectedForData && !isPrivacyLayer(selectedForData)
          && selectedForData.tool !== 'crop' && selectedForData.visible !== false;
        transformBar.hidden = !canTransform;
        if (canTransform) transformBarTitle.textContent = strokeLabel(selectedForData) + ' selected';
        redrawSelectionOverlay();
        refreshLayerProperties();
        const layerListSignature = String(selectedLayerId === null ? '' : selectedLayerId) + '|' + strokes
          .map(stroke => [stroke.id, stroke.tool, stroke.visible === false ? 0 : 1, strokeLabel(stroke)].join(':'))
          .join('|');
        if (layerListSignature === lastLayerListSignature) return;
        lastLayerListSignature = layerListSignature;
        layerList.replaceChildren();
        if (!strokes.length) {
          layerList.append(el('p', 'bug-studio-empty-layers', 'Your edits will appear here.'));
          return;
        }
        for (let index = strokes.length - 1; index >= 0; index--) {
          const stroke = strokes[index];
          const row = el('div', 'bug-studio-layer-row' + (selectedLayerId === stroke.id ? ' is-selected' : ''));
          row.dataset.layerId = String(stroke.id);
          const name = el('button', 'bug-studio-layer-name', strokeLabel(stroke));
          name.type = 'button';
          name.title = 'Select layer';
          name.setAttribute('aria-pressed', String(selectedLayerId === stroke.id));
          name.onclick = () => {
            selectedLayerId = stroke.id;
            showSelectedTransformTools(stroke);
            refreshLayers();
          };
          const privacy = isPrivacyLayer(stroke);
          const visibility = setStudioButtonFace(el('button', 'bug-studio-layer-action'),
            privacy ? 'lock' : (stroke.visible === false ? 'eyeOff' : 'eye'),
            privacy ? 'Privacy layers are locked on' : (stroke.visible === false ? 'Show layer' : 'Hide layer'));
          visibility.classList.add('is-icon-only');
          visibility.type = 'button';
          visibility.disabled = privacy;
          visibility.onclick = () => {
            animateStudioButton(visibility, 'tap');
            commitPendingInspectorHistory();
            const before = captureEditorHistoryState();
            stroke.visible = stroke.visible === false;
            recordEditorHistorySnapshot(before);
            redraw();
          };
          const up = setStudioButtonFace(el('button', 'bug-studio-layer-action'), 'chevronUp', 'Move layer up');
          up.classList.add('is-icon-only');
          up.type = 'button';
          up.title = 'Move layer up';
          up.disabled = index === strokes.length - 1;
          up.onclick = () => {
            animateStudioButton(up, 'tap');
            commitPendingInspectorHistory();
            const before = captureEditorHistoryState();
            const item = strokes.splice(index, 1)[0];
            strokes.splice(index + 1, 0, item);
            recordEditorHistorySnapshot(before);
            redraw();
          };
          const down = setStudioButtonFace(el('button', 'bug-studio-layer-action'), 'chevronDown', 'Move layer down');
          down.classList.add('is-icon-only');
          down.type = 'button';
          down.title = 'Move layer down';
          down.disabled = index === 0;
          down.onclick = () => {
            animateStudioButton(down, 'tap');
            commitPendingInspectorHistory();
            const before = captureEditorHistoryState();
            const item = strokes.splice(index, 1)[0];
            strokes.splice(index - 1, 0, item);
            recordEditorHistorySnapshot(before);
            redraw();
          };
          const remove = setStudioButtonFace(el('button', 'bug-studio-layer-action bug-studio-layer-remove'), 'clear', privacy ? 'Remove this privacy effect' : 'Delete layer');
          remove.classList.add('is-icon-only');
          remove.type = 'button';
          remove.title = privacy ? 'Remove this privacy effect' : 'Delete layer';
          remove.onclick = () => {
            animateStudioButton(remove, 'tap');
            const position = strokes.findIndex(item => item.id === stroke.id);
            if (position < 0) return;
            commitPendingInspectorHistory();
            const before = captureEditorHistoryState();
            strokes.splice(position, 1);
            if (selectedLayerId === stroke.id) selectedLayerId = null;
            recordEditorHistorySnapshot(before);
            redraw();
          };
          row.append(name, visibility, up, down, remove);
          layerList.append(row);
        }
      };

      const redrawCrop = () => {
        cropCtx.clearRect(0, 0, cropCanvas.width, cropCanvas.height);
        const selectedCrop = latestCrop() || (activeStroke && activeStroke.tool === 'crop' ? activeStroke : null);
        if (!selectedCrop || !selectedCrop.points || selectedCrop.points.length < 1) return;
        const a = selectedCrop.points[0];
        const b = selectedCrop.points[selectedCrop.points.length - 1] || a;
        const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
        const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
        if (w < 2 || h < 2) return;
        cropCtx.save();
        cropCtx.fillStyle = 'rgba(5, 10, 20, .34)';
        cropCtx.fillRect(0, 0, cropCanvas.width, cropCanvas.height);
        cropCtx.clearRect(x, y, w, h);
        cropCtx.strokeStyle = '#ffffff';
        cropCtx.lineWidth = Math.max(2, image.naturalWidth / 700);
        cropCtx.setLineDash([12, 8]);
        cropCtx.strokeRect(x, y, w, h);
        cropCtx.restore();
      };

      const redrawDrawingOnly = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        strokes.filter(stroke => stroke.tool !== 'crop' && !isPrivacyLayer(stroke) && stroke.visible !== false)
          .forEach(stroke => drawStroke(ctx, stroke, image));
        if (activeStroke && activeStroke.tool !== 'crop' && !isPrivacyLayer(activeStroke)) {
          drawStroke(ctx, activeStroke, image);
        }
        // Locked privacy masks remain visible above ordinary annotation and eraser strokes.
        strokes.filter(isPrivacyLayer)
          .forEach(stroke => drawStroke(ctx, { ...stroke, visible: true }, image));
        if (activeStroke && isPrivacyLayer(activeStroke)) drawStroke(ctx, activeStroke, image);
        redrawCrop();
        redrawSelectionOverlay();
      };
      const redraw = () => {
        redrawDrawingOnly();
        updateResizeHint();
        refreshHistoryButtons();
        resetCrop.disabled = !latestCrop();
        refreshLayers();
        scheduleProjectAutosave();
      };

      const distanceToSegment = (point, start, end) => {
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const lengthSquared = dx * dx + dy * dy;
        const t = lengthSquared
          ? Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared))
          : 0;
        return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
      };
      const hitTestLayer = (point, scale) => {
        const tolerance = Math.max(8 / Math.max(0.05, scale), 3);
        for (let index = strokes.length - 1; index >= 0; index--) {
          const stroke = strokes[index];
          if (!stroke || stroke.visible === false || stroke.tool === 'crop'
            || !Array.isArray(stroke.points) || !stroke.points.length) continue;
          const points = stroke.points;
          const first = points[0];
          const last = points[points.length - 1] || first;
          const left = Math.min(first.x, last.x);
          const top = Math.min(first.y, last.y);
          const widthValue = Math.max(1, Math.abs(last.x - first.x));
          const heightValue = Math.max(1, Math.abs(last.y - first.y));
          const locked = isPrivacyLayer(stroke);
          const pad = tolerance + Math.max(0, Number(stroke.width) || 1) * (stroke.tool === 'highlight' ? 1.8 : 1.1);
          let hit = false;

          if (locked || stroke.tool === 'spotlight') {
            hit = point.x >= left - pad && point.x <= left + widthValue + pad
              && point.y >= top - pad && point.y <= top + heightValue + pad;
          } else if (stroke.tool === 'text') {
            ctx.save();
            const fontSizeValue = Math.max(10, Number(stroke.fontSize) || 24);
            ctx.font = '700 ' + fontSizeValue + 'px system-ui, sans-serif';
            const rows = String(stroke.text || '').split(/\r?\n/).slice(0, 8);
            const textWidth = rows.reduce((maximum, row) => Math.max(maximum, ctx.measureText(row.slice(0, 120)).width), 30);
            ctx.restore();
            const textHeight = Math.max(fontSizeValue, rows.length * fontSizeValue * 1.25);
            hit = point.x >= first.x - pad && point.x <= first.x + textWidth + pad
              && point.y >= first.y - pad && point.y <= first.y + textHeight + pad;
          } else if (stroke.tool === 'rect') {
            const inside = point.x >= left - pad && point.x <= left + widthValue + pad
              && point.y >= top - pad && point.y <= top + heightValue + pad;
            const nearEdge = Math.min(
              Math.abs(point.x - left), Math.abs(point.x - (left + widthValue)),
              Math.abs(point.y - top), Math.abs(point.y - (top + heightValue))
            ) <= pad;
            hit = inside && nearEdge;
          } else if (stroke.tool === 'ellipse') {
            const rx = Math.max(1, widthValue / 2), ry = Math.max(1, heightValue / 2);
            const nx = (point.x - (first.x + last.x) / 2) / rx;
            const ny = (point.y - (first.y + last.y) / 2) / ry;
            hit = Math.abs(Math.hypot(nx, ny) - 1) * Math.min(rx, ry) <= pad;
          } else if (stroke.tool === 'line' || stroke.tool === 'arrow') {
            hit = distanceToSegment(point, first, last) <= pad + (stroke.tool === 'arrow' ? Number(stroke.width || 1) * 3 : 0);
          } else {
            for (let segment = 1; segment < points.length; segment++) {
              if (distanceToSegment(point, points[segment - 1], points[segment]) <= pad) {
                hit = true;
                break;
              }
            }
            if (!hit && points.length === 1) hit = Math.hypot(point.x - first.x, point.y - first.y) <= pad;
          }

          if (hit) {
            return {
              id: stroke.id,
              locked: locked || stroke.tool === 'crop',
              points: points.map(item => ({ x: item.x, y: item.y }))
            };
          }
        }
        return null;
      };
      const showSelectedTransformTools = (selected, resetMode = true) => {
        const canTransform = !!selected && !isPrivacyLayer(selected)
          && selected.tool !== 'crop' && selected.visible !== false;
        transformBar.hidden = !canTransform;
        if (!canTransform) return;
        transformBarTitle.textContent = strokeLabel(selected) + ' selected';
        if (resetMode) {
          activeTransformMode = 'move';
          transformBar.dataset.mode = activeTransformMode;
          transformModeButtons.forEach((item, key) => {
            item.setAttribute('aria-pressed', String(key === activeTransformMode));
          });
          transformModeHint.textContent = 'Drag the selected mark itself to reposition it.';
        }
        if (mobileEditor) {
          layerPanel.dataset.mobileExpanded = 'true';
          updateStudioButtonLabel(layerToggle, 'Hide layers');
          layerToggle.setAttribute('aria-expanded', 'true');
          layerToggle.setAttribute('aria-label', 'Hide screenshot layers');
        }
      };
      const selectLayerAtPoint = (event, point, scale) => {
        const target = hitTestLayer(point, scale);
        if (!target) return null;
        const selectionChanged = selectedLayerId !== target.id;
        selectedLayerId = target.id;
        const selected = findSelectedLayer();
        showSelectedTransformTools(selected, selectionChanged);
        refreshLayers();
        if (target.locked) {
          note.textContent = 'This privacy layer is protected and cannot be moved on the canvas.';
        } else {
          note.textContent = 'Selected ' + strokeLabel(selected) + '. Use Move, Resize or Rotate below the layer heading.';
        }
        return target;
      };
      const clearLayerSelection = () => {
        if (selectedLayerId === null) return;
        selectedLayerId = null;
        transformBar.hidden = true;
        setLayerPropertiesOpen(false);
        refreshLayers();
      };
      const moveSelectedLayer = (interaction, point) => {
        const selected = strokes.find(stroke => stroke.id === interaction.layerId);
        if (!selected || isPrivacyLayer(selected) || selected.tool === 'crop'
          || !Array.isArray(interaction.startPoints) || interaction.startPoints.length !== selected.points.length) return;
        const dx = point.x - interaction.startPoint.x;
        const dy = point.y - interaction.startPoint.y;
        selected.points = interaction.startPoints.map(item => ({ x: item.x + dx, y: item.y + dy }));
        redrawDrawingOnly();
      };
      const finishSelectedLayerMove = interaction => {
        const selected = strokes.find(stroke => stroke.id === interaction.layerId);
        if (interaction.moved && selected && !isPrivacyLayer(selected)) {
          commitPendingInspectorHistory();
          recordEditorHistorySnapshot(interaction.historyBefore);
          redraw();
          note.textContent = strokeLabel(selected) + ' moved. The position is saved in your editable draft.';
        }
      };

      const transformSelectedLayer = (interaction, point) => {
        const selected = strokes.find(stroke => stroke.id === interaction.layerId);
        if (!selected || isPrivacyLayer(selected) || selected.tool === 'crop') return;
        if (interaction.type === 'rotate-layer') {
          const angle = Math.atan2(point.y - interaction.center.y, point.x - interaction.center.x);
          let rotation = interaction.startRotation + angle - interaction.startAngle;
          rotation = ((rotation + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
          selected.rotation = rotation;
        } else if (interaction.type === 'resize-layer') {
          const localPointer = rotateLayerPoint(point, interaction.center, -(interaction.rotation || 0));
          const dx = interaction.cornerStart.x - interaction.anchor.x;
          const dy = interaction.cornerStart.y - interaction.anchor.y;
          const scaleX = Math.max(0.08, Math.min(20, dx ? (localPointer.x - interaction.anchor.x) / dx : 1));
          const scaleY = Math.max(0.08, Math.min(20, dy ? (localPointer.y - interaction.anchor.y) / dy : 1));
          selected.points = interaction.startPoints.map(original => {
            const local = rotateLayerPoint(original, interaction.center, -(interaction.rotation || 0));
            const scaled = {
              x: interaction.anchor.x + (local.x - interaction.anchor.x) * scaleX,
              y: interaction.anchor.y + (local.y - interaction.anchor.y) * scaleY
            };
            return rotateLayerPoint(scaled, interaction.center, interaction.rotation || 0);
          });
          const averageScale = Math.sqrt(scaleX * scaleY);
          const startDiagonal = Math.hypot(dx, dy);
          const currentDiagonal = Math.hypot(
            localPointer.x - interaction.anchor.x,
            localPointer.y - interaction.anchor.y
          );
          const proportionalScale = Math.max(0.08, Math.min(20,
            startDiagonal > 0 ? currentDiagonal / startDiagonal : averageScale
          ));
          if (selectionCanvas) {
            selectionCanvas.dataset.lastLayerTransform = JSON.stringify({
              scaleX, scaleY, proportionalScale, handle: interaction.handle || ''
            });
          }
          if (selected.tool === 'text') {
            // Text should keep its proportions when a corner is dragged.
            selected.fontSize = Math.max(10, Math.min(1600, interaction.startFontSize * proportionalScale));
          } else {
            selected.width = Math.max(0.5, Math.min(500, interaction.startWidth * averageScale));
          }
        } else return;
        if (Math.hypot(point.x - interaction.startPoint.x, point.y - interaction.startPoint.y) > 0.5) interaction.moved = true;
        redrawDrawingOnly();
      };
      const finishSelectedLayerTransform = interaction => {
        const selected = strokes.find(stroke => stroke.id === interaction.layerId);
        if (interaction.moved && selected && !isPrivacyLayer(selected)) {
          commitPendingInspectorHistory();
          recordEditorHistorySnapshot(interaction.historyBefore);
          redraw();
          note.textContent = strokeLabel(selected) + (interaction.type === 'rotate-layer'
            ? ' rotated. The change is saved in your editable draft.'
            : ' resized. The change is saved in your editable draft.');
        }
      };

      const finishStroke = () => {
        if (!activeStroke) return;
        commitPendingInspectorHistory();
        const historyBefore = captureEditorHistoryState();
        const stroke = activeStroke;
        activeStroke = null;
        if (stroke.tool === 'crop') {
          const first = stroke.points[0];
          const last = stroke.points[stroke.points.length - 1] || first;
          if (Math.abs(last.x - first.x) < 12 || Math.abs(last.y - first.y) < 12) {
            note.textContent = 'That crop is too small. Drag a larger rectangle or reset the crop.';
            redraw();
            return;
          }
          // Keep one active crop at a time so export dimensions are predictable.
          strokes = strokes.filter(item => item.tool !== 'crop');
        } else if (stroke.points.length === 1 && stroke.tool !== 'text') {
          const point = stroke.points[0];
          stroke.points.push({ x: point.x + 0.1, y: point.y + 0.1 });
        }
        stroke.id = nextLayerId++;
        stroke.visible = true;
        stroke.name = strokeLabel(stroke);
        strokes.push(stroke);
        selectedLayerId = stroke.id;
        recordEditorHistorySnapshot(historyBefore);
        redraw();
      };

      navigator = createImageNavigator(
        viewport, stage, image.naturalWidth, image.naturalHeight,
        () => currentTool,
        (event, point, scale) => {
          if (currentTool === 'text') {
            const value = textInput.value.trim();
            if (!value) {
              note.textContent = 'Type your label in the Text to insert field first.';
              textInput.focus();
              return false;
            }
            commitPendingInspectorHistory();
            const historyBefore = captureEditorHistoryState();
            const textStroke = {
              id: nextLayerId++,
              tool: 'text',
              text: value.slice(0, 120),
              fontSize: Math.max(12, Number(fontSize.value) / Math.max(0.05, scale)),
              color: colour.value,
              width: 1,
              points: [point],
              visible: true
            };
            strokes.push(textStroke);
            selectedLayerId = textStroke.id;
            recordEditorHistorySnapshot(historyBefore);
            redraw();
            return false;
          }
          activeStroke = {
            tool: currentTool,
            color: currentTool === 'cover' ? '#111827' : currentTool === 'spotlight' ? '#ffffff' : colour.value,
            width: Math.max(1, Number(width.value) / Math.max(0.05, scale)),
            pixelSize: Math.max(5, Number(width.value) * 2),
            // Geometric tools need a fixed origin AND a live opposite corner.
            // Previously the first move replaced the only point, collapsing
            // circles and rectangles to a zero-size shape on touch devices.
            points: ['line', 'arrow', 'rect', 'ellipse', 'spotlight', 'crop'].includes(currentTool)
              ? [point, { x: point.x, y: point.y }]
              : [point]
          };
          redraw();
          return true;
        },
        (event, point) => {
          if (!activeStroke) return;
          if (['line', 'arrow', 'rect', 'ellipse', 'spotlight', 'crop'].includes(activeStroke.tool)) {
            activeStroke.points[activeStroke.points.length - 1] = point;
          } else {
            const previous = activeStroke.points[activeStroke.points.length - 1];
            if (Math.hypot(point.x - previous.x, point.y - previous.y) > 0.65) activeStroke.points.push(point);
          }
          redraw();
        },
        finishStroke,
        {
          slider: zoom, readout: zoomReadout, zoomIn, zoomOut, fit: fitButton,
          mapPoint: mapEditorPoint,
          getTransformMode: () => activeTransformMode,
          pointBounds: () => ({ width: image.naturalWidth, height: image.naturalHeight }),
          selectLayerAtPoint,
          hitTestTransformHandle,
          clearLayerSelection,
          moveSelectedLayer,
          transformSelectedLayer,
          captureHistoryState: captureEditorHistoryState,
          finishLayerMove: finishSelectedLayerMove,
          finishLayerTransform: finishSelectedLayerTransform
        }
      );

      const undoAction = () => {
        if (activeStroke) {
          activeStroke = null;
          redraw();
          return;
        }
        commitPendingInspectorHistory();
        if (!undoStack.length) return;
        const current = captureEditorHistoryState();
        const previous = undoStack.pop();
        redoStack.push(current);
        if (redoStack.length > MAX_EDITOR_HISTORY) redoStack.shift();
        applyEditorHistoryState(previous);
      };
      const redoAction = () => {
        commitPendingInspectorHistory();
        if (!redoStack.length) return;
        const current = captureEditorHistoryState();
        const next = redoStack.pop();
        undoStack.push(current);
        if (undoStack.length > MAX_EDITOR_HISTORY) undoStack.shift();
        applyEditorHistoryState(next);
      };
      const clearAction = () => {
        if (!strokes.length) return;
        commitPendingInspectorHistory();
        const before = captureEditorHistoryState();
        strokes = [];
        selectedLayerId = null;
        recordEditorHistorySnapshot(before);
        redraw();
      };
      undo.addEventListener('click', undoAction);
      redo.addEventListener('click', redoAction);
      clear.addEventListener('click', clearAction);
      resetCrop.addEventListener('click', () => {
        if (!latestCrop()) return;
        commitPendingInspectorHistory();
        const before = captureEditorHistoryState();
        strokes = strokes.filter(stroke => stroke.tool !== 'crop');
        recordEditorHistorySnapshot(before);
        redraw();
        note.textContent = 'Crop removed. The full screenshot will be saved.';
      });

      let closed = false;
      const cleanup = () => {
        if (closed) return false;
        closed = true;
        void flushProjectAutosave();
        navigator.destroy();
        overlay.remove();
        return true;
      };
      const cancelEditor = async () => {
        const saved = await flushProjectAutosave();
        if (!saved) {
          note.textContent = 'Your editable draft is not saved yet. Open Projects to save a separate version or export a project file before closing.';
          return;
        }
        if (cleanup() && onCancel) onCancel();
      };
      const openProjectLibrary = async () => {
        const returnFocus = document.activeElement;
        await flushProjectAutosave();
        const cloudAccount = getScreenshotStudioAccount();
        const overlayLibrary = el('section', 'bug-project-library-overlay');
        overlayLibrary.setAttribute('role', 'dialog');
        overlayLibrary.setAttribute('aria-modal', 'true');
        overlayLibrary.setAttribute('aria-label', 'Screenshot project library');
        overlayLibrary.setAttribute('data-bug-capture-ignore', '');
        const card = el('div', 'bug-project-library-card');
        const head = el('header', 'bug-project-library-head');
        const title = el('div', 'bug-project-library-title');
        title.append(el('strong', '', 'Your screenshots'), el('span', '', 'Your drafts and saved edits, all in one place.'));
        const closeLibrary = el('button', 'bug-editor-close', 'Close');
        closeLibrary.type = 'button';
        closeLibrary.setAttribute('aria-label', 'Close saved screenshots');
        const closeLibraryDialog = () => {
          overlayLibrary.remove();
          if (returnFocus && returnFocus.isConnected && typeof returnFocus.focus === 'function') {
            returnFocus.focus();
          }
        };
        closeLibrary.addEventListener('click', closeLibraryDialog);
        head.append(title, closeLibrary);
        const notice = el('p', 'bug-project-library-notice',
          'Your work saves on this device as you edit. Give a project a name to keep a copy.');
        notice.setAttribute('role', 'note');
        const actions = el('div', 'bug-project-library-actions');
        const saveCurrent = el('button', 'bug-tool-button', 'Save project');
        const exportCurrent = el('button', 'bug-tool-button', 'Export project');
        const importProject = el('button', 'bug-tool-button', 'Import project');
        const cloudBackup = el('button', 'bug-tool-button', cloudSyncEnabled ? 'Sync backup' : 'Back up to cloud');
        cloudBackup.type = 'button';
        cloudBackup.disabled = !cloudAccount.db || !cloudAccount.uid || cloudRole === 'view';
        if (cloudRole === 'view') cloudBackup.title = 'This shared project is view-only. Local edits cannot be synced to the shared cloud project.';
        else if (!cloudAccount.db || !cloudAccount.uid) cloudBackup.title = 'Sign in to back up projects to your private account.';
        [saveCurrent, exportCurrent, importProject].forEach(button => { button.type = 'button'; });
        const cloudInfo = el('p', 'bug-project-library-notice',
          !cloudAccount.db || !cloudAccount.uid
            ? 'Sign in to your BECE Hub account to back up your screenshots privately or share them. Until then, your local projects stay on this device and are not uploaded or shared. You can create revocable share links later.'
            : 'Your backups are private unless you choose to share them. You can invite someone, choose view or edit access, and revoke access later. Your local copies stay available offline.');
        const inviteHeading = el('strong', 'bug-project-library-cloud-heading', 'Invitations');
        const inviteList = el('div', 'bug-project-library-list');
        const invitePanel = el('section', 'bug-project-invitation-panel');
        invitePanel.append(inviteHeading, inviteList);
        const cloudList = el('div', 'bug-project-library-list');
        const cloudHeading = el('strong', 'bug-project-library-cloud-heading', 'Cloud backups');
        const cloudPanel = el('section', 'bug-project-cloud-panel');
        cloudPanel.append(cloudHeading, cloudInfo, invitePanel, cloudBackup, cloudList);
        const cloudDetails = document.createElement('details');
        cloudDetails.className = 'bug-project-cloud-details';
        const cloudSummary = document.createElement('summary');
        cloudSummary.textContent = 'Backup & sharing';
        cloudDetails.append(cloudSummary, cloudPanel);
        let cloudLibraryLoaded = false;
        cloudDetails.addEventListener('toggle', () => {
          if (!cloudDetails.open || cloudLibraryLoaded) return;
          cloudLibraryLoaded = true;
          void renderCloudInvitations();
          void renderCloudProjects();
        });
        const importInput = document.createElement('input');
        importInput.type = 'file';
        importInput.accept = '.beceproject,application/json';
        importInput.hidden = true;
        actions.append(exportCurrent, importProject, importInput);
        const saveRow = el('div', 'bug-project-save-row');
        const saveNameInput = document.createElement('input');
        saveNameInput.type = 'text';
        saveNameInput.maxLength = 80;
        saveNameInput.value = projectName;
        saveNameInput.placeholder = 'Give this screenshot a name';
        saveNameInput.setAttribute('aria-label', 'Project name');
        saveCurrent.textContent = 'Save project';
        saveCurrent.classList.add('bug-project-save-button');
        saveRow.append(saveNameInput, saveCurrent);
        const fileDetails = document.createElement('details');
        fileDetails.className = 'bug-project-file-details';
        const fileSummary = document.createElement('summary');
        fileSummary.textContent = 'Import or export a project file';
        fileDetails.append(fileSummary, actions);
        const list = el('div', 'bug-project-library-list bug-project-local-list');
        card.append(head, notice, saveRow, list, fileDetails, cloudDetails);
        overlayLibrary.append(card);
        document.body.append(overlayLibrary);
        overlayLibrary.addEventListener('keydown', event => {
          if (event.key === 'Escape') {
            event.preventDefault();
            closeLibraryDialog();
            return;
          }
          if (event.key !== 'Tab') return;
          const focusable = [...overlayLibrary.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [href], [tabindex]:not([tabindex="-1"])'
          )].filter(node => !node.hidden && node.getAttribute('aria-hidden') !== 'true' && node.getClientRects().length > 0);
          if (!focusable.length) return;
          const first = focusable[0], last = focusable[focusable.length - 1];
          if (event.shiftKey && (document.activeElement === first || !overlayLibrary.contains(document.activeElement))) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && (document.activeElement === last || !overlayLibrary.contains(document.activeElement))) {
            event.preventDefault();
            first.focus();
          }
        });
        saveNameInput.focus();
        const playerName = uid => {
          const player = cloudAccount.players.find(item => item.uid === uid);
          return player ? player.displayName : 'BECE Hub player';
        };
        const renderCloudInvitations = async () => {
          inviteList.replaceChildren();
          if (!cloudAccount.db || !cloudAccount.uid) {
            inviteList.append(el('p', 'bug-project-library-empty', 'Sign in to see invitations to shared Screenshot Studio projects.'));
            return;
          }
          try {
            const invitations = await listScreenshotCloudInvitations(cloudAccount.db, cloudAccount.uid);
            if (!invitations.length) {
              inviteList.append(el('p', 'bug-project-library-empty', 'No pending project invitations.'));
              return;
            }
            invitations.forEach(invitation => {
              const row = el('article', 'bug-project-library-row bug-project-invitation-row');
              const details = el('div', 'bug-project-library-details');
              details.append(
                el('strong', '', invitation.projectName),
                el('span', '', 'Invited by ' + playerName(invitation.ownerUid) + ' · Permission: ' + (invitation.role === 'edit' ? 'Can edit' : 'View only'))
              );
              const accept = el('button', 'bug-tool-button', 'Accept');
              const decline = el('button', 'bug-tool-button bug-project-delete', 'Decline');
              accept.type = decline.type = 'button';
              accept.addEventListener('click', async () => {
                accept.disabled = decline.disabled = true;
                try {
                  await invitation.ref.update({
                    status: 'active',
                    acceptedAt: cloudServerTimestamp(),
                    updatedAt: cloudServerTimestamp()
                  });
                  await renderCloudInvitations();
                  await renderCloudProjects();
                } catch (error) {
                  cloudInfo.textContent = error && error.message ? error.message : 'Could not accept this project invitation.';
                  accept.disabled = decline.disabled = false;
                }
              });
              decline.addEventListener('click', async () => {
                accept.disabled = decline.disabled = true;
                try {
                  await invitation.ref.update({
                    status: 'declined',
                    acceptedAt: cloudServerTimestamp(),
                    updatedAt: cloudServerTimestamp()
                  });
                  await renderCloudInvitations();
                } catch (error) {
                  cloudInfo.textContent = error && error.message ? error.message : 'Could not decline this project invitation.';
                  accept.disabled = decline.disabled = false;
                }
              });
              row.append(details, accept, decline);
              inviteList.append(row);
            });
          } catch (error) {
            inviteList.append(el('p', 'bug-project-library-empty',
              error && error.message ? error.message : 'Project invitations could not be loaded.'));
          }
        };
        const openCollaboratorManager = async remote => {
          if (remote.ownerUid !== cloudAccount.uid) {
            cloudInfo.textContent = 'Only the owner of a cloud project can invite or remove collaborators.';
            return;
          }
          const projectRef = cloudAccount.db.collection('screenshotProjects').doc(remote.id);
          const overlay = el('section', 'bug-project-library-overlay bug-project-share-overlay');
          overlay.setAttribute('role', 'dialog');
          overlay.setAttribute('aria-modal', 'true');
          overlay.setAttribute('aria-label', 'Manage project collaborators');
          overlay.setAttribute('data-bug-capture-ignore', '');
          const panel = el('div', 'bug-project-library-card bug-project-share-card');
          const header = el('header', 'bug-project-library-head');
          const heading = el('div', 'bug-project-library-title');
          heading.append(
            el('strong', '', 'Manage collaborators'),
            el('span', '', String(remote.name || 'Screenshot project').slice(0, 80))
          );
          const close = el('button', 'bug-editor-close', 'Close');
          close.type = 'button';
          close.addEventListener('click', () => overlay.remove());
          header.append(heading, close);
          const intro = el('p', 'bug-project-library-notice',
            'Invite a signed-in BECE Hub player directly, or create a revocable link. Direct invitations and share links require acceptance. View access is read-only; edit access can sync project changes.');
          const form = el('div', 'bug-project-share-form');
          const playerSelect = document.createElement('select');
          playerSelect.className = 'adm-sel';
          playerSelect.setAttribute('aria-label', 'Player to invite');
          playerSelect.append(new Option('Choose a player', ''));
          cloudAccount.players
            .filter(player => player.uid !== cloudAccount.uid)
            .slice()
            .sort((a, b) => a.displayName.localeCompare(b.displayName))
            .forEach(player => playerSelect.append(new Option(player.displayName + ' · ' + player.uid.slice(0, 7), player.uid)));
          const permissionSelect = document.createElement('select');
          permissionSelect.className = 'adm-sel';
          permissionSelect.setAttribute('aria-label', 'Project permission');
          permissionSelect.append(new Option('View only', 'view'), new Option('Can edit', 'edit'));
          const inviteButton = el('button', 'btn btn-primary btn-sm', 'Send invitation');
          inviteButton.type = 'button';
          const list = el('div', 'bug-project-library-list bug-project-collaborator-list');
          const sharePanel = el('section', 'bug-project-share-links');
          const shareHeading = el('strong', 'bug-project-library-cloud-heading', 'Revocable share links');
          const shareDescription = el('p', 'bug-project-library-notice', 'Create a private link, choose view or edit access, and set an expiry. Anyone with the link must sign in and accept. For security, the raw link secret is copied when created but is not stored in Firestore; if you lose it, revoke the link and create a replacement.');
          const shareControls = el('div', 'bug-project-share-form');
          const shareRole = document.createElement('select');
          shareRole.className = 'adm-sel';
          shareRole.setAttribute('aria-label', 'Share link permission');
          shareRole.append(new Option('View only', 'view'), new Option('Can edit', 'edit'));
          const shareExpiry = document.createElement('select');
          shareExpiry.className = 'adm-sel';
          shareExpiry.setAttribute('aria-label', 'Share link expiry');
          shareExpiry.append(new Option('Expires in 1 day', '1'), new Option('Expires in 7 days', '7'), new Option('Expires in 30 days', '30'));
          const createShareLink = el('button', 'btn btn-primary btn-sm', 'Create share link');
          createShareLink.type = 'button';
          const shareMessage = el('p', 'bug-project-library-notice');
          const shareList = el('div', 'bug-project-library-list bug-project-share-link-list');
          shareControls.append(shareRole, shareExpiry, createShareLink);
          sharePanel.append(shareHeading, shareDescription, shareControls, shareMessage, shareList);
          const message = el('p', 'bug-project-library-notice');
          if (!cloudAccount.players.length) {
            message.textContent = 'The player directory is not loaded yet. Open the Friends tab, then return to Screenshot Studio to choose a player.';
          }
          if (cloudAccount.players.length <= 1) inviteButton.disabled = playerSelect.disabled = true;
          inviteButton.addEventListener('click', async () => {
            const targetUid = playerSelect.value;
            if (!targetUid || targetUid === cloudAccount.uid) {
              message.textContent = 'Choose another signed-in player first.';
              return;
            }
            inviteButton.disabled = true;
            try {
              const memberRef = projectRef.collection('collaborators').doc(targetUid);
              const existing = await memberRef.get();
              const role = permissionSelect.value === 'edit' ? 'edit' : 'view';
              if (existing.exists) {
                const status = String((existing.data() || {}).status || '');
                if (status === 'active') throw new Error('This player already has access. Change their permission below or revoke it first.');
                if (status === 'pending') {
                  await memberRef.update({ role, updatedAt: cloudServerTimestamp() });
                } else {
                  await memberRef.update({ role, status: 'pending', updatedAt: cloudServerTimestamp() });
                }
              } else {
                await memberRef.set({
                  uid: targetUid,
                  role,
                  status: 'pending',
                  invitedBy: cloudAccount.uid,
                  projectName: String(remote.name || 'Screenshot project').slice(0, 80),
                  createdAt: cloudServerTimestamp(),
                  updatedAt: cloudServerTimestamp()
                });
              }
              message.textContent = 'Invitation sent to ' + playerName(targetUid) + '. They must accept before the project becomes visible to them.';
              playerSelect.value = '';
              await renderMembers();
            } catch (error) {
              message.textContent = error && error.message ? error.message : 'Could not send this invitation.';
            } finally {
              inviteButton.disabled = false;
            }
          });
          const renderMembers = async () => {
            list.replaceChildren();
            try {
              const snapshot = await projectRef.collection('collaborators').orderBy('createdAt', 'desc').limit(100).get();
              if (snapshot.empty) {
                list.append(el('p', 'bug-project-library-empty', 'No collaborators yet.'));
                return;
              }
              snapshot.docs.forEach(document => {
                const member = document.data() || {};
                const row = el('article', 'bug-project-library-row bug-project-collaborator-row');
                const detail = el('div', 'bug-project-library-details');
                detail.append(
                  el('strong', '', playerName(document.id)),
                  el('span', '', 'Status: ' + String(member.status || 'unknown'))
                );
                const role = document.createElement('select');
                role.className = 'adm-sel';
                role.setAttribute('aria-label', 'Permission for ' + playerName(document.id));
                role.append(new Option('View only', 'view'), new Option('Can edit', 'edit'));
                role.value = member.role === 'edit' ? 'edit' : 'view';
                role.disabled = !['pending', 'active'].includes(member.status);
                const saveRole = el('button', 'bug-tool-button', 'Save permission');
                saveRole.type = 'button';
                saveRole.disabled = role.disabled;
                saveRole.addEventListener('click', async () => {
                  saveRole.disabled = true;
                  try {
                    await document.ref.update({ role: role.value, updatedAt: cloudServerTimestamp() });
                    message.textContent = 'Permission updated for ' + playerName(document.id) + '.';
                    await renderMembers();
                  } catch (error) {
                    message.textContent = error && error.message ? error.message : 'Could not update this permission.';
                    saveRole.disabled = false;
                  }
                });
                const actionLabel = member.status === 'pending' || member.status === 'active' ? 'Revoke' : 'Remove';
                const revoke = el('button', 'bug-tool-button bug-project-delete', actionLabel);
                revoke.type = 'button';
                revoke.addEventListener('click', async () => {
                  revoke.disabled = true;
                  try {
                    if (actionLabel === 'Revoke') {
                      await document.ref.update({ status: 'revoked', updatedAt: cloudServerTimestamp() });
                    } else {
                      await document.ref.delete();
                    }
                    message.textContent = 'Collaborator access updated.';
                    await renderMembers();
                    await renderCloudProjects();
                  } catch (error) {
                    message.textContent = error && error.message ? error.message : 'Could not revoke this invitation or access.';
                    revoke.disabled = false;
                  }
                });
                row.append(detail, role, saveRole, revoke);
                list.append(row);
              });
            } catch (error) {
              list.append(el('p', 'bug-project-library-empty',
                error && error.message ? error.message : 'Collaborator access could not be loaded.'));
            }
          };
          form.append(playerSelect, permissionSelect, inviteButton);
          panel.append(header, intro, form, message, list, sharePanel);
          overlay.append(panel);
          document.body.append(overlay);
          const knownShareTokens = new Map();
          const renderShareLinks = async () => {
            shareList.replaceChildren();
            try {
              const snapshot = await projectRef.collection('shareLinks').orderBy('createdAt', 'desc').limit(50).get();
              if (snapshot.empty) {
                shareList.append(el('p', 'bug-project-library-empty', 'No share links yet.'));
                return;
              }
              snapshot.docs.forEach(document => {
                const link = document.data() || {};
                const expiresAt = link.expiresAt && typeof link.expiresAt.toDate === 'function'
                  ? link.expiresAt.toDate() : new Date(link.expiresAt || 0);
                const expired = !Number.isFinite(expiresAt.getTime()) || expiresAt.getTime() <= Date.now();
                const active = link.active === true && !expired;
                const row = el('article', 'bug-project-library-row bug-project-share-link-row');
                const details = el('div', 'bug-project-library-details');
                details.append(
                  el('strong', '', (link.role === 'edit' ? 'Can edit' : 'View only') + ' · ' + (active ? 'Active' : expired ? 'Expired' : 'Revoked')),
                  el('span', '', 'Expires ' + (Number.isFinite(expiresAt.getTime()) ? expiresAt.toLocaleString() : 'unknown'))
                );
                const copy = el('button', 'bug-tool-button', 'Copy link');
                copy.type = 'button';
                const knownToken = knownShareTokens.get(document.id);
                copy.disabled = !active || !knownToken;
                copy.title = knownToken ? 'Copy this private share link' : 'The token is not stored in the cloud. Create a new link to copy it again.';
                copy.addEventListener('click', async () => {
                  const url = buildScreenshotShareUrl(remote.id, knownToken);
                  try {
                    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') throw new Error('Clipboard unavailable');
                    await navigator.clipboard.writeText(url);
                    shareMessage.textContent = 'Share link copied. Only share it with people you trust.';
                  } catch {
                    window.prompt('Copy this private Screenshot Studio link:', url);
                  }
                });
                const revoke = el('button', 'bug-tool-button bug-project-delete', 'Revoke');
                revoke.type = 'button';
                revoke.disabled = !active;
                revoke.addEventListener('click', async () => {
                  if (!window.confirm('Revoke this link? Anyone using it will lose access to this project.')) return;
                  revoke.disabled = true;
                  try {
                    await document.ref.update({ active: false, revokedAt: cloudServerTimestamp() });
                    shareMessage.textContent = 'Share link revoked. Its recipients can no longer read this project through that link.';
                    await renderShareLinks();
                    await renderCloudProjects();
                  } catch (error) {
                    shareMessage.textContent = error && error.message ? error.message : 'Could not revoke this share link.';
                    revoke.disabled = false;
                  }
                });
                row.append(details, copy, revoke);
                shareList.append(row);
              });
            } catch (error) {
              shareList.append(el('p', 'bug-project-library-empty',
                error && error.message ? error.message : 'Share links could not be loaded.'));
            }
          };
          createShareLink.addEventListener('click', async () => {
            createShareLink.disabled = true;
            try {
              const token = createScreenshotShareToken();
              const tokenHash = await hashScreenshotShareToken(token);
              const days = Math.max(1, Math.min(30, Number(shareExpiry.value) || 7));
              const expiresAt = new Date(Date.now() + days * 86400000);
              await projectRef.collection('shareLinks').doc(tokenHash).set({
                ownerUid: cloudAccount.uid,
                projectId: remote.id,
                projectName: String(remote.name || 'Screenshot project').slice(0, 80),
                role: shareRole.value === 'edit' ? 'edit' : 'view',
                active: true,
                createdAt: cloudServerTimestamp(),
                expiresAt
              });
              knownShareTokens.set(tokenHash, token);
              const url = buildScreenshotShareUrl(remote.id, token);
              try {
                if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') throw new Error('Clipboard unavailable');
                await navigator.clipboard.writeText(url);
                shareMessage.textContent = 'Share link created and copied. It expires in ' + days + ' day(s).';
              } catch {
                window.prompt('Copy this private Screenshot Studio link. It expires in ' + days + ' day(s):', url);
                shareMessage.textContent = 'Share link created. You can copy it from this prompt.';
              }
              await renderShareLinks();
            } catch (error) {
              shareMessage.textContent = error && error.message ? error.message : 'Could not create this share link.';
            } finally {
              createShareLink.disabled = false;
            }
          });
          await renderMembers();
          await renderShareLinks();
        };
        const renderCloudProjects = async () => {
          cloudList.replaceChildren();
          if (!cloudAccount.db || !cloudAccount.uid) {
            cloudList.append(el('p', 'bug-project-library-empty', 'Sign in to use private cloud backups. Local projects remain available on this device.'));
            return;
          }
          try {
            const cloudProjects = await listScreenshotCloudProjects(cloudAccount.db, cloudAccount.uid);
            if (!cloudProjects.length) {
              cloudList.append(el('p', 'bug-project-library-empty', 'No cloud backups yet. Back up this screenshot when you are signed in.'));
              return;
            }
            cloudProjects.forEach(remote => {
              const row = el('article', 'bug-project-library-row');
              row.dataset.cloudProjectId = remote.id;
              const details = el('div', 'bug-project-library-details');
              const savedDate = remote.updatedAt && typeof remote.updatedAt.toDate === 'function'
                ? remote.updatedAt.toDate().toLocaleString() : 'Cloud draft';
              details.append(
                el('strong', '', String(remote.name || 'Untitled cloud project').slice(0, 80)),
                el('span', '', (remote.sharedWithMe
                  ? 'Shared by ' + playerName(remote.ownerUid) + ' · ' + (remote.collaboratorRole === 'edit' ? 'Can edit' : 'View only')
                  : 'Private cloud backup · Owner') + ' · revision ' + String(remote.revision || 0) + ' · ' + savedDate)
              );
              const restore = el('button', 'bug-tool-button', 'Restore');
              restore.type = 'button';
              restore.addEventListener('click', async () => {
                restore.disabled = true;
                try {
                  const restored = await restoreScreenshotCloudProject(cloudAccount.db, cloudAccount.uid, remote.id, remote.collaboratorRole || 'owner');
                  await persistProjectRecord(restored);
                  overlayLibrary.remove();
                  if (!cleanup()) return;
                  openEditor(restored.imageData, onDone, onCancel, restored.sourceMeta || {}, {
                    privacyBaseData: restored.privacyBaseData || null,
                    project: restored
                  });
                } catch (error) {
                  cloudInfo.textContent = error && error.message ? error.message : 'Could not restore this cloud project.';
                  restore.disabled = false;
                }
              });
              const manageAccess = el('button', 'bug-tool-button', 'Manage access');
              manageAccess.type = 'button';
              manageAccess.hidden = remote.ownerUid !== cloudAccount.uid;
              manageAccess.addEventListener('click', () => openCollaboratorManager(remote));
              const removeCloud = el('button', 'bug-tool-button bug-project-delete', 'Delete cloud backup');
              removeCloud.type = 'button';
              removeCloud.hidden = remote.ownerUid !== cloudAccount.uid;
              removeCloud.addEventListener('click', async () => {
                if (!window.confirm('Permanently delete this private cloud backup? The local project on this device will not be deleted.')) return;
                removeCloud.disabled = true;
                try {
                  await deleteScreenshotCloudProject(cloudAccount.db, cloudAccount.uid, remote.id);
                  await renderCloudProjects();
                  if (remote.id === projectId) {
                    if (cloudSyncTimer) { window.clearTimeout(cloudSyncTimer); cloudSyncTimer = null; }
                    cloudSyncEnabled = false;
                    cloudRevision = undefined;
                    cloudBackup.textContent = 'Back up to cloud';
                    await persistProjectRecord(buildProjectSnapshot()).catch(() => {});
                  }
                } catch (error) {
                  cloudInfo.textContent = error && error.message ? error.message : 'Could not delete the cloud backup.';
                  removeCloud.disabled = false;
                }
              });
              row.append(details, restore);
              if (remote.ownerUid === cloudAccount.uid) row.append(manageAccess, removeCloud);
              cloudList.append(row);
            });
          } catch (error) {
            cloudList.append(el('p', 'bug-project-library-empty',
              error && error.message ? error.message : 'Private cloud projects could not be loaded.'));
          }
        };
        const renderProjects = async () => {
          list.replaceChildren();
          try {
            const projects = await getScreenshotProjects();
            if (!projects.length) {
              list.append(el('p', 'bug-project-library-empty', 'Your saved screenshots will appear here. Your current edits are saved automatically. Save a named copy to keep it.'));
              return;
            }
            projects.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
            projects.forEach(project => {
              const row = el('article', 'bug-project-library-row');
              row.dataset.projectId = project.id;
              row.dataset.projectGroupId = project.projectId || project.id;
              const thumbnail = document.createElement('img');
              thumbnail.className = 'bug-project-thumb';
              thumbnail.src = project.imageData;
              thumbnail.alt = '';
              thumbnail.loading = 'lazy';
              thumbnail.draggable = false;
              const details = el('div', 'bug-project-library-details');
              const name = el('strong', '', String(project.name || 'Untitled project').slice(0, 80));
              const savedAt = Number.isFinite(project.updatedAt)
                ? new Date(project.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                : 'Saved on this device';
              const versionLabel = project.manualSaved
                ? 'Saved · v' + Math.max(1, Number(project.version) || 1)
                : 'Auto-saved draft';
              details.append(name, el('span', '', versionLabel + ' · ' + savedAt));
              const open = el('button', 'bug-tool-button bug-project-open', 'Open');
              open.type = 'button';
              open.addEventListener('click', async () => {
                if (!validateScreenshotProject(project)) {
                  notice.textContent = 'This saved project is damaged or uses an unsupported format.';
                  return;
                }
                const saved = await flushProjectAutosave();
                if (!saved) {
                  notice.textContent = 'Your current edits could not be saved because this project changed elsewhere. Save or export them before opening another project.';
                  return;
                }
                overlayLibrary.remove();
                if (!cleanup()) return;
                openEditor(project.imageData, onDone, onCancel, project.sourceMeta || {}, {
                  privacyBaseData: project.privacyBaseData || null,
                  project
                });
              });
              const rowActions = el('div', 'bug-project-card-actions');
              const more = el('button', 'bug-tool-button bug-project-row-more', 'More');
              more.type = 'button';
              more.setAttribute('aria-expanded', 'false');
              more.setAttribute('aria-label', 'More actions for ' + String(project.name || 'this screenshot'));
              const menu = el('div', 'bug-project-row-menu');
              menu.hidden = true;
              more.addEventListener('click', () => {
                const expanded = menu.hidden;
                list.querySelectorAll('.bug-project-row-menu').forEach(otherMenu => {
                  if (otherMenu === menu) return;
                  otherMenu.hidden = true;
                  const otherButton = otherMenu.closest('.bug-project-library-row')
                    ?.querySelector('.bug-project-row-more');
                  if (otherButton) otherButton.setAttribute('aria-expanded', 'false');
                });
                menu.hidden = !expanded;
                more.setAttribute('aria-expanded', String(expanded));
                row.dataset.actionsExpanded = String(expanded);
              });
              const remove = el('button', 'bug-tool-button bug-project-delete', 'Delete');
              remove.type = 'button';
              remove.addEventListener('click', async () => {
                if (!window.confirm('Delete this saved screenshot from this device? This cannot be undone.')) return;
                remove.disabled = true;
                try {
                  await deleteScreenshotProject(project.id);
                  await renderProjects();
                } catch {
                  notice.textContent = 'Could not delete this screenshot from this device.';
                  remove.disabled = false;
                }
              });
              menu.append(remove);
              rowActions.append(open, more);
              row.append(thumbnail, details, rowActions, menu);
              list.append(row);
            });
          } catch (error) {
            list.append(el('p', 'bug-project-library-empty',
              error && error.message ? error.message : 'Local project storage is not available in this browser.'));
          }
        };
        saveCurrent.addEventListener('click', async () => {
          const entered = saveNameInput.value;
          const cleanName = entered.trim().slice(0, 80);
          if (!cleanName) {
            notice.textContent = 'Enter a project name before saving.';
            return;
          }
          projectName = cleanName;
          saveNameInput.value = cleanName;
          saveCurrent.disabled = true;
          let latestVersion = 0;
          try {
            const savedProjects = await getScreenshotProjects();
            latestVersion = savedProjects
              .filter(project => project.projectId === projectId && project.manualSaved === true)
              .reduce((latest, project) => Math.max(latest, Number(project.version) || 0), 0);
            if (projectManualSaved) {
              projectRecordId = createScreenshotProjectId();
              projectRevisionToken = null;
            }
            projectVersion = latestVersion + 1;
            projectManualSaved = true;
            await persistProjectRecord(buildProjectSnapshot());
            projectDirty = false;
            notice.textContent = 'Saved locally on this device.';
            await renderProjects();
            if (cloudSyncEnabled) await syncProjectCloudNow(false).then(() => {
              cloudInfo.textContent = 'Your saved version is backed up.';
              return renderCloudProjects();
            }).catch(error => {
              cloudInfo.textContent = error && error.message ? error.message : 'Local save succeeded, but cloud sync needs attention.';
            });
          } catch (error) {
            if (error && error.code === 'PROJECT_VERSION_CONFLICT') {
              notice.textContent = 'Another tab saved a newer copy. Your edits are still here.';
              if (window.confirm('This project changed in another tab. Save your current edits as a separate new version so neither copy is lost?')) {
                try {
                  projectRecordId = createScreenshotProjectId();
                  projectRevisionToken = null;
                  projectVersion = latestVersion + 1;
                  projectManualSaved = true;
                  await persistProjectRecord(buildProjectSnapshot());
                  projectDirty = false;
                  notice.textContent = 'Saved your edits as a separate version. The other tab’s copy was left unchanged.';
                  await renderProjects();
                } catch (forkError) {
                  projectManualSaved = false;
                  notice.textContent = forkError && forkError.message
                    ? forkError.message : 'Could not save a separate project version.';
                }
              } else {
                projectManualSaved = false;
                projectVersion = 0;
                notice.textContent = 'Your edits remain open. Export a project file or save them as a separate version before switching away.';
              }
            } else {
              notice.textContent = error && error.message ? error.message : 'Could not save this project locally.';
            }
          } finally {
            saveCurrent.disabled = false;
          }
        });
        cloudBackup.addEventListener('click', async () => {
          if (!cloudAccount.db || !cloudAccount.uid) {
            cloudInfo.textContent = 'Sign in to the same BECE Hub account to enable private cloud backup.';
            return;
          }
          cloudBackup.disabled = true;
          try {
            const savedLocally = await flushProjectAutosave();
            if (!savedLocally) throw new Error('Your latest local draft could not be saved. Fix the local save before starting cloud backup.');
            if (!projectName || projectName === 'Untitled screenshot project') {
              const clean = saveNameInput.value.trim().slice(0, 80);
              if (!clean) {
                notice.textContent = 'Add a name above before backing up this screenshot.';
                saveNameInput.focus();
                return;
              }
              projectName = clean;
            }
            const synced = await syncProjectCloudNow(false);
            if (!synced) throw new Error('Cloud sync is already running. Try again after it finishes.');
            cloudBackup.textContent = 'Sync backup now';
            cloudInfo.textContent = 'Backup saved. New edits sync when you are online. Your offline copy stays here too.';
            await renderCloudProjects();
          } catch (error) {
            cloudInfo.textContent = error && error.message ? error.message : 'Cloud backup could not be saved. Your local copy remains available.';
          } finally {
            cloudBackup.disabled = false;
          }
        });
        exportCurrent.addEventListener('click', () => {
          try {
            downloadScreenshotProject(buildProjectSnapshot());
            notice.textContent = 'Editable project file exported. It includes the original screenshot and your edits.';
          } catch (error) {
            notice.textContent = error && error.message ? error.message : 'Could not export this project.';
          }
        });
        importProject.addEventListener('click', () => importInput.click());
        importInput.addEventListener('change', async () => {
          const selectedFile = importInput.files && importInput.files[0];
          if (!selectedFile) return;
          try {
            if (selectedFile.size > MAX_PROJECT_FILE_BYTES) {
              throw new Error('That project file is too large to import.');
            }
            const parsed = JSON.parse(await selectedFile.text());
            if (!validateScreenshotProject(parsed)) {
              throw new Error('This is not a supported BECE Hub Screenshot Studio project.');
            }
            parsed.id = createScreenshotProjectId();
            parsed.projectId = parsed.id;
            parsed.version = 1;
            parsed.ownerUid = currentScreenshotProjectOwnerUid();
            parsed.createdAt = Date.now();
            parsed.updatedAt = parsed.createdAt;
            parsed.manualSaved = true;
            const currentDraftSaved = await flushProjectAutosave();
            if (!currentDraftSaved) {
              notice.textContent = 'Your current edits could not be saved because this project changed elsewhere. Save or export them before importing another project.';
              return;
            }
            await persistProjectRecord(parsed);
            overlayLibrary.remove();
            if (!cleanup()) return;
            openEditor(parsed.imageData, onDone, onCancel, parsed.sourceMeta || {}, {
              privacyBaseData: parsed.privacyBaseData || null,
              project: parsed
            });
          } catch (error) {
            notice.textContent = error && error.message ? error.message : 'Could not import this project file.';
            importInput.value = '';
          }
        });
        await renderProjects();
      };
      const openTemplateLibrary = async () => {
        const account = getScreenshotStudioAccount();
        const overlayTemplates = el('section', 'bug-project-library-overlay bug-template-library-overlay');
        overlayTemplates.setAttribute('role', 'dialog');
        overlayTemplates.setAttribute('aria-modal', 'true');
        overlayTemplates.setAttribute('aria-label', 'Screenshot templates');
        overlayTemplates.setAttribute('data-bug-capture-ignore', '');
        const card = el('div', 'bug-project-library-card bug-template-library-card');
        const head = el('header', 'bug-project-library-head');
        const title = el('div', 'bug-project-library-title');
        title.append(el('strong', '', 'Screenshot templates'), el('span', '', 'Ready-made layouts and shared ideas'));
        const closeTemplates = el('button', 'bug-editor-close', 'Close');
        closeTemplates.type = 'button';
        closeTemplates.addEventListener('click', () => overlayTemplates.remove());
        head.append(title, closeTemplates);
        const notice = el('p', 'bug-project-library-notice',
          'Choose a layout to add editable markings. Your screenshot and privacy masks stay private.');
        notice.setAttribute('role', 'status');
        const actions = el('div', 'bug-project-library-actions bug-template-library-actions');
        const saveTemplateButton = el('button', 'bug-tool-button bug-template-save-button', 'Share template with players');
        saveTemplateButton.type = 'button';
        saveTemplateButton.hidden = !account.isOwner;
        saveTemplateButton.disabled = !account.db || !account.uid;
        if (account.isOwner) actions.append(saveTemplateButton);
        const list = el('div', 'bug-project-library-list bug-template-library-list');
        card.append(head, notice, actions, list);
        overlayTemplates.append(card);
        document.body.append(overlayTemplates);

        const applyTemplate = template => {
          try {
            const layers = Array.isArray(template.layers)
              ? template.layers : JSON.parse(String(template.layersJson || ''));
            if (!validateScreenshotTemplateLayers(layers)) {
              throw new Error('This template is damaged or contains unsupported annotation layers.');
            }
            const minDimension = Math.min(image.naturalWidth, image.naturalHeight);
            const added = layers.map(layer => {
              const stroke = {
                id: nextLayerId++,
                tool: layer.tool,
                color: layer.color || '#e53935',
                width: Math.max(1, Number(layer.width || 8) * minDimension / 1000),
                pixelSize: 14,
                points: layer.points.map(point => ({
                  x: Math.max(0, Math.min(image.naturalWidth, point.x * image.naturalWidth / 1000)),
                  y: Math.max(0, Math.min(image.naturalHeight, point.y * image.naturalHeight / 1000))
                })),
                visible: true
              };
              if (typeof layer.text === 'string') stroke.text = layer.text.slice(0, 120);
              if (Number.isFinite(layer.fontSize)) stroke.fontSize = Math.max(10, layer.fontSize * minDimension / 1000);
              if (Number.isFinite(layer.rotation)) stroke.rotation = layer.rotation;
              stroke.name = strokeLabel(stroke);
              return stroke;
            });
            commitPendingInspectorHistory();
            const historyBefore = captureEditorHistoryState();
            strokes.push(...added);
            selectedLayerId = added.length ? added[added.length - 1].id : selectedLayerId;
            recordEditorHistorySnapshot(historyBefore);
            redraw();
            overlayTemplates.remove();
            note.textContent = 'Added "' + String(template.name || 'template').slice(0, 50) + '" as editable layers.';
          } catch (error) {
            notice.textContent = error && error.message
              ? error.message : 'Could not apply this template.';
          }
        };

        const renderTemplates = async () => {
          list.replaceChildren();
          const templates = BUILTIN_SCREENSHOT_TEMPLATES.map(template => ({
            id: template.id,
            name: template.name,
            description: template.description,
            layers: template.layers,
            source: 'builtin'
          }));
          if (account.db && account.uid) {
            try {
              let query = account.db.collection('screenshotTemplates');
              if (!account.isOwner) query = query.where('active', '==', true);
              const snapshot = await query.limit(account.isOwner ? 60 : 40).get();
              snapshot.forEach(document => {
                const data = document.data() || {};
                if (typeof data.name !== 'string' || typeof data.layersJson !== 'string') return;
                templates.push({
                  id: document.id,
                  name: data.name,
                  description: String(data.description || ''),
                  layersJson: data.layersJson,
                  source: 'shared',
                  active: data.active === true,
                });
              });
            } catch {
              notice.textContent = 'Built-in layouts are available. Shared templates could not load right now.';
            }
          }
          templates.sort((a, b) => {
            if (a.source !== b.source) return a.source === 'builtin' ? -1 : 1;
            return a.name.localeCompare(b.name);
          });
          if (!templates.length) {
            list.append(el('p', 'bug-project-library-empty', 'No templates are available yet.'));
            return;
          }
          templates.forEach(template => {
            const row = el('article', 'bug-template-library-row');
            const details = el('div', 'bug-project-library-details');
            const name = el('strong', '', String(template.name).slice(0, 50));
            const description = el('span', '', String(template.description || 'Reusable annotation layout').slice(0, 240));
            const metadata = el('span', '', template.source === 'builtin'
              ? 'Built-in layout' : (template.active ? 'Shared layout' : 'Only visible to you'));
            details.append(name, description, metadata);
            const apply = el('button', 'bug-tool-button bug-template-apply-button', 'Apply');
            apply.type = 'button';
            apply.addEventListener('click', () => applyTemplate(template));
            row.append(details, apply);
            if (account.isOwner && template.source === 'shared') {
              const archive = el('button', 'bug-tool-button bug-template-archive-button',
                template.active ? 'Unpublish' : 'Publish');
              archive.type = 'button';
              archive.addEventListener('click', async () => {
                try {
                  const stamp = firebase.firestore.FieldValue.serverTimestamp();
                  await account.db.collection('screenshotTemplates').doc(template.id).update({
                    active: !template.active,
                    updatedAt: stamp
                  });
                  await renderTemplates();
                  notice.textContent = template.active
                    ? 'Template unpublished. Players can no longer see it.'
                    : 'Template published to all players.';
                } catch (error) {
                  notice.textContent = error && error.message
                    ? error.message : 'Could not update this shared template.';
                }
              });
              const remove = el('button', 'bug-tool-button bug-template-delete-button', 'Delete');
              remove.type = 'button';
              remove.addEventListener('click', async () => {
                if (!window.confirm('Delete this shared template? It will no longer be available to players.')) return;
                try {
                  await account.db.collection('screenshotTemplates').doc(template.id).delete();
                  await renderTemplates();
                  notice.textContent = 'Shared template deleted.';
                } catch (error) {
                  notice.textContent = error && error.message
                    ? error.message : 'Could not delete this shared template.';
                }
              });
              row.append(archive, remove);
            }
            list.append(row);
          });
        };

        saveTemplateButton.addEventListener('click', async () => {
          const currentAccount = getScreenshotStudioAccount();
          if (!currentAccount.isOwner || !currentAccount.db || !currentAccount.uid) {
            notice.textContent = 'Only the active Owner session can publish shared templates.';
            return;
          }
          const eligible = strokes.filter(stroke =>
            TEMPLATE_TOOLS.has(stroke.tool) && stroke.visible !== false
          );
          if (!eligible.length) {
            notice.textContent = 'Add at least one visible annotation first. Privacy masks, crop frames and eraser strokes are not saved in templates.';
            return;
          }
          if (eligible.length > 30 || eligible.reduce((sum, stroke) => sum + stroke.points.length, 0) > 2000) {
            notice.textContent = 'This template has too many annotation points. Keep it to 30 layers and 2,000 points.';
            return;
          }
          const nameValue = window.prompt('Name this shared template', 'New screenshot template');
          if (nameValue === null) return;
          const templateName = nameValue.trim().slice(0, 50);
          if (templateName.length < 2) {
            notice.textContent = 'Template names must contain at least 2 characters.';
            return;
          }
          const descriptionValue = window.prompt('Describe what this template is for', 'A reusable annotation layout.');
          if (descriptionValue === null) return;
          if (!window.confirm('Publish this template to all signed-in BECE Hub players? Only visible annotation layers are shared; the screenshot image and privacy masks are excluded.')) return;
          const minDimension = Math.min(image.naturalWidth, image.naturalHeight);
          const layers = eligible.map(stroke => ({
            tool: stroke.tool,
            color: /^#[0-9a-f]{6}$/i.test(String(stroke.color || '')) ? stroke.color : '#e53935',
            width: Math.max(0.5, Math.min(100, Number(stroke.width || 8) * 1000 / minDimension)),
            fontSize: stroke.fontSize
              ? Math.max(10, Math.min(150, Number(stroke.fontSize) * 1000 / minDimension))
              : undefined,
            rotation: Number.isFinite(stroke.rotation) ? stroke.rotation : undefined,
            text: typeof stroke.text === 'string' ? stroke.text.slice(0, 120) : undefined,
            points: stroke.points.map(point => ({
              x: Math.max(0, Math.min(1000, point.x * 1000 / image.naturalWidth)),
              y: Math.max(0, Math.min(1000, point.y * 1000 / image.naturalHeight))
            }))
          }));
          if (!validateScreenshotTemplateLayers(layers)) {
            notice.textContent = 'These annotations cannot be saved as a reusable template. Check the layer sizes and try again.';
            return;
          }
          const layersJson = JSON.stringify(layers);
          if (layersJson.length > 200000) {
            notice.textContent = 'This template is too large to publish. Remove some layers and try again.';
            return;
          }
          saveTemplateButton.disabled = true;
          try {
            const stamp = firebase.firestore.FieldValue.serverTimestamp();
            await currentAccount.db.collection('screenshotTemplates').add({
              name: templateName,
              description: String(descriptionValue).trim().slice(0, 240),
              layersJson,
              active: true,
              createdAt: stamp,
              updatedAt: stamp
            });
            notice.textContent = 'Template shared with all signed-in players.';
            await renderTemplates();
          } catch (error) {
            notice.textContent = error && error.message
              ? error.message : 'Could not share this template. Check that cloud settings are ready.';
          } finally {
            saveTemplateButton.disabled = false;
          }
        });

        await renderTemplates();
      };

      projectLibraryButton.addEventListener('click', openProjectLibrary);
      templatesButton.addEventListener('click', openTemplateLibrary);
      close.addEventListener('click', cancelEditor);
      cancel.addEventListener('click', cancelEditor);
      overlay.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          cancelEditor();
        } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
          event.preventDefault();
          if (event.shiftKey) redoAction(); else undoAction();
        } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
          event.preventDefault();
          redoAction();
        } else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedLayerId
          && document.activeElement !== textInput
          && !document.activeElement.matches('input, textarea, select, [contenteditable="true"]')) {
          event.preventDefault();
          const index = strokes.findIndex(stroke => stroke.id === selectedLayerId);
          if (index >= 0) {
            commitPendingInspectorHistory();
            const before = captureEditorHistoryState();
            strokes.splice(index, 1);
            selectedLayerId = null;
            recordEditorHistorySnapshot(before);
            redraw();
          }
        }
      });

      const composeCanvas = (includePrivacyOnly) => {
        const result = document.createElement('canvas');
        result.width = image.naturalWidth;
        result.height = image.naturalHeight;
        const out = result.getContext('2d', { alpha: false });
        if (!out) throw new Error('Image editing is unavailable in this browser.');
        out.fillStyle = '#ffffff';
        out.fillRect(0, 0, result.width, result.height);
        out.save();
        out.filter = imageFilter();
        out.drawImage(image, 0, 0);
        out.restore();
        const markLayer = document.createElement('canvas');
        markLayer.width = result.width;
        markLayer.height = result.height;
        const markContext = markLayer.getContext('2d');
        if (!markContext) throw new Error('Image editing is unavailable in this browser.');
        const annotationLayers = includePrivacyOnly
          ? []
          : strokes.filter(stroke => stroke.tool !== 'crop' && !isPrivacyLayer(stroke) && stroke.visible !== false);
        annotationLayers.forEach(stroke => drawStroke(markContext, stroke, image));
        strokes.filter(isPrivacyLayer)
          .forEach(stroke => drawStroke(markContext, { ...stroke, visible: true }, image));
        out.drawImage(markLayer, 0, 0);
        return result;
      };

      const cropCanvasIfNeeded = canvasToCrop => {
        const crop = latestCrop();
        if (!crop) return canvasToCrop;
        const first = crop.points[0], last = crop.points[crop.points.length - 1];
        const x = Math.max(0, Math.floor(Math.min(first.x, last.x)));
        const y = Math.max(0, Math.floor(Math.min(first.y, last.y)));
        const right = Math.min(canvasToCrop.width, Math.ceil(Math.max(first.x, last.x)));
        const bottom = Math.min(canvasToCrop.height, Math.ceil(Math.max(first.y, last.y)));
        const w = Math.max(1, right - x), h = Math.max(1, bottom - y);
        const cropped = document.createElement('canvas');
        cropped.width = w;
        cropped.height = h;
        const context = cropped.getContext('2d', { alpha: false });
        if (!context) throw new Error('Image cropping is unavailable in this browser.');
        context.drawImage(canvasToCrop, x, y, w, h, 0, 0, w, h);
        return cropped;
      };

      const downloadImage = () => {
        try {
          const output = prepareExportCanvas(composeCanvas(false));
          const mimeType = exportFormat.value === 'image/jpeg' ? 'image/jpeg' : 'image/png';
          const extension = mimeType === 'image/jpeg' ? 'jpg' : 'png';
          const link = document.createElement('a');
          link.download = 'bece-screenshot-marked-up.' + extension;
          link.href = output.toDataURL(mimeType, mimeType === 'image/jpeg' ? 0.92 : undefined);
          document.body.append(link);
          link.click();
          link.remove();
          note.textContent = extension.toUpperCase() + ' exported. Your private original and privacy-safe copy have not been changed.';
        } catch (error) {
          note.textContent = error && error.message ? error.message : 'Could not export this image.';
        }
      };
      const copyImage = async () => {
        try {
          const clipboard = window.navigator.clipboard;
          const ClipboardItemClass = window.ClipboardItem;
          if (!clipboard || typeof clipboard.write !== 'function'
            || typeof ClipboardItemClass !== 'function') {
            throw new Error('Image copying is not supported in this browser. Use Download image instead.');
          }
          const output = prepareExportCanvas(composeCanvas(false));

          // Start the clipboard write during this button click's user activation.
          // ClipboardItem accepts a Promise<Blob>, so canvas encoding can finish
          // after write() has been called without losing Safari/Firefox activation.
          const blobPromise = new Promise((resolve, reject) => {
            output.toBlob(blob => {
              if (blob) resolve(blob);
              else reject(new Error('Could not prepare the image for copying.'));
            }, 'image/png');
          });
          const item = new ClipboardItemClass({ 'image/png': blobPromise });
          const writePromise = clipboard.write([item]);
          await writePromise;
          note.textContent = 'PNG image copied. Your private original and privacy-safe copy have not been changed.';
        } catch (error) {
          note.textContent = error && error.message ? error.message : 'Could not copy this image.';
        }
      };
      download.addEventListener('click', downloadImage);
      copyImageButton.addEventListener('click', copyImage);

      overlay.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          cancelEditor();
        }
      });
      textInput.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          note.textContent = 'Select Text, then tap where you want the label to appear.';
        }
      });
      redraw();
      projectAutosaveReady = true;

      save.addEventListener('click', async () => {
        if (activeStroke) finishStroke();
        save.disabled = true;
        updateStudioButtonLabel(save, 'Preparing…');
        animateStudioButton(save, 'loading');
        try {
          const privacyStrokes = strokes.filter(stroke => isPrivacyLayer(stroke));
          const privacyBase = privacyBaseImage || image;
          const originalFull = document.createElement('canvas');
          originalFull.width = image.naturalWidth;
          originalFull.height = image.naturalHeight;
          const originalContext = originalFull.getContext('2d', { alpha: false });
          if (!originalContext) throw new Error('Image editing is unavailable in this browser.');
          originalContext.fillStyle = '#ffffff';
          originalContext.fillRect(0, 0, originalFull.width, originalFull.height);
          originalContext.save();
          originalContext.filter = imageFilter();
          originalContext.drawImage(privacyBase, 0, 0, originalFull.width, originalFull.height);
          originalContext.restore();
          privacyStrokes.forEach(stroke => drawStroke(originalContext, { ...stroke, visible: true }, privacyBase));
          const originalOutput = prepareExportCanvas(originalFull);
          const annotatedOutput = prepareExportCanvas(composeCanvas(false));
          const original = await jpegData(originalOutput.toDataURL('image/png'));
          const annotated = await jpegData(annotatedOutput.toDataURL('image/png'));
          const redacted = !!editorOptions.priorRedacted || privacyStrokes.length > 0;
          const draftSaved = await flushProjectAutosave();
          if (!draftSaved && !window.confirm('Your editable project draft could not be saved. Use this screenshot anyway and close without keeping the editable project changes?')) {
            save.disabled = false;
            updateStudioButtonLabel(save, 'Use screenshot');
            return;
          }
          if (cleanup() && onDone) {
            onDone({
              originalData: original.data,
              annotatedData: annotated.data,
              width: annotated.width,
              height: annotated.height,
              mimeType: 'image/jpeg',
              redactedOriginal: redacted,
              screen: String(sourceMeta.screen || '').slice(0, 30),
              route: String(sourceMeta.route || '').slice(0, 120)
            });
          }
        } catch (error) {
          save.disabled = false;
          updateStudioButtonLabel(save, 'Use screenshot');
          note.textContent = error && error.message ? error.message : 'Could not prepare this image.';
        }
      });
    }).catch(error => {
      window.alert(error && error.message ? error.message : 'Could not open that image.');
      onCancel && onCancel();
    });
  }

  function finishSession() {
    if (!session) return;
    const current = session;
    session = null;
    if (current.root) current.root.remove();
    if (current.onCancel) current.onCancel();
  }

  function start(options = {}) {
    if (session) return;
    const root = el('div', 'bug-capture-layer');
    root.setAttribute('data-bug-capture-ignore', '');
    const bubble = el('button', 'bug-capture-bubble');
    const bubbleIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    bubbleIcon.setAttribute('viewBox', '0 0 24 24');
    bubbleIcon.setAttribute('width', '25');
    bubbleIcon.setAttribute('height', '25');
    bubbleIcon.setAttribute('aria-hidden', 'true');
    const bubbleBody = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    bubbleBody.setAttribute('d', 'M4 7.5h3l1.5-2h7l1.5 2h3A1.5 1.5 0 0 1 21.5 9v9A1.5 1.5 0 0 1 20 19.5H4A1.5 1.5 0 0 1 2.5 18V9A1.5 1.5 0 0 1 4 7.5Z');
    bubbleBody.setAttribute('fill', 'none');
    bubbleBody.setAttribute('stroke', 'currentColor');
    bubbleBody.setAttribute('stroke-width', '1.8');
    const bubbleLens = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    bubbleLens.setAttribute('cx', '12');
    bubbleLens.setAttribute('cy', '13.5');
    bubbleLens.setAttribute('r', '3.3');
    bubbleLens.setAttribute('fill', 'none');
    bubbleLens.setAttribute('stroke', 'currentColor');
    bubbleLens.setAttribute('stroke-width', '1.8');
    bubbleIcon.append(bubbleBody, bubbleLens);
    bubble.append(bubbleIcon);
    bubble.type = 'button';
    bubble.setAttribute('aria-label', 'Open bug screenshot capture controls');
    bubble.title = 'Bug screenshot capture';
    const panel = el('div', 'bug-capture-panel');
    panel.hidden = true;
    const panelTitle = el('strong', '', 'Bug capture');
    const panelCopy = el('p', '', 'Move around BECE Hub, then capture the screen where the problem appears.');
    const capture = el('button', 'btn btn-primary', 'Capture this screen');
    const exit = el('button', 'btn btn-ghost', 'Exit capture mode');
    capture.type = exit.type = 'button';
    panel.append(panelTitle, panelCopy, capture, exit);
    root.append(panel, bubble);
    document.body.append(root);
    session = { root, bubble, panel, onDone: options.onDone, onCancel: options.onCancel };

    const showPanel = () => { panel.hidden = !panel.hidden; };
    bubble.addEventListener('click', showPanel);
    let drag = null;
    bubble.addEventListener('pointerdown', event => {
      if (event.button !== undefined && event.button !== 0) return;
      const rect = bubble.getBoundingClientRect();
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top, moved: false };
      bubble.setPointerCapture(event.pointerId);
    });
    bubble.addEventListener('pointermove', event => {
      if (!drag || drag.id !== event.pointerId) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 7) drag.moved = true;
      if (!drag.moved) return;
      event.preventDefault();
      bubble.style.left = Math.max(4, Math.min(innerWidth - 58, drag.left + dx)) + 'px';
      bubble.style.top = Math.max(4, Math.min(innerHeight - 58, drag.top + dy)) + 'px';
      bubble.style.right = 'auto';
      bubble.style.bottom = 'auto';
    });
    const finishDrag = event => {
      if (!drag || drag.id !== event.pointerId) return;
      const moved = drag.moved;
      drag = null;
      if (moved) {
        bubble.dataset.moved = 'true';
        setTimeout(() => { delete bubble.dataset.moved; }, 80);
      }
    };
    bubble.addEventListener('pointerup', finishDrag);
    bubble.addEventListener('pointercancel', finishDrag);
    bubble.addEventListener('click', event => {
      if (bubble.dataset.moved === 'true') {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);

    exit.addEventListener('click', () => {
      const current = session;
      if (!current) return;
      session = null;
      root.remove();
      current.onCancel && current.onCancel();
    });
    capture.addEventListener('click', async () => {
      if (!session) return;
      capture.disabled = true;
      capture.textContent = 'Capturing…';
      panel.hidden = true;
      bubble.hidden = true;
      let captureStage = 'load-library';
      try {
        const html2canvas = await loadCaptureLibrary();
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        captureStage = 'render-page';
        const scale = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
        // html2canvas 1.4.x cannot parse every CSS Color 4 value (for example
        // computed color(srgb ...) values from color-mix()). Resolve the page's
        // actual body background with the browser canvas parser so the library
        // receives a compatible rgba() colour instead of the unsupported value.
        const bodyColour = getComputedStyle(document.body).backgroundColor
          || getComputedStyle(document.documentElement).backgroundColor
          || '#ffffff';
        const colourCanvas = document.createElement('canvas');
        colourCanvas.width = colourCanvas.height = 1;
        const colourContext = colourCanvas.getContext('2d', { willReadFrequently: true });
        let safeBackground = '#ffffff';
        if (colourContext) {
          colourContext.fillStyle = '#ffffff';
          colourContext.fillRect(0, 0, 1, 1);
          colourContext.fillStyle = bodyColour;
          colourContext.fillRect(0, 0, 1, 1);
          const pixel = colourContext.getImageData(0, 0, 1, 1).data;
          safeBackground = 'rgba(' + pixel[0] + ', ' + pixel[1] + ', ' + pixel[2] + ', ' + (pixel[3] / 255) + ')';
        }
        // Crop the body at the exact document coordinates currently visible
        // in the user's viewport. html2canvas x/y select the crop inside the
        // target element; scrollX/scrollY separately set the cloned window's
        // scroll state so fixed and sticky elements retain their viewport pose.
        const captureScrollX = Math.max(0, window.scrollX || window.pageXOffset || document.documentElement.scrollLeft || 0);
        const captureScrollY = Math.max(0, window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0);
        const viewportWidth = Math.max(1, window.innerWidth);
        const viewportHeight = Math.max(1, window.innerHeight);
        const screenshot = await html2canvas(document.body, {
          backgroundColor: safeBackground,
          // html2canvas 1.4.x cannot parse modern CSS Color 4 color(srgb ...)
          // values. Convert them to rgba() on the cloned DOM before rendering;
          // the running app and its original theme styles are never changed.
          onclone: clonedDocument => normaliseCaptureCssColours(clonedDocument),
          foreignObjectRendering: false,
          scale,
          x: captureScrollX,
          y: captureScrollY,
          width: viewportWidth,
          height: viewportHeight,
          windowWidth: viewportWidth,
          windowHeight: viewportHeight,
          scrollX: captureScrollX,
          scrollY: captureScrollY,
          useCORS: true,
          allowTaint: false,
          logging: false,
          imageTimeout: 10000,
          ignoreElements: element => element.hasAttribute('data-bug-capture-ignore')
            || !!element.closest('[data-bug-capture-ignore]')
        });
        captureStage = 'encode-image';
        if (!screenshot || screenshot.width < 2 || screenshot.height < 2) {
          throw new Error('SCREEN_CAPTURE_RENDERED_BLANK');
        }
        const sampleCanvas = document.createElement('canvas');
        sampleCanvas.width = Math.min(36, screenshot.width);
        sampleCanvas.height = Math.min(36, screenshot.height);
        const sampleContext = sampleCanvas.getContext('2d', { willReadFrequently: true });
        if (!sampleContext) throw new Error('SCREEN_CAPTURE_RENDERED_BLANK');
        sampleContext.drawImage(screenshot, 0, 0, sampleCanvas.width, sampleCanvas.height);
        const sample = sampleContext.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height);
        const sampledColours = new Set();
        for (let offset = 0; offset < sample.data.length; offset += 4) {
          if (sample.data[offset + 3] < 16) continue;
          sampledColours.add(
            ((sample.data[offset] >> 4) << 8)
            | ((sample.data[offset + 1] >> 4) << 4)
            | (sample.data[offset + 2] >> 4)
          );
          if (sampledColours.size >= 2) break;
        }
        if (sampledColours.size < 2) throw new Error('SCREEN_CAPTURE_RENDERED_BLANK');
        const source = screenshot.toDataURL('image/jpeg', 0.82);
        const current = session;
        if (!current) return;
        root.remove();
        session = null;
        const sourceMeta = {
          screen: String(document.body && document.body.dataset && document.body.dataset.screen || ''),
          route: String(window.location.hash || '')
        };
        captureStage = 'open-editor';
        openEditor(source, payload => current.onDone && current.onDone(payload), () => current.onCancel && current.onCancel(), sourceMeta);
      } catch (error) {
        bubble.hidden = false;
        panel.hidden = false;
        capture.disabled = false;
        capture.textContent = 'Try capture again';
        const detail = String(error && error.message ? error.message : error || 'Unknown capture error')
          .replace(/[\\r\\n]+/g, ' ')
          .slice(0, 140);
        console.warn('[BECE bug capture] Failed during ' + captureStage + ': ' + detail);
        panelCopy.textContent = detail === 'SCREEN_CAPTURE_LIBRARY_UNAVAILABLE'
          ? 'The screenshot library could not load. Check your connection, then try again or upload an image.'
          : (detail === 'SCREEN_CAPTURE_RENDERED_BLANK'
            ? 'The browser returned a blank screenshot, so it was not opened. Try again or upload an image.'
            : (detail === 'SCREEN_CAPTURE_COLOUR_NORMALISATION_FAILED'
              || detail === 'SCREEN_CAPTURE_COLOUR_NORMALISATION_UNAVAILABLE'
              ? 'This browser returned colours the screenshot renderer could not convert. Try again or upload an image.'
              : 'Capture failed during ' + captureStage + ': ' + detail +
                '. Try again or use Add screenshot to upload an image.'));
      }
    });
  }

  function openStudio() {
    if (session) return;
    const overlay = el('section', 'bug-project-library-overlay bug-studio-entry-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Open Screenshot Studio');
    overlay.setAttribute('data-bug-capture-ignore', '');
    const card = el('div', 'bug-project-library-card bug-studio-entry-card');
    const header = el('header', 'bug-project-library-head');
    const heading = el('div', 'bug-project-library-title');
    heading.append(
      el('strong', '', 'Screenshot Studio'),
      el('span', '', 'Create or edit a screenshot without submitting a bug report.')
    );
    const close = el('button', 'bug-editor-close', 'Close');
    close.type = 'button';
    close.addEventListener('click', () => overlay.remove());
    header.append(heading, close);
    const message = el('p', 'bug-project-library-notice',
      'Your editable work stays in your private project library on this device unless you choose to back it up to your signed-in cloud account.');
    const captureButton = el('button', 'btn btn-primary', 'Capture this app screen');
    const uploadButton = el('button', 'btn btn-ghost', 'Upload an image');
    captureButton.type = uploadButton.type = 'button';
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic,image/heif';
    fileInput.hidden = true;
    fileInput.setAttribute('aria-label', 'Choose an image for Screenshot Studio');
    const actions = el('div', 'bug-project-library-actions bug-studio-entry-actions');
    actions.append(captureButton, uploadButton, fileInput);
    card.append(header, message, actions);
    overlay.append(card);
    document.body.append(overlay);

    const finish = () => {
      window.dispatchEvent(new CustomEvent('bece:screenshot-studio-finished'));
    };
    captureButton.addEventListener('click', () => {
      overlay.remove();
      start({ onDone: finish });
    });
    uploadButton.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      overlay.remove();
      editFile(file, finish, () => {});
      fileInput.value = '';
    });
  }

  async function handleShareLink() {
    let currentUrl;
    try { currentUrl = new URL(window.location.href); }
    catch { return false; }
    const earlyLink = window.__BECE_STUDIO_SHARE_LINK__ || null;
    const shareMatch = !earlyLink
      ? currentUrl.hash.match(/^#bece-share\/([A-Za-z0-9_-]{8,80})\/([A-Za-z0-9_-]{43})$/)
      : null;
    const token = earlyLink && typeof earlyLink.token === 'string'
      ? earlyLink.token
      : shareMatch ? shareMatch[2] : currentUrl.searchParams.get('beceProjectShare') || '';
    const projectId = earlyLink && typeof earlyLink.projectId === 'string'
      ? earlyLink.projectId
      : shareMatch ? shareMatch[1] : currentUrl.searchParams.get('beceProjectId') || '';
    try { delete window.__BECE_STUDIO_SHARE_LINK__; } catch {}
    if (!token && !projectId) return false;

    // Fallback cleanup for links opened without the early HTML bootstrap.
    try {
      currentUrl.searchParams.delete('beceProjectShare');
      currentUrl.searchParams.delete('beceProjectId');
      if (shareMatch) currentUrl.hash = '';
      window.history.replaceState(window.history.state, '', currentUrl.pathname + currentUrl.search + currentUrl.hash);
    } catch {}
    if (!/^[A-Za-z0-9_-]{43}$/.test(token) || !/^[A-Za-z0-9_-]{8,80}$/.test(projectId)) {
      window.alert('This Screenshot Studio share link is not valid.');
      return false;
    }

    const account = getScreenshotStudioAccount();
    if (!account.db || !account.uid) {
      window.alert('Sign in to your BECE Hub account before accepting a Screenshot Studio share link.');
      return false;
    }
    const overlay = el('section', 'bug-project-library-overlay bug-project-share-accept-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Accept Screenshot Studio share link');
    overlay.setAttribute('data-bug-capture-ignore', '');
    const card = el('div', 'bug-project-library-card bug-project-share-accept-card');
    const header = el('header', 'bug-project-library-head');
    const heading = el('div', 'bug-project-library-title');
    heading.append(el('strong', '', 'Shared Screenshot Studio project'));
    const close = el('button', 'bug-editor-close', 'Close');
    close.type = 'button';
    close.addEventListener('click', () => overlay.remove());
    header.append(heading, close);
    const details = el('p', 'bug-project-library-notice', 'Checking this private share link…');
    details.setAttribute('role', 'status');
    const actions = el('div', 'bug-project-library-actions');
    const accept = el('button', 'btn btn-primary', 'Accept and open project');
    const cancel = el('button', 'btn btn-ghost', 'Cancel');
    accept.type = cancel.type = 'button';
    accept.disabled = true;
    cancel.addEventListener('click', () => overlay.remove());
    actions.append(accept, cancel);
    card.append(header, details, actions);
    overlay.append(card);
    document.body.append(overlay);

    const projectRef = account.db.collection('screenshotProjects').doc(projectId);
    let tokenHash;
    try { tokenHash = await hashScreenshotShareToken(token); }
    catch (error) {
      window.alert(error && error.message ? error.message : 'This browser cannot securely verify the share link.');
      return false;
    }
    const shareRef = projectRef.collection('shareLinks').doc(tokenHash);
    let share = null;
    try {
      const snapshot = await shareRef.get();
      share = snapshot.exists ? snapshot.data() || {} : null;
      const expiry = share && share.expiresAt && typeof share.expiresAt.toMillis === 'function'
        ? share.expiresAt.toMillis() : 0;
      if (!share || share.active !== true || share.projectId !== projectId
        || !['view', 'edit'].includes(share.role)
        || typeof share.ownerUid !== 'string' || !share.ownerUid
        || typeof share.projectName !== 'string' || !share.projectName
        || !expiry || expiry <= Date.now()) {
        throw new Error('This share link has expired, been revoked or is no longer available.');
      }
      if (share.ownerUid === account.uid) {
        details.textContent = 'This is your own project. Open Screenshot Studio and use Projects to manage your cloud backup.';
        accept.disabled = true;
        return true;
      }
      details.textContent = '“' + share.projectName.slice(0, 80) + '” · '
        + (share.role === 'edit' ? 'Can edit' : 'View only')
        + ' · Access expires ' + new Date(expiry).toLocaleString()
        + '. You must accept before this private project becomes available to your account.';
      accept.disabled = false;
    } catch (error) {
      details.textContent = error && error.message
        ? error.message
        : 'This share link is expired, revoked or unavailable.';
      accept.disabled = true;
      return false;
    }

    accept.addEventListener('click', async () => {
      accept.disabled = cancel.disabled = true;
      details.textContent = 'Accepting the invitation and opening the private project…';
      try {
        const memberRef = projectRef.collection('collaborators').doc(account.uid);
        let acceptedRole = share.role;
        try {
          await memberRef.set({
            uid: account.uid,
            role: share.role,
            status: 'active',
            invitedBy: share.ownerUid,
            projectName: share.projectName.slice(0, 80),
            createdAt: cloudServerTimestamp(),
            updatedAt: cloudServerTimestamp(),
            acceptedAt: cloudServerTimestamp(),
            shareLinkId: tokenHash
          });
        } catch (createError) {
          // Do not overwrite a pre-existing membership. A direct pending invite
          // may be accepted here; an active direct membership already grants access.
          const existingSnapshot = await memberRef.get();
          if (!existingSnapshot.exists) throw createError;
          const existing = existingSnapshot.data() || {};
          if (existing.uid !== account.uid || !['view', 'edit'].includes(existing.role)) throw createError;
          if (existing.status === 'pending' && !existing.shareLinkId) {
            await memberRef.update({
              status: 'active',
              acceptedAt: cloudServerTimestamp(),
              updatedAt: cloudServerTimestamp()
            });
            acceptedRole = existing.role;
          } else if (existing.status === 'active') {
            // Re-opening an accepted link never changes the existing role.
            // Firestore still checks the recorded link remains active and unexpired.
            acceptedRole = existing.role;
          } else {
            throw new Error('This account already has a previous membership for this project. Ask the project owner to review that access before using another link.');
          }
        }
        const restored = await restoreScreenshotCloudProject(account.db, account.uid, projectId, acceptedRole);
        overlay.remove();
        openEditor(
          restored.imageData,
          () => window.dispatchEvent(new CustomEvent('bece:screenshot-studio-finished')),
          () => {},
          restored.sourceMeta || {},
          { privacyBaseData: restored.privacyBaseData || null, project: restored }
        );
      } catch (error) {
        details.textContent = error && error.message
          ? error.message
          : 'Could not accept or open this shared project.';
        accept.disabled = false;
        cancel.disabled = false;
      }
    });
    return true;
  }

  function editFile(file, onDone, onCancel) {
    readFile(file).then(source => openEditor(source, onDone, onCancel)).catch(error => {
      window.alert(error && error.message ? error.message : 'Could not load the selected image.');
      onCancel && onCancel();
    });
  }

  function viewAttachment(input) {
    const attachments = (Array.isArray(input) ? input : [input]).filter(item =>
      item && item.originalData && item.annotatedData
    );
    if (!attachments.length) return;
    const overlay = el('section', 'bug-image-viewer');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Bug report screenshots');
    overlay.setAttribute('data-bug-capture-ignore', '');
    const card = el('div', 'bug-image-viewer-card');
    const head = el('header', 'bug-image-viewer-head');
    const title = el('strong', '', 'Bug report screenshots');
    const close = el('button', 'btn btn-ghost', 'Close');
    close.type = 'button';
    head.append(title, close);

    const toolbar = el('div', 'bug-viewer-toolbar');
    const previous = el('button', 'bug-tool-button', '‹ Previous');
    const counter = el('span', 'bug-viewer-counter', '1 / ' + attachments.length);
    const next = el('button', 'bug-tool-button', 'Next ›');
    const originalButton = el('button', 'bug-tool-button', 'Original');
    const markedButton = el('button', 'bug-tool-button', 'Marked-up');
    const compareButton = el('button', 'bug-tool-button', 'Compare slider');
    const sideBySideButton = el('button', 'bug-tool-button', 'Side by side');
    [previous, next, originalButton, markedButton, compareButton, sideBySideButton].forEach(button => { button.type = 'button'; });
    const hint = el('span', 'bug-viewer-hint', 'Drag to move · pinch or scroll to zoom');
    toolbar.append(previous, counter, next, originalButton, markedButton, compareButton, sideBySideButton, hint);

    const compareControls = el('div', 'bug-viewer-compare-controls');
    const compareLabel = el('label', 'bug-viewer-compare-label', 'Before / after');
    const compareSlider = document.createElement('input');
    compareSlider.type = 'range';
    compareSlider.min = '0';
    compareSlider.max = '100';
    compareSlider.step = '1';
    compareSlider.value = '50';
    compareSlider.className = 'bug-viewer-compare-slider';
    compareSlider.setAttribute('aria-label', 'Before and after divider');
    const compareReadout = el('output', 'bug-viewer-compare-readout', '50% annotated');
    compareLabel.append(compareSlider);
    compareControls.append(compareLabel, compareReadout);
    compareControls.hidden = true;

    const zoomBar = el('div', 'bug-editor-zoombar bug-viewer-zoombar');
    const zoomLabel = el('label', 'bug-editor-zoom', 'Zoom');
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.setAttribute('aria-label', 'Screenshot zoom');
    const readout = el('output', 'bug-zoom-readout', '100%');
    const zoomOut = el('button', 'bug-zoom-button', '−');
    const zoomIn = el('button', 'bug-zoom-button', '+');
    const fitButton = el('button', 'bug-zoom-button bug-zoom-fit', 'Fit');
    [zoomOut, zoomIn, fitButton].forEach(button => { button.type = 'button'; });
    zoomLabel.append(slider);
    zoomBar.append(zoomLabel, zoomOut, readout, zoomIn, fitButton);

    const viewport = el('div', 'bug-image-viewer-viewport');
    const stage = el('div', 'bug-image-viewer-stage');
    const image = el('img', 'bug-image-viewer-active-image');
    image.alt = 'Marked-up bug screenshot';
    image.draggable = false;
    image.style.maxWidth = 'none';
    const compareWrap = el('div', 'bug-image-viewer-compare');
    compareWrap.hidden = true;
    const compareOriginal = el('img', 'bug-image-viewer-compare-image bug-image-viewer-compare-original');
    const compareMarked = el('img', 'bug-image-viewer-compare-image bug-image-viewer-compare-marked');
    const compareDivider = el('span', 'bug-image-viewer-compare-divider');
    compareOriginal.alt = 'Privacy-safe original screenshot';
    compareMarked.alt = 'Annotated screenshot';
    [compareOriginal, compareMarked].forEach(node => { node.draggable = false; });
    compareWrap.append(compareMarked, compareOriginal, compareDivider);
    const sideBySideWrap = el('div', 'bug-image-viewer-side-by-side');
    sideBySideWrap.hidden = true;
    const sideBySideOriginalPane = el('figure', 'bug-image-viewer-side-pane');
    const sideBySideMarkedPane = el('figure', 'bug-image-viewer-side-pane');
    const sideBySideOriginal = el('img', 'bug-image-viewer-side-image');
    const sideBySideMarked = el('img', 'bug-image-viewer-side-image');
    const sideBySideOriginalCaption = el('figcaption', '', 'Privacy-safe original');
    const sideBySideMarkedCaption = el('figcaption', '', 'Annotated');
    sideBySideOriginal.alt = 'Privacy-safe original screenshot';
    sideBySideMarked.alt = 'Annotated screenshot';
    [sideBySideOriginal, sideBySideMarked].forEach(node => { node.draggable = false; });
    sideBySideOriginalPane.append(sideBySideOriginal, sideBySideOriginalCaption);
    sideBySideMarkedPane.append(sideBySideMarked, sideBySideMarkedCaption);
    sideBySideWrap.append(sideBySideOriginalPane, sideBySideMarkedPane);
    stage.append(image, compareWrap, sideBySideWrap);
    viewport.append(stage);
    const footer = el('p', 'bug-viewer-footer', 'Use Previous and Next to switch screenshots. Use one finger or your mouse to move, and two fingers or the mouse wheel to zoom.');
    card.append(head, toolbar, compareControls, zoomBar, viewport, footer);
    overlay.append(card);
    document.body.append(overlay);

    let active = 'marked';
    let currentIndex = 0;
    let currentPair = null;
    let navigator = null;
    let loadToken = 0;
    let closed = false;

    const updateCompare = () => {
      const value = Math.max(0, Math.min(100, Number(compareSlider.value) || 0));
      compareOriginal.style.clipPath = 'inset(0 ' + (100 - value) + '% 0 0)';
      compareDivider.style.left = value + '%';
      compareReadout.textContent = value + '% original';
    };

    function selectImage(which) {
      if (!currentPair) return;
      active = which;
      const comparing = which === 'compare';
      const sideBySide = which === 'side_by_side';
      const selected = which === 'original' ? currentPair.original : currentPair.marked;
      let navigationWidth = selected.naturalWidth;
      let navigationHeight = selected.naturalHeight;
      image.hidden = comparing || sideBySide;
      compareWrap.hidden = !comparing;
      compareControls.hidden = !comparing;
      sideBySideWrap.hidden = !sideBySide;
      originalButton.setAttribute('aria-pressed', String(which === 'original'));
      markedButton.setAttribute('aria-pressed', String(which === 'marked'));
      compareButton.setAttribute('aria-pressed', String(comparing));
      sideBySideButton.setAttribute('aria-pressed', String(sideBySide));
      originalButton.textContent = currentPair.attachment.redactedOriginal ? 'Original · covered' : 'Original';
      if (comparing) {
        const width = currentPair.original.naturalWidth;
        const height = currentPair.original.naturalHeight;
        compareOriginal.src = currentPair.attachment.originalData;
        compareMarked.src = currentPair.attachment.annotatedData;
        [compareOriginal, compareMarked].forEach(node => {
          node.style.width = width + 'px';
          node.style.height = height + 'px';
        });
        compareSlider.value = '50';
        updateCompare();
        title.textContent = 'Before / after comparison · ' + (currentIndex + 1) + ' of ' + attachments.length;
        hint.textContent = 'Drag the divider · pinch or scroll to zoom';
        footer.textContent = 'The privacy-safe original is on the left and the annotated screenshot is on the right. Drag the divider to reveal either version.';
      } else if (sideBySide) {
        const width = currentPair.original.naturalWidth;
        const height = currentPair.original.naturalHeight;
        const gap = 24;
        sideBySideOriginal.src = currentPair.attachment.originalData;
        sideBySideMarked.src = currentPair.attachment.annotatedData;
        [sideBySideOriginal, sideBySideMarked].forEach(node => {
          node.style.width = width + 'px';
          node.style.height = height + 'px';
        });
        sideBySideWrap.style.width = (width * 2 + gap) + 'px';
        sideBySideWrap.style.height = height + 'px';
        navigationWidth = width * 2 + gap;
        navigationHeight = height;
        title.textContent = 'Side-by-side comparison · ' + (currentIndex + 1) + ' of ' + attachments.length;
        hint.textContent = 'Drag to move · pinch or scroll to zoom';
        footer.textContent = 'Compare the privacy-safe original on the left with the annotated screenshot on the right. Pan and zoom both together.';
      } else {
        image.src = which === 'original' ? currentPair.attachment.originalData : currentPair.attachment.annotatedData;
        image.alt = which === 'original' ? 'Privacy-safe original screenshot' : 'Annotated screenshot';
        image.style.width = selected.naturalWidth + 'px';
        image.style.height = selected.naturalHeight + 'px';
        title.textContent = (which === 'original' ? 'Original screenshot' : 'Marked-up screenshot')
          + ' · ' + (currentIndex + 1) + ' of ' + attachments.length;
        hint.textContent = 'Drag to move · pinch or scroll to zoom';
        footer.textContent = 'Use Previous and Next to switch screenshots. Use one finger or your mouse to move, and two fingers or the mouse wheel to zoom.';
      }
      if (navigator) navigator.setImage(navigationWidth, navigationHeight);
      else {
        navigator = createImageNavigator(
          viewport, stage, navigationWidth, navigationHeight,
          () => 'move', null, null, null,
          { slider, readout, zoomIn, zoomOut, fit: fitButton }
        );
      }
    }

    async function loadAttachment(index) {
      if (index < 0 || index >= attachments.length || closed) return;
      currentIndex = index;
      const token = ++loadToken;
      const attachment = attachments[index];
      counter.textContent = (index + 1) + ' / ' + attachments.length;
      previous.disabled = index === 0;
      next.disabled = index === attachments.length - 1;
      originalButton.disabled = markedButton.disabled = compareButton.disabled = sideBySideButton.disabled = true;
      compareWrap.hidden = true;
      compareControls.hidden = true;
      sideBySideWrap.hidden = true;
      image.hidden = false;
      active = 'marked';
      title.textContent = 'Loading screenshot ' + (index + 1) + '…';
      try {
        const images = await Promise.all([
          loadImage(attachment.originalData),
          loadImage(attachment.annotatedData)
        ]);
        if (closed || token !== loadToken) return;
        currentPair = { attachment, original: images[0], marked: images[1] };
        originalButton.disabled = markedButton.disabled = compareButton.disabled = sideBySideButton.disabled = false;
        selectImage('marked');
      } catch {
        if (closed || token !== loadToken) return;
        currentPair = null;
        compareWrap.hidden = true;
        compareControls.hidden = true;
        sideBySideWrap.hidden = true;
        image.hidden = false;
        title.textContent = 'Screenshot ' + (index + 1) + ' could not be opened';
        image.removeAttribute('src');
      }
    }

    previous.addEventListener('click', () => loadAttachment(currentIndex - 1));
    next.addEventListener('click', () => loadAttachment(currentIndex + 1));
    originalButton.addEventListener('click', () => selectImage('original'));
    markedButton.addEventListener('click', () => selectImage('marked'));
    compareButton.addEventListener('click', () => selectImage(active === 'compare' ? 'marked' : 'compare'));
    sideBySideButton.addEventListener('click', () => selectImage(active === 'side_by_side' ? 'marked' : 'side_by_side'));
    compareSlider.addEventListener('input', updateCompare);
    const closeViewer = () => {
      if (closed) return;
      closed = true;
      loadToken++;
      if (navigator) navigator.destroy();
      overlay.remove();
    };
    close.addEventListener('click', closeViewer);
    overlay.addEventListener('click', event => { if (event.target === overlay) closeViewer(); });
    overlay.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeViewer();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        loadAttachment(currentIndex - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        loadAttachment(currentIndex + 1);
      }
    });
    overlay.tabIndex = -1;
    overlay.focus();
    loadAttachment(0);
  }

  window.BeceBugCapture = Object.freeze({
    start,
    editFile,
    openStudio,
    handleShareLink,
    viewAttachment
  });
})();