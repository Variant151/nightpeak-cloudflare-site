// The site's content: one draft and one live copy, kept with every published version.
import { config } from './seed.js';
import { PANELS, SECTIONS } from './fields.js';

export const DOC_KEY = '_site/doc.json';
const VERSIONS = '_site/versions/';
const MAX_VERSIONS = 100;
const MAX_BYTES = 1.5e6;
const FIELDS = PANELS.flatMap((p) => p.groups.flatMap((g) => g.fields));
// Addresses the site already uses, so a page of your own or a redirect can't take them over.
const TAKEN = new Set(['index', 'video', 'websites', 'business', 'resume', 'blog', 'enquiry', 'post', '404', 'assets', 'config', 'studio-access', 'preview', 'control', 'studio', 'write']);

export const fail = (status, message) => Object.assign(new Error(message), { status });
export const get = (from, key) => key.split('.').reduce((at, part) => (at == null ? undefined : at[part]), from);
function set(to, key, value) {
  const parts = key.split('.'), last = parts.pop();
  for (const part of parts) to = to[part] ||= {};
  to[last] = value;
}

// What the site shows before anything is published here. Words written in the pages themselves are repeated below.
const words = {
  home: {
    line1: 'Stories after dark.', line2: 'Ideas beyond the horizon.', intro: 'Video, websites and writing by Chandler MacKenzie, an Emmy-nominated digital producer.',
    button1: 'View video portfolio', button1Url: 'video', button2: 'Who’s behind it', button2Url: '#about', cards: true,
    sections: Object.entries(SECTIONS).map(([id, title]) => ({ id, title, on: true })),
  },
  video: { title: 'Video', intro: 'Widescreen edits and vertical reels. Press play for sound.', kitTitle: 'Behind the edit', kitIntro: 'The tools and control rooms this work comes out of.' },
  websitesPage: { title: 'Websites', intro: 'Sites and web apps I design and build myself, from first sketch to launch.' },
  footer: { title: 'Got a story, a cut or a site in mind?', text: 'Tell me what you’re picturing and where it needs to live.' },
  theme: { bg: '#061513', surface: '#0C231F', text: '#F3FBF8', muted: '#A3C2BA', border: '#1D3F39', accent: '#B8FFE9', onAccent: '#06302A', radius: 14 },
};
export const seed = () => clean({
  ...structuredClone(words),
  brand: { ...config.brand, email: config.brand.contactUrl.replace('mailto:', '') },
  menu: [{ label: 'Video', url: 'video' }, { label: 'Websites', url: 'websites' }, { label: 'Business', url: 'business' }, { label: 'Blog', url: '/blog' }, { label: 'Resume', url: 'resume' }, { label: 'Say hello', url: config.brand.contactUrl, button: true }],
  banner: config.banner, work: config.work, about: config.about, websites: config.websites, resume: config.resume, business: config.business,
  background: { on: true, scope: config.bgVideo.scope },
  seo: SEO, pages: [], redirects: [], code: {},
});
const SEO = {
  home: { title: 'Nightpeak Studio | Video, websites and stories', description: 'Video edits, vertical reels, websites and stories by Chandler MacKenzie, an Emmy-nominated digital producer.' },
  video: { title: 'Video | Nightpeak Studio', description: 'Widescreen edits and vertical reels cut by Nightpeak Studio, playable right on the page.' },
  websites: { title: 'Websites | Nightpeak Studio', description: 'Websites and web apps designed and built by Nightpeak Studio, including Liberty Ascent and CurbCode.' },
  business: { title: 'Websites and tools for businesses | Nightpeak Studio', description: 'Website repair, rebuilds, estimate forms, quote requests and customer portals for contractors, shops and service companies in Connecticut and New Hampshire.' },
  resume: { title: 'Chandler MacKenzie, digital producer | Resume', description: 'Resume of Chandler MacKenzie, an Emmy-nominated digital producer with over eight years in sports and broadcast.' },
};

// ---------- Checks ----------

