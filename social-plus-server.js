/* Heart Link: communities, question of the day, events, trending hashtags */
module.exports = function ({ app, fsdb, FV, fbAuth, wrap, httpErr, rateLimit, SAFE_ID, isFrozen, adminAuth, pushToUser, notifyUser, cloudinary }) {
  const GROUPS = ['Football', 'Gospel music', 'Small business', 'Food', 'Movies', 'Faith', 'Study and careers'];
  const text = (v, max) => { const s = String(v || '').trim(); if (!s || s.length > max) throw httpErr(400, `Write 1 to ${max} characters`); return s; };
  const id = v => { if (!SAFE_ID.test(String(v || ''))) throw httpErr(400, 'Invalid id'); return String(v); };
  const room = g => { const today = 'q-' + new Date().toISOString().slice(0, 10); if (g !== today && !/^g[0-6]$/.test(g)) throw httpErr(400, 'Unknown community'); return fsdb().collection('hubRooms').doc(g).collection('posts'); };
  async function hidden(uid) {
    const c = fsdb().collection('blocks'), [a, b] = await Promise.all([c.where('by', '==', uid).get(), c.where('blocked', '==', uid).get()]);
    return new Set([...a.docs.map(d => d.data().blocked), ...b.docs.map(d => d.data().by)]);
  }
  const route = (path, max, fn) => app.post('/hub/' + path, fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'hub-' + path, max, 60000);
    const me = await fsdb().collection('users').doc(req.uid).get();
    if (!me.exists) throw httpErr(404, 'User not found');
    if (max < 20 && isFrozen && await isFrozen(req.uid)) throw httpErr(403, 'Your account cannot post right now');
    res.json(await fn(req.body || {}, req.uid, String(me.data().name || 'Someone').slice(0, 80)));
  }));
  const list = async (q, uid) => { const [s, h] = await Promise.all([q.get(), hidden(uid)]);
    return s.docs.map(d => ({ id: d.id, ...d.data() })).filter(x => !h.has(x.by) && (x.reports || []).length < 3)
      .map(({ reports, going, likes, pid, ...x }) => ({ ...x, ...stats(likes, uid), mine: x.by === uid, ...(going ? { count: going.length, joined: going.includes(uid) } : {}) })); };

  const stats = (likes, uid) => ({ likes: (likes || []).length, liked: (likes || []).includes(uid) });
  const comments = () => fsdb().collection('hubComments');
  const wipe = async ref => Promise.all((await comments().where('k', '==', ref.path).get()).docs.map(d => d.ref.delete()));
  const sign = (folder, kind, uid) => { if (!Object.hasOwn(TYPES, kind)) throw httpErr(400, 'Unsupported file');
    const params = { timestamp: Math.round(Date.now() / 1000), public_id: `${folder}/${uid}_${Date.now()}`, allowed_formats: TYPES[kind][1] };
    return { params: { ...params, signature: cloudinary.utils.api_sign_request(params, process.env.CLOUDINARY_API_SECRET), api_key: process.env.CLOUDINARY_API_KEY },
      url: `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/${TYPES[kind][0]}/upload` }; };
  const media = (b, folder, uid) => { if (!Object.hasOwn(TYPES, b.kind)) throw httpErr(400, 'Unsupported file');
    const url = String(b.url || ''), start = `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/${TYPES[b.kind][0]}/upload/`;
    const found = url.startsWith(start) && url.length < 500 && url.slice(start.length).match(new RegExp(`^(?:v\\d+/)?(${folder}/${uid}_\\d+)\\.\\w+$`));
    if (!found) throw httpErr(400, 'That upload was not accepted');
    return { kind: b.kind, url, pid: found[1] }; };
  const item = async (b, uid) => { const ref = b.g ? (await member(b.g, uid)).ref.collection('messages').doc(id(b.id)) : room(String(b.room)).doc(id(b.id));
    if (!(await ref.get()).exists) throw httpErr(404, 'That post is gone'); return ref; };
  route('like', 30, async (b, uid) => { const ref = await item(b, uid);
    return fsdb().runTransaction(async t => { const a = (await t.get(ref)).data().likes || [], on = !a.includes(uid);
      t.update(ref, { likes: on ? FV().arrayUnion(uid) : FV().arrayRemove(uid) }); return { liked: on, likes: a.length + (on ? 1 : -1) }; }); });
  route('comment', 19, async (b, uid, name) => { const ref = await item(b, uid);
    await comments().add({ k: ref.path, by: uid, name, text: text(b.text, 300), at: Date.now(), reports: [] });
    await ref.update({ n: FV().increment(1) });
    const owner = (await ref.get()).data().by;
    if (notifyUser && owner && owner !== uid && !(await hidden(uid)).has(owner))
      notifyUser({ to: owner, from: uid, fromName: name, type: 'mention', text: `replied to your post: ${text(b.text, 300)}`, id: `mention_hub_${ref.id}_${uid}`, gapMs: 60000,
        meta: b.g ? { k: 'hubg', g: String(b.g) } : { k: 'hub', room: String(b.room) } }).catch(e => console.warn('reply alert', e.message));
    return { ok: true }; });
  route('comments', 40, async (b, uid) => { const ref = await item(b, uid), [s, h] = await Promise.all([comments().where('k', '==', ref.path).limit(200).get(), hidden(uid)]);
    return { items: s.docs.map(d => ({ id: d.id, ...d.data() })).filter(x => !h.has(x.by) && x.reports.length < 3 && !x.reports.includes(uid))
      .sort((x, y) => x.at - y.at).map(x => ({ id: x.id, name: x.name, text: x.text, mine: x.by === uid })) }; });
  route('comment-act', 19, async (b, uid) => { const ref = await item(b, uid), c = comments().doc(id(b.c)), s = await c.get();
    if (!s.exists || s.data().k !== ref.path) throw httpErr(404, 'Comment not found');
    if (s.data().by === uid) { await c.delete(); await ref.update({ n: FV().increment(-1) }); } else await c.update({ reports: FV().arrayUnion(uid) });
    return { ok: true }; });
  route('post-upload', 10, async (b, uid) => { room(String(b.room)); return sign(`rooms/${b.room}`, b.kind, uid); });
  route('feed', 20, async (b, uid) => {
    const h = await hidden(uid), ids = ['q-' + new Date().toISOString().slice(0, 10), ...GROUPS.map((x, i) => 'g' + i)];
    const mine = (await groups().where('members', 'array-contains', uid).get()).docs;      // group cards only ever reach members
    const sources = [...ids.map((r, i) => ({ where: { room: r }, title: i ? GROUPS[i - 1] : 'Question of the day', q: room(r) })),
      ...mine.map(g => ({ where: { g: g.id }, title: g.data().name, q: g.ref.collection('messages') }))];
    const found = await Promise.all(sources.map(async src => { const s = await src.q.orderBy('at', 'desc').limit(5).get();
      const d = s.docs.find(d => { const x = d.data(); return !h.has(x.by) && (x.reports || []).length < 3 && !(x.reports || []).includes(uid); });
      if (!d) return null; const x = d.data();
      return { ...src.where, id: d.id, title: src.title, name: x.name, text: x.text || '', kind: x.kind || '', url: x.url || '', at: x.at, n: x.n || 0, ...stats(x.likes, uid) }; }));
    return { items: found.filter(Boolean).sort((x, y) => y.at - x.at).slice(0, 12) }; });
  // Background pictures for the Explore cards. Everyone sees them; only the admin accounts (TEST_ADMIN_EMAILS) can change them.
  const CARDS = ['question', 'communities', 'events', 'groups', 'trending', 'saved', 'close', ...GROUPS.map((g, i) => 'g' + i)];   // g0..g6 are the community pictures
  const cardDoc = () => fsdb().collection('appConfig').doc('exploreCards');
  const cardData = async () => (await cardDoc().get()).data() || {};
  const adminOnly = (path, max, fn) => app.post('/hub/' + path, fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'hub-' + path, max, 60000);
    if (!req.isTestAdmin) throw httpErr(403, 'Only an admin can change this picture');
    res.json(await fn(req.body || {}, req.uid));
  }));
  app.post('/hub/card-bg', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'hub-card-bg', 30, 60000);
    const x = await cardData();
    res.json({ urls: Object.fromEntries(CARDS.filter(k => x[k]).map(k => [k, x[k].url])), admin: !!req.isTestAdmin });
  }));
  adminOnly('card-bg-upload', 15, async (b, uid) => sign('cards', b.kind === 'video' ? 'video' : 'photo', uid));
  adminOnly('card-bg-set', 20, async (b, uid) => {      // an empty url removes the picture
    if (!CARDS.includes(b.card)) throw httpErr(400, 'Unknown card');
    const next = b.url ? media({ kind: b.kind === 'video' ? 'video' : 'photo', url: b.url }, 'cards', uid) : null, old = (await cardData())[b.card];
    await cardDoc().set({ [b.card]: next }, { merge: true });
    await drop(old);
    return { url: next ? next.url : '' };
  });
  // Today's answers, likes, replies, faces and the last 7 days, for the question header.
  async function qStats(uid) {
    const day = i => 'q-' + new Date(Date.now() - i * 864e5).toISOString().slice(0, 10), h = await hidden(uid);
    const posts = (await room(day(0)).limit(200).get()).docs.map(d => d.data()).filter(x => !h.has(x.by) && (x.reports || []).length < 3);
    const week = await Promise.all([6, 5, 4, 3, 2, 1].map(async i => (await fsdb().collection('hubRooms').doc(day(i)).collection('posts').count().get()).data().count));
    const ids = [...new Set(posts.map(x => x.by))];
    const faces = await Promise.all(ids.slice(0, 3).map(async i => { const x = (await fsdb().collection('users').doc(i).get()).data() || {};
      const p = (x.media || []).find(m => m && m.kind !== 'video' && /^https:\/\//.test(m.url || ''));
      return { name: String(x.name || 'Someone').slice(0, 80), photo: p ? p.url : '' }; }));
    return { answers: posts.length, likes: posts.reduce((n, x) => n + (x.likes || []).length, 0), replies: posts.reduce((n, x) => n + (x.n || 0), 0), week: [...week, posts.length], people: ids.length, faces };
  }
  route('home', 30, async (b, uid) => ({ stats: await qStats(uid).catch(e => { console.warn('question stats', e.message); return null; }), groups: GROUPS.map((name, i) => ({ id: 'g' + i, name })), today: 'q-' + new Date().toISOString().slice(0, 10),
    question: ['What made you smile today?', 'What song is on repeat?', 'Best meal this week?', 'One goal for this month?', 'A place you want to visit?'][Math.floor(Date.now() / 864e5) % 5] }));
  // Community membership (users/{uid}.topics). Rooms stay open to everyone; joining records interests.
  route('topics', 30, async (b, uid) => {
    const users = fsdb().collection('users'), ref = users.doc(uid);
    if (Array.isArray(b.topics)) await ref.update({ topics: [...new Set(b.topics.map(String))].filter(g => /^g[0-6]$/.test(g)) });
    const mine = (await ref.get()).data().topics;
    const groups = await Promise.all(GROUPS.map(async (name, i) => ({ id: 'g' + i, name, members: (await users.where('topics', 'array-contains', 'g' + i).count().get()).data().count })));
    return { groups, mine: mine || [], chosen: Array.isArray(mine) };
  });
  route('posts', 40, async (b, uid) => ({ items: await list(room(String(b.room)).orderBy('at', 'desc').limit(50), uid) }));
  route('post', 8, async (b, uid, name) => { const col = room(String(b.room)), m = b.kind ? media(b, `rooms/${b.room}`, uid) : {};
    await col.add({ by: uid, name, text: b.kind ? String(b.text || '').trim().slice(0, 500) : text(b.text, 500), at: Date.now(), reports: [], ...m }); return { ok: true }; });

  const events = () => fsdb().collection('hubEvents');
  route('events', 30, async (b, uid) => ({ items: await list(events().where('at', '>', Date.now() - 36e5).orderBy('at').limit(50), uid) }));
  route('event-upload', 6, async (b, uid) => sign(`events/${uid}`, 'photo', uid));
  route('event', 4, async (b, uid, name) => { const at = Number(b.at); if (!(at > Date.now() && at < Date.now() + 366 * 864e5)) throw httpErr(400, 'Pick a date within the next year');
    const cover = b.url ? media({ kind: 'photo', url: b.url }, `events/${uid}`, uid) : {};
    await events().add({ by: uid, name, text: text(b.text, 200), place: String(b.place || '').trim().slice(0, 80), at, going: [uid], reports: [], ...cover }); return { ok: true }; });
  route('rsvp', 30, async (b, uid) => { const ref = events().doc(id(b.id));
    await fsdb().runTransaction(async t => { const s = await t.get(ref); if (!s.exists) throw httpErr(404, 'Event not found');
      const g = s.data().going || []; if (!g.includes(uid) && g.length >= 500) throw httpErr(409, 'This event is full');
      t.update(ref, { going: g.includes(uid) ? FV().arrayRemove(uid) : FV().arrayUnion(uid) }); });
    return { ok: true }; });

  // report or delete a post (room given) or an event
  const target = b => (b.room ? room(String(b.room)) : events()).doc(id(b.id));
  route('report', 10, async (b, uid) => { await target(b).update({ reports: FV().arrayUnion(uid) }); return { ok: true }; });
  route('delete', 10, async (b, uid) => { const ref = target(b), s = await ref.get(); if (!s.exists || s.data().by !== uid) throw httpErr(403, 'Not yours'); if (!(s.data().reports || []).length) await drop(s.data()); await wipe(ref); await ref.delete(); return { ok: true }; });

  const saved = uid => fsdb().collection('hubSaved').doc(uid);
  route('save', 30, async (b, uid) => { const k = id(b.room) + '/' + id(b.id);
    await fsdb().runTransaction(async t => { const s = await t.get(saved(uid)), a = (s.exists && s.data().keys) || [];
      t.set(saved(uid), { keys: a.includes(k) ? a.filter(x => x !== k) : [k, ...a].slice(0, 100) }); });
    return { ok: true }; });
  route('saved', 20, async (b, uid) => { const s = await saved(uid).get(), h = await hidden(uid);
    const docs = await Promise.all(((s.exists && s.data().keys) || []).map(async k => { const [r, i] = k.split('/'), d = await fsdb().collection('hubRooms').doc(r).collection('posts').doc(i).get(); return { r, d }; }));
    return { items: docs.filter(x => x.d.exists).map(({ r, d }) => ({ id: d.id, room: r, ...d.data() })).filter(x => !h.has(x.by) && x.reports.length < 3).map(({ reports, ...x }) => ({ ...x, mine: x.by === uid })) }; });

  // Community pictures from the admin control panel (ADMIN_SECRET). Same store as the in-app Add photo button.
  app.get('/admin/community-pictures', adminAuth, wrap(async (req, res) => {
    const x = await cardData();
    res.json({ items: GROUPS.map((name, i) => ({ id: 'g' + i, name, url: (x['g' + i] || {}).url || '' })) });
  }));
  app.get('/admin/community-pictures/signature', adminAuth, wrap(async (req, res) => {
    const timestamp = Math.round(Date.now() / 1000), folder = 'cards';
    res.json({ timestamp, folder, signature: cloudinary.utils.api_sign_request({ timestamp, folder }, process.env.CLOUDINARY_API_SECRET), apiKey: process.env.CLOUDINARY_API_KEY, cloudName: process.env.CLOUDINARY_CLOUD_NAME });
  }));
  app.post('/admin/community-pictures', adminAuth, wrap(async (req, res) => {      // an empty url removes the picture
    const { id: card, url } = req.body || {};
    if (!GROUPS.some((n, i) => 'g' + i === card)) throw httpErr(400, 'Unknown community');
    let next = null;
    if (url) {
      const s = String(url), start = `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/`;
      const m = s.startsWith(start) && s.slice(start.length).match(/^(?:v\d+\/)?(cards\/[A-Za-z0-9_-]+)\.(jpe?g|png|webp|gif)$/i);
      if (!m) throw httpErr(400, 'Invalid picture link');
      next = { kind: 'photo', url: s, pid: m[1] };
    }
    const old = (await cardData())[card];
    await cardDoc().set({ [card]: next }, { merge: true });
    if (old && (!next || old.pid !== next.pid)) await drop(old);
    res.json({ url: next ? next.url : '' });
  }));

  const rooms = () => fsdb().collection('hubRooms').listDocuments();
  app.get('/admin/hub', adminAuth, wrap(async (req, res) => {
    const out = [], add = (snap, room) => snap.docs.forEach(d => { const x = d.data(); if ((x.reports || []).length) out.push({ id: d.id, room, by: x.by, name: x.name, text: x.text, kind: x.kind, url: x.url, reports: x.reports.length }); });
    for (const r of await rooms()) add(await r.collection('posts').orderBy('at', 'desc').limit(500).get(), r.id);
    add(await events().orderBy('at', 'desc').limit(500).get(), '');
    (await flags().limit(500).get()).docs.forEach(d => { const x = d.data(); out.push({ id: x.m, room: '@' + x.g, by: x.by, name: x.name, text: x.text, kind: x.kind, url: x.url, reports: x.reports.length }); });
    res.json({ items: out });
  }));
  app.post('/admin/hub', adminAuth, wrap(async (req, res) => {
    const b = req.body || {};
    if (String(b.room).startsWith('@')) {
      const g = id(b.room.slice(1)), msg = groups().doc(g).collection('messages').doc(id(b.id));
      if (b.action === 'remove') { await drop((await msg.get()).data()); await msg.delete(); }
      else if (b.action === 'keep') await msg.update({ reports: [] }).catch(() => {});
      else throw httpErr(400, 'Invalid action');
      await flags().doc(`${g}_${b.id}`).delete(); return res.json({ ok: true });
    }
    const ref = (b.room ? fsdb().collection('hubRooms').doc(id(b.room)).collection('posts') : events()).doc(id(b.id));
    if (b.action === 'remove') await ref.delete(); else if (b.action === 'keep') await ref.update({ reports: [] }); else throw httpErr(400, 'Invalid action');
    res.json({ ok: true });
  }));

  const close = () => fsdb().collection('closeFriends');
  const friendsOf = async uid => { const s = await close().doc(uid).get(); return (s.exists && s.data().ids) || []; };
  const closeTo = async uid => new Set((await close().where('ids', 'array-contains', uid).get()).docs.map(d => d.id));
  const isClose = async (owner, viewer) => (await friendsOf(owner)).includes(viewer);
  route('close', 30, async (b, uid) => ({ ids: await friendsOf(uid) }));
  route('close-set', 60, async (b, uid) => { const to = id(b.id);
    if (to === uid) throw httpErr(400, 'Pick someone else');
    if (b.on && (await friendsOf(uid)).length >= 150) throw httpErr(409, 'Close friends is limited to 150');
    await close().doc(uid).set({ ids: b.on ? FV().arrayUnion(to) : FV().arrayRemove(to) }, { merge: true }); return { ok: true }; });

  // push reminder about an hour before an event
  setInterval(async () => {
    try {
      const s = await events().where('at', '>', Date.now()).where('at', '<=', Date.now() + 36e5).get();
      for (const d of s.docs) {
        const x = await fsdb().runTransaction(async t => { const c = await t.get(d.ref); if (!c.exists || c.data().reminded || (c.data().reports || []).length >= 3) return null; t.update(d.ref, { reminded: true }); return c.data(); });
        if (x) await Promise.all((x.going || []).map(u => pushToUser(u, { id: `event_${d.id}`, type: 'mention', from: x.by, fromName: x.name, text: `Your event “${x.text.slice(0, 80)}” starts within an hour` }).catch(() => {})));
      }
    } catch (e) { console.warn('event reminders', e.message); }
  }, 5 * 60000).unref();

  // main-feed saves and reposts
  const reposts = () => fsdb().collection('reposts'), keep = uid => fsdb().collection('mediaSaved').doc(uid);
  const pid = v => { v = String(v || ''); if (!v || v.length > 200) throw httpErr(400, 'Invalid post'); return v; };
  const users = () => fsdb().collection('users');
  function post(u, mid) {
    if (!u.exists) return null;
    const x = u.data(), md = (x.media || []).find(p => p && p.id === mid), tx = !md && (x.posts || []).find(p => p && String(p.id) === mid);
    if (!(md ? /^https:\/\//.test(md.url || '') : tx && tx.text)) return null;
    const photo = (x.media || []).find(p => p && p.kind !== 'video' && /^https:\/\//.test(p.url || ''));
    const v = md && /\/v(\d{9,11})\//.exec(md.url);
    return { ownerId: u.id, ownerName: String(x.name || 'Someone').slice(0, 80), ownerPhoto: photo ? photo.url : '', verified: !!x.verified, badge: x.badge === 'chief' ? 'chief' : '', id: mid,
      url: md ? md.url : '', kind: md ? (md.kind === 'video' ? 'video' : 'photo') : 'text', caption: String(md ? md.caption || '' : tx.text).slice(0, 2000), at: md ? (v ? v[1] * 1000 : 0) : Number(tx.at) || 0, gal: [], listing: '', reel: !!(md && md.reel === true), dur: (md && Number(md.dur)) || 0 };
  }
  const savedKeys = async uid => { const s = await keep(uid).get(); return (s.exists && s.data().items) || []; };
  route('media-save', 30, async (b, uid) => { const o = id(b.owner), p = pid(b.id); let on;
    await fsdb().runTransaction(async t => { const s = await t.get(keep(uid)), a = (s.exists && s.data().items) || [], rest = a.filter(x => !(x.o === o && x.id === p));
      on = rest.length === a.length; t.set(keep(uid), { items: on ? [{ o, id: p }, ...rest].slice(0, 100) : rest }); });
    return { on }; });
  route('media-saved', 20, async (b, uid) => { const [keys, h] = await Promise.all([savedKeys(uid), hidden(uid)]);
    const items = await Promise.all(keys.filter(k => !h.has(k.o)).map(async k => post(await users().doc(k.o).get(), k.id)));
    return { items: items.filter(Boolean) }; });
  route('repost', 15, async (b, uid) => { const o = id(b.owner), p = pid(b.id);
    if (o === uid) throw httpErr(400, 'That is your own post');
    const ref = reposts().doc(`${uid}_${o}_${encodeURIComponent(p)}`);
    if ((await ref.get()).exists) { await ref.delete(); return { on: false }; }
    if ((await hidden(uid)).has(o) || !post(await users().doc(o).get(), p)) throw httpErr(404, 'This post is not available');
    await ref.set({ by: uid, owner: o, post: p, at: Date.now() }); return { on: true }; });
  // adds reposts from the people in ids to the main feed, and marks what this viewer saved or reposted
  async function decorate(items, ids, h, uid) {
    const rows = [];
    for (let i = 0; i < ids.length; i += 30) (await reposts().where('by', 'in', ids.slice(i, i + 30)).get()).docs.forEach(d => rows.push(d.data()));
    const recent = rows.filter(r => !h.has(r.owner)).sort((a, b) => b.at - a.at).slice(0, 40), cache = {};
    const get = k => cache[k] || (cache[k] = users().doc(k).get());
    for (const r of recent) {
      let it = items.find(x => x.ownerId === r.owner && x.id === r.post);
      if (!it) { it = post(await get(r.owner), r.post); if (!it) continue; it.you = r.owner === uid; items.push(it); }
      if (!it.repostedBy) { it.repostedBy = r.by === uid ? 'You' : String(((await get(r.by)).data() || {}).name || 'Someone').slice(0, 80); it.sortAt = r.at; }
    }
    const saved = new Set((await savedKeys(uid)).map(k => k.o + '|' + k.id));
    items.forEach(x => { x.saved = saved.has(x.ownerId + '|' + x.id); x.reposted = rows.some(r => r.by === uid && r.owner === x.ownerId && r.post === x.id); });
  }

  // group chats. Protects the one-message limit: you can only invite someone who follows you, and they must accept.
  const groups = () => fsdb().collection('groupChats'), flags = () => fsdb().collection('groupReports');
  const follows = async (from, to) => (await fsdb().collection('follows').doc(`${from}_${to}`).get()).exists;
  const member = async (g, uid) => { const s = await groups().doc(id(g)).get(); if (!s.exists || !s.data().members.includes(uid)) throw httpErr(403, 'You are not in this group'); return s; };
  const change = (g, fn) => fsdb().runTransaction(async t => { const ref = groups().doc(id(g)), s = await t.get(ref); if (!s.exists) throw httpErr(404, 'Group not found'); t.update(ref, fn(s.data())); });
  const TYPES = { photo: ['image', 'jpg,jpeg,png,webp,gif'], video: ['video', 'mp4,webm,mov'], voice: ['video', 'webm,m4a,mp4,ogg,mp3,wav'] };
  const drop = x => x && x.pid ? cloudinary.uploader.destroy(x.pid, { resource_type: TYPES[x.kind][0], invalidate: true }).catch(e => console.warn('group file delete', e.message)) : null;
  const pushed = new Map();   // one alert per person per group per minute
  async function alert(g, uid, name, what) {
    const h = await hidden(uid), now = Date.now();
    await Promise.all(g.data().members.filter(u => u !== uid && !h.has(u) && !(now - pushed.get(g.id + u) < 60000)).map(u => { pushed.set(g.id + u, now);
      return pushToUser(u, { id: `group_${g.id}`, type: 'mention', from: uid, fromName: `${name} · ${g.data().name}`, text: what.slice(0, 100) }).catch(() => {}); }));
  }
  // @handle in a group message: that member gets their own alert (only people already in the group, never blocked ones)
  async function tagMembers(g, uid, name, what, key) {
    const hs = [...new Set([...what.matchAll(/(^|[^A-Za-z0-9_.@])@([A-Za-z0-9][A-Za-z0-9_.]{1,18}[A-Za-z0-9])(?![A-Za-z0-9_@])/g)].map(m => m[2].toLowerCase()))].filter(x => x !== 'all').slice(0, 10);
    if (!hs.length) return;
    const f = fsdb(), [docs, h] = await Promise.all([f.getAll(...hs.map(x => f.collection('handles').doc(x))), hidden(uid)]), members = g.data().members;
    await Promise.all(docs.filter(d => d.exists).map(d => d.data().uid).filter(u => u && u !== uid && members.includes(u) && !h.has(u))
      .map(u => notifyUser({ to: u, from: uid, fromName: name, type: 'mention', text: `mentioned you in ${g.data().name}: ${what.slice(0, 100)}`, id: `gm_${key}_${u}`, meta: { k: 'hubg', g: g.id } }).catch(() => {})));
  }
  async function leave(g, uid) {
    const ref = groups().doc(id(g)); let empty = false;
    await fsdb().runTransaction(async t => { const s = await t.get(ref); if (!s.exists) return; const x = s.data(), rest = x.members.filter(u => u !== uid); empty = !rest.length;
      t.update(ref, { members: rest, invited: x.invited.filter(u => u !== uid), owner: x.owner === uid ? rest[0] || '' : x.owner }); });
    if (empty) { await Promise.all((await ref.collection('messages').get()).docs.map(d => drop(d.data()))); await fsdb().recursiveDelete(ref); }
  }
  route('groups', 30, async (b, uid) => {
    const [a, i, h] = await Promise.all([groups().where('members', 'array-contains', uid).get(), groups().where('invited', 'array-contains', uid).get(), hidden(uid)]);
    const show = d => ({ id: d.id, name: d.data().name, owner: d.data().owner === uid, count: d.data().members.length, photo: (d.data().photo || {}).url || '' });
    return { mine: a.docs.map(show), invites: i.docs.filter(d => !h.has(d.data().owner)).map(show) };
  });
  route('group-create', 5, async (b, uid) => {
    if ((await groups().where('members', 'array-contains', uid).get()).size >= 30) throw httpErr(409, 'You are in too many groups');
    const r = await groups().add({ name: text(b.name, 40), owner: uid, members: [uid], invited: [], everyone: [uid] }); return { id: r.id }; });
  route('group-photo', 10, async (b, uid) => { const g = await member(b.g, uid); if (g.data().owner !== uid) throw httpErr(403, 'Only the group admin can change the photo');
    const p = media({ kind: 'photo', url: b.url }, `groups/${g.id}`, uid); await g.ref.update({ photo: p }); return { photo: p.url }; });
  route('group-invite', 15, async (b, uid) => { const to = id(b.to); await member(b.g, uid);
    if (!(await follows(to, uid)) || (await hidden(uid)).has(to)) throw httpErr(403, 'You can only invite people who follow you');
    await change(b.g, x => { if (x.members.length + x.invited.length >= 50) throw httpErr(409, 'This group is full'); return x.members.includes(to) ? {} : { invited: FV().arrayUnion(to) }; });
    return { ok: true }; });
  route('group-join', 30, async (b, uid) => { await change(b.g, x => { if (!x.invited.includes(uid)) throw httpErr(403, 'No invite'); return { invited: FV().arrayRemove(uid), members: FV().arrayUnion(uid), everyone: FV().arrayUnion(uid) }; }); return { ok: true }; });
  route('group-leave', 30, async (b, uid) => { await leave(b.g, uid); return { ok: true }; });
  const faces = new Map();   // sender photos, cached 10 minutes
  async function face(uid) {
    const hit = faces.get(uid); if (hit && Date.now() - hit.at < 600000) return hit.url;
    const x = (await fsdb().collection('users').doc(uid).get()).data() || {}, p = (x.media || []).find(m => m && m.kind !== 'video' && /^https:\/\//.test(m.url || ''));
    faces.set(uid, { url: p ? p.url : '', at: Date.now() }); return p ? p.url : '';
  }
  // chat extras: reactions, polls, a pinned message and "is typing"
  const REACTS = ['😂', '👍', '🔥'];
  const typing = new Map();   // group -> Map(uid -> { name, at }), in memory only
  const msgRef = async (b, uid) => { const g = await member(b.g, uid), ref = g.ref.collection('messages').doc(id(b.id));
    if (!(await ref.get()).exists) throw httpErr(404, 'Message not found'); return { g, ref }; };
  route('group-react', 30, async (b, uid) => { const i = REACTS.indexOf(b.e); if (i < 0) throw httpErr(400, 'Unknown reaction');
    const { ref } = await msgRef(b, uid), key = 'r' + i, on = !(((await ref.get()).data() || {})[key] || []).includes(uid);
    await ref.update({ [key]: on ? FV().arrayUnion(uid) : FV().arrayRemove(uid) }); return { ok: true }; });
  route('group-vote', 30, async (b, uid) => { const { ref } = await msgRef(b, uid);
    await fsdb().runTransaction(async t => { const x = (await t.get(ref)).data() || {}; if (!x.poll || !Number.isInteger(b.i) || b.i < 0 || b.i >= x.poll.o.length) throw httpErr(400, 'Unknown choice');
      const up = {}; x.poll.o.forEach((o, i) => { up['v' + i] = i === b.i ? FV().arrayUnion(uid) : FV().arrayRemove(uid); }); t.update(ref, up); });
    return { ok: true }; });
  route('group-pin', 20, async (b, uid) => { const g = await member(b.g, uid); if (g.data().owner !== uid) throw httpErr(403, 'Only the group admin can pin');
    await g.ref.update({ pinned: b.id ? id(b.id) : '' }); return { ok: true }; });
  route('group-typing', 30, async (b, uid, name) => { await member(b.g, uid); if (!typing.has(b.g)) typing.set(b.g, new Map()); typing.get(b.g).set(uid, { name, at: Date.now() }); return { ok: true }; });
  // "online" count: same rule as the app (seen in the last 5 minutes, not away, online status not hidden). Cached 30s per person.
  const seen30 = new Map();
  async function onlineCount(ids, uid) {
    const now = Date.now(), stale = ids.filter(u => !(seen30.get(u)?.until > now));
    if (stale.length) (await fsdb().getAll(...stale.map(u => fsdb().collection('users').doc(u)))).forEach(d => seen30.set(d.id, { until: now + 30000, x: d.data() || {} }));
    return ids.filter(u => { const x = seen30.get(u)?.x || {}; return !x.away && !(u !== uid && x.pv && x.pv.online) && x.lastSeen?.toMillis && now - x.lastSeen.toMillis() < 300000; }).length;
  }
  route('group-read', 40, async (b, uid) => { const g = await member(b.g, uid), [s, h] = await Promise.all([g.ref.collection('messages').orderBy('at', 'desc').limit(60).get(), hidden(uid)]);
    const seen = s.docs.map(d => ({ id: d.id, ...d.data() })).filter(x => !h.has(x.by) && !(x.reports || []).includes(uid) && (x.reports || []).length < 3).reverse();
    const byId = new Map(seen.map(x => [x.id, x])), photos = new Map(await Promise.all([...new Set(seen.map(x => x.by))].map(async u => [u, await face(u)])));
    // the quote is looked up on every read, so deleted, reported or blocked messages are never repeated
    const quoted = r => { const q = byId.get(r); return q ? { name: q.name, text: ((q.poll && q.poll.q) || q.text || 'Attachment').slice(0, 90) } : { name: 'Earlier message', text: 'not available' }; };
    let pinned = null;
    if (g.data().pinned) { let p = byId.get(g.data().pinned);
      if (!p) { const d = await g.ref.collection('messages').doc(g.data().pinned).get(), x = d.exists && d.data(); if (x && !h.has(x.by) && !(x.reports || []).includes(uid) && (x.reports || []).length < 3) p = { id: d.id, ...x }; }
      if (p) pinned = { id: p.id, name: p.name, text: ((p.poll && p.poll.q) || p.text || 'Attachment').slice(0, 90) }; }
    const who = [...(typing.get(g.id) || [])].filter(([u, t]) => u !== uid && !h.has(u) && g.data().members.includes(u) && Date.now() - t.at < 6000).map(([, t]) => t.name);
    return { members: g.data().members.length, online: await onlineCount(g.data().members.filter(u => !h.has(u)), uid), owner: g.data().owner === uid, pinned, typing: who, items: seen.map(({ reports, likes, pid, replyTo, r0, r1, r2, v0, v1, v2, v3, poll, ...x }) => {
      const votes = [v0, v1, v2, v3];
      return { ...x, ...stats(likes, uid), mine: x.by === uid, photo: photos.get(x.by), reacts: [r0, r1, r2].map((a, i) => ({ e: REACTS[i], n: (a || []).length, on: (a || []).includes(uid) })),
        ...(poll ? { poll: { q: poll.q, o: poll.o.map((t, i) => ({ t, n: (votes[i] || []).length, on: (votes[i] || []).includes(uid) })) } } : {}), ...(replyTo ? { reply: quoted(replyTo) } : {}) }; }) }; });
  route('group-upload', 30, async (b, uid) => { await member(b.g, uid);
    return sign(`groups/${b.g}`, b.kind, uid); });
  route('group-send', 19, async (b, uid, name) => { const g = await member(b.g, uid), msg = { by: uid, name, at: Date.now(), reports: [] };
    if (b.poll) { const o = (Array.isArray(b.poll.o) ? b.poll.o : []).map(v => String(v).trim()).filter(Boolean);
      if (o.length < 2 || o.length > 4) throw httpErr(400, 'A poll needs 2 to 4 choices');
      Object.assign(msg, { kind: 'poll', text: '', poll: { q: text(b.poll.q, 120), o: o.map(v => v.slice(0, 60)) } }); }
    else if (Array.isArray(b.items)) { if (b.items.length < 2 || b.items.length > 10) throw httpErr(400, 'Choose 2 to 10 files');
      const items = []; for (const it of b.items) { const m = await media(it || {}, `groups/${g.id}`, uid); items.push({ kind: m.kind, url: m.url }); }
      Object.assign(msg, await media(b.items[0], `groups/${g.id}`, uid), { text: '', items }); }
    else if (b.kind) Object.assign(msg, media(b, `groups/${g.id}`, uid), { text: '' }); else msg.text = text(b.text, 500);
    if (b.replyTo) msg.replyTo = id(b.replyTo);
    const mref = await g.ref.collection('messages').add(msg);
    if (msg.text) tagMembers(g, uid, name, msg.text, mref.id).catch(e => console.warn('group tag', e.message));
    alert(g, uid, name, msg.text || (msg.poll ? `Poll: ${msg.poll.q}` : b.kind === 'voice' ? 'Sent a voice note' : `Sent a ${b.kind}`)).catch(e => console.warn('group push', e.message));
    return { ok: true }; });
  route('group-kick', 30, async (b, uid) => { const g = await member(b.g, uid); if (g.data().owner !== uid || b.who === uid) throw httpErr(403, 'Only the owner can remove others'); await leave(b.g, id(b.who)); return { ok: true }; });
  route('group-report', 20, async (b, uid) => { const g = await member(b.g, uid), ref = g.ref.collection('messages').doc(id(b.id)), s = await ref.get();
    if (!s.exists) throw httpErr(404, 'Message not found');
    await ref.update({ reports: FV().arrayUnion(uid) });
    const x = s.data(); await flags().doc(`${g.id}_${ref.id}`).set({ g: g.id, m: ref.id, by: x.by, name: x.name, text: x.text || '', kind: x.kind || '', url: x.url || '', reports: FV().arrayUnion(uid) }, { merge: true });
    return { ok: true }; });
  const own = async (b, uid) => { const g = await member(b.g, uid), ref = g.ref.collection('messages').doc(id(b.id)), s = await ref.get();
    if (!s.exists) throw httpErr(404, 'Message not found');
    if (s.data().by !== uid) throw httpErr(403, 'You can only change your own messages');
    return { ref, x: s.data() }; };
  route('group-edit', 19, async (b, uid) => { const m = await own(b, uid);
    if (m.x.kind) throw httpErr(400, 'Only text messages can be edited');
    await m.ref.update({ text: text(b.text, 500), edited: true }); return { ok: true }; });
  route('group-delete', 30, async (b, uid) => { const m = await own(b, uid);
    if (!(m.x.reports || []).length) await drop(m.x);      // a reported file is kept for the moderators
    await wipe(m.ref); await m.ref.delete(); return { ok: true }; });
  async function purgeGroups(uid) {
    for (const d of (await groups().where('invited', 'array-contains', uid).get()).docs) await d.ref.update({ invited: FV().arrayRemove(uid) });
    for (const d of (await groups().where('everyone', 'array-contains', uid).get()).docs) {
      await Promise.all((await d.ref.collection('messages').where('by', '==', uid).get()).docs.map(async x => { await drop(x.data()); await x.ref.delete(); }));
      if (d.data().members.includes(uid)) await leave(d.id, uid);
    }
    await Promise.all((await flags().where('by', '==', uid).get()).docs.map(d => d.ref.delete()));
  }

  // suggested cards: city, post count and the "Not interested" list (server-written only)
  const skipped = uid => fsdb().collection('notInterested').doc(uid);
  app.post('/social/card-info', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'card-info', 30, 60000);
    const ids = (Array.isArray(req.body && req.body.ids) ? req.body.ids : []).slice(0, 60).map(id);
    const [mine, blocked, ...users] = await Promise.all([skipped(req.uid).get(), hidden(req.uid), ...ids.map(i => fsdb().collection('users').doc(i).get())]);
    const cards = {};
    users.forEach((d, n) => {
      if (!d.exists || blocked.has(ids[n])) return;
      const x = d.data(), len = a => Array.isArray(a) ? a.length : 0;
      cards[ids[n]] = { city: String(x.city || (x.location && x.location.city) || '').slice(0, 60), posts: len(x.media) + len(x.posts) };
    });
    res.json({ cards, hidden: (mine.exists && mine.data().ids) || [] });
  }));
  app.post('/social/not-interested', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'not-interested', 40, 60000);
    const target = id(req.body && req.body.id), undo = !!(req.body && req.body.undo);
    await skipped(req.uid).set({ ids: undo ? FV().arrayRemove(target) : FV().arrayUnion(target) }, { merge: true });
    res.json({ hidden: !undo });
  }));

  // called by account deletion
  async function purge(uid) {
    const queries = [events().where('by', '==', uid)];
    for (const r of await rooms()) queries.push(r.collection('posts').where('by', '==', uid));
    for (const q of queries) await Promise.all((await q.get()).docs.map(async d => { await drop(d.data()); await wipe(d.ref); await d.ref.delete(); }));
    await Promise.all((await comments().where('by', '==', uid).get()).docs.map(async d => { await fsdb().doc(d.data().k).update({ n: FV().increment(-1) }).catch(() => {}); await d.ref.delete(); }));
    await Promise.all((await events().where('going', 'array-contains', uid).get()).docs.map(d => d.ref.update({ going: FV().arrayRemove(uid) })));
    await purgeGroups(uid);
    await saved(uid).delete();
    await keep(uid).delete();
    await skipped(uid).delete();
    for (const f of ['by', 'owner']) await Promise.all((await reposts().where(f, '==', uid).get()).docs.map(d => d.ref.delete()));
    await close().doc(uid).delete();
    await Promise.all([...await closeTo(uid)].map(o => close().doc(o).update({ ids: FV().arrayRemove(uid) })));
  }

  let cache = { at: 0, items: [] };
  route('trending', 20, async (b, uid) => {
    if (Date.now() - cache.at > 300000) {
      const s = await fsdb().collection('users').orderBy('createdAt', 'desc').limit(300).get(), items = [];
      s.docs.forEach(d => (Array.isArray(d.data().media) ? d.data().media : []).forEach(m => {
        const tags = [...new Set((String((m && m.caption) || '').toLowerCase().match(/#[\p{L}\p{N}_]{2,30}/gu) || []))];
        if (tags.length) items.push({ by: d.id, name: String(d.data().name || 'Someone').slice(0, 80), text: String(m.caption).slice(0, 500), tags, kind: m.kind === 'video' ? 'video' : 'photo', url: typeof m.url === 'string' && m.url.startsWith('https://') ? m.url : '', sensitive: m.sensitive === true || m.nsfw === true });
      }));
      cache = { at: Date.now(), items };
    }
    const h = await hidden(uid), ok = cache.items.filter(i => !h.has(i.by)), n = {};
    ok.forEach(i => i.tags.forEach(t => { n[t] = (n[t] || 0) + 1; }));
    return { tags: Object.entries(n).sort((x, y) => y[1] - x[1]).slice(0, 15), items: ok.slice(0, 100) };
  });
  return { decorate, purge, isClose, closeTo, friendsOf };
};