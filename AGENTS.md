# AGENTS.md — Lincoln Eats (restaurant-logger)

> **Self-maintenance rule.** If a change alters this repo's shape, stack, verification loop, or guardrails, update this file as part of the same change. This rule does not authorize creating a commit.

A decision-first AI dining concierge with a lightweight restaurant memory. The
home experience gives equal prominence to choosing where to eat now and logging
a place afterward; maps, taste history, and Dining Circles support those loops.
Keep changes conservative and preserve the existing structure.


## Shared workspace workflow

Within Nicholas's personal workspace or its linked checkouts, also read
`/Users/nicholaslincoln/dev/dev-hq/WORKFLOW.md`. Its verification/evidence,
release-identity, atomic task-link, handoff/triage and recovery rules apply.
Root AGENTS.md supplies standing authority; this app's specific safety deltas,
paused scopes and scheduled-worker restrictions remain binding. The root
senior-dev review-branch exception does not grant commits/main/merge/deploy,
new resources, live-data/device operations or wider scheduled-worker powers.
Generic push prohibitions below concern production/main; explicit narrower
local/retired/pilot restrictions retain their own scope. Existing owner authority
continues within its bounds; do not ask for the same approval again.
Outside this workspace, retain the repository contract and restrictions rather
than inventing shared services. A structural check is not app-health acceptance.

## Product direction (authoritative)

- **Primary moments:** before the user chooses a restaurant, especially when they
  want a nearby answer quickly, and after a meal when they return to remember a
  place. Both entry points must be immediately visible on home.
- **Promise:** deliver useful, real, nearby choices in under 30 seconds. The home
  experience produces three intentional lanes: a reliable match, something new,
  and a smart wildcard.
- **Core loops:** choose a place → give a one-tap check-in later, or return later →
  log the visit directly or from a receipt. Logging and recommendations are
  equally prominent, while historical entry remains optional for recommendations.
- **Cold start:** explicit cuisines, typical budget, distance, current mood, and
  location are enough to make starter picks. Taste preferences, a manual
  location override, and the pending check-in are currently versioned, per-user
  `localStorage` data on that device; no Firestore profile collection exists.
- **Beta success metrics:** weekly sessions where a user taps **Let's go** on a
  recommendation and weekly completed visit logs, with one-tap check-in completion
  as a supporting measure.
- Map, profile charts, and Dining Circles remain useful supporting features, but
  do not move them ahead of the recommendation and logging flows without an
  explicit product reason.

## Stack (authoritative)

**Vanilla path:** Static HTML/CSS/ES modules served by Firebase Hosting. No build
step. This is NOT a React/Vite/Next/bundler project — do not add a build system,
bundler, or framework unless explicitly asked. `chart.js` is loaded via a plain
`<script>` CDN tag in `index.html`, not an npm dependency.

- Firebase project: `lincoln-eats-77229` (see `.firebaserc`)
- Firebase services in use: Hosting, Firestore, Cloud Functions (2nd gen, `nodejs22`), Auth (Google sign-in)
- Firebase Storage is NOT configured — there is no `storage.rules` and no Storage bucket usage in the app. Don't assume Storage exists.
- Cloud Functions: `functions/index.js` — two `onCall` v2 functions, `recommend` and `scanReceipt`, both call Gemini (`@google/genai`, model `gemini-2.5-flash`) via secrets (`GEMINI_API_KEY`, `MAPS_API_KEY` defined with `defineSecret`). `recommend` supports `chat` and `three_lanes` modes, accepts bounded device-local taste preferences, and validates immediate-decision suggestions with field-masked Places API (New) Text Search calls plus exact distance, price, open/business-status, feedback, and duplicate checks. `functions/places-new.js` owns the REST request/response adapter.
- Browser Google Maps/Places: loaded dynamically in `public/js/app.js` via `maps.googleapis.com/maps/api/js`, using the public, referrer-restricted `mapsApiKey` exported from `firebase-config.js` (that key doubles as the Firebase Web API key — visibility client-side is normal). Both Feed restaurant search and manual location search use Places API (New) `PlaceAutocompleteElement`; `public/js/places-new.js` owns selection normalization, field fetching, race handling, and location bias. Maps markers and reverse geocoding continue through Maps JavaScript API.
- Places rollout prerequisite: before releasing this source, the Google Cloud project must have **Places API (New)** enabled. The server-side `MAPS_API_KEY` secret must be allowed to call Places API (New), while the browser `mapsApiKey` must remain HTTP-referrer restricted and allow both Maps JavaScript API and Places API (New). Do not change APIs, key restrictions, billing, or secret values as part of local verification; verify those controls separately during an explicitly authorized rollout.

## Project shape

