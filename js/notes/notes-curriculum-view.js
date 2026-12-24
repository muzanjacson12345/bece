'use strict';

(function attachNotesCurriculumView(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.BECE = root.BECE || {};
    root.BECE.NotesCurriculumView = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function createNotesCurriculumViewApi() {
  function element(documentRef, tagName, className, text) {
    const node = documentRef.createElement(tagName);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function safeTitle(value, fallback) {
    return typeof value === 'string' && value.trim() ? value : fallback;
  }

  function renderCurriculumView(root, curriculum, actions = {}) {
    if (!root || typeof root.replaceChildren !== 'function') return;
    const documentRef = root.ownerDocument ||
      (typeof document !== 'undefined' ? document : null);
    if (!documentRef || typeof documentRef.createElement !== 'function') return;

    const page = element(documentRef, 'section', 'notes-curriculum-page');
    page.setAttribute('aria-label', 'Mathematics curriculum');

    const header = element(documentRef, 'header', 'notes-curriculum-header');
    const back = element(documentRef, 'button', 'notes-curriculum-back', '← Back to Notes');
    back.type = 'button';
    back.setAttribute('data-action', 'back');
    back.setAttribute('aria-label', 'Back to Notes dashboard');
    back.addEventListener('click', () => {
      if (typeof actions.onBack === 'function') actions.onBack();
    });
    header.append(
      back,
      element(documentRef, 'p', 'notes-curriculum-eyebrow', 'JHS 1 · MATHEMATICS'),
      element(documentRef, 'h1', 'notes-curriculum-title', 'Explore Mathematics'),
      element(documentRef, 'p', 'notes-curriculum-intro',
        'Explore every strand in the Basic 7 curriculum. Lessons appear here only after their content has been reviewed and published.')
    );
    page.appendChild(header);

    if (!curriculum || curriculum.valid === false || !Array.isArray(curriculum.strands) || curriculum.strands.length !== 4 ||
        curriculum.strands.some(strand => !strand || !Array.isArray(strand.subStrands))) {
      const fallback = element(documentRef, 'div', 'notes-curriculum-unavailable',
        'This curriculum is unavailable right now. Return to Notes and try again.');
      fallback.setAttribute('role', 'status');
      page.appendChild(fallback);
      root.replaceChildren(page);
      return;
    }

    const source = Array.isArray(curriculum.sourceReferences) ? curriculum.sourceReferences[0] : null;
    if (source && typeof source.document === 'string') {
      page.appendChild(element(documentRef, 'p', 'notes-curriculum-source',
        'Curriculum reference: NaCCA · September 2020'));
    }

    const summary = element(documentRef, 'div', 'notes-curriculum-summary');
    summary.setAttribute('aria-label', 'Curriculum overview');
    summary.append(
      element(documentRef, 'strong', '', String(curriculum.strands.length)),
      element(documentRef, 'span', '', 'strands'),
      element(documentRef, 'strong', '', String(
        curriculum.strands.reduce((total, strand) => total + strand.subStrands.length, 0)
      )),
      element(documentRef, 'span', '', 'sub-strands')
    );
    page.appendChild(summary);

    const strandList = element(documentRef, 'div', 'notes-curriculum-strands');
    curriculum.strands.forEach((strand, strandIndex) => {
      const card = element(documentRef, 'section', 'notes-curriculum-strand');
      card.setAttribute('data-strand-id', safeTitle(strand.id, 'strand-' + strandIndex));
      const title = element(documentRef, 'h2', 'notes-curriculum-strand-title',
        safeTitle(strand.title, 'Curriculum strand'));
      card.appendChild(title);
      const items = element(documentRef, 'div', 'notes-curriculum-substrands');
      strand.subStrands.forEach((subStrand, subIndex) => {
        const item = element(documentRef, 'article', 'notes-curriculum-substrand');
        item.setAttribute('data-substrand-id', safeTitle(subStrand.id, 'substrand-' + subIndex));
        item.appendChild(element(documentRef, 'h3', 'notes-curriculum-substrand-title',
          safeTitle(subStrand.title, 'Curriculum area')));

        const publishedTopics = Array.isArray(subStrand.topics)
          ? subStrand.topics.filter(topic =>
            topic && topic.publicationState === 'published' && typeof topic.lessonId === 'string'
          )
          : [];
        const isPublished = publishedTopics.length > 0;
        const status = element(documentRef, 'span', 'notes-curriculum-status',
          isPublished ? 'Content available' : 'In preparation');
        status.setAttribute('data-status', isPublished ? 'published' : 'in-preparation');
        item.appendChild(status);

        if (subStrand.sourceAuditStatus === 'in-progress' &&
            Array.isArray(subStrand.verifiedCurriculumReferences) &&
            subStrand.verifiedCurriculumReferences.length > 0) {
          const references = subStrand.verifiedCurriculumReferences;
          const codes = references.flatMap(reference => [
            reference.contentStandard,
            ...(Array.isArray(reference.indicators) ? reference.indicators : [])
          ]).filter(code => typeof code === 'string');
          item.appendChild(element(documentRef, 'p', 'notes-curriculum-audit',
            'Curriculum source checked: ' + codes.join(' · ')));
          item.appendChild(element(documentRef, 'p', 'notes-curriculum-preparation',
            'Lesson content is being prepared and reviewed.'));
        } else if (!isPublished) {
          item.appendChild(element(documentRef, 'p', 'notes-curriculum-preparation',
            'Lessons for this curriculum area are being prepared.'));
        }

        if (subStrand.draftPreview && subStrand.draftPreview.status === 'draft' &&
            safeTitle(subStrand.draftPreview.lessonId, '') && typeof actions.onOpenDraftPreview === 'function') {
          item.appendChild(element(documentRef, 'p', 'notes-curriculum-draft-label',
            'Draft preview only · not published to learners.'));
          const preview = element(documentRef, 'button', 'notes-curriculum-lesson',
            'Preview draft lesson');
          preview.type = 'button';
          preview.setAttribute('data-action', 'preview-draft');
          preview.setAttribute('data-lesson-id', subStrand.draftPreview.lessonId);
          preview.addEventListener('click', () => actions.onOpenDraftPreview(subStrand.draftPreview.lessonId));
          item.appendChild(preview);
        }

        publishedTopics.forEach(topic => {
          if (typeof actions.openLesson !== 'function') return;
          const open = element(documentRef, 'button', 'notes-curriculum-lesson',
            safeTitle(topic.title, 'Open lesson'));
          open.type = 'button';
          open.setAttribute('data-lesson-id', topic.lessonId);
          open.addEventListener('click', () => actions.openLesson(topic.lessonId));
          item.appendChild(open);
        });
        items.appendChild(item);
      });
      card.appendChild(items);
      strandList.appendChild(card);
    });
    page.appendChild(strandList);
    root.replaceChildren(page);
  }

  return Object.freeze({ renderCurriculumView });
});
