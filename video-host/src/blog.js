import writeHtml from './write.html';
import { signIn, signOutCookie, requireSignIn } from './auth.js';
import { readLibrary } from './library.js';
import { peak } from './peak.js';
import { sections, findTopic, topicAt, isIn } from './topics.js';

// The writing page gets the topic list from topics.js.
const writePage = writeHtml.replace('/*TOPICS*/[]', () => JSON.stringify(sections.map((s) => [s.name, s.topics.map((t) => t.name)])));

// Stories and photos live in their own private bucket, so drafts are never served as files.
const INDEX_KEY = '_index.json';
const SITE = 'https://nightpeakstudio.com';
const MEDIA = 'https://media.nightpeakstudio.com';
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const ID = /^[a-z0-9]{8}$/;
const IMAGE = /^images\/[a-z0-9]{8}\/[a-f0-9]{12}\.jpg$/;
const VIDEO = /^videos\/[a-z0-9-]+\.(mp4|webm)$/;
const STILL = /^stills\/[a-z0-9-]+\.jpg$/;

const RESERVED = ['all', 'images', 'view', 'preview', 'topic'];
const MAX_VERSIONS = 60;

const fail = (status, message) => Object.assign(new Error(message), { status });

// Returns nothing for addresses that belong to the video host.
export async function blog(request, env) {
  const response = await answer(request, env);
  // Previews on workers.dev stay out of search engines.
  if (!response || !new URL(request.url).hostname.endsWith('.workers.dev')) return response;
  const copy = new Response(response.body, response);
  copy.headers.set('X-Robots-Tag', 'noindex');
  return copy;
}

async function answer(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const isBlog = path === '/blog' || path.startsWith('/blog/');
  if (path === '/blog.html' || path === '/post.html') return Response.redirect(url.origin + '/blog', 301);
  const isWrite = path === '/write' || path.startsWith('/write/');
  if (!isBlog && !isWrite) return null;
  try {
    if (path.startsWith('/write/api/')) return await api(request, env, url, path.slice('/write/api/'.length));
    if (path === '/blog/view' && request.method === 'POST') return await countView(request, env, url);
    if (request.method !== 'GET' && request.method !== 'HEAD') throw fail(405, 'Method not allowed.');
    if (path === '/write/app.webmanifest') return manifest();
    if (path === '/write/preview') return await previewPage(request, env, url);
    if (path === '/write') return html(writePage, 200, true);
    if (path.startsWith('/blog/images/')) return await image(env, path.slice('/blog/'.length));
    if (path === '/blog/peak.svg') {
      const svg = peak((url.searchParams.get('t') || '').slice(0, 200), url.searchParams.get('s'));
      return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=604800', 'Content-Security-Policy': "default-src 'none'", 'X-Content-Type-Options': 'nosniff' } });
    }
    // The public blog has one address, so it opens and closes together with the site.
    if (url.origin === MEDIA) return Response.redirect(SITE + path + url.search, 302);
    if (path === '/blog') return await deckPage(env);
    if (path === '/blog/all') return await allPage(env, url);
    if (path.startsWith('/blog/topic/')) return await topicPage(env, path.slice('/blog/topic/'.length));
    if (path === '/blog/feed.xml') return await feed(env);
    if (path === '/blog/sitemap.xml') return await sitemap(env);
    return await storyPage(env, path.slice('/blog/'.length));
  } catch (err) {
    if (!err.status) console.error(err);
    const message = err.status ? err.message : 'Something went wrong. Please try again.';
    return isWrite && path !== '/write/preview' ? json({ error: message }, err.status || 500) : html(layout({ title: 'Not available', body: `<main class="none"><h1>${esc(message)}</h1><p><a href="/blog">All stories</a></p></main>` }), err.status || 500);
  }
}

// ---------- Storage ----------

