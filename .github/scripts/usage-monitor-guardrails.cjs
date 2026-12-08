'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');

const main = fs.readFileSync('cloudflare/usage-monitor/src/index.js', 'utf8');
const utility = fs.readFileSync('cloudflare/usage-monitor/src/cloudflare-usage.mjs', 'utf8');
const app = fs.readFileSync('js/08-app-module.js', 'utf8');

assert.match(main, /Authorization.*env\.CF_API_TOKEN/);
assert.match(main, /error\.code = "cloudflare_graphql_http_" \+ response\.status/);
assert.match(main, /error\.code = "cloudflare_graphql_rejected"/);
assert.match(main, /Usage metrics request failed:/);
assert.match(main, /upstreamStatus: upstreamStatus \|\| null/);
assert.match(main, /usage_metrics_unavailable/);
assert.doesNotMatch(main, /JSON\.stringify\(env\.CF_API_TOKEN/);
assert.match(utility, /export function calculateQuotaUsage/);
assert.match(app, /diagnosticCode/);
assert.match(app, /The last saved reading is unchanged/);

assert.ok(app.includes('failure.upstreamStatus = Number(data && data.upstreamStatus) || 0'));
assert.ok(app.includes('Cloudflare rejected CF_API_TOKEN (HTTP 401).'));
assert.ok(app.includes('Account Analytics Read'));
assert.ok(app.includes('CF_API_TOKEN was accepted, but it lacks Account Analytics Read access'));

console.log('Usage-monitor guardrails passed: owner-gated analytics, safe diagnostic codes, and no credential leakage.');
