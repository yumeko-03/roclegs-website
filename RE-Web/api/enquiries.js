'use strict';

const crypto = require('crypto');
const https = require('https');
const http = require('http');

function clean(value, max = 2000) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\u0000/g, '').trim().slice(0, max);
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function postJson(targetUrl, payload, headers = {}) {
  return new Promise((resolve) => {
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
      }, (resp) => {
        resp.resume();
        resp.on('end', resolve);
      });
      req.on('error', () => resolve());
      req.on('timeout', () => { req.destroy(); resolve(); });
      req.write(body);
      req.end();
    } catch (err) {
      resolve();
    }
  });
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (err) { return sendJson(res, 400, { error: 'Invalid JSON body.' }); }
  }
  body = body && typeof body === 'object' ? body : {};

  if (clean(body.website)) return sendJson(res, 200, { ok: true, id: 'ENQ-RECEIVED' });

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
    id: `ENQ-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    createdAt: new Date().toISOString(),
    name,
    company: clean(body.company, 160),
    phone,
    email,
    service: clean(body.service, 120),
    location: clean(body.location, 160),
    message
  };

  const text = [
    `New Website Enquiry (${enquiry.id})`,
    `Name: ${enquiry.name}`,
    enquiry.company ? `Company: ${enquiry.company}` : '',
    enquiry.phone ? `Phone: ${enquiry.phone}` : '',
    enquiry.email ? `Email: ${enquiry.email}` : '',
    enquiry.service ? `Service: ${enquiry.service}` : '',
    enquiry.location ? `Location: ${enquiry.location}` : '',
    `Requirement: ${enquiry.message}`
  ].filter(Boolean).join('\n');

  const tasks = [];
  if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
    tasks.push(postJson(`https://api.telegram.org/bot${encodeURIComponent(process.env.TELEGRAM_BOT_TOKEN)}/sendMessage`, {
      chat_id: process.env.TELEGRAM_CHAT_ID,
      text
    }));
  }
  if (process.env.RESEND_API_KEY && process.env.ENQUIRY_TO_EMAIL) {
    tasks.push(postJson('https://api.resend.com/emails', {
      from: process.env.ENQUIRY_FROM_EMAIL || 'Rocklegs Website <onboarding@resend.dev>',
      to: [process.env.ENQUIRY_TO_EMAIL],
      reply_to: enquiry.email || undefined,
      subject: `New Enquiry: ${enquiry.service || 'General'} — ${enquiry.name}`,
      text
    }, { Authorization: `Bearer ${process.env.RESEND_API_KEY}` }));
  }
  if (process.env.ENQUIRY_WEBHOOK_URL) {
    tasks.push(postJson(process.env.ENQUIRY_WEBHOOK_URL, { event: 'enquiry.created', enquiry }));
  }

  await Promise.all(tasks);
  return sendJson(res, 201, { ok: true, id: enquiry.id });
};
