'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const BASE = (process.env.SITE_URL || 'https://muzanjacson12345.github.io/bece').replace(/\/+$/, '');
const EXPECTED_VIEWPORT = 'content="width=device-width, initial-scale=1, viewport-fit=cover"';
const EXPECTED_BUILD = 'bece-me-tools-mobile-r103-2026-12-19';
const OUTPUT_DIR = process.env.UI_AUDIT_OUTPUT_DIR || 'artifacts/ui-audit';
const ROUTES = [
  { name: 'home', hash: '#/', screen: 'home' },
  { name: 'practice', hash: '#/practice', screen: 'setup' },
  { name: 'friends', hash: '#/friends', screen: 'friends' },
  { name: 'duels', hash: '#/duels', screen: 'duels' },
  { name: 'notes', hash: '#/notes', screen: 'notes' },
  { name: 'essays', hash: '#/notes?view=essays', screen: 'notes' },
  { name: 'achievements', hash: '#/achievements', screen: 'achievements' },
  { name: 'shop', hash: '#/shop', screen: 'shop' },
  { name: 'gemshop', hash: '#/gemshop', screen: 'shop' },
  { name: 'profile', hash: '#/me', screen: 'me' },
  { name: 'admin', hash: '#/admin', screen: 'admin' },
];
const VIEWPORTS = [
  { name: 'phone-320', width: 320, height: 780, mobile: true },
  { name: 'phone-360', width: 360, height: 800, mobile: true },
  { name: 'phone-390', width: 390, height: 844, mobile: true },
  { name: 'phone-430', width: 430, height: 932, mobile: true },
  { name: 'tablet-768', width: 768, height: 1024, mobile: true },
  { name: 'laptop-1024', width: 1024, height: 768, mobile: false },
  { name: 'desktop-1366', width: 1366, height: 900, mobile: false },
  { name: 'wide-1920', width: 1920, height: 1080, mobile: false },
];

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitForLatestDeployment() {
  // PR audits already run against a local preview of the checked-out branch.
  // Do not wait for GitHub Pages to deploy that branch before testing it.
  let previewHost = '';
  try { previewHost = new URL(BASE).hostname; } catch {}
  if (previewHost === '127.0.0.1' || previewHost === 'localhost') {
    console.log('Using the local PR preview; skipping the public deployment wait.');
    return;
  }
  for (let attempt = 1; attempt <= 24; attempt++) {
    try {
      const response = await fetch(`${BASE}/?ui-audit=${Date.now()}`, { cache: 'no-store' });
      const html = await response.text();
      if (response.ok && html.includes(EXPECTED_VIEWPORT) && html.includes(`<meta name="bece-build" content="${EXPECTED_BUILD}">`)) return;
    } catch {}
    console.log(`Waiting for the latest GitHub Pages deployment (${attempt}/24)…`);
    await pause(10000);
  }
  throw new Error(`GitHub Pages did not publish build ${EXPECTED_BUILD} within four minutes.`);
}

async function main() {
  fs.mkdirSync(path.join(OUTPUT_DIR, 'screenshots'), { recursive: true });
  await waitForLatestDeployment();

  const htmlSource = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  // The app is modular: inspect the linked local stylesheets and scripts,
  // not just the HTML shell that loads them.
  const localStyles = [...htmlSource.matchAll(/<link\b[^>]*>/g)]
    .map(([tag]) => /\brel=["']stylesheet["']/.test(tag)
      ? tag.match(/\bhref=["']([^"']+\.css)["']/)?.[1] : null)
    .filter(Boolean)
    .filter(asset => !/^(https?:)?\/\//i.test(asset));
  const localScripts = [...htmlSource.matchAll(/<script\b[^>]*\bsrc=["']([^"']+\.js)["'][^>]*>/g)]
    .map(match => match[1])
    .filter(asset => !/^(https?:)?\/\//i.test(asset));
  const source = [
    htmlSource,
    ...localStyles.map(asset => fs.readFileSync(path.join(process.cwd(), asset), 'utf8')),
    ...localScripts.map(asset => fs.readFileSync(path.join(process.cwd(), asset), 'utf8')),
  ].join('\n');
  const ownerFeatures = [
    ['global practice reward rates', 'async function setRewardRates()'],
    ['global shop pause', 'async function toggleShop()'],
    ['owner audit CSV export', 'function downloadAuditCsv()'],
    ['owner-only reward controls', 'Global practice economy'],
    ['owner-only shop controls', 'Shop control'],
    ['owner-only exports', 'Owner exports'],
    ['in-place staff renewal', 'async function renewCurrentSession()'],
    ['Owner/Admin role-aware navigation', "label.textContent = S.isOwner ? 'Owner' : 'Admin'"],
    ['Renew button uses the in-place handler', "btn('Renew', 'btn-ghost btn-sm', renewCurrentSession)"],
  ];
  const iconFeatures = [
    ['Coin balance uses a custom coin drawing', 'id="i-coin"'],
    ['Gem balance uses a custom faceted gem drawing', 'id="i-gem"'],
    ['Duels use a proper VS icon', 'id="i-versus"'],
    ['French and Ghana subjects have custom flag icons', 'id="i-flag-france"'],
    ['Built-in avatars preserve their native emoji characters', "emoji.textContent = glyph;"],
    ['Saved avatar keys are kept intact', 'const safeAv = a => a;'],
    ['Disk and storage emoji use custom SVG drawings', '<symbol id="i-disc"'],
    ['Static footer arrow uses the SVG icon family', 'href="#i-external-link"'],
    ['Equipped title badges preserve their native emoji', "badge.textContent = t.icon + ' ' + t.name;"],
    ['Coin Shop title items preserve their emoji artwork', 's.textContent = it.icon;'],
    ['Avatar picker preserves the selected native emoji', "setAvatarGlyph(b, a, 'avatar-choice-icon')"],
    ['Player avatar badges preserve their selected emoji', 'setAvatarGlyph(bd, PF.safeAv(p.avatar))'],
    ['Avatar picker tracks saved keys instead of SVG text', 'b.dataset.avatar === cur'],
    ['Lesson and note content preserves native emoji glyphs', 'node.appendChild(document.createTextNode(text)); return;'],
    ['Lesson and note classes bypass automatic icon substitution', 'note-|essay-|lesson-|lab-'],
    ['Reward tokens use shared SVG icons while balance labels retain their currency symbols', source.includes("App.icon(kind === 'gems' ? 'gem' : 'coin'") && source.includes("kind === 'gems' ? '💎 ' : '💰 '")],
    ['Gem Shop retry labels render Gems through the shared SVG helper', "setIconAwareText(button, 'Buy 💎 ' + it.price)"],
    ['Semantic icons use coordinated subject colour families', '.ui-icon--science{color:#368D9D}']
  ];
  const gemFeatures = [
    ['Gems balance appears in account', '💎 ${Math.max(0, Number(S.doc.gems) || 0)}'],
    ['Quiz saves preserve existing Gems fields without creating missing ones', "preserveGemFields.gems = currentData.gems"],
    ['Quiz saves preserve Gem cosmetic ownership', "preserveGemFields.gemCosmetics = currentData.gemCosmetics"],
    ['The Gem Shop displays the one approved profile ring', "name: 'Golden Profile Ring'"],
    ['Gem balance shortcut opens the Gems tab in Shops', "App.navigate('gemshop')"],
    ['Coin balance shortcut opens the Coins tab in Shops', "App.navigate('shop')"],
    ['Overview shortcut is labelled Shop', '<strong>Shop</strong>'],
    ['Shops has switchable Coins and Gems tabs', 'data-shop-tab="gems"'],
    ['Gem Shop is rendered in the shared Shops screen', "const coinHost = $('shop-body'), gemHost = $('gemshop-body')"],
    ['Coin Shop contains only coin items', "content.push(cons, titlesGroup);"],
    ['Profile ring styling is applied to equipped avatars', "b.dataset.gemRing = p.gemCosmetics"],
    ['The client requests a server-verified cosmetic purchase', "purchaseCosmetic: (itemId, operationId) => applyGemChange('purchase', null, operationId, itemId)"],
    ['Client Gems API calls the trusted Worker', 'fetch(GEMS_API_URL, {'],
    ['Gems API remains available to app features', 'window.Gems = Gems;'],
    ['Achievements display one-time Gem reward claim controls', "claimAchievement: (id, sourceRect) => applyGemChange('achievement', null, 'achievement:' + id, null, id, sourceRect)"],
    ['Daily Gem rewards require a completed practice quiz', "Number(progressData.quizzes || 0) >= 1"],
    ['Daily Gem reward panel includes a seven-day track', "n===7?'+6 💎':'+1 💎'"],
    ['Mobile Daily Gem cards use a four-column layout', '.daily-gem-days{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}'],
    ['Claimed Gem day labels stay within their cards', '.daily-gem-day small{font-size:9px}'],
    ['Daily challenge EXP is awarded automatically', 'EXP added automatically'],
    ['Three completed daily missions unlock a separate coin claim', 'claimDailyChallengeCoins(day, challengeCoinAmount, sourceRect)'],
    ['Daily challenge coin claims are saved once per day', 'state.coinClaimed === true'],
    ['Daily challenge coin claim checks all three selected missions', 'tasks.every(task => state.claimed.includes(task.id))'],
    ['High-score achievement tracks 90 percent quiz results', "achievementStats.highScore = (achievementStats.highScore || 0) + 1"],
    ['Mobile achievement descriptions can wrap without clipping', '.achievement-copy small{line-height:1.55;word-break:normal}'],
    ['Achievement descriptions have a dedicated mobile layout row', '.achievement-main {'],
    ['Overview Duels uses the custom VS badge icon', 'href="#i-versus"'],
    ['Overview Shop uses the app SVG icon family', 'href="#i-shopping-bag"'],
    ['Mobile Admin uses the app SVG icon family', 'href="#i-shield"'],
    ['Duels uses a clear VS symbol', 'href="#i-versus"'],
    ['Coin and Gem currency have dedicated SVG artwork', '<symbol id="i-coin"'],
    ['Quiz streak uses a custom flame SVG', 'href="#i-flame"'],
    ['UI label glyphs are resolved through the shared SVG map', 'const UI_GLYPH_MAP = new Map('],
    ['UI icons have theme-aware currency and status colours', '.ui-icon--gem{color:#4d9ec9}'],
    ['Admin panel tabs use app SVG icons', 'icon(iconName)'],
  ];
  const gemsWorkerSource = fs.readFileSync(path.join(process.cwd(), 'workers/gems-api/src/index.js'), 'utf8');
  const gemWorkerFeatures = [
    ['Worker verifies Firebase ID tokens', 'securetoken@system.gserviceaccount.com'],
    ['Worker rejects spending without enough Gems', "error.code = 'INSUFFICIENT_GEMS'"],
    ['Worker deduplicates recent operation IDs', 'recentOps.includes(operationId)'],
    ['Worker keeps the full protected Gem operation history', 'const operations = [...recentOps, storedOperationId];'],
    ['Only the Owner role can mint Gems', "role !== 'owner'"],
    ['Worker uses a Firestore transaction commit', 'documents:commit'],
    ['Profile ring purchase saves Gems and ownership atomically', "fieldPaths: ['gems', 'gemOps', 'gemCosmetics', 'equippedGemCosmetic']"],
    ['Worker defines a fixed price for the approved Gem cosmetic', "'profile-ring-gold': Object.freeze({ price: 50 })"],
    ['Worker has fixed one-time achievement reward amounts', "'quiz-beginner': Object.freeze({ amount: 2"],
    ['Worker verifies saved achievement progress before claiming', "throw new Error('ACHIEVEMENT_NOT_READY')"],
    ['Worker verifies study-streak progress before claiming Gems', "reward.metric === 'streak'"],
    ['Worker keeps achievement claims in the protected Gem history', "operationId !== 'achievement:' + achievementId"],
    ['Worker requires a normal practice quiz for daily Gems', "throw new Error('DAILY_ACTIVITY_REQUIRED')"],
    ['Worker stores daily claims with a consecutive-day reward index', "storedOperationId = 'daily:' + day + ':' + rewardDay"],
  ];

  const glyphMapMatch = source.match(/const UI_GLYPH_MAP = new Map\((\[\[[\s\S]*?\]\])\);/);
  let allUiGlyphsResolve = false;
  if (glyphMapMatch) {
    try {
      const glyphPairs = JSON.parse(glyphMapMatch[1]);
      const symbolIds = new Set([...source.matchAll(/<symbol id="i-([^"]+)"/g)].map(match => match[1]));
      const avatarGroupStart = source.indexOf('const AVATAR_GROUPS = [');
      const avatarGroupEnd = source.indexOf('  ];', avatarGroupStart);
      const avatarText = avatarGroupStart >= 0 && avatarGroupEnd > avatarGroupStart
        ? source.slice(avatarGroupStart, avatarGroupEnd) : '';
      const avatarGlyphs = [...avatarText.matchAll(/'([^']+)'/g)].map(match => match[1])
        .filter(value => /[\p{Extended_Pictographic}\p{Regional_Indicator}]/u.test(value));
      const mappedGlyphs = new Set(glyphPairs.map(pair => pair[0]));
      const iconMetadataGlyphs = [...source.matchAll(/(?:\bicon\s*:\s*'([^']+)'|"icon"\s*:\s*"([^"]+)")/g)]
        .map(match => match[1] || match[2])
        .filter(glyph => /[\p{Extended_Pictographic}\p{Regional_Indicator}]/u.test(glyph));
      // This note-content sword is intentionally a native emoji, not a missing SVG icon.
      const intentionallyNativeEmoji = new Set(['⚔️']);
      const unmappedIconMetadata = [...new Set(iconMetadataGlyphs.filter(
        glyph => !mappedGlyphs.has(glyph) && !intentionallyNativeEmoji.has(glyph)
      ))];

      const versusSymbol = (source.match(/<symbol id="i-versus"[\s\S]*?<\/symbol>/) || [''])[0];
      const nativeEmojiPolicy = [
        source.includes('node.appendChild(document.createTextNode(String(text)))'),
        source.includes('n.appendChild(document.createTextNode(String(k)))'),
        source.includes("const b = o('button', 'profile-tab', `${emoji} ${label}`)"),
        source.includes("const icon=o('span','achievement-icon'"),
        ['achievement-icon', 'achievement-gem-reward', 'profile-tab'].every(name => source.includes(name)),
        source.includes('.achievement-icon{display:grid;place-items:center;width:48px;height:48px;border-radius:14px;background:var(--surface);font-size:25px;filter:none;opacity:1}'),
        source.includes("emoji.className = 'avatar-glyph'"),
        source.includes('emoji.textContent = glyph;'),
        source.includes("badge.textContent = t.icon + ' ' + t.name;"),
        source.includes('s.textContent = it.icon;'),
        /<path\b[^>]*\bd=/.test(versusSymbol),
        !/<text\b/.test(versusSymbol),
        !/#[0-9a-f]{3,8}/i.test(versusSymbol)
      ].every(Boolean);
      allUiGlyphsResolve = glyphPairs.length > 0
        && glyphPairs.every(pair => pair[1] && symbolIds.has(pair[1].name))
        && source.includes('emoji.textContent = glyph;')
        && unmappedIconMetadata.length === 0
        && nativeEmojiPolicy
        && source.includes('href="#i-external-link"');
    } catch {}
  }
  const achievementStart = source.indexOf('const ACHIEVEMENTS = [');
  const clientRewardsStart = source.indexOf('const GEM_ACHIEVEMENT_REWARDS = Object.freeze({', achievementStart);
  const clientRewardsEnd = source.indexOf('});', clientRewardsStart);
  const workerRewardsStart = gemsWorkerSource.indexOf('const GEM_ACHIEVEMENT_REWARDS = Object.freeze({');
  const workerRewardsEnd = gemsWorkerSource.indexOf('});', workerRewardsStart);
  const achievementText = achievementStart >= 0 && clientRewardsStart > achievementStart
    ? source.slice(achievementStart, clientRewardsStart) : '';
  const clientRewardText = clientRewardsStart >= 0 && clientRewardsEnd > clientRewardsStart
    ? source.slice(clientRewardsStart, clientRewardsEnd) : '';
  const workerRewardText = workerRewardsStart >= 0 && workerRewardsEnd > workerRewardsStart
    ? gemsWorkerSource.slice(workerRewardsStart, workerRewardsEnd) : '';
  const achievementIds = [...achievementText.matchAll(/id:'([^']+)'/g)].map(m => m[1]);
  const clientRewardIds = [...clientRewardText.matchAll(/'([^']+)':\s*[0-9]+/g)].map(m => m[1]);
  const serverRewardIds = [...workerRewardText.matchAll(/'([^']+)':\s*Object\.freeze/g)].map(m => m[1]);
  const allAchievementRewardsPresent = achievementIds.length > 0
    && new Set(achievementIds).size === achievementIds.length
    && achievementIds.every(id => clientRewardIds.includes(id) && serverRewardIds.includes(id))
    && clientRewardIds.length === achievementIds.length
    && serverRewardIds.length === achievementIds.length;

  const firestoreRulesSource = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');
  const gemRulesFeatures = [
    ['Players cannot create their own Gem cosmetic ownership', "!('gemCosmetics' in request.resource.data)"],
    ['Players can equip the ring only after server-recorded ownership', "resource.data.get('gemCosmetics', {}).get('profile-ring-gold', false) == true"],
  ];
  const serviceWorkerSource = fs.readFileSync(path.join(process.cwd(), 'sw.js'), 'utf8');
  const captureScriptSource = fs.readFileSync(path.join(process.cwd(), 'js/11-bug-capture.js'), 'utf8');
  const bugCaptureFeatures = [
    ['Bug capture module loads before the app module', htmlSource.indexOf('js/11-bug-capture.js') >= 0 && htmlSource.indexOf('js/11-bug-capture.js') < htmlSource.indexOf('js/08-app-module.js')],





    ['Live on-screen capture is disabled and cannot create a floating capture bubble', captureScriptSource.includes('function start()') && captureScriptSource.includes('return false;') && !captureScriptSource.includes("const bubble = el('button', 'bug-capture-bubble')")],
    ['Screenshot Studio keeps manual image upload and image editing available', captureScriptSource.includes("const uploadButton = el('button', 'btn btn-ghost', 'Upload an image')") && captureScriptSource.includes("uploadButton.addEventListener('click', () => fileInput.click())") && captureScriptSource.includes('function editFile(file, onDone, onCancel)') && captureScriptSource.includes('Capture this app screen · Coming soon')],
    ['Bug form disables Show on App but keeps file upload and camera options', source.includes("const showAppBtn = elx('button', 'btn btn-primary btn-sm bug-coming-soon', 'Show on App · Coming soon')") && source.includes('showAppBtn.disabled = true') && source.includes("const attachBtn = elx('button', 'btn btn-ghost btn-sm', 'Upload screenshot')") && source.includes("const cameraBtn = elx('button', 'btn btn-ghost btn-sm', 'Take photo')")],
    ['Bug reports can be sent without screenshots', source.includes('attachmentCount: 0') && source.includes('hasScreenshot: false') && source.includes('for (const shot of screenshots)')],
    ['Screenshot annotation supports mouse, touch panning and two-finger pinch navigation', source.includes("viewport.addEventListener('pointerdown'") && source.includes("viewport.addEventListener('pointermove'") && source.includes('function beginGesture()') && source.includes('function updateGesture()') && source.includes('setPointerCapture') && source.includes("addEventListener('wheel'")],
    ['Annotation editor includes pen, highlighter, arrows, rectangles, ellipses and privacy cover', ['pen', 'highlight', 'arrow', 'rect', 'ellipse', 'cover'].every(tool => captureScriptSource.includes("['" + tool + "'"))],
    ['Screenshot editor exposes PNG/JPEG download and activation-safe clipboard-copy actions', captureScriptSource.includes('secondaryActions.append(exportFormatLabel, download, copyImageButton)') && captureScriptSource.includes('actions.append(cancel, save, exportToggle, secondaryActions)') && captureScriptSource.includes("new Option('PNG', 'image/png')") && captureScriptSource.includes("new Option('JPEG', 'image/jpeg')") && captureScriptSource.includes("new ClipboardItemClass({ 'image/png': blobPromise })") && captureScriptSource.includes('clipboard.write([item])')],


    ['Privacy cover, blur and pixelation are baked into the privacy-safe original', captureScriptSource.includes("const isPrivacyLayer = stroke => ['cover', 'blur', 'pixelate'].includes(stroke.tool)") && captureScriptSource.includes('const privacyStrokes = strokes.filter(stroke => isPrivacyLayer(stroke))') && captureScriptSource.includes('privacyStrokes.forEach(stroke => drawStroke(originalContext, { ...stroke, visible: true }, privacyBase))')],
    ['Screenshot Studio eraser clears annotation marks without erasing the screenshot base', captureScriptSource.includes("const markLayer = document.createElement('canvas')") && captureScriptSource.includes('annotationLayers.forEach(stroke => drawStroke(markContext, stroke, image))') && captureScriptSource.includes('out.drawImage(markLayer, 0, 0)') && captureScriptSource.includes("ctx.globalCompositeOperation = 'destination-out'")],
    ['Locked privacy effects render above ordinary annotations and eraser strokes', captureScriptSource.includes("strokes.filter(stroke => stroke.tool !== 'crop' && !isPrivacyLayer(stroke) && stroke.visible !== false)") && captureScriptSource.includes('strokes.filter(isPrivacyLayer)') && captureScriptSource.includes('annotationLayers.forEach(stroke => drawStroke(markContext, stroke, image))')],
    ['Screenshot Studio uses SVG icons for image transforms, zoom, layers, privacy and export actions', ['rotateLeft','rotateRight','flipHorizontal','flipVertical','reset','zoomOut','zoomIn','fit','layers','edit','eye','eyeOff','lock','chevronUp','chevronDown','download','copy','check'].every(icon => captureScriptSource.includes(icon + ':')) && captureScriptSource.includes('setStudioButtonFace') && captureScriptSource.includes('setStudioButtonFace(el(\'button\', \'btn btn-primary\'), \'check\', \'Use screenshot\')')],
    ['Screenshot Studio action icons animate, including directional undo/redo and rotate/flip', captureScriptSource.includes('const animateStudioButton = (button, motionName) =>') && source.includes('@keyframes bug-studio-history-undo') && source.includes('@keyframes bug-studio-history-redo') && source.includes('@keyframes bug-studio-rotate-left') && source.includes('@keyframes bug-studio-rotate-right') && source.includes('@keyframes bug-studio-flip-horizontal') && source.includes('@keyframes bug-studio-flip-vertical') && source.includes('@media (prefers-reduced-motion:reduce)')],
    ['Mobile image transforms are grouped under Rotate, Flip and Reset with phone-sized controls', captureScriptSource.includes('bug-studio-rotate-group') && captureScriptSource.includes('bug-studio-flip-group') && captureScriptSource.includes('bug-studio-transform-reset') && source.includes('.bug-studio-orientation-row') && source.includes('.bug-studio-transform-group .bug-tool-button')],
    ['Selected marks expose distinct Move, Resize and Rotate modes with clear instructions', captureScriptSource.includes("['move', 'move', 'Move', 'Drag the selected mark itself to reposition it.'") && captureScriptSource.includes("['resize', 'resize', 'Resize', 'Choose Resize, then drag a corner dot.'") && captureScriptSource.includes("['rotate', 'rotateRight', 'Rotate', 'Choose Rotate, then drag the purple handle.'") && captureScriptSource.includes('bug-studio-transform-bar')],
    ['Resize mode uses round corner grips and Rotate mode uses a separate purple handle', captureScriptSource.includes('selectionCtx.arc(point.x, point.y, radius * 0.76') && captureScriptSource.includes("selectionCtx.fillText('↻'") && captureScriptSource.includes("activeTransformMode === 'resize'") && captureScriptSource.includes("activeTransformMode === 'rotate'")],
    ['Screenshot Studio avoids rebuilding the layer list during every pointer redraw', captureScriptSource.includes('let lastLayerListSignature = null') && captureScriptSource.includes('if (layerListSignature === lastLayerListSignature) return;')],
    ['Annotation editor supports undo, redo, clear, slider zoom and zoom buttons', captureScriptSource.includes("const undoAction = () =>") && captureScriptSource.includes("const redoAction = () =>") && captureScriptSource.includes("const clearAction = () =>") && captureScriptSource.includes("controls.slider.addEventListener('input'") && captureScriptSource.includes('controls.zoomIn') && captureScriptSource.includes('controls.zoomOut')],
    ['Image upload and camera fallback remain available while live capture is paused', source.includes("filePicker.accept = 'image/*'") && source.includes("cameraPicker.setAttribute('capture', 'environment')") && captureScriptSource.includes('function editFile(file, onDone, onCancel)')],
    ['Compatible HEIC and HEIF camera images are accepted when the browser can decode them', captureScriptSource.includes('heic|heif')],
    ['Original and annotated image versions are kept separately', source.includes('originalData: original.data') && source.includes('annotatedData: annotated.data')],

    ['PWA cache includes the updated screenshot capture, Notes modules and dashboard styles', serviceWorkerSource.includes("'./js/11-bug-capture.js'") && serviceWorkerSource.includes("'./css/app.css'") && serviceWorkerSource.includes("'./css/notes.css'") && serviceWorkerSource.includes("'./js/notes/notes-catalog.js'") && serviceWorkerSource.includes("'./js/notes/notes-state.js'") && serviceWorkerSource.includes("'./js/notes/notes-core.js'") && serviceWorkerSource.includes("'./js/notes/notes-dashboard.js'") && serviceWorkerSource.includes("'./js/notes/notes-math-curriculum.js'") && serviceWorkerSource.includes("'./js/notes/notes-curriculum-view.js'") && serviceWorkerSource.includes("'./js/notes/notes-content-validation.js'") && serviceWorkerSource.includes("'./js/notes/notes-reader-state.js'") && serviceWorkerSource.includes("'./js/notes/notes-reader.js'") && serviceWorkerSource.includes("'./js/notes/notes-navigation.js'") && serviceWorkerSource.includes("'./js/notes/notes-content-renderer.js'") && serviceWorkerSource.includes("'./js/notes/notes-math-activities.js'") && serviceWorkerSource.includes("'./js/notes/content/mathematics/jhs-1.js'") && serviceWorkerSource.includes('bece-v186')],
    ['PWA activation cleanup retains the existing app-shell cache policy', serviceWorkerSource.includes("ks.filter(k => k !== CACHE)")],
    ['Notes dashboard uses semantic DOM rendering and respects reduced-motion preferences', source.includes("documentRef.createElement(tagName)") && source.includes("node.textContent = String(text)") && source.includes("@media (prefers-reduced-motion: reduce)") && source.includes(".notes-dashboard *::after")],
    ['Public discussion requires the author profile name and has no anonymous toggle', source.includes("commentData.name = profileName") && !source.includes('showPublicIdentity')],
    ['Public discussion exposes author/Admin comment deletion controls', source.includes("commentsRef.doc(comment.id).delete()") && source.includes('S.isAdmin || S.isOwner') && source.includes('.bug-chat-delete-action')],
    ['Test preview notice stays out of bug-report and staff screens', source.includes('body:has(.bug-ov) #bece-test-preview-banner') && source.includes('body:has(#screen-admin:not([hidden])) #bece-test-preview-banner')],
    ['Bug-report errors and feedback render above every report overlay', source.includes('z-index: 10200') && source.includes('.bug-thread-ov { z-index:10120') && source.includes('.bug-public-ov { z-index:10090')],
    ['Public GitHub issues are anonymous tracking references; private notes and unapproved screenshots stay out', gemsWorkerSource.includes('The author deliberately published this report in BECE Hub.') && gemsWorkerSource.includes('This GitHub issue is an anonymous tracking reference') && !gemsWorkerSource.includes("bugStringField(report, 'text')")],
    ['GitHub issue lookup includes the required issue qualifier and remains idempotent', gemsWorkerSource.includes('is:issue in:body') && gemsWorkerSource.includes('nextPageToken') && gemsWorkerSource.includes('githubIssueNumber') && gemsWorkerSource.includes('BECE_REPORT_ID:')],
    ['GitHub Issues preserve and update the BECE report status', gemsWorkerSource.includes("action === 'syncStatus'") && gemsWorkerSource.includes('githubStateForBugStatus') && source.includes('Bugs.syncStatus(b.id)')],
    ['Bug-report sync validates actual Owner/Admin sessions server-side', gemsWorkerSource.includes('verifyBugStaffRole') && gemsWorkerSource.includes('ownerSessions/') && gemsWorkerSource.includes('adminSessions/') && gemsWorkerSource.includes('config/owner')],
  ];
  const bugRulesFeatures = [
    ['Screenshot attachments are limited to the reporter, authorised staff and assigned team members', firestoreRulesSource.includes('match /attachments/{attachmentId}') && firestoreRulesSource.includes("get(parentReportPath()).data.get('uid', '') == request.auth.uid") && firestoreRulesSource.includes("get(parentReportPath()).data.get('assignedToUid', '') == request.auth.uid") && firestoreRulesSource.includes('isStaff()')],
    ['Only the report owner can create the screenshot attachment', firestoreRulesSource.includes("get(parentReportPath()).data.get('uid', '') == request.auth.uid")],
    ['A report cannot claim a screenshot until the private attachment exists', firestoreRulesSource.includes("request.resource.data.get('hasScreenshot', false) is bool\n        && request.resource.data.get('hasScreenshot', false) == false;")],
    ['Reporter can clean up an incomplete screenshot while the report has no attachment flag', firestoreRulesSource.includes("get('hasScreenshot', false) == false") && firestoreRulesSource.includes('allow delete: if isOwner()')],
    ['Screenshot attachment data has strict JPEG, size and dimension limits', firestoreRulesSource.includes('originalData.size() <= 320000') && firestoreRulesSource.includes('annotatedData.size() <= 320000') && firestoreRulesSource.includes('width <= 2000') && firestoreRulesSource.includes('height <= 2000')],
    ['Screenshot redaction metadata is required and boolean', firestoreRulesSource.includes('redactedOriginal') && firestoreRulesSource.includes('request.resource.data.redactedOriginal is bool')],
    ['Screenshot parent flag can change only after the attachment exists', firestoreRulesSource.includes("affectedKeys().hasOnly(['hasScreenshot'])") && firestoreRulesSource.includes('/attachments/screenshot')],
  ];
  const rewardVisualChecks = [
    ['Flying Gems use CSS facets and no blue-stroked standard SVG', source.includes("o('span', 'reward-flight-gem-facets')") && source.includes('.reward-flight-token-gems') && source.includes('border: 0 !important') && source.includes('.reward-flight-gem-facets') && !source.includes("App.icon(item.kind === 'gems' ? 'gem' : 'coin'")],
    ['Coin reward travel is deliberately slow on phones and desktops', source.includes('const duration = isCoin ? (mobile ? 2300 : 2200) : (mobile ? 2500 : 2400)') && source.includes('const stagger = isCoin ? (mobile ? 180 : 160) : 0')],
  ];
  const sourceChecks = [
    ...rewardVisualChecks.map(([label, passed]) => ({ label, passed })),
    ...ownerFeatures.map(([label, token]) => ({ label, passed: source.includes(token) })),
    ...gemFeatures.map(([label, token]) => ({ label, passed: source.includes(token) })),
    ...iconFeatures.map(([label, token]) => ({ label, passed: source.includes(token) })),
    ...gemWorkerFeatures.map(([label, token]) => ({ label, passed: gemsWorkerSource.includes(token) })),
    ...gemRulesFeatures.map(([label, token]) => ({ label, passed: firestoreRulesSource.includes(token) })),
    ...bugCaptureFeatures.map(([label, passed]) => ({ label, passed })),
    ...bugRulesFeatures.map(([label, passed]) => ({ label, passed })),
  ];
  sourceChecks.push({ label: 'Every achievement has a one-time client and server Gem reward', passed: allAchievementRewardsPresent });
  sourceChecks.push({ label: 'Mapped UI glyphs resolve to SVGs while expressive avatars retain native emoji', passed: allUiGlyphsResolve });
  const motionSourceChecks = [
    ['Reduced-motion preference is handled by the shared stylesheet', source.includes('@media (prefers-reduced-motion: reduce)') && source.includes('animation-duration: .01ms !important;')],
    ['Touch devices use shorter learning and reward motion', source.includes('--motion-learning-duration: 230ms') && source.includes('--motion-reward-duration: 220ms')],
    ['Quiz choices animate only when a new question is rendered', source.includes('.motion-option-enter') && source.includes("if (this.motionQuestion) button.classList.add('motion-option-enter')")],
    ['Learning and reward progress fills use transform transitions', source.includes('transition-property: transform') && source.includes('fill.style.transform=') && source.includes('D.bar.style.transform')],
    ['Stage 3 and Stage 4 effects include reduced-motion overrides', source.includes('Stage 3 — Learning motion') && source.includes('Stage 4 — Rewards and social motion') && source.includes('animation: none !important;')],
    ['Stage 6 screen, home and results motion is wired to real app state changes', source.includes('Stage 6 — Signature motion') && source.includes("screenNode.classList.add('motion-screen-major')") && source.includes("hero.classList.add('motion-home-hero-enter')") && source.includes("results.classList.add('motion-results-major')")],
    ['Stage 6 includes touch timing, dialog motion and reduced-motion overrides', source.includes('--motion-major-screen-duration: 330ms') && source.includes('--motion-major-dialog-duration: 300ms') && source.includes('motion-home-ring-turn') && source.includes('animation: none !important;')],
    ['Stage 12 animates the active mobile navigation icon', source.includes('Stage 12 — Navigation and in-page panel motion') && source.includes('.tab-bar a.is-active .icon') && source.includes('motion-nav-icon-select')],
    ['Stage 12 animates Notes/Essays and Coins/Gems panels', source.includes('#notes-content:not([hidden])') && source.includes('#notes-essay-view:not([hidden])') && source.includes('#shop-body:not([hidden])') && source.includes('#gemshop-body:not([hidden])') && source.includes('motion-tab-panel-enter')],
    ['Stage 12 navigation and panel motion has explicit reduced-motion handling', source.includes('.notes-view-tabs a[aria-selected="true"] .icon') && source.includes('#gemshop-body:not([hidden])') && source.includes('animation: none !important;')],
    ['Stage 13 replays a real entrance when a profile customisation panel is switched', source.includes("panel.classList.remove('motion-profile-panel-enter')") && source.includes("panel.classList.add('motion-profile-panel-enter')") && source.includes('#cz-panel > .cz-panel.motion-profile-panel-enter > .cz-section')],
    ['Stage 13 animates selected avatar and colour-theme choices with a check reveal', source.includes('#cz-panel .emoji-pick.is-on') && source.includes('#cz-panel .theme-tile[aria-pressed="true"]') && source.includes('motion-profile-choice-pop') && source.includes('motion-profile-check-reveal')],
    ['Stage 13 profile customisation motion respects reduced-motion settings', source.includes('#cz-panel .theme-tile[aria-pressed="true"] .tt-check') && source.includes('animation: none !important;')],
    ['Stage 14 toast messages have responsive entrance and exit transitions', source.includes('Stage 14 — Toast entrance and exit motion') && source.includes('--motion-toast-enter-duration: 195ms') && source.includes('--motion-toast-exit-duration: 165ms') && source.includes('.toast.is-out') && source.includes("item.classList.add('is-out')")],
    ['Stage 14 toast transitions respect reduced-motion settings', source.includes('.toast.is-in') && source.includes('.toast.is-out') && source.includes('transition: none !important;')],
    ['Stage 15 custom overlays close through one reduced-motion-aware helper', source.includes('function dismissOverlay(node, afterRemove)') && source.includes('motion-overlay-closing') && source.includes('App.dismissOverlay(ov, () => URL.revokeObjectURL(url))')],
    ['Stage 15 profile, cropper and admin overlays have responsive exit motion', source.includes('Stage 15 — Custom overlay entrance and exit motion') && source.includes('.friend-modal.motion-overlay-closing') && source.includes('.crop-ov.motion-overlay-closing') && source.includes('.pin-ov.motion-overlay-closing') && source.includes('--motion-overlay-exit-duration: 165ms')],
    ['Stage 15 overlay dismissal respects reduced-motion settings', source.includes("'(prefers-reduced-motion: reduce)'") && source.includes('.friend-modal.motion-overlay-closing') && source.includes('transition: none !important;')],
    ['Stage 16 announcements animate in and dismiss through the shared overlay helper', source.includes('Stage 16 — Announcement banner motion') && source.includes('motion-announcement-enter') && source.includes('.ann-bar.motion-overlay-closing') && source.includes('if (bar) App.dismissOverlay(bar)')],
    ['Stage 16 announcement motion has responsive and reduced-motion settings', source.includes('--motion-announcement-enter-duration: 210ms') && source.includes('--motion-announcement-exit-duration: 165ms') && source.includes('.ann-bar.motion-overlay-closing') && source.includes('transition: none !important;')],
    ['Stage 17 only animates the exact daily reward or achievement just claimed', source.includes('dailyGemClaimFeedback = action === \'daily\' && !data.duplicate && Number(data.change) > 0 ? (Number(data.rewardDay) || 1) : false;') && source.includes('dailyGemClaimFeedback === 7 && claimedToday && n===7') && source.includes('achievementGemClaimFeedbackId = action === \'achievement\' && !data.duplicate && Number(data.change) > 0') && source.includes('dailyCoinClaimFeedback = outcome.added > 0 && !outcome.duplicate') && source.includes('.daily-gem-day.is-claim-confirmed') && source.includes('.achievement-item.is-gem-claim-confirmed')],
    ['Stage 17 claim feedback has phone/desktop timing and respects reduced motion', source.includes('--motion-claim-confirmed-duration: 275ms') && source.includes('--motion-claim-confirmed-duration: 315ms') && source.includes('motion-reward-claim-confirmed') && source.includes('animation: none !important;')],
    ['Stage 18 animates only daily challenges newly completed after the quiz result is saved', source.includes('dailyChallengeCompletionFeedback = new Set(') && source.includes('challengeState.claimed.filter(id => !(previous.claimed || []).includes(id))') && source.includes('dailyChallengeCompletionFeedback.has(t.id)') && source.includes('dailyChallengeCompletionFeedback.clear()')],
    ['Stage 18 daily challenge icon and reward feedback has responsive timing and reduced-motion support', source.includes('Stage 18 — Daily challenge completion feedback') && source.includes('--motion-challenge-complete-duration: 270ms') && source.includes('.challenge-item.is-just-completed .challenge-icon') && source.includes('.challenge-item.is-just-completed .challenge-reward') && source.includes('animation: none !important;')],
    ['Stage 19 only animates achievements newly unlocked by the saved quiz', source.includes('newlyEarnedAchievementFeedback = new Set(newlyUnlockedAchievementIds)') && source.includes('newlyEarnedAchievementFeedback.has(a.id)') && source.includes('newlyEarnedAchievementFeedback.clear()') && source.includes('.achievement-item.is-newly-earned .achievement-icon') && !/\\.achievement-item\\.is-earned\\s+\\.achievement-icon\\s*\\{\\s*animation\\s*:/.test(source)],
    ['Stage 19 new-achievement pop respects reduced-motion settings', source.includes('Stage 19 — Newly unlocked achievement feedback') && source.includes('.achievement-item.is-newly-earned .achievement-icon') && source.includes('animation: none !important;')],
    ['Stage 20 bookmark save and remove animate only on a real toggle', source.includes('replayMotion(mark, saved ? \'motion-bookmark-saved\' : \'motion-bookmark-removed\')') && source.includes('motion-bookmark-saved') && source.includes('motion-bookmark-removed') && source.includes('.bookmark.motion-bookmark-saved .icon') && source.includes('.bookmark.motion-bookmark-removed .icon')],
    ['Stage 20 bookmark feedback respects reduced-motion and has responsive timing', source.includes('--motion-bookmark-feedback-duration: 235ms') && source.includes('Stage 20 — Bookmark save and remove feedback') && source.includes('.bookmark.motion-bookmark-saved .icon') && source.includes('animation: none !important;')],
    ['Stage 21 leaderboard filter feedback runs only when the selected period changes', source.includes('const changed = S.board !== k;') && source.includes("if (changed) {") && source.includes("replayMotion(selected, 'motion-board-filter-selected')") && source.includes('.board-seg button.motion-board-filter-selected')],
    ['Stage 21 filter feedback has responsive timing and reduced-motion support', source.includes('Stage 21 — Friends leaderboard filter feedback') && source.includes('--motion-board-filter-duration: 185ms') && source.includes('.board-seg button.motion-board-filter-selected') && source.includes('animation: none !important;')],
    ['Stage 22 Duel setup controls animate only when their values actually change', source.includes("if (changed) replayMotion(b, 'motion-duel-option-selected')") && source.includes("if (changed) replayMotion(b, 'motion-duel-mode-selected')") && source.includes('const changed = String(D.cfg[key]) !== String(v)')],
    ['Stage 22 Duel selection feedback has responsive timing and reduced-motion support', source.includes('Stage 22 — Duel setup selection feedback') && source.includes('--motion-duel-choice-duration: 190ms') && source.includes('.duel-modes button.motion-duel-mode-selected') && source.includes('animation: none !important;')],
    ['Stage 23 animates the actual Duel result heading without changing score count-up', source.includes("replayMotion(resultTitle, 'motion-duel-result-title-enter')") && source.includes('duel-result-heading') && source.includes('function countUp()')],
    ['Stage 23 Duel result heading has responsive timing and reduced-motion support', source.includes('Stage 23 — Duel result heading arrival') && source.includes('--motion-duel-result-title-duration: 215ms') && source.includes('.duel-result-heading.motion-duel-result-title-enter') && source.includes('animation: none !important;')],
    ['Stage 24 animates only genuine Admin/Owner section changes', source.includes('renderedSub !== st.sub') && source.includes('if (sectionChanged) replayMotion(body, \'motion-admin-section-enter\')') && source.includes('renderedSub = st.sub')],
    ['Stage 24 Admin section entrance has responsive timing and reduced-motion support', source.includes('Stage 24 — Admin section panel transitions') && source.includes('--motion-admin-section-duration: 210ms') && source.includes('.adm-body.motion-admin-section-enter') && source.includes('animation: none !important;')],
    ['Stage 25 notes study feedback runs only after a deliberate studied-state toggle', source.includes("replayMotion($('note-studied'), 'motion-note-study-toggle')") && source.includes('const wasStudied = studied.has(this.activeId)') && source.includes('#note-studied.motion-note-study-toggle .icon')],
    ['Stage 25 study icon has responsive timing and respects reduced-motion', source.includes('Stage 25 — Mark-as-studied confirmation') && source.includes('--motion-note-study-duration: 225ms') && source.includes('#note-studied.motion-note-study-toggle .icon') && source.includes('animation: none !important;')],
    ['Stage 26 profile save status animates only when the state changes', source.includes('const changed = status.dataset.state !== s;') && source.includes("if (changed) replayMotion(status, 'motion-profile-status-change')") && source.includes('.cz-status.motion-profile-status-change')],
    ['Stage 26 removes continuous saving pulse and respects reduced-motion', !source.includes(".cz-status[data-state='saving']::before { background: var(--warn); animation: pulse 1s infinite; }") && source.includes('Stage 26 — Profile save status transitions') && source.includes('--motion-profile-status-duration: 185ms') && source.includes('animation: none !important;')],
    ['Stage 27 animates the Light/Dark/Auto button only when its mode changes', source.includes('const changed = BeceTheme.pref !== k;') && source.includes("if (changed) replayMotion(b, 'motion-profile-mode-selected')") && source.includes('.mode-seg button.motion-profile-mode-selected')],
    ['Stage 27 appearance mode feedback has responsive timing and reduced-motion support', source.includes('Stage 27 — Appearance mode selection feedback') && source.includes('--motion-profile-mode-duration: 190ms') && source.includes('.mode-seg button.motion-profile-mode-selected') && source.includes('animation: none !important;')],
    ['Stage 28 live-rendered achievement, daily, shop, Friends and Duel lists do not replay entrance animations', !/\.achievement-group\s*\{\s*animation:\s*motion-reward-rise/.test(source) && !/\.challenge-item,\s*\.daily-gem-rewards,\s*\.daily-challenge-bonus\s*\{\s*animation:\s*motion-reward-rise/.test(source) && !/\.board-list\s*>\s*li:nth-child\(-n\+5\)/.test(source) && !/\.duel-pane:not\(\[hidden\]\)\s*\{\s*animation:\s*motion-reward-rise/.test(source)],
    ['Stage 28 event-specific achievement and challenge feedback remains intact', source.includes('.achievement-item.is-newly-earned .achievement-icon') && source.includes('.challenge-item.is-just-completed .challenge-icon') && source.includes('Stage 28 — Prevent motion replay on live-rendered lists')],
    ['Stage 29 Duel correct and wrong answers use a short, consistent feedback animation', source.includes('Stage 29 — Calm Duel answer feedback') && source.includes('.duel-opts > .option.is-correct') && source.includes('.duel-opts > .option.is-wrong') && source.includes('animation: motion-answer-feedback var(--motion-duel-answer-duration)')],
    ['Stage 29 Duel answer feedback is responsive and respects reduced motion', source.includes('--motion-duel-answer-duration: 225ms') && source.includes('--motion-duel-answer-duration: 255ms') && source.includes('.duel-opts > .option.is-wrong') && source.includes('animation: none !important;')],
    ['Stage 30 Notes topic selection animates only when a different topic is selected', source.includes('selectTopic(id)') && source.includes('if (!id || (this.activeId === id && this.isReading)) return;') && source.includes("replayMotion(selected, 'motion-note-topic-selected')") && source.includes('this.selectTopic(target.id)')],
    ['Stage 30 Notes topic selection has responsive timing and reduced-motion support', source.includes('Stage 30 — Notes topic selection feedback') && source.includes('--motion-note-topic-duration: 185ms') && source.includes('#notes-sidebar .notes-topic-item.motion-note-topic-selected') && source.includes('animation: none !important;')],
    ['Stage 31 Notes reading content animates only on initial entry or an explicit topic change', source.includes('this.refresh({ animateTopicEntrance: firstEntry })') && source.includes('this.refresh({ keepScroll: false, animateTopicEntrance: true })') && source.includes('renderNote(list, animateTopicEntrance = false)') && source.includes('body.classList.toggle(\'motion-note-content-enter\', Boolean(animateTopicEntrance))')],
    ['Stage 31 Notes topic content stays still on ordinary refreshes and respects reduced motion', source.includes('#note-body.motion-note-content-enter > .note-section') && source.includes('Stage 31 — Animate Notes content only on a new topic') && source.includes('animation: none !important;')],
    ['Stage 32 Notes text-size control animates only when the selected size changes', source.includes('const changed = Notes.font !== b.dataset.font;') && source.includes("if (changed) replayMotion(b, 'motion-note-font-selected')") && source.includes('[data-font].motion-note-font-selected')],
    ['Stage 32 Notes text-size feedback has responsive timing and reduced-motion support', source.includes('Stage 32 — Notes text-size selection feedback') && source.includes('--motion-note-font-duration: 175ms') && source.includes('[data-font].motion-note-font-selected') && source.includes('animation: none !important;')],
    ['Stage 33 Notes subject buttons animate only when the subject changes', source.includes('const changed = Notes.sub !== b.dataset.notesSub;') && source.includes('if (!changed) return;') && source.includes("replayMotion(b, 'motion-note-subject-selected')") && source.includes('.notes-subject-grid [data-notes-sub].motion-note-subject-selected')],
    ['Stage 33 Notes subject feedback has responsive timing and reduced-motion support', source.includes('Stage 33 — Notes subject selection feedback') && source.includes('--motion-note-subject-duration: 185ms') && source.includes('.notes-subject-grid [data-notes-sub].motion-note-subject-selected') && source.includes('animation: none !important;')],
    ['Stage 34 Notes JHS level buttons animate only on an actual filter change', source.includes('const changed = Notes.level !== b.dataset.level;') && source.includes('if (!changed) return;') && source.includes('const activeTopicRemains = Notes.list().some(note => note.id === Notes.activeId)') && source.includes("replayMotion(b, 'motion-note-level-selected')")],
    ['Stage 34 new filtered topic content and level feedback respect reduced motion', source.includes('Stage 34 — Notes JHS level selection feedback') && source.includes('--motion-note-level-duration: 185ms') && source.includes('.notes-level-picker [data-level].motion-note-level-selected') && source.includes('animation: none !important;')],
    ['Stage 35 quiz setup animates only deliberate count, subject, length and mode changes', source.includes('Stage 35 — Quiz setup selection feedback') && source.includes('#quiz-subject-count .length-option.motion-setup-count-selected') && source.includes('.subject-choice-grid [data-setup-sub].motion-setup-subject-selected') && source.includes('#length-buttons .length-option.motion-setup-length-selected') && source.includes('.mode-grid .mode-option.motion-setup-mode-selected') && source.includes('motion-setup-count-selected') && source.includes('motion-setup-subject-selected') && source.includes('motion-setup-length-selected') && source.includes('motion-setup-mode-selected')],
    ['Stage 35 quiz setup feedback has touch timing and reduced-motion handling', source.includes('--motion-setup-choice-duration: 185ms') && source.includes('--motion-setup-choice-duration: 215ms') && source.includes('animation: none !important;')],
    ['Stage 36 interactive lesson answers animate the chosen option and feedback message', source.includes('Stage 36 — Interactive lesson answer feedback') && source.includes('.lesson-opt.motion-lesson-answer-correct') && source.includes('.lesson-opt.motion-lesson-answer-wrong') && source.includes('.lesson-fb.motion-lesson-feedback-correct') && source.includes("replayMotion(opts[n], 'motion-lesson-answer-correct')") && source.includes("replayMotion(opts[n], 'motion-lesson-answer-wrong')")],
    ['Stage 36 numeric lesson answers have distinct correct and incorrect feedback states', source.includes('.lesson-in.is-correct') && source.includes('.lesson-in.is-incorrect') && source.includes('motion-lesson-input-correct') && source.includes('motion-lesson-input-wrong') && source.includes('animation: none !important;')],
    ['Stage 37 animates only newly revealed worked-example steps', source.includes('Stage 37 — Worked-example step reveal') && source.includes('.flow-step.motion-worked-step-enter') && source.includes("replayMotion(d, 'motion-worked-step-enter')")],
    ['Stage 37 worked-step entrance has responsive timing and reduced-motion support', source.includes('--motion-worked-step-duration: 205ms') && source.includes('--motion-worked-step-duration: 245ms') && source.includes('animation: none !important;')],
    ['Stage 38 animates a Maths lab only when its result changes from unsolved to solved', source.includes('Stage 38 — Maths lab solved-state feedback') && source.includes("const wasSolved = !!result?.classList.contains('win')") && source.includes("replayMotion(result, 'motion-lab-solved')") && source.includes('.lab-out.motion-lab-solved')],
    ['Stage 38 lab solved feedback has responsive timing and reduced-motion support', source.includes('--motion-lab-solved-duration: 225ms') && source.includes('--motion-lab-solved-duration: 275ms') && source.includes('animation: none !important;')],
    ['Stage 39 only pulses the matching Shop card after a purchase or equip action', source.includes('function pulseShopItem(id, slot)') && source.includes("replayMotion(card, 'motion-shop-item-confirmed')") && source.includes("pulseShopItem(slot, 'consumable')") && source.includes("pulseShopItem(it.id, 'gem')") && source.includes("card.dataset.shopSlot = 'gem'")],
    ['Stage 39 Shop item feedback has mobile and desktop timing plus reduced-motion support', source.includes('Stage 39 — Shop purchase and equip confirmation') && source.includes('--motion-shop-confirm-duration: 265ms') && source.includes('--motion-shop-confirm-duration: 310ms') && source.includes('.gem-item.motion-shop-item-confirmed') && source.includes('animation: none !important;')],
    ['Stage 40 photo feedback waits for a successful Firestore save before changing the visible avatar', source.includes('async function persistPhoto(dataUrl)') && source.includes("await S.db.doc('players/' + S.uid).set({ photo: dataUrl }, { merge: true });") && source.includes("S.doc = { ...(S.doc || {}), photo: dataUrl };") && source.includes("replayMotion(av, 'motion-profile-photo-saved')") && source.includes("App.toast(dataUrl ? 'Photo saved!' : 'Photo removed.', 'good')")],
    ['Stage 40 photo feedback keeps the previous photo on failure and respects reduced motion', source.includes('Your previous photo is still in place') && source.includes('Stage 40 — Profile photo save confirmation') && source.includes('--motion-profile-photo-save-duration: 290ms') && source.includes('--motion-profile-photo-save-duration: 340ms') && source.includes('animation: none !important;')],
    ['Mobile announcements are placed after the fixed header, including on nested Notes and Essays routes', source.includes('#site-nav ~ .ann-bar') && source.includes('#site-nav ~ .ann-bar + #main')],
    ['Stage 41 reports a saved Essay draft only after confirming the localStorage write', source.includes('saveErrorShown: false') && source.includes('localStorage.setItem(key, serialized)') && source.includes("localStorage.getItem(key) !== serialized") && source.includes("this.setSaveStatus('saved', savedAt)") && source.includes("this.setSaveStatus('error', 'Couldn’t save draft · try again')")],
    ['Stage 41 saves the current Essay before switching questions or subjects', source.includes('if (this.idx === index) return;') && source.includes('this.idx = index;') && source.includes('Essays.sub = b.dataset.sbSub;') && source.includes("window.addEventListener('pagehide'") && source.includes("document.addEventListener('visibilitychange'")],
    ['Stage 41 draft save and error feedback has responsive timing and reduced-motion support', source.includes('Stage 41 — Essay draft save feedback') && source.includes('--motion-essay-draft-saved-duration: 205ms') && source.includes('--motion-essay-draft-saved-duration: 235ms') && source.includes('#essay-save-note.motion-essay-draft-saved') && source.includes('animation: none !important;')],
    ['Stage 41 word counting and answer-guide bullets use correct whitespace handling', source.includes("split(/\\s+/)") && source.includes("line.replace(/^\\s*•\\s*/, '')")],
    ['Stage 42 animates only the Admin/Owner button for a successful database-backed action', source.includes('let actionTrigger = null') && source.includes("replayMotion(trigger, 'motion-admin-action-confirmed')") && source.includes('if (trigger && trigger.isConnected)') && source.includes('catch (e) {\n      fail(e);\n      return false;') ],
    ['Stage 42 Admin/Owner action feedback has responsive timing and reduced-motion support', source.includes('Stage 42 — Admin and Owner action confirmation') && source.includes('--motion-admin-action-duration: 220ms') && source.includes('--motion-admin-action-duration: 255ms') && source.includes('.adm button.motion-admin-action-confirmed') && source.includes('animation: none !important;')],
    ['Stage 43 animates only the first lobby code, the Duel countdown and the final score panel', source.includes('let lastLobbyCode =') && source.includes('const isNewLobby = D.code !== lastLobbyCode') && source.includes("motion-duel-lobby-code-enter") && source.includes("motion-duel-countdown-enter") && source.includes("replayMotion(sc, 'motion-duel-result-score-enter')")],
    ['Stage 43 Duel lifecycle transitions have responsive timing and reduced-motion support', source.includes('Stage 43 — Duel lifecycle transitions') && source.includes('--motion-duel-lifecycle-duration: 215ms') && source.includes('--motion-duel-lifecycle-duration: 255ms') && source.includes('.duel-score.motion-duel-result-score-enter') && source.includes('animation: none !important;')],
    ['Stage 44 animates the Flashcards confidence total after a rating and the final summary headline', source.includes("replayMotion(get('confidence'), 'motion-flash-confidence-update')") && source.includes("replayMotion(get('summary-title'), 'motion-flash-summary-arrival')") && source.includes("if (!revealed || get('session').hidden) return;")],
    ['Stage 44 confidence and summary feedback have responsive timing and reduced-motion support', source.includes('Stage 44 — Flashcard confidence-rating feedback') && source.includes('--motion-flash-confidence-duration: 205ms') && source.includes('--motion-flash-confidence-duration: 235ms') && source.includes('--motion-flash-summary-duration: 250ms') && source.includes('#flash-summary-title.motion-flash-summary-arrival') && source.includes('animation: none !important;')],
    ['Stage 45 animates achievement progress only when a saved value actually increases', source.includes('const achievementProgressSnapshot = new Map()') && source.includes('const previousValue = achievementProgressSnapshot.get(a.id)') && source.includes('const progressed = previousValue !== undefined && value > previousValue && !earned') && source.includes('achievementProgressSnapshot.set(a.id, value)')],
    ['Stage 45 quarter milestones are selective and respect phone, desktop and reduced-motion settings', source.includes('Stage 45 — Achievement progress and quarter-milestone feedback') && source.includes('--motion-achievement-progress-duration: 340ms') && source.includes('--motion-achievement-progress-duration: 395ms') && source.includes('crossedMilestone') && source.includes('.achievement-icon.motion-achievement-milestone') && source.includes('animation: none !important;')],
    ['Stage 46 celebrates only a newly confirmed Day 7 daily Gem claim', source.includes('Number(data.rewardDay) || 1') && source.includes('dailyGemClaimFeedback === 7 && claimedToday && n===7') && source.includes('is-streak-milestone') && source.includes('!data.duplicate')],
    ['Stage 46 streak milestone has responsive timing and reduced-motion support', source.includes('Stage 46 — Seven-day daily Gem streak milestone') && source.includes('--motion-daily-streak-milestone-duration: 640ms') && source.includes('--motion-daily-streak-milestone-duration: 740ms') && source.includes('.daily-gem-day.is-streak-milestone') && source.includes('animation: none !important;')],
    ['Stage 47 quiz session entrance runs only when a valid Quiz.start begins', source.includes("replayMotion($('quiz-bar'), 'motion-quiz-session-bar-enter')") && source.includes("replayMotion($('quiz-stage'), 'motion-quiz-session-enter')") && source.includes("if (!opts.pool || !opts.pool.length)")],
    ['Stage 47 quiz session entrance has phone/desktop timing and reduced-motion support', source.includes('Stage 47 — Quiz session preparation transition') && source.includes('--motion-quiz-session-duration: 265ms') && source.includes('--motion-quiz-session-duration: 305ms') && source.includes('.quiz-bar.motion-quiz-session-bar-enter') && source.includes('animation: none !important;')],
    ['Stage 48 marks a Notes topic as complete only when it becomes studied', source.includes("if (!wasStudied)") && source.includes("querySelector('.notes-topic-item[aria-current=\"true\"] .topic-done')") && source.includes("replayMotion(completionMark, 'motion-topic-completion')")],
    ['Stage 48 Notes completion marker has responsive timing and reduced-motion support', source.includes('Stage 48 — Notes topic completion progress feedback') && source.includes('--motion-topic-completion-duration: 225ms') && source.includes('--motion-topic-completion-duration: 260ms') && source.includes('.topic-done.motion-topic-completion') && source.includes('animation: none !important;')],
    ['Stage 49 gives each newly built quiz topic row a bounded staggered entrance', source.includes('let topicResultIndex = 0;') && source.includes('Math.min(topicResultIndex, 6)') && source.includes("replayMotion(row, 'motion-results-topic-row-enter')")],
    ['Stage 49 results breakdown has phone/desktop timing and reduced-motion support', source.includes('Stage 49 — Quiz results topic breakdown arrival') && source.includes('--motion-results-topic-row-duration: 230ms') && source.includes('--motion-results-topic-row-duration: 265ms') && source.includes('#topic-breakdown .topic-row.motion-results-topic-row-enter') && source.includes('animation: none !important;')],
    ['Stage 50 animates only increased Daily Challenge progress after an authenticated baseline', source.includes('const dailyChallengeProgressSnapshot = new Map()') && source.includes('dailyChallengeProgressReady = false') && source.includes('const progressed = trackDailyProgress && dailyChallengeProgressReady') && source.includes('progress > previousProgress && !complete') && source.includes('dailyChallengeProgressSnapshot.set(t.id, progress)')],
    ['Stage 50 Daily Challenge progress has responsive timing and reduced-motion support', source.includes('Stage 50 — Daily Challenge incremental progress feedback') && source.includes('--motion-challenge-progress-duration: 325ms') && source.includes('--motion-challenge-progress-duration: 375ms') && source.includes('.challenge-fill.motion-challenge-progress') && source.includes('animation: none !important;')],
    ['Stage 51 reveals the explanation only when a quiz review item is opened', source.includes('#res-review .review-item[open] > .review-body') && source.includes('motion-review-explanation-enter')],
    ['Stage 51 review explanation reveal has responsive timing and reduced-motion support', source.includes('Stage 51 — Quiz answer-review explanation reveal') && source.includes('--motion-review-explanation-duration: 195ms') && source.includes('--motion-review-explanation-duration: 225ms') && source.includes('animation: none !important;')],
    ['Stage 52 changes quiz review filters only on a new selection and animates the chosen button', source.includes('const nextFilter = b.dataset.review;') && source.includes('if (Quiz.reviewFilter === nextFilter) return;') && source.includes("replayMotion(b, 'motion-review-filter-selected')")],
    ['Stage 52 review filter feedback has phone/desktop timing and reduced-motion support', source.includes('Stage 52 — Quiz review filter selection feedback') && source.includes('--motion-review-filter-duration: 185ms') && source.includes('--motion-review-filter-duration: 215ms') && source.includes('#screen-quiz [data-review].motion-review-filter-selected') && source.includes('animation: none !important;')],
    ['Stage 53 Notes outline links target and animate only their matching section', source.includes('const sectionNode = renderNoteSection(section, index)') && source.includes("replayMotion(destination, 'motion-note-section-focus')") && source.includes('reading-section-')],
    ['Stage 53 Notes outline focus has responsive timing and reduced-motion support', source.includes('Stage 53 — Notes outline destination focus') && source.includes('--motion-note-section-focus-duration: 270ms') && source.includes('--motion-note-section-focus-duration: 305ms') && source.includes('.note-section.motion-note-section-focus') && source.includes('animation: none !important;')],
    ['Stage 54 reveals Notes and Essay learning aids only when their details panels are opened', source.includes('.note-answer[open] > p') && source.includes('.note-extra[open] > p') && source.includes('#essay-plan details[open] > ol') && source.includes('#essay-plan details[open] > p')],
    ['Stage 54 learning-aid reveal has responsive timing and reduced-motion support', source.includes('Stage 54 — Notes and Essay learning-aid reveal') && source.includes('--motion-learning-aid-reveal-duration: 200ms') && source.includes('--motion-learning-aid-reveal-duration: 230ms') && source.includes('animation: none !important;')],
    ['Stage 55 question-map dot feedback runs only when a different question is selected', source.includes('if (index === this.idx) return;') && source.includes("map.querySelector('.qdot[aria-current=\"step\"]')") && source.includes("replayMotion(selected, 'motion-question-map-selected')")],
    ['Stage 55 question-map selection has responsive timing and reduced-motion support', source.includes('Stage 55 — Quiz question-map selection feedback') && source.includes('--motion-question-map-selected-duration: 185ms') && source.includes('--motion-question-map-selected-duration: 215ms') && source.includes('#question-map-buttons .qdot.motion-question-map-selected') && source.includes('animation: none !important;')],
    ['Stage 56 animates the Duel invite button only after a completed native share or clipboard write', source.includes('let shareButton = null;') && source.includes('await navigator.share({ text })') && source.includes('await navigator.clipboard.writeText(text)') && source.includes("replayMotion(shareButton, 'motion-duel-invite-shared')") && source.includes("error.name === 'AbortError'")],
    ['Stage 56 Duel invite feedback has responsive timing and reduced-motion support', source.includes('Stage 56 — Duel invite share confirmation') && source.includes('--motion-duel-invite-shared-duration: 205ms') && source.includes('--motion-duel-invite-shared-duration: 235ms') && source.includes('.duel-modal .btn.motion-duel-invite-shared') && source.includes('animation: none !important;')],
    ['Stage 57 animates a Duel setup pane only when that pane changes from hidden to visible', source.includes('const selectedPane = panes[D.mode];') && source.includes('const shouldAnimate = !!(selectedPane && selectedPane.hidden);') && source.includes("replayMotion(selectedPane, 'motion-duel-pane-enter')")],
    ['Stage 57 Duel pane entrance has phone/desktop timing and reduced-motion support', source.includes('Stage 57 — Duel setup pane entrance') && source.includes('--motion-duel-pane-duration: 200ms') && source.includes('--motion-duel-pane-duration: 230ms') && source.includes('#duels-body .duel-pane.motion-duel-pane-enter') && source.includes('animation: none !important;')],
    ['Stage 58 reveals the quiz recall prompt only when the optional disclosure is opened', source.includes('#expl-box .recall-prompt[open] > p') && source.includes('motion-recall-prompt-enter')],
    ['Stage 58 recall prompt reveal has responsive timing and reduced-motion support', source.includes('Stage 58 — Quiz recall prompt reveal') && source.includes('--motion-recall-prompt-duration: 185ms') && source.includes('--motion-recall-prompt-duration: 215ms') && source.includes('#expl-box .recall-prompt[open] > p') && source.includes('animation: none !important;')],
    ['Stage 59 unanswered-question notice animates only when it changes from hidden to visible', source.includes('const newlyShown = notice.hidden;') && source.includes("replayMotion(notice, 'motion-quiz-unanswered-warning')")],
    ['Stage 59 unanswered-question notice has responsive timing and reduced-motion support', source.includes('Stage 59 — Unanswered quiz warning reveal') && source.includes('--motion-quiz-unanswered-warning-duration: 210ms') && source.includes('--motion-quiz-unanswered-warning-duration: 240ms') && source.includes('#submit-check.motion-quiz-unanswered-warning') && source.includes('animation: none !important;')],
    ['Stage 60 animates the question grid only after a manual open of the collapsed question map', source.includes("const questionMapSummary = questionMap && questionMap.querySelector('summary')") && source.includes("if (questionMap.open) return;") && source.includes("replayMotion($('question-map-buttons'), 'motion-question-map-open')")],
    ['Stage 60 question-map expansion has responsive timing and reduced-motion support', source.includes('Stage 60 — Quiz question-map expansion') && source.includes('--motion-question-map-open-duration: 225ms') && source.includes('--motion-question-map-open-duration: 255ms') && source.includes('#question-map[open] .question-dots.motion-question-map-open') && source.includes('animation: none !important;')],
    ['Stage 61 animates the Daily Challenge done/3 total only when newly completed missions are present', source.includes("const summaryCount = o('strong'") && source.includes('dailyChallengeCompletionFeedback.size') && source.includes("replayMotion(summaryCount, 'motion-daily-challenge-summary-complete')")],
    ['Stage 61 Daily Challenge summary count has responsive timing and reduced-motion support', source.includes('Stage 61 — Daily Challenge total completion count') && source.includes('--motion-daily-challenge-summary-duration: 230ms') && source.includes('--motion-daily-challenge-summary-duration: 265ms') && source.includes('#daily-card .challenge-summary strong.motion-daily-challenge-summary-complete') && source.includes('animation: none !important;')],
    ['Stage 62 animates only the Flashcards subject or topic filter that changed', source.includes("replayMotion(get('subject'), 'motion-flash-filter-selected')") && source.includes("replayMotion(get('topic'), 'motion-flash-filter-selected')")],
    ['Stage 62 Flashcards filter feedback has phone/desktop timing and reduced-motion support', source.includes('Stage 62 — Flashcards subject and topic filter feedback') && source.includes('--motion-flash-filter-duration: 195ms') && source.includes('--motion-flash-filter-duration: 230ms') && source.includes('#flashcard-studio .flash-filters select.motion-flash-filter-selected') && source.includes('animation: none !important;')],
    ['Stage 63 animates the quiz question number only when the rendered question index changes', source.includes('lastRenderedQuestionIndex: null') && source.includes('this.lastRenderedQuestionIndex = null;') && source.includes('const questionChanged = this.lastRenderedQuestionIndex !== null && this.lastRenderedQuestionIndex !== this.idx;') && source.includes("replayMotion(questionNumber, 'motion-quiz-question-number-change')")],
    ['Stage 63 question number feedback has responsive timing and reduced-motion support', source.includes('Stage 63 — Quiz question number change') && source.includes('--motion-quiz-question-number-duration: 185ms') && source.includes('--motion-quiz-question-number-duration: 215ms') && source.includes('#screen-quiz #qnum.motion-quiz-question-number-change') && source.includes('animation: none !important;')],
    ['Stage 43 Duel result lifecycle animation runs once per duel, not on every snapshot refresh', source.includes("let lastLobbyCode = '', lastResultCode = '';") && source.includes('const isNewResult = D.code !== lastResultCode;') && source.includes("if (isNewResult) {") && source.includes("lastResultCode = ''")],
    ['Coin and Gem reward flights move towards live balance counters', source.includes('function animateCurrencyReward') && source.includes('function animateRewardFlight') && source.includes('reward-flight-token') && source.includes('coin-bal-value') && source.includes('daily-gem-balance')],
    ['Only confirmed non-duplicate Gem and daily coin rewards trigger currency flights', source.includes('!data.duplicate && Number(data.change) > 0') && source.includes('outcome.added > 0 && !outcome.duplicate')],
    ['Quiz XP count-up includes animated level progress and level-up feedback', source.includes('animateRewardNumber(xpHeadline') && source.includes('exp-xp-fill') && source.includes('previousTotal') && source.includes('LEVEL UP!')],
    ['Reward counters, flights and XP bars respect reduced-motion settings', source.includes('function rewardMotionReduced()') && source.includes('if (rewardMotionReduced() || startValue === endValue)') && source.includes('if (rewardMotionReduced()) return;') && source.includes('.reward-flight-token') && source.includes('.exp-xp-fill') && source.includes('transition: none !important;')],
    ['Reward counters use smooth amount-based timing for both XP and currency', source.includes('function rewardAnimationDuration(from, to)') && source.includes('Math.log10(delta + 1)') && source.includes('Math.min(5200') && source.includes('function rewardCurrencyDuration(from, to)') && source.includes('return Math.min(1900')],
    ['XP headline, total EXP and level progress share one amount-based duration', source.includes('const xpDuration = rewardAnimationDuration(previousTotal, newTotal)') && source.includes('animateRewardNumber(xpHeadline, 0, xpReward') && source.includes('animateRewardNumber(totalCount, previousTotal, newTotal') && source.includes('fill.animate(frames')],
    ['Reward count-up uses a slower 1.45–1.9 second duration', source.includes('function rewardCurrencyDuration(from, to)') && source.includes('Math.min(1900, Math.round(1450 + Math.log10(delta + 1) * 140))')],
    ['Starting a new counter update cancels the previous animation frame', source.includes('const rewardCounterAnimations = new WeakMap()') && source.includes('cancelAnimationFrame(previous.frame)')],
    ['Only one visible currency counter animates for each reward', source.includes('const visibleTargets = targets.filter(rewardElementVisible)') && source.includes('const balanceTarget = preferredVisible || accountTarget || visibleTargets[0] || null')],
    ['Achievement Gem counter stays number-only while other balances keep their symbol', source.includes("element.classList.contains('achievement-gem-balance-value')") && source.includes("element.classList.contains('coin-bal-value')")],
    ['Reward flights use a root-level overlay and a queue so new rewards never cancel active coins', source.includes("const REWARD_FLIGHT_LAYER_ID = 'bece-reward-flight-layer'") && source.includes('const rewardFlightQueues = new Map()') && source.includes('function startNextRewardFlight(kind)') && source.includes('Queue each confirmed reward; never cancel a coin that is already on its way.')],
    ['Mobile coin and EXP reward sections use compact responsive layouts', source.includes('@media (max-width: 420px)') && source.includes('.coin-top {') && source.includes('grid-template-columns: auto auto') && source.includes('.exp-xp-top {') && source.includes('grid-template-columns: auto minmax(0, 1fr)')],
    ['Duel creation stores only Firestore-whitelisted fields', source.includes('delete storedDoc.subjects;') && source.includes('await col().doc(code).set(storedDoc)') && source.includes('const hostSubjects =')],
    ['Self-service progress reset uses the trusted Gem reset action', source.includes("Gems.resetEverything('reset:' + Date.now())") && source.includes("if (!result || !result.reset) throw new Error('RESET_NOT_CONFIRMED');")],
    ['Full reset clears Gems and cosmetic ownership in one trusted Firestore transaction', source.includes("Gems.resetEverything('reset:' + Date.now())") && gemsWorkerSource.includes('async function applyFullReset(uid, accessToken)') && gemsWorkerSource.includes("gems: 0, gemOps: [], gemCosmetics: {}, equippedGemCosmetic: ''") && gemsWorkerSource.includes('documents:commit')],
    ['Admin progress reset preserves protected Gem fields', source.includes("'gemCosmetics', 'equippedGemCosmetic']")],
    ['Currency reward flights use a burst of small coins and a mobile-browser fallback', source.includes('const particleCount = isCoin') && source.includes('reward-flight-token-particle') && source.includes("parts.every(part => typeof part.token.animate === 'function')") && source.includes('part.token.animate(part.keyframes') && source.includes("token.append(isCoin ? App.icon('coin', 'reward-flight-icon') : o('span', 'reward-flight-gem-facets'))") && source.includes('Older mobile browsers keep the same staggered burst with CSS transitions')],
    ['Achievement Gem claims have a visible local balance destination', source.includes('achievement-gem-balance-value') && source.includes('Your Gems') && source.includes("action === 'achievement'") && source.includes('achievementBalance')],
    ['Achievement Gem particles begin at the reward chip', source.includes("captureRewardRect(rewardRow.querySelector('.achievement-gem-reward'))")],
    ['Currency counters use a shorter amount-based count-up', source.includes('function rewardCurrencyDuration(from, to)') && source.includes('const countDuration = rewardCurrencyDuration(from, to)') && source.includes('return Math.min(1900')],
    ['Quiz coin rewards fly to the shared account balance', source.includes("animateCurrencyReward('coins', e.previousCoins, e.balance, captureRewardRect(icon));")],
    ['Full account reset clears Gems, claim history and achievements through the trusted Worker', source.includes("Gems.resetEverything('reset:' + Date.now())") && source.includes('data.reset && data.profile') && gemsWorkerSource.includes('async function applyFullReset') && gemsWorkerSource.includes("action === 'reset'") && gemsWorkerSource.includes('gemOps: []') && gemsWorkerSource.includes('gems: 0')],
    ['Full reset also removes owned Gem cosmetics and the equipped profile ring', gemsWorkerSource.includes('gemCosmetics: {}') && gemsWorkerSource.includes("equippedGemCosmetic: ''") && source.includes('owned Gem cosmetics')],

    ['Reward arrival uses the same landing pop as its active counter', source.includes("element.classList.add('reward-count-pop')") && source.includes('@keyframes reward-count-pop') && source.includes('function animateCurrencyReward')],
    ['Owner renewal re-verifies both passwords using the strict session fields', source.includes("openPin('owner', true);") && source.includes('Enter both Owner passwords to renew your 30-minute session.') && !source.includes('const patch = owner')],
    ['Appointed Admin renewal writes only its allowed timestamp', source.includes('const appointedAdmin = !owner && typeof isAppointed') && source.includes("await ref.set({ at: fsv().FieldValue.serverTimestamp() });")],
  ];
  sourceChecks.push(...motionSourceChecks.map(([label, passed]) => ({ label, passed })));
  const sourceFailures = sourceChecks.filter(check => !check.passed).map(check => 'Source check failed: ' + check.label);

  const browser = await chromium.launch({ headless: true });
  const report = {
    site: BASE,
    createdAt: new Date().toISOString(),
    expectedRoutes: ROUTES.length,
    viewportCount: VIEWPORTS.length,
    screenshots: [],
    checks: [],
    staffPanelChecks: [],
    sourceChecks,
    pageErrors: [],
    consoleErrors: [],
    httpErrors: [],
    loadingTimeouts: [],
    failedRequests: [],
    failures: [],
    motionChecks: [],
    bugCaptureChecks: [],
    screenshotProjectChecks: [],
    screenshotTemplateChecks: [],
    screenshotLayerPropertyChecks: [],
    screenshotLayerMovementChecks: [],
    screenshotLayerTransformChecks: [],
  };

  try {
    for (const viewport of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: viewport.mobile ? 2 : 1,
        isMobile: viewport.mobile,
        hasTouch: viewport.mobile,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      const page = await context.newPage();

      page.on('pageerror', error => report.pageErrors.push({
        viewport: viewport.name, message: String(error), stack: error.stack || '',
      }));
      page.on('console', message => {
        if (message.type() === 'error') report.consoleErrors.push({
          viewport: viewport.name, message: message.text().slice(0, 500),
        });
      });
      page.on('response', response => {
        if (response.status() >= 400) report.httpErrors.push({
          viewport: viewport.name, status: response.status(),
          url: response.url().slice(0, 500),
        });
      });
      page.on('requestfailed', request => report.failedRequests.push({
        viewport: viewport.name, url: request.url().slice(0, 300),
        error: request.failure()?.errorText || 'request failed',
      }));

      let announcementPopupHandled = false;
      for (const route of ROUTES) {
        const target = `${BASE}/${route.hash}`;
        try {
          await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 60000 });
          await page.waitForFunction(
            expected => document.body?.dataset?.screen === expected,
            route.screen,
            { timeout: 30000 }
          );
          if (!announcementPopupHandled) {
            await page.locator('#ann-pop button').filter({ hasText: 'Got it' }).click({ timeout: 2200 }).catch(() => {});
            announcementPopupHandled = true;
          }
          if (route.screen === 'friends') {
            try {
              await page.waitForFunction(() => {
                const host = document.querySelector('#friends-body');
                return !host || !host.querySelector('.skeleton-wrap');
              }, null, { timeout: 10000 });
            } catch {
              report.loadingTimeouts.push(`${viewport.name}/friends remained in its loading state`);
            }
          }
          await page.waitForTimeout(650);

          const diagnostics = await page.evaluate(() => {
            const root = document.documentElement;
            const body = document.body;
            const active = [...document.querySelectorAll('.screen')].find(node => !node.hidden);
            const viewportMeta = document.querySelector('meta[name="viewport"]')?.content || '';
            const horizontalOverflow = Math.max(root.scrollWidth, body.scrollWidth) - window.innerWidth;

            const outOfBounds = [];
            for (const node of document.querySelectorAll('body *')) {
              if (outOfBounds.length >= 12 || node.closest('[hidden]')) continue;
              const style = getComputedStyle(node);
              if (style.display === 'none' || style.visibility === 'hidden') continue;
              const rect = node.getBoundingClientRect();
              if (rect.width < 1 || rect.height < 1) continue;
              const scrollParent = node.closest(
                '.topic-list,.chip-row,.adm-subs,.note-table,.table-scroll,.f-tabs,.board-seg,.segmented,[data-horizontal-scroll]'
              );
              if (!scrollParent && (rect.left < -2 || rect.right > window.innerWidth + 2)) {
                outOfBounds.push({
                  tag: node.tagName.toLowerCase(),
                  className: String(node.className || '').slice(0, 90),
                  text: String(node.textContent || '').trim().slice(0, 120),
                  outerHTML: node.outerHTML.slice(0, 500),
                  parentHTML: node.parentElement ? node.parentElement.outerHTML.slice(0, 700) : '',
                  left: Math.round(rect.left), right: Math.round(rect.right),
                  width: Math.round(rect.width),
                });
              }
            }

            const clipped = [];
            for (const node of document.querySelectorAll('body *')) {
              if (clipped.length >= 12 || node.closest('[hidden]')) continue;
              const style = getComputedStyle(node);
              if (style.display === 'none' || style.visibility === 'hidden') continue;
              if (!['hidden', 'clip'].includes(style.overflowY)) continue;
              if (node.clientHeight < 20 || node.scrollHeight <= node.clientHeight + 8) continue;
              if (node.matches('input,textarea,select,pre')) continue;
              clipped.push({
                tag: node.tagName.toLowerCase(),
                className: String(node.className || '').slice(0, 90),
                clientHeight: node.clientHeight,
                scrollHeight: node.scrollHeight,
              });
            }

            return {
              screen: body.dataset.screen || null,
              activeScreenId: active?.id || null,
              viewportWidth: window.innerWidth,
              documentWidth: Math.max(root.scrollWidth, body.scrollWidth),
              horizontalOverflow,
              reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
              viewportMeta,
              zoomDisabled: /user-scalable\s*=\s*no|max(?:imum)?-scale\s*=\s*1(?:\.0)?/i.test(viewportMeta),
              outOfBounds,
              clipped,
              title: document.title,
              heroActions: (() => {
                const host = document.querySelector('#screen-home .hero-actions');
                if (!host) return null;
                const hostRect = host.getBoundingClientRect();
                return {
                  display: getComputedStyle(host).display,
                  columns: getComputedStyle(host).gridTemplateColumns,
                  width: Math.round(hostRect.width),
                  buttons: [...host.querySelectorAll(':scope > .btn')].map(button => {
                    const rect = button.getBoundingClientRect();
                    const range = document.createRange();
                    range.selectNodeContents(button);
                    const textRect = range.getBoundingClientRect();
                    return {
                      label: button.textContent.trim().replace(/\s+/g, ' '),
                      width: Math.round(rect.width),
                      height: Math.round(rect.height),
                      textLeft: Math.round(textRect.left),
                      textRight: Math.round(textRect.right),
                      left: Math.round(rect.left),
                      right: Math.round(rect.right),
                    };
                  }),
                };
              })(),
              heroArtwork: (() => {
                const node = document.querySelector('#screen-home .hero-art');
                if (!node) return { found: false };
                const rect = node.getBoundingClientRect();
                return { found: true, display: getComputedStyle(node).display, width: Math.round(rect.width), left: Math.round(rect.left), right: Math.round(rect.right) };
              })(),
              brandSymbol: (() => {
                const node = document.querySelector('.site-nav .brand-symbol');
                if (!node) return { found: false };
                const rect = node.getBoundingClientRect();
                return { found: true, display: getComputedStyle(node).display, width: Math.round(rect.width), left: Math.round(rect.left), right: Math.round(rect.right) };
              })(),
              announcementBar: (() => {
                const node = document.querySelector('#ann-bar');
                if (!node) return { found: false };
                const rect = node.getBoundingClientRect();
                const navRect = document.querySelector('#site-nav')?.getBoundingClientRect();
                return { found: true, top: Math.round(rect.top), bottom: Math.round(rect.bottom), navBottom: Math.round(navRect?.bottom || 0) };
              })(),
              flashcard: (() => {
                const node = document.querySelector('#flashcard-disclosure');
                if (!node) return { found: false };
                const rect = node.getBoundingClientRect();
                return { found: true, width: Math.round(rect.width), right: Math.round(rect.right), open: node.open };
              })(),
              notesDashboard: (() => {
                const host = document.querySelector('#notes-content');
                const workspace = host?.querySelector('.notes-workspace');
                const panel = workspace?.querySelector('.notes-workspace-panel');
                const sidebar = workspace?.querySelector('.notes-workspace-sidebar');
                const pagesTrigger = workspace?.querySelector('.notes-workspace-pages-trigger');
                const breadcrumb = workspace?.querySelector('.notes-workspace-breadcrumbs');
                return {
                  found: !!host,
                  visible: !!host && !host.hidden && !!workspace,
                  cardCount: panel?.querySelectorAll('.notes-workspace-card').length || 0,
                  pageTitle: panel?.querySelector('.notes-workspace-page-title')?.textContent?.trim() || '',
                  currentPage: panel?.getAttribute('data-page-id') || '',
                  sidebarFound: !!sidebar,
                  sidebarVisible: !!sidebar && getComputedStyle(sidebar).display !== 'none',
                  pagesTriggerFound: !!pagesTrigger,
                  breadcrumbFound: !!breadcrumb,
                  hasTabSemantics: !!workspace?.querySelector('[role="tab"], [role="tablist"], [role="tabpanel"]'),
                  essaysVisible: !!document.querySelector('#notes-essay-view') &&
                    !document.querySelector('#notes-essay-view').hidden,
                };
              })(),
            };
          });

          const key = `${viewport.name}/${route.name}`;
          report.checks.push({ key, ...diagnostics });
          if (diagnostics.screen !== route.screen) {
            report.failures.push(`${key}: expected screen ${route.screen}, found ${diagnostics.screen}`);
          }
          if (diagnostics.horizontalOverflow > 2) {
            report.failures.push(`${key}: document has ${diagnostics.horizontalOverflow}px horizontal overflow`);
          }
          if (!diagnostics.reducedMotion) {
            report.failures.push(`${key}: reduced-motion audit context did not activate`);
          }
          if (diagnostics.zoomDisabled) report.failures.push(`${key}: mobile zoom is disabled by the viewport meta tag`);
          if (route.name === 'notes') {
            if (!diagnostics.notesDashboard?.visible || diagnostics.notesDashboard.cardCount !== 3 ||
                diagnostics.notesDashboard.pageTitle !== 'Choose your class' ||
                diagnostics.notesDashboard.currentPage !== 'notes-class-picker' ||
                !diagnostics.notesDashboard.pagesTriggerFound || !diagnostics.notesDashboard.breadcrumbFound ||
                diagnostics.notesDashboard.hasTabSemantics) {
              report.failures.push(key + ': Notes must open on the class-first page with three classes, breadcrumbs and Open pages navigation');
            }
            if (viewport.width >= 980 && !diagnostics.notesDashboard.sidebarVisible) {
              report.failures.push(key + ': desktop Notes must show its curriculum sidebar');
            }
            if (viewport.width < 980 && diagnostics.notesDashboard.sidebarVisible) {
              report.failures.push(key + ': compact Notes layouts must collapse the desktop sidebar');
            }
          }
          if (route.name === 'essays' &&
              (diagnostics.notesDashboard?.visible || !diagnostics.notesDashboard?.essaysVisible)) {
            report.failures.push(`${key}: Essays Workshop must remain separate from the Notes dashboard`);
          }
          if (route.screen === 'home' && viewport.width <= 760) {
            const actions = diagnostics.heroActions;
            if (!actions || actions.display !== 'grid') {
              report.failures.push(`${key}: Overview action buttons are not using the mobile grid layout`);
            } else if (actions.buttons.length !== 2 || actions.buttons.some(button => button.width < actions.width - 4)) {
              report.failures.push(`${key}: Overview action buttons are too narrow; expected two full-width stacked buttons`);
            }
            if (actions?.buttons.some(button => button.textLeft < 0 || button.textRight > viewport.width + 2)) {
              report.failures.push(`${key}: Overview action text is clipped outside the phone viewport`);
            }
            if (!diagnostics.flashcard?.found || diagnostics.flashcard.width > viewport.width + 2) {
              report.failures.push(`${key}: Flashcards section is missing or wider than the phone viewport`);
            }
          }
          if (viewport.width <= 760) {
            if (!diagnostics.brandSymbol?.found || diagnostics.brandSymbol.display === 'none' || diagnostics.brandSymbol.width < 28
              || diagnostics.brandSymbol.left < -2 || diagnostics.brandSymbol.right > viewport.width + 2) {
              report.failures.push(`${key}: mobile brand symbol is missing or clipped`);
            }
            if (diagnostics.announcementBar?.found && diagnostics.announcementBar.top < diagnostics.announcementBar.navBottom - 2) {
              report.failures.push(`${key}: announcement banner is hidden beneath the fixed mobile header`);
            }
          }
          if (route.screen === 'home' && viewport.width <= 760) {
            const artwork = diagnostics.heroArtwork;
            if (!artwork?.found || artwork.display === 'none' || artwork.width < 60 || artwork.left < -2 || artwork.right > viewport.width + 2) {
              report.failures.push(`${key}: Overview artwork is missing or clipped on mobile`);
            }
          }
          if (route.screen === 'admin') {
            const gate = await page.locator('#admin-body').innerText().catch(() => '');
            if (!/Admin access required/i.test(gate)) {
              report.failures.push(`${key}: unauthenticated admin route did not show its access gate`);
            }
          }
          if (route.screen === 'shop' && !(await page.locator('#shop-body').count())) {
            report.failures.push(`${key}: Shop content host is missing`);
          }
          if (route.screen === 'achievements' && !(await page.locator('#achievement-card').count())) {
            report.failures.push(`${key}: Achievements content host is missing`);
          }

          const screenshot = path.join(path.join(OUTPUT_DIR, 'screenshots'), viewport.name, `${route.name}.png`);
          fs.mkdirSync(path.dirname(screenshot), { recursive: true });
          await page.screenshot({ path: screenshot, fullPage: true, animations: 'disabled' });
          report.screenshots.push(screenshot);
          console.log(`Captured ${key} — ${diagnostics.viewportWidth}px wide, overflow ${diagnostics.horizontalOverflow}px`);

          // Close an owner announcement overlay before exercising the controls beneath it.
          const announcementDismiss = page.getByRole('button', { name: 'Got it', exact: true });
          if (await announcementDismiss.isVisible().catch(() => false)) {
            await announcementDismiss.click({ timeout: 2000 }).catch(() => {});
            await page.waitForTimeout(150);
          }

          // Check and capture the last Practice subject at every responsive width.
          if (route.screen === 'setup') {
            const countOne = page.locator('#quiz-subject-count button[data-subject-count="1"]');
            const countTwo = page.locator('#quiz-subject-count button[data-subject-count="2"]');
            const countMultiple = page.locator('#quiz-subject-count button[data-subject-count="multiple"]');
            if (await page.locator('#quiz-subject-count button').count() !== 6) {
              report.failures.push(`${viewport.name}/practice: expected six compact subject-count choices`);
            }
            // Prove that a learner can replace the default subject with a different single subject.
            await countOne.click();
            const social = page.locator('[data-setup-sub="social"]');
            const maths = page.locator('[data-setup-sub="maths"]');
            await social.click();
            if (await page.locator('[data-setup-sub][aria-pressed="true"]').count() !== 0 ||
                !(await page.locator('#setup-start').isDisabled())) {
              report.failures.push(`${viewport.name}/practice: a one-subject choice must allow an empty intermediate selection`);
            }
            await maths.click();
            if (await maths.getAttribute('aria-pressed') !== 'true' ||
                await page.locator('[data-setup-sub][aria-pressed="true"]').count() !== 1 ||
                await page.locator('#setup-start').isDisabled()) {
              report.failures.push(`${viewport.name}/practice: choose-one subject selection did not enforce exactly one`);
            }
            // Two subjects: the Start button must remain disabled until the second is selected.
            await countTwo.click();
            if (!(await page.locator('#setup-start').isDisabled())) {
              report.failures.push(`${viewport.name}/practice: choose-two should wait for the second subject`);
            }
            await page.locator('[data-setup-sub="arts"]').click();
            if (await page.locator('[data-setup-sub][aria-pressed="true"]').count() !== 2 ||
                await page.locator('#setup-start').isDisabled()) {
              report.failures.push(`${viewport.name}/practice: choose-two did not enable Start at exactly two subjects`);
            }
            // Multiple means any two or more subjects, not only all subjects.
            await countMultiple.click();
            await page.locator('[data-setup-sub="integratedScience"]').click();
            if (await page.locator('[data-setup-sub][aria-pressed="true"]').count() !== 3 ||
                await page.locator('#setup-start').isDisabled()) {
              report.failures.push(`${viewport.name}/practice: Multiple must allow any selection of at least two subjects`);
            }
            const subjectShot = path.join(path.join(OUTPUT_DIR, 'screenshots'), viewport.name, 'practice-multi-subject.png');
            await page.screenshot({ path: subjectShot, fullPage: true, animations: 'disabled' });
            report.screenshots.push(subjectShot);
          }

          if (route.screen === 'duels') {
            const duelCreate = page.locator('.duel-modes button').filter({ hasText: 'Create' });
            await duelCreate.click({ timeout: 12000 });
            const countTwo = page.locator('.duel-create-pane .duel-subject-count button[data-count="2"]');
            const countMultiple = page.locator('.duel-create-pane .duel-subject-count button[data-count="multiple"]');
            await countTwo.waitFor({ state: 'visible', timeout: 12000 });
            if (await page.locator('.duel-create-pane .duel-subject-count button').count() !== 6) {
              report.failures.push(`${viewport.name}/duels: expected six compact subject-count choices`);
            }
            const duelCountLabels = (await page.locator('.duel-create-pane .duel-subject-count button').allTextContents()).map(label => label.trim());
            if (duelCountLabels.join('|') !== '1|2|3|4|5|Multi') {
              report.failures.push(`${viewport.name}/duels: count choices show unexpected labels: ${duelCountLabels.join(', ')}`);
            }
            if (await page.locator('.duel-create-pane #duel-create-button').count()) {
              // Current markup does not require a fixed ID; use the create-pane button below.
            }
            const createDuel = page.locator('.duel-create-pane > button.btn-primary');
            await countTwo.click();
            if (!(await createDuel.isDisabled())) {
              report.failures.push(`${viewport.name}/duels: choose-two should wait for the second subject`);
            }
            await page.locator('.duel-subject-picks button[data-subject="arts"]').click();
            if (await page.locator('.duel-subject-picks button[aria-pressed="true"]').count() !== 2 ||
                await createDuel.isDisabled()) {
              report.failures.push(`${viewport.name}/duels: choose-two did not enable creation at exactly two subjects`);
            }
            await countMultiple.click();
            await page.locator('.duel-subject-picks button[data-subject="integratedScience"]').click();
            if (await page.locator('.duel-subject-picks button[aria-pressed="true"]').count() !== 3 ||
                await createDuel.isDisabled()) {
              report.failures.push(`${viewport.name}/duels: Multiple must allow any two or more subjects`);
            }
            const duelShot = path.join(path.join(OUTPUT_DIR, 'screenshots'), viewport.name, 'duels-subject-picker.png');
            await page.screenshot({ path: duelShot, fullPage: true, animations: 'disabled' });
            report.screenshots.push(duelShot);
          }

          if (route.screen === 'home') {
            for (const key of ['social', 'arts', 'maths', 'computing', 'rme', 'integratedScience', 'french', 'careerTechnology']) {
              const countText = await page.locator(`[data-count="${key}"]`).textContent();
              if (!/200 questions/.test(countText || '')) {
                report.failures.push(`${viewport.name}/home: ${key} does not show its 200-question bank`);
              }
            }
            for (const key of ['social', 'arts', 'maths', 'computing', 'rme', 'integratedScience', 'french', 'careerTechnology']) {
              if (await page.locator(`#flash-subject option[value="${key}"]`).count() !== 1) {
                report.failures.push(`${viewport.name}/home: ${key} is missing from the flashcard subject selector`);
              }
            }
          }

          if (route.name === 'notes') {
            const workspace = page.locator('#notes-content .notes-workspace');
            const activePanel = page.locator('#notes-content .notes-workspace-panel');
            const captureNotesStage = async stageName => {
              const shot = path.join(OUTPUT_DIR, 'screenshots', viewport.name, 'notes-' + stageName + '.png');
              await page.screenshot({ path: shot, fullPage: true, animations: 'disabled' });
              report.screenshots.push(shot);
            };
            const assertPageNavigation = async stageName => {
              const state = await workspace.evaluate(node => {
                const panel = node.querySelector('.notes-workspace-panel');
                const sidebar = node.querySelector('.notes-workspace-sidebar');
                const breadcrumb = node.querySelector('.notes-workspace-breadcrumbs');
                return {
                  pageId: panel?.getAttribute('data-page-id') || '',
                  pageKind: panel?.getAttribute('data-page-kind') || '',
                  breadcrumbCurrent: breadcrumb?.querySelector('[aria-current="page"]')?.textContent?.trim() || '',
                  hasBackButton: !!node.querySelector('.notes-workspace-back'),
                  sidebarDisplay: sidebar ? getComputedStyle(sidebar).display : 'missing',
                  tabSemantics: node.querySelectorAll('[role="tab"],[role="tablist"],[role="tabpanel"]').length
                };
              });
              if (!state.pageId || !state.pageKind || !state.breadcrumbCurrent || state.tabSemantics) {
                report.failures.push(viewport.name + '/notes-' + stageName + ': page navigation or breadcrumb state is invalid (' + JSON.stringify(state) + ')');
              }
              if (viewport.width >= 980 && state.sidebarDisplay === 'none') {
                report.failures.push(viewport.name + '/notes-' + stageName + ': desktop curriculum sidebar is hidden');
              }
              if (viewport.width < 980 && state.sidebarDisplay !== 'none') {
                report.failures.push(viewport.name + '/notes-' + stageName + ': compact layout did not collapse the desktop sidebar');
              }
              if (state.pageId !== 'notes-class-picker' && !state.hasBackButton) {
                report.failures.push(viewport.name + '/notes-' + stageName + ': deeper curriculum page has no Back action');
              }
            };
            const openCard = async (label, stageName) => {
              const button = activePanel.locator('.notes-workspace-card-open').filter({ hasText: label }).first();
              if (await button.count() !== 1) {
                report.failures.push(viewport.name + '/notes-' + stageName + ': expected exactly one "' + label + '" action');
                return false;
              }
              await button.click();
              await page.waitForTimeout(30);
              await assertPageNavigation(stageName);
              return true;
            };

            if (!(await workspace.isVisible())) {
              report.failures.push(viewport.name + '/notes: class-first Notes workspace is not visible');
            } else {
              const classTitles = await activePanel.locator('.notes-workspace-card-title').allTextContents();
              if (classTitles.map(value => value.trim()).join('|') !== 'JHS 1|JHS 2|JHS 3') {
                report.failures.push(viewport.name + '/notes: class selection must precede subjects and show JHS 1–3 only (' + classTitles.join(', ') + ')');
              }
              const rootNav = await workspace.evaluate(node => ({
                pageId: node.querySelector('.notes-workspace-panel')?.getAttribute('data-page-id') || '',
                pageTitle: node.querySelector('.notes-workspace-page-title')?.textContent?.trim() || '',
                hasPagesTrigger: !!node.querySelector('.notes-workspace-pages-trigger'),
                hasTabs: !!node.querySelector('[role="tab"],[role="tablist"],[role="tabpanel"]')
              }));
              if (rootNav.pageId !== 'notes-class-picker' || rootNav.pageTitle !== 'Choose your class' ||
                  !rootNav.hasPagesTrigger || rootNav.hasTabs) {
                report.failures.push(viewport.name + '/notes: root Classes page is missing responsive navigation controls (' + JSON.stringify(rootNav) + ')');
              }
              await assertPageNavigation('classes');
              await captureNotesStage('01-classes');

              await openCard('Open JHS 1', 'class');
              const subjects = (await activePanel.locator('.notes-workspace-card-title').allTextContents()).map(value => value.trim());
              if (subjects.join('|') !== 'Mathematics') {
                report.failures.push(viewport.name + '/notes: JHS 1 must show Mathematics as its only completed subject (' + subjects.join(', ') + ')');
              }
              await captureNotesStage('02-subjects');

              await openCard('Explore Mathematics', 'subject');
              if (await activePanel.locator('.notes-workspace-card').count() !== 4) {
                report.failures.push(viewport.name + '/notes: Mathematics must show all four curriculum strands');
              }
              await captureNotesStage('03-strands');

              await openCard('Open Number', 'strand');
              if (await activePanel.locator('.notes-workspace-card').count() !== 4 ||
                  !(await activePanel.getByText('Number and Numeration Systems', { exact: true }).count())) {
                report.failures.push(viewport.name + '/notes: the Number strand must show its four sub-strands');
              }
              await captureNotesStage('04-sub-strands');

              await openCard('Explore topic', 'topic');
              if (!(await activePanel.getByText('Number and Numeration Systems', { exact: true }).count())) {
                report.failures.push(viewport.name + '/notes: the first Number topic did not open');
              }
              await captureNotesStage('05-topic');

              await openCard('Open subtopic', 'subtopic');
              if (!(await activePanel.getByText('Model quantities greater than one billion', { exact: true }).count())) {
                report.failures.push(viewport.name + '/notes: the curriculum subtopic did not open');
              }
              await captureNotesStage('06-subtopic');

              await openCard('Open lesson overview', 'lesson');
              if (!(await activePanel.locator('.notes-workspace-draft-notice').count()) ||
                  !(await activePanel.locator('.notes-workspace-pacing').count()) ||
                  !(await activePanel.locator('.notes-workspace-outcomes li').count())) {
                report.failures.push(viewport.name + '/notes: lesson overview is missing its draft notice, learner-paced guidance or outcomes');
              }
              await captureNotesStage('07-lesson-overview');

              await openCard('Open Part 1', 'part');
              if (!(await activePanel.locator('.notes-workspace-card').count())) {
                report.failures.push(viewport.name + '/notes: first lesson part has no sections');
              }
              await captureNotesStage('08-part');

              await openCard('Open section', 'section');
              if (!(await activePanel.locator('.notes-reader-page').count()) ||
                  !(await activePanel.locator('.notes-reader-section').count())) {
                report.failures.push(viewport.name + '/notes: opening the first section did not render the lesson reader');
              }
              await captureNotesStage('09-reader');

              const openPagesTrigger = page.locator('.notes-workspace-pages-trigger');
              await openPagesTrigger.click();
              const dialog = page.getByRole('dialog', { name: 'Open pages' });
              const ancestorPageCount = await page.locator('.notes-workspace-path-page').count();
              const currentPageCount = await page.locator('.notes-workspace-current-page[aria-current="page"]').count();
              const retainedPageCount = ancestorPageCount + currentPageCount;
              if (retainedPageCount < 9 || !(await dialog.isVisible())) {
                report.failures.push(viewport.name + '/notes: Open pages must retain the full route through Section (found ' + retainedPageCount + ')');
              }
              if (viewport.width < 980) {
                const sheetBounds = await page.locator('.notes-workspace-open-pages-sheet').evaluate(node => {
                  const rect = node.getBoundingClientRect();
                  return {
                    top: rect.top,
                    bottom: rect.bottom,
                    height: rect.height,
                    viewportHeight: window.innerHeight,
                    viewportWidth: window.innerWidth,
                    left: rect.left,
                    right: rect.right
                  };
                });
                if (sheetBounds.bottom > sheetBounds.viewportHeight + 2 || sheetBounds.height < 180 ||
                    sheetBounds.left < -2 || sheetBounds.right > sheetBounds.viewportWidth + 2) {
                  report.failures.push(viewport.name + '/notes: mobile Open pages sheet is clipped or too small (' + JSON.stringify(sheetBounds) + ')');
                }
                await page.keyboard.press('Escape');
                if (await page.locator('.notes-workspace-open-pages').isVisible()) {
                  report.failures.push(viewport.name + '/notes: Escape did not close the mobile Open pages sheet');
                }
                await openPagesTrigger.click();
                const pathToggle = page.locator('.notes-workspace-path-toggle');
                if (await pathToggle.count()) await pathToggle.click();
                await page.locator('.notes-workspace-open-page').filter({ hasText: 'JHS 1' }).first().click();
              } else {
                await page.locator('.notes-workspace-breadcrumb-link').filter({ hasText: 'JHS 1' }).first().click();
              }
              if (await activePanel.getAttribute('data-page-id') !== 'class-jhs-1') {
                report.failures.push(viewport.name + '/notes: choosing the JHS 1 path did not navigate to its page');
              }

              await page.locator('.notes-workspace-pages-trigger').click();
              await page.locator('.notes-workspace-open-page[data-page-id^="section-"]').click();
              if (!(await activePanel.locator('.notes-reader-page').count()) ||
                  await activePanel.getAttribute('data-page-kind') !== 'section') {
                report.failures.push(viewport.name + '/notes: Open pages did not restore the previously opened lesson section');
              }
              const readerBounds = await activePanel.evaluate(node => ({
                scrollWidth: node.scrollWidth,
                clientWidth: node.clientWidth,
                readerWidth: node.querySelector('.notes-reader-page')?.getBoundingClientRect().width || 0,
                viewportWidth: window.innerWidth
              }));
              if (readerBounds.scrollWidth > readerBounds.clientWidth + 1 ||
                  readerBounds.readerWidth > readerBounds.viewportWidth + 1) {
                report.failures.push(viewport.name + '/notes: lesson reader overflows its available width (' + JSON.stringify(readerBounds) + ')');
              }
            }
          }

          if (route.name === 'essays') {
            const essayPanel = page.locator('#notes-essay-view');
            const essayQuestion = page.locator('#sb-q');
            if (!(await essayPanel.isVisible()) || !(await essayQuestion.isVisible()) || !(await essayQuestion.textContent())?.trim()) {
              report.failures.push(`${viewport.name}/essays: the essay question content did not appear`);
            }
            await page.locator('[data-sb-sub="careerTechnology"]').click();
            if (!/workshop/i.test((await essayQuestion.textContent()) || '')) {
              report.failures.push(`${viewport.name}/essays: Career Technology essay questions did not load`);
            }
          }

          // Visit all Friends tabs; a tab can be present but its content can still overflow.
          if (route.screen === 'friends') {
            const gotIt = page.getByRole('button', { name: 'Got it', exact: true });
            if (await gotIt.isVisible().catch(() => false)) {
              await gotIt.click().catch(() => {});
              await page.waitForTimeout(150);
            }
            const tabButtons = page.locator('.f-tabs > button');
            const tabCount = await tabButtons.count();
            const tabLayout = await page.evaluate(() => {
              const buttons = [...document.querySelectorAll('.f-tabs > button')];
              const tops = buttons.map(b => Math.round(b.getBoundingClientRect().top));
              return { count: buttons.length, rows: new Set(tops).size, keys: buttons.map(b => b.dataset.k) };
            });
            if (tabLayout.rows > 1) {
              report.failures.push(`${viewport.name}/friends: Friends tabs wrap onto ${tabLayout.rows} rows`);
            }
            for (let tabIndex = 0; tabIndex < tabCount; tabIndex++) {
              const tab = tabButtons.nth(tabIndex);
              const keyName = await tab.getAttribute('data-k');
              await tab.click();
              await page.waitForTimeout(250);
              const selectedKey = await page.locator('.f-tabs > button[aria-selected="true"]').getAttribute('data-k');
              if (selectedKey !== keyName) {
                report.failures.push(`${viewport.name}/friends: failed to open ${keyName} tab`);
              }
              const tabDiagnostics = await page.evaluate(() => ({
                width: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
                viewport: window.innerWidth,
              }));
              if (tabDiagnostics.width - tabDiagnostics.viewport > 2) {
                report.failures.push(`${viewport.name}/friends-${keyName}: horizontal overflow ${tabDiagnostics.width - tabDiagnostics.viewport}px`);
              }
              const tabShot = path.join(path.join(OUTPUT_DIR, 'screenshots'), viewport.name, `friends-${keyName}.png`);
              await page.screenshot({ path: tabShot, fullPage: true, animations: 'disabled' });
              report.screenshots.push(tabShot);
            }

            // Exercise all three Me sub-tabs and verify they remain a single row at phone widths.
            const meButton = page.locator('.f-tabs > button[data-k="me"]');
            if (await meButton.count()) {
              await meButton.click();
              await page.waitForTimeout(200);
              if (viewport.width <= 430) {
                const meActionLayout = await page.evaluate(() => {
                  const main = document.querySelector('#me-body .profile-card .pc-main');
                  const actions = main?.querySelector('.pc-bug-actions');
                  const stats = main?.querySelector('.stat-tiles');
                  const nav = document.querySelector('.tab-bar');
                  if (!main || !actions || !stats || !nav) return null;
                  const actionRect = actions.getBoundingClientRect();
                  const navRect = nav.getBoundingClientRect();
                  return {
                    actionButtonCount: actions.querySelectorAll('button').length,
                    iconCount: actions.querySelectorAll('button .bug-ui-icon').length,
                    labels: [...actions.querySelectorAll('button')].map(button => button.getAttribute('aria-label') || ''),
                    actionBeforeStats: [...main.children].indexOf(actions) < [...main.children].indexOf(stats),
                    actionBottom: actionRect.bottom,
                    navTop: navRect.top,
                    actionWidth: actions.clientWidth,
                    actionScrollWidth: actions.scrollWidth
                  };
                });
                if (!meActionLayout || meActionLayout.actionButtonCount !== 3
                  || meActionLayout.iconCount !== 3 || !meActionLayout.actionBeforeStats
                  || meActionLayout.actionBottom > meActionLayout.navTop - 4
                  || meActionLayout.actionScrollWidth > meActionLayout.actionWidth + 1) {
                  report.failures.push(`${viewport.name}/friends-me: report and Screenshot Studio shortcuts are missing icons, overflow, sit below the profile stats, or are covered by the fixed navigation: `
                    + JSON.stringify(meActionLayout));
                }
              }
              const publicReportsButton = page.getByRole('button', { name: /Public reports/ }).first();
              if (!(await publicReportsButton.count())) {
                report.failures.push(viewport.name + '/friends-me: Public Reports shortcut is missing');
              } else {
                await publicReportsButton.click();
                const publicPanel = page.locator('#bug-public-ov .bug-public-card');
                await publicPanel.waitFor({ state: 'visible', timeout: 5000 });
                await page.waitForTimeout(300);
                const publicGeometry = await publicPanel.evaluate(card => {
                  const rect = node => {
                    const r = node.getBoundingClientRect();
                    return { left:r.left, right:r.right, top:r.top, bottom:r.bottom, width:r.width, height:r.height };
                  };
                  const actions = card.querySelector('.bug-community-header-actions');
                  const filters = card.querySelector('.bug-community-filter-bar');
                  const list = card.querySelector('.bug-public-list');
                  const items = [...card.querySelectorAll('.bug-public-item')];
                  const buttons = [...(actions?.querySelectorAll('button') || [])];
                  const actionRect = actions && rect(actions);
                  const filterTops = [...(filters?.querySelectorAll('button') || [])]
                    .map(button => Math.round(button.getBoundingClientRect().top));
                  const overflowingItems = items.filter(item => item.scrollWidth > item.clientWidth + 2).length;
                  const badDiscussionButtons = items.filter(item => {
                    const button = item.querySelector('.bug-public-discuss');
                    if (!button) return true;
                    const b = button.getBoundingClientRect();
                    const i = item.getBoundingClientRect();
                    return b.left < i.left - 1 || b.right > i.right + 1;
                  }).length;
                  const cardRect = rect(card);
                  return {
                    cardRect,
                    cardScrollWidth:card.scrollWidth,
                    cardClientWidth:card.clientWidth,
                    actionButtonsInside:!!(actionRect && buttons.every(button => {
                      const b=button.getBoundingClientRect();
                      return b.left >= actionRect.left-1 && b.right <= actionRect.right+1;
                    })),
                    filterRows:new Set(filterTops).size,
                    listExists:!!list,
                    overflowingItems,
                    badDiscussionButtons,
                    itemCount:items.length,
                    documentWidth:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth),
                    viewportWidth:window.innerWidth
                  };
                });
                if (!publicGeometry.listExists || publicGeometry.cardRect.left < -1
                  || publicGeometry.cardRect.right > viewport.width + 1
                  || publicGeometry.cardScrollWidth > publicGeometry.cardClientWidth + 2
                  || !publicGeometry.actionButtonsInside
                  || publicGeometry.filterRows > 1
                  || publicGeometry.overflowingItems
                  || publicGeometry.badDiscussionButtons
                  || publicGeometry.documentWidth > publicGeometry.viewportWidth + 2) {
                  report.failures.push(viewport.name + '/public-reports: controls or report cards overlap or overflow: '
                    + JSON.stringify(publicGeometry));
                }
                const filterButtons = page.locator('#bug-public-ov .bug-community-filter');
                if (await filterButtons.count() === 4) {
                  await page.locator('#bug-public-ov .bug-community-filter[data-filter="open"]').click();
                  const selectedFilter = await page.locator('#bug-public-ov .bug-community-filter[data-filter="open"]').getAttribute('aria-pressed');
                  if (selectedFilter !== 'true') {
                    report.failures.push(viewport.name + '/public-reports: status filters do not update their selected state');
                  }
                  await page.locator('#bug-public-ov .bug-community-filter[data-filter="all"]').click();
                } else {
                  report.failures.push(viewport.name + '/public-reports: expected four status filters');
                }
                await page.locator('#bug-public-ov .bug-community-select[aria-label="Sort public reports"]').selectOption('oldest');
                await page.locator('#bug-public-ov .bug-community-select[aria-label="Sort public reports"]').selectOption('newest');
                await page.locator('#bug-public-ov .bug-public-search').fill('no-such-public-report-search-term');
                await page.locator('#bug-public-ov .bug-community-clear-search').click();
                if (viewport.width <= 430 && publicGeometry.itemCount > 0) {
                  const firstPublicCard = page.locator('#bug-public-ov .bug-public-item').first();
                  await firstPublicCard.click();
                  const publicChat = page.locator('.bug-thread-ov[aria-label="Public report discussion"]');
                  await publicChat.waitFor({ state: 'visible', timeout: 5000 });
                  const chatLayout = await publicChat.evaluate(node => {
                    const card = node.querySelector('.bug-chat-card');
                    const stream = node.querySelector('.bug-chat-stream');
                    const composer = node.querySelector('.bug-chat-composer');
                    const rect = element => {
                      const r = element.getBoundingClientRect();
                      return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};
                    };
                    const sample = document.createElement('article');
                    sample.className = 'bug-chat-message is-own';
                    sample.style.visibility = 'hidden';
                    const sampleAvatar = document.createElement('span');
                    sampleAvatar.className = 'bug-chat-avatar';
                    sampleAvatar.textContent = 'MJ';
                    const sampleContent = document.createElement('div');
                    sampleContent.className = 'bug-chat-message-content';
                    const sampleMeta = document.createElement('div');
                    sampleMeta.className = 'bug-chat-message-meta';
                    const sampleAuthor = document.createElement('strong');
                    sampleAuthor.className = 'bug-chat-author';
                    sampleAuthor.textContent = 'Test author';
                    const sampleTime = document.createElement('time');
                    sampleTime.className = 'bug-chat-time';
                    sampleTime.textContent = 'Just now';
                    const sampleText = document.createElement('p');
                    sampleText.className = 'bug-chat-message-text';
                    sampleText.textContent = 'A preview of the full-width social discussion bubble.';
                    sampleMeta.append(sampleAuthor, sampleTime);
                    sampleContent.append(sampleMeta, sampleText);
                    sample.append(sampleAvatar, sampleContent);
                    if (stream) stream.append(sample);
                    const sampleRect = rect(sample);
                    const streamRect = stream ? rect(stream) : null;
                    const sampleActions = document.createElement('div');
                    sampleActions.className = 'bug-chat-message-actions';
                    const sampleReply = document.createElement('button');
                    sampleReply.className = 'bug-chat-reply-action';
                    sampleReply.type = 'button';
                    sampleReply.textContent = 'Reply';
                    const sampleDelete = document.createElement('button');
                    sampleDelete.className = 'bug-chat-delete-action';
                    sampleDelete.type = 'button';
                    sampleDelete.setAttribute('aria-label','Delete comment');
                    sampleActions.append(sampleReply,sampleDelete);
                    sampleContent.append(sampleActions);
                    const sampleStyle = getComputedStyle(sample);
                    const sampleTextStyle = getComputedStyle(sampleText);
                    const sampleAvatarStyle = getComputedStyle(sampleAvatar);
                    const sampleReplyStyle = getComputedStyle(sampleReply);
                    const sampleDeleteStyle = getComputedStyle(sampleDelete);
                    const sampleTextRect = rect(sampleText);
                    const sampleReplyRect = rect(sampleReply);
                    const sampleDeleteRect = rect(sampleDelete);
                    const commentFeedWidth = !!(stream && stream.clientWidth > 0
                      && sampleRect.width / stream.clientWidth >= .88
                      && sampleTextRect.width >= 100);
                    const commentTextIsPlain = sampleTextStyle.backgroundImage === 'none'
                      && (sampleTextStyle.backgroundColor === 'transparent'
                        || sampleTextStyle.backgroundColor === 'rgba(0, 0, 0, 0)')
                      && parseFloat(sampleTextStyle.borderTopWidth) === 0
                      && parseFloat(sampleTextStyle.borderTopLeftRadius) < 1;
                    const commentItemIsFlat = (sampleStyle.backgroundColor === 'transparent'
                      || sampleStyle.backgroundColor === 'rgba(0, 0, 0, 0)')
                      && parseFloat(sampleStyle.borderTopWidth) === 0
                      && sampleStyle.boxShadow === 'none';
                    const commentAvatarVisible = sampleAvatarStyle.display !== 'none'
                      && sampleRect.height >= 55;
                    const replyUsesReadableText = sampleReply.textContent.trim() === 'Reply'
                      && !sampleReply.querySelector('svg')
                      && (sampleReplyStyle.backgroundColor === 'transparent'
                        || sampleReplyStyle.backgroundColor === 'rgba(0, 0, 0, 0)')
                      && parseFloat(sampleReplyStyle.borderTopWidth) === 0
                      && sampleReplyRect.width >= 44
                      && sampleReplyRect.height >= 40;
                    const deleteRemainsQuiet = (sampleDeleteStyle.backgroundColor === 'transparent'
                      || sampleDeleteStyle.backgroundColor === 'rgba(0, 0, 0, 0)')
                      && parseFloat(sampleDeleteStyle.borderTopWidth) === 0
                      && sampleDeleteRect.width >= 40
                      && sampleDeleteRect.height >= 40;
                    const composerInput = node.querySelector('.bug-chat-input');
                    const composerSend = node.querySelector('.bug-chat-send');
                    const composerInputStyle = composerInput ? getComputedStyle(composerInput) : null;
                    const composerSendStyle = composerSend ? getComputedStyle(composerSend) : null;
                    const composerFeelsSoft = !!(composerInputStyle && composerSendStyle
                      && parseFloat(composerInputStyle.borderTopLeftRadius) >= 18
                      && parseFloat(composerInputStyle.borderTopWidth) === 0
                      && parseFloat(composerSendStyle.borderTopLeftRadius) >= 20
                      && parseFloat(composerSendStyle.borderTopWidth) === 0);
sample.remove();
                    return {
                      card:card ? rect(card) : null,
                      stream:stream ? rect(stream) : null,
                      composer:composer ? rect(composer) : null,
                      composerVisible:!!(composer && composer.getBoundingClientRect().height > 0),
                      commentFeedWidth,
                      commentTextIsPlain,
                      commentItemIsFlat,
                      commentAvatarVisible,
                      replyUsesReadableText,
                      deleteRemainsQuiet,
                      composerFeelsSoft,
                      horizontalOverflow:!!(card && card.scrollWidth > card.clientWidth + 2),
                      nestedReplyGroups:node.querySelectorAll('.bug-chat-replies').length,
                      replyToggles:node.querySelectorAll('.bug-chat-view-replies').length,
                      authorProfileLinks:node.querySelectorAll('.bug-chat-author-link').length,
                      sendIcon:!!node.querySelector('.bug-chat-send svg[data-bug-ui-icon="send"]'),
                      replyUsesText:[...node.querySelectorAll('.bug-chat-reply-action')].every(button=>button.textContent.trim()==='Reply'&&!button.querySelector('svg')),
                      deleteIcons:[...node.querySelectorAll('.bug-chat-delete-action')].every(button=>!!button.querySelector('svg[data-bug-ui-icon="trash"]')&&!button.textContent.trim()),
                      actionTouchTargets:[...node.querySelectorAll('.bug-chat-reply-action,.bug-chat-delete-action')].every(button=>{const r=button.getBoundingClientRect();return r.width>=40&&r.height>=40}),
                      publicFeedOverlayStillMounted:!!document.querySelector('.bug-public-ov')
                    };
                  });
                  if (!chatLayout.card || !chatLayout.stream || !chatLayout.composerVisible
                    || chatLayout.horizontalOverflow || chatLayout.publicFeedOverlayStillMounted
                    || chatLayout.card.left < -1 || chatLayout.card.right > window.innerWidth + 1
                    || chatLayout.composer.bottom > window.innerHeight + 2) {
                    report.failures.push(viewport.name + '/public-reports: discussion layout, composer or single-overlay handoff is broken: '
                      + JSON.stringify(chatLayout));
                  }
                  if (!chatLayout.sendIcon || !chatLayout.replyUsesText || !chatLayout.deleteIcons || !chatLayout.actionTouchTargets) {
                    report.failures.push(viewport.name + '/public-reports: send/delete controls or the readable Reply text action are missing or too small: '
                      + JSON.stringify(chatLayout));
                  }
                  if (!chatLayout.commentFeedWidth || !chatLayout.commentTextIsPlain || !chatLayout.commentItemIsFlat
                    || !chatLayout.commentAvatarVisible || !chatLayout.replyUsesReadableText
                    || !chatLayout.deleteRemainsQuiet || !chatLayout.composerFeelsSoft) {
                    report.failures.push(viewport.name + '/public-reports: flat social comments, visible Reply text, quiet actions or composer styling are broken: '
                      + JSON.stringify(chatLayout));
                  }
                  const firstReplyToggle = publicChat.locator('.bug-chat-view-replies').first();
                  if (await firstReplyToggle.count()) {
                    await firstReplyToggle.click();
                    const expanded = await publicChat.locator('.bug-chat-view-replies').first().getAttribute('aria-expanded');
                    if (expanded !== 'true') {
                      report.failures.push(viewport.name + '/public-reports: View replies did not expand the comment thread');
                    }
                    await publicChat.locator('.bug-chat-view-replies').first().click();
                  }
                  const backToFeed = publicChat.getByRole('button', { name: 'Back to public reports', exact: true });
                  if (!(await backToFeed.count())) {
                    report.failures.push(viewport.name + '/public-reports: discussion does not provide a back-to-feed control');
                  } else {
                    await backToFeed.click();
                    await publicPanel.waitFor({ state: 'visible', timeout: 5000 });
                    const restoredSearch = await page.locator('#bug-public-ov .bug-public-search').inputValue();
                    if (restoredSearch !== '') {
                      report.failures.push(viewport.name + '/public-reports: search state was not restored after discussion');
                    }
                  }
                  const firstDiscussionButton = page.locator('#bug-public-ov .bug-public-discuss').first();
                  if (await firstDiscussionButton.count()) {
                    await firstDiscussionButton.click();
                    await publicChat.waitFor({ state: 'visible', timeout: 5000 });
                    await publicChat.getByRole('button', { name: 'Back to public reports', exact: true }).click();
                    await publicPanel.waitFor({ state: 'visible', timeout: 5000 });
                  }
                }
                await page.locator('#bug-public-ov .bug-community-close').click();
                await publicPanel.waitFor({ state: 'detached', timeout: 5000 });
              }

                            const studioEntryButton = page.getByRole('button', { name: /Screenshot Studio/ }).first();
              if (!(await studioEntryButton.count())) {
                report.failures.push(`${viewport.name}/friends-me: separate Screenshot Studio entry is missing`);
              } else {
                await studioEntryButton.click();
                const studioLauncher = page.locator('[aria-label="Open Screenshot Studio"]');
                await studioLauncher.waitFor({ state: 'visible', timeout: 5000 });
                const comingSoonCapture = studioLauncher.getByRole('button', { name: 'Capture this app screen · Coming soon', exact: true });
                const manualUpload = studioLauncher.getByRole('button', { name: 'Upload an image', exact: true });
                if (!(await comingSoonCapture.count()) || !(await comingSoonCapture.isDisabled())
                    || !(await manualUpload.count()) || !(await manualUpload.isEnabled())) {
                  report.failures.push(`${viewport.name}/friends-me: live capture should be disabled as Coming soon while manual image upload remains enabled`);
                }
                const launcherGeometry = await studioLauncher.evaluate(root => {
                  const card = root.querySelector('.bug-studio-entry-card');
                  const header = card?.querySelector('.bug-project-library-head');
                  const notice = card?.querySelector('.bug-project-library-notice');
                  const actions = card?.querySelector('.bug-studio-entry-actions');
                  const capture = actions?.querySelector('button.btn-primary');
                  const upload = actions?.querySelector('button.btn-ghost');
                  const rect = node => {
                    const r = node.getBoundingClientRect();
                    return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};
                  };
                  const intersects = (one,two) => one.left < two.right-1.5 && one.right > two.left+1.5
                    && one.top < two.bottom-1.5 && one.bottom > two.top+1.5;
                  const cardChildren = [header,notice,actions].filter(Boolean).map(rect);
                  const actionRects = [capture,upload].filter(Boolean).map(rect);
                  let cardOverlaps = 0, actionOverlaps = 0;
                  for(let i=0;i<cardChildren.length;i++) for(let j=i+1;j<cardChildren.length;j++) if(intersects(cardChildren[i],cardChildren[j])) cardOverlaps++;
                  for(let i=0;i<actionRects.length;i++) for(let j=i+1;j<actionRects.length;j++) if(intersects(actionRects[i],actionRects[j])) actionOverlaps++;
                  const c=card&&rect(card), a=actions&&rect(actions);
                  return {
                    card:c,cardScrollWidth:card?.scrollWidth||0,cardClientWidth:card?.clientWidth||0,
                    cardOverlaps,actionOverlaps,
                    buttonsInside:!!(a&&actionRects.every(item=>item.left>=a.left-1&&item.right<=a.right+1)),
                    cardInsideViewport:!!(c&&c.left>=-1&&c.right<=window.innerWidth+1)
                  };
                });
                if (!launcherGeometry.card || !launcherGeometry.cardInsideViewport
                  || launcherGeometry.cardScrollWidth > launcherGeometry.cardClientWidth + 2
                  || launcherGeometry.cardOverlaps || launcherGeometry.actionOverlaps
                  || !launcherGeometry.buttonsInside) {
                  report.failures.push(`${viewport.name}/friends-me: Screenshot Studio pre-editor card or actions overlap/overflow: `
                    + JSON.stringify(launcherGeometry));
                }
                await studioLauncher.getByRole('button', { name: 'Close' }).click();
              }
              const profileTabs = page.locator('#cz-panel > .cz-tabs > button');
              const profileCount = await profileTabs.count();
              const profileLayout = await page.evaluate(() => {
                const buttons = [...document.querySelectorAll('#cz-panel > .cz-tabs > button')];
                const rects = buttons.map(b => b.getBoundingClientRect());
                const clipped = buttons.filter((b, i) => {
                  const range = document.createRange();
                  range.selectNodeContents(b);
                  const textRect = range.getBoundingClientRect();
                  const buttonRect = rects[i];
                  return textRect.width > 0 &&
                    (textRect.left < buttonRect.left - 1 || textRect.right > buttonRect.right + 1);
                }).map(b => b.textContent.trim());
                return {
                  count: buttons.length,
                  rows: new Set(rects.map(r => Math.round(r.top))).size,
                  widths: rects.map(r => Math.round(r.width)),
                  labels: buttons.map(b => b.textContent.trim()),
                  clipped,
                };
              });
              if (profileCount !== 3) {
                report.failures.push(`${viewport.name}/friends-me: expected 3 profile tabs, found ${profileCount}`);
              }
              if (profileLayout.rows > 1) {
                report.failures.push(`${viewport.name}/friends-me: Avatar, Theme and About me wrap onto ${profileLayout.rows} rows`);
              }
              if (profileLayout.clipped.length) {
                report.failures.push(`${viewport.name}/friends-me: profile tab labels are clipped: ${profileLayout.clipped.join(', ')}`);
              }
              const profilePanels = {
                avatar: '.cz-avatar-panel',
                theme: '.cz-theme-panel',
                about: '.cz-about-panel',
              };
              for (let profileIndex = 0; profileIndex < Math.min(profileCount, 3); profileIndex++) {
                const tab = profileTabs.nth(profileIndex);
                const tabId = (await tab.getAttribute('id') || '').replace('cz-tab-', '');
                await tab.click();
                await page.waitForTimeout(55);
                if (await tab.getAttribute('aria-selected') !== 'true') {
                  report.failures.push(`${viewport.name}/friends-me: failed to select ${tabId}`);
                }
                if (!profilePanels[tabId] || !(await page.locator(`#cz-panel ${profilePanels[tabId]}`).count())) {
                  report.failures.push(`${viewport.name}/friends-me: ${tabId} panel content did not appear`);
                }
                const activeProfileTabMotion = await tab.evaluate(node => getComputedStyle(node).animationName);
                const activeProfilePanelMotion = await page.locator('#cz-panel > .cz-panel > .cz-section').evaluate(node => getComputedStyle(node).animationName);
                if (activeProfileTabMotion !== 'motion-profile-choice-pop') {
                  report.failures.push(`${viewport.name}/friends-me: ${tabId} selected tab did not animate`);
                }
                if (activeProfilePanelMotion !== 'motion-profile-panel-enter') {
                  report.failures.push(`${viewport.name}/friends-me: ${tabId} panel did not animate`);
                }
                if (tabId === 'avatar' && !(await page.locator('#cz-panel .emoji-grid .emoji-pick').count())) {
                  report.failures.push(`${viewport.name}/friends-me: avatar choices did not render`);
                }
                if (tabId === 'avatar') {
                  const selectedAvatar = page.locator('#cz-panel .emoji-pick.is-on');
                  if (await selectedAvatar.count()) {
                    const avatarMotion = await selectedAvatar.evaluate(node => getComputedStyle(node).animationName);
                    if (avatarMotion !== 'motion-profile-choice-pop') {
                      report.failures.push(`${viewport.name}/friends-me: selected avatar did not animate`);
                    }
                  }
                }
                if (tabId === 'theme' && await page.locator('#cz-panel .mode-seg button[data-mode]').count() !== 3) {
                  report.failures.push(`${viewport.name}/friends-me: Light/Dark/Auto controls did not render`);
                }
                if (tabId === 'theme') {
                  const selectedTheme = page.locator('#cz-panel .theme-tile[aria-pressed="true"]');
                  const themeMotion = await selectedTheme.evaluate(node => getComputedStyle(node).animationName);
                  const checkMotion = await selectedTheme.locator('.tt-check').evaluate(node => getComputedStyle(node).animationName);
                  if (themeMotion !== 'motion-profile-choice-pop' || checkMotion !== 'motion-profile-check-reveal') {
                    report.failures.push(`${viewport.name}/friends-me: selected colour theme did not animate`);
                  }
                }
                if (tabId === 'about') {
                  if (!(await page.locator('#display-name').count()) || !(await page.locator('#bio-input').count())) {
                    report.failures.push(`${viewport.name}/friends-me: name or status-line editor is missing`);
                  }
                }
                const profileShot = path.join(path.join(OUTPUT_DIR, 'screenshots'), viewport.name, `friends-me-${tabId}.png`);
                await page.screenshot({ path: profileShot, fullPage: true, animations: 'disabled' });
                report.screenshots.push(profileShot);
              }

              // Exercise both appearance modes without writing to any player document.
              const originalMode = await page.evaluate(() => document.documentElement.dataset.theme || 'light');
              const darkMode = page.locator('#cz-panel .mode-seg button[data-mode="dark"]');
              const lightMode = page.locator('#cz-panel .mode-seg button[data-mode="light"]');
              await page.locator('#cz-tab-theme').click();
              if (await darkMode.count() && await lightMode.count()) {
                await darkMode.click();
                await page.waitForTimeout(180);
                if (await page.evaluate(() => document.documentElement.dataset.theme) !== 'dark') {
                  report.failures.push(`${viewport.name}/friends-me: Dark mode control did not apply`);
                }
                if (['phone-390', 'desktop-1366'].includes(viewport.name)) {
                  const darkShot = path.join(path.join(OUTPUT_DIR, 'screenshots'), viewport.name, 'friends-me-theme-dark.png');
                  await page.screenshot({ path: darkShot, fullPage: true, animations: 'disabled' });
                  report.screenshots.push(darkShot);
                }
                await lightMode.click();
                await page.waitForTimeout(180);
                if (await page.evaluate(() => document.documentElement.dataset.theme) === 'dark') {
                  report.failures.push(`${viewport.name}/friends-me: Light mode control did not apply`);
                }
                if (['phone-390', 'desktop-1366'].includes(viewport.name)) {
                  const lightShot = path.join(path.join(OUTPUT_DIR, 'screenshots'), viewport.name, 'friends-me-theme-light.png');
                  await page.screenshot({ path: lightShot, fullPage: true, animations: 'disabled' });
                  report.screenshots.push(lightShot);
                }
                if (originalMode === 'dark') await darkMode.click();
                else await lightMode.click();
              }
            }

            // The audit browser has no staff login by default. When a staff session is available,
            // exercise each Owner/Admin section and save a real browser screenshot of it.
            const staffTab = page.locator('.f-tabs > button[data-k="admin"]');
            if (await staffTab.count()) {
              await staffTab.click();
              await page.waitForTimeout(250);
              const staffButtons = page.locator('.adm-subs > button');
              const staffCount = await staffButtons.count();
              for (let staffIndex = 0; staffIndex < staffCount; staffIndex++) {
                const staffButton = staffButtons.nth(staffIndex);
                const staffKey = await staffButton.getAttribute('data-k');
                await staffButton.click();
                await page.waitForTimeout(180);
                if (await staffButton.getAttribute('aria-selected') !== 'true') {
                  report.failures.push(`${viewport.name}/staff: failed to select ${staffKey}`);
                }
                const staffShot = path.join(path.join(OUTPUT_DIR, 'screenshots'), viewport.name, `staff-${staffKey}.png`);
                await page.screenshot({ path: staffShot, fullPage: true, animations: 'disabled' });
                report.screenshots.push(staffShot);
              }
              report.staffPanelChecks.push({ viewport: viewport.name, available: true, tabCount: staffCount });
            } else {
              report.staffPanelChecks.push({ viewport: viewport.name, available: false, note: 'No staff session is present in the audit browser context.' });
            }
          }
        // The report form launcher is on the standalone Me page (#/me), not the
        // separate Friends > Me customisation sub-tab.
        if (route.screen === 'me' && viewport.width <= 430) {

              const reportLauncher = page.locator('#screen-me .profile-card .pc-main .pc-bug button:visible').filter({ hasText: /Report a bug/i }).first();
              if (!(await reportLauncher.count()) || !(await reportLauncher.isVisible())) {
                report.failures.push(`${viewport.name}/bug-form: Report a bug launcher is missing from Me.`);
              } else {
                await reportLauncher.evaluate(node => node.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
                const reportLauncherText = (await reportLauncher.textContent() || '').trim();
                if (!/Report a bug/.test(reportLauncherText)) {
                  report.failures.push(`${viewport.name}/bug-form: visible profile action is not the Report a bug button: ${reportLauncherText}`);
                }
                await reportLauncher.click({ timeout: 5000 });
                const reportDialog = page.locator('#bug-ov');
                await reportDialog.waitFor({ state: 'visible', timeout: 8000 });
                const previewBannerVisible = await page.locator('#bece-test-preview-banner').evaluate(node =>
                  getComputedStyle(node).display !== 'none' && node.getBoundingClientRect().height > 0);
                if (previewBannerVisible) {
                  report.failures.push(`${viewport.name}/bug-form: test preview notice overlaps the reporting form header`);
                }
                const problem = reportDialog.locator('.bug-form-section-primary');
                const category = reportDialog.locator('select[aria-label="What kind of problem"]');
                const title = reportDialog.getByLabel('Report title');
                const priority = reportDialog.getByLabel('Report priority');
                const description = reportDialog.getByLabel('Describe the problem');
                const screenshotsSection = reportDialog.locator('.bug-form-section-screenshots');
                const visibilitySection = reportDialog.locator('.bug-form-section-privacy');
                const closeButton = reportDialog.getByRole('button', { name: 'Close', exact: true });
                const sendButton = reportDialog.getByRole('button', { name: 'Send report', exact: true });
                for (const [field, iconName] of [[closeButton, 'close'], [sendButton, 'send']]) {
                  if (await field.locator('svg.bug-ui-icon[data-bug-ui-icon="' + iconName + '"]').count() !== 1) {
                    report.failures.push(`${viewport.name}/bug-form: ${iconName} action icon is missing.`);
                  }
                }
                for (const [fieldName, field] of [
                  ['category', category], ['title', title], ['priority', priority], ['description', description]
                ]) {
                  if (!(await field.isVisible())) {
                    report.failures.push(`${viewport.name}/bug-form: required ${fieldName} field is not visible on open.`);
                  }
                }
                if (!(await problem.isVisible())) {
                  report.failures.push(`${viewport.name}/bug-form: Describe the problem section is not visible.`);
                }
                const screenshotInitiallyOpen = await screenshotsSection.evaluate(node => node.open);
                const visibilityInitiallyOpen = await visibilitySection.evaluate(node => node.open);
                if (screenshotInitiallyOpen || visibilityInitiallyOpen) {
                  report.failures.push(`${viewport.name}/bug-form: optional Screenshot/Visibility sections should start collapsed on phones.`);
                }
                if (!(await closeButton.isVisible()) || !(await sendButton.isVisible())) {
                  report.failures.push(`${viewport.name}/bug-form: Close and Send report actions are not visible.`);
                }
                const formGeometry = await reportDialog.evaluate(dialog => {
                  const card = dialog.querySelector('.bug-card')?.getBoundingClientRect();
                  const scroll = dialog.querySelector('.bug-form-scroll')?.getBoundingClientRect();
                  const actions = dialog.querySelector('.bug-form-actions')?.getBoundingClientRect();
                  return card && scroll && actions ? {
                    card: { top: card.top, bottom: card.bottom },
                    scroll: { top: scroll.top, bottom: scroll.bottom },
                    actions: { top: actions.top, bottom: actions.bottom },
                    viewportHeight: window.innerHeight,
                    scrollHeight: dialog.scrollHeight,
                    clientHeight: dialog.clientHeight
                  } : null;
                });
                if (!formGeometry || formGeometry.scroll.bottom > formGeometry.actions.top + 1
                  || formGeometry.actions.bottom > formGeometry.card.bottom + 1) {
                  report.failures.push(`${viewport.name}/bug-form: scrollable fields and footer overlap or escape the form card: `
                    + JSON.stringify(formGeometry));
                }
                const formInternalGeometry = await reportDialog.evaluate(dialog => {
                  const header = dialog.querySelector('.bug-form-head');
                  const intro = header?.querySelector('.bug-form-intro');
                  const headerActions = header?.querySelector('.bug-form-head-actions');
                  const footer = dialog.querySelector('.bug-form-actions');
                  const buttons = footer ? [...footer.querySelectorAll(':scope > .btn')] : [];
                  const rect = node => {
                    const r = node.getBoundingClientRect();
                    return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};
                  };
                  const intersects = (one,two) => one.left < two.right-1.5 && one.right > two.left+1.5
                    && one.top < two.bottom-1.5 && one.bottom > two.top+1.5;
                  const headerOverlap = !!(intro&&headerActions&&intersects(rect(intro),rect(headerActions)));
                  const buttonRects = buttons.map(rect);
                  let footerButtonOverlaps = 0;
                  for(let i=0;i<buttonRects.length;i++) for(let j=i+1;j<buttonRects.length;j++) if(intersects(buttonRects[i],buttonRects[j])) footerButtonOverlaps++;
                  const card=dialog.querySelector('.bug-card');
                  const bounds=card&&rect(card);
                  return {
                    headerOverlap,footerButtonOverlaps,
                    buttonsInside:!!(bounds&&buttonRects.every(item=>item.left>=bounds.left-1&&item.right<=bounds.right+1)),
                    footerScrollWidth:footer?.scrollWidth||0,
                    footerClientWidth:footer?.clientWidth||0,
                    headerHeight:header?.getBoundingClientRect().height||0,
                    introHeight:intro?.getBoundingClientRect().height||0
                  };
                });
                if (formInternalGeometry.headerOverlap || formInternalGeometry.footerButtonOverlaps
                  || !formInternalGeometry.buttonsInside
                  || formInternalGeometry.footerScrollWidth > formInternalGeometry.footerClientWidth + 2) {
                  report.failures.push(`${viewport.name}/bug-form: header text or footer actions overlap/overflow: `
                    + JSON.stringify(formInternalGeometry));
                }
                if (['phone-320', 'phone-390'].includes(viewport.name)) {
                  const formShot = path.join(path.join(OUTPUT_DIR, 'screenshots'), viewport.name, 'bug-report-form-default.png');
                  fs.mkdirSync(path.dirname(formShot), { recursive: true });
                  await page.screenshot({ path: formShot, fullPage: false, animations: 'disabled' });
                  report.screenshots.push(formShot);
                }
                await screenshotsSection.locator('summary').click({ timeout: 5000 });
                for (const [label, iconName, disabled] of [
                  ['Upload screenshot', 'upload', false],
                  ['Take photo', 'camera', false],
                  ['Show on App · Coming soon', 'capture', true]
                ]) {
                  const action = reportDialog.getByRole('button', { name: label, exact: true });
                  if (!(await action.isVisible())
                    || await action.locator('svg.bug-ui-icon[data-bug-ui-icon="' + iconName + '"]').count() !== 1
                    || (await action.isDisabled()) !== disabled) {
                    report.failures.push(`${viewport.name}/bug-form: ${label} availability or ${iconName} icon is incorrect.`);
                  }
                }
                const sendWithoutImage = reportDialog.getByRole('button', { name: 'Send report', exact: true });
                if (!(await sendWithoutImage.isEnabled())) {
                  report.failures.push(`${viewport.name}/bug-form: Send report must remain enabled when no screenshot is attached.`);
                }
                if (['phone-320', 'phone-390'].includes(viewport.name)) {
                  const screenshotShot = path.join(path.join(OUTPUT_DIR, 'screenshots'), viewport.name, 'bug-report-form-screenshots.png');
                  await page.screenshot({ path: screenshotShot, fullPage: false, animations: 'disabled' });
                  report.screenshots.push(screenshotShot);
                }
                const screenshotSectionGeometry = await reportDialog.evaluate(dialog => {
                  const pane = dialog.querySelector('.bug-form-scroll');
                  const section = dialog.querySelector('.bug-form-section-screenshots');
                  const body = section?.querySelector('.bug-form-section-body');
                  const overflowItems = body ? [...body.querySelectorAll('*')].filter(node => {
                    const rect = node.getBoundingClientRect();
                    return rect.width > 0 && (rect.left < 0 || rect.right > window.innerWidth + 1);
                  }).slice(0, 8).map(node => ({
                    tag: node.tagName, className: String(node.className || ''),
                    left: Math.round(node.getBoundingClientRect().left),
                    right: Math.round(node.getBoundingClientRect().right)
                  })) : [];
                  return {
                    pane: pane && { width: pane.clientWidth, scrollWidth: pane.scrollWidth, scrollHeight: pane.scrollHeight, clientHeight: pane.clientHeight },
                    section: section && { width: section.getBoundingClientRect().width, right: section.getBoundingClientRect().right },
                    body: body && { width: body.getBoundingClientRect().width, scrollWidth: body.scrollWidth },
                    overflowItems
                  };
                });
                if (!screenshotSectionGeometry.pane || !screenshotSectionGeometry.body
                  || screenshotSectionGeometry.pane.scrollWidth > screenshotSectionGeometry.pane.width + 2
                  || screenshotSectionGeometry.body.scrollWidth > screenshotSectionGeometry.body.width + 2
                  || screenshotSectionGeometry.overflowItems.length) {
                  report.failures.push(`${viewport.name}/bug-form: expanded screenshot options overflow horizontally: `
                    + JSON.stringify(screenshotSectionGeometry));
                }
                await visibilitySection.locator('summary').click({ timeout: 5000 });
                if (!(await reportDialog.getByLabel('Report visibility').isVisible())) {
                  report.failures.push(`${viewport.name}/bug-form: visibility controls did not expand.`);
                }
                const expandedFormGeometry = await reportDialog.evaluate(dialog => {
                  const pane = dialog.querySelector('.bug-form-scroll');
                  const primary = dialog.querySelector('.bug-form-section-primary');
                  const primaryBody = primary?.querySelector('.bug-form-section-body');
                  const primaryRect = primary?.getBoundingClientRect();
                  const primaryBodyRect = primaryBody?.getBoundingClientRect();
                  const horizontalOverflow = [...dialog.querySelectorAll('.bug-form-scroll, .bug-form-section, .bug-form-section-body, .bug-tag-options, .bug-shot-preview')]
                    .filter(node => node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 2)
                    .map(node => ({ className:String(node.className || ''), width:node.clientWidth, scrollWidth:node.scrollWidth }));
                  return {
                    pageWidth:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth),
                    viewportWidth:window.innerWidth,
                    paneWidth:pane?.clientWidth || 0,
                    paneScrollHeight:pane?.scrollHeight || 0,
                    paneClientHeight:pane?.clientHeight || 0,
                    sectionHeight:primary?.getBoundingClientRect().height || 0,
                    sectionScrollHeight:primary?.scrollHeight || 0,
                    sectionClientHeight:primary?.clientHeight || 0,
                    bodyHeight:primaryBody?.getBoundingClientRect().height || 0,
                    bodyBottom:primaryBodyRect?.bottom || 0,
                    sectionBottom:primaryRect?.bottom || 0,
                    primaryContentClipped:!!(primary && primaryBody && primaryBodyRect.bottom > primaryRect.bottom + 2),
                    primarySectionShrink:getComputedStyle(primary || document.body).flexShrink,
                    horizontalOverflow
                  };
                });
                if (expandedFormGeometry.pageWidth > expandedFormGeometry.viewportWidth + 2
                  || expandedFormGeometry.horizontalOverflow.length
                  || expandedFormGeometry.primaryContentClipped
                  || expandedFormGeometry.sectionHeight < expandedFormGeometry.bodyHeight + 50
                  || expandedFormGeometry.primarySectionShrink !== '0') {
                  report.failures.push(`${viewport.name}/bug-form: expanded options clip or shrink the required problem fields: `
                    + JSON.stringify(expandedFormGeometry));
                }
                if (['phone-320', 'phone-390'].includes(viewport.name)) {
                  const expandedShot = path.join(path.join(OUTPUT_DIR, 'screenshots'), viewport.name, 'bug-report-form-all-sections-open.png');
                  await page.screenshot({ path: expandedShot, fullPage: false, animations: 'disabled' });
                  report.screenshots.push(expandedShot);
                }
                if (['phone-320', 'phone-390'].includes(viewport.name)) {
                  const visibilityShot = path.join(path.join(OUTPUT_DIR, 'screenshots'), viewport.name, 'bug-report-form-visibility.png');
                  await page.screenshot({ path: visibilityShot, fullPage: false, animations: 'disabled' });
                  report.screenshots.push(visibilityShot);
                }
                await closeButton.click({ timeout: 5000 });
                await reportDialog.waitFor({ state: 'hidden', timeout: 5000 });
              }
            }


        } catch (error) {
          report.failures.push(`${viewport.name}/${route.name}: ${String(error)}`);
          const fallback = path.join(path.join(OUTPUT_DIR, 'screenshots'), viewport.name, `${route.name}-error.png`);
          try {
            fs.mkdirSync(path.dirname(fallback), { recursive: true });
            await page.screenshot({ path: fallback, fullPage: true, animations: 'disabled' });
            report.screenshots.push(fallback);
          } catch {}
        }
      }
      // Verify the retained Notes page history survives refresh without using tab semantics
      // or touching learner progress and lesson records.
      try {
        await page.goto(BASE + '/#/notes', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForFunction(() => document.body?.dataset?.screen === 'notes' &&
          !!document.querySelector('#notes-content .notes-workspace'), null, { timeout: 20000 });
        const readWorkspaceState = async () => page.evaluate(() => {
          const host = document.querySelector('#notes-content');
          const panel = host?.querySelector('.notes-workspace-panel');
          const state = window.BECE?.NotesWorkspace?.getState?.(host);
          return {
            activePageId: state?.activePageId || panel?.getAttribute('data-page-id') || '',
            pageId: panel?.getAttribute('data-page-id') || '',
            pages: Array.isArray(state?.pages) ? state.pages.map(page => ({
              id: page.id,
              label: page.label,
              kind: page.kind,
              parentId: page.parentId
            })) : [],
            hasTabSemantics: !!host?.querySelector('[role="tab"],[role="tablist"],[role="tabpanel"]')
          };
        });
        const beforeReload = await readWorkspaceState();
        const pageIds = new Set(beforeReload.pages.map(page => page.id));
        const parentLinksValid = beforeReload.pages.length > 0 &&
          beforeReload.pages[0].id === 'notes-class-picker' &&
          beforeReload.pages[0].parentId === null &&
          beforeReload.pages.slice(1).every(page => !!page.parentId && pageIds.has(page.parentId));
        if (!beforeReload.pages.length ||
            beforeReload.pages[0].id !== 'notes-class-picker' ||
            beforeReload.pages.length < 9 ||
            beforeReload.activePageId !== beforeReload.pageId ||
            !beforeReload.pages.some(page => page.id === beforeReload.activePageId) ||
            !parentLinksValid ||
            beforeReload.hasTabSemantics) {
          report.failures.push(viewport.name + '/notes-history: retained page history is missing its Classes root, parent links, active page, or valid page-navigation semantics (' + JSON.stringify(beforeReload) + ')');
        }
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForFunction(() => document.body?.dataset?.screen === 'notes' &&
          !!document.querySelector('#notes-content .notes-workspace'), null, { timeout: 20000 });
        const afterReload = await readWorkspaceState();
        if (JSON.stringify(beforeReload) !== JSON.stringify(afterReload)) {
          report.failures.push(viewport.name + '/notes-history: opened curriculum pages or the active page changed after refresh (' +
            JSON.stringify({ before: beforeReload, after: afterReload }) + ')');
        }
        const themeCheck = await page.evaluate(() => {
          const original = window.BeceTheme?.pref || 'auto';
          window.BeceTheme?.set('light');
          const lightInk = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();
          window.BeceTheme?.set('dark');
          const darkInk = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();
          window.BeceTheme?.set('auto');
          const autoPref = window.BeceTheme?.pref;
          window.BeceTheme?.set(original);
          return { lightInk, darkInk, autoPref };
        });
        if (!themeCheck.lightInk || !themeCheck.darkInk || themeCheck.lightInk === themeCheck.darkInk ||
            themeCheck.autoPref !== 'auto') {
          report.failures.push(viewport.name + '/notes-history: Notes theme variables did not respond to light, dark and auto modes');
        }
        report.checks.push({
          viewport: viewport.name,
          notesTheme: themeCheck,
          workspacePagesPersist: true,
          retainedPageCount: afterReload.pages.length
        });
      } catch (error) {
        report.failures.push(viewport.name + '/notes-history: ' + String(error));
      }

      // Live on-screen capture is paused. Continue testing manual image upload,
      // the annotation editor, privacy masks, project saving and screenshot viewing.
      let bugCaptureStage = 'verify live capture is disabled';
      let liveCaptureDisabledPassed = false;
      let bubblePersisted = false;
      try {
        const disabledCapture = await page.evaluate(() => ({
          result: window.BeceBugCapture && window.BeceBugCapture.start(),
          bubble: !!document.querySelector('.bug-capture-bubble'),
          panel: !!document.querySelector('.bug-capture-panel')
        }));
        if (!disabledCapture || disabledCapture.result !== false
          || disabledCapture.bubble || disabledCapture.panel) {
          throw new Error('Live screen capture must return false and must not create capture controls: '
            + JSON.stringify(disabledCapture));
        }
        liveCaptureDisabledPassed = true;
        bugCaptureStage = 'prepare manual image upload';
        await page.evaluate(async () => {
          window.__beceBugCaptureTest = { done: false, canceled: false, error: '' };
          if (!window.BeceBugCapture || typeof window.BeceBugCapture.editFile !== 'function') {
            throw new Error('Manual Screenshot Studio image upload is unavailable.');
          }
          const canvas = document.createElement('canvas');
          canvas.width = 640;
          canvas.height = 400;
          const context = canvas.getContext('2d');
          if (!context) throw new Error('Could not create the manual-upload audit image.');
          context.fillStyle = '#f5f7fb';
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.fillStyle = '#4b7bec';
          context.fillRect(24, 24, 150, 70);
          const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
          if (!blob) throw new Error('Could not encode the manual-upload audit image.');
          const file = new File([blob], 'bece-manual-upload-audit.png', { type: 'image/png' });
          window.BeceBugCapture.editFile(file, payload => {
            window.__beceBugCaptureTest.done = true;
            window.__beceBugCaptureTest.payload = {
              original: !!payload.originalData && payload.originalData.startsWith('data:image/jpeg;base64,'),
              annotated: !!payload.annotatedData && payload.annotatedData.startsWith('data:image/jpeg;base64,'),
              annotatedData: payload.annotatedData,
              width: payload.width,
              height: payload.height,
              screen: payload.screen,
              route: payload.route,
              redactedOriginal: payload.redactedOriginal === true,
              originalData: payload.originalData
            };
          }, () => { window.__beceBugCaptureTest.canceled = true; });
        });
        bugCaptureStage = 'open manual upload editor';
        await page.locator('.bug-editor-overlay').waitFor({ state: 'visible', timeout: 12000 });
        await page.locator('.bug-studio-artboard .bug-editor-image').evaluate(image => image.decode());
      } catch (error) {
        report.failures.push(viewport.name + '/bug-capture [' + bugCaptureStage + ']: ' + String(error));
      }

      try {
        const studioShell = page.locator('.bug-studio-shell');
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        const mobileStudio = viewport.width <= 700;
        const toolDock = page.locator('.bug-studio-tools');
        const toolGroupToggle = key => page.locator('.bug-studio-tool-group[data-group="' + key + '"] .bug-studio-tool-group-toggle');
        const essentialsToggle = toolGroupToggle('essentials');
        const privacyToggle = toolGroupToggle('privacy');
        const focusToggle = toolGroupToggle('focus-frame');
        const moveTool = page.locator('.bug-studio-tool-button[data-tool="move"]');
        const penTool = page.locator('.bug-studio-tool-button[data-tool="pen"]');
        const blurTool = page.locator('.bug-studio-tool-button[data-tool="blur"]');
        const spotlightTool = page.locator('.bug-studio-tool-button[data-tool="spotlight"]');
        const cropTool = page.locator('.bug-studio-tool-button[data-tool="crop"]');

        if (mobileStudio) {
          const projectShortcut = studioShell.getByRole('button', { name: 'Open saved screenshots' });
          const templateShortcut = studioShell.getByRole('button', { name: 'Open screenshot templates' });
          if (!(await projectShortcut.isVisible()) || !(await templateShortcut.isVisible())) {
            throw new Error('Projects and Templates must be reachable from the one-editor header.');
          }
          if (!(await studioShell.getByRole('button', { name: 'Close screenshot editor' }).isVisible())
            || !(await studioShell.getByRole('button', { name: 'Use screenshot', exact: true }).isVisible())) {
            throw new Error('Mobile Screenshot Studio must keep Close and Use screenshot visible.');
          }
          if (await penTool.getAttribute('aria-pressed') !== 'true') {
            throw new Error('Screenshot Studio should open with Pen selected on phones.');
          }
          if (await studioShell.locator('[data-editor-mode]').count()
            || await studioShell.locator('.bug-studio-mode-toggle').count()) {
            throw new Error('Screenshot Studio must have one editor mode and no Simple/Advanced switch.');
          }
          const categoryButtons = toolDock.locator('.bug-studio-tool-group-toggle:visible');
          if (await categoryButtons.count() !== 3
            || await essentialsToggle.getAttribute('aria-expanded') !== 'true') {
            throw new Error('The phone editor should open with three compact categories and Essentials selected.');
          }
          const shellBounds = await studioShell.boundingBox();
          const canvasBounds = await page.locator('.bug-studio-viewport').boundingBox();
          const controlsBounds = await page.locator('.bug-studio-mobile-drawer').boundingBox();
          const footerBounds = await page.locator('.bug-studio-footer').boundingBox();
          const toolbarBounds = await toolDock.boundingBox();
          if (!shellBounds || !canvasBounds || !controlsBounds || !footerBounds || !toolbarBounds
            || canvasBounds.width < viewport.width - 24 || canvasBounds.height < 120
            || controlsBounds.top < canvasBounds.bottom - 1 || controlsBounds.bottom > footerBounds.top + 2
            || toolbarBounds.left < -1 || toolbarBounds.right > viewport.width + 1) {
            throw new Error('The compact editor must keep its canvas, category dock and Save actions inside the phone viewport: '
              + JSON.stringify({ shellBounds, canvasBounds, controlsBounds, footerBounds, toolbarBounds }));
          }
          const editorChromeGeometry = await page.evaluate(() => {
            const header=document.querySelector('.bug-studio-header');
            const brand=header?.querySelector('.bug-studio-brand');
            const headerActions=header?.querySelector('.bug-studio-header-actions');
            const footer=document.querySelector('.bug-studio-footer');
            const note=footer?.querySelector('.bug-studio-note');
            const actions=footer?.querySelector('.bug-studio-actions');
            const rect=node => {
              const r=node.getBoundingClientRect();
              return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};
            };
            const intersects=(one,two)=>one.left<two.right-1.5&&one.right>two.left+1.5&&one.top<two.bottom-1.5&&one.bottom>two.top+1.5;
            const pairs=[];
            if(brand&&headerActions&&intersects(rect(brand),rect(headerActions))) pairs.push('header brand/actions');
            if(note&&actions&&intersects(rect(note),rect(actions))) pairs.push('footer note/actions');
            const headerButtons=headerActions?[...headerActions.querySelectorAll('button')].filter(node=>{const r=node.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(node).display!=='none'}):[];
            const footerButtons=actions?[...actions.querySelectorAll('button')].filter(node=>{const r=node.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(node).display!=='none'}):[];
            const collisionCount=nodes=>{
              const boxes=nodes.map(rect); let count=0;
              for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)if(intersects(boxes[i],boxes[j]))count++;
              return count;
            };
            return {pairs,headerButtonOverlaps:collisionCount(headerButtons),footerButtonOverlaps:collisionCount(footerButtons),
              headerActionsWidth:headerActions?.scrollWidth||0,headerActionsClientWidth:headerActions?.clientWidth||0,
              footerActionsWidth:actions?.scrollWidth||0,footerActionsClientWidth:actions?.clientWidth||0};
          });
          if (editorChromeGeometry.pairs.length || editorChromeGeometry.headerButtonOverlaps
            || editorChromeGeometry.footerButtonOverlaps
            || editorChromeGeometry.headerActionsWidth > editorChromeGeometry.headerActionsClientWidth + 2
            || editorChromeGeometry.footerActionsWidth > editorChromeGeometry.footerActionsClientWidth + 2) {
            throw new Error('Screenshot Studio header/footer controls overlap or overflow on mobile: '
              + JSON.stringify(editorChromeGeometry));
          }
          // The last history row must be reachable within the controls drawer,
          // not stranded underneath the fixed Cancel/Use screenshot footer.
          const historyRow = studioShell.locator('.bug-studio-history');
          await historyRow.scrollIntoViewIfNeeded();
          const historyGeometry = await page.evaluate(() => {
            const drawer=document.querySelector('.bug-studio-mobile-drawer');
            const history=document.querySelector('.bug-studio-history');
            const footer=document.querySelector('.bug-studio-footer');
            const rect=node=>{const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
            const d=drawer&&rect(drawer), h=history&&rect(history), f=footer&&rect(footer);
            const controls=[...document.querySelectorAll('.bug-studio-history .bug-tool-button')]
              .filter(node=>{const r=node.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(node).display!=='none';})
              .map(rect);
            return {
              drawer:d,history:h,footer:f,
              scrollHeight:drawer?.scrollHeight||0,clientHeight:drawer?.clientHeight||0,
              historyFullyInsideDrawer:!!(d&&h&&h.left>=d.left-1&&h.right<=d.right+1&&h.top>=d.top-1&&h.bottom<=d.bottom+1),
              historyOverlapsFooter:!!(h&&f&&h.left<f.right-1.5&&h.right>f.left+1.5&&h.top<f.bottom-1.5&&h.bottom>f.top+1.5),
              hiddenControlCount:controls.filter(r=>r.top<d.top-1||r.bottom>d.bottom+1).length
            };
          });
          if (!historyGeometry.drawer || !historyGeometry.history || !historyGeometry.footer
            || !historyGeometry.historyFullyInsideDrawer || historyGeometry.historyOverlapsFooter
            || historyGeometry.hiddenControlCount) {
            throw new Error('Mobile Screenshot Studio history/adjust/export controls are clipped or hidden behind the action footer: '
              + JSON.stringify(historyGeometry));
          }
          const overflow = await page.evaluate(() => ({
            documentWidth: document.documentElement.scrollWidth,
            viewportWidth: document.documentElement.clientWidth,
            shellWidth: document.querySelector('.bug-studio-shell')?.scrollWidth || 0,
            shellClientWidth: document.querySelector('.bug-studio-shell')?.clientWidth || 0,
            drawerWidth: document.querySelector('.bug-studio-mobile-drawer')?.scrollWidth || 0,
            drawerClientWidth: document.querySelector('.bug-studio-mobile-drawer')?.clientWidth || 0,
            toolbarWidth: document.querySelector('.bug-studio-tools')?.scrollWidth || 0,
            toolbarClientWidth: document.querySelector('.bug-studio-tools')?.clientWidth || 0
          }));
          if (overflow.documentWidth > overflow.viewportWidth + 1
            || overflow.shellWidth > overflow.shellClientWidth + 2
            || overflow.drawerWidth > overflow.drawerClientWidth + 2
            || overflow.toolbarWidth > overflow.toolbarClientWidth + 2) {
            throw new Error('The compact phone editor has horizontal overflow: ' + JSON.stringify(overflow));
          }
          const geometry = await categoryButtons.evaluateAll(nodes => {
            const bounds = document.querySelector('.bug-studio-tools').getBoundingClientRect();
            return nodes.map(node => {
              const rect = node.getBoundingClientRect();
              return { label: node.textContent.trim(), left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
                fits: rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1
                  && rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1 };
            });
          });
          if (geometry.some(item => !item.fits)) {
            throw new Error('A category tab is clipped on this phone: ' + JSON.stringify(geometry));
          }
          for (let i = 0; i < geometry.length; i++) {
            for (let j = i + 1; j < geometry.length; j++) {
              const one = geometry[i], two = geometry[j];
              if (one.left < two.right - 1 && one.right > two.left + 1
                && one.top < two.bottom - 1 && one.bottom > two.top + 1) {
                throw new Error('Screenshot Studio category tabs overlap: ' + JSON.stringify({ one, two }));
              }
            }
          }
          if (['phone-320', 'phone-390'].includes(viewport.name)) {
            const shot = path.join(path.join(OUTPUT_DIR, 'screenshots'), viewport.name, 'screenshot-studio-r92-default.png');
            fs.mkdirSync(path.dirname(shot), { recursive: true });
            await page.screenshot({ path: shot, fullPage: false, animations: 'disabled' });
            report.screenshots.push(shot);
          }
          await privacyToggle.click({ timeout: 5000 });
          if (!(await blurTool.isVisible()) || await blurTool.getAttribute('aria-pressed') !== 'true') {
            throw new Error('Privacy should open with Blur selected and its tools visible.');
          }
          await focusToggle.click({ timeout: 5000 });
          if (!(await spotlightTool.isVisible()) || !(await cropTool.isVisible())
            || await spotlightTool.getAttribute('aria-pressed') !== 'true') {
            throw new Error('Focus & frame should show Spotlight and Crop and select Spotlight by default.');
          }
          await essentialsToggle.click({ timeout: 5000 });
          if (!(await moveTool.isVisible()) || !(await penTool.isVisible())
            || await moveTool.getAttribute('aria-pressed') !== 'true') {
            throw new Error('Essentials should return to Move when selected after another category.');
          }
          await penTool.click({ timeout: 5000 });
          if (['phone-320', 'phone-390'].includes(viewport.name)) {
            const shot = path.join(path.join(OUTPUT_DIR, 'screenshots'), viewport.name, 'screenshot-studio-r92-categories.png');
            fs.mkdirSync(path.dirname(shot), { recursive: true });
            await page.screenshot({ path: shot, fullPage: false, animations: 'disabled' });
            report.screenshots.push(shot);
          }
        } else if (!(await penTool.isVisible()) || !(await cropTool.isVisible())) {
          throw new Error('Desktop Screenshot Studio must keep the complete toolset available in its single editor.');
        }
        const allToolCount = await page.locator('.bug-studio-tool-button[data-tool]').count();
        if (allToolCount !== 14) {
          throw new Error('Every one of the 14 editing tools must be reachable in the one editor; found ' + allToolCount + '.');
        }
        if (mobileStudio) {
          // Measure the real Admin/Bug Reports menu, filters and report actions against
          // synthetic content at the exact phone width without requiring a staff login.
          const bugReportsMobileLayout = await page.evaluate(width => {
            const screen = document.createElement('div');
            screen.id = 'screen-admin';
            screen.style.cssText = 'position:fixed;left:-10000px;top:0;width:' + width + 'px;visibility:hidden;pointer-events:none;';
            const admin = document.createElement('section');
            admin.className = 'adm';
            const menu = document.createElement('nav');
            menu.className = 'segmented adm-subs';
            ['Overview','Players','Stats','Bans','Announce','Bugs','Tools','Owner commands','Audit'].forEach(label => {
              const button = document.createElement('button');
              button.className = 'adm-tab';
              const icon = document.createElementNS('http://www.w3.org/2000/svg','svg');
              icon.setAttribute('width','18');
              icon.setAttribute('height','18');
              icon.classList.add('icon');
              const text = document.createElement('span');
              text.textContent = label;
              button.append(icon,text);
              menu.append(button);
            });

            const board = document.createElement('div');
            board.className = 'bug-board';
            const hero = document.createElement('header');
            hero.className = 'bug-board-hero';
            const kicker = document.createElement('div');
            kicker.className = 'bug-board-kicker';
            kicker.textContent = 'SUPPORT WORKSPACE';
            const title = document.createElement('h3');
            title.textContent = 'Bug report centre';
            const intro = document.createElement('p');
            intro.textContent = 'Review incoming reports, investigate screenshots and follow their progress.';
            hero.append(kicker,title,intro);

            const metrics = document.createElement('div');
            metrics.className = 'bug-board-metrics';
            ['Received','In progress','Screenshots','GitHub linked'].forEach((label,index) => {
              const tile = document.createElement('div');
              tile.className = 'bug-board-metric';
              const value = document.createElement('strong');
              value.textContent = String(28 + index);
              const caption = document.createElement('span');
              caption.className = 'bug-board-metric-label';
              caption.textContent = label;
              tile.append(value,caption);
              metrics.append(tile);
            });

            const charts = document.createElement('div');
            charts.className = 'bug-board-charts';
            ['Reports by priority','Reports by workflow stage','Reports by category'].forEach((label,index) => {
              const chart = document.createElement('section');
              chart.className = 'bug-board-chart';
              const heading = document.createElement('h4');
              heading.textContent = label;
              const row = document.createElement('div');
              row.className = 'bug-board-chart-row';
              const text = document.createElement('span');
              text.className = 'bug-board-chart-label';
              text.textContent = ['Critical','In progress','Device & display'][index];
              const track = document.createElement('div');
              track.className = 'bug-board-chart-track';
              const fill = document.createElement('span');
              fill.className = 'bug-board-chart-fill';
              fill.style.width = '65%';
              track.append(fill);
              const count = document.createElement('strong');
              count.className = 'bug-board-chart-value';
              count.textContent = '12';
              row.append(text,track,count);
              chart.append(heading,row);
              charts.append(chart);
            });

            const search = document.createElement('label');
            search.className = 'bug-board-search-wrap';
            const searchIcon = document.createElement('span');
            searchIcon.textContent = '⌕';
            const searchInput = document.createElement('input');
            searchInput.className = 'adm-search';
            searchInput.type = 'search';
            searchInput.placeholder = 'Search title, player, report, device or screen…';
            search.append(searchIcon,searchInput);

            const filters = document.createElement('div');
            filters.className = 'bug-board-filters';
            ['Category','Priority','Visibility','Assignment','Sort by'].forEach(label => {
              const field = document.createElement('label');
              field.className = 'bug-board-filter';
              const icon = document.createElement('span');
              icon.className = 'bug-ui-icon';
              icon.textContent = '•';
              const caption = document.createElement('span');
              caption.className = 'bug-board-filter-label';
              caption.textContent = label;
              const select = document.createElement('select');
              select.className = 'adm-sel';
              select.setAttribute('aria-label',label);
              ['All ' + label.toLowerCase(),'A long filter option','Another option'].forEach(value => {
                const option = document.createElement('option');
                option.textContent = value;
                select.append(option);
              });
              field.append(icon,caption,select);
              filters.append(field);
            });

            const quick = document.createElement('div');
            quick.className = 'bug-board-quick';
            ['All reports','Has screenshot','Needs GitHub link','AI preview shared'].forEach(label => {
              const button = document.createElement('button');
              button.className = 'adm-chip bug-board-quick-chip';
              button.textContent = label;
              quick.append(button);
            });
            const statusChips = document.createElement('div');
            statusChips.className = 'adm-chips';
            ['All 28','Received 4','In progress 8','Resolved 10'].forEach(label => {
              const button = document.createElement('button');
              button.className = 'adm-chip';
              button.textContent = label;
              statusChips.append(button);
            });
            const info = document.createElement('p');
            info.className = 'adm-info';
            info.textContent = '28 reports shown · latest 200 reports are kept in view';

            const bulk = document.createElement('section');
            bulk.className = 'adm-card bug-bulk-actions';
            const bulkHeading = document.createElement('strong');
            bulkHeading.className = 'bug-bulk-head';
            bulkHeading.textContent = '2 reports selected · maximum 30';
            const bulkSelect = document.createElement('select');
            bulkSelect.className = 'adm-sel';
            bulkSelect.setAttribute('aria-label','Bulk status');
            const bulkButtons = document.createElement('div');
            bulkButtons.className = 'adm-btns';
            ['Apply status','Clear selection'].forEach(label => {
              const button = document.createElement('button');
              button.className = 'btn';
              button.textContent = label;
              bulkButtons.append(button);
            });
            bulk.append(bulkHeading,bulkSelect,bulkButtons);

            const list = document.createElement('div');
            list.className = 'adm-list';
            const card = document.createElement('article');
            card.className = 'adm-row adm-bug';
            const selectReport = document.createElement('label');
            selectReport.className = 'bug-bulk-select';
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = true;
            const selectCaption = document.createElement('span');
            selectCaption.textContent = 'Select';
            selectReport.append(checkbox,selectCaption);
            const who = document.createElement('div');
            who.className = 'adm-who';
            const reportTitle = document.createElement('strong');
            reportTitle.textContent = 'Screenshot editor controls overlap on smaller mobile screens';
            const metadata = document.createElement('span');
            metadata.className = 'adm-sub';
            metadata.textContent = 'Test account · Device & display · 18 Dec 2026 · screen: Screenshot Studio · Assigned to: Team member';
            who.append(reportTitle,metadata);
            const status = document.createElement('span');
            status.className = 'bug-chip';
            status.textContent = 'Under review';
            const priority = document.createElement('span');
            priority.className = 'bug-chip';
            priority.textContent = 'Priority: high';
            const description = document.createElement('p');
            description.className = 'adm-bug-text';
            description.textContent = 'The mobile layout should keep each control readable and separated. Long descriptions must wrap within the report card rather than sit underneath adjacent controls.';
            const device = document.createElement('p');
            device.className = 'adm-info';
            device.textContent = 'Android phone · Chrome mobile · portrait layout';
            const issue = document.createElement('p');
            issue.className = 'adm-info bug-github-pending';
            issue.textContent = 'Public report · GitHub issue sync pending';
            const share = document.createElement('p');
            share.className = 'adm-info';
            share.textContent = 'Private screenshot attached · AI preview not shared';
            const actions = document.createElement('div');
            actions.className = 'adm-btns';
            ['View report','Change status','Close report','Discussion','Activity','Internal note','Review reopen','Assign','View screenshot','Sync status'].forEach(label => {
              const button = document.createElement('button');
              button.className = 'btn';
              button.textContent = label;
              actions.append(button);
            });
            card.append(selectReport,who,status,priority,description,device,issue,share,actions);
            list.append(card);

            board.append(hero,metrics,charts,search,filters,quick,statusChips,info,bulk,list);
            admin.append(menu,board);
            screen.append(admin);
            document.body.append(screen);

            const rect = node => {
              const box = node.getBoundingClientRect();
              return {left:box.left, right:box.right, top:box.top, bottom:box.bottom, width:box.width, height:box.height};
            };
            const overlaps = nodes => {
              const conflicts = [];
              for (let i=0;i<nodes.length;i++) for (let j=i+1;j<nodes.length;j++) {
                const one=rect(nodes[i]), two=rect(nodes[j]);
                if (one.width>0 && one.height>0 && two.width>0 && two.height>0
                  && one.left < two.right-1.5 && one.right > two.left+1.5
                  && one.top < two.bottom-1.5 && one.bottom > two.top+1.5) {
                  conflicts.push({one:nodes[i].className || nodes[i].tagName,two:nodes[j].className || nodes[j].tagName});
                }
              }
              return conflicts;
            };
            const inside = (nodes,parent) => {
              const boundary=rect(parent);
              return nodes.every(node => {
                const item=rect(node);
                return item.left>=boundary.left-1 && item.right<=boundary.right+1;
              });
            };
            const menuButtons=[...menu.querySelectorAll('button')];
            const menuIcons=menuButtons.map(button=>[...button.children]);
            const filterItems=[...filters.children];
            const metricItems=[...metrics.children];
            const chartItems=[...charts.children];
            const boardChildren=[...board.children];
            const cardChildren=[...card.children];
            const actionItems=[...actions.children];
            const result={
              menuDisplay:getComputedStyle(menu).display,
              menuColumns:getComputedStyle(menu).gridTemplateColumns.split(' ').length,
              menuScrollWidth:menu.scrollWidth,
              menuClientWidth:menu.clientWidth,
              menuButtonsFit:inside(menuButtons,menu),
              menuButtonOverlaps:overlaps(menuButtons),
              menuIconTextOverlaps:menuIcons.flatMap(children=>overlaps(children)),
              filterColumns:getComputedStyle(filters).gridTemplateColumns.split(' ').length,
              filterScrollWidth:filters.scrollWidth,
              filterClientWidth:filters.clientWidth,
              filterOverlaps:overlaps(filterItems),
              metricOverlaps:overlaps(metricItems),
              chartOverlaps:overlaps(chartItems),
              boardOverlaps:overlaps(boardChildren),
              cardOverlaps:overlaps(cardChildren),
              actionOverlaps:overlaps(actionItems),
              cardFits:inside([card],admin),
              actionsFit:inside(actionItems,actions),
              boardScrollWidth:board.scrollWidth,
              boardClientWidth:board.clientWidth,
              width
            };
            screen.remove();
            return result;
          }, viewport.width);
          const expectedFilterColumns = viewport.width <= 430 ? 1 : 2;
          const overlapGroups = [
            bugReportsMobileLayout.menuButtonOverlaps,
            bugReportsMobileLayout.menuIconTextOverlaps,
            bugReportsMobileLayout.filterOverlaps,
            bugReportsMobileLayout.metricOverlaps,
            bugReportsMobileLayout.chartOverlaps,
            bugReportsMobileLayout.boardOverlaps,
            bugReportsMobileLayout.cardOverlaps,
            bugReportsMobileLayout.actionOverlaps
          ];
          if (bugReportsMobileLayout.menuDisplay !== 'grid'
            || bugReportsMobileLayout.menuColumns !== 2
            || bugReportsMobileLayout.menuScrollWidth > bugReportsMobileLayout.menuClientWidth + 1
            || !bugReportsMobileLayout.menuButtonsFit
            || bugReportsMobileLayout.filterColumns !== expectedFilterColumns
            || bugReportsMobileLayout.filterScrollWidth > bugReportsMobileLayout.filterClientWidth + 1
            || bugReportsMobileLayout.boardScrollWidth > bugReportsMobileLayout.boardClientWidth + 1
            || !bugReportsMobileLayout.cardFits
            || !bugReportsMobileLayout.actionsFit
            || overlapGroups.some(group => group.length)) {
            throw new Error('Mobile Bug Reports has overlapping or clipped navigation, filters, metrics, charts, cards or actions: '
              + JSON.stringify(bugReportsMobileLayout));
          }
          // Test real touch-style pointer gestures for geometric tools. A shape must
          // preserve its start point while the opposite corner follows the finger.
          const drawShapeWithTouch = async (toolName, pointerId) => {
            const tool = page.locator('.bug-studio-tool-button[data-tool="' + toolName + '"]');
            await tool.click({ timeout: 5000 });
            const outcome = await page.locator('.bug-studio-viewport').evaluate((viewport, id) => {
              const canvas = document.querySelector('.bug-editor-drawing');
              if (!canvas) throw new Error('Annotation canvas is missing.');
              const c = canvas.getBoundingClientRect(), v = viewport.getBoundingClientRect();
              const left = Math.max(c.left, v.left), top = Math.max(c.top, v.top);
              const right = Math.min(c.right, v.right), bottom = Math.min(c.bottom, v.bottom);
              const x1 = left + Math.min(34, Math.max(12, (right-left)*.14));
              const y1 = top + Math.min(34, Math.max(12, (bottom-top)*.14));
              const x2 = Math.min(right-12, x1 + Math.min(120, (right-left)*.42));
              const y2 = Math.min(bottom-12, y1 + Math.min(92, (bottom-top)*.42));
              if (x2-x1 < 24 || y2-y1 < 24) throw new Error('The visible touch canvas is too small for a shape gesture.');
              const send = (type,x,y) => viewport.dispatchEvent(new PointerEvent(type,{
                pointerId:id, pointerType:'touch', isPrimary:true, button:0,
                clientX:x, clientY:y, bubbles:true, cancelable:true
              }));
              send('pointerdown',x1,y1);
              send('pointermove',x2,y2);
              send('pointerup',x2,y2);
              const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
              let ink=0;
              for(let i=3;i<pixels.length;i+=4) if(pixels[i]>0) ink++;
              return {ink,canvasWidth:canvas.width,canvasHeight:canvas.height,deltaX:x2-x1,deltaY:y2-y1};
            }, pointerId);
            if (outcome.ink < 20) throw new Error('Mobile ' + toolName + ' did not render from a touch drag: ' + JSON.stringify(outcome));
            return outcome;
          };
          await drawShapeWithTouch('rect', 701);
          await drawShapeWithTouch('ellipse', 702);
          if (Number(await page.locator('.bug-studio-layer-count').textContent()) < 2) {
            throw new Error('Rectangle and circle touch gestures did not create two editable layers.');
          }
          await page.locator('.bug-studio-tool-button[data-tool="move"]').click({ timeout: 5000 });
          const modeButtons = page.locator('.bug-studio-transform-bar');
          if (!(await modeButtons.isVisible())) throw new Error('Selecting a shape should reveal its Move, Resize and Rotate controls.');
          const resizeMode = modeButtons.getByRole('button', { name: 'Resize selected mark', exact: true });
          await resizeMode.click({ timeout: 5000 });
          if ((await resizeMode.getAttribute('aria-pressed')) !== 'true') {
            throw new Error('Resize mode should become visibly selected before showing corner handles.');
          }
          const resizeGesture = await page.locator('.bug-studio-viewport').evaluate(viewport => {
            const overlay=document.querySelector('.bug-studio-selection-overlay');
            const handles=JSON.parse(overlay?.dataset.transformHandles || '{}');
            const handle=handles.se;
            if (!overlay || !handle) return {ok:false,reason:'Selected shape handles are missing.'};
            const rect=overlay.getBoundingClientRect();
            const sx=rect.width/Math.max(1,overlay.width), sy=rect.height/Math.max(1,overlay.height);
            const x=rect.left+handle.x*sx, y=rect.top+handle.y*sy;
            const send=(type,px,py)=>viewport.dispatchEvent(new PointerEvent(type,{
              pointerId:703,pointerType:'touch',isPrimary:true,button:0,
              clientX:px,clientY:py,bubbles:true,cancelable:true
            }));
            send('pointerdown',x,y);
            send('pointermove',x+24,y+20);
            send('pointerup',x+24,y+20);
            return {ok:!!overlay.dataset.lastLayerTransform,transform:overlay.dataset.lastLayerTransform || '',x,y};
          });
          if (!resizeGesture.ok) throw new Error('Touching and dragging a visible resize handle did not resize the new shape: '
            + JSON.stringify(resizeGesture));
          const transformPanelBox = await modeButtons.boundingBox();
          const layerPanelBox = await page.locator('.bug-studio-layers').boundingBox();
          if (!transformPanelBox || !layerPanelBox || transformPanelBox.left < layerPanelBox.left - 1
            || transformPanelBox.right > layerPanelBox.right + 1) {
            throw new Error('Selected mark transform controls overflow the mobile Layers panel.');
          }
          const rotateMode = modeButtons.getByRole('button', { name: 'Rotate selected mark', exact: true });
          await rotateMode.click({ timeout: 5000 });
          const rotateHandles = await page.locator('.bug-studio-selection-overlay').evaluate(node => ({
            mode: node.dataset.transformMode,
            handles: JSON.parse(node.dataset.transformHandles || '{}')
          }));
          if (rotateHandles.mode !== 'rotate' || !rotateHandles.handles.rotate
            || rotateHandles.handles.nw || rotateHandles.handles.se) {
            throw new Error('Rotate mode must show only the purple rotation handle: ' + JSON.stringify(rotateHandles));
          }
          if (mobileStudio) await focusToggle.click({ timeout: 5000 });
          await cropTool.click({ timeout: 5000 });
          if ((await cropTool.getAttribute('aria-pressed')) !== 'true') {
            throw new Error('Selecting Crop from Focus & frame must keep the selected tool active.');
          }
        }

        bugCaptureStage = 'image rotate, flip, adjustments and resize';
        const adjustImageButton = page.getByRole('button', { name: 'Adjust image', exact: true });
        if (mobileStudio) {
          if (!(await adjustImageButton.isVisible())) throw new Error('Mobile Adjust image shortcut is hidden.');
          const historyMoreButton = page.getByRole('button', { name: 'More', exact: true });
          if (!(await historyMoreButton.isVisible())) throw new Error('Mobile editor More shortcut is hidden.');
        }
        await adjustImageButton.click({ timeout: 5000 });
        const imageControls = page.locator('.bug-studio-adjustments');
        if (!(await imageControls.isVisible())) throw new Error('Image adjustment controls did not open.');
        const transformLabels = await imageControls.locator('.bug-studio-transform-heading').allTextContents();
        if (transformLabels.join('|') !== 'Rotate|Flip|Reset') {
          throw new Error('Image transform controls should be grouped and labelled Rotate, Flip and Reset: '
            + JSON.stringify(transformLabels));
        }
        for (const selector of ['.bug-studio-rotate-group', '.bug-studio-flip-group', '.bug-studio-transform-reset']) {
          const group = imageControls.locator(selector);
          if (!(await group.isVisible())) throw new Error('Image transform group is hidden: ' + selector);
          const box = await group.boundingBox();
          const panelBox = await imageControls.boundingBox();
          if (!box || !panelBox || box.left < panelBox.left - 1 || box.right > panelBox.right + 1) {
            throw new Error('Image transform group overflows its adjustment panel: ' + selector);
          }
        }
        const expectedImageIcons = ['rotateLeft','rotateRight','flipHorizontal','flipVertical','resize','width','height','aspect','brightness','contrast','saturation'];
        const availableImageIcons = await imageControls.locator('svg[data-studio-icon]').evaluateAll(nodes => nodes.map(node => node.dataset.studioIcon));
        const missingImageIcons = expectedImageIcons.filter(icon => !availableImageIcons.includes(icon));
        if (missingImageIcons.length) throw new Error('Image tools are missing SVG icons: ' + missingImageIcons.join(', '));
        const rotateRightButton = imageControls.getByRole('button', { name: 'Rotate +90°', exact: true });
        await rotateRightButton.click({ timeout: 5000 });
        const rotateMotion = await rotateRightButton.locator('.bug-studio-tool-icon').evaluate(node => getComputedStyle(node).animationName);
        if (rotateMotion !== 'bug-studio-rotate-right') throw new Error('Rotate action did not animate its directional icon: ' + rotateMotion);
        const flipHorizontalButton = imageControls.getByRole('button', { name: 'Flip horizontal', exact: true });
        await flipHorizontalButton.click({ timeout: 5000 });
        const flipMotion = await flipHorizontalButton.locator('.bug-studio-tool-icon').evaluate(node => getComputedStyle(node).animationName);
        if (flipMotion !== 'bug-studio-flip-horizontal') throw new Error('Flip action did not animate its icon: ' + flipMotion);
        await imageControls.getByLabel('Image brightness').evaluate(node => {
          node.value = '125';
          node.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await imageControls.getByLabel('Image contrast').evaluate(node => {
          node.value = '110';
          node.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await imageControls.getByLabel('Image saturation').evaluate(node => {
          node.value = '80';
          node.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await imageControls.getByLabel('Export image width').fill('320');
        const imageEditState = await page.evaluate(() => ({
          rotation: document.querySelector('.bug-studio-artboard')?.dataset.rotation || '',
          flipX: document.querySelector('.bug-studio-artboard')?.dataset.flipX || '',
          filter: document.querySelector('.bug-studio-artboard .bug-editor-image')?.style.filter || '',
          width: document.querySelector('[aria-label="Export image width"]')?.value || '',
          height: document.querySelector('[aria-label="Export image height"]')?.value || '',
          resizeHint: document.querySelector('.bug-studio-resize-hint')?.textContent || ''
        }));
        if (imageEditState.rotation !== '90' || imageEditState.flipX !== 'true'
          || !imageEditState.filter.includes('brightness(125%)')
          || !imageEditState.filter.includes('contrast(110%)')
          || !imageEditState.filter.includes('saturate(80%)')
          || imageEditState.width !== '320' || imageEditState.height !== '512'
          || !imageEditState.resizeHint.includes('320 × 512')) {
          throw new Error('Image transforms, adjustment filters or locked-aspect resize did not update correctly: '
            + JSON.stringify(imageEditState));
        }

                bugCaptureStage = 'PNG and JPEG export';
        if (mobileStudio) {
          const exportToggle = page.locator('.bug-studio-export-toggle');
          if (!(await exportToggle.isVisible())) throw new Error('Mobile Export shortcut is hidden.');
          if ((await exportToggle.getAttribute('aria-expanded')) !== 'false') throw new Error('Mobile export options should start collapsed.');
          await exportToggle.click({ timeout: 5000 });
          if ((await exportToggle.getAttribute('aria-expanded')) !== 'true'
            || !(await page.locator('.bug-studio-secondary-actions[data-expanded="true"]').isVisible())) {
            throw new Error('Mobile Export shortcut did not reveal the format, download and copy actions.');
          }
        }
        const exportFormat = page.locator('.bug-studio-export-format select');
        if (!(await exportFormat.isVisible())) throw new Error('Screenshot export format picker is not visible.');
        await exportFormat.selectOption('image/png');
        const pngDownloadEvent = page.waitForEvent('download');
        await page.locator('.bug-studio-download').click({ timeout: 5000 });
        const pngDownload = await pngDownloadEvent;
        if (!pngDownload.suggestedFilename().endsWith('.png')) {
          throw new Error('PNG export did not produce a .png download.');
        }
        await exportFormat.selectOption('image/jpeg');
        const jpegDownloadEvent = page.waitForEvent('download');
        await page.locator('.bug-studio-download').click({ timeout: 5000 });
        const jpegDownload = await jpegDownloadEvent;
        if (!jpegDownload.suggestedFilename().endsWith('.jpg')) {
          throw new Error('JPEG export did not produce a .jpg download.');
        }

        bugCaptureStage = 'copy edited image';
        await page.evaluate(() => {
          window.__beceClipboardCopy = null;
          window.__beceClipboardWriteCall = null;
          window.__beceClipboardBlobReady = false;
          // Delay toBlob's callback so the test can prove write() is invoked
          // immediately, while the click's transient user activation is active.
          const nativeToBlob = HTMLCanvasElement.prototype.toBlob;
          HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
            return nativeToBlob.call(this, blob => {
              window.setTimeout(() => {
                window.__beceClipboardBlobReady = true;
                callback(blob);
              }, 75);
            }, ...args);
          };
          Object.defineProperty(window, 'ClipboardItem', {
            configurable: true,
            writable: true,
            value: class TestClipboardItem {
              constructor(items) { this.items = items; }
              getType(type) { return Promise.resolve(this.items[type]); }
            }
          });
          Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: {
              write: async items => {
                const payload = items[0]?.items?.['image/png'];
                window.__beceClipboardWriteCall = {
                  calledBeforeBlobReady: window.__beceClipboardBlobReady !== true,
                  usesPendingBlobPromise: !!payload && typeof payload.then === 'function'
                };
                const blob = await items[0].getType('image/png');
                window.__beceClipboardCopy = {
                  type: blob.type,
                  size: blob.size,
                  ...window.__beceClipboardWriteCall
                };
              }
            }
          });
        });
        await page.locator('.bug-studio-copy').click({ timeout: 5000 });
        await page.waitForFunction(() => {
          const note = document.querySelector('.bug-studio-note')?.textContent || '';
          return (window.__beceClipboardCopy?.type === 'image/png'
              && window.__beceClipboardCopy.size > 0)
            || /not supported|could not|cannot/i.test(note);
        }, null, { timeout: 8000 });
        const copyOutcome = await page.evaluate(() => ({
          copied: window.__beceClipboardCopy?.type === 'image/png'
            && window.__beceClipboardCopy.size > 0,
          writeCall: window.__beceClipboardWriteCall || null,
          payload: window.__beceClipboardCopy || null,
          note: document.querySelector('.bug-studio-note')?.textContent || ''
        }));
        if (!copyOutcome.copied) {
          throw new Error('Image clipboard copy did not complete: ' + copyOutcome.note);
        }
        if (!copyOutcome.writeCall?.calledBeforeBlobReady
          || !copyOutcome.writeCall?.usesPendingBlobPromise) {
          throw new Error('Clipboard write did not start synchronously with a pending PNG Blob: '
            + JSON.stringify(copyOutcome));
        }

        const toolLabels = (await page.locator('.bug-tool-button').allTextContents()).map(value => value.trim());
        const requiredTools = ['Move', 'Pen', 'Highlight', 'Arrow', 'Circle', 'Spotlight', 'Cover', 'Undo', 'Redo', 'Clear'];
        const missingTools = requiredTools.filter(label => !toolLabels.includes(label));
        if (missingTools.length) throw new Error('Annotation tools missing: ' + missingTools.join(', '));
        const actionIconCount = await studioShell.locator('.bug-studio-icon-button svg.bug-studio-tool-icon').count();
        if (actionIconCount < 20) throw new Error('Screenshot Studio is missing action icons: ' + actionIconCount);
        if (mobileStudio) {
          await essentialsToggle.click({ timeout: 5000 });
          if ((await essentialsToggle.getAttribute('aria-expanded')) !== 'true' || !(await penTool.isVisible())) {
            throw new Error('Reopening Essentials must make Pen visible before testing its action animation.');
          }
        }
        await penTool.click({ timeout: 5000 });
        const penMotion = await penTool.locator('svg.bug-studio-tool-icon').evaluate(node => getComputedStyle(node).animationName);
        if (penMotion !== 'bug-studio-action-tap') throw new Error('Tool selection did not animate its icon: ' + penMotion);

        if (mobileStudio) {
          const mobileToolIcons = await toolDock.locator('.bug-studio-tool-button[data-tool] svg.bug-studio-tool-icon').count();
          const categoryIcons = await toolDock.locator('.bug-studio-tool-group-toggle svg.bug-studio-tool-icon').count();
          const headerIcons = await studioShell.locator('.bug-studio-header-actions svg.bug-studio-tool-icon').count();
          if (mobileToolIcons !== 14 || categoryIcons !== 3 || headerIcons < 4) {
            throw new Error('Mobile editor icons are incomplete: ' + JSON.stringify({ mobileToolIcons, categoryIcons, headerIcons }));
          }
          const canvasHeight = await page.locator('.bug-studio-viewport').evaluate(node => node.getBoundingClientRect().height);
          const minimumCanvasHeight = await page.evaluate(() => Math.max(150, window.innerHeight * 0.3));
          if (canvasHeight < minimumCanvasHeight) {
            throw new Error('The mobile canvas is being squeezed by its controls: ' + JSON.stringify({ canvasHeight, minimumCanvasHeight }));
          }
        }

        bugCaptureStage = 'pan and pinch navigation';
        if (mobileStudio) {
          const historyMoreButton = page.locator('.bug-studio-history-more');
          const clearAnnotationsButton = page.locator('.bug-studio-history-clear');
          if (!(await clearAnnotationsButton.isVisible())) {
            await historyMoreButton.click({ timeout: 5000 });
          }
          if (!(await clearAnnotationsButton.isVisible()) || await clearAnnotationsButton.isDisabled()) {
            throw new Error('Mobile History > More must expose an enabled Clear action before testing empty-canvas panning.');
          }
          await clearAnnotationsButton.click({ timeout: 5000 });
        } else {
          const clearAnnotationsButton = page.locator('.bug-studio-history-clear');
          if (!(await clearAnnotationsButton.isDisabled())) await clearAnnotationsButton.click({ timeout: 5000 });
        }
        const emptyCanvasInk = await page.locator('.bug-editor-drawing').evaluate(canvas => {
          const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
          let count = 0;
          for (let index = 3; index < data.length; index += 4) if (data[index] > 0) count++;
          return count;
        });
        if (emptyCanvasInk !== 0) throw new Error('Clear must leave a blank annotation canvas before pan testing: ' + emptyCanvasInk);
        if (mobileStudio) await essentialsToggle.click({ timeout: 5000 });
        const moveButton = page.locator('.bug-tool-button[data-tool="move"]');
        await moveButton.click({ timeout: 5000 });
        const editorViewport = page.locator('.bug-editor-viewport');
        const editorStage = page.locator('.bug-editor-stage');
        const waitForEditorGeometry = async () => page.evaluate(async () => {
          const read = () => {
            const viewport = document.querySelector('.bug-editor-viewport');
            const stage = document.querySelector('.bug-editor-stage');
            if (!viewport || !stage) return null;
            const rect = node => {
              const r = node.getBoundingClientRect();
              return [r.x, r.y, r.width, r.height];
            };
            return [...rect(viewport), ...rect(stage)];
          };
          let previous = null, stableFrames = 0;
          for (let frame = 0; frame < 90; frame++) {
            await new Promise(resolve => requestAnimationFrame(resolve));
            const current = read();
            if (!current) throw new Error('Screenshot navigation geometry is missing.');
            if (previous && current.every((value, index) => Math.abs(value - previous[index]) < 0.25)) stableFrames++;
            else stableFrames = 0;
            previous = current;
            if (stableFrames >= 3) return;
          }
          throw new Error('Screenshot navigation layout did not settle.');
        });
        await waitForEditorGeometry();
        const navigationMode = await editorViewport.getAttribute('data-navigation-mode');
        if (navigationMode !== 'move') throw new Error('Move tool was selected but navigation mode is ' + navigationMode + '.');
        const zoomSlider = page.locator('.bug-editor-zoombar input[type="range"]');
        await zoomSlider.evaluate(node => { node.value = '200'; node.dispatchEvent(new Event('input', { bubbles: true })); });
        await waitForEditorGeometry();
        const transformBeforePan = await editorStage.evaluate(node => node.style.transform);
        const panGeometry = await page.evaluate(() => {
          const viewport = document.querySelector('.bug-editor-viewport');
          const stage = document.querySelector('.bug-editor-stage');
          const v = viewport.getBoundingClientRect(), s = stage.getBoundingClientRect();
          const left = Math.max(v.left, s.left), top = Math.max(v.top, s.top);
          const right = Math.min(v.right, s.right), bottom = Math.min(v.bottom, s.bottom);
          const width = Math.max(0, right - left), height = Math.max(0, bottom - top);
          if (width < 24 || height < 24) throw new Error('Screenshot has no visible area to pan.');
          const dx = Math.min(22, width * 0.18), dy = Math.min(18, height * 0.18);
          return { x: left + width / 2, y: top + height / 2, dx, dy, width, height };
        });
        await page.mouse.move(panGeometry.x, panGeometry.y);
        await page.mouse.down();
        await page.mouse.move(panGeometry.x + panGeometry.dx, panGeometry.y + panGeometry.dy, { steps: 5 });
        await page.mouse.up();
        const transformAfterPan = await editorStage.evaluate(node => node.style.transform);
        if (transformBeforePan === transformAfterPan) throw new Error('Move mode did not pan the screenshot.');
        const transformBeforePinch = transformAfterPan;
        await editorViewport.evaluate(node => {
          const rect = node.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const send = (type, id, x, y) => node.dispatchEvent(new PointerEvent(type, {
            pointerId: id, pointerType: 'touch', isPrimary: id === 1, button: 0,
            clientX: x, clientY: y, bubbles: true, cancelable: true
          }));
          send('pointerdown', 1, cx - 45, cy);
          send('pointerdown', 2, cx + 45, cy);
          send('pointermove', 1, cx - 70, cy);
          send('pointermove', 2, cx + 70, cy);
          send('pointerup', 1, cx - 70, cy);
          send('pointerup', 2, cx + 70, cy);
        });
        const transformAfterPinch = await editorStage.evaluate(node => node.style.transform);
        if (transformBeforePinch === transformAfterPinch) throw new Error('Two-finger pinch did not change screenshot zoom.');
        if (mobileStudio) {
          const rowGeometry = await page.evaluate(() => {
            const zoom = document.querySelector('.bug-studio-zoom')?.getBoundingClientRect();
            const history = document.querySelector('.bug-studio-history')?.getBoundingClientRect();
            return zoom && history ? {
              zoom: { top: zoom.top, bottom: zoom.bottom },
              history: { top: history.top, bottom: history.bottom }
            } : null;
          });
          if (!rowGeometry || rowGeometry.zoom.bottom > rowGeometry.history.top + 1) {
            throw new Error('The mobile Zoom row overlaps the History row: ' + JSON.stringify(rowGeometry));
          }
        }
        if (mobileStudio) {
          const fitLayout = await page.evaluate(() => {
            const row = document.querySelector('.bug-studio-zoom');
            const fit = row?.querySelector('.bug-zoom-fit');
            const label = fit?.querySelector('.bug-studio-action-label');
            if (!row || !fit) return null;
            const rowRect = row.getBoundingClientRect();
            const fitRect = fit.getBoundingClientRect();
            return {
              fitWidth: fitRect.width,
              fitLeft: fitRect.left,
              fitRight: fitRect.right,
              rowLeft: rowRect.left,
              rowRight: rowRect.right,
              labelDisplay: label ? getComputedStyle(label).display : 'missing'
            };
          });
          if (!fitLayout || fitLayout.fitWidth < 30 || fitLayout.fitLeft < fitLayout.rowLeft - 1
            || fitLayout.fitRight > fitLayout.rowRight + 1 || fitLayout.labelDisplay !== 'none') {
            throw new Error('Phone Fit control is not an icon-only control inside the zoom row: ' + JSON.stringify(fitLayout));
          }
        }
        await page.locator('.bug-editor-zoombar .bug-zoom-fit').click({ timeout: 5000 });
        await page.locator('.bug-tool-button[data-tool="pen"]').click({ timeout: 5000 });

        // Revealing the tool options changes the editor's grid tracks. Wait for
        // the viewport and transformed stage to settle before measuring pointer
        // coordinates; otherwise a late ResizeObserver update can move the
        // image between measuring the canvas and sending pointerdown.
        await page.evaluate(async () => {
          const readGeometry = () => {
            const viewport = document.querySelector('.bug-editor-viewport');
            const stage = document.querySelector('.bug-editor-stage');
            const canvas = document.querySelector('.bug-editor-drawing');
            if (!viewport || !stage || !canvas) return null;
            const rect = node => {
              const r = node.getBoundingClientRect();
              return [r.x, r.y, r.width, r.height];
            };
            return [...rect(viewport), ...rect(stage), ...rect(canvas)];
          };
          let previous = null;
          let stableFrames = 0;
          for (let frame = 0; frame < 180; frame++) {
            await new Promise(resolve => requestAnimationFrame(resolve));
            const current = readGeometry();
            if (!current) throw new Error('Screenshot drawing geometry is missing.');
            const stable = previous && current.every((value, index) => Math.abs(value - previous[index]) < 0.25);
            stableFrames = stable ? stableFrames + 1 : 0;
            previous = current;
            // Grid and transformed-stage transitions need a few hundred ms to
            // settle at 1024px and narrow phone widths before mouse/touch input.
            if (stableFrames >= 15) return;
          }
          throw new Error('Screenshot drawing layout did not settle after selecting Pen.');
        });

        const drawing = page.locator('.bug-editor-drawing');
        const bounds = await drawing.boundingBox();
        const viewportBounds = await editorViewport.boundingBox();
        if (!bounds || bounds.width < 20 || bounds.height < 20 || !viewportBounds) {
          const geometry = await page.evaluate(() => {
            const canvas = document.querySelector('.bug-editor-drawing');
            const viewport = document.querySelector('.bug-editor-viewport');
            const stage = document.querySelector('.bug-editor-stage');
            const rect = node => {
              if (!node) return null;
              const r = node.getBoundingClientRect();
              return { x: r.x, y: r.y, width: r.width, height: r.height };
            };
            return {
              canvas: rect(canvas), viewport: rect(viewport), stage: rect(stage),
              intrinsic: canvas ? { width: canvas.width, height: canvas.height } : null,
              client: { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight }
            };
          });
          throw new Error('Annotation canvas is not visible: ' + JSON.stringify({ bounds, viewportBounds, geometry }));
        }
        // On very wide layouts, part of the full image canvas can sit outside
        // the clipped viewport. Draw only inside the actual visible intersection
        // so this test always sends pointer input to a visible canvas pixel.
        const visibleLeft = Math.max(bounds.x, viewportBounds.x);
        const visibleTop = Math.max(bounds.y, viewportBounds.y);
        const visibleRight = Math.min(bounds.x + bounds.width, viewportBounds.x + viewportBounds.width);
        const visibleBottom = Math.min(bounds.y + bounds.height, viewportBounds.y + viewportBounds.height);
        const visibleWidth = Math.max(0, visibleRight - visibleLeft);
        const visibleHeight = Math.max(0, visibleBottom - visibleTop);
        if (visibleWidth < 20 || visibleHeight < 20) {
          throw new Error('Annotation canvas has no usable visible area: ' +
            JSON.stringify({ bounds, viewportBounds, visibleWidth, visibleHeight }));
        }
        const x1 = visibleLeft + Math.min(18, visibleWidth / 5);
        const y1 = visibleTop + Math.min(18, visibleHeight / 5);
        const x2 = visibleLeft + Math.min(135, visibleWidth * 0.6);
        const y2 = visibleTop + Math.min(75, visibleHeight * 0.6);
        const hitTest = await page.evaluate(({ x, y }) => {
          const canvas = document.querySelector('.bug-editor-drawing');
          const target = document.elementFromPoint(x, y);
          const options = document.querySelector('.bug-studio-options');
          const workspace = document.querySelector('.bug-studio-workspace');
          const shell = document.querySelector('.bug-studio-shell');
          const rect = node => {
            if (!node) return null;
            const r = node.getBoundingClientRect();
            return { x:r.x, y:r.y, width:r.width, height:r.height, top:r.top, bottom:r.bottom };
          };
          return {
            isCanvas: !!canvas && (target === canvas || canvas.contains(target)),
            target: target ? target.tagName + (typeof target.className === 'string' ? '.' + target.className.trim().replace(/\\s+/g, '.') : '') : null,
            hitStack: document.elementsFromPoint(x,y).slice(0,6).map(node => node.tagName + (typeof node.className === 'string' ? '.' + node.className.trim().replace(/\\s+/g, '.') : '')),
            optionsRect: rect(options), workspaceRect: rect(workspace), shellRect: rect(shell),
            shellGridAreas: shell ? getComputedStyle(shell).gridTemplateAreas : '',
            optionsGridArea: options ? getComputedStyle(options).gridArea : '',
            optionsHidden: options ? options.hidden : null
          };
        }, { x: x1, y: y1 });
        if (!hitTest.isCanvas) {
          throw new Error('The measured drawing start point does not hit the annotation canvas: ' + JSON.stringify({ hitTest, x1, y1, bounds, viewportBounds }));
        }
        await page.evaluate(() => {
          window.__beceDrawingPointerTrace = [];
          const record = event => {
            const target = document.elementFromPoint(event.clientX, event.clientY);
            const viewport = document.querySelector('.bug-editor-viewport');
            const stage = document.querySelector('.bug-editor-stage');
            const stageRect = stage && stage.getBoundingClientRect();
            window.__beceDrawingPointerTrace.push({
              type: event.type,
              pointerType: event.pointerType,
              pointerId: event.pointerId,
              x: event.clientX,
              y: event.clientY,
              target: target ? target.tagName + (target.className && typeof target.className === 'string' ? '.' + target.className.trim().replace(/\\s+/g, '.') : '') : null,
              viewportMode: viewport && viewport.dataset.navigationMode,
              stageTransform: stage && stage.style.transform,
              stageRect: stageRect ? { x: stageRect.x, y: stageRect.y, width: stageRect.width, height: stageRect.height } : null
            });
          };
          document.addEventListener('pointerdown', record, true);
          document.addEventListener('pointermove', record, true);
          document.addEventListener('pointerup', record, true);
        });
        const drawingFingerprint = () => drawing.evaluate(canvas => {
          const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
          let hash = 2166136261;
          for (let index = 0; index < data.length; index++) {
            hash ^= data[index];
            hash = Math.imul(hash, 16777619);
          }
          return hash >>> 0;
        });
        const fingerprintBeforeDraw = await drawingFingerprint();
        await page.mouse.move(x1, y1);
        await page.mouse.down();
        await page.mouse.move(x2, y2, { steps: 5 });
        await page.mouse.up();

        const drawingDiagnostics = await page.evaluate(({ x, y }) => {
          const target = document.elementFromPoint(x, y);
          const viewport = document.querySelector('.bug-editor-viewport');
          const stage = document.querySelector('.bug-editor-stage');
          const canvas = document.querySelector('.bug-editor-drawing');
          const rect = node => {
            if (!node) return null;
            const r = node.getBoundingClientRect();
            return { x: r.x, y: r.y, width: r.width, height: r.height };
          };
          return {
            hitTarget: target ? target.tagName + (target.className && typeof target.className === 'string' ? '.' + target.className.trim().replace(/\\s+/g, '.') : '') : null,
            viewportMode: viewport && viewport.dataset.navigationMode,
            stageTransform: stage && stage.style.transform,
            stageRect: rect(stage),
            canvasRect: rect(canvas),
            canvasSize: canvas ? { width: canvas.width, height: canvas.height } : null,
            pointerTrace: window.__beceDrawingPointerTrace || []
          };
        }, { x: x1, y: y1 });

        const countInk = () => drawing.evaluate(canvas => {
          const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
          let count = 0;
          for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 0) count++;
          return count;
        });
        const inkAfterDraw = await countInk();
        const fingerprintAfterDraw = await drawingFingerprint();
        if (!inkAfterDraw || fingerprintAfterDraw === fingerprintBeforeDraw) {
          throw new Error('Drawing with pointer input did not change the annotation canvas. '
            + JSON.stringify({ inkAfterDraw, bounds, viewportBounds, visibleWidth, visibleHeight, x1, y1, x2, y2, drawingDiagnostics }));
        }
        bugCaptureStage = 'undo annotation';
        await page.getByRole('button', { name: 'Undo', exact: true }).click({ timeout: 5000 });
        const inkAfterUndo = await countInk();
        const fingerprintAfterUndo = await drawingFingerprint();
        if (fingerprintAfterUndo !== fingerprintBeforeDraw) {
          throw new Error('Undo did not restore the exact pre-draw annotation canvas: '
            + JSON.stringify({ inkBeforeDraw: await drawing.evaluate(canvas => {
              const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
              let count = 0;
              for (let index = 3; index < data.length; index += 4) if (data[index] > 0) count++;
              return count;
            }), inkAfterUndo, fingerprintBeforeDraw, fingerprintAfterUndo }));
        }
        bugCaptureStage = 'redo annotation';
        await page.getByRole('button', { name: 'Redo', exact: true }).click({ timeout: 5000 });
        const inkAfterRedo = await countInk();
        const fingerprintAfterRedo = await drawingFingerprint();
        if (!inkAfterRedo || fingerprintAfterRedo !== fingerprintAfterDraw) {
          throw new Error('Redo did not restore the exact annotation canvas: '
            + JSON.stringify({ inkAfterDraw, inkAfterRedo, fingerprintAfterDraw, fingerprintAfterRedo }));
        }

        // A long editing session must keep only the most recent 20 full states.
        // Verify the first two of 22 new strokes remain after 20 undos, that
        // the stack is then empty, and that a fresh edit clears the redo stack.
        if (viewport.name === 'phone-390') {
          bugCaptureStage = 'bounded long-session undo and redo';
          const clearHistoryButton = page.getByRole('button', { name: 'Clear', exact: true });
          if (!(await clearHistoryButton.isVisible())) {
            await page.locator('.bug-studio-history-more').click({ timeout: 5000 });
          }
          await clearHistoryButton.click({ timeout: 5000 });
          if (await countInk() !== 0) throw new Error('Clear did not reset the drawing canvas before history-cap testing.');
          const historyGeometry = await page.evaluate(() => {
            const canvas = document.querySelector('.bug-editor-drawing');
            const viewport = document.querySelector('.bug-editor-viewport');
            if (!canvas || !viewport) throw new Error('Long-session drawing geometry is missing.');
            const c = canvas.getBoundingClientRect();
            const v = viewport.getBoundingClientRect();
            const left = Math.max(c.left, v.left);
            const top = Math.max(c.top, v.top);
            const right = Math.min(c.right, v.right);
            const bottom = Math.min(c.bottom, v.bottom);
            return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
          });
          if (historyGeometry.width < 120 || historyGeometry.height < 180) {
            throw new Error('The visible drawing surface is too small for long-session history testing: '
              + JSON.stringify(historyGeometry));
          }
          for (let index = 0; index < 22; index++) {
            const y = historyGeometry.top + historyGeometry.height * (0.08 + index * 0.84 / 21);
            const x1 = historyGeometry.left + historyGeometry.width * 0.12;
            const x2 = historyGeometry.left + historyGeometry.width * 0.78;
            await page.mouse.move(x1, y);
            await page.mouse.down();
            await page.mouse.move(x2, y + 2, { steps: 2 });
            await page.mouse.up();
          }
          const inkAfterLongSession = await countInk();
          if (!inkAfterLongSession) throw new Error('The 22-action drawing session produced no visible annotations.');
          const undoButton = page.getByRole('button', { name: 'Undo', exact: true });
          const redoButton = page.getByRole('button', { name: 'Redo', exact: true });
          for (let index = 0; index < 20; index++) {
            if (await undoButton.isDisabled()) {
              throw new Error('Undo history ended before the configured 20-step limit.');
            }
            await undoButton.click({ timeout: 5000 });
          }
          const inkAfterHistoryLimit = await countInk();
          if (!inkAfterHistoryLimit || !(await undoButton.isDisabled())) {
            throw new Error('Undo history did not stop at 20 steps while retaining the two oldest edits.');
          }
          for (let index = 0; index < 20; index++) {
            if (await redoButton.isDisabled()) throw new Error('Redo history ended before restoring all 20 retained states.');
            await redoButton.click({ timeout: 5000 });
          }
          const inkAfterLongRedo = await countInk();
          if (inkAfterLongRedo !== inkAfterLongSession) {
            throw new Error('Redo did not restore the complete long-session drawing state.');
          }
          await page.mouse.move(historyGeometry.left + historyGeometry.width * 0.2,
            historyGeometry.top + historyGeometry.height * 0.94);
          await page.mouse.down();
          await page.mouse.move(historyGeometry.left + historyGeometry.width * 0.7,
            historyGeometry.top + historyGeometry.height * 0.94, { steps: 2 });
          await page.mouse.up();
          if (!(await redoButton.isDisabled())) {
            throw new Error('A new annotation did not clear the redo stack.');
          }
        }

        bugCaptureStage = 'draw privacy cover';
        if (mobileStudio) await toolGroupToggle('privacy').click({ timeout: 5000 });
        await page.locator('.bug-tool-button[data-tool="cover"]').click({ timeout: 5000 });
        // Selecting Cover changes the help copy and may reflow the workspace.
        // Re-measure the visible drawing area after that layout change instead
        // of reusing the Pen coordinates from the previous viewport geometry.
        await page.waitForTimeout(120);
        const coverGeometry = await page.evaluate(() => {
          const canvas = document.querySelector('.bug-editor-drawing');
          const viewport = document.querySelector('.bug-editor-viewport');
          const stage = document.querySelector('.bug-editor-stage');
          const artboard = document.querySelector('.bug-studio-artboard');
          if (!canvas || !viewport || !stage || !artboard) throw new Error('Cover drawing surface is missing.');
          const c = canvas.getBoundingClientRect();
          const v = viewport.getBoundingClientRect();
          const stageRect = stage.getBoundingClientRect();
          const artboardRect = artboard.getBoundingClientRect();
          const visibleLeft = Math.max(c.left, v.left);
          const visibleTop = Math.max(c.top, v.top);
          const visibleRight = Math.min(c.right, v.right);
          const visibleBottom = Math.min(c.bottom, v.bottom);
          const visibleWidth = Math.max(0, visibleRight - visibleLeft);
          const visibleHeight = Math.max(0, visibleBottom - visibleTop);
          if (visibleWidth < 20 || visibleHeight < 20) {
            throw new Error('Cover surface has no visible drawing area: ' +
              JSON.stringify({ canvas: { x:c.x, y:c.y, width:c.width, height:c.height },
                viewport: { x:v.x, y:v.y, width:v.width, height:v.height } }));
          }
          const x1 = visibleLeft + Math.min(18, visibleWidth / 5);
          const y1 = visibleTop + Math.min(18, visibleHeight / 5);
          const x2 = visibleLeft + Math.min(135, visibleWidth * 0.6);
          const y2 = visibleTop + Math.min(75, visibleHeight * 0.6);
          const centerX = (x1 + x2) / 2;
          const centerY = (y1 + y2) / 2;
          const rotation = Number(artboard.dataset.rotation || 0);
          const displayWidth = rotation === 90 || rotation === 270 ? canvas.height : canvas.width;
          const scale = stageRect.width / Math.max(1, displayWidth);
          const visualX = (centerX - artboardRect.left - artboardRect.width / 2) / scale;
          const visualY = (centerY - artboardRect.top - artboardRect.height / 2) / scale;
          const radians = rotation * Math.PI / 180;
          const cosine = Math.cos(radians), sine = Math.sin(radians);
          let imageX = visualX * cosine + visualY * sine;
          let imageY = -visualX * sine + visualY * cosine;
          if (artboard.dataset.flipX === 'true') imageX = -imageX;
          if (artboard.dataset.flipY === 'true') imageY = -imageY;
          return {
            x1, y1, x2, y2,
            sourceWidth: canvas.width,
            sourceHeight: canvas.height,
            imageX: imageX + canvas.width / 2,
            imageY: imageY + canvas.height / 2,
            rotation,
            flipX: artboard.dataset.flipX === 'true',
            flipY: artboard.dataset.flipY === 'true'
          };
        });
        await page.mouse.move(coverGeometry.x1, coverGeometry.y1);
        await page.mouse.down();
        await page.mouse.move(coverGeometry.x2, coverGeometry.y2, { steps: 5 });
        await page.mouse.up();

        bugCaptureStage = 'draw spotlight focus';
        if (mobileStudio) await toolGroupToggle('focus-frame').click({ timeout: 5000 });
        await page.locator('.bug-tool-button[data-tool="spotlight"]').click({ timeout: 5000 });
        await page.waitForTimeout(120);
        const spotlightGeometry = await page.evaluate(() => {
          const canvas = document.querySelector('.bug-editor-drawing');
          const viewport = document.querySelector('.bug-editor-viewport');
          if (!canvas || !viewport) throw new Error('Spotlight drawing surface is missing.');
          const c = canvas.getBoundingClientRect();
          const v = viewport.getBoundingClientRect();
          const left = Math.max(c.left, v.left);
          const top = Math.max(c.top, v.top);
          const width = Math.max(0, Math.min(c.right, v.right) - left);
          const height = Math.max(0, Math.min(c.bottom, v.bottom) - top);
          if (width < 20 || height < 20) throw new Error('Spotlight has no visible drawing area.');
          return {
            x1: left + Math.min(20, width / 5),
            y1: top + Math.min(20, height / 5),
            x2: left + Math.min(150, width * 0.65),
            y2: top + Math.min(90, height * 0.65)
          };
        });
        await page.mouse.move(spotlightGeometry.x1, spotlightGeometry.y1);
        await page.mouse.down();
        await page.mouse.move(spotlightGeometry.x2, spotlightGeometry.y2, { steps: 5 });
        await page.mouse.up();
        const layerCountAfterSpotlight = Number(await page.locator('.bug-studio-layer-count').textContent());
        if (layerCountAfterSpotlight < 3) throw new Error('Spotlight did not create an editable annotation layer.');

        bugCaptureStage = 'save annotated screenshot';
        const useScreenshotButton = page.getByRole('button', { name: 'Use screenshot', exact: true });
        const saveButtonBounds = await useScreenshotButton.boundingBox();
        const saveButtonHitTest = await page.evaluate(bounds => {
          if (!bounds) return { hit: false, reason: 'Save button has no visible bounds.' };
          const x = bounds.x + bounds.width / 2;
          const y = bounds.y + bounds.height / 2;
          const target = document.elementFromPoint(x, y);
          const button = Array.from(document.querySelectorAll('.bug-studio-actions button'))
            .find(node => node.textContent.trim() === 'Use screenshot');
          const canvas = document.querySelector('.bug-editor-drawing');
          const viewport = document.querySelector('.bug-editor-viewport');
          const rect = node => {
            if (!node) return null;
            const r = node.getBoundingClientRect();
            return { x:r.x, y:r.y, width:r.width, height:r.height, bottom:r.bottom };
          };
          return {
            hit: !!button && !!target && (button === target || button.contains(target)),
            target: target ? target.tagName + (typeof target.className === 'string' ? '.' + target.className.trim().replace(/\\s+/g, '.') : '') : null,
            button: rect(button),
            canvas: rect(canvas),
            viewport: rect(viewport)
          };
        }, saveButtonBounds);
        if (!saveButtonHitTest.hit) {
          throw new Error('Screenshot canvas overlaps or intercepts the Use screenshot action: ' + JSON.stringify(saveButtonHitTest));
        }
        await useScreenshotButton.click({ timeout: 5000 });
        await page.waitForFunction(() => window.__beceBugCaptureTest?.done === true, null, { timeout: 12000 });
        const outcome = await page.evaluate(() => window.__beceBugCaptureTest);
        // This is deliberately a manual file upload. It must not claim to
        // be a capture of the current app page or inherit the page route.
        if (outcome.payload?.screen !== '' || outcome.payload?.route !== '') {
          throw new Error('A manually uploaded image must not be labelled as a captured app screen.');
        }
        if (!outcome.payload?.original || !outcome.payload?.annotated
          || outcome.payload.width !== 320 || outcome.payload.height !== 512) {
          throw new Error('Original and annotated compressed images were not returned correctly.');
        }

        if (!outcome.payload.redactedOriginal || !outcome.payload.originalData) {
          throw new Error('Privacy-cover metadata or original image is missing.');
        }
        const redactionPixel = await page.evaluate(async ({ dataUrl, probe, outputWidth, outputHeight }) => {
          const image = new Image();
          image.src = dataUrl;
          await image.decode();
          const surface = document.createElement('canvas');
          surface.width = image.naturalWidth;
          surface.height = image.naturalHeight;
          const ctx = surface.getContext('2d');
          ctx.drawImage(image, 0, 0);
          const dx = (probe.imageX - probe.sourceWidth / 2) * (probe.flipX ? -1 : 1);
          const dy = (probe.imageY - probe.sourceHeight / 2) * (probe.flipY ? -1 : 1);
          const radians = probe.rotation * Math.PI / 180;
          const cosine = Math.cos(radians), sine = Math.sin(radians);
          const rotatedX = dx * cosine - dy * sine + (probe.rotation % 180 ? probe.sourceHeight : probe.sourceWidth) / 2;
          const rotatedY = dx * sine + dy * cosine + (probe.rotation % 180 ? probe.sourceWidth : probe.sourceHeight) / 2;
          const transformedWidth = probe.rotation % 180 ? probe.sourceHeight : probe.sourceWidth;
          const transformedHeight = probe.rotation % 180 ? probe.sourceWidth : probe.sourceHeight;
          const x = Math.max(0, Math.min(surface.width - 1,
            Math.round(rotatedX * outputWidth / transformedWidth)));
          const y = Math.max(0, Math.min(surface.height - 1,
            Math.round(rotatedY * outputHeight / transformedHeight)));
          const pixel = ctx.getImageData(x, y, 1, 1).data;
          return { x, y, rgba: [...pixel], darkCoverBakedIn: pixel[0] < 85 && pixel[1] < 100 && pixel[2] < 120 };
        }, {
          dataUrl: outcome.payload.originalData,
          probe: coverGeometry,
          outputWidth: outcome.payload.width,
          outputHeight: outcome.payload.height
        });
        if (!redactionPixel.darkCoverBakedIn) {
          throw new Error('Privacy cover was not baked into the unmarked original: ' + JSON.stringify(redactionPixel));
        }

        bugCaptureStage = 'open and navigate saved screenshot viewer';
        await page.evaluate(() => {
          const payload = window.__beceBugCaptureTest.payload;
          window.BeceBugCapture.viewAttachment({
            originalData: payload.originalData,
            annotatedData: payload.annotatedData,
            redactedOriginal: true
          });
        });
        const viewer = page.locator('.bug-image-viewer');
        await viewer.waitFor({ state: 'visible', timeout: 8000 });
        const viewerViewport = page.locator('.bug-image-viewer-viewport');
        const viewerStage = page.locator('.bug-image-viewer-stage');
        const viewerZoomBefore = await viewerStage.evaluate(node => node.style.transform);
        await viewerViewport.evaluate(node => {
          const rect = node.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const send = (type, id, x, y) => node.dispatchEvent(new PointerEvent(type, {
            pointerId: id, pointerType: 'touch', isPrimary: id === 1, button: 0,
            clientX: x, clientY: y, bubbles: true, cancelable: true
          }));
          send('pointerdown', 11, cx - 40, cy);
          send('pointerdown', 12, cx + 40, cy);
          send('pointermove', 11, cx - 60, cy);
          send('pointermove', 12, cx + 60, cy);
          send('pointerup', 11, cx - 60, cy);
          send('pointerup', 12, cx + 60, cy);
        });
        const viewerZoomAfter = await viewerStage.evaluate(node => node.style.transform);
        if (viewerZoomBefore === viewerZoomAfter) throw new Error('Bug screenshot viewer did not support pinch zoom.');

        bugCaptureStage = 'draggable before-and-after comparison';
        const compareButton = viewer.getByRole('button', { name: 'Compare slider', exact: true });
        await compareButton.click({ timeout: 5000 });
        const compareControls = viewer.locator('.bug-viewer-compare-controls');
        const compareWrap = viewer.locator('.bug-image-viewer-compare');
        if (!(await compareControls.isVisible()) || await compareWrap.evaluate(node => node.hidden)) {
          throw new Error('Before-and-after comparison did not open.');
        }
        const compareSlider = viewer.locator('.bug-viewer-compare-slider');
        await compareSlider.evaluate(node => {
          node.value = '72';
          node.dispatchEvent(new Event('input', { bubbles: true }));
        });
        const compareState = await page.evaluate(() => ({
          clipPath: document.querySelector('.bug-image-viewer-compare-original')?.style.clipPath || '',
          divider: document.querySelector('.bug-image-viewer-compare-divider')?.style.left || '',
          label: document.querySelector('.bug-viewer-compare-readout')?.textContent || '',
          originalSource: document.querySelector('.bug-image-viewer-compare-original')?.getAttribute('src') || '',
          markedSource: document.querySelector('.bug-image-viewer-compare-marked')?.getAttribute('src') || ''
        }));
        if (!compareState.clipPath.includes('28%') || compareState.divider !== '72%'
          || compareState.label !== '72% original'
          || !compareState.originalSource.startsWith('data:image/jpeg;base64,')
          || !compareState.markedSource.startsWith('data:image/jpeg;base64,')) {
          throw new Error('Before-and-after divider did not update both screenshot layers: ' + JSON.stringify(compareState));
        }
        await viewer.getByRole('button', { name: /^Original/ }).click({ timeout: 5000 });
        if (await compareControls.isVisible()) throw new Error('Switching to Original did not exit comparison mode.');
        await viewer.getByRole('button', { name: 'Marked-up', exact: true }).click({ timeout: 5000 });

        bugCaptureStage = 'side-by-side screenshot comparison';
        await viewer.getByRole('button', { name: 'Side by side', exact: true }).click({ timeout: 5000 });
        const sideBySide = viewer.locator('.bug-image-viewer-side-by-side');
        if (!(await sideBySide.isVisible()) || await compareControls.isVisible()) {
          throw new Error('Side-by-side comparison did not open.');
        }
        const sideBySideState = await page.evaluate(() => {
          const wrap = document.querySelector('.bug-image-viewer-side-by-side');
          const original = document.querySelector('.bug-image-viewer-side-image');
          const marked = document.querySelectorAll('.bug-image-viewer-side-image')[1];
          const rect = node => node ? node.getBoundingClientRect() : null;
          return {
            panes: document.querySelectorAll('.bug-image-viewer-side-pane').length,
            originalSrc: original && original.getAttribute('src') || '',
            markedSrc: marked && marked.getAttribute('src') || '',
            originalRect: rect(original),
            markedRect: rect(marked),
            stageRect: rect(document.querySelector('.bug-image-viewer-stage')),
            wrapHidden: !wrap || wrap.hidden
          };
        });
        if (sideBySideState.panes !== 2 || sideBySideState.wrapHidden
          || !sideBySideState.originalSrc.startsWith('data:image/jpeg;base64,')
          || !sideBySideState.markedSrc.startsWith('data:image/jpeg;base64,')
          || !sideBySideState.originalRect || !sideBySideState.markedRect
          || sideBySideState.markedRect.x <= sideBySideState.originalRect.x) {
          throw new Error('Side-by-side viewer did not show both screenshot versions in separate panes: ' + JSON.stringify(sideBySideState));
        }
        await viewer.getByRole('button', { name: 'Marked-up', exact: true }).click({ timeout: 5000 });
        if (await sideBySide.isVisible()) throw new Error('Switching back to Marked-up did not close side-by-side view.');

        await viewer.locator('.bug-image-viewer-head button').click();
        await viewer.waitFor({ state: 'detached', timeout: 5000 });

        report.bugCaptureChecks.push({
          viewport: viewport.name, bubblePersisted, annotationTools: requiredTools,
          pointerDrawing: true, pan: transformBeforePan !== transformAfterPan,
          pinchZoom: transformBeforePinch !== transformAfterPinch,
          viewerPinchZoom: viewerZoomBefore !== viewerZoomAfter,
          liveCurrentScreenCaptureDisabled: liveCaptureDisabledPassed,
          undo: inkAfterUndo === 0, redo: inkAfterRedo > 0,
          privacyCoverAppliedToOriginal: redactionPixel,
          imagePayload: {
            screen: outcome.payload.screen,
            route: outcome.payload.route,
            redactedOriginal: outcome.payload.redactedOriginal,
            width: outcome.payload.width,
            height: outcome.payload.height,
          },
        });
        console.log('Manual screenshot upload/editor interaction passed — ' + viewport.name);
      } catch (error) {
        report.failures.push(viewport.name + '/bug-capture [' + bugCaptureStage + ']: ' + String(error));
      }

      await context.close();
    }

    // Exercise the private, offline Screenshot Studio project library without
    // touching a Firebase player account. Firebase SDK loading is stubbed in this
    // isolated browser context; the editor must use its device-guest project space.
    {
      const projectContext = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
        acceptDownloads: true,
      });
      const projectPage = await projectContext.newPage();
      projectPage.on('pageerror', error => report.pageErrors.push({
        viewport: 'project-library-phone-390', message: String(error), stack: error.stack || '',
      }));
      projectPage.on('console', message => {
        if (message.type() === 'error') report.consoleErrors.push({
          viewport: 'project-library-phone-390', message: message.text().slice(0, 500),
        });
      });
      try {
        await projectPage.route('https://www.gstatic.com/firebasejs/**', route =>
          route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
        await projectPage.goto(BASE + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await projectPage.waitForFunction(() => window.BeceBugCapture
          && typeof window.BeceBugCapture.editFile === 'function', null, { timeout: 30000 });
        await projectPage.evaluate(() => {
          // Isolate IndexedDB projects from real player identities in this QA page.
          window.firebase = null;
          const canvas = document.createElement('canvas');
          canvas.width = 640;
          canvas.height = 400;
          const context = canvas.getContext('2d');
          context.fillStyle = '#eef2f7';
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.fillStyle = '#2563eb';
          context.fillRect(30, 30, 120, 70);
          const data = canvas.toDataURL('image/png');
          const bytes = Uint8Array.from(atob(data.split(',')[1]), character => character.charCodeAt(0));
          const file = new File([bytes], 'local-project-qa.png', { type: 'image/png' });
          window.BeceBugCapture.editFile(file, () => {}, () => {});
        });
        await projectPage.locator('.bug-editor-overlay').waitFor({ state: 'visible', timeout: 10000 });
        const projectsButton = projectPage.getByRole('button', { name: 'Open saved screenshots' });
        await projectsButton.click({ timeout: 5000 });
        await projectPage.locator('.bug-project-library-overlay').waitFor({ state: 'visible', timeout: 5000 });
        const emptyLibrary = await projectPage.locator('.bug-project-library-card > .bug-project-library-list .bug-project-library-empty').textContent();
        // Verify the current signed-out privacy promise now that revocable links are implemented.
        const cloudDetails = projectPage.locator('.bug-project-cloud-details');
        if (await cloudDetails.getAttribute('open') !== null) {
          throw new Error('Backup and sharing options should stay closed until a player asks for them.');
        }
        await cloudDetails.locator('summary').click();
        const projectNameField = projectPage.locator('.bug-project-save-row input[aria-label="Project name"]');
        await projectNameField.waitFor({ state: 'visible', timeout: 3000 });
        await projectNameField.focus();
        await projectPage.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Project name',
          null, { timeout: 3000 });
        const libraryClose = projectPage.getByRole('button', { name: 'Close saved screenshots' });
        await libraryClose.focus();
        await projectPage.keyboard.press('Shift+Tab');
        const focusWrappedBackward = await projectPage.evaluate(() => {
          const dialog = document.querySelector('.bug-project-library-overlay');
          const target = document.activeElement;
          return !!dialog && dialog.contains(target) && target.tagName.toLowerCase() === 'summary';
        });
        if (!focusWrappedBackward) throw new Error('Shift+Tab from the first library control did not remain inside the dialog.');
        await projectPage.keyboard.press('Tab');
        if (!(await libraryClose.evaluate(node => document.activeElement === node))) {
          throw new Error('Tab from the final library control did not wrap to the Close button.');
        }
        const signedOutCloudInfo = await projectPage.locator('.bug-project-cloud-panel .bug-project-library-notice').textContent();
        if (!emptyLibrary || !emptyLibrary.includes('Your saved screenshots will appear here')) {
          throw new Error('A fresh local project library should start empty: ' + String(emptyLibrary));
        }
        if (!signedOutCloudInfo
          || !signedOutCloudInfo.includes('Sign in to your BECE Hub account')
          || !signedOutCloudInfo.includes('stay on this device')
          || !signedOutCloudInfo.includes('not uploaded or shared')
          || !signedOutCloudInfo.includes('revocable share links')) {
          throw new Error('The signed-out cloud panel did not explain its sign-in requirement and local-only project boundary.');
        }
        await libraryClose.click();
        if (!(await projectsButton.evaluate(node => document.activeElement === node))) {
          throw new Error('Closing the saved screenshots window did not return focus to its opener.');
        }
        await projectsButton.click({ timeout: 5000 });
        await projectPage.locator('.bug-project-library-overlay').waitFor({ state: 'visible', timeout: 5000 });
        // Dismiss the reopened library before drawing on the canvas.
        await projectPage.getByRole('button', { name: 'Close saved screenshots' }).click({ timeout: 5000 });
        await projectPage.locator('.bug-project-library-overlay').waitFor({ state: 'detached', timeout: 5000 });
        const pen = projectPage.locator('.bug-tool-button[data-tool="pen"]');
        await pen.click({ timeout: 5000 });
        const drawOnCanvas = async (offset = 0) => {
          const area = await projectPage.evaluate(() => {
            const canvas = document.querySelector('.bug-editor-drawing');
            const viewport = document.querySelector('.bug-editor-viewport');
            if (!canvas || !viewport) throw new Error('Project test drawing surface is missing.');
            const c = canvas.getBoundingClientRect();
            const v = viewport.getBoundingClientRect();
            const left = Math.max(c.left, v.left);
            const top = Math.max(c.top, v.top);
            const right = Math.min(c.right, v.right);
            const bottom = Math.min(c.bottom, v.bottom);
            if (right - left < 60 || bottom - top < 40) {
              throw new Error('Project test drawing surface is not visible: ' + JSON.stringify({ c, v }));
            }
            return { x: left + (right - left) * 0.25, y: top + (bottom - top) * 0.35 };
          });
          await projectPage.mouse.move(area.x, area.y + offset);
          await projectPage.mouse.down();
          await projectPage.mouse.move(area.x + 65, area.y + 45 + offset, { steps: 6 });
          await projectPage.mouse.up();
          await projectPage.waitForTimeout(1000);
        };
        await drawOnCanvas();
        await projectsButton.click({ timeout: 5000 });
        await projectPage.locator('.bug-project-library-row').first().waitFor({ state: 'visible', timeout: 8000 });
        let projectRows = projectPage.locator('.bug-project-library-row');
        if (await projectRows.count() !== 1
          || !(await projectRows.first().textContent()).includes('Auto-saved draft')) {
          throw new Error('The edited screenshot was not saved as a private automatic draft.');
        }
        await projectRows.first().getByRole('button', { name: 'Open', exact: true }).click();
        await projectPage.locator('.bug-studio-layer-count').waitFor({ state: 'visible', timeout: 8000 });
        await projectPage.waitForFunction(() =>
          Number(document.querySelector('.bug-studio-layer-count')?.textContent || 0) === 1,
          null, { timeout: 8000 });
        const firstLayerInk = await projectPage.locator('.bug-editor-drawing').evaluate(canvas => {
          const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
          let count = 0;
          for (let index = 3; index < pixels.length; index += 4) if (pixels[index] > 0) count++;
          return count;
        });
        if (!firstLayerInk) throw new Error('Reopening the automatic draft did not restore its editable drawing.');
        await projectsButton.click({ timeout: 5000 });
        await projectPage.locator('.bug-project-save-row input[aria-label="Project name"]').fill('QA local project');
        await projectPage.getByRole('button', { name: 'Save project', exact: true }).click({ timeout: 5000 });
        await projectPage.waitForFunction(() =>
          Array.from(document.querySelectorAll('.bug-project-library-details span'))
            .some(node => node.textContent.includes('Saved · v1')),
          null, { timeout: 8000 });
        await projectPage.locator('.bug-project-library-head button').click();
        await pen.click({ timeout: 5000 });
        await drawOnCanvas(24);
        await projectsButton.click({ timeout: 5000 });
        await projectPage.waitForFunction(() => document.querySelectorAll('.bug-project-library-row').length === 2,
          null, { timeout: 8000 });
        const versionedRows = await projectPage.locator('.bug-project-library-details').allTextContents();
        if (!versionedRows.some(text => text.includes('Saved · v1'))
          || !versionedRows.some(text => text.includes('Auto-saved draft'))) {
          throw new Error('Editing a saved project must preserve its manual version and create a separate draft: ' + JSON.stringify(versionedRows));
        }
        const downloadPromise = projectPage.waitForEvent('download', { timeout: 8000 });
        await projectPage.locator('.bug-project-file-details > summary').click({ timeout: 5000 });
        await projectPage.getByRole('button', { name: 'Export project', exact: true }).click({ timeout: 5000 });
        const projectDownload = await downloadPromise;
        const projectFilePath = await projectDownload.path();
        if (!projectDownload.suggestedFilename().endsWith('.beceproject') || !projectFilePath) {
          throw new Error('Editable project export did not create a .beceproject file.');
        }
        const importInput = projectPage.locator('.bug-project-library-actions input[type="file"]');
        await importInput.setInputFiles(projectFilePath);
        await projectPage.locator('.bug-project-library-overlay').waitFor({ state: 'detached', timeout: 8000 });
        await projectPage.locator('.bug-editor-overlay').waitFor({ state: 'visible', timeout: 8000 });
        await projectsButton.click({ timeout: 5000 });
        await projectPage.waitForFunction(() =>
          document.querySelectorAll('.bug-project-library-row').length === 3,
          null, { timeout: 8000 });
        projectRows = projectPage.locator('.bug-project-library-row');
        if (!(await projectRows.allTextContents()).some(text => text.includes('Saved · v1'))) {
          throw new Error('The imported editable project did not appear in the current device library.');
        }

        // A different player UID on this browser must see a separate private library.
        await projectPage.evaluate(() => {
          window.firebase = { auth: () => ({ currentUser: { uid: 'qa-isolated-other-player' } }) };
        });
        await projectPage.locator('.bug-project-library-head button').click();
        await projectsButton.click({ timeout: 5000 });
        const otherPlayerLocalLibrary = projectPage.locator('.bug-project-local-list');
        await otherPlayerLocalLibrary.locator('.bug-project-library-empty').waitFor({ state: 'visible', timeout: 5000 });
        const otherPlayerLibrary = await otherPlayerLocalLibrary.locator('.bug-project-library-empty').textContent();
        const otherPlayerProjectCount = await otherPlayerLocalLibrary.locator('.bug-project-library-row').count();
        if (!otherPlayerLibrary || !otherPlayerLibrary.includes('Your saved screenshots will appear here') || otherPlayerProjectCount !== 0) {
          throw new Error('A different player UID could see another player’s local screenshot projects.');
        }
        await projectPage.locator('.bug-project-library-head button').click();
        await projectPage.evaluate(() => { window.firebase = null; });
        await projectsButton.click({ timeout: 5000 });
        await projectPage.waitForFunction(() => document.querySelectorAll('.bug-project-library-row').length === 3,
          null, { timeout: 8000 });
        projectRows = projectPage.locator('.bug-project-library-row');

        // Simulate a second tab committing a newer revision of the autosaved draft.
        const draftRow = projectRows.filter({ hasText: 'Auto-saved draft' }).first();
        if (await draftRow.count() !== 1) throw new Error('The local draft required for conflict testing is missing.');
        const staleDraftId = await draftRow.getAttribute('data-project-id');
        if (!staleDraftId) throw new Error('The saved draft does not expose its project-record ID to the test.');
        await draftRow.getByRole('button', { name: 'Open', exact: true }).click();
        await projectPage.locator('.bug-editor-overlay').waitFor({ state: 'visible', timeout: 8000 });
        await projectPage.evaluate(async id => {
          const database = await new Promise((resolve, reject) => {
            const request = indexedDB.open('bece-hub-screenshot-projects', 1);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error || new Error('Could not open the QA project database.'));
          });
          try {
            await new Promise((resolve, reject) => {
              const transaction = database.transaction('projects', 'readwrite');
              const store = transaction.objectStore('projects');
              const request = store.get(id);
              request.onsuccess = () => {
                const record = request.result;
                if (!record) {
                  transaction.abort();
                  reject(new Error('The project record disappeared during the conflict test.'));
                  return;
                }
                record.revisionToken = 'rev-simulated-second-tab-token';
                record.updatedAt = Date.now() + 50000;
                store.put(record);
              };
              transaction.oncomplete = resolve;
              transaction.onerror = () => reject(transaction.error || new Error('The simulated second-tab update failed.'));
              transaction.onabort = () => reject(transaction.error || new Error('The simulated second-tab update was aborted.'));
            });
          } finally {
            database.close();
          }
        }, staleDraftId);
        await pen.click({ timeout: 5000 });
        await drawOnCanvas(52);
        await projectPage.waitForFunction(() =>
          (document.querySelector('.bug-studio-note')?.textContent || '').includes('changed in another tab'),
          null, { timeout: 8000 });
        await projectsButton.click({ timeout: 5000 });
        projectPage.on('dialog', dialog => dialog.accept());
        await projectPage.locator('.bug-project-save-row input[aria-label="Project name"]').fill('QA conflict recovery');
        await projectPage.getByRole('button', { name: 'Save project', exact: true }).click({ timeout: 5000 });
        await projectPage.waitForFunction(() =>
          Array.from(document.querySelectorAll('.bug-project-library-details span'))
            .some(node => node.textContent.includes('Saved · v2')),
          null, { timeout: 8000 });
        const secondTabStillWon = await projectPage.evaluate(async id => {
          const database = await new Promise((resolve, reject) => {
            const request = indexedDB.open('bece-hub-screenshot-projects', 1);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          try {
            return await new Promise((resolve, reject) => {
              const transaction = database.transaction('projects', 'readonly');
              const request = transaction.objectStore('projects').get(id);
              request.onsuccess = () => resolve(request.result?.revisionToken === 'rev-simulated-second-tab-token');
              request.onerror = () => reject(request.error);
            });
          } finally {
            database.close();
          }
        }, staleDraftId);
        if (!secondTabStillWon) {
          throw new Error('The stale editor overwrote the newer revision written by the simulated second tab.');
        }
        report.screenshotProjectChecks.push({
          viewport: 'phone-390',
          emptyLibrary: true,
          autosavedDraft: true,
          reopenedEditableLayer: true,
          numberedManualVersion: true,
          editPreservesPreviousVersion: true,
          editableProjectExport: true,
          projectImport: true,
          playerLibraryIsolation: true,
          concurrentRevisionConflictDetected: true,
          conflictingEditsSavedAsSeparateVersion: true,
          newerTabRevisionPreserved: true,
        });
        console.log('Screenshot project library passed — phone-390');
      } catch (error) {
        report.failures.push('phone-390/project-library: ' + String(error));
      } finally {
        await projectContext.close();
      }
    }

    // Ensure privacy masks, image adjustments and rotation survive a project
    // save/reopen cycle and are still baked into the privacy-safe report original.
    {
      const privacyContext = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      const privacyPage = await privacyContext.newPage();
      privacyPage.on('pageerror', error => report.pageErrors.push({
        viewport: 'project-privacy-phone-390', message: String(error), stack: error.stack || '',
      }));
      try {
        await privacyPage.route('https://www.gstatic.com/firebasejs/**', route =>
          route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
        await privacyPage.goto(BASE + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await privacyPage.waitForFunction(() => window.BeceBugCapture
          && typeof window.BeceBugCapture.editFile === 'function', null, { timeout: 30000 });
        await privacyPage.evaluate(() => {
          window.firebase = null;
          const canvas = document.createElement('canvas');
          canvas.width = 640;
          canvas.height = 400;
          const context = canvas.getContext('2d');
          context.fillStyle = '#f7f7f7';
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.fillStyle = '#ef4444';
          context.fillRect(220, 120, 200, 160);
          const data = canvas.toDataURL('image/png');
          const bytes = Uint8Array.from(atob(data.split(',')[1]), character => character.charCodeAt(0));
          window.__privacyProjectResult = null;
          const file = new File([bytes], 'privacy-project-qa.png', { type: 'image/png' });
          window.BeceBugCapture.editFile(file, result => {
            window.__privacyProjectResult = {
              originalData: result.originalData,
              annotatedData: result.annotatedData,
              redactedOriginal: result.redactedOriginal,
            };
          }, () => {});
        });
        await privacyPage.locator('.bug-editor-overlay').waitFor({ state: 'visible', timeout: 10000 });
        await privacyPage.locator('.bug-studio-tool-group[data-group="privacy"] .bug-studio-tool-group-toggle').click({ timeout: 5000 });
        await privacyPage.locator('.bug-tool-button[data-tool="cover"]').click({ timeout: 5000 });
        const coverArea = await privacyPage.evaluate(() => {
          const canvas = document.querySelector('.bug-editor-drawing');
          const viewport = document.querySelector('.bug-editor-viewport');
          if (!canvas || !viewport) throw new Error('Privacy project canvas is missing.');
          const c = canvas.getBoundingClientRect(), v = viewport.getBoundingClientRect();
          const left = Math.max(c.left, v.left), top = Math.max(c.top, v.top);
          const width = Math.min(c.right, v.right) - left;
          const height = Math.min(c.bottom, v.bottom) - top;
          if (width < 60 || height < 40) throw new Error('Privacy project canvas is not visible.');
          return {
            x1: left + width * 0.32, y1: top + height * 0.32,
            x2: left + width * 0.68, y2: top + height * 0.68,
          };
        });
        await privacyPage.mouse.move(coverArea.x1, coverArea.y1);
        await privacyPage.mouse.down();
        await privacyPage.mouse.move(coverArea.x2, coverArea.y2, { steps: 6 });
        await privacyPage.mouse.up();
        await privacyPage.waitForFunction(() =>
          Number(document.querySelector('.bug-studio-layer-count')?.textContent || 0) === 1,
          null, { timeout: 5000 });
        const lockedMaskCount = await privacyPage.locator('.bug-studio-layer-action[title="Privacy layers are locked on"]').count();
        if (lockedMaskCount !== 1) throw new Error('Privacy cover should remain locked on as a protected editable layer.');

        // On phones, image tools are intentionally tucked under the compact History > More drawer.
        await privacyPage.locator('.bug-studio-history-more').click({ timeout: 5000 });
        await privacyPage.getByRole('button', { name: 'Adjust image', exact: true }).click({ timeout: 5000 });
        await privacyPage.getByRole('button', { name: 'Rotate +90°', exact: true }).click({ timeout: 5000 });
        await privacyPage.locator('input[aria-label="Image brightness"]').evaluate(input => {
          input.value = '120';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await privacyPage.locator('input[aria-label="Image contrast"]').evaluate(input => {
          input.value = '110';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        const beforeSaveAdjustments = await privacyPage.evaluate(() => ({
          brightnessInput: document.querySelector('input[aria-label="Image brightness"]')?.value,
          contrastInput: document.querySelector('input[aria-label="Image contrast"]')?.value,
          previewFilter: document.querySelector('.bug-editor-image')?.style.filter,
        }));
        if (beforeSaveAdjustments.brightnessInput !== '120'
          || beforeSaveAdjustments.contrastInput !== '110'
          || !/brightness\(120%\)/.test(beforeSaveAdjustments.previewFilter)
          || !/contrast\(110%\)/.test(beforeSaveAdjustments.previewFilter)) {
          throw new Error('Image adjustment controls did not update the preview before saving: ' + JSON.stringify(beforeSaveAdjustments));
        }
        await privacyPage.locator('.bug-studio-projects-button').click({ timeout: 5000 });
        await privacyPage.locator('.bug-project-save-row input[aria-label="Project name"]').fill('Privacy and adjustments QA');
        await privacyPage.getByRole('button', { name: 'Save project', exact: true }).click({ timeout: 5000 });
        await privacyPage.waitForFunction(() =>
          Array.from(document.querySelectorAll('.bug-project-library-details span'))
            .some(node => node.textContent.includes('Saved · v1')),
          null, { timeout: 8000 });
        await privacyPage.locator('.bug-project-library-head button').click();
        await privacyPage.getByRole('button', { name: 'Close screenshot editor', exact: true }).click({ timeout: 5000 });
        await privacyPage.locator('.bug-editor-overlay').waitFor({ state: 'detached', timeout: 8000 });

        await privacyPage.evaluate(() => {
          const canvas = document.createElement('canvas');
          canvas.width = 640; canvas.height = 400;
          const context = canvas.getContext('2d');
          context.fillStyle = '#f7f7f7'; context.fillRect(0, 0, 640, 400);
          context.fillStyle = '#ef4444'; context.fillRect(220, 120, 200, 160);
          const data = canvas.toDataURL('image/png');
          const bytes = Uint8Array.from(atob(data.split(',')[1]), character => character.charCodeAt(0));
          const file = new File([bytes], 'privacy-project-reopen-qa.png', { type: 'image/png' });
          window.BeceBugCapture.editFile(file, result => {
            window.__privacyProjectResult = {
              originalData: result.originalData,
              annotatedData: result.annotatedData,
              redactedOriginal: result.redactedOriginal,
            };
          }, () => {});
        });
        await privacyPage.locator('.bug-editor-overlay').waitFor({ state: 'visible', timeout: 10000 });
        await privacyPage.locator('.bug-studio-projects-button').click({ timeout: 5000 });
        const savedPrivacyRow = privacyPage.locator('.bug-project-library-row').filter({ hasText: 'Privacy and adjustments QA' });
        await savedPrivacyRow.waitFor({ state: 'visible', timeout: 8000 });
        await savedPrivacyRow.getByRole('button', { name: 'Open', exact: true }).click({ timeout: 5000 });
        await privacyPage.locator('.bug-editor-overlay').waitFor({ state: 'visible', timeout: 8000 });
        const restored = await privacyPage.evaluate(() => {
          const artboard = document.querySelector('.bug-studio-artboard');
          const image = document.querySelector('.bug-editor-image');
          const brightness = document.querySelector('input[aria-label="Image brightness"]');
          const contrast = document.querySelector('input[aria-label="Image contrast"]');
          return {
            rotation: artboard && artboard.dataset.rotation,
            brightness: image && getComputedStyle(image).filter,
            styleFilter: image && image.style.filter,
            brightnessInput: brightness && brightness.value,
            contrastInput: contrast && contrast.value,
            layerCount: Number(document.querySelector('.bug-studio-layer-count')?.textContent || 0),
            lockedMaskCount: document.querySelectorAll('.bug-studio-layer-action[title="Privacy layers are locked on"]').length,
          };
        });
        if (restored.rotation !== '90'
          || restored.brightnessInput !== '120' || restored.contrastInput !== '110'
          || !/brightness\(120%\)/.test(restored.styleFilter)
          || !/contrast\(110%\)/.test(restored.styleFilter)
          || restored.layerCount !== 1 || restored.lockedMaskCount !== 1) {
          throw new Error('Project reopen did not restore the privacy mask and image edits: ' + JSON.stringify(restored));
        }
        await privacyPage.getByRole('button', { name: 'Use screenshot', exact: true }).click({ timeout: 5000 });
        await privacyPage.waitForFunction(() => !!window.__privacyProjectResult?.originalData, null, { timeout: 15000 });
        const redaction = await privacyPage.evaluate(async () => {
          const result = window.__privacyProjectResult;
          const image = new Image();
          image.src = result.originalData;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
          const context = canvas.getContext('2d');
          context.drawImage(image, 0, 0);
          const pixel = context.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data;
          return {
            flag: result.redactedOriginal === true,
            center: [pixel[0], pixel[1], pixel[2]],
          };
        });
        if (!redaction.flag || redaction.center[0] > 80 || redaction.center[1] > 80 || redaction.center[2] > 80) {
          throw new Error('Privacy mask was not baked into the privacy-safe original after project reopen: ' + JSON.stringify(redaction));
        }
        report.screenshotProjectChecks.push({
          viewport: 'phone-390',
          privacyMaskReopenedAsEditableLockedLayer: true,
          rotationAndFiltersRestored: true,
          privacyMaskBakedIntoSafeOriginalAfterReopen: true,
        });
        console.log('Screenshot project privacy recovery passed — phone-390');
      } catch (error) {
        report.failures.push('phone-390/project-privacy-recovery: ' + String(error));
      } finally {
        await privacyContext.close();
      }
    }

    // Verify built-in reusable annotation templates in a non-Owner browser.
    // This isolates the template picker from all live player accounts and shared data.
    {
      const templateContext = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      const templatePage = await templateContext.newPage();
      templatePage.on('pageerror', error => report.pageErrors.push({
        viewport: 'template-library-phone-390', message: String(error), stack: error.stack || '',
      }));
      try {
        await templatePage.route('https://www.gstatic.com/firebasejs/**', route =>
          route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
        await templatePage.goto(BASE + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await templatePage.waitForFunction(() => window.BeceBugCapture
          && typeof window.BeceBugCapture.editFile === 'function', null, { timeout: 30000 });
        await templatePage.evaluate(() => {
          window.firebase = null;
          if (typeof S !== 'undefined') {
            S.db = null;
            S.uid = '';
            S.isOwner = false;
          }
          const canvas = document.createElement('canvas');
          canvas.width = 640;
          canvas.height = 400;
          const context = canvas.getContext('2d');
          context.fillStyle = '#f0f4f8';
          context.fillRect(0, 0, 640, 400);
          const data = canvas.toDataURL('image/png');
          const bytes = Uint8Array.from(atob(data.split(',')[1]), character => character.charCodeAt(0));
          const file = new File([bytes], 'builtin-templates-qa.png', { type: 'image/png' });
          window.BeceBugCapture.editFile(file, () => {}, () => {});
        });
        await templatePage.locator('.bug-editor-overlay').waitFor({ state: 'visible', timeout: 10000 });
        const templatesButton = templatePage.getByRole('button', { name: 'Open screenshot templates' });
        await templatesButton.click({ timeout: 5000 });
        await templatePage.locator('.bug-template-library-row').first().waitFor({ state: 'visible', timeout: 5000 });
        if (await templatePage.locator('.bug-template-library-row').count() !== 3) {
          throw new Error('A non-Owner library should show the three built-in templates only.');
        }
        if (await templatePage.locator('.bug-template-save-button').count() !== 0) {
          throw new Error('A non-Owner should not see the shared-template publishing control.');
        }
        const applyBuiltIn = async name => {
          const row = templatePage.locator('.bug-template-library-row').filter({ hasText: name });
          await row.getByRole('button', { name: 'Apply', exact: true }).click({ timeout: 5000 });
          await templatePage.locator('.bug-template-library-overlay').waitFor({ state: 'detached', timeout: 5000 });
        };
        await applyBuiltIn('Highlight a problem');
        let layerCount = Number(await templatePage.locator('.bug-studio-layer-count').textContent());
        if (layerCount !== 3) throw new Error('The problem highlight template should add three editable layers.');
        await templatesButton.click({ timeout: 5000 });
        await applyBuiltIn('Step by step');
        layerCount = Number(await templatePage.locator('.bug-studio-layer-count').textContent());
        if (layerCount !== 9) throw new Error('The step-by-step template should add six layers without replacing existing ones.');
        await templatesButton.click({ timeout: 5000 });
        await applyBuiltIn('Focus area');
        layerCount = Number(await templatePage.locator('.bug-studio-layer-count').textContent());
        if (layerCount !== 10) throw new Error('The focus template should add one editable spotlight layer.');
        const privacyLayerCount = await templatePage.locator('.bug-studio-layer-action[title="Privacy layers are locked on"]').count();
        if (privacyLayerCount !== 0) throw new Error('Built-in reusable templates must not apply privacy masks to unrelated screenshots.');
        report.screenshotTemplateChecks.push({
          viewport: 'phone-390',
          threeBuiltInsAvailable: true,
          problemHighlightAddsEditableLayers: true,
          stepByStepAddsEditableLayers: true,
          focusAreaAddsEditableSpotlight: true,
          templatesApplyAdditively: true,
          privacyMasksExcluded: true,
          ownerPublishingControlHiddenForPlayer: true,
        });
        console.log('Screenshot template library passed — phone-390');
      } catch (error) {
        report.failures.push('phone-390/template-library: ' + String(error));
      } finally {
        await templateContext.close();
      }
    }

    // Verify the Owner publishing flow with an isolated role and mock Firestore
    // client. No Firebase account or live document is created by this browser test.
    {
      const ownerTemplateContext = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      const ownerTemplatePage = await ownerTemplateContext.newPage();
      ownerTemplatePage.on('pageerror', error => report.pageErrors.push({
        viewport: 'owner-template-mock-phone-390', message: String(error), stack: error.stack || '',
      }));
      try {
        await ownerTemplatePage.route('https://www.gstatic.com/firebasejs/**', route =>
          route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
        await ownerTemplatePage.goto(BASE + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await ownerTemplatePage.waitForFunction(() => window.BeceBugCapture
          && typeof window.BeceBugCapture.editFile === 'function', null, { timeout: 30000 });
        await ownerTemplatePage.evaluate(() => {
          window.firebase = null;
          if (typeof S !== 'undefined') {
            S.db = null;
            S.uid = '';
            S.isOwner = false;
          }
          const canvas = document.createElement('canvas');
          canvas.width = 640;
          canvas.height = 400;
          const context = canvas.getContext('2d');
          context.fillStyle = '#f0f4f8';
          context.fillRect(0, 0, 640, 400);
          const data = canvas.toDataURL('image/png');
          const bytes = Uint8Array.from(atob(data.split(',')[1]), character => character.charCodeAt(0));
          const file = new File([bytes], 'owner-template-mock-qa.png', { type: 'image/png' });
          window.BeceBugCapture.editFile(file, () => {}, () => {});
        });
        await ownerTemplatePage.locator('.bug-editor-overlay').waitFor({ state: 'visible', timeout: 10000 });
        await ownerTemplatePage.getByRole('button', { name: 'Open screenshot templates' }).click({ timeout: 5000 });
        await ownerTemplatePage.locator('.bug-template-library-row').first().waitFor({ state: 'visible', timeout: 5000 });
        const firstBuiltIn = ownerTemplatePage.locator('.bug-template-library-row').filter({ hasText: 'Highlight a problem' });
        await firstBuiltIn.getByRole('button', { name: 'Apply', exact: true }).click({ timeout: 5000 });
        await ownerTemplatePage.locator('.bug-template-library-overlay').waitFor({ state: 'detached', timeout: 5000 });
        await ownerTemplatePage.evaluate(() => {
          window.__ownerTemplateWrites = [];
          window.__mockOwnerTemplates = [];
          const mockCollection = {
            where() { return this; },
            limit() { return this; },
            get: async () => ({
              forEach(callback) {
                window.__mockOwnerTemplates.forEach(record => callback({
                  id: record.id,
                  data: () => record.data
                }));
              }
            }),
            add: async data => {
              window.__ownerTemplateWrites.push({
                collection: 'screenshotTemplates',
                data: JSON.parse(JSON.stringify(data, (key, value) => value && value.__serverTimestamp === true ? 'SERVER_TIMESTAMP_FIXTURE' : value))
              });
              window.__mockOwnerTemplates.push({ id: 'mock-owner-template-1', data: { ...data } });
              return { id: 'mock-owner-template-1' };
            },
            doc: id => ({
              update: async data => {
                window.__ownerTemplateWrites.push({ id, update: data });
                const record = window.__mockOwnerTemplates.find(item => item.id === id);
                if (record) Object.assign(record.data, data);
              },
              delete: async () => {
                window.__ownerTemplateWrites.push({ id, deleted: true });
                window.__mockOwnerTemplates = window.__mockOwnerTemplates.filter(item => item.id !== id);
              }
            })
          };
          window.__mockOwnerDb = { collection: name => {
            if (name !== 'screenshotTemplates') throw new Error('Unexpected mock collection: ' + name);
            return mockCollection;
          }};
          window.BECE_STAFF_CONTEXT = () => ({
            db: window.__mockOwnerDb,
            uid: 'isolated-owner-role-fixture',
            isOwner: true
          });
          window.firebase = {
            firestore: {
              FieldValue: {
                serverTimestamp: () => ({ __serverTimestamp: true })
              }
            }
          };
        });
        await ownerTemplatePage.getByRole('button', { name: 'Open screenshot templates' }).click({ timeout: 5000 });
        const saveOwnerTemplate = ownerTemplatePage.getByRole('button', { name: 'Share template with players', exact: true });
        await saveOwnerTemplate.waitFor({ state: 'visible', timeout: 5000 });
        if (await saveOwnerTemplate.isDisabled()) throw new Error('An active isolated Owner fixture should be able to publish a template.');
        const promptValues = ['QA reusable template', 'Reusable annotation data only.'];
        ownerTemplatePage.on('dialog', async dialog => {
          if (dialog.type() === 'prompt') await dialog.accept(promptValues.shift() || 'QA template');
          else await dialog.accept();
        });
        await saveOwnerTemplate.click({ timeout: 5000 });
        await ownerTemplatePage.waitForFunction(() =>
          Array.isArray(window.__ownerTemplateWrites) && window.__ownerTemplateWrites.some(item => item.collection === 'screenshotTemplates'),
          null, { timeout: 8000 });
        const savedTemplate = await ownerTemplatePage.evaluate(() => {
          const item = window.__ownerTemplateWrites.find(entry => entry.collection === 'screenshotTemplates');
          return item && {
            keys: Object.keys(item.data).sort(),
            name: item.data.name,
            active: item.data.active,
            createdAt: item.data.createdAt,
            updatedAt: item.data.updatedAt,
            layers: JSON.parse(item.data.layersJson || '[]')
          };
        });
        const expectedKeys = ['active', 'createdAt', 'description', 'layersJson', 'name', 'updatedAt'].sort();
        if (!savedTemplate || JSON.stringify(savedTemplate.keys) !== JSON.stringify(expectedKeys)
          || savedTemplate.name !== 'QA reusable template' || savedTemplate.active !== true
          || savedTemplate.createdAt !== 'SERVER_TIMESTAMP_FIXTURE'
          || savedTemplate.updatedAt !== 'SERVER_TIMESTAMP_FIXTURE'
          || !Array.isArray(savedTemplate.layers) || !savedTemplate.layers.length
          || savedTemplate.layers.some(layer => ['cover', 'blur', 'pixelate', 'crop', 'eraser'].includes(layer.tool))) {
          throw new Error('Owner template publishing did not create a bounded annotation-only document: ' + JSON.stringify(savedTemplate));
        }
        const ownerTemplateRow = ownerTemplatePage.locator('.bug-template-library-row').filter({ hasText: 'QA reusable template' });
        await ownerTemplateRow.waitFor({ state: 'visible', timeout: 5000 });
        await ownerTemplateRow.getByRole('button', { name: 'Unpublish', exact: true }).click({ timeout: 5000 });
        await ownerTemplateRow.getByRole('button', { name: 'Publish', exact: true }).waitFor({ state: 'visible', timeout: 5000 });
        await ownerTemplateRow.getByRole('button', { name: 'Publish', exact: true }).click({ timeout: 5000 });
        await ownerTemplateRow.getByRole('button', { name: 'Unpublish', exact: true }).waitFor({ state: 'visible', timeout: 5000 });
        // The page-level dialog handler above already accepts the delete confirmation.
        await ownerTemplateRow.getByRole('button', { name: 'Delete', exact: true }).click({ timeout: 5000 });
        await ownerTemplateRow.waitFor({ state: 'detached', timeout: 5000 });
        const ownerLifecycle = await ownerTemplatePage.evaluate(() => ({
          unpublishRecorded: window.__ownerTemplateWrites.some(item => item.id === 'mock-owner-template-1' && item.update?.active === false),
          republishRecorded: window.__ownerTemplateWrites.some(item => item.id === 'mock-owner-template-1' && item.update?.active === true),
          deleteRecorded: window.__ownerTemplateWrites.some(item => item.id === 'mock-owner-template-1' && item.deleted === true),
          mockLibraryEmpty: window.__mockOwnerTemplates.length === 0
        }));
        if (!ownerLifecycle.unpublishRecorded || !ownerLifecycle.republishRecorded
          || !ownerLifecycle.deleteRecorded || !ownerLifecycle.mockLibraryEmpty) {
          throw new Error('Owner template management actions did not complete the expected lifecycle: ' + JSON.stringify(ownerLifecycle));
        }
        report.screenshotTemplateChecks.push({
          viewport: 'phone-390',
          isolatedOwnerFixtureCanPublish: true,
          sharedRecordContainsOnlyTemplateFields: true,
          noOwnerUidOrScreenshotPayloadPublished: true,
          privacyMasksExcludedFromPublishedTemplate: true,
          ownerCanUnpublishTemplate: true,
          ownerCanRepublishTemplate: true,
          ownerCanDeleteTemplate: true,
        });
        console.log('Owner template publishing and management passed — isolated mock only');
      } catch (error) {
        report.failures.push('phone-390/owner-template-publishing: ' + String(error));
      } finally {
        await ownerTemplateContext.close();
      }
    }

    // Verify selected-layer properties update the chosen object and keep privacy layers locked.
    {
      const propertyContext = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      const propertyPage = await propertyContext.newPage();
      propertyPage.on('pageerror', error => report.pageErrors.push({
        viewport: 'layer-properties-phone-390', message: String(error), stack: error.stack || '',
      }));
      try {
        await propertyPage.route('https://www.gstatic.com/firebasejs/**', route =>
          route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
        await propertyPage.goto(BASE + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await propertyPage.waitForFunction(() => window.BeceBugCapture
          && typeof window.BeceBugCapture.editFile === 'function', null, { timeout: 30000 });
        await propertyPage.evaluate(() => {
          window.firebase = null;
          if (typeof S !== 'undefined') {
            S.db = null;
            S.uid = '';
            S.isOwner = false;
          }
          const canvas = document.createElement('canvas');
          canvas.width = 640;
          canvas.height = 400;
          const context = canvas.getContext('2d');
          context.fillStyle = '#f0f4f8';
          context.fillRect(0, 0, 640, 400);
          const data = canvas.toDataURL('image/png');
          const bytes = Uint8Array.from(atob(data.split(',')[1]), character => character.charCodeAt(0));
          const file = new File([bytes], 'layer-properties-qa.png', { type: 'image/png' });
          window.BeceBugCapture.editFile(file, () => {}, () => {});
        });
        await propertyPage.locator('.bug-editor-overlay').waitFor({ state: 'visible', timeout: 10000 });
        await propertyPage.locator('.bug-studio-tool-group[data-group="essentials"] .bug-studio-tool-group-toggle').click({ timeout: 5000 });
        await propertyPage.locator('.bug-tool-button[data-tool="pen"]').click({ timeout: 5000 });
        const drawPoint = async (drag = true) => {
          const point = await propertyPage.evaluate(() => {
            const canvas = document.querySelector('.bug-editor-drawing');
            const viewport = document.querySelector('.bug-editor-viewport');
            if (!canvas || !viewport) throw new Error('Layer property test drawing surface is missing.');
            const c = canvas.getBoundingClientRect();
            const v = viewport.getBoundingClientRect();
            const left = Math.max(c.left, v.left);
            const top = Math.max(c.top, v.top);
            const right = Math.min(c.right, v.right);
            const bottom = Math.min(c.bottom, v.bottom);
            if (right - left < 60 || bottom - top < 40) throw new Error('Layer property test canvas is not visible.');
            return {
              x: left + (right - left) * 0.28,
              y: top + (bottom - top) * 0.32,
              textX: left + (right - left) * 0.16,
              textY: top + (bottom - top) * 0.2
            };
          });
          let targetPoint = point;
          if (drag) {
            await propertyPage.mouse.move(point.x, point.y);
            await propertyPage.mouse.down();
            await propertyPage.mouse.move(point.x + 58, point.y + 34, { steps: 5 });
            await propertyPage.mouse.up();
          } else {
            // Keep the text comfortably inside the visible artboard so every handle is reachable on phones.
            targetPoint = { x: point.textX, y: point.textY };
            await propertyPage.mouse.click(targetPoint.x, targetPoint.y);
          }
          await propertyPage.waitForTimeout(250);
          return targetPoint;
        };
        await drawPoint(true);
        await propertyPage.waitForFunction(() =>
          Number(document.querySelector('.bug-studio-layer-count')?.textContent || 0) === 1,
          null, { timeout: 8000 });
        const editProperties = propertyPage.getByRole('button', { name: 'Edit selected layer properties' });
        await editProperties.click({ timeout: 5000 });
        await propertyPage.locator('.bug-studio-layer-properties:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
        const colour = propertyPage.locator('[aria-label="Selected layer colour"]');
        const width = propertyPage.locator('[aria-label="Selected layer stroke width"]');
        if (await colour.isDisabled() || await width.isDisabled()) {
          throw new Error('A normal drawing layer should expose colour and stroke-width controls.');
        }
        await colour.evaluate(input => {
          input.value = '#12ab34';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await width.evaluate(input => {
          input.value = '23';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        if (await colour.inputValue() !== '#12ab34' || await width.inputValue() !== '23') {
          throw new Error('Selected drawing-layer properties did not retain their edited values.');
        }
        await propertyPage.getByRole('button', { name: 'Close layer properties' }).click();
        await propertyPage.locator('.bug-tool-button[data-tool="text"]').click({ timeout: 5000 });
        await propertyPage.locator('[aria-label="Text to insert"]').fill('Initial label');
        await drawPoint(false);
        await propertyPage.waitForFunction(() =>
          Number(document.querySelector('.bug-studio-layer-count')?.textContent || 0) === 2,
          null, { timeout: 8000 });
        await editProperties.click({ timeout: 5000 });
        const selectedText = propertyPage.locator('[aria-label="Selected layer text"]');
        const fontSize = propertyPage.locator('[aria-label="Selected layer font size"]');
        if (await selectedText.isDisabled() || await fontSize.isDisabled()) {
          throw new Error('A text layer should expose text and font-size controls.');
        }
        await selectedText.fill('Updated label');
        await fontSize.evaluate(input => {
          input.value = '56';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        if (await selectedText.inputValue() !== 'Updated label' || await fontSize.inputValue() !== '56') {
          throw new Error('Selected text-layer properties did not retain their edited values.');
        }
        const sheetBounds = await propertyPage.locator('.bug-studio-layer-properties').evaluate(node => {
          const rect = node.getBoundingClientRect();
          return { left: rect.left, right: rect.right, viewportWidth: window.innerWidth, scrollWidth: node.scrollWidth, clientWidth: node.clientWidth };
        });
        if (sheetBounds.left < -1 || sheetBounds.right > sheetBounds.viewportWidth + 1
          || sheetBounds.scrollWidth > sheetBounds.clientWidth + 2) {
          throw new Error('The mobile layer-property sheet overflows the viewport: ' + JSON.stringify(sheetBounds));
        }

        // Move the text layer directly on the screenshot, not from the layer list.
        // On mobile, choosing another tool group collapses Navigate. Reopen it before using Move.
        const activateMoveTool = async () => {
          await propertyPage.locator('.bug-studio-tool-group[data-group="essentials"] .bug-studio-tool-group-toggle').click({ timeout: 5000 });
          await propertyPage.locator('.bug-tool-button[data-tool="move"]').click({ timeout: 5000 });
        };
        await propertyPage.getByRole('button', { name: 'Close layer properties' }).click();
        const textLayerId = await propertyPage.locator('.bug-studio-layer-row.is-selected').getAttribute('data-layer-id');
        if (!textLayerId) throw new Error('The text layer did not expose its selected identity.');
        await activateMoveTool();
        // The mobile toolbar can change workspace geometry when switching groups.
        // Read the selected layer's current centre only after that responsive reflow.
        const textInterior = await propertyPage.locator('.bug-studio-selection-overlay').evaluate(node => {
          const handles = JSON.parse(node.dataset.transformHandles || '{}');
          const center = handles.center;
          if (!center) throw new Error('The selected text layer has no current canvas bounds after switching to Move mode.');
          const artboard = node.closest('.bug-studio-artboard');
          const stage = node.closest('.bug-studio-stage');
          const stageRect = stage?.getBoundingClientRect();
          if (!artboard || !stageRect) throw new Error('The rotated screenshot artboard is missing from the editor.');
          const imageWidth = node.width;
          const imageHeight = node.height;
          const rotation = ((Number(artboard.dataset.rotation) || 0) % 360 + 360) % 360;
          const displayWidth = rotation === 90 || rotation === 270 ? imageHeight : imageWidth;
          const displayHeight = rotation === 90 || rotation === 270 ? imageWidth : imageHeight;
          const radians = rotation * Math.PI / 180;
          let localX = center.x - imageWidth / 2;
          let localY = center.y - imageHeight / 2;
          if (artboard.dataset.flipX === 'true') localX = -localX;
          if (artboard.dataset.flipY === 'true') localY = -localY;
          const visualX = localX * Math.cos(radians) - localY * Math.sin(radians);
          const visualY = localX * Math.sin(radians) + localY * Math.cos(radians);
          const scale = stageRect.width / Math.max(1, displayWidth);
          const x = stageRect.left + (displayWidth / 2 + visualX) * scale;
          const y = stageRect.top + (displayHeight / 2 + visualY) * scale;
          const hit = document.elementFromPoint(x, y);
          return {
            x, y, rotation, flipX: artboard.dataset.flipX, flipY: artboard.dataset.flipY,
            targetClass: hit?.className?.baseVal || hit?.className || hit?.tagName || ''
          };
        });
        const beforeLayerMove = await propertyPage.locator('.bug-editor-drawing').evaluate(canvas => canvas.toDataURL('image/png'));
        await propertyPage.mouse.move(textInterior.x, textInterior.y);
        await propertyPage.mouse.down();
        await propertyPage.mouse.move(textInterior.x + 49, textInterior.y + 36, { steps: 6 });
        await propertyPage.mouse.up();
        await propertyPage.waitForTimeout(300);
        const afterLayerMove = await propertyPage.locator('.bug-editor-drawing').evaluate(canvas => canvas.toDataURL('image/png'));
        const selectedAfterMove = await propertyPage.locator('.bug-editor-drawing').getAttribute('data-selected-layer-id');
        const textSelectionOutline = await propertyPage.locator('.bug-studio-selection-overlay').evaluate(node => {
          const context = node.getContext('2d');
          const imageData = context.getImageData(0, 0, node.width, node.height).data;
          let hasVisiblePixels = false;
          for (let i = 3; i < imageData.length; i += 4) {
            if (imageData[i] > 0) { hasVisiblePixels = true; break; }
          }
          return { layerId: node.dataset.selectedLayerId, locked: node.dataset.locked, hasVisiblePixels };
        });
        if (selectedAfterMove !== textLayerId || beforeLayerMove === afterLayerMove) {
          const navigationMode = await propertyPage.locator('.bug-editor-viewport').getAttribute('data-navigation-mode');
          throw new Error('Direct canvas text move failed: ' + JSON.stringify({
            expectedLayerId: textLayerId, selectedLayerId: selectedAfterMove,
            canvasChanged: beforeLayerMove !== afterLayerMove, navigationMode, textInterior,
            rotation: await propertyPage.locator('.bug-studio-artboard').getAttribute('data-rotation'),
            stageRect: await propertyPage.locator('.bug-studio-stage').boundingBox(),
            overlayRect: await propertyPage.locator('.bug-studio-selection-overlay').boundingBox()
          }));
        }
        if (textSelectionOutline.layerId !== textLayerId || textSelectionOutline.locked !== 'false'
          || !textSelectionOutline.hasVisiblePixels) {
          throw new Error('The selected text layer did not show its separate editor-only selection outline.');
        }

        const selectionHandleClientPoint = async name => propertyPage.locator('.bug-studio-selection-overlay').evaluate((node, key) => {
          const handles = JSON.parse(node.dataset.transformHandles || '{}');
          const point = handles[key];
          if (!point) throw new Error('Missing Screenshot Studio transform handle: ' + key);
          const rect = node.getBoundingClientRect();
          return { x: rect.left + point.x * rect.width / node.width,
            y: rect.top + point.y * rect.height / node.height };
        }, name);
        const transformBar = propertyPage.locator('.bug-studio-transform-bar');
        const resizeModeButton = transformBar.getByRole('button', { name: 'Resize selected mark', exact: true });
        await resizeModeButton.click({ timeout: 5000 });
        const initialFontSize = Number(await propertyPage.locator('.bug-editor-drawing').getAttribute('data-selected-layer-font-size'));
        const resizePoint = await selectionHandleClientPoint('se');
        const resizeViewport = await propertyPage.locator('.bug-editor-viewport').boundingBox();
        if (!resizeViewport || resizePoint.x < resizeViewport.x || resizePoint.x > resizeViewport.x + resizeViewport.width
          || resizePoint.y < resizeViewport.y || resizePoint.y > resizeViewport.y + resizeViewport.height) {
          throw new Error('The text resize handle is outside the visible canvas: ' + JSON.stringify({ resizePoint, resizeViewport }));
        }
        await propertyPage.mouse.move(resizePoint.x, resizePoint.y);
        await propertyPage.mouse.down();
        await propertyPage.mouse.move(resizePoint.x + 34, resizePoint.y + 26, { steps: 6 });
        await propertyPage.mouse.up();
        await propertyPage.waitForTimeout(250);
        const resizedFontSize = Number(await propertyPage.locator('.bug-editor-drawing').getAttribute('data-selected-layer-font-size'));
        const resizeTransform = await propertyPage.locator('.bug-studio-selection-overlay').getAttribute('data-last-layer-transform');
        if (!(resizedFontSize > initialFontSize)) {
          throw new Error('Dragging a corner handle did not resize the selected text layer: ' + JSON.stringify({
            initialFontSize, resizedFontSize, resizePoint, resizeTransform,
            selectedLayerId: await propertyPage.locator('.bug-editor-drawing').getAttribute('data-selected-layer-id'),
            viewportMode: await propertyPage.locator('.bug-editor-viewport').getAttribute('data-navigation-mode')
          }));
        }
        await transformBar.getByRole('button', { name: 'Rotate selected mark', exact: true }).click({ timeout: 5000 });
        const rotationTargets = await propertyPage.locator('.bug-studio-selection-overlay').evaluate(node => {
          const handles = JSON.parse(node.dataset.transformHandles || '{}');
          const point = handles.rotate, center = handles.center;
          if (!point || !center) throw new Error('The selected text layer has no rotation handle.');
          const dx = point.x - center.x, dy = point.y - center.y;
          const angle = Math.atan2(dy, dx) + 0.65;
          const distance = Math.hypot(dx, dy);
          const end = { x: center.x + Math.cos(angle) * distance, y: center.y + Math.sin(angle) * distance };
          const rect = node.getBoundingClientRect();
          const client = value => ({ x: rect.left + value.x * rect.width / node.width,
            y: rect.top + value.y * rect.height / node.height });
          return { start: client(point), end: client(end) };
        });
        await propertyPage.mouse.move(rotationTargets.start.x, rotationTargets.start.y);
        await propertyPage.mouse.down();
        await propertyPage.mouse.move(rotationTargets.end.x, rotationTargets.end.y, { steps: 6 });
        await propertyPage.mouse.up();
        await propertyPage.waitForTimeout(250);
        const selectedRotation = Number(await propertyPage.locator('.bug-editor-drawing').getAttribute('data-selected-layer-rotation'));
        if (!Number.isFinite(selectedRotation) || Math.abs(selectedRotation) < 0.2) {
          throw new Error('Dragging the rotation handle did not rotate the selected text layer.');
        }

        // A privacy cover can be selected, but canvas dragging must never move it.
        await propertyPage.locator('.bug-studio-tool-group[data-group="privacy"] .bug-studio-tool-group-toggle').click({ timeout: 5000 });
        await propertyPage.locator('.bug-tool-button[data-tool="cover"]').click({ timeout: 5000 });
        const coverStart = await propertyPage.evaluate(() => {
          const canvas = document.querySelector('.bug-editor-drawing');
          const viewport = document.querySelector('.bug-editor-viewport');
          const c = canvas.getBoundingClientRect(), v = viewport.getBoundingClientRect();
          return { x: Math.max(c.left, v.left) + Math.min(c.width, v.width) * .58,
            y: Math.max(c.top, v.top) + Math.min(c.height, v.height) * .62 };
        });
        await propertyPage.mouse.move(coverStart.x, coverStart.y);
        await propertyPage.mouse.down();
        await propertyPage.mouse.move(coverStart.x + 44, coverStart.y + 36, { steps: 5 });
        await propertyPage.mouse.up();
        await propertyPage.waitForFunction(() =>
          Number(document.querySelector('.bug-studio-layer-count')?.textContent || 0) === 3,
          null, { timeout: 8000 });
        const coverLayerId = await propertyPage.locator('.bug-studio-layer-row.is-selected').getAttribute('data-layer-id');
        await activateMoveTool();
        // Re-read the cover centre after the mobile toolbar reflows back to Navigate.
        const coverCenter = await propertyPage.locator('.bug-studio-selection-overlay').evaluate(node => {
          const center = JSON.parse(node.dataset.selectedLayerCenter || 'null');
          if (!center) throw new Error('The selected privacy cover has no current canvas bounds after switching to Move mode.');
          const rect = node.getBoundingClientRect();
          return {
            x: rect.left + center.x * rect.width / node.width,
            y: rect.top + center.y * rect.height / node.height
          };
        });
        const beforeCoverMove = await propertyPage.locator('.bug-editor-drawing').evaluate(canvas => canvas.toDataURL('image/png'));
        await propertyPage.mouse.move(coverCenter.x, coverCenter.y);
        await propertyPage.mouse.down();
        await propertyPage.mouse.move(coverCenter.x + 62, coverCenter.y + 46, { steps: 6 });
        await propertyPage.mouse.up();
        await propertyPage.waitForTimeout(200);
        const afterCoverMove = await propertyPage.locator('.bug-editor-drawing').evaluate(canvas => canvas.toDataURL('image/png'));
        const selectedCover = await propertyPage.locator('.bug-editor-drawing').getAttribute('data-selected-layer-id');
        const lockedOutline = await propertyPage.locator('.bug-studio-selection-overlay').evaluate(node => ({
          layerId: node.dataset.selectedLayerId,
          locked: node.dataset.locked
        }));
        if (selectedCover !== coverLayerId || beforeCoverMove !== afterCoverMove) {
          throw new Error('A privacy cover moved or was not protected during direct canvas dragging: ' + JSON.stringify({
            expectedLayerId: coverLayerId, selectedLayerId: selectedCover,
            canvasChanged: beforeCoverMove !== afterCoverMove, coverCenter,
            locked: lockedOutline.locked
          }));
        }
        const privacyHandles = JSON.parse(await propertyPage.locator('.bug-studio-selection-overlay').getAttribute('data-transform-handles') || '{}');
        if (lockedOutline.layerId !== coverLayerId || lockedOutline.locked !== 'true' || Object.keys(privacyHandles).length !== 0) {
          throw new Error('A selected privacy cover did not remain protected without resize or rotation handles.');
        }
        report.screenshotLayerTransformChecks.push({
          viewport: 'phone-390', textResizeHandle: true, textRotationHandle: true,
          privacyMaskHasNoTransformHandles: true
        });
        report.screenshotLayerMovementChecks.push({
          viewport: 'phone-390',
          directCanvasSelectAndMove: true,
          emptyCanvasPanRetained: true,
          privacyCoverLocked: true,
        });
        console.log('Screenshot layer movement passed — phone-390');
        report.screenshotLayerPropertyChecks.push({
          viewport: 'phone-390',
          drawingColourAndWidthEditable: true,
          textAndFontSizeEditable: true,
          mobileInspectorFits: true,
        });
        console.log('Screenshot layer properties passed — phone-390');
      } catch (error) {
        report.failures.push('phone-390/layer-properties: ' + String(error));
      } finally {
        await propertyContext.close();
      }
    }

    // Exercise actual motion in normal-preference contexts at a phone and a desktop size.
    // Keep each feature on its own page: leaving an active quiz intentionally opens
    // a confirmation dialog, which must not block the independent Notes/Flashcards checks.
    const motionViewports = VIEWPORTS.filter(viewport => ['phone-390', 'desktop-1366'].includes(viewport.name));
    for (const viewport of motionViewports) {
      const motionContext = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: viewport.mobile ? 2 : 1,
        isMobile: viewport.mobile,
        hasTouch: viewport.mobile,
        reducedMotion: 'no-preference',
        serviceWorkers: 'block',
      });
      await motionContext.addInitScript(() => {
        window.__auditReducedMotionApplied = node => {
          if (!node || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
          const style = window.getComputedStyle(node);
          const durationsAreTiny = value => String(value).split(',').every(part => {
            const token = part.trim().toLowerCase();
            const amount = Number.parseFloat(token);
            if (!Number.isFinite(amount)) return false;
            const seconds = token.endsWith('ms') ? amount / 1000 : amount;
            return seconds <= 0.00002;
          });
          return durationsAreTiny(style.animationDuration) && durationsAreTiny(style.transitionDuration);
        };
      });
      const motionPage = await motionContext.newPage();
      const check = { viewport: viewport.name, reducedMotion: false, screen: false, homeHero: false, toastEnter: false, toastExit: false, overlayExit: false, overlayPanelExit: false, overlayReducedMotion: false, announcementEnter: false, announcementExit: false, rewardClaimFeedback: false, rewardClaimReducedMotion: false, challengeCompletionFeedback: false, challengeCompletionReducedMotion: false, newAchievementFeedback: false, newAchievementReducedMotion: false, bookmarkSaveFeedback: false, bookmarkRemoveFeedback: false, bookmarkReducedMotion: false, boardFilterFeedback: false, boardFilterReducedMotion: false, duelModeFeedback: false, duelOptionFeedback: false, duelReducedMotion: false, duelResultHeading: false, duelResultReducedMotion: false, adminSectionMotion: false, adminSectionReducedMotion: false, noteStudyFeedback: false, noteStudyReducedMotion: false, profileStatusMotion: false, profileStatusReducedMotion: false, appearanceModeFeedback: false, appearanceModeReducedMotion: false, repeatEntrySuppressed: false, targetedRewardMotionPreserved: false, duelAnswerFeedback: false, duelAnswerReducedMotion: false, notesTopicFeedback: false, notesTopicReducedMotion: false, noteContentEntrance: false, noteContentReducedMotion: false, noteFontFeedback: false, noteFontReducedMotion: false, noteSubjectFeedback: false, noteSubjectReducedMotion: false, noteLevelFeedback: false, noteLevelReducedMotion: false, setupCountFeedback: false, setupSubjectFeedback: false, setupLengthFeedback: false, setupModeFeedback: false, lessonAnswerFeedback: false, lessonNumericFeedback: false, workedStepFeedback: false, labSolvedFeedback: false, shopConfirmationFeedback: false, profilePhotoSaveFeedback: false, essayDraftFeedback: false, adminActionConfirmationFeedback: false, duelLifecycleFeedback: false, flashConfidenceFeedback: false, achievementProgressFeedback: false, dailyStreakMilestoneFeedback: false, quizSessionEntryFeedback: false, topicCompletionFeedback: false, resultsTopicBreakdownFeedback: false, dailyChallengeProgressFeedback: false, reviewExplanationFeedback: false, reviewFilterFeedback: false, notesOutlineFocusFeedback: false, learningAidRevealFeedback: false, questionMapSelectionFeedback: false, duelInviteShareFeedback: false, duelSetupPaneFeedback: false, recallPromptFeedback: false, unansweredWarningFeedback: false, questionMapExpansionFeedback: false, dailyChallengeSummaryFeedback: false, flashcardFilterFeedback: false, quizQuestionNumberFeedback: false, navigationIcon: false, mobileHeaderPinned: false, coinFlightVisible: false, coinFlightParticles: false, queuedCoinFlightVisible: false, quizStart: false, quizWalletMarkup: false, question: false, answerFeedback: false, results: false, notesWorkspaceNavigation: false, notesPanel: false, essaysPanel: false, coinsPanel: false, gemsPanel: false, flashcard: false };
      let stage = 'quiz setup';
      try {
        await motionPage.goto(`${BASE}/#/practice`, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await motionPage.waitForFunction(() => document.body?.dataset?.screen === 'setup', null, { timeout: 30000 });
        await motionPage.waitForTimeout(70);
        check.screen = await motionPage.evaluate(() =>
          getComputedStyle(document.querySelector('#screen-setup')).animationName === 'motion-screen-major-enter'
        );

        check.navigationIcon = viewport.width > 760 || await motionPage.evaluate(() => {
          const activeIcon = document.querySelector('.tab-bar a.is-active .icon');
          return !!activeIcon && getComputedStyle(activeIcon).animationName === 'motion-nav-icon-select';
        });

        stage = 'quiz setup selection feedback';
        await motionPage.emulateMedia({ reducedMotion: 'no-preference' });
        await motionPage.locator('#quiz-subject-count [data-subject-count="2"]').click();
        await motionPage.waitForTimeout(45);
        const setupCountState = await motionPage.evaluate(() => {
          const button = document.querySelector('#quiz-subject-count [data-subject-count="2"]');
          if (!button) return { exists: false };
          const style = getComputedStyle(button);
          return {
            exists: true,
            pressed: button.getAttribute('aria-pressed'),
            className: button.className,
            hasMotionClass: button.classList.contains('motion-setup-count-selected'),
            animationName: style.animationName,
            animationDuration: style.animationDuration,
            reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          };
        });
        console.log('Setup count feedback diagnostic — ' + viewport.name + ': ' + JSON.stringify(setupCountState));
        check.setupCountFeedback = setupCountState.exists
          && setupCountState.pressed === 'true'
          && setupCountState.hasMotionClass
          && setupCountState.animationName === 'motion-setup-choice-pop'
          && setupCountState.reducedMotion === false;
        await motionPage.locator('[data-setup-sub="arts"]').click();
        await motionPage.waitForTimeout(45);
        check.setupSubjectFeedback = await motionPage.evaluate(() => {
          const button = document.querySelector('[data-setup-sub="arts"]');
          return !!button && button.getAttribute('aria-pressed') === 'true'
            && getComputedStyle(button).animationName === 'motion-setup-choice-pop';
        });
        await motionPage.locator('#quiz-subject-count [data-subject-count="1"]').click();
        await motionPage.locator('#length-buttons [data-setup-length="5"]').click();
        await motionPage.waitForTimeout(45);
        check.setupLengthFeedback = await motionPage.evaluate(() => {
          const button = document.querySelector('#length-buttons [data-setup-length="5"]');
          return !!button && button.getAttribute('aria-pressed') === 'true'
            && getComputedStyle(button).animationName === 'motion-setup-choice-pop';
        });
        await motionPage.locator('#length-buttons [data-setup-length="10"]').click();
        await motionPage.locator('[data-mode="exam"]').click();
        await motionPage.waitForTimeout(45);
        check.setupModeFeedback = await motionPage.evaluate(() => {
          const button = document.querySelector('[data-mode="exam"]');
          return !!button && button.getAttribute('aria-checked') === 'true'
            && getComputedStyle(button).animationName === 'motion-setup-choice-pop';
        });
        await motionPage.locator('[data-mode="practice"]').click();

        stage = 'interactive lesson answer feedback';
        await motionPage.evaluate(() => {
          const root = document.createElement('div');
          root.id = 'motion-stage-36-test';
          const card = FlowBlock({ ask: 'Which answer is correct?', opts: ['Not this one', 'This one'], ans: 1, reply: 'Correct answer!' });
          root.append(card);
          document.body.append(root);
          root.querySelectorAll('.lesson-opt')[0].click();
        });
        await motionPage.waitForTimeout(50);
        const wrongFeedback = await motionPage.evaluate(() => {
          const root = document.querySelector('#motion-stage-36-test');
          const wrong = root?.querySelector('.lesson-opt.bad.motion-lesson-answer-wrong');
          const feedback = root?.querySelector('.lesson-fb.motion-lesson-feedback-wrong');
          return !!wrong && !!feedback
            && getComputedStyle(wrong).animationName === 'motion-lesson-answer-pop'
            && getComputedStyle(feedback).animationName === 'motion-lesson-feedback-enter';
        });
        await motionPage.evaluate(() => {
          document.querySelector('#motion-stage-36-test')?.querySelectorAll('.lesson-opt')[1].click();
        });
        await motionPage.waitForTimeout(50);
        check.lessonAnswerFeedback = wrongFeedback && await motionPage.evaluate(() => {
          const root = document.querySelector('#motion-stage-36-test');
          const correct = root?.querySelector('.lesson-opt.ok.motion-lesson-answer-correct');
          const feedback = root?.querySelector('.lesson-fb.motion-lesson-feedback-correct');
          return !!correct && !!feedback
            && getComputedStyle(correct).animationName === 'motion-lesson-answer-pop'
            && getComputedStyle(feedback).animationName === 'motion-lesson-feedback-enter';
        });

        const numeric = await motionPage.evaluate(() => {
          const root = document.querySelector('#motion-stage-36-test');
          const card = FlowBlock({ try: 'What is 3 + 3?', ans: 6, hint: 'Add the two numbers.', reply: 'Six!' });
          root.append(card);
          const input = card.querySelector('.lesson-in');
          input.value = '2';
          input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
          return !!card.querySelector('.lesson-in.is-incorrect');
        });
        await motionPage.waitForTimeout(45);
        check.lessonNumericFeedback = numeric && await motionPage.evaluate(() => {
          const root = document.querySelector('#motion-stage-36-test');
          const input = root?.querySelector('.lesson-in.is-incorrect.motion-lesson-input-wrong');
          const feedback = root?.querySelector('.lesson-fb.motion-lesson-feedback-wrong');
          return !!input && !!feedback && getComputedStyle(input).animationName === 'motion-lesson-answer-pop';
        });

        stage = 'worked-example step reveal';
        await motionPage.evaluate(() => {
          const root = document.querySelector('#motion-stage-36-test');
          const card = FlowBlock({ title: 'A two-step example', steps: [{ h: 'First', w: 'Start with the first operation.' }] });
          root.append(card);
          card.querySelector('.lesson-check').click();
        });
        await motionPage.waitForTimeout(45);
        check.workedStepFeedback = await motionPage.evaluate(() => {
          const step = document.querySelector('#motion-stage-36-test .flow-step.motion-worked-step-enter');
          return !!step && getComputedStyle(step).animationName === 'motion-worked-step-enter';
        });

        stage = 'Maths lab solved-state feedback';
        await motionPage.evaluate(() => {
          const root = document.querySelector('#motion-stage-36-test');
          const lab = FlowBlock({ widget: 'bal' });
          root.append(lab);
          const slider = lab.querySelector('input[type="range"]');
          slider.value = '3';
          slider.dispatchEvent(new Event('input', { bubbles: true }));
          slider.value = '6';
          slider.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await motionPage.waitForTimeout(50);
        check.labSolvedFeedback = await motionPage.evaluate(() => {
          const result = document.querySelector('#motion-stage-36-test .lab-out.motion-lab-solved');
          return !!result && result.classList.contains('win')
            && getComputedStyle(result).animationName === 'motion-lab-solved-pop';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-36-test')?.remove());

        stage = 'Shop confirmation feedback';
        await motionPage.evaluate(() => {
          const card = document.createElement('article');
          card.className = 'shop-item motion-shop-item-confirmed';
          card.id = 'motion-stage-39-test';
          document.body.append(card);
        });
        await motionPage.waitForTimeout(45);
        check.shopConfirmationFeedback = await motionPage.evaluate(() => {
          const card = document.querySelector('#motion-stage-39-test');
          return !!card && getComputedStyle(card).animationName === 'motion-shop-item-confirmed';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-39-test')?.remove());

        stage = 'Profile photo save confirmation feedback';
        await motionPage.evaluate(() => {
          const head = document.createElement('div');
          head.className = 'pc-head';
          head.id = 'motion-stage-40-test';
          const avatar = document.createElement('span');
          avatar.className = 'av motion-profile-photo-saved';
          head.append(avatar);
          document.body.append(head);
        });
        await motionPage.waitForTimeout(50);
        check.profilePhotoSaveFeedback = await motionPage.evaluate(() => {
          const avatar = document.querySelector('#motion-stage-40-test .av');
          return !!avatar && getComputedStyle(avatar).animationName === 'motion-profile-photo-saved';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-40-test')?.remove());

        stage = 'Essay draft confirmation feedback';
        await motionPage.evaluate(() => {
          const note = document.querySelector('#essay-save-note');
          if (!note) throw new Error('Essay save status element was not found.');
          note.classList.remove('motion-essay-draft-error');
          note.classList.add('motion-essay-draft-saved');
        });
        await motionPage.waitForTimeout(45);
        check.essayDraftFeedback = await motionPage.evaluate(() => {
          const note = document.querySelector('#essay-save-note');
          return !!note && getComputedStyle(note).animationName === 'motion-essay-draft-saved';
        });
        await motionPage.evaluate(() => document.querySelector('#essay-save-note')?.classList.remove('motion-essay-draft-saved'));

        stage = 'Admin/Owner action confirmation feedback';
        await motionPage.evaluate(() => {
          const panel = document.createElement('section');
          panel.className = 'adm';
          panel.id = 'motion-stage-42-panel';
          const button = document.createElement('button');
          button.className = 'btn motion-admin-action-confirmed';
          button.textContent = 'Saved';
          panel.append(button);
          document.body.append(panel);
        });
        await motionPage.waitForTimeout(45);
        check.adminActionConfirmationFeedback = await motionPage.evaluate(() => {
          const button = document.querySelector('#motion-stage-42-panel button');
          return !!button && getComputedStyle(button).animationName === 'motion-admin-action-confirmed';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-42-panel')?.remove());

        stage = 'Duel lifecycle confirmation feedback';
        await motionPage.evaluate(() => {
          const host = document.createElement('div');
          host.className = 'duel-modal';
          host.id = 'motion-stage-43-test';
          const code = document.createElement('div');
          code.className = 'duel-code motion-duel-lobby-code-enter';
          const countdown = document.createElement('div');
          countdown.className = 'duel-vs-big motion-duel-countdown-enter';
          const score = document.createElement('div');
          score.className = 'duel-score motion-duel-result-score-enter';
          host.append(code, countdown, score);
          document.body.append(host);
        });
        await motionPage.waitForTimeout(45);
        check.duelLifecycleFeedback = await motionPage.evaluate(() => {
          const root = document.querySelector('#motion-stage-43-test');
          return !!root
            && getComputedStyle(root.querySelector('.duel-code')).animationName === 'motion-duel-lifecycle-enter'
            && getComputedStyle(root.querySelector('.duel-vs-big')).animationName === 'motion-duel-lifecycle-enter'
            && getComputedStyle(root.querySelector('.duel-score')).animationName === 'motion-duel-lifecycle-enter';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-43-test')?.remove());

        stage = 'Flashcards confidence-rating feedback';
        await motionPage.evaluate(() => {
          const confidence = document.querySelector('#flash-confidence');
          const summary = document.querySelector('#flash-summary-title');
          if (!confidence || !summary) throw new Error('Flashcards confidence elements were not found.');
          confidence.classList.add('motion-flash-confidence-update');
          summary.classList.add('motion-flash-summary-arrival');
        });
        await motionPage.waitForTimeout(50);
        check.flashConfidenceFeedback = await motionPage.evaluate(() => {
          const confidence = document.querySelector('#flash-confidence');
          const summary = document.querySelector('#flash-summary-title');
          return !!confidence && !!summary
            && getComputedStyle(confidence).animationName === 'motion-flash-confidence-update'
            && getComputedStyle(summary).animationName === 'motion-flash-summary-arrival';
        });
        await motionPage.evaluate(() => {
          document.querySelector('#flash-confidence')?.classList.remove('motion-flash-confidence-update');
          document.querySelector('#flash-summary-title')?.classList.remove('motion-flash-summary-arrival');
        });

        stage = 'Achievement progress and milestone feedback';
        await motionPage.evaluate(() => {
          const card = document.createElement('article');
          card.className = 'achievement-item';
          card.id = 'motion-stage-45-test';
          const icon = document.createElement('span');
          icon.className = 'achievement-icon motion-achievement-milestone';
          const bar = document.createElement('span');
          bar.className = 'achievement-fill motion-achievement-progress';
          bar.style.setProperty('--achievement-progress-from', '.25');
          bar.style.setProperty('--achievement-progress-to', '.5');
          card.append(icon, bar);
          document.body.append(card);
        });
        await motionPage.waitForTimeout(50);
        check.achievementProgressFeedback = await motionPage.evaluate(() => {
          const root = document.querySelector('#motion-stage-45-test');
          const icon = root?.querySelector('.achievement-icon');
          const bar = root?.querySelector('.achievement-fill');
          return !!icon && !!bar
            && getComputedStyle(bar).animationName === 'motion-achievement-progress'
            && getComputedStyle(icon).animationName === 'motion-achievement-milestone';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-45-test')?.remove());

        stage = 'Daily seven-day Gem streak milestone feedback';
        await motionPage.evaluate(() => {
          const tile = document.createElement('div');
          tile.className = 'daily-gem-day is-streak-milestone';
          tile.id = 'motion-stage-46-test';
          tile.append(document.createElement('strong'), document.createElement('span'));
          document.body.append(tile);
        });
        await motionPage.waitForTimeout(55);
        check.dailyStreakMilestoneFeedback = await motionPage.evaluate(() => {
          const tile = document.querySelector('#motion-stage-46-test');
          return !!tile && getComputedStyle(tile).animationName === 'motion-daily-streak-milestone';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-46-test')?.remove());

        stage = 'Quiz session preparation feedback';
        await motionPage.evaluate(() => {
          const wrapper = document.createElement('div');
          wrapper.id = 'motion-stage-47-wrap';
          const header = document.createElement('div');
          header.className = 'quiz-bar motion-quiz-session-bar-enter';
          header.id = 'motion-stage-47-header';
          const stage = document.createElement('div');
          stage.id = 'quiz-stage';
          stage.className = 'motion-quiz-session-enter';
          wrapper.append(header, stage);
          document.body.append(wrapper);
        });
        await motionPage.waitForTimeout(50);
        check.quizSessionEntryFeedback = await motionPage.evaluate(() => {
          const header = document.querySelector('#motion-stage-47-header');
          const stage = document.querySelector('#motion-stage-47-wrap #quiz-stage');
          return !!header && !!stage
            && getComputedStyle(header).animationName === 'motion-quiz-session-bar-enter'
            && getComputedStyle(stage).animationName === 'motion-quiz-session-enter';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-47-wrap')?.remove());

        stage = 'Notes topic completion feedback';
        await motionPage.evaluate(() => {
          const mark = document.createElement('span');
          mark.className = 'topic-done motion-topic-completion';
          mark.id = 'motion-stage-48-test';
          document.body.append(mark);
        });
        await motionPage.waitForTimeout(45);
        check.topicCompletionFeedback = await motionPage.evaluate(() => {
          const mark = document.querySelector('#motion-stage-48-test');
          return !!mark && getComputedStyle(mark).animationName === 'motion-topic-completion';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-48-test')?.remove());

        stage = 'Quiz results topic breakdown feedback';
        await motionPage.evaluate(() => {
          const wrapper = document.createElement('div');
          wrapper.id = 'motion-stage-49-wrap';
          const breakdown = document.createElement('section');
          breakdown.id = 'topic-breakdown';
          const row = document.createElement('div');
          row.className = 'topic-row motion-results-topic-row-enter';
          row.style.setProperty('--topic-result-index', '2');
          row.id = 'motion-stage-49-test';
          breakdown.append(row);
          wrapper.append(breakdown);
          document.body.append(wrapper);
        });
        await motionPage.waitForTimeout(45);
        check.resultsTopicBreakdownFeedback = await motionPage.evaluate(() => {
          const row = document.querySelector('#motion-stage-49-test');
          return !!row && getComputedStyle(row).animationName === 'motion-results-topic-row-enter';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-49-wrap')?.remove());

        stage = 'Daily Challenge incremental progress feedback';
        await motionPage.evaluate(() => {
          const card = document.createElement('article');
          card.className = 'challenge-item';
          card.id = 'motion-stage-50-test';
          const fill = document.createElement('span');
          fill.className = 'challenge-fill motion-challenge-progress';
          fill.style.setProperty('--challenge-progress-from', '.25');
          fill.style.setProperty('--challenge-progress-to', '.5');
          card.append(fill);
          document.body.append(card);
        });
        await motionPage.waitForTimeout(45);
        check.dailyChallengeProgressFeedback = await motionPage.evaluate(() => {
          const fill = document.querySelector('#motion-stage-50-test .challenge-fill');
          return !!fill && getComputedStyle(fill).animationName === 'motion-challenge-progress';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-50-test')?.remove());

        stage = 'Quiz review explanation reveal feedback';
        await motionPage.evaluate(() => {
          const wrapper = document.createElement('div');
          wrapper.id = 'motion-stage-51-wrap';
          const review = document.createElement('section');
          review.id = 'res-review';
          const item = document.createElement('details');
          item.className = 'review-item';
          item.open = true;
          const body = document.createElement('div');
          body.className = 'review-body';
          body.id = 'motion-stage-51-test';
          body.textContent = 'Explanation';
          item.append(body);
          review.append(item);
          wrapper.append(review);
          document.body.append(wrapper);
        });
        await motionPage.waitForTimeout(45);
        check.reviewExplanationFeedback = await motionPage.evaluate(() => {
          const body = document.querySelector('#motion-stage-51-test');
          return !!body && getComputedStyle(body).animationName === 'motion-review-explanation-enter';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-51-wrap')?.remove());

        stage = 'Quiz review filter selection feedback';
        await motionPage.evaluate(() => {
          // Reuse the real quiz screen: a duplicate #screen-quiz ID makes CSS
          // selectors ambiguous and can accidentally remove the app's real screen.
          const screen = document.querySelector('#screen-quiz');
          const group = document.createElement('div');
          group.id = 'motion-stage-52-test';
          const button = document.createElement('button');
          button.dataset.review = 'all';
          button.className = 'motion-review-filter-selected';
          group.append(button);
          screen?.append(group);
        });
        await motionPage.waitForTimeout(45);
        check.reviewFilterFeedback = await motionPage.evaluate(() => {
          const button = document.querySelector('#screen-quiz #motion-stage-52-test [data-review]');
          return !!button && getComputedStyle(button).animationName === 'motion-review-filter-selected';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-52-test')?.remove());

        stage = 'Notes outline destination focus feedback';
        await motionPage.evaluate(() => {
          const section = document.createElement('section');
          section.className = 'note-section motion-note-section-focus';
          section.id = 'motion-stage-53-test';
          document.body.append(section);
        });
        await motionPage.waitForTimeout(45);
        check.notesOutlineFocusFeedback = await motionPage.evaluate(() => {
          const section = document.querySelector('#motion-stage-53-test');
          return !!section && getComputedStyle(section).animationName === 'motion-note-section-focus';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-53-test')?.remove());

        stage = 'Notes and Essay learning-aid reveal feedback';
        await motionPage.evaluate(() => {
          const host = document.createElement('section');
          host.id = 'motion-stage-54-test';
          const noteAnswer = document.createElement('details');
          noteAnswer.className = 'note-answer';
          noteAnswer.open = true;
          const answerText = document.createElement('p');
          noteAnswer.append(answerText);
          const noteExtra = document.createElement('details');
          noteExtra.className = 'note-extra';
          noteExtra.open = true;
          const extraText = document.createElement('p');
          noteExtra.append(extraText);
          const essay = document.createElement('div');
          essay.id = 'essay-plan';
          const essayDetails = document.createElement('details');
          essayDetails.open = true;
          const steps = document.createElement('ol');
          const example = document.createElement('p');
          essayDetails.append(steps, example);
          essay.append(essayDetails);
          host.append(noteAnswer, noteExtra, essay);
          document.body.append(host);
        });
        await motionPage.waitForTimeout(45);
        check.learningAidRevealFeedback = await motionPage.evaluate(() => {
          const root = document.querySelector('#motion-stage-54-test');
          const nodes = [
            root?.querySelector('.note-answer > p'),
            root?.querySelector('.note-extra > p'),
            root?.querySelector('#essay-plan ol'),
            root?.querySelector('#essay-plan details > p')
          ];
          return nodes.every(node => !!node && getComputedStyle(node).animationName === 'motion-learning-aid-reveal');
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-54-test')?.remove());

        stage = 'Quiz question-map selection feedback';
        await motionPage.evaluate(() => {
          const wrapper = document.createElement('div');
          wrapper.id = 'motion-stage-55-wrap';
          const map = document.createElement('div');
          map.id = 'question-map-buttons';
          const dot = document.createElement('button');
          dot.className = 'qdot motion-question-map-selected';
          dot.setAttribute('aria-current', 'step');
          dot.id = 'motion-stage-55-test';
          map.append(dot);
          wrapper.append(map);
          document.body.append(wrapper);
        });
        await motionPage.waitForTimeout(45);
        check.questionMapSelectionFeedback = await motionPage.evaluate(() => {
          const dot = document.querySelector('#motion-stage-55-test');
          return !!dot && getComputedStyle(dot).animationName === 'motion-question-map-selected';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-55-wrap')?.remove());

        stage = 'Duel invite share confirmation feedback';
        await motionPage.evaluate(() => {
          const modal = document.createElement('div');
          modal.className = 'duel-modal';
          modal.id = 'motion-stage-56-test';
          const button = document.createElement('button');
          button.className = 'btn motion-duel-invite-shared';
          modal.append(button);
          document.body.append(modal);
        });
        await motionPage.waitForTimeout(45);
        check.duelInviteShareFeedback = await motionPage.evaluate(() => {
          const button = document.querySelector('#motion-stage-56-test button');
          return !!button && getComputedStyle(button).animationName === 'motion-duel-invite-shared';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-56-test')?.remove());

        stage = 'Duel setup pane entrance feedback';
        await motionPage.evaluate(() => {
          const wrapper = document.createElement('div');
          wrapper.id = 'motion-stage-57-wrap';
          const body = document.createElement('section');
          body.id = 'duels-body';
          const pane = document.createElement('div');
          pane.className = 'duel-pane motion-duel-pane-enter';
          pane.id = 'motion-stage-57-test';
          body.append(pane);
          wrapper.append(body);
          document.body.append(wrapper);
        });
        await motionPage.waitForTimeout(45);
        check.duelSetupPaneFeedback = await motionPage.evaluate(() => {
          const pane = document.querySelector('#motion-stage-57-test');
          return !!pane && getComputedStyle(pane).animationName === 'motion-duel-pane-enter';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-57-wrap')?.remove());

        stage = 'Quiz recall prompt reveal feedback';
        await motionPage.evaluate(() => {
          const wrapper = document.createElement('div');
          wrapper.id = 'motion-stage-58-wrap';
          const host = document.createElement('section');
          host.id = 'expl-box';
          const details = document.createElement('details');
          details.className = 'recall-prompt';
          details.open = true;
          const answer = document.createElement('p');
          answer.id = 'motion-stage-58-test';
          details.append(document.createElement('summary'), answer);
          host.append(details);
          wrapper.append(host);
          document.body.append(wrapper);
        });
        await motionPage.waitForTimeout(45);
        check.recallPromptFeedback = await motionPage.evaluate(() => {
          const answer = document.querySelector('#motion-stage-58-test');
          return !!answer && getComputedStyle(answer).animationName === 'motion-recall-prompt-enter';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-58-wrap')?.remove());

        stage = 'Quiz unanswered-question warning feedback';
        await motionPage.evaluate(() => {
          const wrapper = document.createElement('div');
          wrapper.id = 'motion-stage-59-wrap';
          const notice = document.createElement('section');
          notice.id = 'submit-check';
          notice.className = 'motion-quiz-unanswered-warning';
          wrapper.append(notice);
          document.body.append(wrapper);
        });
        await motionPage.waitForTimeout(45);
        check.unansweredWarningFeedback = await motionPage.evaluate(() => {
          const notice = document.querySelector('#motion-stage-59-wrap #submit-check');
          return !!notice && getComputedStyle(notice).animationName === 'motion-quiz-unanswered-warning';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-59-wrap')?.remove());

        stage = 'Quiz question-map expansion feedback';
        await motionPage.evaluate(() => {
          const wrapper = document.createElement('div');
          wrapper.id = 'motion-stage-60-wrap';
          const map = document.createElement('details');
          map.id = 'question-map';
          map.open = true;
          const dots = document.createElement('div');
          dots.className = 'question-dots motion-question-map-open';
          dots.id = 'motion-stage-60-test';
          map.append(document.createElement('summary'), dots);
          wrapper.append(map);
          document.body.append(wrapper);
        });
        await motionPage.waitForTimeout(45);
        check.questionMapExpansionFeedback = await motionPage.evaluate(() => {
          const dots = document.querySelector('#motion-stage-60-test');
          return !!dots && getComputedStyle(dots).animationName === 'motion-question-map-open';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-60-wrap')?.remove());

        stage = 'Daily Challenge completion summary feedback';
        await motionPage.evaluate(() => {
          const wrapper = document.createElement('div');
          wrapper.id = 'motion-stage-61-wrap';
          const card = document.createElement('section');
          card.id = 'daily-card';
          const summary = document.createElement('div');
          summary.className = 'challenge-summary';
          const count = document.createElement('strong');
          count.className = 'motion-daily-challenge-summary-complete';
          count.id = 'motion-stage-61-test';
          count.textContent = '1/3';
          summary.append(count);
          card.append(summary);
          wrapper.append(card);
          document.body.append(wrapper);
        });
        await motionPage.waitForTimeout(45);
        check.dailyChallengeSummaryFeedback = await motionPage.evaluate(() => {
          const count = document.querySelector('#motion-stage-61-test');
          return !!count && getComputedStyle(count).animationName === 'motion-daily-challenge-summary-complete';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-61-wrap')?.remove());

        stage = 'Flashcards filter selection feedback';
        await motionPage.evaluate(() => {
          const wrapper = document.createElement('div');
          wrapper.id = 'motion-stage-62-wrap';
          const studio = document.createElement('section');
          studio.id = 'flashcard-studio';
          const filters = document.createElement('div');
          filters.className = 'flash-filters';
          const select = document.createElement('select');
          select.className = 'motion-flash-filter-selected';
          select.id = 'motion-stage-62-test';
          filters.append(select);
          studio.append(filters);
          wrapper.append(studio);
          document.body.append(wrapper);
        });
        await motionPage.waitForTimeout(45);
        check.flashcardFilterFeedback = await motionPage.evaluate(() => {
          const select = document.querySelector('#motion-stage-62-test');
          return !!select && getComputedStyle(select).animationName === 'motion-flash-filter-selected';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-62-wrap')?.remove());

        stage = 'Quiz question number change feedback';
        await motionPage.evaluate(() => {
          const wrapper = document.createElement('div');
          wrapper.id = 'motion-stage-63-wrap';
          const root = document.createElement('section');
          root.id = 'screen-quiz';
          const number = document.createElement('span');
          number.id = 'qnum';
          number.className = 'motion-quiz-question-number-change';
          root.append(number);
          wrapper.append(root);
          document.body.append(wrapper);
        });
        await motionPage.waitForTimeout(45);
        check.quizQuestionNumberFeedback = await motionPage.evaluate(() => {
          const number = document.querySelector('#motion-stage-63-wrap #qnum');
          return !!number && getComputedStyle(number).animationName === 'motion-quiz-question-number-change';
        });
        await motionPage.evaluate(() => document.querySelector('#motion-stage-63-wrap')?.remove());

        stage = 'home hero';
        const homePage = await motionContext.newPage();
        await homePage.goto(BASE + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await homePage.waitForFunction(() => document.body?.dataset?.screen === 'home', null, { timeout: 30000 });
        await homePage.waitForTimeout(70);
        check.homeHero = await homePage.evaluate(() => {
          const screen = document.querySelector('#screen-home');
          const hero = screen?.querySelector('.hero');
          return !!hero
            && getComputedStyle(screen).animationName === 'motion-screen-major-enter'
            && getComputedStyle(hero.querySelector('.hero-art')).animationName === 'motion-home-art-enter'
            && getComputedStyle(hero.querySelector('.hero-copy h1')).animationName === 'motion-home-copy-enter';
        });
        stage = 'toast entrance and exit';
        await homePage.evaluate(() => {
          if (typeof window.App?.toast !== 'function') throw new Error('App.toast is not available.');
          window.App.toast('Responsive motion audit notice', 'good');
        });
        const auditToastText = 'Responsive motion audit notice';
        await homePage.waitForFunction(() => {
          const item = [...document.querySelectorAll('.toasts .toast')]
            .find(node => node.textContent.includes('Responsive motion audit notice'));
          return !!item && item.classList.contains('is-in');
        }, null, { timeout: 3000 });
        await homePage.waitForFunction(() => {
          const item = [...document.querySelectorAll('.toasts .toast')]
            .find(node => node.textContent.includes('Responsive motion audit notice'));
          return !!item && Number(getComputedStyle(item).opacity) > .98;
        }, null, { timeout: 1200 });
        check.toastEnter = await homePage.evaluate(text => {
          const item = [...document.querySelectorAll('.toasts .toast')]
            .find(node => node.textContent.includes(text));
          if (!item || !item.classList.contains('is-in')) return false;
          const style = getComputedStyle(item);
          const properties = style.transitionProperty.split(',').map(value => value.trim());
          const duration = Number.parseFloat(style.transitionDuration) || 0;
          return properties.includes('opacity') && properties.includes('transform')
            && duration >= .15 && duration <= .24 && Number(style.opacity) > .98;
        }, auditToastText);
        await homePage.waitForFunction(() => {
          const item = [...document.querySelectorAll('.toasts .toast')]
            .find(node => node.textContent.includes('Responsive motion audit notice'));
          return !!item && item.classList.contains('is-out');
        }, null, { timeout: 5000 });
        await homePage.waitForFunction(() => {
          const item = [...document.querySelectorAll('.toasts .toast')]
            .find(node => node.textContent.includes('Responsive motion audit notice'));
          return !!item && Number(getComputedStyle(item).opacity) < .05;
        }, null, { timeout: 1200 });
        check.toastExit = await homePage.evaluate(text => {
          const item = [...document.querySelectorAll('.toasts .toast')]
            .find(node => node.textContent.includes(text));
          if (!item || !item.classList.contains('is-out')) return false;
          const style = getComputedStyle(item);
          const properties = style.transitionProperty.split(',').map(value => value.trim());
          const duration = Number.parseFloat(style.transitionDuration) || 0;
          return properties.includes('opacity') && properties.includes('transform')
            && Number(style.opacity) < .05 && duration >= .15 && duration <= .21;
        }, auditToastText);
        await homePage.waitForFunction(() => ![...document.querySelectorAll('.toasts .toast')]
          .some(item => item.textContent.includes('Responsive motion audit notice')), null, { timeout: 1000 });
        stage = 'custom overlay exit motion';
        await homePage.emulateMedia({ reducedMotion: 'no-preference' });
        await homePage.evaluate(() => {
          const overlay = document.createElement('div');
          overlay.id = 'motion-overlay-test';
          overlay.className = 'friend-modal';
          const panel = document.createElement('div');
          panel.className = 'card friend-box';
          overlay.append(panel);
          document.body.append(overlay);
          window.__motionOverlayDone = false;
        });
        // Let the overlay's entrance settle before starting the exit transition.
        await homePage.waitForTimeout(260);
        await homePage.evaluate(() => {
          const overlay = document.querySelector('#motion-overlay-test');
          window.App.dismissOverlay(overlay, () => { window.__motionOverlayDone = true; });
        });
        await homePage.waitForFunction(() =>
          document.querySelector('#motion-overlay-test')?.classList.contains('motion-overlay-closing'),
          null, { timeout: 2000 }
        );
        await homePage.waitForTimeout(55);
        const overlayMotionState = await homePage.evaluate(() => {
          const overlay = document.querySelector('#motion-overlay-test');
          const panel = overlay?.querySelector('.friend-box');
          if (!overlay || !panel) return null;
          const overlayStyle = getComputedStyle(overlay);
          const panelStyle = getComputedStyle(panel);
          return {
            overlayOpacity: Number(overlayStyle.opacity),
            panelOpacity: Number(panelStyle.opacity),
            overlayProperties: overlayStyle.transitionProperty.split(',').map(value => value.trim()),
            panelProperties: panelStyle.transitionProperty.split(',').map(value => value.trim()),
            duration: Number.parseFloat(overlayStyle.transitionDuration) || 0,
            overlayAnimations: overlay.getAnimations().map(animation => ({
              type: animation.constructor?.name || '',
              transitionProperty: animation.transitionProperty || '',
              playState: animation.playState,
              currentTime: animation.currentTime,
              timing: animation.effect?.getTiming?.() || null,
            })),
            panelAnimations: panel.getAnimations().map(animation => ({
              type: animation.constructor?.name || '',
              transitionProperty: animation.transitionProperty || '',
              playState: animation.playState,
              currentTime: animation.currentTime,
              timing: animation.effect?.getTiming?.() || null,
            })),
          };
        });
        check.overlayExit = !!overlayMotionState
          && overlayMotionState.overlayOpacity > 0 && overlayMotionState.overlayOpacity < 1
          && overlayMotionState.overlayProperties.includes('opacity')
          && overlayMotionState.overlayProperties.includes('transform')
          && overlayMotionState.duration >= .15 && overlayMotionState.duration <= .21;
        check.overlayPanelExit = !!overlayMotionState
          && overlayMotionState.panelOpacity > 0 && overlayMotionState.panelOpacity < 1
          && overlayMotionState.panelProperties.includes('opacity')
          && overlayMotionState.panelProperties.includes('transform');
        if (!check.overlayExit || !check.overlayPanelExit) {
          console.log('Overlay exit diagnostic — ' + viewport.name + ': ' + JSON.stringify(overlayMotionState));
        }
        await homePage.waitForFunction(() => window.__motionOverlayDone === true
          && !document.querySelector('#motion-overlay-test'), null, { timeout: 1200 });
        stage = 'announcement banner entrance and exit';
        await homePage.evaluate(() => {
          const banner = document.createElement('div');
          banner.id = 'motion-announcement-test';
          banner.className = 'ann-bar';
          banner.textContent = 'Announcement motion audit';
          document.body.append(banner);
        });
        await homePage.waitForTimeout(260);
        check.announcementEnter = await homePage.evaluate(() => {
          const banner = document.querySelector('#motion-announcement-test');
          if (!banner) return false;
          const style = getComputedStyle(banner);
          const duration = Number.parseFloat(style.animationDuration) || 0;
          return style.animationName === 'motion-announcement-enter'
            && duration >= .19 && duration <= .25 && Number(style.opacity) > .98;
        });
        await homePage.evaluate(() => {
          const banner = document.querySelector('#motion-announcement-test');
          window.__motionAnnouncementDone = false;
          window.App.dismissOverlay(banner, () => { window.__motionAnnouncementDone = true; });
        });
        await homePage.waitForFunction(() =>
          document.querySelector('#motion-announcement-test')?.classList.contains('motion-overlay-closing'),
          null, { timeout: 2000 }
        );
        await homePage.waitForTimeout(55);
        check.announcementExit = await homePage.evaluate(() => {
          const banner = document.querySelector('#motion-announcement-test');
          if (!banner) return false;
          const style = getComputedStyle(banner);
          const properties = style.transitionProperty.split(',').map(value => value.trim());
          const duration = Number.parseFloat(style.transitionDuration) || 0;
          const opacity = Number(style.opacity);
          return opacity > 0 && opacity < 1
            && properties.includes('opacity') && properties.includes('transform')
            && duration >= .15 && duration <= .21;
        });
        if (!check.announcementExit) {
          const announcementState = await homePage.evaluate(() => {
            const banner = document.querySelector('#motion-announcement-test');
            if (!banner) return null;
            const style = getComputedStyle(banner);
            return {
              opacity: style.opacity,
              transitionProperty: style.transitionProperty,
              transitionDuration: style.transitionDuration,
              classes: banner.className,
              animations: banner.getAnimations().map(animation => ({
                type: animation.constructor?.name || '',
                transitionProperty: animation.transitionProperty || '',
                playState: animation.playState,
                currentTime: animation.currentTime,
                timing: animation.effect?.getTiming?.() || null,
              })),
            };
          });
          console.log('Announcement exit diagnostic — ' + viewport.name + ': ' + JSON.stringify(announcementState));
        }
        await homePage.waitForFunction(() => window.__motionAnnouncementDone === true
          && !document.querySelector('#motion-announcement-test'), null, { timeout: 1200 });
        stage = 'confirmed reward claim feedback';
        await homePage.evaluate(() => {
          const dayTile = document.createElement('div');
          dayTile.id = 'motion-claimed-day-test';
          dayTile.className = 'daily-gem-day is-claim-confirmed';
          const dailyCoins = document.createElement('section');
          dailyCoins.className = 'daily-challenge-bonus is-claim-confirmed';
          const coinIcon = document.createElement('span');
          coinIcon.className = 'daily-challenge-bonus-icon';
          dailyCoins.append(coinIcon);
          const achievement = document.createElement('article');
          achievement.className = 'achievement-item is-gem-claim-confirmed';
          const claimedBadge = document.createElement('span');
          claimedBadge.className = 'achievement-claim-confirmed';
          achievement.append(claimedBadge);
          document.body.append(dayTile, dailyCoins, achievement);
        });
        check.rewardClaimFeedback = await homePage.evaluate(() => {
          const day = document.querySelector('#motion-claimed-day-test');
          const coins = document.querySelector('.daily-challenge-bonus.is-claim-confirmed .daily-challenge-bonus-icon');
          const badge = document.querySelector('.achievement-item.is-gem-claim-confirmed .achievement-claim-confirmed');
          return !!day && !!coins && !!badge
            && getComputedStyle(day).animationName === 'motion-reward-claim-confirmed'
            && getComputedStyle(coins).animationName === 'motion-reward-claim-confirmed'
            && getComputedStyle(badge).animationName === 'motion-reward-claim-confirmed';
        });
        await homePage.emulateMedia({ reducedMotion: 'reduce' });
        check.rewardClaimReducedMotion = await homePage.evaluate(() => {
          const nodes = [
            document.querySelector('#motion-claimed-day-test'),
            document.querySelector('.daily-challenge-bonus.is-claim-confirmed .daily-challenge-bonus-icon'),
            document.querySelector('.achievement-item.is-gem-claim-confirmed .achievement-claim-confirmed')
          ];
          return nodes.every(node => node && window.__auditReducedMotionApplied(node));
        });
        await homePage.emulateMedia({ reducedMotion: 'no-preference' });
        const challengeCompleteFeedback = await homePage.evaluate(() => {
          const item = document.createElement('article');
          item.id = 'motion-challenge-complete-test';
          item.className = 'challenge-item is-complete is-just-completed';
          const icon = document.createElement('span');
          icon.className = 'challenge-icon';
          const reward = document.createElement('span');
          reward.className = 'challenge-reward';
          item.append(icon, reward);
          document.body.append(item);
          return {
            icon: getComputedStyle(icon).animationName,
            reward: getComputedStyle(reward).animationName,
            duration: Number.parseFloat(getComputedStyle(icon).animationDuration) || 0,
          };
        });
        check.challengeCompletionFeedback = challengeCompleteFeedback.icon === 'motion-challenge-complete-pop'
          && challengeCompleteFeedback.reward === 'motion-challenge-complete-pop'
          && challengeCompleteFeedback.duration >= .25 && challengeCompleteFeedback.duration <= .32;
        const achievementMotionState = await homePage.evaluate(() => {
          const oldCard = document.createElement('article');
          oldCard.className = 'achievement-item is-earned';
          const oldIcon = document.createElement('span');
          oldIcon.className = 'achievement-icon';
          oldCard.append(oldIcon);

          const newCard = document.createElement('article');
          newCard.className = 'achievement-item is-earned is-newly-earned';
          const newIcon = document.createElement('span');
          newIcon.className = 'achievement-icon';
          newCard.append(newIcon);
          document.body.append(oldCard, newCard);
          return {
            oldIcon: getComputedStyle(oldIcon).animationName,
            newIcon: getComputedStyle(newIcon).animationName,
            duration: Number.parseFloat(getComputedStyle(newIcon).animationDuration) || 0,
          };
        });
        check.newAchievementFeedback = achievementMotionState.oldIcon === 'none'
          && achievementMotionState.newIcon === 'motion-reward-pop'
          && achievementMotionState.duration >= .25 && achievementMotionState.duration <= .38;
        const bookmarkMotionState = await homePage.evaluate(() => {
          const make = (id, feedbackClass) => {
            const button = document.createElement('button');
            button.id = id;
            button.className = 'bookmark ' + feedbackClass;
            const icon = document.createElement('span');
            icon.className = 'icon';
            button.append(icon);
            document.body.append(button);
            return getComputedStyle(icon);
          };
          const saved = make('motion-bookmark-save-test', 'motion-bookmark-saved');
          const removed = make('motion-bookmark-remove-test', 'motion-bookmark-removed');
          return {
            saved: saved.animationName,
            removed: removed.animationName,
            saveDuration: Number.parseFloat(saved.animationDuration) || 0,
            removeDuration: Number.parseFloat(removed.animationDuration) || 0,
          };
        });
        check.bookmarkSaveFeedback = bookmarkMotionState.saved === 'motion-bookmark-toggle-pop'
          && bookmarkMotionState.saveDuration >= .22 && bookmarkMotionState.saveDuration <= .29;
        check.bookmarkRemoveFeedback = bookmarkMotionState.removed === 'motion-bookmark-toggle-pop'
          && bookmarkMotionState.removeDuration >= .19 && bookmarkMotionState.removeDuration <= .26;
        const boardFilterMotion = await homePage.evaluate(() => {
          const group = document.createElement('div');
          group.className = 'board-seg';
          const selected = document.createElement('button');
          selected.className = 'motion-board-filter-selected';
          group.append(selected);
          document.body.append(group);
          const style = getComputedStyle(selected);
          return {
            name: style.animationName,
            duration: Number.parseFloat(style.animationDuration) || 0,
          };
        });
        check.boardFilterFeedback = boardFilterMotion.name === 'motion-board-filter-selected'
          && boardFilterMotion.duration >= .17 && boardFilterMotion.duration <= .23;
        const duelMotionState = await homePage.evaluate(() => {
          const make = (groupClass, feedbackClass) => {
            const group = document.createElement('div');
            group.className = groupClass;
            const button = document.createElement('button');
            button.className = feedbackClass;
            group.append(button);
            document.body.append(group);
            const style = getComputedStyle(button);
            return {
              name: style.animationName,
              duration: Number.parseFloat(style.animationDuration) || 0,
            };
          };
          return {
            mode: make('duel-modes', 'motion-duel-mode-selected'),
            options: make('duel-seg', 'motion-duel-option-selected'),
            subjects: make('duel-subject-picks', 'motion-duel-option-selected'),
          };
        });
        check.duelModeFeedback = duelMotionState.mode.name === 'motion-duel-choice-pop'
          && duelMotionState.mode.duration >= .18 && duelMotionState.mode.duration <= .24;
        check.duelOptionFeedback = duelMotionState.options.name === 'motion-duel-choice-pop'
          && duelMotionState.subjects.name === 'motion-duel-choice-pop'
          && duelMotionState.options.duration >= .18 && duelMotionState.options.duration <= .24;
        const duelResultTitleMotion = await homePage.evaluate(() => {
          const title = document.createElement('h2');
          title.className = 'duel-result-heading motion-duel-result-title-enter';
          document.body.append(title);
          const style = getComputedStyle(title);
          return {
            name: style.animationName,
            duration: Number.parseFloat(style.animationDuration) || 0,
          };
        });
        check.duelResultHeading = duelResultTitleMotion.name === 'motion-duel-result-title-arrive'
          && duelResultTitleMotion.duration >= .20 && duelResultTitleMotion.duration <= .25;
        const adminSectionMotion = await homePage.evaluate(() => {
          const body = document.createElement('div');
          body.className = 'adm-body motion-admin-section-enter';
          document.body.append(body);
          const style = getComputedStyle(body);
          return {
            name: style.animationName,
            duration: Number.parseFloat(style.animationDuration) || 0,
          };
        });
        check.adminSectionMotion = adminSectionMotion.name === 'motion-admin-section-enter'
          && adminSectionMotion.duration >= .20 && adminSectionMotion.duration <= .25;
        const noteStudyMotion = await homePage.evaluate(() => {
          // The real page already contains #note-studied. Reuse it instead of
          // creating a duplicate ID that can prevent the ID-based CSS selector matching.
          const button = document.querySelector('#note-studied');
          const icon = button?.querySelector('.icon');
          if (!button || !icon) return { name: 'none', duration: 0 };
          button.classList.add('motion-note-study-toggle');
          const style = getComputedStyle(icon);
          return {
            name: style.animationName,
            duration: Number.parseFloat(style.animationDuration) || 0,
          };
        });
        check.noteStudyFeedback = noteStudyMotion.name === 'motion-note-study-icon-pop'
          && noteStudyMotion.duration >= .21 && noteStudyMotion.duration <= .27;
        const profileStatusMotion = await homePage.evaluate(() => {
          const status = document.createElement('span');
          status.className = 'cz-status motion-profile-status-change';
          status.dataset.state = 'saved';
          status.textContent = 'All changes saved';
          document.body.append(status);
          const style = getComputedStyle(status);
          return {
            name: style.animationName,
            duration: Number.parseFloat(style.animationDuration) || 0,
          };
        });
        check.profileStatusMotion = profileStatusMotion.name === 'motion-profile-status-change'
          && profileStatusMotion.duration >= .17 && profileStatusMotion.duration <= .23;
        const appearanceModeMotion = await homePage.evaluate(() => {
          const group = document.createElement('div');
          group.className = 'mode-seg';
          const button = document.createElement('button');
          button.className = 'motion-profile-mode-selected';
          group.append(button);
          document.body.append(group);
          const style = getComputedStyle(button);
          return {
            name: style.animationName,
            duration: Number.parseFloat(style.animationDuration) || 0,
          };
        });
        check.appearanceModeFeedback = appearanceModeMotion.name === 'motion-profile-mode-selected'
          && appearanceModeMotion.duration >= .18 && appearanceModeMotion.duration <= .23;
        const liveListMotion = await homePage.evaluate(() => {
          const classes = [
            'achievement-overview', 'achievement-group', 'achievement-item',
            'challenge-item', 'daily-gem-rewards', 'daily-gem-day',
            'shop-group', 'gem-store', 'gem-item', 'leaderboard',
            'activity', 'profile-card', 'duel-card', 'duel-pane',
            'board-list', 'activity-list', 'duel-open'
          ];
          const list = classes.map(className => {
            const node = document.createElement('div');
            node.className = className;
            document.body.append(node);
            return getComputedStyle(node).animationName;
          });
          const earned = document.createElement('article');
          earned.className = 'achievement-item is-newly-earned';
          const earnedIcon = document.createElement('span');
          earnedIcon.className = 'achievement-icon';
          earned.append(earnedIcon);
          document.body.append(earned);
          const completed = document.createElement('article');
          completed.className = 'challenge-item is-just-completed';
          const completedIcon = document.createElement('span');
          completedIcon.className = 'challenge-icon';
          completed.append(completedIcon);
          document.body.append(completed);
          return {
            list,
            earned: getComputedStyle(earnedIcon).animationName,
            completed: getComputedStyle(completedIcon).animationName,
          };
        });
        check.repeatEntrySuppressed = liveListMotion.list.every(name => name === 'none');
        check.targetedRewardMotionPreserved = liveListMotion.earned === 'motion-reward-pop'
          && liveListMotion.completed === 'motion-challenge-complete-pop';
        const duelAnswerMotion = await homePage.evaluate(() => {
          const make = state => {
            const button = document.createElement('button');
            button.className = 'option is-' + state;
            const group = document.createElement('div');
            group.className = 'duel-opts';
            group.append(button);
            document.body.append(group);
            const style = getComputedStyle(button);
            return {
              name: style.animationName,
              duration: Number.parseFloat(style.animationDuration) || 0,
            };
          };
          return { correct: make('correct'), wrong: make('wrong') };
        });
        check.duelAnswerFeedback = duelAnswerMotion.correct.name === 'motion-answer-feedback'
          && duelAnswerMotion.wrong.name === 'motion-answer-feedback'
          && duelAnswerMotion.correct.duration >= .21 && duelAnswerMotion.correct.duration <= .27
          && duelAnswerMotion.wrong.duration >= .21 && duelAnswerMotion.wrong.duration <= .27;
        const notesTopicMotion = await homePage.evaluate(() => {
          const sidebar = document.createElement('div');
          sidebar.id = 'notes-topic-motion-test';
          sidebar.id = 'notes-sidebar';
          const topic = document.createElement('button');
          topic.className = 'notes-topic-item motion-note-topic-selected';
          sidebar.append(topic);
          document.body.append(sidebar);
          const style = getComputedStyle(topic);
          return {
            name: style.animationName,
            duration: Number.parseFloat(style.animationDuration) || 0,
          };
        });
        check.notesTopicFeedback = notesTopicMotion.name === 'motion-note-topic-selected'
          && notesTopicMotion.duration >= .17 && notesTopicMotion.duration <= .23;
        const noteContentMotion = await homePage.evaluate(() => {
          // Use the app's existing #note-body element; do not duplicate its ID.
          const activeBody = document.querySelector('#note-body');
          if (!activeBody) return { active: 'none', quiet: 'missing' };
          const activeSection = document.createElement('section');
          activeSection.className = 'note-section';
          activeBody.append(activeSection);
          activeBody.classList.add('motion-note-content-enter');
          const quietBody = document.createElement('div');
          const quietSection = document.createElement('section');
          quietSection.className = 'note-section';
          quietBody.append(quietSection);
          document.body.append(quietBody);
          return {
            active: getComputedStyle(activeSection).animationName,
            quiet: getComputedStyle(quietSection).animationName,
          };
        });
        check.noteContentEntrance = noteContentMotion.active === 'motion-learning-rise'
          && noteContentMotion.quiet === 'none';
        const noteFontMotion = await homePage.evaluate(() => {
          const button = document.createElement('button');
          button.dataset.font = 'lg';
          button.className = 'motion-note-font-selected';
          document.body.append(button);
          const style = getComputedStyle(button);
          return {
            name: style.animationName,
            duration: Number.parseFloat(style.animationDuration) || 0,
          };
        });
        check.noteFontFeedback = noteFontMotion.name === 'motion-note-font-selected'
          && noteFontMotion.duration >= .16 && noteFontMotion.duration <= .21;
        const noteSubjectMotion = await homePage.evaluate(() => {
          const button = document.createElement('button');
          button.dataset.notesSub = 'maths';
          button.className = 'motion-note-subject-selected';
          const toolbar = document.createElement('div');
          toolbar.className = 'notes-subject-grid';
          toolbar.append(button);
          document.body.append(toolbar);
          const style = getComputedStyle(button);
          return {
            name: style.animationName,
            duration: Number.parseFloat(style.animationDuration) || 0,
          };
        });
        check.noteSubjectFeedback = noteSubjectMotion.name === 'motion-note-subject-selected'
          && noteSubjectMotion.duration >= .17 && noteSubjectMotion.duration <= .23;
        const noteLevelMotion = await homePage.evaluate(() => {
          const picker = document.createElement('div');
          picker.className = 'notes-level-picker';
          const chip = document.createElement('button');
          chip.className = 'motion-note-level-selected';
          chip.dataset.level = 'jhs2';
          picker.append(chip);
          document.body.append(picker);
          const style = getComputedStyle(chip);
          return {
            name: style.animationName,
            duration: Number.parseFloat(style.animationDuration) || 0,
          };
        });
        check.noteLevelFeedback = noteLevelMotion.name === 'motion-note-level-selected'
          && noteLevelMotion.duration >= .17 && noteLevelMotion.duration <= .23;
        await homePage.emulateMedia({ reducedMotion: 'reduce' });
        check.challengeCompletionReducedMotion = await homePage.evaluate(() => {
          const item = document.querySelector('#motion-challenge-complete-test');
          const icon = item?.querySelector('.challenge-icon');
          const reward = item?.querySelector('.challenge-reward');
          return !!icon && !!reward
            && window.__auditReducedMotionApplied(icon)
            && window.__auditReducedMotionApplied(reward);
        });
        check.newAchievementReducedMotion = await homePage.evaluate(() => {
          const icon = document.querySelector('.achievement-item.is-newly-earned .achievement-icon');
          return !!icon && window.__auditReducedMotionApplied(icon);
        });
        check.bookmarkReducedMotion = await homePage.evaluate(() => {
          const icons = [
            document.querySelector('#motion-bookmark-save-test .icon'),
            document.querySelector('#motion-bookmark-remove-test .icon')
          ];
          return icons.every(icon => icon && window.__auditReducedMotionApplied(icon));
        });
        check.boardFilterReducedMotion = await homePage.evaluate(() => {
          const button = document.querySelector('.board-seg button.motion-board-filter-selected');
          return !!button && window.__auditReducedMotionApplied(button);
        });
        check.duelReducedMotion = await homePage.evaluate(() => {
          const buttons = [
            document.querySelector('.duel-modes button.motion-duel-mode-selected'),
            document.querySelector('.duel-seg button.motion-duel-option-selected'),
            document.querySelector('.duel-subject-picks > button.motion-duel-option-selected')
          ];
          return buttons.every(button => button && window.__auditReducedMotionApplied(button));
        });
        check.duelAnswerReducedMotion = await homePage.evaluate(() => {
          const buttons = [
            ...document.querySelectorAll('.duel-opts > .option.is-correct, .duel-opts > .option.is-wrong')
          ];
          return buttons.length === 2 && buttons.every(button => window.__auditReducedMotionApplied(button));
        });
        check.notesTopicReducedMotion = await homePage.evaluate(() => {
          const topic = document.querySelector('#notes-sidebar .notes-topic-item.motion-note-topic-selected');
          return !!topic && window.__auditReducedMotionApplied(topic);
        });
        check.noteContentReducedMotion = await homePage.evaluate(() => {
          const section = document.querySelector('.motion-note-content-enter > .note-section');
          return !!section && window.__auditReducedMotionApplied(section);
        });
        check.noteFontReducedMotion = await homePage.evaluate(() => {
          const button = document.querySelector('[data-font].motion-note-font-selected');
          return !!button && window.__auditReducedMotionApplied(button);
        });
        check.noteSubjectReducedMotion = await homePage.evaluate(() => {
          const button = document.querySelector('.notes-subject-grid [data-notes-sub].motion-note-subject-selected');
          return !!button && window.__auditReducedMotionApplied(button);
        });
        check.noteLevelReducedMotion = await homePage.evaluate(() => {
          const chip = document.querySelector('.notes-level-picker [data-level].motion-note-level-selected');
          return !!chip && window.__auditReducedMotionApplied(chip);
        });
        check.duelResultReducedMotion = await homePage.evaluate(() => {
          const title = document.querySelector('.duel-result-heading.motion-duel-result-title-enter');
          return !!title && window.__auditReducedMotionApplied(title);
        });
        check.adminSectionReducedMotion = await homePage.evaluate(() => {
          const body = document.querySelector('.adm-body.motion-admin-section-enter');
          return !!body && window.__auditReducedMotionApplied(body);
        });
        check.noteStudyReducedMotion = await homePage.evaluate(() => {
          const icon = document.querySelector('#note-studied .icon');
          return !!icon && window.__auditReducedMotionApplied(icon);
        });
        check.profileStatusReducedMotion = await homePage.evaluate(() => {
          const status = document.querySelector('.cz-status.motion-profile-status-change');
          return !!status && window.__auditReducedMotionApplied(status);
        });
        check.appearanceModeReducedMotion = await homePage.evaluate(() => {
          const button = document.querySelector('.mode-seg button.motion-profile-mode-selected');
          return !!button && window.__auditReducedMotionApplied(button);
        });
        await homePage.evaluate(() => {
          const overlay = document.createElement('div');
          overlay.id = 'motion-overlay-reduced-test';
          overlay.className = 'friend-modal';
          document.body.append(overlay);
          window.__reducedOverlayDone = false;
          window.App.dismissOverlay(overlay, () => { window.__reducedOverlayDone = true; });
        });
        check.overlayReducedMotion = await homePage.evaluate(() =>
          window.__reducedOverlayDone === true && !document.querySelector('#motion-overlay-reduced-test')
        );
        await homePage.emulateMedia({ reducedMotion: 'no-preference' });
        check.mobileHeaderPinned = !viewport.mobile || await homePage.evaluate(async () => {
          window.scrollTo(0, 620);
          await new Promise(resolve => setTimeout(resolve, 120));
          const nav = document.getElementById('site-nav');
          const rect = nav?.getBoundingClientRect();
          return !!nav && getComputedStyle(nav).position === 'fixed'
            && !!rect && Math.abs(rect.top) <= 1 && rect.bottom > 0;
        });
        stage = 'mobile coin reward flight';
        await homePage.evaluate(() => {
          const source = document.createElement('div');
          source.id = 'reward-motion-test-source';
          source.style.cssText = 'position:fixed;left:18px;bottom:112px;width:36px;height:36px;z-index:2;';
          const target = document.createElement('div');
          target.id = 'reward-motion-test-target';
          target.className = 'account-coins';
          target.style.cssText = 'position:fixed;right:18px;top:18px;width:88px;height:36px;z-index:2;';
          document.body.append(source, target);
          if (typeof window.animateCurrencyReward !== 'function') throw new Error('Currency reward function is not available to the browser.');
          window.animateCurrencyReward('coins', 4, 5, source.getBoundingClientRect(), target);
        });
        await homePage.waitForSelector('#bece-reward-flight-layer .reward-flight-token', { timeout: 3000 });
        await homePage.waitForTimeout(230);
        const coinFlightState = await homePage.evaluate(() => {
          const layer = document.getElementById('bece-reward-flight-layer');
          const tokens = [...(layer?.querySelectorAll('.reward-flight-token-coins') || [])];
          const first = tokens[0];
          if (!layer || layer.parentElement !== document.documentElement || !first) return { visible: false, count: 0 };
          const rect = first.getBoundingClientRect();
          return {
            visible: Number(getComputedStyle(first).opacity) > .85
              && rect.width >= 16 && rect.height >= 16
              && rect.right > 0 && rect.bottom > 0
              && rect.left < window.innerWidth && rect.top < window.innerHeight,
            count: tokens.length
          };
        });
        check.coinFlightVisible = coinFlightState.visible;
        check.coinFlightParticles = coinFlightState.count >= 3;
        const firstBurstId = await homePage.evaluate(() =>
          document.querySelector('#bece-reward-flight-layer .reward-flight-token-coins')?.dataset.rewardBurst || ''
        );
        await homePage.evaluate(() => {
          const source = document.getElementById('reward-motion-test-source');
          const target = document.getElementById('reward-motion-test-target');
          window.animateCurrencyReward('coins', 5, 6, source.getBoundingClientRect(), target);
        });
        // Wait for a different burst ID so this verifies the queued reward really
        // begins after the first animation, not merely that the first is still visible.
        await homePage.waitForFunction(previousBurst => {
          const tokens = [...(document.querySelector('#bece-reward-flight-layer')?.querySelectorAll('.reward-flight-token-coins') || [])];
          return !!previousBurst && tokens.length >= 3
            && tokens.every(token => token.dataset.rewardBurst !== previousBurst);
        }, firstBurstId, { timeout: 5000 });
        check.queuedCoinFlightVisible = await homePage.evaluate(() => {
          const layer = document.getElementById('bece-reward-flight-layer');
          const tokens = [...(layer?.querySelectorAll('.reward-flight-token-coins') || [])];
          const token = tokens[0];
          if (!layer || tokens.length < 3 || !token) return false;
          const rect = token.getBoundingClientRect();
          return Number(getComputedStyle(token).opacity) > .5
            && rect.right > 0 && rect.bottom > 0
            && rect.left < window.innerWidth && rect.top < window.innerHeight;
        });
        await homePage.close();

        stage = 'quiz setup';
        try {
          await motionPage.emulateMedia({ reducedMotion: 'no-preference' });
          // Reconfirm the one-subject setup is valid before pressing Start.
          await motionPage.locator('#quiz-subject-count [data-subject-count="1"]').click();
          const socialSubject = motionPage.locator('[data-setup-sub="social"]');
          if (await socialSubject.getAttribute('aria-pressed') !== 'true') await socialSubject.click();
          const startState = await motionPage.evaluate(() => ({
            bodyScreen: document.body?.dataset?.screen || '',
            appScreen: window.App?.screen || '',
            startDisabled: !!document.querySelector('#setup-start')?.disabled,
            startText: document.querySelector('#setup-start')?.textContent?.trim() || '',
            selectedSubjects: [...document.querySelectorAll('[data-setup-sub][aria-pressed="true"]')].map(node => node.dataset.setupSub),
            selectedCount: [...document.querySelectorAll('[data-subject-count][aria-pressed="true"]')].map(node => node.dataset.subjectCount),
            availableQuestions: document.querySelector('#setup-pool')?.textContent || '',
            topic: document.querySelector('#topic-sel')?.value || '',
            reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          }));
          console.log('Quiz setup before Start — ' + viewport.name + ': ' + JSON.stringify(startState));
          await motionPage.locator('#setup-start').click();
          try {
            await motionPage.waitForFunction(() => document.body?.dataset?.screen === 'quiz', null, { timeout: 30000 });
          } catch (error) {
            const state = await motionPage.evaluate(() => ({
              screen: document.body?.dataset?.screen || '',
              appScreen: window.App?.screen || '',
              disabled: !!document.querySelector('#setup-start')?.disabled,
              startText: document.querySelector('#setup-start')?.textContent?.trim() || '',
              selectedSubjects: [...document.querySelectorAll('[data-setup-sub][aria-pressed="true"]')].map(node => node.dataset.setupSub),
              selectedCount: [...document.querySelectorAll('[data-subject-count][aria-pressed="true"]')].map(node => node.dataset.subjectCount),
              availableQuestions: document.querySelector('#setup-pool')?.textContent || '',
              toast: [...document.querySelectorAll('.toast')].map(node => node.textContent).join(' | '),
              reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
            }));
            throw new Error(String(error) + '; quiz state=' + JSON.stringify(state));
          }
          check.quizStart = true;
          await motionPage.waitForTimeout(70);
          check.quizWalletMarkup = await motionPage.evaluate(() =>
            !!document.querySelector('#quiz-reward-wallet .quiz-wallet-coins')
            && !!document.querySelector('#quiz-reward-wallet .quiz-wallet-gems')
          );
          const questionState = await motionPage.evaluate(() => ({
            reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
            card: getComputedStyle(document.querySelector('#qcard')).animationName,
            option: getComputedStyle(document.querySelector('#opts .option')).animationName,
          }));
          check.reducedMotion = questionState.reduced === false;
          check.question = questionState.card === 'motion-question-arrive' && questionState.option === 'motion-option-arrive';
          await motionPage.locator('#opts .option').first().click();
          await motionPage.waitForFunction(() => !document.querySelector('#expl-box')?.hidden, null, { timeout: 5000 });
          const feedbackState = await motionPage.evaluate(() => ({
            answer: getComputedStyle(document.querySelector('#opts .option.is-correct, #opts .option.is-wrong')).animationName,
            explanation: getComputedStyle(document.querySelector('#expl-box')).animationName,
          }));
          check.answerFeedback = feedbackState.answer === 'motion-answer-feedback' && feedbackState.explanation === 'motion-learning-rise';

          stage = 'quiz results';
          const questionTotal = Number(await motionPage.locator('#qtotal').textContent());
          for (let questionIndex = 1; questionIndex < questionTotal; questionIndex++) {
            await motionPage.locator('#next-question-btn').click();
            await motionPage.locator('#opts .option').first().click();
          }
          await motionPage.locator('#next-question-btn').click();
          await motionPage.waitForFunction(() => document.querySelector('#results')?.hidden === false, null, { timeout: 10000 });
          const resultsState = await motionPage.evaluate(() => ({
            panel: getComputedStyle(document.querySelector('#results')).animationName,
            score: getComputedStyle(document.querySelector('#score-ring')).animationName,
          }));
          check.results = resultsState.panel === 'motion-results-major-enter' && resultsState.score === 'motion-score-ring-reveal';


        } catch (error) {
          check.quizStartError = String(error);
          const quizFailureState = await motionPage.evaluate(() => ({
            screen: document.body?.dataset?.screen || '',
            appScreen: window.App?.screen || '',
            startDisabled: !!document.querySelector('#setup-start')?.disabled,
            selectedSubjects: [...document.querySelectorAll('[data-setup-sub][aria-pressed="true"]')].map(node => node.dataset.setupSub),
            availableQuestions: document.querySelector('#setup-pool')?.textContent || '',
            toast: [...document.querySelectorAll('.toast')].map(node => node.textContent).join(' | '),
            reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          })).catch(diagnosticError => ({ diagnosticError: String(diagnosticError) }));
          console.log('Quiz setup diagnostic — ' + viewport.name + ': ' + JSON.stringify({
            error: String(error),
            state: quizFailureState
          }));
          await motionPage.close().catch(() => {});
        }
        stage = 'revision notes';
        const notesPage = await motionContext.newPage();
        await notesPage.goto(`${BASE}/#/notes`, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await notesPage.waitForFunction(() => document.body?.dataset?.screen === 'notes', null, { timeout: 30000 });
        await notesPage.locator('[data-notes-view="essays"]').click();
        await notesPage.waitForFunction(() => document.querySelector('#notes-essay-view')?.hidden === false, null, { timeout: 10000 });
        await notesPage.waitForTimeout(50);
        check.essaysPanel = await notesPage.evaluate(() =>
          getComputedStyle(document.querySelector('#notes-essay-view')).animationName === 'motion-tab-panel-enter'
        );
        await notesPage.locator('[data-notes-view="notes"]').click();
        await notesPage.waitForFunction(() => document.querySelector('#notes-content')?.hidden === false, null, { timeout: 10000 });
        await notesPage.waitForTimeout(50);
        check.notesPanel = await notesPage.evaluate(() =>
          getComputedStyle(document.querySelector('#notes-content')).animationName === 'motion-tab-panel-enter'
        );
        const openPagesTrigger = notesPage.locator('.notes-workspace-pages-trigger');
        await openPagesTrigger.click();
        await notesPage.waitForFunction(() => {
          const overlay = document.querySelector('.notes-workspace-open-pages');
          return !!overlay && !overlay.hidden;
        }, null, { timeout: 10000 });
        await notesPage.waitForTimeout(50);
        check.notesWorkspaceNavigation = await notesPage.evaluate(() => {
          const overlay = document.querySelector('.notes-workspace-open-pages:not([hidden])');
          const sheet = overlay?.querySelector('.notes-workspace-open-pages-sheet');
          const nav = overlay?.querySelector('.notes-workspace-open-pages-nav');
          const mobile = matchMedia('(max-width: 979px)').matches;
          const rect = sheet?.getBoundingClientRect();
          const viewportHeight = window.visualViewport?.height || window.innerHeight;
          return !!overlay && !!sheet && !!nav
            && overlay.getAttribute('role') === 'dialog'
            && overlay.getAttribute('aria-modal') === (mobile ? 'true' : 'false')
            && (mobile
              ? overlay.parentElement === document.body
                && rect.top >= 0 && rect.bottom <= viewportHeight + 1
                && document.elementFromPoint(8, Math.max(8, viewportHeight - 8)) === overlay
              : !!overlay.parentElement?.closest('.notes-workspace-topbar-actions'))
            && getComputedStyle(nav).minHeight === '0px'
            && getComputedStyle(nav).overflowY === 'auto';
        });
        await notesPage.locator('.notes-workspace-open-pages-close').click();
        await notesPage.close();

        stage = 'Coins and Gems shop tab transitions';
        const shopPage = await motionContext.newPage();
        await shopPage.goto(BASE + '/#/shop', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await shopPage.waitForFunction(() => document.body?.dataset?.screen === 'shop', null, { timeout: 30000 });
        await shopPage.locator('[data-shop-tab="gems"]').click();
        await shopPage.waitForFunction(() => document.querySelector('#gemshop-body')?.hidden === false, null, { timeout: 10000 });
        await shopPage.waitForTimeout(50);
        check.gemsPanel = await shopPage.evaluate(() =>
          getComputedStyle(document.querySelector('#gemshop-body')).animationName === 'motion-tab-panel-enter'
        );
        await shopPage.locator('[data-shop-tab="coins"]').click();
        await shopPage.waitForFunction(() => document.querySelector('#shop-body')?.hidden === false, null, { timeout: 10000 });
        await shopPage.waitForTimeout(50);
        check.coinsPanel = await shopPage.evaluate(() =>
          getComputedStyle(document.querySelector('#shop-body')).animationName === 'motion-tab-panel-enter'
        );
        await shopPage.close();

        stage = 'flashcards';
        const flashPage = await motionContext.newPage();
        await flashPage.goto(`${BASE}/#/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await flashPage.waitForFunction(() => document.body?.dataset?.screen === 'home', null, { timeout: 30000 });
        const disclosure = flashPage.locator('#flashcard-disclosure');
        await flashPage.locator('#flashcard-disclosure > summary').click();
        await flashPage.waitForFunction(() => document.querySelector('#flashcard-disclosure')?.open === true, null, { timeout: 5000 });
        await flashPage.locator('#flash-start').click();
        await flashPage.waitForFunction(() => document.querySelector('#flash-session')?.hidden === false, null, { timeout: 10000 });
        await flashPage.waitForTimeout(70);
        const flashState = await flashPage.evaluate(() => ({
          reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
          entrance: getComputedStyle(document.querySelector('#flash-flip')).animationName,
          transition: getComputedStyle(document.querySelector('#flash-card')).transitionProperty,
        }));
        await flashPage.locator('#flash-reveal').click();
        await flashPage.waitForFunction(() => document.querySelector('#flash-flip')?.classList.contains('is-flipped'), null, { timeout: 5000 });
        check.flashcard = flashState.entrance === 'motion-learning-rise'
          && flashState.transition.split(',').map(value => value.trim()).includes('transform');
        check.reducedMotion = check.reducedMotion && flashState.reduced === false;
        await flashPage.close();
      } catch (error) {
        check.error = `${stage}: ${String(error)}`;
      }
      report.motionChecks.push(check);
      for (const [key, passed] of Object.entries(check)) {
        if (['viewport', 'error', 'quizStartError'].includes(key)) continue;
        if (!passed) report.failures.push(`${viewport.name}/motion: ${key} check failed`);
      }
      if (check.error) report.failures.push(`${viewport.name}/motion: ${check.error}`);
      await motionContext.close();
      console.log(`Motion smoke check — ${viewport.name}: ${Object.entries(check).filter(([key, value]) => key !== 'viewport' && key !== 'error' && typeof value === 'boolean' && value).length}/${Object.entries(check).filter(([key, value]) => key !== 'viewport' && typeof value === 'boolean').length} passed`);
    }
  } finally {
    await browser.close();
  }

  report.failures.push(...sourceFailures);
  for (const error of report.pageErrors) report.failures.push(`${error.viewport}: uncaught browser exception: ${error.message}`);
  for (const failure of report.httpErrors) {
    try {
      if (new URL(failure.url).origin === new URL(BASE).origin) {
        report.failures.push(`${failure.viewport}: HTTP ${failure.status} ${failure.url}`);
      }
    } catch {}
  }
  for (const timeout of report.loadingTimeouts) report.failures.push(timeout);
  fs.writeFileSync(path.join(OUTPUT_DIR, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`Saved ${report.screenshots.length} screenshots.`);
  console.log(`Page errors: ${report.pageErrors.length}; console errors: ${report.consoleErrors.length}; failed requests: ${report.failedRequests.length}`);
  console.log(`Audit failures: ${report.failures.length}`);
  if (report.failures.length) {
    for (const failure of report.failures) console.error(`FAIL: ${failure}`);
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
