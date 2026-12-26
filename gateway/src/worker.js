import upgradeHtml from './upgrade.html';
import accessHtml from './access.html';
import logo from './logo.webp';

const ACCESS_PATH = '/studio-access';
const LOGO_PATH = '/studio-access/logo.webp';
const COOKIE = '__Host-np_access';
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const MIN_PASSWORD_LENGTH = 16;
const OPEN = 'open';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === 'http:' && url.hostname !== 'localhost') {
      url.protocol = 'https:';
      return Response.redirect(url.href, 301);
    }
    if (url.pathname === LOGO_PATH) {
      return new Response(logo, { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=86400' } });
    }
    if (url.pathname === ACCESS_PATH) return accessPage(request, env, url);

    if (await isOpen(env)) return answer(request, url, env);
    if (await isSignedIn(request, env)) {
      const original = await answer(request, url, env);
      const response = new Response(original.body, original);
      response.headers.set('Cache-Control', 'private, no-store');
      return response;
    }
    // 503 tells search engines the closure is temporary, so the site keeps its listing.
    return page(upgradeHtml, 503, { 'Retry-After': '3600' });
  },
};

// The blog, the pages and what the control center published come from the backend Worker.
// Files such as styles and pictures come straight from the website.
async function answer(request, url, env) {
  const isBlog = /^\/(blog(\.html|\/.*)?|post\.html)$/.test(url.pathname);
  if (isBlog) return env.BLOG.fetch(request);
  if (url.pathname.startsWith('/assets/') || !/^(GET|HEAD)$/.test(request.method)) return env.SITE.fetch(request);
  // If the backend ever fails, visitors still get the website as it is in its files.
  try {
    const response = await env.BLOG.fetch(request);
    if (response.status < 500) return response;
    console.error('Backend answered ' + response.status);
  } catch (err) {
    console.error(err);
  }
  return env.SITE.fetch(request);
}

// The site stays closed unless it was opened on purpose, including when the setting can't be read.
async function isOpen(env) {
  try {
    return (await env.SETTINGS.get('site')) === OPEN;
  } catch (err) {
    console.error(err);
    return false;
  }
}

async function accessPage(request, env, url) {
  if (!passwordIsSet(env)) return access('setup', 503);
  if (request.method === 'GET' || request.method === 'HEAD') {
    if (!(await isSignedIn(request, env))) return access('signin');
    return access((await isOpen(env)) ? 'open' : 'closed');
  }
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (request.headers.get('Origin') !== url.origin) return new Response('Forbidden', { status: 403 });

  const form = await request.formData().catch(() => new FormData());
  const action = form.get('action');

  if (action === 'signin') {
    const visitor = request.headers.get('CF-Connecting-IP') || 'unknown';
    const { success } = await env.SIGN_INS.limit({ key: visitor });
    if (!success) return access('signin', 429, 'Too many tries. Wait a minute, then try again.');
    if (!(await same(String(form.get('password') || ''), env.SITE_PASSWORD))) {
      return access('signin', 401, 'That password is not right.');
    }
    const expires = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
    return back(`${expires}.${await sign(expires, env)}`, SESSION_SECONDS);
  }

  if (!(await isSignedIn(request, env))) return access('signin', 401, 'Please sign in again.');
  if (action === 'signout') return back('', 0);
  if (action === 'open' || action === 'close') {
    await env.SETTINGS.put('site', action === 'open' ? OPEN : 'closed');
    // Other locations can take a minute to see the change, so show the choice just made.
    return access(action === 'open' ? 'open' : 'closed');
  }
  return new Response('Bad request', { status: 400 });
}

function back(cookieValue, maxAge) {
  return new Response(null, {
    status: 303,
    headers: {
      Location: ACCESS_PATH,
      'Cache-Control': 'no-store',
      'Set-Cookie': `${COOKIE}=${cookieValue}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`,
    },
  });
}

function access(view, status = 200, message = '') {
  const html = accessHtml.replace('{{view}}', view).replace('{{message}}', message);
  return page(html, status, { 'X-Robots-Tag': 'noindex' });
}

function page(html, status, extra = {}) {
  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' https://media.nightpeakstudio.com; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      ...extra,
    },
  });
}

// ---------- Sign-in ----------

function passwordIsSet(env) {
  return (env.SITE_PASSWORD || '').length >= MIN_PASSWORD_LENGTH;
}

async function isSignedIn(request, env) {
  if (!passwordIsSet(env)) return false;
  const cookies = (request.headers.get('Cookie') || '').split(/;\s*/);
  const value = cookies.find((c) => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
  const [expires, signature] = value.split('.');
  if (!/^\d+$/.test(expires) || !signature || Number(expires) < Date.now() / 1000) return false;
  return same(signature, await sign(expires, env));
}

// Signed with the password itself, so changing the password signs everyone out.
async function sign(text, env) {
  const encode = (value) => new TextEncoder().encode(value);
  const key = await crypto.subtle.importKey('raw', encode(env.SITE_PASSWORD), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function same(a, b) {
  const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  return crypto.subtle.timingSafeEqual(x, y);
}
