// Guide to A-Level RS: membership API (Cloudflare Pages Functions), adapted from the Eduqas site.
// Paid content is bundled here, never served as a static file.
//
// Bindings and settings (Cloudflare dashboard > Pages project > Settings):
//   KV namespace  MEMBERS            member records and access codes
//   Secret        STRIPE_SECRET_KEY  Stripe secret key (sk_live_... or sk_test_...)
//   Secret        SESSION_SECRET     REQUIRED: signs login cookies and hashes codes (32+ random characters; never the Stripe key)
//   Variable      SITE_URL           the site's address, e.g. https://guide-to-a-level-rs.pages.dev (used in emails)
//   Secret        ADMIN_KEY          password for /admin.html (grant or look up access)
//   Variable      BUY_URL            the Stripe Payment Link students pay with
//   Variable      SCHOOL_URL_30/60   optional, test-mode school licence Payment Links
//   Secret        BREVO_API_KEY      optional: turns on emailed codes (brevo.com, free plan)
//   Variable      MAIL_FROM          the sender address verified in Brevo
//   Variable      BREVO_LIST_ID      optional: Brevo list for free-sample sign-ups (default: the list "Free sample sign-ups", made automatically)
//   Variable      ACCESS_DAYS        days of access per payment (default 365)
//   Variable      STRIPE_API         optional, only for local testing

import ethics from '../../paid/ethics-full.json';
import philosophy from '../../paid/philosophy-full.json';
import dct from '../../paid/dct-full.json';

const FULL = {philosophy, ethics, dct};
let SITE = ''; // set on every request from SITE_URL (or the request's own address)
const HOST = () => SITE.replace(/^https?:\/\//, '');
// The live Stripe Payment Link for the OCR guide: paste it here, or set it on the admin page (Site settings).
// Until one is set, the site shows no buy button.
const LIVE_BUY_URL = '';
const isLive = env => /^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY || '');
const buyUrl = env => isLive(env) ? LIVE_BUY_URL : (env.BUY_URL || '');

// Prices shown on the site. To change a price: make a new Stripe Payment Link with the same
// "after payment" redirect, paste its link here, push to main.
const PRICE = '£19.99';
// Launch price: the site says "£19.99 until `ends`, then `then`" until the end of `ends` (UK date).
// It uses the normal link. After that date the site shows PRICE alone: make a £24.99 link and update PRICE then.
const LAUNCH = {on: true, then: '£24.99', ends: '2027-06-30'};
// School licences: one payment gives `seats` student codes. The amount paid picks the licence:
// at least `minPence` (biggest first). Leave url empty to hide a licence on the site.
const SCHOOLS = [
  {url: '', price: '£99', seats: 30, minPence: 5000}, // OCR school Payment Link: paste here or on the admin page
];
const schoolFor = pence => SCHOOLS.find(x => pence >= x.minPence);
// Email (optional). Off until BREVO_API_KEY and MAIL_FROM are set. Never blocks a page if it fails.
const mailOn = env => !!(env.BREVO_API_KEY && env.MAIL_FROM);
async function sendMail(env, to, subject, html) {
  if (!mailOn(env)) return false;
  try {
    const r = await fetch(env.MAIL_API || 'https://api.brevo.com/v3/smtp/email', {method: 'POST', headers: {'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json'},
      body: JSON.stringify({sender: {name: 'Guide to A-Level RS', email: env.MAIL_FROM.trim()}, to: [{email: to}], replyTo: {email: CONTACT}, subject, htmlContent: html})});
    if (!r.ok) { const t = `${new Date().toISOString()} ${r.status} ${(await r.text()).slice(0, 300)}`; await env.MEMBERS.put('mailerror', t); if (!env.noAlert) await problem(env, 'An email could not be sent', `To ${to}: "${subject}". Brevo replied: ${t}`); }
    await mailLog(env, to, subject, r.ok, r.ok ? '' : `Brevo replied ${r.status}`);
    return r.ok;
  } catch (e) { await mailLog(env, to, subject, false, String(e).slice(0, 120)); await env.MEMBERS.put('mailerror', `${new Date().toISOString()} ${e}`); if (!env.noAlert) await problem(env, 'An email could not be sent', `To ${to}: "${subject}". ${e}`); return false; }
}

