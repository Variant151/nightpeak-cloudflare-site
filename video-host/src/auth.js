// One sign-in for the video studio (/studio) and the writing page (/write).
const COOKIE = '__Host-np_write';
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const MIN_PASSWORD_LENGTH = 16;

const encode = (text) => new TextEncoder().encode(text);
const fail = (status, message) => Object.assign(new Error(message), { status });
const cookie = (value, age) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;

// Returns the cookie to set, or throws when the password is wrong.
export async function signIn(request, env) {
  if (env.SIGN_INS) {
    const { success } = await env.SIGN_INS.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
    if (!success) throw fail(429, 'Too many tries. Wait a minute, then try again.');
  }
  if ((env.ADMIN_PASSWORD || '').length < MIN_PASSWORD_LENGTH) {
    throw fail(503, `Set an ADMIN_PASSWORD of at least ${MIN_PASSWORD_LENGTH} characters before using this page.`);
  }
  const given = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const digest = (text) => crypto.subtle.digest('SHA-256', encode(text));
  const [a, b] = await Promise.all([digest(given), digest(encodeURIComponent(env.ADMIN_PASSWORD))]);
  if (!crypto.subtle.timingSafeEqual(a, b)) throw fail(401, 'That password is not right.');
  const expires = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
  return cookie(`${expires}.${await sign(expires, env)}`, SESSION_SECONDS);
}

export const signOutCookie = () => cookie('', 0);

export async function requireSignIn(request, env) {
  if (request.method !== 'GET' && request.headers.get('Origin') !== new URL(request.url).origin) throw fail(403, 'Forbidden.');
  if (!(await signedIn(request, env))) throw fail(401, 'Please sign in.');
}

export async function signedIn(request, env) {
  if ((env.ADMIN_PASSWORD || '').length < MIN_PASSWORD_LENGTH) return false;
  const found = (request.headers.get('Cookie') || '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='));
  const [expires, signature] = (found || '').slice(COOKIE.length + 1).split('.');
  if (!/^\d+$/.test(expires) || !signature || Number(expires) < Date.now() / 1000) return false;
  const right = await sign(expires, env);
  return signature.length === right.length && crypto.subtle.timingSafeEqual(encode(signature), encode(right));
}

// Signed with the password, so changing the password signs every device out.
async function sign(text, env) {
  const key = await crypto.subtle.importKey('raw', encode(env.ADMIN_PASSWORD), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, encode('write:' + text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
