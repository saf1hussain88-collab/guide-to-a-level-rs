/* Guide to A-Level RS: revision website for OCR A level Religious Studies (H573) and AS (H173).
   Same engine as the Eduqas site. Content comes from data/<paper>.json (free) and, on a hosted site with
   membership, data/<paper>-full.json; both are made by build/build.py from the Markdown topics in ocr/topics. */
{
const SUBJECTS = [
  {id: 'philosophy', name: 'Philosophy of religion', short: 'Philosophy', paper: 'Paper 1', code: 'H573/01', file: 'data/philosophy.json', full: 'data/philosophy-full.json'},
  {id: 'ethics', name: 'Religion and ethics', short: 'Ethics', paper: 'Paper 2', code: 'H573/02', file: 'data/ethics.json', full: 'data/ethics-full.json'},
  {id: 'dct', name: 'Developments in Christian thought', short: 'DCT', paper: 'Paper 3', code: 'H573/03', file: 'data/dct.json', full: 'data/dct-full.json'}
];
const LIVE = !!window.GTS_LIVE; // true on the hosted site: membership comes from the server
let BUY_URL = '';            // set by the server (/api/me) on the hosted site
let ME = {member: false};
const PAPER = {              // OCR: every question is one essay, with separate levels for AO1 and AO2. mins = minutes per 100 marks.
  AS: {label: 'AS', mins: 125, mk: 30, per: 2, paper: '1 hour 15 minutes, two 30-mark essays', src: 'AS exam style'},
  AL: {label: 'A level', mins: 100, mk: 40, per: 3, paper: '2 hours, three 40-mark essays', src: 'A level exam style'}
};

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('gts-' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('gts-' + k, JSON.stringify(v)); } catch {} touched(k); }
};

/* ---------- progress saved to the login (members on the hosted site) ---------- */
const SYNC_KEYS = ['rag', 'track', 'srs', 'essays', 'stances', 'act', 'exam-history', 'quiz-history', 'exlevel', 'qkeys', 'es-last'];
const SY = {t: (() => { try { return JSON.parse(localStorage.getItem('gts-synct')) || {}; } catch { return {}; } })(), dirty: new Set(), on: false, timer: 0, last: 0};
const syncSaveT = () => { try { localStorage.setItem('gts-synct', JSON.stringify(SY.t)); } catch {} };
function touched(k) {
  if (!SYNC_KEYS.includes(k)) return;
  SY.t[k] = Date.now(); syncSaveT(); SY.dirty.add(k);
  if (SY.on) { clearTimeout(SY.timer); SY.timer = setTimeout(syncPush, Math.max(8000, 45000 - (Date.now() - SY.last))); }
}
async function syncPush(leaving) {
  if (!SY.on || !SY.dirty.size) return;
  clearTimeout(SY.timer);
  const keys = [...SY.dirty], body = JSON.stringify({data: Object.fromEntries(keys.map(k => [k, store.get(k, null)])), t: Object.fromEntries(keys.map(k => [k, SY.t[k]]))});
  SY.dirty.clear(); SY.last = Date.now();
  const ok = await fetch('/api/progress', {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body, keepalive: !!leaving && body.length < 60000}).then(r => r.status === 200).catch(() => false);
  if (!ok) keys.forEach(k => SY.dirty.add(k));
  return ok;
}
const byT = (a, b) => { const m = new Map(); [...(a || []), ...(b || [])].forEach(x => x && m.set(x.t, x)); return [...m.values()].sort((x, y) => x.t - y.t).slice(-200); };
const MERGE = {
  act: (a, b) => ({days: {...b.days, ...a.days}, topics: {...b.topics, ...a.topics}, quizzes: Math.max(a.quizzes || 0, b.quizzes || 0), best: Math.max(a.best || 0, b.best || 0), cards: Math.max(a.cards || 0, b.cards || 0), exams: Math.max(a.exams || 0, b.exams || 0), ...(a.essay || b.essay ? {essay: 1} : {})}),
  'exam-history': byT, 'quiz-history': byT,
  essays: (a, b) => { const o = {...b}; for (const k in a) if (!o[k] || (a[k]?.t || 0) >= (o[k]?.t || 0)) o[k] = a[k]; return o; }
};
async function syncPull() {
  const p = await fetch('/api/progress', {credentials: 'same-origin'}).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!p) return;
  for (const k of SYNC_KEYS) {
    const sv = p.data?.[k], st = p.t?.[k] || 0, lt = SY.t[k] || 0, lraw = localStorage.getItem('gts-' + k);
    if (sv === undefined || sv === null) { if (lraw != null) { SY.t[k] = SY.t[k] || Date.now(); SY.dirty.add(k); } continue; }
    let lv = null; try { lv = JSON.parse(lraw); } catch {}
    let merged;
    if (lv == null) merged = sv;
    else if (MERGE[k] && typeof lv === 'object' && typeof sv === 'object') merged = MERGE[k](lv, sv);
    else if (typeof lv === 'object' && typeof sv === 'object' && !Array.isArray(lv)) merged = st > lt ? {...lv, ...sv} : {...sv, ...lv};
    else merged = st > lt ? sv : lv;
    try { localStorage.setItem('gts-' + k, JSON.stringify(merged)); } catch {}
    if (JSON.stringify(merged) !== JSON.stringify(sv)) { SY.t[k] = Date.now(); SY.dirty.add(k); } else SY.t[k] = st;
  }
  syncSaveT();
  rag = store.get('rag', {}); track = store.get('track', {}); srs = store.get('srs', null); drafts = store.get('essays', {}); stances = store.get('stances', {});
  ACT = store.get('act', ACT); state.es.qid = store.get('es-last', ''); 
  SY.on = true;
  if (SY.dirty.size) syncPush();
}
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') syncPush(true); });
addEventListener('pagehide', () => syncPush(true));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.floor(Math.random() * a.length)];
const today = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); };
const words = s => ((s || '').trim().match(/\S+/g) || []).length;
const NAVY = '#2b1736';

const D = {}, F = {};
let viewAs = LIVE ? 'free' : store.get('view', 'member');
let rag = store.get('rag', {});
let track = store.get('track', {});
let srs = store.get('srs', null);
let drafts = store.get('essays', {});
let stances = store.get('stances', {});
const state = {q: '', exam: 'all', sub: store.get('sub', 'all'), recall: {}, fc: {theme: 0, kind: 'terms', all: false}, drill: {mode: 'match'}, deb: {mode: 'side'}, es: {qid: store.get('es-last', '')}, em: store.get('exam-run', null)};

const member = () => viewAs === 'member';
const SUB = id => SUBJECTS.find(s => s.id === id);
const subs = () => SUBJECTS.filter(s => D[s.id] && (state.sub === 'all' || state.sub === s.id)).map(s => s.id);
const TH = (sub, n) => D[sub]?.themes.find(t => t.n === n);
const col = (sub, n) => TH(sub, n)?.colour || NAVY;
const tlabel = (sub, n) => `${SUB(sub).short} T${n}`;
const allTopics = () => Object.values(D).flatMap(d => d.themes.flatMap(t => t.topics.map(p => ({...p, theme: t, sub: d.id}))));
const findTopic = id => allTopics().find(t => t.id === id);
const paid = (sub, id) => member() ? (F[sub] || {})[id] : undefined;
const lvl = l => `<span class="lv ${l === 'A2' ? 'a2' : 'as'}">${esc(l)}</span>`;
const buyBtn = () => BUY_URL ? `<a class="btn" href="${esc(BUY_URL)}">Get a year's access</a>` : '<span class="btn">Get full access</span>';
const lockBox = what => `<div class="lock"><h3>${esc(what)} is for members</h3><p>Free: every topic’s spec check, nutshell and key terms, a quiz for every theme, the glossary, the countdown and the question of the day. Members also get the full notes, knowledge organisers, debate maps, essay plans, model essays, the synoptic map, smart flashcards and the essay marker.</p>${buyBtn()}${LIVE ? '<p class="note-sm" style="margin-top:10px">Already a member? <a href="#login">Log in</a>.</p>' : '<p class="note-sm" style="margin-top:10px">Preview: switch “Preview as” in the top bar to Member to see this.</p>'}</div>`;
const debs = (sub, p) => p ? (p.items || paid(sub, p.id) || []) : [];
const head = (title, text, c = NAVY, crumbs = '') => `<section class="phead" style="--c:${c}"><p class="crumbs"><a href="#">Home</a>${crumbs}</p><h1>${title}</h1>${text ? `<p>${text}</p>` : ''}</section>`;
const subPills = () => `<div class="filter" role="group" aria-label="Subject">${[['all', 'All papers'], ...SUBJECTS.filter(s => D[s.id]).map(s => [s.id, s.short])].map(([v, l]) => `<button class="pill" data-sub="${v}" aria-pressed="${state.sub === v}">${l}</button>`).join('')}</div>`;
const foot = () => { const home = location.hash.length < 2; return `<p class="foot">© 2026 Sarfraz Hussain · An independent revision resource for OCR A level Religious Studies${home ? '. Not affiliated with or endorsed by OCR (Cambridge OCR). OCR is a trade mark of its owner and is used here only to describe the course this guide covers' : ''}${LIVE ? ' · <a href="/terms.html">Terms</a> · <a href="/privacy.html">Privacy</a>' + (home ? ' · <a href="/terms.html#disclaimer">Disclaimer</a>' : '') : ''} · Contact: <a href="mailto:guidetosuccessrs@gmail.com">guidetosuccessrs@gmail.com</a></p>`; };

/* ---------- tell the site owner about problems (hosted site only; at most 3 reports per page load) ---------- */
let PROBS = 0;
function report(msg, src, line) {
  if (!LIVE || PROBS++ >= 3 || /^Script error\.?$/i.test(String(msg))) return;
  if (src && !String(src).startsWith(location.origin)) return; // browser extensions etc.
  fetch('/api/problem', {method: 'POST', headers: {'Content-Type': 'application/json'}, keepalive: true,
    body: JSON.stringify({msg: String(msg).slice(0, 300), src, line, page: location.hash.slice(0, 80) || '/', ua: navigator.userAgent.slice(0, 160)})}).catch(() => {});
}
addEventListener('error', e => { if (e.message) report(e.message, e.filename, e.lineno); });
addEventListener('unhandledrejection', e => report('Unhandled: ' + (e.reason?.message || e.reason), location.origin + '/app.js', 0));
/* ---------- loading ---------- */
async function load() {
  const get = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null);
  if (LIVE) { ME = await fetch('/api/me', {credentials: 'same-origin'}).then(r => r.json()).catch(() => ({member: false})); BUY_URL = ME.buy || ''; viewAs = ME.member ? 'member' : 'free'; }
  if (LIVE && ME.member) await syncPull();
  const fullUrl = s => LIVE ? (ME.member ? `/api/full/${s.id}` : null) : s.full;
  const [vids, ...res] = await Promise.all([get('data/videos.json'), ...SUBJECTS.flatMap(s => [get(s.file), fullUrl(s) ? get(fullUrl(s)) : null])]);
  VIDEOS = vids?.topics || {};
  if (SUBJECTS.some((x, i) => !res[2 * i])) report('Content failed to load: ' + SUBJECTS.filter((x, i) => !res[2 * i]).map(x => x.file).join(', '), location.origin + '/app.js', 0);
  if (LIVE && ME.member && SUBJECTS.some((x, i) => !res[2 * i + 1])) report('Members content failed to load for a logged-in member', location.origin + '/app.js', 0);
  SUBJECTS.forEach((s, i) => { if (res[2 * i]) { D[s.id] = res[2 * i]; F[s.id] = res[2 * i + 1] || {}; } });
  if (LIVE) { $('.view').outerHTML = `${!ME.member && BUY_URL ? `<a class="btn small getbtn" href="${esc(BUY_URL)}">Get access</a>` : ''}<a class="acct" href="#${ME.member ? 'account' : 'login'}">${ME.member ? 'My account' : 'Log in'}</a>`; }
  if (!srs) { srs = {}; const known = store.get('known', {}); for (const k in known) srs['ethics|' + k] = {b: 3, due: today() + 3}; store.set('srs', srs); }
  if ($('#viewas')) $('#viewas').value = viewAs;
  route();
}

/* ---------- navigation ---------- */
const TOOLS = [
  {id: 'essay', name: 'Essay builder', icon: 'pen', text: 'Plan and write an answer with an AO1/AO2 checklist'},
  {id: 'exam-mode', name: 'Timed exam', icon: 'clock', text: 'Real paper timings, then mark yourself'},
  {id: 'flashcards', name: 'Smart flashcards', icon: 'cards', text: 'Cards you get wrong come back sooner'},
  {id: 'drills', name: 'Scholar drills', icon: 'people', text: 'Match scholars to quotes and arguments'},
  {id: 'debate-practice', name: 'Debates and links', icon: 'scales', text: 'Take a side, then link across themes'},
  {id: 'quiz', name: 'Quick quiz', icon: 'quiz', text: 'Ten auto-marked questions'},
  {id: 'synoptic', name: 'Synoptic map', icon: 'link', text: 'See how every topic links across the three papers'},
  {id: 'today', name: 'Question of the day', icon: 'sun', text: 'One essay question and one recall question, every day'},
  {id: 'glossary', name: 'Glossary', icon: 'book', text: 'Every key term, A to Z'},
  {id: 'scholars', name: 'Scholars', icon: 'people', text: 'Scholar cards and a timeline'},
  {id: 'tracker', name: 'Progress tracker', icon: 'chart', text: 'Rate yourself on the spec'},
  {id: 'skills', name: 'Exam skills', icon: 'pen', text: 'Command words, frames, revision plan'}
];
const ICON = {
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="6" r="2.5"/><circle cx="12" cy="19" r="2.5"/><path d="M7.3 7.2l3.4 9.4M16.7 7.2l-3.4 9.4M7.5 6h9"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  cards: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/></svg>',
  quiz: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.5"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M8 7h7M8 11h7"/></svg>',
  people: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.5 0 4 1.5 4.5 4"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg>',
  scales: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v18M5 7h14M8 21h8"/><path d="M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/></svg>'
};
function nav() {
  const cur = location.hash.slice(1);
  let h = `<a href="#" class="${cur ? '' : 'on'}"><b>Home</b></a><h2>Practise</h2>` + TOOLS.slice(0, 6).map(t => `<a href="#${t.id}" class="${cur === t.id ? 'on' : ''}">${t.name}</a>`).join('');
  for (const s of SUBJECTS) {
    const d = D[s.id]; if (!d) continue;
    h += `<h2>${esc(s.paper)}: ${esc(s.name)}</h2>`;
    for (const t of d.themes) {
      const pre = `${s.id}-t${t.n}`;
      const open = cur === pre || cur.startsWith(pre + '-') || t.topics.some(p => p.id === cur);
      h += `<details style="--c:${t.colour}" ${open ? 'open' : ''}><summary>Theme ${t.n}: ${esc(t.title)}</summary>
        <a href="#${pre}" class="${cur === pre ? 'on' : ''}">Overview</a>
        ${t.topics.map(p => `<a href="#${p.id}" class="${cur === p.id ? 'on' : ''}"><span class="code">${p.code}</span><span>${esc(p.title)}</span><i class="dot ${rag[p.id] || ''}"></i></a>`).join('')}
        ${t.parts.map(p => `<a href="#${p.id}" class="${cur === p.id ? 'on' : ''}">${esc(p.label)}</a>`).join('')}</details>`;
    }
  }
  h += `<h2>Reference</h2>` + TOOLS.slice(6).map(t => `<a href="#${t.id}" class="${cur === t.id ? 'on' : ''}">${t.name}</a>`).join('');
  $('#nav').innerHTML = h;
}

/* ---------- router ---------- */
const VIEWS = {class: viewClass, plan: viewPlan, login: viewLogin, account: viewAccount, flashcards: viewFlash, quiz: viewQuiz, glossary: viewGlossary, scholars: viewScholars, tracker: viewTracker, skills: viewSkills, search: viewSearch, essay: viewEssay, 'exam-mode': viewExamMode, drills: viewDrills, 'debate-practice': viewDebate, synoptic: viewSynoptic, today: viewToday};
function render() {
  const h = decodeURIComponent(location.hash.slice(1));
  let html = null;
  if (!h) html = viewHome();
  else if (VIEWS[h]) html = VIEWS[h]();
  else if (D[h]) html = viewSubject(h);
  else {
    const m = h.match(/^([a-z]+)-(.+)$/);
    if (m && D[m[1]]) {
      const d = D[m[1]], tm = m[2].match(/^t(\d+)(?:-(\w+))?$/);
      if (tm) { const th = TH(d.id, +tm[1]); html = th ? (tm[2] ? viewPart(d, th, th.parts.find(p => p.kind === tm[2])) : viewTheme(d, th)) : null; }
      else { const tp = findTopic(h); html = tp ? viewTopic(d, tp) : null; if (tp && !ACT.topics[h]) act(x => { x.topics[h] = 1; }); }
    }
  }
  $('#main').innerHTML = html || `<div class="pad"><div class="paper"><h2 class="ph2">Page not found</h2><p><a href="#">Back to the start</a></p></div></div>`;
  if (html && LIVE && !ME.member && BUY_URL && !['login', 'account'].includes(h) && !(h === '' && ME.then)) $('#main').insertAdjacentHTML('afterbegin', `<div class="buybar"><span><b>Unlock the full guide:</b> every topic, knowledge organisers, exam plans, model answers and all quizzes for a year.</span><a class="btn small" href="${esc(BUY_URL)}"><span>Get a year's access, ${priceTag()}</span></a>${ME.schools ? `<a class="buylog" href="#login">Teachers: ${esc(ME.schools[0].seats)} students for ${esc(ME.schools[0].price)}</a>` : ''}<a class="buylog" href="#login">Already paid? Log in</a></div>`);
  if (html && LIVE && ME.onTrial && BUY_URL && !['login'].includes(h)) { const dl = Math.max(0, Math.ceil((ME.expires - Date.now()) / 864e5)); $('#main').insertAdjacentHTML('afterbegin', `<div class="buybar trialbar"><span><b>Free trial:</b> ${dl <= 0 ? 'ends today' : dl === 1 ? '1 day left' : `${dl} days left`} (until ${esc(new Date(ME.expires).toLocaleDateString('en-GB', {day: 'numeric', month: 'long'}))}). Keep your access and progress for a year.</span><a class="btn small" href="${esc(BUY_URL)}"><span>Get a year's access, ${priceTag()}</span></a></div>`); }
  if (html && LIVE && ME.notice) $('#main').insertAdjacentHTML('afterbegin', `<div class="sitenotice" role="note">${esc(ME.notice)}</div>`);
  if (html && (/^(ethics|philosophy|dct)-(t\d+-(ko|debates|apply|exam|answers)|\d[a-z])$/.test(h) || ['glossary', 'scholars', 'skills'].includes(h))) $('#main .phead')?.insertAdjacentHTML('beforeend', '<button class="btn small printbtn" data-print type="button">Print or save as PDF</button>');
  if (html && !LIVE && !member()) $('#main').insertAdjacentHTML('afterbegin', '<div class="sitenotice" role="note">Preview: you are seeing the site as a free visitor. Switch “Preview as” in the top bar to see the member version.</div>');
  tabs(h);
  if (h === 'flashcards') drawCard();
  if (h === 'essay') esChecks();
  if (h === 'exam-mode') tick();
}
function route() { render(); nav(); closeNav(); if (location.hash !== '#search') scrollTo(0, 0); }
const rerender = () => { const y = scrollY; render(); scrollTo(0, y); };

