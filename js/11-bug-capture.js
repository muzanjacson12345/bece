/* BECE Hub bug capture: floating in-app capture + touch/mouse annotation.
   Screenshots are rendered from the current BECE Hub document only. They do not
   capture browser chrome, other tabs, other apps, or the user's whole device. */
(() => {
  'use strict';

  const HTML2CANVAS_URL = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
  const MAX_FILE_BYTES = 8 * 1024 * 1024;
  const MAX_IMAGE_CHARS = 320000;
  let session = null;
  let libraryPromise = null;

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function loadCaptureLibrary() {
    if (typeof window.html2canvas === 'function') return Promise.resolve(window.html2canvas);
    if (libraryPromise) return libraryPromise;
    libraryPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = HTML2CANVAS_URL;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => typeof window.html2canvas === 'function'
        ? resolve(window.html2canvas)
        : reject(new Error('SCREEN_CAPTURE_LIBRARY_UNAVAILABLE'));
      script.onerror = () => reject(new Error('SCREEN_CAPTURE_LIBRARY_UNAVAILABLE'));
      document.head.append(script);
    }).catch(error => {
      libraryPromise = null;
      throw error;
    });
    return libraryPromise;
  }

  function readFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/i.test(file.type || '')) {
        reject(new Error('Choose a JPG, PNG, WEBP, GIF, AVIF or compatible HEIC/HEIF image.'));
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        reject(new Error('That image is larger than 8 MB. Choose a smaller image.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('The image could not be read.'));
      reader.readAsDataURL(file);
    });
  }

  function loadImage(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('The image could not be opened.'));
      image.src = source;
    });
  }

  async function jpegData(source, maxChars = MAX_IMAGE_CHARS) {
    const image = await loadImage(source);
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    const scales = longest > 1280
      ? [1280 / longest, 1120 / longest, 960 / longest, 800 / longest]
      : [1, 0.9, 0.8];
    let best = '';
    for (const scale of scales) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('Image editing is unavailable in this browser.');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.72, 0.64, 0.56, 0.48, 0.4]) {
        const value = canvas.toDataURL('image/jpeg', quality);
        best = value;
        if (value.length <= maxChars) {
          return { data: value, width: canvas.width, height: canvas.height };
        }
      }
    }
    if (best && best.length <= maxChars + 25000) {
      const smaller = await loadImage(best);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(smaller.naturalWidth * 0.8));
      canvas.height = Math.max(1, Math.round(smaller.naturalHeight * 0.8));
      const context = canvas.getContext('2d', { alpha: false });
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(smaller, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', 0.38);
      if (data.length <= maxChars) return { data, width: canvas.width, height: canvas.height };
    }
    throw new Error('This image is too detailed to attach safely. Use a smaller crop or a lower-resolution screenshot.');
  }

  function drawStroke(ctx, stroke) {
    if (!stroke || !stroke.points || !stroke.points.length) return;
    const points = stroke.points;
    const first = points[0];
    const last = points[points.length - 1];
    ctx.save();
    ctx.globalAlpha = stroke.tool === 'highlight' ? 0.28 : 1;
    ctx.lineWidth = stroke.width * (stroke.tool === 'highlight' ? 3.2 : 1);
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (stroke.tool === 'rect' || stroke.tool === 'cover') {
      const x = Math.min(first.x, last.x), y = Math.min(first.y, last.y);
      const w = Math.abs(last.x - first.x), h = Math.abs(last.y - first.y);
      if (stroke.tool === 'cover') {
        ctx.globalAlpha = 1;
        ctx.fillRect(x, y, Math.max(2, w), Math.max(2, h));
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, stroke.width * 0.55);
        ctx.strokeRect(x, y, Math.max(2, w), Math.max(2, h));
      } else {
        ctx.strokeRect(x, y, w, h);
      }
    } else if (stroke.tool === 'circle') {
      const cx = (first.x + last.x) / 2, cy = (first.y + last.y) / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.abs(last.x - first.x) / 2, Math.abs(last.y - first.y) / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (stroke.tool === 'arrow') {
      const angle = Math.atan2(last.y - first.y, last.x - first.x);
      const head = Math.max(12, stroke.width * 5);
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      ctx.lineTo(last.x, last.y);
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(last.x - head * Math.cos(angle - Math.PI / 6), last.y - head * Math.sin(angle - Math.PI / 6));
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(last.x - head * Math.cos(angle + Math.PI / 6), last.y - head * Math.sin(angle + Math.PI / 6));
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
      if (points.length === 1) ctx.lineTo(first.x + 0.1, first.y + 0.1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function createImageNavigator(viewport, stage, width, height, getMode, onDrawStart, onDrawMove, onDrawEnd, controls = {}) {
    const state = { width, height, fitScale: 1, zoom: 1, panX: 0, panY: 0 };
    const pointers = new Map();
    let interaction = null;
    let gesture = null;
    let resizeObserver = null;
    let lastViewportWidth = 0;
    let lastViewportHeight = 0;

    viewport.style.position = 'relative';
    viewport.style.overflow = 'hidden';
    viewport.style.padding = '0';
    viewport.style.touchAction = 'none';
    viewport.tabIndex = 0;
    stage.style.position = 'absolute';
    stage.style.left = '0';
    stage.style.top = '0';
    stage.style.margin = '0';
    stage.style.transformOrigin = '0 0';
    stage.style.willChange = 'transform';
    stage.style.userSelect = 'none';

    function clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    }
    function viewSize() {
      return { width: Math.max(1, viewport.clientWidth), height: Math.max(1, viewport.clientHeight) };
    }
    function displayScale() {
      return state.fitScale * state.zoom;
    }
    function setControls() {
      if (controls.slider) controls.slider.value = String(Math.round(state.zoom * 100));
      if (controls.readout) controls.readout.textContent = Math.round(state.zoom * 100) + '%';
    }
    function clampPan() {
      const size = viewSize();
      const scale = displayScale();
      const displayWidth = state.width * scale;
      const displayHeight = state.height * scale;
      const minVisible = Math.min(56, Math.max(18, Math.min(size.width, size.height) * 0.14));
      state.panX = clamp(state.panX, minVisible - displayWidth, size.width - minVisible);
      state.panY = clamp(state.panY, minVisible - displayHeight, size.height - minVisible);
    }
    function render() {
      clampPan();
      const scale = displayScale();
      stage.style.width = state.width + 'px';
      stage.style.height = state.height + 'px';
      stage.style.transform = 'translate3d(' + state.panX + 'px,' + state.panY + 'px,0) scale(' + scale + ')';
      setControls();
    }
    function fitScaleFor(size) {
      const availableWidth = Math.max(1, size.width - 24);
      const availableHeight = Math.max(1, size.height - 24);
      return Math.max(0.01, Math.min(1, availableWidth / state.width, availableHeight / state.height));
    }
    function fit() {
      const size = viewSize();
      lastViewportWidth = size.width;
      lastViewportHeight = size.height;
      state.fitScale = fitScaleFor(size);
      state.zoom = 1;
      state.panX = (size.width - state.width * state.fitScale) / 2;
      state.panY = (size.height - state.height * state.fitScale) / 2;
      render();
    }
    function resizeViewport() {
      const size = viewSize();
      if (Math.abs(size.width - lastViewportWidth) < 1 && Math.abs(size.height - lastViewportHeight) < 1) return;
      const previousWidth = lastViewportWidth || size.width;
      const previousHeight = lastViewportHeight || size.height;
      const previousScale = Math.max(0.01, displayScale());
      const imageAtCenterX = (previousWidth / 2 - state.panX) / previousScale;
      const imageAtCenterY = (previousHeight / 2 - state.panY) / previousScale;
      state.fitScale = fitScaleFor(size);
      const nextScale = displayScale();
      state.panX = size.width / 2 - imageAtCenterX * nextScale;
      state.panY = size.height / 2 - imageAtCenterY * nextScale;
      lastViewportWidth = size.width;
      lastViewportHeight = size.height;
      render();
    }
    function pointInViewport(event) {
      const rect = viewport.getBoundingClientRect();
      return {
        x: event.clientX - rect.left - viewport.clientLeft,
        y: event.clientY - rect.top - viewport.clientTop
      };
    }
    function imagePoint(event) {
      const point = pointInViewport(event);
      const scale = displayScale();
      return {
        x: (point.x - state.panX) / scale,
        y: (point.y - state.panY) / scale
      };
    }
    function zoomTo(nextZoom, anchor) {
      const size = viewSize();
      const center = anchor || { x: size.width / 2, y: size.height / 2 };
      const oldScale = displayScale();
      const imageX = (center.x - state.panX) / oldScale;
      const imageY = (center.y - state.panY) / oldScale;
      state.zoom = clamp(nextZoom, 0.25, 4);
      const nextScale = displayScale();
      state.panX = center.x - imageX * nextScale;
      state.panY = center.y - imageY * nextScale;
      render();
    }
    function setImage(nextWidth, nextHeight) {
      state.width = Math.max(1, Number(nextWidth) || 1);
      state.height = Math.max(1, Number(nextHeight) || 1);
      fit();
    }
    function beginGesture() {
      const pair = Array.from(pointers.values()).slice(0, 2);
      if (pair.length < 2) return;
      const center = { x: (pair[0].x + pair[1].x) / 2, y: (pair[0].y + pair[1].y) / 2 };
      const dx = pair[1].x - pair[0].x;
      const dy = pair[1].y - pair[0].y;
      const scale = displayScale();
      gesture = {
        distance: Math.max(1, Math.hypot(dx, dy)),
        zoom: state.zoom,
        anchorX: (center.x - state.panX) / scale,
        anchorY: (center.y - state.panY) / scale
      };
      interaction = null;
      viewport.classList.add('is-dragging');
    }
    function updateGesture() {
      const pair = Array.from(pointers.values()).slice(0, 2);
      if (pair.length < 2 || !gesture) return;
      const center = { x: (pair[0].x + pair[1].x) / 2, y: (pair[0].y + pair[1].y) / 2 };
      const dx = pair[1].x - pair[0].x;
      const dy = pair[1].y - pair[0].y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      state.zoom = clamp(gesture.zoom * distance / gesture.distance, 0.25, 4);
      const scale = displayScale();
      state.panX = center.x - gesture.anchorX * scale;
      state.panY = center.y - gesture.anchorY * scale;
      render();
    }
    function pointerDown(event) {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, type: event.pointerType });
      try { viewport.setPointerCapture(event.pointerId); } catch {}
      if (pointers.size >= 2) {
        if (interaction && interaction.type === 'draw' && onDrawEnd) onDrawEnd(event);
        beginGesture();
        return;
      }
      if (getMode() === 'move') {
        interaction = {
          type: 'pan',
          id: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          panX: state.panX,
          panY: state.panY
        };
        viewport.classList.add('is-dragging');
      } else {
        const point = imagePoint(event);
        if (point.x < 0 || point.y < 0 || point.x > state.width || point.y > state.height) return;
        interaction = { type: 'draw', id: event.pointerId };
        if (onDrawStart && onDrawStart(event, point, displayScale()) === false) interaction = null;
      }
    }
    function pointerMove(event) {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, type: event.pointerType });
      if (pointers.size >= 2 && gesture) {
        event.preventDefault();
        updateGesture();
        return;
      }
      if (!interaction || interaction.id !== event.pointerId) return;
      event.preventDefault();
      if (interaction.type === 'pan') {
        state.panX = interaction.panX + event.clientX - interaction.startX;
        state.panY = interaction.panY + event.clientY - interaction.startY;
        render();
      } else if (interaction.type === 'draw' && onDrawMove) {
        onDrawMove(event, imagePoint(event), displayScale());
      }
    }
    function pointerFinish(event) {
      if (!pointers.has(event.pointerId)) return;
      const wasGesture = !!gesture;
      const finished = interaction;
      pointers.delete(event.pointerId);
      if (wasGesture) {
        if (pointers.size >= 2) beginGesture();
        else {
          gesture = null;
          interaction = null;
          if (pointers.size === 1 && getMode() === 'move') {
            const remaining = Array.from(pointers.entries())[0];
            interaction = {
              type: 'pan', id: remaining[0],
              startX: remaining[1].x, startY: remaining[1].y,
              panX: state.panX, panY: state.panY
            };
          }
        }
      } else if (finished && finished.id === event.pointerId) {
        interaction = null;
        if (finished.type === 'draw' && onDrawEnd) onDrawEnd(event);
      }
      if (!pointers.size) {
        gesture = null;
        interaction = null;
        viewport.classList.remove('is-dragging');
      }
    }

    viewport.addEventListener('pointerdown', pointerDown);
    viewport.addEventListener('pointermove', pointerMove);
    viewport.addEventListener('pointerup', pointerFinish);
    viewport.addEventListener('pointercancel', pointerFinish);
    viewport.addEventListener('wheel', event => {
      event.preventDefault();
      const point = pointInViewport(event);
      zoomTo(state.zoom * Math.exp(-event.deltaY * 0.0015), point);
    }, { passive: false });

    if (controls.slider) {
      controls.slider.min = '25';
      controls.slider.max = '400';
      controls.slider.step = '5';
      controls.slider.value = '100';
      controls.slider.addEventListener('input', () => zoomTo(Number(controls.slider.value) / 100));
    }
    if (controls.zoomIn) controls.zoomIn.addEventListener('click', () => zoomTo(state.zoom * 1.2));
    if (controls.zoomOut) controls.zoomOut.addEventListener('click', () => zoomTo(state.zoom / 1.2));
    if (controls.fit) controls.fit.addEventListener('click', fit);

    if (typeof ResizeObserver === 'function') {
      // A late first ResizeObserver notification must not reset a pinch or drag
      // that has already started. Recalculate the fit scale while preserving
      // the user's zoom factor and the image point at the viewport centre.
      resizeObserver = new ResizeObserver(() => resizeViewport());
      resizeObserver.observe(viewport);
    } else {
      window.addEventListener('resize', resizeViewport);
    }
    setImage(width, height);
    return {
      fit,
      setImage,
      zoomTo,
      getScale: displayScale,
      destroy() {
        if (resizeObserver) resizeObserver.disconnect();
        else window.removeEventListener('resize', resizeViewport);
        viewport.removeEventListener('pointerdown', pointerDown);
        viewport.removeEventListener('pointermove', pointerMove);
        viewport.removeEventListener('pointerup', pointerFinish);
        viewport.removeEventListener('pointercancel', pointerFinish);
      }
    };
  }

  function openEditor(source, onDone, onCancel, sourceMeta = {}) {
    loadImage(source).then(image => {
      const overlay = el('section', 'bug-editor-overlay');
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', 'Mark the problem on your screenshot');
      overlay.setAttribute('data-bug-capture-ignore', '');

      const shell = el('div', 'bug-editor-shell');
      const header = el('header', 'bug-editor-header');
      const heading = el('div', 'bug-editor-heading');
      heading.append(
        el('strong', '', 'Mark the problem'),
        el('span', '', 'Move around first, then choose a drawing tool to point things out.')
      );
      const close = el('button', 'bug-editor-close', 'Close');
      close.type = 'button';
      header.append(heading, close);

      const toolbar = el('div', 'bug-editor-toolbar');
      const tools = [
        ['move', 'Move'], ['pen', 'Pen'], ['highlight', 'Highlight'], ['arrow', 'Arrow'],
        ['rect', 'Rectangle'], ['circle', 'Circle'], ['cover', 'Cover']
      ];
      let currentTool = 'move';
      const toolButtons = new Map();
      const help = el('div', 'bug-editor-help', 'Move mode: drag with one finger or mouse. Pinch with two fingers to zoom and move.');
      tools.forEach(([key, label]) => {
        const button = el('button', 'bug-tool-button', label);
        button.type = 'button';
        button.dataset.tool = key;
        button.setAttribute('aria-pressed', String(key === currentTool));
        button.addEventListener('click', () => {
          currentTool = key;
          toolButtons.forEach((node, name) => node.setAttribute('aria-pressed', String(name === key)));
          help.textContent = key === 'move'
            ? 'Move mode: drag with one finger or mouse. Pinch with two fingers to zoom and move.'
            : 'Drawing mode: drag to mark the screenshot. You can still use two fingers to pan and zoom.';
          viewport.dataset.navigationMode = key;
        });
        toolButtons.set(key, button);
        toolbar.append(button);
      });

      const colourLabel = el('label', 'bug-editor-control', 'Colour');
      const colour = document.createElement('input');
      colour.type = 'color';
      colour.value = '#e53935';
      colour.setAttribute('aria-label', 'Drawing colour');
      colourLabel.append(colour);
      const widthLabel = el('label', 'bug-editor-control', 'Thickness');
      const width = document.createElement('input');
      width.type = 'range';
      width.min = '2';
      width.max = '14';
      width.value = '6';
      width.setAttribute('aria-label', 'Drawing thickness');
      widthLabel.append(width);
      const undo = el('button', 'bug-tool-button', 'Undo');
      const redo = el('button', 'bug-tool-button', 'Redo');
      const clear = el('button', 'bug-tool-button', 'Clear');
      [undo, redo, clear].forEach(button => { button.type = 'button'; toolbar.append(button); });
      toolbar.append(colourLabel, widthLabel);

      const zoomBar = el('div', 'bug-editor-zoombar');
      const zoomLabel = el('label', 'bug-editor-zoom', 'Zoom');
      const zoomOut = el('button', 'bug-zoom-button', '−');
      const zoom = document.createElement('input');
      zoom.type = 'range';
      zoom.setAttribute('aria-label', 'Screenshot zoom');
      const zoomReadout = el('output', 'bug-zoom-readout', '100%');
      const zoomIn = el('button', 'bug-zoom-button', '+');
      const fitButton = el('button', 'bug-zoom-button bug-zoom-fit', 'Fit');
      [zoomOut, zoomIn, fitButton].forEach(button => { button.type = 'button'; });
      zoomLabel.append(zoom);
      zoomBar.append(zoomLabel, zoomOut, zoomReadout, zoomIn, fitButton);

      const viewport = el('div', 'bug-editor-viewport');
      viewport.dataset.navigationMode = currentTool;
      const stage = el('div', 'bug-editor-stage');
      const baseImage = el('img', 'bug-editor-image');
      baseImage.alt = 'Screenshot being annotated';
      baseImage.src = source;
      baseImage.draggable = false;
      const canvas = document.createElement('canvas');
      canvas.className = 'bug-editor-drawing';
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.setAttribute('aria-label', 'Drawing surface');
      canvas.style.width = image.naturalWidth + 'px';
      canvas.style.height = image.naturalHeight + 'px';
      baseImage.style.width = image.naturalWidth + 'px';
      baseImage.style.height = image.naturalHeight + 'px';
      baseImage.style.maxWidth = 'none';
      stage.append(baseImage, canvas);
      viewport.append(stage);

      const footer = el('footer', 'bug-editor-footer');
      const note = el('p', 'bug-editor-note', 'Your original image is kept separately. Cover private information before sending.');
      note.setAttribute('aria-live', 'polite');
      const cancel = el('button', 'btn btn-ghost', 'Cancel');
      const save = el('button', 'btn btn-primary', 'Use screenshot');
      cancel.type = save.type = 'button';
      const actions = el('div', 'bug-editor-actions');
      actions.append(cancel, save);
      footer.append(note, actions);
      shell.append(header, toolbar, help, zoomBar, viewport, footer);
      overlay.append(shell);
      document.body.append(overlay);
      overlay.tabIndex = -1;
      overlay.focus();

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        overlay.remove();
        onCancel && onCancel();
        return;
      }
      let strokes = [];
      let redoStack = [];
      let activeStroke = null;
      const redraw = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        strokes.forEach(stroke => drawStroke(ctx, stroke));
        if (activeStroke) drawStroke(ctx, activeStroke);
        undo.disabled = strokes.length === 0;
        redo.disabled = redoStack.length === 0;
      };
      const finishStroke = () => {
        if (!activeStroke) return;
        const stroke = activeStroke;
        activeStroke = null;
        if (stroke.points.length === 1) {
          const point = stroke.points[0];
          stroke.points.push({ x: point.x + 0.1, y: point.y + 0.1 });
        }
        strokes.push(stroke);
        if (strokes.length > 60) strokes.shift();
        redoStack = [];
        redraw();
      };
      const navigator = createImageNavigator(
        viewport, stage, image.naturalWidth, image.naturalHeight,
        () => currentTool,
        (event, point, scale) => {
          activeStroke = {
            tool: currentTool,
            color: colour.value,
            width: Math.max(1, Number(width.value) / Math.max(0.05, scale)),
            points: [point]
          };
          redraw();
          return true;
        },
        (event, point) => {
          if (!activeStroke) return;
          const previous = activeStroke.points[activeStroke.points.length - 1];
          const distance = Math.hypot(point.x - previous.x, point.y - previous.y);
          if (distance > 0.7) activeStroke.points.push(point);
          redraw();
        },
        finishStroke,
        { slider: zoom, readout: zoomReadout, zoomIn, zoomOut, fit: fitButton }
      );

      let closed = false;
      const cleanup = () => {
        if (closed) return false;
        closed = true;
        navigator.destroy();
        overlay.remove();
        return true;
      };
      const cancelEditor = () => {
        if (cleanup() && onCancel) onCancel();
      };
      close.addEventListener('click', cancelEditor);
      cancel.addEventListener('click', cancelEditor);
      overlay.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          cancelEditor();
        }
      });
      undo.addEventListener('click', () => {
        if (!strokes.length) return;
        redoStack.push(strokes.pop());
        redraw();
      });
      redo.addEventListener('click', () => {
        if (!redoStack.length) return;
        strokes.push(redoStack.pop());
        redraw();
      });
      clear.addEventListener('click', () => {
        if (!strokes.length) return;
        redoStack = strokes.slice();
        strokes = [];
        redraw();
      });
      redraw();

      save.addEventListener('click', async () => {
        if (activeStroke) finishStroke();
        save.disabled = true;
        save.textContent = 'Preparing…';
        try {
          const result = document.createElement('canvas');
          result.width = image.naturalWidth;
          result.height = image.naturalHeight;
          const out = result.getContext('2d', { alpha: false });
          if (!out) throw new Error('Image editing is unavailable in this browser.');
          out.fillStyle = '#ffffff';
          out.fillRect(0, 0, result.width, result.height);
          out.drawImage(image, 0, 0);
          out.drawImage(canvas, 0, 0);

          // Privacy covers are baked into both copies; other marks stay on the annotated copy.
          const privacyCovers = strokes.filter(stroke => stroke.tool === 'cover');
          const originalCanvas = document.createElement('canvas');
          originalCanvas.width = image.naturalWidth;
          originalCanvas.height = image.naturalHeight;
          const originalContext = originalCanvas.getContext('2d', { alpha: false });
          if (!originalContext) throw new Error('Image editing is unavailable in this browser.');
          originalContext.fillStyle = '#ffffff';
          originalContext.fillRect(0, 0, originalCanvas.width, originalCanvas.height);
          originalContext.drawImage(image, 0, 0);
          privacyCovers.forEach(stroke => drawStroke(originalContext, stroke));
          const original = await jpegData(originalCanvas.toDataURL('image/png'));
          const annotated = await jpegData(result.toDataURL('image/png'));
          if (cleanup() && onDone) {
            onDone({
              originalData: original.data,
              annotatedData: annotated.data,
              width: annotated.width,
              height: annotated.height,
              mimeType: 'image/jpeg',
              redactedOriginal: privacyCovers.length > 0,
              screen: String(sourceMeta.screen || '').slice(0, 30),
              route: String(sourceMeta.route || '').slice(0, 120)
            });
          }
        } catch (error) {
          save.disabled = false;
          save.textContent = 'Use screenshot';
          note.textContent = error && error.message ? error.message : 'Could not prepare this image.';
        }
      });
    }).catch(error => {
      window.alert(error && error.message ? error.message : 'Could not open that image.');
      onCancel && onCancel();
    });
  }

  function finishSession() {
    if (!session) return;
    const current = session;
    session = null;
    if (current.root) current.root.remove();
    if (current.onCancel) current.onCancel();
  }

  function start(options = {}) {
    if (session) return;
    const root = el('div', 'bug-capture-layer');
    root.setAttribute('data-bug-capture-ignore', '');
    const bubble = el('button', 'bug-capture-bubble');
    const bubbleIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    bubbleIcon.setAttribute('viewBox', '0 0 24 24');
    bubbleIcon.setAttribute('width', '25');
    bubbleIcon.setAttribute('height', '25');
    bubbleIcon.setAttribute('aria-hidden', 'true');
    const bubbleBody = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    bubbleBody.setAttribute('d', 'M4 7.5h3l1.5-2h7l1.5 2h3A1.5 1.5 0 0 1 21.5 9v9A1.5 1.5 0 0 1 20 19.5H4A1.5 1.5 0 0 1 2.5 18V9A1.5 1.5 0 0 1 4 7.5Z');
    bubbleBody.setAttribute('fill', 'none');
    bubbleBody.setAttribute('stroke', 'currentColor');
    bubbleBody.setAttribute('stroke-width', '1.8');
    const bubbleLens = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    bubbleLens.setAttribute('cx', '12');
    bubbleLens.setAttribute('cy', '13.5');
    bubbleLens.setAttribute('r', '3.3');
    bubbleLens.setAttribute('fill', 'none');
    bubbleLens.setAttribute('stroke', 'currentColor');
    bubbleLens.setAttribute('stroke-width', '1.8');
    bubbleIcon.append(bubbleBody, bubbleLens);
    bubble.append(bubbleIcon);
    bubble.type = 'button';
    bubble.setAttribute('aria-label', 'Open bug screenshot capture controls');
    bubble.title = 'Bug screenshot capture';
    const panel = el('div', 'bug-capture-panel');
    panel.hidden = true;
    const panelTitle = el('strong', '', 'Bug capture');
    const panelCopy = el('p', '', 'Move around BECE Hub, then capture the screen where the problem appears.');
    const capture = el('button', 'btn btn-primary', 'Capture this screen');
    const exit = el('button', 'btn btn-ghost', 'Exit capture mode');
    capture.type = exit.type = 'button';
    panel.append(panelTitle, panelCopy, capture, exit);
    root.append(panel, bubble);
    document.body.append(root);
    session = { root, bubble, panel, onDone: options.onDone, onCancel: options.onCancel };

    const showPanel = () => { panel.hidden = !panel.hidden; };
    bubble.addEventListener('click', showPanel);
    let drag = null;
    bubble.addEventListener('pointerdown', event => {
      if (event.button !== undefined && event.button !== 0) return;
      const rect = bubble.getBoundingClientRect();
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top, moved: false };
      bubble.setPointerCapture(event.pointerId);
    });
    bubble.addEventListener('pointermove', event => {
      if (!drag || drag.id !== event.pointerId) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 7) drag.moved = true;
      if (!drag.moved) return;
      event.preventDefault();
      bubble.style.left = Math.max(4, Math.min(innerWidth - 58, drag.left + dx)) + 'px';
      bubble.style.top = Math.max(4, Math.min(innerHeight - 58, drag.top + dy)) + 'px';
      bubble.style.right = 'auto';
      bubble.style.bottom = 'auto';
    });
    const finishDrag = event => {
      if (!drag || drag.id !== event.pointerId) return;
      const moved = drag.moved;
      drag = null;
      if (moved) {
        bubble.dataset.moved = 'true';
        setTimeout(() => { delete bubble.dataset.moved; }, 80);
      }
    };
    bubble.addEventListener('pointerup', finishDrag);
    bubble.addEventListener('pointercancel', finishDrag);
    bubble.addEventListener('click', event => {
      if (bubble.dataset.moved === 'true') {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);

    exit.addEventListener('click', () => {
      const current = session;
      if (!current) return;
      session = null;
      root.remove();
      current.onCancel && current.onCancel();
    });
    capture.addEventListener('click', async () => {
      if (!session) return;
      capture.disabled = true;
      capture.textContent = 'Capturing…';
      panel.hidden = true;
      bubble.hidden = true;
      let captureStage = 'load-library';
      try {
        const html2canvas = await loadCaptureLibrary();
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        captureStage = 'render-page';
        const scale = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
        // html2canvas 1.4.x cannot parse every CSS Color 4 value (for example
        // computed color(srgb ...) values from color-mix()). Resolve the page's
        // actual body background with the browser canvas parser so the library
        // receives a compatible rgba() colour instead of the unsupported value.
        const bodyColour = getComputedStyle(document.body).backgroundColor
          || getComputedStyle(document.documentElement).backgroundColor
          || '#ffffff';
        const colourCanvas = document.createElement('canvas');
        colourCanvas.width = colourCanvas.height = 1;
        const colourContext = colourCanvas.getContext('2d', { willReadFrequently: true });
        let safeBackground = '#ffffff';
        if (colourContext) {
          colourContext.fillStyle = '#ffffff';
          colourContext.fillRect(0, 0, 1, 1);
          colourContext.fillStyle = bodyColour;
          colourContext.fillRect(0, 0, 1, 1);
          const pixel = colourContext.getImageData(0, 0, 1, 1).data;
          safeBackground = 'rgba(' + pixel[0] + ', ' + pixel[1] + ', ' + pixel[2] + ', ' + (pixel[3] / 255) + ')';
        }
        const screenshot = await html2canvas(document.body, {
          backgroundColor: safeBackground,
          foreignObjectRendering: true,
          scale,
          width: window.innerWidth,
          height: window.innerHeight,
          windowWidth: window.innerWidth,
          windowHeight: window.innerHeight,
          scrollX: 0,
          scrollY: -window.scrollY,
          useCORS: true,
          allowTaint: false,
          logging: false,
          imageTimeout: 10000,
          ignoreElements: element => element.hasAttribute('data-bug-capture-ignore')
            || !!element.closest('[data-bug-capture-ignore]')
        });
        captureStage = 'encode-image';
        const source = screenshot.toDataURL('image/jpeg', 0.82);
        const current = session;
        if (!current) return;
        root.remove();
        session = null;
        const sourceMeta = {
          screen: String(document.body && document.body.dataset && document.body.dataset.screen || ''),
          route: String(window.location.hash || '')
        };
        captureStage = 'open-editor';
        openEditor(source, payload => current.onDone && current.onDone(payload), () => current.onCancel && current.onCancel(), sourceMeta);
      } catch (error) {
        bubble.hidden = false;
        panel.hidden = false;
        capture.disabled = false;
        capture.textContent = 'Try capture again';
        const detail = String(error && error.message ? error.message : error || 'Unknown capture error')
          .replace(/[\\r\\n]+/g, ' ')
          .slice(0, 140);
        console.warn('[BECE bug capture] Failed during ' + captureStage + ': ' + detail);
        panelCopy.textContent = detail === 'SCREEN_CAPTURE_LIBRARY_UNAVAILABLE'
          ? 'The screenshot library could not load. Check your connection, then try again or upload an image.'
          : 'Capture failed during ' + captureStage + ': ' + detail +
            '. Try again or use Add screenshot to upload an image.';
      }
    });
  }

  function editFile(file, onDone, onCancel) {
    readFile(file).then(source => openEditor(source, onDone, onCancel)).catch(error => {
      window.alert(error && error.message ? error.message : 'Could not load the selected image.');
      onCancel && onCancel();
    });
  }

  function viewAttachment(attachment) {
    if (!attachment || !attachment.originalData || !attachment.annotatedData) return;
    Promise.all([loadImage(attachment.originalData), loadImage(attachment.annotatedData)]).then(images => {
      const original = images[0];
      const marked = images[1];
      const overlay = el('section', 'bug-image-viewer');
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', 'Bug report screenshots');
      overlay.setAttribute('data-bug-capture-ignore', '');
      const card = el('div', 'bug-image-viewer-card');
      const head = el('header', 'bug-image-viewer-head');
      const title = el('strong', '', 'Bug report screenshots');
      const close = el('button', 'btn btn-ghost', 'Close');
      close.type = 'button';
      head.append(title, close);

      const toolbar = el('div', 'bug-viewer-toolbar');
      const originalButton = el('button', 'bug-tool-button', attachment.redactedOriginal ? 'Original · covered' : 'Original');
      const markedButton = el('button', 'bug-tool-button', 'Marked-up');
      originalButton.type = markedButton.type = 'button';
      const hint = el('span', 'bug-viewer-hint', 'Drag to move · pinch or scroll to zoom');
      toolbar.append(originalButton, markedButton, hint);

      const zoomBar = el('div', 'bug-editor-zoombar bug-viewer-zoombar');
      const zoomLabel = el('label', 'bug-editor-zoom', 'Zoom');
      const zoomOut = el('button', 'bug-zoom-button', '−');
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.setAttribute('aria-label', 'Screenshot zoom');
      const readout = el('output', 'bug-zoom-readout', '100%');
      const zoomIn = el('button', 'bug-zoom-button', '+');
      const fitButton = el('button', 'bug-zoom-button bug-zoom-fit', 'Fit');
      [zoomOut, zoomIn, fitButton].forEach(button => { button.type = 'button'; });
      zoomLabel.append(slider);
      zoomBar.append(zoomLabel, zoomOut, readout, zoomIn, fitButton);

      const viewport = el('div', 'bug-image-viewer-viewport');
      const stage = el('div', 'bug-image-viewer-stage');
      const image = el('img', 'bug-image-viewer-active-image');
      image.alt = 'Marked-up bug screenshot';
      image.draggable = false;
      image.style.maxWidth = 'none';
      stage.append(image);
      viewport.append(stage);
      const footer = el('p', 'bug-viewer-footer', 'Use one finger or your mouse to move. Use two fingers or the mouse wheel to zoom in and out.');
      card.append(head, toolbar, zoomBar, viewport, footer);
      overlay.append(card);
      document.body.append(overlay);

      let active = 'marked';
      let navigator = null;
      function selectImage(which) {
        active = which;
        const selected = which === 'original' ? original : marked;
        image.src = which === 'original' ? attachment.originalData : attachment.annotatedData;
        image.alt = which === 'original' ? 'Original bug screenshot' : 'Marked-up bug screenshot';
        image.style.width = selected.naturalWidth + 'px';
        image.style.height = selected.naturalHeight + 'px';
        originalButton.setAttribute('aria-pressed', String(which === 'original'));
        markedButton.setAttribute('aria-pressed', String(which === 'marked'));
        title.textContent = which === 'original' ? 'Original screenshot' : 'Marked-up screenshot';
        if (navigator) navigator.setImage(selected.naturalWidth, selected.naturalHeight);
        else {
          navigator = createImageNavigator(
            viewport, stage, selected.naturalWidth, selected.naturalHeight,
            () => 'move', null, null, null,
            { slider, readout, zoomIn, zoomOut, fit: fitButton }
          );
        }
      }
      selectImage(active);
      originalButton.addEventListener('click', () => selectImage('original'));
      markedButton.addEventListener('click', () => selectImage('marked'));
      let closed = false;
      const closeViewer = () => {
        if (closed) return;
        closed = true;
        if (navigator) navigator.destroy();
        overlay.remove();
      };
      close.addEventListener('click', closeViewer);
      overlay.addEventListener('click', event => { if (event.target === overlay) closeViewer(); });
      overlay.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeViewer();
        }
      });
      overlay.tabIndex = -1;
      overlay.focus();
    }).catch(() => {
      window.alert('The screenshot could not be opened in this browser.');
    });
  }

  window.BeceBugCapture = Object.freeze({
    start,
    editFile,
    viewAttachment
  });
})();