'use strict';

(function attachNotesContentValidation(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.BECE = root.BECE || {};
    root.BECE.NotesContentValidation = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function createNotesContentValidationApi() {
  const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const RESERVED_IDS = new Set(['constructor', 'prototype']);
  const STATUSES = new Set(['draft', 'review', 'published']);
  const MATH_TAGS = new Set([
    'math', 'mrow', 'mi', 'mn', 'mo', 'mtext', 'mfrac', 'msup', 'msub',
    'msubsup', 'msqrt', 'mroot', 'mtable', 'mtr', 'mtd', 'mfenced', 'ms',
    'menclose', 'mover', 'munder', 'munderover', 'mpadded', 'mphantom',
    'mspace', 'mmultiscripts', 'mprescripts', 'none'
  ]);
  const MATH_ATTRIBUTES = new Set([
    'mathvariant', 'mathsize', 'stretchy', 'fence', 'separator', 'accent',
    'accentunder', 'displaystyle', 'scriptlevel', 'linethickness', 'notation'
  ]);
  const MAX_MATH_DEPTH = 12;
  const MAX_MATH_NODES = 100;
  const MAX_MATH_TEXT = 10000;
  const MAX_LESSON_TEXT = 50000;
  const DIAGRAM_VARIANTS = new Set(['tenfold-groups', 'multi-base-hierarchy', 'one-billion', 'beyond-one-billion', 'labelled-blocks', 'equivalent-groupings', 'model-to-number', 'expanded-form', 'number-groups']);

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function addError(errors, path, message) {
    errors.push({ path, message });
  }

  function checkKeys(value, allowed, path, errors) {
    if (!isRecord(value)) return;
    Object.keys(value).forEach(key => {
      if (!allowed.includes(key)) {
        addError(errors, path + '.' + key, 'Unsupported field.');
      }
    });
  }

  function checkString(value, path, errors, options = {}) {
    const min = options.min === undefined ? 1 : options.min;
    const max = options.max === undefined ? 10000 : options.max;
    if (typeof value !== 'string' || value.trim() !== value || value.length < min || value.length > max) {
      addError(errors, path, 'Must be a trimmed string between ' + min + ' and ' + max + ' characters.');
      return false;
    }
    if (options.pattern && !options.pattern.test(value)) {
      addError(errors, path, options.patternMessage || 'Has an invalid format.');
      return false;
    }
    return true;
  }

  function checkId(value, path, errors) {
    const valid = checkString(value, path, errors, {
      min: 1,
      max: 100,
      pattern: ID_PATTERN,
      patternMessage: 'ID must be lowercase and hyphen-separated.'
    });
    if (valid && RESERVED_IDS.has(value)) {
      addError(errors, path, 'ID is reserved and cannot be used.');
      return false;
    }
    return valid;
  }

  function checkStringArray(value, path, errors, options = {}) {
    if (!Array.isArray(value)) {
      addError(errors, path, 'Must be an array.');
      return false;
    }
    const min = options.min === undefined ? 0 : options.min;
    const max = options.max === undefined ? 100 : options.max;
    if (value.length < min || value.length > max) {
      addError(errors, path, 'Must contain between ' + min + ' and ' + max + ' items.');
    }
    value.forEach((item, index) => checkString(item, path + '[' + index + ']', errors, {
      min: 1,
      max: options.itemMax || 1000
    }));
    return true;
  }

  function validateCurriculumReferences(value, errors) {
    if (!Array.isArray(value)) {
      addError(errors, 'curriculumReferences', 'Must be an array.');
      return;
    }
    value.forEach((reference, index) => {
      const path = 'curriculumReferences[' + index + ']';
      if (!isRecord(reference)) {
        addError(errors, path, 'Must be an object.');
        return;
      }
      checkKeys(reference, ['contentStandard', 'indicators', 'sourcePage'], path, errors);
      checkString(reference.contentStandard, path + '.contentStandard', errors, { max: 160 });
      checkStringArray(reference.indicators, path + '.indicators', errors, { min: 1, max: 50, itemMax: 160 });
      if (reference.sourcePage !== undefined && (!Number.isInteger(reference.sourcePage) || reference.sourcePage < 1 || reference.sourcePage > 300)) {
        addError(errors, path + '.sourcePage', 'Source page must be an integer from 1 to 300.');
      }
    });
  }

  function validateSourceReferences(value, errors) {
    if (!Array.isArray(value)) {
      addError(errors, 'sourceReferences', 'Must be an array.');
      return;
    }
    value.forEach((reference, index) => {
      const path = 'sourceReferences[' + index + ']';
      if (!isRecord(reference)) {
        addError(errors, path, 'Must be an object.');
        return;
      }
      checkKeys(reference, ['issuer', 'document', 'edition', 'url'], path, errors);
      checkString(reference.issuer, path + '.issuer', errors, { max: 200 });
      checkString(reference.document, path + '.document', errors, { max: 300 });
      checkString(reference.edition, path + '.edition', errors, { max: 120 });
      if (checkString(reference.url, path + '.url', errors, { max: 2000 }) &&
          !/^https:\/\//i.test(reference.url)) {
        addError(errors, path + '.url', 'Source URLs must use HTTPS.');
      }
    });
  }

  function validateMathNode(node, path, errors, state, depth) {
    if (!isRecord(node)) {
      addError(errors, path, 'MathML nodes must be objects.');
      return;
    }
    state.nodes += 1;
    if (state.nodes > MAX_MATH_NODES) {
      addError(errors, path, 'MathML exceeds the maximum node count.');
      return;
    }
    if (depth > MAX_MATH_DEPTH) {
      addError(errors, path, 'MathML exceeds the maximum nesting depth.');
      return;
    }

    checkKeys(node, ['tag', 'text', 'children', 'attributes'], path, errors);
    if (typeof node.tag !== 'string' || !MATH_TAGS.has(node.tag)) {
      addError(errors, path + '.tag', 'Unsupported MathML element.');
      return;
    }

    if (node.text !== undefined) {
      if (checkString(node.text, path + '.text', errors, { min: 0, max: 1000 })) {
        state.textLength += node.text.length;
      }
    }

    if (node.attributes !== undefined) {
      if (!isRecord(node.attributes)) {
        addError(errors, path + '.attributes', 'MathML attributes must be an object.');
      } else {
        Object.keys(node.attributes).forEach(name => {
          if (!MATH_ATTRIBUTES.has(name)) {
            addError(errors, path + '.attributes.' + name, 'Unsupported MathML attribute.');
            return;
          }
          checkString(node.attributes[name], path + '.attributes.' + name, errors, { max: 80, pattern: /^[A-Za-z0-9\s.,%+-]+$/ });
        });
      }
    }

    if (node.children !== undefined && !Array.isArray(node.children)) {
      addError(errors, path + '.children', 'MathML children must be an array.');
      return;
    }
    const children = Array.isArray(node.children) ? node.children : [];
    const fixedArity = { mfrac: 2, msup: 2, msub: 2, msubsup: 3, mroot: 2 };
    if (fixedArity[node.tag] !== undefined && children.length !== fixedArity[node.tag]) {
      addError(errors, path + '.children', node.tag + ' requires exactly ' + fixedArity[node.tag] + ' child nodes.');
    }
    if (['mi', 'mn', 'mo', 'mtext', 'ms'].includes(node.tag)) {
      if (typeof node.text !== 'string' || children.length > 0) {
        addError(errors, path, 'MathML token elements require text and cannot contain child nodes.');
      }
    }
    if (node.text !== undefined && children.length > 0) {
      addError(errors, path, 'A MathML node cannot contain both text and child nodes.');
    }

    children.forEach((child, index) => {
      validateMathNode(child, path + '.children[' + index + ']', errors, state, depth + 1);
    });
  }

  function validateBlock(block, path, errors, state, blockIds) {
    if (!isRecord(block)) {
      addError(errors, path, 'Content blocks must be objects.');
      return;
    }
    checkId(block.id, path + '.id', errors);
    if (typeof block.id === 'string' && ID_PATTERN.test(block.id)) {
      if (blockIds.has(block.id)) addError(errors, path + '.id', 'Block IDs must be unique within the lesson.');
      blockIds.add(block.id);
    }
    if (typeof block.type !== 'string') {
      addError(errors, path + '.type', 'Block type is required.');
      return;
    }

    const shapes = {
      paragraph: ['id', 'type', 'text'],
      heading: ['id', 'type', 'text', 'level'],
      'key-idea': ['id', 'type', 'text'],
      list: ['id', 'type', 'items', 'ordered'],
      'worked-example': ['id', 'type', 'prompt', 'steps'],
      table: ['id', 'type', 'headers', 'rows'],
      math: ['id', 'type', 'mathml', 'textAlternative'],
      diagram: ['id', 'type', 'variant', 'title', 'description'],
      'place-value-explorer': ['id', 'type', 'number', 'label'],
      'quick-check': ['id', 'type', 'prompt', 'options', 'correctOptionId', 'explanation', 'solutionVisual'],
      'multi-base-block-builder': ['id', 'type', 'unitValue', 'maxBlocks', 'label', 'initialBlocks']
    };
    const allowed = shapes[block.type];
    if (!allowed) {
      addError(errors, path + '.type', 'Unsupported content block type.');
      return;
    }
    checkKeys(block, allowed, path, errors);

    switch (block.type) {
      case 'paragraph':
      case 'key-idea':
        if (checkString(block.text, path + '.text', errors)) state.textLength += block.text.length;
        break;
      case 'heading':
        if (checkString(block.text, path + '.text', errors, { max: 240 })) state.textLength += block.text.length;
        if (!Number.isInteger(block.level) || block.level < 1 || block.level > 6) {
          addError(errors, path + '.level', 'Heading level must be an integer from 1 to 6.');
        }
        break;
      case 'list':
        if (block.ordered !== undefined && typeof block.ordered !== 'boolean') {
          addError(errors, path + '.ordered', 'Ordered must be a boolean when provided.');
        }
        if (checkStringArray(block.items, path + '.items', errors, { min: 1, max: 100, itemMax: 2000 })) {
          block.items.forEach(item => { if (typeof item === 'string') state.textLength += item.length; });
        }
        break;
      case 'worked-example': {
        if (checkString(block.prompt, path + '.prompt', errors)) state.textLength += block.prompt.length;
        if (!Array.isArray(block.steps) || block.steps.length < 1 || block.steps.length > 40) {
          addError(errors, path + '.steps', 'Worked examples require between 1 and 40 steps.');
          break;
        }
        const stepIds = new Set();
        block.steps.forEach((step, index) => {
          const stepPath = path + '.steps[' + index + ']';
          if (!isRecord(step)) {
            addError(errors, stepPath, 'Worked-example steps must be objects.');
            return;
          }
          checkKeys(step, ['id', 'text'], stepPath, errors);
          checkId(step.id, stepPath + '.id', errors);
          if (typeof step.id === 'string' && ID_PATTERN.test(step.id)) {
            if (stepIds.has(step.id)) addError(errors, stepPath + '.id', 'Step IDs must be unique within the worked example.');
            stepIds.add(step.id);
          }
          if (checkString(step.text, stepPath + '.text', errors)) state.textLength += step.text.length;
        });
        break;
      }
      case 'table': {
        if (!checkStringArray(block.headers, path + '.headers', errors, { min: 1, max: 20, itemMax: 200 })) break;
        if (!Array.isArray(block.rows) || block.rows.length > 100) {
          addError(errors, path + '.rows', 'Table rows must be an array of at most 100 rows.');
          break;
        }
        block.headers.forEach(item => { if (typeof item === 'string') state.textLength += item.length; });
        block.rows.forEach((row, rowIndex) => {
          if (!Array.isArray(row) || row.length !== block.headers.length) {
            addError(errors, path + '.rows[' + rowIndex + ']', 'Each table row must match the number of headers.');
            return;
          }
          row.forEach((cell, cellIndex) => {
            if (checkString(cell, path + '.rows[' + rowIndex + '][' + cellIndex + ']', errors, { min: 0, max: 1000 })) {
              state.textLength += cell.length;
            }
          });
        });
        break;
      }
      case 'diagram':
        if (!DIAGRAM_VARIANTS.has(block.variant)) addError(errors, path + '.variant', 'Unsupported mathematical diagram variant.');
        if (checkString(block.title, path + '.title', errors, { max: 180 })) state.textLength += block.title.length;
        if (checkString(block.description, path + '.description', errors, { max: 500 })) state.textLength += block.description.length;
        break;
      case 'math':
        if (checkString(block.textAlternative, path + '.textAlternative', errors, { max: 1000 })) {
          state.textLength += block.textAlternative.length;
        }
        validateMathNode(block.mathml, path + '.mathml', errors, { nodes: 0, textLength: 0 }, 1);
        break;
      case 'place-value-explorer':
        if (checkString(block.number, path + '.number', errors, {
          min: 1, max: 18, pattern: /^\d+$/, patternMessage: 'Number must contain digits only.'
        })) state.textLength += block.number.length;
        if (checkString(block.label, path + '.label', errors, { max: 240 })) state.textLength += block.label.length;
        break;
      case 'multi-base-block-builder': {
        if (!Number.isSafeInteger(block.unitValue) || block.unitValue < 1 || block.unitValue > 1000000000) {
          addError(errors, path + '.unitValue', 'Block unit value must be a positive safe integer no greater than one billion.');
        }
        if (!Number.isInteger(block.maxBlocks) || block.maxBlocks < 1 || block.maxBlocks > 20) {
          addError(errors, path + '.maxBlocks', 'Block count must be an integer from 1 to 20.');
        }
        if (block.initialBlocks !== undefined &&
            (!Number.isInteger(block.initialBlocks) || block.initialBlocks < 0 ||
             !Number.isInteger(block.maxBlocks) || block.initialBlocks > block.maxBlocks)) {
          addError(errors, path + '.initialBlocks', 'Initial blocks must be between zero and the maximum block count.');
        }
        if (block.label !== undefined && checkString(block.label, path + '.label', errors, { max: 240 })) {
          state.textLength += block.label.length;
        }
        break;
      }
      case 'quick-check': {
        if (checkString(block.prompt, path + '.prompt', errors)) state.textLength += block.prompt.length;
        if (checkString(block.explanation, path + '.explanation', errors)) state.textLength += block.explanation.length;
        if (!Array.isArray(block.options) || block.options.length < 2 || block.options.length > 8) {
          addError(errors, path + '.options', 'Quick checks require between 2 and 8 options.');
          break;
        }
        const optionIds = new Set();
        block.options.forEach((option, index) => {
          const optionPath = path + '.options[' + index + ']';
          if (!isRecord(option)) {
            addError(errors, optionPath, 'Quick-check options must be objects.');
            return;
          }
          checkKeys(option, ['id', 'text'], optionPath, errors);
          checkId(option.id, optionPath + '.id', errors);
          if (typeof option.id === 'string' && ID_PATTERN.test(option.id)) {
            if (optionIds.has(option.id)) addError(errors, optionPath + '.id', 'Option IDs must be unique.');
            optionIds.add(option.id);
          }
          if (checkString(option.text, optionPath + '.text', errors)) state.textLength += option.text.length;
        });
        if (!optionIds.has(block.correctOptionId)) {
          addError(errors, path + '.correctOptionId', 'Correct option must match one of the option IDs.');
        }
        if (block.solutionVisual !== undefined) {
          const visual = block.solutionVisual;
          if (!isRecord(visual) || visual.type !== 'multi-base-blocks' ||
              !Number.isSafeInteger(visual.unitValue) || visual.unitValue < 1 ||
              !Number.isInteger(visual.blockCount) || visual.blockCount < 1 ||
              visual.blockCount > 20 ||
              (visual.firstGroupCount !== undefined &&
                (!Number.isInteger(visual.firstGroupCount) || visual.firstGroupCount < 1 ||
                 visual.firstGroupCount > visual.blockCount))) {
            addError(errors, path + '.solutionVisual', 'Solution visual must describe a safe multi-base block model.');
          }
        }
        break;
      }
    }
  }

  function validateLesson(lesson) {
    const errors = [];
    if (!isRecord(lesson)) {
      return { valid: false, errors: [{ path: '$', message: 'Lesson must be an object.' }] };
    }

    checkKeys(lesson, [
      'schemaVersion', 'id', 'subjectId', 'levelId', 'title', 'summary',
      'contentVersion', 'status', 'curriculumReferences', 'sourceReferences', 'parts', 'learningOutcomes', 'priorKnowledge', 'estimatedMinutes'
    ], '$', errors);

    if (lesson.schemaVersion !== 1) addError(errors, 'schemaVersion', 'Only lesson schema version 1 is supported.');
    checkId(lesson.id, 'id', errors);
    checkId(lesson.subjectId, 'subjectId', errors);
    checkId(lesson.levelId, 'levelId', errors);
    checkString(lesson.title, 'title', errors, { max: 240 });
    checkString(lesson.summary, 'summary', errors, { max: 2000 });
    checkString(lesson.contentVersion, 'contentVersion', errors, { max: 80 });
    if (!STATUSES.has(lesson.status)) addError(errors, 'status', 'Status must be draft, review or published.');
    if (lesson.learningOutcomes !== undefined) {
      if (!Array.isArray(lesson.learningOutcomes) || lesson.learningOutcomes.length < 1 || lesson.learningOutcomes.length > 12) {
        addError(errors, 'learningOutcomes', 'Learning outcomes must contain between 1 and 12 items.');
      } else {
        let hasInvalidOutcome = false;
        lesson.learningOutcomes.forEach((outcome, index) => {
          if (!checkString(outcome, 'learningOutcomes[' + index + ']', errors, { min: 10, max: 300 })) {
            hasInvalidOutcome = true;
          }
        });
        if (hasInvalidOutcome) addError(errors, 'learningOutcomes', 'Each learning outcome must be a clear sentence of 10 to 300 characters.');
      }
    }
    if (lesson.priorKnowledge !== undefined) {
      checkString(lesson.priorKnowledge, 'priorKnowledge', errors, { min: 20, max: 1000 });
    }
    if (lesson.estimatedMinutes !== undefined &&
        (!Number.isInteger(lesson.estimatedMinutes) || lesson.estimatedMinutes < 1 || lesson.estimatedMinutes > 180)) {
      addError(errors, 'estimatedMinutes', 'Estimated lesson time must be an integer from 1 to 180 minutes.');
    }

    validateCurriculumReferences(lesson.curriculumReferences, errors);
    validateSourceReferences(lesson.sourceReferences, errors);
    if (lesson.status === 'published') {
      if (!Array.isArray(lesson.curriculumReferences) || lesson.curriculumReferences.length === 0) {
        addError(errors, 'curriculumReferences', 'Published lessons require at least one curriculum reference.');
      }
      if (!Array.isArray(lesson.sourceReferences) || lesson.sourceReferences.length === 0) {
        addError(errors, 'sourceReferences', 'Published lessons require at least one source reference.');
      }
    }

    if (!Array.isArray(lesson.parts) || lesson.parts.length > 50) {
      addError(errors, 'parts', 'Parts must be an array of at most 50 parts.');
    } else {
      const partIds = new Set();
      const sectionIds = new Set();
      const blockIds = new Set();
      const state = {
        textLength: (typeof lesson.title === 'string' ? lesson.title.length : 0) +
          (typeof lesson.summary === 'string' ? lesson.summary.length : 0),
        blocks: 0
      };
      lesson.parts.forEach((part, partIndex) => {
        const partPath = 'parts[' + partIndex + ']';
        if (!isRecord(part)) {
          addError(errors, partPath, 'Parts must be objects.');
          return;
        }
        checkKeys(part, ['id', 'title', 'sections'], partPath, errors);
        checkId(part.id, partPath + '.id', errors);
        if (typeof part.id === 'string' && ID_PATTERN.test(part.id)) {
          if (partIds.has(part.id)) addError(errors, partPath + '.id', 'Part IDs must be unique within the lesson.');
          partIds.add(part.id);
        }
        if (checkString(part.title, partPath + '.title', errors, { max: 180 })) {
          state.textLength += part.title.length;
        }
        if (!Array.isArray(part.sections) || part.sections.length > 100) {
          addError(errors, partPath + '.sections', 'Part sections must be an array of at most 100 sections.');
          return;
        }
        part.sections.forEach((section, sectionIndex) => {
          const sectionPath = partPath + '.sections[' + sectionIndex + ']';
          if (!isRecord(section)) {
            addError(errors, sectionPath, 'Sections must be objects.');
            return;
          }
          checkKeys(section, ['id', 'title', 'blocks'], sectionPath, errors);
          checkId(section.id, sectionPath + '.id', errors);
          if (typeof section.id === 'string' && ID_PATTERN.test(section.id)) {
            if (sectionIds.has(section.id)) {
              addError(errors, sectionPath + '.id', 'Section IDs must be unique within the lesson.');
            }
            sectionIds.add(section.id);
          }
          if (checkString(section.title, sectionPath + '.title', errors, { max: 180 })) {
            state.textLength += section.title.length;
          }
          if (!Array.isArray(section.blocks) || section.blocks.length > 200) {
            addError(errors, sectionPath + '.blocks', 'Section blocks must be an array of at most 200 blocks.');
            return;
          }
          section.blocks.forEach((block, blockIndex) => {
            state.blocks += 1;
            validateBlock(block, sectionPath + '.blocks[' + blockIndex + ']', errors, state, blockIds);
          });
        });
      });
      if (state.textLength > MAX_LESSON_TEXT) {
        addError(errors, 'parts', 'Lesson text exceeds the maximum supported content length.');
      }
      if (lesson.status === 'published' && state.blocks === 0) {
        addError(errors, 'parts', 'Published lessons require at least one real content block.');
      }
    }

    return { valid: errors.length === 0, errors };
  }

  return Object.freeze({ validateLesson });
});
