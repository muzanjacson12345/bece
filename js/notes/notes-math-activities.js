'use strict';

(function attachNotesMathActivities(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.BECE = root.BECE || {};
    root.BECE.NotesMathActivities = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function createNotesMathActivitiesApi() {
  const PLACE_NAMES = [
    'ones', 'tens', 'hundreds', 'thousands', 'ten thousands',
    'hundred thousands', 'millions', 'ten millions', 'hundred millions',
    'billions', 'ten billions', 'hundred billions', 'trillions',
    'ten trillions', 'hundred trillions', 'quadrillions',
    'ten quadrillions', 'hundred quadrillions'
  ];

  function element(documentRef, tagName, className, text) {
    const node = documentRef.createElement(tagName);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function formatInteger(value) {
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function unavailable(documentRef, message = 'This Maths activity is unavailable right now.') {
    const notice = element(documentRef, 'p', 'notes-math-activity-unavailable', message);
    notice.setAttribute('role', 'status');
    notice.setAttribute('data-notes-activity-error', 'true');
    return notice;
  }

  function renderPlaceValueExplorer(documentRef, config = {}) {
    if (!documentRef || typeof documentRef.createElement !== 'function') return null;
    const raw = config && config.number;
    if (typeof raw !== 'string' || !/^\d{1,18}$/.test(raw)) {
      return unavailable(documentRef, 'This activity is unavailable. Enter a valid whole number containing between 1 and 18 digits to explore place value.');
    }

    const formatted = formatInteger(raw);
    const group = element(documentRef, 'div', 'notes-math-place-value-explorer');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Place-value explorer for ' + formatted);
    const heading = element(documentRef, 'p', 'notes-math-place-value-label', config.label || 'Select a digit');
    group.appendChild(heading);

    const digitGrid = element(documentRef, 'div', 'notes-math-place-value-grid');
    digitGrid.setAttribute('role', 'group');
    digitGrid.setAttribute('aria-label', 'Digits in ' + formatted);
    const status = element(documentRef, 'p', 'notes-math-place-value-status',
      'Select any digit to see its place and value.');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('aria-atomic', 'true');

    const buttons = [];
    raw.split('').forEach((digit, index) => {
      const power = raw.length - index - 1;
      const place = PLACE_NAMES[power] || ('10 to the power of ' + power);
      const value = BigInt(digit) * (10n ** BigInt(power));
      const formattedValue = formatInteger(value.toString());
      const button = element(documentRef, 'button', 'notes-math-place-value-digit');
      button.type = 'button';
      button.setAttribute('data-digit-index', String(index));
      button.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-label', 'Digit ' + digit + ', ' + place + ' place, value ' + formattedValue);
      button.appendChild(element(documentRef, 'span', 'notes-math-place-value-digit-value', digit));
      button.appendChild(element(documentRef, 'span', 'notes-math-place-value-digit-place', place));
      button.addEventListener('click', () => {
        buttons.forEach(item => {
          item.setAttribute('aria-pressed', 'false');
          item.setAttribute('data-selected', 'false');
        });
        button.setAttribute('aria-pressed', 'true');
        button.setAttribute('data-selected', 'true');
        status.textContent = 'The digit ' + digit + ' is in the ' + place +
          ' place and has a value of ' + formattedValue + '.';
      });
      buttons.push(button);
      digitGrid.appendChild(button);
    });

    group.append(digitGrid, status);
    return group;
  }

  function renderQuickCheck(documentRef, config = {}) {
    if (!documentRef || typeof documentRef.createElement !== 'function') return null;
    const options = config && config.options;
    const optionIds = new Set();
    if (typeof config.prompt !== 'string' || !config.prompt.trim() ||
        typeof config.explanation !== 'string' || !config.explanation.trim() ||
        !Array.isArray(options) || options.length < 2 || options.length > 8 ||
        options.some(option => !option || typeof option.id !== 'string' ||
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(option.id) ||
          typeof option.text !== 'string' || !option.text.trim() || optionIds.has(option.id) ||
          !optionIds.add(option.id)) ||
        typeof config.correctOptionId !== 'string' || !optionIds.has(config.correctOptionId)) {
      return unavailable(documentRef, 'This quick check is not available because its question data is incomplete.');
    }

    const fieldset = element(documentRef, 'fieldset', 'notes-math-quick-check');
    const legend = element(documentRef, 'legend', 'notes-math-quick-check-prompt', config.prompt);
    fieldset.appendChild(legend);
    const optionList = element(documentRef, 'div', 'notes-math-quick-check-options');
    const feedback = element(documentRef, 'p', 'notes-math-quick-check-feedback',
      'Choose an answer, then check it.');
    feedback.setAttribute('aria-live', 'polite');
    feedback.setAttribute('aria-atomic', 'true');

    let selectedId = null;
    let submitted = false;
    const optionButtons = [];
    options.forEach(option => {
      const button = element(documentRef, 'button', 'notes-math-quick-check-option', option.text);
      button.type = 'button';
      button.setAttribute('data-option-id', option.id);
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => {
        if (submitted) return;
        selectedId = option.id;
        optionButtons.forEach(item => item.setAttribute(
          'aria-pressed',
          String(item.getAttribute('data-option-id') === selectedId)
        ));
      });
      optionButtons.push(button);
      optionList.appendChild(button);
    });

    const actions = element(documentRef, 'div', 'notes-math-quick-check-actions');
    const submit = element(documentRef, 'button', 'notes-math-quick-check-submit', 'Check answer');
    submit.type = 'button';
    submit.setAttribute('data-quiz-action', 'submit');
    submit.addEventListener('click', () => {
      if (!selectedId) {
        feedback.textContent = 'Choose an answer before checking.';
        return;
      }
      submitted = true;
      const correct = selectedId === config.correctOptionId;
      feedback.textContent = (correct ? 'Correct. ' : 'Not quite. ') + config.explanation;
      const retry = element(documentRef, 'button', 'notes-math-quick-check-retry', 'Try again');
      retry.type = 'button';
      retry.setAttribute('data-quiz-action', 'retry');
      retry.addEventListener('click', () => {
        selectedId = null;
        submitted = false;
        optionButtons.forEach(item => item.setAttribute('aria-pressed', 'false'));
        feedback.textContent = 'Choose an answer, then check it.';
        actions.replaceChildren(submit);
      });
      actions.appendChild(retry);
    });
    actions.appendChild(submit);
    fieldset.append(optionList, feedback, actions);
    return fieldset;
  }

  return Object.freeze({
    renderPlaceValueExplorer,
    renderQuickCheck
  });
});
