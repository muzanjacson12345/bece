# Bug Reporting Firestore rules tests

These tests run against the local Firestore Emulator using the root Firestore rules.

The demo project ID is intentionally separate from the production BECE Hub Firebase project. The test suite does not need a production service-account credential and does not create or modify production reports, attachments, users, or staff sessions.

Run locally from the repository root:

    npm install --prefix firestore-tests --no-package-lock
    npm run --prefix firestore-tests test:rules

The suite covers private report ownership, private-first publication, public projections/comments, Owner-only assignments, selected team access, private staff notes, attachment access and the 15-image limit, reopening approval, recipient-only notifications, assigned-user screenshot access, and Owner-managed Screenshot Studio templates.
