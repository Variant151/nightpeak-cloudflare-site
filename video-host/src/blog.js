import writeHtml from './write.html';
import { requirePassword } from './worker.js';

// Stories and photos live in their own private bucket, so drafts are never served as files.
const INDEX_KEY = '_index.json';
const SITE = 'https://nightpeakstudio.com';
const MEDIA = 'https://media.nightpeakstudio.com';
const COOKIE = '__Host-np_write';
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const ID = /^[a-z0-9]{8}$/;
const IMAGE = /^images\/[a-z0-9]{8}\/[a-f0-9]{12}\.jpg$/;
const VIDEO = /^videos\/[a-z0-9-]+\.(mp4|webm)$/;
const STILL = /^stills\/[a-z0-9-]+\.jpg$/;

const fail = (status, message) => Object.assign(new Error(message), { status });

// Returns nothing for addresses that belong to the video host.
export async function blog(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const isBlog = path === '/blog' || path.startsWith('/blog/');
  const isWrite = path === '/write' || path.startsWith('/write/');
  if (!isBlog && !isWrite) return null;
  try {
    if (path.startsWith('/write/api/')) return await api(request, env, url, path.slice('/write/api/'.length));
    if (request.method !== 'GET' && request.method !== 'HEAD') throw fail(405, 'Method not allowed.');
    if (path === '/write/app.webmanifest') return manifest();
    if (path === '/write') return html(writeHtml, 200, true);
    if (path.startsWith('/blog/images/')) return await image(env, path.slice('/blog/'.length));
    // The public blog has one address, so it opens and closes together with the site.
    if (url.origin === MEDIA) return Response.redirect(SITE + path + url.search, 302);
    if (path === '/blog') return await listPage(env, url);
    if (path === '/blog/feed.xml') return await feed(env);
    return await storyPage(env, path.slice('/blog/'.length));
  } catch (err) {
    if (!err.status) console.error(err);
    const message = err.status ? err.message : 'Something went wrong. Please try again.';
    return isWrite ? json({ error: message }, err.status || 500) : html(layout({ title: 'Not available', body: `<main class="none"><h1>${esc(message)}</h1><p><a href="/blog">All stories</a></p></main>` }), err.status || 500);
  }
}

// ---------- Storage ----------

async function read(env, key) {
  const object = await env.BLOG.get(key);
  return object ? { data: await object.json(), version: object.etag } : { data: null, version: null };
}

async function write(env, key, data, version) {
  const saved = await env.BLOG.put(key, JSON.stringify(data), {
    httpMetadata: { contentType: 'application/json' },
    onlyIf: version ? { etagMatches: version } : { etagDoesNotMatch: '*' },
  });
  return saved ? saved.etag : null;
}

async function changeIndex(env, change) {
  for (let tries = 0; tries < 4; tries++) {
    const { data, version } = await read(env, INDEX_KEY);
    const posts = data ? data.posts : [];
    const next = change(posts);
    if (await write(env, INDEX_KEY, { posts: next }, version)) return;
  }
  throw fail(409, 'Another save was in progress. Please try again.');
}

async function publicPosts(env) {
  const { data } = await read(env, INDEX_KEY);
  const now = new Date().toISOString();
  return (data ? data.posts : [])
    .filter((p) => p.live && p.publishedAt <= now)
    .sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));
}

// ---------- Writing page API ----------

