# Mathematics Notes Rebuild Implementation Plan

> **For agentic workers:** Execute task-by-task with Superpowers systematic debugging and test-driven development. Each task ends with a fresh verification run.

**Goal:** Rebuild Notes around the official Ghana NaCCA B7–B9 Mathematics curriculum, with a reliable curriculum hierarchy and polished mobile-first lesson reader, while preserving existing learner data and route behavior.

**Architecture:** Keep Notes content data-driven. Normalize Mathematics into an explicit curriculum tree (grade → strand → sub-strand → topic → lesson) and render it through dedicated Notes navigation state. Keep existing subject data and lesson rendering available during migration so other subjects do not regress. Do not delete learner progress, bookmarks, or personal notes during the visual/content rebuild.

**Tech Stack:** Existing vanilla JavaScript modules, HTML, CSS, local persistence, and Playwright responsive audit.

**Spec:** Saved Notes redesign decisions in conversation context; NaCCA Mathematics CCP B7–B9 curriculum (2020), with BECE alignment as a secondary label.

## Global Constraints

- Mathematics is the default Notes subject.
- Keep JHS 1, JHS 2, and JHS 3 distinct.
- Use the four official NaCCA strands and grade-specific sub-strands.

### NaCCA B7–B9 Mathematics taxonomy

Use these official programme strand and sub-strand labels as the taxonomy. The curriculum's grade-by-grade standards and indicators determine which content belongs in B7, B8, or B9. NaCCA Table 3 lists content-standard coverage by grade (B7: 19, B8: 18, B9: 17); do not assume identical content or lesson coverage across grades. Do not substitute the old generic labels such as “Number & Commerce” or “Data, Chance & Sets”.

| Strand | Official sub-strands |
|---|---|
| Number | Number and Numeration Systems; Number Operations; Fractions, Decimals and Percentages; Ratios and Proportion |
| Algebra | Patterns and Relations; Algebraic Expressions; Variables and Equations |
| Geometry and Measurement | Shapes and Space; Measurement; Position and Transformation |
| Handling Data | Data; Chance or Probability |

All four strands must be visible when a grade is selected. Show the sub-strands applicable to that grade according to the official curriculum mapping; if the UI intentionally previews the whole programme taxonomy, distinguish grade applicability clearly. Empty applicable groups must say that their lessons are being prepared rather than disappearing or being assigned to the wrong strand. The base `js/03-revision-notes.js` defines `social` and `arts`. Later, `js/09-app-enhancements.js` appends three existing Mathematics lesson records: `mat-jhs1-number`, `mat-jhs2-algebra`, and `mat-jhs3-geometry`. `js/05-maths-content.js` contains quiz questions, not revision lessons. Preserve all three existing lesson records and map them explicitly to the appropriate NaCCA grade/strand/sub-strand paths; do not overwrite or hide them. New Mathematics lessons are authored in `js/05a-maths-notes.js`.

