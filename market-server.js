'use strict';
/* =====================================================================================================
   MARKETPLACE (separate module; server.js loads it with one require).  FILE NAME: market-server.js
   A mini market where members publish their products. Heart Link does NOT take or hold any money for the goods:
   buyer and seller talk in the app and agree between themselves. Revenue comes later from sellers and is paid in COINS,
   which people buy through Google Play Billing (the wallet you already have):
     - Boost       a listing is featured at the top of the market for 3 / 7 / 14 days
     - Seller Pro  30 days: more active listings and a Pro badge
   Prices are the numbers in BOOSTS and PRO below. Change them here and redeploy.

   Routes (members, all need sign-in):
     POST /market/config     categories, prices, limits, my balance and Pro status
     POST /market/signature  signed Cloudinary upload for a listing photo
     POST /market/feed       featured + newest listings (filter by category, search, page by cursor)
     POST /market/get        one listing with its seller
     POST /market/mine       my listings
     POST /market/create     publish a listing
     POST /market/update     edit my listing
     POST /market/status     mark sold, or put back / renew
     POST /market/delete     delete my listing (photos are removed too)
     POST /market/report     report a listing (3 different members hide it until you review it)
     POST /market/boost      pay coins to feature a listing
     POST /market/pro        pay coins for 30 days of Seller Pro
     POST /market/like       like / unlike a listing ({ id, on })
     POST /market/whatsapp   Seller Pro: save (or clear) my WhatsApp number ({ number })
     POST /market/wa-click   count a tap on "Chat on WhatsApp"
     POST /market/share      count a share (called by the app after the share sheet is used)
   Public (no sign-in, for WhatsApp / Facebook / X / Telegram link previews):
     GET  /m/:id             share page: carries the Open Graph tags (framed thumbnail of the listing's cover picture, price, title),
                             then sends a person on to the app at /?mk=<id>. Set PUBLIC_URL (e.g. https://yourapp.com) if the site
                             is reached through a different address than the one the server sees.
   Routes (admin, ADMIN_SECRET):
     GET  /admin/market               listings by status (review | active | sold | removed)
     POST /admin/market/:id/status    active | removed | review
   ===================================================================================================== */