async function api(request, env, url, name) {
  if (request.method !== 'GET' && request.headers.get('Origin') !== url.origin) throw fail(403, 'Forbidden.');
  if (name === 'signin' && request.method === 'POST') {
    if (env.SIGN_INS) {
      const { success } = await env.SIGN_INS.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
      if (!success) throw fail(429, 'Too many tries. Wait a minute, then try again.');
    }
    await requirePassword(request, env);
    const expires = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(`${expires}.${await sign(expires, env)}`, SESSION_SECONDS) });
  }
  if (name === 'signout' && request.method === 'POST') return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
  if (!(await signedIn(request, env))) throw fail(401, 'Please sign in.');

  if (name === 'posts') return json({ posts: ((await read(env, INDEX_KEY)).data || { posts: [] }).posts });

  const id = url.searchParams.get('id') || '';
  if (!ID.test(id)) throw fail(400, 'Bad story address.');
  const key = `posts/${id}.json`;
  switch (request.method + ' ' + name) {
    case 'GET post': {
      const { data, version } = await read(env, key);
      if (!data) throw fail(404, 'That story is no longer here.');
      return json({ post: data, version });
    }
    case 'PUT post': return savePost(env, id, key, await request.json());
    case 'DELETE post': {
      // Off the blog first, then the story and its photos.
      await changeIndex(env, (posts) => posts.filter((p) => p.id !== id));
      const { objects } = await env.BLOG.list({ prefix: `images/${id}/` });
      await env.BLOG.delete([key, ...objects.map((o) => o.key)]);
      return json({ ok: true });
    }
    case 'PUT image': {
      const body = await request.arrayBuffer();
      const start = new Uint8Array(body.slice(0, 3));
      if (start[0] !== 0xff || start[1] !== 0xd8 || start[2] !== 0xff || body.byteLength > MAX_IMAGE_BYTES) throw fail(400, 'That photo could not be used.');
      if ((await usedBytes(env)) + body.byteLength > Number(env.MAX_BLOG_MB || 300) * 1e6) throw fail(413, 'Blog photo storage is full. Delete an old story first.');
      const imageKey = `images/${id}/${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}.jpg`;
      await env.BLOG.put(imageKey, body, { httpMetadata: { contentType: 'image/jpeg' } });
      return json({ key: imageKey });
    }
  }
  throw fail(404, 'Unknown request.');
}

async function savePost(env, id, key, { draft, version, action, publishAt }) {
  const before = await read(env, key);
  if (before.version !== (version || null)) throw fail(409, 'This story was changed somewhere else. Go back and open it again.');
  const post = before.data || { id, slug: '', live: null, publishedAt: '' };
  post.draft = clean(draft);
  post.updatedAt = new Date().toISOString();

  if (action === 'publish') {
    if (!post.draft.title) throw fail(400, 'Add a title before you publish.');
    const { data } = await read(env, INDEX_KEY);
    const taken = new Set((data ? data.posts : []).filter((p) => p.id !== id).map((p) => p.slug));
    if (!post.slug) {
      const base = slugify(post.draft.title);
      post.slug = base;
      for (let n = 2; taken.has(post.slug); n++) post.slug = `${base}-${n}`;
    }
    const when = publishAt ? new Date(publishAt) : null;
    if (when && isNaN(when)) throw fail(400, 'That date could not be read.');
    if (when) post.publishedAt = when.toISOString();
    else if (!post.publishedAt || post.publishedAt > post.updatedAt) post.publishedAt = post.updatedAt;
    post.live = post.draft;
  }
  if (action === 'unpublish') post.live = null;

  const saved = await write(env, key, post, before.version);
  if (!saved) throw fail(409, 'This story was changed somewhere else. Go back and open it again.');
  const card = (d) => ({ title: d.title, tag: d.tag, cover: d.cover, summary: d.summary || excerpt(d.blocks), minutes: minutes(d.blocks) });
  const entry = {
    id, slug: post.slug, publishedAt: post.publishedAt, updatedAt: post.updatedAt,
    title: post.draft.title,
    live: post.live && card(post.live),
    edited: !!post.live && JSON.stringify(post.live) !== JSON.stringify(post.draft),
  };
  await changeIndex(env, (posts) => [entry, ...posts.filter((p) => p.id !== id)]);
  return json({ version: saved, entry });
}

