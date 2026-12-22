/* =====================================================================================================
   HEART LINK ADMIN CONTROL PANEL  (public/admin.html loads this file; matchmaking-admin.js is loaded when you open Matchmaking)
   One sign-in (ADMIN_SECRET). Sections: Overview, Users, Activity, Withdrawals, Complaints, Verification, Flags, Adverts, Matchmaking, Market, Moderation.
   Existing server routes are used for withdrawals, complaints, verification, flags, adverts, moderation. New ones come from admin-server.js.
   ===================================================================================================== */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const when = t => t ? new Date(t).toLocaleString() : '—';
  const ago = t => { if (!t) return 'never'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  const url = u => /^https:\/\//.test(String(u || '')) ? esc(u) : '';
  const num = n => Number(n || 0).toLocaleString();
  let SECRET = sessionStorage.getItem('flc_adm') || '', CUR = 'overview', BADGE = {};
  const NAMES = {};

  async function call(path, method, body, raw) {
    const r = await fetch(path, { method: method || 'GET', headers: { 'x-admin-secret': SECRET, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (raw && r.ok) return r;
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || ('Error ' + r.status)); return j;
  }
  async function names(ids) {
    const need = [...new Set(ids.filter(i => i && !(i in NAMES)))]; if (!need.length) return;
    try { Object.assign(NAMES, (await call('/admin/names', 'POST', { ids: need })).names); } catch {}
    need.forEach(i => { if (!(i in NAMES)) NAMES[i] = i.slice(0, 8); });
  }
  const nm = id => esc(NAMES[id] || (id || '').slice(0, 8));
  const spin = t => `<div class="empty">${esc(t || 'Loading...')}</div>`;
  const stat = (n, l, go, hot) => `<button class="stat${hot ? ' hot' : ''}" data-go="${go || ''}"><b>${num(n)}</b><span>${esc(l)}</span></button>`;
  const bars = rows => { const mx = Math.max(1, ...rows.map(r => r.n)); return `<div class="bars" role="img" aria-label="Chart of the last 30 days">${rows.map(r => `<i style="height:${Math.max(2, Math.round(r.n * 100 / mx))}%" title="${esc(r.day)}: ${r.n}"></i>`).join('')}</div><div class="axis"><span>${esc(rows[0].day)}</span><span>${esc(rows[rows.length - 1].day)}</span></div>`; };
  const kv = o => `<div class="kv">${Object.entries(o).map(([k, v]) => `<span>${esc(k)}</span><span>${v === '' || v == null ? '—' : esc(v)}</span>`).join('')}</div>`;
  const shrink = (file, max) => new Promise((ok, no) => { const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { const m = Math.min(1, (max || 1200) / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * m); c.height = Math.round(im.height * m); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => b ? ok(b) : no(new Error('Could not read the picture')), 'image/jpeg', .85); }; im.onerror = () => no(new Error('Could not read the picture')); im.src = u; });

  const SECS = [['hub', 'Explore reports'], ['communities', 'Community pictures'], ['overview', 'Overview'], ['users', 'Users'], ['activity', 'Activity'], ['withdrawals', 'Withdrawals'], ['complaints', 'Complaints'], ['verify', 'Verification'], ['flags', 'Flags'], ['ads', 'Adverts'], ['mm', 'Matchmaking'], ['market', 'Market'], ['mod', 'Moderation'], ['festive', 'Festive']];
  const BADGEKEY = { withdrawals: 'pendingWithdrawals', complaints: 'openReports', verify: 'pendingKyc', flags: 'frozen', mm: 'mmLeads', market: 'marketReview', mod: 'appeals' };
  function drawNav() { $('nav').innerHTML = SECS.map(([k, n]) => `<button data-sec="${k}" class="${CUR === k ? 'on' : ''}">${n}${BADGE[BADGEKEY[k]] ? `<span class="n">${BADGE[BADGEKEY[k]]}</span>` : ''}</button>`).join(''); }
  async function go(sec) {
    CUR = sec; drawNav(); const v = $('view'); v.innerHTML = spin(); window.scrollTo(0, 0);
    try { await ({ communities, hub, overview, users, activity, withdrawals, complaints, verify, flags, ads, mm, market, mod, festive }[sec])(v); } catch (e) { v.innerHTML = `<div class="card"><b>${esc(e.message)}</b><div class="row"><button data-sec="${sec}">Try again</button></div></div>`; }
  }

  // ---------- Community pictures ----------
  async function communities(v) {
    const r = await call('/admin/community-pictures');
    v.innerHTML = '<h1>Community pictures</h1><p class="mute">Members see these on the community cards and inside each community. Landscape photos work best.</p><div class="grid">' +
      r.items.map(x => `<div class="card">${url(x.url) ? `<img src="${url(x.url)}" alt="" style="width:100%;aspect-ratio:16/11;object-fit:cover;border-radius:10px">` : '<div class="empty">No photo yet</div>'}<b>${esc(x.name)}</b>
        <label>${x.url ? 'Change photo' : 'Add photo'}<input type="file" accept="image/jpeg,image/png,image/webp" data-cm="${esc(x.id)}"></label>${x.url ? `<button class="d" data-cmx="${esc(x.id)}">Remove</button>` : ''}<div class="mute" role="status"></div></div>`).join('') + '</div>';
    const save = async (id, u) => { await call('/admin/community-pictures', 'POST', { id, url: u }); if (CUR === 'communities') await go('communities'); };
    v.querySelectorAll('[data-cm]').forEach(inp => inp.onchange = async () => {
      const f = inp.files[0], note = inp.closest('.card').querySelector('[role=status]'); if (!f) return; inp.disabled = true; note.textContent = 'Uploading...';
      try { const b = await shrink(f, 1400), sig = await call('/admin/community-pictures/signature');
        await save(inp.dataset.cm, await cloudUp(b, sig, 'image', p => { note.textContent = 'Uploading ' + p + '%'; })); }
      catch (e) { note.textContent = e.message || 'Could not upload that picture'; inp.disabled = false; inp.value = ''; }
    });
    v.querySelectorAll('[data-cmx]').forEach(b => b.onclick = async () => {
      if (b.textContent !== 'Tap again to remove') { b.textContent = 'Tap again to remove'; return; }
      b.disabled = true; try { await save(b.dataset.cmx, ''); } catch (e) { b.closest('.card').querySelector('[role=status]').textContent = e.message; b.disabled = false; }
    });
  }

  // ---------- Overview ----------
  async function overview(v) {
    const [o, e] = await Promise.all([call('/admin/overview'), call('/admin/economy/summary').catch(() => null)]);
    const c = o.counts, m = o.money; BADGE = c; drawNav();
    v.innerHTML = `<h1>Overview</h1><div class="grid">${stat(c.users, 'Members')}${stat(c.new24, 'Joined in 24 hours')}${stat(c.new7, 'Joined in 7 days')}${stat(c.active24, 'Active in 24 hours')}${stat(c.active7, 'Active in 7 days')}${stat(c.verified, 'Verified')}${stat(c.male, 'Men')}${stat(c.female, 'Women')}</div>
      <h2>Needs your attention</h2><div class="grid">${stat(c.pendingWithdrawals, 'Withdrawals waiting', 'withdrawals', c.pendingWithdrawals)}${stat(c.openReports, 'Complaints open', 'complaints', c.openReports)}${stat(c.pendingKyc, 'ID checks waiting', 'verify', c.pendingKyc)}${stat(c.pendingSelfies, 'Selfie checks waiting', 'verify', c.pendingSelfies)}${stat(c.frozen, 'Frozen accounts', 'flags', c.frozen)}${stat(c.appeals, 'Moderation appeals', 'mod', c.appeals)}${stat(c.mmLeads, 'Matchmaking introductions', 'mm', c.mmLeads)}</div>
      <h2>New sign-ups, last 30 days</h2>${bars(o.signups)}<h2>Coins bought, last 30 days</h2>${bars(o.purchases)}
      <h2>Money</h2><div class="card">${kv({ 'Withdrawals waiting': `${num(m.pendingTokens)} coins (about $${num(m.pendingUsd)})`, 'Withdrawals paid, 30 days': '$' + num(m.paidUsd30), 'Purchases, 30 days': num(m.purchases30), 'Coins sold, 30 days': num(m.coinsSold30), 'Purchase value, 30 days': m.usd30 ? '$' + num(m.usd30) : 'not recorded' })}<p class="mute">Purchases show the last 3,000 recorded.</p></div>
      <h2>Matchmaking and adverts</h2><div class="card">${kv({ 'Matchmaking profiles': num(c.mmProfiles), 'With access': num(c.mmPaid), 'Adverts running': num(c.ads) })}</div>
      ${e ? `<h2>Economy settings</h2><div class="card">${kv(Object.fromEntries(Object.entries(e).filter(([, x]) => typeof x !== 'object').slice(0, 14)))}</div>` : ''}`;
  }

  // ---------- Users ----------
  let UQ = { q: '', sort: 'new', next: 0 };
  const urow = u => `<div class="card"><button style="width:100%;text-align:left;border:0;background:none;padding:0;min-height:0" data-user="${esc(u.id)}"><b>${esc(u.name || '(no name)')}</b> ${u.verified ? '<span class="tag ok">Verified</span>' : ''}${u.disabled ? '<span class="tag bad">Suspended</span>' : ''}${u.mode === 'social' ? '<span class="tag warn">Social only</span>' : ''}<div class="mute">${esc(u.email || 'no email')} · ${esc(u.gender)} ${esc(u.age)} · ${esc([u.city, u.state, u.country].filter(Boolean).join(', '))}</div><div class="mute">Joined ${when(u.createdAt)} · seen ${ago(u.lastSeen)} · ${num(u.tokens)} coins · balance ${num(u.balance)}</div></button><div class="row"><button class="${u.verified ? '' : 'p'}" data-a="qverify" data-id="${esc(u.id)}" data-v="${u.verified ? '0' : '1'}">${u.verified ? 'Remove verified badge' : 'Verify now'}</button></div></div>`;
  async function users(v) {
    v.innerHTML = `<h1>Users</h1><div class="card"><div class="g2"><div><label for="uq">Search name, email or ID</label><input id="uq" value="${esc(UQ.q)}"></div><div><label for="us">Show</label><select id="us"><option value="new"${UQ.sort === 'new' ? ' selected' : ''}>Newest sign-ups</option><option value="active"${UQ.sort === 'active' ? ' selected' : ''}>Recently active</option><option value="unverified"${UQ.sort === 'unverified' ? ' selected' : ''}>Not verified yet</option></select></div></div><div class="row"><button class="p" data-a="usearch">Search</button><button data-a="uexport">Download all as CSV</button></div></div><div id="ulist"></div><div class="row"><button id="umore" data-a="umore" hidden>Load more</button></div>`;
    UQ.next = 0; await loadUsers(false);
  }
  async function loadUsers(more) {
    const q = new URLSearchParams({ q: UQ.q, sort: UQ.sort === 'active' ? 'active' : 'new', ...(more && UQ.next ? { cursor: UQ.next } : {}) });
    const r = await call('/admin/users?' + q); UQ.next = r.next;
    const l = $('ulist'); if (!l) return; if (UQ.sort === 'unverified') r.users = r.users.filter(u => !u.verified); const html = r.users.map(urow).join('');
    l.innerHTML = more ? l.innerHTML + html : (r.users.length ? (r.total != null ? `<div class="mute">${num(r.total)} members in total</div>` : '') + html : '<div class="empty">No members found.</div>');
    $('umore').hidden = !r.next;
  }
  async function userDetail(uid) {
    const v = $('view'); v.innerHTML = spin();
    const r = await call('/admin/user/' + encodeURIComponent(uid)), u = r.user;
    await names([...r.reportsAgainst, ...r.reportsBy].flatMap(x => [x.from, x.to]));
    const list = (a, f, none) => a.length ? `<table>${a.map(f).join('')}</table>` : `<div class="empty">${none}</div>`;
    v.innerHTML = `<div class="row"><button data-sec="users">&larr; Back to users</button></div><h1>${esc(u.name || '(no name)')}</h1>
      <div class="card">${kv({ Email: u.email, 'Sign-in methods': r.auth && r.auth.providers, 'Account created': when(r.auth ? r.auth.created : u.createdAt), 'Last sign-in': when(u.lastSignIn), 'Last seen in app': when(u.lastSeen), Gender: u.gender, Age: u.age, Occupation: u.occupation, 'Uses Heart Link for': u.mode === 'social' ? 'Social only' : 'Dating & social', 'Looking for': u.goal, Location: [u.neighborhood, u.city, u.state, u.country].filter(Boolean).join(', '), Followers: u.followers, Following: u.following, Photos: u.photos, Coins: num(u.tokens), 'Creator balance': num(u.balance), 'Invited by': u.referredBy ? (NAMES[u.referredBy] || u.referredBy) : '', ID: u.id })}
      ${u.bio ? `<p>${esc(u.bio)}</p>` : ''}<div>${u.verified ? '<span class="tag ok">Verified</span>' : ''}${u.disabled ? '<span class="tag bad">Suspended</span>' : '<span class="tag ok">Can sign in</span>'}${r.kyc ? `<span class="tag">ID check: ${esc(r.kyc.status)}</span>` : ''}${r.flags && r.flags.frozen ? '<span class="tag bad">Frozen: ' + esc(r.flags.reasons.join('; ')) + '</span>' : ''}${r.matchmaking ? `<span class="tag">Matchmaking${r.matchmaking.subscribed ? ' (active)' : ''}</span>` : ''}</div>
      <div class="row"><button class="${u.verified ? '' : 'p'}" data-a="uverify" data-id="${esc(u.id)}" data-v="${u.verified ? '0' : '1'}">${u.verified ? 'Remove verified badge' : 'Give verified badge'}</button><button class="${u.disabled ? 'ok' : 'd'}" data-a="ustatus" data-id="${esc(u.id)}" data-dis="${u.disabled ? '0' : '1'}">${u.disabled ? 'Allow sign-in again' : 'Suspend this account'}</button>${r.flags && r.flags.frozen ? `<button class="ok" data-a="uunfreeze" data-id="${esc(u.id)}">Clear flags and unfreeze</button>` : ''}</div></div>
      <h2>Purchases, gifts and coin movements</h2>${list(r.transactions, t => `<tr><td>${when(t.createdAt)}</td><td>${esc(t.type)}</td><td>${num(t.tokens)} coins${t.usd ? ' · $' + esc(t.usd) : ''}</td></tr>`, 'Nothing yet.')}
      <h2>Withdrawals</h2>${list(r.withdrawals, w => `<tr><td>${when(w.createdAt)}</td><td>${num(w.tokens)} coins · $${esc(w.usd)}</td><td><span class="tag ${w.status === 'paid' ? 'ok' : w.status === 'rejected' ? 'bad' : 'warn'}">${esc(w.status)}</span></td></tr>`, 'None.')}
      <h2>Complaints against this member</h2>${list(r.reportsAgainst, x => `<tr><td>${when(x.createdAt)}</td><td>${esc(x.reason)} by ${nm(x.from)}</td><td>${esc(x.details || '')}</td></tr>`, 'None.')}
      <h2>Complaints made by this member</h2>${list(r.reportsBy, x => `<tr><td>${when(x.createdAt)}</td><td>${esc(x.reason)} about ${nm(x.to)}</td><td>${esc(x.details || '')}</td></tr>`, 'None.')}
      <h2>Calls</h2>${list(r.calls, c => `<tr><td>${when(c.createdAt)}</td><td>${esc(c.kind || 'call')} to ${nm(c.to)}</td><td>${esc(c.status || '')}</td></tr>`, 'None.')}`;
  }

  // ---------- Activity ----------
  async function activity(v) {
    const r = await call('/admin/activity'); await names(r.items.map(i => i.uid));
    v.innerHTML = `<h1>Activity</h1><p class="mute">The latest purchases, gifts and coin movements across the app.</p>${r.items.length ? `<div class="card"><table>${r.items.map(i => `<tr><td>${when(i.createdAt)}</td><td><a href="#" data-user="${esc(i.uid)}">${nm(i.uid)}</a></td><td>${esc(i.type)}</td><td>${num(i.tokens)} coins${i.usd ? ' · $' + esc(i.usd) : ''}</td></tr>`).join('')}</table></div>` : '<div class="empty">No activity yet.</div>'}`;
  }

  // ---------- Withdrawals ----------
  let WS = 'pending';
  async function withdrawals(v) {
    const r = await call('/admin/withdrawals?status=' + WS); await names(r.items.map(i => i.uid));
    v.innerHTML = `<h1>Withdrawals</h1><div class="row">${['pending', 'paid', 'rejected'].map(s => `<button class="${WS === s ? 'p' : ''}" data-a="wstatus" data-s="${s}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div>
      ${r.items.length ? r.items.map(w => `<div class="card"><b>${esc(w.name || nm(w.uid))}</b> ${w.frozen ? '<span class="tag bad">Account frozen</span>' : ''}<span class="tag ${w.status === 'paid' ? 'ok' : w.status === 'rejected' ? 'bad' : 'warn'}">${esc(w.status)}</span>
        ${kv({ Requested: when(w.createdAt), Coins: num(w.tokens), 'Amount (USD)': '$' + esc(w.usd), 'Pay in': w.local ? esc(w.local) + ' ' + esc(w.currency || '') : esc(w.currency || ''), 'Fee': w.feePct != null ? w.feePct + '%' : '', ...(w.swift && typeof w.swift === 'object' ? Object.fromEntries(Object.entries(w.swift).map(([k, x]) => ['Bank ' + k, x])) : {}), Note: w.note, Resolved: w.resolvedAt ? when(w.resolvedAt) : '' })}
        <div class="row"><button data-user="${esc(w.uid)}">View member</button>${w.status === 'pending' ? `<button class="ok" data-a="wpay" data-id="${esc(w.id)}">Mark as paid</button><button class="d" data-a="wrej" data-id="${esc(w.id)}">Reject and return coins</button>` : ''}</div></div>`).join('') : '<div class="empty">Nothing here.</div>'}`;
  }

  // ---------- Complaints ----------
  let CALL = false;
  async function hub(v) {
    const r = await call('/admin/hub');
    v.innerHTML = '<h1>Explore reports</h1>' + (r.items.map(x => `<div class="card"><b>${esc(x.name)}</b> <span class="tag bad">${x.reports} report(s)</span><div>${esc(x.text)}</div>${x.url ? (x.kind === 'voice' ? `<audio controls src="${esc(x.url)}"></audio>` : `<img class="img" src="${esc(x.url)}" alt="Reported photo">`) : ''}<div class="row">${['remove', 'keep'].map(k => `<button data-a="hub" data-k="${k}" data-id="${esc(x.id)}" data-room="${esc(x.room)}">${k === 'remove' ? 'Remove' : 'Keep'}</button>`).join('')}</div></div>`).join('') || '<div class="empty">Nothing reported.</div>');
  }
  async function complaints(v) {
    const r = await call('/admin/reports' + (CALL ? '?all=1' : '')); await names(r.items.flatMap(i => [i.from, i.to]));
    v.innerHTML = `<h1>Complaints</h1><div class="row"><button class="${CALL ? '' : 'p'}" data-a="rall" data-v="0">Open</button><button class="${CALL ? 'p' : ''}" data-a="rall" data-v="1">All</button></div>
      ${r.items.length ? r.items.map(x => `<div class="card"><b>${esc(x.reason)}</b> ${x.reviewed ? '<span class="tag ok">Handled</span>' : '<span class="tag warn">Open</span>'}<div class="mute">${when(x.createdAt)} · ${nm(x.from)} reported ${nm(x.to)}</div>${x.details ? `<p>${esc(x.details)}</p>` : ''}
        <div class="row"><button data-user="${esc(x.to)}">View reported member</button>${x.reviewed ? '' : `<button class="d" data-a="rsus" data-id="${esc(x.id)}">Suspend them</button><button data-a="rdis" data-id="${esc(x.id)}">Dismiss</button>`}</div></div>`).join('') : '<div class="empty">No complaints.</div>'}`;
  }

  // ---------- Verification ----------
  async function verify(v) {
    const [k, s] = await Promise.all([call('/admin/kyc?status=pending'), call('/admin/verifications')]); await names(s.items.map(i => i.id));
    const imgs = o => Object.entries(o).filter(([, x]) => /^https:\/\//.test(String(x))).map(([key, x]) => `<a href="${url(x)}" target="_blank" rel="noopener"><img class="img" src="${url(x)}" alt="${esc(key)}"></a>`).join('');
    v.innerHTML = `<h1>Verification</h1><h2>ID checks for withdrawals (${k.items.length})</h2>${k.items.length ? k.items.map(i => `<div class="card"><b>${esc(i.legalName)}</b> <span class="tag">${esc(i.idType)}</span>${i.duplicates && i.duplicates.length ? '<span class="tag bad">Same ID on another account</span>' : ''}
      ${kv({ 'ID number': i.idNumber, DOB: i.dob, Submitted: when(i.createdAt), Note: i.note })}<div>${imgs({ id: i.idUrl, selfie: i.selfieUrl, profile: i.profilePhoto })}</div>
      <div class="row"><button data-user="${esc(i.id)}">View member</button><button class="ok" data-a="kapp" data-id="${esc(i.id)}">Approve</button><button class="d" data-a="krej" data-id="${esc(i.id)}">Reject</button></div></div>`).join('') : '<div class="empty">None waiting.</div>'}
      <h2>Selfie verification badges (${s.items.length})</h2>${s.items.length ? s.items.map(i => `<div class="card"><b>${nm(i.id)}</b><div class="mute">${when(i.createdAt)}</div><div>${imgs(i)}</div><div class="row"><button data-user="${esc(i.id)}">View member</button><button class="ok" data-a="sapp" data-id="${esc(i.id)}">Approve</button><button class="d" data-a="srej" data-id="${esc(i.id)}">Reject</button></div></div>`).join('') : '<div class="empty">None waiting.</div>'}`;
  }

  // ---------- Flags ----------
  async function flags(v) {
    const r = await call('/admin/abuse');
    v.innerHTML = `<h1>Flags</h1><p class="mute">Accounts the system froze because their earnings look suspicious.</p>${r.items.length ? r.items.map(i => `<div class="card"><b>${esc(i.name)}</b> <span class="tag bad">Frozen</span>${kv({ Balance: num(i.balance) + ' coins', 'ID check': i.kycStatus, 'Name on ID': i.kycName, Reasons: (i.reasons || []).join('; '), 'Shares a device with': (i.deviceMates || []).length ? i.deviceMates.length + ' other accounts' : '' })}
      <div class="row"><button data-user="${esc(i.id)}">View member</button><button class="ok" data-a="fclr" data-id="${esc(i.id)}">Clear the flag</button><button class="d" data-a="fsus" data-id="${esc(i.id)}">Suspend account</button></div></div>`).join('') : '<div class="empty">No frozen accounts.</div>'}`;
  }

  // ---------- Adverts ----------
  const PLACES = ['lightbox', 'nearby', 'live', 'status'];
  let AIMG = '';
  async function ads(v) {
    const r = await call('/admin/ads'); AIMG = '';
    v.innerHTML = `<h1>Adverts</h1><h2>New advert</h2><div class="card"><div class="g2"><div><label for="at">Title</label><input id="at" maxlength="80"></div><div><label for="as">Sponsor name</label><input id="as" maxlength="40"></div><div><label for="ac">Button text</label><input id="ac" maxlength="24" placeholder="Learn more"></div><div><label for="aw">Weight (1 to 10, higher shows more)</label><input id="aw" type="number" min="1" max="10" value="1"></div></div>
      <label for="ab">Text</label><textarea id="ab" rows="2" maxlength="200"></textarea><label for="ai">Picture</label><input id="ai" type="file" accept="image/*"><div class="mute" id="ast"></div><label for="aiu">...or a picture link (https)</label><input id="aiu" placeholder="https://"><label for="al">Where it opens when tapped (https link)</label><input id="al" placeholder="https://">
      <label>Show it in</label><div class="row" style="margin-top:0">${PLACES.map(p => `<label class="chk"><input type="checkbox" data-place="${p}" ${p === 'nearby' ? 'checked' : ''}>${p}</label>`).join('')}</div>
      <div class="g2"><div><label for="asd">Starts (optional)</label><input id="asd" type="date"></div><div><label for="aed">Ends (optional)</label><input id="aed" type="date"></div></div><div class="row"><button class="p" data-a="adsave">Publish advert</button></div></div>
      <h2>Your adverts (${r.items.length})</h2>${r.items.length ? r.items.map(a => `<div class="card"><div class="who">${a.imageUrl ? `<img class="pic" src="${url(a.imageUrl)}" alt="">` : ''}<div><b>${esc(a.title)}</b> <span class="tag ${a.status === 'active' ? 'ok' : 'warn'}">${esc(a.status)}</span><div class="mute">${esc(a.sponsor || '')} · ${esc((a.placements || []).join(', '))}</div><div class="mute">${num(a.views)} views · ${num(a.clicks)} taps${a.endsAt ? ' · ends ' + when(a.endsAt) : ''}</div></div></div>
      <div class="row"><button data-a="${a.status === 'active' ? 'apause' : 'ares'}" data-id="${esc(a.id)}">${a.status === 'active' ? 'Pause' : 'Resume'}</button><button class="d" data-a="adel" data-id="${esc(a.id)}">Delete</button></div></div>`).join('') : '<div class="empty">No adverts yet.</div>'}`;
    $('ai').onchange = async e => { const f = e.target.files[0]; if (!f) return; $('ast').textContent = 'Uploading...';
      try { const b = await shrink(f), fd = new FormData(); fd.append('file', b); fd.append('upload_preset', 'ml_default'); fd.append('folder', 'ads');
        const j = await (await fetch('https://api.cloudinary.com/v1_1/mi7osvee/image/upload', { method: 'POST', body: fd })).json(); if (!j.secure_url) throw new Error('Upload failed'); AIMG = j.secure_url; $('ast').textContent = 'Picture ready'; } catch (x) { $('ast').textContent = x.message; } };
  }

  // ---------- Matchmaking ----------
  async function mm(v) {
    v.innerHTML = '<div id="mmAdmin"></div>';
    if (!window.mmAdminMount) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'matchmaking-admin.js'; s.onload = ok; s.onerror = () => no(new Error('matchmaking-admin.js was not found next to this page. Upload it to the same folder.')); document.head.appendChild(s); });
    window.mmAdminMount($('mmAdmin'));
  }

  // ---------- Marketplace ----------
  let MS = 'review', MC = '';
  const MCATS = { vehicles: 'Vehicles', heavy: 'Heavy duty vehicles', fashion: 'Fashion', phones: 'Phones & gadgets', home: 'Home & living', beauty: 'Beauty & care', food: 'Food & drinks', gifts: 'Gifts & flowers', art: 'Art & crafts', other: 'Other' };   // same list as CATS in market-server.js
  const catName = i => (i.category === 'other' && i.categoryOther) || MCATS[i.category] || i.category;
  async function market(v) {
    const r = await call('/admin/market?status=' + MS), L = { review: 'Needs review', active: 'Live', sold: 'Sold', removed: 'Removed' };
    await names(r.items.map(i => i.sellerId));
    const inCat = k => r.items.filter(i => i.category === k).length, shown = MC ? r.items.filter(i => i.category === MC) : r.items;
    v.innerHTML = `<h1>Marketplace</h1><p class="mute">Listings are free to post. Three different members reporting a listing hides it here until you decide.</p>
      <div class="row">${Object.keys(L).map(k => `<button class="${MS === k ? 'p' : ''}" data-a="mkset" data-s="${k}">${L[k]} (${num(r.counts[k])})</button>`).join('')}</div>
      <div class="row"><button class="${MC ? '' : 'p'}" data-a="mkcat" data-c="">All categories (${num(r.items.length)})</button>${Object.keys(MCATS).map(k => `<button class="${MC === k ? 'p' : ''}" data-a="mkcat" data-c="${k}">${esc(MCATS[k])} (${num(inCat(k))})</button>`).join('')}</div>
      ${shown.length ? shown.map(i => `<div class="card"><div class="who">${i.photo ? `<img class="pic" alt="" src="${url(i.photo)}">` : ''}<div><b>${esc(i.title)}</b><div class="mute">${i.price == null ? 'No price' : esc((i.currency === 'USD' ? '$' : '₦') + num(i.price))} · ${esc(catName(i))} · ${esc(i.city || '')}</div>
        <div class="mute"><a href="#" data-user="${esc(i.sellerId)}">${nm(i.sellerId)}</a> · ${i.reports} report${i.reports === 1 ? '' : 's'} · ${num(i.views)} views · ${ago(i.createdAt)}</div></div></div>
        ${i.description ? `<p>${esc(i.description)}</p>` : ''}
        <div class="row">${i.status !== 'active' ? `<button class="ok" data-a="mkst" data-id="${esc(i.id)}" data-s="active">${MS === 'removed' ? 'Restore' : 'Keep it live'}</button>` : ''}${i.status !== 'removed' ? `<button class="d" data-a="mkst" data-id="${esc(i.id)}" data-s="removed">Remove</button>` : ''}</div></div>`).join('') : `<div class="empty">Nothing here.</div>`}`;
  }

  // ---------- Moderation ----------
  async function mod(v) {
    const r = await call('/admin/moderation');
    v.innerHTML = `<h1>Moderation</h1><div class="grid">${stat(r.appeals.length, 'Appeals waiting', '', r.appeals.length)}${stat(r.critical.length, 'Critical reports', '', r.critical.length)}${stat(r.incidents.length, 'Recent incidents')}</div>
      <div class="card">${kv({ Scanner: r.provider, Profile: r.profile, Mode: r.shadow ? 'Shadow (logging only)' : 'Enforcing', '18+ check for private rooms': r.ageGate ? 'on' : 'off' })}<p class="mute">Handle appeals, critical reports and strikes on the live moderation page.</p><div class="row"><a href="moderation.html" target="_blank" rel="noopener"><button class="p">Open live moderation</button></a></div></div>`;
  }


  // ---------- Festive greeting (Christmas / New Year / Easter / Eid pop-up) ----------
  // ONE upload box: choose the occasion, choose picture or video, then add. Every card remembers its occasion, and the app shows
  // the cards of whichever occasion is switched on. Files go straight to Cloudinary with a one-time signature from the server, then the list is saved at once.
  // ---------- Festive page look (scoped under .fv; follows the panel's light / dark colours) ----------
  const svgi = d => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const IC = { eye: svgi('<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>'), up: svgi('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>'), trash: svgi('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>'), left: svgi('<path d="M15 18l-6-6 6-6"/>'), right: svgi('<path d="M9 18l6-6-6-6"/>'), clock: svgi('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>') };
  (() => { if (document.getElementById('fvcss')) return; const st = document.createElement('style'); st.id = 'fvcss'; st.textContent = [
    '.fv{--plum:#3b0a24;--plum2:#5c1f3f;--blush:#f5c6dc;padding-bottom:84px}.fv button{display:inline-flex;align-items:center;justify-content:center;gap:8px}',
    '.fv-top{margin:4px 0 14px}.fv-top h1{margin:0;font-size:26px;letter-spacing:-.02em;line-height:1.15}.fv-top p{margin:4px 0 0;color:var(--mute);font-size:14px}',
    '.fv-hero{background:var(--plum);color:#fff;border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:14px}.fv-hr{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.fv-occ{font-size:13px;color:var(--blush)}',
    '.fv-pill{display:inline-flex;align-items:center;gap:7px;border-radius:99px;padding:5px 12px;font-size:13px;font-weight:700;background:rgba(255,255,255,.12);color:#fff}.fv-pill i{width:8px;height:8px;border-radius:50%;background:#d1d5db}.fv-pill.on{background:#064e3b;color:#a7f3d0}.fv-pill.on i{background:#6ee7b7}.fv-pill.wait{background:#78350f;color:#fde68a}.fv-pill.wait i{background:#fcd34d}',
    '.fv-cd small{display:block;font-size:13px;color:var(--blush)}.fv-cd .n{display:flex;gap:16px;align-items:baseline;margin-top:4px}.fv-cd b{font-size:34px;line-height:1;font-variant-numeric:tabular-nums}.fv-cd .n span{color:var(--blush);font-size:14px;margin-left:4px}.fv-cd .big{font-size:22px;font-weight:700;margin-top:4px}.fv-cd p{margin:6px 0 0;font-size:13px;color:var(--blush)}',
    '.fv-st{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;border-top:1px solid var(--plum2);padding-top:12px}.fv-st b{display:block;font-size:20px;line-height:1.2}.fv-st span{font-size:12px;color:var(--blush)}',
    '.fv-card{background:var(--card);border:1px solid var(--line);border-radius:18px;margin:16px 0;overflow:hidden}.fv-ch{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:16px 16px 12px}.fv-ch h2{margin:0;font-size:16px;color:var(--ink)}.fv-ch p{margin:2px 0 0;color:var(--mute);font-size:13px}',
    '.fv-cb{padding:0 16px 16px}.fv-cf{display:flex;gap:8px;flex-wrap:wrap;padding:12px 16px;border-top:1px solid var(--line)}.fv-cnt{font-size:13px;font-weight:700;color:var(--mute);white-space:nowrap}',
    '.fv-pri{background:var(--pink)!important;border-color:var(--pink)!important;color:var(--bg)!important}.fv-bad{color:var(--bad)!important;border-color:var(--bad)!important;background:var(--card)!important}.fv-off{width:100%}',
    '.fv-pv{display:flex;gap:14px;align-items:center}.fv-ph{position:relative;flex:none;width:118px;height:200px;padding:0;min-height:0;border-radius:22px;border:6px solid var(--plum);background:#3d0714;overflow:hidden;cursor:zoom-in}.fv-ph img,.fv-ph video{width:100%;height:100%;object-fit:cover;display:block}',
    '.fv-ph .x{position:absolute;inset:0;display:flex;align-items:flex-end;padding:12px 10px 22px;color:#fff7ea;font-size:14px;font-weight:800;line-height:1.2;text-align:left}.fv-ph .d{position:absolute;left:0;right:0;bottom:8px;display:flex;justify-content:center;gap:3px}.fv-ph .d i{width:4px;height:4px;border-radius:2px;background:rgba(255,255,255,.55)}.fv-ph .d i:first-child{width:14px;background:#fff}',
    '.fv-pvr{flex:1;min-width:0}.fv-pvr label{margin:0 0 6px}.fv-hint{font-size:13px;color:var(--mute);margin:8px 0 0}',
    '.fv-chips{display:flex;gap:6px;overflow-x:auto;padding:2px 0 12px;-webkit-overflow-scrolling:touch;scrollbar-width:none}.fv-chips::-webkit-scrollbar{display:none}.fv-chip{flex:none;border-radius:99px;min-height:40px;padding:0 14px;font-size:14px;color:var(--mute);background:var(--card)}.fv-chip[aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:var(--bg)}',
    '.fv-seg{display:inline-flex;border:1px solid var(--line);border-radius:12px;padding:3px;background:var(--bg)}.fv-seg button{border:0;background:none;min-height:40px;padding:0 20px;border-radius:9px;color:var(--mute)}.fv-seg button[aria-pressed=true]{background:var(--card);color:var(--pink);box-shadow:0 1px 3px rgba(0,0,0,.18)}',
    '.fv-dz{margin-top:12px;border:2px dashed var(--line);border-radius:16px;padding:22px 14px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px;color:var(--mute);font-size:13px;background:var(--bg);transition:border-color .15s}.fv-dz svg{width:30px;height:30px;color:var(--pink)}.fv-dz.over{border-color:var(--pink)}',
    '.fv-gh{display:flex;align-items:center;gap:8px;margin:16px 0 10px;font-size:14px;font-weight:700;color:var(--ink)}.fv-gh span{color:var(--mute);font-weight:600}.fv-gh:first-child{margin-top:2px}.fv-gh:after{content:"";flex:1;height:1px;background:var(--line)}',
    '.fv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px}.fv-tile{position:relative;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--bg)}',
    '.fv-med{display:block;width:100%;padding:0;border:0;border-radius:0;min-height:0;aspect-ratio:3/4;background:#3d0714;cursor:zoom-in}.fv-med img,.fv-med video{width:100%;height:100%;object-fit:cover;display:block}',
    '.fv-n,.fv-vt{position:absolute;top:8px;background:rgba(20,6,12,.78);color:#fff;border-radius:99px;font-size:12px;font-weight:700;padding:2px 9px}.fv-n{left:8px}.fv-vt{right:8px}',
    '.fv-act{display:flex;gap:4px;padding:4px}.fv-act button{flex:1;min-height:40px;padding:0;border-radius:8px}.fv-act button:disabled{opacity:.35;cursor:default}',
    '.fv-fg{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:520px){.fv-fg{grid-template-columns:1fr}}.fv-fg label,.fv-cb>label{margin-top:0}',
    '.fv-chk{display:flex;gap:10px;align-items:center;margin:16px 0 4px;font-size:15px;font-weight:600}.fv-chk input{width:22px;height:22px;min-height:22px;accent-color:var(--pink)}',
    '.fv-det summary{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:16px;cursor:pointer;min-height:44px;list-style:none}.fv-det summary::-webkit-details-marker{display:none}.fv-det summary:after{content:"+";font-size:22px;color:var(--mute)}.fv-det[open] summary:after{content:"\\2212"}',
    '.fv-bar{position:fixed;left:0;right:0;bottom:0;z-index:20;background:var(--plum);color:#fff;box-shadow:0 -6px 20px rgba(0,0,0,.2);padding:12px 16px calc(12px + env(safe-area-inset-bottom,0px));display:flex;gap:12px;align-items:center;justify-content:space-between}.fv-bar[hidden]{display:none}.fv-bar b{display:block;font-size:14px}.fv-bar small{display:block;font-size:12px;color:var(--blush)}',
    '@media (prefers-reduced-motion:reduce){.fv-dz{transition:none}}'
  ].join(''); document.head.appendChild(st); })();
  const dv = t => { if (!t) return ''; const x = new Date(t); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const OCC = [['christmas', 'Christmas'], ['newyear', 'New Year'], ['easter', 'Easter'], ['eid', 'Eid (Muslim wishes)']];
  const LIVE = [['christmas', 'Christmas'], ['newyear', 'New Year'], ['both', 'Christmas and New Year together'], ['easter', 'Easter'], ['eid', 'Eid (Muslim wishes)']];
  const SHORT = { christmas: 'Christmas', newyear: 'New Year', both: 'Xmas + New Year', easter: 'Easter', eid: 'Eid' };
  const PRE = { christmas: ['Merry Christmas', 'Wishing you and your loved ones joy, peace and love this Christmas.\n\nThank you for being part of the Heart Link family.'],
    newyear: ['Happy New Year', 'May the new year bring you connection, laughter and every good thing.\n\nThank you for being part of the Heart Link family.'],
    both: ['Merry Christmas & Happy New Year', 'Wishing you and your loved ones joy, peace and love this festive season.\n\nThank you for being part of the Heart Link family. May the new year bring you connection, laughter and every good thing.'],
    easter: ['Happy Easter', 'Wishing you and your loved ones a joyful and blessed Easter.\n\nThank you for being part of the Heart Link family.'],
    eid: ['Eid Mubarak', 'Eid Mubarak! Wishing you and your loved ones peace, joy and blessings.\n\nThank you for being part of the Heart Link family.'] };
  const MAXG = 24, MAXVID = 25 * 1048576, olab = k => (OCC.find(o => o[0] === k) || [0, k])[1], occOf = th => th === 'both' ? ['christmas', 'newyear'] : [th];
  let GREET = [], GBUSY = false, GOCC = 'christmas', GTYPE = 'image', GFILT = 'all', FEST = {};
  const gsrc = u => /^(https:\/\/|\/festive\/)/.test(String(u || '')) ? esc(u) : '';
  const gMedia = (c, cls) => c.type === 'video' ? `<video class="${cls}" src="${gsrc(c.url)}" muted playsinline preload="metadata"></video>` : `<img class="${cls}" src="${gsrc(c.url)}" alt="">`;
  const gTile = (c, i, n, len) => `<div class="fv-tile"><button type="button" class="fv-med" data-a="gthumb" data-i="${i}" aria-label="Preview card ${n + 1}">${gMedia(c, '')}</button><span class="fv-n">${n + 1}</span>${c.type === 'video' ? '<span class="fv-vt">Video</span>' : ''}
    <div class="fv-act"><button type="button" data-a="fup" data-i="${i}" aria-label="Move earlier"${n ? '' : ' disabled'}>${IC.left}</button><button type="button" data-a="fdn" data-i="${i}" aria-label="Move later"${n < len - 1 ? '' : ' disabled'}>${IC.right}</button><button type="button" class="fv-bad" data-a="frm" data-i="${i}" aria-label="Remove card ${n + 1}">${IC.trash}</button></div></div>`;
  const gList = () => {
    if (!GREET.length) return '<div class="empty">No cards yet. Add your first greeting picture above.</div>';
    const shown = OCC.filter(o => (GFILT === 'all' || GFILT === o[0]) && GREET.some(c => c.occasion === o[0]));
    if (!shown.length) return '<div class="empty">Nothing here yet for this occasion.</div>';
    return shown.map(o => { const ix = GREET.map((c, i) => i).filter(i => GREET[i].occasion === o[0]);
      return `<div class="fv-gh">${esc(o[1])} <span>${ix.length}</span></div><div class="fv-grid">${ix.map((i, n) => gTile(GREET[i], i, n, ix.length)).join('')}</div>`; }).join('');
  };
  const gChips = () => { const live = occOf(($('fth') || {}).value || FEST.theme);
    const chip = (k, t, n) => `<button type="button" class="fv-chip" data-a="gfilt" data-o="${k}" aria-pressed="${GFILT === k}">${esc(t)} ${n}${live.includes(k) ? ', showing' : ''}</button>`;
    return chip('all', 'All', GREET.length) + OCC.filter(o => GREET.some(c => c.occasion === o[0])).map(o => chip(o[0], o[1].replace(' (Muslim wishes)', ''), GREET.filter(c => c.occasion === o[0]).length)).join(''); };
  const gHint = () => { const sel = $('fth'), h = $('ghint'); if (!sel || !h) return; const n = GREET.filter(c => occOf(sel.value).includes(c.occasion)).length;
    h.innerHTML = n ? `<p class="fv-hint">${n} card${n > 1 ? 's' : ''} in rotation. Tap the phone to swipe through them.</p>` : '<p class="fv-hint" style="color:var(--warn)">No pictures for this occasion yet, so people see the designed card with your words.</p>'; };
  const gPhone = () => { const p = $('gph'); if (!p) return; const th = ($('fth') || {}).value || FEST.theme, items = GREET.filter(c => occOf(th).includes(c.occasion)), c = items[0];
    p.innerHTML = (c ? (c.type === 'video' ? `<video src="${gsrc(c.url)}" muted autoplay loop playsinline></video>` : `<img src="${gsrc(c.url)}" alt="">`) : `<span class="x">${esc(($('ft') || {}).value || (PRE[th] || PRE.christmas)[0])}</span>`)
      + (items.length > 1 ? `<span class="d">${items.slice(0, 6).map(() => '<i></i>').join('')}</span>` : ''); };
  const gDraw = () => { const e = $('glist'); if (e) e.innerHTML = gList(); const c = $('gcount'); if (c) c.textContent = GREET.length + ' of ' + MAXG; const ch = $('gchips'); if (ch) ch.innerHTML = gChips(); gHint(); gPhone();
    const st = $('gstats'); if (st) { st.querySelector('[data-k="cards"]').textContent = FEST.enabled ? GREET.filter(c => occOf(FEST.theme).includes(c.occasion)).length : 0; st.querySelector('[data-k="all"]').textContent = GREET.length; } };
  const gSave = () => call('/admin/festive', 'POST', { cards: GREET });
  let GCH = new Set(), GTICK = 0;
  const gDirty = lab => { if (lab === false) GCH.clear(); else if (lab) GCH.add(lab === true ? 'Settings' : lab); const b = $('gbar'); if (!b) return; const n = GCH.size; b.hidden = !n;
    b.querySelector('b').textContent = n + ' unsaved change' + (n === 1 ? '' : 's'); b.querySelector('small').textContent = [...GCH].join(', ') + '. People still see the old version.'; };
  const gCount = () => { const e = $('gcd'); if (!e) return false; const f = FEST, now = Date.now();
    if (!f.enabled) { e.innerHTML = '<small>Status</small><div class="big">Switched off</div><p>People do not see anything when they open the app.</p>'; return true; }
    if (f.endsAt && f.endsAt <= now) { e.innerHTML = `<small>Status</small><div class="big">Ended</div><p>It switched off on ${dv(f.endsAt)}.</p>`; return true; }
    const pre = f.startsAt && f.startsAt > now, t = pre ? f.startsAt : f.endsAt;
    if (!t) { e.innerHTML = '<small>Runs until you switch it off</small><div class="big">No end date</div><p>Set dates under "When it runs" to schedule it.</p>'; return true; }
    const ms = t - now, d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4), p2 = x => String(x).padStart(2, '0');
    e.innerHTML = `<small>${pre ? 'Starts in' : 'Switches off in'}</small><div class="n"><div><b>${d}</b><span>days</span></div><div><b>${p2(h)}</b><span>hrs</span></div><div><b>${p2(m)}</b><span>min</span></div></div><p>${pre ? 'Starts ' + dv(f.startsAt) + (f.endsAt ? ', ends ' + dv(f.endsAt) : '') : 'Ends ' + dv(f.endsAt) + (f.startsAt ? ', started ' + dv(f.startsAt) : '')}</p>`; return true; };
  const dleft = t => Math.ceil((t - Date.now()) / 864e5);
  const gWhen = f => { const now = Date.now(), pl = n => n + ' day' + (n === 1 ? '' : 's');
    if (f.endsAt && f.endsAt < now) return 'This greeting ended on ' + dv(f.endsAt) + '.';
    if (f.startsAt && f.startsAt > now) return 'Starts in ' + pl(dleft(f.startsAt)) + ' (' + dv(f.startsAt) + ').';
    if (f.endsAt) { const n = dleft(f.endsAt); return 'Switches off ' + (n <= 0 ? 'today' : 'in ' + pl(n)) + ' (' + dv(f.endsAt) + ').'; }
    return 'No dates set. It stays on until you switch it off.'; };
  // Preview: the real cards, swipeable, the way people will see them
  function gPreview(items, at) {
    const o = document.createElement('div'), b = document.createElement('div'), prev = document.activeElement; o.className = 'dlg'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Preview'); b.className = 'pv';
    const t = document.createElement('div'); t.className = 'pvt';
    if (items.length) items.forEach(c => { const sl = document.createElement('div'); sl.className = 'pvs'; sl.innerHTML = c.type === 'video' ? `<video src="${gsrc(c.url)}" muted autoplay loop playsinline></video>` : `<img src="${gsrc(c.url)}" alt="">`; t.appendChild(sl); });
    else { const sl = document.createElement('div'); sl.className = 'pvs pvx'; const h = document.createElement('h3'), p = document.createElement('p'); h.textContent = ($('ft') || {}).value || 'Greeting'; p.textContent = ($('fm') || {}).value || ''; sl.append(h, p); t.appendChild(sl); }
    const dots = document.createElement('div'); dots.className = 'pvd'; if (items.length > 1) items.forEach((c, i) => { const d = document.createElement('i'); if (i === (at || 0)) d.className = 'on'; dots.appendChild(d); });
    const note = document.createElement('p'); note.className = 'pvn'; note.textContent = items.length ? 'Preview. Swipe to see every card.' : 'Preview of the designed card (no pictures for this occasion yet).';
    const cl = document.createElement('button'); cl.type = 'button'; cl.className = 'p'; cl.textContent = 'Close preview';
    const end = () => { document.removeEventListener('keydown', key, true); o.remove(); if (prev && prev.focus) try { prev.focus(); } catch {} };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); end(); } };
    cl.onclick = end; o.onclick = e => { if (e.target === o) end(); };
    t.addEventListener('scroll', () => { const k = Math.round(t.scrollLeft / Math.max(1, t.clientWidth)); dots.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i === k)); }, { passive: true });
    b.append(t, dots, note, cl); o.appendChild(b); document.body.appendChild(o); document.addEventListener('keydown', key, true); if (at) t.scrollLeft = at * t.clientWidth; cl.focus();
  }
  const cloudUp = (file, sig, kind, onp) => new Promise((ok, no) => {
    const fd = new FormData(); fd.append('file', file); fd.append('api_key', sig.apiKey); fd.append('timestamp', sig.timestamp); fd.append('signature', sig.signature); fd.append('folder', sig.folder);
    const x = new XMLHttpRequest(); x.open('POST', 'https://api.cloudinary.com/v1_1/' + encodeURIComponent(sig.cloudName) + '/' + kind + '/upload'); x.timeout = 600000;
    x.upload.onprogress = e => { if (e.lengthComputable) onp(Math.round(e.loaded * 100 / e.total)); };
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch {} j.secure_url ? ok(j.secure_url) : no(new Error((j.error && j.error.message) || ('Upload failed (' + x.status + ')'))); };
    x.onerror = () => no(new Error('No connection. Check your internet and try again.'));
    x.ontimeout = () => no(new Error('The upload took too long. Try a smaller file.'));
    x.send(fd);
  });
  async function gUpload(files, occ, type) {
    if (GBUSY) return; GBUSY = true; const box = $('gst'), btn = $('gadd'); box.innerHTML = ''; if (btn) btn.disabled = true;
    try {
      for (const file of files) {
        const row = document.createElement('div'); row.className = 'mute'; box.appendChild(row); const vid = type === 'video', nm = file.name || 'file';
        try {
          if (GREET.length >= MAXG) throw new Error('The most is ' + MAXG + ' cards. Remove one first.');
          if (vid && !/^video\//.test(file.type)) throw new Error('That is not a video. Choose a video, or switch to Picture.');
          if (!vid && !/^image\//.test(file.type)) throw new Error('That is not a picture. Choose a picture, or switch to Video.');
          if (vid && file.size > MAXVID) throw new Error('That video is over 25 MB. Choose a shorter one.');
          row.textContent = nm + ': getting ready...';
          const body = vid || file.size < 1572864 ? file : await shrink(file, 1400), sig = await call('/admin/festive/signature');
          const u = await cloudUp(body, sig, vid ? 'video' : 'image', p => { row.textContent = nm + ': uploading ' + p + '%'; });
          GREET.push({ url: u, type: vid ? 'video' : 'image', occasion: occ }); await gSave(); gDraw();
          row.textContent = nm + ': added to ' + olab(occ) + ' and saved.' + (FEST.enabled ? ' Tap "Save and push live" so people who already closed the greeting see it again.' : ' It goes out when you push the greeting live.');
        } catch (x) { row.textContent = nm + ': ' + x.message; row.style.color = 'var(--bad)'; }
      }
    } finally { GBUSY = false; if (btn) btn.disabled = false; }
  }
  const gPickLabel = () => { const b = $('gadd'); if (b) b.textContent = GTYPE === 'video' ? 'Choose a video' : 'Choose pictures'; document.querySelectorAll('[data-a="gtype"]').forEach(x => { x.setAttribute('aria-pressed', x.dataset.t === GTYPE ? 'true' : 'false'); }); };
  async function festive(v) {
    const f = await call('/admin/festive'); FEST = f; GREET = (f.cards || []).slice(); GOCC = 'christmas'; GTYPE = 'image'; GFILT = 'all'; GCH = new Set();
    const pill = f.live ? ['on', 'Live now'] : f.enabled ? ['wait', 'Scheduled'] : ['off', 'Switched off'];
    const qchip = (n, t) => `<button type="button" class="fv-chip" data-a="gdates" data-n="${n}">${t}</button>`;
    v.innerHTML = `<div class="fv"><div class="fv-top"><h1>Festive greeting</h1><p>The season's greeting people see when they open the app.</p></div>
      <section class="fv-hero" aria-label="Greeting status"><div class="fv-hr"><span class="fv-pill ${pill[0]}"><i></i>${pill[1]}</span><span class="fv-occ">${esc(SHORT[f.theme] || 'Christmas')}</span></div>
        <div class="fv-cd" id="gcd" aria-live="off"></div>
        <div class="fv-st" id="gstats"><div><b data-k="cards">0</b><span>cards showing</span></div><div><b data-k="all">0</b><span>cards saved</span></div><div><b>Daily</b><span>once per person</span></div></div></section>
      <section class="fv-card"><div class="fv-ch"><div><h2>What people see</h2><p>Pick the occasion, then check the preview.</p></div></div>
        <div class="fv-cb fv-pv"><button type="button" class="fv-ph" id="gph" data-a="gprev" aria-label="Open the full preview"></button>
          <div class="fv-pvr"><label for="fth">Occasion</label><select id="fth">${LIVE.map(o => `<option value="${o[0]}"${f.theme === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select><div id="ghint"></div></div></div>
        <div class="fv-cf"><button type="button" data-a="gprev">${IC.eye}Full preview</button><button type="button" class="fv-pri" data-a="fsave">${f.enabled ? 'Save and push live' : 'Switch on and push live'}</button></div></section>
      <section class="fv-card"><div class="fv-ch"><div><h2>When it runs</h2><p>Leave the dates empty to switch it on and off by hand.</p></div></div>
        <div class="fv-cb"><div class="fv-chips" role="group" aria-label="Quick dates">${qchip('ny', 'Until 1 January')}${qchip(7, 'Next 7 days')}${qchip(14, 'Next 14 days')}${qchip(0, 'Clear dates')}</div>
          <div class="fv-fg"><div><label for="fsd">Starts</label><input id="fsd" type="date" value="${dv(f.startsAt)}"></div><div><label for="fed">Switches off after</label><input id="fed" type="date" value="${dv(f.endsAt)}"></div></div>
          <label class="fv-chk"><input type="checkbox" id="fag" checked> Show again to people who already closed it</label>
          <p class="fv-hint" style="margin-top:2px">Each person sees it once a day when they open the app, and once when they join a live.</p></div></section>
      <section class="fv-card"><div class="fv-ch"><div><h2>Add a card</h2><p>Pictures or short videos, saved as soon as they upload.</p></div><span class="fv-cnt" id="gcount"></span></div>
        <div class="fv-cb"><div class="fv-chips" role="group" aria-label="Occasion for new cards">${OCC.map(o => `<button type="button" class="fv-chip" data-a="gocc" data-o="${o[0]}" aria-pressed="${o[0] === GOCC}">${esc(o[1].replace(' (Muslim wishes)', ''))}</button>`).join('')}</div>
          <div class="fv-seg" role="group" aria-label="Type"><button type="button" data-a="gtype" data-t="image" aria-pressed="true">Picture</button><button type="button" data-a="gtype" data-t="video" aria-pressed="false">Video</button></div>
          <div class="fv-dz" id="gdrop">${IC.up}<button type="button" class="fv-pri" id="gadd" data-a="gpick">Choose pictures</button><span>Several pictures at once, or one video up to 25 MB (about 10 seconds).<br>On a computer you can drop files here.</span></div>
          <input type="file" id="gfile" hidden><div id="gst" role="status" aria-live="polite" style="margin-top:10px"></div></div></section>
      <section class="fv-card"><div class="fv-ch"><div><h2>Gallery</h2><p>Tap a card to preview it. The arrows change the order.</p></div></div>
        <div class="fv-cb"><div class="fv-chips" id="gchips" role="group" aria-label="Show cards for"></div><div id="glist"></div></div></section>
      <section class="fv-card"><details class="fv-det"><summary><span><b>Words for the designed card</b><br><span class="mute">Shown when an occasion has no pictures</span></span></summary>
        <div class="fv-cb"><label for="ft" style="margin-top:0">Title</label><input id="ft" maxlength="80" value="${esc(f.title)}">
          <label for="fm">Message</label><textarea id="fm" rows="6" maxlength="500">${esc(f.message)}</textarea>
          <div class="fv-fg"><div><label for="fs">Signed</label><input id="fs" maxlength="60" value="${esc(f.signoff)}"></div><div><label for="fb">Button words</label><input id="fb" maxlength="24" value="${esc(f.button)}"></div></div></div></details></section>
      ${f.enabled ? '<button type="button" class="fv-bad fv-off" data-a="foff">Switch the greeting off</button>' : ''}
      <div class="fv-bar" id="gbar" hidden role="status"><div><b></b><small></small></div><button type="button" class="fv-pri" data-a="fsave">Save and push live</button></div></div>`;
    gDraw(); gPickLabel(); gCount(); clearInterval(GTICK); GTICK = setInterval(() => { if (!gCount()) clearInterval(GTICK); }, 30000);
    $('fth').onchange = e => { gDraw(); const t = $('ft'), m = $('fm'); if (Object.values(PRE).some(x => x[0] === t.value) && Object.values(PRE).some(x => x[1] === m.value)) { t.value = PRE[e.target.value][0]; m.value = PRE[e.target.value][1]; } gPhone(); gDirty('Occasion'); };
    const LAB = { fsd: 'Dates', fed: 'Dates', fag: 'Show again', ft: 'Card words', fm: 'Card words', fs: 'Card words', fb: 'Card words' };
    Object.keys(LAB).forEach(id => { const e = $(id), h = () => { gDirty(LAB[id]); if (id === 'ft') gPhone(); }; e.addEventListener('input', h); e.addEventListener('change', h); });
    const inp = $('gfile'); inp.onchange = () => { const fl = [...inp.files], occ = GOCC, type = GTYPE; inp.value = ''; if (fl.length) gUpload(fl, occ, type); };
    const dz = $('gdrop'); ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); dz.classList.add('over'); } }));
    ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, () => dz.classList.remove('over')));
    dz.addEventListener('drop', e => { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); const fl = [...e.dataTransfer.files]; gUpload(GTYPE === 'video' ? fl.slice(0, 1) : fl, GOCC, GTYPE); });
  }

  // ---------- messages: a plain, readable pop-up in place of the browser's own boxes ----------
  (() => { const st = document.createElement('style'); st.textContent = '.dlg{position:fixed;inset:0;z-index:50;background:rgba(26,15,22,.55);display:flex;align-items:center;justify-content:center;padding:20px}.dlg>div{width:100%;max-width:360px;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:18px;padding:22px 20px 16px;box-shadow:0 12px 40px rgba(0,0,0,.25)}.dlg h3{margin:0 0 8px;font-size:20px;line-height:1.25;color:var(--pink)}.dlg h3.bad{color:var(--bad)}.dlg p{margin:0 0 20px;font-size:16px;line-height:1.5;white-space:pre-line}.dlg .row{justify-content:flex-end;margin:0}.dlg>.pv{background:none;border:0;box-shadow:none;padding:0;max-width:340px;text-align:center}.pvt{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;height:min(64vh,520px);border-radius:18px;background:#3d0714}.pvt::-webkit-scrollbar{display:none}.pvs{flex:0 0 100%;scroll-snap-align:center;height:100%}.pvs img,.pvs video{display:block;width:100%;height:100%;object-fit:contain}.pvx{display:flex;flex-direction:column;justify-content:center;padding:28px;color:#fff7ea;text-align:center}.pvx h3{font-size:26px;margin:0 0 12px;color:#e8c968}.pvx p{white-space:pre-line;line-height:1.5;margin:0}.pvd{display:flex;justify-content:center;gap:7px;margin-top:12px}.pvd i{width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,.45)}.pvd i.on{background:#fff;transform:scale(1.3)}.pvn{color:#fde7f3;font-size:13px;margin:10px 0}.gbar{position:fixed;left:0;right:0;bottom:0;z-index:20;background:var(--card);border-top:1px solid var(--line);padding:10px 14px calc(10px + env(safe-area-inset-bottom,0px));display:flex;gap:10px;align-items:center;justify-content:space-between}.gbar[hidden]{display:none}.gbar span{font-size:14px;font-weight:600}'; document.head.appendChild(st); })();
  const dlg = (title, msg, btns, tone) => new Promise(ok => {
    const o = document.createElement('div'), b = document.createElement('div'), h = document.createElement('h3'), p = document.createElement('p'), r = document.createElement('div'), prev = document.activeElement;
    o.className = 'dlg'; o.setAttribute('role', 'alertdialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', title); h.textContent = title; if (tone) h.className = tone; p.textContent = msg; r.className = 'row';
    const end = v => { document.removeEventListener('keydown', key, true); o.remove(); if (prev && prev.focus) try { prev.focus(); } catch {} ok(v); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); end(false); } };
    btns.forEach(x => { const bt = document.createElement('button'); bt.type = 'button'; bt.textContent = x[0]; if (x[2]) bt.className = x[2]; bt.onclick = () => end(x[1]); r.appendChild(bt); });
    b.append(h, p, r); o.appendChild(b); document.body.appendChild(o); document.addEventListener('keydown', key, true); r.lastChild.focus();
  });
  const say = (msg, title, tone) => dlg(title || 'Done', msg, [['OK', true, 'p']], tone);
  const ask = (msg, title) => dlg(title || 'Please confirm', msg, [['Cancel', false], ['Yes, continue', true, 'p']]);

  // ---------- clicks ----------
  const done = async (m, sec, title) => { if (m) await say(m, title); return go(sec || CUR); };
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-sec],[data-go],[data-user],[data-a]'); if (!t) return;
    if (t.tagName === 'A') e.preventDefault();
    const d = t.dataset;
    try {
      if (d.sec) return go(d.sec);
      if (d.go) return go(d.go);
      if (d.user) return await userDetail(d.user);
      const a = d.a; if (!a) return;
      if (a === 'usearch') { UQ.q = $('uq').value.trim(); UQ.sort = $('us').value; UQ.next = 0; return await loadUsers(false); }
      if (a === 'umore') return await loadUsers(true);
      if (a === 'uexport') { t.disabled = true; try { const r = await call('/admin/users/export', 'GET', null, true), b = await r.blob(), l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = 'heartlink-users-' + new Date().toISOString().slice(0, 10) + '.csv'; l.click(); } finally { t.disabled = false; } return; }
      if (a === 'qverify') { t.disabled = true; await call('/admin/user/' + d.id + '/verified', 'POST', { verified: d.v === '1' }); return await loadUsers(false); }
      if (a === 'uverify') { await call('/admin/user/' + d.id + '/verified', 'POST', { verified: d.v === '1' }); return await userDetail(d.id); }
      if (a === 'ustatus') { if (d.dis === '1' && !(await ask('Suspend this account? They will not be able to sign in.'))) return; await call('/admin/user/' + d.id + '/status', 'POST', { disabled: d.dis === '1' }); return await userDetail(d.id); }
      if (a === 'mkset') { MS = d.s; return go('market'); }
      if (a === 'mkcat') { MC = d.c || ''; return go('market'); }
      if (a === 'mkst') { if (d.s === 'removed' && !(await ask('Remove this listing? It disappears from the market and the seller cannot restore it.'))) return; await call('/admin/market/' + d.id + '/status', 'POST', { status: d.s }); return go('market'); }
      if (a === 'wstatus') { WS = d.s; return go('withdrawals'); }
      if (a === 'wpay') { if (!(await ask('Mark as paid? Only do this after you have sent the money.'))) return; const note = prompt('Optional note (for example the transfer reference)') || ''; await call('/admin/withdrawals/' + d.id, 'POST', { action: 'paid', note }); return go('withdrawals'); }
      if (a === 'wrej') { const note = prompt('Why is it rejected? The coins go back to the member.'); if (note === null) return; await call('/admin/withdrawals/' + d.id, 'POST', { action: 'reject', note }); return go('withdrawals'); }
      if (a === 'hub') { await call('/admin/hub', 'POST', { action: d.k, id: d.id, room: d.room }); return go('hub'); }
      if (a === 'rall') { CALL = d.v === '1'; return go('complaints'); }
      if (a === 'rsus') { if (!(await ask('Suspend the reported member? They will not be able to sign in.'))) return; await call('/admin/reports/' + d.id, 'POST', { action: 'suspend' }); return go('complaints'); }
      if (a === 'rdis') { await call('/admin/reports/' + d.id, 'POST', { action: 'dismiss' }); return go('complaints'); }
      if (a === 'kapp') { await call('/admin/kyc/' + d.id, 'POST', { action: 'approve' }); return go('verify'); }
      if (a === 'krej') { const note = prompt('Tell the member why. They will see this.'); if (note === null) return; await call('/admin/kyc/' + d.id, 'POST', { action: 'reject', note }); return go('verify'); }
      if (a === 'sapp' || a === 'srej') { await call('/admin/verifications/' + d.id, 'POST', { action: a === 'sapp' ? 'approve' : 'reject' }); return go('verify'); }
      if (a === 'uunfreeze') { if (!(await ask('Clear the flags and unfreeze this account? Payouts and sign-in are restored.'))) return; await call('/admin/abuse/' + d.id, 'POST', { action: 'clear' }); return await userDetail(d.id); }
      if (a === 'fclr') { await call('/admin/abuse/' + d.id, 'POST', { action: 'clear' }); return go('flags'); }
      if (a === 'fsus') { if (!(await ask('Suspend this account?'))) return; await call('/admin/abuse/' + d.id, 'POST', { action: 'suspend' }); return go('flags'); }
      if (a === 'apause' || a === 'ares') { await call('/admin/ads/' + d.id, 'POST', { action: a === 'apause' ? 'pause' : 'resume' }); return go('ads'); }
      if (a === 'adel') { if (!(await ask('Delete this advert?'))) return; await call('/admin/ads/' + d.id, 'POST', { action: 'delete' }); return go('ads'); }
      if (a === 'fsave') {
        if (GBUSY) return say('A picture is still uploading. Wait for it to finish, then save.', 'Please wait');
        const day = (id, end) => { const x = $(id).value; return x ? new Date(x + (end ? 'T23:59:59' : 'T00:00:00')).getTime() : 0; };
        await call('/admin/festive', 'POST', { enabled: true, theme: $('fth').value, title: $('ft').value, message: $('fm').value, signoff: $('fs').value, button: $('fb').value, startsAt: day('fsd'), endsAt: day('fed', true), again: $('fag').checked, cards: GREET });
        return done('Everyone will see it the next time they open the app.', 'festive', 'The greeting is live');
      }
      if (a === 'gprev') { const th = $('fth').value; return gPreview(GREET.filter(c => occOf(th).includes(c.occasion)), 0); }
      if (a === 'gthumb') { const c = GREET[+d.i]; if (!c) return; const list = GREET.filter(x => x.occasion === c.occasion); return gPreview(list, list.indexOf(c)); }
      if (a === 'gfilt') { GFILT = d.o; return gDraw(); }
      if (a === 'gocc') { if (GBUSY) return; GOCC = OCC.some(o => o[0] === d.o) ? d.o : 'christmas'; document.querySelectorAll('[data-a="gocc"]').forEach(x => x.setAttribute('aria-pressed', x.dataset.o === GOCC ? 'true' : 'false')); return; }
      if (a === 'gdates') { const n = d.n === 'ny' ? Math.max(1, Math.round((new Date(new Date().getFullYear() + 1, 0, 1) - new Date(new Date().toDateString())) / 864e5)) : +d.n, day = x => dv(Date.now() + x * 864e5); $('fsd').value = n ? day(0) : ''; $('fed').value = n ? day(n) : ''; return gDirty('Dates'); }
      if (a === 'gtype') { if (GBUSY) return; GTYPE = d.t === 'video' ? 'video' : 'image'; return gPickLabel(); }
      if (a === 'gpick') { if (GBUSY) return; const f = $('gfile'); f.accept = GTYPE === 'video' ? 'video/*' : 'image/*'; f.multiple = GTYPE !== 'video'; f.click(); return; }
      if (a === 'frm' || a === 'fup' || a === 'fdn') {
        const i = +d.i; if (!(i >= 0 && i < GREET.length)) return;
        if (a === 'frm') { if (!(await ask('Remove this card from the greeting?'))) return; GREET.splice(i, 1); }
        else { const step = a === 'fup' ? -1 : 1; let j = i + step; while (j >= 0 && j < GREET.length && GREET[j].occasion !== GREET[i].occasion) j += step; if (j < 0 || j >= GREET.length) return; [GREET[i], GREET[j]] = [GREET[j], GREET[i]]; }
        gDraw(); await gSave(); return;
      }
      if (a === 'foff') { await call('/admin/festive', 'POST', { enabled: false }); return done('People will no longer see it when they open the app.', 'festive', 'Greeting switched off'); }
      if (a === 'adsave') {
        const day = id => { const x = $(id).value; return x ? new Date(x + 'T00:00:00').getTime() : 0; };
        await call('/admin/ads', 'POST', { title: $('at').value, body: $('ab').value, sponsor: $('as').value, cta: $('ac').value, imageUrl: AIMG || $('aiu').value, linkUrl: $('al').value, weight: $('aw').value,
          placements: [...document.querySelectorAll('[data-place]')].filter(x => x.checked).map(x => x.dataset.place), startsAt: day('asd'), endsAt: day('aed') });
        return done('Advert published.', 'ads');
      }
    } catch (err) { await say(err.message, 'Something went wrong', 'bad'); }
  });

  // ---------- sign in ----------
  async function open() {
    try { const o = await call('/admin/overview'); BADGE = o.counts; sessionStorage.setItem('flc_adm', SECRET); $('login').hidden = true; $('app').hidden = false; go(CUR); }
    catch (e) { $('err').textContent = e.message; $('login').hidden = false; $('app').hidden = true; sessionStorage.removeItem('flc_adm'); }
  }
  $('go').onclick = () => { SECRET = $('sec').value.trim(); $('err').textContent = ''; open(); };
  $('sec').addEventListener('keydown', e => { if (e.key === 'Enter') $('go').click(); });
  $('out').onclick = () => { sessionStorage.removeItem('flc_adm'); location.reload(); };
  if (SECRET) open();
})();