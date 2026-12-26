// The public website, with what was published in the control center filled in.
// The pages themselves are the files in the site repository. Until something is published they pass through untouched.
import { live, readDoc, toConfig } from './content.js';
import { goodPass } from './auth.js';
import { feed } from './blog.js';
import previewScript from './preview.client.js';

const SITE = 'https://nightpeakstudio.com';
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const PAGES = { '': 'home', video: 'video', websites: 'websites', business: 'business', resume: 'resume' };
const pageName = (path) => path.replace(/^\/+|\/+$/g, '').replace(/\.html$/, '').replace(/^index$/, '');

// Requests for nightpeakstudio.com that are not the blog.
export async function site(request, env) {
  const { content, stamp } = await live(env);
  const url = new URL(request.url);
  if (!content || !/^(GET|HEAD)$/.test(request.method)) return env.SITE.fetch(request);

  if (url.pathname === '/config.js') {
    const etag = `"${stamp}"`;
    const headers = { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate', ETag: etag, 'X-Content-Type-Options': 'nosniff' };
    if (request.headers.get('If-None-Match')?.includes(etag)) return new Response(null, { status: 304, headers });
    return new Response(script(toConfig(content)), { headers });
  }
  if (url.pathname === '/sitemap.xml') return sitemap(env, url, content);
  const went = content.redirects.find((r) => r.from === url.pathname.replace(/\/+$/, ''));
  if (went) return Response.redirect(new URL(href(went.to), url.origin).href, 302);
  return page(env, url, content, '');
}

// /preview/<draft or live>/<pass>/<page>
export async function preview(request, env, url) {
  const [, , which, pass, ...rest] = url.pathname.split('/');
  if (!/^(draft|live)$/.test(which) || !(await goodPass(pass, env))) return new Response('This preview has expired. Go back to the control center and open it again.', { status: 403, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
  if (!/^(GET|HEAD)$/.test(request.method)) return new Response('Method not allowed', { status: 405 });
  const { doc } = await readDoc(env);
  const content = which === 'live' ? doc.live : doc.draft;
  const base = `/preview/${which}/${pass}`, path = '/' + rest.join('/');

  let response;
  if (path === '/blog/feed.xml') response = await feed(env);
  else if (path === '/config.js' && content) {
    const config = toConfig(content);
    // The "page not found" layout, which your own pages share, needs full addresses.
    config.brand.logoUrl = config.brand.logoUrl.replace(/^\/?assets\//, base + '/assets/');
    response = new Response(script({ ...config, feedUrl: base + '/blog/feed.xml' }), { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
  } else if (/\.(?!html$)\w+$/.test(path)) response = await env.SITE.fetch(new Request(SITE + path));
  else response = await page(env, new URL(SITE + path), content, base);

  const out = new Response(response.body, response);
  const isPage = (out.headers.get('Content-Type') || '').includes('text/html');
  out.headers.delete('X-Frame-Options');
  out.headers.set('Cache-Control', isPage || path === '/config.js' ? 'no-store' : 'private, max-age=600');
  out.headers.set('Access-Control-Allow-Origin', '*');
  out.headers.set('X-Robots-Tag', 'noindex');
  out.headers.set('Referrer-Policy', 'no-referrer');
  // "sandbox" keeps scripts in the page away from the backend, which shares this address and its sign-in.
  out.headers.set('Content-Security-Policy', "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; frame-ancestors 'self'");
  return out;
}

const script = (config) => `window.NIGHTPEAK_CONFIG = ${JSON.stringify(config)};\n`;

function href(url, base = '') {
  if (!url) return base + '/';
  if (/^(https?:|mailto:|tel:|#)/i.test(url)) return url;
  const path = '/' + url.replace(/^\.?\/+/, '').replace(/^\.$/, '');
  return /^\/blog(\/|$)/.test(path) ? path : base + path;
}

async function page(env, url, content, base) {
  const name = pageName(url.pathname);
  const own = content?.pages.find((p) => p.slug === name && (p.on || base));
  // Asked for without the visitor's "only if changed" headers: the file may be unchanged while the content is not.
  const file = await env.SITE.fetch(new Request(url.origin + (own ? '/404' : url.pathname + url.search)));
  if (!(file.headers.get('Content-Type') || '').includes('text/html')) return file;

  const headers = new Headers(file.headers);
  headers.delete('ETag');
  headers.delete('Content-Length');
  headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
  const shell = new Response(file.body, { status: own ? 200 : file.status, headers });
  const rewriter = new HTMLRewriter();
  if (content) fill(rewriter, content, own ? null : PAGES[name], own, base, name);
  if (base) {
    const local = (el, attribute) => { const v = el.getAttribute(attribute); if (v?.startsWith('/') && !v.startsWith('//') && !/^\/(blog|preview)(\/|$)/.test(v)) el.setAttribute(attribute, base + v); };
    rewriter.on('[href]', { element: (el) => local(el, 'href') }).on('[src]', { element: (el) => local(el, 'src') })
      .on('script[type="speculationrules"]', { element: (el) => el.remove() })
      .on('body', { element: (el) => el.append(`<script>${previewScript}</script>`, { html: true }) });
  }
  return rewriter.transform(shell);
}

function fill(rewriter, c, key, own, base, name) {
  const inner = (selector, text) => rewriter.on(selector, { element: (el) => el.setInnerContent(text) });
  const html = (selector, markup) => rewriter.on(selector, { element: (el) => el.setInnerContent(markup, { html: true }) });
  const attribute = (selector, which, text) => rewriter.on(selector, { element: (el) => el.setAttribute(which, text) });
  const seo = own ? { title: `${own.title} | ${c.brand.name}`, description: own.description } : key && c.seo[key];

  if (seo) {
    inner('title', seo.title || c.brand.name);
    attribute('meta[name="description"]', 'content', seo.description);
    attribute('meta[property="og:title"]', 'content', seo.title || c.brand.name);
    attribute('meta[property="og:description"]', 'content', seo.description);
  }
  if (own) {
    rewriter.on('meta[name="robots"]', { element: (el) => { if (!own.noindex) el.remove(); } });
    html('main', own.html);
  }
  attribute('meta[name="theme-color"]', 'content', c.theme.bg);

  const t = c.theme;
  const share = own ? `<link rel="canonical" href="${SITE}/${own.slug}"><meta property="og:site_name" content="${esc(c.brand.name)}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(own.title)}"><meta property="og:description" content="${esc(own.description)}"><meta property="og:url" content="${SITE}/${own.slug}"><meta property="og:image" content="${SITE}/assets/images/share.jpg"><meta name="twitter:card" content="summary_large_image">` : '';
  const style = `:root{--np-bg:${t.bg};--np-surface:${t.surface};--np-text:${t.text};--np-muted:${t.muted};--np-border:${t.border};--np-accent:${t.accent};--np-on-accent:${t.onAccent};--np-radius:${t.radius}px}\n${c.code.css.replace(/<\/style/gi, '<\\/style')}`;
  rewriter.on('head', { element: (el) => el.append(`${share}<style>${style}</style>${c.code.head}`, { html: true }) });
  if (c.code.js) rewriter.on('body', { element: (el) => el.append(`<script>${c.code.js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>`, { html: true }) });

  const here = (url) => (pageName(url) === name && !/^(https?:|mailto:|tel:|#)/i.test(url) ? ' aria-current="page"' : '');
  const link = (m, look = '') => `<li><a${look} href="${esc(href(m.url, base))}"${here(m.url)}>${esc(m.label)}</a></li>`;
  html('#np-menu ul', c.menu.map((m) => link(m, m.button ? ' class="np-btn"' : '')).join(''));
  html('.np-footer-links > div:first-child ul', [{ label: 'Home', url: '' }, ...c.menu.filter((m) => !m.button)].map((m) => link(m)).join(''));
  inner('.np-footer-cta h2', c.footer.title);
  inner('.np-footer-cta p', c.footer.text);
  html('.np-footer-cta [data-contact]', esc(c.brand.email));
  attribute('[data-contact]', 'href', 'mailto:' + c.brand.email);
  inner('[data-brand]', c.brand.name);
  inner('[data-tagline]', c.brand.tagline);

  if (key === 'home') {
    const button = (label, url, main) => (label ? `<a href="${esc(href(url, base))}" class="np-btn${main ? ' np-btn-primary' : ''}">${esc(label)}</a>` : '');
    html('.np-hero-home h1', `<span>${esc(c.home.line1)}</span> <span>${esc(c.home.line2)}</span>`);
    inner('.np-hero-home > div > p', c.home.intro);
    html('.np-hero-home .np-actions', button(c.home.button1, c.home.button1Url, true) + button(c.home.button2, c.home.button2Url));
    if (!c.home.cards) rewriter.on('.np-now', { element: (el) => el.remove() });
    inner('#np-about-text', c.about);
    for (const s of c.home.sections) {
      if (s.on) inner(`#np-${s.id}-title`, s.title);
      else rewriter.on(`[aria-labelledby="np-${s.id}-title"]`, { element: (el) => el.remove() });
    }
  }
  if (key === 'video') { inner('#np-kit-title', c.video.kitTitle); inner('#np-kit .np-lede', c.video.kitIntro); }
  const words = { video: c.video, websites: c.websitesPage, business: c.business }[key];
  if (words) { inner('.np-page-head h1', words.title); inner('.np-page-head .np-lede', words.intro); }
}

async function sitemap(env, url, content) {
  const file = await env.SITE.fetch(new Request(url));
  const own = content.pages.filter((p) => p.on && !p.noindex).map((p) => `  <url><loc>${SITE}/${p.slug}</loc></url>\n`).join('');
  return new Response((await file.text()).replace('</urlset>', own + '</urlset>'), { status: file.status, headers: { 'Content-Type': 'application/xml', 'Cache-Control': 'public, max-age=300' } });
}

// The blog draws its own pages. It takes on the site's colors once they have been changed here.
export async function blogColors(response, env) {
  if (!(response.headers.get('Content-Type') || '').includes('text/html')) return response;
  const { content } = await live(env);
  if (!content) return response;
  const t = content.theme;
  return new HTMLRewriter().on('head', { element: (el) => el.append(`<style>:root{--bg:${t.bg};--ink:${t.text};--dim:${t.muted};--line:${t.border};--hot:${t.accent}}</style>`, { html: true }) }).transform(response);
}
