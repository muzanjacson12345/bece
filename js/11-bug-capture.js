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

  const ICON_PATHS = Object.freeze({
    sparkles: 'M12 3l1.4 5.6L19 10l-5.6 1.4L12 17l-1.4-5.6L5 10l5.6-1.4L12 3ZM19 15l.7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15ZM5 2l.6 2.4L8 5l-2.4.6L5 8l-.6-2.4L2 5l2.4-.6L5 2Z',
    move: 'M5 9 2 12l3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M12 2v20M2 12h20',
    pen: 'm4 20 4.2-1 10.9-10.9a2.1 2.1 0 0 0-3-3L5.2 16l-1.2 4ZM14.8 6.2l3 3',
    highlighter: 'm4 15 8.8-8.8a2.1 2.1 0 0 1 3 3L7 18H4v-3ZM12 7l5 5M3 21h18',
    arrow: 'M6 18 18 6M8 6h10v10',
    line: 'M5 19 19 5',
    square: 'M4 4h16v16H4z',
    circle: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
    type: 'M4 7V4h16v3M12 4v16M8 20h8',
    eyeOff: 'm3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10.8 10.8 0 0 1 12 5c5.2 0 8.5 4.2 9.5 7-.4 1.1-1.2 2.4-2.4 3.6M6.2 6.2C3.9 7.7 2.8 9.9 2.5 12c.4 1.1 1.2 2.5 2.5 3.8A10.2 10.2 0 0 0 12 19c1 0 2-.2 2.9-.5',
    grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    shield: 'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z',
    eraser: 'm7 20-4-4a2 2 0 0 1 0-2.8l8.2-8.2a2 2 0 0 1 2.8 0l6 6a2 2 0 0 1 0 2.8L14 20H7ZM11 7l7 7M14 20h6',
    crop: 'M7 3v14a2 2 0 0 0 2 2h12M3 7h14a2 2 0 0 1 2 2v12',
    undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-2',
    redo: 'm15 14 5-5-5-5m5 5H10a6 6 0 0 0 0 12h2',
    trash: 'M4 7h16M9 7V4h6v3m-9 0 1 14h10l1-14M10 11v6m4-6v6',
    reset: 'M20 7v5h-5M4 17v-5h5M5 9a7.5 7.5 0 0 1 13-2l2 2M4 15l2 2a7.5 7.5 0 0 0 13-2',
    minus: 'M5 12h14',
    plus: 'M12 5v14M5 12h14',
    maximize: 'M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5',
    layers: 'm12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5',
    chevronDown: 'm6 9 6 6 6-6',
    chevronUp: 'm6 15 6-6 6 6',
    eye: 'M2.5 12s3.3-7 9.5-7 9.5 7 9.5 7-3.3 7-9.5 7-9.5-7-9.5-7Z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
    lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',
    close: 'M6 6l12 12M18 6 6 18',
    download: 'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4',
    check: 'm5 12 4 4L19 6',
    palette: 'M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1.5-3.3c-.8-1.1 0-2.7 1.3-2.7H18a3 3 0 0 0 3-3C21 7.5 17 3 12 3Z M7.5 10h.1M11 7h.1M16 8h.1',
    brush: 'm14 5 5 5M4 20c3 0 4-1 5-4L20 5a2.1 2.1 0 0 0-3-3L6 13c-3 1-4 4-2 7Z',
    spinner: 'M12 3a9 9 0 1 0 9 9',
    rotateLeft: 'M4 8V3m0 5h5M4.8 7.2A8 8 0 1 1 4 14',
    rotateRight: 'M20 8V3m0 5h-5m4.2-.8A8 8 0 1 0 20 14',
    resize: 'M4 4h16v16H4zM8 16l8-8M9 8h7v7',
    upload: 'M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4',
    camera: 'M4 7h3l1.5-2h7L17 7h3v12H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',
    monitor: 'M3 4h18v13H3zM8 21h8m-4-4v4',
    send: 'm22 2-7 20-4-9-9-4Z M22 2 11 13',
    bug: 'M8 8h8a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-4a4 4 0 0 1 4-4ZM9 8V6a3 3 0 0 1 6 0v2M3 11h4m10 0h4M3 17h4m10 0h4M8 3 6 1m10 2 2-2',
    search: 'm20 20-4.5-4.5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
    wrench: 'M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4L15 12l-3-3 2.7-2.7Z',
    external: 'M14 3h7v7m-1-6-9 9M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
    link: 'M10 13a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7M14 11a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.7-1.7',
    share: 'M12 16V3m-5 5 5-5 5 5M5 13v7h14v-7',
    copy: 'M8 8h12v13H8zM4 16V3h12',
    message: 'M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 21l2.1-5.4A8.5 8.5 0 1 1 21 11.5Z',
    refresh: 'M20 7v5h-5M4 17v-5h5M5 9a7.5 7.5 0 0 1 13-2l2 2M4 15l2 2a7.5 7.5 0 0 0 13-2',
  });

  const makeIcon = (name, size = 17) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('bug-studio-icon');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', ICON_PATHS[name] || ICON_PATHS.sparkles);
    svg.append(path);
    return svg;
  };

  const setButtonFace = (button, iconName, label) => {
    button.replaceChildren(makeIcon(iconName), el('span', 'bug-studio-button-label', label));
    button.dataset.icon = iconName;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.classList.add('has-icon');
    return button;
  };

  const animateIcon = button => {
    if (!button) return;
    button.classList.remove('is-animating');
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    void button.offsetWidth;
    button.classList.add('is-animating');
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

  function drawStroke(ctx, stroke, sourceImage) {
    if (!stroke || !stroke.points || !stroke.points.length || stroke.visible === false) return;
    const points = stroke.points;
    const first = points[0];
    const last = points[points.length - 1];
    const left = Math.min(first.x, last.x);
    const top = Math.min(first.y, last.y);
    const w = Math.max(1, Math.abs(last.x - first.x));
    const h = Math.max(1, Math.abs(last.y - first.y));
    ctx.save();
    ctx.globalAlpha = stroke.tool === 'highlight' ? 0.3 : 1;
    ctx.lineWidth = stroke.width * (stroke.tool === 'highlight' ? 3.4 : 1);
    ctx.strokeStyle = stroke.color || '#e53935';
    ctx.fillStyle = stroke.color || '#e53935';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (stroke.tool === 'pixelate' || stroke.tool === 'blur') {
      if (!sourceImage || w < 2 || h < 2) {
        ctx.restore();
        return;
      }
      ctx.beginPath();
      ctx.rect(left, top, w, h);
      ctx.clip();
      if (stroke.tool === 'blur') {
        ctx.filter = 'blur(' + Math.max(5, Number(stroke.width) * 1.5) + 'px)';
        ctx.drawImage(sourceImage, left, top, w, h, left, top, w, h);
        ctx.filter = 'none';
      } else {
        const block = Math.max(5, Math.min(32, Number(stroke.pixelSize) || 14));
        const small = document.createElement('canvas');
        small.width = Math.max(2, Math.ceil(w / block));
        small.height = Math.max(2, Math.ceil(h / block));
        const smallContext = small.getContext('2d');
        if (smallContext) {
          smallContext.imageSmoothingEnabled = true;
          smallContext.drawImage(sourceImage, left, top, w, h, 0, 0, small.width, small.height);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(small, 0, 0, small.width, small.height, left, top, w, h);
          ctx.imageSmoothingEnabled = true;
        }
      }
    } else if (stroke.tool === 'cover') {
      ctx.globalAlpha = 1;
      ctx.fillStyle = stroke.color || '#111111';
      ctx.fillRect(left, top, w, h);
    } else if (stroke.tool === 'rect') {
      ctx.strokeRect(left, top, w, h);
    } else if (stroke.tool === 'ellipse' || stroke.tool === 'circle') {
      ctx.beginPath();
      ctx.ellipse((first.x + last.x) / 2, (first.y + last.y) / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (stroke.tool === 'line') {
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      ctx.lineTo(last.x, last.y);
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
    } else if (stroke.tool === 'text') {
      const fontSize = Math.max(10, Number(stroke.fontSize) || 24);
      ctx.globalAlpha = 1;
      ctx.font = '700 ' + fontSize + 'px system-ui, sans-serif';
      ctx.textBaseline = 'top';
      const rows = String(stroke.text || '').split(/\r?\n/).slice(0, 8);
      rows.forEach((row, index) => ctx.fillText(row.slice(0, 120), first.x, first.y + index * fontSize * 1.25, Math.max(40, Number(stroke.maxWidth) || 900)));
    } else {
      if (stroke.tool === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha = 1;
      }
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

  function openEditor(source, onDone, onCancel, sourceMeta = {}, editorOptions = {}) {
    Promise.all([
      loadImage(source),
      editorOptions.privacyBaseData ? loadImage(editorOptions.privacyBaseData) : Promise.resolve(null)
    ]).then(([image, privacyBaseImage]) => {
      const overlay = el('section', 'bug-editor-overlay bug-studio-overlay');
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', 'BECE screenshot studio');
      overlay.setAttribute('data-bug-capture-ignore', '');

      const shell = el('div', 'bug-editor-shell bug-studio-shell');
      const header = el('header', 'bug-editor-header bug-studio-header');
      const brand = el('div', 'bug-studio-brand');
      const brandIcon = el('span', 'bug-studio-brand-icon');
      brandIcon.append(makeIcon('sparkles', 20));
      const heading = el('div', 'bug-editor-heading');
      heading.append(
        el('strong', '', 'Screenshot Studio'),
        el('span', '', 'Edit, mark, crop and protect your screenshot before attaching it.')
      );
      brand.append(brandIcon, heading);
      const headerActions = el('div', 'bug-studio-header-actions');
      let workingImage = image;
      let workingPrivacyImage = privacyBaseImage || image;
      let resizePercent = 100;
      let imageNavigator = null;
      let transformBusy = false;
      const resolution = el('span', 'bug-studio-resolution', workingImage.naturalWidth + ' × ' + workingImage.naturalHeight);
      const close = el('button', 'bug-editor-close');
      setButtonFace(close, 'close', 'Close');
      close.type = 'button';
      headerActions.append(resolution, close);
      header.append(brand, headerActions);

      const tools = [
        ['move', 'Move', 'Navigate the image', 'move'],
        ['pen', 'Pen', 'Freehand pen', 'pen'],
        ['highlight', 'Highlight', 'Transparent highlighter', 'highlighter'],
        ['arrow', 'Arrow', 'Point to a detail', 'arrow'],
        ['line', 'Line', 'Straight line', 'line'],
        ['rect', 'Rectangle', 'Rectangle outline', 'square'],
        ['ellipse', 'Ellipse', 'Ellipse outline', 'circle'],
        ['text', 'Text', 'Add a text label', 'type'],
        ['blur', 'Blur', 'Blur private details', 'eyeOff'],
        ['pixelate', 'Pixelate', 'Pixelate private details', 'grid'],
        ['cover', 'Cover', 'Opaque privacy cover', 'shield'],
        ['eraser', 'Eraser', 'Erase annotation marks', 'eraser'],
        ['crop', 'Crop', 'Choose an export crop', 'crop']
      ];
      let currentTool = 'move';
      let selectedLayerId = null;
      let nextLayerId = 1;
      const toolButtons = new Map();
      const toolbar = el('div', 'bug-editor-toolbar bug-studio-tools');
      const toolGroups = [
        ['Navigate', ['move']],
        ['Draw', ['pen', 'highlight', 'arrow', 'line', 'rect', 'ellipse', 'text']],
        ['Privacy', ['blur', 'pixelate', 'cover', 'eraser']],
        ['Frame', ['crop']]
      ];
      toolGroups.forEach(([groupName, keys]) => {
        const group = el('div', 'bug-studio-tool-group');
        group.append(el('span', 'bug-studio-tool-group-title', groupName));
        const buttons = el('div', 'bug-studio-tool-buttons');
        tools.filter(item => keys.includes(item[0])).forEach(([key, label, description, iconName]) => {
          const button = el('button', 'bug-tool-button bug-studio-tool-button');
          setButtonFace(button, iconName, label);
          button.type = 'button';
          button.dataset.tool = key;
          button.title = description;
          button.setAttribute('aria-label', label + ': ' + description);
          button.setAttribute('aria-pressed', String(key === currentTool));
          button.addEventListener('click', () => {
            animateIcon(button);
            currentTool = key;
            toolButtons.forEach((node, name) => node.setAttribute('aria-pressed', String(name === key)));
            viewport.dataset.navigationMode = key;
            help.textContent = description + (key === 'move'
              ? '. Drag with one finger or mouse; pinch with two fingers to zoom and move.'
              : '. Draw on the image. Two fingers still pan and zoom.');
            textInput.disabled = key !== 'text';
            fontSize.disabled = key !== 'text';
            if (key === 'cover') {
              colour.value = '#111827';
              help.textContent = 'Privacy cover: drag over names, emails, account details or private messages. Covers are permanently applied to both saved copies.';
            }
            if (key === 'blur' || key === 'pixelate') {
              help.textContent = description + '. These privacy effects are baked into both the private-safe copy and the marked-up copy.';
            }
            if (key === 'crop') help.textContent = 'Crop: drag a rectangle around the area to keep. The crop is applied when you use the screenshot.';
            options.hidden = key === 'move';
            textLabel.hidden = key !== 'text';
            fontLabel.hidden = key !== 'text';
            widthLabel.hidden = key === 'text';
          });
          toolButtons.set(key, button);
          buttons.append(button);
        });
        group.append(buttons);
        toolbar.append(group);
      });

      const options = el('div', 'bug-editor-options bug-studio-options');
      const colourLabel = el('label', 'bug-editor-control bug-studio-option', 'Colour');
      colourLabel.prepend(makeIcon('palette', 14));
      const colour = document.createElement('input');
      colour.type = 'color';
      colour.value = '#e53935';
      colour.setAttribute('aria-label', 'Annotation colour');
      colourLabel.append(colour);
      const widthLabel = el('label', 'bug-editor-control bug-studio-option', 'Brush size');
      widthLabel.prepend(makeIcon('brush', 14));
      const width = document.createElement('input');
      width.type = 'range';
      width.min = '2';
      width.max = '30';
      width.value = '7';
      width.setAttribute('aria-label', 'Brush size');
      widthLabel.append(width);
      const textLabel = el('label', 'bug-editor-control bug-studio-text-option', 'Text to insert');
      textLabel.prepend(makeIcon('type', 14));
      const textInput = document.createElement('input');
      textInput.type = 'text';
      textInput.maxLength = 120;
      textInput.placeholder = 'Type a label, then tap the image';
      textInput.setAttribute('aria-label', 'Text to insert');
      textInput.disabled = true;
      textLabel.append(textInput);
      const fontLabel = el('label', 'bug-editor-control bug-studio-font-option', 'Text size');
      fontLabel.prepend(makeIcon('type', 14));
      const fontSize = document.createElement('input');
      fontSize.type = 'range';
      fontSize.min = '14';
      fontSize.max = '64';
      fontSize.value = '28';
      fontSize.setAttribute('aria-label', 'Text size');
      fontSize.disabled = true;
      fontLabel.append(fontSize);
      options.append(colourLabel, widthLabel, textLabel, fontLabel);
      options.hidden = true;
      textLabel.hidden = true;
      fontLabel.hidden = true;

      const history = el('div', 'bug-studio-history');
      const undo = setButtonFace(el('button', 'bug-tool-button'), 'undo', 'Undo');
      const redo = setButtonFace(el('button', 'bug-tool-button'), 'redo', 'Redo');
      const clear = setButtonFace(el('button', 'bug-tool-button'), 'trash', 'Clear marks');
      const resetCrop = setButtonFace(el('button', 'bug-tool-button'), 'reset', 'Reset crop');
      [undo, redo, clear, resetCrop].forEach(button => { button.type = 'button'; });
      history.append(undo, redo, clear, resetCrop);

      const zoomBar = el('div', 'bug-editor-zoombar bug-studio-zoom');
      const transformControls = el('div', 'bug-studio-transform-controls');
      const rotateLeft = setButtonFace(el('button', 'bug-zoom-button bug-studio-transform-button'), 'rotateLeft', 'Rotate left');
      const rotateRight = setButtonFace(el('button', 'bug-zoom-button bug-studio-transform-button'), 'rotateRight', 'Rotate right');
      const resizeLabel = el('label', 'bug-studio-resize-label', 'Resize');
      resizeLabel.prepend(makeIcon('resize', 14));
      const resizeSlider = document.createElement('input');
      resizeSlider.type = 'range'; resizeSlider.min = '30'; resizeSlider.max = '100'; resizeSlider.step = '5'; resizeSlider.value = '100';
      resizeSlider.setAttribute('aria-label', 'Resize screenshot percentage');
      const resizeReadout = el('output', 'bug-studio-resize-readout', '100%');
      resizeLabel.append(resizeSlider, resizeReadout);
      [rotateLeft, rotateRight].forEach(button => { button.type = 'button'; button.setAttribute('aria-label', button.title); });
      transformControls.append(rotateLeft, rotateRight, resizeLabel);
      const zoomLabel = el('label', 'bug-editor-zoom', 'Zoom');
      const zoomOut = setButtonFace(el('button', 'bug-zoom-button'), 'minus', 'Zoom out');
      const zoom = document.createElement('input');
      zoom.type = 'range';
      zoom.setAttribute('aria-label', 'Screenshot zoom');
      const zoomReadout = el('output', 'bug-zoom-readout', '100%');
      const zoomIn = setButtonFace(el('button', 'bug-zoom-button'), 'plus', 'Zoom in');
      const fitButton = setButtonFace(el('button', 'bug-zoom-button bug-zoom-fit'), 'maximize', 'Fit');
      [zoomOut, zoomIn, fitButton].forEach(button => { button.type = 'button'; });
      zoomLabel.append(zoom);
      zoomBar.append(zoomLabel, zoomOut, zoomReadout, zoomIn, fitButton, transformControls);

      const workspace = el('div', 'bug-editor-workspace bug-studio-workspace');
      const viewport = el('div', 'bug-editor-viewport bug-studio-viewport');
      viewport.dataset.navigationMode = currentTool;
      const stage = el('div', 'bug-editor-stage bug-studio-stage');
      const baseImage = el('img', 'bug-editor-image');
      baseImage.alt = 'Screenshot being edited';
      baseImage.src = source;
      baseImage.draggable = false;
      const canvas = document.createElement('canvas');
      canvas.className = 'bug-editor-drawing';
      canvas.width = workingImage.naturalWidth;
      canvas.height = workingImage.naturalHeight;
      canvas.setAttribute('aria-label', 'Screenshot annotation surface');
      canvas.style.width = workingImage.naturalWidth + 'px';
      canvas.style.height = workingImage.naturalHeight + 'px';
      const cropCanvas = document.createElement('canvas');
      cropCanvas.className = 'bug-studio-crop-overlay';
      cropCanvas.width = workingImage.naturalWidth;
      cropCanvas.height = workingImage.naturalHeight;
      cropCanvas.style.width = workingImage.naturalWidth + 'px';
      cropCanvas.style.height = workingImage.naturalHeight + 'px';
      stage.append(baseImage, canvas, cropCanvas);
      viewport.append(stage);

      const layerPanel = el('aside', 'bug-editor-layers bug-studio-layers');
      const layerHead = el('div', 'bug-studio-layers-head');
      const layerToggle = el('button', 'bug-studio-layer-toggle');
      layerToggle.type = 'button';
      setButtonFace(layerToggle, 'layers', 'Layers');
      const layerCount = el('span', 'bug-studio-layer-count', '0');
      const layerChevron = makeIcon('chevronDown', 14);
      layerToggle.append(layerCount, layerChevron);
      const layersInitiallyOpen = !(window.matchMedia && window.matchMedia('(max-width: 760px)').matches);
      layerPanel.classList.toggle('is-open', layersInitiallyOpen);
      layerToggle.setAttribute('aria-expanded', String(layersInitiallyOpen));
      layerToggle.addEventListener('click', () => {
        const expanded = layerPanel.classList.toggle('is-open');
        layerToggle.setAttribute('aria-expanded', String(expanded));
        layerChevron.style.transform = expanded ? 'rotate(180deg)' : '';
        animateIcon(layerToggle);
      });
      layerHead.append(layerToggle);
      const layerHint = el('p', 'bug-studio-layer-hint', 'Each mark is separate. Privacy masks stay locked and on top.');
      const layerList = el('div', 'bug-studio-layer-list');
      layerPanel.append(layerHead, layerHint, layerList);
      workspace.append(viewport, layerPanel);

      const help = el('div', 'bug-editor-help bug-studio-help', 'Move mode: drag with one finger or mouse. Pinch with two fingers to zoom and move.');
      const footer = el('footer', 'bug-editor-footer bug-studio-footer');
      const note = el('p', 'bug-editor-note bug-studio-note',
        'Your private-safe copy and marked-up copy stay separate. Blur, pixelate and cover are baked into both copies.');
      note.setAttribute('aria-live', 'polite');
      const cancel = setButtonFace(el('button', 'btn btn-ghost'), 'close', 'Cancel');
      const download = setButtonFace(el('button', 'btn btn-ghost bug-studio-download'), 'download', 'Download PNG');
      const save = setButtonFace(el('button', 'btn btn-primary'), 'check', 'Use screenshot');
      cancel.type = download.type = save.type = 'button';
      const actions = el('div', 'bug-editor-actions bug-studio-actions');
      actions.append(cancel, download, save);
      footer.append(note, actions);

      const topRow = el('div', 'bug-studio-top-row');
      topRow.append(toolbar, history);
      shell.append(header, topRow, options, zoomBar, workspace, help, footer);
      overlay.append(shell);
      document.body.append(overlay);
      overlay.tabIndex = -1;
      overlay.focus();

      const ctx = canvas.getContext('2d');
      const cropCtx = cropCanvas.getContext('2d');
      if (!ctx || !cropCtx) {
        overlay.remove();
        onCancel && onCancel();
        return;
      }
      let strokes = [];
      let redoStack = [];
      let activeStroke = null;
      const isPrivacyLayer = stroke => ['cover', 'blur', 'pixelate'].includes(stroke.tool);
      const latestCrop = () => {
        for (let i = strokes.length - 1; i >= 0; i--) {
          if (strokes[i].tool === 'crop' && strokes[i].visible !== false) return strokes[i];
        }
        return null;
      };
      const strokeLabel = stroke => ({
        pen: 'Pen', highlight: 'Highlighter', arrow: 'Arrow', line: 'Line',
        rect: 'Rectangle', ellipse: 'Ellipse', text: 'Text',
        cover: 'Privacy cover', blur: 'Blur mask', pixelate: 'Pixelation',
        eraser: 'Eraser', crop: 'Crop frame'
      })[stroke.tool] || 'Annotation';

      let lastLayerSignature = '';
      const refreshLayers = () => {
        const signature = String(selectedLayerId || '') + '|' + strokes
          .map(stroke => [stroke.id, stroke.tool, stroke.visible === false ? 0 : 1].join(':'))
          .join('|');
        if (signature === lastLayerSignature) return;
        lastLayerSignature = signature;
        layerList.replaceChildren();
        layerCount.textContent = String(strokes.length);
        if (!strokes.length) {
          layerList.append(el('p', 'bug-studio-empty-layers', 'Your edits will appear here.'));
          return;
        }
        for (let index = strokes.length - 1; index >= 0; index--) {
          const stroke = strokes[index];
          const row = el('div', 'bug-studio-layer-row' + (selectedLayerId === stroke.id ? ' is-selected' : ''));
          const name = el('button', 'bug-studio-layer-name', strokeLabel(stroke));
          name.type = 'button';
          name.title = 'Select layer';
          name.setAttribute('aria-pressed', String(selectedLayerId === stroke.id));
          name.onclick = () => { selectedLayerId = stroke.id; refreshLayers(); };
          const privacy = isPrivacyLayer(stroke);
          const visibility = setButtonFace(el('button', 'bug-studio-layer-action'), privacy ? 'lock' : (stroke.visible === false ? 'eyeOff' : 'eye'), privacy ? 'Privacy layer locked' : (stroke.visible === false ? 'Show layer' : 'Hide layer'));
          visibility.classList.add('is-icon-only');
          visibility.type = 'button';
          visibility.disabled = privacy;
          visibility.onclick = () => {
            animateIcon(visibility);
            stroke.visible = stroke.visible === false;
            redraw();
          };
          const up = setButtonFace(el('button', 'bug-studio-layer-action'), 'chevronUp', 'Move layer up');
          up.classList.add('is-icon-only');
          up.type = 'button';
          up.disabled = index === strokes.length - 1;
          up.onclick = () => {
            animateIcon(up);
            const item = strokes.splice(index, 1)[0];
            strokes.splice(index + 1, 0, item);
            redraw();
          };
          const down = setButtonFace(el('button', 'bug-studio-layer-action'), 'chevronDown', 'Move layer down');
          down.classList.add('is-icon-only');
          down.type = 'button';
          down.disabled = index === 0;
          down.onclick = () => {
            animateIcon(down);
            const item = strokes.splice(index, 1)[0];
            strokes.splice(index - 1, 0, item);
            redraw();
          };
          const remove = setButtonFace(el('button', 'bug-studio-layer-action bug-studio-layer-remove'), 'trash', privacy ? 'Remove this privacy effect' : 'Delete layer');
          remove.classList.add('is-icon-only');
          remove.type = 'button';
          remove.onclick = () => {
            animateIcon(remove);
            const position = strokes.findIndex(item => item.id === stroke.id);
            if (position >= 0) strokes.splice(position, 1);
            redoStack = [];
            if (selectedLayerId === stroke.id) selectedLayerId = null;
            redraw();
          };
          row.append(name, visibility, up, down, remove);
          layerList.append(row);
        }
      };

      const redrawCrop = () => {
        cropCtx.clearRect(0, 0, cropCanvas.width, cropCanvas.height);
        const selectedCrop = latestCrop() || (activeStroke && activeStroke.tool === 'crop' ? activeStroke : null);
        if (!selectedCrop || !selectedCrop.points || selectedCrop.points.length < 1) return;
        const a = selectedCrop.points[0];
        const b = selectedCrop.points[selectedCrop.points.length - 1] || a;
        const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
        const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
        if (w < 2 || h < 2) return;
        cropCtx.save();
        cropCtx.fillStyle = 'rgba(5, 10, 20, .34)';
        cropCtx.fillRect(0, 0, cropCanvas.width, cropCanvas.height);
        cropCtx.clearRect(x, y, w, h);
        cropCtx.strokeStyle = '#ffffff';
        cropCtx.lineWidth = Math.max(2, workingImage.naturalWidth / 700);
        cropCtx.setLineDash([12, 8]);
        cropCtx.strokeRect(x, y, w, h);
        cropCtx.restore();
      };

      const redraw = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Eraser acts on annotation marks only. Locked privacy masks are drawn
        // after ordinary marks so an eraser stroke can never uncover them.
        strokes.filter(stroke => stroke.tool !== 'crop' && !isPrivacyLayer(stroke) && stroke.visible !== false)
          .forEach(stroke => drawStroke(ctx, stroke, workingImage));
        if (activeStroke && activeStroke.tool !== 'crop' && !isPrivacyLayer(activeStroke)) {
          drawStroke(ctx, activeStroke, workingImage);
        }
        strokes.filter(isPrivacyLayer)
          .forEach(stroke => drawStroke(ctx, { ...stroke, visible: true }, workingImage));
        if (activeStroke && isPrivacyLayer(activeStroke)) {
          drawStroke(ctx, activeStroke, workingImage);
        }

        redrawCrop();
        undo.disabled = strokes.length === 0;
        redo.disabled = redoStack.length === 0;
        clear.disabled = strokes.length === 0;
        resetCrop.disabled = !latestCrop();
        refreshLayers();
      };

      const finishStroke = () => {
        if (!activeStroke) return;
        const stroke = activeStroke;
        activeStroke = null;
        if (stroke.tool === 'crop') {
          const first = stroke.points[0];
          const last = stroke.points[stroke.points.length - 1] || first;
          if (Math.abs(last.x - first.x) < 12 || Math.abs(last.y - first.y) < 12) {
            note.textContent = 'That crop is too small. Drag a larger rectangle or reset the crop.';
            redraw();
            return;
          }
          // Keep one active crop at a time so export dimensions are predictable.
          strokes = strokes.filter(item => item.tool !== 'crop');
        } else if (stroke.points.length === 1 && stroke.tool !== 'text') {
          const point = stroke.points[0];
          stroke.points.push({ x: point.x + 0.1, y: point.y + 0.1 });
        }
        stroke.id = nextLayerId++;
        stroke.visible = true;
        stroke.name = strokeLabel(stroke);
        strokes.push(stroke);
        selectedLayerId = stroke.id;
        if (strokes.length > 80) strokes.shift();
        redoStack = [];
        redraw();
      };

      imageNavigator = createImageNavigator(
        viewport, stage, workingImage.naturalWidth, workingImage.naturalHeight,
        () => currentTool,
        (event, point, scale) => {
          if (currentTool === 'text') {
            const value = textInput.value.trim();
            if (!value) {
              note.textContent = 'Type your label in the Text to insert field first.';
              textInput.focus();
              return false;
            }
            const textStroke = {
              id: nextLayerId++,
              tool: 'text',
              text: value.slice(0, 120),
              fontSize: Math.max(12, Number(fontSize.value) / Math.max(0.05, scale)),
              color: colour.value,
              width: 1,
              points: [point],
              visible: true
            };
            strokes.push(textStroke);
            selectedLayerId = textStroke.id;
            redoStack = [];
            redraw();
            return false;
          }
          activeStroke = {
            tool: currentTool,
            color: currentTool === 'cover' ? '#111827' : colour.value,
            width: Math.max(1, Number(width.value) / Math.max(0.05, scale)),
            pixelSize: Math.max(5, Number(width.value) * 2),
            points: [point]
          };
          redraw();
          return true;
        },
        (event, point) => {
          if (!activeStroke) return;
          if (['line', 'arrow', 'rect', 'ellipse', 'crop'].includes(activeStroke.tool)) {
            activeStroke.points[activeStroke.points.length - 1] = point;
          } else {
            const previous = activeStroke.points[activeStroke.points.length - 1];
            if (Math.hypot(point.x - previous.x, point.y - previous.y) > 0.65) activeStroke.points.push(point);
          }
          redraw();
        },
        finishStroke,
        { slider: zoom, readout: zoomReadout, zoomIn, zoomOut, fit: fitButton }
      );

      const transformImage = async (sourceImage, rotation, factor) => {
        const sourceWidth = sourceImage.naturalWidth, sourceHeight = sourceImage.naturalHeight;
        const normalized = ((rotation % 360) + 360) % 360;
        const quarterTurn = normalized === 90 || normalized === 270;
        const width = Math.max(1, Math.round((quarterTurn ? sourceHeight : sourceWidth) * factor));
        const height = Math.max(1, Math.round((quarterTurn ? sourceWidth : sourceHeight) * factor));
        const output = document.createElement('canvas');
        output.width = width; output.height = height;
        const context = output.getContext('2d', { alpha: false });
        if (!context) throw new Error('Image transformation is unavailable in this browser.');
        context.fillStyle = '#ffffff'; context.fillRect(0, 0, width, height);
        context.translate(width / 2, height / 2);
        context.rotate(normalized * Math.PI / 180);
        context.scale(factor, factor);
        context.drawImage(sourceImage, -sourceWidth / 2, -sourceHeight / 2);
        return loadImage(output.toDataURL('image/png'));
      };
      const transformedPoint = (point, oldWidth, oldHeight, rotation, factor) => {
        const normalized = ((rotation % 360) + 360) % 360;
        let x = point.x, y = point.y;
        if (normalized === 90) { x = oldHeight - point.y; y = point.x; }
        else if (normalized === 180) { x = oldWidth - point.x; y = oldHeight - point.y; }
        else if (normalized === 270) { x = point.y; y = oldWidth - point.x; }
        return { ...point, x: x * factor, y: y * factor };
      };
      const applyImageTransform = async (rotation = 0, requestedPercent = resizePercent) => {
        if (transformBusy) return;
        if (activeStroke) finishStroke();
        const nextPercent = Math.max(30, Math.min(100, Number(requestedPercent) || resizePercent));
        const factor = nextPercent / resizePercent;
        const normalized = ((rotation % 360) + 360) % 360;
        if (!normalized && Math.abs(factor - 1) < 0.001) return;
        transformBusy = true;
        rotateLeft.disabled = rotateRight.disabled = resizeSlider.disabled = true;
        const previousPercent = resizePercent;
        const previousWidth = workingImage.naturalWidth, previousHeight = workingImage.naturalHeight;
        note.textContent = 'Updating image… your marks and privacy masks are being kept in place.';
        try {
          const nextImage = await transformImage(workingImage, normalized, factor);
          const nextPrivacy = workingPrivacyImage === workingImage
            ? nextImage
            : await transformImage(workingPrivacyImage, normalized, factor);
          const mapStroke = stroke => ({
            ...stroke,
            points: (stroke.points || []).map(point => transformedPoint(point, previousWidth, previousHeight, normalized, factor)),
            ...(Number.isFinite(Number(stroke.width)) ? { width: Number(stroke.width) * factor } : {}),
            ...(Number.isFinite(Number(stroke.fontSize)) ? { fontSize: Number(stroke.fontSize) * factor } : {}),
            ...(Number.isFinite(Number(stroke.pixelSize)) ? { pixelSize: Number(stroke.pixelSize) * factor } : {})
          });
          strokes = strokes.map(mapStroke);
          redoStack = redoStack.map(mapStroke);
          workingImage = nextImage;
          workingPrivacyImage = nextPrivacy;
          resizePercent = nextPercent;
          baseImage.src = workingImage.src;
          resolution.textContent = workingImage.naturalWidth + ' × ' + workingImage.naturalHeight;
          canvas.width = workingImage.naturalWidth; canvas.height = workingImage.naturalHeight;
          canvas.style.width = workingImage.naturalWidth + 'px'; canvas.style.height = workingImage.naturalHeight + 'px';
          cropCanvas.width = workingImage.naturalWidth; cropCanvas.height = workingImage.naturalHeight;
          cropCanvas.style.width = workingImage.naturalWidth + 'px'; cropCanvas.style.height = workingImage.naturalHeight + 'px';
          resizeSlider.value = String(resizePercent);
          resizeReadout.textContent = resizePercent + '%';
          imageNavigator.setImage(workingImage.naturalWidth, workingImage.naturalHeight);
          redraw();
          note.textContent = normalized === 90
            ? 'Rotated right 90°. Your marks and privacy masks moved with the image.'
            : normalized === 270
              ? 'Rotated left 90°. Your marks and privacy masks moved with the image.'
              : 'Image resized to ' + resizePercent + '%. Your marks and privacy masks were kept.';
        } catch (error) {
          resizePercent = previousPercent;
          resizeSlider.value = String(previousPercent);
          resizeReadout.textContent = previousPercent + '%';
          note.textContent = error && error.message ? error.message : 'Could not transform this image. Your current edit is unchanged.';
        } finally {
          transformBusy = false;
          rotateLeft.disabled = rotateRight.disabled = resizeSlider.disabled = false;
        }
      };
      rotateLeft.addEventListener('click', () => { animateIcon(rotateLeft); applyImageTransform(270); });
      rotateRight.addEventListener('click', () => { animateIcon(rotateRight); applyImageTransform(90); });
      resizeSlider.addEventListener('input', () => { resizeReadout.textContent = resizeSlider.value + '%'; });
      resizeSlider.addEventListener('change', () => applyImageTransform(0, Number(resizeSlider.value)));

      const undoAction = () => {
        if (activeStroke) activeStroke = null;
        if (!strokes.length) return;
        redoStack.push(strokes.pop());
        selectedLayerId = strokes.length ? strokes[strokes.length - 1].id : null;
        redraw();
      };
      const redoAction = () => {
        if (!redoStack.length) return;
        const item = redoStack.pop();
        strokes.push(item);
        selectedLayerId = item.id;
        redraw();
      };
      const clearAction = () => {
        if (!strokes.length) return;
        redoStack = strokes.slice();
        strokes = [];
        selectedLayerId = null;
        redraw();
      };
      [zoomOut, zoomIn, fitButton, download].forEach(button => {
        button.addEventListener('click', () => animateIcon(button));
      });
      undo.addEventListener('click', () => { animateIcon(undo); undoAction(); });
      redo.addEventListener('click', () => { animateIcon(redo); redoAction(); });
      clear.addEventListener('click', () => { animateIcon(clear); clearAction(); });
      resetCrop.addEventListener('click', () => {
        animateIcon(resetCrop);
        strokes = strokes.filter(stroke => stroke.tool !== 'crop');
        redoStack = [];
        redraw();
        note.textContent = 'Crop removed. The full screenshot will be saved.';
      });

      let closed = false;
      const cleanup = () => {
        if (closed) return false;
        closed = true;
        imageNavigator && imageNavigator.destroy();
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
        } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
          event.preventDefault();
          if (event.shiftKey) redoAction(); else undoAction();
        } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
          event.preventDefault();
          redoAction();
        } else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedLayerId && document.activeElement !== textInput) {
          event.preventDefault();
          const index = strokes.findIndex(stroke => stroke.id === selectedLayerId);
          if (index >= 0) strokes.splice(index, 1);
          selectedLayerId = null;
          redraw();
        }
      });

      const composeCanvas = (includePrivacyOnly) => {
        const result = document.createElement('canvas');
        result.width = workingImage.naturalWidth;
        result.height = workingImage.naturalHeight;
        const out = result.getContext('2d', { alpha: false });
        if (!out) throw new Error('Image editing is unavailable in this browser.');
        out.fillStyle = '#ffffff';
        out.fillRect(0, 0, result.width, result.height);
        out.drawImage(workingImage, 0, 0);

        // Render annotations to a transparent layer first. destination-out on
        // the eraser must clear marks, never pixels from the screenshot itself.
        const markLayer = document.createElement('canvas');
        markLayer.width = result.width;
        markLayer.height = result.height;
        const markContext = markLayer.getContext('2d');
        if (!markContext) throw new Error('Image editing is unavailable in this browser.');
        const annotationLayers = includePrivacyOnly
          ? []
          : strokes.filter(stroke => stroke.tool !== 'crop' && !isPrivacyLayer(stroke) && stroke.visible !== false);
        annotationLayers.forEach(stroke => drawStroke(markContext, stroke, workingImage));

        // Privacy layers are locked on and always rendered last, above marks
        // and eraser strokes, in both the visible editor and exported image.
        strokes.filter(isPrivacyLayer)
          .forEach(stroke => drawStroke(markContext, { ...stroke, visible: true }, workingImage));
        out.drawImage(markLayer, 0, 0);
        return result;
      };

      const cropCanvasIfNeeded = canvasToCrop => {
        const crop = latestCrop();
        if (!crop) return canvasToCrop;
        const first = crop.points[0], last = crop.points[crop.points.length - 1];
        const x = Math.max(0, Math.floor(Math.min(first.x, last.x)));
        const y = Math.max(0, Math.floor(Math.min(first.y, last.y)));
        const right = Math.min(canvasToCrop.width, Math.ceil(Math.max(first.x, last.x)));
        const bottom = Math.min(canvasToCrop.height, Math.ceil(Math.max(first.y, last.y)));
        const w = Math.max(1, right - x), h = Math.max(1, bottom - y);
        const cropped = document.createElement('canvas');
        cropped.width = w;
        cropped.height = h;
        const context = cropped.getContext('2d', { alpha: false });
        if (!context) throw new Error('Image cropping is unavailable in this browser.');
        context.drawImage(canvasToCrop, x, y, w, h, 0, 0, w, h);
        return cropped;
      };

      const downloadPng = () => {
        try {
          const output = cropCanvasIfNeeded(composeCanvas(false));
          const link = document.createElement('a');
          link.download = 'bece-screenshot-marked-up.png';
          link.href = output.toDataURL('image/png');
          document.body.append(link);
          link.click();
          link.remove();
          note.textContent = 'PNG exported. Your private original and privacy-safe copy have not been changed.';
        } catch (error) {
          note.textContent = error && error.message ? error.message : 'Could not export this image.';
        }
      };
      download.addEventListener('click', downloadPng);

      overlay.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          cancelEditor();
        }
      });
      textInput.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          note.textContent = 'Select Text, then tap where you want the label to appear.';
        }
      });
      redraw();

      save.addEventListener('click', async () => {
        if (activeStroke) finishStroke();
        save.disabled = true;
        setButtonFace(save, 'spinner', 'Preparing…');
        try {
          const privacyStrokes = strokes.filter(stroke => isPrivacyLayer(stroke));
          const privacyBase = workingPrivacyImage || workingImage;
          const originalFull = document.createElement('canvas');
          originalFull.width = workingImage.naturalWidth;
          originalFull.height = workingImage.naturalHeight;
          const originalContext = originalFull.getContext('2d', { alpha: false });
          if (!originalContext) throw new Error('Image editing is unavailable in this browser.');
          originalContext.fillStyle = '#ffffff';
          originalContext.fillRect(0, 0, originalFull.width, originalFull.height);
          originalContext.drawImage(privacyBase, 0, 0, originalFull.width, originalFull.height);
          privacyStrokes.forEach(stroke => drawStroke(originalContext, { ...stroke, visible: true }, privacyBase));
          const originalOutput = cropCanvasIfNeeded(originalFull);
          const annotatedOutput = cropCanvasIfNeeded(composeCanvas(false));
          const original = await jpegData(originalOutput.toDataURL('image/png'));
          const annotated = await jpegData(annotatedOutput.toDataURL('image/png'));
          const redacted = !!editorOptions.priorRedacted || privacyStrokes.length > 0;
          if (cleanup() && onDone) {
            onDone({
              originalData: original.data,
              annotatedData: annotated.data,
              width: annotated.width,
              height: annotated.height,
              mimeType: 'image/jpeg',
              redactedOriginal: redacted,
              screen: String(sourceMeta.screen || '').slice(0, 30),
              route: String(sourceMeta.route || '').slice(0, 120)
            });
          }
        } catch (error) {
          save.disabled = false;
          setButtonFace(save, 'check', 'Use screenshot');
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
      const close = setButtonFace(el('button', 'btn btn-ghost'), 'close', 'Close');
      close.type = 'button';
      head.append(title, close);

      const toolbar = el('div', 'bug-viewer-toolbar');
      const originalButton = setButtonFace(el('button', 'bug-tool-button'), 'eye', attachment.redactedOriginal ? 'Original covered' : 'Original');
      const markedButton = setButtonFace(el('button', 'bug-tool-button'), 'pen', 'Marked-up');
      originalButton.type = markedButton.type = 'button';
      const hint = el('span', 'bug-viewer-hint', 'Drag to move · pinch or scroll to zoom');
      toolbar.append(originalButton, markedButton, hint);

      const zoomBar = el('div', 'bug-editor-zoombar bug-viewer-zoombar');
      const zoomLabel = el('label', 'bug-editor-zoom', 'Zoom');
      const zoomOut = setButtonFace(el('button', 'bug-zoom-button'), 'minus', 'Zoom out');
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.setAttribute('aria-label', 'Screenshot zoom');
      const readout = el('output', 'bug-zoom-readout', '100%');
      const zoomIn = setButtonFace(el('button', 'bug-zoom-button'), 'plus', 'Zoom in');
      const fitButton = setButtonFace(el('button', 'bug-zoom-button bug-zoom-fit'), 'maximize', 'Fit');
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
    viewAttachment,
    icon: makeIcon,
    setButtonFace
  });
})();