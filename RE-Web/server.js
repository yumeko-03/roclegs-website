#!/usr/bin/env node
'use strict';

/**
 * Rocklegs Engineering - website server
 * Zero-dependency Node.js server:
 *   - serves the static site from ./public
 *   - exposes a small JSON API for site content and enquiries
 *   - provides an authenticated admin API used by /admin
 *
 * Start:  node server.js           (PORT=3000 by default)
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SEED_FILE = path.join(DATA_DIR, 'seed.json');
const UPLOAD_DIR = path.join(PUBLIC_DIR, 'uploads');

const DEFAULT_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Rocklegs@2026';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const MAX_BODY_BYTES = 6 * 1024 * 1024;

const COLLECTIONS = ['projects', 'posts', 'testimonials', 'faqs'];
const PROJECT_CATEGORIES = ['HVAC', 'Refrigeration', 'Water & RO', 'Electrical'];
const POST_CATEGORIES = ['HVAC', 'Refrigeration', 'Water & RO', 'Electrical', 'Company'];
const ENQUIRY_STATUSES = ['New', 'In Progress', 'Quoted', 'Closed'];
const SETTING_KEYS = [
  'companyName', 'tagline', 'phone', 'phoneHref', 'email', 'address', 'city',
  'gstin', 'pan', 'signatory', 'legalName', 'serviceAreas', 'hours', 'mapUrl', 'siteUrl',
  'whatsapp', 'ga4Id'
];
const INTEGRATION_KEYS = [
  'telegramBotToken', 'telegramChatId', 'resendApiKey',
  'enquiryToEmail', 'enquiryFromEmail', 'enquiryWebhookUrl'
];

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function clean(value, max = 2000) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\u0000/g, '').trim().slice(0, max);
}

function cleanList(value, max = 20, itemMax = 300) {
  if (Array.isArray(value)) return value.map((v) => clean(v, itemMax)).filter(Boolean).slice(0, max);
  if (typeof value === 'string') {
    return value.split('\n').map((v) => clean(v, itemMax)).filter(Boolean).slice(0, max);
  }
  return [];
}

function slugify(text) {
  return clean(text, 140)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'item';
}

function newId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

function hashPassword(password, salt) {
  const useSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, useSalt, 64).toString('hex');
  return { salt: useSalt, hash };
}

function verifyPassword(password, record) {
  if (!record || !record.salt || !record.hash) return false;
  const hash = crypto.scryptSync(password, record.salt, 64);
  const known = Buffer.from(record.hash, 'hex');
  return hash.length === known.length && crypto.timingSafeEqual(hash, known);
}

/* ------------------------------------------------------------------ */
/* database (JSON file)                                                */
/* ------------------------------------------------------------------ */

let db = null;

function saveDb() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

function loadDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

  if (fs.existsSync(DB_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (parsed && parsed.settings && Array.isArray(parsed.projects)) {
        parsed.enquiries = Array.isArray(parsed.enquiries) ? parsed.enquiries : [];
        for (const key of COLLECTIONS) parsed[key] = Array.isArray(parsed[key]) ? parsed[key] : [];
        if (!parsed.admin || !parsed.admin.password) {
          parsed.admin = { password: hashPassword(DEFAULT_ADMIN_PASSWORD) };
        }
        parsed.sessions = parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {};
        return parsed;
      }
    } catch (err) {
      console.error('data/db.json could not be read, re-seeding from data/seed.json:', err.message);
    }
  }

  const seed = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
  return {
    settings: seed.settings,
    projects: seed.projects || [],
    posts: seed.posts || [],
    testimonials: seed.testimonials || [],
    faqs: seed.faqs || [],
    enquiries: [],
    admin: { password: hashPassword(DEFAULT_ADMIN_PASSWORD) },
    sessions: {}
  };
}

function publicSettings() {
  const out = {};
  for (const key of SETTING_KEYS) out[key] = db.settings[key] || '';
  if (!out.whatsapp) {
    out.whatsapp = (db.settings.phoneHref || db.settings.phone || '').replace(/[^\d]/g, '');
  }
  return out;
}

