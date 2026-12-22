// Members-only downloads (knowledge organisers, revision tasks, slides).
// The files sit in public/dl/, but every /dl/ request comes here first (see public/_routes.json):
// only a logged-in member gets the file; anyone else gets a 401 page, so a shared direct link does not work.
import {memberFor} from '../api/[[route]].js';

const NAME = /^(philosophy|ethics|dct)-t[1-4]-(knowledge-organiser|revision-tasks|slides)\.(pdf|docx|pptx)$/;
const TYPE = {pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'};

export async function onRequest({request, env, params}) {
  const name = (params.path || []).join('/');
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', {status: 405});
  if (!NAME.test(name)) return new Response('Not found', {status: 404, headers: {'Cache-Control': 'no-store'}});
  if (!(await memberFor(request, env))) {
    return new Response('<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Members only</title><body style="font:17px/1.5 system-ui,sans-serif;padding:40px;max-width:560px;margin:auto"><h1>Members only</h1><p>This download is for members. <a href="/#login">Log in</a> and try again.</p></body>',
      {status: 401, headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex'}});
  }
  const file = await env.ASSETS.fetch(new URL('/dl/' + name, request.url));
  // a missing file comes back as the site's index.html (single-page fallback), so check the type too
  if (!file.ok || (file.headers.get('Content-Type') || '').includes('text/html')) return new Response('Not found', {status: 404, headers: {'Cache-Control': 'no-store'}});
  return new Response(request.method === 'HEAD' ? null : file.body, {headers: {
    'Content-Type': TYPE[name.split('.').pop()], 'Content-Disposition': `attachment; filename="${name}"`,
    'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff'}});
}
