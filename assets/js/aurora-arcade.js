(function () {
  'use strict';

  var cfg = window.NIGHTPEAK_CONFIG || {};
  var page = document.body.getAttribute('data-page') || 'home';

  // The Live Designer only exists when the site is opened on the owner's own computer.
  var isLocalPreview = window.location.protocol === 'file:'
    || ['localhost', '127.0.0.1', '[::1]'].indexOf(window.location.hostname) !== -1;

  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  function youtubeEmbed(url) {
    if (!url) return null;
    var m = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/);
    return m ? 'https://www.youtube.com/embed/' + m[1] : null;
  }

  function renderHeaderFooter() {
    var brand = cfg.brand || {};
    var banner = cfg.banner || {};
    var links = [
      { id: 'home', label: 'Home', href: 'index.html' },
      { id: 'video', label: 'Video', href: 'video.html' },
      { id: 'websites', label: 'Websites', href: 'websites.html' },
      { id: 'blog', label: 'Blog', href: '/blog' },
      { id: 'resume', label: 'Resume', href: 'resume.html' }
    ];

    var bannerHtml = '';
    if (banner.enabled && banner.text) {
      bannerHtml = '<div class="np-banner" role="region" aria-label="Company Announcement"><div class="np-wrap np-banner-inner">'
        + '<span class="np-banner-dot" aria-hidden="true"></span>'
        + '<span>' + esc(banner.text) + '</span>'
        + (banner.ctaLabel && banner.ctaUrl ? '<a class="np-banner-link" href="' + esc(banner.ctaUrl) + '">' + esc(banner.ctaLabel) + '</a>' : '')
        + '</div></div>';
    }

    var navHtml = links.map(function (l) {
      var active = l.id === page ? ' is-active' : '';
      return '<li><a class="np-nav-link' + active + '" href="' + l.href + '">' + l.label + '</a></li>';
    }).join('');

    var headerMount = document.getElementById('np-header-mount');
    if (headerMount) {
      headerMount.innerHTML = bannerHtml + '<header class="np-header"><div class="np-wrap np-header-inner">'
        + '<a class="np-brand" href="index.html"><img class="np-logo-img" src="' + esc(brand.logoUrl) + '" alt="' + esc(brand.name) + ' logo" width="36" height="36" /><span class="np-wordmark">' + esc(brand.name) + '</span></a>'
        + '<nav class="np-nav" aria-label="Primary Navigation"><button type="button" class="np-burger" aria-expanded="false" aria-controls="np-menu-list"><span class="np-sr-only">Menu</span><span></span><span></span><span></span></button>'
        + '<ul id="np-menu-list" class="np-nav-list">' + navHtml + '<li><a class="np-btn np-btn-primary np-btn-sm" href="' + esc(brand.contactUrl || '#connect') + '">Say Hello</a></li></ul></nav>'
        + '</div></header>';
    }

    var footerMount = document.getElementById('np-footer-mount');
    if (footerMount) {
      footerMount.innerHTML = '<footer class="np-footer" id="connect"><div class="np-wrap np-footer-inner">'
        + '<div><a class="np-brand" href="index.html"><img class="np-logo-img" src="' + esc(brand.logoUrl) + '" alt="' + esc(brand.name) + ' logo" width="32" height="32" /><span class="np-wordmark">' + esc(brand.name) + '</span></a>'
        + '<p class="np-meta" style="margin:.5rem 0 0;">' + esc(brand.tagline) + '</p></div>'
        + '<div class="np-footer-links"><a href="index.html">Home</a><a href="video.html">Video</a><a href="websites.html">Websites</a><a href="/blog">Blog</a><a href="resume.html">Resume</a>' + (isLocalPreview ? '<a href="?design=1" style="color:var(--np-accent);">Live Designer</a>' : '') + '</div>'
        + '</div></footer>';
    }

    var burger = document.querySelector('.np-burger');
    if (burger) {
      burger.addEventListener('click', function () {
        var list = document.getElementById('np-menu-list');
        if (!list) return;
        var open = list.classList.toggle('is-open');
        burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }
  }

  // Visitors who ask for less motion or less data can still start the video with the BG button.
  function prefersStill() {
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var saveData = navigator.connection && navigator.connection.saveData;
    return !!(reduced || saveData);
  }

  function renderBgVideo() {
    var bg = cfg.bgVideo || {};
    var siteMount = document.getElementById('np-bg-mount');
    var heroMount = document.getElementById('np-hero-bg-mount');
    if (siteMount) siteMount.innerHTML = '';
    if (heroMount) heroMount.innerHTML = '';
    if (!bg.url) return;

    var op = Math.max(0.35, Math.min(0.92, Number(bg.overlayOpacity || 0.72)));
    var layers = (bg.poster ? '<img class="np-bg-still" src="' + esc(bg.poster) + '" alt="" />' : '')
      + '<div class="np-bg-video-scrim" style="background:rgba(13,17,23,' + op + ');"></div>';
    var wrap;
    var toggle = null;

    if (bg.scope === 'hero' && heroMount) {
      heroMount.innerHTML = '<div class="np-hero-bg-video-wrap" aria-hidden="true">' + layers + '</div>';
      wrap = heroMount.firstChild;
    } else if (siteMount) {
      siteMount.innerHTML = '<div class="np-site-bg-video-wrap" aria-hidden="true">' + layers + '</div>'
        + '<button type="button" class="np-bg-toggle" id="np-bg-toggle" aria-pressed="true">▶ BG</button>';
      wrap = siteMount.firstChild;
      toggle = document.getElementById('np-bg-toggle');
    }
    if (!wrap) return;

    var video = null;

    function setToggle(playing) {
      if (!toggle) return;
      toggle.textContent = playing ? '❚❚ BG' : '▶ BG';
      toggle.setAttribute('aria-pressed', playing ? 'false' : 'true');
    }

    // The video is only requested here. It fades in over the still once it is playing.
    function startVideo() {
      if (!wrap.isConnected) return;
      if (!video) {
        video = document.createElement('video');
        video.className = 'np-bg-video';
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.setAttribute('muted', '');
        video.setAttribute('playsinline', '');
        video.addEventListener('playing', function () { video.classList.add('is-playing'); });
        video.src = bg.url;
        wrap.insertBefore(video, wrap.querySelector('.np-bg-video-scrim'));
      }
      setToggle(true);
      video.play().catch(function () { if (video.paused) setToggle(false); });
    }

    if (toggle) {
      toggle.addEventListener('click', function () {
        if (video && !video.paused) {
          video.pause();
          setToggle(false);
        } else {
          startVideo();
        }
      });
    }

    if (prefersStill()) return;
    if (document.readyState === 'complete') startVideo();
    else window.addEventListener('load', function () { if (!video) startVideo(); }, { once: true });
  }

  function renderHomeReel() {
    var section = document.getElementById('np-home-reel');
    if (!section) return;

    var reel = cfg.homeVideo !== undefined ? cfg.homeVideo : (cfg.videos || []).find(function (v) {
      return v.type === 'vertical' && v.homepageTitle && v.src;
    });
    if (!reel) return;
    var reelTitle = reel.homepageTitle || reel.title;

    var player = document.getElementById('np-home-reel-player');
    var status = document.getElementById('np-home-reel-error');
    var link = document.getElementById('np-home-video-link');
    document.getElementById('np-home-reel-title').textContent = reelTitle;
    document.getElementById('np-home-reel-source').href = reel.src;
    link.href = '#np-home-reel';
    link.textContent = 'Watch ' + reelTitle + ' →';
    link.addEventListener('click', function () { player.play().catch(function () {}); });
    player.addEventListener('error', function () { status.hidden = false; });
    if (reel.poster) player.poster = reel.poster;
    player.src = reel.src;
    section.classList.toggle('is-wide', reel.type !== 'vertical');
    section.hidden = false;
  }

  function renderLandscapeCard(v) {
    var yt = youtubeEmbed(v.src);
    var media = yt
      ? '<iframe src="' + esc(yt) + '" title="' + esc(v.title) + '" allowfullscreen loading="lazy"></iframe>'
      : v.src
        ? '<video controls playsinline preload="' + (v.poster ? 'none' : 'metadata') + '"' + (v.poster ? ' poster="' + esc(v.poster) + '"' : '') + '><source src="' + esc(v.src) + '" type="video/mp4" /></video>'
        : '<div class="np-video-placeholder"><span class="np-play-circle" aria-hidden="true">▶</span></div>';

    return '<article class="np-bento" data-video-cat="landscape">'
      + '<div class="np-video-top"><span class="np-pill-mint">' + esc(v.tag || '16:9 LANDSCAPE') + '</span><span class="np-meta">' + esc(v.duration) + '</span></div>'
      + '<div class="np-frame-16-9">' + media + '</div>'
      + '<div class="np-video-meta"><h3>' + esc(v.title) + '</h3><p>' + esc(v.subtitle) + '</p></div></article>';
  }

  function renderVerticalCard(v) {
    var media = v.src
      ? '<video muted loop playsinline preload="metadata"' + (v.poster ? ' poster="' + esc(v.poster) + '"' : '') + '><source src="' + esc(v.src) + '" type="video/mp4" /></video>'
      : '';
    return '<article class="np-reel-phone" data-video-cat="vertical">' + media
      + '<div class="np-reel-overlay-top"><span class="np-pill-mint">' + esc(v.tag || '9:16 REEL') + '</span><span class="np-meta">' + esc(v.duration) + '</span></div>'
      + '<div class="np-reel-center"><button type="button" class="np-reel-play" aria-label="Play ' + esc(v.title) + '">▶</button></div>'
      + '<div class="np-reel-overlay-bottom"><h4>' + esc(v.title) + '</h4></div></article>';
  }

  // Vertical and landscape videos sit in rows of their own, so neither is stretched.
  function renderCards(list) {
    var tall = list.filter(function (v) { return v.type === 'vertical'; });
    var wide = list.filter(function (v) { return v.type !== 'vertical'; });
    return (tall.length ? '<div class="np-reel-row">' + tall.map(renderVerticalCard).join('') + '</div>' : '')
      + (wide.length ? '<div class="np-grid-2">' + wide.map(renderLandscapeCard).join('') + '</div>' : '');
  }

  function renderVideosPage() {
    var bentoMount = document.getElementById('np-video-bento-mount');
    var gridMount = document.getElementById('np-video-grid-mount');
    if (!bentoMount || !gridMount) return;

    var list = cfg.videos || [];
    var featLand = list.find(function (v) { return v.type === 'landscape' && v.featured; }) || list.find(function (v) { return v.type === 'landscape'; });
    var featReels = list.filter(function (v) { return v.type === 'vertical'; }).slice(0, 2);
    var rest = list.filter(function (v) { return v !== featLand && featReels.indexOf(v) === -1; });

    bentoMount.innerHTML = '<div class="np-video-bento">'
      + (featLand ? renderLandscapeCard(featLand) : '')
      + '<div class="np-reels-pair">' + featReels.map(renderVerticalCard).join('') + '</div></div>';

    gridMount.innerHTML = renderCards(rest) + (cfg.videoSections || []).map(function (s) {
      return '<section class="np-video-section"><h2>' + esc(s.name) + '</h2>' + renderCards(s.videos) + '</section>';
    }).join('');

    var filters = document.getElementById('np-video-filters');
    if (filters) {
      var btns = filters.querySelectorAll('[data-filter]');
      var cards = document.querySelectorAll('[data-video-cat]');
      btns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var val = btn.getAttribute('data-filter');
          btns.forEach(function (b) { b.classList.toggle('is-active', b === btn); b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
          cards.forEach(function (c) { c.style.display = (val === 'all' || c.getAttribute('data-video-cat') === val) ? '' : 'none'; });
          document.querySelectorAll('.np-video-section').forEach(function (s) {
            s.hidden = !Array.from(s.querySelectorAll('[data-video-cat]')).some(function (c) { return c.style.display !== 'none'; });
          });
        });
      });
    }

    document.querySelectorAll('.np-reel-phone video').forEach(function (vid) {
      var card = vid.closest('.np-reel-phone');
      var btn = card ? card.querySelector('.np-reel-play') : null;
      if (!btn) return;

      var playLabel = btn.getAttribute('aria-label');
      var pauseLabel = playLabel.replace(/^Play /, 'Pause ');

      function updateButton() {
        var playing = !vid.paused && !vid.muted;
        btn.textContent = playing ? '❚❚' : '▶';
        btn.setAttribute('aria-label', playing ? pauseLabel : playLabel);
      }

      // Hover previews stay muted. A click or tap starts playback with sound.
      card.addEventListener('pointerenter', function (event) {
        if (event.pointerType !== 'mouse' || !vid.paused) return;
        vid.muted = true;
        vid.play().catch(function () {});
      });
      card.addEventListener('pointerleave', function () {
        if (vid.muted) vid.pause();
      });
      vid.addEventListener('pause', updateButton);
      btn.addEventListener('click', function () {
        if (!vid.paused && !vid.muted) {
          vid.pause();
          return;
        }
        vid.muted = false;
        vid.play().then(updateButton, updateButton);
      });
    });
  }

  function renderWebsitesPage() {
    var mount = document.getElementById('np-websites-mount');
    if (!mount) return;
    // A video from the studio plays in the card of the project it is named after, or gets a card of its own.
    var clips = (cfg.websiteVideos || []).slice();
    var sites = (cfg.websites || []).map(function (s) {
      var i = clips.findIndex(function (v) { return v.title.toLowerCase() === s.title.toLowerCase(); });
      return i === -1 ? s : Object.assign({}, s, { video: clips.splice(i, 1)[0] });
    }).concat(clips.map(function (v) {
      return { title: v.title, tag: v.tag || 'PROJECT', description: v.subtitle, liveUrl: v.link, video: v };
    }));
    mount.innerHTML = sites.map(function (s) {
      var thumb = s.video
        ? '<video controls playsinline preload="' + (s.video.poster ? 'none' : 'metadata') + '"' + (s.video.poster ? ' poster="' + esc(s.video.poster) + '"' : '') + ' src="' + esc(s.video.src) + '" aria-label="' + esc(s.title) + ' video"></video>'
        : s.image
        ? '<img src="' + esc(s.image) + '" alt="' + esc(s.title) + ' preview" loading="lazy" />'
        : '<div class="np-site-mock"><div class="np-mock-dots"><span></span><span></span><span></span></div><span class="np-mock-title">' + esc(s.title) + '</span></div>';
      return '<article class="np-bento np-site-card"><div class="np-site-thumb">' + thumb + '</div>'
        + '<div class="np-site-content"><span class="np-pill-mint">' + esc(s.tag) + '</span><h3>' + esc(s.title) + '</h3><p>' + esc(s.description) + '</p>'
        + '<div class="np-site-actions">'
        + (s.liveUrl ? '<a class="np-btn np-btn-primary np-btn-sm" href="' + esc(s.liveUrl) + '" target="_blank" rel="noopener noreferrer">Live Site ↗</a>' : '')
        + (s.repoUrl ? '<a class="np-btn np-btn-ghost np-btn-sm" href="' + esc(s.repoUrl) + '" target="_blank" rel="noopener noreferrer">View Repo ↗</a>' : '')
        + '</div></div></article>';
    }).join('');
  }

  // Built-in Live Visual Designer (?design=1 or Shift+D), local preview only
  function initLiveDesigner() {
    if (!isLocalPreview) return;
    var mount = document.getElementById('np-designer-mount');
    if (!mount) return;
    var savedBg = { url: cfg.bgVideo.url, poster: cfg.bgVideo.poster };
    function openDrawer() {
      mount.innerHTML = '<aside class="np-designer" aria-label="Live Site Designer">'
        + '<h3>Aurora Arcade Live Designer</h3>'
        + '<p class="np-meta" style="margin:0 0 .75rem;">Tweak live, then copy config.js</p>'
        + '<label>Company Banner Text</label><input id="d-banner" type="text" value="' + esc(cfg.banner.text) + '" />'
        + '<label>Custom Logo URL</label><input id="d-logo" type="url" value="' + esc(cfg.brand.logoUrl) + '" />'
        + '<label>Background Video URL (MP4)</label><input id="d-bg" type="url" placeholder="https://media.nightpeakstudio.com/web-bg.mp4" value="' + esc(cfg.bgVideo.url) + '" />'
        + '<label>Background Video Scope</label><select id="d-scope"><option value="site"' + (cfg.bgVideo.scope === 'site' ? ' selected' : '') + '>Full Site</option><option value="hero"' + (cfg.bgVideo.scope === 'hero' ? ' selected' : '') + '>Home Hero Card Only</option></select>'
        + '<label>Overlay Darkness (' + cfg.bgVideo.overlayOpacity + ')</label><input id="d-op" type="range" min="0.4" max="0.9" step="0.05" value="' + esc(cfg.bgVideo.overlayOpacity) + '" style="width:100%;" />'
        + '<div class="np-designer-actions"><button type="button" class="np-btn np-btn-primary np-btn-sm" id="d-copy">Copy config.js</button><button type="button" class="np-btn np-btn-ghost np-btn-sm" id="d-close">Close</button></div>'
        + '</aside>';

      function apply() {
        cfg.banner.text = document.getElementById('d-banner').value;
        cfg.brand.logoUrl = document.getElementById('d-logo').value || 'assets/images/logo-nightpeak-studio-108.webp';
        cfg.bgVideo.url = document.getElementById('d-bg').value;
        // The still belongs to the saved video, so drop it when the video changes.
        cfg.bgVideo.poster = cfg.bgVideo.url === savedBg.url ? savedBg.poster : '';
        cfg.bgVideo.scope = document.getElementById('d-scope').value;
        cfg.bgVideo.overlayOpacity = parseFloat(document.getElementById('d-op').value);
        renderHeaderFooter();
        renderBgVideo();
      }
      ['d-banner', 'd-logo', 'd-bg', 'd-scope', 'd-op'].forEach(function (id) {
        document.getElementById(id).addEventListener('input', apply);
      });
      document.getElementById('d-copy').addEventListener('click', function () {
        var out = 'window.NIGHTPEAK_CONFIG = ' + JSON.stringify(cfg, null, 2) + ';\n';
        if (navigator.clipboard) {
          navigator.clipboard.writeText(out).then(function () {
            document.getElementById('d-copy').textContent = 'Copied!';
            setTimeout(function () { document.getElementById('d-copy').textContent = 'Copy config.js'; }, 1500);
          });
        }
      });
      document.getElementById('d-close').addEventListener('click', function () { mount.innerHTML = ''; });
    }

    if (new URLSearchParams(window.location.search).get('design') === '1') {
      openDrawer();
    }
    window.addEventListener('keydown', function (e) {
      if (e.shiftKey && e.key === 'D' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
        if (mount.innerHTML) mount.innerHTML = ''; else openDrawer();
      }
    });
  }

  function renderResumePage() {
    var mount = document.getElementById('np-resume-mount');
    if (!mount) return;
    var resume = cfg.resume;
    if (!resume) {
      mount.innerHTML = '<div class="np-wrap np-section"><h1>Resume</h1><p class="np-meta">The resume is being updated. Please check back soon.</p></div>';
      return;
    }

    function section(title, items, renderItem) {
      if (!items || !items.length) return '';
      return '<section class="np-resume-panel"><h2>' + title + '</h2>' + items.map(renderItem).join('') + '</section>';
    }

    var experience = section('Experience', resume.experience, function (job) {
      return '<article class="np-resume-job"><div class="np-resume-job-head"><h3>' + esc(job.role) + '</h3><span class="np-meta">' + esc(job.dates) + '</span></div>'
        + '<p class="np-resume-company">' + esc(job.company) + '</p>'
        + (job.text ? '<p>' + esc(job.text) + '</p>' : '') + '</article>';
    });
    function detail(item) {
      return '<div class="np-resume-item"><h3>' + esc(item.title) + '</h3><p>' + esc(item.detail) + '</p>'
        + (item.dates ? '<span class="np-meta">' + esc(item.dates) + '</span>' : '') + '</div>';
    }
    var skills = resume.skills && resume.skills.length
      ? '<section class="np-resume-panel"><h2>Skills &amp; Additional Experience</h2><ul class="np-resume-tags">' + resume.skills.map(function (s) {
        return '<li>' + esc(s) + '</li>';
      }).join('') + '</ul></section>' : '';

    mount.innerHTML = '<section class="np-page-head"><div class="np-wrap"><span class="np-pill-mint">RESUME</span>'
      + '<h1>' + esc(resume.name) + '</h1><p class="np-resume-headline">' + esc(resume.headline) + '</p><p>' + esc(resume.summary) + '</p>'
      + '<div class="np-hero-btns np-resume-actions">'
      + (resume.email ? '<a class="np-btn np-btn-primary" href="mailto:' + esc(resume.email) + '">Email Me</a>' : '')
      + '<button type="button" class="np-btn np-btn-ghost" id="np-resume-print">Print or Save as PDF</button></div>'
      + (resume.email ? '<p class="np-resume-print-contact">' + esc(resume.email) + ' | nightpeakstudio.com</p>' : '')
      + '</div></section>'
      + (cfg.resumeVideo ? '<section class="np-wrap np-resume-reel" aria-label="Demo reel">' + renderLandscapeCard(Object.assign({ tag: 'DEMO REEL' }, cfg.resumeVideo)) + '</section>' : '')
      + '<div class="np-wrap np-resume-grid"><div>' + experience + '</div><div class="np-resume-side">'
      + section('Awards (Nominated)', resume.awards, detail) + section('Education', resume.education, detail) + skills
      + '</div></div>';
    document.getElementById('np-resume-print').addEventListener('click', function () { window.print(); });
  }

  // Uses the videos uploaded to the video host. If it is empty or unreachable, config.js is used as is.
  function loadVideoLibrary() {
    if (!cfg.videoLibraryUrl || !window.fetch) return Promise.resolve();
    var abort = new AbortController();
    var timer = setTimeout(function () { abort.abort(); }, 4000);
    return fetch(cfg.videoLibraryUrl, { signal: abort.signal })
      .then(function (r) { if (!r.ok) throw new Error('Video library ' + r.status); return r.json(); })
      .then(function (library) {
        if (library.background && library.background.url) {
          cfg.bgVideo = Object.assign({}, cfg.bgVideo, library.background);
        }
        var origin = new URL(cfg.videoLibraryUrl).origin;
        var titles = {};
        (cfg.videos || []).forEach(function (v) { if (v.homepageTitle) titles[v.title.toLowerCase()] = v.homepageTitle; });
        if (library.home !== undefined) {
          cfg.homeVideo = library.home;
          if (library.home) library.home.homepageTitle = titles[library.home.title.toLowerCase()];
        }
        cfg.websiteVideos = library.websites || [];
        cfg.resumeVideo = library.resume;
        cfg.videoSections = library.sections || [];
        if ((library.videos && library.videos.length) || cfg.videoSections.length) {
          // Once there are uploads, placeholders are no longer needed. The studio decides which uploads show,
          // so config.js only adds videos hosted somewhere else.
          cfg.videos = (library.videos || []).concat((cfg.videos || []).filter(function (v) {
            return v.src && v.src.indexOf(origin + '/') !== 0;
          }));
        }
      })
      .catch(function () {})
      .then(function () { clearTimeout(timer); });
  }

  // Tells the video studio that a visitor played a video with sound. Only a count is kept, nothing about the visitor.
  function countPlays() {
    if (!cfg.videoLibraryUrl || !navigator.sendBeacon) return;
    var origin = new URL(cfg.videoLibraryUrl).origin;
    var counted = {};
    function check(event) {
      var video = event.target;
      if (video.nodeName !== 'VIDEO' || video.muted || video.paused) return;
      var src = video.currentSrc || video.src;
      if (src.indexOf(origin + '/') !== 0 || counted[src]) return;
      counted[src] = true;
      navigator.sendBeacon(origin + '/play', new URL(src).pathname.slice(1));
    }
    document.addEventListener('playing', check, true);
    document.addEventListener('volumechange', check, true);
  }

  renderHeaderFooter();
  countPlays();
  loadVideoLibrary().then(function () {
    renderBgVideo();
    renderHomeReel();
    renderVideosPage();
    if ((cfg.websiteVideos || []).length) renderWebsitesPage();
    if (cfg.resumeVideo) renderResumePage();
    initLiveDesigner();
  });
  renderWebsitesPage();
  renderResumePage();
})();
