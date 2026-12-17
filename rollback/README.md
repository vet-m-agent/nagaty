# Rollback artifacts — the state before the bot release (build 153)

These are the byte-exact copies of what was live before the bot release went out on
2026-12-17. They exist so a restore is a copy and a command, not a rebuild.

Everything here was hashed **after** it was written, and each hash below was read back
from the file in this directory.

## What is live now (build 153, deployed 2026-12-17)

- Hosting `https://hamlagaa.web.app`: BUILD 153, `app.js?v=153`, `nagaty-v153`.
- Edge Function `room` in project `nowvaynxdrtkokuckffh` (hamlagaa-relay):
  243,231 bytes, sha256 `fb77f1b502c55de29fbaeb31e540e8ed65d5c525e94d0e745d0cb56b72acf846`.
- Build 153 added: the host bot-count option and bot play for استيميشن, الجاسيس,
  أتوبيس كومبليت, إكس أو, سلم وتعبان, دومينو. Nothing else.

## What is in this directory

| File | Size | sha256 |
| --- | --- | --- |
| `room-function-152.ts` | 193,474 bytes | `f4011634d4d9385ed406fa43ccaf74657ddd4464e1c9ea1969ba31e0764022f6` |
| `room-function-152.ts.gz` | 46,634 bytes | `b1273b478c83eec35a35bca385c2955a9a417fbbcd80621e4749fc06c34aba70` |
| `hosting-152.tar.gz` | 1.5 MB | `bfb355146fc1693077b29ee7affb8700f98cacdbb1ada9ff472aab0afc6bac17` |

- `room-function-152.ts` is the deployed source of the `room` Edge Function before the bot
  release, read out of the Supabase dashboard Code tab and saved byte for byte. It is the
  bundled Deno entry `server/edge-room-main-rest.mjs` (REST store), 193,474 bytes. It
  contains no bot code at all: no `fillWithBots`, no `BOT_GAMES`, no `advanceBots`.
- `room-function-152.ts.gz` is the same bytes gzipped, for a smaller transfer. The
  decompressed file must hash to `f4011634…`.
- `hosting-152.tar.gz` is the whole hosting tree of build 152 (72 files, including
  `dl/7amlagaa`, the APK, sha256 `024f8e10819d555ec48347fc84e865d044d7ecbc37276f8a492697a3ce63afff`).
  Extract it and diff it against itself before deploying; it should contain `index.html`
  with `app.js?v=152`, `sw.js` with `nagaty-v152`, and `js/version.js` with `BUILD = 152`.

## Restore the Edge Function to build 152

1. Check the artifact: `sha256sum rollback/room-function-152.ts` must print
   `f4011634d4d9385ed406fa43ccaf74657ddd4464e1c9ea1969ba31e0764022f6`.
2. Open https://supabase.com/dashboard/project/nowvaynxdrtkokuckffh/functions/room/code
3. Replace the whole editor contents with `room-function-152.ts` and press **Deploy updates**,
   then confirm.
4. Verify: reload the Code tab, read the editor contents, and hash them. The sha256 must be
   `f4011634…` again. Then request
   `https://nowvaynxdrtkokuckffh.supabase.co/functions/v1/room` and expect HTTP 200.

With a Supabase access token, the same thing from a terminal:

    supabase functions deploy room --project-ref nowvaynxdrtkokuckffh

run from a checkout whose esbuild bundle of `server/edge-room-main-rest.mjs` hashes to
`f4011634…` (bundle with `--bundle --format=esm --platform=neutral
--external:npm:@supabase/supabase-js@2`).

## Restore hosting to build 152

1. Check the artifact: `sha256sum rollback/hosting-152.tar.gz` must print
   `bfb355146fc1693077b29ee7affb8700f98cacdbb1ada9ff472aab0afc6bac17`.
2. `mkdir -p /tmp/restore152/public && tar xzf rollback/hosting-152.tar.gz -C /tmp/restore152/public`
3. Put `firebase.json` and `.firebaserc` next to `public/` (project `hamlagaa`,
   `"public": "public"`).
4. `firebase deploy --only hosting --project hamlagaa`
5. Verify by downloading the served files and comparing sha256 one by one; `/js/version.js`
   must read `BUILD = 152`, `/index.html` must reference `app.js?v=152`, and `/sw.js` must
   say `nagaty-v152`.

## Order of restore

Restore the function first and hosting second, the same order the release went out. A
build-152 client talking to a build-153 function is harmless (the client never asks for
bots); a build-153 client talking to a build-152 function is not, because the bot buttons
would fail on tap.