module.exports = function (d) {
  const { app, admin, adminAuth, fsdb, FV, fbAuth, wrap, httpErr, rateLimit, SAFE_ID, cloudinary, cloudUrl, getUserDoc, photoOf, ensureLedger, platformSpend } = d;

  /* ---------- settings (change here) ---------- */
  const CATS = { vehicles: 'Vehicles', heavy: 'Heavy duty vehicles', fashion: 'Fashion', phones: 'Phones & gadgets', home: 'Home & living', beauty: 'Beauty & care', food: 'Food & drinks', gifts: 'Gifts & flowers', art: 'Art & crafts', other: 'Other' };
  const BOOSTS = { b3: { days: 3, coins: 30 }, b7: { days: 7, coins: 60 }, b14: { days: 14, coins: 100 } };
  const PRO = { days: 30, coins: 200 };      // price of 30 days of Seller Pro, in coins (change here)
  const PRO_SLOTS = 6;                       // how many Pro listings are mixed into every member's Moments strip
  const FREE_ACTIVE = 5, PRO_ACTIVE = 50, MAX_PHOTOS = 5, MAX_VIDEOS = 1, LISTING_DAYS = 60;   // MAX_PHOTOS counts every picture and video together
  const ALLOW_CONTACTS = /^(1|true|yes)$/i.test(String(process.env.MARKET_ALLOW_CONTACTS || ''));   // true = phone numbers and links are allowed in listings
  const DAY = 86400000, REPORT_HIDE_AT = 3;
  const REASONS = ['scam', 'prohibited', 'fake', 'offensive', 'spam', 'other'];

  /* ---------- text rules ---------- */
  const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u200B-\u200F\u202A-\u202E\uFEFF]/g, '').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
  const PHONE_RE = /\d{10,}|(\+?\d{1,3}[\s.-])?\(?\d{3,4}\)?[\s.-]\d{3}[\s.-]\d{3,4}/;
  const LINK_RE = /(https?:\/\/|www\.|\b[a-z0-9-]{2,}\.(com|ng|net|org|co|io|me|app|shop|store|link|gl|ly)\b|@[a-z0-9_.]{3,})/i;
  const CHAT_RE = /\b(whats\s?app|telegram|signal|call\s?me|text\s?me|dm\s?me)\b/i;
  const BANNED_RE = /\b(guns?|pistols?|rifles?|firearms?|ammo|ammunition|explosives?|cocaine|heroin|meth|marijuana|cannabis|weed|tramadol|codeine|kush|escorts?|prostitut\w*|sex\s?toys?|porn\w*|nudes?|stolen|counterfeit|fake\s?(id|passport|certificate|naira)|passport|visa\s?sponsor\w*|organs?|kidney|loan\s?offer|forex|investment\s?plan|ponzi)\b/i;
  function checkText(...parts) {
    const t = parts.join(' \n ');
    if (BANNED_RE.test(t)) throw httpErr(400, 'This looks like something that is not allowed on Heart Link (weapons, drugs, adult items, stolen or fake goods, or money schemes). Please change the words.');
    if (!ALLOW_CONTACTS && (PHONE_RE.test(t) || LINK_RE.test(t) || CHAT_RE.test(t))) throw httpErr(400, 'Please do not put phone numbers, links or social handles in a listing. Buyers will message you in the app.');
  }
  function readFields(b, uid) {
    const title = clean(b.title, 80), description = clean(b.description, 1000);
    if (title.length < 3) throw httpErr(400, 'Give the item a title of at least 3 letters');
    if (!CATS[b.category]) throw httpErr(400, 'Pick a category');
    const categoryOther = b.category === 'other' ? clean(b.categoryOther, 40) : '';      // "Other": the seller types what kind of item it is
    if (b.category === 'other' && categoryOther.length < 2) throw httpErr(400, 'Type what kind of item this is (for example: Books, Tools, Pets)');
    checkText(title, description, categoryOther);
    let price = null;
    if (b.price !== '' && b.price != null) { price = Math.round(Number(b.price) * 100) / 100; if (!(price >= 0) || price > 1e9) throw httpErr(400, 'That price is not valid'); }
    const currency = b.currency === 'USD' ? 'USD' : 'NGN', condition = b.condition === 'new' || b.condition === 'used' ? b.condition : '';
    let nv = 0;
    const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, MAX_PHOTOS).map(p => { const url = cloudUrl(p && p.url); return { url, id: String((p && p.id) || ''), ...(url && /\/video\/upload\//.test(url) ? { type: 'video' } : {}) }; })
      .filter(p => p.url && p.id.includes(`flc-market/${uid}/`) && p.id.length < 200 && (p.type === 'video' ? ++nv <= MAX_VIDEOS : /\/image\/upload\//.test(p.url)));
    if (!photos.some(p => p.type !== 'video')) throw httpErr(400, 'Add at least one photo');
    photos.sort((a, c) => (a.type === 'video') - (c.type === 'video'));      // pictures first, so the cover is always a picture
    return { title, description, category: b.category, categoryOther, condition, price, currency, photos };
  }
  const ms = t => (t && t.toMillis ? t.toMillis() : Number(t) || 0);
  const freshAt = x => Math.max(Number(x.renewedAt) || 0, Number(x.createdAt) || 0);
  const expired = (x, now) => now - freshAt(x) > LISTING_DAYS * DAY;
  const isPro = u => (Number(u && u.marketProUntil) || 0) > Date.now();
  const destroy = ps => Promise.all((ps || []).map(p => p && p.id && cloudinary.uploader.destroy(p.id, { resource_type: p.type === 'video' ? 'video' : 'image' }).catch(e => console.warn('market photo destroy failed', e.message))));

  async function blockedSet(uid) {
    const f = fsdb(), [a, b] = await Promise.all([f.collection('blocks').where('by', '==', uid).get(), f.collection('blocks').where('blocked', '==', uid).get()]);
    return new Set([...a.docs.map(x => x.data().blocked), ...b.docs.map(x => x.data().by)]);
  }
  async function sellers(ids) {
    const f = fsdb(), uniq = [...new Set(ids)], out = {};
    if (!uniq.length) return out;
    const docs = await f.getAll(...uniq.map(i => f.collection('users').doc(i)));
    docs.forEach(s => { if (s.exists) { const u = s.data(); out[s.id] = { name: String(u.name || '').slice(0, 60), photo: photoOf(u), verified: !!u.verified, pro: isPro(u), wa: isPro(u) ? String(u.marketWa || '') : '', city: u.city || '', state: u.state || '' }; } });
    return out;
  }
  function card(id, x, S, now) {
    const s = S[x.uid] || {};
    return { id, title: x.title, price: x.price == null ? null : x.price, currency: x.currency || 'NGN', category: x.category, categoryOther: x.category === 'other' ? String(x.categoryOther || '') : '', condition: x.condition || '', photo: ((x.photos || []).find(p => p && p.type !== 'video') || {}).url || '', photos: (x.photos || []).length, list: (x.photos || []).slice(0, 5).map(p => p.url),
      city: x.city || s.city || '', state: x.state || s.state || '', sellerId: x.uid, sellerName: s.name || 'Member', sellerPhoto: s.photo || '', verified: !!s.verified, pro: !!s.pro,
      boosted: (Number(x.boostUntil) || 0) > now && x.status === 'active', status: x.status, createdAt: freshAt(x), likes: Math.max(0, Number(x.likes) || 0), views: Math.max(0, Number(x.views) || 0) };
  }
  /* ---------- share links + link previews ---------- */
  const baseUrl = req => String(process.env.PUBLIC_URL || '').replace(/\/+$/, '') || `${String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim()}://${req.get('host')}`;
  const htmlEsc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // The framed thumbnail: the cover picture cropped to 1200x630 (the size WhatsApp, Facebook, X and Telegram show best) with a pink frame around it.
  // Cloudinary makes it on the fly from the stored picture, so nothing extra is uploaded or stored.
  const FRAME = 'c_fill,g_auto,w_1172,h_602/bo_14px_solid_rgb:f9a8d4/f_jpg,q_auto:eco';
  const framed = u => /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(u || '') ? u.replace('/image/upload/', '/image/upload/' + FRAME + '/') : (u || '');
  const priceText = (p, c) => p == null ? 'Ask seller' : p === 0 ? 'Free' : (c === 'USD' ? '$' : '\u20A6') + Number(p).toLocaleString('en-US', { maximumFractionDigits: 2 });
  // Seller Pro: the buyer taps one button and WhatsApp opens on the seller's number with the inquiry already written.
  // The listing link inside the text is what makes WhatsApp show the framed thumbnail, price and title.
  const waLink = (sel, x, link) => {
    if (!sel || !sel.pro || !/^\d{8,15}$/.test(sel.wa || '')) return '';
    const first = String(sel.name || '').trim().split(/\s+/)[0], price = x.price == null ? '' : ` (${priceText(x.price, x.currency)})`;
    const text = `Hello${first ? ' ' + first : ''}, I saw your listing "${x.title}"${price} on Heart Link Marketplace. Is it still available? I'd like to know more.\n${link}`;
    return `https://wa.me/${sel.wa}?text=${encodeURIComponent(text)}`;
  };
  const cleanWa = v => { let d = String(v == null ? '' : v).replace(/[^\d]/g, ''); if (/^0\d{10}$/.test(d)) d = '234' + d.slice(1); return d; };      // 0803 123 4567 -> 2348031234567 (Nigeria); other countries: type the full number with country code
  const ogCache = new Map();
  setInterval(() => { const t = Date.now(); for (const [k, v] of ogCache) if (t - v.t > 60000) ogCache.delete(k); }, 60000).unref();

  async function myItem(req, id) {
    if (!SAFE_ID.test(String(id || ''))) throw httpErr(400, 'Invalid listing');
    const ref = fsdb().collection('marketItems').doc(id), s = await ref.get();
    if (!s.exists || s.data().uid !== req.uid) throw httpErr(404, 'Listing not found');
    return { ref, x: s.data() };
  }
  async function activeCount(uid) {
    const q = await fsdb().collection('marketItems').where('uid', '==', uid).limit(200).get();
    return q.docs.filter(s => ['active', 'review'].includes(s.data().status)).length;
  }

  /* ---------- members ---------- */
  app.post('/market/config', fbAuth, wrap(async (req, res) => {
    const u = await getUserDoc(req.uid);
    res.json({ categories: CATS, boosts: BOOSTS, pro: PRO, limits: { free: FREE_ACTIVE, pro: PRO_ACTIVE, photos: MAX_PHOTOS, videos: MAX_VIDEOS, days: LISTING_DAYS }, coins: u.tokens || 0, proUntil: isPro(u) ? u.marketProUntil : 0, contactsAllowed: ALLOW_CONTACTS, wa: String(u.marketWa || '') });
  }));

  app.post('/market/signature', fbAuth, wrap(async (req, res) => {
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY) throw httpErr(503, 'Photos are not set up yet');
    rateLimit(req.uid, 'mk-sig', 120, 3600e3);
    const publicId = `flc-market/${req.uid}/${Date.now().toString(36)}${require('crypto').randomBytes(6).toString('hex')}`;      // fixed name, so the saved id always starts with flc-market/<uid>/ (works in both Cloudinary folder modes)
    const params = { timestamp: Math.round(Date.now() / 1000), public_id: publicId };
    const signature = cloudinary.utils.api_sign_request(params, process.env.CLOUDINARY_API_SECRET);
    res.json({ v: 5, fields: { ...params, signature, api_key: process.env.CLOUDINARY_API_KEY }, timestamp: params.timestamp, publicId, signature, apiKey: process.env.CLOUDINARY_API_KEY, cloudName: process.env.CLOUDINARY_CLOUD_NAME });      // 'fields' is exactly what the app must send to Cloudinary, nothing more, nothing less
  }));

  app.post('/market/feed', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'mk-feed', 90, 60000);
    const b = req.body || {}, f = fsdb(), now = Date.now(), cat = CATS[b.category] ? b.category : '', q = clean(b.q, 60).toLowerCase(), words = q.split(/\s+/).filter(Boolean).slice(0, 6), cursor = Number(b.cursor) || 0, blocked = await blockedSet(req.uid);
    const ok = x => x.status === 'active' && !expired(x, now) && !blocked.has(x.uid) && (!cat || x.category === cat) && (!words.length || (h => words.every(w => h.includes(w)))((x.title + ' ' + (x.description || '') + ' ' + (CATS[x.category] || '') + ' ' + (x.categoryOther || '') + ' ' + (x.city || '') + ' ' + (x.state || '') + ' ' + (x.condition || '')).toLowerCase()));   // every word must appear in the title, description, category, place or condition
    let featured = [];
    if (!cursor) {
      const bs = await f.collection('marketItems').where('boostUntil', '>', now).limit(80).get().catch(() => ({ docs: [] }));
      featured = bs.docs.filter(s => ok(s.data())).map(s => ({ id: s.id, x: s.data() })).sort(() => Math.random() - 0.5).slice(0, 6);
    }
    let pro = [];
    if (!cursor && !q && !cat) {      // Seller Pro listings reach every member's Moments strip (a fresh random mix each time, newest two per seller)
      try {
        const ps = await f.collection('users').where('marketProUntil', '>', now).limit(60).get(), uids = ps.docs.map(s => s.id), got = [];
        for (let i = 0; i < uids.length; i += 10) { const r = await f.collection('marketItems').where('uid', 'in', uids.slice(i, i + 10)).where('status', '==', 'active').limit(60).get().catch(() => ({ docs: [] })); r.docs.forEach(s => got.push({ id: s.id, x: s.data() })); }
        const per = {}; got.filter(r => ok(r.x)).sort((a, c) => freshAt(c.x) - freshAt(a.x)).forEach(r => { per[r.x.uid] = (per[r.x.uid] || 0) + 1; if (per[r.x.uid] <= 2) pro.push(r); });
        const fset = new Set(featured.map(r => r.id)); pro = pro.filter(r => !fset.has(r.id)).sort(() => Math.random() - 0.5).slice(0, PRO_SLOTS);
      } catch (e) { console.warn('market pro feed', e.message); pro = []; }
    }
    const items = []; let last = cursor, more = false;
    for (let page = 0; page < 4 && items.length < 20; page++) {
      let qq = f.collection('marketItems').orderBy('createdAt', 'desc').limit(60); if (last) qq = qq.startAfter(last);
      const snap = await qq.get(); if (!snap.size) { more = false; break; }
      let stopped = false;
      for (const s of snap.docs) { last = s.data().createdAt; const x = s.data(); if (ok(x)) items.push({ id: s.id, x }); if (items.length >= 20) { stopped = s !== snap.docs[snap.docs.length - 1]; break; } }
      more = stopped || snap.size === 60;
    }
    if (words.length) items.sort((a, c) => words.filter(w => c.x.title.toLowerCase().includes(w)).length - words.filter(w => a.x.title.toLowerCase().includes(w)).length);   // title matches first, newest first inside each group
    const S = await sellers([...featured, ...pro, ...items].map(r => r.x.uid));
    const fids = new Set(featured.map(r => r.id));
    res.json({ featured: featured.map(r => card(r.id, r.x, S, now)), pro: pro.map(r => card(r.id, r.x, S, now)), items: items.filter(r => !fids.has(r.id)).map(r => card(r.id, r.x, S, now)), next: more && items.length ? last : 0 });
  }));

  app.post('/market/get', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'mk-get', 120, 60000);
    const id = String((req.body || {}).id || ''); if (!SAFE_ID.test(id)) throw httpErr(400, 'Invalid listing');
    const ref = fsdb().collection('marketItems').doc(id), s = await ref.get(), now = Date.now();
    if (!s.exists) throw httpErr(404, 'This listing is no longer available');
    const x = s.data(), own = x.uid === req.uid;
    if (!own && (!['active', 'sold'].includes(x.status) || expired(x, now) || (await blockedSet(req.uid)).has(x.uid))) throw httpErr(404, 'This listing is no longer available');
    const S = await sellers([x.uid]);
    let views = Math.max(0, Number(x.views) || 0), liked = false;
    if (!own) {      // every member counts once per listing (opening it again does not add a view)
      try { await ref.collection('viewers').doc(req.uid).create({ at: now }); await ref.update({ views: FV().increment(1) }); views++; } catch {}
      liked = await ref.collection('likes').doc(req.uid).get().then(r => r.exists).catch(() => false);
    }
    res.json({ item: { ...card(id, x, S, now), description: x.description || '', photoList: (x.photos || []).map(p => p.url), ...(own ? { photos: x.photos || [] } : {}), views, likes: Math.max(0, Number(x.likes) || 0), liked, shares: own ? Number(x.shares) || 0 : undefined, shareUrl: `${baseUrl(req)}/m/${id}`, wa: !own && x.status === 'active' ? waLink(S[x.uid], x, `${baseUrl(req)}/m/${id}`) : '', waClicks: own ? Number(x.waClicks) || 0 : undefined, own, boostUntil: x.boostUntil || 0, expired: expired(x, now), reports: own ? x.reports || 0 : undefined } });
  }));

  app.post('/market/mine', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'mk-mine', 60, 60000);
    const q = await fsdb().collection('marketItems').where('uid', '==', req.uid).limit(200).get(), now = Date.now(), S = await sellers([req.uid]);
    res.json({ items: q.docs.map(s => ({ ...card(s.id, s.data(), S, now), views: s.data().views || 0, boostUntil: s.data().boostUntil || 0, expired: expired(s.data(), now) })).sort((a, b) => b.createdAt - a.createdAt) });
  }));

  app.post('/market/create', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'mk-create', 10, 3600e3);
    const me = await getUserDoc(req.uid), body = readFields(req.body || {}, req.uid), limit = isPro(me) ? PRO_ACTIVE : FREE_ACTIVE;
    if ((await activeCount(req.uid)) >= limit) throw httpErr(403, isPro(me) ? `You have ${limit} active listings. Mark some as sold first.` : `Free sellers can have ${limit} active listings. Mark one as sold, or get Seller Pro for up to ${PRO_ACTIVE}.`);
    const now = Date.now(), ref = await fsdb().collection('marketItems').add({ uid: req.uid, ...body, city: String(me.city || '').slice(0, 60), state: String(me.state || '').slice(0, 60), country: String(me.country || '').slice(0, 60),
      status: 'active', views: 0, reports: 0, boostUntil: 0, createdAt: now, renewedAt: now, updatedAt: now });
    res.json({ ok: true, id: ref.id });
  }));

  app.post('/market/update', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'mk-edit', 40, 3600e3);
    const { ref, x } = await myItem(req, (req.body || {}).id);
    if (!['active', 'sold'].includes(x.status)) throw httpErr(403, 'This listing is hidden. Contact support if you think that is a mistake.');
    const body = readFields(req.body || {}, req.uid), keep = new Set(body.photos.map(p => p.id));
    await ref.update({ ...body, updatedAt: Date.now() });
    destroy((x.photos || []).filter(p => !keep.has(p.id))).catch(() => {});
    res.json({ ok: true });
  }));

  app.post('/market/status', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'mk-status', 60, 3600e3);
    const { ref, x } = await myItem(req, (req.body || {}).id), to = (req.body || {}).status;
    if (!['sold', 'active'].includes(to)) throw httpErr(400, 'Invalid status');
    if (!['active', 'sold'].includes(x.status)) throw httpErr(403, 'This listing is hidden. Contact support if you think that is a mistake.');
    if (to === 'active' && x.status === 'sold' && (await activeCount(req.uid)) >= (isPro(await getUserDoc(req.uid)) ? PRO_ACTIVE : FREE_ACTIVE)) throw httpErr(403, 'You have reached your limit of active listings.');
    const now = Date.now();
    await ref.update(to === 'sold' ? { status: 'sold', updatedAt: now, boostUntil: 0 } : { status: 'active', renewedAt: now, updatedAt: now });
    res.json({ ok: true });
  }));

  app.post('/market/delete', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'mk-del', 60, 3600e3);
    const { ref, x } = await myItem(req, (req.body || {}).id);
    await ref.delete(); destroy(x.photos).catch(() => {});
    try { const p = fsdb().recursiveDelete && fsdb().recursiveDelete(ref); p && p.catch(() => {}); } catch {}      // likes and viewers sub-collections
    res.json({ ok: true });
  }));

  app.post('/market/report', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'mk-report', 10, 3600e3);
    const b = req.body || {}, id = String(b.id || ''); if (!SAFE_ID.test(id)) throw httpErr(400, 'Invalid listing');
    const reason = REASONS.includes(b.reason) ? b.reason : 'other', details = clean(b.details, 500), f = fsdb(), iref = f.collection('marketItems').doc(id), rref = f.collection('reports').doc(`market_${id}_${req.uid}`);
    const out = await f.runTransaction(async t => {
      const [is, rs] = await Promise.all([t.get(iref), t.get(rref)]);
      if (!is.exists) throw httpErr(404, 'This listing is no longer available');
      const x = is.data(); if (x.uid === req.uid) throw httpErr(400, "You can't report your own listing");
      if (rs.exists) return 'already';
      const n = (x.reports || 0) + 1;
      t.set(rref, { from: req.uid, to: x.uid, reason: 'market_' + reason, details: `Listing "${x.title}" (${id}). ${details}`.slice(0, 600), market: id, createdAt: FV().serverTimestamp() });
      t.update(iref, { reports: n, ...(n >= REPORT_HIDE_AT && x.status === 'active' ? { status: 'review', boostUntil: 0 } : {}) });
      return 'ok';
    });
    res.json({ ok: true, already: out === 'already' });
  }));

  /* ---------- likes, shares, public share page ---------- */
  app.post('/market/like', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'mk-like', 60, 60000);
    const b = req.body || {}, id = String(b.id || ''); if (!SAFE_ID.test(id)) throw httpErr(400, 'Invalid listing');
    const f = fsdb(), iref = f.collection('marketItems').doc(id), lref = iref.collection('likes').doc(req.uid), want = !!b.on;
    const likes = await f.runTransaction(async t => {
      const [is, ls] = await Promise.all([t.get(iref), t.get(lref)]);
      if (!is.exists || !['active', 'sold'].includes(is.data().status)) throw httpErr(404, 'This listing is no longer available');
      const x = is.data(); if (x.uid === req.uid) throw httpErr(400, "You can't like your own listing");
      let n = Math.max(0, Number(x.likes) || 0);
      if (want && !ls.exists) { n++; t.set(lref, { at: Date.now() }); t.update(iref, { likes: n }); }
      else if (!want && ls.exists) { n = Math.max(0, n - 1); t.delete(lref); t.update(iref, { likes: n }); }
      return n;
    });
    res.json({ ok: true, likes, liked: want });
  }));

  app.post('/market/whatsapp', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'mk-wa', 20, 3600e3);
    const me = await getUserDoc(req.uid); if (!isPro(me)) throw httpErr(403, 'WhatsApp chat is a Seller Pro feature. Get Seller Pro first.');
    const raw = String((req.body || {}).number || '').trim(), n = cleanWa(raw);
    if (raw && !/^\d{8,15}$/.test(n)) throw httpErr(400, 'Enter a valid WhatsApp number with the country code, for example 2348031234567 (or 08031234567).');
    await fsdb().collection('users').doc(req.uid).update({ marketWa: n });
    res.json({ ok: true, wa: n });
  }));

  app.post('/market/wa-click', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'mk-waclick', 60, 3600e3);
    const id = String((req.body || {}).id || ''); if (!SAFE_ID.test(id)) throw httpErr(400, 'Invalid listing');
    await fsdb().collection('marketItems').doc(id).update({ waClicks: FV().increment(1) }).catch(() => {});
    res.json({ ok: true });
  }));

  app.post('/market/share', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'mk-share', 30, 3600e3);
    const id = String((req.body || {}).id || ''); if (!SAFE_ID.test(id)) throw httpErr(400, 'Invalid listing');
    await fsdb().collection('marketItems').doc(id).update({ shares: FV().increment(1) }).catch(() => {});
    res.json({ ok: true });
  }));

  // Public page that WhatsApp, Facebook, Telegram, X, iMessage and the Empyrean app read to build the preview card. People are sent on to the app.
  app.get('/m/:id', wrap(async (req, res) => {
    const id = String(req.params.id || ''); if (!SAFE_ID.test(id)) return res.redirect(302, '/');
    rateLimit(req.ip || 'x', 'mk-og', 300, 60000);
    const base = baseUrl(req), hit = ogCache.get(id + '|' + base);
    res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' });
    if (hit && Date.now() - hit.t < 60000) return res.send(hit.html);
    let x = null;
    try { const s = await fsdb().collection('marketItems').doc(id).get(); if (s.exists) { const v = s.data(); if (['active', 'sold'].includes(v.status) && !expired(v, Date.now())) x = v; } } catch (e) { console.warn('market og', e.message); }
    const url = `${base}/m/${id}`, app_ = `${base}/?mk=${encodeURIComponent(id)}`;
    let title = 'Heart Link Marketplace', desc = 'Buy and sell with people you can trust on Heart Link.', img = process.env.SHARE_FALLBACK_IMAGE || `${base}/icon-512.png`, w = 1200, h = 630;
    if (x) {
      const cover = ((x.photos || []).find(p => p && p.type !== 'video') || {}).url || '';
      title = `${priceText(x.price, x.currency)} \u00B7 ${x.title}`.slice(0, 90);
      const place = [x.city, x.state].filter(Boolean).join(', '), body = clean(x.description, 400).replace(/\s+/g, ' ').slice(0, 150);
      desc = `${x.status === 'sold' ? 'SOLD \u00B7 ' : ''}${[x.condition === 'new' ? 'New' : x.condition === 'used' ? 'Used' : '', place].filter(Boolean).join(' \u00B7 ')}${body ? (place || x.condition ? ' \u2014 ' : '') + body : ''}`.trim() || 'See this listing on Heart Link Marketplace.';
      if (cover) img = framed(cover);
    }
    const E = htmlEsc, html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${E(title)} | Heart Link</title><meta name="description" content="${E(desc)}"><link rel="canonical" href="${E(url)}">
<meta property="og:site_name" content="Heart Link"><meta property="og:type" content="website"><meta property="og:url" content="${E(url)}"><meta property="og:title" content="${E(title)}"><meta property="og:description" content="${E(desc)}">
<meta property="og:image" content="${E(img)}"><meta property="og:image:secure_url" content="${E(img)}"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="${w}"><meta property="og:image:height" content="${h}"><meta property="og:image:alt" content="${E(title)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${E(title)}"><meta name="twitter:description" content="${E(desc)}"><meta name="twitter:image" content="${E(img)}">
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#fff7fb;color:#3b0a24;font:16px/1.45 system-ui,sans-serif;text-align:center;padding:20px}main{max-width:420px}img{width:100%;border-radius:16px;border:1px solid #fbcfe8}a{display:inline-block;margin-top:14px;padding:12px 22px;border-radius:99px;background:#be185d;color:#fff;font-weight:700;text-decoration:none}</style></head>
<body><main><img src="${E(img)}" alt=""><h1 style="font-size:20px">${E(title)}</h1><p>${E(desc)}</p><a href="${E(app_)}">Open in Heart Link</a></main>
<script>location.replace(${JSON.stringify(app_).replace(/</g, '\\u003c')});</script></body></html>`;
    if (ogCache.size > 500) ogCache.clear();
    ogCache.set(id + '|' + base, { t: Date.now(), html });
    res.send(html);
  }));

  /* ---------- coins: Boost and Seller Pro ---------- */
  async function charge(req, coins, type, extra, apply) {
    const f = fsdb(), free = !!req.isTestAdmin, uref = f.collection('users').doc(req.uid);
    if (!free) await ensureLedger(req.uid, req.phone);
    return f.runTransaction(async t => {
      const us = await t.get(uref); if (!us.exists) throw httpErr(404, 'Profile not found');
      const U = us.data(); if (!free && (U.tokens || 0) < coins) throw httpErr(402, 'INSUFFICIENT_TOKENS');
      const more = await apply(t, U);                              // reads must happen before any write
      if (!free) { t.update(uref, { tokens: FV().increment(-coins) }); platformSpend(t, { payerId: req.uid, P: U, coins }); }
      t.set(f.collection('transactions').doc(), { uid: req.uid, type, tokens: free ? 0 : -coins, ...extra, ...(free ? { test: true } : {}), createdAt: FV().serverTimestamp() });
      return { coins: Math.max(0, (U.tokens || 0) - (free ? 0 : coins)), ...(more || {}) };
    });
  }

  app.post('/market/boost', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'mk-boost', 20, 3600e3);
    const b = req.body || {}, plan = BOOSTS[b.plan]; if (!plan) throw httpErr(400, 'Pick a boost');
    const { ref, x } = await myItem(req, b.id);
    if (x.status !== 'active' || expired(x, Date.now())) throw httpErr(400, 'Only an active listing can be boosted');
    let until = 0;
    const r = await charge(req, plan.coins, 'market_boost', { item: ref.id, days: plan.days }, async t => {
      const s = await t.get(ref); if (!s.exists || s.data().status !== 'active') throw httpErr(400, 'Only an active listing can be boosted');
      until = Math.max(Date.now(), Number(s.data().boostUntil) || 0) + plan.days * DAY; t.update(ref, { boostUntil: until, boostedAt: Date.now() });
    });
    res.json({ ok: true, boostUntil: until, coins: r.coins });
  }));

  app.post('/market/pro', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'mk-pro', 10, 3600e3);
    let until = 0;
    const r = await charge(req, PRO.coins, 'market_pro', { days: PRO.days }, async (t, U) => {
      until = Math.max(Date.now(), Number(U.marketProUntil) || 0) + PRO.days * DAY; t.update(fsdb().collection('users').doc(req.uid), { marketProUntil: until });
    });
    res.json({ ok: true, proUntil: until, coins: r.coins });
  }));

  /* ---------- admin ---------- */
  app.get('/admin/market', adminAuth, wrap(async (req, res) => {
    const st = ['review', 'active', 'sold', 'removed'].includes(req.query.status) ? req.query.status : 'review', now = Date.now();
    const q = await fsdb().collection('marketItems').where('status', '==', st).limit(100).get(), S = await sellers(q.docs.map(s => s.data().uid));
    const counts = {}; await Promise.all(['review', 'active', 'sold', 'removed'].map(async k => { try { counts[k] = (await fsdb().collection('marketItems').where('status', '==', k).count().get()).data().count; } catch { counts[k] = 0; } }));
    res.json({ status: st, counts, items: q.docs.map(s => ({ ...card(s.id, s.data(), S, now), description: s.data().description || '', reports: s.data().reports || 0, views: s.data().views || 0, boostUntil: s.data().boostUntil || 0 })).sort((a, b) => b.createdAt - a.createdAt) });
  }));
  app.post('/admin/market/:id/status', adminAuth, wrap(async (req, res) => {
    if (!SAFE_ID.test(req.params.id)) throw httpErr(400, 'Invalid id');
    const to = (req.body || {}).status; if (!['active', 'removed', 'review'].includes(to)) throw httpErr(400, 'Invalid status');
    const ref = fsdb().collection('marketItems').doc(req.params.id); if (!(await ref.get()).exists) throw httpErr(404, 'Listing not found');
    await ref.update({ status: to, updatedAt: Date.now(), ...(to !== 'active' ? { boostUntil: 0 } : {}), ...(to === 'active' ? { reports: 0 } : {}) });
    res.json({ ok: true });
  }));

  return { _t: { clean, checkText, readFields, expired, freshAt, CATS, BOOSTS, PRO } };
};