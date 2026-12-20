// Runs before every function. Blocks a trick that got round the members-only and free-sample checks:
// a path with encoded letters (e.g. /%64l/file.pdf) skipped functions/dl and functions/free, but the static
// file server decoded it and handed out the file. Any encoded path that decodes to a protected folder is refused.
// public/_routes.json keeps plain static files (pages, data, fonts, pictures) off functions, so they stay free.
const PROTECTED = /^\/+(dl|free|api)(\/|$)/i;
export async function onRequest({request, next}) {
  const path = new URL(request.url).pathname;
  if (path.includes('%') || path.includes('\\')) {
    let p;
    try { p = decodeURIComponent(path).replace(/\\/g, '/'); } catch { return new Response('Bad request', {status: 400}); }
    if (PROTECTED.test(p) && !PROTECTED.test(path)) return new Response('Not found', {status: 404, headers: {'Cache-Control': 'no-store'}});
  }
  return next();
}
