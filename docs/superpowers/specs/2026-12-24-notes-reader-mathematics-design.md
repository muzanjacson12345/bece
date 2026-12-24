# Notes Reader and Mathematics Pilot — Design

- Date: 2026-12-24
- Status: Approved for implementation by the owner on 2026-12-24
- Repository: muzanjacson12345/bece
- Base commit: 27fa8aa3613223d265470b7740cfe3e74f20dd01
- Working branch: test/bug-reporting-centre-preview
- Scope: Dashboard finishing polish, a shared Notes reader and safe typed content renderer, and the first JHS 1 Mathematics content pilot.

## 1. Intent

Turn the new Notes dashboard into a real learning journey, beginning with Mathematics. A learner should be able to select JHS 1, explore the complete official Mathematics strand map, open a verified first lesson, understand large numbers through carefully paced explanations and worked examples, manipulate a place-value model, and check understanding before leaving the reader.

The experience must be engaging and accessible on small Android screens without becoming visually crowded. It must remain part of the existing BECE Hub rather than replacing its app shell.

## 2. Fixed decisions and scope

- Keep the eight initial Notes subjects and the JHS 1, JHS 2 and JHS 3 level choices already approved.
- Mathematics is the first subject to receive Notes content. Its curriculum map may be visible while lesson content is being prepared; no lesson is marked published until its complete package, answer key, interactions, and curriculum alignment pass review.
- Show all four official Basic 7 Mathematics strands and their Basic 7 sub-strands immediately. The exact official strand names are Number, Algebra, Geometry and Measurement, and Handling Data. Use the source labels as published; do not silently rename them.
- The official Basic 7 sub-strands are:
  - Number: Number and Numeration Systems; Number Operations; Fractions, Decimals and Percentages; Number: Ratios and Proportion.
  - Algebra: Patterns and Relations; Algebraic Expressions; Variables and Equations.
  - Geometry and Measurement: Shape and Space; Measurement; Position and Transformation.
  - Handling Data: Data; Chance or Probability.
- The first lesson candidate is JHS 1 → Number → Number and Numeration Systems → Place Value and Large Numbers. The map records its source audit while the unit remains in preparation; publish it only after the completed lesson is validated and reviewed.
- Align the first lesson to NaCCA content standard B7.1.1.1 and the first indicator B7.1.1.1.1. Keep the standard and indicator identifiers in the content metadata. Explain the difference between official curriculum labels and BECE Hub's learner-friendly lesson titles.
- All other Mathematics sub-strands/topics must be visibly marked as in preparation; never imply they are completed or available.
- Other subjects and JHS 2/JHS 3 remain honest empty/preparation states. Do not invent curriculum content or learner progress.
- Preserve the existing Notes route, Essays Workshop, global router, authentication, quiz/question banks, profiles, achievements, rewards, bug reports, Screenshot Studio, theme system and PWA behavior.
- No Firestore rules, Firebase configuration, production data, production branch, production deployment, or paid service changes.
- Reader settings, bookmarks and local annotations in this phase are stored only in the existing namespaced local Notes storage. Do not write learner Notes data to Firebase.
- This milestone is a reader and a single Mathematics pilot, not the complete activity/assessment, mastery, download/sync or content-authoring platform.

## 3. Curriculum grounding and first lesson

Use the official NaCCA Mathematics Common Core Programme curriculum for JHS1 (B7) through JHS3 (B9), published September 2020, as the first source of truth. Its Basic 7 structure lists the four strands and their sub-strands. Standard B7.1.1.1 covers using place value to express base-ten quantities and rounding to specified decimal places and significant figures. Indicator B7.1.1.1.1 addresses modelling quantities greater than one billion with graph sheets, isometric paper and multi-base blocks.

The first lesson focuses on understanding and representing large base-ten numbers. Use original examples and explanatory wording; do not reproduce the curriculum's worked exemplars verbatim. A concrete model may explain powers of ten and show how groups of equal-value base-ten blocks combine to make larger quantities. The learner should be able to identify a digit's place, state its value, read/write a large number, and express a number in expanded form. Rounding and significant figures remain future lessons under the same content standard; do not imply that this first lesson fully covers the entire standard.

