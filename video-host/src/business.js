// The business side: requests from the Business page, prospects, follow-ups and the company checklist.
// The first function is public. Everything in businessApi runs only after control.js has checked the sign-in.
import { fail } from './content.js';
import { note } from './activity.js';
import { checkSite, webAddress } from './sitecheck.js';

const FROM = 'https://nightpeakstudio.com';
const MAX_BODY = 20000;
const MAX_PER_DAY = 200;
export const STATUSES = { new: 'New', contacted: 'Contacted', talking: 'Talking', quoted: 'Quoted', won: 'Won', lost: 'Not now', spam: 'Spam' };
// Every column that can be typed in, with the most it can hold.
const TEXT = { business: 160, person: 120, email: 200, phone: 40, website: 300, town: 80, state: 20, industry: 80, idea: 1000, seen: 3000, message: 4000, needs: 400, budget: 60, timing: 60, next: 300 };
const COLUMNS = ['id', 'origin', 'status', 'priority', ...Object.keys(TEXT), 'value', 'follow', 'created', 'updated'];

const line = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
const isEmail = (v) => /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(v);
const isDay = (v) => /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v));
const db = (env) => { if (!env.BUSINESS) throw fail(503, 'The business database is not connected.'); return env.BUSINESS; };
const event = (env, lead, kind, words) => db(env).prepare('INSERT INTO lead_events (lead, at, kind, words) VALUES (?, ?, ?, ?)').bind(lead, new Date().toISOString(), kind, String(words).slice(0, 4000));

// ---------- Public: the form on nightpeakstudio.com/business ----------