/* ---------- home / subject / theme / topic ---------- */
const SCALES = `<svg viewBox="0 0 400 320" aria-hidden="true"><g stroke="#2b1736" stroke-width="6" stroke-linejoin="round">
<path d="M40 300V130a50 50 0 0 1 100 0v170z" fill="#7b5cc4"/><path d="M150 300V90a50 50 0 0 1 100 0v210z" fill="#14a3a8"/><path d="M260 300V130a50 50 0 0 1 100 0v170z" fill="#c8466a"/>
<path d="M40 210h100M150 190h100M260 210h100M90 90v210M200 40v260M310 90v210" fill="none"/></g>
<g fill="#f0b429"><circle cx="90" cy="150" r="14"/><circle cx="200" cy="118" r="18"/><circle cx="310" cy="150" r="14"/></g>
<g fill="#fff" font-family="Fraunces,Georgia,serif" font-weight="700" font-size="20" text-anchor="middle"><text x="90" y="262">1</text><text x="200" y="262">2</text><text x="310" y="262">3</text></g>
<path d="M20 304h360" stroke="#f0b429" stroke-width="8" stroke-linecap="round"/></svg>`;
function themeCards(d) {
  const meter = th => { const c = {g: 0, a: 0, r: 0}; th.topics.forEach(p => rag[p.id] && c[rag[p.id]]++); const n = th.topics.length;
    return `<div class="meter" title="${c.g} green, ${c.a} amber, ${c.r} red of ${n}"><i style="width:${c.g / n * 100}%;background:#30a46c"></i><i style="width:${c.a / n * 100}%;background:#f5a524"></i><i style="width:${c.r / n * 100}%;background:#e5484d"></i></div>`; };
  return `<div class="themes">${d.themes.map(th => `<article class="tcard" style="--c:${th.colour}"><a href="#${d.id}-t${th.n}" class="hdr"><header><small>${SUB(d.id).short} · Theme ${th.n}</small><h3>${esc(th.title)}</h3></header></a>
    <ul>${th.topics.map(p => `<li><a href="#${p.id}"><span class="code">${p.code}</span><span>${esc(p.title)}</span>${lvl(p.level)}</a></li>`).join('')}</ul>${meter(th)}</article>`).join('')}</div>`;
}
// Big launch-offer card in the home hero, for visitors, while the offer runs.
function offerCard() {
  if (!LIVE || ME.member || !ME.then || !BUY_URL) return '';
  const days = Math.max(1, Math.ceil((Date.parse(ME.ends + 'T23:59:59Z') - Date.now()) / 864e5));
  return `<div class="offercard"><span class="offtag">Launch price</span>
    <span class="offprice">${esc(ME.price)}</span><span class="offthen">until ${esc(ukDate(ME.ends))}, then ${esc(ME.then)}</span>
    <span class="offwhat">A full year's access to every topic, knowledge organiser, exam plan, model answer and quiz.</span>
    <a class="offbtn" href="${esc(BUY_URL)}">Get the launch price</a>
    <span class="offend">${days <= 60 ? `${days} day${days === 1 ? '' : 's'} left at this price · ` : ''}One-off payment, not a subscription</span><button class="offfree" type="button" data-scroll="freebox">Not ready? Browse for free first</button></div>`;
}
/* ---------- exam countdown and revision plan ---------- */
// OCR June 2027 final timetable (checked 20 Dec 2026 on ocr.org.uk). All morning sessions.
const EXAMS = {
  al: [{sub: 'philosophy', name: 'Philosophy of religion', comp: 'A level H573/01', d: '2027-05-27'}, {sub: 'ethics', name: 'Religion and ethics', comp: 'A level H573/02', d: '2027-06-08'}, {sub: 'dct', name: 'Developments in Christian thought', comp: 'A level H573/03', d: '2027-06-16'}],
  as: [{sub: 'philosophy', name: 'Philosophy of religion', comp: 'AS H173/01', d: '2027-05-14'}, {sub: 'ethics', name: 'Religion and ethics', comp: 'AS H173/02', d: '2027-05-20'}, {sub: 'dct', name: 'Developments in Christian thought', comp: 'AS H173/03', d: '2027-05-25'}]
};
const dayNum = iso => Math.floor(Date.parse(iso + 'T00:00:00Z') / 864e5);
const longDate = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
const lvlPick = () => `<div class="filter" role="group" aria-label="Your course">${[['al', 'A level'], ['as', 'AS']].map(([v, l]) => `<button class="pill" data-exlevel="${v}" aria-pressed="${store.get('exlevel', 'al') === v}">${l}</button>`).join('')}</div>`;
function countdownBox() {
  const ex = EXAMS[store.get('exlevel', 'al')], t = today();
  const tiles = ex.map(e => { const n = dayNum(e.d) - t; const c = TH(e.sub, 1)?.colour || NAVY;
    return `<div class="cdt" style="--c:${c}"><b>${n > 0 ? n : n === 0 ? 'Today' : 'Done'}</b><span>${n > 1 ? 'days until' : n === 1 ? 'day until' : ''} ${esc(e.name)}</span><small>${esc(e.comp)} · ${esc(longDate(e.d))}, morning</small></div>`; }).join('');
  return `<section class="band" style="padding-bottom:0"><div class="wrap"><h2 class="sec-h">Countdown to your exams</h2><p class="sec-p">OCR June 2027 dates. Always check your school's own exam timetable.</p>
    ${lvlPick()}<div class="cdgrid">${tiles}</div><p style="margin-top:14px"><a class="btn small" href="#plan">See my week-by-week revision plan</a></p></div></section>`;
}
function viewPlan() {
  const lv = store.get('exlevel', 'al'), ex = EXAMS[lv], t = today(), first = Math.min(...ex.map(e => dayNum(e.d)));
  const mon = t - ((new Date().getDay() + 6) % 7), weeks = Math.max(0, Math.ceil((first - mon) / 7));
  const themes = SUBJECTS.flatMap(s => (D[s.id]?.themes || []).map(th => ({s, th}))).sort((a, b) => a.th.n - b.th.n || SUBJECTS.indexOf(a.s) - SUBJECTS.indexOf(b.s));
  const review = Math.min(2, Math.max(0, weeks - themes.length)), content = weeks - review;
  const wk = i => new Date((mon + 7 * i) * 864e5).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'});
  const rows = []; let nowBox = '';
  for (let i = 0; i < weeks; i++) {
    if (i < content) {
      const per = content / themes.length, kOf = j => Math.min(themes.length - 1, Math.floor(j / Math.max(per, 1))), k = kOf(i), {s, th} = themes[k];
      const firstWeek = i === 0 || kOf(i - 1) !== k;
      const mine = [...Array(weeks).keys()].filter(j => j < content && kOf(j) === k), pos = mine.indexOf(i), n = mine.length;
      // Spread the theme's topics over its weeks; with one week, all of them. Later weeks revisit with practice.
      const tops = th.topics.filter(p => lv !== 'as' || p.level === 'AS'), chunk = Math.ceil(tops.length / Math.max(1, Math.min(n, Math.ceil(tops.length / 2)))), wkTops = tops.slice(pos * chunk, pos * chunk + chunk);
      const tasks = wkTops.length ? [`Read ${wkTops.length === tops.length ? 'every' : 'these'} ${lv === 'as' ? 'AS ' : ''}topic${wkTops.length > 1 ? 's' : ''} and make notes`, `<a href="#quiz">Quick quiz</a> on this theme`, '<a href="#flashcards">Flashcards</a> every day (10 minutes)'] : ['<a href="dl-note">Knowledge organiser</a> from memory, then check', 'Plan one essay in the <a href="#essay">essay builder</a>', '<a href="#drills">Scholar drill</a> on this theme'];
      const tlist = wkTops.length ? `<ul class="ptops">${wkTops.map(p => `<li class="${ACT.topics[p.id] ? 'done' : ''}"><a href="#${p.id}">${ACT.topics[p.id] ? '✓' : '○'} ${esc(p.code)} ${esc(p.title)}</a></li>`).join('')}</ul>` : '';
      if (i === 0) nowBox = `<div class="pnow" style="--c:${th.colour}"><b>This week: ${esc(s.short)} Theme ${th.n}</b>${wkTops.length ? `<span>${wkTops.filter(p => ACT.topics[p.id]).length} of ${wkTops.length} topics read</span>` : '<span>Practice week for this theme</span>'}</div>`;
      rows.push(`<li class="pw ${i === 0 ? 'now' : ''}" style="--c:${th.colour}"><span class="pwd">Week of ${wk(i)}</span><a href="#${s.id}-t${th.n}"><b>${esc(s.short)} Theme ${th.n}: ${esc(th.title)}</b></a>${tlist}<ul>${tasks.map(x => `<li>${x.replace('dl-note', `${s.id}-t${th.n}`)}</li>`).join('')}</ul></li>`);
    } else rows.push(`<li class="pw ${i === 0 ? 'now' : ''}" style="--c:${NAVY}"><span class="pwd">Week of ${wk(i)}</span><b>Exam practice</b><ul><li><a href="#exam-mode">Timed essays</a> under exam conditions, all three papers</li><li>Revisit every red on your <a href="#tracker">progress tracker</a></li><li>Flashcards: clear every due card</li></ul></li>`);
  }
  return `${head('Your revision plan', `A week-by-week plan from now to your first exam on ${esc(longDate(EXAMS[lv].reduce((a, e) => e.d < a ? e.d : a, '9999')))}. Adjust it to fit your school's timetable.`)}<div class="pad"><div class="paper">${lvlPick()}
    ${weeks ? `<p class="note-sm">${weeks} week${weeks === 1 ? '' : 's'} to go. Each theme gets about ${Math.max(1, Math.round(content / themes.length))} week${Math.round(content / themes.length) > 1 ? 's' : ''}${review ? `, with ${review} week${review > 1 ? 's' : ''} of exam practice at the end` : ''}.</p>${nowBox}<p class="note-sm">Topics you have opened get a tick${SY.on ? ', on any device you log in on' : ''}.</p><ol class="rplan">${rows.join('')}</ol>` : '<p>Your exams have started or finished. Good luck!</p>'}</div></div>${foot()}`;
}

/* ---------- progress: streaks and badges (saved in this browser) ---------- */
let ACT = store.get('act', {days: {}, topics: {}, quizzes: 0, best: 0, cards: 0, exams: 0});
const BADGES = [
  ['first', 'First step', 'Read your first topic', a => Object.keys(a.topics).length >= 1],
  ['explorer', 'Explorer', 'Open a topic in all 12 themes', a => new Set(Object.keys(a.topics).map(k => k.slice(0, -1))).size >= 12],
  ['reader', 'Bookworm', 'Read 20 different topics', a => Object.keys(a.topics).length >= 20],
  ['quiz', 'Quiz starter', 'Finish a quiz', a => a.quizzes >= 1],
  ['ace', 'Quiz ace', 'Score 90% or more on a quiz', a => a.best >= 90],
  ['cards', 'Card shark', 'Review 50 flashcards', a => a.cards >= 50],
  ['exam', 'Under pressure', 'Finish a timed exam question', a => a.exams >= 1],
  ['essay', 'Essay writer', 'Start an essay in the essay builder', () => Object.keys(drafts || {}).length >= 1],
  ['s3', '3-day streak', 'Revise 3 days in a row', a => streak(a) >= 3],
  ['s7', '7-day streak', 'Revise 7 days in a row', a => streak(a) >= 7],
  ['s30', '30-day streak', 'Revise 30 days in a row', a => streak(a) >= 30]
];
function streak(a = ACT) { let t = today(), n = 0; if (!a.days[t]) t--; while (a.days[t]) { n++; t--; } return n; }
const earned = () => BADGES.filter(b => { try { return b[3](ACT); } catch { return false; } }).map(b => b[0]);
function act(fn) {
  const before = new Set(earned());
  fn(ACT); ACT.days[today()] = 1; store.set('act', ACT);
  const fresh = BADGES.filter(b => !before.has(b[0]) && earned().includes(b[0]));
  const pb = $('#progress'); if (pb) pb.outerHTML = progressBox();
  if (fresh.length) toast(`🏅 Badge unlocked: ${fresh.map(b => b[1]).join(', ')}`);
}
function quizDone(label, score, of) {
  const pc = Math.round(score / (of || 1) * 100);
  const h = store.get('quiz-history', []); h.push({t: Date.now(), label: String(label || 'Quiz').slice(0, 120), score, of, pc}); store.set('quiz-history', h.slice(-200));
  act(a => { a.quizzes++; a.best = Math.max(a.best, pc); });
}
function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.append(t); setTimeout(() => t.classList.add('show'), 10); setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, 3500);
}
function progressBox() {
  const have = new Set(earned()), s = streak(), n = Object.keys(ACT.topics).length;
  const total = Object.values(D).reduce((a, d) => a + d.themes.reduce((b, th) => b + th.topics.length, 0), 0);
  return `<section class="band" id="progress" style="padding-bottom:0"><div class="wrap"><h2 class="sec-h">Your progress</h2><p class="sec-p">${SY.on ? 'Saved to your login, so it follows you onto any device.' : 'Saved in this browser on this device. Members’ progress is saved to their login.'}</p>
    <div class="pstats"><div><b>🔥 ${s}</b><span>day streak</span></div><div><b>${n}<small> / ${total}</small></b><span>topics read</span></div><div><b>${have.size}<small> / ${BADGES.length}</small></b><span>badges</span></div></div>
    <div class="badges">${BADGES.map(b => `<div class="badge ${have.has(b[0]) ? 'got' : ''}" title="${esc(b[2])}"><span aria-hidden="true">${have.has(b[0]) ? '🏅' : '🔒'}</span><b>${esc(b[1])}</b><small>${esc(b[2])}</small></div>`).join('')}</div></div></section>`;
}

/* ---------- free mini quiz on the home page ---------- */
function miniStart() {
  const keys = Object.values(D).flatMap(d => d.themes.map(th => `${d.id}:${th.n}`));
  state.mini = {qs: shuffle(bankFor(keys).filter(q => q.q.startsWith('Which term'))).slice(0, 5), i: 0, score: 0, picked: null};
}
function miniHtml() {
  if (!state.mini) miniStart();
  const m = state.mini;
  if (!m.qs.length) return '';
  if (m.i >= m.qs.length) {
    const visitor = LIVE && !ME.member;
    return `<p class="mini-score">You scored ${m.score} out of ${m.qs.length}</p><p>${m.score >= 4 ? 'Great recall!' : m.score >= 2 ? 'Good start.' : 'Worth a look at the glossary.'} ${visitor ? 'Members get the full quiz on every theme, plus flashcards, exam plans and model answers.' : 'Keep going with the full quiz.'}</p>
      <div class="btns">${visitor && BUY_URL ? `<a class="btn" href="${esc(BUY_URL)}">Unlock every question, ${priceTag()}</a>` : '<a class="btn" href="#quiz">Take a full quiz</a>'}<button class="btn ghost2" type="button" data-mini="again">Try 5 more</button></div>`;
  }
  const q = m.qs[m.i], ans = m.picked;
  return `<p class="note-sm">Question ${m.i + 1} of ${m.qs.length} · Score ${m.score}</p><p class="qq">${esc(q.q)}</p>
    <div class="opts">${q.opts.map((o, i) => `<button class="opt ${ans != null ? (o === q.a ? 'right' : (i === ans ? 'wrong' : '')) : ''}" type="button" data-mini-opt="${i}" ${ans != null ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div>
    ${ans != null ? `<p class="score">${q.opts[ans] === q.a ? 'Correct!' : 'Not quite: the answer is ' + esc(q.a)}</p><button class="btn" type="button" data-mini="next">${m.i + 1 < m.qs.length ? 'Next question' : 'See my score'}</button>` : ''}`;
}
const miniBox = () => `<section class="band" style="padding-bottom:0"><div class="wrap"><h2 class="sec-h">Try a free 5-question quiz</h2><p class="sec-p">Key terms from all three papers. No sign-up needed.</p><div class="paper mini" id="mini">${miniHtml()}</div></div></section>`;

/* ---------- what's inside tour ---------- */
const TOUR = [
  ['tour-topic', 'Every topic in full', 'Clear notes for every OCR topic, with key terms, scholars, quotes and exam tips.'],
  ['tour-quiz', 'Auto-marked quizzes', 'Instant feedback on key terms, quotations and facts for every theme.'],
  ['tour-essay', 'Essay builder', 'Plan a 40-mark essay paragraph by paragraph with a checklist.'],
  ['tour-exam', 'Timed exam mode', 'The same timings as the real AS and A level exams, with a self-marking guide.'],
  ['tour-cards', 'Smart flashcards', 'Spaced repetition brings back the cards you find hardest.']
];
const tourBox = () => `<section class="band" style="padding-bottom:0"><div class="wrap"><h2 class="sec-h">What's inside</h2><p class="sec-p">A look at the tools you get. Swipe or scroll for more.</p>
  <div class="tour">${TOUR.map(([f, t, d]) => `<figure class="tshot"><img src="img/${f}.jpg" alt="Screenshot: ${esc(t)}" loading="lazy" width="390" height="700"><figcaption><b>${esc(t)}</b><span>${esc(d)}</span></figcaption></figure>`).join('')}</div></div></section>`;

/* ---------- FAQ ---------- */
const FAQ = [
  ['What is free?', 'Every topic’s spec check, nutshell and key terms, a retrieval quiz for every theme, the glossary, the exam countdown, the question of the day, streaks, the essay builder and timed essay practice.'],
  ['What do members get?', 'Full notes for every topic, knowledge organisers, debate maps, indicative plans, model essays, the synoptic map, smart flashcards with spaced repetition, and the essay marker.'],
  ['Which course is it for?', 'OCR A level Religious Studies (H573) and AS (H173): Paper 1 Philosophy of religion, Paper 2 Religion and ethics, and Paper 3 Developments in Christian thought. It is an independent resource, not affiliated with or endorsed by OCR (Cambridge OCR).'],
  ['How is OCR different from other boards?', 'Each OCR question is a single essay, worth 40 marks at A level and 30 at AS, with one level for knowledge (AO1) and a separate level for evaluation (AO2). Evaluation carries more of the marks (24 of 40 at A level), so every topic here leads with the debates and how to judge them.'],
  ['Are the questions real OCR questions?', 'No. Every question, plan and quiz is newly written to match the exam format. Use your school\'s copies of past papers alongside it.'],
  ['Is it finished?', 'Every topic on all three papers now has full notes. Model essays are being written, and every quotation is being checked against its source before launch.'],
  ['Is my progress saved?', 'Your quiz scores, flashcards, essay drafts, tracker ratings, streaks and badges are saved in this browser on this device.'],
  ['Credits', 'Fonts: Fraunces (The Fraunces Project Authors) and Atkinson Hyperlegible (Braille Institute of America), SIL Open Font Licence 1.1 (licences in the fonts folder). Bible quotations: World English Bible (public domain). Census figures: Office for National Statistics, Open Government Licence v3.0.'],
  ['Who writes it?', 'Sarfraz Hussain, who also writes Guide to Success RS for Eduqas. Contact: guidetosuccessrs@gmail.com']
];
const faqBox = () => `<section class="band" id="faq"><div class="wrap"><h2 class="sec-h">Questions and answers</h2><div class="faq">${FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a).replace('guidetosuccessrs@gmail.com', '<a href="mailto:guidetosuccessrs@gmail.com">guidetosuccessrs@gmail.com</a>').replace('the terms', '<a href="/terms.html">the terms</a>')}</p></details>`).join('')}</div></div></section>`;

// "Browse for free" panel on the home page, for visitors: the free sample topics and tools.
function freeBox() {
  const firsts = Object.values(D).flatMap(d => d.themes.map(th => ({d, th, tp: th.topics[0]})));
  return `<section class="band freebox" id="freebox"><div class="wrap"><p class="freetag">Free, no sign-up needed</p><h2 class="sec-h">What is free</h2>
    <p class="sec-p">Every topic’s spec check, nutshell and key terms; a retrieval quiz for every theme; the glossary; the exam countdown; and a new question every day. Start anywhere:</p>
    <div class="freegrid">${firsts.map(({d, th, tp}) => `<a class="freet" href="#${esc(tp.id)}" style="--c:${th.colour}"><span>${esc(SUB(d.id).short)} ${esc(tp.code)}</span><b>${esc(tp.title)}</b></a>`).join('')}</div>
    <div class="btns" style="margin-top:16px"><a class="btn small ghost2" href="#today">Question of the day</a><a class="btn small ghost2" href="#quiz">Quick quiz</a><a class="btn small ghost2" href="#glossary">Glossary</a><a class="btn small ghost2" href="#essay">Essay builder</a></div></div></section>`;
}
// Free sample PDF for an email (home page, visitors). The marketing tick box is optional and starts unticked.
const sampleBox = () => `<section class="band samplebox" id="freesample"><div class="wrap sampin"><div><p class="freetag">Free download</p><h2 class="sec-h">Get the free 22-page sample</h2>
    <p class="sec-p">Two full topics from this guide, with their knowledge organisers and revision tasks. Enter your email and we will send you the PDF.</p></div>
    <form id="sample-form" class="sampf" novalidate><label class="field"><span>Your email</span><input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label>
    <label class="hp" aria-hidden="true">Website <input type="text" name="website" tabindex="-1" autocomplete="off"></label>
    <label class="consent"><input type="checkbox" name="consent"> <span>Yes, email me revision tips, exam reminders and news about Guide to A-Level RS. I can unsubscribe at any time. <i>(Optional: you get the sample either way.)</i></span></label>
    <button class="btn" type="submit">Get the free sample</button><p class="small" id="sample-msg" role="status" aria-live="polite"></p>
    <p class="small">See our <a href="/privacy.html">privacy notice</a> for how we use your email.</p></form></div></section>`;
// Who the site is for: students and teachers.
function audienceBox() {
  return `<section class="band" style="padding-bottom:0"><div class="wrap"><h2 class="sec-h">Built for the 40-mark essay</h2><div class="aud">
    <div class="audc" style="--c:#5a3d9a"><h3>For students</h3><ul><li>Clear notes on every OCR topic, Year 1 and Year 2</li><li>Debate maps that turn each topic into an argued essay</li><li>An essay builder for one continuous 40-mark answer</li><li>Timed essays at OCR timings, then mark yourself</li><li>Quizzes, flashcards and a countdown to your three papers</li></ul><a class="btn small" href="#essay">Start revising</a></div>
    <div class="audc" style="--c:#0e6f74"><h3>For teachers</h3><ul><li>Original exam-style questions with indicative plans, never copied from past papers</li><li>A knowledge organiser and retrieval quiz for every theme</li><li>A specification map and tracker students can rate themselves on</li><li>Synoptic links across Philosophy, Ethics and DCT</li></ul><a class="btn small" href="#dct-t1">See a theme</a></div>
  </div></div></section>`;
}
function viewHome() {
  const visitor = LIVE && !ME.member;
  const stripes = Object.values(D).flatMap(d => d.themes.map(t => `<i style="background:${t.colour}"></i>`)).join('');
  const jump = `<label class="jump"><span>Go straight to a theme</span><select id="jump" aria-label="Go straight to a theme"><option value="">Choose a theme…</option>${Object.values(D).map(d => `<optgroup label="${esc(SUB(d.id).paper + ': ' + SUB(d.id).name)}">${d.themes.map(th => `<option value="${d.id}-t${th.n}">${esc(SUB(d.id).short)} Theme ${th.n}: ${esc(th.title)}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
  return `<section class="quick"><div class="quickin">${visitor ? '<button class="btn freebtn" type="button" data-scroll="freebox"><span aria-hidden="true">👀</span> Browse for free</button>' : ''}${jump}</div></section>
  <section class="band hero"><div><p class="kick">A level Religious Studies · OCR H573 and AS H173 · For students and teachers</p>
    <h1>Philosophy, ethics and Christian thought, topic by topic</h1>
    <p>Every topic on all three OCR papers, badged Year 1 or Year 2, written for the one-essay, 40-mark question. Read the notes, map the debates, then build and time your essays.</p>
    <div class="btns"><a class="btn" href="#essay">Build an essay</a><a class="btn ghost" href="#exam-mode">Try a timed essay</a></div></div>${offerCard() || SCALES}</section>
  <div class="stripes">${stripes}</div>${audienceBox()}${visitor ? freeBox() : ''}${visitor && ME.mail && !ME.hide?.sample ? sampleBox() : ''}${ME.hide?.countdown ? '' : countdownBox()}${qotdBox()}${miniBox()}${progressBox()}
  <section class="band"><div class="wrap"><h2 class="sec-h">Practise for the exam</h2><p class="sec-p">Every OCR mark comes from essays, so most of these tools build essay skills.</p>
    <div class="tools">${TOOLS.slice(0, 6).map(t => `<a class="tool" href="#${t.id}">${ICON[t.icon]}<b>${t.name}</b><span>${t.text}</span></a>`).join('')}</div></div></section>
  ${SUBJECTS.filter(s => D[s.id]).map(s => `<section class="band" style="padding-top:0"><div class="wrap"><h2 class="sec-h">${esc(s.paper)}: ${esc(s.name)}</h2><p class="sec-p">Year 1 topics (also on the AS) come first, then Year 2. The bar under each theme shows your own ratings.</p>${themeCards(D[s.id])}</div></section>`).join('')}
  <section class="band" style="padding-top:0"><div class="wrap"><h2 class="sec-h">Look things up</h2><div class="tools">${TOOLS.slice(6).map(t => `<a class="tool" href="#${t.id}">${ICON[t.icon]}<b>${t.name}</b><span>${t.text}</span></a>`).join('')}</div></div></section>${faqBox()}${foot()}`;
}
function viewSubject(sub) { return `${head(esc(SUB(sub).name))}<section class="band"><div class="wrap">${themeCards(D[sub])}</div></section>${foot()}`; }
const partBlurb = p => ({ko: 'Every topic on one page', debates: `${p.count || p.items?.length || ''} essay arguments mapped`, apply: 'One scenario, every view', exam: `${p.questions?.length || ''} original exam-style questions`, quiz: `${p.total} retrieval questions`, answers: `${p.items?.length || ''} full model answers`}[p.kind] || '');
function viewTheme(d, th) {
  return `<div style="--c:${th.colour}"><section class="phead"><p class="crumbs"><a href="#">Home</a> · <a href="#${d.id}">${esc(SUB(d.id).name)}</a></p><p class="crumbs" style="margin:0">Theme ${th.n}</p><h1>${esc(th.title)}</h1><p>${esc(th.blurb)}</p><p style="margin-top:8px;font:600 14px Archivo,sans-serif">${esc(th.spec)}</p></section>
  <div class="pad"><div class="paper"><h2 class="ph2">Topics</h2><ul class="tlist">${th.topics.map(p => `<li><a href="#${p.id}"><span class="code">${p.code}</span><span style="flex:1">${esc(p.title)}</span>${lvl(p.level)}<i class="dot ${rag[p.id] || ''}"></i></a></li>`).join('')}</ul></div>
  ${dlBox(d, th)}<div class="parts">${th.parts.map(p => `<a href="#${p.id}">${esc(p.label)}<span>${partBlurb(p)}</span></a>`).join('')}</div></div></div>${foot()}`;
}
// Downloads for a theme: PowerPoint slides from the notes, plus the book's knowledge organiser and revision tasks.
// OCR downloads are not made yet; add rows like ['knowledge-organiser.pdf', 'Knowledge organiser', 'PDF'] when they are.
const DLS = [];
function dlBox(d, th) {
  if (!DLS.length) return '';
  const base = `dl/${d.id}-t${th.n}-`, open = !LIVE || member();
  return `<div class="paper dlbox"><h2 class="ph2">Downloads</h2><div class="dlgrid">${DLS.map(([f, t, s]) => open
    ? `<a class="dl" href="${base}${f}" download><b>⬇ ${t}</b><span>${s}</span></a>`
    : `<a class="dl locked" href="${esc(BUY_URL || '#login')}"><b>🔒 ${t}</b><span>${s} · members only</span></a>`).join('')}</div>${open ? '' : '<p class="note-sm">Already a member? <a href="#login">Log in</a> to download.</p>'}</div>`;
}
let VIDEOS = {};
const ytId = v => (String(v).match(/^[\w-]{11}$/) || String(v).match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/) || [])[1] || (/^[\w-]{11}$/.test(v) ? v : '');
function watchBox(id) {
  const vs = (VIDEOS[id] || []).map(v => ({...v, id: ytId(v.url || v.id)})).filter(v => v.id);
  if (!vs.length) return '';
  return `<section class="paper watch"><h2 class="ph2">Watch</h2><ul class="vlinks">${vs.map(v => `<li><a href="https://www.youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener"><span class="vplay" aria-hidden="true">▶</span><span>Watch on YouTube: <b>${esc(v.title || 'video')}</b> by Philosophy and Ethics</span></a></li>`).join('')}</ul><p class="note-sm">Links open YouTube in a new tab. These videos belong to their creator; we do not own or host them.</p></section>`;
}
function viewTopic(d, tp) {
  const th = tp.theme, all = d.themes.flatMap(t => t.topics), k = all.findIndex(p => p.id === tp.id), prev = all[k - 1], next = all[k + 1];
  const body = tp.html || paid(d.id, tp.id);
  const terms = tp.terms.length ? `<section class="side inl"><h4>Define it</h4>${tp.terms.map(t => `<p><strong>${esc(t.t)}</strong> ${esc(t.d)}</p>`).join('')}</section>` : '';
  const content = body || `${tp.spec ? `<div class="spec">${tp.spec}</div>` : ''}${tp.nut ? `<div class="nut">${tp.nut}</div>` : ''}${terms}${lockBox('The full topic')}`;
  const r = rag[tp.id] || '';
  return `<div style="--c:${th.colour}"><section class="phead"><p class="crumbs"><a href="#">Home</a> · <a href="#${d.id}-t${th.n}">${SUB(d.id).short} Theme ${th.n}: ${esc(th.title)}</a></p>
    <div class="chips"><span class="lvl ${tp.level === 'A2' ? 'a2' : 'as'}">${tp.level === 'A2' ? 'Year 2 (A level only)' : 'Year 1 (AS and A level)'}</span>${tp.chips.map(c => `<span class="chip">${esc(c)}</span>`).join('')}</div><h1>${esc(tp.title)}</h1></section>
  <div class="pad"><div class="paper topic">${content}</div>${watchBox(tp.id)}
  <div class="rate" role="group" aria-label="Rate this topic"><b>How well do you know this topic?</b>${[['r', 'Not yet'], ['a', 'Getting there'], ['g', 'Confident']].map(([c, l]) => `<button class="rag-b ${c}" data-rag="${tp.id}" data-v="${c}" aria-pressed="${r === c}">${l}</button>`).join('')}
    <span style="flex:1"></span>${tp.terms.length >= 3 ? `<button class="btn small" data-quiztopic="${tp.id}">Test me on this topic</button>` : ''}</div>
  <div class="pager">${prev ? `<a href="#${prev.id}"><small>Previous</small>${prev.code} ${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a href="#${next.id}"><small>Next</small>${next.code} ${esc(next.title)}</a>` : `<a href="#${d.id}-t${th.n}-ko"><small>Next</small>Knowledge organiser</a>`}</div></div></div>${foot()}`;
}

/* ---------- theme parts ---------- */
function viewPart(d, th, p) {
  if (!p) return null;
  let inner = '';
  const pay = p.content ?? paid(d.id, p.id);
  if (p.kind === 'ko') inner = pay ? pay.map(k => `<h2 class="ph2">${esc(k.sub || 'Knowledge organiser')}</h2><div class="${esc(k.cls || 'ko')}">${k.html}</div>`).join('<hr style="margin:28px 0;border:0;border-top:2px dashed #d9dbe1">') : lockBox('The knowledge organiser');
  else if (p.kind === 'debates') inner = !debs(d.id, p).length ? lockBox('The debate maps') : `<p class="lead">${esc(p.lead)}</p>` + debs(d.id, p).map(x => `<div class="dmc"><h3>${esc(x.q)}</h3><div class="fa"><div class="f"><b>For</b>${esc(x.for)}</div><div class="g"><b>Against</b>${esc(x.against)}</div></div>
     <details class="reveal" style="margin-top:10px"><summary>Show a possible verdict</summary><p class="verdict">${esc(x.verdict)}</p></details></div>`).join('') + `<p><a class="btn small" href="#debate-practice">Practise taking a side</a></p>`;
  else if (p.kind === 'apply') inner = pay ? `<div class="case"><b>The scenario</b><br>${esc(pay.case)}</div><p>Decide what each view would say before you open it.</p>${pay.views.map(v => `<details class="reveal" style="display:block;margin:8px 0"><summary>${esc(v.h)}</summary><p>${esc(v.p)}</p></details>`).join('')}<p class="tip"><strong>Your turn:</strong> ${esc(pay.task.replace(/^Your turn:\s*/, ''))}</p>` : lockBox('Apply it');
  else if (p.kind === 'exam') {
    const f = state.exam, qs = p.questions.map((q, i) => ({...q, i})).filter(q => f === 'all' || q.level === f);
    inner = `<p class="examintro">${esc(p.intro)}</p><div class="filter" role="group" aria-label="Filter questions">${[['all', 'All questions'], ['AS', 'Year 1 content'], ['A2', 'Year 2 content']].map(([v, l]) => `<button class="pill" data-exam="${v}" aria-pressed="${f === v}">${l}</button>`).join('')}</div>
     ${qs.map(q => `<div class="exq"><p><span class="lvl ${q.level === 'A2' ? 'a2' : 'as'}">${esc(q.tag)}</span> <span class="src">${esc(q.src)}</span> <span class="m">${esc(q.marks)} marks</span></p><p class="qt">${esc(q.q)}</p>
       <div class="row">${pay ? `<details class="reveal"><summary>Show indicative plan</summary><div class="plan">${pay[q.i]}</div></details>` : '<span class="note-sm">Indicative plan in the full guide.</span>'}<button class="btn small" data-write="${q.id}">Write this answer</button></div></div>`).join('')}${pay ? '' : lockBox('Indicative plans')}`;
  } else if (p.kind === 'quiz') inner = viewRecall(p, pay);
  else if (p.kind === 'answers') inner = `<p class="lead">Two answers to the same question for each topic: a Level 3 essay and a Level 6 essay, with notes on what each does well and badly. Plan the question yourself first, then compare.</p>` + p.items.map(e => { const b = pay && pay[e.id];
      return `<div class="essay-n"><p><span class="lvl ${e.level === 'A2' ? 'a2' : 'as'}">${esc(e.tag)}</span> <span class="src">${esc(e.src)}</span></p><p class="qt" style="font-weight:700;font-size:17px">${esc(e.q)}</p>${b ? `<details class="reveal"><summary>Read the model essays</summary><div class="etext essay-full">${b.html}</div><div class="ecompare">${b.notes}</div></details>` : (pay ? '<p class="note-sm">Model essay being written. It will appear here.</p>' : '<p class="note-sm">Model essay for members.</p>')}</div>`; }).join('') + (pay ? '' : lockBox('Model answers'));
  return `<div style="--c:${th.colour}"><section class="phead"><p class="crumbs"><a href="#">Home</a> · <a href="#${d.id}-t${th.n}">${SUB(d.id).short} Theme ${th.n}: ${esc(th.title)}</a></p><h1>${esc(p.label)}</h1></section>
  <div class="pad"><div class="paper">${inner}</div><div class="parts">${th.parts.filter(x => x.id !== p.id).map(x => `<a href="#${x.id}">${esc(x.label)}<span>${partBlurb(x)}</span></a>`).join('')}</div></div></div>${foot()}`;
}
function viewRecall(p, more) {
  const items = more ? p.items.concat(more) : p.items, st = state.recall[p.id] || (state.recall[p.id] = {});
  const got = Object.values(st).filter(v => v === 1).length;
  return `<p class="lead">Cover your notes. Type an answer, check it, then mark yourself honestly.</p><p class="score" id="rscore">Score: ${got} / ${Object.keys(st).length} marked · ${items.length} questions</p>
    ${items.map((x, i) => `<div class="qcard"><span class="qn">Question ${i + 1}</span><p class="qq">${esc(x.q)}</p><textarea id="ra-${p.id}-${i}" aria-label="Your answer to question ${i + 1}"></textarea>
      <div class="row" style="margin-top:8px"><button class="btn small" data-reveal="${p.id}-${i}">Check answer</button></div>
      <div class="ans" id="rv-${p.id}-${i}" hidden><b>Answer</b>${esc(x.a)}<div class="row" style="margin-top:8px"><button class="rag-b g" data-mark="${p.id}" data-i="${i}" data-v="1" aria-pressed="${st[i] === 1}">I got it</button><button class="rag-b r" data-mark="${p.id}" data-i="${i}" data-v="0" aria-pressed="${st[i] === 0}">Not yet</button></div></div></div>`).join('')}
    ${more || p.total <= p.items.length ? '' : lockBox(`The other ${p.total - p.items.length} questions`)}`;
}

/* ---------- shared question bank ---------- */
function examBank(sublist = subs()) {
  return sublist.flatMap(sub => D[sub].themes.flatMap(th => { const p = th.parts.find(x => x.kind === 'exam'); if (!p) return [];
    const plans = paid(sub, p.id);
    return p.questions.map((q, i) => ({...q, sub, theme: th.n, ao: 'ESSAY', mk: +((q.marks.match(/(\d+)/) || [0, 40])[1]), style: /A level/.test(q.src) ? 'AL' : 'AS', plan: plans ? plans[i] : null})); }));
}
const qById = id => id ? examBank(SUBJECTS.filter(s => D[s.id]).map(s => s.id)).find(q => q.id === id) : null;
const minsFor = q => Math.round(q.mk * PAPER[q.style].mins / 100);
const planPoints = html => { const t = document.createElement('div'); t.innerHTML = html || ''; return [...t.querySelectorAll('p,li')].map(p => p.textContent.trim()).filter(Boolean); };

/* ---------- 1. essay builder ---------- */
const FRAME = {
  ESSAY: [['Claim', 'One argument that tests your line'], ['Knowledge', 'Explain the idea accurately (AO1)'], ['Evidence', 'A scholar, text, quotation or example'], ['Counter', 'The strongest reply to it'], ['Judgement', 'Which side wins, and why, linked to your line']],
  AO1: [['Define', 'Define the key idea precisely'], ['Explain', 'Explain how it works or why it is held'], ['Evidence', 'A scholar, quotation, text or example'], ['Link', 'Link back to the question']],
  AO2: [['Claim', 'One argument for or against the view'], ['Reason', 'Why someone would hold it'], ['Evidence', 'Scholar, example or source'], ['Counter', 'The best response to it'], ['Judgement', 'Which is stronger, and why']]
};
function vocab(q) {
  const d = D[q.sub];
  const terms = d.glossary.filter(g => g.theme === q.theme).map(g => g.t.toLowerCase());
  const names = [...new Set(d.scholars.map(s => s.name.split(' ').pop().toLowerCase()).concat(d.quotes.map(x => (x.who || '').split(/[ ,]/)[0].toLowerCase())))].filter(n => n.length > 2);
  const stop = new Set('which their there about would could should explain examine evaluate assess extent this view with from that have been into these those what when where while including reference according'.split(' '));
  const qw = [...new Set((q.q.toLowerCase().match(/[a-z’']{5,}/g) || []).filter(w => !stop.has(w)))];
  return {terms, names, qw};
}
function checkPara(txt, ao, v) {
  const t = ' ' + txt.toLowerCase() + ' ', has = re => re.test(t), n = words(txt);
  const ev = v.names.some(x => t.includes(x)) || /[“"‘][^”"’]{8,}/.test(txt) || has(/for example|for instance|such as|\b\d{1,2}:\d{1,3}\b/);
  if (ao === 'AO1') return {Define: v.terms.some(x => t.includes(x)) || (has(/\b(is|means|refers to|is defined as) /) && n > 8), Explain: n >= 40 && has(/because|this means|therefore|so that|as a result|in other words/), Evidence: ev, Link: v.qw.some(w => t.includes(w)) && has(/this shows|this explains|therefore|so |thus/)};
  if (ao === 'ESSAY') return {Claim: has(/one argument|it can be argued|supporters|some (would )?argue|a strength|a weakness|in support|firstly|the first/) || n > 15, Knowledge: n >= 40 && has(/because|this means|therefore|so that|as a result|in other words|argues|believed|taught/), Evidence: ev, Counter: has(/however|on the other hand|critics|in response|but |challenge/), Judgement: has(/therefore|on balance|stronger|weaker|more convincing|less convincing|this suggests|overall|thus|succeeds|fails/)};
  return {Claim: has(/one argument|it can be argued|supporters|some (would )?argue|a strength|a weakness|in support/) || n > 15, Reason: has(/because|since|as a result|this is due/), Evidence: ev, Counter: has(/however|on the other hand|critics|in response|but |challenge/), Judgement: has(/therefore|on balance|stronger|weaker|more convincing|less convincing|this suggests|overall|thus/)};
}
function viewEssay() {
  const bank = examBank(), q = bank.find(x => x.id === state.es.qid) || null;
  const opts = subs().map(sub => D[sub].themes.map(th => `<optgroup label="${SUB(sub).short} Theme ${th.n}: ${esc(th.title)}">${bank.filter(b => b.sub === sub && b.theme === th.n).map(b => `<option value="${b.id}" ${q && q.id === b.id ? 'selected' : ''}>${PAPER[b.style].label} · ${esc(b.q.slice(0, 90))}${b.q.length > 90 ? '…' : ''}</option>`).join('')}</optgroup>`).join('')).join('');
  const saved = Object.entries(drafts).filter(([id]) => qById(id)).sort((a, b) => b[1].t - a[1].t).slice(0, 6);
  let body = `${subPills()}<label class="field"><span>Choose a question</span><select class="sel" id="es-q"><option value="">Pick an exam-style question…</option>${opts}</select></label>
    <div class="row"><button class="btn small ghost" data-es-random="AL">Random A level question</button><button class="btn small ghost" data-es-random="AS">Random AS question</button></div>
    ${saved.length ? `<h3 class="th3">Your drafts</h3>${saved.map(([id, x]) => { const qq = qById(id); return `<a class="hit" href="#essay" data-es-open="${id}"><small style="--c:${col(qq.sub, qq.theme)}">${tlabel(qq.sub, qq.theme)} · ${PAPER[qq.style].label}</small><b>${esc(qq.q)}</b><p>${x.wc || 0} words · saved ${new Date(x.t).toLocaleDateString('en-GB')}</p></a>`; }).join('')}` : ''}`;
  if (q) {
    const dr = drafts[q.id] || {plan: {}, text: {}}, P = dr.plan, T = dr.text, ao = q.ao, c = col(q.sub, q.theme), d = D[q.sub];
    const sch = [...new Set(d.scholars.filter(s => s.theme === q.theme).map(s => s.name).concat(d.quotes.filter(x => x.theme === q.theme && x.who).map(x => whoName(x.who))))];
    const quotes = d.quotes.filter(x => x.theme === q.theme && x.who);
    const deb = TH(q.sub, q.theme).parts.find(x => x.kind === 'debates');
    const n = ao === 'AO1' ? 3 : 4; // OCR essays: four argued paragraphs
    const row = i => { const r = (P.rows || [])[i] || {};
      return `<div class="prow" style="--c:${c}"><h4>Paragraph ${i + 1}${ao !== 'AO1' ? ` <select class="sel" style="width:auto;min-height:36px;display:inline-block;margin-left:6px" data-es="rows.${i}.side" aria-label="Side for paragraph ${i + 1}">${['', 'For the view', 'Against the view'].map(o => `<option ${r.side === o ? 'selected' : ''}>${o}</option>`).join('')}</select>` : ''}</h4>
        <div class="grid2"><label class="field"><span>${ao === 'AO1' ? 'Point (the idea this paragraph explains)' : 'Argument'}</span><input data-es="rows.${i}.point" value="${esc(r.point)}"></label>
        <label class="field"><span>Scholar</span><select data-es="rows.${i}.scholar"><option value="">Choose…</option>${sch.map(s => `<option ${r.scholar === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label></div>
        <label class="field"><span>Evidence or quotation</span><select data-es="rows.${i}.quote"><option value="">Choose a quote from this theme…</option>${quotes.map(x => { const v = x.q + ' (' + x.who + ')'; return `<option value="${esc(v)}" ${r.quote === v ? 'selected' : ''}>${esc(whoName(x.who))}: ${esc(x.q.slice(0, 80))}</option>`; }).join('')}</select></label>
        ${ao !== 'AO1' ? `<label class="field"><span>Counter-argument and your judgement on it</span><input data-es="rows.${i}.counter" value="${esc(r.counter)}"></label>` : ''}</div>`; };
    const para = (key, label, frame) => `<label class="field"><span>${label}</span><textarea data-es-text="${key}" data-ao="${frame}" placeholder="${frame === 'intro' ? (ao === 'AO1' ? 'Define the key terms and say what the answer will cover.' : 'State your line of argument: agree, disagree or partly, and why.') : frame === 'concl' ? 'Answer the exact wording of the question.' : FRAME[ao].map(f => f[0]).join(' → ')}">${esc(T[key])}</textarea></label>${FRAME[frame] ? `<div class="checks" id="ck-${key}">${FRAME[frame].map(f => `<span class="ck" title="${esc(f[1])}">${f[0]}</span>`).join('')}</div>` : ''}<p class="wc" id="wc-${key}"></p>`;
    body += `<div style="--c:${c}">
      <div class="qbox" style="margin-top:16px"><small>${tlabel(q.sub, q.theme)} · ${esc(q.tag)} · ${PAPER[q.style].label} exam style · ${esc(q.marks)} marks · about ${minsFor(q)} minutes</small><p class="qt">${esc(q.q)}</p></div>
      <details class="reveal" style="display:block;margin:0 0 12px"><summary>Ideas bank for this theme</summary>
        ${deb ? debs(q.sub, deb).map(x => `<div class="dmc"><h3>${esc(x.q)}</h3><div class="fa"><div class="f"><b>For</b>${esc(x.for)}</div><div class="g"><b>Against</b>${esc(x.against)}</div></div></div>`).join('') : ''}
        <p class="note-sm"><b>Key terms:</b> ${esc(d.glossary.filter(g => g.theme === q.theme).map(g => g.t).join(', '))}</p></details>
      <h3 class="ph2" style="font-size:22px">Step 1: plan</h3>
      ${ao !== 'AO1' ? `<label class="field"><span>Line of argument</span><select data-es="line"><option value="">Choose…</option>${['Agree', 'Disagree', 'Partly agree'].map(o => `<option ${P.line === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>` : ''}
      ${Array.from({length: n}, (_, i) => row(i)).join('')}
      <h3 class="ph2" style="font-size:22px">Step 2: write</h3>
      <p class="note-sm">The ticks under each paragraph check for the claim, knowledge, evidence, counter and judgement as you type. Each essay is marked for knowledge (AO1) and evaluation (AO2), so every paragraph needs both. The ticks are a guide to structure, not a mark.</p>
      ${para('intro', 'Introduction', 'intro')}
      ${Array.from({length: n}, (_, i) => para('p' + i, `Paragraph ${i + 1}<span id="pl-${i}">${((P.rows || [])[i] || {}).point ? ': ' + esc(P.rows[i].point) : ''}</span>`, ao)).join('')}
      ${para('concl', 'Conclusion', 'concl')}
      <p class="score" id="es-total"></p>
      <div class="row"><button class="btn" data-es-copy="1">Copy my essay</button><button class="btn ghost small" data-es-clear="1">Start again</button><a class="btn ghost small" href="#exam-mode" data-em-q="${q.id}">Do it under timed conditions</a></div>
      ${markerBox(q)}
      <h3 class="ph2" style="font-size:22px;margin-top:22px">Step 3: compare</h3>
      ${q.plan ? `<details class="reveal"><summary>Compare with the indicative plan</summary><div class="plan">${q.plan}</div></details>` : lockBox('The indicative plan')}
      ${TH(q.sub, q.theme).parts.some(x => x.kind === 'answers') ? `<p style="margin-top:10px"><a href="#${q.sub}-t${q.theme}-answers">Read the model answers for this theme</a></p>` : ''}</div>`;
  }
  return `${head('Essay builder', `Plan with scholars and quotes from the guide, write paragraph by paragraph, and check each one against our essay frame. ${SY.on ? 'Drafts are saved to your login.' : 'Drafts save in this browser.'}`)}<div class="pad"><div class="paper">${body}</div></div>${foot()}`;
}
function esSave(q) { const dr = drafts[q.id]; dr.t = Date.now(); dr.wc = Object.values(dr.text || {}).reduce((a, s) => a + words(s), 0); store.set('essays', drafts); if (!ACT.days[today()] || !ACT.essay) act(a => { a.essay = 1; }); }
function esChecks() {
  const q = qById(state.es.qid); if (!q) return;
  const v = vocab(q); let tot = 0;
  document.querySelectorAll('[data-es-text]').forEach(el => {
    const k = el.dataset.esText, txt = el.value, n = words(txt); tot += n;
    const w = document.getElementById('wc-' + k); if (w) w.textContent = n ? `${n} words` : '';
    const box = document.getElementById('ck-' + k);
    if (box && FRAME[el.dataset.ao]) { const r = checkPara(txt, el.dataset.ao, v); box.querySelectorAll('.ck').forEach(c => c.classList.toggle('on', !!txt.trim() && !!r[c.textContent.replace('✓ ', '')])); }
  });
  const t = $('#es-total'); if (t) t.textContent = `${tot} words so far · aim for roughly ${minsFor(q) * 17}–${minsFor(q) * 22} words in ${minsFor(q)} minutes`;
}

/* ---------- 2. timed exam mode ---------- */
const BANDS = [ // our own plain-English summary of what lifts an essay, not OCR's wording
  ['Level 1', 'A few relevant points; little explanation and no real argument.'],
  ['Level 2', 'Some accurate knowledge, loosely tied to the question; a view is stated rather than argued.'],
  ['Level 3', 'Mostly accurate and relevant, with some scholars; some evaluation, but uneven or one-sided.'],
  ['Level 4', 'Accurate and well chosen, good use of scholars and terms; a clear line of argument most of the way through.'],
  ['Level 5', 'Detailed and precise; counter-arguments weighed fairly; a well-supported, consistent judgement.'],
  ['Level 6', 'Thorough, fluent and perceptive throughout; every paragraph drives a clear, justified line to a convincing conclusion.']
];
// OCR: one essay per question; a full paper is three essays at A level, two at AS, each from a different theme.
function buildPaper(style, sub, full, skip = -1, want = full ? PAPER[style].per : 1) {
  const bank = examBank([sub]).filter(q => q.style === style), out = [];
  for (const th of shuffle(D[sub].themes.filter(t => t.n !== skip))) {
    const q = pick(bank.filter(x => x.theme === th.n));
    if (q) out.push(q);
    if (out.length === want) break;
  }
  return out.map(q => q.id);
}
const bandRange = (b, mk) => [Math.round((b - 1) / BANDS.length * mk) + 1, Math.round(b / BANDS.length * mk)];
const qLabel = (i, n) => n > 1 ? `Essay ${i + 1}` : 'Essay';
function viewExamMode() {
  const r = state.em;
  if (!r) {
    const hist = store.get('exam-history', []), pre = state.emPre && qById(state.emPre);
    return `${head('Timed exam', 'Answer under real exam timings, then mark yourself against the indicative plan and the six levels.')}<div class="pad"><div class="paper">
      <form id="em-setup"><div class="grid2">
        <label class="field"><span>Paper</span><select id="em-paper"><option value="AL" ${pre?.style === 'AL' ? 'selected' : ''}>A level: 40-mark essays, 40 minutes each</option><option value="AS" ${pre?.style === 'AS' ? 'selected' : ''}>AS: 30-mark essays, about 37 minutes each</option></select></label>
        <label class="field"><span>Subject</span><select id="em-sub">${SUBJECTS.filter(s => D[s.id]).map(s => `<option value="${s.id}" ${pre?.sub === s.id ? 'selected' : ''}>${s.paper}: ${s.name}</option>`).join('')}</select></label>
        <label class="field"><span>Length</span><select id="em-len"><option value="1">One essay</option><option value="2">Full paper: three essays in 2 hours (A level) or two in 1 hour 15 (AS)</option></select></label></div>
        ${pre ? `<p class="note-sm">Includes your chosen question: ${esc(pre.q)}</p>` : ''}
        <button class="btn" type="submit">Start the clock</button></form>
      <p class="note-sm" style="margin-top:12px">In the real A level exam you choose three essays from four in 2 hours; at AS you choose two from three in 1 hour 15. That is 40 minutes per A level essay and about 37 per AS essay, including planning.</p>
      ${hist.length ? `<h3 class="th3">Your past attempts</h3><div class="hist">${hist.slice(-8).reverse().map(h => `<div class="trow"><span>${new Date(h.t).toLocaleDateString('en-GB')} · ${esc(h.label)}</span><b>${esc(h.est)}</b></div>`).join('')}</div>` : ''}
    </div></div>${foot()}`;
  }
  const qs = r.ids.map(qById).filter(Boolean), c = col(r.sub, qs[0]?.theme);
  if (r.done) {
    let lo = 0, hi = 0, tot = 0;
    const parts = qs.map((q, i) => { const pts = planPoints(q.plan), ch = r.checks[i] || {}, band = r.band[i];
      tot += q.mk; if (band) { const [a, b] = bandRange(band, q.mk); lo += a; hi += b; }
      return `<div class="prow" style="--c:${col(q.sub, q.theme)}"><h4>${qLabel(i, qs.length)} · ${esc(q.marks)} marks</h4><p><b>${esc(q.q)}</b></p>
        <details class="reveal"><summary>Your answer (${words(r.ans[i])} words)</summary><p style="white-space:pre-wrap">${esc(r.ans[i] || '')}</p></details>
        <p style="margin:10px 0 4px"><b>Did you include…</b></p>${(pts.length ? pts : FRAME[q.ao].map(f => f[0] + ': ' + f[1])).map((p, j) => `<label style="display:flex;gap:8px;align-items:flex-start;margin:4px 0;font-size:15px"><input type="checkbox" id="emc-${i}-${j}" data-em-check="${i}" data-j="${j}" ${ch[j] ? 'checked' : ''}> <span>${esc(p)}</span></label>`).join('')}
        ${q.plan ? '' : '<p class="note-sm">Members check against the full indicative plan for this question.</p>'}
        <p style="margin:12px 0 4px"><b>Which level fits best?</b></p><div class="band-pick">${BANDS.map((b, k) => { const [x, y] = bandRange(k + 1, q.mk); return `<label><input type="radio" name="band-${i}" data-em-band="${i}" value="${k + 1}" ${band === k + 1 ? 'checked' : ''}><span><b>${b[0]}</b> (${x}–${y}) ${b[1]}</span></label>`; }).join('')}</div></div>`; }).join('');
    const all = qs.every((q, i) => r.band[i]);
    return `${head('Mark your answer', 'Tick what you included, then pick the level that fits. This gives an estimate, not an official mark.', c)}<div class="pad" style="--c:${c}"><div class="paper">${parts}
      <p class="est">${all ? `Estimated mark: ${lo}–${hi} out of ${tot}` : 'Pick a level for each essay to see your estimate.'}</p>
      <div class="row"><button class="btn" data-em-save="1" ${all ? '' : 'disabled'}>Save and finish</button><button class="btn ghost small" data-em-quit="1">Discard</button></div></div></div>`;
  }
  return `${head(`${PAPER[r.style].label} timed ${r.ids.length > 1 ? 'paper' : 'essay'}`, `${SUB(r.sub).name} · ${r.total} minutes. Write here or on paper.`, c)}<div class="pad" style="--c:${c}"><div class="paper">
    <div class="timer" id="em-timer"><span class="t" id="em-t"></span><span id="em-hint" style="flex:1"></span><button class="btn small" data-em-pause="1">${r.paused ? 'Resume' : 'Pause'}</button><button class="btn small" data-em-finish="1">Finish and mark</button></div>
    ${qs.map((q, i) => `<div class="qbox"><small>${qLabel(i, qs.length)} · ${esc(q.marks)} marks · about ${minsFor(q)} minutes · ${tlabel(q.sub, q.theme)}</small><p class="qt">${esc(q.q)}</p></div>
      <textarea class="sel" id="em-a-${i}" data-em-ans="${i}" style="min-height:260px;line-height:1.5" aria-label="Your answer to ${qLabel(i, qs.length).toLowerCase()}">${esc(r.ans[i] || '')}</textarea><p class="wc" id="em-wc-${i}">${words(r.ans[i])} words</p>`).join('')}
  </div></div>`;
}
let timerId = null;
function tick() {
  clearInterval(timerId);
  const r = state.em; if (!r || r.done) return;
  const draw = () => { const el = $('#em-t'); if (!el) { clearInterval(timerId); return; }
    const left = r.total * 60 - Math.floor(((r.paused ? r.pausedAt : Date.now()) - r.start - r.pausedFor) / 1000), a = Math.abs(left);
    el.textContent = `${left < 0 ? '+' : ''}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`;
    $('#em-timer').classList.toggle('over', left < 0);
    $('#em-hint').textContent = r.paused ? 'Paused' : left < 0 ? 'Time is up: finish your sentence, then mark it' : left < 300 ? 'Five minutes left: write your conclusion' : 'Time left'; };
  draw(); timerId = setInterval(draw, 1000);
}
const emSave = () => store.set('exam-run', state.em);

/* ---------- 3. smart flashcards ---------- */
const BOXDAYS = [0, 0, 1, 3, 7, 14];
function cardsFor() {
  const f = state.fc, out = [];
  for (const sub of subs()) {
    const d = D[sub];
    if (f.kind === 'terms') d.glossary.filter(g => !f.theme || g.theme === f.theme).forEach(g => out.push({k: `${sub}|t:${g.t}`, front: g.t, back: g.d, sub, theme: g.theme}));
    else d.quotes.filter(q => q.who && (!f.theme || q.theme === f.theme)).forEach(q => out.push({k: `${sub}|q:${q.q.slice(0, 40)}`, front: q.q, back: q.who, sub, theme: q.theme, quote: 1}));
  }
  return out;
}
function queue() {
  const t = today(), cards = cardsFor();
  if (state.fc.all) return shuffle(cards);
  const due = cards.filter(c => srs[c.k] && srs[c.k].due <= t).sort((a, b) => srs[a.k].b - srs[b.k].b);
  return due.concat(shuffle(cards.filter(c => !srs[c.k])).slice(0, 20));
}
function viewFlash() {
  if (!member()) return `${head('Smart flashcards', 'Spaced repetition: cards you know come back after 1, 3, 7, then 14 days; cards you miss come back sooner.')}<div class="pad"><div class="paper">${lockBox('Smart flashcards')}</div></div>${foot()}`;
  const f = state.fc, sl = subs(), one = sl.length === 1 ? sl[0] : null;
  state.fq = queue(); state.fflip = false;
  const cards = cardsFor(), t = today();
  const due = cards.filter(c => srs[c.k] && srs[c.k].due <= t).length, fresh = cards.filter(c => !srs[c.k]).length, learnt = cards.filter(c => srs[c.k] && srs[c.k].b >= 4).length;
  return `${head('Smart flashcards', 'Say the answer, flip the card, then be honest. Cards you get wrong come back in this session; cards you know come back after 1, 3, 7, then 14 days.')}
   <div class="pad"><div class="paper">${subPills()}
    <div class="filter" role="group" aria-label="Card type">${[['terms', 'Key terms'], ['quotes', 'Quotations']].map(([v, l]) => `<button class="pill" data-fk="${v}" aria-pressed="${f.kind === v}">${l}</button>`).join('')}</div>
    ${one ? `<div class="filter" role="group" aria-label="Theme"><button class="pill" data-ft="0" aria-pressed="${!f.theme}">All themes</button>${D[one].themes.map(th => `<button class="pill" style="--c:${th.colour}" data-ft="${th.n}" aria-pressed="${f.theme === th.n}">Theme ${th.n}</button>`).join('')}</div>` : '<p class="note-sm">Pick one subject to filter by theme.</p>'}
    <div class="stats"><span class="stat"><b>${due}</b>due today</span><span class="stat"><b>${fresh}</b>new</span><span class="stat"><b>${learnt}</b>well learnt</span><span class="stat"><b>${cards.length}</b>in this set</span></div>
    <label style="display:flex;gap:8px;align-items:center;margin:4px 0 14px;font-size:15px"><input type="checkbox" id="fall" ${f.all ? 'checked' : ''}> Practise every card in this set, not just the ones due</label>
    <div class="deck" id="deck"></div></div></div>${foot()}`;
}
function drawCard() {
  const el = $('#deck'); if (!el) return;
  const q = state.fq || [];
  if (!q.length) { el.innerHTML = `<p class="score">Nothing left to review in this set. Come back tomorrow, or tick “practise every card”.</p>`; return; }
  const c = q[0], cc = col(c.sub, c.theme), box = srs[c.k]?.b || 0;
  el.innerHTML = (state.fflip
    ? `<button class="card back" style="--c:${cc}" data-flip="1"><span class="${c.quote ? 'big' : 'def'}">${esc(c.back)}</span><span class="hint">${tlabel(c.sub, c.theme)} · how did you do?</span></button>
       <div class="row"><button class="rag-b r" data-srs="0">Again</button><button class="rag-b a" data-srs="1">Hard</button><button class="rag-b g" data-srs="2">Got it</button></div>`
    : `<button class="card" style="--c:${cc}" data-flip="1"><span class="${c.quote ? 'def' : 'big'}">${esc(c.front)}</span><span class="hint">${c.quote ? 'Who said it?' : 'What does it mean?'} · tap or press space</span></button>
       <div class="row"><button class="btn small" data-flip="1">Show answer</button></div>`)
    + `<p class="count">${q.length} card${q.length === 1 ? '' : 's'} left in this session · ${box ? 'box ' + box + ' of 5' : 'new card'}</p>`;
}
function grade(g) {
  const c = state.fq.shift(), t = today(), cur = srs[c.k] || {b: 0};
  if (g === 0) { srs[c.k] = {b: 1, due: t}; state.fq.splice(Math.min(3, state.fq.length), 0, c); }
  else if (g === 1) srs[c.k] = {b: Math.max(1, cur.b), due: t + 1};
  else { const b = Math.min(5, cur.b + 1); srs[c.k] = {b, due: t + Math.max(1, BOXDAYS[b])}; }
  store.set('srs', srs); state.fflip = false; act(a => { a.cards++; }); drawCard();
}

/* ---------- 4. scholar and quote drills ---------- */
const whoName = w => (w || '').split(',')[0].replace(/\(.*?\)/g, '').trim();
function drillPool() { return subs().flatMap(sub => D[sub].quotes.filter(q => q.who && whoName(q.who).length < 40 && (!state.drill.theme || (state.drill.sub === sub && q.theme === state.drill.theme))).map(q => ({...q, sub}))); }
function newMatch() {
  const seen = new Set(), set = [];
  for (const q of shuffle(drillPool())) { const w = whoName(q.who); if (!seen.has(w)) { seen.add(w); set.push(q); } if (set.length === 5) break; }
  state.drill.m = {set, left: shuffle(set.map((q, i) => i)), right: shuffle(set.map((q, i) => i)), done: [], sel: null, miss: 0, bad: null};
}
function newFit() {
  const old = state.drill.f, q = pick(drillPool().filter(x => x.topic));
  if (!q) { state.drill.f = null; return; }
  const tp = findTopic(q.topic);
  const others = shuffle(allTopics().filter(t => t.sub === q.sub && t.id !== q.topic && t.theme.n === tp.theme.n)).slice(0, 2).concat(shuffle(allTopics().filter(t => t.sub === q.sub && t.theme.n !== tp.theme.n)).slice(0, 1));
  state.drill.f = {q, opts: shuffle([tp, ...others]), picked: null, score: old?.score || 0, n: old?.n || 0};
}
function viewDrills() {
  const dr = state.drill;
  if (dr.mode === 'match' && !dr.m) newMatch();
  if (dr.mode === 'fit' && !dr.f) newFit();
  let body = '';
  if (dr.mode === 'match') {
    const m = dr.m, done = new Set(m.done);
    body = m.set.length < 2 ? '<p>Not enough quotations in this set. Choose another subject or theme.</p>' : `<p class="lead">Tap a scholar, then the quotation that belongs to them.</p>
      <div class="match"><div class="col2">${m.left.map(i => `<button class="mbtn ${done.has(i) ? 'done' : ''} ${m.sel === i ? 'sel' : ''}" data-ml="${i}" ${done.has(i) ? 'disabled' : ''}><b>${esc(whoName(m.set[i].who))}</b></button>`).join('')}</div>
      <div class="col2">${m.right.map(i => `<button class="mbtn ${done.has(i) ? 'done' : ''} ${m.bad === i ? 'bad' : ''}" data-mr="${i}" ${done.has(i) ? 'disabled' : ''}>${esc(m.set[i].q)}</button>`).join('')}</div></div>
      ${done.size === m.set.length ? `<p class="score">All matched with ${m.miss} mistake${m.miss === 1 ? '' : 's'}.</p>` : `<p class="note-sm">Mistakes so far: ${m.miss}</p>`}
      <div class="row"><button class="btn" data-drill-new="1">New round</button></div>`;
  } else {
    const f = dr.f;
    if (!f) body = '<p>No quotations linked to topics in this set.</p>';
    else { const tp = findTopic(f.q.topic), sc = D[f.q.sub].scholars.find(s => whoName(f.q.who).includes(s.name.split(' ').pop()));
      body = `<p class="lead">Which topic would this quotation support in an essay?</p><div class="qbox" style="--c:${col(f.q.sub, f.q.theme)}"><p class="qt">${esc(f.q.q)}</p><small>${esc(f.q.who)}</small></div>
      <div class="opts">${f.opts.map((o, i) => `<button class="opt ${f.picked != null ? (o.id === tp.id ? 'right' : i === f.picked ? 'wrong' : '') : ''}" data-fit="${i}" ${f.picked != null ? 'disabled' : ''}>${SUB(o.sub).short} ${o.code}: ${esc(o.title)}</button>`).join('')}</div>
      ${f.picked != null ? `<p class="score">${f.opts[f.picked].id === tp.id ? 'Correct' : 'It belongs to ' + tp.code + ' ' + esc(tp.title)}</p>${sc ? `<div class="sc" style="--c:${col(f.q.sub, sc.theme)}"><h3>${esc(sc.name)} <span>${esc(sc.dates)}</span></h3><p><b>Key ideas:</b> ${esc(sc.ideas)}</p><p><b>Use it:</b> ${esc(sc.use)}</p></div>` : ''}
        <div class="row" style="margin-top:10px"><button class="btn" data-drill-new="1">Next quotation</button><a class="btn ghost small" href="#${tp.id}">Open the topic</a></div>` : ''}
      <p class="note-sm" style="margin-top:10px">Score: ${f.score} / ${f.n}</p>`; }
  }
  const one = subs().length === 1 ? subs()[0] : null;
  return `${head('Scholar and quote drills', 'Knowing who said what, and where it fits, is what turns description into evaluation.')}<div class="pad"><div class="paper">${subPills()}
    ${one ? `<div class="filter" role="group" aria-label="Theme"><button class="pill" data-dt="0" aria-pressed="${!dr.theme}">All themes</button>${D[one].themes.map(t => `<button class="pill" style="--c:${t.colour}" data-dt="${t.n}" aria-pressed="${dr.theme === t.n && dr.sub === one}">Theme ${t.n}</button>`).join('')}</div>` : ''}
    <div class="tabs">${[['match', 'Match scholar to quote'], ['fit', 'Where does it fit?']].map(([v, l]) => `<button class="pill" data-dmode="${v}" aria-pressed="${dr.mode === v}">${l}</button>`).join('')}</div>${body}</div></div>${foot()}`;
}

/* ---------- 5. debates and synoptic links ---------- */
function debItems() { return subs().flatMap(sub => D[sub].themes.flatMap(th => debs(sub, th.parts.find(p => p.kind === 'debates')).map((x, i) => ({...x, sub, theme: th.n, key: `${sub}-${th.n}-${i}`})))); }
function newLink() {
  const all = allTopics(), ok = s => s.to && findTopic(s.to);
  const cands = all.filter(t => subs().includes(t.sub) && (t.synoptic || []).some(s => ok(s) && s.to !== t.id));
  const t = pick(cands); if (!t) return null;
  const link = pick(t.synoptic.filter(s => ok(s) && s.to !== t.id)), right = findTopic(link.to);
  const not = new Set([t.id, ...t.synoptic.map(s => s.to)]);
  return {t, link, right, opts: shuffle([right, ...shuffle(all.filter(x => !not.has(x.id) && x.sub === right.sub)).slice(0, 3)]), picked: null};
}
function viewDebate() {
  if (!member()) return `${head('Debates and links')}<div class="pad"><div class="paper">${lockBox('Debate practice')}</div></div>${foot()}`;
  const st = state.deb;
  let body = '';
  if (st.mode === 'side') {
    const items = debItems(); if (st.i == null || st.i >= items.length) st.i = Math.floor(Math.random() * items.length);
    const x = items[st.i], s = stances[x.key] || {}, c = col(x.sub, x.theme);
    body = `<div style="--c:${c}"><div class="qbox"><small>${tlabel(x.sub, x.theme)} · debate ${st.i + 1} of ${items.length}</small><p class="qt">${esc(x.q)}</p></div>
      <p><b>Step 1.</b> Where do you stand?</p><div class="filter">${['Agree', 'Partly', 'Disagree'].map(v => `<button class="pill" data-side="${v}" aria-pressed="${s.side === v}">${v}</button>`).join('')}</div>
      <label class="field"><span>Step 2. Your judgement in one or two sentences, with a reason and a scholar</span><textarea id="deb-j" data-deb="j">${esc(s.j || '')}</textarea></label>
      ${s.shown ? `<div class="fa"><div class="f"><b>For</b>${esc(x.for)}</div><div class="g"><b>Against</b>${esc(x.against)}</div></div><p class="verdict"><b>One possible verdict:</b> ${esc(x.verdict)}</p>
        <label class="field" style="margin-top:12px"><span>Step 3. Now argue the strongest point on the other side</span><textarea id="deb-c" data-deb="c">${esc(s.c || '')}</textarea></label>` : `<button class="btn" data-deb-show="1" ${s.side ? '' : 'disabled'}>Compare with the debate map</button>`}
      <div class="row" style="margin-top:12px"><button class="btn ghost small" data-deb-nav="-1">Previous debate</button><button class="btn ghost small" data-deb-nav="1">Next debate</button><button class="btn ghost small" data-deb-nav="r">Random</button></div></div>`;
  } else {
    if (!st.l) st.l = newLink();
    const l = st.l;
    body = !l ? '<p>No synoptic links found.</p>' : `<div style="--c:${l.t.theme.colour}"><div class="qbox"><small>Synoptic link · ${SUB(l.t.sub).short} ${l.t.code}</small><p class="qt">Which topic links best to “${esc(l.t.title)}”?</p></div>
      <div class="opts">${l.opts.map((o, i) => `<button class="opt ${l.picked != null ? (o.id === l.right.id ? 'right' : i === l.picked ? 'wrong' : '') : ''}" data-link="${i}" ${l.picked != null ? 'disabled' : ''}>${SUB(o.sub).short} ${o.code}: ${esc(o.title)}</button>`).join('')}</div>
      ${l.picked != null ? `<p class="score">${l.opts[l.picked].id === l.right.id ? 'Correct' : 'The guide links it to ' + SUB(l.right.sub).short + ' ' + l.right.code}</p><div class="ans"><b>Why they link</b>${esc(l.link.why)}</div>
        <label class="field" style="margin-top:12px"><span>Write one sentence you could use in an essay to make this link</span><textarea id="link-w"></textarea></label><button class="btn" data-link-next="1">Next link</button>` : ''}
      <p class="note-sm" style="margin-top:10px">Score: ${st.score || 0} / ${st.n || 0}. Examiners reward links between themes, and between Ethics and Philosophy.</p></div>`;
  }
  return `${head('Debates and synoptic links', 'Practise the two habits of top-band AO2: taking a clear side, and linking ideas across the course.')}<div class="pad"><div class="paper">${subPills()}
    <div class="tabs">${[['side', 'Take a side'], ['link', 'Make the link']].map(([v, l]) => `<button class="pill" data-debmode="${v}" aria-pressed="${st.mode === v}">${l}</button>`).join('')}</div>${body}</div></div>${foot()}`;
}

/* ---------- quick quiz ---------- */
function bankFor(keys, topic) {
  const out = [];
  if (topic) {
    const tp = findTopic(topic), pool = D[tp.sub].glossary;
    for (const t of tp.terms) out.push({q: `Which term means: “${t.d}”?`, a: t.t, opts: shuffle([t.t, ...shuffle(pool.filter(g => g.t !== t.t)).slice(0, 3).map(g => g.t)]), sub: tp.sub, theme: tp.theme.n});
    return out.filter(x => x.opts.length === 4);
  }
  for (const key of keys) {
    const [sub, n] = key.split(':'), tn = +n, d = D[sub]; if (!d || !TH(sub, tn)) continue;
    d.glossary.filter(g => g.theme === tn).forEach(g => out.push({q: `Which term means: “${g.d}”?`, a: g.t, opts: shuffle([g.t, ...shuffle(d.glossary.filter(x => x.t !== g.t)).slice(0, 3).map(x => x.t)]), sub, theme: tn}));
    const whos = [...new Set(d.quotes.filter(q => q.who).map(q => whoName(q.who)))];
    d.quotes.filter(q => q.theme === tn && q.who).forEach(q => { const w = whoName(q.who); out.push({q: `Who wrote or said this? ${q.q}`, a: w, opts: shuffle([w, ...shuffle(whos.filter(x => x !== w)).slice(0, 3)]), sub, theme: tn}); });
    const qp = TH(sub, tn).parts.find(p => p.kind === 'quiz');
    if (qp) { const items = qp.items.concat(paid(sub, qp.id) || []), ans = items.map(x => x.a).filter(a => a.length < 90);
      items.filter(x => x.a.length < 90).forEach(x => out.push({q: x.q, a: x.a, opts: shuffle([x.a, ...shuffle(ans.filter(a => a !== x.a)).slice(0, 3)]), sub, theme: tn})); }
  }
  return out.filter(x => x.opts.length === 4);
}
function startQuiz(keys, topic) { state.mcq = {qs: shuffle(bankFor(keys, topic)).slice(0, 10), i: 0, score: 0, picked: null, log: [], keys, topic}; }
function viewQuiz() {
  const m = state.mcq;
  if (!m || !m.qs.length) {
    state.mcq = null;
    const sel = store.get('qkeys', ['ethics:1']);
    return `${head('Quick quiz', 'Ten auto-marked questions on key terms, quotations and retrieval facts.')}<div class="pad"><div class="paper"><form id="qsetup">
      ${SUBJECTS.filter(s => D[s.id]).map(s => `<fieldset><legend>${esc(s.name)}</legend><div class="filter">${D[s.id].themes.map(t => `<label class="pill" style="--c:${t.colour};display:inline-flex;align-items:center;gap:6px"><input type="checkbox" name="th" id="qth-${s.id}-${t.n}" value="${s.id}:${t.n}" ${sel.includes(`${s.id}:${t.n}`) ? 'checked' : ''}> Theme ${t.n}: ${esc(t.title)}</label>`).join('')}</div></fieldset>`).join('')}
      <button class="btn" type="submit">Start quiz</button></form></div></div>${foot()}`;
  }
  if (m.i >= m.qs.length) {
    const pct = Math.round(m.score / m.qs.length * 100);
    return `${head(`You scored ${m.score} out of ${m.qs.length}`, pct >= 80 ? 'Strong recall. Try the essay builder next.' : pct >= 50 ? 'Good start. Look back at the ones you missed.' : 'Worth another look at the knowledge organisers, then try again.')}
     <div class="pad"><div class="paper"><h2 class="ph2" style="--c:${NAVY}">Review</h2>${m.log.map(l => `<div class="qcard"><p class="qq">${esc(l.q)}</p><p>${l.ok ? '✓ Correct' : `✗ You chose ${esc(l.pick)}`}. Answer: <b>${esc(l.a)}</b></p></div>`).join('')}
     <div class="row"><button class="btn" data-mcq="again">New quiz</button><button class="btn ghost" data-mcq="setup">Change themes</button></div></div></div>${foot()}`;
  }
  const q = m.qs[m.i], ans = m.picked, c = col(q.sub, q.theme);
  return `${head(esc(q.q), '', c, ` · Quick quiz · Question ${m.i + 1} of ${m.qs.length}`).replace('<h1>', '<h1 style="font-size:clamp(22px,3.2vw,32px)">')}
   <div class="pad" style="--c:${c}"><div class="paper"><div class="bar-p"><i style="width:${m.i / m.qs.length * 100}%"></i></div>
   <div class="opts">${q.opts.map((o, i) => `<button class="opt ${ans != null ? (o === q.a ? 'right' : (i === ans ? 'wrong' : '')) : ''}" data-opt="${i}" ${ans != null ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div>
   ${ans != null ? `<p class="score">${q.opts[ans] === q.a ? 'Correct' : 'Not quite: the answer is ' + esc(q.a)}</p><button class="btn" data-mcq="next">${m.i + 1 < m.qs.length ? 'Next question' : 'See my score'}</button>` : ''}
   <p class="note-sm" style="margin-top:14px">Score so far: ${m.score}</p></div></div>`;
}

/* ---------- glossary, scholars, tracker, skills, search ---------- */
function viewGlossary() {
  const f = (state.gf || '').toLowerCase();
  const list = subs().flatMap(sub => D[sub].glossary.map(g => ({...g, sub}))).filter(g => !f || (g.t + ' ' + g.d).toLowerCase().includes(f)).sort((a, b) => a.t.localeCompare(b.t));
  const L = g => g.t[0].toUpperCase(), letters = [...new Set(list.map(L))];
  return `${head('Glossary', 'Every key term, linked to the topic or theme where it is taught.')}<div class="pad"><div class="paper">${subPills()}<input class="input" id="gfilter" type="search" placeholder="Filter terms" value="${esc(state.gf || '')}" aria-label="Filter glossary">
   <div class="letters">${letters.map(l => `<a href="#glossary" data-letter="${l}">${l}</a>`).join('')}</div>
   <div class="gl-list">${list.map((g, i) => `<p class="gl-item" ${i === 0 || L(g) !== L(list[i - 1]) ? `id="gl-${L(g)}"` : ''}><b>${esc(g.t)}</b> ${esc(g.d)}<a href="#${g.topic || g.sub + '-t' + g.theme}" style="--c:${col(g.sub, g.theme)}">${g.topic ? SUB(g.sub).short + ' ' + g.topic.split('-')[1].toUpperCase() : tlabel(g.sub, g.theme)}</a></p>`).join('')}</div></div></div>${foot()}`;
}
function viewScholars() {
  const list = subs().flatMap(sub => D[sub].scholars.map(s => ({...s, sub}))).sort((a, b) => a.name.split(' ').pop().localeCompare(b.name.split(' ').pop()));
  const yr = s => { const m = s.yr.match(/(\d+)/); const n = m ? +m[1] : 0; return /BCE/.test(s.yr) ? -n : n; };
  const tl = subs().flatMap(sub => D[sub].timeline.map(s => ({...s, sub}))).sort((a, b) => yr(a) - yr(b));
  return `${head('Scholars', 'What each thinker argued, a line to quote, and how to use them in an essay.')}<div class="pad"><div class="paper">${subPills()}
   <div class="scg">${list.map(s => `<div class="sc" style="--c:${col(s.sub, s.theme)}"><h3>${esc(s.name)} <span>${esc(s.dates)}</span></h3><p class="sct">${tlabel(s.sub, s.theme)}</p><p><b>Key ideas:</b> ${esc(s.ideas)}</p><p class="scq">${esc(s.quote)}</p><p><b>Use it:</b> ${esc(s.use)}</p></div>`).join('')}</div>
   <h2 class="ph2" style="margin-top:28px;--c:${NAVY}">Timeline</h2><ol class="tl">${tl.map(s => `<li style="--c:${col(s.sub, s.theme)}"><span class="yr">${esc(s.yr)}</span><b>${esc(s.name)}</b></li>`).join('')}</ol></div></div>${foot()}`;
}
function viewTracker() {
  const groups = subs().flatMap(sub => D[sub].tracker), all = groups.flatMap(g => g.rows.map((r, i) => g.topic + ':' + i));
  const c = {g: 0, a: 0, r: 0}; all.forEach(k => track[k] && c[track[k]]++);
  const pc = n => (n / (all.length || 1) * 100).toFixed(1) + '%';
  return `${head('Progress tracker', `Rate yourself on every part of the specification. Revisit the reds first. ${SY.on ? 'Ratings are saved to your login.' : 'Ratings stay in this browser.'}`)}<div class="pad"><div class="paper">${subPills()}
   <div class="summary"><i style="width:${pc(c.g)};background:#30a46c"></i><i style="width:${pc(c.a)};background:#f5a524"></i><i style="width:${pc(c.r)};background:#e5484d"></i></div>
   <p class="legend2"><span><b>${c.g}</b> green</span><span><b>${c.a}</b> amber</span><span><b>${c.r}</b> red</span><span><b>${all.length - c.g - c.a - c.r}</b> not rated</span></p>
   ${groups.map(g => { const tp = findTopic(g.topic); if (!tp) return ''; return `<div class="th3" style="--c:${tp.theme.colour}"><span class="code">${SUB(tp.sub).short} ${tp.code}</span><a href="#${tp.id}" style="text-decoration:none">${esc(tp.title)}</a>${lvl(tp.level)}</div>
     ${g.rows.map((r, i) => { const k = g.topic + ':' + i, v = track[k]; return `<div class="trow"><span>${esc(r)}</span><span class="rag3">${['r', 'a', 'g'].map(x => `<button class="rag-b ${x}" data-track="${k}" data-v="${x}" aria-pressed="${v === x}" aria-label="${{r: 'Red', a: 'Amber', g: 'Green'}[x]}: ${esc(r)}">${x.toUpperCase()}</button>`).join('')}</span></div>`; }).join('')}`; }).join('')}</div></div>${foot()}`;
}
function viewSkills() {
  const f = Object.values(D).find(d => d.front)?.front || {};
  return `${head('Exam skills', 'Command words, paragraph frames, a revision plan and the specification map.')}<div class="pad" style="--c:${NAVY}">${['skills', 'frames', 'plan12', 'specmap'].map(k => f[k] ? `<div class="paper front ${k}"><div class="scroll">${f[k]}</div></div>` : '').join('')}</div>${foot()}`;
}
const ukDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'});
const priceTag = () => ME.then ? `${esc(ME.price)} launch price` : esc(ME.price || '£19.99');
const offerLine = () => ME.then ? `<p class="offer"><b>Launch price:</b> ${esc(ME.price)} until ${esc(ukDate(ME.ends))}, then ${esc(ME.then)}.</p>` : '';
function viewLogin() {
  if (ME.member) return viewAccount();
  return `${head('Log in', 'Enter your email and the access code you were given after payment or by your school.')}<div class="pad"><div class="paper" style="max-width:560px">
  <form id="login-form" class="loginf"><label>Email<input class="input" type="email" name="email" required autocomplete="email"></label>
  <label>Access code<input class="input" name="code" required autocomplete="one-time-code" placeholder="e.g. GTS-7K2Q-9XMD" style="text-transform:uppercase"></label>
  <p class="note-sm">Got a code from your school? Enter your own email and that code. Your teacher will be able to see your activity and quiz and timed-exam scores.</p>${ME.trial ? `<p class="note-sm"><b>Got a free trial code?</b> Enter your own email and the trial code to start ${esc(ME.trial)} days of free access to everything. No payment details needed.</p>` : ''}
  <button class="btn" type="submit">Log in</button><p class="note-sm" id="login-msg" role="status"></p></form>
  <hr style="margin:24px 0;border:0;border-top:1px solid var(--line)"><h3>Not a member yet?</h3><p>A year's access gives you every topic in full, knowledge organisers, exam plans, model answers and every quiz question.</p>${offerLine()}${buyBtn()}${ME.schools ? `<h3 style="margin-top:22px">For schools</h3><p>A school licence gives your department a set of student codes plus teacher access for a year. You get the codes on screen straight after payment, ready to print and hand out.</p><p style="display:flex;flex-wrap:wrap;gap:10px">${ME.schools.map(x => `<a class="btn small" href="${esc(x.url)}">${esc(x.seats)} students, ${esc(x.price)}</a>`).join('')}</p>` : ''}
  ${ME.mail ? `<hr style="margin:24px 0;border:0;border-top:1px solid var(--line)"><h3>Forgot your code?</h3><p>Enter the email you paid with (or used with your school code) and we'll email you a new code.</p>
  <form id="resend-form" class="loginf"><label>Email<input class="input" type="email" name="email" required autocomplete="email"></label><button class="btn small" type="submit">Email me a new code</button><p class="note-sm" id="resend-msg" role="status"></p></form>` : ''}
  <p class="note-sm" style="margin-top:14px">${ME.mail ? 'Still stuck?' : 'Lost your code?'} Email <a href="mailto:guidetosuccessrs@gmail.com">guidetosuccessrs@gmail.com</a> from the address you paid with and we'll send it again.</p></div></div>${foot()}`;
}
function viewAccount() {
  if (!ME.member) return viewLogin();
  return `${head('My account')}<div class="pad"><div class="paper" style="max-width:560px"><p>Logged in as <b>${esc(ME.email)}</b>.</p><p>Your access runs until <b>${esc(new Date(ME.expires).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'}))}</b>.</p>
  <p>Your progress (tracker ratings, flashcards, essays, quiz and exam scores, streaks and badges) is saved to your login. To carry on from another device, log in there with your email and access code.</p>
  ${ME.teacher ? `<p><a class="btn small" href="#class">Class dashboard</a></p><p class="note-sm">See which of your students have joined, when they last revised, and their quiz and timed-exam scores.</p>` : ''}
  <button class="btn small ghost" id="logout" type="button">Log out</button></div></div>${foot()}`;
}
/* ---------- class dashboard (teachers with a school licence) ---------- */
let CLASS = null;
const ago = t => { if (!t) return 'Not yet'; const d = Math.floor((Date.now() - t) / 864e5); return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d < 30 ? `${d} days ago` : new Date(t).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}); };
const shortDate = t => t ? new Date(t).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'}) : '';
function viewClass() {
  if (!LIVE || !ME.member) return viewLogin();
  if (!ME.teacher) return `${head('Class dashboard')}<div class="pad"><div class="paper"><p>The class dashboard is for teachers who bought a school licence. Log in with the email you paid with.</p></div></div>`;
  setTimeout(loadClass, 0);
  return `${head('Class dashboard', 'Who has joined with your student codes, when they last revised, and their quiz and timed-exam scores. Scores update when students revise while logged in.')}<div class="pad"><div class="paper" id="classbox"><p>Loading your class…</p></div></div>`;
}
async function loadClass() {
  const box = $('#classbox'); if (!box) return;
  const r = await fetch('/api/class', {credentials: 'same-origin'}).then(async x => ({ok: x.ok, j: await x.json().catch(() => ({}))})).catch(() => ({ok: false, j: {}}));
  if (!$('#classbox')) return;
  if (!r.ok) { box.innerHTML = `<p>${esc(r.j.error || 'Could not load your class. Check your connection and try again.')}</p>`; return; }
  CLASS = r.j.schools || [];
  box.innerHTML = CLASS.length ? CLASS.map(classHtml).join('') + (CLASS.some(c => c.students.length) ? '<p><button class="btn small" id="class-csv" type="button">Download as a spreadsheet (CSV)</button></p>' : '') : '<p>No school licence found for this login.</p>';
}
// Numbers from students' synced progress: never trust them as HTML.
const N = v => { const n = Number(v); return Number.isFinite(n) ? String(Math.round(n * 10) / 10) : '0'; };
function classHtml(sc) {
  const st = sc.students, wk = st.filter(x => x.last && Date.now() - x.last < 7 * 864e5).length;
  const avg = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null;
  const qAvg = avg(st.flatMap(x => x.quizHist.map(q => q.pc ?? Math.round(q.score / q.of * 100))));
  const rows = st.map((x, i) => { const lq = x.quizHist[0], le = x.examHist[0];
    return `<tr><td><b>${esc(x.email)}</b><br><small>Joined ${esc(shortDate(x.joined))}</small></td><td>${esc(ago(x.last))}</td><td>${x.streak ? `${N(x.streak)} day${N(x.streak) > 1 ? 's' : ''}` : '–'}</td><td>${N(x.topics)}</td>
    <td>${N(x.quizzes)}${x.quizzes ? ` <small>(best ${N(x.best)}%)</small>` : ''}</td><td>${lq ? `${N(lq.score)}/${N(lq.of)} <small>${esc(lq.label)}</small>` : '–'}</td><td>${N(x.exams)}</td><td>${le ? `${esc(le.est)} <small>${esc(le.label)}</small>` : '–'}</td>
    <td><button class="pill" type="button" data-cls="${i}" data-sc="${esc(sc.id)}">Details</button></td></tr>`; }).join('');
  return `<section class="cls" data-school="${esc(sc.id)}">${CLASS.length > 1 ? `<h2 class="ph2">School licence until ${esc(shortDate(sc.expires))}</h2>` : ''}<div class="clsstats"><div><b>${st.length}</b><span>of ${N(sc.seats)} codes used</span></div><div><b>${wk}</b><span>revised in the last 7 days</span></div><div><b>${qAvg == null ? '–' : N(qAvg)}${qAvg != null ? '%' : ''}</b><span>average recent quiz score</span></div><div><b>${N(st.reduce((a, x) => a + (Number(x.exams) || 0), 0))}</b><span>timed questions done</span></div></div>
  <p class="note-sm">Licence runs until ${esc(shortDate(sc.expires))}. ${N(sc.unused)} code${sc.unused === 1 ? '' : 's'} not used yet. Timed-exam marks are the students' own estimates from the mark scheme checklist.</p>
  ${st.length ? `<div class="tscroll"><table class="ctable"><thead><tr><th>Student</th><th>Last active</th><th>Streak</th><th>Topics read</th><th>Quizzes</th><th>Last quiz</th><th>Timed questions</th><th>Last timed mark</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
  <div class="clsdet" id="clsdet-${esc(sc.id)}"></div>` : '<p><b>No students have joined yet.</b> Give each student one code from your licence email. They log in with their own email and the code, and they will appear here.</p>'}</section>`;
}
function classDetail(sc, i) {
  const x = CLASS.find(c => c.id === sc)?.students[i]; if (!x) return '';
  const tr = x.tracker || {};
  return `<div class="clsbox"><h3>${esc(x.email)}</h3><p class="note-sm">Active on ${N(x.activeDays)} day${x.activeDays === 1 ? '' : 's'} · ${N(x.cards)} flashcards reviewed · tracker: ${N(tr.g)} green, ${N(tr.a)} amber, ${N(tr.r)} red</p>
   <h4>Recent quizzes</h4>${x.quizHist.length ? `<ul>${x.quizHist.map(q => `<li>${esc(shortDate(q.t))}: <b>${N(q.score)}/${N(q.of)}</b> (${N(q.pc ?? Math.round(q.score / q.of * 100))}%) · ${esc(q.label)}</li>`).join('')}</ul>` : '<p>None yet.</p>'}
   <h4>Recent timed questions</h4>${x.examHist.length ? `<ul>${x.examHist.map(q => `<li>${esc(shortDate(q.t))}: <b>${esc(q.est)}</b> · ${esc(q.label)}</li>`).join('')}</ul>` : '<p>None yet.</p>'}</div>`;
}
function classCsv() {
  const q = v => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; }, lines = [['Licence ends', 'Student email', 'Joined', 'Last active', 'Streak (days)', 'Days active', 'Topics read', 'Quizzes', 'Best quiz %', 'Last quiz', 'Last quiz label', 'Timed questions', 'Last timed mark', 'Tracker green', 'Tracker amber', 'Tracker red'].map(q).join(',')];
  for (const sc of CLASS || []) for (const x of sc.students) { const lq = x.quizHist[0], le = x.examHist[0], tr = x.tracker || {};
    lines.push([shortDate(sc.expires), x.email, shortDate(x.joined), shortDate(x.last), x.streak, x.activeDays, x.topics, x.quizzes, x.best, lq ? `${lq.score}/${lq.of}` : '', lq?.label, x.exams, le?.est, tr.g || 0, tr.a || 0, tr.r || 0].map(q).join(',')); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], {type: 'text/csv'})); a.download = 'class-progress.csv'; document.body.append(a); a.click(); a.remove();
}
let INDEX = null;
function buildIndex() {
  INDEX = [];
  for (const d of Object.values(D)) {
    const S = SUB(d.id).short;
    for (const th of d.themes) {
      th.topics.forEach(tp => INDEX.push({kind: `${S} ${tp.code}`, title: tp.title, text: tp.search, href: tp.id, c: th.colour, w: 3}));
      th.parts.forEach(p => { if (p.kind === 'exam') p.questions.forEach(q => INDEX.push({kind: 'Exam question', title: q.q, text: q.tag, href: p.id, c: th.colour, w: 1}));
        if (p.kind === 'debates') debs(d.id, p).forEach(x => INDEX.push({kind: 'Debate', title: x.q, text: x.for + ' ' + x.against, href: p.id, c: th.colour, w: 1})); });
    }
    d.glossary.forEach(g => INDEX.push({kind: 'Key term', title: g.t, text: g.d, href: g.topic || `${d.id}-t${g.theme}`, c: col(d.id, g.theme), w: 4}));
    d.scholars.forEach(s => INDEX.push({kind: 'Scholar', title: s.name, text: s.ideas + ' ' + s.quote, href: 'scholars', c: col(d.id, s.theme), w: 4}));
    d.quotes.forEach(q => INDEX.push({kind: 'Quote', title: q.who || 'Quotation', text: q.q, href: q.topic || `${d.id}-t${q.theme}`, c: col(d.id, q.theme), w: 1}));
  }
}
function viewSearch() {
  if (!INDEX) buildIndex();
  const ws = state.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hits = !ws.length ? [] : INDEX.map(x => { const t = x.lt ??= x.title.toLowerCase(), b = x.lb ??= (x.text || '').toLowerCase();
    return ws.every(w => t.includes(w) || b.includes(w)) ? {...x, s: x.w + ws.reduce((a, w) => a + (t.includes(w) ? 5 : 0) + (t.startsWith(w) ? 3 : 0), 0)} : null; }).filter(Boolean).sort((a, b) => b.s - a.s).slice(0, 60);
  const re = ws.length ? new RegExp('(' + ws.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi') : null;
  const hl = s => re ? esc(s).replace(re, '<mark>$1</mark>') : esc(s);
  const snip = x => { const i = x.text.toLowerCase().indexOf(ws[0]); return (i > 60 ? '…' : '') + x.text.slice(Math.max(0, i - 60), i + 140) + '…'; };
  return `${head(ws.length ? `${hits.length} result${hits.length === 1 ? '' : 's'} for “${esc(state.q)}”` : 'Search the guide')}<div class="pad"><div class="paper">${ws.length ? (hits.length ? hits.map(x => `<a class="hit" href="#${x.href}"><small style="--c:${x.c}">${esc(x.kind)}</small><b>${hl(x.title)}</b><p>${hl(snip(x))}</p></a>`).join('') : '<p>No matches. Try a scholar’s surname or a key term.</p>') : '<p>Type in the search box above: a scholar, a key term, a topic or a phrase from a quotation.</p>'}</div></div>`;
}

/* ---------- events ---------- */
function closeNav() { $('#nav').classList.remove('open'); $('#scrim').classList.remove('on'); $('#menu').setAttribute('aria-expanded', 'false'); }
addEventListener('hashchange', route);
$('#menu').addEventListener('click', () => { const o = $('#nav').classList.toggle('open'); $('#scrim').classList.toggle('on', o); $('#menu').setAttribute('aria-expanded', String(o)); });
$('#scrim').addEventListener('click', closeNav);
$('#viewas')?.addEventListener('change', e => { viewAs = e.target.value; store.set('view', viewAs); INDEX = null; rerender(); });
$('#find').addEventListener('submit', e => e.preventDefault());
let qT; $('#q').addEventListener('input', e => { state.q = e.target.value; clearTimeout(qT); qT = setTimeout(() => { if (location.hash !== '#search') location.hash = 'search'; else $('#main').innerHTML = viewSearch(); }, 150); });
const setPath = (o, path, v) => { const ks = path.split('.'); let x = o; ks.slice(0, -1).forEach((k, i) => { x = x[k] ??= (/^\d+$/.test(ks[i + 1]) ? [] : {}); }); x[ks.at(-1)] = v; };
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'qsetup') { const k = [...e.target.querySelectorAll('input[name=th]:checked')].map(x => x.value); if (!k.length) return; store.set('qkeys', k); startQuiz(k); rerender(); }
  if (e.target.id === 'em-setup') {
    const style = $('#em-paper').value, sub = $('#em-sub').value, full = $('#em-len').value === '2';
    let ids = buildPaper(style, sub, full);
    const pre = state.emPre && qById(state.emPre);
    if (pre && pre.sub === sub) ids = [pre.id].concat(full ? buildPaper(style, sub, true, pre.theme, PAPER[style].per - 1) : []);
    state.emPre = null;
    const qs = ids.map(qById).filter(Boolean); if (!qs.length) return;
    const total = Math.round(qs.reduce((a, q) => a + q.mk, 0) * PAPER[style].mins / 100);
    state.em = {style, sub, ids: qs.map(q => q.id), total, start: Date.now(), pausedFor: 0, paused: false, ans: {}, checks: {}, band: {}};
    emSave(); rerender();
  }
});
let saveT = null;
document.addEventListener('input', e => {
  const t = e.target, ds = t.dataset;
  if (t.id === 'gfilter') { state.gf = t.value; const pos = t.selectionStart; $('#main').innerHTML = viewGlossary(); const g = $('#gfilter'); g.focus(); g.setSelectionRange(pos, pos); }
  else if (ds.esText != null || (ds.es != null && t.tagName === 'INPUT')) {
    const q = qById(state.es.qid); if (!q) return;
    const dr = drafts[q.id] ??= {plan: {}, text: {}};
    if (ds.esText != null) dr.text[ds.esText] = t.value; else { setPath(dr.plan, ds.es, t.value); const m = ds.es.match(/^rows\.(\d+)\.point$/), l = m && document.getElementById('pl-' + m[1]); if (l) l.textContent = t.value ? ': ' + t.value : ''; }
    esChecks(); clearTimeout(saveT); saveT = setTimeout(() => esSave(q), 400);
  } else if (ds.emAns != null) { state.em.ans[ds.emAns] = t.value; const w = $('#em-wc-' + ds.emAns); if (w) w.textContent = words(t.value) + ' words'; clearTimeout(saveT); saveT = setTimeout(emSave, 400); }
  else if (ds.deb) { const x = debItems()[state.deb.i]; (stances[x.key] ??= {})[ds.deb] = t.value; clearTimeout(saveT); saveT = setTimeout(() => store.set('stances', stances), 400); }
});
document.addEventListener('change', e => {
  const t = e.target, ds = t.dataset;
  if (t.id === 'fall') { state.fc.all = t.checked; rerender(); }
  else if (t.id === 'es-q') { state.es.qid = t.value; store.set('es-last', t.value); rerender(); }
  else if (ds.es != null && t.tagName === 'SELECT') { const q = qById(state.es.qid); if (!q) return; const dr = drafts[q.id] ??= {plan: {}, text: {}}; setPath(dr.plan, ds.es, t.value); esSave(q); }
  else if (ds.emCheck != null) { (state.em.checks[ds.emCheck] ??= {})[ds.j] = t.checked; emSave(); }
  else if (ds.emBand != null) { state.em.band[ds.emBand] = +t.value; emSave(); rerender(); }
});
document.addEventListener('submit', async e => { if (e.target.id !== 'login-form') return; e.preventDefault();
  const f = new FormData(e.target), msg = $('#login-msg'); msg.textContent = 'Checking…';
  const r = await fetch('/api/login', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({email: f.get('email'), code: f.get('code')})}).then(r => r.json()).catch(() => ({error: 'Could not reach the server. Try again.'}));
  if (r.ok) { location.hash = ''; location.reload(); return; }
  msg.textContent = r.error || 'That email and code did not match.'; e.target.querySelector('.ended-buy')?.remove();
  if (r.ended && BUY_URL) msg.insertAdjacentHTML('afterend', `<p class="ended-buy"><a class="btn" href="${esc(BUY_URL)}">Get a year's access, ${priceTag()}</a></p>`); });
document.addEventListener('submit', async e => { if (e.target.id !== 'sample-form') return; e.preventDefault();
  const f = new FormData(e.target), msg = $('#sample-msg'), email = String(f.get('email') || '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = 'Please enter a valid email address.'; return; }
  msg.textContent = 'Sending…';
  const r = await fetch('/api/subscribe', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({email, consent: f.get('consent') === 'on', website: f.get('website') || ''})}).then(r => r.json()).catch(() => ({error: 'Could not reach the server. Try again.'}));
  if (r.ok) e.target.innerHTML = `<p class="sampok"><b>Thank you!</b> Your sample is ready. We have also emailed you the link. Can't see it? Check your junk or spam folder.</p><a class="btn" href="${esc(r.url)}">Download the free sample (PDF)</a>`;
  else msg.textContent = r.error || 'Something went wrong. Try again.'; });
document.addEventListener('submit', async e => { if (e.target.id !== 'resend-form') return; e.preventDefault();
  const msg = $('#resend-msg'); msg.textContent = 'Sending…';
  const r = await fetch('/api/resend', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({email: new FormData(e.target).get('email')})}).then(r => r.json()).catch(() => ({error: 'Could not reach the server. Try again.'}));
  msg.textContent = r.message || r.error; });
document.addEventListener('change', e => { if (e.target.id === 'jump' && e.target.value) location.hash = e.target.value; });
document.addEventListener('click', e => { const b = e.target.closest('[data-scroll]'); if (b) document.getElementById(b.dataset.scroll)?.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); });
document.addEventListener('click', async e => {
  if (e.target.id === 'logout') {
    e.target.disabled = true; await syncPush();
    // Progress is safe on the server, so clear it from this device (school computers are shared).
    if (SY.on && !SY.dirty.size) { SYNC_KEYS.forEach(k => localStorage.removeItem('gts-' + k)); localStorage.removeItem('gts-synct'); }
    await fetch('/api/logout', {method: 'POST'}); location.hash = ''; location.reload();
  }
  if (e.target.id === 'class-csv') classCsv();
});
document.addEventListener('click', e => { if (e.target.closest('[data-print]')) { document.querySelectorAll('#main details').forEach(x => x.open = true); window.print(); } });
document.addEventListener('click', e => {
  const b = e.target.closest('button,a[data-letter],a[data-es-open],a[data-em-q]'); if (!b || b.disabled) return;
  const ds = b.dataset;
  if (ds.sub) { state.sub = ds.sub; store.set('sub', ds.sub); state.fc.theme = 0; state.drill = {mode: state.drill.mode}; state.deb.l = null; state.deb.i = null; rerender(); }
  else if (ds.rag) { rag[ds.rag] = rag[ds.rag] === ds.v ? undefined : ds.v; store.set('rag', rag); b.parentElement.querySelectorAll('[data-rag]').forEach(x => x.setAttribute('aria-pressed', String(rag[ds.rag] === x.dataset.v))); nav(); }
  else if (ds.track) { track[ds.track] = track[ds.track] === ds.v ? undefined : ds.v; store.set('track', track); rerender(); }
  else if (ds.exam) { state.exam = ds.exam; rerender(); }
  else if (ds.write) { state.es.qid = ds.write; store.set('es-last', ds.write); location.hash = 'essay'; }
  else if (ds.reveal) { document.getElementById('rv-' + ds.reveal).hidden = false; b.hidden = true; }
  else if (ds.mark) { const st = state.recall[ds.mark] ??= {}; st[ds.i] = +ds.v; b.parentElement.querySelectorAll('[data-mark]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); const s = $('#rscore'); if (s) s.textContent = s.textContent.replace(/Score: \d+ \/ \d+/, `Score: ${Object.values(st).filter(v => v === 1).length} / ${Object.keys(st).length}`); }
  else if (ds.miniOpt != null && state.mini) { const m = state.mini, q = m.qs[m.i]; m.picked = +ds.miniOpt; if (q.opts[m.picked] === q.a) m.score++; $('#mini').innerHTML = miniHtml(); $('#mini .score')?.focus?.(); }
  else if (ds.mini) { const m = state.mini; if (ds.mini === 'again') miniStart(); else { m.i++; m.picked = null; if (m.i >= m.qs.length) quizDone('Home page mini-quiz', m.score, m.qs.length); } $('#mini').innerHTML = miniHtml(); }
  else if (ds.cls) { const box = $('#clsdet-' + ds.sc); if (box) { box.innerHTML = box.dataset.open === ds.cls ? '' : classDetail(ds.sc, +ds.cls); box.dataset.open = box.dataset.open === ds.cls ? '' : ds.cls; box.scrollIntoView({behavior: 'smooth', block: 'nearest'}); } }
  else if (ds.exlevel) { store.set('exlevel', ds.exlevel); rerender(); }
  else if (ds.opt != null && state.mcq) { const m = state.mcq, q = m.qs[m.i]; m.picked = +ds.opt; const ok = q.opts[m.picked] === q.a; if (ok) m.score++; m.log.push({q: q.q, a: q.a, pick: q.opts[m.picked], ok}); rerender(); }
  else if (ds.mcq === 'next') { const m = state.mcq; m.i++; m.picked = null; if (m.i >= m.qs.length) quizDone(m.topic ? `Topic ${m.topic}` : (m.keys || []).map(k => { const [s, n] = k.split(':'); return `${SUB(s)?.short || s} Theme ${n}`; }).join(', '), m.score, m.qs.length); render(); scrollTo(0, 0); }
  else if (ds.mcq === 'again') { startQuiz(state.mcq.keys, state.mcq.topic); rerender(); }
  else if (ds.mcq === 'setup') { state.mcq = null; rerender(); }
  else if (ds.quiztopic) { startQuiz([], ds.quiztopic); if (location.hash === '#quiz') route(); else location.hash = 'quiz'; }
  else if (ds.fk) { state.fc.kind = ds.fk; rerender(); }
  else if (ds.ft) { state.fc.theme = +ds.ft; rerender(); }
  else if (ds.flip) { state.fflip = !state.fflip; drawCard(); }
  else if (ds.srs) grade(+ds.srs);
  else if (ds.esRandom) { const q = pick(examBank().filter(x => x.style === ds.esRandom)); if (q) { state.es.qid = q.id; store.set('es-last', q.id); rerender(); } }
  else if (ds.esOpen) { e.preventDefault(); state.es.qid = ds.esOpen; store.set('es-last', ds.esOpen); rerender(); }
  else if (ds.esCopy) { const q = qById(state.es.qid), T = drafts[q.id]?.text || {}; const txt = [q.q, T.intro, ...Object.keys(T).filter(k => /^p\d$/.test(k)).sort().map(k => T[k]), T.concl].filter(Boolean).join('\n\n'); navigator.clipboard?.writeText(txt).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Copy blocked: select the text instead'; }); }
  else if (ds.esClear) { if (b.dataset.sure) { delete drafts[state.es.qid]; store.set('essays', drafts); rerender(); } else { b.dataset.sure = 1; b.textContent = 'Tap again to clear this draft'; } }
  else if (ds.emQ) { state.emPre = ds.emQ; state.em = null; emSave(); }
  else if (ds.emPause) { const r = state.em; if (r.paused) { r.pausedFor += Date.now() - r.pausedAt; r.paused = false; } else { r.paused = true; r.pausedAt = Date.now(); } emSave(); rerender(); }
  else if (ds.emFinish) { state.em.done = true; clearInterval(timerId); emSave(); render(); scrollTo(0, 0); }
  else if (ds.emSave) { const r = state.em, qs = r.ids.map(qById); let lo = 0, hi = 0, tot = 0; qs.forEach((q, i) => { const [a, c] = bandRange(r.band[i], q.mk); tot += q.mk; lo += a; hi += c; });
    const h = store.get('exam-history', []); h.push({t: Date.now(), label: `${PAPER[r.style].label} · ${SUB(r.sub).short} · ${[...new Set(qs.map(q => 'Theme ' + q.theme))].join(', ')}`, est: `${lo}–${hi} / ${tot}`}); store.set('exam-history', h); act(a => { a.exams++; }); state.em = null; emSave(); rerender(); }
  else if (ds.emQuit) { state.em = null; emSave(); rerender(); }
  else if (ds.dmode) { state.drill.mode = ds.dmode; rerender(); }
  else if (ds.dt != null) { state.drill.theme = +ds.dt; state.drill.sub = subs()[0]; state.drill.m = null; state.drill.f = null; rerender(); }
  else if (ds.drillNew) { if (state.drill.mode === 'match') newMatch(); else newFit(); rerender(); }
  else if (ds.ml != null) { state.drill.m.sel = +ds.ml; state.drill.m.bad = null; rerender(); }
  else if (ds.mr != null) { const m = state.drill.m; if (m.sel == null) return; if (+ds.mr === m.sel) { m.done.push(m.sel); m.bad = null; } else { m.miss++; m.bad = +ds.mr; } m.sel = null; rerender(); }
  else if (ds.fit != null) { const f = state.drill.f; f.picked = +ds.fit; f.n++; if (f.opts[f.picked].id === f.q.topic) f.score++; rerender(); }
  else if (ds.debmode) { state.deb.mode = ds.debmode; rerender(); }
  else if (ds.side) { const x = debItems()[state.deb.i]; (stances[x.key] ??= {}).side = ds.side; store.set('stances', stances); rerender(); }
  else if (ds.debShow) { const x = debItems()[state.deb.i]; (stances[x.key] ??= {}).shown = 1; store.set('stances', stances); rerender(); }
  else if (ds.debNav) { const n = debItems().length; state.deb.i = ds.debNav === 'r' ? Math.floor(Math.random() * n) : (state.deb.i + +ds.debNav + n) % n; rerender(); }
  else if (ds.link != null) { const l = state.deb.l; l.picked = +ds.link; state.deb.n = (state.deb.n || 0) + 1; if (l.opts[l.picked].id === l.right.id) state.deb.score = (state.deb.score || 0) + 1; rerender(); }
  else if (ds.linkNext) { state.deb.l = newLink(); rerender(); }
  else if (ds.letter) { e.preventDefault(); document.getElementById('gl-' + ds.letter)?.scrollIntoView(); }
});
document.addEventListener('keydown', e => {
  if (location.hash !== '#flashcards' || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  if (e.key === ' ' && document.activeElement.tagName !== 'BUTTON') { e.preventDefault(); state.fflip = !state.fflip; drawCard(); }
  else if (state.fflip && ['1', '2', '3'].includes(e.key)) grade(+e.key - 1);
});

/* ---------- phone tab bar ---------- */
function tabs(h) { document.querySelectorAll('.tabbar a').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + h || (a.getAttribute('href') === '#' && !h) ? 'page' : 'false')); }
$('#tabtopics')?.addEventListener('click', () => $('#menu').click());

/* ---------- question of the day (free) ---------- */
const QOTD_SEED = n => (n * 2654435761 >>> 0);
function qotd() {
  const all = SUBJECTS.filter(s => D[s.id]).map(s => s.id), t = today();
  const bank = examBank(all).filter(q => q.style === 'AL');
  const quiz = all.flatMap(sub => D[sub].themes.flatMap(th => (th.parts.find(p => p.kind === 'quiz')?.items || []).map(x => ({...x, sub, theme: th.n}))));
  return {t, essay: bank.length ? bank[QOTD_SEED(t) % bank.length] : null, recall: quiz.length ? quiz[QOTD_SEED(t + 7) % quiz.length] : null};
}
function qotdInner(big) {
  const {t, essay, recall} = qotd(); if (!essay && !recall) return '';
  const done = store.get('qotd', {})[t] || {}, s = streak();
  const due = member() && srs ? Object.values(srs).filter(x => x.due <= t).length : 0;
  return `<div class="qotd"><div class="qhead"><span class="flame">🔥 ${s} day${s === 1 ? '' : 's'}</span><span>${done.essay && done.recall ? 'Done for today. Come back tomorrow to keep your streak.' : 'Answer both to keep your streak going.'}</span></div>
    ${recall ? `<div class="qcard" style="--c:${col(recall.sub, recall.theme)}"><small>Quick recall · ${tlabel(recall.sub, recall.theme)}</small><p class="qt">${esc(recall.q)}</p>
      ${done.recall ? `<p class="ans"><b>Answer:</b> ${esc(recall.a)}</p>` : `<details class="reveal"><summary>Show the answer</summary><p class="ans">${esc(recall.a)}</p><div class="btns"><button class="btn small" data-qotd="recall">I got it</button><button class="btn small ghost2" data-qotd="recall">I missed it</button></div></details>`}</div>` : ''}
    ${essay ? `<div class="qcard" style="--c:${col(essay.sub, essay.theme)}"><small>Essay of the day · ${tlabel(essay.sub, essay.theme)} · 40 marks</small><p class="qt">${esc(essay.q)}</p>
      <p class="note-sm">Five minutes: write a line of argument, three paragraph points and a judgement.</p>
      <div class="btns"><a class="btn small" href="#essay" data-es-open="${essay.id}">Plan it in the essay builder</a>${done.essay ? '<span class="ok">✓ Planned</span>' : '<button class="btn small ghost2" data-qotd="essay">I planned it</button>'}</div></div>` : ''}
    ${big && member() ? `<p><a class="btn small ghost2" href="#flashcards">${due ? `${due} flashcard${due === 1 ? '' : 's'} due today` : 'Flashcards'}</a></p>` : ''}</div>`;
}
const qotdBox = () => `<section class="band" style="padding-bottom:0"><div class="wrap"><h2 class="sec-h">Question of the day</h2><p class="sec-p">A new essay question and recall question every day, free.</p><div id="qotd">${qotdInner(false)}</div></div></section>`;
function viewToday() { return `${head('Question of the day', 'Two minutes of recall and five minutes of planning, every day. Answer both to keep your streak.')}<div class="pad"><div class="paper" id="qotd">${qotdInner(true)}</div></div>${foot()}`; }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-qotd]'); if (!b) return;
  const t = today(), all = store.get('qotd', {}); (all[t] ??= {})[b.dataset.qotd] = 1;
  for (const k of Object.keys(all)) if (+k < t - 60) delete all[k];
  store.set('qotd', all); act(() => {}); const box = $('#qotd'); if (box) box.innerHTML = qotdInner(location.hash === '#today');
});

