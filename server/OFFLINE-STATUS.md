# Private game, voice, and relay rollout notes

This directory is a local candidate. It has not been deployed, and the main app's private-room origin is empty. Leave the released Spy pause in place until a production release is verified. Do not deploy the example config or reuse an embedded relay credential.

## Run checks

From the repository root, run `node tests/rules.test.mjs`, `node tests/estmish.test.mjs`, and `node --test tests/categories-match.test.mjs tests/estmish-match.test.mjs tests/ludo-modes.test.mjs tests/private-table.test.mjs tests/private-table-http.test.mjs tests/room-audio-state.test.mjs`. For the authentication, relay, and Worker adapter tests, run `npm ci` in `server/`, then `node --test server/*.test.mjs` from the root. Provider tests use local fixtures and never call a paid or live service.

## Room lifetime

Rooms expire after six hours with no member action. Reads never extend that window, so polling cannot keep an abandoned room alive, and the first request after expiry deletes the room's storage and answers `ROOM_EXPIRED` (404). The window is configurable per deployment with `ROOM_TTL_MS` (minimum 1000 ms); do not set it below a realistic play session. Tests cover the expiry, the storage removal, the freed code being reusable, and reads not extending life, and the real SQLite emulator check `check-expiry.mjs` proves the same against Durable Object storage.

## Release shape decision (15 Dec 2026)

The main app must not be rebuilt while the relay question is open: a build from this tree has STUN only, and a build from the deployed tree re-embeds the exposed static relay credential. A standalone games page was assessed and is **not approved**; keep it as an optional path only, with its limitations (no in-app entry point, no group voice, second backend). The reusable work stays in this private server and its tests.

## Categories reviewer (confirmed 15 Dec 2026)

Hosam confirmed the room host (the leader) reviews answers the dictionary does not recognise. The engine now stores the host seat, refuses judgements from any other seat (`NOT_THE_HOST`), and accepts an optional per-seat `known` flag so dictionary-recognised answers are settled without the host; every remaining answer waits for the host's boolean. Duplicate and wrong-letter answers still score zero for everyone regardless of the judgement, and a host who is also a player may judge their own answer because the rule does not separate the roles.

Still open, and deliberately not guessed:
- There is no dictionary in the app yet, so today every valid, non-duplicate answer needs the host. Decide whether that is intended or whether a word list should settle the easy ones first.
- Nothing decides for the host if they are idle or disconnected; the round stays in review. Decide whether there is a fallback and what it is.
- Confirm that a host cannot reject an answer the dictionary recognises, which is how it is built.

## Categories dictionary (first pass)

