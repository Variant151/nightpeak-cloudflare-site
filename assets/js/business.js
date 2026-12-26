// The Business page: services, packages, the three sample tools and the request form.
// The samples run in the visitor's browser only. Nothing typed in them is sent or kept.
(function () {
  'use strict';

  const cfg = window.NIGHTPEAK_CONFIG || {};
  const biz = cfg.business || {};
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== false) (k in n && k !== 'list' ? (n[k] = v) : n.setAttribute(k, v === true ? '' : v));
    n.append(...kids.flat(9).filter((k) => k != null && k !== false));
    return n;
  };
  const p = (text, className) => el('p', { textContent: text, className });
  let ids = 0;
  const nice = (iso) => new Date(iso + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const dayFrom = (days) => new Date(Date.now() + days * 864e5).toLocaleDateString('en-CA');
  const count = (n, one) => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`;

  // ---------- Form pieces ----------
  function input(name, value, onInput, props = {}) {
    const id = 'nb' + ++ids, tag = props.rows ? 'textarea' : 'input';
    return el('div', { className: 'nb-field' + (props.wide ? ' nb-wide' : '') }, el('label', { htmlFor: id, textContent: name }), el(tag, { id, value: value ?? '', oninput: (e) => onInput?.(e.target.value), ...props, wide: undefined }));
  }
  function select(name, options, value, onChange, props = {}) {
    const id = 'nb' + ++ids;
    return el('div', { className: 'nb-field' }, el('label', { htmlFor: id, textContent: name }), el('select', { id, onchange: (e) => onChange?.(e.target.value), ...props }, options.map((o) => { const [v, words] = Array.isArray(o) ? o : [o, o]; return el('option', { value: v, textContent: words, selected: v === value }); })));
  }
  // Pills to pick one or several from. `value` is a string, or a list when `many` is set.
  function pick(name, options, value, onChange, many) {
    const group = 'nbg' + ++ids;
    let chosen = many ? [...(value || [])] : value;
    return el('fieldset', { className: 'nb-pick' }, el('legend', { textContent: name }), el('div', {}, options.map((o) => el('label', {}, el('input', {
      type: many ? 'checkbox' : 'radio', name: group, value: o, checked: many ? chosen.includes(o) : chosen === o,
      onchange: (e) => { chosen = many ? (e.target.checked ? [...chosen, o] : chosen.filter((x) => x !== o)) : o; onChange(chosen); },
    }), el('span', { textContent: o })))));
  }
  const facts = (rows) => el('dl', { className: 'nb-facts' }, rows.filter(([, v]) => v !== undefined && v !== '' && v !== null && !(Array.isArray(v) && !v.length)).map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: Array.isArray(v) ? v.join(', ') : v }))));
  const notes = (title, list) => list.length ? el('div', { className: 'nb-notes' }, el('h4', { textContent: title }), el('ul', {}, list.map((t) => el('li', { textContent: t })))) : null;
  const panes = (leftTitle, left, rightTitle, right) => el('div', { className: 'nb-panes' }, el('section', { className: 'nb-pane' }, el('h3', { textContent: leftTitle }), left), el('section', { className: 'nb-pane nb-office' }, el('h3', { textContent: rightTitle }), right));

  // ---------- Sample 1: estimate request for a contractor ----------
  const cubicYards = (a) => (a.length && a.width && a.depth ? (a.length * a.width * a.depth) / 27 : 0);
  const HEAVY = ['Concrete or brick', 'Dirt or stone', 'Roof shingles'];
  const YARDS = { 'Garage or basement cleanout': 14, 'Kitchen or bath remodel': 18, 'Roof tear-off': 18, 'Whole house or new build': 30 };
  function dumpster(a) {
    if (!a.project && !a.loads) return null;
    const yards = a.loads ? a.loads * 2.5 : YARDS[a.project], heavy = (a.inside || []).some((x) => HEAVY.includes(x));
    const size = [10, 15, 20, 30].find((s) => s >= yards) || 30;
    // Heavy loads reach the truck's weight limit long before the container is full.
    return { size: heavy ? Math.min(size, 15) : size, heavy, more: yards > 30 || (heavy && yards > 15) };
  }
  const num = (key, name) => ({ key, name, number: true });
  const JOBS = {
    'Septic problem': {
      ask: [{ key: 'signs', name: 'What are you seeing?', many: true, options: ['Backing up indoors', 'Slow drains', 'Wet ground or smell outside', 'Alarm sounding'] }, { key: 'pumped', name: 'Last pumped', options: ['Within 3 years', 'Longer ago', 'Not sure'] }, { key: 'tank', name: 'Do you know where the tank is?', options: ['Yes', 'No'] }, num('people', 'People in the house')],
      urgent: (a) => (a.signs || []).some((s) => /indoors|Alarm/.test(s)),
      tips: (a) => [(a.signs || []).includes('Backing up indoors') && 'Ask them to stop running water until someone arrives.', a.pumped !== 'Within 3 years' && a.pumped && 'Likely due for pumping. Send the pump truck first.', a.tank === 'No' && 'Bring the locator and allow time to find the tank.', (a.signs || []).includes('Wet ground or smell outside') && 'Check the leach field as well as the tank.'],
    },
    'New septic system': {
      ask: [{ key: 'why', name: 'Why now?', options: ['Failed inspection', 'Old system', 'New house', 'Adding bedrooms'] }, num('bedrooms', 'Bedrooms'), { key: 'soil', name: 'Soil test done?', options: ['Yes', 'No', 'Not sure'] }, { key: 'access', name: 'Can a machine reach the yard?', options: ['Yes', 'Tight', 'No'] }],
      tips: (a) => [a.soil && a.soil !== 'Yes' && 'Soil testing comes before a design or a firm price.', a.why === 'Failed inspection' && 'Ask for a copy of the inspection report.', a.access && a.access !== 'Yes' && 'Look at access in person. It may need a smaller machine.', a.bedrooms > 0 && `Size the design for ${count(Number(a.bedrooms), 'bedroom')}.`],
    },
    'Digging or site work': {
      ask: [{ key: 'kind', name: 'What needs digging?', options: ['Foundation', 'Driveway', 'Drainage', 'Trench', 'Clearing land'] }, num('length', 'Length in feet'), num('width', 'Width in feet'), num('depth', 'Depth in feet'), { key: 'rock', name: 'Rock or ledge?', options: ['Yes', 'No', 'Not sure'] }, { key: 'haul', name: 'Take the soil away?', options: ['Yes', 'No'] }],
      extra: (a) => { const y = cubicYards(a); return y ? [['Soil to move', `About ${Math.max(1, Math.round(y)).toLocaleString()} cubic yards`], a.haul === 'Yes' ? ['Truckloads', `About ${Math.ceil((y * 1.25) / 14)}, at 14 yards each`] : ['', '']] : []; },
      tips: (a) => ['Have buried lines marked through 811 before digging.', a.rock && a.rock !== 'No' && 'Price ledge separately, or dig a test hole first.', a.kind === 'Drainage' && 'Ask where the water should end up.'],
    },
    'Dumpster rental': {
      ask: [{ key: 'project', name: 'What is it for?', options: Object.keys(YARDS) }, { key: 'inside', name: 'What goes in it?', many: true, options: ['Household items', 'Wood and drywall', ...HEAVY] }, num('loads', 'Pickup loads, if you can guess'), { key: 'days', name: 'How long?', options: ['A weekend', 'A week', 'Two weeks or more'] }],
      extra: (a) => { const d = dumpster(a); return d ? [['Suggested size', `${d.size} yard`]] : []; },
      tips: (a) => { const d = dumpster(a) || {}; return [d.heavy && 'Heavy load, so the size is kept small to stay under the truck’s weight limit.', d.more && 'Plan for a second container or a swap.', 'Confirm where it can sit and whether the town needs a permit.']; },
    },
  };
  function estimateTool() {
    const a = { job: '', photos: [] };
    let step = 0;
    const left = el('div'), right = el('div', { 'aria-live': 'polite' });
    const set = (key) => (v) => { a[key] = v; sheet(); };
    function form(focus) {
      const job = JOBS[a.job];
      const steps = [
        () => [pick('What do you need?', Object.keys(JOBS), a.job, (v) => { const keep = { town: a.town, name: a.name, phone: a.phone, when: a.when, photos: a.photos }; Object.keys(a).forEach((k) => delete a[k]); Object.assign(a, keep, { job: v }); sheet(); next.disabled = false; })],
        () => { const numbers = job.ask.filter((q) => q.number); return [...job.ask.filter((q) => !q.number).map((q) => pick(q.name, q.options, a[q.key], set(q.key), q.many)), el('div', { className: 'nb-pair' }, numbers.map((q) => input(q.name, a[q.key], (v) => set(q.key)(Math.max(0, Number(v)) || ''), { type: 'number', min: 0, inputMode: 'decimal' })))]; },
        () => [el('div', { className: 'nb-pair' }, input('Town', a.town, set('town')), input('Best day', a.when, set('when'), { type: 'date', min: dayFrom(0) }), input('Name', a.name, set('name')), input('Phone', a.phone, set('phone'), { type: 'tel' })),
          el('div', { className: 'nb-field' }, el('label', { htmlFor: 'nb-photos', textContent: 'Photos' }), el('input', { type: 'file', id: 'nb-photos', accept: 'image/*', multiple: true, onchange: (e) => { a.photos.forEach(URL.revokeObjectURL); a.photos = [...e.target.files].slice(0, 6).map((f) => URL.createObjectURL(f)); sheet(); } }), p('They stay on your device in this sample.', 'np-meta'))],
      ];
      const next = el('button', { type: 'button', className: 'np-btn np-btn-primary', textContent: step === 2 ? 'Start over' : 'Next', disabled: !a.job, onclick: () => { if (step === 2) { a.photos.forEach(URL.revokeObjectURL); Object.keys(a).forEach((k) => delete a[k]); Object.assign(a, { job: '', photos: [] }); step = 0; sheet(); } else step++; form(true); } });
      const where = el('p', { className: 'np-meta', tabIndex: -1, textContent: `Step ${step + 1} of 3` });
      left.replaceChildren(where, ...steps[step](), el('div', { className: 'np-actions' }, step ? el('button', { type: 'button', className: 'np-btn', textContent: 'Back', onclick: () => { step--; form(true); } }) : null, next));
      if (focus) where.focus();
    }
    function sheet() {
      const job = JOBS[a.job];
      if (!job) return right.replaceChildren(p('Pick a job and the request builds itself here.', 'np-meta'));
      right.replaceChildren(el('div', { className: 'nb-sheet-head' }, el('b', { textContent: a.job }), job.urgent?.(a) ? el('span', { className: 'nb-flag', textContent: 'Call today' }) : null),
        facts([...job.ask.map((q) => [q.name.replace(/ in feet$| if you can guess$|\?$|,.*$/g, ''), q.number && / in feet$/.test(q.name) && a[q.key] ? `${a[q.key]} ft` : a[q.key]]), ...(job.extra?.(a) || []), ['Town', a.town], ['Best day', a.when && nice(a.when)], ['Customer', a.name], ['Phone', a.phone]]),
        a.photos.length ? el('div', { className: 'nb-photos' }, a.photos.map((src, i) => el('img', { src, alt: `Photo ${i + 1} from the customer` }))) : '', notes('Before you call back', job.tips(a).filter(Boolean)) || '');
    }
    form(); sheet();
    return panes('Your customer fills this in', left, 'You get this', right);
  }

  // ---------- Sample 2: quote request for a machine shop ----------
  // Pounds per cubic inch, for the weight of the raw block.
  const METALS = { '6061 aluminum': 0.0975, '1018 steel': 0.284, '304 stainless': 0.289, 'Brass': 0.307, 'Acetal plastic': 0.051, 'Something else': 0 };
  const blankPart = () => ({ name: '', process: 'CNC milling', material: '6061 aluminum', qty: '', l: '', w: '', h: '', tol: 'Standard, ±0.005 in', finish: 'As machined', papers: [] });
  function quoteTool() {
    const quote = { parts: [blankPart()], need: '', repeat: 'One time', company: '' };
    let at = 0;
    const left = el('div'), right = el('div', { 'aria-live': 'polite' });
    const title = (part, i) => part.name || `Part ${i + 1}`;
    const weight = (x) => (x.l * x.w * x.h * METALS[x.material] || 0);
    function form() {
      const x = quote.parts[at], set = (key) => (v) => { x[key] = v; if (key === 'name') tabs.children[at].textContent = title(x, at); sheet(); };
      const tabs = el('div', { className: 'nb-parts' }, quote.parts.map((part, i) => el('button', { type: 'button', 'aria-pressed': String(i === at), textContent: title(part, i), onclick: () => { at = i; form(); } })), quote.parts.length < 6 ? el('button', { type: 'button', textContent: 'Add a part', onclick: () => { quote.parts.push(blankPart()); at = quote.parts.length - 1; form(); sheet(); } }) : null);
      left.replaceChildren(tabs, el('div', { className: 'nb-pair' },
        input('Part name', x.name, set('name')), input('Quantity', x.qty, set('qty'), { type: 'number', min: 1, inputMode: 'numeric' }),
        select('Process', ['CNC milling', 'CNC turning', 'Wire EDM', 'Sheet metal', 'Not sure'], x.process, set('process')), select('Material', Object.keys(METALS), x.material, set('material')),
        select('Tightest tolerance', ['Standard, ±0.005 in', '±0.002 in', '±0.001 in', 'Tighter than ±0.001 in'], x.tol, set('tol')), select('Finish', ['As machined', 'Bead blast', 'Anodize', 'Plating', 'Paint or powder coat'], x.finish, set('finish'))),
      el('div', { className: 'nb-three' }, ['l', 'w', 'h'].map((k, i) => input(['Length, in', 'Width, in', 'Height, in'][i], x[k], set(k), { type: 'number', min: 0, step: 'any', inputMode: 'decimal' }))),
      pick('Paperwork', ['Material certificate', 'First article inspection', 'Certificate of conformance'], x.papers, set('papers'), true),
      el('div', { className: 'nb-pair' }, input('Company', quote.company, (v) => { quote.company = v; sheet(); }), input('Needed by', quote.need, (v) => { quote.need = v; sheet(); }, { type: 'date', min: dayFrom(0) }), select('How often?', ['One time', 'Every month', 'A few times a year'], quote.repeat, (v) => { quote.repeat = v; sheet(); })),
      quote.parts.length > 1 ? el('div', { className: 'np-actions' }, el('button', { type: 'button', className: 'np-btn np-btn-sm', textContent: 'Remove this part', onclick: () => { quote.parts.splice(at, 1); at = Math.max(0, at - 1); form(); sheet(); } })) : '');
    }
    function sheet() {
      const missing = [];
      quote.parts.forEach((x, i) => { const gaps = [!(x.qty > 0) && 'quantity', !(x.l > 0 && x.w > 0 && x.h > 0) && 'size', x.process === 'Not sure' && 'process', x.material === 'Something else' && 'material'].filter(Boolean); if (gaps.length) missing.push(`${title(x, i)}: ${gaps.join(', ')}`); });
      if (!quote.need) missing.push('Date needed'); if (!quote.company) missing.push('Company');
      const asked = quote.parts.length * 4 + 2, have = asked - missing.reduce((n, m) => n + (m.includes(': ') ? m.split(': ')[1].split(', ').length : 1), 0);
      const days = quote.need ? Math.round((new Date(quote.need + 'T12:00') - Date.now()) / 864e5) : null;
      const watch = [...new Set([...quote.parts.flatMap((x) => [/0\.001/.test(x.tol) && 'Tolerance of ±0.001 in or tighter. Check machine and inspection time.', x.papers.includes('First article inspection') && 'First article inspection asked for. Add it to the price.', !/machined|blast/.test(x.finish) && `${x.finish} is outside work. Add that shop’s lead time.`]), days !== null && days < 14 && `Needed in ${count(Math.max(0, days), 'day')}. Quote it as a rush.`, quote.repeat !== 'One time' && 'Repeat work. Worth quoting at several quantities.'])].filter(Boolean);
      const total = quote.parts.reduce((n, x) => n + weight(x) * (Number(x.qty) || 0), 0);
      right.replaceChildren(el('div', { className: 'nb-sheet-head' }, el('b', { textContent: quote.company || 'New quote request' }), el('span', { className: missing.length ? 'nb-tag' : 'nb-flag', textContent: missing.length ? `${have} of ${asked} details` : 'Ready to quote' })),
        el('div', { className: 'nb-meter', role: 'img', 'aria-label': `${have} of ${asked} details given` }, (() => { const i = el('i'); i.style.width = (have / asked) * 100 + '%'; return i; })()),
        el('div', { className: 'nb-scroll', tabIndex: 0, role: 'region', 'aria-label': 'Parts in this request' }, el('table', {}, el('thead', {}, el('tr', {}, ['Part', 'Qty', 'Process', 'Material', 'Size, in'].map((t) => el('th', { textContent: t, scope: 'col' })))), el('tbody', {}, quote.parts.map((x, i) => el('tr', {}, [title(x, i), x.qty || '–', x.process, x.material, x.l && x.w && x.h ? `${x.l} × ${x.w} × ${x.h}` : '–'].map((t) => el('td', { textContent: t }))))))),
        facts([['Needed by', quote.need && nice(quote.need)], ['Order', quote.repeat], ['Raw material', total ? `About ${total < 10 ? total.toFixed(1) : Math.round(total).toLocaleString()} lb` : '']]),
        notes('Still to ask', missing) || '', notes('Watch for', watch) || '',
        el('div', { className: 'np-actions' }, el('button', { type: 'button', className: 'np-btn np-btn-sm', textContent: 'Download as a spreadsheet', onclick: () => save(quote, title) })));
    }
    form(); sheet();
    return panes('The buyer fills this in', left, 'Your shop gets this', right);
  }
  function save(quote, title) {
    // A leading = + - or @ would run as a formula in a spreadsheet.
    const cell = (v) => `"${String(v ?? '').replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
    const rows = [['Company', 'Needed by', 'Order', 'Part', 'Quantity', 'Process', 'Material', 'Length in', 'Width in', 'Height in', 'Tolerance', 'Finish', 'Paperwork'], ...quote.parts.map((x, i) => [quote.company, quote.need, quote.repeat, title(x, i), x.qty, x.process, x.material, x.l, x.w, x.h, x.tol, x.finish, x.papers.join('; ')])];
    const a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })), download: 'sample-quote-request.csv' });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
  }

  // ---------- Sample 3: customer portal ----------
  const STAGES = ['Received', 'Scheduled', 'On the way', 'Done'];
  function portalTool() {
    const jobs = [
      { id: 1042, what: 'Walk-in cooler won’t hold temperature', where: 'Kitchen', stage: 1, when: dayFrom(1), slot: '8 to 10 am', talk: [['Office', 'A technician is booked for tomorrow morning.']] },
      { id: 1039, what: 'Ice machine service', where: 'Bar', stage: 3, when: dayFrom(-6), slot: '1 to 3 pm', talk: [['Office', 'Filter changed and coils cleaned.']] },
    ];
    const units = [{ name: 'Walk-in cooler', last: -170, every: 180 }, { name: 'Ice machine', last: -6, every: 180 }, { name: 'Rooftop unit', last: -200, every: 180 }];
    const customer = el('div'), office = el('div');
    const slots = ['8 to 10 am', '10 am to noon', '1 to 3 pm', '3 to 5 pm'];
    const stages = (j) => el('ol', { className: 'nb-stages', 'aria-label': `Progress: ${STAGES[j.stage]}` }, STAGES.map((s, i) => el('li', { className: i <= j.stage ? 'on' : '', textContent: s, 'aria-current': i === j.stage ? 'step' : undefined })));
    const talk = (j, me) => [j.talk.length ? el('ul', { className: 'nb-talk' }, j.talk.map(([who, words]) => el('li', { className: who === me ? 'me' : '' }, el('b', { textContent: who + ':' }), ' ' + words))) : null,
      el('form', { className: 'nb-say', onsubmit: (e) => { e.preventDefault(); const box = e.target.elements[0], words = box.value.trim(); if (!words) return; j.talk.push([me, words]); draw(); (me === 'Office' ? office : customer).querySelector(`[data-job="${j.id}"] .nb-say input`)?.focus(); } }, el('input', { 'aria-label': `Message about ${j.what}`, placeholder: 'Write a message', maxLength: 300 }), el('button', { className: 'np-btn np-btn-sm', textContent: 'Send' }))];
    const card = (j, ...kids) => { const n = el('article', { className: 'nb-job' }, el('div', { className: 'nb-sheet-head' }, el('b', { textContent: j.what }), el('span', { className: 'np-meta', textContent: `#${j.id}` })), ...kids); n.dataset.job = j.id; return n; };
    const news = { what: '', where: '' };
    function draw() {
      customer.replaceChildren(
        el('form', { className: 'nb-new', onsubmit: (e) => { e.preventDefault(); if (!news.what.trim()) return; jobs.unshift({ id: Math.max(...jobs.map((j) => j.id)) + 1, what: news.what.trim(), where: news.where.trim(), stage: 0, when: '', slot: slots[0], talk: [] }); news.what = news.where = ''; draw(); } },
          el('div', { className: 'nb-pair' }, input('What needs attention?', news.what, (v) => { news.what = v; }, { maxLength: 80, required: true }), input('Where is it?', news.where, (v) => { news.where = v; }, { maxLength: 60 })), el('button', { className: 'np-btn np-btn-primary np-btn-sm', textContent: 'Send request' })),
        ...jobs.map((j) => card(j, p([j.where, j.when && `${nice(j.when)}, ${j.slot}`].filter(Boolean).join(' · ') || 'Waiting for a time', 'np-meta'), stages(j), ...talk(j, 'Customer'))));
      const due = units.map((u) => ({ ...u, left: u.last + u.every })).sort((a, b) => a.left - b.left);
      office.replaceChildren(facts([['Open requests', String(jobs.filter((j) => j.stage < 3).length)], ['Need a time', String(jobs.filter((j) => !j.when).length)]]),
        ...jobs.map((j) => card(j, el('div', { className: 'nb-three' },
          select('Status', STAGES.map((s, i) => [String(i), s]), String(j.stage), (v) => { j.stage = Number(v); draw(); }),
          input('Day', j.when, (v) => { j.when = v; if (v && !j.stage) j.stage = 1; }, { type: 'date', onchange: draw }),
          select('Time', slots, j.slot, (v) => { j.slot = v; draw(); })), ...talk(j, 'Office'))),
        el('div', { className: 'nb-notes' }, el('h4', { textContent: 'Service reminders' }), el('ul', {}, due.map((u) => el('li', { className: u.left < 0 ? 'late' : '', textContent: `${u.name}: ${u.left < 0 ? `overdue by ${count(-u.left, 'day')}` : `due in ${count(u.left, 'day')}`}` })))));
    }
    draw();
    return panes('Your customer sees this', customer, 'Your office sees this', office);
  }

  // ---------- The page ----------
  const TOOLS = [['Contractor estimate', estimateTool, 'For excavation, septic, hauling and other site work.', 'Estimate or quote form'], ['Manufacturing quote', quoteTool, 'For machine shops and fabricators. Drawings can wait until you ask for them.', 'Estimate or quote form'], ['Customer portal', portalTool, 'For service companies. Change something on one side and the other side follows.', 'Customer portal']];
  function tools() {
    const mount = $('nb-tools');
    if (!biz.tools) { mount.closest('section').remove(); $('nb-tools-link').remove(); return; }
    const built = [];
    const panels = TOOLS.map(([name], i) => el('div', { id: 'nb-tool-' + i, role: 'tabpanel', 'aria-labelledby': 'nb-tab-' + i, hidden: true }));
    const tabs = TOOLS.map(([name], i) => el('button', { type: 'button', id: 'nb-tab-' + i, role: 'tab', 'aria-controls': 'nb-tool-' + i, textContent: name, onclick: () => show(i) }));
    function show(i) {
      tabs.forEach((t, n) => { t.setAttribute('aria-selected', String(n === i)); t.tabIndex = n === i ? 0 : -1; panels[n].hidden = n !== i; });
      if (built[i]) return;
      built[i] = true;
      const [, make, about, need] = TOOLS[i];
      panels[i].append(p(about, 'np-meta nb-about'), make(), el('p', { className: 'nb-after' }, el('a', { className: 'np-more', href: '#request', textContent: 'Ask about one for your business', onclick: () => choose(need) })));
    }
    const bar = el('div', { className: 'nb-tabs', role: 'tablist', 'aria-label': 'Sample tools', onkeydown: (e) => {
      const now = tabs.indexOf(document.activeElement), to = { ArrowRight: now + 1, ArrowLeft: now - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined || now < 0) return;
      e.preventDefault(); const i = (to + tabs.length) % tabs.length; show(i); tabs[i].focus();
    } }, tabs);
    mount.append(bar, ...panels, p('These are samples with made-up details. Nothing you type in them is sent or saved.', 'np-meta nb-small'));
    show(0);
  }

  const NEEDS = ['Fix my website', 'New website', 'Estimate or quote form', 'Customer portal', 'Automation', 'Video or photos', 'Not sure yet'];
  let choose = () => {};
  function requestForm() {
    const mount = $('nb-form');
    if (!biz.form) { mount.append(el('a', { className: 'np-btn np-btn-primary', href: cfg.brand?.contactUrl, textContent: 'Write an email' })); return; }
    let needs = [], plan = '';
    const needBox = el('div'), planBox = el('p', { className: 'np-meta', hidden: true });
    const drawNeeds = () => needBox.replaceChildren(pick('What do you need?', NEEDS, needs, (v) => { needs = v; }, true));
    drawNeeds();
    choose = (need, name) => {
      if (need && !needs.includes(need)) { needs.push(need); drawNeeds(); }
      if (name) { plan = name; planBox.hidden = false; planBox.replaceChildren(`Asking about: ${name}. `, el('button', { type: 'button', className: 'nb-link', textContent: 'Clear', onclick: () => { plan = ''; planBox.hidden = true; } })); }
    };
    const error = el('p', { className: 'nb-error', role: 'alert' }), send = el('button', { className: 'np-btn np-btn-primary', textContent: 'Send request' });
    const states = [['', 'Choose'], ['CT', 'Connecticut'], ['NH', 'New Hampshire'], ['MA', 'Massachusetts'], ['RI', 'Rhode Island'], ['VT', 'Vermont'], ['ME', 'Maine'], ['Other', 'Somewhere else']];
    const form = el('form', { className: 'nb-form' }, planBox, needBox,
      el('div', { className: 'nb-pair' },
        input('Your name', '', null, { name: 'person', required: true, autocomplete: 'name', maxLength: 120 }), input('Business', '', null, { name: 'business', required: true, autocomplete: 'organization', maxLength: 160 }),
        input('Email', '', null, { name: 'email', type: 'email', required: true, autocomplete: 'email', maxLength: 200 }), input('Phone, if you’d like a call', '', null, { name: 'phone', type: 'tel', autocomplete: 'tel', maxLength: 40 }),
        input('Website, if you have one', '', null, { name: 'website', inputMode: 'url', autocomplete: 'url', autocapitalize: 'off', maxLength: 300 }), select('State', states, '', null, { name: 'state', autocomplete: 'address-level1' }),
        select('Budget', ['Not sure yet', 'Under $750', '$750 to $2,000', '$2,000 to $5,000', 'Over $5,000'], 'Not sure yet', null, { name: 'budget' }), select('When?', ['No rush', 'Within three months', 'This month', 'Something is broken now'], 'No rush', null, { name: 'timing' })),
      input('What’s going on?', '', null, { name: 'message', rows: 5, required: true, maxLength: 4000 }),
      // People never see this box. Programs that fill in every form do.
      el('div', { className: 'nb-trap', 'aria-hidden': 'true' }, input('Leave this empty', '', null, { name: 'fax_number', tabIndex: -1, autocomplete: 'off' })),
      error, el('div', { className: 'np-actions' }, send), p('Your details come to Nightpeak Studio only and are used to answer you.', 'np-meta nb-small'));
    form.onsubmit = async (e) => {
      e.preventDefault(); error.textContent = '';
      if (/^\/preview\//.test(location.pathname)) { error.textContent = 'This is a preview, so nothing was sent.'; return; }
      send.disabled = true; send.textContent = 'Sending';
      try {
        const res = await fetch(cfg.enquiryUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), needs, plan }) }).catch(() => null);
        const out = await res?.json().catch(() => null);
        if (!res?.ok) throw new Error(out?.error || 'That didn’t go through. Your words are still here, so please try again.');
        const done = el('div', { className: 'nb-done', tabIndex: -1 }, el('h3', { textContent: 'Your request is in.' }), p(`I’ll read it and reply to ${form.elements.email.value}.`));
        form.replaceWith(done); done.focus();
      } catch (err) {
        error.replaceChildren(err.message + ' You can also write to ', el('a', { href: cfg.brand?.contactUrl, textContent: String(cfg.brand?.contactUrl || '').replace('mailto:', '') }), '.');
        send.disabled = false; send.textContent = 'Send request';
      }
    };
    mount.append(form);
  }

  function words(id, text) { if (text) $(id).textContent = text; }
  words('nb-tools-title', biz.toolsTitle); words('nb-tools-intro', biz.toolsIntro);
  words('nb-packages-title', biz.packagesTitle); words('nb-packages-intro', biz.packagesIntro);
  words('nb-request-title', biz.formTitle); words('nb-request-intro', biz.formIntro);
  document.querySelectorAll('[data-email]').forEach((a) => { a.textContent = a.href.replace('mailto:', ''); });

  // Fills a part of the page, or takes the whole part away when there is nothing in it.
  function fill(id, items, draw) { const mount = $(id); if (items?.length) mount.append(...items.map(draw)); else mount.closest('section').remove(); }
  fill('nb-services', biz.services, (s) => el('article', {}, el('h3', { textContent: s.title }), p(s.text), s.items?.length ? el('ul', { className: 'np-points' }, s.items.map((t) => el('li', { textContent: t }))) : null));
  fill('nb-packages', biz.packages, (x) => el('article', { className: 'nb-package' }, el('h3', { textContent: x.name }), p(x.text), el('div', {}, biz.prices && x.price ? el('b', { textContent: x.price }) : null, el('a', { className: 'np-more', href: '#request', textContent: 'Ask about it', 'aria-label': `Ask about ${x.name}`, onclick: () => choose('', x.name) }))));
  fill('nb-steps', biz.steps, (s) => el('li', {}, el('h3', { textContent: s.title }), p(s.text)));
  fill('nb-questions', biz.questions, (x) => el('details', {}, el('summary', { textContent: x.q }), p(x.a)));
  requestForm();
  tools();
  // The page is filled in after it opens, so a link to one part of it has to be followed again.
  if (/^#(request|tools|packages)$/.test(location.hash)) document.querySelector(location.hash)?.scrollIntoView();
})();
