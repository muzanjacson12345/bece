# BECE Hub Notes — Learning Experience Direction

> **AI handoff: read this before proposing, designing, or changing the Notes learning experience.**  
> Status: approved implementation direction. The user explicitly authorised implementation in an isolated test branch on 2026-12-27. This does not authorise merging to main, production deployment, or live data changes.

## Purpose

BECE Hub Notes should help JHS learners genuinely understand Mathematics and feel motivated to continue learning. It must be more than a digital textbook with decorative cards, and more than a game with lessons attached.

The goal is **valuable, confident learning**: curiosity, active thinking, clear explanations, meaningful practice, useful feedback, and durable understanding. Do not optimise for screen time or superficial interaction.

## Approved learning approach

Use **guided discovery** as the foundation, borrowing purposeful interaction and real-world contexts where they genuinely help:

1. **Hook — create curiosity.** Open with a useful question, puzzle, surprising observation, or real-life situation that makes the topic matter.
2. **Discover — let the learner investigate.** Invite a prediction, comparison, manipulation, or small experiment before giving away the whole explanation.
3. **Explain — make the idea click.** Explain in clear, learner-friendly language. Connect the context, visual model, and mathematical notation.
4. **Demonstrate — show the reasoning.** Give a worked example with visible, numbered steps and explain why each step is valid.
5. **Learner's turn — practise with support.** Offer meaningful questions, optional graduated hints, retry opportunities, and feedback that explains the reasoning.
6. **Challenge — transfer understanding.** Present a fresh or slightly less familiar problem that requires applying the concept, not merely copying the worked example.
7. **Takeaway — consolidate and remember.** Recap the important ideas, address common mistakes, and use a brief retrieval activity. Revisit key ideas through spaced revision later.

This is a **teaching rhythm, not a rigid seven-screen template**. Choose the sequence, length, and interaction type that best teach the particular topic. Avoid making every lesson feel structurally identical.

## Learning principles

- Learners should actively think, predict, explain, compare, solve, and reflect—not only scroll and read.
- Use visual representations purposefully. Connect concrete or everyday contexts, visual models, verbal explanations, and symbols when that connection clarifies the mathematics.
- A diagram must explain a mathematical relationship. It must be accurate, labelled, readable on a phone, and accompanied by the explanation needed to interpret it. Do not use decorative or misleading visuals.
- Worked examples should expose reasoning, not just show steps or final answers.
- Give hints in stages so students can still think for themselves. Offer support without abandoning them or revealing everything immediately.
- Feedback should explain why an answer works or does not work, and help the learner decide what to do next.
- Make challenge achievable but meaningful. Support productive struggle rather than making everything trivial.
- Support learner autonomy: let students choose when to reveal a hint, revisit an explanation, or try another question. Recommended learning order must not become a blocking prerequisite.
- Build competence with honest progress signals, understandable milestones, and opportunities to notice improvement.
- Use retrieval practice and spaced revision to help learners remember beyond the current session.
- Gems, points, badges, and animations may complement learning, but must never replace meaningful learning or become the main motivation.

## Visual and interaction direction

The visual identity should feel polished, lively, expressive, and intentionally designed for learning—not like a generic AI-generated dashboard.

- **Mobile-first:** design for a narrow phone viewport first; do not shrink a desktop layout to fit.
- Use expressive but disciplined typography, strong hierarchy, comfortable reading widths, generous spacing, and clear section transitions.
- Vary the composition according to the teaching moment. Use cards only when they provide real grouping; do not put every paragraph, example, or activity in a card.
- Use colour to communicate meaning and guide attention, not as decoration on every surface.
- Give mathematical models and important demonstrations room to breathe.
- Use purposeful illustrations, diagrams, manipulatives, and interactive models where they improve understanding.
- Use subtle motion for meaningful state changes and feedback. Avoid gratuitous animation, visual noise, and distracting effects.
- Make every control touch-friendly, clearly labelled, keyboard-accessible where applicable, and understandable without colour alone.
- Reflow content on small screens. Avoid page-level horizontal scrolling except where a genuinely two-dimensional object requires it and has an accessible alternative.
- Keep dark/light theme support consistent with the wider app.

## A useful lesson quality test

A lesson preview should be reviewed against all of these questions:

