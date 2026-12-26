// Everything about the site that can be edited in the control center.
// The forms, the checks on save and the starting values all come from this one list.
// To make something new editable: add a field here, then use it in site.js (or in toConfig in content.js).
//
// Types: text, long, email, url, color, range, switch, choice, image, lines (one per line), code,
// list (add, remove, reorder) and sections (reorder and hide only).
const text = (key, name, more) => ({ key, name, type: 'text', max: 200, ...more });
const long = (key, name, more) => ({ key, name, type: 'long', max: 3000, ...more });
const url = (key, name, more) => ({ key, name, type: 'url', ...more });
const seo = (page) => ({ name: 'In search results and shares', fields: [text(`seo.${page}.title`, 'Title', { count: 60 }), long(`seo.${page}.description`, 'Description', { count: 160, max: 400 })] });

export const PANELS = [
  { id: 'home', name: 'Home page', page: '', groups: [
    { name: 'First screen', fields: [
      text('home.line1', 'Headline, first line'), text('home.line2', 'Headline, second line'), long('home.intro', 'Intro', { max: 400 }),
      text('home.button1', 'Main button', { max: 40 }), url('home.button1Url', 'Main button goes to'),
      text('home.button2', 'Second button', { max: 40 }), url('home.button2Url', 'Second button goes to'),
      { key: 'home.cards', name: 'Show the video, website and blog cards', type: 'switch' },
    ] },
    { name: 'Sections, in order', fields: [{ key: 'home.sections', name: 'Sections', type: 'sections' }] },
    { name: 'What I do', fields: [{ key: 'work', name: 'What I do', one: 'card', type: 'list', max: 9, label: 'title', fields: [
      text('title', 'Title'), long('text', 'Text'), { key: 'items', name: 'Points, one per line', type: 'lines' }, text('linkLabel', 'Link words'), url('linkUrl', 'Link goes to'),
    ] }] },
    { name: 'About', fields: [long('about', 'About you')] },
    seo('home'),
  ] },
  { id: 'video', name: 'Video page', page: 'video', groups: [
    { name: 'Words', fields: [text('video.title', 'Title'), long('video.intro', 'Intro', { max: 400 }), text('video.kitTitle', 'Skills heading'), long('video.kitIntro', 'Skills intro', { max: 400 })] },
    seo('video'),
  ] },
  { id: 'websites', name: 'Websites page', page: 'websites', groups: [
    { name: 'Words', fields: [text('websitesPage.title', 'Title'), long('websitesPage.intro', 'Intro', { max: 400 })] },
    { name: 'Projects', fields: [{ key: 'websites', name: 'Projects', one: 'project', type: 'list', max: 40, label: 'title', fields: [
      text('title', 'Name'), text('tag', 'Kind'), text('status', 'Status'), { key: 'image', name: 'Picture', type: 'image' }, long('description', 'Description'),
      { key: 'points', name: 'Points, one per line', type: 'lines' }, url('liveUrl', 'Website address'), url('repoUrl', 'Code address'),
    ] }] },
    seo('websites'),
  ] },
  { id: 'business', name: 'Business page', page: 'business', groups: [
    { name: 'Top', fields: [text('business.title', 'Title'), long('business.intro', 'Intro', { max: 600 }), long('business.home', 'Words on the home page', { max: 400 })] },
    { name: 'What I can do', note: 'The first five also show on the home page.', fields: [{ key: 'business.services', name: 'Services', one: 'service', type: 'list', max: 12, label: 'title', fields: [text('title', 'Title'), long('text', 'Text', { max: 600 }), { key: 'items', name: 'Points, one per line', type: 'lines' }] }] },
    { name: 'Sample tools', fields: [{ key: 'business.tools', name: 'Show the three sample tools', type: 'switch' }, text('business.toolsTitle', 'Heading'), long('business.toolsIntro', 'Intro', { max: 400 })] },
    { name: 'Packages', fields: [{ key: 'business.prices', name: 'Show prices to visitors', type: 'switch' }, text('business.packagesTitle', 'Heading'), long('business.packagesIntro', 'Intro', { max: 400 }), { key: 'business.packages', name: 'Packages', one: 'package', type: 'list', max: 12, label: 'name', fields: [text('name', 'Name'), text('price', 'Price', { max: 60 }), long('text', 'Text', { max: 600 })] }] },
    { name: 'How it goes', fields: [{ key: 'business.steps', name: 'Steps', one: 'step', type: 'list', max: 8, label: 'title', fields: [text('title', 'Title'), long('text', 'Text', { max: 600 })] }] },
    { name: 'Questions', fields: [{ key: 'business.questions', name: 'Questions', one: 'question', type: 'list', max: 20, label: 'q', fields: [text('q', 'Question'), long('a', 'Answer')] }] },
    { name: 'Request form', note: 'Requests arrive under Business. With the form off, visitors get an email button.', fields: [{ key: 'business.form', name: 'Show the form', type: 'switch' }, text('business.formTitle', 'Heading'), long('business.formIntro', 'Intro', { max: 400 })] },
    seo('business'),
  ] },
  { id: 'resume', name: 'Resume', page: 'resume', groups: [
    { name: 'Top', note: 'This page is public. Leave out phone numbers, home addresses and references.', fields: [text('resume.name', 'Name'), text('resume.headline', 'Headline'), long('resume.summary', 'Summary'), { key: 'resume.email', name: 'Email', type: 'email' }] },
    { name: 'Experience', fields: [{ key: 'resume.experience', name: 'Experience', one: 'job', type: 'list', max: 40, label: 'company', fields: [text('role', 'Role'), text('company', 'Company'), text('dates', 'Dates'), long('text', 'What you did')] }] },
    { name: 'Awards', fields: [{ key: 'resume.awards', name: 'Awards', one: 'award', type: 'list', max: 40, label: 'title', fields: [text('title', 'Award'), text('detail', 'Detail')] }] },
    { name: 'Education', fields: [{ key: 'resume.education', name: 'Education', one: 'school', type: 'list', max: 20, label: 'title', fields: [text('title', 'Degree or course'), text('detail', 'School'), text('dates', 'Dates')] }] },
    { name: 'Skills', fields: [{ key: 'resume.skills', name: 'Skills, one per line', type: 'lines' }] },
    seo('resume'),
  ] },
  { id: 'brand', name: 'Menu and footer', page: '', groups: [
    { name: 'Studio', fields: [text('brand.name', 'Name'), text('brand.tagline', 'Tagline'), { key: 'brand.email', name: 'Contact email', type: 'email' }, { key: 'brand.logoUrl', name: 'Logo', type: 'image' }] },
    { name: 'Menu', fields: [{ key: 'menu', name: 'Menu', one: 'link', type: 'list', max: 12, label: 'label', fields: [text('label', 'Words', { max: 40 }), url('url', 'Goes to'), { key: 'button', name: 'Show as a button', type: 'switch' }] }] },
    { name: 'Footer', fields: [text('footer.title', 'Heading'), long('footer.text', 'Text', { max: 400 })] },
    { name: 'Announcement strip', fields: [{ key: 'banner.enabled', name: 'Show the strip above the menu', type: 'switch' }, text('banner.text', 'Text'), text('banner.ctaLabel', 'Link words', { max: 40 }), url('banner.ctaUrl', 'Link goes to')] },
  ] },
  { id: 'look', name: 'Look', page: '', groups: [
    { name: 'Colors', note: 'The blog follows these too.', fields: [
      { key: 'theme.bg', name: 'Background', type: 'color' }, { key: 'theme.surface', name: 'Panels', type: 'color' }, { key: 'theme.text', name: 'Text', type: 'color' }, { key: 'theme.muted', name: 'Quiet text', type: 'color' },
      { key: 'theme.border', name: 'Lines', type: 'color' }, { key: 'theme.accent', name: 'Accent', type: 'color' }, { key: 'theme.onAccent', name: 'Text on accent', type: 'color' },
    ] },
    { name: 'Shape', fields: [{ key: 'theme.radius', name: 'Corner roundness', type: 'range', min: 0, max: 32 }] },
    { name: 'Background video', note: 'Choose the video itself, and how dark it is, under Videos.', fields: [{ key: 'background.on', name: 'Play a background video', type: 'switch' }, { key: 'background.scope', name: 'Where', type: 'choice', choices: [['site', 'Every page'], ['hero', 'Home page only']] }] },
  ] },
  { id: 'pages', name: 'Your own pages', page: '', groups: [
    { name: 'Pages', note: 'Each page gets the site’s menu, footer and look. You write what goes in the middle.', fields: [{ key: 'pages', name: 'Pages', one: 'page', type: 'list', max: 60, label: 'title', fields: [
      text('title', 'Title'), text('slug', 'Address, after nightpeakstudio.com/', { max: 60 }), long('description', 'Description for search results', { count: 160, max: 400 }),
      { key: 'html', name: 'Page', type: 'code', lang: 'html' }, { key: 'on', name: 'Show this page to visitors', type: 'switch' }, { key: 'noindex', name: 'Hide it from search engines', type: 'switch' },
    ] }] },
  ] },
  { id: 'code', name: 'Code', page: '', groups: [
    { name: 'CSS', note: 'Loads after the site’s own styles on every page except the blog.', fields: [{ key: 'code.css', name: 'CSS', type: 'code', lang: 'css' }] },
    { name: 'JavaScript', note: 'Runs at the end of every page except the blog.', fields: [{ key: 'code.js', name: 'JavaScript', type: 'code', lang: 'js' }] },
    { name: 'Head', note: 'Raw HTML for the top of every page: verification tags, analytics, fonts.', fields: [{ key: 'code.head', name: 'Head HTML', type: 'code', lang: 'html' }] },
    { name: 'Redirects', note: 'Send an old address to a new one.', fields: [{ key: 'redirects', name: 'Redirects', one: 'redirect', type: 'list', max: 200, label: 'from', fields: [text('from', 'From', { hint: '/old-page' }), url('to', 'To')] }] },
  ] },
];

// Home page sections. The id matches the heading's id in index.html: np-<id>-title.
export const SECTIONS = { 'home-videos': 'Featured video', 'home-work': 'What I do', 'home-sites': 'Websites', 'home-business': 'For businesses', 'home-blog': 'From the blog', about: 'Who’s behind it' };
