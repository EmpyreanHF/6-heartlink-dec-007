'use strict';
/* =====================================================================================================
   ADMIN PANEL DATA (separate module; server.js loads it with one require).  FILE NAME: admin-server.js
   The existing admin routes (withdrawals, reports, kyc, verifications, abuse, ads, moderation, economy) stay in server.js.
   This file only ADDS what the new control panel needs:
     GET  /admin/overview          totals, sign-ups and purchases per day, money waiting, queues that need attention
     GET  /admin/users             every member (search, newest or recently active, page by page) with their sign-in details
     GET  /admin/user/:uid         one member in full: profile, sign-in, purchases and gifts, withdrawals, complaints, calls
     POST /admin/user/:uid/status  suspend or re-enable sign-in
     GET  /admin/users/export      all members as a CSV file
     GET  /admin/activity          the latest money and gift movements across the app
     POST /admin/names             uid -> name lookup for the lists
   Every route uses the same adminAuth (ADMIN_SECRET) as the rest of admin.
   ===================================================================================================== */
module.exports = function (d) {
  const { app, admin, adminAuth, fsdb, wrap, httpErr, SAFE_ID } = d;
  const DAY = 86400000, TZ = 3600000;      // sign-up days are cut at midnight in Lagos (UTC+1)
  const ms = t => (t && t.toMillis ? t.toMillis() : 0);
  const ts = t => admin.firestore.Timestamp.fromMillis(t);
  const cnt = async q => { try { return (await q.count().get()).data().count; } catch { return 0; } };
  const dayKey = t => new Date(t + TZ).toISOString().slice(5, 10);
  const lastDays = n => { const out = []; for (let i = n - 1; i >= 0; i--) out.push(dayKey(Date.now() - i * DAY)); return out; };
  const series = (days, rows, pick) => { const m = Object.fromEntries(days.map(k => [k, 0])); rows.forEach(r => { const k = dayKey(r.t); if (k in m) m[k] += pick(r); }); return days.map(k => ({ day: k, n: Math.round(m[k] * 100) / 100 })); };

  async function authInfo(ids) {
    const out = {};
    for (let i = 0; i < ids.length; i += 100) {
      const r = await admin.auth().getUsers(ids.slice(i, i + 100).map(uid => ({ uid }))).catch(() => ({ users: [] }));
      r.users.forEach(u => { out[u.uid] = { email: u.email || '', disabled: !!u.disabled, created: Date.parse(u.metadata.creationTime) || 0, lastSignIn: Date.parse(u.metadata.lastSignInTime) || 0, providers: (u.providerData || []).map(p => p.providerId).join(', ') }; });
    }
    return out;
  }
  const userRow = (doc, a) => { const u = doc.data(), x = (a || {})[doc.id] || {};
    return { id: doc.id, name: u.name || '', email: x.email || '', gender: u.gender || '', mode: u.mode === 'social' ? 'social' : 'dating', age: u.age || '', country: u.country || '', state: u.state || '', city: u.city || '',
      createdAt: ms(u.createdAt), lastSeen: ms(u.lastSeen), lastSignIn: x.lastSignIn || 0, tokens: u.tokens || 0, balance: u.creatorBalance || 0, followers: u.followers || 0,
      verified: !!u.verified, disabled: !!x.disabled, referredBy: u.referredBy || '' }; };

  app.get('/admin/overview', adminAuth, wrap(async (req, res) => {
    const db = fsdb(), U = db.collection('users'), now = Date.now();
    const [total, male, female, new24, new7, new30, act24, act7, verified, pendW, pendKyc, pendVer, frozen, appeals, mmProf, mmPaid, mmLeads] = await Promise.all([
      cnt(U), cnt(U.where('gender', '==', 'male')), cnt(U.where('gender', '==', 'female')),
      cnt(U.where('createdAt', '>=', ts(now - DAY))), cnt(U.where('createdAt', '>=', ts(now - 7 * DAY))), cnt(U.where('createdAt', '>=', ts(now - 30 * DAY))),
      cnt(U.where('lastSeen', '>=', ts(now - DAY))), cnt(U.where('lastSeen', '>=', ts(now - 7 * DAY))), cnt(U.where('verified', '==', true)),
      cnt(db.collection('withdrawals').where('status', '==', 'pending')), cnt(db.collection('kyc').where('status', '==', 'pending')), cnt(db.collection('verifications').where('status', '==', 'pending')),
      cnt(db.collection('abuse').where('frozen', '==', true)), cnt(db.collection('modAppeals').where('status', '==', 'open')),
      cnt(db.collection('mmProfiles')), cnt(db.collection('mmProfiles').where('subscribed', '==', true)), cnt(db.collection('mmLeads').where('status', '==', 'open')),
    ]);
    const days = lastDays(30);
    const su = await U.where('createdAt', '>=', ts(now - 30 * DAY)).select('createdAt').limit(5000).get().catch(() => ({ docs: [] }));
    let tx;
    try { tx = await db.collection('transactions').where('type', '==', 'purchase').orderBy('createdAt', 'desc').limit(3000).get(); }
    catch { tx = await db.collection('transactions').where('type', '==', 'purchase').limit(3000).get().catch(() => ({ docs: [] })); }
    const buys = tx.docs.map(x => ({ t: ms(x.data().createdAt), coins: Number(x.data().tokens) || 0, usd: Number(x.data().usd) || 0 })).filter(r => r.t >= now - 30 * DAY);
    const [pw, paid, rep] = await Promise.all([
      db.collection('withdrawals').where('status', '==', 'pending').limit(500).get().catch(() => ({ docs: [] })),
      db.collection('withdrawals').where('status', '==', 'paid').limit(500).get().catch(() => ({ docs: [] })),
      db.collection('reports').orderBy('createdAt', 'desc').limit(300).get().catch(() => ({ docs: [] })),
    ]);
    const sum = (docs, k) => Math.round(docs.reduce((s, x) => s + (Number(x.data()[k]) || 0), 0) * 100) / 100;
    res.json({
      counts: { users: total, male, female, new24, new7, new30, active24: act24, active7: act7, verified, pendingWithdrawals: pendW, pendingKyc: pendKyc, pendingSelfies: pendVer, frozen, appeals,
        openReports: rep.docs.filter(x => !x.data().reviewed).length, marketReview: await cnt(db.collection('marketItems').where('status', '==', 'review')), mmProfiles: mmProf, mmPaid, mmLeads, ads: await cnt(db.collection('ads').where('status', '==', 'active')) },
      money: { pendingTokens: sum(pw.docs, 'tokens'), pendingUsd: sum(pw.docs, 'usd'),
        paidUsd30: Math.round(paid.docs.filter(x => ms(x.data().resolvedAt) >= now - 30 * DAY).reduce((s, x) => s + (Number(x.data().usd) || 0), 0) * 100) / 100,
        purchases30: buys.length, coinsSold30: buys.reduce((s, r) => s + r.coins, 0), usd30: Math.round(buys.reduce((s, r) => s + r.usd, 0) * 100) / 100 },
      signups: series(days, su.docs.map(x => ({ t: ms(x.data().createdAt) })), () => 1),
      purchases: series(days, buys, r => r.coins),
    });
  }));

  app.get('/admin/users', adminAuth, wrap(async (req, res) => {
    const U = fsdb().collection('users'), field = req.query.sort === 'active' ? 'lastSeen' : 'createdAt';
    const q = String(req.query.q || '').trim().slice(0, 80), limit = Math.min(50, Math.max(1, Number(req.query.limit) || 25));
    let docs = [];
    if (q) {
      if (q.includes('@')) { const r = await admin.auth().getUserByEmail(q).catch(() => null); if (r) { const s = await U.doc(r.uid).get(); if (s.exists) docs = [s]; } }
      else if (SAFE_ID.test(q) && q.length >= 20) { const s = await U.doc(q).get(); if (s.exists) docs = [s]; }
      if (!docs.length) {
        const vs = [...new Set([q, q.charAt(0).toUpperCase() + q.slice(1).toLowerCase(), q.toLowerCase()])];
        const snaps = await Promise.all(vs.map(v => U.orderBy('name').startAt(v).endAt(v + '\uf8ff').limit(limit).get()));
        const m = new Map(); snaps.forEach(s => s.docs.forEach(x => m.set(x.id, x))); docs = [...m.values()].slice(0, limit);
      }
    } else {
      let qq = U.orderBy(field, 'desc').limit(limit); const cur = Number(req.query.cursor); if (cur > 0) qq = qq.startAfter(ts(cur));
      docs = (await qq.get()).docs;
    }
    const a = await authInfo(docs.map(x => x.id));
    const rows = docs.map(x => userRow(x, a));
    res.json({ users: rows, next: !q && docs.length === limit ? ms(docs[docs.length - 1].data()[field]) : 0, total: !q && !req.query.cursor ? await cnt(U) : undefined });
  }));

  app.get('/admin/user/:uid', adminAuth, wrap(async (req, res) => {
    if (!SAFE_ID.test(req.params.uid)) throw httpErr(400, 'Invalid id');
    const db = fsdb(), uid = req.params.uid, us = await db.collection('users').doc(uid).get();
    if (!us.exists) throw httpErr(404, 'Member not found');
    const take = async (col, field, n) => (await db.collection(col).where(field, '==', uid).limit(100).get().catch(() => ({ docs: [] }))).docs
      .map(x => ({ id: x.id, ...x.data(), createdAt: ms(x.data().createdAt), resolvedAt: ms(x.data().resolvedAt) })).sort((p, q) => q.createdAt - p.createdAt).slice(0, n);
    const [a, tx, wd, repBy, repTo, calls, ab, kyc, mm] = await Promise.all([authInfo([uid]), take('transactions', 'uid', 40), take('withdrawals', 'uid', 15), take('reports', 'from', 15), take('reports', 'to', 15),
      take('calls', 'from', 15), db.collection('abuse').doc(uid).get(), db.collection('kyc').doc(uid).get(), db.collection('mmProfiles').doc(uid).get()]);
    const u = us.data();
    res.json({ user: { ...userRow(us, a), bio: u.bio || '', occupation: u.occupation || '', goal: u.goal || '', neighborhood: u.neighborhood || '', following: u.following || 0, photos: (u.media || []).length, agencyId: u.agencyId || '' },
      auth: a[uid] || null, transactions: tx, withdrawals: wd, reportsAgainst: repTo, reportsBy: repBy, calls,
      flags: ab.exists ? { frozen: !!ab.data().frozen, reasons: Object.values(ab.data().reasons || {}) } : null, kyc: kyc.exists ? { status: kyc.data().status || '' } : null,
      matchmaking: mm.exists ? { managed: !!mm.data().managed, subscribed: !!mm.data().subscribed, intent: mm.data().intent || '' } : null });
  }));

  app.post('/admin/user/:uid/status', adminAuth, wrap(async (req, res) => {
    if (!SAFE_ID.test(req.params.uid)) throw httpErr(400, 'Invalid id');
    await admin.auth().updateUser(req.params.uid, { disabled: !!(req.body && req.body.disabled) });
    res.json({ ok: true });
  }));

  app.post('/admin/user/:uid/verified', adminAuth, wrap(async (req, res) => {      // give or take away the verified badge by hand
    if (!SAFE_ID.test(req.params.uid)) throw httpErr(400, 'Invalid id');
    const ref = fsdb().collection('users').doc(req.params.uid);
    if (!(await ref.get()).exists) throw httpErr(404, 'Member not found');
    const on = !!(req.body && req.body.verified);
    await ref.update(on ? { verified: true, verifiedAt: admin.firestore.FieldValue.serverTimestamp(), verifiedBy: 'admin' } : { verified: false });
    if (on) await fsdb().collection('verifications').doc(req.params.uid).set({ status: 'approved', reviewedAt: admin.firestore.FieldValue.serverTimestamp(), byAdmin: true }, { merge: true }).catch(() => {});
    res.json({ ok: true });
  }));

  app.get('/admin/users/export', adminAuth, wrap(async (req, res) => {
    const snap = await fsdb().collection('users').orderBy('createdAt', 'desc').limit(3000).get(), ids = snap.docs.map(x => x.id), a = await authInfo(ids);
    const cell = v => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const iso = t => t ? new Date(t).toISOString() : '';
    const head = ['uid', 'name', 'email', 'gender', 'age', 'country', 'state', 'city', 'joined', 'last_seen', 'last_sign_in', 'coins', 'creator_balance', 'verified', 'disabled'];
    const lines = [head.join(',')].concat(snap.docs.map(x => { const r = userRow(x, a); return [r.id, r.name, r.email, r.gender, r.age, r.country, r.state, r.city, iso(r.createdAt), iso(r.lastSeen), iso(r.lastSignIn), r.tokens, r.balance, r.verified, r.disabled].map(cell).join(','); }));
    res.set('Content-Type', 'text/csv; charset=utf-8').send(lines.join('\n'));
  }));

  app.get('/admin/activity', adminAuth, wrap(async (req, res) => {
    const snap = await fsdb().collection('transactions').orderBy('createdAt', 'desc').limit(80).get();
    res.json({ items: snap.docs.map(x => { const t = x.data(); return { id: x.id, uid: t.uid || '', type: t.type || '', tokens: t.tokens || 0, usd: t.usd || 0, provider: t.provider || '', createdAt: ms(t.createdAt) }; }) });
  }));

  app.post('/admin/names', adminAuth, wrap(async (req, res) => {
    const ids = [...new Set((Array.isArray(req.body && req.body.ids) ? req.body.ids : []).map(String).filter(x => SAFE_ID.test(x)))].slice(0, 100);
    if (!ids.length) return res.json({ names: {} });
    const docs = await fsdb().getAll(...ids.map(i => fsdb().collection('users').doc(i)));
    res.json({ names: Object.fromEntries(docs.map(x => [x.id, x.exists ? x.data().name || '' : '(deleted)'])) });
  }));
  // TEMPORARY one-time clean-up: rounds every saved lat/lng to 2 decimals (~1 km). Safe to run twice. Delete this route after use.
  app.post('/admin/round-locations', adminAuth, wrap(async (req, res) => {
    const db = fsdb(), r2 = x => Math.round(x * 100) / 100;
    let last = null, seen = 0, fixed = 0;
    for (;;) {
      let q = db.collection('users').orderBy(admin.firestore.FieldPath.documentId()).limit(400);
      if (last) q = q.startAfter(last);
      const snap = await q.get();
      if (snap.empty) break;
      const batch = db.batch();
      snap.docs.forEach(d => {
        const u = d.data(); seen++;
        if (typeof u.lat !== 'number' || typeof u.lng !== 'number') return;
        const lat = r2(u.lat), lng = r2(u.lng);
        if (lat !== u.lat || lng !== u.lng) { batch.update(d.ref, { lat, lng }); fixed++; }
      });
      await batch.commit();
      last = snap.docs[snap.docs.length - 1];
    }
    res.json({ ok: true, checked: seen, rounded: fixed });
  }));

  /* ---------- Festive greeting card (Christmas / New Year pop-up) ----------
     Stored in siteConfig/festive. The app asks GET /festive/current when it opens (no sign-in needed, so first-time visitors see it too).
     The control panel switches it on and off with POST /admin/festive. Nothing here touches member data. */
  const FEST_THEMES = ['christmas', 'newyear', 'both', 'easter', 'eid'];      // what can be live ('both' = Christmas and New Year together)
  const FEST_OCC = ['christmas', 'newyear', 'easter', 'eid'];                  // the occasion each picture / video belongs to
  const festOccs = th => th === 'both' ? ['christmas', 'newyear'] : [th];
  const FEST_DEFAULT = { enabled: false, theme: 'both', title: 'Merry Christmas & Happy New Year',
    message: 'Wishing you and your loved ones joy, peace and love this festive season.\n\nThank you for being part of the Heart Link family. May the new year bring you connection, laughter and every good thing.',
    signoff: 'With love, the Heart Link Team', button: 'Thank you', startsAt: 0, endsAt: 0, version: 0, media: {} };
  const festRef = () => fsdb().collection('siteConfig').doc('festive');
  // The five season-greeting pictures that ship with the site (public/festive/). Used until the admin saves their own list.
  const FEST_DEFAULT_CARDS = [1, 2, 3, 4, 5].map(n => ({ url: '/festive/xmas-' + n + '.jpg', type: 'image', occasion: 'christmas' }));
  const festClip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
  let festCache = { at: 0, val: null };
  async function festLoad(fresh) {
    if (!fresh && festCache.val && Date.now() - festCache.at < 30000) return festCache.val;
    const s = await festRef().get().catch(() => null), x = s && s.exists ? s.data() : {};
    const val = { ...FEST_DEFAULT, ...x, enabled: !!x.enabled, theme: FEST_THEMES.includes(x.theme) ? x.theme : FEST_DEFAULT.theme,
      cards: Array.isArray(x.cards) ? festCards(x.cards) : FEST_DEFAULT_CARDS };
    festCache = { at: Date.now(), val }; return val;
  }
  // Uploads for each of the three cards (christmas, newyear, both): hero = picture or video at the top, card = a finished custom card that replaces the designed one, logo = round badge.
  // The control panel uploads straight to Cloudinary and sends only the links; only Cloudinary links are accepted.
  const FEST_SLOTS = ['hero', 'card', 'logo'];
  const festUrl = u => { try { const x = new URL(String(u || '')); return x.protocol === 'https:' && x.hostname === 'res.cloudinary.com' ? x.href.slice(0, 600) : ''; } catch { return ''; } };
  // Greeting cards: a list of pictures / videos. Either a Cloudinary link from the control panel or one of the pictures shipped in /festive/.
  const festCardUrl = u => { u = String(u || ''); if (/^\/festive\/[A-Za-z0-9_-]+\.(jpe?g|png|webp)$/.test(u)) return u; const c = festUrl(u), cn = process.env.CLOUDINARY_CLOUD_NAME; return c && (!cn || new URL(c).pathname.startsWith('/' + cn + '/')) ? c : ''; };
  function festCards(raw) { const out = []; for (const r of (Array.isArray(raw) ? raw : [])) { const url = festCardUrl(r && r.url); if (url && out.length < 12) out.push({ url, type: /\/video\/upload\//.test(url) ? 'video' : 'image', occasion: FEST_OCC.includes(r.occasion) ? r.occasion : 'christmas' }); } return out; }
  const festMedia = raw => { const out = {}; for (const th of FEST_THEMES) { const r = (raw && raw[th]) || {}, o = {}; for (const sl of FEST_SLOTS) { const u = festUrl(r[sl]); if (u && !(sl === 'logo' && /\/video\/upload\//.test(u))) o[sl] = u; } out[th] = o; } return out; };
  // delivery copy: smaller and faster on slow mobile data (videos 720 px wide mp4, pictures 900 px)
  const festOpt = (u, sl) => { if (!u) return null; const vid = /\/video\/upload\//.test(u), t = vid ? 'q_auto:eco,w_720,f_mp4' : sl === 'logo' ? 'f_auto,q_auto,w_200' : 'f_auto,q_auto,w_900'; return { url: u.replace(/\/(image|video)\/upload\//, '/$1/upload/' + t + '/'), type: vid ? 'video' : 'image' }; };
  const festOptCard = c => c.url.charAt(0) === '/' ? { url: c.url, type: 'image' } : { ...festOpt(c.url, 'card'), orig: c.url };      // only the cards of the live occasion are sent
  const festLive = f => { const now = Date.now(); return !!(f.enabled && f.title && (!f.startsAt || f.startsAt <= now) && (!f.endsAt || f.endsAt > now)); };

  app.get('/festive/current', wrap(async (req, res) => {
    const f = await festLoad(false);
    res.set('Cache-Control', 'no-store');
    const m = (f.media && f.media[f.theme]) || {};
    res.json(festLive(f) ? { active: true, theme: f.theme, title: f.title, message: f.message, signoff: f.signoff, button: f.button, version: f.version, cards: (f.cards || []).filter(c => festOccs(f.theme).includes(c.occasion)).map(festOptCard), hero: festOpt(m.hero, 'hero'), card: festOpt(m.card, 'card'), logo: festOpt(m.logo, 'logo') } : { active: false });
  }));
  // Signed upload: the panel asks for a one-time signature, then sends the file straight to Cloudinary (same method the app itself uses).
  app.get('/admin/festive/signature', adminAuth, wrap(async (req, res) => {
    const cl = require('cloudinary').v2, timestamp = Math.round(Date.now() / 1000), folder = 'festive';
    if (!process.env.CLOUDINARY_API_SECRET || !process.env.CLOUDINARY_CLOUD_NAME) throw httpErr(500, 'Cloudinary is not set up on the server');
    res.json({ timestamp, folder, signature: cl.utils.api_sign_request({ timestamp, folder }, process.env.CLOUDINARY_API_SECRET), apiKey: process.env.CLOUDINARY_API_KEY, cloudName: process.env.CLOUDINARY_CLOUD_NAME });
  }));
  app.get('/admin/festive', adminAuth, wrap(async (req, res) => {
    const f = await festLoad(true);
    res.json({ ...f, live: festLive(f) });
  }));
  app.post('/admin/festive', adminAuth, wrap(async (req, res) => {      // send only { enabled:false } to switch it off; send everything to publish
    const b = req.body || {}, prev = await festLoad(true), next = { ...prev };
    const has = k => Object.prototype.hasOwnProperty.call(b, k);
    if (has('theme')) next.theme = FEST_THEMES.includes(b.theme) ? b.theme : prev.theme;
    if (has('title')) next.title = festClip(b.title, 80);
    if (has('message')) next.message = festClip(b.message, 500);
    if (has('signoff')) next.signoff = festClip(b.signoff, 60);
    if (has('button')) next.button = festClip(b.button, 24) || FEST_DEFAULT.button;
    if (has('startsAt')) next.startsAt = Number(b.startsAt) > 0 ? Number(b.startsAt) : 0;
    if (has('endsAt')) next.endsAt = Number(b.endsAt) > 0 ? Number(b.endsAt) : 0;
    if (has('media')) next.media = festMedia(b.media);
    if (has('cards')) next.cards = festCards(b.cards);
    if (has('enabled')) next.enabled = !!b.enabled;
    if (next.enabled && !next.title) throw httpErr(400, 'Add a title before switching the greeting on');
    if (next.enabled && !next.message) throw httpErr(400, 'Add a message before switching the greeting on');
    if (next.endsAt && next.endsAt <= (next.startsAt || Date.now())) throw httpErr(400, 'The end date must be in the future and after the start date');
    if (next.enabled && (b.again || !prev.enabled || !prev.version)) next.version = Date.now();      // a new version is shown again to people who closed the last one
    await festRef().set({ enabled: next.enabled, theme: next.theme, title: next.title, message: next.message, signoff: next.signoff, button: next.button,
      startsAt: next.startsAt, endsAt: next.endsAt, version: next.version || 0, media: next.media || {}, cards: next.cards || [], updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    festCache = { at: Date.now(), val: next };
    res.json({ ok: true, live: festLive(next) });
  }));
  return {};
};