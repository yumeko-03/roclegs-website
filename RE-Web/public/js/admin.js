/* Rocklegs Engineering — admin dashboard (vanilla JS, no dependencies) */
(function () {
  'use strict';

  var loginView = document.getElementById('loginView');
  var appView = document.getElementById('appView');
  var viewTitle = document.getElementById('viewTitle');
  var viewActions = document.getElementById('viewActions');
  var viewContent = document.getElementById('viewContent');
  var toastEl = document.getElementById('toast');

  var state = {
    data: null,
    view: 'overview',
    enquiryStatus: 'All',
    enquiryQuery: '',
    collectionQuery: ''
  };

  var ENQUIRY_STATUSES = ['New', 'In Progress', 'Quoted', 'Closed'];

  var VIEWS = {
    overview: { title: 'Overview' },
    enquiries: { title: 'Enquiries' },
    projects: { title: 'Projects', collection: 'projects', singular: 'project', addLabel: 'Add project' },
    posts: { title: 'Blog posts', collection: 'posts', singular: 'blog post', addLabel: 'Add blog post' },
    testimonials: { title: 'Testimonials', collection: 'testimonials', singular: 'testimonial', addLabel: 'Add testimonial' },
    faqs: { title: 'FAQs', collection: 'faqs', singular: 'FAQ', addLabel: 'Add FAQ' },
    settings: { title: 'Settings' }
  };

  var SCHEMAS = {
    projects: [
      { name: 'title', label: 'Project title', type: 'text', required: true, full: true },
      { name: 'category', label: 'Category', type: 'select', options: ['HVAC', 'Refrigeration', 'Water & RO', 'Electrical'] },
      { name: 'location', label: 'Location', type: 'text', placeholder: 'Jamshedpur' },
      { name: 'summary', label: 'Short summary', type: 'textarea', rows: 2, full: true, hint: 'One or two sentences shown on the project card.' },
      { name: 'description', label: 'Detailed description', type: 'textarea', rows: 4, full: true, hint: 'Shown when the project is opened. Blank lines separate paragraphs.' },
      { name: 'scope', label: 'Scope of work (one item per line)', type: 'textarea', rows: 4, full: true },
      { name: 'image', label: 'Project image', type: 'image', full: true },
      { name: 'sort', label: 'Display order (lower first)', type: 'number' },
      { name: 'featured', label: 'Show on the home page', type: 'checkbox' },
      { name: 'published', label: 'Visible on the website', type: 'checkbox' },
      { name: 'placeholder', label: 'Placeholder entry (to be replaced)', type: 'checkbox', full: true }
    ],
    posts: [
      { name: 'title', label: 'Article title', type: 'text', required: true, full: true },
      { name: 'category', label: 'Category', type: 'select', options: ['HVAC', 'Refrigeration', 'Water & RO', 'Electrical', 'Company'] },
      { name: 'status', label: 'Status', type: 'select', options: ['Published', 'Draft'] },
      { name: 'publishedAt', label: 'Publish date', type: 'date' },
      { name: 'author', label: 'Author', type: 'text' },
      { name: 'excerpt', label: 'Summary', type: 'textarea', rows: 2, full: true, hint: 'Shown on the blog list and used as the page description.' },
      { name: 'content', label: 'Article content', type: 'textarea', rows: 12, full: true, hint: 'Simple formatting: "## Heading", "- bullet", blank line for a new paragraph, **bold**, *italic*.' },
      { name: 'image', label: 'Cover image', type: 'image', full: true },
      { name: 'placeholder', label: 'Placeholder article (to be replaced)', type: 'checkbox', full: true }
    ],
    testimonials: [
      { name: 'quote', label: 'Testimonial text', type: 'textarea', rows: 4, required: true, full: true },
      { name: 'name', label: 'Name', type: 'text', placeholder: 'Plant Head' },
      { name: 'role', label: 'Role / designation', type: 'text', placeholder: 'Manufacturing unit' },
      { name: 'organization', label: 'Organisation', type: 'text', placeholder: 'Industrial client' },
      { name: 'location', label: 'Location', type: 'text', placeholder: 'Jamshedpur' },
      { name: 'service', label: 'Service', type: 'text', placeholder: 'HVAC & Air Conditioning' },
      { name: 'rating', label: 'Rating (1–5)', type: 'number' },
      { name: 'sort', label: 'Display order (lower first)', type: 'number' },
      { name: 'placeholder', label: 'Placeholder entry (to be replaced)', type: 'checkbox', full: true }
    ],
    faqs: [
      { name: 'question', label: 'Question', type: 'text', required: true, full: true },
      { name: 'answer', label: 'Answer', type: 'textarea', rows: 5, required: true, full: true, hint: 'Blank lines separate paragraphs.' },
      { name: 'category', label: 'Topic', type: 'text', placeholder: 'Services, Maintenance, Working with us…' },
      { name: 'sort', label: 'Display order (lower first)', type: 'number' }
    ]
  };

  var SETTINGS_FIELDS = [
    { name: 'companyName', label: 'Company name' },
    { name: 'tagline', label: 'Tagline' },
    { name: 'phone', label: 'Phone (display)' },
    { name: 'phoneHref', label: 'Phone (dial format)', hint: 'e.g. +919304666719' },
    { name: 'whatsapp', label: 'WhatsApp number', hint: 'Digits with country code, e.g. 919304666719' },
    { name: 'email', label: 'Email' },
    { name: 'city', label: 'City' },
    { name: 'address', label: 'Registered office address', type: 'textarea', rows: 2 },
    { name: 'serviceAreas', label: 'Service areas' },
    { name: 'hours', label: 'Working hours / site visit note' },
    { name: 'mapUrl', label: 'Google Maps link' },
    { name: 'siteUrl', label: 'Website address (for sitemap)', hint: 'e.g. https://rocklegsengineering.com — leave blank to use the current domain' },
    { name: 'ga4Id', label: 'Google Analytics 4 ID', hint: 'e.g. G-XXXXXXXXXX — leave blank to disable' },
    { name: 'gstin', label: 'GSTIN' },
    { name: 'pan', label: 'PAN' },
    { name: 'signatory', label: 'Authorized signatory' },
    { name: 'legalName', label: 'Legal name (as per PAN)' }
  ];

  var INTEGRATION_FIELDS = [
    { name: 'telegramBotToken', label: 'Telegram Bot Token', type: 'password', hint: 'From @BotFather for instant lead alerts' },
    { name: 'telegramChatId', label: 'Telegram Chat ID', hint: 'Your user, group, or channel chat ID' },
    { name: 'resendApiKey', label: 'Resend API Key', type: 'password', hint: 'For sending enquiry email notifications' },
    { name: 'enquiryToEmail', label: 'Enquiry notification email', hint: 'Defaults to company email if left blank' },
    { name: 'enquiryFromEmail', label: 'Sender email (From)', hint: 'e.g. Rocklegs Website <noreply@yourdomain.com>' },
    { name: 'enquiryWebhookUrl', label: 'Webhook / Lead Sheet URL', hint: 'Optional HTTP endpoint to receive enquiry JSON' }
  ];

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
    if (!value) return '—';
    var d = /^\d{4}-\d{2}-\d{2}$/.test(String(value))
      ? new Date(String(value).split('-').map(Number)[0], String(value).split('-').map(Number)[1] - 1, String(value).split('-').map(Number)[2])
      : new Date(value);
    if (isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function formatDateTime(value) {
    if (!value) return '—';
    var d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function truncate(text, max) {
    var t = String(text || '');
    return t.length > max ? t.slice(0, max - 1) + '…' : t;
  }

  function statusClass(status) {
    return 'status status--' + String(status || 'New').replace(/\s+/g, '');
  }

  function today() { return new Date().toISOString().slice(0, 10); }

  /* Admin session token. Kept in memory and mirrored to sessionStorage when available.
     (Storage can be unavailable in an embedded preview, so every access is guarded.) */
  var TOKEN_KEY = 'rl_admin_token';
  var memoryToken = '';

  function getToken() {
    if (memoryToken) return memoryToken;
    try { memoryToken = window.sessionStorage.getItem(TOKEN_KEY) || ''; } catch (err) { memoryToken = ''; }
    return memoryToken;
  }

  function setToken(token) {
    memoryToken = token || '';
    try {
      if (memoryToken) window.sessionStorage.setItem(TOKEN_KEY, memoryToken);
      else window.sessionStorage.removeItem(TOKEN_KEY);
    } catch (err) { /* storage unavailable: the in-memory token still works for this tab */ }
  }

  function authHeaders() {
    var token = getToken();
    return token ? { Authorization: 'Bearer ' + token } : {};
  }

  function toast(message, isError) {
    toastEl.textContent = message;
    toastEl.className = 'toast is-visible' + (isError ? ' toast--err' : '');
    clearTimeout(toastEl._timer);
    toastEl._timer = setTimeout(function () { toastEl.className = 'toast'; }, 3600);
  }

  function api(method, path, body) {
    var options = { method: method, credentials: 'same-origin', headers: authHeaders() };
    if (body !== undefined) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    return fetch(path, options)
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (json) {
          if (res.status === 401 && path !== 'api/admin/login') {
            setToken('');
            showLogin();
            throw new Error(json.error || 'Please sign in again.');
          }
          if (!res.ok) throw new Error(json.error || 'The request could not be completed.');
          return json;
        });
      })
      .catch(function (err) {
        if (err instanceof TypeError) throw new Error('Cannot reach the server. Make sure the website server is running.');
        throw err;
      });
  }

  /* ------------------------------------------------------------------ */
  /* session                                                             */
  /* ------------------------------------------------------------------ */

  function showLogin() {
    appView.hidden = true;
    loginView.hidden = false;
    var input = $('#loginPassword');
    if (input) { input.value = ''; input.focus(); }
  }

  function showApp() {
    loginView.hidden = true;
    appView.hidden = false;
  }

  function loadData() {
    return api('GET', 'api/admin/data').then(function (data) {
      state.data = data;
      updateBadges();
    });
  }

  function refresh() {
    return loadData().then(render).catch(function (err) {
      if (appView.hidden) return;
      toast(err.message, true);
    });
  }

  function updateBadges() {
    var badge = $('#navNewCount');
    if (!badge || !state.data) return;
    var count = state.data.enquiries.filter(function (e) { return e.status === 'New'; }).length;
    badge.textContent = count;
    badge.hidden = count === 0;
  }

  /* ------------------------------------------------------------------ */
  /* navigation                                                          */
  /* ------------------------------------------------------------------ */

  function go(view) {
    if (!VIEWS[view]) return;
    state.view = view;
    state.collectionQuery = '';
    render();
  }

  function render() {
    if (!state.data) return;
    var view = VIEWS[state.view];
    viewTitle.textContent = view.title;
    viewActions.innerHTML = view.collection
      ? '<button class="btn btn--primary" type="button" data-add="' + view.collection + '">+ ' + esc(view.addLabel) + '</button>'
      : (state.view === 'enquiries'
          ? '<button class="btn btn--outline" type="button" data-export>Export CSV</button>'
          : '');

    $$('#sidebarNav button').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-view') === state.view);
    });

    if (state.view === 'overview') renderOverview();
    else if (state.view === 'enquiries') renderEnquiries();
    else if (state.view === 'settings') renderSettings();
    else renderCollection(view);
  }

  /* ------------------------------------------------------------------ */
  /* overview                                                            */
  /* ------------------------------------------------------------------ */

  function stat(value, label, accent) {
    return '<div class="stat' + (accent ? ' stat--accent' : '') + '"><strong>' + esc(value) + '</strong><span>' + esc(label) + '</span></div>';
  }

  function renderOverview() {
    var d = state.data;
    var newCount = d.enquiries.filter(function (e) { return e.status === 'New'; }).length;
    var placeholderProjects = d.projects.filter(function (p) { return p.placeholder; }).length;
    var placeholderTestimonials = d.testimonials.filter(function (t) { return t.placeholder; }).length;
    var placeholderCount = placeholderProjects + placeholderTestimonials;

    var html = '<div class="stats">' +
      stat(d.enquiries.length, 'Total enquiries') +
      stat(newCount, 'New enquiries', true) +
      stat(d.projects.length, 'Projects') +
      stat(d.posts.length, 'Blog posts') +
      stat(d.testimonials.length, 'Testimonials') +
      stat(d.faqs.length, 'FAQs') +
      '</div>';

    if (placeholderCount) {
      html += '<div class="notice notice--warn">' +
        '<div><h3>' + placeholderCount + ' placeholder ' + (placeholderCount === 1 ? 'entry is' : 'entries are') + ' still on the site</h3>' +
        '<p>The sample projects and testimonials shipped with the website are marked as placeholders. Replace them with your own work, or remove them before sharing the site publicly.</p>' +
        '<div class="notice__actions">' +
          (placeholderProjects ? '<button class="btn btn--outline btn--sm" type="button" data-goto="projects">Review projects (' + placeholderProjects + ')</button>' : '') +
          (placeholderTestimonials ? '<button class="btn btn--outline btn--sm" type="button" data-goto="testimonials">Review testimonials (' + placeholderTestimonials + ')</button>' : '') +
        '</div></div></div>';
    }

    html += '<div class="panel"><div class="panel__head"><h2>Recent enquiries</h2>' +
      '<button class="btn btn--outline btn--sm" type="button" data-goto="enquiries">View all</button></div>';
    if (d.enquiries.length) {
      html += '<div class="table-wrap"><table class="data"><thead><tr><th>Received</th><th>Name</th><th>Service</th><th>Location</th><th>Status</th><th></th></tr></thead><tbody>' +
        d.enquiries.slice(0, 6).map(function (e) {
          return '<tr>' +
            '<td>' + esc(formatDateTime(e.createdAt)) + '</td>' +
            '<td><span class="cell-title">' + esc(e.name) + '</span><span class="cell-sub">' + esc(e.company || e.email || e.phone) + '</span></td>' +
            '<td>' + esc(e.service || '—') + '</td>' +
            '<td>' + esc(e.location || '—') + '</td>' +
            '<td><span class="' + statusClass(e.status) + '">' + esc(e.status) + '</span></td>' +
            '<td class="row-actions"><button class="btn btn--outline btn--sm" type="button" data-open-enquiry="' + esc(e.id) + '">Open</button></td>' +
          '</tr>';
        }).join('') +
        '</tbody></table></div>';
    } else {
      html += '<div class="empty"><h3>No enquiries yet</h3><p>Messages submitted through the contact form will appear here.</p></div>';
    }
    html += '</div>';

    html += '<div class="panel"><div class="panel__head"><h2>Quick actions</h2></div><div class="panel__body"><div class="toolbar">' +
      '<button class="btn btn--outline btn--sm" type="button" data-add="projects">+ Add project</button>' +
      '<button class="btn btn--outline btn--sm" type="button" data-add="posts">+ Add blog post</button>' +
      '<button class="btn btn--outline btn--sm" type="button" data-add="testimonials">+ Add testimonial</button>' +
      '<button class="btn btn--outline btn--sm" type="button" data-add="faqs">+ Add FAQ</button>' +
      '<button class="btn btn--outline btn--sm" type="button" data-goto="settings">Edit company details</button>' +
      '</div></div></div>';

    viewContent.innerHTML = html;
  }

  /* ------------------------------------------------------------------ */
  /* enquiries                                                           */
  /* ------------------------------------------------------------------ */

  function renderEnquiries() {
    var d = state.data;
    var q = state.enquiryQuery.toLowerCase();
    var list = d.enquiries.filter(function (e) {
      var statusOk = state.enquiryStatus === 'All' || e.status === state.enquiryStatus;
      var text = [e.name, e.company, e.email, e.phone, e.service, e.location, e.message, e.id].join(' ').toLowerCase();
      return statusOk && (!q || text.indexOf(q) !== -1);
    });

    var html = '<div class="panel"><div class="panel__head">' +
      '<div class="seg" role="group" aria-label="Filter by status">' +
        ['All'].concat(ENQUIRY_STATUSES).map(function (s) {
          return '<button type="button" data-status-filter="' + esc(s) + '" class="' + (s === state.enquiryStatus ? 'is-active' : '') + '">' + esc(s) + '</button>';
        }).join('') +
      '</div>' +
      '<input class="input" type="search" placeholder="Search enquiries" data-search="enquiry" value="' + esc(state.enquiryQuery) + '" aria-label="Search enquiries">' +
      '</div>';

    if (list.length) {
      html += '<div class="table-wrap"><table class="data"><thead><tr><th>Received</th><th>Name</th><th>Contact</th><th>Service</th><th>Location</th><th>Message</th><th>Status</th><th></th></tr></thead><tbody>' +
        list.map(function (e) {
          return '<tr>' +
            '<td>' + esc(formatDateTime(e.createdAt)) + '</td>' +
            '<td><span class="cell-title">' + esc(e.name) + '</span><span class="cell-sub">' + esc(e.company || '') + '</span></td>' +
            '<td><span class="cell-sub">' + esc(e.phone || '') + '</span><span class="cell-sub">' + esc(e.email || '') + '</span></td>' +
            '<td>' + esc(e.service || '—') + '</td>' +
            '<td>' + esc(e.location || '—') + '</td>' +
            '<td><span class="cell-sub">' + esc(truncate(e.message, 70)) + '</span></td>' +
            '<td><span class="' + statusClass(e.status) + '">' + esc(e.status) + '</span></td>' +
            '<td class="row-actions"><button class="btn btn--outline btn--sm" type="button" data-open-enquiry="' + esc(e.id) + '">Open</button></td>' +
          '</tr>';
        }).join('') +
        '</tbody></table></div>';
    } else {
      html += '<div class="empty"><h3>No enquiries match</h3><p>' +
        (d.enquiries.length ? 'Try a different status or search term.' : 'Messages submitted through the contact form will appear here.') + '</p></div>';
    }
    html += '</div>';
    viewContent.innerHTML = html;
  }

  function openEnquiry(id) {
    var e = state.data.enquiries.filter(function (item) { return item.id === id; })[0];
    if (!e) return;
    var form = $('#enquiryForm');
    form.dataset.id = e.id;
    $('#enquiryTitle').textContent = 'Enquiry from ' + (e.name || 'visitor');

    function row(label, value) {
      return '<dt>' + esc(label) + '</dt><dd>' + value + '</dd>';
    }
    var phone = e.phone ? '<a href="tel:' + esc(e.phone.replace(/[^\d+]/g, '')) + '">' + esc(e.phone) + '</a>' : '—';
    var email = e.email ? '<a href="mailto:' + esc(e.email) + '">' + esc(e.email) + '</a>' : '—';

    form.innerHTML =
      '<dl class="detail-grid">' +
        row('Reference', esc(e.id)) +
        row('Received', esc(formatDateTime(e.createdAt))) +
        row('Name', esc(e.name)) +
        row('Company', esc(e.company || '—')) +
        row('Phone', phone) +
        row('Email', email) +
        row('Service', esc(e.service || '—')) +
        row('Location', esc(e.location || '—')) +
        row('Message', esc(e.message)) +
      '</dl>' +
      '<div class="form-grid">' +
        '<div class="field"><label for="enq_status">Status</label><select id="enq_status" name="status">' +
          ENQUIRY_STATUSES.map(function (s) { return '<option value="' + esc(s) + '"' + (s === e.status ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="field field--full"><label for="enq_notes">Internal notes</label>' +
          '<textarea id="enq_notes" name="notes" rows="4" placeholder="Site visit planned, quotation sent, follow-up date…">' + esc(e.notes || '') + '</textarea>' +
          '<span class="hint">Notes are private and are not shown on the website.</span></div>' +
      '</div>' +
      '<div id="enquiryError" class="form-status"></div>';

    openModal('enquiryModal');
  }

  /* ------------------------------------------------------------------ */
  /* collections                                                         */
  /* ------------------------------------------------------------------ */

  function thumb(image) {
    return image ? '<img class="thumb" src="' + esc(image) + '" alt="">' : '<span class="thumb"></span>';
  }

  function rowActions(collection, id) {
    return '<div class="row-actions">' +
      '<button class="icon-btn" type="button" title="Edit" aria-label="Edit" data-edit="' + collection + ':' + esc(id) + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>' +
      '</button>' +
      '<button class="icon-btn icon-btn--danger" type="button" title="Delete" aria-label="Delete" data-delete="' + collection + ':' + esc(id) + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>' +
      '</button></div>';
  }

  function collectionRow(collection, item) {
    if (collection === 'projects') {
      return '<tr>' +
        '<td>' + thumb(item.image) + '</td>' +
        '<td><span class="cell-title">' + esc(item.title) + '</span><span class="cell-sub">' + esc(item.summary) + '</span></td>' +
        '<td>' + esc(item.category) + '</td>' +
        '<td>' + esc(item.location || '—') + '</td>' +
        '<td><div class="tags">' +
          (item.featured ? '<span class="tag tag--green">Home page</span>' : '') +
          (item.published === false ? '<span class="tag tag--slate">Hidden</span>' : '<span class="tag tag--slate">Visible</span>') +
          (item.placeholder ? '<span class="tag">Placeholder</span>' : '') +
        '</div></td>' +
        '<td>' + rowActions(collection, item.id) + '</td></tr>';
    }
    if (collection === 'posts') {
      return '<tr>' +
        '<td>' + thumb(item.image) + '</td>' +
        '<td><span class="cell-title">' + esc(item.title) + '</span><span class="cell-sub">' + esc(item.excerpt) + '</span></td>' +
        '<td>' + esc(item.category) + '</td>' +
        '<td>' + esc(formatDate(item.publishedAt)) + '</td>' +
        '<td><div class="tags">' +
          (item.status === 'Draft' ? '<span class="tag tag--slate">Draft</span>' : '<span class="tag tag--green">Published</span>') +
          (item.placeholder ? '<span class="tag">Placeholder</span>' : '') +
        '</div></td>' +
        '<td>' + rowActions(collection, item.id) + '</td></tr>';
    }
    if (collection === 'testimonials') {
      return '<tr>' +
        '<td><span class="cell-title">' + esc(item.name || item.role || 'Client') + '</span><span class="cell-sub">' + esc([item.role, item.organization].filter(Boolean).join(' · ')) + '</span></td>' +
        '<td>' + esc(item.service || '—') + '</td>' +
        '<td>' + esc(item.location || '—') + '</td>' +
        '<td><span class="cell-sub">' + esc(truncate(item.quote, 90)) + '</span></td>' +
        '<td>' + (item.placeholder ? '<span class="tag">Placeholder</span>' : '') + '</td>' +
        '<td>' + rowActions(collection, item.id) + '</td></tr>';
    }
    return '<tr>' +
      '<td><span class="cell-title">' + esc(item.question) + '</span><span class="cell-sub">' + esc(truncate(item.answer, 110)) + '</span></td>' +
      '<td>' + esc(item.category || '—') + '</td>' +
      '<td>' + esc(item.sort) + '</td>' +
      '<td>' + rowActions(collection, item.id) + '</td></tr>';
  }

  function collectionHead(collection) {
    if (collection === 'projects') return ['Image', 'Project', 'Category', 'Location', 'Status', ''];
    if (collection === 'posts') return ['Image', 'Article', 'Category', 'Date', 'Status', ''];
    if (collection === 'testimonials') return ['Client', 'Service', 'Location', 'Quote', '', ''];
    return ['Question', 'Topic', 'Order', ''];
  }

  function renderCollection(view) {
    var collection = view.collection;
    var items = state.data[collection] || [];
    var q = state.collectionQuery.toLowerCase();
    var list = items.filter(function (item) {
      if (!q) return true;
      return Object.keys(item).map(function (k) { return String(item[k] || ''); }).join(' ').toLowerCase().indexOf(q) !== -1;
    });

    var html = '<div class="panel"><div class="panel__head">' +
      '<div class="muted">' + items.length + ' ' + (items.length === 1 ? 'entry' : 'entries') + '</div>' +
      '<input class="input" type="search" placeholder="Search ' + esc(view.title.toLowerCase()) + '" data-search="collection" value="' + esc(state.collectionQuery) + '" aria-label="Search">' +
      '</div>';

    if (list.length) {
      html += '<div class="table-wrap"><table class="data"><thead><tr>' +
        collectionHead(collection).map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') +
        '</tr></thead><tbody>' + list.map(function (item) { return collectionRow(collection, item); }).join('') + '</tbody></table></div>';
    } else {
      html += '<div class="empty"><h3>Nothing here yet</h3><p>Use the "' + esc(view.addLabel) + '" button to add your first entry.</p></div>';
    }
    html += '</div>';
    viewContent.innerHTML = html;
  }

  /* ------------------------------------------------------------------ */
  /* editor                                                              */
  /* ------------------------------------------------------------------ */

  function fieldHtml(field, value) {
    var id = 'f_' + field.name;
    var label = esc(field.label) + (field.required ? ' <span class="req">*</span>' : '');
    var wrap = '<div class="field' + (field.full ? ' field--full' : '') + '">';
    var hint = field.hint ? '<span class="hint">' + esc(field.hint) + '</span>' : '';

    if (field.type === 'checkbox') {
      return '<div class="' + (field.full ? 'field--full' : '') + '"><label class="check"><input type="checkbox" id="' + id + '" name="' + field.name + '"' + (value ? ' checked' : '') + '><span>' + esc(field.label) + '</span></label></div>';
    }
    if (field.type === 'textarea') {
      return wrap + '<label for="' + id + '">' + label + '</label><textarea id="' + id + '" name="' + field.name + '" rows="' + (field.rows || 4) + '"' + (field.required ? ' required' : '') + '>' + esc(value || '') + '</textarea>' + hint + '</div>';
    }
    if (field.type === 'select') {
      return wrap + '<label for="' + id + '">' + label + '</label><select id="' + id + '" name="' + field.name + '">' +
        field.options.map(function (opt) {
          return '<option value="' + esc(opt) + '"' + (opt === value ? ' selected' : '') + '>' + esc(opt) + '</option>';
        }).join('') + '</select></div>';
    }
    if (field.type === 'image') {
      return wrap + '<label for="' + id + '">' + label + '</label>' +
        '<div class="image-field"><input id="' + id + '" name="' + field.name + '" type="text" value="' + esc(value || '') + '" placeholder="images/example.jpg">' +
        '<label class="btn btn--outline btn--sm">Upload<input type="file" accept="image/jpeg,image/png,image/webp" data-upload hidden></label></div>' +
        '<div class="image-preview">' + (value ? '<img src="' + esc(value) + '" alt="">' : '') + '</div>' +
        '<span class="hint">Upload a JPG, PNG or WebP image, or paste a path. Recommended: landscape 16:9, under 2 MB.</span></div>';
    }
    var type = field.type === 'number' ? 'number' : (field.type === 'date' ? 'date' : 'text');
    return wrap + '<label for="' + id + '">' + label + '</label><input id="' + id + '" name="' + field.name + '" type="' + type + '" value="' + esc(value === undefined || value === null ? '' : value) + '"' +
      (field.placeholder ? ' placeholder="' + esc(field.placeholder) + '"' : '') + (field.required ? ' required' : '') + '>' + hint + '</div>';
  }

  function openEditor(collection, item) {
    var schema = SCHEMAS[collection];
    var view = Object.keys(VIEWS).map(function (k) { return VIEWS[k]; }).filter(function (v) { return v.collection === collection; })[0];
    var defaults = { projects: { category: 'HVAC', published: true, sort: 100 }, posts: { category: 'HVAC', status: 'Published', author: 'Rocklegs Engineering', publishedAt: today() }, testimonials: { rating: 5, sort: 100 }, faqs: { category: 'General', sort: 100 } };
    var data = item || defaults[collection] || {};
    var form = $('#editorForm');
    form.dataset.collection = collection;
    form.dataset.id = item ? item.id : '';
    $('#editorTitle').textContent = (item ? 'Edit ' : 'Add ') + (view ? view.singular : 'entry');
    form.innerHTML = '<div class="form-grid">' + schema.map(function (f) { return fieldHtml(f, data[f.name]); }).join('') + '</div>' +
      '<div id="editorError" class="form-status"></div>';
    openModal('editorModal');
  }

  function collect(form, schema) {
    var out = {};
    schema.forEach(function (field) {
      var el = form.elements[field.name];
      if (!el) return;
      if (field.type === 'checkbox') out[field.name] = el.checked;
      else if (field.type === 'number') out[field.name] = el.value === '' ? '' : Number(el.value);
      else out[field.name] = el.value.trim();
    });
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* settings                                                            */
  /* ------------------------------------------------------------------ */

  function renderSettings() {
    var s = state.data.settings || {};
    function renderFields(fields) {
      return fields.map(function (f) {
        var full = f.type === 'textarea' || f.name === 'address' || f.name === 'email' || f.name === 'serviceAreas' || f.name === 'enquiryWebhookUrl';
        if (f.type === 'textarea') {
          return '<div class="field field--full"><label for="s_' + f.name + '">' + esc(f.label) + '</label><textarea id="s_' + f.name + '" name="' + f.name + '" rows="' + (f.rows || 2) + '">' + esc(s[f.name] || '') + '</textarea></div>';
        }
        return '<div class="field' + (full ? ' field--full' : '') + '"><label for="s_' + f.name + '">' + esc(f.label) + '</label>' +
          '<input id="s_' + f.name + '" name="' + f.name + '" type="' + (f.type || 'text') + '" value="' + esc(s[f.name] || '') + '">' +
          (f.hint ? '<span class="hint">' + esc(f.hint) + '</span>' : '') + '</div>';
      }).join('');
    }
    var html = '<div class="settings-grid">' +
      '<div class="panel"><div class="panel__head"><h2>Company details &amp; analytics</h2></div><div class="panel__body">' +
        '<form id="settingsForm"><div class="form-grid">' +
          renderFields(SETTINGS_FIELDS) +
        '</div><button class="btn btn--primary" type="submit">Save company details</button><div id="settingsStatus" class="form-status"></div></form>' +
      '</div></div>' +
      '<div>' +
        '<div class="panel" style="margin-bottom:20px"><div class="panel__head"><h2>Lead alerts &amp; integrations</h2></div><div class="panel__body">' +
          '<form id="integrationsForm"><div class="form-grid">' +
            renderFields(INTEGRATION_FIELDS) +
          '</div>' +
          '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
            '<button class="btn btn--primary" type="submit">Save integrations</button>' +
            '<button class="btn btn--outline" type="button" id="testNotificationBtn">Send test alert</button>' +
          '</div>' +
          '<div id="integrationsStatus" class="form-status"></div></form>' +
        '</div></div>' +
        '<div class="panel"><div class="panel__head"><h2>Change password</h2></div><div class="panel__body">' +
          '<form id="passwordForm">' +
            '<div class="field"><label for="pw_current">Current password</label><input id="pw_current" name="current" type="password" autocomplete="current-password" required></div>' +
            '<div class="field"><label for="pw_next">New password</label><input id="pw_next" name="next" type="password" autocomplete="new-password" minlength="8" required><span class="hint">At least 8 characters.</span></div>' +
            '<div class="field"><label for="pw_confirm">Confirm new password</label><input id="pw_confirm" name="confirm" type="password" autocomplete="new-password" required></div>' +
            '<button class="btn btn--primary" type="submit">Update password</button><div id="passwordStatus" class="form-status"></div>' +
          '</form></div></div>' +
        '<div class="notice notice--info"><div><h3>How content updates work</h3><p>Changes saved here appear on the website immediately. Testimonials appear on Projects and FAQs appear on Contact.</p></div></div>' +
      '</div></div>';
    viewContent.innerHTML = html;
  }

  /* ------------------------------------------------------------------ */
  /* modals                                                              */
  /* ------------------------------------------------------------------ */

  var lastFocused = null;

  function openModal(id) {
    var modal = document.getElementById(id);
    if (!modal) return;
    lastFocused = document.activeElement;
    modal.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    var first = modal.querySelector('input, select, textarea, button:not([data-close])');
    if (first) first.focus();
  }

  function closeModal() {
    $$('.modal.is-open').forEach(function (modal) { modal.classList.remove('is-open'); });
    document.body.style.overflow = '';
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  }

  /* ------------------------------------------------------------------ */
  /* events                                                              */
  /* ------------------------------------------------------------------ */

  /* The dashboard can be viewed inside an embedded preview that blocks native
     form submission (a sandboxed iframe without allow-forms), which stops the
     submit event from firing. Intercept clicks on submit buttons, validate, and
     dispatch a submit event so the form handlers below still run. */
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest
      ? e.target.closest('button[type="submit"], input[type="submit"]')
      : null;
    if (!btn) return;
    var form = btn.form;
    if (!form) return;
    e.preventDefault();
    if (typeof form.checkValidity === 'function' && !form.checkValidity()) {
      if (typeof form.reportValidity === 'function') form.reportValidity();
      return;
    }
    var event;
    if (typeof Event === 'function') {
      event = new Event('submit', { bubbles: true, cancelable: true });
    } else {
      event = document.createEvent('Event');
      event.initEvent('submit', true, true);
    }
    form.dispatchEvent(event);
  }, true);

  document.addEventListener('click', function (e) {
    var target = e.target.closest ? e.target : null;
    if (!target) return;

    if (target.closest('[data-close]')) { closeModal(); return; }

    var viewBtn = target.closest('[data-view]');
    if (viewBtn) { go(viewBtn.getAttribute('data-view')); return; }

    var goto = target.closest('[data-goto]');
    if (goto) { go(goto.getAttribute('data-goto')); return; }

    var add = target.closest('[data-add]');
    if (add) { openEditor(add.getAttribute('data-add'), null); return; }

    var edit = target.closest('[data-edit]');
    if (edit) {
      var parts = edit.getAttribute('data-edit').split(':');
      var item = (state.data[parts[0]] || []).filter(function (x) { return x.id === parts[1]; })[0];
      if (item) openEditor(parts[0], item);
      return;
    }

    var del = target.closest('[data-delete]');
    if (del) {
      var dp = del.getAttribute('data-delete').split(':');
      if (window.confirm('Delete this entry permanently?')) {
        api('DELETE', 'api/admin/delete/' + dp[0] + '/' + encodeURIComponent(dp[1]))
          .then(function () { toast('Entry deleted'); return refresh(); })
          .catch(function (err) { toast(err.message, true); });
      }
      return;
    }

    var open = target.closest('[data-open-enquiry]');
    if (open) { openEnquiry(open.getAttribute('data-open-enquiry')); return; }

    var statusFilter = target.closest('[data-status-filter]');
    if (statusFilter) {
      state.enquiryStatus = statusFilter.getAttribute('data-status-filter');
      renderEnquiries();
      return;
    }

    if (target.id === 'testNotificationBtn') {
      var intStatus = $('#integrationsStatus');
      api('POST', 'api/admin/test-notification', {})
        .then(function (res) {
          var msg = 'Test alert dispatched via: ' + (res.channels || []).join(', ') + '.';
          if (intStatus) { intStatus.className = 'form-status form-status--ok is-visible'; intStatus.textContent = msg; }
          toast('Test alert sent');
        })
        .catch(function (err) {
          if (intStatus) { intStatus.className = 'form-status form-status--err is-visible'; intStatus.textContent = err.message; }
          toast(err.message, true);
        });
      return;
    }

    if (target.id === 'logoutBtn') {
      api('POST', 'api/admin/logout')
        .catch(function () { /* the session is dropped locally either way */ })
        .then(function () { setToken(''); showLogin(); });
    }

    var exportBtn = target.closest('[data-export]');
    if (exportBtn) {
      fetch('api/admin/export', { credentials: 'same-origin', headers: authHeaders() })
        .then(function (res) {
          if (!res.ok) throw new Error('The export could not be downloaded. Please sign in again.');
          return res.blob();
        })
        .then(function (blob) {
          var url = URL.createObjectURL(blob);
          var link = document.createElement('a');
          link.href = url;
          link.download = 'rocklegs-enquiries.csv';
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        })
        .catch(function (err) { toast(err.message, true); });
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeModal();
  });

  /* search inputs (re-rendered on every keystroke, so use delegation) */
  viewContent.addEventListener('input', function (e) {
    var input = e.target.closest('[data-search]');
    if (!input) return;
    var kind = input.getAttribute('data-search');
    if (kind === 'enquiry') {
      state.enquiryQuery = input.value;
      var pos = input.selectionStart;
      renderEnquiries();
      var again = viewContent.querySelector('[data-search="enquiry"]');
      if (again) { again.focus(); again.setSelectionRange(pos, pos); }
    } else {
      state.collectionQuery = input.value;
      var position = input.selectionStart;
      renderCollection(VIEWS[state.view]);
      var el = viewContent.querySelector('[data-search="collection"]');
      if (el) { el.focus(); el.setSelectionRange(position, position); }
    }
  });

  /* editor submit */
  $('#editorForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var form = e.currentTarget;
    var collection = form.dataset.collection;
    var schema = SCHEMAS[collection];
    var payload = collect(form, schema);
    if (form.dataset.id) payload.id = form.dataset.id;
    var errorEl = $('#editorError');
    errorEl.className = 'form-status';

    api('POST', 'api/admin/save/' + collection, payload)
      .then(function () {
        closeModal();
        toast('Saved');
        return refresh();
      })
      .catch(function (err) {
        errorEl.className = 'form-status form-status--err is-visible';
        errorEl.textContent = err.message;
      });
  });

  /* image upload inside the editor */
  $('#editorForm').addEventListener('change', function (e) {
    var input = e.target.closest('[data-upload]');
    if (!input || !input.files || !input.files[0]) return;
    var file = input.files[0];
    if (file.size > 4 * 1024 * 1024) {
      toast('Please choose an image smaller than 4 MB.', true);
      input.value = '';
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      api('POST', 'api/admin/upload', { name: file.name, dataUrl: reader.result })
        .then(function (res) {
          var target = $('#f_image');
          if (target) {
            target.value = res.url;
            var preview = $('#editorForm .image-preview');
            if (preview) preview.innerHTML = '<img src="' + esc(res.url) + '" alt="">';
          }
          toast('Image uploaded');
        })
        .catch(function (err) { toast(err.message, true); });
    };
    reader.readAsDataURL(file);
  });

  /* enquiry detail submit / delete */
  $('#enquiryForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var form = e.currentTarget;
    var id = form.dataset.id;
    var payload = { status: form.elements.status.value, notes: form.elements.notes.value };
    api('POST', 'api/admin/enquiry/' + encodeURIComponent(id), payload)
      .then(function () { closeModal(); toast('Enquiry updated'); return refresh(); })
      .catch(function (err) {
        var el = $('#enquiryError');
        if (el) { el.className = 'form-status form-status--err is-visible'; el.textContent = err.message; }
      });
  });

  $('#enquiryDeleteBtn').addEventListener('click', function () {
    var id = $('#enquiryForm').dataset.id;
    if (!id || !window.confirm('Delete this enquiry permanently?')) return;
    api('DELETE', 'api/admin/enquiry/' + encodeURIComponent(id))
      .then(function () { closeModal(); toast('Enquiry deleted'); return refresh(); })
      .catch(function (err) { toast(err.message, true); });
  });

  /* settings forms */
  viewContent.addEventListener('submit', function (e) {
    if (e.target.id === 'settingsForm') {
      e.preventDefault();
      var form = e.target;
      var payload = {};
      SETTINGS_FIELDS.forEach(function (f) { payload[f.name] = form.elements[f.name].value.trim(); });
      var status = $('#settingsStatus');
      api('POST', 'api/admin/settings', { settings: payload })
        .then(function () {
          status.className = 'form-status form-status--ok is-visible';
          status.textContent = 'Company details saved.';
          toast('Settings saved');
          return loadData();
        })
        .catch(function (err) {
          status.className = 'form-status form-status--err is-visible';
          status.textContent = err.message;
        });
    }
    if (e.target.id === 'integrationsForm') {
      e.preventDefault();
      var iForm = e.target;
      var iPayload = {};
      INTEGRATION_FIELDS.forEach(function (f) { iPayload[f.name] = iForm.elements[f.name].value.trim(); });
      var iStatus = $('#integrationsStatus');
      api('POST', 'api/admin/settings', { settings: iPayload })
        .then(function () {
          iStatus.className = 'form-status form-status--ok is-visible';
          iStatus.textContent = 'Integration settings saved.';
          toast('Integrations saved');
          return loadData();
        })
        .catch(function (err) {
          iStatus.className = 'form-status form-status--err is-visible';
          iStatus.textContent = err.message;
        });
    }
    if (e.target.id === 'passwordForm') {
      e.preventDefault();
      var pwForm = e.target;
      var pwStatus = $('#passwordStatus');
      if (pwForm.elements.next.value !== pwForm.elements.confirm.value) {
        pwStatus.className = 'form-status form-status--err is-visible';
        pwStatus.textContent = 'The new passwords do not match.';
        return;
      }
      api('POST', 'api/admin/password', { current: pwForm.elements.current.value, next: pwForm.elements.next.value })
        .then(function () {
          pwStatus.className = 'form-status form-status--ok is-visible';
          pwStatus.textContent = 'Password updated.';
          pwForm.reset();
          toast('Password updated');
        })
        .catch(function (err) {
          pwStatus.className = 'form-status form-status--err is-visible';
          pwStatus.textContent = err.message;
        });
    }
  });

  /* login */
  $('#loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var err = $('#loginError');
    err.className = 'form-status';
    api('POST', 'api/admin/login', { password: $('#loginPassword').value })
      .then(function (res) { setToken(res.token); return loadData(); })
      .then(function () { showApp(); render(); })
      .catch(function (error) {
        err.className = 'form-status form-status--err is-visible';
        err.textContent = error.message;
      });
  });

  /* boot */
  api('GET', 'api/admin/me')
    .then(function (res) {
      if (!res.authenticated) { setToken(''); return showLogin(); }
      return loadData().then(function () { showApp(); render(); });
    })
    .catch(showLogin);
})();
