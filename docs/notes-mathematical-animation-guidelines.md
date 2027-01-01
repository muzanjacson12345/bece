# BECE Hub Notes — Mathematical Motion & Answer Animation Guidelines

> **AI handoff: read this document before designing or implementing mathematical answer reveals, worked-solution transitions, or lesson animations.**
> Status: user-directed implementation specification. Implementation is authorised on an isolated test branch only; no production merge or deployment is authorised.

## 1. The intended experience

Mathematical animation must show the learner **what changes, where it changes, and why**. It must make the mathematical reasoning visible through the movement of the actual numbers and symbols in the equation.

The desired interaction is a carefully staged demonstration, not a decorative animation and not a final answer popping into view.

The user explicitly rejected an inline expanding panel for answer explanations. When a learner asks to reveal/check an answer, the experience should navigate to a **dedicated new solution page/screen**. The explanation must happen on that page, not inside an inline panel, toast, or modal.

The animation should feel delicate, polished, smooth, and thoughtfully paced. It should give the learner time to follow each meaningful change. Do not rush it, but do not make the learner wait unnecessarily either. Provide pause/continue, replay, and skip controls as appropriate.

## 2. Canonical example and exact storyboard

Use this example to understand the required choreography:

`1/3 = 2/?`

In the actual interface, both fractions must be displayed as properly typeset stacked fractions: numerator above denominator with a horizontal bar. Do not use slash-style fraction text.

### Starting practice state

The learner sees the original question clearly, with the missing denominator represented by a visible answer slot:

`\frac{1}{3} = \frac{2}{\square}`

The learner selects **Show solution** or requests feedback that opens the worked solution. Preserve the exact question and their selected answer. Do not silently reset their attempt.

### Stage 0 — Navigate to a dedicated solution page

- Transition to a new solution screen within the app's navigation, preserving the ability to go back to the question.
- Do not expand an inline card beneath the question. Do not use a modal or toast as the main explanation.
- The new screen should have a restrained page transition (for example, a soft cross-fade with a small directional movement). Avoid a dramatic zoom or a long decorative transition.
- After the transition, place the original equation prominently in the main learning area. Keep it large, centred, and legible on a phone.
- Show a short cue such as **Let's solve it step by step**. Do not crowd the equation with several cards or explanatory labels.

### Stage 1 — Establish how the numerator changed

- Draw attention to the numerator `1` in the original fraction and the known numerator `2` in the target fraction.
- Visually connect these two positions with a subtle guide, travelling marker, or directional link.
- Reveal the multiplier `× 2` beside the numerator relationship. The learner should be able to follow that `1 × 2` produces the given `2`.
- Keep the right-hand numerator `2` in its correct position. The motion should clarify the relationship, not make the equation jump around.
- Let this step settle briefly before moving to the denominator.

### Stage 2 — Move the original denominator into the missing slot

- Highlight the denominator `3` in the original fraction.
- Animate a visual copy of that `3` travelling from its original denominator position into the question-mark/empty denominator slot of the target fraction.
- The movement must visibly connect the source `3` to the exact place where the missing denominator belongs. Do not merely show a new `3` appearing somewhere else.
- Keep the original fraction intact. The travelling object can be a visual duplicate so the left-hand fraction remains mathematically readable.
- When the `3` arrives, let it settle in the target denominator position as the starting value for the calculation.

### Stage 3 — Place the multiplier beside the denominator

- Bring the same multiplier `× 2` into view beside the travelling/arrived `3`.
- The visual should now read clearly as the denominator calculation `3 × 2`, positioned close to the target denominator slot.
- Do not hide the multiplication symbol inside prose or a distant explanation card. It should be visibly attached to the number it operates on.
- Pause briefly so the learner can understand that the denominator receives the same multiplier as the numerator.

### Stage 4 — Combine the calculation and place the answer