export async function read(env, key) {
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

const pinnedFirst = (posts) => [...posts.filter((p) => p.pinned), ...posts.filter((p) => !p.pinned)];

// ---------- Writing page API ----------

async function api(request, env, url, name) {
  if (name === 'signin' && request.method === 'POST') {
    if (request.headers.get('Origin') !== url.origin) throw fail(403, 'Forbidden.');
    return json({ ok: true }, 200, { 'Set-Cookie': await signIn(request, env) });
  }
  await requireSignIn(request, env);
  if (name === 'signout' && request.method === 'POST') return json({ ok: true }, 200, { 'Set-Cookie': signOutCookie() });

  if (name === 'posts') return json({ posts: ((await read(env, INDEX_KEY)).data || { posts: [] }).posts });

  if (name === 'videos') {
    const { library } = await readLibrary(env);
    const first = new Set(library.layout.blog);
    return json({ videos: library.videos.filter((v) => !v.trashed && v.key.startsWith('videos/')).map((v) => ({ key: v.key, still: v.still, title: v.title, duration: v.duration, type: v.type, blog: first.has(v.key) })).sort((a, b) => b.blog - a.blog) });
  }
  if (name === 'stats') return json(await stats(env));
  if (name === 'export') {
    const { data } = await read(env, INDEX_KEY);
    const stories = [];
    for (const p of data ? data.posts : []) stories.push((await read(env, `posts/${p.id}.json`)).data);
    return json({ exportedAt: new Date().toISOString(), stories });
  }

  const id = url.searchParams.get('id') || '';
  if (!ID.test(id)) throw fail(400, 'Bad story address.');
  const key = `posts/${id}.json`;
  switch (request.method + ' ' + name) {
    case 'GET post': {
      const { data, version } = await read(env, key);
      if (!data) throw fail(404, 'That story is no longer here.');
      return json({ post: data, version });
    }
    // A copy gets its own photos, so deleting one story never empties the other.
    case 'POST copy': {
      const to = url.searchParams.get('to') || '';
      if (!ID.test(to) || (await env.BLOG.head(`posts/${to}.json`))) throw fail(400, 'Bad story address.');
      const { data } = await read(env, key);
      if (!data) throw fail(404, 'That story is no longer here.');
      const { objects } = await env.BLOG.list({ prefix: `images/${id}/` });
      const size = objects.reduce((n, o) => n + o.size, 0);
      if ((await usedBytes(env)) + size > Number(env.MAX_BLOG_MB || 300) * 1e6) throw fail(413, 'Blog photo storage is full. Delete an old story first.');
      for (const o of objects) {
        const photo = await env.BLOG.get(o.key);
        await env.BLOG.put(o.key.replace(`images/${id}/`, `images/${to}/`), photo.body, { httpMetadata: { contentType: 'image/jpeg' } });
      }
      const draft = JSON.parse(JSON.stringify(data.draft).replaceAll(`"images/${id}/`, `"images/${to}/`));
      return savePost(env, to, `posts/${to}.json`, { draft: { ...draft, title: (draft.title || 'Untitled').slice(0, 190) + ' (copy)', slug: '', card: '', cardTitle: '' }, version: null });
    }
    case 'PUT post': return savePost(env, id, key, await request.json());
    case 'DELETE post': {
      // Off the blog first, then the story and its photos.
      await changeIndex(env, (posts) => posts.filter((p) => p.id !== id));
      const [images, versions] = await Promise.all([env.BLOG.list({ prefix: `images/${id}/` }), env.BLOG.list({ prefix: `history/${id}/` })]);
      await env.BLOG.delete([key, ...images.objects.map((o) => o.key), ...versions.objects.map((o) => o.key)]);
      return json({ ok: true });
    }
    case 'GET history': {
      const at = url.searchParams.get('at');
      if (at) {
        const { data } = await read(env, `history/${id}/${at}.json`);
        if (!data) throw fail(404, 'That version is no longer here.');
        return json({ draft: data });
      }
      const { objects } = await env.BLOG.list({ prefix: `history/${id}/`, include: ['customMetadata'] });
      return json({ versions: objects.map((o) => ({ at: o.key.slice(`history/${id}/`.length, -5), ...o.customMetadata })).reverse() });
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
  const post = before.data || { id, slug: '', old: [], live: null, publishedAt: '', keptAt: '' };
  post.draft = clean(draft);
  post.updatedAt = new Date().toISOString();

  if (action === 'publish') {
    if (!post.draft.title) throw fail(400, 'Add a title before you publish.');
    const { data } = await read(env, INDEX_KEY);
    const others = (data ? data.posts : []).filter((p) => p.id !== id);
    const taken = new Set(others.flatMap((p) => [p.slug, ...(p.old || [])]).concat(RESERVED));
    const wanted = slugify(post.draft.slug || post.slug || post.draft.title);
    let slug = wanted;
    for (let n = 2; taken.has(slug); n++) slug = `${wanted}-${n}`;
    // Links to an earlier address keep working.
    if (post.slug && post.slug !== slug) post.old = [...new Set([...post.old, post.slug])].filter((o) => o !== slug);
    post.slug = slug;
    post.draft.slug = slug;
    const when = publishAt ? new Date(publishAt) : null;
    if (when && isNaN(when)) throw fail(400, 'That date could not be read.');
    if (when) post.publishedAt = when.toISOString();
    else if (!post.publishedAt || post.publishedAt > post.updatedAt) post.publishedAt = post.updatedAt;
    post.live = post.draft;
  }
  if (action === 'unpublish') post.live = null;
  if (action === 'pin' || action === 'unpin') post.pinned = action === 'pin';
  // A version is kept on every publish, on request, and every ten minutes while writing.
  const keep = action === 'publish' || action === 'keep' || Date.now() - Date.parse(post.keptAt || 0) > 10 * 60 * 1000 || !post.keptAt;
  if (keep) post.keptAt = post.updatedAt;

  const saved = await write(env, key, post, before.version);
  if (!saved) throw fail(409, 'This story was changed somewhere else. Go back and open it again.');
  if (keep) await keepVersion(env, id, post, action);
  const entry = {
    id, slug: post.slug, old: post.old, publishedAt: post.publishedAt, updatedAt: post.updatedAt,
    title: post.draft.title, pinned: post.pinned === true,
    live: post.live && summaryOf(post.live),
    edited: !!post.live && JSON.stringify(post.live) !== JSON.stringify(post.draft),
  };
  await changeIndex(env, (posts) => [entry, ...posts.filter((p) => p.id !== id)]);
  return json({ version: saved, entry, slug: post.draft.slug });
}

const summaryOf = (d) => ({ title: d.title, tags: d.tags, noindex: d.noindex, cover: d.cover, summary: d.summary || excerpt(d.blocks), minutes: minutes(d.blocks) });

async function keepVersion(env, id, post, action) {
  const prefix = `history/${id}/`;
  await env.BLOG.put(`${prefix}${post.updatedAt}.json`, JSON.stringify(post.draft), {
    httpMetadata: { contentType: 'application/json' },
    customMetadata: { title: encodeURIComponent(post.draft.title.slice(0, 80)), words: String(words(post.draft.blocks)), kind: action === 'publish' ? 'Published' : action === 'keep' ? 'Saved by you' : 'Autosave' },
  });
  const { objects } = await env.BLOG.list({ prefix });
  if (objects.length > MAX_VERSIONS) await env.BLOG.delete(objects.slice(0, objects.length - MAX_VERSIONS).map((o) => o.key));
}

// ---------- Views ----------

async function countView(request, env, url) {
  const done = new Response(null, { status: 204 });
  if (!env.STATS || request.headers.get('Origin') !== url.origin) return done;
  const { id, from } = await request.json().catch(() => ({}));
  if (!ID.test(id) || !(await publicPosts(env)).some((p) => p.id === id)) return done;
  let source = 'Direct';
  try { source = new URL(from).hostname.replace(/^www\./, '').slice(0, 60); } catch { /* no referrer */ }
  if (/(^|\.)nightpeakstudio\.com$/.test(source) || source === url.hostname) source = 'Your site';
  await env.STATS.prepare('INSERT INTO views (day, id, source) VALUES (?, ?, ?) ON CONFLICT (day, id, source) DO UPDATE SET n = n + 1').bind(eastern(new Date()), id, source).run();
  return done;
}

async function stats(env) {
  if (!env.STATS) return { off: true };
  const ago = (n) => eastern(new Date(Date.now() - n * 864e5));
  const [totals, stories, sources] = await env.STATS.batch([
    env.STATS.prepare('SELECT COALESCE(SUM(CASE WHEN day = ?1 THEN n END), 0) today, COALESCE(SUM(CASE WHEN day >= ?2 THEN n END), 0) week, COALESCE(SUM(n), 0) month FROM views WHERE day >= ?3').bind(ago(0), ago(6), ago(29)),
    env.STATS.prepare('SELECT id, SUM(n) n FROM views GROUP BY id'),
    env.STATS.prepare('SELECT source, SUM(n) n FROM views WHERE day >= ? GROUP BY source ORDER BY n DESC LIMIT 5').bind(ago(29)),
  ]);
  return { ...totals.results[0], stories: Object.fromEntries(stories.results.map((r) => [r.id, r.n])), sources: sources.results };
}
const eastern = (date) => date.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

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
    .map((r) => ({ s: String(r.s || ''), b: r.b ? 1 : undefined, i: r.i ? 1 : undefined, c: r.c ? 1 : undefined, a: link(r.a) })).filter((r) => r.s);
  const block = (b) => {
    switch (b && b.type) {
      case 'p': case 'h2': case 'h3': case 'quote': case 'callout': return { type: b.type, runs: runs(b.runs) };
      case 'ul': case 'ol': return { type: b.type, items: (b.items || []).slice(0, 500).map(runs) };
      case 'hr': return { type: 'hr' };
      case 'code': return { type: 'code', lang: text(b.lang, 20).replace(/[^\w+#-]/g, ''), text: String(b.text || '').slice(0, 50000) };
      case 'image': return IMAGE.test(b.key) ? { type: 'image', key: b.key, w: Number(b.w) || 0, h: Number(b.h) || 0, alt: text(b.alt, 300), caption: text(b.caption, 300) } : null;
      case 'gallery': {
        const photos = (Array.isArray(b.photos) ? b.photos : []).filter((p) => p && IMAGE.test(p.key)).slice(0, 24).map((p) => ({ key: p.key, w: Number(p.w) || 0, h: Number(p.h) || 0, alt: text(p.alt, 300) }));
        return photos.length ? { type: 'gallery', photos, caption: text(b.caption, 300) } : null;
      }
      case 'button': return link(b.href) && text(b.label, 80) ? { type: 'button', href: link(b.href), label: text(b.label, 80) } : null;
      case 'video': return VIDEO.test(b.key) ? { type: 'video', key: b.key, still: STILL.test(b.still) ? b.still : '', caption: text(b.caption, 300) } : null;
      case 'youtube': return /^[\w-]{11}$/.test(b.id) ? { type: 'youtube', id: b.id, caption: text(b.caption, 300) } : null;
    }
    return null;
  };
  if (!d || !Array.isArray(d.blocks) || d.blocks.length > 2000) throw fail(400, 'That story could not be read.');
  return {
    title: text(d.title, 200), summary: text(d.summary, 300),
    tags: [...new Set((Array.isArray(d.tags) ? d.tags : []).map((t) => text(t, 40)).filter(Boolean).map((t) => (findTopic(t) || { name: t }).name))].slice(0, 8),
    searchTitle: text(d.searchTitle, 120), slug: d.slug ? slugify(String(d.slug)) : '', noindex: d.noindex === true,
    cover: IMAGE.test(d.cover) ? d.cover : '',
    film: IMAGE.test(d.cover) && VIDEO.test(d.film) ? d.film : '', // Plays over the cover, which is its still.
    card: IMAGE.test(d.card) ? d.card : '', cardTitle: text(d.cardTitle, 200),
    blocks: d.blocks.map(block).filter(Boolean),
  };
}

// ---------- Public pages ----------

async function deckPage(env) {
  const posts = pinnedFirst(await publicPosts(env)).slice(0, 30);
  const slides = posts.map((p, i) => `<a class="slide" href="/blog/${p.slug}">${art(p, i)}<h2 style="view-transition-name:t-${p.id}">${esc(p.live.title)}</h2>${meta(p)}${i === 0 && posts.length > 1 ? '<svg class="hint" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15l7-7 7 7"/></svg>' : ''}</a>`);
  if (!posts.length) slides.push(`<div class="slide">${mountain('Nightpeak', 0)}<h2>The first story is on its way</h2></div>`);
  const body = `<h1 class="sr">Nightpeak Studio blog</h1><main class="deck" tabindex="0" aria-label="Stories">${slides.join('')}</main>`;
  return html(layout({ title: 'Blog', description: 'Stories after dark. Ideas beyond the horizon.', path: '/blog', body, over: true, bare: true }));
}

async function allPage(env, url) {
  const wanted = url.searchParams.get('topic');
  const known = findTopic(wanted);
  if (known) return Response.redirect(`${url.origin}/blog/topic/${known.slug}`, 301);
  const all = pinnedFirst(await publicPosts(env));
  const tag = otherTags(all).find((t) => t === wanted);
  const shown = tag ? all.filter((p) => p.live.tags.includes(tag)) : all;
  const body = `<main class="all"><h1>All stories</h1>${topicNav(all, null, tag)}${rows(shown)}</main>`;
  return html(layout({ title: 'All stories', description: 'Every story from Nightpeak Studio.', path: '/blog/all', body }));
}

async function topicPage(env, slug) {
  const t = topicAt(slug);
  if (!t) throw fail(404, 'That topic isn’t here.');
  const all = pinnedFirst(await publicPosts(env));
  const shown = all.filter((p) => isIn(p.live.tags, t));
  const body = `<main class="all"><h1>${esc(t.name)}</h1>${topicNav(all, t)}${rows(shown)}</main>`;
  // An empty topic stays out of search engines until it has a story.
  return html(layout({ title: t.name, description: `Stories about ${t.name.toLowerCase()} from Nightpeak Studio.`, path: `/blog/topic/${t.slug}`, noindex: !shown.some((p) => !p.live.noindex), body }));
}

const rows = (posts) => (posts.length ? `<ol>${posts.map((p) => `<li><a href="/blog/${p.slug}">${art(p, 1, true)}<div><h2>${esc(p.live.title)}</h2>${meta(p)}</div></a></li>`).join('')}</ol>` : '<p class="meta">The first story is on its way.</p>');
const otherTags = (posts) => [...new Set(posts.flatMap((p) => p.live.tags))].filter((t) => !findTopic(t));

// The sections are always listed. Topics inside the open section are listed once they have a story.
function topicNav(all, open, tag) {
  const link = (href, name, on) => `<a href="${href}"${on ? ' aria-current="true"' : ''}>${esc(name)}</a>`;
  const at = (t, name = t.name) => link(`/blog/topic/${t.slug}`, name, t === open);
  const section = open && sections.find((s) => s.name === open.section);
  const inside = section ? section.topics.filter((t) => t === open || all.some((p) => isIn(p.live.tags, t))) : [];
  const main = [link('/blog/all', 'Everything', !open && !tag), ...sections.map((s) => link(`/blog/topic/${s.slug}`, s.name, s === section)), ...otherTags(all).map((t) => link('/blog/all?topic=' + encodeURIComponent(t), t, t === tag))];
  return `<nav class="tags" aria-label="Topics">${main.join('')}</nav>${inside.length ? `<nav class="tags inside" aria-label="${esc(section.name)} topics">${at(section, 'All')}${inside.map((t) => at(t)).join('')}</nav>` : ''}`;
}

async function storyPage(env, slug) {
  const posts = await publicPosts(env);
  const at = posts.findIndex((p) => p.slug === slug);
  if (at < 0) {
    const moved = posts.find((x) => x.old && x.old.includes(slug));
    if (moved) return new Response(null, { status: 301, headers: { Location: `/blog/${moved.slug}` } });
    throw fail(404, 'That story isn’t here.');
  }
  const p = posts[at];
  const { data } = await read(env, `posts/${p.id}.json`);
  if (!data || !data.live) throw fail(404, 'That story isn’t here.');
  const next = posts[at + 1] || (at > 0 ? posts[0] : null);
  return html(storyHtml(p, data.live, next));
}

// The draft as readers would see it. Only for the writer, inside the writing page.
async function previewPage(request, env, url) {
  await requireSignIn(request, env);
  const id = url.searchParams.get('id') || '';
  const { data } = ID.test(id) ? await read(env, `posts/${id}.json`) : {};
  if (!data) throw fail(404, 'Write something first, then preview it.');
  const now = new Date().toISOString();
  const p = { id, slug: '', publishedAt: data.publishedAt || now, updatedAt: now, live: summaryOf(data.draft) };
  return html(storyHtml(p, data.draft, null, true), 200, true, true);
}

function storyHtml(p, story, next, isPreview) {
  const film = story.film ? `<video class="film" muted loop playsinline preload="none" data-src="${MEDIA}/${story.film}" aria-hidden="true"></video>` : '';
  const body = `<div class="progress" aria-hidden="true"></div><main><article><header class="scene">${art(p, 0).replace('</div>', film + '</div>')}<h1 style="view-transition-name:t-${p.id}">${esc(story.title || 'Untitled')}</h1>${meta(p)}</header>
<div class="prose">${story.blocks.map(block).join('\n')}</div>
${story.tags.length ? `<nav class="filed" aria-label="Topics">${story.tags.map((t) => `<a href="${findTopic(t) ? '/blog/topic/' + findTopic(t).slug : '/blog/all?topic=' + encodeURIComponent(t)}">${esc(t)}</a>`).join('')}</nav>` : ''}
<p class="share"><button type="button" id="share">Share this story</button></p></article>
${next ? `<a class="slide next" href="/blog/${next.slug}">${art(next, 1)}<p>Read next</p><h2 style="view-transition-name:t-${next.id}">${esc(next.live.title)}</h2></a>` : ''}</main>
<script>document.getElementById('share').onclick=async function(){var b=this,u=location.href;try{if(navigator.share)await navigator.share({title:document.title,url:u});else{await navigator.clipboard.writeText(u);b.textContent='Link copied'}}catch(e){}};
document.querySelectorAll('.code button').forEach(function(b){b.onclick=function(){navigator.clipboard.writeText(b.parentNode.querySelector('code').textContent).then(function(){b.textContent='Copied'},function(){})}});
var f=document.querySelector('.film');if(f&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!(navigator.connection&&navigator.connection.saveData)){f.src=f.dataset.src;f.addEventListener('playing',function(){f.classList.add('on')});f.play().catch(function(){})}
${isPreview ? '' : `try{if(location.search==='?mine'){localStorage.setItem('np-mine','1');history.replaceState(null,'',location.pathname)}
if(!localStorage.getItem('np-mine')&&!sessionStorage.getItem('v-${p.id}')){sessionStorage.setItem('v-${p.id}','1');navigator.sendBeacon('/blog/view',JSON.stringify({id:'${p.id}',from:document.referrer}))}}catch(e){}`}</script>`;
  return layout({ title: story.searchTitle || story.title, description: p.live.summary, path: isPreview ? '' : `/blog/${p.slug}`, cover: story.cover || story.card, date: p.publishedAt, changed: p.updatedAt, noindex: story.noindex || isPreview, body, over: true });
}

// A cover photo if there is one, otherwise the mountain drawn from the title.
function art(p, i, small) {
  const name = small ? '' : ` style="view-transition-name:c-${p.id}"`;
  const load = i ? ' loading="lazy"' : ' fetchpriority="high"';
  if (p.live.cover) return `<div class="art photo"${name}><img src="/blog/${p.live.cover}" alt=""${load}></div>`;
  return mountain(p.live.title, i, name);
}
function mountain(title, i, name = '') {
  const src = `/blog/peak.svg?t=${encodeURIComponent(title)}&amp;s=`;
  return `<picture class="art"${name}><source media="(min-width:721px)" srcset="${src}wide"><img src="${src}tall" alt=""${i ? ' loading="lazy"' : ' fetchpriority="high"'}></picture>`;
}

const day = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' });
const meta = (p) => `<p class="meta"><time datetime="${p.publishedAt}">${day(p.publishedAt)}</time><span>${p.live.minutes} min</span>${p.live.tags.length ? `<span>${esc(p.live.tags.slice(0, 3).join(', '))}</span>` : ''}</p>`;

function inline(runs) {
  return runs.map((r) => {
    let s = esc(r.s).replace(/\n/g, '<br>');
    if (r.c) s = `<code>${s}</code>`;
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
    case 'h3': return `<h3>${inline(b.runs)}</h3>`;
    case 'callout': return b.runs.length ? `<aside class="callout">${inline(b.runs)}</aside>` : '';
    case 'button': return `<p class="cta"><a href="${esc(b.href)}" rel="noopener">${esc(b.label)}</a></p>`;
    case 'gallery': return `<figure class="gallery"><div>${b.photos.map((i) => `<a href="/blog/${i.key}"><img src="/blog/${i.key}" alt="${esc(i.alt)}"${i.w ? ` width="${i.w}" height="${i.h}"` : ''} loading="lazy"></a>`).join('')}</div>${caption}</figure>`;
    case 'quote': return `<blockquote>${inline(b.runs)}</blockquote>`;
    case 'ul': case 'ol': return `<${b.type}>${b.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${b.type}>`;
    case 'hr': return '<hr>';
    case 'code': return `<div class="code"><span>${esc(b.lang)}</span><button type="button">Copy</button><pre><code>${highlight(b.text)}</code></pre></div>`;
    case 'image': return `<figure><img src="/blog/${b.key}" alt="${esc(b.alt || b.caption)}"${b.w ? ` width="${b.w}" height="${b.h}"` : ''} loading="lazy">${caption}</figure>`;
    case 'video': return `<figure><video controls playsinline preload="${b.still ? 'none' : 'metadata'}" src="${MEDIA}/${b.key}"${b.still ? ` poster="${MEDIA}/${b.still}"` : ''}></video>${caption}</figure>`;
    case 'youtube': return `<figure><iframe src="https://www.youtube-nocookie.com/embed/${b.id}" title="${esc(b.caption || 'Video')}" allowfullscreen loading="lazy"></iframe>${caption}</figure>`;
  }
  return '';
}

// One light pass that suits most languages: comments, strings, numbers and common keywords.
const TOKENS = /(\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<=^|\s)(?:\/\/|# |-- ).*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\b(\d[\d._]*)\b|\b(const|let|var|function|return|if|else|for|while|import|export|from|class|new|async|await|try|catch|throw|def|elif|in|not|and|or|with|as|lambda|public|private|static|void|int|string|bool|true|false|null|None|True|False|undefined|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|CREATE|TABLE|JOIN|echo|sudo|cd|npm|npx|git)\b/gm;
function highlight(code) {
  let out = '', at = 0;
  for (const m of code.matchAll(TOKENS)) {
    out += esc(code.slice(at, m.index)) + `<i class="${m[1] ? 'c' : m[2] ? 's' : m[3] ? 'n' : 'k'}">${esc(m[0])}</i>`;
    at = m.index + m[0].length;
  }
  return out + esc(code.slice(at));
}

const plain = (blocks) => blocks.flatMap((b) => (b.runs ? [b.runs] : b.items || [])).map((runs) => runs.map((r) => r.s).join('')).join(' ').replace(/\s+/g, ' ').trim();
const words = (blocks) => plain(blocks).split(' ').filter(Boolean).length;
const minutes = (blocks) => Math.max(1, Math.round(words(blocks) / 220));
function excerpt(blocks) {
  const t = plain(blocks.filter((b) => b.type === 'p'));
  return t.length <= 160 ? t : t.slice(0, 160).replace(/\s+\S*$/, '') + '…';
}
const slugify = (t) => t.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '') || 'story';
const esc = (t) => String(t || '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function feed(env) {
  const items = (await publicPosts(env)).slice(0, 30).map((p) => `<item><title>${esc(p.live.title)}</title><link>${SITE}/blog/${p.slug}</link><guid>${SITE}/blog/${p.slug}</guid><pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate><description>${esc(p.live.summary)}</description></item>`);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Nightpeak Studio</title><link>${SITE}/blog</link><description>Stories after dark.</description>${items.join('')}</channel></rss>`, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
}

async function sitemap(env) {
  const posts = (await publicPosts(env)).filter((p) => !p.live.noindex);
  const topics = sections.flatMap((s) => [s, ...s.topics]).filter((t) => posts.some((p) => isIn(p.live.tags, t))).map((t) => `<url><loc>${SITE}/blog/topic/${t.slug}</loc></url>`);
  const pages = posts.map((p) => `<url><loc>${SITE}/blog/${p.slug}</loc><lastmod>${p.updatedAt}</lastmod></url>`);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE}/blog</loc></url>${topics.join('')}${pages.join('')}</urlset>`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
}

async function image(env, key) {
  const object = IMAGE.test(key) ? await env.BLOG.get(key) : null;
  if (!object) return new Response('Not found', { status: 404 });
  return new Response(object.body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
}

function manifest() {
  return Response.json({ name: 'Nightpeak Write', short_name: 'Write', start_url: '/write', scope: '/write', display: 'standalone', background_color: '#061513', theme_color: '#061513' }, { headers: { 'Content-Type': 'application/manifest+json' } });
}

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
}

function html(body, status = 200, isPrivate = false, framed = false) {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': isPrivate || status !== 200 ? 'no-store' : 'public, max-age=30',
      'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': framed ? 'SAMEORIGIN' : 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      ...(isPrivate ? { 'X-Robots-Tag': 'noindex' } : {}),
      'Content-Security-Policy': `default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data: ${MEDIA}; media-src 'self' blob: ${MEDIA}; frame-src 'self' https://www.youtube-nocookie.com; connect-src 'self'; manifest-src 'self'; form-action 'self'; frame-ancestors ${framed ? "'self'" : "'none'"}; base-uri 'none'`,
    },
  });
}

function layout({ title, description = '', path = '', cover = '', date = '', changed = '', noindex = false, body, over = false, bare = false }) {
  const facts = date ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: title, description, datePublished: date, dateModified: changed, mainEntityOfPage: SITE + path, ...(cover ? { image: `${SITE}/blog/${cover}` } : {}), author: { '@type': 'Organization', name: 'Nightpeak Studio', url: SITE } }).replace(/</g, '\\u003c')}</script>` : '';
  const share = path ? `${facts}${noindex ? '<meta name="robots" content="noindex">' : ''}<link rel="canonical" href="${SITE}${path}"><meta name="description" content="${esc(description)}"><meta property="og:site_name" content="Nightpeak Studio"><meta property="og:type" content="${date ? 'article' : 'website'}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${SITE}${path}">${date ? `<meta property="article:published_time" content="${date}">` : ''}${cover ? `<meta property="og:image" content="${SITE}/blog/${cover}">` : ''}<meta name="twitter:card" content="${cover ? 'summary_large_image' : 'summary'}">` : '';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#061513"><title>${esc(title)} | Nightpeak Studio</title>${share}<link rel="alternate" type="application/rss+xml" title="Nightpeak Studio" href="/blog/feed.xml"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@50..150,300..800&family=Inter:ital,wght@0,400;0,600;1,400&display=swap"><style>${CSS}</style></head><body><header class="top${over ? ' over' : ''}"><a class="mark" href="${SITE}/">Nightpeak</a><nav aria-label="Main">${path === '/blog' ? '<a href="/blog/all">All stories</a>' : '<a href="/blog">Blog</a>'}<a href="${SITE}/video.html">Video</a><a href="${SITE}/websites.html">Websites</a></nav></header>${body}${bare ? '' : `<footer><span>Nightpeak Studio</span><a href="/blog/feed.xml">RSS</a><a href="mailto:owl@nightpeakstudio.com">Say hello</a></footer>`}</body></html>`;
}

