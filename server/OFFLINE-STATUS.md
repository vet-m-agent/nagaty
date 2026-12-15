# Private game, voice, and relay rollout notes

This directory is a local candidate. It has not been deployed, and the main app's private-room origin is empty. Leave the released Spy pause in place until a production release is verified. Do not deploy the example config or reuse an embedded relay credential.

## Run checks

From the repository root, run `node tests/rules.test.mjs`, `node tests/estmish.test.mjs`, and `node --test tests/categories-match.test.mjs tests/estmish-match.test.mjs tests/ludo-modes.test.mjs tests/private-table.test.mjs tests/private-table-http.test.mjs tests/room-audio-state.test.mjs`. For the authentication, relay, and Worker adapter tests, run `npm ci` in `server/`, then `node --test server/*.test.mjs` from the root. Provider tests use local fixtures and never call a paid or live service.

## Room lifetime

Rooms expire after six hours with no member action. Reads never extend that window, so polling cannot keep an abandoned room alive, and the first request after expiry deletes the room's storage and answers `ROOM_EXPIRED` (404). The window is configurable per deployment with `ROOM_TTL_MS` (minimum 1000 ms); do not set it below a realistic play session. Tests cover the expiry, the storage removal, the freed code being reusable, and reads not extending life, and the real SQLite emulator check `check-expiry.mjs` proves the same against Durable Object storage.

## Release shape decision (15 Dec 2026)

The main app must not be rebuilt while the relay question is open: a build from this tree has STUN only, and a build from the deployed tree re-embeds the exposed static relay credential. A standalone games page was assessed and is **not approved**; keep it as an optional path only, with its limitations (no in-app entry point, no group voice, second backend). The reusable work stays in this private server and its tests.

## Before staging

- Use a verified account with hard free limits. The template targets SQLite Durable Objects; change the sample Firebase project to the verified app project only in an authorized environment. Enable only the verified web and Android fallback origins. Verify Firebase tokens separately from room membership. Store private roles, cards, decisions, and unsubmitted votes only in the per-room authority; never in Firestore's shared room document or HTML. Define room expiry and deletion behavior before public use.
- Use a push or held-request transport and bounded rate limits before turning on normal group voice. The lab transport polls faster to prove the flow, not to set production traffic. Test one-to-one and group calls between independent mobile and Wi-Fi networks, including forced relay, expired relay credentials, permissions, mute, leave, and reconnect. Check the in-app Android WebView as well as the web experience.
- Keep the short-lived Metered provider secret only in the authorized server environment. Maintain overlapping expiring relay credentials behind room or chat membership checks. The issuer can take up to two minutes to propagate; a join should use a prewarmed lease, not issue a new one per caller. Do not silently fall back to the previously exposed credential. Protect persistent logs and keep the hard free quota.
- Move both apps to the replacement. 7amlagaa 1.54 and 1.61 load the live web origin first, with an embedded local fallback. Standalone Hngma needs its own update. Validate cached versions/service workers and confirm existing 1:1 cases before switching default relay. Agree on the user-facing update window and separate decision to disable the old relay. A server-side revocation stops old copies but can also remove their ability to relay. Do not revoke or change billing without authorization.
- Categories: the local point engine implements the confirmed 10/15/20 pool, one use per player, and duplicate-zero rule. It accepts separate category judgments rather than assuming that a first-letter check proves correctness. Final judging and unknown-answer handling must be settled before enabling that mode. The latest points UI is an unshipped prototype, separate from the five-category production mode.

## Current test boundaries

Defensive unit and local Worker tests cover private views, authenticated membership, atomic actions, point consumption, duplicate handling, and opt-in voice signaling. Browser pilots cover three rounds of six-player Spy plus rematch, one complete four-player Estimation deal plus the next deal, four-client Ludo joins and synchronized moves in each mode, and six voice clients with synthetic microphones on one network. The Estimation engine covers the full 12-deal match. No production Worker, real handset, different-network audio, native keyboard, or new Android build has been verified.