- Gently bring the `3` and `× 2` together, showing that they form one calculation.
- Resolve the calculation into `6`. The visual change should make it clear that `3 × 2 = 6`; do not use a confusing morph that makes the number appear to change arbitrarily.
- Animate the resulting `6` into the target denominator slot, replacing the temporary `3`/empty-slot state.
- Let the `6` settle into the correct baseline and spacing under the fraction bar. It should look typeset as part of the fraction, not like a floating sticker.

### Stage 5 — Hold the completed equation and explain why

The final equation should now be clearly visible:

`\frac{1}{3} = \frac{2}{6}`

- Give the completed equation a subtle emphasis, then leave it still. Do not keep pulsing or moving it.
- Briefly show the two matching operations: the numerator was multiplied by `2`, and the denominator was also multiplied by `2`.
- Explain in plain language that multiplying the numerator and denominator by the same non-zero number preserves the fraction's value.
- Where useful, show the mathematical identity as a properly typeset equation:

`\frac{1}{3} \times \frac{2}{2} = \frac{2}{6}`

- If a visual fraction model is included, it must accurately show why one third and two sixths represent the same amount. It should support the equation rather than compete with it.

## 3. Motion language

### Overall feel

- Calm, precise, responsive, and refined.
- Use smooth easing with gentle acceleration/deceleration.
- Use movement with a clear source and destination. The learner should be able to track the number as it travels.
- Allow short pauses between conceptual steps. A pause is useful when it gives the learner time to register a mathematical relationship.
- Use restrained scale or opacity changes only to support focus and arrival.
- Keep the final result stable and readable.

### Timing guidance for this example

These are preview starting points, not fixed timings for every lesson:

| Moment | Starting duration |
|---|---:|
| Navigate to solution screen | 240–360 ms |
| Highlight/connect numerator relationship | 450–650 ms |
| Pause to register numerator multiplier | 450–700 ms |
| Move denominator `3` to answer slot | 550–800 ms |
| Settle the `3` in its position | 180–280 ms |
| Reveal `× 2` next to the `3` | 350–500 ms |
| Pause to read `3 × 2` | 450–700 ms |
| Bring calculation together and resolve to `6` | 550–800 ms |
| Settle `6` in the fraction | 250–400 ms |
| Emphasise and hold the completed equation | 700–1,000 ms |

The whole automatic sequence will often take roughly 5–7 seconds, depending on pauses and reading complexity. The learner must be able to pause or move step by step; never rely on timing alone to communicate an important idea.

### What to animate

Prioritise:
1. The original mathematical values and their relationships.
2. A number travelling from its source position to its destination.
3. The operator appearing next to the number it affects.
4. The calculation resolving into its result.
5. The final equation settling into a clear, stable state.

Do not animate every heading, paragraph, icon, border, background, or decorative object. Decorative motion must never compete with the mathematical action.

## 4. Page structure and learner controls

The solution screen should contain:
- a clear back action to the original question;
- a concise page title;
- the equation as the main focal point;
- the animated mathematical workspace;
- only the explanatory text needed for the current step;
- controls for **Pause/Continue**, **Replay**, **Next step** (or equivalent step-through), and **Skip animation**;
- a concise explanation after the final result.

The learner should be able to follow the sequence at their own pace. Automatic playback is acceptable as the initial demonstration, but it must not be the only way to understand the solution. Preserve the learner's question state and answer when navigating back.

Do not turn this into a dashboard of multiple mini-cards. The equation and its transformation should own the screen.

## 5. Mathematical typography

- Use semantic MathML or a reliable math renderer for proper fractions, superscripts, roots, aligned equations, and other notation.
- A fraction must show the numerator above the denominator with a horizontal fraction bar.
- Keep equations visually distinct from prose when that improves comprehension.
- Never rely on slash-heavy inline text for multi-part calculations where it makes the structure hard to parse.
- Ensure the fraction bar, numerator, and denominator align correctly as numbers move and settle.
- The final result must remain correctly typeset after the animation is complete.

