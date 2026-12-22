// Runs before every function. Blocks a trick that got round the members-only and free-sample checks:
// a path with encoded letters (e.g. /%64l/file.pdf) skipped functions/dl and functions/free, but the static
// file server decoded it and handed out the file. Any encoded path that decodes to a protected folder is refused.
// public/_routes.json keeps plain static files (pages, data, fonts, pictures) off functions, so they stay free.
const PROTECTED = /^\/+(dl|free|api)(\/|$)/i;
// DEVELOPMENT LOCK. Until the owner sets SITE_OPEN=1 in Cloudflare, every page, data file and API route
// (including /api/claim, so no payment can be taken) gets a "coming soon" page with noindex.
// The owner can look round by visiting /?preview=<PREVIEW_KEY> once (sets a cookie for 30 days).
// public/_routes.json sends every path through functions while locked; see README for the launch version.
const HOLD = `<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Coming soon</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#2b1736;color:#fff;font:18px/1.5 system-ui,sans-serif;text-align:center;padding:24px"><div><h1 style="color:#f0b429;font-weight:700">Guide to A-Level RS</h1><p>This revision site is still being built. Please check back soon.</p></div></body></html>`;
function locked(request, env) {
  if (env.SITE_OPEN === '1') return null;
  const url = new URL(request.url), key = env.PREVIEW_KEY || '';
  if (key.length >= 16) {
    if (url.searchParams.get('preview') === key) {
      url.searchParams.delete('preview');
      return new Response(null, {status: 302, headers: {Location: url.pathname + url.search, 'Set-Cookie': `gts_preview=${key}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`, 'Cache-Control': 'no-store'}});
    }
    const c = request.headers.get('Cookie') || '';
    if (c.split(/;\s*/).includes(`gts_preview=${key}`)) return 'ok';
  }
  return new Response(HOLD, {status: 503, headers: {'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store', 'Retry-After': '86400'}});
}

export async function onRequest({request, next, env}) {
  const lock = locked(request, env);
  if (lock instanceof Response) return lock;
  const path = new URL(request.url).pathname;
  if (path.includes('%') || path.includes('\\')) {
    let p;
    try { p = decodeURIComponent(path).replace(/\\/g, '/'); } catch { return new Response('Bad request', {status: 400}); }
    if (PROTECTED.test(p) && !PROTECTED.test(path)) return new Response('Not found', {status: 404, headers: {'Cache-Control': 'no-store'}});
  }
  return next();
}
