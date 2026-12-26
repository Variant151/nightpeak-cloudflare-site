// Looks at the front page of a website and lists what is worth fixing. It reads one page, once, like a visitor would.
const MAX_BYTES = 2e6;
const WAIT = 12000;

// Public web addresses only: no IP numbers, ports, sign-ins or names from inside a network.
export function webAddress(value) {
  let url;
  try { url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value); } catch { return null; }
  const host = url.hostname;
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.port || !/^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/i.test(host) || /\.(local|internal|localhost|test|example|invalid|onion|arpa)$/i.test(host)) return null;
  return url;
}

async function open(address) {
  let url = webAddress(address);
  for (let hop = 0; hop < 6; hop++) {
    if (!url) throw new Error('That address can’t be checked.');
    // Each step is checked, so a site can't send this somewhere private.
    const response = await fetch(url.href, { redirect: 'manual', signal: AbortSignal.timeout(WAIT), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; WebsiteCheck/1.0)', Accept: 'text/html,*/*;q=0.5' } });
    const to = response.status >= 300 && response.status < 400 && response.headers.get('Location');
    if (!to) return { url, response };
    await response.body?.cancel();
    url = webAddress(new URL(to, url).href);
  }
  throw new Error('The address keeps sending visitors somewhere else.');
}

async function readPage(response) {
  const reader = response.body?.getReader(), parts = []; let bytes = 0;
  while (reader) { const { done, value } = await reader.read(); if (done) break; parts.push(value); bytes += value.byteLength; if (bytes >= MAX_BYTES) { await reader.cancel(); break; } }
  return { html: await new Blob(parts).text(), bytes };
}

export async function checkSite(address) {
  const at = new Date().toISOString();
  let page = null, opened, insecure = false, seconds;
  const start = Date.now();
  try {
    const host = webAddress(address);
    try { opened = await open('https://' + host.host + host.pathname + host.search); } catch (err) { insecure = true; opened = await open('http://' + host.host + host.pathname + host.search); }
    seconds = (Date.now() - start) / 1000;
    if ([401, 403, 429, 503].includes(opened.response.status)) { await opened.response.body?.cancel(); return { at, url: opened.url.href, error: `The site turned the check away (${opened.response.status}). Look at it yourself in a browser.`, items: [] }; }
    if (!opened.response.ok) { await opened.response.body?.cancel(); return { at, url: opened.url.href, error: `Their front page answers with an error (${opened.response.status}). Try it in a browser too.`, items: [] }; }
    page = await readPage(opened.response);
  } catch (err) {
    return { at, url: address, error: err.name === 'TimeoutError' ? 'The site took more than 12 seconds to answer.' : 'The site could not be opened from here.', items: [] };
  }
  const { url } = opened, { bytes } = page;
  // Comments and code are left out, so words in them don't count as part of the page.
  const markup = page.html.replace(/<!--[\s\S]*?-->/g, ''), body = markup.replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ');
  const text = body.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
  const tag = (re) => (markup.match(re)?.[1] || '').replace(/\s+/g, ' ').trim();
  const items = [], say = (ok, good, bad) => items.push({ ok: !!ok, words: ok ? good : bad });

  say(!insecure && url.protocol === 'https:', 'The connection is secure', 'No working secure connection, so browsers warn visitors');
  say(seconds < 2.5, `Answered in ${seconds.toFixed(1)} seconds`, `Slow to answer: ${seconds.toFixed(1)} seconds before any pictures`);
  say(/<meta[^>]+name=["']?viewport/i.test(markup), 'Set up for phones', 'Not set up for phones, so text shows tiny');
  const title = tag(/<title[^>]*>([\s\S]*?)<\/title>/i);
  say(title.length > 5 && !/^(home|mysite|untitled|index|new page)\b.{0,3}$/i.test(title), `Page title: ${title.slice(0, 90)}`, title ? `The page title says only “${title.slice(0, 60)}”` : 'No page title for search results');
  say(/<meta[^>]+name=["']?description["']?[^>]+content=["'][^"']{20,}|<meta[^>]+content=["'][^"']{20,}["'][^>]+name=["']?description/i.test(markup), 'Has a description for search results', 'No description for search results');
  say(/<h1\b/i.test(body), 'Has a main heading', 'No main heading');
  say(/href=["']?tel:/i.test(markup), 'The phone number can be tapped to call', 'The phone number can’t be tapped to call');
  say(/<form\b|<iframe[^>]+(form|jotform|typeform|wufoo)/i.test(body), 'Has a form on the front page', 'No request form on the front page');
  const pictures = body.match(/<img\b[^>]*>/gi) || [], bare = pictures.filter((i) => !/\balt=/i.test(i)).length;
  if (pictures.length) say(!bare, 'Pictures have descriptions', `${bare} of ${pictures.length} pictures have no description`);
  if (url.protocol === 'https:') { const old = markup.match(/<(?:img|script|iframe|source|link)\b[^>]+(?:src|href)=["']http:\/\/[^"']+/gi)?.filter((t) => !/rel=["']?(canonical|profile|pingback|shortlink|alternate)/i.test(t)).length || 0; if (old) say(false, '', `${old} ${old === 1 ? 'file loads' : 'files load'} over an insecure connection`); }
  const years = [...text.matchAll(/(?:©|\(c\)|copyright)[^.]{0,40}?((?:19|20)\d\d)(?:\s*[-–]\s*((?:19|20)\d\d))?/gi)].map((m) => Number(m[2] || m[1])), year = Math.max(0, ...years), now = new Date().getFullYear();
  if (year) say(year >= now - 1, `Copyright year is ${year}`, `The copyright year still says ${year}`);
  if (/<(font|center|marquee|frameset)\b|\.swf\b/i.test(markup)) say(false, '', 'Built with parts browsers have retired');
  const jq = markup.match(/jquery[.\/-]v?(1\.\d+(?:\.\d+)?)/i); if (jq) say(false, '', `Uses an old jQuery (${jq[1]})`);
  if (bytes > 5e5) say(false, '', `The page file alone is ${(bytes / 1e6).toFixed(1)} MB`);
  if (/lorem ipsum/i.test(text)) say(false, '', 'Placeholder text is still on the page');
  const madeWith = markup.match(/<meta[^>]+name=["']?generator["']?[^>]+content=["']([^"']+)/i)?.[1] || (/wixstatic|wix\.com/i.test(markup) ? 'Wix' : /squarespace/i.test(markup) ? 'Squarespace' : /godaddy|wsimg\.com/i.test(markup) ? 'GoDaddy' : /wp-content/i.test(markup) ? 'WordPress' : '');
  return { at, url: url.href, seconds: Number(seconds.toFixed(1)), madeWith: madeWith.slice(0, 60), items: items.sort((a, b) => a.ok - b.ok) };
}