`server/categories-words.mjs` settles the easy answers so the host only sees the odd ones. The seed list is hand-compiled common Egyptian-Arabic nouns, about 300 words across the five live categories (اسم، حيوان، نبات، جماد، بلد) plus a food list, and it carries no copied dictionary content, so there is no redistribution problem to inherit. Expansion path, with terms checked on the official pages: Wikidata structured data is CC0 and may be redistributed freely (https://www.wikidata.org/wiki/Wikidata:Licensing); GeoNames is CC BY 4.0 and requires credit to GeoNames wherever the data is used (https://www.geonames.org/export/), so it is only suitable for a place list with an attribution line. Wiktionary is CC BY-SA and was rejected because share-alike would reach the app.

Egyptian handling: NFKC, diacritics, tatweel and zero-width characters removed, أ إ آ ٱ normalised to ا, ى to ي, ة to ه, ؤ to و, ئ to ي, a leading ال dropped, whitespace collapsed. So «الأسد», «اسد» and «أَسَد» all match, and colloquial spellings are listed beside the standard ones (عربية/سيارة, شنطة/حقيبة). A word counts only in its own category, and a category the list does not cover returns "unknown" so the host decides rather than the app guessing.

## Reading numbers in the RTL table

Negative scores used to render with the minus on the wrong side (92- instead of -92) because the numbers sat inside an RTL line. Seat scores, the took/estimate pair and the score-table columns now carry `dir="ltr"` with `unicode-bidi: isolate`, verified in a capture of the finished match where the chips read -20, -54, -57 and 205.

A full twelve-deal match is reproducible with `node tests/manual/est-full-ui.mjs` (four real browser clients against the local SQLite emulator, about ninety seconds; needs the built worker bundle, puppeteer-core and miniflare). It is kept out of the automated suite because it drives a browser.

## Room API on SQL (port status)

`server/edge-room-entry.mjs` is the host-neutral room API: origin, sign-in and optional allowlist gates, then create, join, lobby, chat and the same table handler the Durable Object uses, all over the compare-and-set SQL store. It is covered in Node by `tests/edge-room-entry.test.mjs` (five tests: the gates, four seats with private hands, a move advancing the revision with a stale move refused, member-only rate-limited chat, and a taken code retried plus an expired room gone). `server/edge-room-main.mjs` is the Deno wiring and has **not** been executed anywhere; treat it as reviewed-but-unrun until it boots on a real runtime.

Deploy would create, on the free project: one Edge Function, one table (`private_rooms`, created by the function's first boot), and four secrets (DATABASE_URL, FIREBASE_PROJECT, APP_ORIGINS, PILOT_UIDS). Free tier: 500k function invocations a month, no card, over-quota means restrictions rather than charges. Removal is: delete the function, drop the table, delete the secrets, or delete the whole project.

A page served by that same function with synthetic tokens needs no Firebase hosting deploy and no authorised-domain change; a page that signs in with real Firebase accounts does need the preview/origin domain added to Firebase Auth.

## Pilot page served by the room function

`server/edge-page.mjs` plus `server/pilot-bundle.mjs` let the room function serve the pilot page itself at `/`, with `/pilot.js` and `/pilot.css`, so a test needs no hosting deploy and no Firebase sign-in: the player opens a URL carrying a synthetic token. The bundle is generated from `js/pilot-page.js` and `css/app.css` by esbuild into `server/pilot-bundle.mjs`; regenerate it after changing either file (a plain esbuild bundle of the page module, then wrap the output and the CSS as exported strings). It contains no call, media or relay code.

`tests/manual/edge-ui.mjs` drives it end to end: four browser clients open the page, create and join a room through the UI, and play a full Estimation deal against the SQL room API in process, in about twenty seconds. It is manual because it needs a browser.

## Before staging

- Use a verified account with hard free limits. The template targets SQLite Durable Objects; change the sample Firebase project to the verified app project only in an authorized environment. Enable only the verified web and Android fallback origins. Verify Firebase tokens separately from room membership. Store private roles, cards, decisions, and unsubmitted votes only in the per-room authority; never in Firestore's shared room document or HTML. Define room expiry and deletion behavior before public use.
- Use a push or held-request transport and bounded rate limits before turning on normal group voice. The lab transport polls faster to prove the flow, not to set production traffic. Test one-to-one and group calls between independent mobile and Wi-Fi networks, including forced relay, expired relay credentials, permissions, mute, leave, and reconnect. Check the in-app Android WebView as well as the web experience.
- Keep the short-lived Metered provider secret only in the authorized server environment. Maintain overlapping expiring relay credentials behind room or chat membership checks. The issuer can take up to two minutes to propagate; a join should use a prewarmed lease, not issue a new one per caller. Do not silently fall back to the previously exposed credential. Protect persistent logs and keep the hard free quota.
- Move both apps to the replacement. 7amlagaa 1.54 and 1.61 load the live web origin first, with an embedded local fallback. Standalone Hngma needs its own update. Validate cached versions/service workers and confirm existing 1:1 cases before switching default relay. Agree on the user-facing update window and separate decision to disable the old relay. A server-side revocation stops old copies but can also remove their ability to relay. Do not revoke or change billing without authorization.
- Categories: the local point engine implements the confirmed 10/15/20 pool, one use per player, and duplicate-zero rule. It accepts separate category judgments rather than assuming that a first-letter check proves correctness. Final judging and unknown-answer handling must be settled before enabling that mode. The latest points UI is an unshipped prototype, separate from the five-category production mode.

## Current test boundaries

Defensive unit and local Worker tests cover private views, authenticated membership, atomic actions, point consumption, duplicate handling, and opt-in voice signaling. Browser pilots cover three rounds of six-player Spy plus rematch, one complete four-player Estimation deal plus the next deal, four-client Ludo joins and synchronized moves in each mode, and six voice clients with synthetic microphones on one network. The Estimation engine covers the full 12-deal match. No production Worker, real handset, different-network audio, native keyboard, or new Android build has been verified.
