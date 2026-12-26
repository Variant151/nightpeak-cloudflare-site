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

  var ICONS = {
    play: '<svg class="np-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg>',
    pause: '<svg class="np-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>'
  };

  // The menu and footer are written in each page, so they show at once. This fills in what config.js sets.
  function renderBrand() {
    var brand = cfg.brand || {};
    var banner = cfg.banner || {};
    function each(selector, change) { document.querySelectorAll(selector).forEach(change); }
    if (brand.name) each('[data-brand]', function (el) { el.textContent = brand.name; });
    if (brand.tagline) each('[data-tagline]', function (el) { el.textContent = brand.tagline; });
    if (brand.contactUrl) each('[data-contact]', function (el) { el.href = brand.contactUrl; });
    if (brand.logoUrl) each('[data-logo]', function (el) { var url = asset(brand.logoUrl); if (el.getAttribute('src') !== url) el.src = url; });

    var mount = document.getElementById('np-banner-mount');
    if (mount) {
      mount.innerHTML = banner.enabled && banner.text
        ? '<div class="np-banner" role="region" aria-label="Announcement"><span>' + esc(banner.text) + '</span>'
          + (banner.ctaLabel && banner.ctaUrl ? '<a href="' + esc(banner.ctaUrl) + '">' + esc(banner.ctaLabel) + '</a>' : '') + '</div>'
        : '';
    }
  }

  // The "not found" page can open at any address, so its files need the full path.
  function asset(url) {
    return page === '404' && /^assets\//.test(url) ? '/' + url : url;
  }

  // On the owner's computer pages are plain files, so links need their .html ending.
  function fixLocalLinks() {
    if (!isLocalPreview) return;
    document.querySelectorAll('a[href]').forEach(function (a) {
      var href = a.getAttribute('href');
      a.setAttribute('href', href.replace(/^(\/?(?:video|websites|business|resume))(#.*)?$/, '$1.html$2'));
      if (href === './') a.setAttribute('href', 'index.html');
    });
  }

  // Visitors who ask for less motion or less data can still start the video with the BG button.
  function prefersStill() {
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var saveData = navigator.connection && navigator.connection.saveData;
    return !!(reduced || saveData);
  }

  function renderBgVideo() {
    var bg = cfg.bgVideo || {};
    var mount = document.getElementById('np-bg-mount');
    if (!mount) return;
    mount.innerHTML = '';
    var oldToggle = document.getElementById('np-bg-toggle');
    if (oldToggle) oldToggle.remove();
    if (!bg.url || bg.off || (bg.scope === 'hero' && page !== 'home')) return;

    var op = Math.max(0.35, Math.min(0.92, Number(bg.overlayOpacity || 0.72)));
    mount.innerHTML = '<div class="np-site-bg-video-wrap" aria-hidden="true">'
      + (bg.poster ? '<img class="np-bg-still" src="' + esc(bg.poster) + '" alt="" fetchpriority="high" />' : '')
      + '<div class="np-bg-video-scrim" style="background:rgb(from var(--np-bg) r g b / ' + op + ')"></div></div>';
    var wrap = mount.firstChild;
    // The button lives in the header: beside the menu on phones, in the corner of the screen on computers.
    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'np-bg-toggle';
    toggle.id = 'np-bg-toggle';
    var header = document.querySelector('.np-header');
    if (header) header.insertBefore(toggle, header.querySelector('.np-menu-btn'));
    else mount.appendChild(toggle);

    var video = null;

    function setToggle(playing) {
      toggle.innerHTML = playing ? ICONS.pause : ICONS.play;
      toggle.setAttribute('aria-label', playing ? 'Pause background video' : 'Play background video');
    }
    setToggle(false);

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

    toggle.addEventListener('click', function () {
      if (video && !video.paused) {
        video.pause();
        setToggle(false);
      } else {
        startVideo();
      }
    });

    if (prefersStill()) return;
    if (document.readyState === 'complete') startVideo();
    else window.addEventListener('load', function () { if (!video) startVideo(); }, { once: true });
  }

  // One widescreen and one vertical video, side by side. Until the studio has a widescreen pick for
  // the home page, the main video from the Video page fills that spot.
  function renderHomeVideos() {
    var section = document.getElementById('np-home-videos');
    if (!section) return;

    var videos = (cfg.videos || []).filter(function (v) { return v.src; });
    var reel = cfg.homeVideo !== undefined ? cfg.homeVideo : videos.find(function (v) {
      return v.type === 'vertical' && v.homepageTitle;
    });
    var landscape = videos.filter(function (v) { return v.type !== 'vertical'; });
    var wide = cfg.homeWideVideo || (reel && reel.type !== 'vertical' ? reel : null)
      || landscape.find(function (v) { return v.featured; }) || landscape[0];
    var tall = reel && reel.type === 'vertical' ? reel : null;
    if (!wide && !tall) return;

    document.getElementById('np-home-pair').innerHTML = (wide ? renderHomeVideo(wide, 'np-pair-wide') : '')
      + (tall ? renderHomeVideo(tall, 'np-pair-tall') : '');
    section.querySelectorAll('video').forEach(function (player) {
      player.addEventListener('error', function () {
        player.closest('article').querySelector('[role="status"]').hidden = false;
      });
    });
    var first = tall || wide;
    fillNow('np-now-video', first.homepageTitle || first.title, first.poster);
    section.hidden = false;
  }

  function renderHomeVideo(v, shape) {
    var title = v.homepageTitle || v.title;
    var facts = [v.subtitle, v.duration].filter(Boolean).map(esc).join(' · ');
    return '<article class="' + shape + '"><div class="np-pair-frame">' + renderPlayer(v, title) + '</div>'
      + '<div><h3>' + esc(title) + '</h3>' + (facts ? '<p class="np-meta">' + facts + '</p>' : '')
      + '<p class="np-meta" role="status" hidden>The video couldn’t load here. <a href="' + esc(v.src) + '" target="_blank" rel="noopener">Open the file instead</a></p></div></article>';
  }

  // The three cards on the first screen start with fixed text and switch to the newest reel and story.
  function fillNow(id, title, image) {
    var card = document.getElementById(id);
    if (!card) return;
    card.querySelector('b').textContent = title;
    if (image) card.querySelector('img').src = image;
  }

  function renderHomeSites() {
    var mount = document.getElementById('np-home-sites');
    if (!mount) return;
    mount.innerHTML = (cfg.websites || []).map(function (s) {
      return '<a class="np-row" href="websites#' + slug(s.title) + '"><h3>' + esc(s.title) + '</h3><p class="np-meta">' + esc(s.tag) + (s.status ? ' · ' + esc(s.status) : '') + '</p></a>';
    }).join('');
  }

  // The control center can put the home page's sections in another order.
  function orderHome() {
    if (page !== 'home') return;
    (cfg.homeOrder || []).forEach(function (id) {
      var section = document.querySelector('[aria-labelledby="np-' + id + '-title"]');
      if (section) section.parentNode.append(section);
    });
  }

  function renderWork() {
    var mount = document.getElementById('np-home-work');
    if (!mount) return;
    mount.innerHTML = (cfg.work || []).map(function (w) {
      return '<article><h3>' + esc(w.title) + '</h3><p>' + esc(w.text) + '</p>'
        + '<ul class="np-points">' + (w.items || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>'
        + (w.linkUrl ? '<a class="np-more" href="' + esc(w.linkUrl) + '">' + esc(w.linkLabel) + '</a>' : '') + '</article>';
    }).join('');
    if (!mount.innerHTML) mount.parentNode.hidden = true;
  }

  function renderHomeBusiness() {
    var mount = document.getElementById('np-business-list');
    var business = cfg.business;
    if (!mount || !business) return;
    document.getElementById('np-business-text').textContent = business.home;
    mount.innerHTML = (business.services || []).slice(0, 5).map(function (s) {
      return '<li><span><b>' + esc(s.title) + '</b>' + esc(s.text) + '</span></li>';
    }).join('');
  }

  function renderFooterSites() {
    var mount = document.getElementById('np-footer-sites');
    if (!mount) return;
    mount.innerHTML = (cfg.websites || []).slice(0, 4).map(function (s) {
      return '<li><a href="' + (page === '404' ? '/' : '') + 'websites#' + slug(s.title) + '">' + esc(s.title) + '</a></li>';
    }).join('') + mount.innerHTML;
  }

  function renderAbout() {
    var resume = cfg.resume || {};
    var text = document.getElementById('np-about-text');
    if (text && cfg.about) text.textContent = cfg.about;
    var credits = document.getElementById('np-credits');
    if (credits) {
      credits.innerHTML = (resume.experience || []).map(function (job) {
        return '<li><span><b>' + esc(job.company) + '</b>' + esc(job.role) + '</span><span class="np-meta">' + esc(job.dates) + '</span></li>';
      }).join('');
    }
    var kit = document.getElementById('np-kit');
    if (kit && resume.skills && resume.skills.length) {
      document.getElementById('np-kit-list').innerHTML = resume.skills.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
      kit.hidden = false;
    }
  }

  // The newest stories come from the blog's own feed. Without one, the short intro in the page stays.
  function renderStories() {
    var mount = document.getElementById('np-home-stories');
    if (!mount || !window.fetch || window.location.protocol === 'file:') return;
    fetch(cfg.feedUrl || '/blog/feed.xml')
      .then(function (r) { if (!r.ok) throw new Error('Feed ' + r.status); return r.text(); })
      .then(function (xml) {
        var items = Array.from(new DOMParser().parseFromString(xml, 'text/xml').querySelectorAll('item')).slice(0, 3);
        if (!items.length) return;
        var newest = items[0].querySelector('title').textContent;
        fillNow('np-now-story', newest, '/blog/peak.svg?s=wide&t=' + encodeURIComponent(newest));
        document.getElementById('np-now-story').href = new URL(items[0].querySelector('link').textContent, window.location.href).pathname;
        mount.innerHTML = items.map(function (item) {
          function get(tag) { var el = item.querySelector(tag); return el ? el.textContent : ''; }
          var date = new Date(get('pubDate'));
          return '<a class="np-story" href="' + esc(new URL(get('link'), window.location.href).pathname) + '">'
            + '<img src="/blog/peak.svg?s=wide&amp;t=' + encodeURIComponent(get('title')) + '" alt="" width="1000" height="640" loading="lazy" />'
            + '<h3>' + esc(get('title')) + '</h3>'
            + (isNaN(date) ? '' : '<p class="np-meta">' + date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + '</p>') + '</a>';
        }).join('');
      })
      .catch(function () {});
  }

  function slug(text) {
    return String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  function renderPlayer(v, title) {
    var yt = youtubeEmbed(v.src);
    return yt
      ? '<iframe src="' + esc(yt) + '" title="' + esc(title) + '" allow="fullscreen; picture-in-picture; encrypted-media" allowfullscreen loading="lazy"></iframe>'
      : '<video controls playsinline preload="' + (v.poster ? 'none' : 'metadata') + '"' + (v.poster ? ' poster="' + esc(v.poster) + '"' : '') + ' src="' + esc(v.src) + '" aria-label="' + esc(title) + '"></video>';
  }

  function renderLandscapeCard(v, i) {
    var facts = [v.tag, v.subtitle, v.duration].filter(Boolean).map(esc).join(' · ');

    return '<article class="np-wide' + (i === 0 && v.featured ? ' is-lead' : '') + '" data-video-cat="landscape">'
      + '<div class="np-frame-16-9">' + renderPlayer(v, v.title) + '</div><div><h3>' + esc(v.title) + '</h3>'
      + (facts ? '<p class="np-meta">' + facts + '</p>' : '') + '</div></article>';
  }

  function renderVerticalCard(v) {
    return '<article class="np-tall" data-video-cat="vertical">'
      + '<video muted loop playsinline preload="' + (v.poster ? 'none' : 'metadata') + '"' + (v.poster ? ' poster="' + esc(v.poster) + '"' : '') + ' src="' + esc(v.src) + '"></video>'
      + '<button type="button" class="np-play" aria-label="Play ' + esc(v.title) + '"><span>' + ICONS.play + '</span></button>'
      + '<div class="np-tall-info"><h3>' + esc(v.title) + '</h3><span class="np-meta">' + esc(v.duration) + '</span></div></article>';
  }

  // Vertical and landscape videos sit in rows of their own, so neither is stretched.
  function renderCards(list) {
    var tall = list.filter(function (v) { return v.type === 'vertical'; });
    var wide = list.filter(function (v) { return v.type !== 'vertical'; }).sort(function (a, b) { return !!b.featured - !!a.featured; });
    if (!wide.length && tall.length === 1) {
      return '<div class="np-solo">' + renderVerticalCard(tall[0]) + '<div><h2>' + esc(tall[0].title) + '</h2><p class="np-lede">'
        + [tall[0].subtitle, tall[0].duration].filter(Boolean).map(esc).join(' · ') + '</p></div></div>';
    }
    return (wide.length ? '<div class="np-wide-row">' + wide.map(renderLandscapeCard).join('') + '</div>' : '')
      + (tall.length ? '<div class="np-tall-row">' + tall.map(renderVerticalCard).join('') + '</div>' : '');
  }

  function renderVideosPage() {
    var mount = document.getElementById('np-video-mount');
    if (!mount) return;

    // Cards without a video yet stay off the site.
    var list = (cfg.videos || []).filter(function (v) { return v.src; });
    var sections = (cfg.videoSections || []).filter(function (s) { return s.videos && s.videos.length; });
    mount.innerHTML = renderCards(list) + sections.map(function (s) {
      return '<section class="np-video-section"><h2>' + esc(s.name) + '</h2>' + renderCards(s.videos) + '</section>';
    }).join('') || '<p class="np-lede">New edits are on the way.</p>';

    var shapes = {};
    mount.querySelectorAll('[data-video-cat]').forEach(function (c) { shapes[c.getAttribute('data-video-cat')] = true; });
    var filters = document.getElementById('np-video-filters');
    if (filters && shapes.landscape && shapes.vertical) {
      filters.hidden = false;
      var btns = filters.querySelectorAll('[data-filter]');
      var cards = document.querySelectorAll('[data-video-cat]');
      btns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var val = btn.getAttribute('data-filter');
          btns.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
          cards.forEach(function (c) { c.style.display = (val === 'all' || c.getAttribute('data-video-cat') === val) ? '' : 'none'; });
          document.querySelectorAll('.np-video-section').forEach(function (s) {
            s.hidden = !Array.from(s.querySelectorAll('[data-video-cat]')).some(function (c) { return c.style.display !== 'none'; });
          });
        });
      });
    }

    document.querySelectorAll('.np-tall video').forEach(function (vid) {
      var card = vid.closest('.np-tall');
      var btn = card ? card.querySelector('.np-play') : null;
      if (!btn) return;

      var playLabel = btn.getAttribute('aria-label');
      var pauseLabel = playLabel.replace(/^Play /, 'Pause ');

      function updateButton() {
        var playing = !vid.paused && !vid.muted;
        btn.firstChild.innerHTML = playing ? ICONS.pause : ICONS.play;
        btn.classList.toggle('is-playing', playing);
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
    mount.innerHTML = sites.map(function (s, i) {
      var media = s.video
        ? '<video controls playsinline preload="' + (s.video.poster ? 'none' : 'metadata') + '"' + (s.video.poster ? ' poster="' + esc(s.video.poster) + '"' : '') + ' src="' + esc(s.video.src) + '" aria-label="' + esc(s.title) + ' video"></video>'
        : '<img src="' + esc(s.image || 'assets/images/ridge.svg') + '" alt="' + (s.image && !/\.svg$/.test(s.image) ? esc(s.title) + ' home page' : '') + '" width="1280" height="800"' + (i ? ' loading="lazy"' : '') + ' />';
      return '<article class="np-project" id="' + slug(s.title) + '"><div class="np-project-media">' + media + '</div>'
        + '<div><h2>' + esc(s.title) + '</h2><p class="np-meta">' + [s.tag, s.status].filter(Boolean).map(esc).join(' · ') + '</p><p>' + esc(s.description) + '</p>'
        + (s.points && s.points.length ? '<ul class="np-points">' + s.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' : '')
        + (s.liveUrl || s.repoUrl ? '<div class="np-actions">'
          + (s.liveUrl ? '<a class="np-btn np-btn-primary" href="' + esc(s.liveUrl) + '" target="_blank" rel="noopener">Visit the site</a>' : '')
          + (s.repoUrl ? '<a class="np-btn" href="' + esc(s.repoUrl) + '" target="_blank" rel="noopener">See the code</a>' : '') + '</div>' : '')
        + '</div></article>';
    }).join('');
    // The cards arrive after the page does, so a link to one of them has to be followed again.
    var target = window.location.hash && document.getElementById(window.location.hash.slice(1));
    if (target) target.scrollIntoView();
  }

  // Built-in Live Visual Designer (?design=1 or Shift+D), local preview only
  function initLiveDesigner() {
    if (!isLocalPreview) return;
    var mount = document.getElementById('np-designer-mount');
    if (!mount) return;
    var savedBg = { url: cfg.bgVideo.url, poster: cfg.bgVideo.poster };
    function openDrawer() {
      mount.innerHTML = '<aside class="np-designer" aria-label="Live Site Designer">'
        + '<h3>Live Designer</h3>'
        + '<p class="np-meta" style="margin:0 0 .75rem;">Tweak live, then copy config.js</p>'
        + '<label>Announcement strip (empty hides it)</label><input id="d-banner" type="text" value="' + esc(cfg.banner.enabled ? cfg.banner.text : '') + '" />'
        + '<label>Custom Logo URL</label><input id="d-logo" type="url" value="' + esc(cfg.brand.logoUrl) + '" />'
        + '<label>Background Video URL (MP4)</label><input id="d-bg" type="url" placeholder="https://media.nightpeakstudio.com/web-bg.mp4" value="' + esc(cfg.bgVideo.url) + '" />'
        + '<label>Background Video Scope</label><select id="d-scope"><option value="site"' + (cfg.bgVideo.scope === 'site' ? ' selected' : '') + '>Full Site</option><option value="hero"' + (cfg.bgVideo.scope === 'hero' ? ' selected' : '') + '>Home Page Only</option></select>'
        + '<label>Overlay Darkness (' + cfg.bgVideo.overlayOpacity + ')</label><input id="d-op" type="range" min="0.4" max="0.9" step="0.05" value="' + esc(cfg.bgVideo.overlayOpacity) + '" style="width:100%;" />'
        + '<div class="np-designer-actions"><button type="button" class="np-btn np-btn-primary np-btn-sm" id="d-copy">Copy config.js</button><button type="button" class="np-btn np-btn-sm" id="d-close">Close</button></div>'
        + '</aside>';

      function apply() {
        cfg.banner.text = document.getElementById('d-banner').value;
        cfg.brand.logoUrl = document.getElementById('d-logo').value || 'assets/images/logo-mark-144.webp';
        cfg.bgVideo.url = document.getElementById('d-bg').value;
        // The still belongs to the saved video, so drop it when the video changes.
        cfg.bgVideo.poster = cfg.bgVideo.url === savedBg.url ? savedBg.poster : '';
        cfg.bgVideo.scope = document.getElementById('d-scope').value;
        cfg.bgVideo.overlayOpacity = parseFloat(document.getElementById('d-op').value);
        cfg.banner.enabled = !!cfg.banner.text;
        renderBrand();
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
      mount.innerHTML = '<div class="np-page-head"><h1>Resume</h1><p class="np-meta">The resume is being updated. Please check back soon.</p></div>';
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
      ? '<section class="np-resume-panel"><h2>Skills</h2><ul class="np-tags">' + resume.skills.map(function (s) {
        return '<li>' + esc(s) + '</li>';
      }).join('') + '</ul></section>' : '';

    mount.innerHTML = '<section class="np-page-head"><h1>' + esc(resume.name) + '</h1><p class="np-resume-headline">' + esc(resume.headline) + '</p><p>' + esc(resume.summary) + '</p>'
      + '<div class="np-actions np-resume-actions">'
      + (resume.email ? '<a class="np-btn np-btn-primary" href="mailto:' + esc(resume.email) + '">Email me</a>' : '')
      + '<button type="button" class="np-btn" id="np-resume-print">Print or save as PDF</button></div>'
      + (resume.email ? '<p class="np-resume-print-contact">' + esc(resume.email) + ' | nightpeakstudio.com</p>' : '')
      + '</section>'
      + (cfg.resumeVideo ? '<section class="np-resume-reel" aria-label="Demo reel">' + renderLandscapeCard(Object.assign({ tag: 'Demo reel' }, cfg.resumeVideo)) + '</section>' : '')
      + '<div class="np-band np-band-first np-resume-grid"><div>' + experience + '</div><div class="np-resume-side">'
      + section('Awards (nominated)', resume.awards, detail) + section('Education', resume.education, detail) + skills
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
        cfg.homeWideVideo = library.homeWide;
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

  // Leaving through the phone menu and coming back should not show it still open.
  window.addEventListener('pagehide', function () {
    var menu = document.getElementById('np-menu');
    if (menu && menu.hidePopover && menu.matches(':popover-open')) menu.hidePopover();
  });

  var firstBg = JSON.stringify(cfg.bgVideo);
  orderHome();
  renderBrand();
  renderBgVideo();
  renderHomeSites();
  renderWork();
  renderHomeBusiness();
  renderFooterSites();
  renderAbout();
  renderStories();
  renderWebsitesPage();
  renderResumePage();
  fixLocalLinks();
  countPlays();
  loadVideoLibrary().then(function () {
    var newBg = cfg.bgVideo || {};
    var oldBg = JSON.parse(firstBg || '{}');
    if (newBg.url !== oldBg.url || newBg.poster !== oldBg.poster) renderBgVideo();
    else if (newBg.overlayOpacity !== oldBg.overlayOpacity) {
      var scrim = document.querySelector('.np-bg-video-scrim');
      if (scrim) scrim.style.background = 'rgb(from var(--np-bg) r g b / ' + newBg.overlayOpacity + ')';
    }
    renderHomeVideos();
    renderVideosPage();
    if ((cfg.websiteVideos || []).length) renderWebsitesPage();
    if (cfg.resumeVideo) renderResumePage();
    initLiveDesigner();
  });
})();