async function usedBytes(env) {
  let total = 0, cursor;
  do {
    const page = await env.BLOG.list({ cursor });
    for (const o of page.objects) total += o.size;
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return total;
}

// Only known block types and plain text are stored. Every page is drawn from this, never from pasted HTML.
function clean(d) {
  const text = (v, max) => String(v || '').trim().slice(0, max);
  const link = (v) => (/^(https?:\/\/|mailto:)/i.test(v || '') ? String(v).slice(0, 2000) : undefined);
  const runs = (list) => (Array.isArray(list) ? list : []).slice(0, 2000)
    .map((r) => ({ s: String(r.s || ''), b: r.b ? 1 : undefined, i: r.i ? 1 : undefined, a: link(r.a) })).filter((r) => r.s);
  const block = (b) => {
    switch (b && b.type) {
      case 'p': case 'h2': case 'quote': return { type: b.type, runs: runs(b.runs) };
      case 'ul': case 'ol': return { type: b.type, items: (b.items || []).slice(0, 500).map(runs) };
      case 'hr': return { type: 'hr' };
      case 'image': return IMAGE.test(b.key) ? { type: 'image', key: b.key, w: Number(b.w) || 0, h: Number(b.h) || 0, caption: text(b.caption, 300) } : null;
      case 'video': return VIDEO.test(b.key) ? { type: 'video', key: b.key, still: STILL.test(b.still) ? b.still : '', caption: text(b.caption, 300) } : null;
      case 'youtube': return /^[\w-]{11}$/.test(b.id) ? { type: 'youtube', id: b.id, caption: text(b.caption, 300) } : null;
    }
    return null;
  };
  if (!d || !Array.isArray(d.blocks) || d.blocks.length > 2000) throw fail(400, 'That story could not be read.');
  return {
    title: text(d.title, 200), tag: text(d.tag, 40), summary: text(d.summary, 300),
    cover: IMAGE.test(d.cover) ? d.cover : '',
    blocks: d.blocks.map(block).filter(Boolean),
  };
}

// ---------- Sign-in ----------

const cookie = (value, age) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;

async function signedIn(request, env) {
  if ((env.ADMIN_PASSWORD || '').length < 16) return false;
  const found = (request.headers.get('Cookie') || '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='));
  const [expires, signature] = (found || '').slice(COOKIE.length + 1).split('.');
  if (!/^\d+$/.test(expires) || !signature || Number(expires) < Date.now() / 1000) return false;
  const encode = (t) => new TextEncoder().encode(t);
  const right = await sign(expires, env);
  return signature.length === right.length && crypto.subtle.timingSafeEqual(encode(signature), encode(right));
}

