# BECE Hub tester preview — setup notes

This branch and the Cloudflare Pages project are for isolated tester access only.

## Current safety state

- The page displays a **TEST PREVIEW · TEST DATA ONLY** banner.
- Firebase configuration is intentionally blank. The app must not connect until a separate Firebase test project is configured.
- The production Usage Monitor and Gems API URLs are blank in this preview.
- GitHub bug-report synchronisation is disabled in this preview until a dedicated test Worker is configured.
- Do not merge this branch into `main`. The ordinary release PR remains separate.

## Required tester backend setup

1. Create a new Firebase project dedicated to BECE Hub testing. Do not reuse `bece-hub-d9ad5`.
2. Register a Web App in that project and copy its Firebase web configuration into `FIREBASE_CONFIG` in `js/08-app-module.js` on this branch only.
3. Enable Firebase Authentication's Anonymous provider (the app currently signs in anonymously).
4. Create the Cloud Firestore database.
5. Publish this branch's `firestore.rules` to the test project. Deploy `firestore.indexes.json` to the same project and confirm required indexes are Enabled.
6. Create a dedicated test-only service account in the test project with the minimum Firestore access required by the test Worker. Add its JSON key as the encrypted `GOOGLE_SERVICE_ACCOUNT_JSON` secret on the separate test Worker. Never commit or paste that key into chat.
7. Configure and deploy the separate Worker using the test Firebase project ID. Do not point it at production.
8. Keep GitHub issue creation disabled initially; the test Worker can still publish public reports inside the isolated BECE Hub test project without a GitHub token.

## Tester rules

- Use fresh tester accounts and test-only information.
- Do not enter real personal information or upload screenshots containing private details.
- Do not run legacy screenshot migration or use production accounts.
- Keep this preview separate from the production GitHub Pages app and the release PR.
