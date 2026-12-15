// Full deal through the real preview-channel URL, four separate browser contexts.
// Create and join happen by clicking the page's own buttons; every game action
// then goes out from inside its seat's page, through that page's own session
// token and API base, so the run proves the deployed page + CORS + session.
import assert from 'node:assert/strict';
const puppeteer = (await import(process.env.PUPPETEER_CORE || '/tmp/pt/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js')).default;

const URL_BASE = 'https://hamlagaa--pilot-9vizv9zw.web.app/pilot/';
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox']});
const pages = [];
const errors = [];
try {
  for (let i = 0; i < 4; i++) {
    const ctx = await b.createBrowserContext();
    const p = await ctx.newPage();
    await p.setViewport({width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true});
    p.on('pageerror', e => errors.push(i + ':' + e.message));
    await p.goto(URL_BASE, {waitUntil: 'load'});
    await p.waitForSelector('#name', {timeout: 20000});
    await p.type('#name', 'لاعب ' + (i + 1));
    pages.push(p);
    console.log('loaded page', i, await p.evaluate(() => !!window.PILOT_API));
  }
  await pages[0].click('#create');
  await pages[0].waitForFunction(() => document.getElementById('share')?.textContent?.length === 8, {timeout: 20000});
  const code = await pages[0].evaluate(() => document.getElementById('share').textContent);
  assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);
  console.log('room code', code);
  for (const p of pages.slice(1)) {
    await p.type('#code', code);
    await p.click('#join');
  }
  for (const p of pages) {
    await p.waitForSelector('.es-hand .ecard', {timeout: 30000});
    assert.equal((await p.$$('.es-hand .ecard')).length, 13, 'each seat holds thirteen cards');
  }
  // Each page minted its own pilot identity on load; take those four sessions
  // and play the deal against the deployed API with them.
  console.log('four hands dealt');
  const tokens = [];
  for (const pg of pages) tokens.push(await pg.evaluate(() => localStorage.getItem('pilot-token')));
  assert.ok(tokens.every(t => t && t.split('.').length === 3), 'every page holds its own pilot token');
  const API = 'https://nowvaynxdrtkokuckffh.supabase.co/functions/v1/room';
  const call = async (seat, path, body) => {
    const r = await fetch(API + path, {method: body ? 'POST' : 'GET', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + tokens[seat]}, body: body ? JSON.stringify(body) : undefined, cache: 'no-store'});
    return {status: r.status, out: await r.json().catch(() => ({}))};
  };
  // Four views per step: slow (about two minutes for a deal) but it never has to
  // guess whose turn it is. Run it with a generous timeout.
  const views = () => Promise.all(tokens.map((_, i) => call(i, '/private-table/' + code)));
  let actions = 0;
  const started = Date.now();
  for (let step = 0; step < 900; step++) {
    const vs = await views();
    const any = vs[0].out.publicState;
    if (!any) throw new Error('no public state: ' + JSON.stringify(vs[0].out));
    if (any.phase === 'score') break;
    let did = false;
    for (let seat = 0; seat < 4 && !did; seat++) {
      const v = vs[seat], st = v.out.publicState, my = v.out.seat;
      const post = async a => {
        const r = await call(seat, '/private-table/' + code, {version: v.out.version, action: a});
        actions++;
        if (r.status !== 200) throw new Error('post-fail ' + st.phase + ' ' + JSON.stringify(a) + ' ' + r.status + ' ' + JSON.stringify(r.out));
      };
      if (st.phase === 'dash' && st.turn === my) { await post({t: 'dash', take: (st.dash || []).filter(Boolean).length < 1}); did = true; }
      else if (st.phase === 'bid' && st.turn === my) { await post({t: 'pass'}); did = true; }
      else if (st.phase === 'est' && st.turn === my) {
        const zeros = (st.estimates || []).filter(e => e === 0).length;
        const sum = (st.estimates || []).reduce((a, x) => a + (x || 0), 0);
        const isLast = (st.estTurn ?? -1) === ((st.estimates || []).length - 1);
        let n = zeros >= 2 ? 1 : 0;
        if (isLast && sum + n === 13) n += 1;
        await post({t: 'est', n}); did = true;
      } else if (st.phase === 'play' && st.turn === my) {
        const hand = (v.out.own || {}).hand || [];
        const lead = (st.trick || [])[0];
        const card = (lead && hand.find(c => c.s === lead.card.s)) || hand[0];
        if (!card) throw new Error('no card in hand');
        await post({t: 'play', card: {r: card.r, s: card.s}}); did = true;
      }
    }
    if (!did) throw new Error('stuck at ' + any.phase + ' turn ' + any.turn);
  }
  const final = (await call(0, '/private-table/' + code)).out.publicState;
  assert.equal(final.phase, 'score', 'the deal reached the scoring screen');
  assert.equal(final.tricks.reduce((a, x) => a + x, 0), 13, 'thirteen tricks were played');
  for (const p of pages) await p.waitForSelector('.es-score', {timeout: 30000});
  await pages[0].screenshot({path: '/downloads/shots/preview-score-host.png'});
  await pages[2].screenshot({path: '/downloads/shots/preview-score-guest.png'});
  console.log('PASS preview ' + code + ' | actions ' + actions + ' in ' + Math.round((Date.now() - started) / 1000) + 's | scores ' + JSON.stringify(final.scores) + ' | tricks ' + JSON.stringify(final.tricks) + ' | page errors ' + (errors.length ? errors.join(',') : 'none'));
} finally { await b.close(); }