function adminSettings() {
  const out = publicSettings();
  for (const key of INTEGRATION_KEYS) out[key] = db.settings[key] || '';
  return out;
}

function sortBy(arr, key, dir = 'asc') {
  return arr.slice().sort((a, b) => {
    const av = a[key];
    const bv = b[key];
    if (av === bv) return 0;
    if (av === undefined || av === null || av === '') return 1;
    if (bv === undefined || bv === null || bv === '') return -1;
    return (av < bv ? -1 : 1) * (dir === 'asc' ? 1 : -1);
  });
}

function publicContent() {
  return {
    settings: publicSettings(),
    projects: sortBy(db.projects.filter((p) => p.published !== false), 'sort'),
    posts: sortBy(db.posts.filter((p) => p.status !== 'Draft'), 'publishedAt', 'desc'),
    testimonials: sortBy(db.testimonials, 'sort'),
    faqs: sortBy(db.faqs, 'sort')
  };
}

/* ------------------------------------------------------------------ */
/* http helpers                                                        */
/* ------------------------------------------------------------------ */

/* CORS for the JSON API.
   The site can be viewed inside an embedded preview, where the page origin may be a
   different site or an opaque "null" origin. Credentials (cookies) are only allowed when
   the origin matches the host, so cross-site pages can never act as the signed-in admin. */
