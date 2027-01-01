'use strict';

(function attachNotesWorkspace(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.BECE = root.BECE || {};
    root.BECE.NotesWorkspace = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function createNotesWorkspaceApi() {
  const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const ALLOWED_KINDS = new Set([
    'class-picker', 'subjects', 'strands', 'sub-strands', 'topic',
    'subtopic', 'lesson', 'part', 'section', 'activity', 'solution'
  ]);
  const ROOT_PAGE = Object.freeze({
    id: 'notes-class-picker',
    level: 'Library',
    label: 'Classes',
    kind: 'class-picker',
    parentId: null,
    payload: {}
  });
  const MAX_OPEN_PAGES = 24;
  const controllers = new WeakMap();

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function cloneSafe(value, depth = 0) {
    if (depth > 4) return null;
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (Array.isArray(value)) return value.slice(0, 30).map(item => cloneSafe(item, depth + 1));
    if (!isRecord(value)) return null;
    const result = {};
    Object.keys(value).slice(0, 30).forEach(key => {
      if (/^[a-zA-Z][a-zA-Z0-9_-]{0,49}$/.test(key)) {
        result[key] = cloneSafe(value[key], depth + 1);
      }
    });
    return result;
  }

  function validId(value) {
    return typeof value === 'string' && ID_PATTERN.test(value);
  }

  function normalisePage(page) {
    if (!isRecord(page) || !validId(page.id) ||
        typeof page.label !== 'string' || !page.label.trim() || page.label.length > 90 ||
        typeof page.level !== 'string' || !page.level.trim() || page.level.length > 40 ||
        !ALLOWED_KINDS.has(page.kind)) return null;
    return {
      id: page.id,
      level: page.level,
      label: page.label.trim(),
      kind: page.kind,
      parentId: validId(page.parentId) ? page.parentId : null,
      payload: cloneSafe(isRecord(page.payload) ? page.payload : {}) || {}
    };
  }

  function createState(initialState) {
    const source = isRecord(initialState)
      ? (Array.isArray(initialState.pages) ? initialState.pages
        : Array.isArray(initialState.tabs) ? initialState.tabs : [])
      : [];
    const pages = [];
    const seen = new Set();
    const rootCandidate = source.find(candidate =>
      isRecord(candidate) && candidate.id === ROOT_PAGE.id
    );
    const rootPage = normalisePage(rootCandidate) || {
      ...ROOT_PAGE,
      payload: {}
    };
    rootPage.parentId = null;
    pages.push(rootPage);
    seen.add(rootPage.id);

    source.slice(0, MAX_OPEN_PAGES).forEach(candidate => {
      const page = normalisePage(candidate);
      if (!page || seen.has(page.id) || page.id === ROOT_PAGE.id) return;
      if (!page.parentId || !seen.has(page.parentId) || page.parentId === page.id) {
        page.parentId = pages[pages.length - 1].id;
      }
      seen.add(page.id);
      pages.push(page);
    });

    const requestedActive = isRecord(initialState)
      ? (initialState.activePageId || initialState.activeTabId)
      : null;
    const activePageId = pages.some(page => page.id === requestedActive)
      ? requestedActive
      : ROOT_PAGE.id;
    const pageIds = new Set(pages.map(page => page.id));
    const requestedRecent = isRecord(initialState) && Array.isArray(initialState.recentPageIds)
      ? initialState.recentPageIds
      : [activePageId, ...pages.slice(1).reverse().map(page => page.id)];
    const recentPageIds = [];
    requestedRecent.forEach(pageId => {
      if (validId(pageId) && pageIds.has(pageId) && !recentPageIds.includes(pageId)) {
        recentPageIds.push(pageId);
      }
    });
    if (!recentPageIds.includes(activePageId)) recentPageIds.unshift(activePageId);
    pages.forEach(page => {
      if (!recentPageIds.includes(page.id)) recentPageIds.push(page.id);
    });
    return {
      pages: pages.slice(0, MAX_OPEN_PAGES),
      activePageId,
      recentPageIds: recentPageIds.slice(0, MAX_OPEN_PAGES)
    };
  }

  function getPath(state, pageId) {
    const current = createState(state);
    const targetId = validId(pageId) ? pageId : current.activePageId;
    const byId = new Map(current.pages.map(page => [page.id, page]));
    const path = [];
    const visited = new Set();
    let page = byId.get(targetId);
    while (page && !visited.has(page.id) && path.length < MAX_OPEN_PAGES) {
      visited.add(page.id);
      path.unshift(page);
      page = page.parentId ? byId.get(page.parentId) : null;
    }
    return path.length ? path : [current.pages[0]];
  }

  function selectPage(state, pageId) {
    const current = createState(state);
    if (!current.pages.some(page => page.id === pageId)) return current;
    return {
      pages: current.pages,
      activePageId: pageId,
      recentPageIds: [pageId, ...current.recentPageIds.filter(id => id !== pageId)]
        .slice(0, MAX_OPEN_PAGES)
    };
  }

  function openPage(state, candidate) {
    const current = createState(state);
    const page = normalisePage(candidate);
    if (!page) return current;
    if (page.id === ROOT_PAGE.id) return selectPage(current, ROOT_PAGE.id);

    const existingIndex = current.pages.findIndex(item => item.id === page.id);
    if (existingIndex >= 0) {
      const existing = current.pages[existingIndex];
      const proposedParent = page.parentId && current.pages.some(item => item.id === page.parentId)
        ? page.parentId
        : existing.parentId;
      page.parentId = proposedParent && proposedParent !== page.id
        ? proposedParent
        : existing.parentId;
      const pages = current.pages.map((item, index) =>
        index === existingIndex ? page : item
      );
      return {
        pages,
        activePageId: page.id,
        recentPageIds: [page.id, ...current.recentPageIds.filter(id => id !== page.id)]
          .slice(0, MAX_OPEN_PAGES)
      };
    }

    let parentId = page.parentId && current.pages.some(item => item.id === page.parentId)
      ? page.parentId
      : current.activePageId;
    if (!parentId || parentId === page.id) parentId = ROOT_PAGE.id;
    page.parentId = parentId;

    let pages = [...current.pages, page];
    if (pages.length > MAX_OPEN_PAGES) {
      const evicted = pages[1];
      const fallbackParent = evicted.parentId || ROOT_PAGE.id;
      pages = pages.filter(item => item.id !== evicted.id).map(item => ({
        ...item,
        parentId: item.parentId === evicted.id ? fallbackParent : item.parentId
      }));
      if (page.parentId === evicted.id) page.parentId = fallbackParent;
      pages = pages.map(item => item.id === page.id ? page : item);
    }
    const availableIds = new Set(pages.map(item => item.id));
    return {
      pages,
      activePageId: page.id,
      recentPageIds: [page.id, ...current.recentPageIds.filter(id =>
        id !== page.id && availableIds.has(id)
      )].slice(0, MAX_OPEN_PAGES)
    };
  }

  function goBack(state) {
    const current = createState(state);
    const active = current.pages.find(page => page.id === current.activePageId);
    return active && active.parentId
      ? selectPage(current, active.parentId)
      : current;
  }

  function closePage(state, pageId) {
    const current = createState(state);
    if (pageId === ROOT_PAGE.id || !current.pages.some(page => page.id === pageId)) return current;
    const closing = current.pages.find(page => page.id === pageId);
    const fallbackParent = closing.parentId || ROOT_PAGE.id;
    const pages = current.pages
      .filter(page => page.id !== pageId)
      .map(page => page.parentId === pageId
        ? { ...page, parentId: fallbackParent }
        : page);
    const activePageId = current.activePageId === pageId
      ? fallbackParent
      : current.activePageId;
    const safeActivePageId = pages.some(page => page.id === activePageId)
      ? activePageId
      : ROOT_PAGE.id;
    return {
      pages,
      activePageId: safeActivePageId,
      recentPageIds: [
        safeActivePageId,
        ...current.recentPageIds.filter(id =>
          id !== pageId && id !== safeActivePageId && pages.some(page => page.id === id)
        )
      ].slice(0, MAX_OPEN_PAGES)
    };
  }

  const STRAND_VISUALS = Object.freeze({
    number: Object.freeze({
      label: 'Number models',
      accent: 'number',
      illustration: 'place-value',
      description: 'Place-value columns and a number line'
    }),
    algebra: Object.freeze({
      label: 'Algebra models',
      accent: 'algebra',
      illustration: 'equation-balance',
      description: 'A balanced equation with equal sides'
    }),
    'geometry-and-measurement': Object.freeze({
      label: 'Geometry models',
      accent: 'geometry',
      illustration: 'geometry-grid',
      description: 'A measured shape on a coordinate grid'
    }),
    'handling-data': Object.freeze({
      label: 'Data models',
      accent: 'data',
      illustration: 'data-distribution',
      description: 'A chart showing a data distribution'
    })
  });

  function getStrandVisual(strandId) {
    return STRAND_VISUALS[strandId] || Object.freeze({
      label: 'Mathematics',
      accent: 'neutral',
      illustration: 'neutral',
      description: 'Mathematics curriculum area'
    });
  }

  function renderStrandVisual(documentRef, strandId) {
    if (!documentRef || typeof documentRef.createElementNS !== 'function') return null;
    const visual = getStrandVisual(strandId);
    const svg = documentRef.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 120 88');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', visual.description);
    svg.setAttribute('focusable', 'false');
    const title = documentRef.createElementNS('http://www.w3.org/2000/svg', 'title');
    title.textContent = visual.description;
    svg.appendChild(title);

    function shape(tag, attributes) {
      const node = documentRef.createElementNS('http://www.w3.org/2000/svg', tag);
      Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, String(value)));
      svg.appendChild(node);
      return node;
    }

    if (visual.illustration === 'place-value') {
      [0, 1, 2].forEach((column, index) => {
        const height = [22, 38, 56][index];
        shape('rect', { x: 13 + column * 22, y: 70 - height, width: 15, height, rx: 3, 'data-fill': index === 2 ? 'soft' : 'surface', 'data-ink': 'primary', 'stroke-width': 2 });
      });
      shape('path', { d: 'M 10 73 H 82 M 10 78 H 82', 'data-ink': 'secondary', 'stroke-width': 1.5, fill: 'none', 'stroke-linecap': 'round' });
      shape('path', { d: 'M 91 65 V 22 M 86 27 L 91 22 L 96 27', 'data-ink': 'primary', 'stroke-width': 2, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    } else if (visual.illustration === 'equation-balance') {
      shape('path', { d: 'M 60 17 V 68 M 39 69 H 81 M 60 20 L 27 29 M 60 20 L 93 29 M 18 30 H 36 M 84 30 H 102 M 27 30 L 17 53 H 37 Z M 93 30 L 83 53 H 103 Z', 'data-ink': 'primary', 'stroke-width': 2.5, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      shape('circle', { cx: 60, cy: 17, r: 4, 'data-fill': 'soft', 'data-ink': 'primary', 'stroke-width': 2 });
    } else if (visual.illustration === 'geometry-grid') {
      for (let i = 0; i < 5; i += 1) {
        shape('path', { d: 'M ' + (17 + i * 18) + ' 12 V 76 M 12 ' + (17 + i * 14) + ' H 94', 'data-ink': 'secondary', 'stroke-width': 1, fill: 'none', opacity: .55 });
      }
      shape('path', { d: 'M 27 63 L 48 21 L 83 63 Z', 'data-ink': 'primary', 'data-fill': 'soft', 'stroke-width': 2.5, 'stroke-linejoin': 'round' });
      shape('path', { d: 'M 48 21 V 63 H 83', 'data-ink': 'primary', 'stroke-width': 1.5, fill: 'none', 'stroke-dasharray': '3 3' });
    } else if (visual.illustration === 'data-distribution') {
      shape('path', { d: 'M 15 72 H 105 M 15 72 V 14', 'data-ink': 'secondary', 'stroke-width': 2, fill: 'none', 'stroke-linecap': 'round' });
      [18, 31, 47, 64, 77, 91].forEach((x, i) => {
        const heights = [13, 25, 42, 51, 33, 18];
        shape('rect', { x, y: 72 - heights[i], width: 9, height: heights[i], rx: 2, 'data-fill': i === 3 ? 'soft' : 'surface', 'data-ink': 'primary', 'stroke-width': 1.8 });
      });
      shape('path', { d: 'M 18 49 Q 53 3 96 50', 'data-ink': 'primary', 'stroke-width': 1.8, fill: 'none', 'stroke-dasharray': '3 3' });
    } else {
      shape('circle', { cx: 60, cy: 44, r: 27, 'data-fill': 'soft', 'data-ink': 'primary', 'stroke-width': 2 });
      shape('path', { d: 'M 45 44 H 75 M 60 29 V 59', 'data-ink': 'primary', 'stroke-width': 2.5, fill: 'none', 'stroke-linecap': 'round' });
    }
    return svg;
  }

  function visibleSubjects(subjects, levelId) {
    if (levelId !== 'jhs-1' || !Array.isArray(subjects)) return [];
    return subjects.filter(subject => isRecord(subject) && subject.id === 'mathematics');
  }

  function element(documentRef, tagName, className, text) {
    const node = documentRef.createElement(tagName);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function makeButton(documentRef, className, label, callback, attributes = {}) {
    const button = element(documentRef, 'button', className, label);
    button.type = 'button';
    Object.entries(attributes).forEach(([name, value]) => button.setAttribute(name, value));
    if (typeof callback === 'function') button.addEventListener('click', callback);
    return button;
  }

  function renderPageTree(documentRef, pages, parentId, activePageId, onSelect, activePathIds) {
    const pathIds = activePathIds || new Set(getPath({ pages, activePageId }, activePageId).map(page => page.id));
    const list = element(documentRef, 'ol', 'notes-workspace-tree-list');
    pages.filter(page => page.parentId === parentId).forEach(page => {
      const item = element(documentRef, 'li', 'notes-workspace-tree-item');
      const active = page.id === activePageId;
      const ancestor = !active && pathIds.has(page.id);
      const button = makeButton(
        documentRef,
        'notes-workspace-tree-link' + (active ? ' is-current' : ancestor ? ' is-ancestor' : ''),
        page.label,
        () => { if (typeof onSelect === 'function') onSelect(page.id); },
        { 'data-page-id': page.id }
      );
      if (active) button.setAttribute('aria-current', 'page');
      const kind = element(documentRef, 'span', 'notes-workspace-tree-level', page.level);
      button.appendChild(kind);
      item.appendChild(button);
      const children = pages.filter(child => child.parentId === page.id);
      if (children.length) {
        item.appendChild(renderPageTree(documentRef, pages, page.id, activePageId, onSelect, pathIds));
      }
      list.appendChild(item);
    });
    return list;
  }

  function renderBreadcrumbs(documentRef, path, onSelect) {
    const nav = element(documentRef, 'nav', 'notes-workspace-breadcrumbs');
    nav.setAttribute('aria-label', 'Breadcrumb');
    const list = element(documentRef, 'ol', 'notes-workspace-breadcrumb-list');
    path.forEach((page, index) => {
      const item = element(documentRef, 'li', 'notes-workspace-breadcrumb-item');
      if (index === path.length - 1) {
        const current = element(documentRef, 'span', 'notes-workspace-breadcrumb-current', page.label);
        current.setAttribute('aria-current', 'page');
        item.appendChild(current);
      } else {
        item.appendChild(makeButton(
          documentRef,
          'notes-workspace-breadcrumb-link',
          page.label,
          () => { if (typeof onSelect === 'function') onSelect(page.id); },
          { 'data-page-id': page.id }
        ));
      }
      list.appendChild(item);
    });
    nav.appendChild(list);
    return nav;
  }

  function renderOpenPagesDialog(documentRef, state, trigger, onSelect, localParent) {
    const dialogId = 'notes-open-pages-' + state.activePageId;
    const overlay = element(documentRef, 'div', 'notes-workspace-open-pages');
    overlay.id = dialogId;
    overlay.hidden = true;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'false');
    overlay.setAttribute('aria-label', 'Open Notes pages');
    trigger.setAttribute('aria-controls', dialogId);
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');

    const sheet = element(documentRef, 'section', 'notes-workspace-open-pages-sheet');
    const header = element(documentRef, 'header', 'notes-workspace-open-pages-header');
    const heading = element(documentRef, 'h2', 'notes-workspace-open-pages-title', 'Open pages');
    heading.id = dialogId + '-title';
    const focusableControls = [];
    const close = makeButton(documentRef, 'notes-workspace-open-pages-close',
      'Close', () => closeDialog(), { 'aria-label': 'Close open pages' });
    focusableControls.push(close);
    header.append(heading, close);
    sheet.appendChild(header);

    const intro = element(documentRef, 'p', 'notes-workspace-open-pages-intro',
      'Jump to another place in your Notes workspace.');
    intro.id = dialogId + '-description';
    sheet.appendChild(intro);
    overlay.setAttribute('aria-labelledby', heading.id);
    overlay.setAttribute('aria-describedby', intro.id);

    const listNav = element(documentRef, 'nav', 'notes-workspace-open-pages-nav');
    listNav.setAttribute('aria-label', 'Open Notes pages');

    const path = getPath(state, state.activePageId);
    const activePage = path[path.length - 1] || state.pages[0];
    const pathIds = new Set(path.map(page => page.id));
    const earlierPages = path.slice(0, -1).reverse();
    const recentIds = Array.isArray(state.recentPageIds)
      ? state.recentPageIds
      : [...state.pages].reverse().map(page => page.id);
    const otherPages = recentIds
      .map(pageId => state.pages.find(page => page.id === pageId))
      .filter(page => page && !pathIds.has(page.id))
      .slice(0, 5);

    const currentSection = element(documentRef, 'section', 'notes-workspace-open-pages-section');
    currentSection.setAttribute('aria-label', 'Current page');
    currentSection.appendChild(element(documentRef, 'p',
      'notes-workspace-open-pages-section-title', 'CURRENT PAGE'));
    const currentCard = element(documentRef, 'div', 'notes-workspace-current-page');
    currentCard.setAttribute('aria-current', 'page');
    const currentCopy = element(documentRef, 'div', 'notes-workspace-current-page-copy');
    currentCopy.appendChild(element(documentRef, 'p',
      'notes-workspace-current-page-title', activePage.label));
    currentCopy.appendChild(element(documentRef, 'span',
      'notes-workspace-current-page-level', activePage.level));
    currentCard.appendChild(currentCopy);
    currentSection.appendChild(currentCard);
    listNav.appendChild(currentSection);

    if (earlierPages.length) {
      const pathSection = element(documentRef, 'section', 'notes-workspace-open-pages-section');
      pathSection.setAttribute('aria-label', 'Earlier pages in this path');
      const pathListId = dialogId + '-path';
      const pathToggle = makeButton(documentRef, 'notes-workspace-path-toggle', null, null, {
        'aria-expanded': 'false',
        'aria-controls': pathListId
      });
      focusableControls.push(pathToggle);
      pathToggle.append(
        element(documentRef, 'span', 'notes-workspace-path-toggle-label', 'Earlier in this path'),
        element(documentRef, 'span', 'notes-workspace-path-count', earlierPages.length)
      );
      const pathList = element(documentRef, 'ol', 'notes-workspace-open-pages-list notes-workspace-path-list');
      pathList.id = pathListId;
      pathList.hidden = true;

      earlierPages.forEach(page => {
        const item = element(documentRef, 'li', 'notes-workspace-open-pages-item');
        const button = makeButton(documentRef,
          'notes-workspace-open-page notes-workspace-path-page',
          page.label,
          () => {
            closeDialog();
            if (typeof onSelect === 'function') onSelect(page.id);
          },
          {
            'data-page-id': page.id,
            'aria-label': page.label + ', ' + page.level
          }
        );
        button.appendChild(element(documentRef, 'span',
          'notes-workspace-open-page-level', page.level));
        focusableControls.push(button);
        item.appendChild(button);
        pathList.appendChild(item);
      });

      pathToggle.addEventListener('click', () => {
        const expanded = pathList.hidden;
        pathList.hidden = !expanded;
        pathToggle.setAttribute('aria-expanded', String(expanded));
      });
      pathSection.append(pathToggle, pathList);
      listNav.appendChild(pathSection);
    }

    const otherSection = element(documentRef, 'section',
      'notes-workspace-open-pages-section notes-workspace-recent-pages-section');
    otherSection.setAttribute('aria-label', 'Recently opened pages');
    otherSection.appendChild(element(documentRef, 'p',
      'notes-workspace-open-pages-section-title', 'RECENTLY OPENED'));
    if (otherPages.length) {
      const otherList = element(documentRef, 'ol',
        'notes-workspace-open-pages-list notes-workspace-other-pages-list');
      otherPages.forEach(page => {
        const item = element(documentRef, 'li', 'notes-workspace-open-pages-item');
        const button = makeButton(documentRef, 'notes-workspace-open-page', page.label, () => {
          closeDialog();
          if (typeof onSelect === 'function') onSelect(page.id);
        }, {
          'data-page-id': page.id,
          'aria-label': page.label + ', ' + page.level
        });
        button.appendChild(element(documentRef, 'span',
          'notes-workspace-open-page-level', page.level));
        focusableControls.push(button);
        item.appendChild(button);
        otherList.appendChild(item);
      });
      otherSection.appendChild(otherList);
    } else {
      otherSection.appendChild(element(documentRef, 'p',
        'notes-workspace-open-pages-empty', 'No recently opened pages yet.'));
    }
    listNav.appendChild(otherSection);
    sheet.appendChild(listNav);
    overlay.appendChild(sheet);

    const body = documentRef.body;
    const matchMedia = documentRef.defaultView &&
      typeof documentRef.defaultView.matchMedia === 'function'
      ? documentRef.defaultView.matchMedia('(max-width: 979px)')
      : null;
    const useMobilePortal = !!body && (!matchMedia || matchMedia.matches);
    overlay.setAttribute('aria-modal', useMobilePortal ? 'true' : 'false');
    let previousBodyOverflow = null;
    let previouslyInertNodes = [];

    function restoreBackground() {
      previouslyInertNodes.forEach(({ node, inert }) => {
        if (node) node.inert = inert;
      });
      previouslyInertNodes = [];
    }

    function closeDialog() {
      overlay.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      if (useMobilePortal && overlay.parentNode === body && localParent &&
          typeof localParent.appendChild === 'function') {
        localParent.appendChild(overlay);
      }
      if (useMobilePortal) {
        restoreBackground();
        if (body.style) {
          body.style.overflow = previousBodyOverflow || '';
          previousBodyOverflow = null;
        }
      }
      if (typeof trigger.focus === 'function') trigger.focus();
    }

    function openDialog() {
      if (useMobilePortal && overlay.parentNode !== body) body.appendChild(overlay);
      if (useMobilePortal) {
        previouslyInertNodes = [];
        Array.from(body.children || []).forEach(node => {
          if (node === overlay || node.inert === true) return;
          previouslyInertNodes.push({ node, inert: Boolean(node.inert) });
          node.inert = true;
        });
        if (body.style) {
          previousBodyOverflow = body.style.overflow || '';
          body.style.overflow = 'hidden';
        }
      }
      overlay.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      if (typeof close.focus === 'function') close.focus();
    }

    trigger.addEventListener('click', () => {
      if (overlay.hidden) openDialog();
      else closeDialog();
    });
    overlay.addEventListener('click', event => {
      if (event.target === overlay) closeDialog();
    });
    overlay.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        if (typeof event.preventDefault === 'function') event.preventDefault();
        closeDialog();
        return;
      }
      if (useMobilePortal && event.key === 'Tab' && focusableControls.length) {
        const visibleControls = focusableControls.filter(control => {
          let current = control;
          while (current && current !== overlay) {
            if (current.hidden) return false;
            current = current.parentNode;
          }
          return current === overlay;
        });
        if (!visibleControls.length) return;
        const first = visibleControls[0];
        const last = visibleControls[visibleControls.length - 1];
        if (event.shiftKey && event.target === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && event.target === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
    return overlay;
  }

    function renderWorkspace(root, state, renderPage, actions = {}) {
    if (!root || typeof root.replaceChildren !== 'function') return;
    const documentRef = root.ownerDocument ||
      (typeof document !== 'undefined' ? document : null);
    if (!documentRef || typeof documentRef.createElement !== 'function') return;

    const safeState = createState(state);
    const activePage = safeState.pages.find(page => page.id === safeState.activePageId) ||
      safeState.pages[0];
    const path = getPath(safeState, activePage.id);
    const parent = activePage.parentId
      ? safeState.pages.find(page => page.id === activePage.parentId)
      : null;
    const workspace = element(documentRef, 'section', 'notes-workspace');
    workspace.setAttribute('aria-label', 'Notes learning workspace');

    const layout = element(documentRef, 'div', 'notes-workspace-layout');
    const sidebar = element(documentRef, 'aside', 'notes-workspace-sidebar');
    sidebar.setAttribute('aria-label', 'Notes curriculum sidebar');
    const sidebarHeader = element(documentRef, 'header', 'notes-workspace-sidebar-header');
    sidebarHeader.append(
      element(documentRef, 'p', 'notes-workspace-sidebar-eyebrow', 'BECE HUB'),
      element(documentRef, 'h2', 'notes-workspace-sidebar-title', 'Notes'),
      element(documentRef, 'p', 'notes-workspace-sidebar-caption', 'Your curriculum')
    );
    sidebar.appendChild(sidebarHeader);
    const sidebarNav = element(documentRef, 'nav', 'notes-workspace-sidebar-nav');
    sidebarNav.setAttribute('aria-label', 'Curriculum navigation');
    sidebarNav.appendChild(renderPageTree(
      documentRef, safeState.pages, null, activePage.id, actions.onSelect
    ));
    sidebar.appendChild(sidebarNav);

    const main = element(documentRef, 'div', 'notes-workspace-main');
    const topbar = element(documentRef, 'header', 'notes-workspace-topbar');
    const topbarLeft = element(documentRef, 'div', 'notes-workspace-topbar-left');
    if (parent) {
      topbarLeft.appendChild(makeButton(
        documentRef,
        'notes-workspace-back',
        'Back',
        () => {
          if (typeof actions.onBack === 'function') actions.onBack(parent.id);
          else if (typeof actions.onSelect === 'function') actions.onSelect(parent.id);
        },
        { 'aria-label': 'Back to ' + parent.label }
      ));
    }
    const location = element(documentRef, 'div', 'notes-atlas-location');
    if (parent) {
      location.appendChild(element(documentRef, 'span',
        'notes-atlas-location-parent', parent.label));
    } else {
      location.appendChild(element(documentRef, 'span',
        'notes-atlas-location-parent', 'Your curriculum'));
    }
    location.appendChild(element(documentRef, 'span',
      'notes-atlas-location-level', activePage.level));
    location.appendChild(element(documentRef,
      'span', 'notes-workspace-current-label notes-atlas-location-current', activePage.label));
    topbarLeft.appendChild(location);
    topbarLeft.appendChild(renderBreadcrumbs(documentRef, path, actions.onSelect));

    const topbarActions = element(documentRef, 'div', 'notes-workspace-topbar-actions');
    const trigger = makeButton(
      documentRef,
      'notes-workspace-pages-trigger',
      'Open pages',
      null
    );
    trigger.appendChild(element(documentRef, 'span', 'notes-workspace-pages-count',
      safeState.pages.length));
    topbarActions.appendChild(trigger);
    const dialog = renderOpenPagesDialog(documentRef, safeState, trigger, actions.onSelect, topbarActions);
    topbarActions.appendChild(dialog);
    topbar.append(topbarLeft, topbarActions);

    const panel = element(documentRef, 'div', 'notes-workspace-panel');
    panel.id = 'notes-panel-' + activePage.id;
    panel.setAttribute('aria-label', activePage.label);
    panel.setAttribute('data-page-kind', activePage.kind);
    panel.setAttribute('data-page-id', activePage.id);
    if (typeof renderPage === 'function') renderPage(panel, activePage);
    else panel.appendChild(element(documentRef, 'p', 'notes-workspace-unavailable',
      'Choose a class to begin.'));

    main.append(topbar, panel);
    layout.append(sidebar, main);
    workspace.appendChild(layout);
    root.replaceChildren(workspace);
  }

  function mount(root, options = {}) {
    if (!root || (typeof root !== 'object' && typeof root !== 'function')) return null;
    let controller = controllers.get(root);
    if (!controller) {
      const storage = options.storage;
      let saved = null;
      try {
        saved = storage && typeof storage.readPreference === 'function'
          ? storage.readPreference('workspace-tabs', null)
          : null;
      } catch {
        saved = null;
      }
      controller = { state: createState(saved), options: {}, root };
      controllers.set(root, controller);
    }
    controller.options = options;

    function persist() {
      const storage = controller.options.storage;
      if (!storage || typeof storage.writePreference !== 'function') return;
      try {
        storage.writePreference('workspace-tabs', controller.state);
      } catch {
        // The in-memory workspace remains usable when storage is unavailable.
      }
    }

    function render() {
      const navActions = {
        openPage(page) {
          controller.state = openPage(controller.state, page);
          persist();
          render();
        },
        openTab(page) {
          controller.state = openPage(controller.state, page);
          persist();
          render();
        },
        selectPage(pageId) {
          controller.state = selectPage(controller.state, pageId);
          persist();
          render();
        },
        selectTab(pageId) {
          controller.state = selectPage(controller.state, pageId);
          persist();
          render();
        },
        closePage(pageId) {
          controller.state = closePage(controller.state, pageId);
          persist();
          render();
        },
        closeTab(pageId) {
          controller.state = closePage(controller.state, pageId);
          persist();
          render();
        },
        goBack() {
          controller.state = goBack(controller.state);
          persist();
          render();
        },
        selectPrevious() {
          controller.state = goBack(controller.state);
          persist();
          render();
        }
      };

      renderWorkspace(root, controller.state,
        (panel, page) => {
          if (typeof controller.options.renderPage === 'function') {
            controller.options.renderPage(panel, page, navActions);
          }
        },
        {
          onSelect: navActions.selectPage,
          onBack: navActions.selectPage
        }
      );
    }

    controller.render = render;
    controller.getState = () => createState(controller.state);
    controller.openPage = page => {
      controller.state = openPage(controller.state, page);
      persist();
      render();
      return controller.getState();
    };
    controller.openTab = controller.openPage;
    controller.selectPage = pageId => {
      controller.state = selectPage(controller.state, pageId);
      persist();
      render();
      return controller.getState();
    };
    controller.selectTab = controller.selectPage;
    controller.closePage = pageId => {
      controller.state = closePage(controller.state, pageId);
      persist();
      render();
      return controller.getState();
    };
    controller.closeTab = controller.closePage;
    controller.goBack = () => {
      controller.state = goBack(controller.state);
      persist();
      render();
      return controller.getState();
    };
    controller.selectPrevious = controller.goBack;
    render();
    return controller;
  }

  function getState(root) {
    const controller = root && controllers.get(root);
    return controller ? controller.getState() : createState();
  }

  return Object.freeze({
    createState,
    getPath,
    openPage,
    selectPage,
    closePage,
    goBack,
    visibleSubjects,
    getStrandVisual,
    renderStrandVisual,
    renderWorkspace,
    mount,
    getState,
    // Compatibility aliases let existing lesson actions use the new page history.
    openTab: openPage,
    selectTab: selectPage,
    closeTab: closePage
  });
});
