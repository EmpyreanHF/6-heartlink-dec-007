/* Heart Link: Dating / Social mode (server side). Loaded from server.js like matchmaking-server.js.

   users/{uid}.mode is 'dating' (Dating & social: the default for everyone who never chose) or 'social' (Social only).
   A social-only member:
     - is not shown in Discover, Nearby or Popular, and cannot be liked or matched
     - gets no like / match / profile-view alerts
     - can only be messaged once by a dating member (a message request) until they reply or follow back
   Posts, reels, statuses, follows, comments, lives, gifts, the Marketplace and chats work the same for everyone.
   Social-only members also get explore reels (see /social/reels-explore) so Reels is never empty before they follow anyone.

   server.js uses the three helpers this returns (modeOf, DATING_ALERTS, dmGate) in its swipe, discover, popular,
   chat and alert code. Everything else about the mode lives in this file and in public/social-mode.js. */
module.exports = function socialMode({ app, fsdb, FV, fbAuth, wrap, httpErr, rateLimit, onModeChange }) {
  const modeOf = u => (u && u.mode === 'social') ? 'social' : 'dating';
  const DATING_ALERTS = new Set(['like', 'match', 'view']);

  // A dating member may send ONE message to a social-only member (a message request). More need a reply, or the social
  // member following them. This only reads data that people cannot write themselves under firebase.rules
  // (swipes, follows and messages are server-written), never fields on the chat document, which either person can edit.
  async function dmGate(mref, md, uid, to) {
    const f = fsdb();
    const [a, b] = await Promise.all([f.collection('users').doc(uid).get(), f.collection('users').doc(to).get()]);
    if (!b.exists || modeOf(b.data()) !== 'social') return;      // only social-only members are protected
    if (a.exists && modeOf(a.data()) === 'social') return;       // social members can write to anyone
    const [mine, theirs, follows] = await Promise.all([f.collection('swipes').doc(`${uid}_${to}`).get(), f.collection('swipes').doc(`${to}_${uid}`).get(), f.collection('follows').doc(`${to}_${uid}`).get()]);
    if (mine.exists && mine.data().action === 'like' && theirs.exists && theirs.data().action === 'like') return;   // a real match made before they went social-only
    if (follows.exists) return;                                  // they follow you
    const msgs = mref.collection('messages');
    const [replied, sent] = await Promise.all([msgs.where('from', '==', to).limit(1).get(), msgs.where('from', '==', uid).limit(1).get()]);
    if (!replied.empty) return;                                  // they have written back: the chat is open
    if (!sent.empty) throw httpErr(403, `${b.data().name || 'This person'} uses Heart Link for friends and social only. Wait for a reply before sending more.`);
  }

  // Choose or change the mode (sign-up and Settings).
  app.post('/profile/mode', fbAuth, wrap(async (req, res) => {
    const mode = req.body && req.body.mode;
    if (!['dating', 'social'].includes(mode)) throw httpErr(400, 'Invalid mode');
    rateLimit(req.uid, 'mode', 10, 60000);
    const ref = fsdb().collection('users').doc(req.uid), s = await ref.get();
    if (!s.exists) throw httpErr(404, 'User not found');
    await ref.update({ mode, modeAt: FV().serverTimestamp() });
    if (onModeChange) onModeChange(req.uid, mode);
    res.json({ mode });
  }));

  // Explore reels: Spotlight only shows people you follow, so a social-only member with no follows would see an empty Reels
  // strip. This returns recent reels from everyone (not blocked), cached for 5 minutes and filtered per person.
  let reelCache = { at: 0, items: [] };
  const photoOf = u => { const m = (u.media || []).find(x => x && x.kind !== 'video' && typeof x.url === 'string' && x.url.startsWith('https://')); return m ? m.url : ''; };
  app.post('/social/reels-explore', fbAuth, wrap(async (req, res) => {
    rateLimit(req.uid, 'reelx', 20, 60000);
    const f = fsdb();
    if (Date.now() - reelCache.at > 300000) {
      const snap = await f.collection('users').orderBy('createdAt', 'desc').limit(300).get(), items = [];
      snap.docs.forEach(d => {
        const x = d.data();
        (Array.isArray(x.media) ? x.media : []).forEach(m => {
          if (!m || !m.id || m.kind !== 'video' || m.reel !== true || typeof m.url !== 'string' || !m.url.startsWith('https://')) return;
          const v = /\/v(\d{9,11})\//.exec(m.url);
          items.push({ ownerId: d.id, ownerName: String(x.name || 'Someone').slice(0, 80), ownerPhoto: photoOf(x), verified: !!x.verified, badge: x.badge === 'chief' ? 'chief' : '', you: false,
            id: m.id, url: m.url, kind: 'video', caption: typeof m.caption === 'string' ? m.caption.slice(0, 2000) : '', at: v ? Number(v[1]) * 1000 : 0,
            listing: '', gal: [], reel: true, dur: Number(m.dur) > 0 ? Math.min(Math.round(Number(m.dur)), 600) : 0 });
        });
      });
      items.sort((p, q) => q.at - p.at);
      reelCache = { at: Date.now(), items: items.slice(0, 120) };
    }
    const [b1, b2] = await Promise.all([f.collection('blocks').where('by', '==', req.uid).get(), f.collection('blocks').where('blocked', '==', req.uid).get()]);
    const hidden = new Set([req.uid, ...b1.docs.map(d => d.data().blocked), ...b2.docs.map(d => d.data().by)]);
    res.json({ items: reelCache.items.filter(i => !hidden.has(i.ownerId)).slice(0, 30) });
  }));

  return { modeOf, DATING_ALERTS, dmGate };
};