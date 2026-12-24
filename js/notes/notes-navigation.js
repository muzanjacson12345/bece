'use strict';

(function attachNotesNavigation(root, factory) {
  const catalogueApi = typeof module === 'object' && module.exports
    ? require('./notes-catalog.js')
    : root && root.BECE && root.BECE.NotesCatalog;
  const validationApi = typeof module === 'object' && module.exports
    ? require('./notes-content-validation.js')
    : root && root.BECE && root.BECE.NotesContentValidation;
  const api = factory({ catalogueApi, validationApi });
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.BECE = root.BECE || {};
    root.BECE.NotesNavigation = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function createNotesNavigationApi(dependencies = {}) {
  const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const RESERVED_IDS = new Set(['constructor', 'prototype']);

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function hasOwn(record, key) {
    return isRecord(record) && Object.prototype.hasOwnProperty.call(record, key);
  }

  function issue(issues, path, message) {
    issues.push({ path, message });
  }

  function validId(value) {
    return typeof value === 'string' && ID_PATTERN.test(value) && !RESERVED_IDS.has(value);
  }

  function validateNodeIdentity(node, path, issues, seen) {
    if (!isRecord(node)) {
      issue(issues, path, 'Navigation nodes must be objects.');
      return false;
    }
    if (!validId(node.id)) {
      issue(issues, path + '.id', RESERVED_IDS.has(node.id) ? 'ID is reserved.' : 'ID must be a safe lowercase stable identifier.');
      return false;
    }
    if (seen.has(node.id)) {
      issue(issues, path + '.id', 'IDs must be unique within this curriculum level.');
      return false;
    }
    seen.add(node.id);
    if (typeof node.title !== 'string' || !node.title.trim() || node.title.trim() !== node.title) {
      issue(issues, path + '.title', 'Title must be a non-empty, trimmed string.');
      return false;
    }
    return true;
  }

  function cloneData(value) {
    if (Array.isArray(value)) return value.map(cloneData);
    if (!isRecord(value)) return value;
    const copy = {};
    Object.keys(value).forEach(key => { copy[key] = cloneData(value[key]); });
    return copy;
  }

  function deepFreeze(value) {
    if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
    Object.keys(value).forEach(key => deepFreeze(value[key]));
    return Object.freeze(value);
  }

  function buildTree(catalogue, contentIndex, subjectId, levelId, options = {}) {
    const issues = [];
    const empty = {
      valid: false,
      subjectId: typeof subjectId === 'string' ? subjectId : '',
      subjectTitle: '',
      levelId: typeof levelId === 'string' ? levelId : '',
      levelTitle: '',
      sourceReferences: [],
      strands: [],
      publishedLessonCount: 0,
      draftPreviewCount: 0,
      emptyState: 'curriculum-not-mapped',
      issues
    };

    if (!isRecord(catalogue) || !Array.isArray(catalogue.subjects)) {
      issue(issues, 'catalogue', 'A validated Notes catalogue is required.');
      return deepFreeze(empty);
    }
    if (!isRecord(contentIndex) || !isRecord(contentIndex.lessonsById)) {
      issue(issues, 'contentIndex.lessonsById', 'A lesson content index is required.');
      return deepFreeze(empty);
    }

    const catalogueValidation = dependencies.catalogueApi &&
      typeof dependencies.catalogueApi.validateCatalogue === 'function'
      ? dependencies.catalogueApi.validateCatalogue(catalogue)
      : { valid: true, errors: [] };
    if (!catalogueValidation.valid) {
      catalogueValidation.errors.forEach(item => issue(issues, item.path, item.message));
    }

    const subject = catalogue.subjects.find(item => isRecord(item) && item.id === subjectId);
    if (!subject) {
      issue(issues, 'subjectId', 'The requested subject is not in the Notes catalogue.');
      return deepFreeze(empty);
    }
    const level = Array.isArray(subject.levels)
      ? subject.levels.find(item => isRecord(item) && item.id === levelId)
      : null;
    if (!level) {
      issue(issues, 'levelId', 'The requested level is not mapped for this subject.');
      return deepFreeze({ ...empty, subjectTitle: subject.title || '' });
    }

    const curriculum = isRecord(options.curriculum) &&
      options.curriculum.subjectId === subjectId &&
      options.curriculum.levelId === levelId
      ? options.curriculum
      : null;
    const sourceReferences = curriculum && Array.isArray(curriculum.sourceReferences)
      ? cloneData(curriculum.sourceReferences)
      : Array.isArray(level.sourceReferences) ? cloneData(level.sourceReferences) : [];
    const rawStrands = curriculum && Array.isArray(curriculum.strands)
      ? curriculum.strands
      : Array.isArray(level.strands) ? level.strands : [];
    const lessonValidator = typeof options.validateLesson === 'function'
      ? options.validateLesson
      : dependencies.validationApi && typeof dependencies.validationApi.validateLesson === 'function'
        ? dependencies.validationApi.validateLesson
        : null;
    const seen = {
      strands: new Set(),
      subStrands: new Set(),
      topics: new Set(),
      subtopics: new Set(),
      lessons: new Set()
    };
    let publishedLessonCount = 0;
    let draftPreviewCount = 0;

    function resolveLesson(reference, path, expectedStatus) {
      if (!isRecord(reference)) {
        issue(issues, path, 'Lesson references must be objects.');
        return null;
      }
      const lessonId = typeof reference.lessonId === 'string' ? reference.lessonId : reference.id;
      if (!validId(lessonId)) {
        issue(issues, path + '.lessonId', 'Lesson reference ID is missing or unsafe.');
        return null;
      }
      if (seen.lessons.has(lessonId)) {
        issue(issues, path + '.lessonId', 'Lesson references must be unique within this navigation tree.');
        return null;
      }
      seen.lessons.add(lessonId);
      if (!hasOwn(contentIndex.lessonsById, lessonId)) {
        issue(issues, path + '.lessonId', 'Referenced lesson content is missing from the content index.');
        return null;
      }
      const lesson = contentIndex.lessonsById[lessonId];
      if (!isRecord(lesson) || lesson.id !== lessonId ||
          lesson.subjectId !== subjectId || lesson.levelId !== levelId) {
        issue(issues, path + '.lessonId', 'Referenced lesson identity does not match its catalogue location.');
        return null;
      }
      if (expectedStatus && lesson.status !== expectedStatus) {
        issue(issues, path + '.status', 'Lesson publication state does not match its reference.');
        return null;
      }
      if (reference.status && reference.status !== lesson.status) {
        issue(issues, path + '.status', 'Lesson status is stale or mismatched.');
        return null;
      }
      if (reference.contentVersion && reference.contentVersion !== lesson.contentVersion) {
        issue(issues, path + '.contentVersion', 'Lesson content version is stale.');
        return null;
      }
      if (!lessonValidator) {
        issue(issues, path + '.lessonId', 'A lesson validator is required before content can be opened.');
        return null;
      }
      let validation;
      try {
        validation = lessonValidator(lesson);
      } catch {
        validation = { valid: false };
      }
      if (!validation || validation.valid !== true) {
        issue(issues, path + '.lessonId', 'Referenced lesson failed content validation.');
        return null;
      }
      return {
        lessonId,
        title: lesson.title,
        status: lesson.status,
        contentVersion: lesson.contentVersion,
        openable: lesson.status === 'published'
      };
    }

    function normalizeLessonList(references, path, expectedStatus) {
      if (references === undefined) return [];
      if (!Array.isArray(references)) {
        issue(issues, path, 'Lesson references must be an array.');
        return [];
      }
      return references.map((reference, index) => {
        const resolved = resolveLesson(reference, path + '[' + index + ']', expectedStatus);
        if (resolved && resolved.openable) publishedLessonCount += 1;
        return resolved;
      }).filter(Boolean);
    }

    const strands = rawStrands.map((strand, strandIndex) => {
      const strandPath = 'strands[' + strandIndex + ']';
      if (!validateNodeIdentity(strand, strandPath, issues, seen.strands)) return null;
      if (!Array.isArray(strand.subStrands)) {
        issue(issues, strandPath + '.subStrands', 'Sub-strands must be an array.');
        return null;
      }
      const subStrands = strand.subStrands.map((subStrand, subIndex) => {
        const subPath = strandPath + '.subStrands[' + subIndex + ']';
        if (!validateNodeIdentity(subStrand, subPath, issues, seen.subStrands)) return null;
        if (!Array.isArray(subStrand.topics)) {
          issue(issues, subPath + '.topics', 'Topics must be an array.');
          return null;
        }
        let draftPreview = null;
        if (subStrand.draftPreview !== undefined && subStrand.draftPreview !== null) {
          const preview = resolveLesson(subStrand.draftPreview, subPath + '.draftPreview', 'draft');
          if (preview) {
            draftPreview = {
              title: preview.title,
              lessonId: preview.lessonId,
              status: 'draft'
            };
            draftPreviewCount += 1;
          }
        }
        const topics = subStrand.topics.map((topic, topicIndex) => {
          const topicPath = subPath + '.topics[' + topicIndex + ']';
          if (!validateNodeIdentity(topic, topicPath, issues, seen.topics)) return null;
          const subtopicsRaw = topic.subtopics === undefined ? [] : topic.subtopics;
          if (!Array.isArray(subtopicsRaw)) {
            issue(issues, topicPath + '.subtopics', 'Subtopics must be an array.');
            return null;
          }
          const directLessons = normalizeLessonList(topic.lessons, topicPath + '.lessons');
          const subtopics = subtopicsRaw.map((subtopic, subtopicIndex) => {
            const subtopicPath = topicPath + '.subtopics[' + subtopicIndex + ']';
            if (!validateNodeIdentity(subtopic, subtopicPath, issues, seen.subtopics)) return null;
            const lessons = normalizeLessonList(subtopic.lessons, subtopicPath + '.lessons');
            return {
              id: subtopic.id,
              title: subtopic.title,
              lessons
            };
          }).filter(Boolean);
          const allLessons = directLessons.concat(...subtopics.map(item => item.lessons));
          const firstPublished = allLessons.find(item => item.openable);
          return {
            id: topic.id,
            title: topic.title,
            publicationState: firstPublished ? 'published' : 'in-preparation',
            lessonId: firstPublished ? firstPublished.lessonId : null,
            lessons: directLessons,
            subtopics
          };
        }).filter(Boolean);
        return {
          id: subStrand.id,
          title: subStrand.title,
          sourceOrder: Number.isInteger(subStrand.sourceOrder) ? subStrand.sourceOrder : subIndex + 1,
          availability: subStrand.availability || 'in-preparation',
          sourceAuditStatus: subStrand.sourceAuditStatus || 'not-started',
          verifiedCurriculumReferences: Array.isArray(subStrand.verifiedCurriculumReferences)
            ? cloneData(subStrand.verifiedCurriculumReferences)
            : [],
          draftPreview,
          topics
        };
      }).filter(Boolean);
      return {
        id: strand.id,
        title: strand.title,
        sourceOrder: Number.isInteger(strand.sourceOrder) ? strand.sourceOrder : strandIndex + 1,
        subStrands
      };
    }).filter(Boolean);

    const emptyState = strands.length === 0
      ? 'curriculum-not-mapped'
      : publishedLessonCount === 0 && draftPreviewCount === 0
        ? 'no-published-lessons'
        : null;

    return deepFreeze({
      valid: issues.length === 0,
      subjectId,
      subjectTitle: subject.title,
      levelId,
      levelTitle: level.title,
      sourceReferences,
      strands,
      publishedLessonCount,
      draftPreviewCount,
      emptyState,
      issues
    });
  }

  return Object.freeze({ buildTree });
});
