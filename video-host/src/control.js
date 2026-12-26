// The control center: one private page over the website, the videos and the blog.
import controlHtml from './control.html';
import { PANELS, SECTIONS } from './fields.js';
import { fail, readDoc, saveDraft, publish, problems, versions, versionAt } from './content.js';
import { requireSignIn, readSecurity, saveSecurity, signOutCookie, previewPass, SESSION_HOURS } from './auth.js';
import { activity, note } from './activity.js';
import { read } from './blog.js';
import { readLibrary } from './library.js';
import { businessApi, newRequests } from './business.js';
import businessScript from './business.client.js';

const IMAGE = /^images\/[a-z0-9-]+\.(jpg|png|webp)$/;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const page = controlHtml.replace('/*PANELS*/[]', () => JSON.stringify(PANELS).replace(/</g, '\\u003c')).replace('/*SECTIONS*/{}', () => JSON.stringify(SECTIONS)).replace('/*BUSINESS*/', () => businessScript);

export function controlPage() {
  return new Response(page, { headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data: https:; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  } });
}

const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });

export async function controlApi(request, env, url) {
  try {
    await requireSignIn(request, env);
    return await act(request, env, url);
  } catch (err) {
    if (!err.status) console.error(err);
    return json({ error: err.status ? err.message : 'Something went wrong. Please try again.', problems: err.problems }, err.status || 500);
  }
}

const about = ({ doc, version }) => ({ draft: doc.draft, live: doc.live, version, publishedAt: doc.publishedAt, changed: JSON.stringify(doc.draft) !== JSON.stringify(doc.live), everPublished: !!doc.live, problems: problems(doc.draft) });

