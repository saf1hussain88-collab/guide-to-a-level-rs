const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
$('key').value = sessionStorage.getItem('gts-admin') || '';
$('key').addEventListener('input', () => sessionStorage.setItem('gts-admin', $('key').value));
const call = (a, body = {}) => fetch('/api/admin/' + a, {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Admin-Key': $('key').value}, body: JSON.stringify(body)})
  .then(r => r.json()).catch(() => ({error: 'No answer from the server'}));
document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (!b) return;
  document.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
  ['members', 'settings', 'stats'].forEach(t => $('tab-' + t).hidden = t !== b.dataset.tab);
});
const d = t => !t ? 'never' : typeof t === 'number' || /^\d{4}-/.test(t) ? new Date(t).toLocaleString('en-GB', {timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short'}) : t;

// Members
document.addEventListener('click', async e => {
  const b = e.target.closest('button[data-a]');
  if (!b) return;
  const v = id => $(id).value, out = $('out');
  out.textContent = 'Working…';
  const j = await call(b.dataset.a, {email: v('email'), days: +v('days'), note: v('note'), blocked: b.dataset.b === '1'});
  if (j.expires) j.expires = new Date(j.expires).toLocaleString('en-GB');
  const head = b.dataset.a === 'grant' && j.code ? `Code: ${j.code}\n${j.emailed ? 'Emailed to ' + j.email + ' ✓' : 'NOT emailed (email sending is not set up yet): send them the code yourself.'}\n\n` : '';
  if (j.newcode) { out.textContent = `New code for ${j.email}: ${j.code}\n${j.emailed ? 'Emailed to them ✓' : 'NOT emailed: send them the code yourself.'}\nTheir access runs until ${d(j.expires)}.`; return; }
  if ('found' in j && !j.error) {
    const L = [];
    if (!j.found) L.push(`${j.email} is not a member.`);
    else {
      L.push(`${j.email}: ${j.blocked ? 'SWITCHED OFF' : j.active ? 'ACTIVE' : 'ACCESS ENDED'}`, `Access until: ${d(j.expires)}`, `Last login: ${d(j.lastLogin)}`, `Last revised (logged in): ${d(j.lastActive)}`, `Access codes made: ${j.codes} (codes are stored scrambled, so they can't be shown. Use "Email them a new code".)`);
      if (j.school?.role === 'student') L.push(`School licence: student, joined ${d(j.school.joined)} with a code from ${j.school.teacher}`);
      if (j.school?.role === 'teacher') j.school.licences.forEach(x => L.push(`School licence (teacher): ${x.used} of ${x.seats} student codes used, until ${d(x.expires)}`));
      L.push('', 'History:', ...(j.log || []).map(l => `  ${d(l.at)}  ${l.note || ''}${l.days ? ' (+' + l.days + ' days)' : ''}`));
    }
    L.push('', 'Emails to this address:', ...(j.mails.length ? j.mails.map(m => `  ${d(m.at)}  ${m.ok ? 'sent ✓' : 'FAILED ✗ ' + (m.err || '')}  ${m.subject}`) : ['  none yet (or before this list started)']));
    out.textContent = L.join('\n'); return;
  }
  if (j.problems) { out.textContent = j.problems.length ? j.problems.map(x => `${x.at}  ${x.kind}${x.where ? '  [' + x.where + ']' : ''}\n   ${x.detail.replace(/\n/g, '\n   ')}`).join('\n\n') : 'No problems recorded.'; return; }
  if (j.signups) { out.textContent = j.signups.length ? j.signups.map(x => `${x.at}  ${x.kind}  ${x.email}${x.detail ? '  (' + x.detail + ')' : ''}`).join('\n') : 'No sign-ups yet.'; return; }
  out.textContent = head + JSON.stringify(j, null, 2);
});

// Site settings
const F = () => $('sform');
function fill(s) {
  for (const el of F().elements) { if (!el.name || !(el.name in s)) continue; if (el.type === 'checkbox') el.checked = !!s[el.name]; else el.value = s[el.name]; }
  $('supd').textContent = s.updatedAt ? 'Last saved ' + d(s.updatedAt) : 'Using the built-in settings (never changed here yet).';
}
$('load').addEventListener('click', async () => {
  $('smsg').textContent = 'Loading…'; $('smsg').className = 'msg';
  const j = await call('settings');
  if (j.error) { $('smsg').textContent = j.error; $('smsg').className = 'msg bad'; F().hidden = true; return; }
  fill(j.settings); F().hidden = false; $('smsg').textContent = '';
});
F().addEventListener('submit', async e => {
  e.preventDefault();
  const save = {}, m = $('smsg2');
  for (const el of F().elements) { if (!el.name) continue; save[el.name] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? +el.value : el.value; }
  m.textContent = 'Saving…'; m.className = 'msg';
  const j = await call('settings', {save});
  if (j.ok) { fill(j.settings); m.textContent = j.changed.length ? `Saved ✓ (${j.changed.length} change${j.changed.length > 1 ? 's' : ''}). The site shows it within a minute.` : 'Nothing changed.'; m.className = 'msg ok'; }
  else { m.textContent = (j.errors || [j.error || 'Could not save']).join('. '); m.className = 'msg bad'; }
});

// Stats
$('loadstats').addEventListener('click', async () => {
  const box = $('stats'); box.innerHTML = '<p>Loading…</p>';
  const [t, u, s] = await Promise.all([call('traffic'), call('usage'), call('signups')]);
  if (t.error && /admin key/i.test(t.error)) { box.innerHTML = `<p class="bad">${esc(t.error)}</p>`; return; }
  const pc = (a, b) => b ? ` (${a >= b ? '+' : ''}${Math.round((a - b) / b * 100)}% on the week before)` : '';
  const li = l => (l || []).length ? '<ul>' + l.map(([k, n]) => `<li>${esc(k)}: ${n}</li>`).join('') + '</ul>' : '<p class="help">None yet.</p>';
  const sign = s.signups || [];
  box.innerHTML = `<h2>Visitors, last 7 days</h2>${t.ok ? `<div class="stats"><div class="stat"><b>${t.visits}</b>visits${pc(t.visits, t.prevVisits)}</div><div class="stat"><b>${t.views}</b>page views${pc(t.views, t.prevViews)}</div></div>
    <p class="help">${esc(t.from)} to ${esc(t.to)}. From Cloudflare Web Analytics (no cookies). A weekly summary is emailed to you on Mondays.</p>
    <h2>Where visitors came from</h2>${li(t.referrers)}<h2>Top pages</h2>${li(t.pages)}<h2>Countries</h2>${li(t.countries)}<h2>Devices</h2>${li(t.devices)}`
    : `<p class="bad">${esc(t.error || 'Traffic figures could not be loaded.')}</p>`}
    <h2>Latest sign-ups</h2>${sign.length ? '<ul>' + sign.slice(0, 10).map(x => `<li>${esc(x.at)}: ${esc(x.kind)}, ${esc(x.email)}</li>`).join('') + '</ul>' : '<p class="help">None yet.</p>'}
    <h2>Free plan use today</h2><div class="stats"><div class="stat"><b>${u.writes ?? '?'}</b>of ${u.limits?.w ?? 1000} database saves</div><div class="stat"><b>${u.requests ?? '?'}</b>of ${(u.limits?.r ?? 100000).toLocaleString('en-GB')} requests</div></div><p class="help">Rough count for one Cloudflare data centre (resets at midnight UTC). You are emailed at 60% and 90%.</p>`;
});
