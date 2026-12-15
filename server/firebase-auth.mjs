// Firebase sign-in, verified the same way the pilot identities are: no trust in
// the client, only a signature check against Google's published keys plus the
// issuer and audience of this project. Used so a room can be opened from the
// installed app, which signs in with Firebase rather than a pilot token.
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const b64 = s => { const t = s.replace(/-/g, '+').replace(/_/g, '/'); const b = atob(t); const out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; };
const decode = part => JSON.parse(new TextDecoder().decode(b64(part)));

export function firebaseIdTokenAuthenticator({projectId, now = () => Date.now(), fetchJwks = null, cacheMs = 60 * 60 * 1000}) {
  if (!projectId) throw new Error('FIREBASE_PROJECT_REQUIRED');
  const issuer = 'https://securetoken.google.com/' + projectId;
  let keys = null, fetchedAt = 0;
  const load = async () => {
    if (keys && now() - fetchedAt < cacheMs) return keys;
    const get = fetchJwks || (async () => {
      const res = await fetch(JWKS_URL, {headers: {accept: 'application/json'}});
      if (!res.ok) throw new Error('JWKS_UNAVAILABLE');
      return res.json();
    });
    const jwks = await get();
    const map = new Map();
    for (const jwk of (jwks.keys || [])) {
      if (jwk.kty !== 'RSA' || !jwk.kid) continue;
      map.set(jwk.kid, await crypto.subtle.importKey('jwk', {kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true}, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['verify']));
    }
    if (!map.size) throw new Error('JWKS_EMPTY');
    keys = map; fetchedAt = now();
    return keys;
  };
  return async function authenticate(req) {
    const token = /^Bearer ([A-Za-z0-9_.-]{20,4000})$/.exec(req.headers.get('Authorization') || '')?.[1];
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    let header, claims;
    try { header = decode(parts[0]); claims = decode(parts[1]); } catch { return null; }
    if (header.alg !== 'RS256' || !header.kid) return null;
    let key;
    try { key = (await load()).get(header.kid); } catch { return null; }
    if (!key) return null;
    const signed = new TextEncoder().encode(parts[0] + '.' + parts[1]);
    let good = false;
    try { good = await crypto.subtle.verify({name: 'RSASSA-PKCS1-v1_5'}, key, b64(parts[2]), signed); } catch { return null; }
    if (!good) return null;
    const seconds = Math.floor(now() / 1000);
    if (claims.iss !== issuer || claims.aud !== projectId) return null;
    if (!(claims.exp > seconds) || !(claims.iat <= seconds + 60)) return null;
    const uid = typeof claims.sub === 'string' ? claims.sub : '';
    if (!uid || uid.length > 128 || claims.user_id !== uid) return null;
    return uid;
  };
}