Record the source in the content pack with:
- Issuer: National Council for Curriculum and Assessment (NaCCA), Ministry of Education, Ghana.
- Document: Mathematics Common Core Programme Curriculum for JHS1 (B7)–JHS3 (B9).
- Edition: September 2020.
- URL: https://nacca.gov.gh/wp-content/uploads/2023/06/MATHEMATICS.pdf
- Curriculum references: B7.1.1.1 and B7.1.1.1.1.

The WAEC Ghana 2024 BECE Guidelines, Scheme and Structure may be retained as a separate assessment-alignment source for later work. It describes the 2024 Mathematics exam format; do not present that 2024 edition as proof of an updated 2026 exam format, and do not build the full exam engine in this milestone.

## 4. Approaches considered

### A. Native modular JavaScript, typed content blocks and MathML — selected

Build on the existing vanilla JavaScript and CSS structure. Add small modules under the existing BECE.Notes namespace, pass dependencies explicitly, create DOM nodes with textContent, and render mathematical expressions from a restricted MathML node schema. Use the browser's native MathML support with an adjacent readable text alternative. Keep lesson packages separate from renderer code.

Benefits: works with the app's architecture, avoids a new runtime dependency, can be cached with the existing PWA shell, allows strict content validation and avoids HTML-string injection. Costs: the supported MathML node set must stay deliberately small and be tested on the supported browsers.

### B. MathJax loaded from a CDN

Rejected for this milestone because an external runtime fetch creates an avoidable network and offline dependency. It also adds a library lifecycle to manage in dynamic lesson content. Context7 documentation was consulted; native MathML with an accessible text alternative is sufficient for the pilot expressions. Revisit a locally bundled math typesetter only if future content needs exceed the native renderer.

### C. Lesson bodies stored as trusted HTML strings

Rejected because it mixes content and presentation, expands the injection surface, makes validation and accessibility harder, and ties every lesson to DOM markup. No content block may execute code or contain arbitrary HTML.

## 5. User experience

### Dashboard

- Keep the current dashboard visual system, subject selection and JHS selector.
- Fix the narrow-screen Mathematics title wrapping mid-word. Retain two-column phone cards where they fit; permit a clean, deliberate stacked layout at the smallest width if needed rather than shrinking text until it becomes difficult to read.
- Add a real route into the Mathematics curriculum map only when the selected subject and level have a verified map. Other subjects continue to show a truthful preparation state.
- Preserve light, dark and auto themes.

### Mathematics curriculum view

Show the four strands as clear, touch-friendly cards or expandable sections. Opening a strand reveals its official Basic 7 sub-strands and their availability. The Number → Number and Numeration Systems group shows the published Place Value and Large Numbers lesson. All other sub-strands use a compact “In preparation” state and cannot open an empty reader. Provide visible breadcrumbs/back navigation to subject selection.

### Reader

- A focused, full-width mobile-first reading surface with a clear title, JHS/strand/sub-strand metadata, curriculum code and estimated reading time.
- A compact top bar with Back, contents navigation and text-size controls. Avoid crowded toolbars.
- A progress indicator based on sections reached/read, not a fake mastery percentage.
- A collapsible contents navigator with real section anchors.
- Previous/next lesson controls only when an adjacent published lesson exists; otherwise explain that the next lesson is being prepared.
- Bookmark control and local annotation per lesson/section. Saving or removal gives visible status feedback.
- A small number of consistent content-block treatments: explanation, key idea, worked example, visual/table, mathematical expression, interactive exploration, and formative check.
- Keyboard and touch operation, visible focus, proper headings/landmarks, accessible names, live feedback where needed, zoom-safe layout, high contrast in both themes, and reduced-motion support.

### Mathematics interactions