- App entry: `public/index.html` — 4 views swapped by `data-view` (Home, Map, Saved, Profile), plus the Auth screen, the AI concierge modal, and a toast. `data-view="feed"` remains the internal key for Home.
- Main client logic: `public/js/app.js` (~2,800 lines) — auth, the decision-first recommendation flow, per-user device-local taste preferences and pending check-in, Firestore CRUD for `saved_places`, Places Autocomplete, receipt scan flow, AI concierge chat, map rendering, profile dashboard/charts, Dining Circles (create/join/leave), and the `escapeHtml()` helper.
- Dining atlas: `public/js/atlas.js` filters only the current user's recent live records and projects finite positions north up. Preserve individual visit IDs and list access for overlapping or unknown positions. `public/js/evening.js` paints fictional illustrations, never place evidence. Verify filter, note/dish search, pin/list focus, account reset, exact branch revisit and reduced motion with synthetic records.
- Places adapters: `public/js/places-new.js` for browser autocomplete and `functions/places-new.js` for server Text Search. `scripts/places-new.test.mjs` provides provider-free request/response, normalization, failure, and race regressions.
- Firebase client config + re-exported Firestore/Auth/Functions helpers: `public/js/firebase-config.js`
- Styles: `public/css/styles.css` (plain CSS, no preprocessor)
- Service worker: `public/sw.js` — network-first for app-shell files, cache name `lincoln-eats-v<N>`
- PWA manifest: `public/manifest.json`, icons in `public/icons/`
- Cloud Functions: `functions/index.js` (the two callables above). `functions/check.js`, `functions/migrate_ratings.js`, `functions/output.txt`, and `scratch/check_data.js` are one-off local admin/debug scripts (direct `firebase-admin` access to inspect/migrate Firestore data) — not part of the app and not part of the routine loop. `functions/output.txt` is gitignored scratch output.
- Security rules: `firestore.rules` (two collections: `saved_places`, `circles`) and `firestore.indexes.json` — no Storage rules.
- Recommendation prices: show a relative guide only from a verified place’s numeric tier (1–4). Unknown prices stay unknown, including on a new save. Never infer them from generated dollar signs. Check conflicting amounts, pending visits, account changes and request counts with synthetic responses.
- Older places: `public/js/history-pages.js` holds a per-account in-memory cursor and personal cards shared only by Saved → All and personal Activity. Keep the initial 100-row listener. One tap may issue one server query for up to 25 older rows using the same owner filter and order. No prefetch, automatic retries, Circle expansion or persistent page cache. Verify ties, account changes, offline retry and stale wishlist actions before release.
- Saved-place transitions: `public/js/saved-places.js` decides whether to keep, patch, or append a record from an owner-checked transaction. A pending rating or explicitly linked manual/receipt visit uses the device choice time for `acted_at` to identify retries. Require a branch match and an explicit decision before linking. Clear only the same account’s matching prompt after a successful save. Preserve original wishlist details and sharing when converting it.
- Tests: provider-free Node checks in `scripts/`. No root `package.json`; `functions/package.json`'s `test` script is a stub that always exits 1 — don't treat it as a real check.

## The loop (run before declaring done)

There is no build step. Before declaring done:

```sh
node --check public/js/app.js       # syntax-check the client bundle
node --check functions/index.js     # syntax-check the Cloud Functions
node --test scripts/places-new.test.mjs scripts/saved-places.test.mjs scripts/history-pages.test.mjs scripts/atlas.test.mjs  # provider-free client checks
```

Then verify manually and state exactly what you exercised:
- For any UI change: use the `run` skill (or open `public/index.html` via a local
  static server / `firebase emulators:start --only hosting`) and click through the
  affected view(s) — Feed (log + Activity Feed), Map, Wishlist, or Profile (dashboard
  + Dining Circles) — plus the AI concierge modal and receipt-scan flow if touched.
  Check mobile width.
- For signed-in shell QA without touching Firebase data, serve `public/` locally
  and open `http://127.0.0.1:<port>/?ui-preview=1`. This localhost-only preview
  bypasses Auth, uses an empty in-memory history, and renders sample recommendation
  cards when **Find tonight's picks** is tapped. It must never enable Firebase
  writes or run on a non-local hostname; versioned preview preferences/check-ins
  may still use the browser's localStorage.
- For any Cloud Function change: re-read the affected function end-to-end for the
  auth check, the Firestore query, and the Gemini prompt/JSON-parsing contract —
  there's no emulator-backed test for these. Do not deploy to test; that's a
  production action (see Guardrails).
- For Places changes: use synthetic provider responses only during the normal
  loop. Exercise Text Search request masks/filters/errors and autocomplete click,
  keyboard, failure, stale-selection, reset, and bias behavior at desktop and
  phone widths. Live Google requests and Cloud/API-key changes belong to a
  separately authorized rollout smoke test.