// Signed with the password, so changing the password signs every device out.
async function sign(text, env) {
  const encode = (t) => new TextEncoder().encode(t);
  const key = await crypto.subtle.importKey('raw', encode(env.ADMIN_PASSWORD), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, encode('write:' + text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- Public pages ----------

async function listPage(env, url) {
  const all = await publicPosts(env);
  const tags = [...new Set(all.map((p) => p.live.tag).filter(Boolean))];
  const tag = tags.find((t) => t === url.searchParams.get('tag'));
  const posts = tag ? all.filter((p) => p.live.tag === tag) : all;
  const filters = tags.length > 1
    ? `<nav class="tags" aria-label="Topics"><a href="/blog"${tag ? '' : ' aria-current="true"'}>All</a>${tags.map((t) => `<a href="/blog?tag=${encodeURIComponent(t)}"${t === tag ? ' aria-current="true"' : ''}>${esc(t)}</a>`).join('')}</nav>` : '';
  const row = (p, i) => `<li><a class="${i ? 'row' : 'lead'}" href="/blog/${p.slug}">${art(p, i)}<div><h2 style="view-transition-name:t-${p.id}">${esc(p.live.title)}</h2><p class="sum">${esc(p.live.summary)}</p>${meta(p)}</div></a></li>`;
  const body = `<section class="sky"><h1>Stories<br>after dark</h1><div class="horizon" aria-hidden="true"></div></section>
<main class="list">${filters}${posts.length ? `<ol>${posts.map(row).join('')}</ol>` : '<p class="empty">The first story is on its way.</p>'}</main>
<script>var h=new Date(),t=(h.getHours()+h.getMinutes()/60)/24;document.querySelector('.horizon').style.setProperty('--sun',(8+t*84)+'%')</script>`;
  return html(layout({ title: 'Blog', description: 'Stories after dark. Ideas beyond the horizon.', path: '/blog', body }));
}

async function storyPage(env, slug) {
  const posts = await publicPosts(env);
  const at = posts.findIndex((p) => p.slug === slug);
  if (at < 0) throw fail(404, 'That story isn’t here.');
  const p = posts[at];
  const { data } = await read(env, `posts/${p.id}.json`);
  if (!data || !data.live) throw fail(404, 'That story isn’t here.');
  const next = posts[at + 1] || (at > 0 ? posts[0] : null);
  const body = `<div class="progress" aria-hidden="true"></div><main><article>
<header class="head"><h1 style="view-transition-name:t-${p.id}">${esc(data.live.title)}</h1>${meta(p)}</header>
${data.live.cover ? art(p, 0) : ''}
<div class="prose">${data.live.blocks.map(block).join('\n')}</div>
<p class="share"><button type="button" id="share">Share this story</button></p></article>
${next ? `<a class="next" href="/blog/${next.slug}"><span>Read next</span><strong style="view-transition-name:t-${next.id}">${esc(next.live.title)}</strong></a>` : ''}</main>
<script>document.getElementById('share').onclick=async function(){var b=this,u=location.href;try{if(navigator.share)await navigator.share({title:document.title,url:u});else{await navigator.clipboard.writeText(u);b.textContent='Link copied'}}catch(e){}}</script>`;
  return html(layout({ title: data.live.title, description: p.live.summary, path: `/blog/${slug}`, cover: data.live.cover, date: p.publishedAt, body }));
}

// Stories without a cover get their own night sky, always the same one for the same story.
function art(p, i) {
  const name = `view-transition-name:c-${p.id}`;
  if (p.live.cover) return `<img class="art" style="${name}" src="/blog/${p.live.cover}" alt=""${i ? ' loading="lazy"' : ' fetchpriority="high"'}>`;
  let n = 7;
  for (const c of p.id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const pick = (min, max, shift) => min + ((n >>> shift) % (max - min));
  return `<div class="art" aria-hidden="true" style="${name};--x:${pick(5, 95, 0)}%;--y:${pick(75, 120, 5)}%;--x2:${pick(0, 100, 9)}%;--h:${pick(160, 200, 13)};--h2:${pick(215, 285, 17)}"></div>`;
}

const day = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' });
const meta = (p) => `<p class="meta"><time datetime="${p.publishedAt}">${day(p.publishedAt)}</time><span>${p.live.minutes} min</span>${p.live.tag ? `<span>${esc(p.live.tag)}</span>` : ''}</p>`;

function inline(runs) {
  return runs.map((r) => {
    let s = esc(r.s).replace(/\n/g, '<br>');
    if (r.b) s = `<strong>${s}</strong>`;
    if (r.i) s = `<em>${s}</em>`;
    return r.a ? `<a href="${esc(r.a)}" rel="noopener">${s}</a>` : s;
  }).join('');
}

function block(b) {
  const caption = b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : '';
  switch (b.type) {
    case 'p': return b.runs.length ? `<p>${inline(b.runs)}</p>` : '';
    case 'h2': return `<h2>${inline(b.runs)}</h2>`;
    case 'quote': return `<blockquote>${inline(b.runs)}</blockquote>`;
    case 'ul': case 'ol': return `<${b.type}>${b.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${b.type}>`;
    case 'hr': return '<hr>';
    case 'image': return `<figure><img src="/blog/${b.key}" alt="${esc(b.caption)}"${b.w ? ` width="${b.w}" height="${b.h}"` : ''} loading="lazy">${caption}</figure>`;
    case 'video': return `<figure><video controls playsinline preload="${b.still ? 'none' : 'metadata'}" src="${MEDIA}/${b.key}"${b.still ? ` poster="${MEDIA}/${b.still}"` : ''}></video>${caption}</figure>`;
    case 'youtube': return `<figure><iframe src="https://www.youtube-nocookie.com/embed/${b.id}" title="${esc(b.caption || 'Video')}" allowfullscreen loading="lazy"></iframe>${caption}</figure>`;
  }
  return '';
}

const plain = (blocks) => blocks.flatMap((b) => (b.runs ? [b.runs] : b.items || [])).map((runs) => runs.map((r) => r.s).join('')).join(' ').replace(/\s+/g, ' ').trim();
const minutes = (blocks) => Math.max(1, Math.round(plain(blocks).split(' ').length / 220));
function excerpt(blocks) {
  const t = plain(blocks.filter((b) => b.type === 'p'));
  return t.length <= 160 ? t : t.slice(0, 160).replace(/\s+\S*$/, '') + '…';
}
const slugify = (t) => t.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '') || 'story';
const esc = (t) => String(t || '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function feed(env) {
  const items = (await publicPosts(env)).slice(0, 30).map((p) => `<item><title>${esc(p.live.title)}</title><link>${SITE}/blog/${p.slug}</link><guid>${SITE}/blog/${p.slug}</guid><pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate><description>${esc(p.live.summary)}</description></item>`);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Nightpeak Studio</title><link>${SITE}/blog</link><description>Stories after dark.</description>${items.join('')}</channel></rss>`, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
}

async function image(env, key) {
  const object = IMAGE.test(key) ? await env.BLOG.get(key) : null;
  if (!object) return new Response('Not found', { status: 404 });
  return new Response(object.body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
}

function manifest() {
  return Response.json({ name: 'Nightpeak Write', short_name: 'Write', start_url: '/write', scope: '/write', display: 'standalone', background_color: '#07090D', theme_color: '#07090D' }, { headers: { 'Content-Type': 'application/manifest+json' } });
}

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
}

function html(body, status = 200, isPrivate = false) {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': isPrivate || status !== 200 ? 'no-store' : 'public, max-age=30',
      'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      ...(isPrivate ? { 'X-Robots-Tag': 'noindex' } : {}),
      'Content-Security-Policy': `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data: ${MEDIA}; media-src 'self' ${MEDIA}; frame-src https://www.youtube-nocookie.com; connect-src 'self'; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
    },
  });
}