1. Place Value Explorer: render the digits of an illustrative large number as accessible buttons. Selecting any digit updates its place name and numerical value, highlights the corresponding column in a place-value chart, and announces the result. Provide keyboard access and a meaningful text explanation.
2. Quick Check: a short formative question with answer choices, retry/change-answer behavior before revealing feedback, and a clear explanation after submission. It is not a scored BECE mock and must not award gems, coins or EXP.
3. Worked examples use original values and show reasoning step by step. No interaction may imply official grading or a full mastery assessment.

## 6. Content and rendering contracts

Lesson packages are data, not markup. Each published package has a schema version, stable IDs, subject and level IDs, a content version, source/provenance records, curriculum references, publication status, title, summary, outcomes, sections, and typed blocks.

The content validator rejects unknown block types, missing IDs/titles, duplicate section/block IDs, malformed MathML trees, unsafe attributes, arbitrary HTML/script fields, unknown activity types and broken references. It returns structured errors and never throws into the learner-facing renderer.

The renderer uses DOM APIs and textContent for prose. Its MathML support is an explicit allowlist of elements and no event handlers or arbitrary attributes. Every expression includes a plain-language or linear-text alternative. Tables use semantic table markup. Images/diagrams require meaningful alternative text and local assets; no remote dependency is required for the first lesson.

The Place Value Explorer is a registered, allowlisted activity, not executable content data. The lesson remains unavailable to learners until the final content package and all activity answer states pass review. It receives only validated parameters and reports interactions through local callbacks.

## 7. Reader state and privacy

Use versioned keys inside the existing bece.notes.v1 namespace. Store:
- reader font-size preference,
- bookmarked lesson IDs,
- optional local annotation text anchored to lesson/section IDs,
- last-read section/position and a read timestamp.

Do not persist answer data, personal identifiers or profile data in this phase. Do not sync to Firebase. Handle blocked, full or malformed localStorage gracefully with the existing in-memory fallback. Do not store raw HTML or executable content.

## 8. Implementation boundaries

Keep the current router and Notes lifecycle. Add the reader/curriculum experience as Notes-owned modules, using one integration point in the existing app core. Do not create a competing route system.

Expected new modules are:
- notes curriculum view / navigation,
- typed lesson schema and validator,
- safe content renderer and MathML renderer,
- reader view and reader-state adapter,
- allowlisted Mathematics activity renderer,
- one Mathematics JHS1 content package.

Extend the existing Notes test suite and responsive Playwright audit. Update the service-worker cache version and add the new local files to its asset list, but preserve the existing cache activation cleanup statement exactly. No external JS library is added.

## 9. Quality gates

- Tests-first for every behavior change: observe RED for the new regression, then GREEN after the smallest implementation.
- Validate all lesson packages before rendering. Invalid content displays an intentional fallback and never a blank page.
- Verify dashboard, curriculum view, reader and Maths interaction on 320px, 360px, 390px, 430px, tablet and desktop widths.
- Verify direct load/refresh of #/notes, in-app reader open/back, Essays route and return, browser back/forward, theme modes, keyboard navigation, and local preference persistence.
- Verify no horizontal overflow, hidden controls, clipped content, unlabelled controls, console errors or new Firebase writes.
- Run the full Notes Node test suite, all existing JavaScript syntax checks, bug-report guardrails, Firestore authorization emulator tests, and the five-repeat responsive audit. Preserve known transient Firebase listener request noise separately; do not claim zero network errors if it remains.
- Self-review the whole branch because no independent reviewer subagent is available in this environment; state this limitation honestly.
- Deploy only to bece-hub-test-preview after confirming the target and commit. Verify the exact deployed commit and preview URL. Do not publish to production.

## 10. Later work intentionally deferred

- Full assessments and BECE mock-exam experience.
- Full question-bank integration and assessment analytics.
- Progress/mastery algorithm, achievements and reward integrations.
- Complete JHS1 Mathematics curriculum and every other Mathematics level/subject.
- IndexedDB content packages, download manager, offline guarantees and cloud sync.
- Internal curriculum authoring/CMS and multi-person approval workflow.
