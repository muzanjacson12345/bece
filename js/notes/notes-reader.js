'use strict';

(function attachNotesReader(root, factory) {
  const dependencies = typeof module === 'object' && module.exports
    ? {
      validation: require('./notes-content-validation.js'),
      renderer: require('./notes-content-renderer.js'),
      activities: require('./notes-math-activities.js')
    }
    : {
      validation: root && root.BECE && root.BECE.NotesContentValidation,
      renderer: root && root.BECE && root.BECE.NotesContentRenderer,
      activities: root && root.BECE && root.BECE.NotesMathActivities
    };
  const api = factory(dependencies);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.BECE = root.BECE || {};
    root.BECE.NotesReader = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function createNotesReaderApi(dependencies) {
  const FONT_SIZES = Object.freeze(['small', 'normal', 'large', 'extra-large']);

  function element(documentRef, tagName, className, text) {
    const node = documentRef.createElement(tagName);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function safeId(value) {
    return typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
  }

  function clickButton(documentRef, label, actionName, callback, className = 'notes-reader-button') {
    const button = element(documentRef, 'button', className, label);
    button.type = 'button';
    if (actionName) button.setAttribute('data-reader-action', actionName);
    button.addEventListener('click', callback || (() => {}));
    return button;
  }

  function annotationFor(state, sectionId) {
    if (!Array.isArray(state.annotations)) return null;
    return state.annotations.find(item =>
      item && item.sectionId === sectionId && typeof item.text === 'string'
    ) || null;
  }

  function renderUnavailable(root, documentRef) {
    const notice = element(documentRef, 'section', 'notes-reader-unavailable',
      'This lesson content is unavailable right now. Return to Notes and try again.');
    notice.setAttribute('role', 'status');
    root.replaceChildren(notice);
  }

  function renderReader(root, lesson, state = {}, actions = {}) {
    if (!root || typeof root.replaceChildren !== 'function') return;
    const documentRef = root.ownerDocument ||
      (typeof document !== 'undefined' ? document : null);
    if (!documentRef || typeof documentRef.createElement !== 'function') return;

    const validation = dependencies.validation &&
      typeof dependencies.validation.validateLesson === 'function'
      ? dependencies.validation.validateLesson(lesson)
      : { valid: false, errors: [] };
    if (!validation.valid || !lesson || !Array.isArray(lesson.parts)) {
      renderUnavailable(root, documentRef);
      return;
    }

    const sections = [];
    lesson.parts.forEach(part => {
      if (!part || !Array.isArray(part.sections)) return;
      part.sections.forEach(section => {
        if (section && safeId(section.id) && Array.isArray(section.blocks)) {
          sections.push({ partTitle: part.title, ...section });
        }
      });
    });
    if (!sections.length) {
      renderUnavailable(root, documentRef);
      return;
    }

    const savedState = state && typeof state === 'object' ? state : {};
    const fontSize = FONT_SIZES.includes(savedState.fontSize) ? savedState.fontSize : 'normal';
    let bookmarked = savedState.bookmarked === true;
    let currentIndex = Math.max(0, sections.findIndex(section =>
      section.id === savedState.lastReadSectionId
    ));
    const sectionIndex = new Map(sections.map((section, index) => [section.id, index]));

    const page = element(documentRef, 'article', 'notes-reader-page');
    page.setAttribute('data-font-size', fontSize);
    page.setAttribute('data-lesson-id', lesson.id);

    const topbar = element(documentRef, 'div', 'notes-reader-topbar');
    const back = clickButton(documentRef, '← Previous tab', 'back', () => {
      if (typeof actions.onBack === 'function') actions.onBack();
    }, 'notes-reader-back');
    back.setAttribute('aria-label', 'Back to curriculum');
    topbar.appendChild(back);

    const controls = element(documentRef, 'div', 'notes-reader-controls');
    const fontGroup = element(documentRef, 'div', 'notes-reader-font-controls');
    const fontButtons = [];
    fontGroup.setAttribute('role', 'group');
    fontGroup.setAttribute('aria-label', 'Reading text size');
    FONT_SIZES.forEach(size => {
      const labels = { small: 'A−', normal: 'A', large: 'A+', 'extra-large': 'A++' };
      const control = clickButton(documentRef, labels[size], 'font-size', () => {
        page.setAttribute('data-font-size', size);
        fontButtons.forEach(button => button.setAttribute('aria-pressed', String(button.getAttribute('data-font-size') === size)));
        if (typeof actions.onFontSizeChange === 'function') actions.onFontSizeChange(size);
      }, 'notes-reader-font-button');
      control.setAttribute('data-font-size', size);
      control.setAttribute('aria-label', 'Set text size: ' + size.replace('-', ' '));
      control.setAttribute('aria-pressed', String(size === fontSize));
      fontButtons.push(control);
      fontGroup.appendChild(control);
    });
    const bookmark = clickButton(
      documentRef,
      bookmarked ? '★ Bookmarked' : '☆ Bookmark',
      'bookmark',
      () => {
        bookmarked = !bookmarked;
        bookmark.setAttribute('aria-pressed', String(bookmarked));
        bookmark.textContent = bookmarked ? '★ Bookmarked' : '☆ Bookmark';
        if (typeof actions.onBookmarkToggle === 'function') actions.onBookmarkToggle();
      },
      'notes-reader-bookmark'
    );
    bookmark.setAttribute('aria-pressed', String(bookmarked));
    controls.append(fontGroup, bookmark);
    topbar.appendChild(controls);
    page.appendChild(topbar);

    if (lesson.status === 'draft' || lesson.status === 'review') {
      const draft = element(documentRef, 'aside', 'notes-reader-draft-notice',
        lesson.status === 'draft'
          ? 'Draft preview · This lesson is not published.'
          : 'Review preview · This lesson is not published yet.');
      draft.setAttribute('role', 'status');
      page.appendChild(draft);
    }

    const header = element(documentRef, 'header', 'notes-reader-header');
    const levelMatch = /^jhs-(\d+)$/i.exec(String(lesson.levelId || ''));
    const levelLabel = levelMatch ? 'JHS ' + levelMatch[1] : String(lesson.levelId || 'LEVEL').replace(/-/g, ' ').toUpperCase();
    const subjectLabel = String(lesson.subjectId || 'SUBJECT').replace(/-/g, ' ').toUpperCase();
    header.appendChild(element(documentRef, 'p', 'notes-reader-eyebrow',
      levelLabel + ' · ' + subjectLabel + ' · ' + (lesson.curriculumReferences[0]?.contentStandard || 'CURRICULUM REVIEW')));
    header.appendChild(element(documentRef, 'h1', 'notes-reader-title', lesson.title));
    header.appendChild(element(documentRef, 'p', 'notes-reader-summary', lesson.summary));
    if (typeof lesson.priorKnowledge === 'string' && lesson.priorKnowledge.trim()) {
      const priorKnowledge = element(documentRef, 'aside', 'notes-reader-prior-knowledge');
      priorKnowledge.appendChild(element(documentRef, 'strong', '', 'Before you start'));
      priorKnowledge.appendChild(element(documentRef, 'p', 'notes-reader-prior-knowledge-text', lesson.priorKnowledge));
      header.appendChild(priorKnowledge);
    }
    if (Number.isInteger(lesson.estimatedMinutes)) {
      header.appendChild(element(documentRef, 'p', 'notes-reader-meta',
        lesson.estimatedMinutes + ' minute read · ' + sections.length + ' sections'));
    }
    if (Array.isArray(lesson.learningOutcomes) && lesson.learningOutcomes.length) {
      const outcomes = element(documentRef, 'details', 'notes-reader-outcomes');
      outcomes.appendChild(element(documentRef, 'summary', '', 'What you will learn'));
      const list = element(documentRef, 'ul', '');
      lesson.learningOutcomes.forEach(outcome => list.appendChild(element(documentRef, 'li', '', outcome)));
      outcomes.appendChild(list);
      header.appendChild(outcomes);
    }
    page.appendChild(header);

    const references = element(documentRef, 'details', 'notes-reader-references');
    references.appendChild(element(documentRef, 'summary', '', 'Curriculum and source references'));
    const referenceList = element(documentRef, 'ul', 'notes-reader-reference-list');
    (Array.isArray(lesson.curriculumReferences) ? lesson.curriculumReferences : []).forEach(reference => {
      const indicators = Array.isArray(reference.indicators) ? reference.indicators.join(', ') : '';
      const pageLabel = Number.isInteger(reference.sourcePage) ? ' · NaCCA p. ' + reference.sourcePage : '';
      referenceList.appendChild(element(documentRef, 'li', '', reference.contentStandard + ' · ' + indicators + pageLabel));
    });
    (Array.isArray(lesson.sourceReferences) ? lesson.sourceReferences : []).forEach(reference => {
      const item = element(documentRef, 'li', '');
      item.appendChild(element(documentRef, 'span', '', [
        reference.issuer, reference.document, reference.edition
      ].filter(Boolean).join(' · ')));
      if (typeof reference.url === 'string' && /^https:\/\//i.test(reference.url)) {
        const link = element(documentRef, 'a', '', reference.url);
        link.setAttribute('href', reference.url);
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
        item.appendChild(link);
      }
      referenceList.appendChild(item);
    });
    references.appendChild(referenceList);
    page.appendChild(references);

    const navigation = element(documentRef, 'nav', 'notes-reader-outline');
    navigation.setAttribute('aria-label', 'Lesson contents');
    const outline = element(documentRef, 'details', 'notes-reader-toc');
    outline.open = true;
    outline.appendChild(element(documentRef, 'summary', '', 'Lesson contents'));
    const tocList = element(documentRef, 'ol', 'notes-reader-toc-list');
    const position = element(documentRef, 'p', 'notes-reader-position',
      'Reading position · section ' + (currentIndex + 1) + ' of ' + sections.length);
    position.setAttribute('data-reading-position', 'true');
    position.setAttribute('aria-live', 'polite');
    const progress = element(documentRef, 'div', 'notes-reader-progress');
    progress.setAttribute('role', 'progressbar');
    progress.setAttribute('aria-label', 'Reading position, not a mastery score');
    progress.setAttribute('aria-valuemin', '1');
    progress.setAttribute('aria-valuemax', String(sections.length));
    progress.setAttribute('aria-valuenow', String(currentIndex + 1));
    progress.setAttribute('data-reading-progress', 'true');

    function updatePosition(index, scroll) {
      currentIndex = Math.max(0, Math.min(sections.length - 1, index));
      const selected = sections[currentIndex];
      position.textContent = 'Reading position · section ' + (currentIndex + 1) + ' of ' + sections.length;
      progress.setAttribute('aria-valuenow', String(currentIndex + 1));
      Array.from(tocList.children).forEach((item, itemIndex) => {
        const link = item.children && item.children[0];
        if (link) link.setAttribute('aria-current', String(itemIndex === currentIndex ? 'location' : 'false'));
      });
      if (typeof actions.onPositionChange === 'function') {
        actions.onPositionChange(lesson.id, selected.id);
      }
      if (scroll) {
        const target = sectionNodes.get(selected.id);
        if (target && typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    }

    sections.forEach((section, index) => {
      const item = element(documentRef, 'li', '');
      const link = clickButton(documentRef, section.title, 'toc', () => updatePosition(index, true),
        'notes-reader-toc-link');
      link.setAttribute('data-section-target', section.id);
      if (index === currentIndex) link.setAttribute('aria-current', 'location');
      else link.setAttribute('aria-current', 'false');
      item.appendChild(link);
      tocList.appendChild(item);
    });
    outline.appendChild(tocList);
    navigation.append(outline, position, progress);
    page.appendChild(navigation);

    const body = element(documentRef, 'div', 'notes-reader-body');
    const sectionNodes = new Map();
    lesson.parts.forEach((part, partIndex) => {
      if (!part || !Array.isArray(part.sections)) return;
      const partNode = element(documentRef, 'section', 'notes-reader-part');
      partNode.appendChild(element(documentRef, 'h2', 'notes-reader-part-title', part.title));
      part.sections.forEach(section => {
        if (!section || !safeId(section.id) || !Array.isArray(section.blocks)) return;
        const sectionNode = element(documentRef, 'section', 'notes-reader-section');
        sectionNode.id = 'notes-reader-section-' + section.id;
        sectionNode.setAttribute('data-section-id', section.id);
        sectionNode.appendChild(element(documentRef, 'h3', 'notes-reader-section-title', section.title));
        const rendered = dependencies.renderer && typeof dependencies.renderer.renderBlocks === 'function'
          ? dependencies.renderer.renderBlocks(documentRef, section.blocks, {
            renderPlaceValueExplorer: dependencies.activities?.renderPlaceValueExplorer,
            renderQuickCheck: dependencies.activities?.renderQuickCheck,
            renderMultiBaseBlockBuilder: dependencies.activities?.renderMultiBaseBlockBuilder,
            onRevealSolution: typeof actions.onRevealSolution === 'function'
              ? actions.onRevealSolution
              : null
          })
          : [];
        rendered.forEach(node => sectionNode.appendChild(node));

        let annotation = annotationFor(savedState, section.id);
        const annotationPanel = element(documentRef, 'div', 'notes-reader-annotation');
        const label = element(documentRef, 'label', '', 'My note for this section');
        const input = element(documentRef, 'textarea', 'notes-reader-annotation-input');
        input.setAttribute('data-annotation-section', section.id);
        input.setAttribute('aria-label', 'My note for ' + section.title);
        input.maxLength = 1200;
        input.value = annotation ? annotation.text : '';
        const status = element(documentRef, 'p', 'notes-reader-annotation-status', '');
        status.setAttribute('data-annotation-status', section.id);
        status.setAttribute('role', 'status');
        label.appendChild(input);
        const actionsNode = element(documentRef, 'div', 'notes-reader-annotation-actions');
        let removeButton = null;
        const removeAnnotation = () => {
          const result = typeof actions.onAnnotationRemove === 'function'
            ? actions.onAnnotationRemove(lesson.id, section.id)
            : { saved: false };
          if (result && result.saved === false) {
            status.textContent = 'This note could not be removed.';
            return;
          }
          savedState.annotations = (Array.isArray(savedState.annotations) ? savedState.annotations : [])
            .filter(item => item && item.sectionId !== section.id);
          annotation = null;
          input.value = '';
          status.textContent = 'Note removed locally from this device.';
          actionsNode.replaceChildren(save);
          removeButton = null;
        };
        const showRemoveButton = () => {
          if (removeButton) return;
          removeButton = clickButton(documentRef, 'Remove note', 'annotation-remove', removeAnnotation,
            'notes-reader-annotation-remove');
          removeButton.setAttribute('data-section-id', section.id);
          removeButton.setAttribute('data-annotation-action', 'remove');
          actionsNode.appendChild(removeButton);
        };
        const save = clickButton(documentRef, 'Save note', 'annotation-save', () => {
          const text = typeof input.value === 'string' ? input.value.trim() : '';
          if (!text) {
            status.textContent = 'Write a note before saving it.';
            return;
          }
          if (typeof actions.onAnnotationSave !== 'function') {
            status.textContent = 'Local note storage is unavailable.';
            return;
          }
          const result = actions.onAnnotationSave(lesson.id, section.id, text);
          if (result && result.saved === false) {
            status.textContent = 'This note could not be saved. Check its length and try again.';
          } else {
            const annotations = Array.isArray(savedState.annotations) ? savedState.annotations : [];
            const existingIndex = annotations.findIndex(item => item && item.sectionId === section.id);
            const entry = { sectionId: section.id, text };
            if (existingIndex >= 0) annotations[existingIndex] = entry;
            else annotations.push(entry);
            savedState.annotations = annotations;
            annotation = entry;
            input.value = text;
            status.textContent = 'Note saved locally on this device.';
            showRemoveButton();
          }
        }, 'notes-reader-annotation-save');
        save.setAttribute('data-section-id', section.id);
        save.setAttribute('data-annotation-action', 'save');
        actionsNode.appendChild(save);
        if (annotation) showRemoveButton();
        annotationPanel.append(label, actionsNode, status);
        sectionNode.appendChild(annotationPanel);
        partNode.appendChild(sectionNode);
        sectionNodes.set(section.id, sectionNode);
      });
      body.appendChild(partNode);
    });
    page.appendChild(body);

    const footer = element(documentRef, 'nav', 'notes-reader-footer');
    footer.setAttribute('aria-label', 'Lesson navigation');
    const previous = clickButton(documentRef, 'Previous lesson', 'previous', actions.onPrevious,
      'notes-reader-previous');
    previous.disabled = typeof actions.onPrevious !== 'function';
    previous.setAttribute('aria-disabled', String(previous.disabled));
    const next = clickButton(documentRef, 'Next lesson · in preparation', 'next', actions.onNext,
      'notes-reader-next');
    next.disabled = typeof actions.onNext !== 'function';
    next.setAttribute('aria-disabled', String(next.disabled));
    footer.append(previous, next);
    page.appendChild(footer);

    root.replaceChildren(page);
    updatePosition(currentIndex, false);
  }

  return Object.freeze({ renderReader });
});