function layout({ title, description = '', path = '', cover = '', date = '', body }) {
  const share = path ? `<link rel="canonical" href="${SITE}${path}"><meta name="description" content="${esc(description)}"><meta property="og:site_name" content="Nightpeak Studio"><meta property="og:type" content="${date ? 'article' : 'website'}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${SITE}${path}">${date ? `<meta property="article:published_time" content="${date}">` : ''}${cover ? `<meta property="og:image" content="${SITE}/blog/${cover}">` : ''}<meta name="twitter:card" content="${cover ? 'summary_large_image' : 'summary'}">` : '';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#07090D"><title>${esc(title)} | Nightpeak Studio</title>${share}<link rel="alternate" type="application/rss+xml" title="Nightpeak Studio" href="/blog/feed.xml"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:ital,wght@0,400;0,600;1,400&family=Space+Grotesk:wght@400;500&display=swap"><style>${CSS}</style></head><body><header class="top"><a class="mark" href="${SITE}/">Nightpeak</a><nav aria-label="Main"><a href="/blog">Blog</a><a href="${SITE}/video.html">Video</a><a href="${SITE}/websites.html">Websites</a></nav></header>${body}<footer><span>Nightpeak Studio</span><a href="/blog/feed.xml">RSS</a><a href="mailto:admin@nightpeakstudio.com">Say hello</a></footer></body></html>`;
}

