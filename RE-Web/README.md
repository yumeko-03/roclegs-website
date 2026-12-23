# Rocklegs Engineering — website

Business website and admin dashboard for **Rocklegs Engineering**, Jamshedpur
(HVAC & air conditioning, commercial & industrial refrigeration, water purification & RO,
and electrical maintenance up to 33kV).

## Quick start

Requires Node.js 18 or newer. There are no external dependencies to install.

```bash
npm start            # serves the site on http://localhost:3000
PORT=8080 npm start  # use a different port
```

- Website: `http://localhost:3000/`
- Admin dashboard: `http://localhost:3000/admin`
- Default admin password: `Rocklegs@2026` — change it from **Settings → Change password** before sharing the site.

## What is included

| Page | File | Notes |
| --- | --- | --- |
| Home | `public/index.html` | Hero, services explorer, projects, process, testimonials, insights preview |
| Services | `public/services.html` | Four service lines plus annual maintenance contracts |
| Projects | `public/projects.html` | Filterable project gallery with detail pop-up & client testimonials |
| About Us | `public/about.html` | Story, vision & mission, core values, statutory details, sectors |
| Contact | `public/contact.html` | Enquiry form, direct contact, WhatsApp, coverage map & FAQ |
| Admin | `public/admin.html` | Sign-in protected dashboard |

The server also exposes `/api/content`, `/sitemap.xml` and `/robots.txt`.

### Optional lead notifications & analytics (environment variables)

- `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` — send instant Telegram lead alerts on new enquiries.
- `RESEND_API_KEY` & `ENQUIRY_TO_EMAIL` (defaults to site email) — send email notifications via Resend.
- `ENQUIRY_WEBHOOK_URL` — POST enquiry JSON to any custom webhook / Lead Sheet endpoint.
- `ga4Id` (in `data/seed.json` or `data/db.json` settings) — Google Analytics 4 Measurement ID (`G-...`).

## Admin dashboard

From the dashboard you can:

- read and manage **enquiries** submitted through the contact form (status, private notes, CSV export);
- add, edit and delete **projects**, **blog posts**, **testimonials** and **FAQs**;
- upload images for projects and posts;
- edit **company details** (phone, email, address, GSTIN, service areas and so on);
- change the admin password.

Changes appear on the website immediately.

### Sample content

The projects and testimonials that ship with the site are **sample entries**, marked as
placeholders in the dashboard. A small note is shown on the website while any placeholder is
still published; it disappears once they are replaced or deleted. The photographs are
AI-generated illustrative images — replace them with photographs of your own work.

## Project structure

```
server.js              zero-dependency Node server (static files + JSON API + admin auth)
data/seed.json         initial content
data/db.json           live data store (created automatically; contains the admin password hash)
public/                the website that is served
  css/, js/, images/, fonts/, uploads/
src/                   page sources and shared header/footer partials
tools/build.js         assembles src/ into public/
```

### Editing pages

The pages are generated from `src/pages/*.html` plus the shared partials in `src/partials/`.
After editing a source file, rebuild:

```bash
npm run build
```

The generated HTML in `public/` is plain static markup, so small text changes can also be made
there directly.

### Resetting content

To start again from the seed content, stop the server, delete `data/db.json` and start it again.
This removes all enquiries and dashboard changes.

## Deployment

Run `node server.js` on any Node host and point your domain at it. Keep `data/` and
`public/uploads/` on a persistent disk so enquiries and uploaded images survive restarts.
Set `PORT` if the platform assigns a port, and `ADMIN_PASSWORD` to choose the initial admin
password on first start.

## Security notes

- Admin sessions use an HttpOnly cookie and expire after 12 hours.
- Sign-in attempts are rate limited (8 failed attempts → 10 minute lock).
- The public enquiry form is rate limited and has a honeypot field.
- Content is stored as plain text and escaped before it is rendered.
