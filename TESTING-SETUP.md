# BECE Hub tester preview — setup and safety notes

## Tester website

Use the separate Cloudflare Pages site:

- https://bece-hub-test-preview.pages.dev

The banner marks it as a test preview. It is a separate website deployment from the live GitHub Pages site.

## Backend connection

This tester version intentionally uses the existing production Firebase project `bece-hub-d9ad5`, the production Gems/Bug API Worker and the existing Usage Monitor Worker, as explicitly authorised by the project owner.

**This is not an isolated database.** Test account records, test bug reports, screenshots and any other data created through this URL are written to the real BECE Hub backend.

## Tester rules

1. Start with a fresh browser session/account. The app currently signs in using Firebase Anonymous Authentication; do not sign in using or test with an existing player's account.
2. Use obvious test-only display names/details where the app permits it (for example, `TESTER - Device - Date`).
3. Do not enter real personal information, passwords, contact details or upload screenshots containing private information.
4. Keep reports private unless the tester is deliberately testing the public-report flow. Public reports may appear on the public BECE Hub board and create public GitHub issue-tracking metadata.
5. Do not use the Owner account for ordinary testing. Use ordinary fresh test accounts. Privileged staff testing should be performed only by the project Owner using a controlled staff test session.
6. Do not use account reset, delete-account, bulk actions, or other destructive actions on any existing player account.
7. Do not run the legacy screenshot migration or rollback tools during tester sessions.
8. Test screenshots and reports will remain in the real backend until reviewed and deliberately cleaned up by the Owner.

## Branch separation

All tester-only website changes are on `test/bug-reporting-centre-preview`. Do not merge this branch into `main`. The normal feature PR #46 remains separate and in draft.