// Weekly traffic summary from Cloudflare Web Analytics (needs secret CF_ANALYTICS_TOKEN: Account Analytics Read).
// /api/traffic returns last 7 days vs the 7 before. With ?email=1 it also emails the owner, at most once every 6 days.
async function cfGql(env, query, variables) {
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {method: 'POST', headers: {Authorization: 'Bearer ' + env.CF_ANALYTICS_TOKEN, 'Content-Type': 'application/json'}, body: JSON.stringify({query, variables})});
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.errors?.length) throw new Error('Cloudflare analytics: ' + (j.errors?.map(e => e.message).join('; ') || r.status));
  return j.data;
}
async function traffic(env, wantEmail) {
  if (!env.CF_ANALYTICS_TOKEN) return {ok: false, error: 'CF_ANALYTICS_TOKEN is not set up yet.'};
  // The account id is not a secret; CF_ACCOUNT_ID can override it.
  const acc = env.CF_ACCOUNT_ID || '9c9695a00d43ceb38276946049209c78';
  const now = Date.now(), iso = t => new Date(t).toISOString();
  const q = `query($acc:String!,$s:Time!,$e:Time!,$ps:Time!){viewer{accounts(filter:{accountTag:$acc}){
    tot:rumPageloadEventsAdaptiveGroups(limit:1,filter:{datetime_geq:$s,datetime_lt:$e}){count sum{visits}}
    prev:rumPageloadEventsAdaptiveGroups(limit:1,filter:{datetime_geq:$ps,datetime_lt:$s}){count sum{visits}}
    days:rumPageloadEventsAdaptiveGroups(limit:10,orderBy:[date_ASC],filter:{datetime_geq:$s,datetime_lt:$e}){count sum{visits} dimensions{date}}
    pages:rumPageloadEventsAdaptiveGroups(limit:8,orderBy:[count_DESC],filter:{datetime_geq:$s,datetime_lt:$e}){count dimensions{requestPath}}
    refs:rumPageloadEventsAdaptiveGroups(limit:8,orderBy:[count_DESC],filter:{datetime_geq:$s,datetime_lt:$e}){count dimensions{refererHost}}
    countries:rumPageloadEventsAdaptiveGroups(limit:6,orderBy:[count_DESC],filter:{datetime_geq:$s,datetime_lt:$e}){count dimensions{countryName}}
    devices:rumPageloadEventsAdaptiveGroups(limit:4,orderBy:[count_DESC],filter:{datetime_geq:$s,datetime_lt:$e}){count dimensions{deviceType}}}}}`;
  const a = (await cfGql(env, q, {acc, s: iso(now - 7 * DAY), e: iso(now), ps: iso(now - 14 * DAY)})).viewer.accounts[0];
  const v = x => x?.[0]?.sum?.visits || 0, pv = x => x?.[0]?.count || 0;
  const rep = {ok: true, from: iso(now - 7 * DAY).slice(0, 10), to: iso(now).slice(0, 10), visits: v(a.tot), views: pv(a.tot), prevVisits: v(a.prev), prevViews: pv(a.prev),
    days: a.days.map(d => ({date: d.dimensions.date, visits: d.sum.visits, views: d.count})), pages: a.pages.map(x => [x.dimensions.requestPath, x.count]),
    referrers: a.refs.map(x => [x.dimensions.refererHost || '(direct or app)', x.count]), countries: a.countries.map(x => [x.dimensions.countryName, x.count]), devices: a.devices.map(x => [x.dimensions.deviceType, x.count])};
  if (wantEmail && !(await env.MEMBERS.get('trafficmail'))) {
    await env.MEMBERS.put('trafficmail', '1', {expirationTtl: 6 * 86400});
    const signups = JSON.parse(await env.MEMBERS.get('signups') || '[]').filter(x => Date.parse(x.at) > now - 7 * DAY);
    const ch = (a, b) => b ? ` (${a >= b ? '+' : ''}${Math.round((a - b) / b * 100)}% on the week before)` : '';
    const li = l => l.map(([k, n]) => `<li>${escH(k)}: ${n}</li>`).join('');
    rep.emailed = await sendMail(env, OWNER, `Weekly traffic: ${rep.visits} visits`, `<div style="font:16px/1.5 system-ui,sans-serif;color:#15171c"><h2 style="margin:0 0 8px">Guide to A-Level RS: your week</h2><p>${rep.from} to ${rep.to}</p>
<p><b>${rep.visits}</b> visits${ch(rep.visits, rep.prevVisits)}<br><b>${rep.views}</b> page views${ch(rep.views, rep.prevViews)}<br><b>${signups.length}</b> new members (${signups.filter(x => /purchase/.test(x.kind)).length} purchases)</p>
<p><b>By day:</b> ${rep.days.map(d => `${d.date.slice(5)}: ${d.visits}`).join(' · ')}</p><p><b>Where visitors came from</b></p><ul>${li(rep.referrers)}</ul><p><b>Top pages</b></p><ul>${li(rep.pages)}</ul><p><b>Countries</b></p><ul>${li(rep.countries)}</ul><p><b>Devices</b></p><ul>${li(rep.devices)}</ul>
<p style="font-size:14px;color:#5b6070">From Cloudflare Web Analytics (no cookies). Full details: Cloudflare dashboard, Web Analytics.</p></div>`);
  }
  return rep;
}
// Daily traffic email: yesterday (a whole UTC day, the same as UK time in winter) vs the day before.
// /api/traffic?email=1&daily=1 sends it to the owner, at most once every 20 hours. Figures stay private (email only).
async function dailyTraffic(env) {
  if (!env.CF_ANALYTICS_TOKEN) return {ok: false, error: 'CF_ANALYTICS_TOKEN is not set up yet.'};
  const acc = env.CF_ACCOUNT_ID || '9c9695a00d43ceb38276946049209c78';
  const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z').getTime(), iso = t => new Date(t).toISOString();
  const f = 'filter:{datetime_geq:$s,datetime_lt:$e}';
  const q = `query($acc:String!,$s:Time!,$e:Time!,$ps:Time!){viewer{accounts(filter:{accountTag:$acc}){
    tot:rumPageloadEventsAdaptiveGroups(limit:1,${f}){count sum{visits}}
    prev:rumPageloadEventsAdaptiveGroups(limit:1,filter:{datetime_geq:$ps,datetime_lt:$s}){count sum{visits}}
    pages:rumPageloadEventsAdaptiveGroups(limit:10,orderBy:[count_DESC],${f}){count dimensions{requestPath}}
    refs:rumPageloadEventsAdaptiveGroups(limit:6,orderBy:[count_DESC],${f}){count dimensions{refererHost}}
    countries:rumPageloadEventsAdaptiveGroups(limit:5,orderBy:[count_DESC],${f}){count dimensions{countryName}}
    devices:rumPageloadEventsAdaptiveGroups(limit:4,orderBy:[count_DESC],${f}){count dimensions{deviceType}}}}}`;
  const a = (await cfGql(env, q, {acc, s: iso(today - DAY), e: iso(today), ps: iso(today - 2 * DAY)})).viewer.accounts[0];
  const v = x => x?.[0]?.sum?.visits || 0, pv = x => x?.[0]?.count || 0;
  const day = iso(today - DAY).slice(0, 10), visits = v(a.tot), views = pv(a.tot), pVisits = v(a.prev);
  const rep = {ok: true, day};
  if (await env.MEMBERS.get('trafficdaily')) { rep.emailed = false; rep.note = 'Already emailed in the last 20 hours.'; return rep; }
  await env.MEMBERS.put('trafficdaily', '1', {expirationTtl: 20 * 3600});
  const signups = JSON.parse(await env.MEMBERS.get('signups') || '[]').filter(x => { const t = Date.parse(x.at); return t >= today - DAY && t < today; });
  const li = l => l.length ? `<ul>${l.map(([k, n]) => `<li>${escH(k)}: ${n}</li>`).join('')}</ul>` : '<p>None</p>';
  const nice = new Date(today - DAY).toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC'});
  const diff = visits - pVisits, ch = pVisits || visits ? ` (${diff >= 0 ? '+' : ''}${diff} on the day before)` : '';
  const body = visits || views ? `<p><b>${visits}</b> visits${ch}<br><b>${views}</b> page views<br><b>${signups.length}</b> new members (${signups.filter(x => /purchase/.test(x.kind)).length} purchases)</p>
<p><b>Pages viewed</b></p>${li(a.pages.map(x => [x.dimensions.requestPath, x.count]))}<p><b>Where visitors came from</b></p>${li(a.refs.map(x => [x.dimensions.refererHost || '(direct or app)', x.count]))}
<p><b>Countries</b></p>${li(a.countries.map(x => [x.dimensions.countryName, x.count]))}<p><b>Devices</b></p>${li(a.devices.map(x => [x.dimensions.deviceType, x.count]))}`
    : `<p>No visits were recorded yesterday.${signups.length ? ` ${signups.length} new members.` : ''}</p>`;
  rep.emailed = await sendMail(env, OWNER, `Yesterday on your site: ${visits} visit${visits === 1 ? '' : 's'}`, `<div style="font:16px/1.5 system-ui,sans-serif;color:#15171c"><h2 style="margin:0 0 8px">Guide to A-Level RS: ${escH(nice)}</h2>${body}
<p style="font-size:14px;color:#5b6070">From Cloudflare Web Analytics (no cookies), whole day in UTC. More on the admin page, Stats tab.</p></div>`);
  return rep;
}
// The last 10 emails to each address, for the admin look-up.
async function mailLog(env, to, subject, ok, err) {
  try { const k = 'mails:' + cleanEmail(to), l = JSON.parse(await env.MEMBERS.get(k) || '[]'); l.unshift({at: new Date().toISOString(), subject, ok, err}); await env.MEMBERS.put(k, JSON.stringify(l.slice(0, 10)), {expirationTtl: 400 * 86400}); } catch {}
}
// Problems: email the owner, at most once an hour for each kind of problem and 10 a hour in all (per data centre;
// the counts live in the cache, so they cost no KV writes). Each emailed problem is also kept in KV 'problems' for the admin page.
async function problem(env, kind, detail = '', where = '') {
  try {
    const hour = new Date().toISOString().slice(0, 13), c = caches.default;
    const bump = async name => { const k = new Request(`${env.origin}/__problem/${hour}/${encodeURIComponent(name)}`), h = await c.match(k), n = (h ? +(await h.text()) : 0) + 1;
      await c.put(k, new Response(String(n), {headers: {'Cache-Control': 'max-age=7200'}})); return n; };
    if (await bump(kind) > 1 || await bump('__all') > 10) return;
    const rec = {at: new Date().toISOString(), kind, detail: String(detail).slice(0, 600), where: String(where).slice(0, 200)};
    const kv = env.raw || env.MEMBERS;
    const list = JSON.parse(await kv.get('problems') || '[]'); list.unshift(rec); await kv.put('problems', JSON.stringify(list.slice(0, 100)));
    const when = new Date(rec.at).toLocaleString('en-GB', {timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short'});
    await sendMail({...env, noAlert: true}, OWNER, `Website problem: ${kind}`, `<div style="font:16px/1.5 system-ui,sans-serif;color:#15171c"><p>Someone hit a problem on Guide to A-Level RS.</p>
<p><b>${escH(kind)}</b><br>When: ${escH(when)} (UK time)${rec.where ? `<br>Where: ${escH(rec.where)}` : ''}</p><pre style="white-space:pre-wrap;background:#f6f2f9;padding:10px;border-radius:8px;font-size:13px">${escH(rec.detail)}</pre>
<p style="font-size:14px;color:#5b6070">You get at most one email an hour for the same problem. The admin page lists recent problems (enter your admin key and click "Recent problems"). Forward this email to Claude if you want it fixed.</p></div>`);
  } catch {}
}
const ukLong = t => new Date(t).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'});
const codeMail = (email, code, expires, intro, paid = false) => `<div style="font:16px/1.5 system-ui,sans-serif;color:#15171c"><p>${intro}</p>
<p style="font:700 22px ui-monospace,monospace;background:#2b1736;color:#fff;border-radius:8px;padding:12px;text-align:center">${escH(code)}</p>
<p>To log in, open <a href="${SITE}/#login">${HOST()}</a>, click <b>Log in</b>, and enter your email (<b>${escH(email)}</b>) and this code.</p>
<p>Your access runs until <b>${ukLong(expires)}</b>. Please keep this code to yourself.</p>${paid ? '<p style="font-size:14px;color:#5b6070">You asked for access to start straight away, so the 14-day right to cancel no longer applies. This does not affect your statutory rights.</p>' : ''}<p>Guide to A-Level RS</p></div>`;
const SEAT_HELP = () => `<div style="font:16px/1.5 system-ui,sans-serif;color:#15171c"><h3 style="margin:18px 0 6px">How your students join</h3><ol>
<li>Give each student one code from the list below. Each code works for one student only.</li>
<li>The student opens <a href="${SITE}/#login">${HOST()}</a>, clicks <b>Log in</b>, and enters <b>their own email</b> and the code.</li>
<li>They are emailed a welcome message with their login details, so they can log in on any device.</li>
</ol><p>Once you log in with your teacher code, open <b>My account</b> and then <b>Class dashboard</b> to see which students have joined and their quiz and timed-exam scores.</p></div>`;
// Site settings: the owner changes these on the admin page (Site settings tab). They are kept in KV 'settings';
// anything not set there uses the defaults in this file.
const DEFAULTS = {price: PRICE, buyUrl: LIVE_BUY_URL, launchOn: LAUNCH.on, launchThen: LAUNCH.then, launchEnds: LAUNCH.ends,
  schoolPrice: SCHOOLS[0].price, schoolUrl: SCHOOLS[0].url, showSchools: true, showSample: false, showCountdown: true,
  noticeOn: false, notice: '', trialOn: false, trialCode: '', trialDays: 14, trialCap: 50};
let SET_CACHE = null;
async function getSettings(env) {
  if (SET_CACHE && Date.now() - SET_CACHE.at < 30000) return SET_CACHE.s;
  let saved = {};
  try { saved = JSON.parse(await (env.raw || env.MEMBERS).get('settings') || '{}'); } catch {}
  const s = {...DEFAULTS, ...saved};
  SET_CACHE = {at: Date.now(), s};
  return s;
}
const SET_RULES = {
  price: v => /^£\d{1,3}(\.\d\d)?$/.test(v) || 'Price must look like £19.99',
  buyUrl: v => /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_]+$/.test(v) || 'The buy link must be a Stripe link starting https://buy.stripe.com/',
  launchOn: v => typeof v === 'boolean' || 'On or off', launchThen: v => /^£\d{1,3}(\.\d\d)?$/.test(v) || 'The later price must look like £24.99',
  launchEnds: v => /^20\d\d-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)) || 'The end date must be a date',
  schoolPrice: v => /^£\d{1,4}(\.\d\d)?$/.test(v) || 'School price must look like £99',
  schoolUrl: v => /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_]+$/.test(v) || 'The school link must be a Stripe link starting https://buy.stripe.com/',
  showSchools: v => typeof v === 'boolean' || 'On or off', showSample: v => typeof v === 'boolean' || 'On or off', showCountdown: v => typeof v === 'boolean' || 'On or off',
  noticeOn: v => typeof v === 'boolean' || 'On or off', notice: v => typeof v === 'string' && v.length <= 300 || 'The notice can be up to 300 characters',
  trialOn: v => typeof v === 'boolean' || 'On or off', trialCode: v => v === '' || /^[A-Za-z0-9-]{4,30}$/.test(v) || 'The trial code must be 4 to 30 letters or numbers',
  trialDays: v => Number.isInteger(v) && v >= 1 && v <= 60 || 'Trial days must be 1 to 60', trialCap: v => Number.isInteger(v) && v >= 1 && v <= 1000 || 'Daily trial limit must be 1 to 1000',
};
async function saveSettings(env, b) {
  const cur = await getSettings(env), next = {...cur}, errors = [];
  for (const [k, rule] of Object.entries(SET_RULES)) {
    if (!(k in b)) continue;
    let v = b[k];
    if (typeof DEFAULTS[k] === 'number') v = Math.round(+v);
    if (typeof v === 'string') v = v.trim();
    const ok = rule(v);
    if (ok !== true) errors.push(ok); else next[k] = v;
  }
  if (next.trialOn && !next.trialCode) errors.push('Choose a trial code before switching the free trial on');
  if (errors.length) return {errors};
  const changed = Object.keys(SET_RULES).filter(k => JSON.stringify(next[k]) !== JSON.stringify(cur[k]));
  const store = {};
  for (const k of Object.keys(SET_RULES)) if (JSON.stringify(next[k]) !== JSON.stringify(DEFAULTS[k])) store[k] = next[k];
  store.updatedAt = new Date().toISOString();
  await env.MEMBERS.put('settings', JSON.stringify(store));
  SET_CACHE = {at: Date.now(), s: {...DEFAULTS, ...store}};
  return {ok: true, changed, settings: SET_CACHE.s};
}
const launchOn = S => S.launchOn && Date.now() < Date.parse(S.launchEnds + 'T23:59:59Z');
async function offer(env) {
  const S = await getSettings(env), live = isLive(env);
  const o = {buy: live ? S.buyUrl : (env.BUY_URL || ''), price: S.price, mail: mailOn(env), hide: {sample: !S.showSample, countdown: !S.showCountdown}};
  if (launchOn(S)) Object.assign(o, {then: S.launchThen, ends: S.launchEnds});
  const surl = live ? S.schoolUrl : (env['SCHOOL_URL_' + SCHOOLS[0].seats] || '');
  if (S.showSchools && surl) o.schools = [{url: surl, price: S.schoolPrice, seats: SCHOOLS[0].seats}];
  if (S.noticeOn && S.notice) o.notice = S.notice;
  if (S.trialOn && S.trialCode) o.trial = S.trialDays;
  return o;
}
const DAY = 864e5;
const enc = new TextEncoder();

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers}});

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}
const same = (a, b) => a.length === b.length && [...a].reduce((x, c, i) => x | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;

const cleanEmail = e => String(e || '').trim().toLowerCase();
const cleanCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode() {
  const r = crypto.getRandomValues(new Uint8Array(12));
  const s = [...r].map(b => ALPHA[b % ALPHA.length]).join('');
  return `GTS-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
const codeHash = (env, code) => sha(env.SESSION_SECRET + ':' + cleanCode(code));

async function getUser(env, email) { return JSON.parse(await env.MEMBERS.get('user:' + email) || 'null'); }
async function putUser(env, email, u) { await env.MEMBERS.put('user:' + email, JSON.stringify(u)); }

// Give an email `days` more access and a new access code. Returns {code, expires}.
async function grant(env, email, days, note) {
  const u = (await getUser(env, email)) || {email, codes: [], expires: 0, log: []};
  const code = newCode();
  u.codes.push(await codeHash(env, code));
  u.expires = Math.max(u.expires, Date.now()) + days * DAY;
  u.log.push({at: new Date().toISOString(), days, note});
  await putUser(env, email, u);
  return {code, expires: u.expires};
}

async function sessionCookie(env, email, expires) {
  const exp = Math.min(expires, Date.now() + 400 * DAY);
  const sv = (await getUser(env, email))?.sv || 0; // bump u.sv to sign this person out on every device
  const val = `${encodeURIComponent(email)}|${exp}|${sv}`;
  const sig = await hmac(env.SESSION_SECRET, val);
  return `gts=${val}|${sig}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.floor((exp - Date.now()) / 1000)}`;
}
async function currentUser(request, env) {
  const m = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)gts=([^;]+)/);
  if (!m) return null;
  const [e, exp, sv, sig] = m[1].split('|');
  if (!sig || !same(sig, await hmac(env.SESSION_SECRET, `${e}|${exp}|${sv}`)) || +exp < Date.now()) return null;
  const email = decodeURIComponent(e), u = await getUser(env, email);
  return u && u.expires > Date.now() && !u.blocked && +sv === (u.sv || 0) ? u : null;
}

const page = (title, body) => new Response(`<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<style>body{font:17px/1.55 system-ui,sans-serif;background:#f6f2f9;color:#15171c;margin:0;padding:40px 16px}main{max-width:560px;margin:auto;background:#fff;border-radius:14px;padding:28px}h1{font-size:26px;margin-top:0}.code{font:700 26px ui-monospace,monospace;letter-spacing:1px;background:#2b1736;color:#fff;border-radius:10px;padding:14px;text-align:center}a.btn{display:inline-block;background:#f0b429;color:#15171c;font-weight:800;border-radius:22px;padding:11px 20px;text-decoration:none}</style></head><body><main>${body}</main></body></html>`,
  {headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}});
