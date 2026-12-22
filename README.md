# Guide to A-Level RS: paid revision website

Cloudflare Pages site with Pages Functions for paid access. Same set-up as the Eduqas site (Guide to Success RS).

- `public/` is the website. Free content only (`data/philosophy.json`, `data/ethics.json`, `data/dct.json`).
- `paid/` holds the members' content. It is bundled into the Functions and served only to logged-in members at `/api/full/<paper>`.
- `functions/api/[[route]].js` handles login, access codes, Stripe payment checks, school licences, the class dashboard and the admin tools.
- `public/admin.html` is the owner dashboard (needs ADMIN_KEY).

Content is built from the project files (`ocr/build`, `ocr/topics`): `python3 build.py content ../topics <public> <paid>`.
Then copy `public/data/*.json` and `paid/*.json` here. `public/live.js` must say `window.GTS_LIVE = 1`.

## Prices (same as the Eduqas site)
- Students: £19.99 launch price until 30 June 2027, then £24.99. One-off payment, 12 months' access.
- Schools: £99 for 30 student codes plus a teacher code (any payment of £50 or more is treated as a school licence).
- Change prices and links on the admin page (Site settings), not in code.

## How payment works
1. A student pays through a Stripe Payment Link.
2. Stripe sends them to `/api/claim?session_id={CHECKOUT_SESSION_ID}`.
3. The site checks the payment with Stripe, gives a year's access and shows a personal access code (for two hours; it is also emailed).
4. On another device they log in with email + access code.

## Setting it up (owner)
1. **Cloudflare** > Workers & Pages > Create > Pages > Connect to Git > this repository.
   Build command: empty. Output directory: `public`. Project name: `guide-to-a-level-rs`.
2. **KV**: Workers & Pages > KV > Create namespace `OCR_MEMBERS`. In the Pages project: Settings > Bindings > add KV namespace, variable name `MEMBERS`, namespace `OCR_MEMBERS`.
   Use a new namespace, not the Eduqas one.
3. **Variables and secrets** (Settings > Variables and secrets, Production):
   - `STRIPE_SECRET_KEY` (secret): the same live key as the Eduqas site, or a restricted key with "Checkout Sessions: read".
   - `SESSION_SECRET` (secret): a new random string of 32+ characters. Not the Stripe key, and not the Eduqas one.
   - `ADMIN_KEY` (secret): a long password for the admin page.
   - `SITE_URL`: `https://guide-to-a-level-rs.pages.dev` (or your own domain).
   - `ACCESS_DAYS`: `365`.
   - Optional, for emailed codes: `BREVO_API_KEY` (secret) and `MAIL_FROM` (same as the Eduqas site).
4. **Stripe**: make two Payment Links for a new product named "Guide to A-Level RS: 12 months' access" (description: "For OCR A Level Religious Studies (H573). Not affiliated with or endorsed by OCR (Cambridge OCR)."):
   - £19.99 one-off. School licence: £99 one-off.
   - For both: collect email. After payment, redirect to `https://guide-to-a-level-rs.pages.dev/api/claim?session_id={CHECKOUT_SESSION_ID}`.
   - Require agreement to the terms, linked to `/terms.html`.
5. Open `https://guide-to-a-level-rs.pages.dev/admin.html`, enter the admin key, and in **Site settings** paste the two Payment Links.

## Security
- `SESSION_SECRET` is required: without it (or if it equals the Stripe key) the API refuses to run.
- Claim pages show codes for two hours only.
- A free trial cannot start on an email that already has an account.
- Admin "signout" and "block" sign a person out on every device.
- The AI essay marker endpoint (`/api/mark`) is off. It costs money per essay, so choose a provider and a monthly cap before switching it on.
- `public/_headers` sets the CSP. Keep scripts in files: no inline scripts or `on…=` handlers.

## Local test
Run `npx wrangler pages dev public --kv MEMBERS` with a `.dev.vars` file holding the variables above.
For a fake Stripe, set `STRIPE_API` to a mock that returns `{payment_status: "paid", amount_total, customer_details: {email}}`.

## Development lock (on by default)

While the site is being built, `functions/_middleware.js` shows a "coming soon" page (noindex) for every path, data file and API route, including `/api/claim`, so nothing can be read or bought. `public/_routes.json` sends every path through functions so the lock covers static files too, and `public/robots.txt` blocks search engines.

- To look round the real site yourself: in Cloudflare add a secret `PREVIEW_KEY` (16+ random characters), then visit `https://<site>/?preview=<PREVIEW_KEY>` once. A cookie lets you in for 30 days.
- At launch: add the variable `SITE_OPEN` = `1`, put back the launch `_routes.json` below (it keeps static files off functions), change robots.txt to allow crawling, and redeploy.

Launch `_routes.json`:

```json
{
  "version": 1,
  "include": ["/*"],
  "exclude": ["/", "/index.html", "/app.js", "/live.js", "/style.css", "/book.css", "/fonts.css", "/admin", "/admin.html", "/admin.js", "/terms", "/terms.html", "/privacy", "/privacy.html", "/robots.txt", "/fonts/*", "/data/*"]
}
```

## Members-only downloads

Files go in `public/dl/` named `<paper>-t<n>-<knowledge-organiser|revision-tasks|slides>.<pdf|docx|pptx>` (paper = philosophy, ethics or dct; n = 1 to 4). Every `/dl/` request runs through `functions/dl/[[path]].js` first: a logged-in member gets the file, anyone else gets a "Members only" page, so a shared link does not work. Keep `/dl/*` out of the `exclude` list in `_routes.json`.