export async function enquiry(request, env, ctx) {
  const headers = { 'Access-Control-Allow-Origin': FROM, Vary: 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (request.headers.get('Origin') !== FROM) return Response.json({ error: 'Forbidden.' }, { status: 403, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
  if (request.method !== 'POST') return Response.json({ error: 'Method not allowed.' }, { status: 405, headers });
  try {
    if (env.ENQUIRIES) {
      const { success } = await env.ENQUIRIES.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
      if (!success) throw fail(429, 'That was a few requests in a row. Wait a minute, then try again.');
    }
    const body = await request.text();
    if (body.length > MAX_BODY) throw fail(413, 'That is too long to send. Please shorten it.');
    let given; try { given = JSON.parse(body); } catch { given = null; }
    if (!given || typeof given !== 'object' || Array.isArray(given)) throw fail(400, 'That request could not be read.');
    const lead = {};
    for (const key of ['business', 'person', 'email', 'phone', 'website', 'state', 'message', 'budget', 'timing']) lead[key] = line(given[key], TEXT[key]);
    lead.website = webAddress(lead.website)?.href || '';
    lead.needs = line((Array.isArray(given.needs) ? given.needs : []).slice(0, 10).map((n) => line(n, 60)).join(', ') + (given.plan ? `${given.needs?.length ? '. ' : ''}Package: ${line(given.plan, 80)}` : ''), TEXT.needs);
    if (!lead.person || !lead.business || !lead.message) throw fail(400, 'Please fill in your name, your business and what’s going on.');
    if (!isEmail(lead.email)) throw fail(400, 'That email address doesn’t look right.');
    const since = new Date(Date.now() - 864e5).toISOString();
    const { n } = await db(env).prepare("SELECT COUNT(*) n FROM leads WHERE origin = 'website' AND created > ?").bind(since).first();
    if (n >= MAX_PER_DAY) throw fail(429, 'The form is getting more than it can take today.');
    // A filled-in hidden box is almost always a program. It is kept aside, not thrown away, in case it was a person.
    const status = given.fax_number ? 'spam' : 'new';
    await insert(env, { ...lead, origin: 'website', status, priority: lead.timing === 'Something is broken now' ? 1 : 2 }, 'Sent from the website').run();
    if (status === 'new') ctx.waitUntil(note(env, 'request', lead.business));
    return Response.json({ ok: true }, { headers });
  } catch (err) {
    if (!err.status) console.error(err);
    return Response.json({ error: err.status && err.status !== 503 ? err.message : 'That didn’t go through. Please try again.' }, { status: err.status || 500, headers });
  }
}

function tidy(given) {
  const out = {};
  for (const [key, max] of Object.entries(TEXT)) if (key in given) out[key] = line(given[key], max);
  if (out.website) out.website = webAddress(out.website)?.href || '';
  if ('status' in given) { if (!Object.hasOwn(STATUSES, given.status)) throw fail(400, 'Choose a status from the list.'); out.status = given.status; }
  if ('priority' in given) out.priority = [1, 2, 3].includes(Number(given.priority)) ? Number(given.priority) : 2;
  if ('value' in given) out.value = Math.min(1e7, Math.max(0, Math.round(Number(given.value) || 0)));
  if ('follow' in given) { if (given.follow && !isDay(given.follow)) throw fail(400, 'That date could not be read.'); out.follow = given.follow || ''; }
  return out;
}
function blank(lead) {
  const at = new Date().toISOString();
  return { ...Object.fromEntries(Object.keys(TEXT).map((k) => [k, ''])), status: 'new', priority: 2, value: 0, follow: '', ...lead, id: crypto.randomUUID(), created: at, updated: at };
}
function insert(env, lead, words) {
  const row = blank(lead);
  const made = db(env).prepare(`INSERT INTO leads (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`).bind(...COLUMNS.map((c) => row[c]));
  return { id: row.id, made, first: event(env, row.id, 'added', words), run() { return db(env).batch([this.made, this.first]); } };
}

// ---------- Private ----------

export async function newRequests(env) {
  try { return (await db(env).prepare("SELECT COUNT(*) n FROM leads WHERE origin = 'website' AND status = 'new'").first()).n; } catch (err) { console.error(err); return 0; }
}

const all = async (env) => {
  const [leads, setup] = await db(env).batch([db(env).prepare('SELECT * FROM leads ORDER BY created DESC'), db(env).prepare('SELECT * FROM setup ORDER BY place')]);
  return { leads: leads.results.map((l) => ({ ...l, checked: l.checked ? JSON.parse(l.checked) : null })), setup: setup.results, statuses: STATUSES };
};
const one = async (env, id) => {
  const [lead, events] = await db(env).batch([db(env).prepare('SELECT * FROM leads WHERE id = ?').bind(id), db(env).prepare('SELECT * FROM lead_events WHERE lead = ? ORDER BY id DESC').bind(id)]);
  if (!lead.results[0]) throw fail(404, 'That one is no longer here.');
  const l = lead.results[0];
  return { lead: { ...l, checked: l.checked ? JSON.parse(l.checked) : null }, events: events.results };
};

export async function businessApi(request, env, what, q) {
  const id = q.get('id') || '';
  const body = async () => { const b = await request.json().catch(() => null); if (!b || typeof b !== 'object') throw fail(400, 'That could not be read.'); return b; };
  switch (request.method + ' ' + what) {
    case 'GET all': return all(env);
    case 'GET export': return { ...(await all(env)), events: (await db(env).prepare('SELECT * FROM lead_events ORDER BY id').all()).results };
    case 'GET lead': return one(env, id);
    case 'POST lead': {
      const lead = tidy(await body());
      if (!lead.business) throw fail(400, 'Add the name of the business.');
      const row = insert(env, { ...lead, origin: 'manual' }, 'Added by you');
      await row.run();
      return one(env, row.id);
    }
    case 'PUT lead': {
      const { lead: before } = await one(env, id), change = tidy(await body());
      if ('business' in change && !change.business) throw fail(400, 'A business needs a name.');
      const keys = Object.keys(change).filter((k) => change[k] !== before[k]);
      if (!keys.length) return one(env, id);
      const work = [db(env).prepare(`UPDATE leads SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated = ? WHERE id = ?`).bind(...keys.map((k) => change[k]), new Date().toISOString(), id)];
      if (keys.includes('status')) work.push(event(env, id, 'status', `${STATUSES[before.status] || before.status} to ${STATUSES[change.status]}`));
      await db(env).batch(work);
      return one(env, id);
    }
    case 'DELETE lead': {
      await db(env).batch([db(env).prepare('DELETE FROM lead_events WHERE lead = ?').bind(id), db(env).prepare('DELETE FROM leads WHERE id = ?').bind(id)]);
      return { ok: true };
    }
    case 'POST note': {
      await one(env, id);
      const words = line((await body()).words, 4000);
      if (!words) throw fail(400, 'Write something first.');
      await event(env, id, 'note', words).run();
      return one(env, id);
    }
    case 'POST check': {
      const { lead } = await one(env, id);
      if (!lead.website) throw fail(400, 'Add their website address first.');
      const found = await checkSite(lead.website);
      await db(env).batch([db(env).prepare('UPDATE leads SET checked = ?, updated = ? WHERE id = ?').bind(JSON.stringify(found), new Date().toISOString(), id), event(env, id, 'check', found.error || `${found.items.filter((i) => !i.ok).length} things to fix`)]);
      return one(env, id);
    }
    // Businesses that are already here, by name and state, are filled in where they were empty and never overwritten.
    case 'POST import': {
      const { rows } = await body();
      if (!Array.isArray(rows) || !rows.length) throw fail(400, 'No businesses were found in that file.');
      if (rows.length > 500) throw fail(413, 'That is more than 500 rows. Split the file first.');
      const { leads } = await all(env), key = (l) => `${l.business.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '')}|${l.state}`;
      const here = new Map(leads.map((l) => [key(l), l]));
      const save = new Map(), fresh = []; let filled = 0, skipped = 0;
      for (const raw of rows) {
        const lead = tidy(raw && typeof raw === 'object' ? raw : {});
        lead.state = shortState(lead.state || '');
        const old = lead.business && here.get(key(lead));
        const gaps = old ? Object.keys(TEXT).filter((k) => lead[k] && !old[k]) : [];
        if (!lead.business || (old && !gaps.length)) { skipped++; continue; }
        if (old) { for (const k of gaps) old[k] = lead[k]; if (!fresh.includes(old.id)) filled++; save.set(old.id, old); continue; }
        const row = blank({ ...lead, origin: 'prospect' });
        here.set(key(row), row); save.set(row.id, row); fresh.push(row.id);
      }
      const added = fresh.length, now = new Date().toISOString();
      // One statement for every row: the free plan allows only 50 statements in a request.
      if (save.size) await db(env).batch([
        db(env).prepare(`INSERT INTO leads (${COLUMNS.join(', ')}) SELECT ${COLUMNS.map((c) => `json_extract(value, '$.${c}')`).join(', ')} FROM json_each(?) WHERE true
          ON CONFLICT (id) DO UPDATE SET ${Object.keys(TEXT).map((k) => `${k} = CASE WHEN ${k} = '' THEN excluded.${k} ELSE ${k} END`).join(', ')}, updated = ?`).bind(JSON.stringify([...save.values()].map((l) => Object.fromEntries(COLUMNS.map((c) => [c, l[c]])))), now),
        db(env).prepare("INSERT INTO lead_events (lead, at, kind, words) SELECT value, ?, 'added', 'Imported from a spreadsheet' FROM json_each(?)").bind(now, JSON.stringify(fresh)),
      ]);
      await note(env, 'imported', `${added} added, ${filled} filled in`);
      return { added, filled, skipped, ...(await all(env)) };
    }
    case 'PUT setup': {
      const given = await body(), row = [line(given.title, 200), line(given.detail, 1000), line(given.cost, 60), given.url ? webAddress(line(given.url, 500))?.href || '' : '', line(given.note, 1000), given.done && isDay(given.done) ? given.done : ''];
      if (!row[0]) throw fail(400, 'A step needs a name.');
      if (id) await db(env).prepare('UPDATE setup SET title = ?, detail = ?, cost = ?, url = ?, note = ?, done = ? WHERE id = ?').bind(...row, id).run();
      else await db(env).prepare('INSERT INTO setup (id, place, title, detail, cost, url, note, done) SELECT ?, COALESCE(MAX(place), 0) + 1, ?, ?, ?, ?, ?, ? FROM setup').bind(crypto.randomUUID(), ...row).run();
      return { setup: (await all(env)).setup };
    }
    case 'DELETE setup': await db(env).prepare('DELETE FROM setup WHERE id = ?').bind(id).run(); return { setup: (await all(env)).setup };
  }
  throw fail(404, 'Unknown request.');
}

const LONG = { connecticut: 'CT', 'new hampshire': 'NH', massachusetts: 'MA', 'rhode island': 'RI', vermont: 'VT', maine: 'ME' };
const shortState = (s) => LONG[s.toLowerCase()] || (/^[a-z]{2}$/i.test(s) ? s.toUpperCase() : s);