const CSS = `
@view-transition{navigation:auto}
:root{--bg:#061513;--ink:#F3FBF8;--dim:#A3C2BA;--line:#17332E;--hot:#B8FFE9;--pad:max(6vw,1.35rem);--head:Anybody,system-ui,sans-serif;color-scheme:dark}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;background:var(--bg)}
body{margin:0;background:var(--bg);color:var(--ink);font:400 1.0625rem/1.65 Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased;overflow-x:clip}
a{color:inherit;text-decoration:none}
:focus-visible{outline:2px solid var(--hot);outline-offset:4px;border-radius:6px}
h1,h2,h3{font-family:var(--head);font-weight:640;font-stretch:88%;letter-spacing:-.045em;line-height:.94;margin:0;text-wrap:balance;overflow-wrap:break-word}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.top{display:flex;justify-content:space-between;align-items:center;padding:calc(.6rem + env(safe-area-inset-top)) var(--pad) .6rem;font-size:.94rem}
.over{position:absolute;z-index:3;inset:0 0 auto}
.mark{font:640 1.15rem var(--head);font-stretch:88%;letter-spacing:-.02em}
.top nav{display:flex;gap:clamp(1rem,3vw,2rem)}
.top a,footer a,.tags a{padding:.75rem 0;transition:color .2s}
.top a:hover,footer a:hover,.tags a:hover{color:var(--hot)}
.meta{display:flex;flex-wrap:wrap;gap:.1rem 1.1rem;font-size:.95rem;margin:1.1rem 0 0;font-variant-numeric:tabular-nums}
.art,.art img{position:absolute;inset:0;width:100%;height:100%}
.art img{object-fit:cover;object-position:50% 100%}
.photo img{object-position:50% 50%}
.photo:after{content:"";position:absolute;inset:0;background:linear-gradient(rgb(6 21 19/.78),rgb(6 21 19/.35) 55%,rgb(6 21 19/.1))}
.film{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .8s}.film.on{opacity:1}
.deck{height:100dvh;overflow-y:auto;scroll-snap-type:y mandatory;overscroll-behavior:contain;scrollbar-width:none;outline:0}
.deck::-webkit-scrollbar{display:none}
.slide,.scene{position:relative;display:block;overflow:hidden;padding:clamp(6rem,17svh,10.5rem) var(--pad) 2rem}
.deck .slide{height:100%;scroll-snap-align:start;scroll-snap-stop:always}
.slide h2,.scene h1{position:relative;font-size:clamp(2.55rem,9.4vw,8rem);max-width:11ch}
.slide p,.scene .meta{position:relative}
.slide:focus-visible{outline-offset:-6px}
.hint{position:absolute;left:50%;bottom:calc(1.2rem + env(safe-area-inset-bottom));width:28px;margin-left:-14px;fill:none;stroke:#fff;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;animation:nudge 1.8s ease-in-out infinite alternate}
@keyframes nudge{from{transform:translateY(5px)}to{transform:translateY(-5px)}}
.scene{min-height:82svh}
.progress{position:fixed;z-index:4;inset:0 0 auto;height:3px;background:var(--hot);transform:scaleX(0);transform-origin:0 0}
@supports (animation-timeline:scroll()){.progress{animation:grow linear both;animation-timeline:scroll()}}
@keyframes grow{to{transform:scaleX(1)}}
.prose{max-width:40rem;margin:clamp(2.5rem,6vw,4.5rem) auto 0;padding:0 1.35rem;box-sizing:content-box;font-size:clamp(1.12rem,1.4vw,1.22rem);line-height:1.72;overflow-wrap:break-word}
@media(max-width:46rem){.prose{box-sizing:border-box;max-width:100%}}
.prose p,.prose ul,.prose ol{margin:0 0 1.35em}
.prose h2{font-size:1.7em;line-height:1.08;letter-spacing:-.03em;margin:1.9em 0 .6em}
.prose h3{font-size:1.3em;line-height:1.12;letter-spacing:-.02em;margin:1.7em 0 .5em}
.callout{background:#0C231F;border-radius:14px;padding:1.2rem 1.35rem;margin:2em 0}
.prose .cta a{display:inline-block;background:var(--hot);color:#06302A;font-weight:600;text-decoration:none;border-radius:99px;padding:.8rem 1.6rem}
.gallery div{display:flex;flex-wrap:wrap;gap:.6rem}.gallery a{flex:1 1 30%;min-width:9rem}.prose .gallery img{height:100%;min-height:9rem;max-height:26rem;object-fit:cover}
.prose a{color:var(--hot);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.2em}
.prose strong{font-weight:600}
.prose li{margin:.4em 0;padding-left:.3em}.prose li::marker{color:var(--hot)}
.prose blockquote{font:500 1.6em/1.2 var(--head);font-stretch:88%;letter-spacing:-.025em;margin:1.4em 0;color:var(--hot);text-wrap:balance}
.prose hr{border:0;height:1px;margin:3em 0;background:var(--hot);opacity:.4}
.prose code{font:.88em/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:#0F2D28;border-radius:6px;padding:.15em .4em}
.code{position:relative;margin:2em 0;background:#030D0B;border:1px solid var(--line);border-radius:14px}
.code>span{position:absolute;left:1.1rem;top:.85rem;color:var(--dim);font-size:.88rem;line-height:1.4}
.code button{display:block;margin-left:auto;border:0;font-size:.88rem;font-weight:400;color:var(--dim);padding:.7rem 1.1rem}
.code pre{margin:0;overflow-x:auto;padding:0 1.1rem 1.1rem}.code code{background:none;padding:0;white-space:pre}
.code i{font-style:normal}.code .c{color:#7FA39A}.code .s{color:#FFD9A0}.code .n{color:#F5B3D7}.code .k{color:#8FD3FF}
.prose figure{margin:2.4em 0}
.prose figure img,.prose video{display:block;width:100%;height:auto;max-height:82svh;object-fit:contain;border-radius:14px;background:#0C231F}
.prose iframe{display:block;width:100%;aspect-ratio:16/9;border:0;border-radius:14px}
figcaption{color:var(--dim);font-size:.92rem;line-height:1.5;margin-top:.7rem;text-align:center}
@media(min-width:62rem){.prose figure{margin-inline:-7rem}}
.share{text-align:center;margin:3.5rem 0 0}
button{font:600 1rem Inter,system-ui,sans-serif;color:var(--ink);background:none;border:1px solid #37605A;border-radius:99px;padding:.8rem 1.5rem;cursor:pointer;transition:border-color .2s,color .2s}
button:hover{border-color:var(--hot);color:var(--hot)}
.next{min-height:78svh;margin-top:clamp(4rem,10vw,7rem)}
.next{padding-top:clamp(3rem,9svh,6rem)}
.next p{margin:0 0 .8rem}
.all{padding:clamp(3rem,10vw,7rem) var(--pad) 0;min-height:70svh}
.all h1{font-size:clamp(3rem,10vw,8rem);margin-bottom:clamp(1.8rem,4vw,3.5rem)}
.tags{display:flex;gap:1.5rem;overflow-x:auto;color:var(--dim);margin-bottom:1rem}.tags a{flex:none}
.tags [aria-current]{color:var(--hot)}
.tags.inside{font-size:.95rem;margin-top:-1rem}
.filed{display:flex;flex-wrap:wrap;justify-content:center;gap:.6rem;max-width:40rem;margin:3rem auto 0;padding:0 1.35rem}
.filed a{border:1px solid var(--line);border-radius:99px;padding:.55rem 1.1rem;font-size:.95rem;color:var(--dim);transition:color .2s,border-color .2s}.filed a:hover{color:var(--hot);border-color:var(--hot)}
.all ol{list-style:none;margin:0;padding:0}
.all li a{display:grid;grid-template-columns:clamp(5.5rem,16vw,13rem) 1fr;gap:clamp(1rem,4vw,3.5rem);align-items:center;border-top:1px solid var(--line);padding:1.1rem 0}
.all .art{position:relative;display:block;height:auto;aspect-ratio:4/3;overflow:hidden;border-radius:12px}.all .photo:after{display:none}
.all h2{font-size:clamp(1.45rem,4vw,3.2rem);line-height:1;letter-spacing:-.035em;transition:color .2s}
.all a:hover h2{color:var(--hot)}
.all .meta{color:var(--dim);margin-top:.6rem}
.none{padding:30vh var(--pad) 6rem;text-align:center}.none h1{font-size:2.4rem}.none a{color:var(--hot)}
footer{display:flex;gap:1.5rem;align-items:center;color:var(--dim);font-size:.94rem;padding:2.2rem var(--pad) calc(1.2rem + env(safe-area-inset-bottom))}
footer span{margin-right:auto}
@media(prefers-reduced-motion:reduce){@view-transition{navigation:none}*{animation:none!important;transition:none!important}}
`;
