  // ---------- Business ----------
  // Part of the control center page (control.js puts it into control.html), so it shares its helpers.
  let leads = null, setup = [], STATUS = {}, show = 'open', where = '', sought = '';
  const biz = (method, path, data) => call(method, 'business/' + path, data);
  const today = () => new Date().toLocaleDateString('en-CA');
  const day = (iso) => new Date(iso + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: iso.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' });
  const money = (n) => '$' + Number(n).toLocaleString('en-US');
  const over = (l) => ['won', 'lost', 'spam'].includes(l.status);
  const due = (l) => l.follow && !over(l) && l.follow <= today();
  const place = (l) => [l.town, l.state].filter(Boolean).join(', ');
  const SHOW = {
    open: ['Open', (l) => !over(l)], website: ['Website requests', (l) => l.origin === 'website' && !over(l)], prospect: ['Prospects', (l) => l.origin === 'prospect' && !over(l)], due: ['Follow up now', due],
    won: ['Won', (l) => l.status === 'won'], lost: ['Not now', (l) => l.status === 'lost'], spam: ['Spam', (l) => l.status === 'spam'],
  };
  function keep(data) {
    if (data.leads) leads = data.leads;
    if (data.setup) setup = data.setup;
    if (data.statuses) STATUS = data.statuses;
    if (data.lead) { const i = leads.findIndex((l) => l.id === data.lead.id); if (i < 0) leads.unshift(data.lead); else leads[i] = data.lead; }
    state.requests = leads.filter((l) => l.origin === 'website' && l.status === 'new').length;
    requestsMark();
    return data;
  }
  function requestsMark() { const a = document.querySelector('.tabs a[href="#business"]'); a.textContent = state.requests ? `Business (${state.requests})` : 'Business'; }

  async function businessView(id) {
    if (!leads || !id) keep(await biz('GET', 'all'));
    if (id === 'setup') return setupView();
    if (id) return leadView(id);
    listView();
  }
  const subnav = (on) => el('nav', { className: 'row', 'aria-label': 'Business', style: 'margin:1.2rem 0 0' }, [['#business', 'Requests and prospects', 'list'], ['#business/setup', 'Company setup', 'setup']].map(([href, words, key]) => el('a', { className: 'ring', href, textContent: words, 'aria-current': key === on ? 'page' : undefined })));

  function listView() {
    const open = leads.filter((l) => !over(l)), late = leads.filter(due).length, worth = open.reduce((n, l) => n + l.value, 0);
    const rows = el('div');
    const filters = el('div', { className: 'row', style: 'margin-top:1.8rem' }, Object.entries(SHOW).filter(([key, [, test]]) => ['open', 'website', 'prospect'].includes(key) || leads.some(test)).map(([key, [words, test]]) => el('button', { className: 'ring', 'aria-pressed': String(key === show), textContent: `${words} ${leads.filter(test).length}`, onclick: () => { show = key; listView(); } })));
    const states = [...new Set(leads.map((l) => l.state).filter(Boolean))].sort();
    const draw = () => {
      const words = sought.toLowerCase().split(/\s+/).filter(Boolean);
      const list = leads.filter(SHOW[show][1]).filter((l) => (!where || l.state === where) && words.every((w) => `${l.business} ${l.person} ${l.email} ${l.town} ${l.state} ${l.industry} ${l.idea} ${l.message}`.toLowerCase().includes(w)))
        // New requests, then whatever is due, then by priority.
        .sort((a, b) => (b.origin === 'website' && b.status === 'new') - (a.origin === 'website' && a.status === 'new') || !!due(b) - !!due(a) || a.priority - b.priority || a.business.localeCompare(b.business));
      rows.replaceChildren(list.length ? el('ul', { className: 'plain leads' }, list.map(row)) : el('p', { className: 'dim', textContent: leads.length ? 'Nothing matches that.' : 'Nothing here yet. Requests from the Business page arrive here, and you can import your prospect list.' }));
    };
    const row = (l) => el('li', {}, el('div', {}, el('a', { href: '#business/' + l.id }, el('b', { textContent: l.business })), el('small', { textContent: [place(l), l.origin === 'website' ? 'Website request, ' + when(l.created) : l.industry].filter(Boolean).join(' · ') })),
      el('p', { textContent: l.idea || l.message || l.needs }),
      el('div', { className: 'marks' }, due(l) ? el('span', { className: 'warn', textContent: l.follow === today() ? 'Follow up today' : `Follow up was ${day(l.follow)}` }) : l.follow && !over(l) ? el('span', { className: 'dim', textContent: `Follow up ${day(l.follow)}` }) : l.priority === 1 && !over(l) ? el('span', { textContent: 'Contact first' }) : null,
        el('select', { 'aria-label': `Status of ${l.business}`, onchange: run(async (e) => { keep(await biz('PUT', 'lead?id=' + l.id, { status: e.target.value })); toast(`${l.business}: ${STATUS[l.status = e.target.value]}`); listView(); }) }, Object.entries(STATUS).map(([v, words]) => el('option', { value: v, textContent: words, selected: v === l.status })))));
    $('view').replaceChildren(el('h1', { textContent: 'Business' }), subnav('list'),
      el('p', { className: 'dim', style: 'margin-top:1.4rem', textContent: [count(state.requests, 'new request'), count(late, 'follow-up') + ' due', count(open.length, 'open business', 'open businesses'), worth ? `${money(worth)} in open work` : ''].filter(Boolean).join(', ') + '.' }),
      filters, el('div', { className: 'row seek' }, el('input', { type: 'search', value: sought, placeholder: 'Search names, towns and ideas', 'aria-label': 'Search', oninput: (e) => { sought = e.target.value; draw(); } }),
        states.length > 1 ? el('select', { 'aria-label': 'State', onchange: (e) => { where = e.target.value; draw(); } }, ['', ...states].map((s) => el('option', { value: s, textContent: s || 'Every state', selected: s === where }))) : null,
        el('button', { className: 'ring', textContent: 'Add a business', onclick: addLead }), el('button', { className: 'ring', textContent: 'Import a spreadsheet', onclick: importSheet })), rows);
    draw();
  }

  function addLead() {
    const name = el('input', { type: 'text', id: 'lead-name', required: true, maxLength: 160 });
    dialog('Add a business', el('form', { onsubmit: run(async (e) => { e.preventDefault(); const { lead } = keep(await biz('POST', 'lead', { business: name.value })); $('box').close(); location.hash = '#business/' + lead.id; }) }, el('div', { className: 'f' }, el('label', { htmlFor: 'lead-name', textContent: 'Name' }), name), el('div', { className: 'go' }, el('button', { className: 'pill', textContent: 'Add' }), shut())));
  }

  // One business. Every box saves by itself when you leave it.
  async function leadView(id) {
    let { lead, events } = keep(await biz('GET', 'lead?id=' + encodeURIComponent(id)));
    if (location.hash !== '#business/' + id) return;
    const history = el('div'), check = el('div'), title = el('h1', { textContent: lead.business, style: 'overflow-wrap:anywhere' });
    const took = (data) => { ({ lead, events } = keep(data)); title.textContent = lead.business; past(); checked(); };
    const box = (key, name, props = {}) => {
      const n = el(props.long ? 'textarea' : 'input', { id: 'l-' + key, value: lead[key] || '', ...props, long: undefined, onchange: run(async () => { const v = n.value; try { took(await biz('PUT', 'lead?id=' + id, { [key]: v })); } catch (e) { n.value = lead[key] || ''; throw e; } if (key === 'website') n.value = lead.website; if (key === 'website' && v && !lead.website) toast('That is not a web address, so it was left out.'); else toast('Saved'); }) });
      return el('div', { className: 'f' }, el('label', { htmlFor: 'l-' + key, textContent: name }), n);
    };
    const choice = (key, name, options) => el('div', { className: 'f' }, el('label', { htmlFor: 'l-' + key, textContent: name }), el('select', { id: 'l-' + key, onchange: run(async (e) => { took(await biz('PUT', 'lead?id=' + id, { [key]: e.target.value })); toast('Saved'); }) }, options.map(([v, words]) => el('option', { value: v, textContent: words, selected: String(lead[key]) === String(v) }))));
    const words = el('textarea', { 'aria-label': 'Add a note', placeholder: 'What was said, and what you promised' });
    function past() { history.replaceChildren(el('ul', { className: 'plain lines' }, events.map((e) => el('li', {}, el('span', { style: 'white-space:pre-wrap', textContent: (e.kind === 'status' ? 'Moved from ' : e.kind === 'check' ? 'Website check: ' : '') + e.words }), el('time', { dateTime: e.at, textContent: when(e.at) }))))); }
    function checked() {
      const c = lead.checked, bad = c?.items.filter((i) => !i.ok) || [], good = c?.items.filter((i) => i.ok) || [];
      check.replaceChildren(el('div', { className: 'row' }, el('button', { className: 'ring', textContent: c ? 'Check again' : 'Check their website', disabled: !lead.website, onclick: run(async (e) => { e.currentTarget.textContent = 'Checking'; took(await biz('POST', 'check?id=' + id)); }) }), lead.website ? el('a', { className: 'ring', href: lead.website, target: '_blank', rel: 'noopener noreferrer', textContent: 'Open it' }) : null),
        c ? el('div', {}, el('p', { className: c.error ? 'warn' : 'dim', textContent: c.error || `${count(bad.length, 'thing')} to fix on the front page, checked ${when(c.at)}.${c.madeWith ? ` Made with ${c.madeWith}.` : ''}` }), bad.length ? el('ul', { className: 'plain lines' }, bad.map((i) => el('li', { textContent: i.words }))) : null, good.length ? el('details', { className: 'table' }, el('summary', { textContent: `${good.length} fine` }), el('ul', { className: 'plain lines' }, good.map((i) => el('li', { textContent: i.words })))) : null)
          : el('p', { className: 'dim', textContent: lead.website ? 'Reads their front page once and lists what is worth fixing.' : 'Add their website address first.' }));
    }
    $('view').replaceChildren(el('p', {}, el('a', { href: '#business', textContent: 'Back to the list' })), title,
      el('div', { className: 'row', style: 'margin-top:1.2rem' }, el('button', { className: 'pill', textContent: 'Write to them', onclick: () => write(lead) }), lead.phone ? el('a', { className: 'ring', href: 'tel:' + lead.phone.replace(/[^\d+]/g, ''), textContent: 'Call' }) : null,
        el('button', { className: 'ring', textContent: 'Delete', onclick: () => dialog(`Delete ${lead.business}?`, el('p', { textContent: 'The details and every note go with it. It can’t be brought back.' }), el('div', { className: 'go' }, el('button', { className: 'pill', textContent: 'Delete', onclick: run(async () => { await biz('DELETE', 'lead?id=' + id); leads = leads.filter((l) => l.id !== id); keep({}); $('box').close(); location.hash = '#business'; }) }), shut())) })),
      el('div', { className: 'halves', style: 'border:0' },
        el('section', {}, lead.origin === 'website' ? el('div', { style: 'margin-bottom:2rem' }, el('h2', { textContent: 'Their request' }), el('p', { style: 'white-space:pre-wrap;overflow-wrap:anywhere', textContent: lead.message }), el('p', { className: 'dim', textContent: [lead.needs, lead.budget && `Budget: ${lead.budget}`, lead.timing, `Sent ${when(lead.created)}`].filter(Boolean).join(' · ') })) : null,
          el('h2', { textContent: 'Where it stands' }), el('div', { className: 'twos' }, choice('status', 'Status', Object.entries(STATUS)), choice('priority', 'Priority', [[1, 'Contact first'], [2, 'Normal'], [3, 'Later']]), box('follow', 'Follow up on', { type: 'date' }), box('value', 'Worth, in dollars', { type: 'number', min: 0 })), box('next', 'Next step', { type: 'text' }),
          el('h2', { style: 'margin-top:2.4rem', textContent: 'Notes' }), words, el('p', {}, el('button', { className: 'ring', textContent: 'Add the note', onclick: run(async () => { took(await biz('POST', 'note?id=' + id, { words: words.value })); words.value = ''; }) })), history),
        el('section', {}, el('h2', { textContent: 'Website' }), box('website', 'Address', { type: 'text', inputMode: 'url', autocapitalize: 'off' }), el('div', { style: 'margin-top:1rem' }, check),
          el('h2', { style: 'margin-top:2.4rem', textContent: 'The pitch' }), box('idea', 'What you’d offer', { long: true }), box('seen', 'What you noticed', { long: true }),
          el('h2', { style: 'margin-top:2.4rem', textContent: 'Details' }), box('business', 'Business', { type: 'text' }), el('div', { className: 'twos' }, box('person', 'Person', { type: 'text' }), box('industry', 'Industry', { type: 'text' }), box('email', 'Email', { type: 'email' }), box('phone', 'Phone', { type: 'tel' }), box('town', 'Town', { type: 'text' }), box('state', 'State', { type: 'text' })))));
    past(); checked();
  }

  // Starts an email in your own mail app. Nothing is sent from here.
  function write(l) {
    const me = draft.resume.name, asked = l.origin === 'website', flaw = l.checked?.items.find((i) => !i.ok)?.words;
    const lower = (t) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t).replace(/\.$/, '');
    const subject = el('input', { type: 'text', id: 'm-subject', value: asked ? `Your request to ${draft.brand.name}` : `An idea for ${l.business}` });
    const body = el('textarea', { id: 'm-body', style: 'min-height:16rem', value: [`Hello${l.person ? ' ' + l.person.split(' ')[0] : ''},`,
      ...(asked ? ['Thanks for writing. I read your note and have a couple of questions before I put a price together:', '1. ', '2. ']
        : [`I’m ${me} of ${draft.brand.name}. I build websites and small tools for businesses in Connecticut and New Hampshire.`, l.idea ? `I had one idea for ${l.business}: ${lower(l.idea)}.` : `I had an idea for ${l.business}’s website: `, flaw && `One thing I noticed on your site: ${lower(flaw)}.`, 'You can try working samples here: https://nightpeakstudio.com/business#tools', 'Would a short call be useful?']),
      `${me}\n${draft.brand.email}`, !asked && '[Your mailing address]\nIf you’d rather not hear from me, reply and I won’t write again.'].filter(Boolean).join('\n\n') });
    dialog(`Write to ${l.business}`, el('p', { className: l.email ? 'dim' : 'warn', textContent: l.email ? `To ${l.email}. It opens in your own mail app, and nothing is sent until you send it there.` : 'There is no email address for them yet. You can still copy the words.' }),
      !asked && !state.open ? el('p', { className: 'warn', textContent: 'The site is closed, so the link in this email would show the upgrades page.' }) : null,
      el('div', { className: 'f' }, el('label', { htmlFor: 'm-subject', textContent: 'Subject' }), subject), el('div', { className: 'f' }, el('label', { htmlFor: 'm-body', textContent: 'Message' }), body),
      asked ? null : el('p', { className: 'dim' }, 'US law asks a sales email to carry your mailing address and a way to say no. ', el('a', { href: 'https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business', target: '_blank', rel: 'noopener', textContent: 'The FTC’s guide' })),
      el('div', { className: 'go' }, l.email ? el('button', { className: 'pill', textContent: 'Open in email', onclick: () => {
        if (/\[Your mailing address\]/.test(body.value)) { toast('Put your mailing address in first.'); body.focus(); const i = body.value.indexOf('[Your'); body.setSelectionRange(i, i + 22); return; }
        location.href = `mailto:${encodeURIComponent(l.email)}?subject=${encodeURIComponent(subject.value)}&body=${encodeURIComponent(body.value.replace(/\n/g, '\r\n'))}`; $('box').close(); toast('Once it is sent, set the status to Contacted');
      } }) : null, el('button', { className: 'ring', textContent: 'Copy', onclick: run(async () => { await navigator.clipboard.writeText(`${subject.value}\n\n${body.value}`); toast('Copied'); }) }), shut('Close')));
  }

  // ---------- Bringing in a spreadsheet ----------
  // Reads .xlsx and .csv here in the browser. The file itself is never uploaded, only the rows you agree to.
  const HEADS = [['seen', /observ|notic|finding|issue|note/], ['idea', /pitch|idea|project|opportunit|recommend|propos|offer/], ['email', /e-?mail/], ['phone', /phone|^tel/], ['website', /web|url|^site|^link/], ['person', /contact (name|person)|^contact$|owner/], ['priority', /priorit/], ['status', /status/], ['next', /next/], ['state', /^state/], ['town', /town|city|location|address/], ['industry', /industr|categor|sector|trade|^type/], ['business', /business|company|prospect|^name$/]];
  async function unzip(buffer) {
    const v = new DataView(buffer), files = {}; let end = buffer.byteLength - 22;
    while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw 0;
    let at = v.getUint32(end + 16, true);
    for (let n = v.getUint16(end + 10, true); n > 0; n--) {
      const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), long = v.getUint16(at + 28, true), from = v.getUint32(at + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, long)), start = from + 30 + v.getUint16(from + 26, true) + v.getUint16(from + 28, true);
      files[name] = async () => { const part = new Blob([new Uint8Array(buffer, start, size)]); return new Response(method ? part.stream().pipeThrough(new DecompressionStream('deflate-raw')) : part).text(); };
      at += 46 + long + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
    return files;
  }
  async function readXlsx(buffer) {
    const files = await unzip(buffer), xml = async (name) => (files[name] ? new DOMParser().parseFromString(await files[name](), 'text/xml') : null);
    const tags = (from, name) => (from ? [...from.getElementsByTagNameNS('*', name)] : []);
    // Phonetic hints for some languages sit next to the real text, so only the real text is taken.
    const text = (n) => tags(n, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');
    const shared = tags(await xml('xl/sharedStrings.xml'), 'si').map(text), rel = (n) => n.getAttribute('r:id') || n.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const links = async (name) => new Map(tags(await xml(name), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]));
    const paths = await links('xl/_rels/workbook.xml.rels'), sheets = [];
    for (const s of tags(await xml('xl/workbook.xml'), 'sheet')) {
      const path = (paths.get(rel(s)) || '').replace(/^\/?(xl\/)?/, 'xl/'), sheet = await xml(path); if (!sheet) continue;
      const to = await links(path.replace(/([^/]+)$/, '_rels/$1.rels')), hrefs = new Map(tags(sheet, 'hyperlink').map((h) => [h.getAttribute('ref'), to.get(rel(h))]));
      const rows = tags(sheet, 'row').map((r) => { const row = []; for (const c of tags(r, 'c')) { const ref = c.getAttribute('r') || '', col = [...ref.replace(/\d+/g, '')].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1, type = c.getAttribute('t'), raw = tags(c, 'v')[0]?.textContent ?? ''; row[col < 0 ? row.length : col] = { text: type === 's' ? shared[raw] || '' : type === 'inlineStr' ? text(c) : raw, href: hrefs.get(ref) }; } return row; });
      sheets.push({ name: s.getAttribute('name') || '', rows });
    }
    return sheets;
  }
  function readCsv(words) {
    const rows = [[]]; let cell = '', quoted = false; const mark = words.split('\n')[0].includes('\t') ? '\t' : ',';
    words = words.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
    for (let i = 0; i <= words.length; i++) {
      const c = words[i];
      if (quoted) { if (c === undefined) quoted = false; else if (c !== '"') { cell += c; continue; } else if (words[i + 1] === '"') { cell += '"'; i++; continue; } else { quoted = false; continue; } }
      if (c === '"' && !cell) quoted = true; else if (c === mark || c === '\n' || c === undefined) { rows.at(-1).push({ text: cell }); cell = ''; if (c === '\n') rows.push([]); } else cell += c;
    }
    return [{ name: '', rows }];
  }
  // Finds the row with the headings on each sheet and turns the rows under it into businesses.
  function toLeads(sheets) {
    const found = [], columns = new Set();
    for (const { name, rows } of sheets) {
      let heads = null, from = 0;
      for (let i = 0; i < Math.min(rows.length, 15) && !heads; i++) {
        const map = {};
        (rows[i] || []).forEach((c, col) => { const t = (c?.text || '').trim().toLowerCase(), hit = t && t.length < 50 && HEADS.find(([, re]) => re.test(t)); if (hit && !(hit[0] in map)) map[hit[0]] = col; });
        if ('business' in map && Object.keys(map).length > 2) { heads = map; from = i + 1; }
      }
      if (!heads) continue;
      for (const row of rows.slice(from)) {
        const at = (key) => String(row?.[heads[key]]?.text ?? '').trim(), lead = {};
        for (const key of Object.keys(heads)) if (at(key)) lead[key] = at(key);
        if (!lead.business || lead.business.length > 120) continue;
        if ('website' in heads) { const c = row[heads.website], url = /^https?:/i.test(c?.href || '') ? c.href : /^\S+\.\S+$/.test(lead.website || '') ? lead.website : ''; if (url) lead.website = url; else delete lead.website; }
        const split = (lead.town || '').match(/^(.*?),\s*(CT|NH|MA|RI|VT|ME|Connecticut|New Hampshire|Massachusetts|Rhode Island|Vermont|Maine)\b/i); if (split) { lead.town = split[1]; lead.state ||= split[2]; }
        lead.state ||= /new hampshire|\bNH\b/i.test(name) ? 'NH' : /connecticut|\bCT\b/i.test(name) ? 'CT' : '';
        if (lead.priority) lead.priority = /high|^1|^a\b|first|top/i.test(lead.priority) ? 1 : /low|^3|^c\b|later/i.test(lead.priority) ? 3 : 2;
        const s = lead.status || ''; delete lead.status; if (/won|signed|client/i.test(s)) lead.status = 'won'; else if (/quote|proposal/i.test(s)) lead.status = 'quoted'; else if (/talk|repl|meeting/i.test(s)) lead.status = 'talking'; else if (/contacted|emailed|called/i.test(s) && !/not|to be|never/i.test(s)) lead.status = 'contacted';
        Object.keys(lead).forEach((k) => columns.add(k)); found.push(lead);
      }
    }
    return { found, columns: [...columns] };
  }
  const COLUMN = { business: 'Business', person: 'Person', email: 'Email', phone: 'Phone', website: 'Website', town: 'Town', state: 'State', industry: 'Industry', idea: 'What you’d offer', seen: 'What you noticed', priority: 'Priority', status: 'Status', next: 'Next step' };
  function importSheet() {
    const input = el('input', { type: 'file', accept: '.xlsx,.csv,.tsv', onchange: async () => {
      const file = input.files[0]; if (!file) return;
      try {
        const buffer = await file.arrayBuffer(), zipped = new Uint8Array(buffer)[0] === 0x50 && new Uint8Array(buffer)[1] === 0x4b;
        const { found, columns } = toLeads(zipped ? await readXlsx(buffer) : readCsv(new TextDecoder().decode(buffer)));
        if (!found.length) return dialog('No businesses found', el('p', { textContent: 'The sheet needs a row of headings with one called Business, and at least two more, such as Town, Website or Idea.' }), el('div', { className: 'go' }, shut('Close')));
        dialog(`Import ${count(found.length, 'business', 'businesses')}?`, el('p', { textContent: `Columns found: ${Object.keys(COLUMN).filter((k) => columns.includes(k)).map((k) => COLUMN[k]).join(', ')}.` }), el('p', { className: 'dim', textContent: 'Ones you already have get their empty boxes filled in. Nothing you typed is replaced.' }),
          el('ul', { className: 'plain lines' }, found.slice(0, 8).map((l) => el('li', {}, el('b', { textContent: l.business }), el('small', { textContent: place(l) }))), found.length > 8 ? el('li', { className: 'dim', textContent: `and ${found.length - 8} more` }) : null),
          el('div', { className: 'go' }, el('button', { className: 'pill', textContent: 'Import', onclick: run(async () => { const done = keep(await biz('POST', 'import', { rows: found })); $('box').close(); toast(`${done.added} added, ${done.filled} filled in, ${done.skipped} already complete`); listView(); }) }), shut()));
      } catch (e) { dialog('That file could not be read', el('p', { textContent: 'Save it as .xlsx or .csv and try again.' }), el('div', { className: 'go' }, shut('Close'))); }
    } });
    input.click();
  }

  // ---------- Company setup ----------
  function setupView() {
    const done = setup.filter((s) => s.done).length, bar = el('i'); bar.style.width = (setup.length ? (done / setup.length) * 100 : 0) + '%';
    const save = (s, change) => biz('PUT', 'setup?id=' + s.id, { ...s, ...change }).then(keep);
    const edit = (s) => {
      const boxes = Object.fromEntries([['title', 'Step'], ['detail', 'What it is'], ['cost', 'Cost'], ['url', 'Link']].map(([k, name]) => [k, [name, el(k === 'detail' ? 'textarea' : 'input', { id: 's-' + k, value: s?.[k] || '' })]]));
      dialog(s ? 'Change this step' : 'Add a step', el('form', { onsubmit: run(async (e) => { e.preventDefault(); const change = Object.fromEntries(Object.entries(boxes).map(([k, [, n]]) => [k, n.value])); keep(s ? await biz('PUT', 'setup?id=' + s.id, { ...s, ...change }) : await biz('PUT', 'setup', change)); $('box').close(); setupView(); }) }, Object.entries(boxes).map(([k, [name, n]]) => el('div', { className: 'f' }, el('label', { htmlFor: 's-' + k, textContent: name }), n)),
        el('div', { className: 'go' }, el('button', { className: 'pill', textContent: 'Save' }), shut(), s ? el('button', { type: 'button', className: 'ring', textContent: 'Remove', onclick: run(async () => { keep(await biz('DELETE', 'setup?id=' + s.id)); $('box').close(); setupView(); }) }) : null)));
    };
    $('view').replaceChildren(el('h1', { textContent: 'Company setup' }), subnav('setup'), el('p', { style: 'margin-top:1.4rem', textContent: setup.length ? `${done} of ${setup.length} done.` : 'No steps yet.' }), el('div', { className: 'meter', style: 'max-width:30rem' }, bar),
      el('ol', { className: 'plain steps' }, setup.map((s) => el('li', {}, el('input', { type: 'checkbox', checked: !!s.done, id: 'step-' + s.id, onchange: run(async (e) => { await save(s, { done: e.target.checked ? today() : '' }); setupView(); }) }),
        el('div', {}, el('label', { htmlFor: 'step-' + s.id }, el('b', { textContent: s.title })), s.detail ? el('p', { className: 'dim', textContent: s.detail }) : null, el('input', { type: 'text', value: s.note, placeholder: 'Your note', 'aria-label': `Note for ${s.title}`, maxLength: 1000, onchange: run(async (e) => { await save(s, { note: e.target.value }); toast('Saved'); }) })),
        el('div', { className: 'marks' }, el('span', { textContent: s.done ? `Done ${day(s.done)}` : s.cost }), el('div', { className: 'row' }, s.url ? el('a', { className: 'ring', href: s.url, target: '_blank', rel: 'noopener', textContent: 'Open' }) : null, el('button', { className: 'ring', textContent: 'Change', onclick: () => edit(s) })))))),
      el('p', {}, el('button', { className: 'ring', textContent: 'Add a step', onclick: () => edit() })), el('p', { className: 'dim', textContent: 'A checklist, not legal or tax advice. Fees change, so read the official page before you pay.' }));
  }