/* ---------- synoptic map (members) ---------- */
const SYNAB = {philosophy: 'Phil', ethics: 'Eth', dct: 'DCT'};
function synEdges() {
  const seen = new Map();
  for (const t of allTopics()) for (const l of t.synoptic || []) {
    const o = findTopic(l.to); if (!o || o.id === t.id) continue;
    const k = [t.id, o.id].sort().join('|');
    if (!seen.has(k)) seen.set(k, {a: t, b: o, why: [], cross: t.sub !== o.sub});
    seen.get(k).why.push({from: t, text: l.why});
  }
  return [...seen.values()];
}
function viewSynoptic() {
  if (!member()) return `${head('Synoptic map', 'Every link between topics across Philosophy, Ethics and Developments in Christian thought.')}<div class="pad"><div class="paper">${lockBox('The synoptic map')}</div></div>${foot()}`;
  const nodes = allTopics(), edges = synEdges(), sel = state.syn && findTopic(state.syn) ? state.syn : null;
  const gaps = SUBJECTS.filter(s => D[s.id]).length, total = nodes.length + gaps * 2, C = 340, R = 220, pos = {};
  let slot = 0, last = null;
  nodes.forEach(n => { if (n.sub !== last) { slot += last ? 2 : 1; last = n.sub; } const a = (slot / total) * 2 * Math.PI - Math.PI / 2; pos[n.id] = {a, x: C + R * Math.cos(a), y: C + R * Math.sin(a)}; slot++; });
  const linked = id => edges.filter(e => e.a.id === id || e.b.id === id);
  const on = sel ? new Set(linked(sel).flatMap(e => [e.a.id, e.b.id])) : null;
  const paths = edges.map(e => { const p = pos[e.a.id], q = pos[e.b.id], hot = sel && (e.a.id === sel || e.b.id === sel);
    return `<path d="M${p.x.toFixed(1)} ${p.y.toFixed(1)} Q${C} ${C} ${q.x.toFixed(1)} ${q.y.toFixed(1)}" stroke="${e.a.theme.colour}" stroke-width="${hot ? 3 : e.cross ? 1.8 : 1.2}" opacity="${sel ? (hot ? .95 : .07) : e.cross ? .5 : .28}" fill="none"/>`; }).join('');
  const dots = nodes.map(n => { const p = pos[n.id], lx = C + (R + 16) * Math.cos(p.a), ly = C + (R + 16) * Math.sin(p.a), right = Math.cos(p.a) >= 0, dim = on && !on.has(n.id);
    return `<g class="snode${n.id === sel ? ' on' : ''}" data-syn="${n.id}" tabindex="0" role="button" aria-label="${esc(SUB(n.sub).short + ' ' + n.code + ' ' + n.title)}" opacity="${dim ? .3 : 1}"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${n.id === sel ? 9 : 6.5}" fill="${n.theme.colour}" stroke="#fff" stroke-width="2"/>
      <text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="${right ? 'start' : 'end'}">${SYNAB[n.sub]} ${n.code}</text></g>`; }).join('');
  const labels = SUBJECTS.filter(s => D[s.id]).map(s => { const ids = nodes.filter(n => n.sub === s.id); const a = (pos[ids[0].id].a + pos[ids[ids.length - 1].id].a) / 2;
    return `<text class="slab" x="${(C + (R + 78) * Math.cos(a)).toFixed(1)}" y="${(C + (R + 78) * Math.sin(a)).toFixed(1)}" text-anchor="middle">${esc(s.short)}</text>`; }).join('');
  const svg = `<svg class="synmap" viewBox="0 0 680 680" role="img" aria-label="Map of synoptic links between topics">${paths}${dots}</svg>`;
  let panel;
  if (sel) { const t = findTopic(sel), ls = linked(sel);
    panel = `<h2 class="ph2" style="--c:${t.theme.colour}">${SUB(t.sub).short} ${t.code}: ${esc(t.title)}</h2><p class="note-sm">${ls.length} link${ls.length === 1 ? '' : 's'}, ${ls.filter(e => e.cross).length} to other papers. <a href="#${t.id}">Open the topic</a></p>
      <ul class="synlist">${ls.map(e => { const o = e.a.id === sel ? e.b : e.a; return `<li style="--c:${o.theme.colour}"><button class="linkbtn" data-syn="${o.id}">${SUB(o.sub).short} ${o.code}: ${esc(o.title)}</button>${e.cross ? ' <span class="xp">other paper</span>' : ''}<br>${e.why.map(w => `<span>${inl(w.text)}</span>`).join(' ')}</li>`; }).join('')}</ul>`;
  } else panel = `<h2 class="ph2">How to use it</h2><p>Each dot is a topic; each line is a link you could use in an essay. Thicker lines cross between papers, which is where synoptic marks are easiest to earn. Tap a dot to see its links and why they matter.</p><p class="note-sm">${nodes.length} topics, ${edges.length} links, ${edges.filter(e => e.cross).length} across papers.</p>`;
  const list = `<details class="reveal" style="margin-top:14px"><summary>Choose a topic from a list</summary><div class="synpick">${nodes.map(n => `<button class="pill" style="--c:${n.theme.colour}" data-syn="${n.id}" aria-pressed="${n.id === sel}">${SYNAB[n.sub]} ${n.code}</button>`).join('')}</div></details>`;
  return `${head('Synoptic map', 'Every link between topics across Philosophy, Ethics and Developments in Christian thought.')}<div class="pad"><div class="paper"><div class="syngrid"><div>${svg}</div><div class="synpanel">${panel}</div></div>${list}</div></div>${foot()}`;
}
const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
document.addEventListener('click', e => { const g = e.target.closest('[data-syn]'); if (!g) return; state.syn = state.syn === g.dataset.syn ? null : g.dataset.syn; rerender(); });
document.addEventListener('keydown', e => { const g = e.target.closest?.('[data-syn]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); g.dispatchEvent(new MouseEvent('click', {bubbles: true})); } });

/* ---------- essay marker (members; switched on at launch) ---------- */
function markerBox(q) {
  if (!member()) return `<div class="marker"><h3>Essay marker</h3>${lockBox('The essay marker')}</div>`;
  return `<div class="marker"><h3>Essay marker</h3><p>Get a likely level out of 6 for knowledge (AO1) and for evaluation (AO2), plus three targeted improvements, using our own plain-English level descriptions.</p>
    <div class="btns"><button class="btn" data-es-mark="${q.id}">Mark my essay</button></div><div id="mark-out" role="status" aria-live="polite"></div></div>`;
}
function essayText(q) { const T = drafts[q.id]?.text || {}; return [T.intro, ...Object.keys(T).filter(k => /^p\d$/.test(k)).sort().map(k => T[k]), T.concl].filter(Boolean).join('\n\n'); }
function quickCheck(txt) {
  const w = words(txt), paras = txt.split(/\n{2,}/).filter(p => p.trim()).length;
  const judge = (txt.match(/\b(therefore|so|thus|this shows|more convincing|less convincing|stronger|weaker|outweigh|ultimately|i would argue|on balance|however)\b/gi) || []).length;
  const names = new Set(Object.values(D).flatMap(d => d.scholars.map(s => s.name.split(' ').pop())).filter(n => new RegExp('\\b' + n + '\\b').test(txt)));
  const tips = [];
  if (w < 700) tips.push(`It is ${w} words. Top-level essays written in 40 minutes are usually 800 to 1,000.`);
  if (judge < 6) tips.push('Add more evaluative language: weigh each argument and say which is stronger and why.');
  if (names.size < 3) tips.push('Bring in more named scholars to support and challenge your line.');
  if (paras < 5) tips.push('Use an introduction, four argued paragraphs and a conclusion.');
  return `<p><b>Quick check (no AI):</b> ${w} words, ${paras} paragraphs, ${names.size} scholars named, ${judge} judgement phrases.</p>${tips.length ? `<ul>${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p>Good shape. Now check each paragraph against the frame above.</p>'}`;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-es-mark]'); if (!b) return;
  const q = qById(b.dataset.esMark), out = $('#mark-out'), txt = essayText(q);
  if (words(txt) < 150) { out.innerHTML = '<p>Write at least 150 words first, then mark it.</p>'; return; }
  if (!LIVE) { out.innerHTML = `<p class="note-sm">The AI marker is switched on when the site launches. Until then, here is a quick check.</p>${quickCheck(txt)}`; return; }
  b.disabled = true; out.innerHTML = '<p>Marking… this takes about 20 seconds.</p>';
  try {
    const r = await fetch('/api/mark', {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({qid: q.id, question: q.q, marks: q.mk, text: txt})});
    const m = await r.json(); if (!r.ok) throw new Error(m.error || 'The marker is busy');
    out.innerHTML = `<p class="mark-lvl">Likely <b>Level ${esc(String(m.level))}</b>${m.marks != null ? ` (about ${esc(String(m.marks))} out of ${q.mk})` : ''}</p>${m.www ? `<p><b>What went well:</b> ${esc(m.www)}</p>` : ''}<ul>${(m.ebi || []).map(t => `<li>${esc(t)}</li>`).join('')}</ul><p class="note-sm">${m.left != null ? `${esc(String(m.left))} marks left this month. ` : ''}AI marking is a guide, not a grade: check it with your teacher.</p>`;
  } catch (err) { out.innerHTML = `<p>${esc(err.message)}. Here is a quick check instead.</p>${quickCheck(txt)}`; }
  b.disabled = false;
});

load().catch(err => { $('#main').innerHTML = `<p class="loading">The guide could not load (${esc(err.message)}).</p>`; });
}
