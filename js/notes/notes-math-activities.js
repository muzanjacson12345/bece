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

  function renderQuickCheck(documentRef, config = {}, callbacks = {}) {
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
      if (submitted) return;
      submitted = true;
      const selectedOption = options.find(option => option.id === selectedId);
      const correctOption = options.find(option => option.id === config.correctOptionId);
      const correct = selectedId === config.correctOptionId;
      feedback.textContent = 'Your attempt is ready. Opening the worked solution.';
      if (typeof callbacks.onRevealSolution === 'function') {
        callbacks.onRevealSolution({
          blockId: typeof config.id === 'string' ? config.id : '',
          prompt: config.prompt,
          options: options.map(option => ({ id: option.id, text: option.text })),
          selectedOptionId: selectedId,
          selectedOptionText: selectedOption ? selectedOption.text : '',
          correctOptionId: config.correctOptionId,
          correctOptionText: correctOption ? correctOption.text : '',
          correct,
          explanation: config.explanation,
          visual: config.solutionVisual || null
        });
      } else {
        feedback.textContent = 'Your attempt has been checked. The worked solution is not available in this view.';
      }
    });
    actions.appendChild(submit);
    fieldset.append(optionList, feedback, actions);
    return fieldset;
  }

  function renderMultiBaseBlockBuilder(documentRef, config = {}) {
    if (!documentRef || typeof documentRef.createElement !== 'function') return null;
    const unitValue = Number(config.unitValue);
    const maxBlocks = Number(config.maxBlocks);
    if (!Number.isSafeInteger(unitValue) || unitValue < 1 || unitValue > 1000000000 ||
        !Number.isInteger(maxBlocks) || maxBlocks < 1 || maxBlocks > 20) {
      return unavailable(documentRef, 'This block model is unavailable because its values are invalid.');
    }

    const group = element(documentRef, 'section', 'notes-math-multi-base-builder');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Interactive multi-base block model');
    group.appendChild(element(documentRef, 'p', 'notes-math-builder-label',
      config.label || 'Build a large number using multi-base blocks.'));
    group.appendChild(element(documentRef, 'p', 'notes-math-builder-unit',
      'Each large block represents ' + formatInteger(unitValue) + '.'));
    const ladder = element(documentRef, 'div', 'notes-math-builder-ladder');
    const unitRows = [
      { id: 'cube', name: 'Cube', value: '100,000', relation: '10 cubes make 1 rod.', equation: '10 × 100,000 = 1,000,000' },
      { id: 'rod', name: 'Rod', value: '1,000,000', relation: '10 rods make 1 flat.', equation: '10 × 1,000,000 = 10,000,000' },
      { id: 'flat', name: 'Flat', value: '10,000,000', relation: '10 flats make 1 large block.', equation: '10 × 10,000,000 = 100,000,000' },
      { id: 'block', name: 'Large block', value: '100,000,000', relation: '10 large blocks make one billion.', equation: '10 × 100,000,000 = 1,000,000,000' }
    ];
    const unitDetail = element(documentRef, 'p', 'notes-math-builder-unit-detail',
      'Select a piece to explore the next exchange.');
    unitDetail.setAttribute('data-builder-unit-detail', 'true');
    unitDetail.setAttribute('aria-live', 'polite');
    const unitEquation = element(documentRef, 'p', 'notes-math-builder-unit-equation', '');
    unitEquation.setAttribute('data-builder-unit-equation', 'true');
    function selectUnit(unitId) {
      const selected = unitRows.find(unit => unit.id === unitId) || unitRows[0];
      unitRows.forEach(unit => {
        const row = ladder.querySelector
          ? ladder.querySelector('[data-builder-unit="' + unit.id + '"]')
          : null;
        if (row) row.setAttribute('aria-pressed', String(unit.id === selected.id));
      });
      unitDetail.textContent = selected.relation;
      unitEquation.textContent = selected.equation;
    }
    unitRows.forEach(unit => {
      const row = element(documentRef, 'button', 'notes-math-builder-ladder-row');
      row.type = 'button';
      row.setAttribute('data-builder-unit', unit.id);
      row.setAttribute('aria-pressed', 'false');
      row.append(
        element(documentRef, 'strong', 'notes-math-builder-ladder-name', unit.name),
        element(documentRef, 'span', 'notes-math-builder-ladder-value', unit.value),
        element(documentRef, 'span', 'notes-math-builder-ladder-relation', unit.id === 'cube' ? 'smallest piece' : unit.relation)
      );
      row.addEventListener('click', () => selectUnit(unit.id));
      ladder.appendChild(row);
    });
    group.append(ladder, unitDetail, unitEquation);
    selectUnit('cube');

    const blocks = element(documentRef, 'div', 'notes-math-builder-blocks');
    blocks.setAttribute('aria-label', 'Your large blocks');
    const tiles = [];
    for (let index = 0; index < maxBlocks; index += 1) {
      const tile = element(documentRef, 'div', 'notes-math-builder-block');
      tile.setAttribute('data-builder-block', String(index + 1));
      tile.setAttribute('data-selected', 'false');
      tile.appendChild(element(documentRef, 'span', 'notes-math-builder-block-mark', '▦'));
      tile.appendChild(element(documentRef, 'span', 'notes-math-builder-block-value', '100M'));
      tiles.push(tile);
      blocks.appendChild(tile);
    }

    let count = Number.isInteger(config.initialBlocks)
      ? Math.max(0, Math.min(maxBlocks, config.initialBlocks))
      : 0;
    const total = element(documentRef, 'output', 'notes-math-builder-total', '0');
    total.setAttribute('data-builder-total', 'true');
    total.setAttribute('aria-live', 'polite');
    const status = element(documentRef, 'p', 'notes-math-builder-status',
      'Add blocks one at a time and watch the total grow.');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('aria-atomic', 'true');

    function update() {
      const amount = count * unitValue;
      total.textContent = formatInteger(amount);
      tiles.forEach((tile, index) => {
        const selected = index < count;
        tile.setAttribute('data-selected', String(selected));
        tile.setAttribute('aria-hidden', 'true');
      });
      if (amount < 1000000000) {
        status.textContent = 'You have ' + formatInteger(amount) +
          '. Keep adding blocks to reach one billion.';
      } else if (amount === 1000000000) {
        status.textContent = 'You have built exactly one billion: ten blocks of one hundred million.';
      } else {
        status.textContent = 'Your model is greater than one billion by '
          formatInteger(amount - 1000000000) + '. Your model contains ' +
          count + ' large blocks.';
      }
      add.disabled = count >= maxBlocks;
      remove.disabled = count <= 0;
    }

    const controls = element(documentRef, 'div', 'notes-math-builder-controls');
    const remove = element(documentRef, 'button', 'notes-math-builder-remove', 'Remove one');
    remove.type = 'button';
    remove.setAttribute('data-builder-action', 'remove');
    remove.addEventListener('click', () => {
      count = Math.max(0, count - 1);
      update();
    });
    const add = element(documentRef, 'button', 'notes-math-builder-add', 'Add one block');
    add.type = 'button';
    add.setAttribute('data-builder-action', 'add');
    add.addEventListener('click', () => {
      count = Math.min(maxBlocks, count + 1);
      update();
    });
    controls.append(remove, add);

    const totalLabel = element(documentRef, 'p', 'notes-math-builder-total-label', 'Total value');
    group.append(totalLabel, total, blocks, controls, status);
    update();
    return group;
  }

  return Object.freeze({
    renderPlaceValueExplorer,
    renderQuickCheck,
    renderMultiBaseBlockBuilder
  });
});
