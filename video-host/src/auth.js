// One sign-in for the whole backend: /control, /studio and /write.
// Nothing of it is sent before the password: see gate() in index.js.
import { note } from './activity.js';

const COOKIE = '__Host-np_write';
const SECURITY_KEY = '_site/security.json';
export const SESSION_HOURS = [1, 12, 24 * 7, 24 * 30];
const MIN_PASSWORD_LENGTH = 16;

const encode = (text) => new TextEncoder().encode(text);
const fail = (status, message) => Object.assign(new Error(message), { status });
const cookie = (value, age) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;

// How long a sign-in lasts, and when every device was last signed out.
export async function readSecurity(env) {
  const saved = await (await env.BLOG.get(SECURITY_KEY))?.json();
  return { hours: SESSION_HOURS.includes(saved?.hours) ? saved.hours : 12, since: saved?.since || '' };
}
export async function saveSecurity(env, change) {
  const next = { ...(await readSecurity(env)), ...change };
  if (!SESSION_HOURS.includes(next.hours)) throw fail(400, 'Choose one of the times in the list.');
  await env.BLOG.put(SECURITY_KEY, JSON.stringify(next), { httpMetadata: { contentType: 'application/json' } });
  return next;
}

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
  const from = [request.cf?.city, request.cf?.country].filter(Boolean).join(', ');
  if (!crypto.subtle.timingSafeEqual(a, b)) {
    await note(env, 'wrong-password', from);
    throw fail(401, 'That password is not right.');
  }
  const { hours } = await readSecurity(env);
  const expires = String(Math.floor(Date.now() / 1000) + hours * 3600);
  await note(env, 'signed-in', from);
  return cookie(`${expires}.${await sign('write:' + expires, env)}`, hours * 3600);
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
  return matches(signature, await sign('write:' + expires, env));
}

const matches = (a, b) => a.length === b.length && crypto.subtle.timingSafeEqual(encode(a), encode(b));

// Previews run in a sealed frame that can't send the sign-in cookie, so their address carries a short-lived pass.
export async function previewPass(env) {
  const until = Math.floor(Date.now() / 1000) + 2 * 3600;
  return `${until}-${await sign('preview:' + until, env)}`;
}
export async function goodPass(pass, env) {
  const [until, signature] = String(pass).split('-');
  if ((env.ADMIN_PASSWORD || '').length < MIN_PASSWORD_LENGTH || !/^\d+$/.test(until) || !signature || Number(until) < Date.now() / 1000) return false;
  return matches(signature, await sign('preview:' + until, env));
}

// Signed with the password and the last "sign out everywhere", so changing either signs every device out.
async function sign(text, env) {
  const { since } = await readSecurity(env);
  const key = await crypto.subtle.importKey('raw', encode(env.ADMIN_PASSWORD), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, encode(`${since}:${text}`)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