function corsHeaders(req) {
  const origin = req.headers.origin;
  if (!origin) return {};
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  let originHost = '';
  try { originHost = new URL(origin).host.toLowerCase(); } catch (err) { originHost = ''; }
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Max-Age': '600'
  };
  if (originHost && host && originHost === host) headers['Access-Control-Allow-Credentials'] = 'true';
  return headers;
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(res.corsHeaders || {}),
    ...extraHeaders
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function clientIp(req) {
  return (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || 'unknown';
}

function sessionCookie(req, token, maxAge) {
  const secure = (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' ? '; Secure' : '';
  return `rl_admin=${token}; HttpOnly; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

function xmlEscape(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* sessions                                                            */
/* ------------------------------------------------------------------ */

const loginFailures = new Map();
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_FAILURES = 8;

function loginBlocked(ip) {
  const entry = loginFailures.get(ip);
  if (!entry) return false;
  if (entry.reset < Date.now()) {
    loginFailures.delete(ip);
    return false;
  }
  return entry.count >= LOGIN_MAX_FAILURES;
}

function recordLoginFailure(ip) {
  const now = Date.now();
  const entry = loginFailures.get(ip);
  if (!entry || entry.reset < now) loginFailures.set(ip, { count: 1, reset: now + LOGIN_WINDOW_MS });
  else entry.count += 1;
}

const sessions = new Map();

/* Sessions are kept in memory for speed but mirrored to db.sessions so a
   server restart does not silently sign the admin out. */
function persistSessions() {
  const stored = {};
  for (const [token, session] of sessions) stored[token] = session.expires;
  db.sessions = stored;
  saveDb();
}

function getSession(req) {
  const cookies = parseCookies(req);
  const bearer = /^Bearer\s+([A-Za-z0-9._-]+)$/.exec(req.headers.authorization || '');
  // The bearer token is the primary credential: it also works when the site is viewed in an
  // embedded preview, where the browser will not send the session cookie.
  const token = bearer ? bearer[1] : cookies.rl_admin;
  if (!token) return null;
  let session = sessions.get(token);
  if (!session && db.sessions && typeof db.sessions[token] === 'number') {
    session = { expires: db.sessions[token] };
    sessions.set(token, session);
  }
  if (!session) return null;
  if (session.expires < Date.now()) {
    sessions.delete(token);
    if (db.sessions) delete db.sessions[token];
    return null;
  }
  return { token, ...session };
}

function requireAuth(req, res) {
  const session = getSession(req);
  if (!session) {
    sendJson(res, 401, { error: 'Please sign in to the admin dashboard.' });
    return null;
  }
  session.expires = Date.now() + SESSION_TTL_MS;
  return session;
}

/* ------------------------------------------------------------------ */
/* content validation                                                  */
/* ------------------------------------------------------------------ */

function estimateReadTime(content) {
  const words = clean(content, 20000).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

function normalizeProject(input, existing) {
  const base = existing || {};
  const title = clean(input.title, 160) || base.title;
  if (!title) throw Object.assign(new Error('Project title is required'), { status: 400 });
  const category = PROJECT_CATEGORIES.includes(input.category) ? input.category : (base.category || 'HVAC');
  const scope = input.scope !== undefined ? cleanList(input.scope, 16, 220) : (base.scope || []);
  return {
    id: base.id || input.id || newId('prj'),
    title,
    category,
    location: clean(input.location, 120) || base.location || '',
    summary: clean(input.summary, 400) || base.summary || '',
    description: clean(input.description, 3000) || base.description || '',
    scope,
    image: clean(input.image, 500) || base.image || '',
    featured: input.featured === undefined ? !!base.featured : !!input.featured,
    published: input.published === undefined ? base.published !== false : !!input.published,
    placeholder: input.placeholder === undefined ? !!base.placeholder : !!input.placeholder,
    sort: Number.isFinite(Number(input.sort)) ? Number(input.sort) : (base.sort || 100),
    createdAt: base.createdAt || new Date().toISOString()
  };
}

function normalizePost(input, existing) {
  const base = existing || {};
  const title = clean(input.title, 200) || base.title;
  if (!title) throw Object.assign(new Error('Post title is required'), { status: 400 });
  const content = input.content !== undefined ? clean(input.content, 30000) : (base.content || '');
  const status = input.status === 'Draft' ? 'Draft' : (input.status === 'Published' ? 'Published' : (base.status || 'Published'));
  const category = POST_CATEGORIES.includes(input.category) ? input.category : (base.category || 'Company');
  let slug = slugify(input.slug || base.slug || title);
  const clash = db.posts.find((p) => p.slug === slug && p.id !== base.id);
  if (clash) slug = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
  const publishedAt = clean(input.publishedAt, 40) || base.publishedAt || new Date().toISOString().slice(0, 10);
  return {
    id: base.id || input.id || newId('post'),
    title,
    slug,
    category,
    excerpt: clean(input.excerpt, 500) || base.excerpt || '',
    content,
    image: clean(input.image, 500) || base.image || '',
    author: clean(input.author, 120) || base.author || 'Rocklegs Engineering',
    status,
    publishedAt,
    readTime: estimateReadTime(content),
    placeholder: input.placeholder === undefined ? !!base.placeholder : !!input.placeholder,
    createdAt: base.createdAt || new Date().toISOString()
  };
}

function normalizeTestimonial(input, existing) {
  const base = existing || {};
  const quote = clean(input.quote, 1200) || base.quote;
  if (!quote) throw Object.assign(new Error('Testimonial text is required'), { status: 400 });
  const rating = Math.min(5, Math.max(1, Number(input.rating) || base.rating || 5));
  return {
    id: base.id || input.id || newId('tst'),
    quote,
    name: clean(input.name, 120) || base.name || '',
    role: clean(input.role, 140) || base.role || '',
    organization: clean(input.organization, 160) || base.organization || '',
    location: clean(input.location, 120) || base.location || '',
    service: clean(input.service, 120) || base.service || '',
    rating,
    placeholder: input.placeholder === undefined ? !!base.placeholder : !!input.placeholder,
    sort: Number.isFinite(Number(input.sort)) ? Number(input.sort) : (base.sort || 100),
    createdAt: base.createdAt || new Date().toISOString()
  };
}

function normalizeFaq(input, existing) {
  const base = existing || {};
  const question = clean(input.question, 300) || base.question;
  if (!question) throw Object.assign(new Error('Question is required'), { status: 400 });
  const answer = clean(input.answer, 4000) || base.answer || '';
  return {
    id: base.id || input.id || newId('faq'),
    question,
    answer,
    category: clean(input.category, 80) || base.category || 'General',
    sort: Number.isFinite(Number(input.sort)) ? Number(input.sort) : (base.sort || 100),
    createdAt: base.createdAt || new Date().toISOString()
  };
}

const NORMALIZERS = {
  projects: normalizeProject,
  posts: normalizePost,
  testimonials: normalizeTestimonial,
  faqs: normalizeFaq
};

/* ------------------------------------------------------------------ */
/* rate limiting for the public enquiry form                           */
/* ------------------------------------------------------------------ */

const enquiryHits = new Map();
const ENQUIRY_WINDOW_MS = 15 * 60 * 1000;
const ENQUIRY_MAX = 8;

function enquiryAllowed(ip) {
  const now = Date.now();
  const entry = enquiryHits.get(ip);
  if (!entry || entry.reset < now) {
    enquiryHits.set(ip, { count: 1, reset: now + ENQUIRY_WINDOW_MS });
    return true;
  }
  entry.count += 1;
  return entry.count <= ENQUIRY_MAX;
}

/* ------------------------------------------------------------------ */
/* lead notifications (Telegram, Email via Resend, Webhook)            */
/* ------------------------------------------------------------------ */

function postJsonAsync(targetUrl, payload, headers = {}) {
  try {
    const parsed = new URL(targetUrl);
    const transport = parsed.protocol === 'http:' ? http : https;
    const body = JSON.stringify(payload);
    const req = transport.request(parsed, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        ...headers
      },
      timeout: 6000
    }, (res) => {
      res.resume();
    });
    req.on('error', (err) => console.error('Notification error:', err.message));
    req.on('timeout', () => req.destroy());
    req.write(body);
    req.end();
  } catch (err) {
    console.error('Notification setup error:', err.message);
  }
}

function notifyEnquiry(enquiry) {
  const lines = [
    `New Website Enquiry (${enquiry.id})`,
    `Name: ${enquiry.name}`,
    enquiry.company ? `Company: ${enquiry.company}` : '',
    enquiry.phone ? `Phone: ${enquiry.phone}` : '',
    enquiry.email ? `Email: ${enquiry.email}` : '',
    enquiry.service ? `Service: ${enquiry.service}` : '',
    enquiry.location ? `Location: ${enquiry.location}` : '',
    `Requirement: ${enquiry.message}`
  ].filter(Boolean);
  const text = lines.join('\n');

  const tgToken = db.settings.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN;
  const tgChat = db.settings.telegramChatId || process.env.TELEGRAM_CHAT_ID;
  if (tgToken && tgChat) {
    postJsonAsync(`https://api.telegram.org/bot${encodeURIComponent(tgToken)}/sendMessage`, {
      chat_id: tgChat,
      text
    });
  }

  const resendKey = db.settings.resendApiKey || process.env.RESEND_API_KEY;
  const toEmail = db.settings.enquiryToEmail || process.env.ENQUIRY_TO_EMAIL || db.settings.email;
  if (resendKey && toEmail) {
    postJsonAsync('https://api.resend.com/emails', {
      from: db.settings.enquiryFromEmail || process.env.ENQUIRY_FROM_EMAIL || 'Rocklegs Website <onboarding@resend.dev>',
      to: [toEmail],
      reply_to: enquiry.email || undefined,
      subject: `New Enquiry: ${enquiry.service || 'General'} — ${enquiry.name}`,
      text
    }, { Authorization: `Bearer ${resendKey}` });
  }

  const webhookUrl = db.settings.enquiryWebhookUrl || process.env.ENQUIRY_WEBHOOK_URL;
  if (webhookUrl) {
    postJsonAsync(webhookUrl, { event: 'enquiry.created', enquiry });
  }
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

