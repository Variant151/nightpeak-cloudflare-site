import studioHtml from './studio.html';
import uploadScript from './upload.client.js';
import { requireSignIn } from './auth.js';
import { LIBRARY_KEY, VIDEO_KEY, STILL_KEY, readLibrary, saveLibrary, addVideo, deleteVideo, publicView } from './library.js';

const PART_SIZE = 10 * 1024 * 1024; // Under Cloudflare's 100 MB request limit on free domains.
const MAX_STILL_BYTES = 3 * 1024 * 1024;
const VIDEO_TYPES = { 'video/mp4': 'mp4', 'video/webm': 'webm' };
const TYPE_BY_EXT = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export default {
  async fetch(request, env) {
    try {
      return await route(request, env);
    } catch (err) {
      if (err.status) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: 'Something went wrong on the video host. Please try again.' }, 500);
    }
  },
};

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path.startsWith('/api/')) {
    await requireSignIn(request, env);
    return api(request, env, url);
  }
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: { ...publicHeaders(), 'Access-Control-Allow-Methods': 'GET, HEAD', 'Access-Control-Allow-Headers': 'Range' },
    });
  }
  if (path === '/play' && request.method === 'POST') return countPlay(request, env);
  if (request.method !== 'GET' && request.method !== 'HEAD') throw new HttpError(405, 'Method not allowed.');
  if (path === '/') return Response.redirect(url.origin + '/studio', 302);
  if (path === '/studio') return studioPage();
  if (path === '/upload.client.js') return new Response(uploadScript, { headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' } });
  if (path === '/library.json') return publicLibrary(env, url.origin);
  return serveFile(request, env, path);
}

// ---------- Public side ----------

function publicHeaders() {
  return { 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' };
}

function studioPage() {
  return new Response(studioHtml, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data: https://i.ytimg.com; media-src 'self' blob:; connect-src 'self'; frame-src https://www.youtube-nocookie.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    },
  });
}

async function publicLibrary(env, origin) {
  const { library } = await readLibrary(env);
  return Response.json(publicView(library, origin), { headers: { ...publicHeaders(), 'Cache-Control': 'public, max-age=60' } });
}

// The site reports a play when a visitor starts a video with sound. Only a daily total is kept.
async function countPlay(request, env) {
  const done = new Response(null, { status: 204, headers: publicHeaders() });
  const origin = request.headers.get('Origin') || '';
  if (!env.STATS || !(origin === new URL(request.url).origin || /^https:\/\/(www\.)?nightpeakstudio\.com$/.test(origin))) return done;
  const key = (await request.text()).slice(0, 200);
  const { library } = await readLibrary(env);
  if (!library.videos.some((v) => v.key === key)) return done;
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  try {
    await env.STATS.prepare('INSERT INTO plays (day, key) VALUES (?, ?) ON CONFLICT (day, key) DO UPDATE SET n = n + 1').bind(day, key).run();
  } catch (err) {
    console.error(err); // Counting must never get in the way, even before the plays table exists.
  }
  return done;
}

async function serveFile(request, env, path) {
  let key;
  try {
    key = decodeURIComponent(path.slice(1));
  } catch {
    throw new HttpError(400, 'Bad address.');
  }
  if (key === LIBRARY_KEY) return notFound();

  let object;
  if (request.method === 'HEAD') {
    object = await env.BUCKET.head(key);
  } else {
    try {
      object = await env.BUCKET.get(key, { range: request.headers, onlyIf: request.headers });
    } catch (err) {
      if (!/10039/.test(String(err.message))) throw err;
      const info = await env.BUCKET.head(key);
      return new Response(null, { status: 416, headers: { ...publicHeaders(), 'Content-Range': 'bytes */' + (info ? info.size : 0) } });
    }
  }
  if (!object) return notFound();

  const headers = new Headers(publicHeaders());
  object.writeHttpMetadata(headers);
  // Files added through the Cloudflare dashboard or wrangler may have no type recorded.
  if (!headers.has('Content-Type')) headers.set('Content-Type', TYPE_BY_EXT[key.split('.').pop().toLowerCase()] || 'application/octet-stream');
  headers.set('ETag', object.httpEtag);
  headers.set('Accept-Ranges', 'bytes');
  // Uploads from the studio page get a new name each time, so browsers can keep them for good.
  const permanent = VIDEO_KEY.test(key) || STILL_KEY.test(key);
  headers.set('Cache-Control', permanent ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');

  if (request.method === 'HEAD') {
    headers.set('Content-Length', String(object.size));
    return new Response(null, { headers });
  }
  if (!object.body) {
    const failedMatch = request.headers.has('If-Match') || request.headers.has('If-Unmodified-Since');
    return new Response(null, { status: failedMatch ? 412 : 304, headers });
  }
  if (/^bytes=(\d+-\d*|-\d+)$/.test(request.headers.get('Range') || '') && object.range) {
    const offset = object.range.offset ?? 0;
    const length = object.range.length ?? object.size - offset;
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${object.size}`);
    headers.set('Content-Length', String(length));
    return new Response(object.body, { status: 206, headers });
  }
  headers.set('Content-Length', String(object.size));
  return new Response(object.body, { headers });
}

function notFound() {
  return new Response('Not found', { status: 404, headers: publicHeaders() });
}

// ---------- Private side, used by the studio page ----------

async function api(request, env, url) {
  const action = request.method + ' ' + url.pathname.slice('/api/'.length);
  const q = url.searchParams;

  switch (action) {
    case 'GET library': {
      const [saved, stored, plays] = await Promise.all([readLibrary(env), usage(env), playCounts(env)]);
      // Finished uploads that never reached the list, for example because the page closed at the end.
      const listed = new Set(saved.library.videos.map((v) => v.key));
      const loose = stored.files.filter((f) => !listed.has(f.key) && Date.now() - f.at > 15 * 60 * 1000).map(({ key, bytes }) => ({ key, bytes }));
      return json({ ...saved, usedBytes: stored.usedBytes, maxBytes: stored.maxBytes, plays, loose });
    }

    case 'PUT library': {
      const { library, version } = await request.json();
      return json(await saveLibrary(env, library, version));
    }

    case 'POST videos': {
      const { video, place, replaces } = await request.json();
      return json({ ...(await addVideo(env, video, place, replaces)), ...(await space(env)) });
    }

    case 'DELETE videos': {
      const key = q.get('key') || '';
      const stories = q.get('sure') ? [] : await storiesUsing(env, key);
      if (stories.length) return json({ stories }, 409);
      return json({ ...(await deleteVideo(env, key)), ...(await space(env)) });
    }

    case 'GET youtube': {
      const id = q.get('id') || '';
      if (!/^[\w-]{11}$/.test(id)) throw new HttpError(400, 'That does not look like a YouTube link.');
      const found = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
      if (!found.ok) throw new HttpError(404, 'YouTube did not find that video, or it is private.');
      const { title } = await found.json();
      return json({ title });
    }

    case 'POST uploads': {
      const { title, size, type } = await request.json();
      const ext = VIDEO_TYPES[type];
      if (!ext) throw new HttpError(415, 'Please export the video as an MP4 first.');
      if (!Number.isSafeInteger(size) || size <= 0) throw new HttpError(400, 'That file looks empty.');
      const { usedBytes, maxBytes } = await space(env);
      if (usedBytes + size > maxBytes) {
        throw new HttpError(413, 'This video would go past your free storage limit. Delete a video or upload a smaller file.');
      }
      const name = slug(title) + '-' + crypto.randomUUID().slice(0, 8);
      const key = `videos/${name}.${ext}`;
      const upload = await env.BUCKET.createMultipartUpload(key, { httpMetadata: { contentType: type } });
      return json({ key, uploadId: upload.uploadId, partSize: PART_SIZE });
    }

    case 'PUT uploads/part': {
      const part = Number(q.get('part'));
      if (!Number.isInteger(part) || part < 1 || part > 10000) throw new HttpError(400, 'Bad part number.');
      const length = Number(request.headers.get('Content-Length'));
      if (!length || length > PART_SIZE) throw new HttpError(400, 'Bad part size.');
      const uploaded = await resume(env, q.get('key'), q.get('uploadId')).uploadPart(part, request.body);
      return json(uploaded);
    }

    case 'POST uploads/finish': {
      const { key, uploadId, parts } = await request.json();
      const object = await resume(env, key, uploadId).complete(parts);
      return json({ key, bytes: object.size });
    }

    case 'POST uploads/cancel': {
      const { key, uploadId } = await request.json();
      await resume(env, key, uploadId).abort();
      return json({ ok: true });
    }

    case 'PUT stills': {
      const video = q.get('video') || '';
      if (!VIDEO_KEY.test(video)) throw new HttpError(400, 'Bad video name.');
      const image = await request.arrayBuffer();
      const start = new Uint8Array(image.slice(0, 3));
      const isJpeg = start[0] === 0xff && start[1] === 0xd8 && start[2] === 0xff;
      if (!isJpeg || image.byteLength > MAX_STILL_BYTES) throw new HttpError(400, 'Bad still image.');
      // A new name each time, because browsers keep still images for good.
      const key = video.replace(/^videos\//, 'stills/').replace(/\.\w+$/, `-t${crypto.randomUUID().slice(0, 6)}.jpg`);
      await env.BUCKET.put(key, image, { httpMetadata: { contentType: 'image/jpeg' } });
      return json({ key });
    }
  }
  throw new HttpError(404, 'Unknown request.');
}

function resume(env, key, uploadId) {
  if (!VIDEO_KEY.test(key || '') || !uploadId) throw new HttpError(400, 'Bad upload.');
  return env.BUCKET.resumeMultipartUpload(key, uploadId);
}

async function storiesUsing(env, key) {
  if (!env.BLOG) return [];
  const { objects } = await env.BLOG.list({ prefix: 'posts/' });
  const stories = await Promise.all(objects.map(async (o) => (await env.BLOG.get(o.key))?.json()));
  return stories.filter((s) => s && JSON.stringify([s.draft, s.live]).includes(JSON.stringify(key))).map((s) => s.draft.title || 'Untitled');
}

async function playCounts(env) {
  if (!env.STATS) return {};
  try {
    const { results } = await env.STATS.prepare('SELECT key, SUM(n) n FROM plays GROUP BY key').all();
    return Object.fromEntries(results.map((r) => [r.key, r.n]));
  } catch (err) {
    console.error(err);
    return {};
  }
}

async function usage(env) {
  let usedBytes = 0;
  const files = [];
  let cursor;
  do {
    const page = await env.BUCKET.list({ cursor });
    for (const object of page.objects) {
      usedBytes += object.size;
      if (VIDEO_KEY.test(object.key)) files.push({ key: object.key, bytes: object.size, at: object.uploaded.getTime() });
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return { files, usedBytes, maxBytes: Number(env.MAX_TOTAL_GB || 9.5) * 1e9 };
}

async function space(env) {
  const { usedBytes, maxBytes } = await usage(env);
  return { usedBytes, maxBytes };
}

function slug(title) {
  return String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '') || 'video';
}

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}
