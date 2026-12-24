'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let rendererApi = null;
try {
  rendererApi = require('../../js/notes/notes-content-renderer.js');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

function requireRenderer() {
  assert.ok(rendererApi, 'Notes content renderer module must exist before its contract can be used');
  return rendererApi;
}

class FakeNode {
  constructor(tagName, namespaceURI = null, nodeType = 1, text = '') {
    this.tagName = tagName;
    this.namespaceURI = namespaceURI;
    this.nodeType = nodeType;
    this.children = [];
    this.attributes = {};
    this.className = '';
    this.parentNode = null;
    this.valueText = text;
  }
  set textContent(value) {
    this.children = [];
    this.valueText = String(value);
  }
  get textContent() {
    if (this.nodeType === 3) return this.valueText;
    return this.valueText + this.children.map(child => child.textContent).join('');
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
  append(...nodes) {
    nodes.forEach(node => this.appendChild(node));
  }
  appendChild(node) {
    this.children.push(node);
    node.parentNode = this;
    return node;
  }
  replaceChildren(...nodes) {
    this.children = [];
    nodes.forEach(node => this.appendChild(node));
  }
}

class FakeDocument {
  createElement(tagName) {
    return new FakeNode(String(tagName).toUpperCase());
  }
  createElementNS(namespaceURI, qualifiedName) {
    return new FakeNode(qualifiedName, namespaceURI);
  }
  createTextNode(text) {
    return new FakeNode('#text', null, 3, String(text));
  }
}

function collect(root, predicate = () => true) {
  const result = [];
  const walk = node => {
    if (predicate(node)) result.push(node);
    (node.children || []).forEach(walk);
  };
  walk(root);
  return result;
}

test('renderer converts supported prose and headings into semantic DOM nodes', () => {
  const document = new FakeDocument();
  const nodes = requireRenderer().renderBlocks(document, [
    { id: 'p', type: 'paragraph', text: 'A digit has a place.' },
    { id: 'h', type: 'heading', text: 'The place-value chart', level: 3 },
    { id: 'k', type: 'key-idea', text: 'Each step left is ten times greater.' },
    { id: 'l', type: 'list', items: ['Units', 'Tens'], ordered: false }
  ]);
  assert.deepEqual(nodes.map(node => node.tagName), ['P', 'H3', 'ASIDE', 'UL']);
  assert.equal(nodes[0].textContent, 'A digit has a place.');
  assert.equal(nodes[1].textContent, 'The place-value chart');
  assert.equal(nodes[2].textContent, 'Each step left is ten times greater.');
  assert.deepEqual(nodes[3].children.map(item => item.textContent), ['Units', 'Tens']);
});

test('renderer treats HTML-looking lesson text as text, never as parsed markup', () => {
  const document = new FakeDocument();
  const maliciousLookingText = '<img src=x onerror=alert(1)><script>doNotRun()</script>';
  const nodes = requireRenderer().renderBlocks(document, [
    { id: 'literal', type: 'paragraph', text: maliciousLookingText }
  ]);
  assert.equal(nodes[0].textContent, maliciousLookingText);
  assert.deepEqual(collect(nodes[0], node => node.tagName === 'SCRIPT' || node.tagName === 'IMG'), []);
  assert.equal(nodes[0].innerHTML, undefined);
});

test('renderer builds worked examples and tables with semantic structure', () => {
  const document = new FakeDocument();
  const nodes = requireRenderer().renderBlocks(document, [
    {
      id: 'example',
      type: 'worked-example',
      prompt: 'Find the value of the 5 in 5,204.',
      steps: [
        { id: 'one', text: 'The digit 5 is in the thousands place.' },
        { id: 'two', text: 'Its value is 5,000.' }
      ]
    },
    {
      id: 'table',
      type: 'table',
      headers: ['Place', 'Value'],
      rows: [['Thousands', '5,000'], ['Hundreds', '200']]
    }
  ]);
  assert.equal(nodes[0].tagName, 'SECTION');
  assert.ok(collect(nodes[0], node => node.tagName === 'OL').length === 1);
  assert.equal(nodes[1].tagName, 'FIGURE');
  assert.equal(collect(nodes[1], node => node.tagName === 'TH').length, 2);
  assert.equal(collect(nodes[1], node => node.tagName === 'TD').length, 4);
});

test('renderer uses native MathML namespace and an accessible linear text alternative', () => {
  const document = new FakeDocument();
  const nodes = requireRenderer().renderBlocks(document, [{
    id: 'power',
    type: 'math',
    mathml: {
      tag: 'msup',
      children: [
        { tag: 'mn', text: '10' },
        { tag: 'mn', text: '3' }
      ]
    },
    textAlternative: 'ten raised to the power of three'
  }]);
  const math = collect(nodes[0], node => node.tagName === 'math')[0];
  assert.ok(math);
  assert.equal(math.namespaceURI, 'http://www.w3.org/1998/Math/MathML');
  assert.equal(nodes[0].attributes.role, 'math');
  assert.equal(nodes[0].attributes['aria-label'], 'ten raised to the power of three');
  assert.ok(nodes[0].textContent.includes('ten raised to the power of three'));
});

test('renderer rejects unsupported MathML tags and attributes with a local fallback', () => {
  const document = new FakeDocument();
  const nodes = requireRenderer().renderBlocks(document, [
    {
      id: 'bad-math',
      type: 'math',
      mathml: { tag: 'script', text: 'bad' },
      textAlternative: 'invalid expression'
    },
    {
      id: 'bad-attribute',
      type: 'math',
      mathml: { tag: 'mi', text: 'x', attributes: { onclick: 'alert(1)' } },
      textAlternative: 'x'
    }
  ]);
  assert.equal(nodes.length, 2);
  nodes.forEach(node => assert.equal(node.getAttribute ? node.getAttribute('data-notes-content-error') : node.attributes['data-notes-content-error'], 'true'));
  assert.deepEqual(collect(nodes[0], node => node.tagName === 'SCRIPT'), []);
});

test('place-value explorer and quick-check use allowlisted adapters instead of content-supplied code', () => {
  const document = new FakeDocument();
  const calls = [];
  const nodes = requireRenderer().renderBlocks(document, [
    { id: 'explorer', type: 'place-value-explorer', number: '3507', label: 'Explore 3507' },
    { id: 'check', type: 'quick-check', prompt: 'Pick the thousands digit.', options: [] }
  ], {
    renderPlaceValueExplorer(documentRef, config) {
      calls.push(['explorer', config.number]);
      return documentRef.createElement('button');
    },
    renderQuickCheck(documentRef, config) {
      calls.push(['check', config.prompt]);
      return documentRef.createElement('fieldset');
    }
  });
  assert.deepEqual(calls, [
    ['explorer', '3507'],
    ['check', 'Pick the thousands digit.']
  ]);
  assert.deepEqual(nodes.map(node => node.tagName), ['BUTTON', 'FIELDSET']);
});

test('renderer degrades unknown blocks and missing activity adapters into visible safe notices', () => {
  const document = new FakeDocument();
  const nodes = requireRenderer().renderBlocks(document, [
    { id: 'unknown', type: 'custom-code', source: 'alert(1)' },
    { id: 'activity', type: 'place-value-explorer', number: '42' }
  ]);
  assert.equal(nodes.length, 2);
  nodes.forEach(node => assert.equal(node.attributes['data-notes-content-error'], 'true'));
  assert.match(nodes[0].textContent, /unavailable/i);
  assert.match(nodes[1].textContent, /unavailable/i);
});