async function handleApi(req, res, url) {
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method;
  const segments = pathname.split('/').filter(Boolean); // ['api', ...]

  // GET /api/health
  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, time: new Date().toISOString() });
  }

  // GET /api/content
  if (method === 'GET' && pathname === '/api/content') {
    return sendJson(res, 200, publicContent());
  }

  // POST /api/enquiries
  if (method === 'POST' && pathname === '/api/enquiries') {
    const body = await readJson(req);
    if (clean(body.website)) return sendJson(res, 200, { ok: true, id: 'ENQ-RECEIVED' }); // honeypot

    const ip = clientIp(req);
    if (!enquiryAllowed(ip)) {
      return sendJson(res, 429, { error: 'Too many submissions. Please wait a few minutes or call us directly.' });
    }

    const name = clean(body.name, 120);
    const phone = clean(body.phone, 40);
    const email = clean(body.email, 160);
    const message = clean(body.message, 4000);
    if (!name || (!phone && !email) || !message) {
      return sendJson(res, 400, { error: 'Please provide your name, a phone number or email, and your requirement.' });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendJson(res, 400, { error: 'Please enter a valid email address.' });
    }

    const enquiry = {
      id: newId('ENQ'),
      createdAt: new Date().toISOString(),
      status: 'New',
      notes: '',
      name,
      company: clean(body.company, 160),
      phone,
      email,
      service: clean(body.service, 120),
      location: clean(body.location, 160),
      message
    };
    db.enquiries.unshift(enquiry);
    saveDb();
    notifyEnquiry(enquiry);
    return sendJson(res, 201, { ok: true, id: enquiry.id });
  }

  // ---------------- admin ----------------
  if (segments[1] === 'admin') {
    const action = segments[2] || '';

    if (method === 'GET' && action === 'me') {
      return sendJson(res, 200, { authenticated: !!getSession(req) });
    }

    if (method === 'POST' && action === 'login') {
      const ip = clientIp(req);
      if (loginBlocked(ip)) {
        return sendJson(res, 429, { error: 'Too many failed attempts. Please wait 10 minutes and try again.' });
      }
      const body = await readJson(req);
      if (!verifyPassword(clean(body.password, 200), db.admin.password)) {
        recordLoginFailure(ip);
        return sendJson(res, 401, { error: 'Incorrect password.' });
      }
      loginFailures.delete(ip);
      const token = crypto.randomBytes(32).toString('hex');
      sessions.set(token, { expires: Date.now() + SESSION_TTL_MS });
      persistSessions();
      return sendJson(res, 200, { ok: true, token }, { 'Set-Cookie': sessionCookie(req, token, Math.floor(SESSION_TTL_MS / 1000)) });
    }

    if (method === 'POST' && action === 'logout') {
      const session = getSession(req);
      if (session) {
        sessions.delete(session.token);
        if (db.sessions) delete db.sessions[session.token];
        saveDb();
      }
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) });
    }

    // everything below requires authentication
    if (!requireAuth(req, res)) return;

    if (method === 'GET' && action === 'data') {
      return sendJson(res, 200, {
        settings: adminSettings(),
        projects: sortBy(db.projects, 'sort'),
        posts: sortBy(db.posts, 'publishedAt', 'desc'),
        testimonials: sortBy(db.testimonials, 'sort'),
        faqs: sortBy(db.faqs, 'sort'),
        enquiries: db.enquiries
      });
    }

    if (method === 'GET' && action === 'export') {
      const rows = [['ID', 'Received', 'Status', 'Name', 'Company', 'Phone', 'Email', 'Service', 'Location', 'Message', 'Notes']];
      for (const e of db.enquiries) {
        rows.push([e.id, e.createdAt, e.status, e.name, e.company, e.phone, e.email, e.service, e.location, e.message, e.notes]);
      }
      const csv = rows.map((r) => r.map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="rocklegs-enquiries.csv"',
        'Cache-Control': 'no-store',
        ...(res.corsHeaders || {})
      });
      return res.end('\uFEFF' + csv);
    }

    // POST /api/admin/save/:collection
    if (method === 'POST' && action === 'save' && COLLECTIONS.includes(segments[3])) {
      const collection = segments[3];
      const body = await readJson(req);
      const list = db[collection];
      const index = list.findIndex((item) => item.id === body.id);
      const existing = index >= 0 ? list[index] : null;
      const item = NORMALIZERS[collection](body, existing);
      if (index >= 0) list[index] = item; else list.unshift(item);
      saveDb();
      return sendJson(res, 200, { ok: true, item });
    }

    // DELETE /api/admin/delete/:collection/:id
    if (method === 'DELETE' && action === 'delete' && COLLECTIONS.includes(segments[3]) && segments[4]) {
      const collection = segments[3];
      const before = db[collection].length;
      db[collection] = db[collection].filter((item) => item.id !== segments[4]);
      if (db[collection].length === before) return sendJson(res, 404, { error: 'Item not found.' });
      saveDb();
      return sendJson(res, 200, { ok: true });
    }

    // POST /api/admin/enquiry/:id  (status / notes)
    if (method === 'POST' && action === 'enquiry' && segments[3]) {
      const enquiry = db.enquiries.find((e) => e.id === segments[3]);
      if (!enquiry) return sendJson(res, 404, { error: 'Enquiry not found.' });
      const body = await readJson(req);
      if (body.status !== undefined && ENQUIRY_STATUSES.includes(body.status)) enquiry.status = body.status;
      if (body.notes !== undefined) enquiry.notes = clean(body.notes, 4000);
      saveDb();
      return sendJson(res, 200, { ok: true, item: enquiry });
    }

    // DELETE /api/admin/enquiry/:id
    if (method === 'DELETE' && action === 'enquiry' && segments[3]) {
      db.enquiries = db.enquiries.filter((e) => e.id !== segments[3]);
      saveDb();
      return sendJson(res, 200, { ok: true });
    }

    // POST /api/admin/settings
    if (method === 'POST' && action === 'settings') {
      const body = await readJson(req);
      const incoming = body.settings || body;
      for (const key of SETTING_KEYS.concat(INTEGRATION_KEYS)) {
        if (incoming[key] !== undefined) db.settings[key] = clean(incoming[key], 400);
      }
      saveDb();
      return sendJson(res, 200, { ok: true, settings: adminSettings() });
    }

    // POST /api/admin/test-notification
    if (method === 'POST' && action === 'test-notification') {
      const channels = [];
      if (db.settings.telegramBotToken && db.settings.telegramChatId) channels.push('Telegram');
      if (db.settings.resendApiKey && (db.settings.enquiryToEmail || db.settings.email)) channels.push('Email (Resend)');
      if (db.settings.enquiryWebhookUrl) channels.push('Webhook');
      if (!channels.length) {
        return sendJson(res, 400, { error: 'Configure at least one integration (Telegram, Resend Email, or Webhook) and save first.' });
      }
      notifyEnquiry({
        id: 'ENQ-TEST',
        name: 'Test Lead (Admin)',
        company: db.settings.companyName || 'Rocklegs Engineering',
        phone: db.settings.phone || '+91 93046 66719',
        email: db.settings.email || '',
        service: 'HVAC & Air Conditioning',
        location: db.settings.city || 'Jamshedpur',
        message: 'This is a test notification from the Rocklegs Engineering admin dashboard.'
      });
      return sendJson(res, 200, { ok: true, channels });
    }

    // POST /api/admin/password
    if (method === 'POST' && action === 'password') {
      const body = await readJson(req);
      const current = clean(body.current, 200);
      const next = clean(body.next, 200);
      if (!verifyPassword(current, db.admin.password)) {
        return sendJson(res, 400, { error: 'Current password is incorrect.' });
      }
      if (next.length < 8) {
        return sendJson(res, 400, { error: 'New password must be at least 8 characters.' });
      }
      db.admin.password = hashPassword(next);
      saveDb();
      return sendJson(res, 200, { ok: true });
    }

    // POST /api/admin/upload  { name, dataUrl }
    if (method === 'POST' && action === 'upload') {
      const body = await readJson(req);
      const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(body.dataUrl || '');
      if (!match) return sendJson(res, 400, { error: 'Only JPG, PNG or WebP images can be uploaded.' });
      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
      if (buffer.length > 4 * 1024 * 1024) return sendJson(res, 400, { error: 'Image must be smaller than 4 MB.' });
      const base = slugify((body.name || 'image').replace(/\.[^.]+$/, '')).slice(0, 40) || 'image';
      const filename = `${base}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      fs.writeFileSync(path.join(UPLOAD_DIR, filename), buffer);
      return sendJson(res, 201, { ok: true, url: `uploads/${filename}` });
    }

    return sendJson(res, 404, { error: 'Unknown admin endpoint.' });
  }

  return sendJson(res, 404, { error: 'Unknown API endpoint.' });
}

/* ------------------------------------------------------------------ */
/* sitemap                                                             */
/* ------------------------------------------------------------------ */

function handleSitemap(req, res) {
  const proto = (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() || 'http';
  const host = req.headers.host || 'localhost';
  const base = (db.settings.siteUrl || `${proto}://${host}`).replace(/\/+$/, '');
  const today = new Date().toISOString().slice(0, 10);
  const pages = ['/', '/services', '/projects', '/about', '/contact'];

  const urls = pages.map((page) => {
    const priority = page === '/' ? '1.0' : '0.8';
    const freq = page === '/' ? 'weekly' : 'monthly';
    return `  <url><loc>${xmlEscape(base + page)}</loc><lastmod>${today}</lastmod><changefreq>${freq}</changefreq><priority>${priority}</priority></url>`;
  });

  for (const post of publicContent().posts) {
    const loc = `${base}/blog-post.html?post=${encodeURIComponent(post.slug)}`;
    urls.push(`  <url><loc>${xmlEscape(loc)}</loc><lastmod>${xmlEscape(clean(post.publishedAt, 10) || today)}</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>`);
  }

  res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
  res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
}

