'use strict';

const fs = require('fs');
const path = require('path');

module.exports = function handler(req, res) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET');
    return res.end(JSON.stringify({ error: 'Method not allowed' }));
  }

  try {
    const seedPath = path.join(process.cwd(), 'data', 'seed.json');
    const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
    const settings = Object.assign({}, seed.settings || {});
    if (!settings.whatsapp) {
      settings.whatsapp = String(settings.phoneHref || settings.phone || '').replace(/[^\d]/g, '');
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=60');
    return res.end(JSON.stringify({
      settings,
      projects: (seed.projects || []).filter((p) => p.published !== false),
      posts: (seed.posts || []).filter((p) => p.status !== 'Draft'),
      testimonials: seed.testimonials || [],
      faqs: seed.faqs || []
    }));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: 'Could not load site content.' }));
  }
};