Source of truth: NaCCA, Mathematics Curriculum JHS 1 (B7)–JHS 3 (B9), 2020, linked from the official [NaCCA Common Core Programme page](https://nacca.gov.gh/common-core-programme-ccp/). 
- Show all strands immediately; use a small BECE-priority label where appropriate.
- Preserve Notes and Essays route behavior, browser back/forward navigation, and existing saved learner data.
- Mobile-first layout: no blocky cards, no horizontal page overflow, and no desktop layout squeezed onto phones.
- Lessons progress from beginner to advanced and include objectives, clear explanations, worked examples, recap, vocabulary/glossary, common mistakes where useful, and quick checks.
- Preserve offline access and existing study progress behavior; no read-aloud feature.
- Do not publish to production or merge the draft PR as part of implementation.

## Review Focus

- Direct entry to #/notes, Notes tab clicks, Essays switching, and browser back/forward must always render the matching panel.
- Empty curriculum groups and search results must have useful states without breaking the reader.
- Switching grade, strand, topic, or lesson must not reset unrelated saved study progress.
- Long mathematics expressions, diagrams, tables, and narrow 320px screens must remain readable without page-level horizontal overflow.
- Offline reload must preserve the curriculum and learner's saved position.

---

### Task 1: Stabilize the responsive audit's isolated states

**Files:**
- Modify: .github/scripts/responsive-ui-audit.cjs
- Test: GitHub Actions responsive UI audit

**Interfaces:**
- Consumes: current signed-out preview state and Screenshot Studio project library behavior.
- Produces: audit results that distinguish authenticated Friends-board checks from the valid signed-out gate, and await asynchronous project conflict dialogs.

- [ ] Confirm the audit uses waitForEvent('dialog') before the Save click and awaits the matching confirmation.
- [ ] Confirm Friends tests the leaderboard only when the authenticated board is rendered; otherwise it checks the visible signed-out/loading gate.
- [ ] Run the responsive audit and inspect its artifact and all remaining failures.

### Task 2: Add a regression contract for the Mathematics curriculum tree

**Files:**
- Modify: .github/scripts/responsive-ui-audit.cjs
- Modify: js/05-maths-content.js only after the test is in place.

**Interfaces:**
- Consumes: existing notesDB.maths lesson records.
- Produces: validated curriculum metadata and a testable grade/strand/sub-strand/topic/lesson hierarchy.

- [ ] Add checks that Maths is the default Notes subject, all four official strands appear, each grade is separately selectable, and a lesson opens from its hierarchy path.
- [ ] Run the check and verify it fails against the current flat topic list for the expected missing hierarchy.
- [ ] Map all three existing Maths lesson records with explicit grade, strand, one-or-more sub-strands, topic-group, and lesson metadata. Author new Mathematics lessons with the same metadata; reuse quiz questions only as practice items after checking alignment. Do not infer hierarchy from display text at runtime.
- [ ] Run the audit and verify the hierarchy contract passes.

### Task 3: Build the Mathematics curriculum navigator

**Files:**
- Modify: index.html Notes screen markup.
- Modify: js/07-app-core.js Notes state and rendering.
- Modify: css/app.css Notes layout and responsive styles.

**Interfaces:**
- Consumes: validated curriculum tree from Task 2.
- Produces: accessible grade → strand → sub-strand → topic → lesson navigation and stable reader selection.

- [ ] Add a failing browser check for grade/strand/sub-strand/topic/lesson navigation and breadcrumb state.
- [ ] Implement the hierarchy using semantic buttons/links and accessible selected states.
- [ ] Keep the lesson reader as the main focus; on mobile use compact navigation panels that expand only when needed.
- [ ] Verify 320px, 360px, 390px, 430px, tablet, and desktop layouts.

### Task 4: Rebuild the Mathematics lesson experience

**Files:**
- Modify: js/05-maths-content.js
- Modify: js/07-app-core.js
- Modify: css/app.css

**Interfaces:**
- Consumes: selected Mathematics lesson and its curriculum metadata.
- Produces: structured lesson sections with objectives, explanation, examples, practice, recap, glossary terms, and BECE alignment metadata.

- [ ] Add tests for the lesson structure and interactive elements.
- [ ] Expand the first Mathematics unit to a complete beginner-to-advanced learning sequence, using NaCCA indicators and BECE question styles as alignment references.
- [ ] Include worked solutions, misconception checks, and appropriate visual/interactive models.
- [ ] Verify content accuracy and lesson rendering before moving to the next unit.

### Task 5: Preserve study tools, progress, search, and offline behavior

**Files:**
- Modify: js/07-app-core.js
- Modify: js/04-learning-insights.js only if required by existing persistence contracts.
- Modify: js/09-app-enhancements.js only if required for Notes interactions.
- Modify: .github/scripts/responsive-ui-audit.cjs

**Interfaces:**
- Consumes: existing saved study state and selected curriculum identifiers.
- Produces: stable bookmarks, revision lists, personal notes/highlights, reminders, search, and offline lesson access.

- [ ] Add regression checks proving saved progress survives grade/strand/topic navigation and a reload.
- [ ] Implement exact lesson-position restoration and curriculum-aware search/filtering.
- [ ] Verify offline access using the app's existing cache strategy.
- [ ] Run the full regression suite and inspect the final screenshots.

## Delivery Gate

A task is complete only when its focused test passes and the full relevant regression suite is rerun. The branch remains a draft; no production publish or merge without explicit approval and isolated test-backend confirmation.
