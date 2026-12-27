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
  const ROOT_TAB = Object.freeze({
    id: 'notes-class-picker',
    level: 'Library',
    label: 'Classes',
    kind: 'class-picker',
    payload: {}
  });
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
      if (/^[a-zA-Z][a-zA-Z0-9_-]{0,49}$/.test(key)) result[key] = cloneSafe(value[key], depth + 1);
    });
    return result;
  }

  function normaliseTab(tab) {
    if (!isRecord(tab) || typeof tab.id !== 'string' || !ID_PATTERN.test(tab.id) ||
        typeof tab.label !== 'string' || !tab.label.trim() || tab.label.length > 90 ||
        typeof tab.level !== 'string' || !tab.level.trim() || tab.level.length > 40 ||
        !ALLOWED_KINDS.has(tab.kind)) return null;
    return {
      id: tab.id,
      level: tab.level,
      label: tab.label.trim(),
      kind: tab.kind,
      payload: cloneSafe(isRecord(tab.payload) ? tab.payload : {}) || {}
    };
  }

  function createState(initialState) {
    const tabs = [];
    const seen = new Set();
    if (isRecord(initialState) && Array.isArray(initialState.tabs)) {
      initialState.tabs.slice(0, 24).forEach(candidate => {
        const tab = normaliseTab(candidate);
        if (tab && !seen.has(tab.id)) {
          seen.add(tab.id);
          tabs.push(tab);
        }
      });
    }
    if (!seen.has(ROOT_TAB.id)) tabs.unshift(normaliseTab(ROOT_TAB));
    const boundedTabs = [tabs[0], ...tabs.slice(1)].filter(Boolean).slice(0, 24);
    const requestedActive = isRecord(initialState) ? initialState.activeTabId : null;
    const activeTabId = boundedTabs.some(tab => tab.id === requestedActive)
      ? requestedActive
      : boundedTabs[0].id;
    return { tabs: boundedTabs, activeTabId };
  }

  function openTab(state, candidate) {
    const current = createState(state);
    const tab = normaliseTab(candidate);
    if (!tab) return current;
    const existingIndex = current.tabs.findIndex(item => item.id === tab.id);
    if (existingIndex >= 0) {
      const tabs = current.tabs.map((item, index) => index === existingIndex ? tab : item);
      return { tabs, activeTabId: tab.id };
    }
    const tabs = current.tabs.length >= 24
      ? [...current.tabs.slice(0, 1), ...current.tabs.slice(2), tab]
      : [...current.tabs, tab];
    return { tabs, activeTabId: tab.id };
  }

  function selectTab(state, tabId) {
    const current = createState(state);
    if (!current.tabs.some(tab => tab.id === tabId)) return current;
    return { tabs: current.tabs, activeTabId: tabId };
  }

  function closeTab(state, tabId) {
    const current = createState(state);
    if (tabId === ROOT_TAB.id || !current.tabs.some(tab => tab.id === tabId)) return current;
    const index = current.tabs.findIndex(tab => tab.id === tabId);
    const tabs = current.tabs.filter(tab => tab.id !== tabId);
    const activeTabId = current.activeTabId === tabId
      ? tabs[Math.max(0, index - 1)].id
      : current.activeTabId;
    return { tabs, activeTabId };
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

  function renderWorkspace(root, state, renderPage, actions = {}) {
    if (!root || typeof root.replaceChildren !== 'function') return;
    const documentRef = root.ownerDocument ||
      (typeof document !== 'undefined' ? document : null);
    if (!documentRef || typeof documentRef.createElement !== 'function') return;
    const safeState = createState(state);
    const page = element(documentRef, 'section', 'notes-workspace');
    page.setAttribute('aria-label', 'Notes learning workspace');

    const header = element(documentRef, 'header', 'notes-workspace-header');
    header.append(
      element(documentRef, 'p', 'notes-workspace-eyebrow', 'YOUR LEARNING SPACE'),
      element(documentRef, 'h1', 'notes-workspace-title', 'Learn one step at a time'),
      element(documentRef, 'p', 'notes-workspace-intro',
        'Open a new tab as you explore. Your earlier pages stay here when you need them.')
    );
    page.appendChild(header);

    const tabScroller = element(documentRef, 'div', 'notes-workspace-tab-scroller');
    const tabList = element(documentRef, 'div', 'notes-workspace-tablist');
    tabList.setAttribute('role', 'tablist');
    tabList.setAttribute('aria-label', 'Your open Notes pages');
    tabList.setAttribute('aria-orientation', 'horizontal');
    const tabButtons = [];

    safeState.tabs.forEach((tab, index) => {
      const wrapper = element(documentRef, 'div', 'notes-workspace-tab-item');
      wrapper.setAttribute('role', 'presentation');
      const button = element(documentRef, 'button', 'notes-workspace-tab', tab.label);
      button.type = 'button';
      button.id = 'notes-tab-' + tab.id;
      button.setAttribute('role', 'tab');
      button.setAttribute('data-workspace-tab', tab.id);
      button.setAttribute('aria-controls', 'notes-panel-' + tab.id);
      button.setAttribute('aria-selected', String(tab.id === safeState.activeTabId));
      button.tabIndex = tab.id === safeState.activeTabId ? 0 : -1;
      button.addEventListener('click', () => {
        if (typeof actions.onSelect === 'function') actions.onSelect(tab.id);
      });
      tabButtons.push(button);
      wrapper.appendChild(button);

      if (index > 0) {
        const close = element(documentRef, 'button', 'notes-workspace-tab-close', '×');
        close.type = 'button';
        close.setAttribute('data-close-tab', tab.id);
        close.setAttribute('aria-label', 'Close ' + tab.label + ' tab');
        close.addEventListener('click', () => {
          if (typeof actions.onClose === 'function') actions.onClose(tab.id);
        });
        wrapper.appendChild(close);
      }
      tabList.appendChild(wrapper);
    });

    tabList.addEventListener('keydown', event => {
      const currentIndex = tabButtons.findIndex(button =>
        button === event.target || button === event.currentTarget
      );
      if (currentIndex < 0) return;
      let nextIndex = currentIndex;
      if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabButtons.length;
      else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabButtons.length) % tabButtons.length;
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = tabButtons.length - 1;
      else return;
      if (typeof event.preventDefault === 'function') event.preventDefault();
      if (typeof tabButtons[nextIndex].focus === 'function') tabButtons[nextIndex].focus();
    });

    tabScroller.appendChild(tabList);
    page.appendChild(tabScroller);

    const activeTab = safeState.tabs.find(tab => tab.id === safeState.activeTabId) || safeState.tabs[0];
    safeState.tabs.filter(tab => tab.id !== activeTab.id).forEach(tab => {
      const placeholder = element(documentRef, 'div', 'notes-workspace-panel-placeholder');
      placeholder.id = 'notes-panel-' + tab.id;
      placeholder.setAttribute('role', 'tabpanel');
      placeholder.setAttribute('aria-labelledby', 'notes-tab-' + tab.id);
      placeholder.hidden = true;
      page.appendChild(placeholder);
    });
    const panel = element(documentRef, 'div', 'notes-workspace-panel');
    panel.id = 'notes-panel-' + activeTab.id;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', 'notes-tab-' + activeTab.id);
    panel.tabIndex = 0;
    if (typeof renderPage === 'function') renderPage(panel, activeTab);
    else panel.appendChild(element(documentRef, 'p', '', 'Choose a class to begin.'));
    page.appendChild(panel);
    root.replaceChildren(page);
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
        openTab(tab) {
          controller.state = openTab(controller.state, tab);
          persist();
          render();
        },
        selectTab(tabId) {
          controller.state = selectTab(controller.state, tabId);
          persist();
          render();
        },
        closeTab(tabId) {
          controller.state = closeTab(controller.state, tabId);
          persist();
          render();
        },
        selectPrevious() {
          const index = controller.state.tabs.findIndex(tab => tab.id === controller.state.activeTabId);
          const previous = controller.state.tabs[Math.max(0, index - 1)];
          if (previous) {
            controller.state = selectTab(controller.state, previous.id);
            persist();
            render();
          }
        }
      };
      renderWorkspace(root, controller.state,
        (panel, tab) => {
          if (typeof controller.options.renderPage === 'function') {
            controller.options.renderPage(panel, tab, navActions);
          }
        },
        {
          onSelect: navActions.selectTab,
          onClose: navActions.closeTab
        }
      );
    }

    controller.render = render;
    controller.getState = () => createState(controller.state);
    controller.openTab = tab => {
      controller.state = openTab(controller.state, tab);
      persist();
      render();
      return controller.getState();
    };
    controller.selectTab = tabId => {
      controller.state = selectTab(controller.state, tabId);
      persist();
      render();
      return controller.getState();
    };
    controller.closeTab = tabId => {
      controller.state = closeTab(controller.state, tabId);
      persist();
      render();
      return controller.getState();
    };
    render();
    return controller;
  }

  function getState(root) {
    const controller = root && controllers.get(root);
    return controller ? controller.getState() : createState();
  }

  return Object.freeze({
    createState,
    openTab,
    selectTab,
    closeTab,
    visibleSubjects,
    renderWorkspace,
    mount,
    getState
  });
});