1. **Interest:** Does the opening make the learner curious?
2. **Clarity:** Can a learner understand the idea without guessing?
3. **Participation:** Does the learner actively think or do something meaningful?
4. **Mathematical integrity:** Are the examples, visuals, labels, calculations, and explanations correct?
5. **Representation:** Does the lesson connect a context, visual model, and mathematical symbols when useful?
6. **Variety:** Does the experience change naturally between explanation, exploration, demonstration, and practice?
7. **Feedback:** Does the learner understand why an answer is right or wrong?
8. **Confidence:** Does the learner have appropriate help and a visible sense of progress?
9. **Transfer:** Can the learner apply the idea to a new problem?
10. **Retention:** Does the lesson support remembering and revisiting the important ideas?
11. **Mobile usability:** Is the whole experience comfortable to read and operate on a phone?
12. **Visual quality:** Does it feel coherent, polished, and engaging without clutter?

A lesson that looks attractive but fails to teach clearly does not pass. A lesson that is educationally correct but visually monotonous and tiring does not pass either.

## Existing Notes product constraints to preserve

- Navigation hierarchy: **Class/Level → Subject → Strand → Topic → Subtopic → Lesson → Part → Section → Activity**.
- Class/level selection comes before subject selection.
- Only completed subjects should appear. At the current stage, Mathematics is the only completed/visible subject.
- Preserve the approved card-based Notes dashboard and its navigation rather than replacing it with a generic list.
- Mathematics content must align with the Ghana NaCCA curriculum and BECE needs.
- Keep lesson content accurate, age-appropriate, readable, and useful for JHS learners.
- Preserve offline-friendly behaviour and existing learner progress when implementation is eventually approved.
- Do not introduce Ga into Notes; it was explicitly excluded from this Notes scope.

## Explicit non-goals and anti-patterns

Do not:
- turn every lesson into a sequence of identical cards;
- make the experience a passive wall of text or a conventional digital textbook;
- add interactions merely to make the page look busy;
- use illustrations that are mathematically inaccurate or do not teach anything;
- turn every concept into a story when a story adds no value;
- make every section a quiz or game;
- rely on points, gems, streaks, or badges as the primary reason to continue;
- overload a phone screen with tables, tiny labels, side-by-side columns, or oversized controls;
- use motion or visual effects that distract from the lesson;
- optimise for time spent on screen instead of learning value.

## Scope and approval boundary

Implementation scope (2026-12-27): the user explicitly requested updating the actual Notes app. Implement only Notes, on the isolated feature branch created for this work. Do not merge to main or deploy production. Do not write to Firebase or modify existing learner data. Use the test-site preview for visual QA only; the test site shares the production Firebase backend.

## Research and design tooling

Use Superpowers brainstorming to clarify and review substantial design decisions before implementation. Use Context7 for current technical documentation when working with web-platform or library APIs. Research about learning should be grounded in educational sources (for example, EEF, IES/What Works Clearinghouse, NCTM, and peer-reviewed learning-science reviews), not inferred from frontend documentation.

The name **“PapaOS”** did not match a connected tool or installed skill in the checked environment. Do not claim to have used it or silently substitute another product; ask the user to clarify the name if it becomes necessary.

## Detailed mathematical animation specification

Before designing a worked-solution reveal or math animation, read [Mathematical Motion & Answer Animation Guidelines](notes-mathematical-animation-guidelines.md). This is the authoritative, user-directed choreography for answer reveals: navigate to a dedicated solution page, animate the numerator relationship, move the original denominator into the missing slot, place the multiplier beside it, combine the calculation into the result, and settle the fully typeset equation. Do not replace this with an inline panel or a simple answer pop-in.

## Research starting points

These are useful starting points for future assistants; check that links and guidance remain current when doing further research.

- Education Endowment Foundation, *Improving Mathematics in Key Stages 2 and 3*: https://educationendowmentfoundation.org.uk/education-evidence/guidance-reports/maths-ks-2-3
- What Works Clearinghouse, practice guides and evidence resources: https://ies.ed.gov/ncee/wwc/
- National Council of Teachers of Mathematics, effective teaching practices: https://www.nctm.org/
- Mayer, multimedia learning research (revisit current editions and peer-reviewed summaries rather than relying on simplified claims): https://www.cambridge.org/core/books/multimedia-learning/
- MDN Web Docs, responsive design: https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout/Responsive_Design

---

**Handoff instruction:** Start by reading this document, then inspect the current Notes implementation and the user's latest approved feedback. Continue with previews until the user explicitly approves implementation.


## Lesson depth, typography, motion, and pacing (newly approved feedback)

The user has explicitly clarified that a real lesson may take an hour or several hours. Do not force long-form lessons into short, rushed, snack-sized content. Take the time needed to teach a concept properly, with careful pacing, sufficient examples, practice, reflection, and opportunities to revisit difficult ideas. Avoid padding or unnecessary repetition; depth must remain purposeful.

