// Runs only inside the control center's preview. It talks to the control center with messages and nothing else.
(function () {
  var MAP = [
    ['#np-home-work article', 'home', 'work', true], ['#np-home-work-title,#np-home-videos-title,#np-home-sites-title,#np-home-business-title,#np-home-blog-title,#np-about-title', 'home', 'home.sections'],
    ['.np-hero-home h1', 'home', 'home.line1'], ['.np-hero-home .np-actions', 'home', 'home.button1'], ['.np-hero-home > div', 'home', 'home.intro'], ['.np-now', 'home', 'home.cards'],
    ['#np-about-text', 'home', 'about'], ['#np-credits', 'resume', 'resume.experience'], ['#np-home-sites .np-row', 'websites', 'websites', true],
    ['.np-project', 'websites', 'websites', true], ['[data-page="websites"] .np-page-head', 'websites', 'websitesPage.title'],
    ['[data-page="video"] .np-page-head', 'video', 'video.title'], ['#np-kit-list', 'resume', 'resume.skills'], ['#np-kit', 'video', 'video.kitTitle'],
    ['#np-business-text', 'business', 'business.home'], ['#np-business-list', 'business', 'business.services'],
    ['[data-page="business"] .np-page-head', 'business', 'business.title'], ['#nb-services article', 'business', 'business.services', true], ['#tools', 'business', 'business.tools'], ['.nb-package', 'business', 'business.packages', true], ['#nb-steps li', 'business', 'business.steps', true], ['#nb-questions details', 'business', 'business.questions', true], ['#request', 'business', 'business.form'],
    ['.np-resume-job', 'resume', 'resume.experience', true], ['.np-resume-side .np-tags', 'resume', 'resume.skills'], ['.np-resume-side', 'resume', 'resume.awards'], ['.np-resume .np-page-head', 'resume', 'resume.name'],
    ['.np-banner', 'brand', 'banner.text'], ['#np-menu', 'brand', 'menu'], ['.np-brand', 'brand', 'brand.name'], ['.np-footer', 'brand', 'footer.title'],
    ['[data-page="404"] main', 'pages', 'pages'],
  ];
  var pointing = false, marked = null;
  var style = document.createElement('style');
  style.textContent = '.np-pointed{outline:2px solid #B8FFE9!important;outline-offset:4px;cursor:pointer!important}';
  document.head.append(style);
  function send(data) { parent.postMessage(Object.assign({ from: 'np-preview' }, data), '*'); }
  function find(target) {
    for (var i = 0; i < MAP.length; i++) { var el = target.closest && target.closest(MAP[i][0]); if (el) return { el: el, to: MAP[i] }; }
  }
  function mark(el) { if (marked === el) return; if (marked) marked.classList.remove('np-pointed'); marked = el; if (el) el.classList.add('np-pointed'); }
  addEventListener('pointermove', function (e) { if (pointing) { var hit = find(e.target); mark(hit ? hit.el : null); } }, true);
  addEventListener('click', function (e) {
    if (!pointing) return;
    e.preventDefault(); e.stopPropagation();
    var hit = find(e.target);
    if (!hit) return;
    var at = hit.to[3] ? '.' + Array.prototype.indexOf.call(hit.el.parentNode.querySelectorAll(':scope > ' + hit.el.tagName.toLowerCase()), hit.el) : '';
    send({ pick: hit.to[2] + at, panel: hit.to[1] });
  }, true);
  var waiting = false;
  addEventListener('scroll', function () { if (!waiting) { waiting = true; requestAnimationFrame(function () { waiting = false; send({ scroll: scrollY }); }); } }, { passive: true });
  addEventListener('message', function (e) {
    // In its own tab the preview is its own parent. Listening then would scroll it back to where it just was.
    if (parent === window || e.source !== parent || !e.data) return;
    if (typeof e.data.scroll === 'number') scrollTo({ top: e.data.scroll, behavior: 'instant' });
    if ('point' in e.data) { pointing = e.data.point; if (!pointing) mark(null); }
  });
  function ready() { send({ ready: location.pathname.split('/').slice(4).join('/') }); }
  if (document.readyState === 'complete') ready(); else addEventListener('load', ready);
})();
