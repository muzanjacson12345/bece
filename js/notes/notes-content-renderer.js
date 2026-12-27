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


  const DIAGRAM_VARIANTS = new Set([
    'tenfold-groups',
    'multi-base-hierarchy',
    'one-billion',
    'beyond-one-billion',
    'labelled-blocks',
    'equivalent-groupings',
    'model-to-number',
    'expanded-form',
    'number-groups'
  ]);

  function svgNode(documentRef, tagName, attributes = {}, text) {
    const node = documentRef.createElementNS('http://www.w3.org/2000/svg', tagName);
    Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, String(value)));
    if (text !== undefined) node.textContent = String(text);
    return node;
  }

  function renderDiagram(documentRef, block) {
    if (!DIAGRAM_VARIANTS.has(block.variant) ||
        typeof block.title !== 'string' || !block.title.trim() ||
        typeof block.description !== 'string' || !block.description.trim()) {
      return errorNotice(documentRef);
    }

    const figure = element(documentRef, 'figure', 'notes-content-diagram');
    const safeDiagramId = String(block.id || 'visual').replace(/[^A-Za-z0-9_-]/g, '-');
    const titleId = 'notes-' + safeDiagramId + '-title';
    const descriptionId = 'notes-' + safeDiagramId + '-description';
    const svg = svgNode(documentRef, 'svg', {
      viewBox: '0 0 640 220',
      role: 'img',
      'aria-labelledby': titleId + ' ' + descriptionId,
      'aria-label': block.title + '. ' + block.description,
      focusable: 'false',
      preserveAspectRatio: 'xMidYMid meet'
    });
    svg.appendChild(svgNode(documentRef, 'title', { id: titleId }, block.title));
    svg.appendChild(svgNode(documentRef, 'desc', { id: descriptionId }, block.description));

    const addText = (x, y, text, className = 'notes-diagram-label', anchor = 'middle') => {
      svg.appendChild(svgNode(documentRef, 'text', {
        x, y, 'text-anchor': anchor, class: className
      }, text));
    };
    const addRect = (x, y, width, height, className = 'notes-diagram-block', radius = 8) => {
      svg.appendChild(svgNode(documentRef, 'rect', {
        x, y, width, height, rx: radius, class: className
      }));
    };
    const addLine = (x1, y1, x2, y2, className = 'notes-diagram-connector') => {
      svg.appendChild(svgNode(documentRef, 'line', { x1, y1, x2, y2, class: className }));
    };
    const addArrow = (x1, y1, x2, y2) => {
      addLine(x1, y1, x2, y2, 'notes-diagram-connector');
      svg.appendChild(svgNode(documentRef, 'path', {
        d: 'M ' + (x2 - 8) + ' ' + (y2 - 5) + ' L ' + x2 + ' ' + y2 + ' L ' + (x2 - 8) + ' ' + (y2 + 5),
        class: 'notes-diagram-arrow'
      }));
    };
    const addPill = (x, y, width, label, value) => {
      addRect(x, y, width, 72, 'notes-diagram-panel', 12);
      addText(x + width / 2, y + 26, label, 'notes-diagram-kicker');
      addText(x + width / 2, y + 51, value, value.length > 10 ? 'notes-diagram-compact-value' : 'notes-diagram-value');
    };

    switch (block.variant) {
      case 'tenfold-groups': {
        const labels = ['10 cubes', '1 rod', '1 flat', '1 large block'];
        const values = ['100,000', '1,000,000', '10,000,000', '100,000,000'];
        labels.forEach((label, index) => {
          const x = 16 + index * 158;
          addRect(x, 46, 126, 76, 'notes-diagram-panel', 10);
          const count = index === 0 ? 10 : 1;
          for (let item = 0; item < count; item++) {
            const size = index === 0 ? 8 : 20;
            const perRow = index === 0 ? 5 : 1;
            const gap = index === 0 ? 4 : 0;
            const xx = x + (index === 0 ? 22 + (item % perRow) * (size + gap) : 53);
            const yy = index === 0 ? 57 + Math.floor(item / perRow) * 14 : 66;
            addRect(xx, yy, size, index === 0 ? 8 : 20, 'notes-diagram-block', 2);
          }
          addText(x + 63, 143, label, 'notes-diagram-kicker');
          addText(x + 63, 166, values[index], 'notes-diagram-value');
          if (index < 3) addText(x + 143, 88, '×10', 'notes-diagram-operation');
        });
        break;
      }
      case 'multi-base-hierarchy': {
        const levels = [
          ['CUBE', '100,000'],
          ['ROD', '1,000,000'],
          ['FLAT', '10,000,000'],
          ['BLOCK', '100,000,000']
        ];
        levels.forEach((level, index) => {
          const x = 22 + index * 158;
          addPill(x, 60, 128, level[0], level[1]);
          if (index < 3) {
            addArrow(x + 132, 96, x + 151, 96);
            addText(x + 142, 48, '×10', 'notes-diagram-operation');
          }
        });
        addText(320, 184, 'Each step is ten times the value before it.', 'notes-diagram-caption');
        break;
      }
      case 'one-billion': {
        for (let i = 0; i < 10; i++) {
          const x = 66 + (i % 5) * 76;
          const y = 28 + Math.floor(i / 5) * 54;
          addRect(x, y, 58, 38, 'notes-diagram-block');
          addText(x + 29, y + 24, '100m', 'notes-diagram-small-value');
        }
        addText(320, 154, '10 × 100,000,000', 'notes-diagram-equation');
        addText(320, 188, '= 1,000,000,000  (one billion)', 'notes-diagram-result');
        break;
      }
      case 'beyond-one-billion': {
        addRect(28, 35, 352, 104, 'notes-diagram-panel', 12);
        for (let i = 0; i < 10; i++) {
          const x = 44 + (i % 5) * 64;
          const y = 47 + Math.floor(i / 5) * 43;
          addRect(x, y, 48, 30, 'notes-diagram-block');
        }
        addText(204, 160, '10 blocks = 1,000,000,000', 'notes-diagram-value');
        addText(412, 93, '+', 'notes-diagram-operation');
        for (let i = 0; i < 3; i++) {
          const x = 448 + i * 54;
          addRect(x, 67, 42, 42, 'notes-diagram-block');
        }
        addText(520, 137, '2 more = 200,000,000', 'notes-diagram-kicker');
        addText(320, 196, 'Total: 12 blocks = 1,200,000,000', 'notes-diagram-result');
        break;
      }
      case 'labelled-blocks': {
        for (let i = 0; i < 10; i++) {
          const x = 30 + i * 58;
          addRect(x, 55, 48, 56, 'notes-diagram-block');
          addText(x + 24, 88, '100m', 'notes-diagram-small-value');
        }
        addLine(30, 128, 600, 128, 'notes-diagram-bracket');
        addText(320, 157, '10 equal blocks', 'notes-diagram-kicker');
        addText(320, 190, 'Every shape represents 100,000,000', 'notes-diagram-result');
        break;
      }
      case 'equivalent-groupings': {
        const groups = [
          ['20 × 200', '4,000'],
          ['10 × 100', '1,000'],
          ['11 × 50', '550'],
          ['1 × 10', '10']
        ];
        groups.forEach((group, index) => addPill(16 + index * 158, 54, 132, group[0], group[1]));
        addText(320, 166, '4,000 + 1,000 + 550 + 10', 'notes-diagram-equation');
        addText(320, 196, '= 5,560', 'notes-diagram-result');
        break;
      }
      case 'model-to-number': {
        addPill(22, 58, 170, 'MODEL', 'grouped blocks');
        addArrow(202, 94, 260, 94);
        addPill(268, 58, 150, 'NUMERAL', '1,200,000,000');
        addArrow(428, 94, 486, 94);
        addPill(494, 58, 124, 'MEANING', '1.2 billion');
        addText(320, 178, 'The drawing, written number and explanation must agree.', 'notes-diagram-caption');
        break;
      }
      case 'expanded-form': {
        const parts = [
          ['3B', 'billions'], ['500M', 'millions'],
          ['7M', 'millions'], ['200K', 'thousands'],
          ['4K', 'thousands'], ['10', 'tens'], ['8', 'ones']
        ];
        parts.forEach((part, index) => {
          const row = index < 4 ? 0 : 1;
          const column = row === 0 ? index : index - 4;
          const rowWidth = row === 0 ? 4 : 3;
          const x = row === 0 ? 16 + column * 158 : 96 + column * 158;
          const y = row === 0 ? 18 : 94;
          addRect(x, y, 136, 58, 'notes-diagram-panel', 8);
          addText(x + 68, y + 25, part[0], 'notes-diagram-value');
          addText(x + 68, y + 46, part[1], 'notes-diagram-kicker');
        });
        addText(320, 184, '3B + 500M + 7M + 200K + 4K + 10 + 8', 'notes-diagram-equation');
        addText(320, 210, '3,507,204,018', 'notes-diagram-result');
        break;
      }
      case 'number-groups': {
        const groups = ['3', '507', '204', '018'];
        const names = ['billions', 'millions', 'thousands', 'ones'];
        groups.forEach((group, index) => {
          const x = 42 + index * 145;
          addRect(x, 52, 112, 70, 'notes-diagram-panel', 10);
          addText(x + 56, 91, group, 'notes-diagram-value');
          addText(x + 56, 147, names[index], 'notes-diagram-kicker');
        });
        addText(320, 190, 'Read each group from left to right, largest to smallest.', 'notes-diagram-caption');
        break;
      }
    }

    figure.appendChild(svg);
    figure.appendChild(element(documentRef, 'figcaption', 'notes-content-diagram-caption', block.title));
    return markBlock(figure, block);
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
        case 'diagram':
          return renderDiagram(documentRef, block);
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
