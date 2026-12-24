'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const pathModule = require('node:path');

const cssPath = pathModule.join(__dirname, '../../css/notes.css');
const css = fs.readFileSync(cssPath, 'utf8');

test('subject titles use normal word wrapping instead of breaking inside a word', () => {
  const rules = [...css.matchAll(/\.notes-subject-title\s*\{([^}]*)\}/g)].map(match => match[1]);
  assert.ok(rules.length >= 2, 'both dashboard title rules should remain explicit');
  for (const rule of rules) {
    assert.match(rule, /overflow-wrap:\s*normal\s*;/);
    assert.match(rule, /word-break:\s*normal\s*;/);
  }
});

test('the smallest phone layout stacks subject icon and title to protect the full word', () => {
  const mobileRule = css.match(/@media\s*\(max-width:\s*399px\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(mobileRule, 'the narrow-phone breakpoint must remain defined');
  const selectRule = mobileRule[1].match(/\.notes-subject-select\s*\{([^}]*)\}/);
  assert.ok(selectRule, 'the mobile subject selector rule must be present');
  assert.match(selectRule[1], /flex-direction:\s*column\s*;/);
});