- If you touch `public/css/styles.css` or `public/js/app.js`, bump the cache-buster:
  the `?v=N` query params in `public/index.html` (`css/styles.css?v=34`,
  `js/app.js?v=34`) AND `CACHE_NAME` in `public/sw.js` (`lincoln-eats-v34`) must move
  together, or phones will keep serving the stale cached version.

Never claim the work is complete without doing this loop and reporting what you
actually checked.

## Guardrails

- **Human owns production releases.** Main pushes and Firebase deployments require explicit action-specific owner authority. There is currently no auto-deploy workflow in
  this repo, so pushing `main` does not update Firebase Hosting or Functions;
  production changes require a separate manual deploy. Approval of the *work*
  ("looks good", "ship it") is NOT permission to push or deploy. Do not create a
  commit unless the user explicitly asks for one.
- **Surgical changes only.** Keep edits focused on the request. No unrelated
  refactoring, reformatting, or drive-by dependency bumps.
- **Mobile first.** This is a phone-first PWA (`manifest.json` is `standalone`,
  portrait-locked). Verify mobile layout after any UI change.
- **No unescaped `innerHTML` for user data.** This codebase renders cards via
  `innerHTML` template literals (not `textContent`) — that's the established
  pattern, don't rewrite it wholesale. But every interpolated piece of
  user-entered or AI-returned data (restaurant name, tags, notes, order items,
  circle member names, AI reply text) MUST go through `escapeHtml()` (defined near
  the bottom of `public/js/app.js`) before landing in a template string. If you add
  a new field to any card, escape it the same way — an unescaped interpolation is
  a real XSS hole here, not a style nit.
- **Secrets stay out of the repo.** `GEMINI_API_KEY` and `MAPS_API_KEY` are Firebase
  Secret Manager secrets (`defineSecret`), referenced only by name in
  `functions/index.js` — never hardcode a key value there. The Maps/Firebase key in
  `public/js/firebase-config.js` is a public, referrer-restricted browser key by
  design; that one being visible client-side is normal and not a leak.
- **Firestore rules discipline.** `saved_places` docs are owner-scoped by `uid`
  (with a Dining Circle read exception); `circles` updates are restricted to the
  `members`/`membersInfo`/`owner` fields only. If you change either collection's
  document shape, update `firestore.rules` (and `firestore.indexes.json` if you
  add a new compound query) in the same change, and re-read the rule logic
  carefully — there's no rules emulator test harness here to catch a mistake.
- **Prefer non-destructive over destructive.** The app currently has no delete UI
  for logged visits or wishlist items. If you add one, archive rather than hard
  delete and confirm before removing real user content — matches the Lincoln
  Micro-Apps default. (The existing hard `deleteDoc` on `status: 'dismissed'` rows
  in `app.js` is fine as-is; those are disposable AI-recommendation bookkeeping
  rows, not logged visits.)

## Conventions

- Ratings are a 1–3 scale end to end (Love=3 / Will go back=2 / Skip it=1), not
  1–5 — the UI, `scanReceipt`'s inferred rating, and `recommend`'s taste-profile
  math all assume this. Don't "fix" it to a 5-star scale.
- `saved_places.status` is one of `visited` (default/absent), `wishlist`,
  `dismissed`, or `recommended` — status transitions (e.g. wishlist → visited)
  are handled in `app.js` via `findExistingPlace()`; read that function before
  changing how a place moves between states.
- Home recommendations call `recommend` with `mode: 'three_lanes'` and expect at
  most one `reliable`, `new`, and `wildcard` result. Immediate-decision results
  must be Places-verified; it is acceptable to show fewer than three rather than
  pad the response with an unverified or out-of-range restaurant.
- **Let's go** opens Google Maps immediately, saves the place for later, and stores
  a device-local pending check-in. Keep the Maps open synchronous with the tap so
  mobile browsers do not block it as a popup.
- Cloud Functions parse Gemini's response by stripping code fences and slicing
  from the first `{` to the last `}` before `JSON.parse` — both `recommend` and
  `scanReceipt` do this defensively because the model doesn't always honor
  "no markdown." Keep that guard if you touch either prompt.

## Maintaining this file

Update this AGENTS.md in the SAME commit whenever you change the project's shape,
stack, the loop, or a guardrail — e.g. adding a build step, adding Storage usage,
adding a delete feature, or changing the rating scale. A stale AGENTS.md is worse
than none — it makes the agents confidently wrong.

## Portable process gate and release identity

Read [the project engineering process](docs/workspace-process.md).
`node scripts/hosting-release.mjs gate` runs this app’s declared checks plus
source/artifact regression controls. `candidate` stages only committed reviewed
assets after that gate; `check` and `verify-url` prove intended artifact/served
bytes. Existing app/manual/emulator/device and private-data guards above remain
binding. Release preparation is tooling, not a frontend framework or new backend.
