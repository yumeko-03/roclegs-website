/* Rocklegs Engineering — front-end application
   Loads site content from the API (falls back to the built-in seed) and renders
   the dynamic sections: projects, blog, testimonials, FAQs and the enquiry form. */
(function () {
  'use strict';

  var seed = window.ROCKLEGS_SEED || {};
  var state = {
    settings: seed.settings || {},
    projects: seed.projects || [],
    posts: seed.posts || [],
    testimonials: seed.testimonials || [],
    faqs: seed.faqs || []
  };
  var page = document.body.getAttribute('data-page') || '';

  /* ------------------------------------------------------------------ */
  /* helpers                                                             */
  /* ------------------------------------------------------------------ */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function formatDate(value) {
    if (!value) return '';
    var d = /^\d{4}-\d{2}-\d{2}$/.test(String(value))
      ? new Date(String(value).split('-').map(Number)[0], String(value).split('-').map(Number)[1] - 1, String(value).split('-').map(Number)[2])
      : new Date(value);
    if (isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function initials(text) {
    var parts = String(text || '').replace(/[^A-Za-z ]/g, '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'RE';
    return parts.slice(0, 2).map(function (p) { return p.charAt(0).toUpperCase(); }).join('');
  }

  var ICONS = {
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.5 9.5l6.6-.9L12 2.5z"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>'
  };

  function stars(count) {
    var n = Math.max(0, Math.min(5, Number(count) || 5));
    var html = '<div class="stars" role="img" aria-label="' + n + ' out of 5 stars">';
    for (var i = 0; i < n; i++) html += ICONS.star;
    return html + '</div>';
  }

  function inlineMd(text) {
    return esc(text)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>');
  }

  /* very small markdown subset: ## headings, - lists, paragraphs, **bold**, *italic* */
  function mdToHtml(text) {
    var lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    var html = '';
    var listOpen = false;
    var para = [];

    function flushPara() {
      if (para.length) { html += '<p>' + para.map(inlineMd).join('<br>') + '</p>'; para = []; }
    }
    function closeList() {
      if (listOpen) { html += '</ul>'; listOpen = false; }
    }

    lines.forEach(function (line) {
      var t = line.trim();
      if (!t) { flushPara(); closeList(); return; }
      if (/^#{1,2}\s+/.test(t)) {
        flushPara(); closeList();
        html += '<h2>' + inlineMd(t.replace(/^#{1,2}\s+/, '')) + '</h2>';
        return;
      }
      if (/^###\s+/.test(t)) {
        flushPara(); closeList();
        html += '<h3>' + inlineMd(t.replace(/^###\s+/, '')) + '</h3>';
        return;
      }
      if (/^[-*]\s+/.test(t)) {
        flushPara();
        if (!listOpen) { html += '<ul>'; listOpen = true; }
        html += '<li>' + inlineMd(t.replace(/^[-*]\s+/, '')) + '</li>';
        return;
      }
      closeList();
      para.push(t);
    });
    flushPara();
    closeList();
    return html;
  }

  function toast(message) {
    var el = $('#toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(el._timer);
    el._timer = setTimeout(function () { el.classList.remove('is-visible'); }, 3600);
  }

  /* ------------------------------------------------------------------ */
  /* settings binding (phone, email, address ...)                        */
  /* ------------------------------------------------------------------ */

  function applySettings() {
    $$('[data-setting]').forEach(function (el) {
      var key = el.getAttribute('data-setting');
      if (state.settings[key]) el.textContent = state.settings[key];
    });
    $$('[data-setting-href]').forEach(function (el) {
      var key = el.getAttribute('data-setting-href');
      var value = state.settings[key];
      if (!value && key === 'whatsapp') value = state.settings.phoneHref || state.settings.phone;
      if (!value) return;
      if (key === 'phone') el.href = 'tel:' + (state.settings.phoneHref || value).replace(/[^\d+]/g, '');
      else if (key === 'email') el.href = 'mailto:' + value;
      else if (key === 'whatsapp') {
        var digits = String(value).replace(/[^\d]/g, '');
        if (digits.length === 10) digits = '91' + digits;
        el.href = 'https://wa.me/' + digits + '?text=' + encodeURIComponent('Hello Rocklegs Engineering, I would like to discuss a requirement.');
      }
      else el.href = value;
    });
    if (state.settings.ga4Id && !window.__rlGaLoaded) {
      window.__rlGaLoaded = true;
      var gaId = String(state.settings.ga4Id).trim();
      if (/^G-[A-Z0-9]+$/i.test(gaId)) {
        var s = document.createElement('script');
        s.async = true;
        s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(gaId);
        document.head.appendChild(s);
        window.dataLayer = window.dataLayer || [];
        window.gtag = function () { window.dataLayer.push(arguments); };
        window.gtag('js', new Date());
        window.gtag('config', gaId);
      }
    }
    var year = $('#currentYear');
    if (year) year.textContent = new Date().getFullYear();
  }

  /* ------------------------------------------------------------------ */
  /* layout: header, navigation, reveal                                  */
  /* ------------------------------------------------------------------ */

  function initLayout() {
    var header = $('#siteHeader');
    var toggle = $('#navToggle');
    var nav = $('#primaryNav');

    function onScroll() {
      if (header) header.classList.toggle('is-scrolled', window.scrollY > 8);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    if (toggle && nav) {
      toggle.addEventListener('click', function () {
        var open = nav.classList.toggle('is-open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      $$('a', nav).forEach(function (link) {
        link.addEventListener('click', function () {
          nav.classList.remove('is-open');
          toggle.setAttribute('aria-expanded', 'false');
        });
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var active = document.activeElement;
      var megaParent = active && active.closest ? active.closest('.nav__has-mega') : null;
      if (megaParent && active && active.blur) {
        active.blur();
      }
    });

    $$('[data-nav]').forEach(function (link) {
      var nav = link.getAttribute('data-nav');
      if (nav === page || (page === 'post' && nav === 'blog')) {
        link.classList.add('is-active');
        link.setAttribute('aria-current', 'page');
      }
    });

    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -60px 0px', threshold: 0.08 });
      window.__revealObserver = observer;
    }
    observeReveals();

    // safety net: anything already inside the viewport must become visible even if
    // the observer does not fire (for example inside some embedded previews)
    [1200, 3500].forEach(function (delay) {
      setTimeout(function () {
        $$('.reveal:not(.is-visible)').forEach(function (el) {
          var rect = el.getBoundingClientRect();
          if (rect.top < window.innerHeight && rect.bottom > 0) el.classList.add('is-visible');
        });
      }, delay);
    });
  }

  function observeReveals() {
    var items = $$('.reveal:not(.is-visible)');
    if (window.__revealObserver) items.forEach(function (el) { window.__revealObserver.observe(el); });
    else items.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ------------------------------------------------------------------ */
  /* renderers                                                           */
  /* ------------------------------------------------------------------ */

  function projectCard(p) {
    return (
      '<article class="card card--hover project-card reveal" data-category="' + esc(p.category) + '" data-placeholder="' + (p.placeholder ? 'true' : 'false') + '">' +
        '<div class="project-card__media">' +
          (p.image ? '<img src="' + esc(p.image) + '" alt="' + esc(p.title) + '" loading="lazy">' : '') +
        '</div>' +
        '<div class="project-card__body">' +
          '<div class="project-card__meta"><span class="chip">' + esc(p.category) + '</span>' +
            (p.location ? '<span class="loc">' + ICONS.pin + esc(p.location) + '</span>' : '') +
          '</div>' +
          '<h3>' + esc(p.title) + '</h3>' +
          '<p>' + esc(p.summary) + '</p>' +
          '<button type="button" class="link-btn project-card__trigger" data-open-project="' + esc(p.id) + '" aria-label="View project: ' + esc(p.title) + '">View project ' + ICONS.arrow + '</button>' +
        '</div>' +
      '</article>'
    );
  }

  function postCard(post) {
    var url = 'blog-post.html?post=' + encodeURIComponent(post.slug || post.id);
    return (
      '<article class="card card--hover post-card reveal">' +
        '<a class="post-card__media" href="' + url + '" tabindex="-1" aria-hidden="true">' +
          (post.image ? '<img src="' + esc(post.image) + '" alt="" loading="lazy">' : '') +
        '</a>' +
        '<div class="post-card__body">' +
          '<div class="post-card__meta"><span class="chip">' + esc(post.category) + '</span>' +
            '<span>' + esc(formatDate(post.publishedAt)) + '</span>' +
            '<span>· ' + esc(post.readTime || 3) + ' min read</span>' +
          '</div>' +
          '<h3><a href="' + url + '">' + esc(post.title) + '</a></h3>' +
          '<p>' + esc(post.excerpt) + '</p>' +
          '<a class="link-btn" href="' + url + '">Read article ' + ICONS.arrow + '</a>' +
        '</div>' +
      '</article>'
    );
  }

  function testimonialCard(t) {
    var who = t.name || t.role || 'Client';
    var sub = [t.role && t.name ? t.role : '', t.organization, t.location].filter(Boolean).join(' · ');
    return (
      '<figure class="card testimonial-card reveal" data-placeholder="' + (t.placeholder ? 'true' : 'false') + '">' +
        stars(t.rating) +
        '<blockquote>' + esc(t.quote) + '</blockquote>' +
        '<figcaption>' +
          '<div class="avatar" aria-hidden="true">' + esc(initials(who)) + '</div>' +
          '<div><strong>' + esc(who) + '</strong><span>' + esc(sub) + '</span></div>' +
        '</figcaption>' +
      '</figure>'
    );
  }

  function faqItem(f) {
    return (
      '<div class="faq-item reveal" data-category="' + esc(f.category) + '">' +
        '<button class="faq-item__q" type="button" aria-expanded="false">' +
          '<span>' + esc(f.question) + '</span><span class="faq-item__icon" aria-hidden="true"></span>' +
        '</button>' +
        '<div class="faq-item__a"><div>' + mdToHtml(f.answer) + '</div></div>' +
      '</div>'
    );
  }

  /* shows a discreet note while sample (placeholder) entries are still published */
  function updateSampleNotes() {
    $$('[data-sample-note]').forEach(function (note) {
      var has = $$('[data-placeholder="true"]', note.parentNode).length > 0;
      note.hidden = !has;
      if (has) note.textContent = 'Representative entries are shown here; additional project references are available on request.';
    });
  }

  function emptyState(title, text) {
    return '<div class="empty"><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p></div>';
  }

  /* ------------------------------------------------------------------ */
  /* project modal                                                       */
  /* ------------------------------------------------------------------ */

  var lastFocused = null;

  function ensureModal() {
    var modal = $('#projectModal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'projectModal';
    modal.className = 'modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'projectModalTitle');
    modal.innerHTML =
      '<div class="modal__backdrop" data-close-modal></div>' +
      '<div class="modal__dialog">' +
        '<button class="modal__close" type="button" data-close-modal aria-label="Close">' + ICONS.close + '</button>' +
        '<div class="modal__media" id="projectModalMedia"></div>' +
        '<div class="modal__body">' +
          '<div class="meta" id="projectModalMeta"></div>' +
          '<h2 id="projectModalTitle"></h2>' +
          '<div id="projectModalDescription"></div>' +
          '<div id="projectModalScope"></div>' +
          '<div class="modal__actions">' +
            '<a class="btn btn--primary" href="contact.html">Discuss a similar project</a>' +
            '<button class="btn btn--outline" type="button" data-close-modal>Close</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);
    return modal;
  }

  function openProjectModal(id) {
    var p = state.projects.filter(function (item) { return item.id === id; })[0];
    if (!p) return;
    var modal = ensureModal();
    var media = $('#projectModalMedia');
    media.innerHTML = p.image ? '<img src="' + esc(p.image) + '" alt="' + esc(p.title) + '">' : '';
    media.style.display = p.image ? '' : 'none';
    $('#projectModalMeta').innerHTML =
      '<span class="chip">' + esc(p.category) + '</span>' +
      (p.location ? '<span class="loc">' + ICONS.pin + esc(p.location) + '</span>' : '');
    $('#projectModalTitle').textContent = p.title;
    $('#projectModalDescription').innerHTML = mdToHtml(p.description || p.summary || '');
    var scope = (p.scope || []).filter(Boolean);
    $('#projectModalScope').innerHTML = scope.length
      ? '<h4>Scope of work</h4><ul class="checks">' + scope.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>'
      : '';
    lastFocused = document.activeElement;
    modal.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    var closeBtn = $('.modal__close', modal);
    if (closeBtn) closeBtn.focus();
  }

  function closeModal() {
    var modal = $('#projectModal');
    if (!modal || !modal.classList.contains('is-open')) return;
    modal.classList.remove('is-open');
    document.body.style.overflow = '';
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  }

  document.addEventListener('click', function (e) {
    var opener = e.target.closest ? e.target.closest('[data-open-project]') : null;
    if (opener) {
      e.preventDefault();
      openProjectModal(opener.getAttribute('data-open-project'));
      return;
    }
    if (e.target.closest && e.target.closest('[data-close-modal]')) closeModal();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeModal();
    if (e.key === 'Tab') {
      var modal = $('#projectModal');
      if (modal && modal.classList.contains('is-open')) {
        var focusables = $$('a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])', modal)
          .filter(function (el) { return !el.hidden && el.offsetParent !== null; });
        if (!focusables.length) {
          e.preventDefault();
          return;
        }
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !modal.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !modal.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.hasAttribute && e.target.hasAttribute('data-open-project') && e.target.tagName === 'ARTICLE') {
      e.preventDefault();
      openProjectModal(e.target.getAttribute('data-open-project'));
    }
  });

  /* ------------------------------------------------------------------ */
  /* page renderers                                                      */
  /* ------------------------------------------------------------------ */

  function renderHome() {
    var projectsEl = $('#homeProjects');
    if (projectsEl) {
      var featured = state.projects.filter(function (p) { return p.featured; });
      var list = (featured.length ? featured : state.projects).slice(0, 3);
      projectsEl.innerHTML = list.length
        ? list.map(projectCard).join('')
        : emptyState('Projects coming soon', 'Add your completed work from the admin dashboard.');
    }

    var testEl = $('#homeTestimonials');
    if (testEl) {
      var t = state.testimonials.slice(0, 3);
      testEl.innerHTML = t.length ? t.map(testimonialCard).join('') : '';
      if (!t.length) testEl.closest('section').style.display = 'none';
    }

    var postsEl = $('#homePosts');
    if (postsEl) {
      var posts = state.posts.slice(0, 3);
      postsEl.innerHTML = posts.length ? posts.map(postCard).join('') : '';
      if (!posts.length) postsEl.closest('section').style.display = 'none';
    }
  }

  function renderProjectsPage() {
    var grid = $('#projectGrid');
    var filters = $('#projectFilters');
    if (!grid) return;
    var categories = ['All'].concat(state.projects.map(function (p) { return p.category; }).filter(function (c, i, a) { return c && a.indexOf(c) === i; }));
    var active = 'All';

    function draw() {
      var list = state.projects.filter(function (p) { return active === 'All' || p.category === active; });
      grid.innerHTML = list.length
        ? list.map(projectCard).join('')
        : emptyState('No projects in this category', 'Try another category or add projects from the admin dashboard.');
      observeReveals();
    }

    if (filters) {
      filters.innerHTML = categories.map(function (c) {
        return '<button type="button" class="filter-btn' + (c === 'All' ? ' is-active' : '') + '" data-filter="' + esc(c) + '">' + esc(c) + '</button>';
      }).join('');
      filters.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-filter]');
        if (!btn) return;
        active = btn.getAttribute('data-filter');
        $$('.filter-btn', filters).forEach(function (b) { b.classList.toggle('is-active', b === btn); });
        draw();
      });
    }
    draw();
  }

  function renderBlogPage() {
    var grid = $('#postGrid');
    var filters = $('#postFilters');
    var search = $('#postSearch');
    if (!grid) return;
    var categories = ['All'].concat(state.posts.map(function (p) { return p.category; }).filter(function (c, i, a) { return c && a.indexOf(c) === i; }));
    var active = 'All';
    var query = '';

    function draw() {
      var q = query.toLowerCase();
      var list = state.posts.filter(function (p) {
        var matchCat = active === 'All' || p.category === active;
        var matchQuery = !q || (p.title + ' ' + p.excerpt + ' ' + p.category).toLowerCase().indexOf(q) !== -1;
        return matchCat && matchQuery;
      });
      grid.innerHTML = list.length
        ? list.map(postCard).join('')
        : emptyState('No articles found', 'Try a different keyword or category.');
      observeReveals();
    }

    if (filters) {
      filters.innerHTML = categories.map(function (c) {
        return '<button type="button" class="filter-btn' + (c === 'All' ? ' is-active' : '') + '" data-filter="' + esc(c) + '">' + esc(c) + '</button>';
      }).join('');
      filters.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-filter]');
        if (!btn) return;
        active = btn.getAttribute('data-filter');
        $$('.filter-btn', filters).forEach(function (b) { b.classList.toggle('is-active', b === btn); });
        draw();
      });
    }
    if (search) search.addEventListener('input', function () { query = search.value.trim(); draw(); });
    draw();
  }

  function renderPostPage() {
    var root = $('#postArticle');
    if (!root) return;
    var params = new URLSearchParams(window.location.search);
    var slug = params.get('post') || params.get('id');
    var post = state.posts.filter(function (p) { return p.slug === slug || p.id === slug; })[0];

    if (!post) {
      document.title = 'Article not found | Rocklegs Engineering';
      var heroTitle = $('#postHeroTitle');
      if (heroTitle) heroTitle.textContent = 'Article not found';
      root.innerHTML =
        '<div class="empty"><h3>We could not find that article</h3>' +
        '<p>It may have been moved or removed. Browse all articles instead.</p>' +
        '<p style="margin-top:1.2rem"><a class="btn btn--primary" href="blog.html">Back to the blog</a></p></div>';
      return;
    }

    document.title = post.title + ' | Rocklegs Engineering';
    var metaDesc = $('meta[name="description"]');
    if (metaDesc && post.excerpt) metaDesc.setAttribute('content', post.excerpt);

    var heroTitle = $('#postHeroTitle');
    if (heroTitle) heroTitle.textContent = post.title;
    var crumb = $('#postBreadcrumbTitle');
    if (crumb) crumb.textContent = post.title;

    root.innerHTML =
      '<div class="article__meta">' +
        '<span class="chip">' + esc(post.category) + '</span>' +
        '<span>' + esc(formatDate(post.publishedAt)) + '</span>' +
        '<span>· ' + esc(post.readTime || 3) + ' min read</span>' +
        (post.author ? '<span>· ' + esc(post.author) + '</span>' : '') +
      '</div>' +
      (post.image ? '<figure class="article__cover"><img src="' + esc(post.image) + '" alt="' + esc(post.title) + '"></figure>' : '') +
      '<div class="article__body">' + mdToHtml(post.content) + '</div>' +
      '<div class="article__footer">' +
        '<a class="link-btn" href="blog.html">← Back to all articles</a>' +
        '<a class="btn btn--primary btn--sm" href="contact.html">Discuss your requirement</a>' +
      '</div>';

    var related = $('#relatedPosts');
    if (related) {
      var list = state.posts.filter(function (p) { return p.id !== post.id; }).slice(0, 3);
      related.innerHTML = list.map(postCard).join('');
      if (!list.length) related.closest('section').style.display = 'none';
    }
  }

  function renderTestimonialsPage() {
    var grid = $('#testimonialGrid');
    if (!grid) return;
    grid.innerHTML = state.testimonials.length
      ? state.testimonials.map(testimonialCard).join('')
      : emptyState('No testimonials yet', 'Client feedback added from the admin dashboard will appear here.');
    var count = $('#testimonialCount');
    if (count) count.textContent = state.testimonials.length;
  }

  function renderFaqPage() {
    var list = $('#faqList');
    var filters = $('#faqFilters');
    var search = $('#faqSearch');
    if (!list) return;
    var categories = ['All'].concat(state.faqs.map(function (f) { return f.category; }).filter(function (c, i, a) { return c && a.indexOf(c) === i; }));
    var active = 'All';
    var query = '';

    function draw() {
      var q = query.toLowerCase();
      var items = state.faqs.filter(function (f) {
        var matchCat = active === 'All' || f.category === active;
        var matchQuery = !q || (f.question + ' ' + f.answer).toLowerCase().indexOf(q) !== -1;
        return matchCat && matchQuery;
      });
      list.innerHTML = items.length
        ? items.map(faqItem).join('')
        : emptyState('No questions match your search', 'Try a different keyword, or contact us directly.');
      observeReveals();
    }

    if (filters) {
      filters.innerHTML = categories.map(function (c) {
        return '<button type="button" class="filter-btn' + (c === 'All' ? ' is-active' : '') + '" data-filter="' + esc(c) + '">' + esc(c) + '</button>';
      }).join('');
      filters.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-filter]');
        if (!btn) return;
        active = btn.getAttribute('data-filter');
        $$('.filter-btn', filters).forEach(function (b) { b.classList.toggle('is-active', b === btn); });
        draw();
      });
    }
    if (search) search.addEventListener('input', function () { query = search.value.trim(); draw(); });
    draw();
  }

  /* FAQ accordion (works for any .faq-item on the page) */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('.faq-item__q') : null;
    if (!btn) return;
    var item = btn.closest('.faq-item');
    var open = item.classList.toggle('is-open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  /* ------------------------------------------------------------------ */
  /* enquiry form                                                        */
  /* ------------------------------------------------------------------ */

  function initEnquiryForm() {
    var form = $('#enquiryForm');
    if (!form) return;
    var status = $('#enquiryStatus');
    var submit = form.querySelector('button[type="submit"]');

    /* The site can be viewed inside an embedded preview that blocks native
       form submission (a sandboxed iframe without allow-forms), which stops
       the submit event from firing. Intercept clicks on the submit button and
       dispatch a submit event so the handler below still runs. The handler
       itself performs the real validation and shows its own messages. */
    form.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('button[type="submit"], input[type="submit"]') : null;
      if (!btn || btn.form !== form) return;
      e.preventDefault();
      var event;
      if (typeof Event === 'function') {
        event = new Event('submit', { bubbles: true, cancelable: true });
      } else {
        event = document.createEvent('Event');
        event.initEvent('submit', true, true);
      }
      form.dispatchEvent(event);
    }, true);

    function setStatus(kind, html) {
      if (!status) return;
      status.className = 'form-status form-status--' + kind + ' is-visible';
      status.innerHTML = html;
    }

    // pre-select the service when arriving from a service page (?service=...)
    try {
      var wanted = new URLSearchParams(window.location.search).get('service');
      var select = form.elements.service;
      if (wanted && select) {
        for (var i = 0; i < select.options.length; i++) {
          if (select.options[i].value === wanted) { select.selectedIndex = i; break; }
        }
      }
    } catch (err) { /* ignore */ }

    function clearFieldInvalid(el) {
      if (el) el.removeAttribute('aria-invalid');
    }

    ['name', 'phone', 'email', 'service', 'message'].forEach(function (fieldName) {
      var el = form.elements[fieldName];
      if (!el) return;
      el.addEventListener('input', function () { clearFieldInvalid(el); });
      el.addEventListener('change', function () { clearFieldInvalid(el); });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var data = {
        name: form.elements.name.value.trim(),
        company: form.elements.company.value.trim(),
        phone: form.elements.phone.value.trim(),
        email: form.elements.email.value.trim(),
        service: form.elements.service ? form.elements.service.value : '',
        location: form.elements.location.value.trim(),
        message: form.elements.message.value.trim(),
        website: form.elements.website ? form.elements.website.value : ''
      };

      var serviceRequired = !!(form.elements.service && form.elements.service.hasAttribute('required'));
      var invalidEls = [];

      ['name', 'phone', 'email', 'service', 'message'].forEach(function (fieldName) {
        clearFieldInvalid(form.elements[fieldName]);
      });

      if (!data.name) invalidEls.push(form.elements.name);
      if (!data.phone && !data.email) {
        if (form.elements.phone) invalidEls.push(form.elements.phone);
        if (form.elements.email) invalidEls.push(form.elements.email);
      }
      if (serviceRequired && !data.service) invalidEls.push(form.elements.service);
      if (!data.message) invalidEls.push(form.elements.message);

      if (invalidEls.length) {
        invalidEls.forEach(function (el) {
          if (el) el.setAttribute('aria-invalid', 'true');
        });
        setStatus('err', 'Please fill in your name, a phone number or email address' + (serviceRequired ? ', the required service' : '') + ', and your requirement.');
        if (invalidEls[0] && invalidEls[0].focus) invalidEls[0].focus();
        return;
      }

      var originalLabel = submit.innerHTML;
      submit.disabled = true;
      submit.textContent = 'Sending…';

      fetch('api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (body) {
            if (!res.ok) throw new Error(body.error || 'We could not send your enquiry. Please try again.');
            return body;
          });
        })
        .then(function (body) {
          setStatus('ok', '<strong>Thank you, ' + esc(data.name) + '.</strong> Your enquiry has been received (reference <strong>' + esc(body.id) + '</strong>). Our team will get in touch with you shortly.');
          form.reset();
          toast('Enquiry sent. Reference: ' + body.id);
        })
        .catch(function (err) {
          if (err instanceof TypeError) {
            // API not reachable (for example when the page is opened as a static file)
            var mailto = 'mailto:' + (state.settings.email || '') +
              '?subject=' + encodeURIComponent('Business enquiry: ' + (data.service || 'General')) +
              '&body=' + encodeURIComponent('Name: ' + data.name + '\nCompany: ' + data.company + '\nPhone: ' + data.phone + '\nEmail: ' + data.email + '\nLocation: ' + data.location + '\n\n' + data.message);
            setStatus('err', 'The enquiry service is not reachable right now. Please <a href="' + esc(mailto) + '">send us an email instead</a> or call us on ' + esc(state.settings.phone || '') + '.');
          } else {
            setStatus('err', esc(err.message));
          }
        })
        .then(function () {
          submit.disabled = false;
          submit.innerHTML = originalLabel;
        });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Blue Star-adapted hero switcher & solutions explorer                */
  /* ------------------------------------------------------------------ */

  function initShowcase() {
    var heroImages = [
      { src: 'images/hero-plant.jpg', alt: 'Commercial air-conditioning units installed on an industrial rooftop' },
      { src: 'images/refrigeration.jpg', alt: 'Commercial refrigeration plant with condensing units' },
      { src: 'images/electrical-33kv.jpg', alt: 'Engineer inspecting a high-voltage switchgear panel' }
    ];
    var heroTabs = $$('[data-slide-target]');
    var heroSlides = $$('[data-slide]');
    var heroImg = $('#heroMainImg');
    var currentSlide = 0;
    var timer = null;

    function setSlide(idx) {
      currentSlide = idx;
      heroSlides.forEach(function (s) {
        var active = Number(s.getAttribute('data-slide')) === idx;
        s.classList.toggle('is-active', active);
        s.hidden = !active;
      });
      heroTabs.forEach(function (t) {
        var active = Number(t.getAttribute('data-slide-target')) === idx;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      if (heroImg && heroImages[idx]) {
        heroImg.src = heroImages[idx].src;
        heroImg.alt = heroImages[idx].alt;
      }
    }

    if (heroTabs.length && heroSlides.length) {
      var prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var heroEl = $('.hero--showcase') || (heroTabs[0].closest ? heroTabs[0].closest('.hero') : null);
      var userStopped = false;
      var isPaused = false;

      function stopTimer() {
        if (timer) { clearInterval(timer); timer = null; }
      }

      function startTimer() {
        stopTimer();
        if (prefersReducedMotion || userStopped || isPaused || heroSlides.length < 2) return;
        timer = setInterval(function () {
          setSlide((currentSlide + 1) % heroSlides.length);
        }, 6500);
      }

      function bindTabKeys(tabs, onSelect) {
        tabs.forEach(function (tab, idx) {
          tab.addEventListener('keydown', function (e) {
            var next = -1;
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % tabs.length;
            else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + tabs.length) % tabs.length;
            else if (e.key === 'Home') next = 0;
            else if (e.key === 'End') next = tabs.length - 1;
            if (next === -1) return;
            e.preventDefault();
            tabs[next].focus();
            onSelect(tabs[next], next);
          });
        });
      }

      heroTabs.forEach(function (btn, idx) {
        var panel = heroSlides[idx];
        if (panel) {
          if (!panel.id) panel.id = 'heroSlide-' + idx;
          btn.setAttribute('aria-controls', panel.id);
        }
        btn.addEventListener('click', function () {
          userStopped = true;
          stopTimer();
          setSlide(Number(btn.getAttribute('data-slide-target')) || 0);
        });
      });
      bindTabKeys(heroTabs, function (btn) {
        userStopped = true;
        stopTimer();
        setSlide(Number(btn.getAttribute('data-slide-target')) || 0);
      });

      if (heroEl) {
        heroEl.addEventListener('mouseenter', function () {
          isPaused = true;
          stopTimer();
        });
        heroEl.addEventListener('mouseleave', function () {
          isPaused = false;
          startTimer();
        });
        heroEl.addEventListener('focusin', function () {
          isPaused = true;
          stopTimer();
        });
        heroEl.addEventListener('focusout', function (e) {
          if (!heroEl.contains(e.relatedTarget)) {
            isPaused = false;
            startTimer();
          }
        });
      }

      startTimer();
    }

    var solTabs = $$('[data-sol-tab]');
    var solPanels = $$('[data-sol-panel]');
    if (solTabs.length && solPanels.length) {
      function selectSol(tab) {
        var key = tab.getAttribute('data-sol-tab');
        solTabs.forEach(function (t) {
          var active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        solPanels.forEach(function (p) {
          var active = p.getAttribute('data-sol-panel') === key;
          p.classList.toggle('is-active', active);
          p.hidden = !active;
        });
      }
      solTabs.forEach(function (tab) {
        var key = tab.getAttribute('data-sol-tab');
        var panel = solPanels.filter(function (p) { return p.getAttribute('data-sol-panel') === key; })[0];
        if (panel) {
          if (!panel.id) panel.id = 'solPanel-' + key;
          tab.setAttribute('aria-controls', panel.id);
        }
        tab.addEventListener('click', function () { selectSol(tab); });
        tab.addEventListener('keydown', function (e) {
          var idx = solTabs.indexOf(tab);
          var next = -1;
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % solTabs.length;
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + solTabs.length) % solTabs.length;
          else if (e.key === 'Home') next = 0;
          else if (e.key === 'End') next = solTabs.length - 1;
          if (next === -1) return;
          e.preventDefault();
          solTabs[next].focus();
          selectSol(solTabs[next]);
        });
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* boot                                                                */
  /* ------------------------------------------------------------------ */

  function renderAll() {
    applySettings();
    if (page === 'home') renderHome();
    if (page === 'projects') {
      renderProjectsPage();
      renderTestimonialsPage();
    }
    if (page === 'contact') renderFaqPage();
    if (page === 'blog') renderBlogPage();
    if (page === 'post') renderPostPage();
    if (page === 'testimonials') renderTestimonialsPage();
    if (page === 'faq') renderFaqPage();
    updateSampleNotes();
    observeReveals();
  }

  document.addEventListener('DOMContentLoaded', function () {
    initLayout();
    initShowcase();
    renderAll();
    initEnquiryForm();

    fetch('api/content', { headers: { Accept: 'application/json' } })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (!data) return;
        ['settings', 'projects', 'posts', 'testimonials', 'faqs'].forEach(function (key) {
          if (data[key]) state[key] = data[key];
        });
        renderAll();
      })
      .catch(function () { /* keep seed content */ });
  });
})();
