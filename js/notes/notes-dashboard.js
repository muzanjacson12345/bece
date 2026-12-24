'use strict';

(function attachNotesDashboard(root, factory) {
  const catalogueApi = typeof module === 'object' && module.exports
    ? require('./notes-catalog.js')
    : root.BECE && root.BECE.NotesCatalog;
  const api = factory(catalogueApi);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.BECE = root.BECE || {};
    root.BECE.NotesDashboard = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function createNotesDashboardApi(catalogueApi) {
  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function countPublishedLessons(node) {
    if (!isRecord(node)) return 0;
    let count = 0;
    if (Array.isArray(node.lessons)) {
      count += node.lessons.filter(lesson =>
        isRecord(lesson) && (lesson.status === 'published' || lesson.publicationState === 'published')
      ).length;
    }
    for (const key of ['strands', 'topics', 'subtopics']) {
      if (Array.isArray(node[key])) {
        node[key].forEach(child => { count += countPublishedLessons(child); });
      }
    }
    return count;
  }

  function curriculumMapStats(level) {
    if (!isRecord(level) || !Array.isArray(level.strands) || level.strands.length === 0) {
      return { hasCurriculumMap: false, strandCount: 0, subStrandCount: 0 };
    }
    const strandCount = level.strands.length;
    const subStrandCount = level.strands.reduce((total, strand) => {
      return total + (isRecord(strand) && Array.isArray(strand.subStrands)
        ? strand.subStrands.length
        : 0);
    }, 0);
    return { hasCurriculumMap: strandCount > 0, strandCount, subStrandCount };
  }

  const LEGACY_SUBJECT_KEYS = Object.freeze({
    mathematics: 'maths',
    'integrated-science': 'integratedScience',
    ict: 'computing',
    french: 'french',
    'creative-arts': 'arts',
    rme: 'rme',
    'social-studies': 'social',
    'career-technology': 'careerTechnology'
  });

  const SUBJECT_GLYPHS = Object.freeze({
    mathematics: '∑',
    'integrated-science': '⚗',
    ict: '⌨',
    french: '🇫🇷',
    'creative-arts': '🎨',
    rme: '📖',
    'social-studies': '🌍',
    'career-technology': '🛠'
  });

  function validProgress(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
      ? value
      : null;
  }

  function buildDashboardModel(catalogue, preferences = {}, learnerSummary = {}) {
    const valid = catalogueApi && catalogueApi.validateCatalogue(catalogue);
    const safeCatalogue = valid && valid.valid ? catalogue : { subjects: [] };
    const allLevels = [];
    (safeCatalogue.subjects || []).forEach(subject => {
      (subject.levels || []).forEach(level => {
        if (!allLevels.some(item => item.id === level.id)) {
          allLevels.push({ id: level.id, title: level.title });
        }
      });
    });

    const requestedLevel = preferences && preferences.selectedLevelId;
    const selectedLevelId = allLevels.some(level => level.id === requestedLevel)
      ? requestedLevel
      : (allLevels[0] ? allLevels[0].id : null);

    const subjectProgress = isRecord(learnerSummary && learnerSummary.subjectProgress)
      ? learnerSummary.subjectProgress
      : {};
    const subjects = (safeCatalogue.subjects || []).map(subject => {
      const level = (subject.levels || []).find(item => item.id === selectedLevelId);
      const publishedLessonCount = level ? countPublishedLessons(level) : 0;
      const curriculum = curriculumMapStats(level);
      return {
        id: subject.id,
        legacyKey: LEGACY_SUBJECT_KEYS[subject.id] || subject.id,
        title: subject.title,
        shortTitle: typeof subject.shortTitle === 'string' ? subject.shortTitle : null,
        icon: typeof subject.icon === 'string' ? subject.icon : null,
        glyph: SUBJECT_GLYPHS[subject.id] || '📘',
        levelId: level ? level.id : null,
        levelTitle: level ? level.title : null,
        publishedLessonCount,
        canStart: publishedLessonCount > 0,
        canBrowse: curriculum.hasCurriculumMap,
        hasCurriculumMap: curriculum.hasCurriculumMap,
        strandCount: curriculum.strandCount,
        subStrandCount: curriculum.subStrandCount,
        selected: false,
        progress: validProgress(subjectProgress[subject.id])
      };
    });

    const requestedSubjectId = preferences && preferences.selectedSubjectId;
    const selectedSubjectId = subjects.some(subject => subject.id === requestedSubjectId)
      ? requestedSubjectId
      : (subjects[0] ? subjects[0].id : null);
    subjects.forEach(subject => { subject.selected = subject.id === selectedSubjectId; });
    const selectedSubject = subjects.find(subject => subject.id === selectedSubjectId) || null;
    const totalPublishedLessons = subjects.reduce((total, subject) => total + subject.publishedLessonCount, 0);
    const resumeCandidate = learnerSummary && learnerSummary.resume;
    const revisionCandidate = learnerSummary && learnerSummary.revision;
    const resume = isRecord(resumeCandidate) &&
      typeof resumeCandidate.lessonId === 'string' &&
      typeof resumeCandidate.title === 'string'
      ? { ...resumeCandidate }
      : null;
    const revision = isRecord(revisionCandidate) &&
      Number.isInteger(revisionCandidate.availableCount) &&
      revisionCandidate.availableCount > 0
      ? { ...revisionCandidate }
      : null;

    return {
      subjects,
      levels: allLevels,
      selectedLevelId,
      selectedSubjectId,
      selectedSubject,
      hasPublishedContent: totalPublishedLessons > 0,
      emptyState: totalPublishedLessons === 0,
      emptyStateMessage: 'Your Notes library is being prepared. No published lessons are available yet.',
      totalPublishedLessons,
      resume,
      revision,
      progress: validProgress(learnerSummary && learnerSummary.overallProgress)
    };
  }

  function element(documentRef, tagName, className, text) {
    const node = documentRef.createElement(tagName);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function renderDashboard(root, model, actions = {}) {
    if (!root || typeof root.replaceChildren !== 'function') return;
    const documentRef = root.ownerDocument ||
      (typeof document !== 'undefined' ? document : null);
    if (!documentRef || typeof documentRef.createElement !== 'function') return;

    const section = element(documentRef, 'section', 'notes-dashboard');
    section.setAttribute('aria-label', 'Notes dashboard');

    const header = element(documentRef, 'header', 'notes-dashboard-header');
    header.append(
      element(documentRef, 'p', 'notes-dashboard-eyebrow', 'YOUR LEARNING'),
      element(documentRef, 'h2', 'notes-dashboard-title', 'Choose a subject'),
      element(documentRef, 'p', 'notes-dashboard-intro', 'Choose your JHS level, then explore the lessons available in each subject.')
    );
    section.appendChild(header);

    if (Array.isArray(model.levels) && model.levels.length > 1) {
      const field = element(documentRef, 'label', 'notes-level-field', 'Learning level');
      const select = element(documentRef, 'select', 'notes-level-select');
      select.setAttribute('aria-label', 'Choose your JHS level');
      model.levels.forEach(level => {
        const option = element(documentRef, 'option', '', level.title);
        option.value = level.id;
        option.selected = level.id === model.selectedLevelId;
        select.appendChild(option);
      });
      select.addEventListener('change', event => {
        if (typeof actions.selectLevel === 'function') actions.selectLevel(event.target.value);
      });
      field.appendChild(select);
      section.appendChild(field);
    }

    if (!Array.isArray(model.subjects) || model.subjects.length === 0) {
      const empty = element(documentRef, 'div', 'notes-dashboard-empty');
      empty.setAttribute('role', 'status');
      empty.append(
        element(documentRef, 'span', 'notes-dashboard-empty-mark', '📚'),
        element(documentRef, 'h3', '', 'Your Notes library is being prepared'),
        element(documentRef, 'p', '', model.emptyStateMessage || 'No published lessons are available yet.')
      );
      section.appendChild(empty);
    } else {
      if (model.emptyState) {
        const notice = element(documentRef, 'p', 'notes-dashboard-notice', model.emptyStateMessage);
        notice.setAttribute('role', 'status');
        section.appendChild(notice);
      }

      const layout = element(documentRef, 'div', 'notes-dashboard-layout');
      const main = element(documentRef, 'div', 'notes-dashboard-main');
      const grid = element(documentRef, 'div', 'notes-subject-grid');
      model.subjects.forEach(subject => {
        const card = element(documentRef, 'article', 'notes-subject-card');
        card.setAttribute('data-selected', String(subject.selected));
        const select = element(documentRef, 'button', 'notes-subject-select');
        select.type = 'button';
        select.setAttribute('data-notes-sub', subject.legacyKey);
        select.setAttribute('aria-pressed', String(subject.selected));
        select.setAttribute('aria-label', 'Select ' + subject.title);
        const mark = element(documentRef, 'span', 'notes-subject-mark', subject.glyph);
        mark.setAttribute('aria-hidden', 'true');
        const title = element(documentRef, 'span', 'notes-subject-title', subject.title);
        select.append(mark, title);
        select.addEventListener('click', () => {
          if (typeof actions.selectSubject === 'function') actions.selectSubject(subject.id);
        });
        card.appendChild(select);

        const detail = subject.publishedLessonCount > 0
          ? subject.publishedLessonCount + (subject.publishedLessonCount === 1 ? ' published lesson' : ' published lessons')
          : subject.canBrowse
            ? subject.strandCount + ' strands · ' + subject.subStrandCount + ' curriculum areas'
            : 'Lessons are being prepared for this subject.';
        card.appendChild(element(documentRef, 'p', 'notes-subject-detail', detail));
        card.appendChild(element(documentRef, 'span', 'notes-subject-status',
          subject.publishedLessonCount > 0
            ? 'Content available'
            : subject.canBrowse ? 'Curriculum available · lessons in preparation' : 'In preparation'));

        if ((subject.canStart || subject.canBrowse) && typeof actions.openSubject === 'function') {
          const button = element(
            documentRef,
            'button',
            'notes-subject-open',
            subject.canStart ? 'Open subject' : 'Explore curriculum'
          );
          button.type = 'button';
          button.addEventListener('click', () => actions.openSubject(subject.id, subject.levelId));
          card.appendChild(button);
        }
        grid.appendChild(card);
      });
      main.appendChild(grid);
      layout.appendChild(main);

      const selected = model.selectedSubject;
      const overview = element(documentRef, 'aside', 'notes-subject-overview');
      overview.setAttribute('id', 'notes-sidebar');
      overview.setAttribute('aria-label', 'Selected subject overview');
      const currentHeading = element(documentRef, 'h2', 'notes-current-heading',
        selected ? selected.title : 'Choose a subject');
      currentHeading.setAttribute('id', 'notes-current-heading');
      overview.appendChild(currentHeading);

      const emptyState = element(documentRef, 'div', 'notes-empty-state');
      emptyState.setAttribute('role', 'status');
      emptyState.append(
        element(documentRef, 'span', 'notes-dashboard-empty-mark', '📚'),
        element(documentRef, 'h3', '', 'A fresh set of notes is on the way'),
        element(documentRef, 'p', '',
          'A fresh set of revision notes for ' + (selected ? selected.title : 'this subject') +
          ' is being prepared. No published lessons are available yet.')
      );
      overview.appendChild(emptyState);
      layout.appendChild(overview);
      section.appendChild(layout);

      const reader = element(documentRef, 'div', 'notes-reader');
      reader.setAttribute('id', 'note-reader');
      reader.hidden = true;
      reader.setAttribute('aria-hidden', 'true');
      const noteBody = element(documentRef, 'div', '');
      noteBody.setAttribute('id', 'note-body');
      reader.appendChild(noteBody);
      section.appendChild(reader);
    }

    if (model.resume) {
      const resume = element(documentRef, 'div', 'notes-dashboard-resume');
      resume.appendChild(element(documentRef, 'p', '', 'Continue learning'));
      resume.appendChild(element(documentRef, 'h3', '', model.resume.title));
      section.appendChild(resume);
    }
    if (model.revision && typeof actions.openRevision === 'function') {
      const revision = element(documentRef, 'button', 'notes-dashboard-revision', 'Review saved items');
      revision.type = 'button';
      revision.addEventListener('click', () => actions.openRevision());
      section.appendChild(revision);
    }

    root.replaceChildren(section);
  }

  return Object.freeze({ buildDashboardModel, renderDashboard });
});
