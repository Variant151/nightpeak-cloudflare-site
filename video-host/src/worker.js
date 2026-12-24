import studioHtml from './studio.html';

// Private record of what the site shows. Visitors get the /library.json version of it.
const LIBRARY_KEY = '_library.json';
const PART_SIZE = 10 * 1024 * 1024; // Under Cloudflare's 100 MB request limit on free domains.
const MAX_STILL_BYTES = 3 * 1024 * 1024;
const MIN_PASSWORD_LENGTH = 16;
const VIDEO_TYPES = { 'video/mp4': 'mp4', 'video/webm': 'webm' };
const TYPE_BY_EXT = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const VIDEO_KEY = /^videos\/[a-z0-9-]+\.(mp4|webm)$/;
const STILL_KEY = /^stills\/[a-z0-9-]+\.jpg$/;
const EMPTY_LIBRARY = { background: null, videos: [] };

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
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: 'Something went wrong on the video host. Please try again.' }, 500);
    }
  },
};

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path.startsWith('/api/')) {
    await requirePassword(request, env);
    return api(request, env, url);
  }
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: { ...publicHeaders(), 'Access-Control-Allow-Methods': 'GET, HEAD', 'Access-Control-Allow-Headers': 'Range' },
    });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') throw new HttpError(405, 'Method not allowed.');
  if (path === '/') return Response.redirect(url.origin + '/studio', 302);
  if (path === '/studio') return studioPage();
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
      'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    },
  });
}

async function publicLibrary(env, origin) {
  const { library } = await readLibrary(env);
  const link = (key) => (key ? origin + '/' + key : '');
  const body = {
    background: library.background && { url: link(library.background.key), poster: link(library.background.still) },
    videos: library.videos.map((v) => ({
      title: v.title,
      subtitle: v.subtitle,
      type: v.type,
      featured: v.featured,
      duration: v.duration,
      src: link(v.key),
      poster: link(v.still),
    })),
  };
  return Response.json(body, { headers: { ...publicHeaders(), 'Cache-Control': 'public, max-age=60' } });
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

export async function requirePassword(request, env) {
  if ((env.ADMIN_PASSWORD || '').length < MIN_PASSWORD_LENGTH) {
    throw new HttpError(503, `Set an ADMIN_PASSWORD of at least ${MIN_PASSWORD_LENGTH} characters before using this page.`);
  }
  const given = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const [a, b] = await Promise.all([digest(given), digest(encodeURIComponent(env.ADMIN_PASSWORD))]);
  if (!crypto.subtle.timingSafeEqual(a, b)) throw new HttpError(401, 'That password is not right.');
}

async function api(request, env, url) {
  const action = request.method + ' ' + url.pathname.slice('/api/'.length);
  const q = url.searchParams;

  switch (action) {
    case 'GET library':
      return json({ ...(await readLibrary(env)), ...(await usage(env)) });

    case 'PUT library': {
      const { library, version } = await request.json();
      return saveLibrary(env, library, version);
    }

    case 'POST uploads': {
      const { title, size, type } = await request.json();
      const ext = VIDEO_TYPES[type];
      if (!ext) throw new HttpError(415, 'Please export the video as an MP4 first.');
      if (!Number.isSafeInteger(size) || size <= 0) throw new HttpError(400, 'That file looks empty.');
      const { usedBytes, maxBytes } = await usage(env);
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
      const key = video.replace(/^videos\//, 'stills/').replace(/\.\w+$/, '.jpg');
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

async function readLibrary(env) {
  const object = await env.BUCKET.get(LIBRARY_KEY);
  if (!object) return { library: EMPTY_LIBRARY, version: null };
  return { library: await object.json(), version: object.etag };
}

async function saveLibrary(env, input, version) {
  const library = cleanLibrary(input);
  const wanted = libraryKeys(library);
  const missing = await Promise.all([...wanted].map(async (key) => ((await env.BUCKET.head(key)) ? null : key)));
  if (missing.some(Boolean)) throw new HttpError(409, 'One of these videos is no longer stored. Reload the page.');

  const before = await readLibrary(env);
  const stale = new HttpError(409, 'The list changed in another tab. Reload the page and try again.');
  if (before.version !== (version || null)) throw stale;
  const saved = await env.BUCKET.put(LIBRARY_KEY, JSON.stringify(library, null, 2), {
    httpMetadata: { contentType: 'application/json' },
    onlyIf: version ? { etagMatches: version } : { etagDoesNotMatch: '*' },
  });
  if (!saved) throw stale;

  // Files leave storage only after the list that no longer uses them is saved.
  const removed = [...libraryKeys(before.library)].filter((key) => !wanted.has(key));
  if (removed.length) await env.BUCKET.delete(removed);
  return json({ library, version: saved.etag, ...(await usage(env)) });
}

function libraryKeys(library) {
  return new Set([library.background, ...library.videos].filter(Boolean).flatMap((v) => [v.key, v.still]).filter(Boolean));
}

function cleanLibrary(input) {
  if (!input || !Array.isArray(input.videos) || input.videos.length > 200) throw new HttpError(400, 'Bad video list.');
  const files = (v) => {
    if (!v || !VIDEO_KEY.test(v.key) || (v.still && !STILL_KEY.test(v.still))) throw new HttpError(400, 'Bad video list.');
    return { key: v.key, still: v.still || '', bytes: Number(v.bytes) || 0 };
  };
  const text = (value, max) => String(value || '').trim().slice(0, max);
  return {
    background: input.background ? files(input.background) : null,
    videos: input.videos.map((v) => ({
      ...files(v),
      title: text(v.title, 120) || 'Untitled',
      subtitle: text(v.subtitle, 300),
      type: v.type === 'vertical' ? 'vertical' : 'landscape',
      featured: v.featured === true,
      duration: text(v.duration, 10),
    })),
  };
}

async function usage(env) {
  let usedBytes = 0;
  let cursor;
  do {
    const page = await env.BUCKET.list({ cursor });
    for (const object of page.objects) usedBytes += object.size;
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return { usedBytes, maxBytes: Number(env.MAX_TOTAL_GB || 9.5) * 1e9 };
}

function slug(title) {
  return String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '') || 'video';
}

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}
