'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('typed content renderer loads after validation and is included in the versioned offline shell', () => {
  const index = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
  const serviceWorker = fs.readFileSync(path.join(__dirname, '../../sw.js'), 'utf8');
  const validatorScript = index.indexOf('<script src="js/notes/notes-content-validation.js"></script>');
  const rendererScript = index.indexOf('<script src="js/notes/notes-content-renderer.js"></script>');
  const readerScript = index.indexOf('<script src="js/notes/notes-reader.js"></script>');
  const notesCoreScript = index.indexOf('<script src="js/notes/notes-core.js"></script>');

  assert.ok(validatorScript >= 0, 'the lesson validator must load in the app shell');
  assert.ok(rendererScript > validatorScript, 'the typed renderer must load after lesson validation');
  assert.ok(readerScript > rendererScript, 'the reader must load after the typed renderer');
  assert.ok(notesCoreScript > readerScript, 'the reader must load before Notes integration');
  assert.match(serviceWorker, /const CACHE = 'bece-v186';/);
  assert.match(serviceWorker, /'\.\/js\/notes\/notes-content-renderer\.js'/);
  assert.match(serviceWorker, /'\.\/js\/notes\/notes-reader-state\.js'/);
  assert.match(serviceWorker, /'\.\/js\/notes\/notes-reader\.js'/);
  assert.match(serviceWorker, /ks\.filter\(k => k !== CACHE\)/);
});
