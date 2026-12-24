'use strict';

(function attachNotesCatalogue(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.BECE = root.BECE || {};
    root.BECE.NotesCatalog = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function createNotesCatalogueApi() {
  const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

  const EMPTY_CATALOGUE = Object.freeze({
    schemaVersion: 1,
    catalogueVersion: 'notes-empty-v1',
    subjects: Object.freeze([])
  });

  function issue(errors, path, message) {
    errors.push({ path, message });
  }

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function validateTitle(value, path, errors) {
    if (typeof value !== 'string' || value.length === 0 || value.trim() !== value) {
      issue(errors, path, 'Title must be a non-empty, already-trimmed string.');
      return;
    }
    if (!value.trim()) issue(errors, path, 'Title must not be blank.');
  }

  function validateId(value, path, errors) {
    if (typeof value !== 'string' || !ID_PATTERN.test(value)) {
      issue(errors, path, 'ID must be a lowercase, hyphen-separated stable identifier.');
    }
  }

  function validateCatalogue(input) {
    const errors = [];
    if (!isRecord(input)) {
      return { valid: false, errors: [{ path: '$', message: 'Catalogue must be an object.' }] };
    }

    if (input.schemaVersion !== 1) {
      issue(errors, 'schemaVersion', 'Only catalogue schema version 1 is supported.');
    }
    if (typeof input.catalogueVersion !== 'string' || !input.catalogueVersion.trim() ||
        input.catalogueVersion.trim() !== input.catalogueVersion) {
      issue(errors, 'catalogueVersion', 'Catalogue version must be a non-empty, trimmed string.');
    }
    if (!Array.isArray(input.subjects)) {
      issue(errors, 'subjects', 'Subjects must be an array.');
      return { valid: false, errors };
    }

    const subjectIds = new Set();
    input.subjects.forEach((subject, subjectIndex) => {
      const subjectPath = 'subjects[' + subjectIndex + ']';
      if (!isRecord(subject)) {
        issue(errors, subjectPath, 'Subject must be an object.');
        return;
      }

      validateId(subject.id, subjectPath + '.id', errors);
      validateTitle(subject.title, subjectPath + '.title', errors);
      if (subject.shortTitle !== undefined) {
        validateTitle(subject.shortTitle, subjectPath + '.shortTitle', errors);
      }
      if (subject.icon !== undefined &&
          (typeof subject.icon !== 'string' || !subject.icon.trim())) {
        issue(errors, subjectPath + '.icon', 'Icon token must be a non-empty string when supplied.');
      }

      if (typeof subject.id === 'string' && ID_PATTERN.test(subject.id)) {
        if (subjectIds.has(subject.id)) {
          issue(errors, subjectPath + '.id', 'Subject IDs must be unique across the catalogue.');
        }
        subjectIds.add(subject.id);
      }

      if (!Array.isArray(subject.levels)) {
        issue(errors, subjectPath + '.levels', 'Levels must be an array.');
        return;
      }

      const levelIds = new Set();
      subject.levels.forEach((level, levelIndex) => {
        const levelPath = subjectPath + '.levels[' + levelIndex + ']';
        if (!isRecord(level)) {
          issue(errors, levelPath, 'Level must be an object.');
          return;
        }

        validateId(level.id, levelPath + '.id', errors);
        validateTitle(level.title, levelPath + '.title', errors);
        if (typeof level.id === 'string' && ID_PATTERN.test(level.id)) {
          if (levelIds.has(level.id)) {
            issue(errors, levelPath + '.id', 'Level IDs must be unique within their subject.');
          }
          levelIds.add(level.id);
        }

        if (!Array.isArray(level.strands)) {
          issue(errors, levelPath + '.strands', 'Strands must be an array.');
          return;
        }

        const strandIds = new Set();
        level.strands.forEach((strand, strandIndex) => {
          const strandPath = levelPath + '.strands[' + strandIndex + ']';
          if (!isRecord(strand)) {
            issue(errors, strandPath, 'Strand must be an object.');
            return;
          }
          validateId(strand.id, strandPath + '.id', errors);
          validateTitle(strand.title, strandPath + '.title', errors);
          if (typeof strand.id === 'string' && ID_PATTERN.test(strand.id)) {
            if (strandIds.has(strand.id)) {
              issue(errors, strandPath + '.id', 'Strand IDs must be unique within their level.');
            }
            strandIds.add(strand.id);
          }
        });
      });
    });

    return { valid: errors.length === 0, errors };
  }

  function getCatalogue() {
    return EMPTY_CATALOGUE;
  }

  function getSubjectById(catalogue, subjectId) {
    if (!isRecord(catalogue) || !Array.isArray(catalogue.subjects)) return null;
    return catalogue.subjects.find(subject => isRecord(subject) && subject.id === subjectId) || null;
  }

  function getLevelById(subject, levelId) {
    if (!isRecord(subject) || !Array.isArray(subject.levels)) return null;
    return subject.levels.find(level => isRecord(level) && level.id === levelId) || null;
  }

  return Object.freeze({
    validateCatalogue,
    getCatalogue,
    getSubjectById,
    getLevelById
  });
});
