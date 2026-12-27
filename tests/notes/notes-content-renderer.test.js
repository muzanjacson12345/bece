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


test('renderer creates accessible, responsive SVG diagrams from approved mathematical variants', () => {
  const document = new FakeDocument();
  const variants = [
    'tenfold-groups',
    'multi-base-hierarchy',
    'one-billion',
    'beyond-one-billion',
    'labelled-blocks',
    'equivalent-groupings',
    'model-to-number',
    'expanded-form',
    'number-groups'
  ];
  variants.forEach((variant, index) => {
    const nodes = requireRenderer().renderBlocks(document, [{
      id: 'diagram-' + index,
      type: 'diagram',
      variant,
      title: 'A mathematical model',
      description: 'A labelled visual explanation of the model.'
    }]);
    const svg = collect(nodes[0], node => node.tagName === 'svg')[0];
    assert.ok(svg, variant + ' should render an SVG diagram');
    assert.equal(svg.attributes.role, 'img');
    assert.equal(svg.attributes['aria-labelledby'], 'notes-diagram-' + index + '-title notes-diagram-' + index + '-description');
    assert.equal(svg.attributes.viewBox, '0 0 640 220');
    assert.equal(svg.attributes['aria-label'], 'A mathematical model. A labelled visual explanation of the model.');
    assert.ok(collect(svg, node => node.tagName === 'title').length === 1);
    assert.ok(collect(svg, node => node.tagName === 'desc').length === 1);
    assert.ok(collect(svg, node => node.tagName === 'rect' || node.tagName === 'line' || node.tagName === 'text').length > 0);
    assert.equal(nodes[0].attributes['data-notes-block-id'], 'diagram-' + index);
  });
});

test('renderer rejects unknown diagram variants with a visible safe notice', () => {
  const document = new FakeDocument();
  const nodes = requireRenderer().renderBlocks(document, [{
    id: 'unknown-diagram',
    type: 'diagram',
    variant: 'arbitrary-markup',
    title: 'Unknown',
    description: 'Not a supported diagram.'
  }]);
  assert.equal(nodes[0].attributes['data-notes-content-error'], 'true');
});


test('the beyond-one-billion diagram matches the lesson example of 1.2 billion', () => {
  const document = new FakeDocument();
  const nodes = requireRenderer().renderBlocks(document, [{
    id: 'beyond-one-billion',
    type: 'diagram',
    variant: 'beyond-one-billion',
    title: 'One billion plus two hundred million',
    description: 'Ten large blocks make one billion; two additional blocks make 200,000,000.'
  }]);
  const svg = collect(nodes[0], node => node.tagName === 'svg')[0];
  assert.match(svg.textContent, /2 more = 200,000,000/);
  assert.match(svg.textContent, /Total: 12 blocks = 1,200,000,000/);
  assert.equal(collect(svg, node => node.tagName === 'rect').length, 13, 'one group frame plus twelve blocks');
});


test('tenfold diagram shows ten cubes and one rod as equal-value groupings', () => {
  const document = new FakeDocument();
  const nodes = requireRenderer().renderBlocks(document, [{
    id: 'tenfold-equivalence',
    type: 'diagram',
    variant: 'tenfold-groups',
    title: 'Ten cubes make one rod',
    description: 'Ten cubes, each worth 100,000, have the same total value as one rod worth 1,000,000.'
  }]);
  const svg = collect(nodes[0], node => node.tagName === 'svg')[0];
  const labels = collect(svg, node => node.tagName === 'text').map(node => node.textContent);
  assert.deepEqual(labels.slice(0, 6), [
    '10 cubes', '1,000,000', '=', '1 rod', '1,000,000', '×10'
  ]);
});