/* ------------------------------------------------------------------ */
/* static files                                                        */
/* ------------------------------------------------------------------ */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.webmanifest': 'application/manifest+json'
};

function serveFile(res, filePath, status, method) {
  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const isHtml = ext === '.html';
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      const notFound = path.join(PUBLIC_DIR, '404.html');
      return res.end(fs.existsSync(notFound) ? fs.readFileSync(notFound) : 'Not found');
    }
    const headers = {
      'Content-Type': type,
      'Content-Length': stat.size,
      'Cache-Control': isHtml ? 'no-cache' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff'
    };
    if (ext === '.woff2') headers['Access-Control-Allow-Origin'] = '*';
    res.writeHead(status, headers);
    if (method === 'HEAD') return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}

function handleStatic(req, res, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch (err) {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    return res.end('Bad request');
  }
  if (decoded.includes('\0')) {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    return res.end('Bad request');
  }

  const safePath = path.normalize(decoded).replace(/^([/\\])+/, '');
  let filePath = path.join(PUBLIC_DIR, safePath);
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('Forbidden');
  }

  if (decoded.endsWith('/')) filePath = path.join(filePath, 'index.html');

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  } else if (!fs.existsSync(filePath) && !path.extname(filePath)) {
    // allow clean URLs: /about -> /about.html
    const htmlPath = filePath + '.html';
    if (fs.existsSync(htmlPath)) filePath = htmlPath;
  }

  serveFile(res, filePath, 200, req.method);
}

/* ------------------------------------------------------------------ */
/* server                                                              */
/* ------------------------------------------------------------------ */

db = loadDb();
// Restore live sessions persisted by a previous run so a restart keeps the admin signed in.
if (db.sessions && typeof db.sessions === 'object') {
  const now = Date.now();
  for (const [token, expires] of Object.entries(db.sessions)) {
    if (typeof expires === 'number' && expires > now) sessions.set(token, { expires });
  }
}
saveDb();

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    res.corsHeaders = corsHeaders(req);
    if (url.pathname.startsWith('/api/')) {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { ...res.corsHeaders, 'Cache-Control': 'no-store' });
        return res.end();
      }
      await handleApi(req, res, url);
      return;
    }
    if (url.pathname === '/sitemap.xml' && req.method === 'GET') {
      handleSitemap(req, res);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      return res.end();
    }
    handleStatic(req, res, url.pathname);
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    if (!res.headersSent) sendJson(res, status, { error: err.message || 'Server error' });
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Rocklegs Engineering website running at http://${HOST}:${PORT}`);
  console.log(`Admin dashboard: http://localhost:${PORT}/admin`);
});