const CSS = `
@view-transition{navigation:auto}
:root{--bg:#07090D;--ink:#EEF3F6;--dim:#8D9AA8;--line:#1B222C;--mint:#5EEAD4;--pad:clamp(1.25rem,5vw,4.5rem);--head:"Space Grotesk",system-ui,sans-serif;color-scheme:dark}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:400 1.0625rem/1.6 Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased;overflow-x:hidden}
a{color:inherit;text-decoration:none}
:focus-visible{outline:2px solid var(--mint);outline-offset:4px;border-radius:4px}
h1,h2,strong{text-wrap:balance}
.top{position:absolute;z-index:2;inset:0 0 auto;display:flex;justify-content:space-between;align-items:center;padding:calc(1rem + env(safe-area-inset-top)) var(--pad) 1rem;font-size:.94rem}
.mark{font:500 1.1rem var(--head);letter-spacing:-.02em}
.top nav{display:flex;gap:clamp(1rem,3vw,2rem);color:var(--dim)}
.top a,footer a,.tags a{padding:.6rem 0;transition:color .2s}
.top a:hover,footer a:hover,.tags a:hover{color:var(--mint)}
.sky{position:relative;height:min(74svh,46rem);display:flex;align-items:center;justify-content:center;text-align:center;overflow:hidden}
.sky h1{font:400 clamp(3.4rem,13vw,10.5rem)/.9 var(--head);letter-spacing:-.065em;margin:0 0 9vh;position:relative;z-index:1}
.horizon{--sun:50%;position:absolute;left:50%;bottom:0;width:max(170vw,80rem);height:clamp(6rem,20vh,11rem);transform:translateX(-50%)}
.horizon:before{content:"";position:absolute;inset:-70% 0 0;background:radial-gradient(38% 62% at calc(20% + var(--sun)*.6) 62%,rgb(94 234 212/.34),rgb(43 108 176/.16) 48%,transparent 75%);animation:breathe 9s ease-in-out infinite alternate}
.horizon:after{content:"";position:absolute;inset:0 0 auto;height:60rem;border-radius:50%/50%;background:linear-gradient(var(--bg),var(--bg)) padding-box,radial-gradient(34% 12rem at calc(20% + var(--sun)*.6) 0,#E9FFFB,var(--mint) 35%,rgb(94 234 212/.12) 100%) border-box;border:1.5px solid transparent}
@keyframes breathe{from{opacity:.65}to{opacity:1}}
.list,main{padding:0 var(--pad)}
.tags{display:flex;gap:1.5rem;overflow-x:auto;color:var(--dim);margin-bottom:1.5rem}
.tags [aria-current]{color:var(--ink)}
.list ol{list-style:none;margin:0 auto;padding:0;max-width:84rem}
.art{display:block;width:100%;object-fit:cover;background:radial-gradient(90% 70% at var(--x) var(--y),hsl(var(--h) 75% 62%/.85),transparent 70%),radial-gradient(80% 90% at var(--x2) 110%,hsl(var(--h2) 70% 48%/.75),transparent 72%),#0B0F17}
.list .art{border-radius:14px}
.list h2{font:400 clamp(1.45rem,2.6vw,2.1rem)/1.12 var(--head);letter-spacing:-.03em;margin:0;transition:color .25s}
.list a:hover h2{color:var(--mint)}
.sum{color:var(--dim);margin:.7rem 0 0;max-width:38rem}
.meta{display:flex;flex-wrap:wrap;gap:.2rem 1.25rem;color:var(--dim);font-size:.9rem;margin:.9rem 0 0;font-variant-numeric:tabular-nums}
.lead{display:grid;grid-template-columns:1.55fr 1fr;gap:clamp(1.5rem,4vw,4rem);align-items:end;padding-bottom:clamp(2.5rem,6vw,5rem)}
.lead .art{aspect-ratio:16/10}
.lead h2{font-size:clamp(2.1rem,4.6vw,4.2rem);line-height:1;letter-spacing:-.045em}
.row{display:grid;grid-template-columns:clamp(6.5rem,20vw,15rem) 1fr;gap:clamp(1rem,4vw,4rem);align-items:center;padding:clamp(1.1rem,2.2vw,1.8rem) 0;border-top:1px solid var(--line)}
.row .art{aspect-ratio:4/3}
.empty,.none{text-align:center;color:var(--dim);padding:3rem var(--pad) 8rem}
.none{padding-top:32vh}.none h1{font:400 2.2rem/1.1 var(--head);color:var(--ink)}.none a{color:var(--mint)}
.progress{position:fixed;z-index:3;inset:0 0 auto;height:2px;background:var(--mint);transform:scaleX(0);transform-origin:0 0}
@supports (animation-timeline:scroll()){.progress{animation:grow linear both;animation-timeline:scroll()}}
@keyframes grow{to{transform:scaleX(1)}}
.head{max-width:66rem;margin:0 auto;padding:clamp(8rem,20vh,13rem) 0 clamp(2rem,5vw,3.5rem);text-align:center}
.head h1{font:400 clamp(2.6rem,7.4vw,6.2rem)/.98 var(--head);letter-spacing:-.055em;margin:0;overflow-wrap:break-word}
.head .meta{justify-content:center;margin-top:1.6rem}
article>.art{max-width:84rem;margin:0 auto;aspect-ratio:16/9;border-radius:18px}
.prose{max-width:40rem;margin:clamp(2.5rem,6vw,4.5rem) auto 0;font-size:clamp(1.1rem,1.4vw,1.2rem);line-height:1.72;overflow-wrap:break-word}
.prose p,.prose ul,.prose ol{margin:0 0 1.35em}
.prose h2{font:500 1.7em/1.15 var(--head);letter-spacing:-.03em;margin:2em 0 .6em}
.prose a{color:var(--mint);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.2em}
.prose strong{font-weight:600}
.prose li{margin:.4em 0;padding-left:.3em}.prose li::marker{color:var(--mint)}
.prose blockquote{font:400 1.55em/1.28 var(--head);letter-spacing:-.025em;margin:1.4em 0;color:var(--mint)}
.prose hr{border:0;height:1px;margin:3em 0;background:linear-gradient(90deg,transparent,var(--mint),transparent)}
.prose figure{margin:2.4em 0}
.prose figure img,.prose video{display:block;width:100%;height:auto;max-height:82svh;object-fit:contain;border-radius:14px;background:#0B0F17}
.prose iframe{display:block;width:100%;aspect-ratio:16/9;border:0;border-radius:14px}
figcaption{color:var(--dim);font-size:.9rem;margin-top:.7rem;text-align:center}
@media(min-width:62rem){.prose figure{margin-inline:-7rem}}
.share{text-align:center;margin:4rem 0 0}
button{font:500 1rem Inter,system-ui,sans-serif;color:var(--ink);background:none;border:1px solid #2C3643;border-radius:99px;padding:.8rem 1.5rem;cursor:pointer;transition:border-color .2s,color .2s}
button:hover{border-color:var(--mint);color:var(--mint)}
.next{display:block;max-width:66rem;margin:clamp(4rem,10vw,8rem) auto 0;padding-top:2.2rem;border-top:1px solid var(--line);text-align:center;color:var(--dim)}
.next strong{display:block;font:400 clamp(1.8rem,4.4vw,3.6rem)/1.05 var(--head);letter-spacing:-.045em;color:var(--ink);margin-top:.7rem;transition:color .25s}
.next:hover strong{color:var(--mint)}
footer{display:flex;gap:1.5rem;align-items:center;color:var(--dim);font-size:.9rem;padding:clamp(4rem,9vw,7rem) var(--pad) calc(1.5rem + env(safe-area-inset-bottom))}
footer span{margin-right:auto}
@media(max-width:46rem){.lead{grid-template-columns:1fr;gap:1.3rem}.sky{height:62svh}.row .sum{display:none}.row .meta span:last-child:not(:nth-child(2)){display:none}article>.art{width:calc(100% + 2*var(--pad));margin-inline:calc(-1*var(--pad));border-radius:0;aspect-ratio:4/3}}
@media(prefers-reduced-motion:reduce){@view-transition{navigation:none}*{animation-duration:0s!important;transition:none!important}}
`;
