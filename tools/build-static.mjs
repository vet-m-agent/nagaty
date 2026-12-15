// Builds the pilot page as plain files for a static host: the function stays
// the API, the page just needs somewhere that will serve HTML.
// Run: PILOT_API=https://<ref>.supabase.co/functions/v1/room node tools/build-static.mjs
import {mkdirSync, writeFileSync} from 'node:fs';
import {PILOT_HTML} from '../server/edge-page.mjs';
import {PILOT_JS} from '../server/pilot-bundle.mjs';

const api = process.env.PILOT_API || '';
const out = process.env.OUT_DIR || 'public';
const tag = '<script type="module" src="/pilot.js"></script>';
if (!PILOT_HTML.includes(tag)) throw new Error('PAGE_SCRIPT_TAG_MISSING');
const html = PILOT_HTML.replace(tag, `<script>window.PILOT_API=${JSON.stringify(api)}</script>\n<script type="module" src="./pilot.js"></script>`);
mkdirSync(out, {recursive: true});
writeFileSync(out + '/index.html', html);
writeFileSync(out + '/pilot.js', PILOT_JS);
console.log('wrote', out + '/index.html', html.length, 'bytes, pilot.js', PILOT_JS.length, 'bytes, api base', api || '(same origin)');