### Mathematical notation
- Prefer properly typeset mathematical notation over slash-heavy inline number strings.
- Fractions must visibly stack the numerator above the denominator with a horizontal fraction bar. Use semantic MathML (for example, `<math><mfrac><mn>1</mn><mn>3</mn></mfrac></math>`) or an equivalent high-quality math renderer.
- Keep equations and calculations visually separated from surrounding prose when that improves comprehension.
- Avoid mixing many operators, numbers, and fraction expressions into ordinary sentences where the learner must mentally reconstruct the layout.
- Keep mathematical alignment, spacing, and grouping clear on narrow phone screens.

### Animation and interaction quality
- The user expects delicate, polished animations, smooth responses, and thoughtful timing throughout the learning experience.
- Animation must teach or clarify a state change. In answer reveals, visually demonstrate the mathematical reasoning or transformation, not merely pop in the final answer.
- A suitable answer-reveal sequence can progressively show the operation applied to the numerator and denominator, then reveal the resulting stacked fraction and explain why its value is unchanged.
- Use restrained easing, deliberate sequencing, and enough time for learners to notice each important step. Avoid overly fast, abrupt, bouncy, flashy, or continuous motion.
- Motion should reinforce cause and effect: the learner should see what changed, where it changed, and why.
- Preserve a clear final state after the animation finishes. Provide a way to replay the explanation and a non-motion/reduced-motion path that communicates the same information.
- Do not animate every decorative element. Prioritise the mathematical object, the learner's action, and meaningful feedback.
- Use motion as part of teaching, not as a substitute for a clear explanation.

### Preview approval
The user approved the guided-discovery direction and interactive feel, and explicitly authorised implementation of the actual Notes app on 2026-12-27. The visual and motion language must continue to be refined through repeated review and responsive UI audits before the work is considered ready.


## Implementation update — 2026-12-27

- Build the actual Notes hierarchy as retained workspace tabs: Class → Subject → Strand → Topic/Sub-strand → Subtopic → Lesson → Part → Section → Activity.
- Keep Mathematics as the only visible subject for now. Class selection precedes subjects. Show all four JHS 1 Mathematics strands immediately; only curriculum/lesson content that is genuinely ready should be actionable.
- Open each deeper selection as a retained workspace page linked to its curriculum parent. On desktop, show the visited hierarchy in the persistent sidebar and provide breadcrumbs. On phones, use a compact Back/current-location header and an Open pages bottom sheet. Never squeeze navigation labels or cause page-level horizontal overflow.
- The first Mathematics lesson remains a draft/review preview and must not be marked published as a shortcut.
- Implement and review the first lesson's first part using the exact NaCCA B7.1.1.1.1 multi-base-block exemplar: cube = 100,000; rod = 1,000,000; flat = 10,000,000; block = 100,000,000; ten blocks = one billion. Model values above one billion accurately.
- The real lesson should be deep and carefully paced, not artificially shortened. Expand the first part with guided discovery, explanation, worked models, purposeful interactions, supported practice and transfer questions.
- Repeatedly run the responsive browser audit and inspect its screenshots at phone, tablet and desktop sizes. Do not claim visual perfection without evidence.


## Responsive navigation refinement — 2026-12-27

The user approved the responsive version of the existing card-based Notes experience. Preserve the current visual identity and curriculum hierarchy; improve how learners move between levels rather than replacing the interface with a generic list.

- Desktop (wide screens): use a persistent, nested curriculum-navigation sidebar for the opened path, with the current page clearly identified. Keep the main learning content spacious and separate from navigation. Use breadcrumbs to jump to ancestors.
- Mobile and compact/tablet screens: do not display a shrinking desktop sidebar or a horizontal strip of page tabs. Use a compact Back/current-page header and a touch-friendly Open pages bottom sheet. The sheet lists retained pages and returns focus to its trigger when closed. Keep cards full-width and readable at phone widths.
- Retain page history separately from the active curriculum path. Back follows the page's parent; breadcrumbs select ancestors; Open pages switches to a previously opened page. Use ordinary links/buttons and labelled navigation landmarks, not ARIA tab semantics for page destinations.
- Keep class selection first, then subjects. Only completed subjects appear; at this stage, JHS 1 Mathematics is the only visible subject. Keep all four JHS 1 Mathematics strands visible.
- Preserve the existing curriculum data, draft publication state, reader bookmarks, annotations, font preferences, resume position, offline behavior and learner data.
- Respect reduced-motion preferences, ensure touch targets are comfortably usable, and prevent page-level horizontal overflow.
