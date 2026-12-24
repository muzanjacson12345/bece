'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let activities = null;
try {
  activities = require('../../js/notes/notes-math-activities.js');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

function requireActivities() {
  assert.ok(activities, 'Mathematics activity renderer must exist before its interactions can be tested');
  return activities;
}

class FakeNode {
  constructor(tagName) {
    this.tagName = String(tagName).toUpperCase();
    this.nodeType = 1;
    this.children = [];
    this.attributes = {};
    this.className = '';
    this.listeners = {};
    this.valueText = '';
    this.hidden = false;
    this.type = '';
  }
  set textContent(value) {
    this.children = [];
    this.valueText = String(value);
  }
  get textContent() {
    return this.valueText + this.children.map(child => child.textContent || '').join('');
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
  getAttribute(name) {
    return this.attributes[name] === undefined ? null : this.attributes[name];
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
  addEventListener(type, callback) {
    this.listeners[type] = callback;
  }
  click() {
    if (this.listeners.click) this.listeners.click({ currentTarget: this, target: this });
  }
}

class FakeDocument {
  createElement(tagName) {
    return new FakeNode(tagName);
  }
}

function findAll(root, predicate) {
  const found = [];
  const visit = node => {
    if (predicate(node)) found.push(node);
    (node.children || []).forEach(visit);
  };
  visit(root);
  return found;
}

function byAttribute(root, name, value) {
  return findAll(root, node => node.getAttribute && node.getAttribute(name) === value);
}

test('Place Value Explorer renders keyboard-operable digit buttons for each position', () => {
  const document = new FakeDocument();
  const explorer = requireActivities().renderPlaceValueExplorer(document, {
    number: '3507204018',
    label: 'Explore 3,507,204,018'
  });
  assert.equal(explorer.getAttribute('role'), 'group');
  assert.match(explorer.getAttribute('aria-label'), /3,507,204,018/);
  const digits = findAll(explorer, node => node.tagName === 'BUTTON');
  assert.equal(digits.length, 10);
  digits.forEach((button, index) => {
    assert.equal(button.type, 'button');
    assert.equal(button.getAttribute('data-digit-index'), String(index));
    assert.equal(button.getAttribute('aria-pressed'), 'false');
    assert.ok(button.getAttribute('aria-label'));
  });
});

test('selecting a digit updates its place, value, selected column and live announcement', () => {
  const document = new FakeDocument();
  const explorer = requireActivities().renderPlaceValueExplorer(document, {
    number: '3507204018',
    label: 'Explore 3,507,204,018'
  });
  const digit = byAttribute(explorer, 'data-digit-index', '3')[0];
  digit.click();
  assert.equal(digit.getAttribute('aria-pressed'), 'true');
  assert.equal(digit.getAttribute('data-selected'), 'true');
  const status = findAll(explorer, node => node.getAttribute('aria-live') === 'polite')[0];
  assert.match(status.textContent, /7.*millions.*7,000,000/i);
  const allDigits = findAll(explorer, node => node.tagName === 'BUTTON');
  assert.equal(allDigits.filter(button => button.getAttribute('aria-pressed') === 'true').length, 1);
});

test('selecting a second digit moves the selected state instead of leaving two active columns', () => {
  const document = new FakeDocument();
  const explorer = requireActivities().renderPlaceValueExplorer(document, { number: '305' });
  const buttons = findAll(explorer, node => node.tagName === 'BUTTON');
  buttons[0].click();
  buttons[2].click();
  assert.equal(buttons[0].getAttribute('aria-pressed'), 'false');
  assert.equal(buttons[2].getAttribute('aria-pressed'), 'true');
});

test('Place Value Explorer rejects malformed numbers with a safe status message', () => {
  const document = new FakeDocument();
  const explorer = requireActivities().renderPlaceValueExplorer(document, { number: '35,0<script>' });
  assert.match(explorer.textContent, /unavailable|valid number/i);
  assert.equal(findAll(explorer, node => node.tagName === 'BUTTON').length, 0);
});

test('Quick Check permits answer changes before submission and reveals feedback only after checking', () => {
  const document = new FakeDocument();
  const quiz = requireActivities().renderQuickCheck(document, {
    prompt: 'What is the value of 7 in 3,507,204,018?',
    options: [
      { id: 'seven', text: '7' },
      { id: 'seven-million', text: '7,000,000' },
      { id: 'seven-hundred-million', text: '700,000,000' }
    ],
    correctOptionId: 'seven-million',
    explanation: 'The 7 is in the millions place, so its value is 7,000,000.'
  });
  const options = findAll(quiz, node => node.getAttribute('data-option-id'));
  options[0].click();
  options[2].click();
  options[1].click();
  assert.equal(options[0].getAttribute('aria-pressed'), 'false');
  assert.equal(options[2].getAttribute('aria-pressed'), 'false');
  assert.equal(options[1].getAttribute('aria-pressed'), 'true');
  const feedback = findAll(quiz, node => node.getAttribute('aria-live') === 'polite')[0];
  assert.doesNotMatch(feedback.textContent, /correct|not quite/i);
  const submit = byAttribute(quiz, 'data-quiz-action', 'submit')[0];
  submit.click();
  assert.match(feedback.textContent, /correct/i);
  assert.match(feedback.textContent, /7,000,000/);
});

test('Quick Check explains incorrect answers and offers a retry that resets the activity', () => {
  const document = new FakeDocument();
  const quiz = requireActivities().renderQuickCheck(document, {
    prompt: 'Which place is the digit 7 in?',
    options: [{ id: 'ones', text: 'Ones' }, { id: 'millions', text: 'Millions' }],
    correctOptionId: 'millions',
    explanation: 'The digit is in the millions place.'
  });
  const options = findAll(quiz, node => node.getAttribute('data-option-id'));
  options[0].click();
  byAttribute(quiz, 'data-quiz-action', 'submit')[0].click();
  const feedback = findAll(quiz, node => node.getAttribute('aria-live') === 'polite')[0];
  assert.match(feedback.textContent, /not quite|incorrect/i);
  assert.match(feedback.textContent, /millions place/i);
  const retry = byAttribute(quiz, 'data-quiz-action', 'retry')[0];
  assert.ok(retry, 'a retry control should appear after submission');
  retry.click();
  assert.equal(options[0].getAttribute('aria-pressed'), 'false');
  assert.match(feedback.textContent, /choose an answer/i);
  assert.equal(byAttribute(quiz, 'data-quiz-action', 'retry').length, 0);
});

test('Quick Check asks learners to choose an answer before it can be submitted', () => {
  const document = new FakeDocument();
  const quiz = requireActivities().renderQuickCheck(document, {
    prompt: 'Choose.',
    options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }],
    correctOptionId: 'a',
    explanation: 'A is correct.'
  });
  byAttribute(quiz, 'data-quiz-action', 'submit')[0].click();
  const feedback = findAll(quiz, node => node.getAttribute('aria-live') === 'polite')[0];
  assert.match(feedback.textContent, /choose an answer/i);
});

test('activity feedback has no reward callbacks or EXP, Gem or Coin actions', () => {
  const document = new FakeDocument();
  const quiz = requireActivities().renderQuickCheck(document, {
    prompt: 'Choose.',
    options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }],
    correctOptionId: 'a',
    explanation: 'A is correct.'
  });
  const actions = findAll(quiz, node => /gem|coin|exp|reward/i.test(
    String(node.getAttribute('data-action') || '') + ' ' + String(node.getAttribute('data-quiz-action') || '')
  ));
  assert.deepEqual(actions, []);
});
