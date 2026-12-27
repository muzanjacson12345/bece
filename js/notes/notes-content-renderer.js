'use strict';

(function attachNotesContentRenderer(root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.BECE = root.BECE || {};
    root.BECE.NotesContentRenderer = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function createNotesContentRendererApi(root) {
  const MATHML_NAMESPACE = 'http://www.w3.org/1998/Math/MathML';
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
  const SAFE_ATTRIBUTE_VALUE = /^[A-Za-z0-9\s.,%+\-]+$/;

  function element(documentRef, tagName, className, text) {
    const node = documentRef.createElement(tagName);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function errorNotice(documentRef, reason) {
    const notice = element(
      documentRef,
      'p',
      'notes-content-error',
      reason || 'This lesson content is unavailable right now.'
    );
    notice.setAttribute('role', 'status');
    notice.setAttribute('data-notes-content-error', 'true');
    return notice;
  }

  function validMathNode(node, depth = 1, state = { count: 0 }) {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return false;
    if (depth > 12) return false;
    state.count += 1;
    if (state.count > 100) return false;
    if (!MATH_TAGS.has(node.tag)) return false;
    if (Object.keys(node).some(key => !['tag', 'text', 'children', 'attributes'].includes(key))) return false;

    if (node.text !== undefined && (
      typeof node.text !== 'string' || node.text.length > 1000 ||
      node.text.trim() !== node.text
    )) return false;

    if (node.attributes !== undefined) {
      if (!node.attributes || typeof node.attributes !== 'object' || Array.isArray(node.attributes)) return false;
      for (const [name, value] of Object.entries(node.attributes)) {
        if (!MATH_ATTRIBUTES.has(name) || typeof value !== 'string' ||
            value.length > 80 || !SAFE_ATTRIBUTE_VALUE.test(value)) return false;
      }
    }

    if (node.children !== undefined && !Array.isArray(node.children)) return false;
    const children = Array.isArray(node.children) ? node.children : [];
    const token = ['mi', 'mn', 'mo', 'mtext', 'ms'].includes(node.tag);
    if (token && (typeof node.text !== 'string' || children.length > 0)) return false;
    if (node.text !== undefined && children.length > 0) return false;

    const arity = { mfrac: 2, msup: 2, msub: 2, msubsup: 3, mroot: 2 };
    if (arity[node.tag] !== undefined && children.length !== arity[node.tag]) return false;
    for (const child of children) {
      if (!validMathNode(child, depth + 1, state)) return false;
    }
    return true;
  }

  function renderMathNode(documentRef, spec) {
    const node = documentRef.createElementNS(MATHML_NAMESPACE, spec.tag);
    if (spec.text !== undefined) node.textContent = spec.text;
    if (spec.attributes) {
      Object.keys(spec.attributes).forEach(name => {
        node.setAttribute(name, spec.attributes[name]);
      });
    }
    (spec.children || []).forEach(child => node.appendChild(renderMathNode(documentRef, child)));
    return node;
  }

  function markBlock(node, block) {
    if (block && typeof block.id === 'string') {
      node.setAttribute('data-notes-block-id', block.id);
    }
    return node;
  }

  function renderParagraph(documentRef, block) {
    return markBlock(element(documentRef, 'p', 'notes-content-paragraph', block.text), block);
  }

  function renderHeading(documentRef, block) {
    const level = Number.isInteger(block.level) && block.level >= 2 && block.level <= 6
      ? block.level
      : 2;
    return markBlock(element(documentRef, 'h' + level, 'notes-content-heading', block.text), block);
  }

  function renderKeyIdea(documentRef, block) {
    const node = element(documentRef, 'aside', 'notes-content-key-idea');
    node.setAttribute('aria-label', 'Key idea');
    node.appendChild(element(documentRef, 'p', '', block.text));
    return markBlock(node, block);
  }

  function renderList(documentRef, block) {
    const list = element(documentRef, block.ordered === true ? 'ol' : 'ul', 'notes-content-list');
    (Array.isArray(block.items) ? block.items : []).forEach(item => {
      list.appendChild(element(documentRef, 'li', '', item));
    });
    return markBlock(list, block);
  }

  function renderWorkedExample(documentRef, block) {
    const section = element(documentRef, 'section', 'notes-content-worked-example');
    section.setAttribute('aria-label', 'Worked example');
    section.appendChild(element(documentRef, 'h3', 'notes-content-worked-example-title', 'Worked example'));
    section.appendChild(element(documentRef, 'p', 'notes-content-worked-example-prompt', block.prompt));
    const steps = element(documentRef, 'ol', 'notes-content-worked-example-steps');
    (Array.isArray(block.steps) ? block.steps : []).forEach(step => {
      const item = element(documentRef, 'li', '', step.text);
      if (typeof step.id === 'string') item.setAttribute('data-step-id', step.id);
      steps.appendChild(item);
    });
    section.appendChild(steps);
    return markBlock(section, block);
  }

  function renderTable(documentRef, block) {
    const figure = element(documentRef, 'figure', 'notes-content-table');
    const table = element(documentRef, 'table', '');
    const thead = element(documentRef, 'thead', '');
    const headerRow = element(documentRef, 'tr', '');
    (Array.isArray(block.headers) ? block.headers : []).forEach(label => {
      const th = element(documentRef, 'th', '', label);
      th.setAttribute('scope', 'col');
      headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = element(documentRef, 'tbody', '');
    (Array.isArray(block.rows) ? block.rows : []).forEach(row => {
      const tr = element(documentRef, 'tr', '');
      row.forEach(value => tr.appendChild(element(documentRef, 'td', '', value)));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    figure.appendChild(table);
    return markBlock(figure, block);
  }

  function renderMath(documentRef, block) {
    if (typeof block.textAlternative !== 'string' || !block.textAlternative.trim() ||
        !validMathNode(block.mathml)) {
      return errorNotice(documentRef);
    }
    const figure = element(documentRef, 'figure', 'notes-content-math');
    figure.setAttribute('role', 'math');
    figure.setAttribute('aria-label', block.textAlternative);
    const math = documentRef.createElementNS(MATHML_NAMESPACE, 'math');
    math.setAttribute('xmlns', MATHML_NAMESPACE);
    math.appendChild(renderMathNode(documentRef, block.mathml));
    if (math.namespaceURI !== MATHML_NAMESPACE) return errorNotice(documentRef);
    figure.appendChild(math);
    figure.appendChild(element(documentRef, 'figcaption', 'notes-content-math-alternative', block.textAlternative));
    return markBlock(figure, block);
  }

  function renderActivity(documentRef, block, options, name, adapterKey) {
    const globalActivities = root && root.BECE && root.BECE.NotesMathActivities;
    const adapter = options && typeof options[adapterKey] === 'function'
      ? options[adapterKey]
      : globalActivities && globalActivities[adapterKey];
    if (typeof adapter !== 'function') return errorNotice(documentRef);
    try {
      const activity = adapter(documentRef, block, options);
      if (!activity || typeof activity !== 'object' || typeof activity.nodeType !== 'number') {
        return errorNotice(documentRef);
      }
      return markBlock(activity, block);
    } catch (error) {
      return errorNotice(documentRef);
    }
  }

  function renderBlock(documentRef, block, options) {
    if (!block || typeof block !== 'object' || Array.isArray(block)) return errorNotice(documentRef);
    try {
      switch (block.type) {
        case 'paragraph':
          if (typeof block.text !== 'string') return errorNotice(documentRef);
          return renderParagraph(documentRef, block);
        case 'heading':
          if (typeof block.text !== 'string') return errorNotice(documentRef);
          return renderHeading(documentRef, block);
        case 'key-idea':
          if (typeof block.text !== 'string') return errorNotice(documentRef);
          return renderKeyIdea(documentRef, block);
        case 'list':
          if (!Array.isArray(block.items)) return errorNotice(documentRef);
          return renderList(documentRef, block);
        case 'worked-example':
          if (typeof block.prompt !== 'string' || !Array.isArray(block.steps)) return errorNotice(documentRef);
          return renderWorkedExample(documentRef, block);
        case 'table':
          if (!Array.isArray(block.headers) || !Array.isArray(block.rows)) return errorNotice(documentRef);
          if (block.rows.some(row => !Array.isArray(row) || row.length !== block.headers.length)) return errorNotice(documentRef);
          return renderTable(documentRef, block);
        case 'math':
          return renderMath(documentRef, block);
        case 'place-value-explorer':
          return renderActivity(documentRef, block, options, 'Place Value Explorer', 'renderPlaceValueExplorer');
        case 'multi-base-block-builder':
          return renderActivity(documentRef, block, options, 'Multi-base Block Builder', 'renderMultiBaseBlockBuilder');
        case 'quick-check':
          return renderActivity(documentRef, block, options, 'Quick Check', 'renderQuickCheck');
        default:
          return errorNotice(documentRef);
      }
    } catch (error) {
      return errorNotice(documentRef);
    }
  }

  function renderBlocks(documentRef, blocks, options = {}) {
    if (!documentRef || typeof documentRef.createElement !== 'function') return [];
    if (!Array.isArray(blocks)) return [errorNotice(documentRef)];
    return blocks.map(block => renderBlock(documentRef, block, options));
  }

  return Object.freeze({
    renderBlocks,
    isSafeMathNode: validMathNode
  });
});
