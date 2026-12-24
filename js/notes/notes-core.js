'use strict';

(function attachNotesCore(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.BECE = root.BECE || {};
    root.BECE.Notes = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function createNotesCoreApi() {
  let initialized = false;
  let options = {};
  let currentRoute = { route: 'notes', view: 'notes' };
  const mountedRoots = new Map();

  function init(nextOptions = {}) {
    if (!initialized) {
      options = nextOptions && typeof nextOptions === 'object' ? nextOptions : {};
      initialized = true;
    }
    return { initialized: true, errors: [] };
  }

  function createMarker(root) {
    const documentRef = root && root.ownerDocument;
    if (!documentRef || typeof documentRef.createElement !== 'function') return null;
    const marker = documentRef.createElement('span');
    marker.hidden = true;
    marker.setAttribute('data-notes-runtime-anchor', '');
    marker.setAttribute('aria-hidden', 'true');
    return marker;
  }

  function handleRootClick(root, event) {
    const target = event && event.target;
    if (!target || typeof target.closest !== 'function') return;
    const actionNode = target.closest('[data-notes-action]');
    if (!actionNode) return;
    if (typeof options.onAction === 'function') {
      options.onAction(actionNode.getAttribute('data-notes-action'), {
        root,
        route: currentRoute
      });
    }
  }

  function mount(root, routeState = currentRoute) {
    if (!initialized) init();
    if (!root || typeof root.addEventListener !== 'function' ||
        typeof root.removeEventListener !== 'function') return;

    if (routeState && typeof routeState === 'object') currentRoute = { ...routeState };

    const existing = mountedRoots.get(root);
    if (existing) {
      existing.route = currentRoute;
      if (existing.marker && existing.marker.parentNode !== root &&
          typeof root.appendChild === 'function') {
        root.appendChild(existing.marker);
      }
      return;
    }

    const listener = event => handleRootClick(root, event);
    const marker = createMarker(root);
    root.addEventListener('click', listener);
    if (marker && typeof root.appendChild === 'function') root.appendChild(marker);
    mountedRoots.set(root, { listener, marker, route: currentRoute });
  }

  function onRouteChange(routeState = {}) {
    if (routeState && typeof routeState === 'object') {
      currentRoute = { ...currentRoute, ...routeState };
    }
    mountedRoots.forEach(record => { record.route = currentRoute; });
  }

  function destroy() {
    mountedRoots.forEach((record, root) => {
      root.removeEventListener('click', record.listener);
      if (record.marker && record.marker.parentNode === root &&
          typeof root.removeChild === 'function') {
        root.removeChild(record.marker);
      }
    });
    mountedRoots.clear();
    options = {};
    currentRoute = { route: 'notes', view: 'notes' };
    initialized = false;
  }

  return Object.freeze({ init, mount, onRouteChange, destroy });
});