const escH = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

// Stripe sends the buyer here after paying: /api/claim?session_id={CHECKOUT_SESSION_ID}
async function claim(request, env) {
  const id = new URL(request.url).searchParams.get('session_id') || '';
  if (!/^cs_[A-Za-z0-9_]+$/.test(id)) return page('Payment not found', '<h1>Payment not found</h1><p>This link is missing its payment reference. If you have paid, email us with your receipt and we will send your access code.</p>');
  const done = JSON.parse(await env.MEMBERS.get('claim:' + id) || 'null');
  let email, code, expires;
  // Codes are shown on this page only for two hours after payment, so an old link (browser history, a forwarded receipt) shows nothing.
  if (done && Date.now() - (done.at || 0) > 2 * 3600e3) return page('Already claimed', `<h1>This payment has already been claimed</h1><p>For security, access codes show on this page only for two hours after payment. Your code was emailed to you. To log in, open the site, click <b>Log in</b> and enter your email and code, or use <b>Forgot your code?</b>.</p><p><a class="btn" href="/#login">Log in</a></p>`);
  if (done) ({email, code, expires} = done);
  else {
    const r = await fetch(`${env.STRIPE_API || 'https://api.stripe.com'}/v1/checkout/sessions/${id}`, {headers: {Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`}});
    const s = await r.json().catch(() => ({}));
    if (!r.ok || s.payment_status !== 'paid') {
      const why = !env.STRIPE_SECRET_KEY ? 'no Stripe key is set up' : !r.ok ? `Stripe replied: ${s.error?.message || r.status}` : `payment status is "${s.payment_status}"`;
      if (!r.ok || !env.STRIPE_SECRET_KEY) await problem(env, 'A buyer could not get their access code', `Stripe check failed: ${why}`, 'Payment ' + id);
      return page('Payment not complete', `<h1>Payment not complete yet</h1><p>We could not confirm this payment. If money has left your account, wait a minute and refresh this page, or email us with your receipt.</p><p style="color:#5b6070;font-size:14px">Details for the site owner: ${escH(why)}</p>`);
    }
    email = cleanEmail(s.customer_details?.email || s.customer_email);
    if (!email) { await problem(env, 'A buyer could not get their access code', 'Stripe sent no email address with the payment.', 'Payment ' + id); }
    if (!email) return page('Email missing', '<h1>We need your email</h1><p>Your payment worked, but no email came with it. Email us with your receipt and we will set up your access.</p>');
    ({code, expires} = await grant(env, email, +(env.ACCESS_DAYS || 365), 'stripe ' + id));
    const rec = {email, code, expires, at: Date.now()};
    const lic = schoolFor(s.amount_total || 0);
    if (lic) {
      rec.seats = await makeSeats(env, id, email, expires, lic.seats);
      const t = await getUser(env, email); t.school = [...new Set([...(t.school || []), id])]; await putUser(env, email, t);
    }
    await env.MEMBERS.put('claim:' + id, JSON.stringify(rec));
    await sendMail(env, email, rec.seats ? 'Your Guide to A-Level RS school licence' : 'Your Guide to A-Level RS access code',
      rec.seats ? codeMail(email, code, expires, `Thank you for buying a school licence. Here is your own teacher code. Your ${rec.seats.length} student codes are listed below.`, true) + SEAT_HELP() + `<ol style="font:600 15px/1.8 ui-monospace,monospace">${rec.seats.map(c => `<li>${escH(c)}</li>`).join('')}</ol>`
        : codeMail(email, code, expires, 'Thank you for your payment. Here is your access code.', true));
    await newMember(env, rec.seats ? 'school licence purchase' : 'individual purchase', email, `Paid £${((s.amount_total || 0) / 100).toFixed(2)}${rec.seats ? `, ${rec.seats.length} student codes` : ''}`);
    if (rec.seats) return schoolPage(env, rec);
  }
  if (done?.seats) return schoolPage(env, done);
  const res = page('Your access code', `<h1>Thank you, you're in!</h1><p>Your access to Guide to A-Level RS runs until <b>${new Date(expires).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'})}</b>.</p>
<p>Keep this access code safe. You need it, with your email <b>${escH(email)}</b>, to log in on another device:</p><p class="code">${escH(code)}</p>
<p>Take a screenshot or write it down now.${mailOn(env) ? ` We have also emailed it to you (can't see it? Check your junk or spam folder).` : ''}</p><p><a class="btn" href="/">Start revising</a></p>
<h2 style="font-size:20px;margin-top:28px">How your access works</h2>
<ul>
<li><b>On this device</b> you are already logged in. Just click Start revising.</li>
<li><b>On another phone, tablet or computer</b>, open ${HOST()}, click <b>Log in</b> at the top of any page, and enter your email (<b>${escH(email)}</b>) and the access code above.</li>
<li><b>Your access lasts 12 months</b>, until the date shown above. This is a one-off payment, not a subscription, so you will not be charged again.</li>
<li><b>Lost your code?</b> Email <a href="mailto:guidetosuccessrs@gmail.com">guidetosuccessrs@gmail.com</a> from the address you paid with, and we will send it again.</li>
<li>Your code is for you only. Please do not share it.</li>
</ul>
<p style="color:#5b6070;font-size:14px">Stripe has also emailed you a receipt for your payment.</p>`);
  res.headers.append('Set-Cookie', await sessionCookie(env, email, expires));
  return res;
}

// School licence: `n` one-use student codes. A student logs in with their own email and one code;
// the first login ties that code to that email until the licence ends.
async function makeSeats(env, id, email, expires, n) {
  const codes = [], hashes = [];
  for (let i = 0; i < n; i++) {
    const code = newCode(), h = await codeHash(env, code);
    codes.push(code); hashes.push(h);
    await env.MEMBERS.put('seat:' + h, JSON.stringify({school: id, teacher: email, expires, used: null}));
  }
  await env.MEMBERS.put('school:' + id, JSON.stringify({teacher: email, expires, hashes}));
  return codes;
}
async function schoolPage(env, rec) {
  const date = new Date(rec.expires).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'});
  const res = page('Your school licence', `<h1>Thank you, your school licence is ready</h1>
<p>Your licence runs until <b>${date}</b> and includes <b>${rec.seats.length} student codes</b>, plus your own access as the teacher.</p>
<p><b>Your own teacher code</b> (log in with <b>${escH(rec.email)}</b>):</p><p class="code">${escH(rec.code)}</p>
<h2 style="font-size:20px;margin-top:28px">Student codes</h2>
<p>Give one code to each student. They open ${HOST()}, click <b>Log in</b>, and enter their own email and the code. Each code works for one student only. Each student is then emailed their login details. We have emailed you these codes too.</p>
<p>To see who has joined and how they are doing, log in and open <b>My account</b>, then <b>Class dashboard</b>.</p>
<p><a class="btn" href="#" onclick="print();return false">Print or save this page</a></p>
<ol style="font:600 17px/1.9 ui-monospace,monospace">${rec.seats.map(c => `<li>${escH(c)}</li>`).join('')}</ol>
<p style="color:#5b6070;font-size:14px">Save or print this page now. If you lose it, email <a href="mailto:guidetosuccessrs@gmail.com">guidetosuccessrs@gmail.com</a> from the address you paid with. Stripe has also emailed you a receipt.</p>`);
  res.headers.append('Set-Cookie', await sessionCookie(env, rec.email, rec.expires));
  return res;
}
// If this code is an unused school seat (or one already tied to this email), give the student access.
async function useSeat(env, email, h, code) {
  const k = 'seat:' + h, seat = JSON.parse(await env.MEMBERS.get(k) || 'null');
  if (!seat || seat.expires < Date.now() || (seat.used && seat.used !== email)) return null;
  const u = (await getUser(env, email)) || {email, codes: [], expires: 0, log: []};
  if (!u.codes.includes(h)) u.codes.push(h);
  u.expires = Math.max(u.expires, seat.expires);
  const first = !seat.used;
  if (first) { u.log.push({at: new Date().toISOString(), note: 'school seat from ' + seat.teacher}); seat.used = email; seat.at = Date.now(); await env.MEMBERS.put(k, JSON.stringify(seat)); }
  await putUser(env, email, u);
  if (first) await newMember(env, 'student joined with a school code', email, 'School licence bought by ' + seat.teacher);
  if (first) await sendMail(env, email, 'Welcome to Guide to A-Level RS', codeMail(email, code, u.expires, 'Welcome! Your school has given you access to Guide to A-Level RS. Here is your access code.')
    .replace('<p>Guide to A-Level RS</p>', '<p style="font-size:14px;color:#5b6070">Your progress is saved to your login, so it follows you onto any device. Because this access comes from your school, your teacher can see when you last revised, the topics you have read, and your quiz and timed-exam scores.</p><p>Guide to A-Level RS</p>'));
  return u;
}

// "Forgot my code": email a fresh code, only to an email that already has access. Always gives the same reply.
async function resend(request, env) {
  const b = await request.json().catch(() => ({})), email = cleanEmail(b.email);
  if (!mailOn(env)) return json({error: 'Emailed codes are not switched on yet.'}, 503);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({error: 'Enter the email you used.'}, 400);
  const k = 'resend:' + email, n = +(await env.MEMBERS.get(k) || 0);
  const msg = {ok: true, message: 'If that email has access, a new code is on its way. Can’t see it? Check your junk or spam folder.'};
  if (n >= 3) return json(msg);
  await env.MEMBERS.put(k, String(n + 1), {expirationTtl: 3600});
  const u = await getUser(env, email);
  if (!u || u.blocked || u.expires < Date.now()) return json(msg);
  const code = newCode();
  u.codes.push(await codeHash(env, code));
  u.log.push({at: new Date().toISOString(), note: 'code emailed on request'});
  await putUser(env, email, u);
  await sendMail(env, email, 'Your new Guide to A-Level RS access code', codeMail(email, code, u.expires, 'You asked for a new access code. Here it is (any old code still works too).'));
  return json(msg);
}

// Free sample sign-up (home page form). Everyone who signs up gets the free sample PDF.
// Only people who tick the marketing box are added to the Brevo mailing list, and the owner gets an email about each of them.
const OWNER = 'hussainsarfraz@yahoo.co.uk'; // where alerts go (private)
const CONTACT = 'guidetosuccessrs@gmail.com'; // public contact address and Reply-To
// Tell the owner about every new member: an email, plus a list on the admin page (in case email doesn't arrive).
async function newMember(env, kind, email, detail = '') {
  const at = new Date().toISOString();
  try {
    const list = JSON.parse(await env.MEMBERS.get('signups') || '[]');
    list.unshift({at, kind, email, detail}); await env.MEMBERS.put('signups', JSON.stringify(list.slice(0, 300)));
  } catch {}
  const when = new Date(at).toLocaleString('en-GB', {timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short'});
  return sendMail(env, OWNER, `New member: ${kind} (${email})`, `<div style="font:16px/1.5 system-ui,sans-serif;color:#15171c"><p><b>${escH(email)}</b> has joined Guide to A-Level RS.</p><p>Type: <b>${escH(kind)}</b>${detail ? `<br>${escH(detail)}` : ''}<br>When: ${escH(when)} (UK time)</p><p style="font-size:14px;color:#5b6070">You can see every sign-up on the admin page (${HOST()}/admin.html): enter your admin key and click "Recent sign-ups".</p></div>`);
}
const LIST_NAME = 'Free sample sign-ups';
const CONSENT_TEXT = 'Yes, email me revision tips, exam reminders and news about Guide to A-Level RS. I can unsubscribe at any time.';
const brevo = (env, path, init = {}) => fetch((env.BREVO_API || 'https://api.brevo.com/v3') + path, {...init, headers: {'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json'}});
// The Brevo list id: BREVO_LIST_ID if set, else the list called LIST_NAME (made the first time it is needed).
async function listId(env) {
  if (+env.BREVO_LIST_ID) return +env.BREVO_LIST_ID;
  const kept = +(await env.MEMBERS.get('brevolist') || 0);
  if (kept) return kept;
  const lists = await brevo(env, '/contacts/lists?limit=50&offset=0').then(r => r.json());
  let id = (lists.lists || []).find(l => l.name === LIST_NAME)?.id;
  if (!id) {
    let folder = (await brevo(env, '/contacts/folders?limit=10&offset=0').then(r => r.json()).catch(() => ({}))).folders?.[0]?.id;
    if (!folder) folder = (await brevo(env, '/contacts/folders', {method: 'POST', body: JSON.stringify({name: 'Guide to A-Level RS'})}).then(r => r.json())).id;
    const made = await brevo(env, '/contacts/lists', {method: 'POST', body: JSON.stringify({name: LIST_NAME, folderId: folder})});
    if (!made.ok) throw new Error('list ' + made.status + ' ' + (await made.text()).slice(0, 200));
    id = (await made.json()).id;
  }
  await env.MEMBERS.put('brevolist', String(id));
  return id;
}
const sampleUrl = async (env, origin) => { const exp = Date.now() + 30 * DAY; return `${origin}/free/free-sample.pdf?t=${exp}.${await hmac(env.SESSION_SECRET, 'free|' + exp)}`; };
async function subscribe(request, env) {
  const b = await request.json().catch(() => ({})), email = cleanEmail(b.email), consent = b.consent === true;
  if (b.website) return json({ok: true, url: '/'});
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) return json({error: 'Please enter a valid email address.'}, 400);
  const ip = request.headers.get('CF-Connecting-IP') || 'x', k = 'sub:' + ip, n = +(await env.MEMBERS.get(k) || 0);
  if (n >= 10) return json({error: 'Too many sign-ups from here. Please try again in an hour.'}, 429);
  await env.MEMBERS.put(k, String(n + 1), {expirationTtl: 3600});
  const url = await sampleUrl(env, new URL(request.url).origin);
  const sent = {};
  if (consent && mailOn(env)) {
    const at = new Date().toISOString();
    try {
      const r = await brevo(env, '/contacts', {method: 'POST', body: JSON.stringify({email, listIds: [await listId(env)], updateEnabled: true})});
      sent.listed = r.ok;
      if (!r.ok) await env.MEMBERS.put('mailerror', `${at} contact ${r.status} ${(await r.text()).slice(0, 300)}`);
    } catch (e) { sent.listed = false; await env.MEMBERS.put('mailerror', `${at} contact ${e}`); }
    // Record of consent: when, and the exact words they agreed to.
    await env.MEMBERS.put('lead:' + email, JSON.stringify({email, at, consent: CONSENT_TEXT, source: 'free sample form'}));
    sent.owner = await sendMail(env, OWNER, 'New mailing list sign-up: ' + email, `<div style="font:16px/1.5 system-ui,sans-serif"><p><b>${escH(email)}</b> downloaded the free sample and agreed to marketing emails.</p><p>They have been added to your Brevo list “${LIST_NAME}”.</p><p style="color:#5b6070;font-size:14px">${escH(at)} · They ticked: “${CONSENT_TEXT}”</p></div>`);
  }
  const sm = +(await env.MEMBERS.get('samplemail:' + email) || 0);
  if (sm < 3) {
    await env.MEMBERS.put('samplemail:' + email, String(sm + 1), {expirationTtl: 3600});
    sent.sample = await sendMail(env, email, 'Your free Guide to A-Level RS sample', `<div style="font:16px/1.5 system-ui,sans-serif;color:#15171c"><p>Thanks for your interest in Guide to A-Level RS.</p><p><a href="${escH(url)}" style="display:inline-block;background:#f0b429;color:#15171c;font-weight:800;border-radius:22px;padding:11px 20px;text-decoration:none">Download the free sample (PDF)</a></p><p>The link works for 30 days. The sample has one full topic from Ethics and one from Philosophy of Religion, with knowledge organisers and revision tasks.</p><p>${consent ? 'You also asked for revision tips and news by email. Every email has an unsubscribe link.' : 'We will not send you any other emails.'}</p><p>Guide to A-Level RS<br><a href="${SITE}">${HOST()}</a></p></div>`);
  }
  if (Object.values(sent).includes(false)) sent.error = String(await env.MEMBERS.get('mailerror') || '').slice(25, 160);
  return json({ok: true, url, sent});
}

async function login(request, env) {
  const b = await request.json().catch(() => ({}));
  const email = cleanEmail(b.email), code = cleanCode(b.code);
  const S = await getSettings(env);
  if (email && S.trialOn && S.trialCode && code === cleanCode(S.trialCode)) return startTrial(request, env, email, S);
  if (!email || code.length < 8) return json({error: 'Enter your email and access code.'}, 400);
  const k = 'tries:' + email, tries = +(await env.MEMBERS.get(k) || 0);
  if (tries >= 10) return json({error: 'Too many attempts. Try again in an hour.'}, 429);
  const h = await codeHash(env, code);
  let u = await getUser(env, email);
  if (!u || !u.codes.some(c => same(c, h))) u = (await useSeat(env, email, h, code)) || u;
  if (!u || !u.codes.some(c => same(c, h))) { await env.MEMBERS.put(k, String(tries + 1), {expirationTtl: 3600}); return json({error: 'That email and code did not match.'}, 401); }
  if (u.blocked) return json({error: 'This account has been switched off. Please get in touch.'}, 403);
  if (u.expires < Date.now()) return json({error: u.trial && !paidUser(u) ? 'Your free trial has ended. Get a year\u2019s access to carry on: your progress is saved and comes back when you log in.' : 'Your access has ended. Renew to keep revising.', ended: true}, 403);
  try { const fresh = await getUser(env, email); fresh.lastLogin = Date.now(); await putUser(env, email, fresh); } catch {}
  return json({ok: true}, 200, {'Set-Cookie': await sessionCookie(env, email, u.expires)});
}

const paidUser = u => (u.log || []).some(l => /^(stripe |school seat)/.test(l.note || ''));
// Free trial with a shared code (admin page > Site settings). Typed into the normal login form with the person's own
// email. One trial per email, at most trialCap new trials a day. They get their own code by email and are logged in.
async function startTrial(request, env, email, S) {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({error: 'Please enter a valid email address.'}, 400);
  const u = await getUser(env, email);
  if (u && u.expires > Date.now() && !u.blocked) return json({error: 'You already have access. Log in with the access code you were emailed, or use "Forgot your code?" below.'}, 409);
  // An email that has ever had an account cannot start a trial: a trial would add a new code to that person's record.
  if (u) return json({error: 'This email already has an account. Log in with your code, or renew to carry on.', ended: true}, 403);
  if (u?.blocked) return json({error: 'This account has been switched off. Please get in touch.'}, 403);
  if (await env.MEMBERS.get('trial:' + email) || u?.trial) return json({error: 'This email has already had a free trial. Get a year\u2019s access to carry on.', ended: true}, 403);
  const dk = 'trials:' + utcDay(), n = +(await env.MEMBERS.get(dk) || 0);
  if (n >= S.trialCap) { await problem(env, 'Free trial daily limit reached', `${n} trials started today; ${email} was turned away. Raise the limit on the admin page if this is expected.`); return json({error: 'Free trials are full for today. Please try again tomorrow.'}, 429); }
  await env.MEMBERS.put(dk, String(n + 1), {expirationTtl: 3 * 86400});
  await env.MEMBERS.put('trial:' + email, new Date().toISOString(), {expirationTtl: 3 * 365 * 86400});
  const g = await grant(env, email, S.trialDays, 'free trial (shared code)');
  const nu = await getUser(env, email); nu.trial = true; nu.lastLogin = Date.now(); await putUser(env, email, nu);
  await sendMail(env, email, 'Your Guide to A-Level RS free trial', codeMail(email, g.code, g.expires, `Your ${S.trialDays}-day free trial of Guide to A-Level RS has started. You are logged in already; to log in on another device, use this access code.`));
  await newMember(env, 'free trial', email, `${S.trialDays} days`);
  return json({ok: true, trial: true}, 200, {'Set-Cookie': await sessionCookie(env, email, g.expires)});
}
// Once, in the last 3 days of a trial (on any visit), email a reminder with the buy link.
async function trialReminder(env, u) {
  try {
    const left = u.expires - Date.now();
    if (left > 3 * DAY || u.trialReminded || paidUser(u)) return;
    u.trialReminded = true; await putUser(env, u.email, u);
    const o = await offer(env), days = Math.max(1, Math.ceil(left / DAY));
    await sendMail(env, u.email, `Your free trial ends in ${days} day${days === 1 ? '' : 's'}`, `<div style="font:16px/1.5 system-ui,sans-serif;color:#15171c"><p>Your Guide to A-Level RS free trial ends on <b>${ukLong(u.expires)}</b>.</p><p>To keep every topic, quiz, exam plan and your saved progress, get a year's access for <b>${escH(o.price)}</b> (one-off payment, not a subscription). Pay with this email address (${escH(u.email)}) so your progress carries on.</p><p><a href="${escH(o.buy)}" style="display:inline-block;background:#f0b429;color:#15171c;font-weight:800;border-radius:22px;padding:11px 20px;text-decoration:none">Get a year's access</a></p><p>Guide to A-Level RS</p></div>`);
  } catch {}
}

// Progress saved to the login: {data: {key: value}, t: {key: time}}. The browser merges; the server keeps the newest per key.
const SYNC_KEYS = ['rag', 'track', 'srs', 'essays', 'stances', 'act', 'exam-history', 'quiz-history', 'exlevel', 'qkeys', 'es-last'];
const getProg = async (env, email) => JSON.parse(await env.MEMBERS.get('prog:' + email) || 'null') || {data: {}, t: {}};
async function progress(request, env, u) {
  const p = await getProg(env, u.email);
  if (request.method === 'GET') return json(p, 200, {'Cache-Control': 'private, no-store'});
  const raw = await request.text();
  if (raw.length > 800000) return json({error: 'Too much data.'}, 413);
  if (env.origin && await usageGet(env.origin, 'w') >= lim(env, 'w') * 0.8) return json({ok: false, deferred: true, error: 'Busy today: progress is kept on this device and saved later.'}, 202);
  let b; try { b = JSON.parse(raw); } catch { return json({error: 'Bad data.'}, 400); }
  let changed = false;
  for (const k of SYNC_KEYS) {
    if (!b.data || !(k in b.data)) continue;
    const t = +(b.t?.[k]) || Date.now();
    if (t >= (p.t[k] || 0)) { p.data[k] = b.data[k]; p.t[k] = Math.min(t, Date.now() + 6e4); changed = true; }
  }
  if (changed) { p.seen = Date.now(); await env.MEMBERS.put('prog:' + u.email, JSON.stringify(p)); }
  return json({ok: true, t: p.t});
}

// The teacher's school licences. Licences sold before the index existed are found once by scanning the seats.
async function teacherSchools(env, u) {
  if (u.school) return u.school;
  const ids = new Set();
  if ((u.log || []).some(l => /^stripe /.test(l.note || ''))) {
    let cursor;
    do {
      const r = await env.MEMBERS.list({prefix: 'seat:', cursor});
      for (const k of r.keys) {
        const s = JSON.parse(await env.MEMBERS.get(k.name) || 'null');
        if (s && s.teacher === u.email) {
          ids.add(s.school);
          const ix = JSON.parse(await env.MEMBERS.get('school:' + s.school) || 'null') || {teacher: u.email, expires: s.expires, hashes: []};
          if (!ix.hashes.includes(k.name.slice(5))) { ix.hashes.push(k.name.slice(5)); await env.MEMBERS.put('school:' + s.school, JSON.stringify(ix)); }
        }
      }
      cursor = r.list_complete ? null : r.cursor;
    } while (cursor);
  }
  u.school = [...ids];
  await putUser(env, u.email, u);
  return u.school;
}
// A teacher is someone whose own payment was a school licence (its claim record lists seat codes).
async function isTeacher(env, u) {
  if (u.school) return u.school.length > 0;
  for (const l of u.log || []) {
    const id = (l.note || '').match(/^stripe (cs_\S+)/)?.[1];
    if (id && JSON.parse(await env.MEMBERS.get('claim:' + id) || 'null')?.seats) return true;
  }
  return false;
}
const dayN = t => Math.floor(t / DAY);
function summary(p) {
  const a = p.data.act || {}, days = Object.keys(a.days || {}).map(Number).sort((x, y) => y - x);
  let streak = 0, d = dayN(Date.now()); if (!(a.days || {})[d]) d--; while ((a.days || {})[d]) { streak++; d--; }
  // Students write this data themselves, so the teacher only ever gets plain numbers and short text from it.
  const num = v => Number.isFinite(+v) ? Math.round(+v * 10) / 10 : 0, txt = v => String(v ?? '').slice(0, 200);
  const arr = v => Array.isArray(v) ? v : [];
  const qh = arr(p.data['quiz-history']).slice(-10).reverse().map(q => ({t: num(q?.t), score: num(q?.score), of: num(q?.of), pc: q?.pc == null ? null : num(q.pc), label: txt(q?.label)}));
  const eh = arr(p.data['exam-history']).slice(-10).reverse().map(q => ({t: num(q?.t), est: txt(q?.est), label: txt(q?.label)}));
  const tr = Object.values(p.data.track || {}).reduce((c, v) => { if (['g', 'a', 'r'].includes(v)) c[v]++; return c; }, {g: 0, a: 0, r: 0});
  return {last: num(p.seen) || null, activeDays: days.length, streak, topics: Object.keys(a.topics || {}).length, quizzes: num(a.quizzes), best: num(a.best), cards: num(a.cards),
    exams: num(a.exams), quizHist: qh, examHist: eh, tracker: tr};
}
async function classView(env, u) {
  const ids = await teacherSchools(env, u);
  if (!ids.length) return json({error: 'Only teachers with a school licence can see a class dashboard.'}, 403);
  const schools = [];
  for (const id of ids) {
    const ix = JSON.parse(await env.MEMBERS.get('school:' + id) || 'null');
    if (!ix) continue;
    const students = [];
    let unused = 0;
    for (const h of ix.hashes) {
      const s = JSON.parse(await env.MEMBERS.get('seat:' + h) || 'null');
      if (!s || !s.used) { unused++; continue; }
      const su = await getUser(env, s.used);
      const joined = s.at || Date.parse((su?.log || []).find(l => /^school seat/.test(l.note || ''))?.at || '') || null;
      students.push({email: s.used, joined, ...summary(await getProg(env, s.used))});
    }
    students.sort((a, b) => (b.last || 0) - (a.last || 0));
    schools.push({id: id.slice(-6), expires: ix.expires, seats: ix.hashes.length, unused, students});
  }
  return json({schools}, 200, {'Cache-Control': 'private, no-store'});
}

async function admin(request, env, action) {
  // At most 10 wrong admin keys an hour from one internet address (only wrong tries cost a database save).
  const ip = request.headers.get('CF-Connecting-IP') || 'x', fk = 'adminfail:' + ip, fails = +(await env.MEMBERS.get(fk) || 0);
  if (fails >= 10) return json({error: 'Too many wrong admin keys. Try again in an hour.'}, 429);
  if (!env.ADMIN_KEY || !same(request.headers.get('X-Admin-Key') || '', env.ADMIN_KEY)) {
    await env.MEMBERS.put(fk, String(fails + 1), {expirationTtl: 3600});
    if (fails + 1 === 10) await problem(env, 'Admin key guessed wrong 10 times', `From internet address ${ip}. That address is locked out of the admin page for an hour. If this was not you, someone may be trying to guess your admin key: make sure it is long and not used anywhere else.`);
    return json({error: 'Wrong admin key.'}, 401);
  }
  const b = await request.json().catch(() => ({})), email = cleanEmail(b.email);
  if (action === 'problems') return json({problems: JSON.parse(await (env.raw || env.MEMBERS).get('problems') || '[]').map(x => ({...x, at: new Date(x.at).toLocaleString('en-GB', {timeZone: 'Europe/London'})}))});
  if (action === 'settings') return json(b.save ? await saveSettings(env, b.save) : {settings: await getSettings(env), defaults: DEFAULTS, live: isLive(env)});
  if (action === 'traffic') { try { return json(await traffic(env, false)); } catch (e) { return json({ok: false, error: String(e.message || e).slice(0, 300)}); } }
  if (action === 'usage') { const o = new URL(request.url).origin; return json({day: utcDay(), writes: await usageGet(o, 'w'), requests: await usageGet(o, 'r'), limits: LIMITS}); }
  if (action === 'signups') return json({signups: JSON.parse(await env.MEMBERS.get('signups') || '[]').map(x => ({...x, at: new Date(x.at).toLocaleString('en-GB', {timeZone: 'Europe/London'})}))});
  if (!email) return json({error: 'Enter an email.'}, 400);
  if (action === 'grant') {
    const days = Math.max(1, Math.min(1500, +b.days || 365)), g = await grant(env, email, days, 'admin: ' + String(b.note || '').slice(0, 100));
    const emailed = await sendMail(env, email, 'Your Guide to A-Level RS access code', codeMail(email, g.code, g.expires, `You have been given ${days < 60 ? `a ${days}-day free trial of` : 'access to'} Guide to A-Level RS. Here is your access code.`));
    return json({email, ...g, emailed});
  }
  if (action === 'newcode') {
    const u = await getUser(env, email);
    if (!u) return json({error: 'No member with that email.'}, 404);
    const code = newCode(); u.codes.push(await codeHash(env, code)); u.log.push({at: new Date().toISOString(), note: 'admin: new code'}); await putUser(env, email, u);
    const emailed = await sendMail(env, email, 'Your new Guide to A-Level RS access code', codeMail(email, code, u.expires, 'Here is a new access code for Guide to A-Level RS (any old code still works too).'));
    return json({email, code, expires: u.expires, emailed, newcode: true});
  }
  const u = await getUser(env, email);
  if (action === 'block' && u) { u.blocked = !!b.blocked; u.sv = (u.sv || 0) + 1; await putUser(env, email, u); }
  if (action === 'signout' && u) { u.sv = (u.sv || 0) + 1; await putUser(env, email, u); return json({email, signedOut: true}); }
  if (action === 'lookup' || action === 'block') {
    const mails = JSON.parse(await env.MEMBERS.get('mails:' + email) || '[]'), p = await getProg(env, email);
    let school = null;
    if (u) {
      const seatNote = (u.log || []).find(l => /^school seat from /.test(l.note || ''));
      if (seatNote) school = {role: 'student', teacher: seatNote.note.slice(17), joined: seatNote.at};
      else if (await isTeacher(env, u)) {
        const ids = await teacherSchools(env, u), lic = [];
        for (const id of ids) { const ix = JSON.parse(await env.MEMBERS.get('school:' + id) || 'null'); if (!ix) continue; let used = 0; for (const h of ix.hashes) if (JSON.parse(await env.MEMBERS.get('seat:' + h) || 'null')?.used) used++; lic.push({payment: id, expires: ix.expires, seats: ix.hashes.length, used}); }
        school = {role: 'teacher', licences: lic};
      }
    }
    return json(u ? {email, found: true, expires: u.expires, active: u.expires > Date.now() && !u.blocked, blocked: !!u.blocked, codes: u.codes.length, lastLogin: u.lastLogin || null, lastActive: p.seen || null, school, mails, log: u.log}
      : {email, found: false, mails});
  }
  const mailerror = await env.MEMBERS.get('mailerror');
  const o = new URL(request.url).origin, usage = {day: utcDay(), writes: await usageGet(o, 'w'), requests: await usageGet(o, 'r')};
  return json(u ? {email, expires: u.expires, codes: u.codes.length, blocked: !!u.blocked, log: u.log, mailerror, usage} : {email, found: false, mailerror, usage});
}

// Free-plan watch. Cloudflare's free plan allows 1,000 KV writes and 100,000 requests a day (reset 00:00 UTC).
// Each data centre keeps a rough count in its own cache (this costs no KV writes). Past 60% and 90% of a limit,
// the owner gets one email a day. Past 80% of writes, saving progress pauses (it stays on the device and retries),
// so logins and purchases keep working.
const LIMITS = {w: 1000, r: 100000};
const lim = (env, m) => +env['LIMIT_' + m.toUpperCase()] || LIMITS[m]; // LIMIT_W / LIMIT_R only for testing
const utcDay = () => new Date().toISOString().slice(0, 10);
const usageKey = (origin, m) => new Request(`${origin}/__usage/${utcDay()}/${m}`);
async function usageGet(origin, m) {
  try { const r = await caches.default.match(usageKey(origin, m)); return r ? +(await r.text()) || 0 : 0; } catch { return 0; }
}
async function usageAdd(env, origin, m, n) {
  if (!n) return;
  try {
    const before = await usageGet(origin, m), v = before + n;
    await caches.default.put(usageKey(origin, m), new Response(String(v), {headers: {'Cache-Control': 'max-age=172800'}}));
    for (const pc of [60, 90]) {
      const t = lim(env, m) * pc / 100;
      if (before < t && v >= t) {
        const k = `alert:${utcDay()}:${m}:${pc}`;
        if (await env.raw.get(k)) continue;
        await env.raw.put(k, '1', {expirationTtl: 3 * 86400});
        const what = m === 'w' ? `${v} of its 1,000 free daily database saves` : `${v.toLocaleString('en-GB')} of its 100,000 free daily requests`;
        await sendMail(env, OWNER, `Guide to A-Level RS: ${pc}% of a free Cloudflare limit used today`, `<div style="font:16px/1.5 system-ui,sans-serif;color:#15171c"><p>Your website has used about <b>${what}</b> today (${pc}%). The count resets at midnight UTC (midnight UK time in winter, 1am in summer).</p>
<p>${m === 'w' ? 'Nothing is broken. If saves run out, students’ progress keeps saving on their own device and catches up the next day, and logins and purchases keep working.' : 'If requests run out, the site stops responding until midnight UTC.'}</p>
<p><b>If you get this email on several days in a row, upgrade to the Workers Paid plan ($5 a month)</b>: in Cloudflare, open Workers &amp; Pages, then Plans. One or two emails during a busy week do not need an upgrade.</p><p>Guide to A-Level RS</p></div>`);
      }
    }
  } catch {}
}

export async function onRequest({request, env: rawEnv, params, waitUntil}) {
  const origin = new URL(request.url).origin, raw = rawEnv.MEMBERS;
  let writes = 0;
  const kv = raw && {get: (...a) => raw.get(...a), list: (...a) => raw.list(...a), put: (...a) => { writes++; return raw.put(...a); }, delete: (...a) => { writes++; return raw.delete(...a); }};
  SITE = String(rawEnv.SITE_URL || origin).replace(/\/$/, '');
  // No fallback to the Stripe key: without a proper SESSION_SECRET the API refuses to run (see handle()).
  const env = {...rawEnv, raw, origin, MEMBERS: kv, SESSION_SECRET: rawEnv.SESSION_SECRET && rawEnv.SESSION_SECRET.length >= 32 && rawEnv.SESSION_SECRET !== rawEnv.STRIPE_SECRET_KEY ? rawEnv.SESSION_SECRET : ''};
  let res;
  try { res = await handle(request, env, params, origin); } catch (e) { // errors from awaited routes (handle's own catch misses returned promises)
    await problem(env, 'Server error', String(e && e.stack || e).slice(0, 600), `${request.method} /api/${(params.route || []).join('/')}`);
    res = json({error: 'Server error. Please try again.'}, 500);
  }
  const done = (async () => { await usageAdd(env, origin, 'r', 1); await usageAdd(env, origin, 'w', writes); })();
  if (waitUntil) waitUntil(done); else await done;
  return res;
}
async function handle(request, env, params, origin) {
  const rawEnv = env;
  if (!env.MEMBERS || !env.SESSION_SECRET) return json({member: false, error: 'Site not fully set up yet.'}, 503);
  const route = (params.route || []).join('/'), m = request.method;
  try {
    if (route === 'me' && m === 'GET') {
      const u = await currentUser(request, env);
      const onTrial = !!(u?.trial && !paidUser(u));
      if (onTrial) await trialReminder(env, u);
      return json(u ? {member: true, email: u.email, expires: u.expires, teacher: await isTeacher(env, u), ...(onTrial ? {onTrial: true} : {}), ...(await offer(env))} : {member: false, ...(await offer(env))});
    }
    if (route.startsWith('full/') && m === 'GET') {
      const data = FULL[route.slice(5)];
      if (!data) return json({error: 'Not found'}, 404);
      if (!(await currentUser(request, env))) return json({error: 'Members only'}, 401);
      return json(data, 200, {'Cache-Control': 'private, no-store'});
    }
    if (route === 'claim' && m === 'GET') return claim(request, env);
    if (route === 'problem' && m === 'POST') {
      const b = JSON.parse((await request.text()).slice(0, 4000) || '{}'), msg = String(b.msg || '').slice(0, 300);
      const src = String(b.src || '');
      if (msg && !/^Script error\.?$/i.test(msg) && (!src || src.startsWith(origin))) await problem(env, 'Page error: ' + msg.slice(0, 90), `${msg}\n${src}${b.line ? ':' + b.line : ''}\nBrowser: ${String(b.ua || request.headers.get('User-Agent') || '').slice(0, 160)}`, 'Page ' + String(b.page || '/').slice(0, 80));
      return json({ok: true});
    }
    if (route === 'traffic' && m === 'GET' && new URL(request.url).searchParams.get('daily') === '1') { try { const t = await dailyTraffic(env); return json({ok: t.ok, error: t.error, day: t.day, emailed: t.emailed, note: t.note || 'Daily email trigger. The figures are in the email.'}); } catch (e) { return json({ok: false, error: String(e.message || e).slice(0, 300)}, 502); } }
    if (route === 'traffic' && m === 'GET') { try { const t = await traffic(env, new URL(request.url).searchParams.get('email') === '1'); return json({ok: t.ok, error: t.error, emailed: t.emailed, note: 'Weekly email trigger. The figures are on the admin page.'}); } catch (e) { return json({ok: false, error: String(e.message || e).slice(0, 300)}, 502); } }
    if (route === 'usage' && m === 'GET') return json({day: utcDay(), writes: await usageGet(origin, 'w'), requests: await usageGet(origin, 'r'), limits: {writes: LIMITS.w, requests: LIMITS.r}, note: 'Rough count for this data centre today (UTC).'}, 200, {'Cache-Control': 'no-store'});
    if (route === 'progress' || route === 'class') {
      const u = await currentUser(request, env);
      if (!u) return json({error: 'Please log in.'}, 401);
      if (route === 'class' && m === 'GET') return classView(env, u);
      if (route === 'progress' && (m === 'GET' || m === 'POST')) return progress(request, {...env, origin}, u);
    }
    // The AI essay marker costs money per essay, so it stays off until the owner chooses a provider and a monthly limit.
    if (route === 'mark' && m === 'POST') return json({error: 'The essay marker is not switched on yet'}, 503);
    if (route === 'login' && m === 'POST') return login(request, env);
    if (route === 'resend' && m === 'POST') return resend(request, env);
    if (route === 'subscribe' && m === 'POST') return subscribe(request, env);
    if (route === 'logout' && m === 'POST') return json({ok: true}, 200, {'Set-Cookie': 'gts=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'});
    if (route.startsWith('admin/') && m === 'POST') return admin(request, env, route.slice(6));
    return json({error: 'Not found'}, 404);
  } catch (e) {
    await problem(env, 'Server error', String(e && e.stack || e).slice(0, 600), `${request.method} /api/${route}`);
    return json({error: 'Server error. Please try again.'}, 500);
  }
}

// Used by functions/dl to check membership before handing out a download.
export async function memberFor(request, rawEnv) {
  const secret = rawEnv.SESSION_SECRET && rawEnv.SESSION_SECRET.length >= 32 && rawEnv.SESSION_SECRET !== rawEnv.STRIPE_SECRET_KEY ? rawEnv.SESSION_SECRET : '';
  if (!rawEnv.MEMBERS || !secret) return null;
  return currentUser(request, {...rawEnv, raw: rawEnv.MEMBERS, SESSION_SECRET: secret});
}