## 6. Accessibility, responsive layout, and technical implementation guidance

- Respect `prefers-reduced-motion: reduce`. In reduced-motion mode, present the same reasoning as calm static states or user-advanced steps. Never make the mathematical explanation unavailable.
- Provide keyboard-accessible controls, visible focus states, touch-friendly targets, and meaningful accessible names.
- Announce conceptual step changes through an appropriate polite live region for assistive technology, without repeatedly announcing every frame.
- Preserve focus sensibly when navigating to the solution page and when returning to the question.
- Use responsive positioning so travel paths remain accurate on narrow phone screens and when text size changes.
- Avoid horizontal page scrolling.
- Prefer transform and opacity for movement where suitable; avoid unnecessary layout shifts.
- Manage animation cancellation, replay, page exit, and component cleanup. Ensure the final visual state remains correct when an animation completes or is skipped.
- If using the Web Animations API, manage the animation lifecycle deliberately. MDN documents `Element.animate()`, the `finished` promise, `commitStyles()`, and cancellation patterns. If using CSS animations, ensure completed states persist and replay reliably.
- Test the sequence at narrow mobile widths, with reduced motion enabled, with keyboard/touch operation, and after pausing, replaying, skipping, or navigating back.

## 7. Anti-patterns — do not repeat these

- Do not reveal the worked solution in an inline expanding panel under the original question.
- Do not show several static calculation cards while the actual equation remains unchanged.
- Do not make the answer simply fade, pop, bounce, or scale into the blank without showing how it was calculated.
- Do not make `3` and `× 2` appear as unrelated labels. They must visibly form the calculation `3 × 2`.
- Do not make a number teleport from one position to another without a visible path or clear source/destination.
- Do not move the original denominator away and leave the source fraction broken.
- Do not let animation obscure the fraction bar, overlap other numbers, or produce incorrect intermediate layouts.
- Do not use excessive bounce, elastic overshoot, spin, confetti, glowing loops, or repeated pulsing.
- Do not make an animation so fast that the learner cannot follow the mathematical action.
- Do not make the learner wait through a long animation with no pause, skip, or step-through option.
- Do not use animation instead of a proper mathematical explanation.

## 8. Acceptance checklist for future previews

A preview of a mathematical answer reveal is not ready for review until all are true:

- [ ] The answer opens on a dedicated solution page/screen.
- [ ] The original question is preserved and displayed with stacked fractions.
- [ ] The numerator relationship and multiplier are made visible.
- [ ] The original denominator visibly travels into the missing denominator position.
- [ ] The multiplier appears beside the denominator, visibly forming the calculation.
- [ ] The multiplication resolves into the correct result and the result travels/settles into the fraction.
- [ ] The completed equation is correct, properly typeset, and stable.
- [ ] The explanation tells the learner why the fraction's value remains unchanged.
- [ ] Timing is gentle and readable, with pauses between conceptual steps.
- [ ] The learner can pause/continue, replay, advance steps, and skip as appropriate.
- [ ] Reduced-motion and assistive-technology experiences retain the same information.
- [ ] The experience works on a narrow phone screen.
- [ ] The result remains correct after replay, skip, or navigation away/back.

## 9. Technical references

Use current documentation when implementing:
- MDN — `Element.animate()`: https://developer.mozilla.org/en-US/docs/Web/API/Element/animate
- MDN — `Animation.commitStyles()`: https://developer.mozilla.org/en-US/docs/Web/API/Animation/commitStyles
- MDN — `prefers-reduced-motion`: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- MDN — MathML `<mfrac>`: https://developer.mozilla.org/en-US/docs/Web/MathML/Reference/Element/mfrac
- WCAG 2.2 — Reflow: https://www.w3.org/WAI/WCAG22/Understanding/reflow.html

**Scope reminder:** This is a design specification and preview guide. Do not change BECE Hub application code, Firebase data, branches used for deployment, or deployed sites unless the user explicitly approves implementation.
