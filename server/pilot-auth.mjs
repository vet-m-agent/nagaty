// Pilot identity: a short-lived ES256 token signed by a key we hold, verified
// against a public key in the function's environment. No Firebase, no secrets
// in the client, and a token cannot be forged into another seat.
const ISSUER = 'hamlagaa-pilot';
const b64 = s => { const t = s.replace(/-/g, '+').replace(/_/g, '/'); const b = atob(t); const out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; };

export function pilotAuthenticator({publicJwk, audience, now = () => Date.now()}) {
  if (!publicJwk || !audience) throw new Error('PILOT_AUTH_REQUIRED');
  const jwk = typeof publicJwk === 'string' ? JSON.parse(publicJwk) : publicJwk;
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || jwk.d) throw new Error('INVALID_PILOT_KEY');
  let keyPromise = null;
  const key = () => (keyPromise ??= crypto.subtle.importKey('jwk', jwk, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['verify']));
  return async function authenticate(req) {
    const token = /^Bearer ([A-Za-z0-9_.-]{20,2300})$/.exec(req.headers.get('Authorization') || '')?.[1];
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const header = JSON.parse(new TextDecoder().decode(b64(parts[0])));
    if (header.alg !== 'ES256') return null;
    const signed = new TextEncoder().encode(parts[0] + '.' + parts[1]);
    const good = await crypto.subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, await key(), b64(parts[2]), signed);
    if (!good) return null;
    const claims = JSON.parse(new TextDecoder().decode(b64(parts[1])));
    const seconds = Math.floor(now() / 1000);
    if (claims.iss !== ISSUER || claims.aud !== audience) return null;
    if (!(claims.exp > seconds) || !(claims.iat <= seconds + 30)) return null;
    if (!/^pilot-[a-z0-9]{4,20}$/.test(claims.sub)) return null;
    return claims.sub;
  };
}

// The same identity, issued instead of verified: the function mints a pilot
// token for each visitor so a shared link needs no per-person secret handed
// out. The private key stays in the function's environment.
export function pilotIssuer({privateJwk, audience, ttlMs = 30 * 24 * 60 * 60 * 1000, now = () => Date.now()}) {
  if (!privateJwk || !audience) throw new Error('PILOT_ISSUE_REQUIRED');
  const jwk = typeof privateJwk === 'string' ? JSON.parse(privateJwk) : privateJwk;
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.d) throw new Error('INVALID_PILOT_KEY');
  let keyPromise = null;
  const key = () => (keyPromise ??= crypto.subtle.importKey('jwk', jwk, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign']));
  const enc = new TextEncoder();
  const b64u = bytes => {
    const a = new Uint8Array(bytes);
    let s = '';
    for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  return async function issue(uid) {
    const sub = uid || ('pilot-' + b64u(crypto.getRandomValues(new Uint8Array(8))).replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 10));
    if (!/^pilot-[a-z0-9]{4,20}$/.test(sub)) throw new Error('INVALID_PILOT_SUB');
    const seconds = Math.floor(now() / 1000);
    const header = b64u(enc.encode(JSON.stringify({alg: 'ES256', typ: 'JWT'})));
    const claims = b64u(enc.encode(JSON.stringify({iss: ISSUER, aud: audience, sub, iat: seconds, exp: seconds + Math.floor(ttlMs / 1000)})));
    const sig = await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, await key(), enc.encode(header + '.' + claims));
    return {uid: sub, token: header + '.' + claims + '.' + b64u(sig)};
  };
}
