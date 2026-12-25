# BECE Hub test preview

## Purpose

Use a branch preview to review the Notes interface before anything is merged into `main`.

## Safe preview URL

After the repository is connected to a preview host, open its non-production branch URL with:

```text
/?bece-preview=1#/notes
```

The `bece-preview=1` flag enables the visible **TEST PREVIEW** banner and disables production Firebase initialization and the production Gems/Bug Workers.

## What can be tested

- Notes navigation, curriculum levels, strands, sub-strands, topic groups and lessons.
- Lesson reading layout, glossary disclosures, objectives and common-mistake guidance.
- Search, responsive layout and local interface interactions.

## What is intentionally unavailable

- Firebase sign-in and Firestore reads/writes.
- Player profiles, friends, duels, Gems, bug-report submission and other server-backed features.
- Any test that requires a real account or production data.

Changes made in this preview stay in that browser's local storage. They do not update player records or the live app.

## Deployment safety

- Keep `main` as the hosting project's production branch.
- Use the feature branch / pull request deployment as the preview.
- Do not use the GitHub Pages production deployment workflow to publish a feature branch.
- Do not add production Firebase or Worker credentials to preview environment variables.
- A fully interactive backend test requires a separate Firebase test project and matching test services; do not point a preview at the production project.