// Web addresses, email links, phone links and addresses on this site. Never javascript: or data:.
const safeUrl = (value) => {
  const url = String(value || '').trim().slice(0, 1000);
  return !url || /^(https?:\/\/|mailto:|tel:|#|\/(?!\/)|\.\/)/i.test(url) || !/^[^/?#]*:|^\/\//.test(url) ? url : '';
};
export const slugify = (value) => String(value || '').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

function value(field, input) {
  switch (field.type) {
    case 'text': return String(input ?? '').replace(/\s+/g, ' ').trim().slice(0, field.max);
    case 'long': return String(input ?? '').trim().slice(0, field.max);
    case 'email': return /^[^\s@<>"']+@[^\s@<>"']+$/.test(String(input ?? '').trim()) ? String(input).trim().slice(0, 200) : '';
    case 'url': case 'image': return safeUrl(input);
    case 'color': return /^#[0-9a-f]{6}$/i.test(input) ? input.toUpperCase() : undefined;
    case 'range': return Math.min(field.max, Math.max(field.min, Number(input) || 0));
    case 'switch': return input === true;
    case 'choice': return field.choices.some(([id]) => id === input) ? input : field.choices[0][0];
    case 'code': return String(input ?? '').slice(0, 400000);
    case 'lines': return (Array.isArray(input) ? input : []).map((line) => String(line).trim().slice(0, 300)).filter(Boolean).slice(0, 100);
    case 'list': return (Array.isArray(input) ? input : []).slice(0, field.max).filter((item) => item && typeof item === 'object')
      .map((item) => Object.fromEntries(field.fields.map((f) => [f.key, value(f, item[f.key])])));
    case 'sections': {
      const given = (Array.isArray(input) ? input : []).filter((s) => s && Object.hasOwn(SECTIONS, s.id));
      const known = new Map(given.map((s) => [s.id, s]));
      return [...known.keys(), ...Object.keys(SECTIONS).filter((id) => !known.has(id))]
        .map((id) => ({ id, title: String(known.get(id)?.title || SECTIONS[id]).trim().slice(0, 100), on: known.get(id)?.on !== false }));
    }
  }
}

export function clean(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw fail(400, 'That content could not be read.');
  // Content saved before the Business page existed gets its starting words and a place in the menu.
  if (!input.business) {
    const menu = Array.isArray(input.menu) ? [...input.menu] : [];
    if (menu.length && !menu.some((m) => m?.url === 'business')) menu.splice(menu.findIndex((m) => m?.url === 'websites') + 1 || menu.length, 0, { label: 'Business', url: 'business' });
    input = { ...input, menu, business: config.business, seo: { ...input.seo, business: SEO.business } };
  }
  const out = {};
  for (const field of FIELDS) {
    let v = value(field, get(input, field.key));
    if (v === undefined) v = get(words, field.key); // A color that can't be read goes back to the original.
    set(out, field.key, v);
  }
  for (const page of out.pages) page.slug = slugify(page.slug || page.title);
  for (const r of out.redirects) if (r.from) r.from = '/' + r.from.replace(/^https?:\/\/[^/]+/, '').replace(/^\/+|\/+$/g, '');
  if (JSON.stringify(out).length > MAX_BYTES) throw fail(413, 'That is more than the site can hold. Shorten a page or some code first.');
  return out;
}

// Things that have to be fixed before publishing.
export function problems(c) {
  const found = [], say = (panel, field, message) => found.push({ panel, field, message });
  if (!c.brand.name) say('brand', 'brand.name', 'The studio needs a name.');
  if (!c.brand.email) say('brand', 'brand.email', 'Add a contact email that works.');
  const slugs = new Set();
  c.pages.forEach((page, i) => {
    if (!page.title) say('pages', `pages.${i}`, 'A page needs a title.');
    if (TAKEN.has(page.slug)) say('pages', `pages.${i}`, `/${page.slug} is already part of the site. Give “${page.title}” another address.`);
    if (slugs.has(page.slug)) say('pages', `pages.${i}`, `Two pages share the address /${page.slug}.`);
    slugs.add(page.slug);
  });
  c.redirects.forEach((r, i) => {
    if (!r.from || !r.to) return say('code', `redirects.${i}`, 'A redirect needs both addresses.');
    if (r.from === '/' || TAKEN.has(r.from.split('/')[1])) say('code', `redirects.${i}`, `${r.from} is part of the site, so it can’t be sent elsewhere.`);
    // Following each redirect in turn must end somewhere.
    const seen = new Set();
    let at = r.from;
    while (at && !seen.has(at)) { seen.add(at); const next = c.redirects.find((x) => x.from === at); at = next && ('/' + next.to.replace(/^https?:\/\/(www\.)?nightpeakstudio\.com/, '').replace(/^\/+|\/+$/g, '')); }
    if (at) say('code', `redirects.${i}`, `${r.from} ends up back where it started.`);
  });
  return found;
}

// ---------- Storage ----------

export async function readDoc(env) {
  const object = await env.BLOG.get(DOC_KEY);
  if (!object) { const draft = seed(); return { doc: { draft, live: null, publishedAt: '', updatedAt: '' }, version: null }; }
  const doc = await object.json();
  return { doc: { ...doc, draft: clean(doc.draft), live: doc.live && clean(doc.live) }, version: object.etag };
}

async function writeDoc(env, doc, version) {
  const saved = await env.BLOG.put(DOC_KEY, JSON.stringify(doc), { httpMetadata: { contentType: 'application/json' }, onlyIf: version ? { etagMatches: version } : { etagDoesNotMatch: '*' } });
  if (!saved) throw fail(409, 'The site was changed in another tab or on another device.');
  return saved.etag;
}

export async function saveDraft(env, draft, version) {
  const now = await readDoc(env);
  if (now.version !== (version || null)) throw fail(409, 'The site was changed in another tab or on another device.');
  const doc = { ...now.doc, draft: clean(draft), updatedAt: new Date().toISOString() };
  return { doc, version: await writeDoc(env, doc, now.version) };
}

export async function publish(env, version, note) {
  const now = await readDoc(env);
  if (now.version !== (version || null)) throw fail(409, 'The site was changed in another tab or on another device.');
  const wrong = problems(now.doc.draft);
  if (wrong.length) throw Object.assign(fail(422, wrong[0].message), { problems: wrong });
  const at = new Date().toISOString();
  // The version is stored first, so nothing is ever live without a copy to go back to.
  await env.BLOG.put(`${VERSIONS}${at}.json`, JSON.stringify(now.doc.draft), { httpMetadata: { contentType: 'application/json' }, customMetadata: { note: encodeURIComponent(String(note || '').slice(0, 120)) } });
  const doc = { ...now.doc, live: now.doc.draft, publishedAt: at, updatedAt: at };
  const saved = await writeDoc(env, doc, now.version);
  cached = null;
  const { objects } = await env.BLOG.list({ prefix: VERSIONS });
  if (objects.length > MAX_VERSIONS) await env.BLOG.delete(objects.slice(0, objects.length - MAX_VERSIONS).map((o) => o.key));
  return { doc, version: saved };
}

export async function versions(env) {
  const { objects } = await env.BLOG.list({ prefix: VERSIONS, include: ['customMetadata'] });
  return objects.map((o) => ({ at: o.key.slice(VERSIONS.length, -5), note: decodeURIComponent(o.customMetadata?.note || '') })).reverse();
}

export async function versionAt(env, at) {
  const object = /^[\dTZ:.-]{24}$/.test(at || '') && (await env.BLOG.get(`${VERSIONS}${at}.json`));
  if (!object) throw fail(404, 'That version is no longer here.');
  return clean(await object.json());
}

// The live copy, remembered for a few seconds so a busy page doesn't read storage each time.
let cached = null;
export async function live(env) {
  if (!cached || Date.now() - cached.at > 5000) {
    const { doc } = await readDoc(env);
    cached = { at: Date.now(), content: doc.live, stamp: doc.publishedAt };
  }
  return cached;
}

// ---------- What the site's own script reads ----------

export function toConfig(c) {
  return {
    ...config,
    brand: { name: c.brand.name, tagline: c.brand.tagline, logoUrl: c.brand.logoUrl || config.brand.logoUrl, contactUrl: 'mailto:' + c.brand.email },
    banner: c.banner, about: c.about, work: c.work, websites: c.websites, resume: c.resume, business: c.business,
    bgVideo: { ...config.bgVideo, scope: c.background.scope, off: !c.background.on },
    homeOrder: c.home.sections.filter((s) => s.on).map((s) => s.id),
  };
}
