'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let readerApi = null;
try { readerApi = require('../../js/notes/notes-reader.js'); }
catch (error) { if (error.code !== 'MODULE_NOT_FOUND') throw error; }

function requireReader() {
  assert.ok(readerApi, 'Notes reader module must exist before its contract can be used');
  return readerApi;
}

function makeDom() {
  const document = {
    createElement(tagName) {
      return {
        tagName: String(tagName).toUpperCase(), children: [], attributes: {},
        className: '', textContent: '', value: '', disabled: false, hidden: false,
        listeners: {}, scrollCount: 0,
        setAttribute(name, value) { this.attributes[name] = String(value); },
        getAttribute(name) { return this.attributes[name] ?? null; },
        append(...nodes) { nodes.forEach(node => this.appendChild(node)); },
        appendChild(node) { this.children.push(node); node.parentNode = this; return node; },
        replaceChildren(...nodes) { this.children = []; nodes.forEach(node => this.appendChild(node)); },
        addEventListener(type, fn) { this.listeners[type] = fn; },
        click() { this.listeners.click?.({ target: this, currentTarget: this }); },
        scrollIntoView() { this.scrollCount += 1; },
        removeChild(node) { this.children = this.children.filter(child => child !== node); node.parentNode = null; }
      };
    },
    createElementNS(namespaceURI, tagName) {
      const node = this.createElement(tagName); node.namespaceURI = namespaceURI; return node;
    },
    createTextNode(text) {
      const node = this.createElement('#text'); node.textContent = String(text); node.nodeType = 3; return node;
    }
  };
  const root = document.createElement('div'); root.ownerDocument = document;
  return { document, root };
}
function flatten(root) {
  const result = [];
  const visit = node => { result.push(node); (node.children || []).forEach(visit); };
  visit(root); return result;
}
function find(root, predicate) { return flatten(root).find(predicate) || null; }
function lessonFixture() {
  return require('../../js/notes/content/mathematics/jhs-1.js')
    .getLessonById('math-jhs1-place-value-large-numbers');
}

test('reader renders a semantic lesson heading, all sections, TOC and truthful draft status', () => {
  const { root } = makeDom();
  requireReader().renderReader(root, lessonFixture(), { fontSize:'normal', bookmarked:false, lastReadSectionId:null, annotations:[] });
  const nodes = flatten(root.children[0]);
  assert.ok(nodes.some(node => node.tagName === 'H1' && node.textContent === 'Place Value and Large Numbers'));
  assert.ok(nodes.some(node => node.className === 'notes-reader-prior-knowledge-text' && /learners can read/i.test(node.textContent)));
  assert.ok(nodes.filter(node => node.className === 'notes-reader-section').length >= 3);
  assert.ok(nodes.some(node => node.tagName === 'SUMMARY' && /lesson contents/i.test(node.textContent)));
  assert.ok(nodes.some(node => /Draft preview/i.test(node.textContent)));
  assert.ok(nodes.some(node => /not published/i.test(node.textContent)));
});

test('reader contents navigation scrolls to the selected section and updates reading position', () => {
  const { root } = makeDom(); let saved = null;
  requireReader().renderReader(root, lessonFixture(), { lastReadSectionId:null, annotations:[] }, {
    onPositionChange(lessonId, sectionId) { saved = { lessonId, sectionId }; }
  });
  const toc = find(root.children[0], node => node.getAttribute?.('data-section-target') === 'powers-of-ten');
  assert.ok(toc); toc.click();
  const section = find(root.children[0], node => node.id === 'notes-reader-section-powers-of-ten');
  assert.equal(section.scrollCount, 1);
  assert.deepEqual(saved, { lessonId:'math-jhs1-place-value-large-numbers', sectionId:'powers-of-ten' });
  const position = find(root.children[0], node => node.getAttribute?.('data-reading-position') === 'true');
  assert.match(position.textContent, /section 2 of/i);
});

test('reader font-size controls, bookmark and back actions are interactive and labelled', () => {
  const { root } = makeDom(); const calls = [];
  requireReader().renderReader(root, lessonFixture(), { fontSize:'normal', bookmarked:false, annotations:[] }, {
    onBack() { calls.push('back'); },
    onFontSizeChange(size) { calls.push(['font', size]); },
    onBookmarkToggle() { calls.push('bookmark'); }
  });
  const large = find(root.children[0], node => node.getAttribute?.('data-font-size') === 'large');
  assert.ok(large); large.click();
  const bookmark = find(root.children[0], node => node.getAttribute?.('data-reader-action') === 'bookmark');
  assert.ok(bookmark); assert.equal(bookmark.getAttribute('aria-pressed'), 'false'); bookmark.click();
  find(root.children[0], node => node.getAttribute?.('data-reader-action') === 'back').click();
  assert.deepEqual(calls, [['font','large'], 'bookmark', 'back']);
});

test('reader section annotations can be saved and removed with visible status feedback', () => {
  const { root } = makeDom(); const calls = []; const state = { annotations:[] };
  requireReader().renderReader(root, lessonFixture(), state, {
    onAnnotationSave(lessonId, sectionId, text) { calls.push(['save', lessonId, sectionId, text]); },
    onAnnotationRemove(lessonId, sectionId) { calls.push(['remove', lessonId, sectionId]); }
  });
  const save = find(root.children[0], node => node.getAttribute?.('data-annotation-action') === 'save' && node.getAttribute?.('data-section-id') === 'powers-of-ten');
  const textarea = find(root.children[0], node => node.tagName === 'TEXTAREA' && node.getAttribute?.('data-annotation-section') === 'powers-of-ten');
  assert.ok(save && textarea);
  textarea.value = 'Each place is ten times the one to its right.'; save.click();
  assert.deepEqual(calls[0], ['save','math-jhs1-place-value-large-numbers','powers-of-ten','Each place is ten times the one to its right.']);
  const status = find(root.children[0], node => node.getAttribute?.('data-annotation-status') === 'powers-of-ten');
  assert.match(status.textContent, /saved locally/i);
  assert.deepEqual(state.annotations, [{ sectionId: 'powers-of-ten', text: 'Each place is ten times the one to its right.' }]);
  const remove = find(root.children[0], node => node.getAttribute?.('data-annotation-action') === 'remove' && node.getAttribute?.('data-section-id') === 'powers-of-ten');
  assert.ok(remove, 'a saved annotation should expose its remove control');
  remove.click();
  assert.deepEqual(calls[1], ['remove','math-jhs1-place-value-large-numbers','powers-of-ten']);
  assert.match(status.textContent, /removed locally/i);
  assert.deepEqual(state.annotations, []);
  assert.equal(find(root.children[0], node => node.getAttribute?.('data-annotation-action') === 'remove' && node.getAttribute?.('data-section-id') === 'powers-of-ten'), null);
});

test('reader disables unavailable previous/next destinations and safely rejects invalid lessons', () => {
  const { root } = makeDom();
  requireReader().renderReader(root, lessonFixture(), { annotations:[] });
  assert.equal(find(root.children[0], node => node.getAttribute?.('data-reader-action') === 'previous').disabled, true);
  assert.equal(find(root.children[0], node => node.getAttribute?.('data-reader-action') === 'next').disabled, true);
  requireReader().renderReader(root, { id:'bad', title:'<script>bad</script>' });
  assert.match(root.children[0].textContent, /lesson content is unavailable/i);
  assert.equal(find(root.children[0], node => node.tagName === 'SCRIPT'), null);
});
