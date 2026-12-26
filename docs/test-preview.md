# BECE Hub branch preview

## Purpose

Review the restored Notes interface and other feature-branch work before anything is merged into `main`.

## Backend connection

This preview uses the existing BECE Hub backend configuration:

- Firebase project: `bece-hub-d9ad5`
- Existing Gems and Bug Reporting Worker endpoints from the app configuration

**This is not a backend-isolated test environment.** Firebase-backed actions in this preview use the same project and records as the live app. Account/profile changes, Gems, bug reports, and other server-backed operations may affect real app data.

Use the preview mainly to inspect the interface and navigation. Do not use reset, delete, or test-write actions against real player records. Isolated backend testing requires a separate Firebase project and matching test services.

## Preview URL

Open the feature-branch preview without the old `?bece-preview=1` parameter:

`https://feature-bug-reporting-centre.bece-hub-test-preview.pages.dev/#/notes`

Firebase and the existing Worker endpoints are enabled by default.

## Deployment safety

- Keep `main` as the hosting project's production branch.
- Keep this work on the feature branch / preview deployment until reviewed.
- Do not merge the feature branch or publish it to the production site as part of preview testing.
- No Firebase data migration or reset is part of this rollback.
