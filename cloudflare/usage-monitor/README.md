# BECE Hub Usage Monitor

This Worker provides the protected `GET /usage` endpoint used by the Owner infrastructure panel.

## Deployment

Deploy this directory with Wrangler:

```sh
npx wrangler deploy
```

The existing Worker must retain these secret bindings:

- `APP_ORIGIN`
- `CF_ACCOUNT_ID`
- `CF_API_TOKEN`
- `FIREBASE_API_KEY`

`FIREBASE_PROJECT_ID` is configured as a plain-text variable in `wrangler.toml`.

The Worker verifies the Firebase identity and current Owner session before querying Cloudflare Analytics. Diagnostic responses expose only a short error code and upstream HTTP status; they never return API tokens, Firebase ID tokens, response bodies, or account credentials.