async function act(request, env, url) {
  const q = url.searchParams;
  if (url.pathname.startsWith('/control/api/business/')) return json(await businessApi(request, env, url.pathname.slice('/control/api/business/'.length), q));
  switch (request.method + ' ' + url.pathname.slice('/control/api/'.length)) {
    case 'GET state': {
      const [site, open, stories, videos, security, log, pass, requests] = await Promise.all([readDoc(env), isOpen(env), read(env, '_index.json'), readLibrary(env), readSecurity(env), activity(env), previewPass(env), newRequests(env)]);
      return json({ site: about(site), open, pass, requests, hours: security.hours, choices: SESSION_HOURS, activity: log.slice(0, 100),
        stories: (stories.data?.posts || []).map(({ id, title, slug, live, edited, publishedAt, updatedAt }) => ({ id, title, slug, live: !!live, edited, publishedAt, updatedAt })),
        videos: videos.library.videos.filter((v) => !v.trashed).map(({ key, title, still, duration }) => ({ key, title, still, duration })) });
    }
    case 'GET pass': return json({ pass: await previewPass(env) });
    case 'PUT site': {
      const { draft, version } = await request.json();
      return json(about(await saveDraft(env, draft, version)));
    }
    case 'POST publish': {
      const { version, note: words } = await request.json();
      const done = await publish(env, version, words);
      await note(env, 'published', words);
      return json(about(done));
    }
    case 'POST discard': {
      const now = await readDoc(env);
      if (!now.doc.live) throw fail(400, 'Nothing has been published here yet.');
      return json(about(await saveDraft(env, now.doc.live, now.version)));
    }
    case 'GET versions': return json({ versions: await versions(env) });
    case 'GET version': return json({ content: await versionAt(env, q.get('at')) });

    case 'PUT open': {
      const { open } = await request.json();
      if (!env.SETTINGS) throw fail(503, 'The open and close switch is not connected.');
      await env.SETTINGS.put('site', open === true ? 'open' : 'closed');
      await note(env, open === true ? 'opened' : 'closed');
      return json({ open: open === true });
    }

    case 'GET images': {
      const { objects } = await env.BUCKET.list({ prefix: 'images/' });
      return json({ images: objects.filter((o) => IMAGE.test(o.key)).sort((a, b) => b.uploaded - a.uploaded).map((o) => ({ key: o.key, bytes: o.size, at: o.uploaded })) });
    }
    case 'PUT image': {
      const body = await request.arrayBuffer();
      const b = new Uint8Array(body.slice(0, 12)), letters = (from, to) => String.fromCharCode(...b.slice(from, to));
      const type = b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : letters(1, 4) === 'PNG' ? 'png' : letters(0, 4) === 'RIFF' && letters(8, 12) === 'WEBP' ? 'webp' : '';
      if (!type) throw fail(415, 'Use a JPG, PNG or WebP picture.');
      if (body.byteLength > MAX_IMAGE_BYTES) throw fail(413, 'That picture is over 8 MB. Try a smaller one.');
      const { usedBytes, maxBytes } = await storage(env);
      if (usedBytes + body.byteLength > maxBytes) throw fail(413, 'Storage is full. Delete a video or picture first.');
      const name = (q.get('name') || '').toLowerCase().replace(/\.\w+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'picture';
      const key = `images/${name}-${crypto.randomUUID().slice(0, 6)}.${type}`;
      await env.BUCKET.put(key, body, { httpMetadata: { contentType: { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[type] } });
      return json({ key });
    }
    case 'DELETE image': {
      const key = q.get('key') || '';
      if (!IMAGE.test(key)) throw fail(400, 'Bad picture name.');
      const { doc } = await readDoc(env);
      if (JSON.stringify([doc.draft, doc.live]).includes(key)) throw fail(409, 'This picture is on the site or in your draft. Take it off there first.');
      await env.BUCKET.delete(key);
      await note(env, 'deleted-picture', key.slice(7));
      return json({ ok: true });
    }

    case 'GET insights': return json(await insights(env, Math.min(365, Math.max(7, Number(q.get('days')) || 30))));

    case 'PUT security': {
      const { hours } = await request.json();
      const saved = await saveSecurity(env, { hours });
      await note(env, 'session-length', `${hours} hours`);
      return json(saved);
    }
    case 'POST signout-everywhere': {
      await saveSecurity(env, { since: new Date().toISOString() });
      await note(env, 'signed-out-everywhere');
      return json({ ok: true }, 200, { 'Set-Cookie': signOutCookie() });
    }
  }
  throw fail(404, 'Unknown request.');
}

async function isOpen(env) {
  try { return env.SETTINGS ? (await env.SETTINGS.get('site')) === 'open' : null; } catch { return null; }
}

async function storage(env) {
  let usedBytes = 0;
  for (const bucket of [env.BUCKET, env.BLOG]) {
    let cursor;
    do {
      const list = await bucket.list({ cursor });
      for (const o of list.objects) usedBytes += o.size;
      cursor = list.truncated ? list.cursor : undefined;
    } while (cursor);
  }
  return { usedBytes, maxBytes: Number(env.MAX_TOTAL_GB || 9.5) * 1e9 };
}

async function insights(env, days) {
  const day = (ago) => new Date(Date.now() - ago * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const from = day(days - 1), before = day(days * 2 - 1);
  const ask = (sql, ...values) => env.STATS.prepare(sql).bind(...values).all().then((r) => r.results, (err) => { console.error(err); return null; });
  const [views, plays, stories, videos, sources, oldViews, oldPlays, space] = await Promise.all([
    ask('SELECT day, SUM(n) n FROM views WHERE day >= ? GROUP BY day', from),
    ask('SELECT day, SUM(n) n FROM plays WHERE day >= ? GROUP BY day', from),
    ask('SELECT id, SUM(n) n FROM views WHERE day >= ? GROUP BY id ORDER BY n DESC LIMIT 10', from),
    ask('SELECT key, SUM(n) n FROM plays WHERE day >= ? GROUP BY key ORDER BY n DESC LIMIT 10', from),
    ask('SELECT source, SUM(n) n FROM views WHERE day >= ? GROUP BY source ORDER BY n DESC LIMIT 10', from),
    ask('SELECT COALESCE(SUM(n), 0) n FROM views WHERE day >= ? AND day < ?', before, from),
    ask('SELECT COALESCE(SUM(n), 0) n FROM plays WHERE day >= ? AND day < ?', before, from),
    storage(env),
  ]);
  const series = (rows) => { const by = new Map((rows || []).map((r) => [r.day, r.n])); return [...new Set(Array.from({ length: days }, (_, i) => day(days - 1 - i)))].map((d) => ({ day: d, n: by.get(d) || 0 })); };
  return { failed: !views || !plays, views: series(views), plays: series(plays), stories: stories || [], videos: videos || [], sources: sources || [], before: { views: oldViews?.[0]?.n || 0, plays: oldPlays?.[0]?.n || 0 }, ...space };
}
