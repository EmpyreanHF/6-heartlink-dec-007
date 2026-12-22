(function () {
  'use strict';
  var HL = function () { return window.HL; };
  var box, body, home;
  function el(tag, txt, fn, cls) { var e = document.createElement(tag); if (txt) e.textContent = txt; if (fn) e.onclick = fn; if (cls) e.className = cls; return e; }
  function call(p, d) {
    var late = new Promise(function (ok, no) { setTimeout(function () { no(new Error('The server took too long. Try again.')); }, 20000); });
    return Promise.race([HL().api('/hub/' + p, d || {}), late]).catch(function (e) {
      var msg = (e && e.message) || 'Something went wrong';
      if (body && body.textContent === 'Loading…') { body.textContent = ''; add(el('p', msg), el('button', 'Try again', function () { show(current); }, 'hp-q')); } else HL().toast(msg);
      throw e;
    });
  }
  function add() { [].forEach.call(arguments, function (x) { body.appendChild(x); }); }
  function rich(text, cls) {
    var out = el('div', '', null, cls); out.dataset.raw = text || '';
    String(text || '').split(/(https?:\/\/\S+|#[\p{L}\p{N}_]+|(?<!\w)@[\p{L}\p{N}_.]{2,30}|(?<!\w)\*[^*\n]+\*(?!\w)|(?<!\w)_[^_\n]+_(?!\w)|(?<!\w)~[^~\n]+~(?!\w))/u).forEach(function (p, i) {
      if (!(i % 2)) return out.append(p);
      if (p[0] === '@') { var tg = el('a', p, null, 'fx-tag'); tg.setAttribute('role', 'button'); tg.dataset.mn = p.slice(1).replace(/[._]+$/, '').toLowerCase(); return out.append(tg); }
      if (p[0] === '#') return out.append(el('span', p, null, 'fx-tag'));
      if (p[0] === 'h') { var a = el('a', p, null, 'fx-tag'); a.href = p; a.target = '_blank'; a.rel = 'noopener noreferrer'; return out.append(a); }
      out.append(el({ '*': 'strong', _: 'em', '~': 's' }[p[0]], p.slice(1, -1)));
    });
    return out;
  }
  function formatBar(t) {
    var bar = el('div', '', null, 'fx-bar');
    [['B', '*'], ['I', '_'], ['S', '~']].forEach(function (f) {
      var b = el('button', f[0], function () { var a = t.selectionStart, z = t.selectionEnd; t.setRangeText(f[1] + t.value.slice(a, z) + f[1], a, z, 'end'); if (a === z) t.setSelectionRange(a + 1, a + 1); t.focus(); });
      b.type = 'button'; b.setAttribute('aria-label', { B: 'Bold', I: 'Italic', S: 'Strikethrough' }[f[0]]); bar.append(b);
    });
    return bar;
  }
  var CAM = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  function avatar(name, photo) {   // a real <img>, so no other stylesheet can leave the photo showing as a corner
    var initial = String(name || '?').charAt(0).toUpperCase(), a = el('span', photo ? '' : initial, null, 'fx-av');
    if (photo) {
      var img = el('img'), fast = String(photo).replace('/image/upload/', '/image/upload/c_fill,g_face,w_160,h_160,q_auto,f_auto/'), retried = fast === photo;
      img.alt = ''; img.style.cssText = 'width:100%;height:100%;object-fit:cover;border-radius:50%;display:block';
      img.onerror = function () { if (!retried) { retried = true; img.src = photo; return; } img.remove(); a.textContent = initial; };
      img.src = fast; a.append(img);
    }
    return a;
  }
  function show_media(x) { var m = el(x.kind === 'voice' ? 'audio' : x.kind === 'video' ? 'video' : 'img'); m.src = x.url; m.controls = true; m.className = 'hp-m';
    if (x.kind === 'video') { m.preload = 'metadata'; m.playsInline = true; if (/\/video\/upload\//.test(x.url)) m.poster = x.url.replace('/video/upload/', '/video/upload/so_0/').replace(/\.\w+$/, '.jpg'); }
    return m; }
  function gi(n) {   // line icons
    var d = { heart: 'M12 20s-8-4.8-8-11a4.3 4.3 0 0 1 8-2.3A4.3 4.3 0 0 1 20 9c0 6.2-8 11-8 11z', chat: 'M4 5h16v11H9l-5 4z', reply: 'M9 7l-5 5 5 5M4 12h10a6 6 0 0 1 6 6', share: 'M12 15V4M8 8l4-4 4 4M5 12v8h14v-8', more: 'M6 12h.01M12 12h.01M18 12h.01',
      send: 'M5 12h14M13 6l6 6-6 6', img: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9h.01', cam: 'M4 7h4l1.5-2h5L16 7h4v12H4zM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z', mic: 'M12 2.5a4 4 0 0 0-4 4v4a4 4 0 0 0 8 0v-4a4 4 0 0 0-4-4zM8 6.5h3M8 9.5h3M16 6.5h-3M16 9.5h-3M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8 21h8', poll: 'M5 20V11M12 20V4M19 20v-6', stop: 'M7 7h10v10H7z' }[n];
    return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:inline-block;vertical-align:middle;flex:none"><path d="' + d + '"/></svg>';
  }
  function thumb(x) {   // a picture or video in chat: tap for full screen
    var w = el('span', '', null, 'gm-mw' + (x.kind === 'video' ? ' gm-v' : '')), m = show_media(x); m.controls = false; w.append(m); w.media = x; return w;
  }
  function view(all, start) {
    var w = el('div', '', null, 'gm-full'), top = el('div', '', null, 'gm-top2'), track = el('div', '', null, 'gm-track'), tabs = el('div', '', null, 'gm-thumbs'), n = el('span'), at = -1;
    function close() { w.remove(); document.removeEventListener('keydown', esc); }
    function esc(e) { if (e.key === 'Escape') close(); }
    function go(i) { track.scrollLeft = i * track.clientWidth; }
    function mark(i) { if (i === at || !tabs.children[i]) return; at = i; n.textContent = (i + 1) + ' / ' + all.length;
      [].forEach.call(tabs.children, function (b, k) { b.setAttribute('aria-current', k === i); }); [].forEach.call(track.querySelectorAll('video'), function (v) { v.pause(); }); tabs.children[i].scrollIntoView({ block: 'nearest', inline: 'center' }); }
    all.forEach(function (t, i) { var x = t.media, s = el('div', '', null, 'gm-slide'), video = x.kind === 'video', b = el('button', video ? '▶' : '', function () { go(i); });
      s.append(show_media(x)); track.append(s); b.setAttribute('aria-label', 'Show item ' + (i + 1)); if (!video) b.style.backgroundImage = 'url("' + encodeURI(x.url) + '")'; tabs.append(b); });
    var shut = el('button', '×', close); shut.setAttribute('aria-label', 'Close'); top.append(shut, n); w.append(top, track, tabs);
    w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); document.body.append(w); document.addEventListener('keydown', esc);
    var first = all.indexOf(start); go(first); mark(first); shut.focus();
    track.addEventListener('scroll', function () { mark(Math.round(track.scrollLeft / track.clientWidth)); });
  }
  function gate(x) {   // media in a post: blurred behind a Show button when it is flagged sensitive
    var m = show_media(x); m.loading = 'lazy'; if (!x.sensitive) return m;
    var w = el('div', '', null, 'tr-gate'), v = el('div', '', null, 'tr-veil');
    v.append(el('b', 'Sensitive content'), el('small', 'This may not be suitable for everyone'), el('button', 'Show', function () { v.remove(); m.classList.remove('tr-blur'); }));
    m.classList.add('tr-blur'); w.append(m, v); return w;
  }
  function upload(sign, data, kind, file) {
    if (file.size > 10e6) { HL().toast('Keep files under 10 MB'); return Promise.reject(); }
    HL().toast('Sending…');
    return call(sign, Object.assign({ kind: kind }, data)).then(function (u) {
      var fd = new FormData(); Object.keys(u.params).forEach(function (k) { fd.append(k, u.params[k]); }); fd.append('file', file);
      return fetch(u.url, { method: 'POST', body: fd }).then(function (r) { return r.json(); });
    }).then(function (r) { if (!r.secure_url) { HL().toast('Upload failed'); throw new Error(); } return r.secure_url; });
  }
  function tools(done, many) {
    var row = el('div', '', null, 'hp-tools'), pick = el('input'), rec = null; pick.type = 'file'; pick.accept = 'image/*,video/*'; pick.hidden = true; pick.multiple = !!many;
    pick.onchange = function () { if (many && pick.files.length > 1) { many([].slice.call(pick.files, 0, 10)); pick.value = ''; return; } var f = pick.files[0]; if (f) done(f.type.indexOf('video') === 0 ? 'video' : 'photo', f); pick.value = ''; };
    var mic = el('button', '🎙 Voice note', function () {
      if (rec) { rec.stop(); return; }
      if (!navigator.mediaDevices || !window.MediaRecorder) return HL().toast('Voice notes are not supported here');
      mic.disabled = true;
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        var parts = [], off = function () { stream.getTracks().forEach(function (t) { t.stop(); }); };
        mic.disabled = false; if (!row.isConnected) return off();
        rec = new MediaRecorder(stream); mic.textContent = '■ Stop and send';
        var watch = setInterval(function () { if (!row.isConnected && rec) rec.stop(); }, 500), limit = setTimeout(function () { if (rec) rec.stop(); }, 60000);
        rec.ondataavailable = function (e) { parts.push(e.data); };
        rec.onstop = function () { clearInterval(watch); clearTimeout(limit); off(); var type = rec.mimeType; rec = null; mic.textContent = '🎙 Voice note'; if (row.isConnected) done('voice', new Blob(parts, { type: type })); };
        rec.start();
      }).catch(function () { mic.disabled = false; HL().toast('Allow microphone access to record'); });
    });
    row.append(el('button', '📷 Photo / video', function () { pick.click(); }), mic, pick); return row;
  }
  function engage(x, ref) {
    var wrap = el('div', '', null, 'hp-en'), bar = el('div', '', null, 'hp-bar'), thread = el('div'), args = function (more) { return Object.assign({ id: x.id }, ref, more); };
    var like = el('button', '', function () { like.disabled = true; call('like', args()).then(function (r) { x.liked = r.liked; x.likes = r.likes; paint(); }).catch(function () {}).then(function () { like.disabled = false; }); });
    var talk = el('button', '', function () { if (thread.firstChild) thread.textContent = ''; else load(); });
    var share = el('button', '↗ Share', function () { var t = (x.text || 'A post on Heart Link') + ' — ' + x.name; if (navigator.share) navigator.share({ text: t }).catch(function () {}); else navigator.clipboard.writeText(t).then(function () { HL().toast('Copied'); }); });
    function paint() { like.textContent = (x.liked ? '♥ ' : '♡ ') + (x.likes || 0); like.setAttribute('aria-pressed', !!x.liked); talk.textContent = '💬 ' + (x.n || 0); }
    function load() {
      call('comments', args()).then(function (r) {
        thread.textContent = ''; x.n = r.items.length; paint();
        r.items.forEach(function (c) { var line = el('div', '', null, 'hp-cm'); line.append(el('b', c.name), el('span', c.text), el('button', c.mine ? 'Delete' : 'Report', function () { call('comment-act', args({ c: c.id })).then(load); })); thread.append(line); });
        var box = el('input'); box.placeholder = 'Write a comment'; box.maxLength = 300;
        var send = el('button', 'Send', function () { if (!box.value.trim()) return; send.disabled = true; call('comment', args({ text: box.value })).then(load).catch(function () { send.disabled = false; }); });
        var row = el('div', '', null, 'hp-tools'); row.append(box, send); thread.append(row);
      });
    }
    wrap.paint = function (y) { x.likes = y.likes; x.liked = y.liked; x.n = y.n; paint(); };
    paint(); bar.append(like, talk, share); wrap.append(bar, thread); return wrap;
  }
  function sure(label, fn) {   // two taps for anything that cannot be undone
    var timer, b = el('button', label, function () {
      if (!timer) { b.textContent = 'Tap again to ' + label.toLowerCase(); timer = setTimeout(function () { timer = 0; b.textContent = label; }, 4000); return; }
      clearTimeout(timer); timer = 0; b.textContent = label; fn(b);
    }, 'hp-sure');
    return b;
  }
  function card(x, room, again) {
    var c = el('div', '', null, 'hp-c');
    c.append(el('b', x.name), rich(x.text));
    if (x.count !== undefined) c.append(el('small', new Date(x.at).toLocaleString() + ' · ' + x.count + ' going'), el('button', x.joined ? 'Cancel RSVP' : 'I’m going', function () { call('rsvp', { id: x.id }).then(again); }));
    var rm = room || x.room; if (x.url) c.append(show_media(x)); if (rm) c.append(engage(x, { room: rm })); if (rm) c.append(el('button', 'Save / unsave', function () { call('save', { room: rm, id: x.id }).then(function () { HL().toast('Saved list updated'); }); }));
    if (x.count !== undefined && x.joined && x.at - Date.now() < 864e5) c.prepend(el('b', 'Starts within 24 hours'));
    if (x.place) c.append(el('small', '📍 ' + x.place, null, 'ev-at'));
    if (again) c.append(sure(x.mine ? 'Delete' : 'Report', function () { call(x.mine ? 'delete' : 'report', { id: x.id, room: rm }).then(function () { if (x.mine) again(); else { c.remove(); HL().toast('Reported'); } }); }));
    return c;
  }
  function room(id, title) {
    Promise.all([call('posts', { room: id }), roomPics()]).then(function (res) { var r = res[0], pic = (res[1].urls || {})[id];
      body.textContent = '';
      var t = el('textarea'); t.maxLength = 500; t.placeholder = 'Write something';
      var box = el('div', '', null, 'cm-compose'), post = el('button', 'Post', function () { if (t.value.trim()) call('post', { room: id, text: t.value }).then(function () { room(id, title); }); }, 'cm-post-btn'),
        media = tools(function (kind, file) { if (kind !== 'voice') return compose({ room: id, title: title }, file, t.value, function () { room(id, title); }); upload('post-upload', { room: id }, kind, file).then(function (url) { return call('post', { room: id, kind: kind, url: url, text: t.value }); }).then(function () { room(id, title); }).catch(function () {}); });
      t.placeholder = 'Write something to ' + title; box.append(formatBar(t), t, media, post); if (/^g[0-6]$/.test(id) && pic) { var hero = cover(id, pic); hero.classList.add('cm-hero'); add(hero); }
      add(el('h3', title, null, 'cm-title'), box);
      r.items.forEach(function (x) { var c = card(x, id, function () { room(id, title); }), who = el('div', '', null, 'cm-who'), name = c.firstChild, meta = el('div');
        c.classList.add('cm-post'); meta.append(name, el('small', x.at ? new Date(x.at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '')); who.append(avatar(x.name, x.photo), meta); c.prepend(who); add(c); });
    });
  }
  function compose(x, file, caption, done) {
    var old = document.getElementById('hpCompose'); if (old) old.remove();
    var w = el('div', '', null, 'hp'), s = el('div', '', null, 'hp-s'), h = el('header'), b = el('div', '', null, 'hp-body'), src, sent = null, busy = false;
    w.id = 'hpCompose'; w.style.zIndex = 99995;
    function close() { URL.revokeObjectURL(src); w.remove(); }
    var shut = el('button', '×', close); shut.setAttribute('aria-label', 'Close'); h.append(el('h2', 'New post'), shut);
    var view = el('div'), cap = el('textarea'), pick = el('input'); cap.placeholder = 'Write a caption'; cap.maxLength = 500; cap.value = caption || '';
    pick.type = 'file'; pick.accept = 'image/*,video/*'; pick.hidden = true;
    function preview(f) {
      if (src) URL.revokeObjectURL(src); file = f; sent = null; src = URL.createObjectURL(f);
      var m = el(f.type.indexOf('video') === 0 ? 'video' : 'img', '', null, 'hp-m'); m.src = src; m.controls = true; m.style.maxHeight = '45vh'; m.style.width = '100%'; m.style.objectFit = 'contain';
      view.textContent = ''; view.append(m);
    }
    pick.onchange = function () { if (pick.files[0]) preview(pick.files[0]); pick.value = ''; };
    var post = el('button', 'Post', function () {
      if (busy) return; busy = post.disabled = true;
      var kind = file.type.indexOf('video') === 0 ? 'video' : 'photo', to = x.g ? { g: x.g } : { room: x.room };
      (sent ? Promise.resolve(sent) : upload(x.g ? 'group-upload' : 'post-upload', to, kind, file)).then(function (url) {
        sent = url; return call(x.g ? 'group-send' : 'post', Object.assign({ kind: kind, url: url, text: cap.value }, to));
      }).then(function () { close(); HL().toast('Posted'); if (done) done(); }).catch(function () { busy = post.disabled = false; });
    }, 'hp-q');
    b.append(el('p', 'Posting to ' + x.title), view, el('button', 'Change', function () { pick.click(); }), el('button', 'Remove', close), pick);
    if (!x.g) b.append(cap);
    b.append(el('small', 'Pictures and videos up to 10 MB'), post); s.append(h, b); w.append(s); document.body.append(w); preview(file);
  }
  function choose(x, done) {
    var pick = el('input'); pick.type = 'file'; pick.accept = 'image/*,video/*';
    pick.onchange = function () { if (pick.files[0]) compose(x, pick.files[0], '', done); };
    pick.click();
  }
  // cover artwork: the design's colours with a gold medallion symbol (ball, studio mic, shop, cloche, clapperboard, candle, cap)
  var CM_ART = [
    ['#2f8f4e', '#0d3b22', '<circle cx="12" cy="12" r="9"/><path d="M12 8l3.8 2.8-1.5 4.4H9.700L8.200 10.800zM12 8V3M15.800 10.800L20.500 9M14.300 15.200L17 19.300M9.700 15.200L7 19.300M8.200 10.800L3.500 9"/>'],
    ['#e0a84a', '#6b2a5a', '<rect x="8" y="2.5" width="8" height="12" rx="4"/><path d="M8 6.5h3M8 9.5h3M16 6.5h-3M16 9.5h-3M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8 21h8"/>'],
    ['#3c7ea6', '#17324a', '<path d="M4 10v10h16V10M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM9.500 20v-5h5v5"/>'],
    ['#e0703a', '#7a1f1f', '<path d="M3 17h18M5 17a7 7 0 0 1 14 0M12 10V8M10.500 7.500h3M5 20h14"/>'],
    ['#4b3f8f', '#120f2a', '<path d="M4 10h16v10H4zM4 10L3 6l15-3.500 1 4L4 10M7.500 5l2.500 3.600M12.500 3.800l2.500 3.600"/>'],
    ['#c9a050', '#5c4014', '<path d="M12 2.500c2.500 3 3.500 4.500 3.500 6a3.500 3.500 0 0 1-7 0c0-1.500 1-3 3.500-6zM9 14h6v7H9zM6 21h12M4 9l2 .5M20 9l-2 .5"/>'],
    ['#4a9c98', '#153f45', '<path d="M2 9l10-5 10 5-10 5zM6 11.500V16c3 2.700 9 2.700 12 0v-4.500M22 9v6"/>']
  ];
  function roomPics() { return HL().api('/hub/card-bg', {}).catch(function () { return {}; }); }
  function cover(id, url) {
    var c = el('span', '', null, 'cm-cover'), a = CM_ART[+id.slice(1)] || CM_ART[0];
    c.style.background = 'radial-gradient(70% 70% at 50% 40%,rgba(255,255,255,.18),transparent),linear-gradient(150deg,' + a[0] + ',' + a[1] + ')';
    c.innerHTML = '<svg class="cm-sym" viewBox="-7 -7 38 38" fill="none" stroke="#f6dd9b" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="17.5" fill="rgba(20,4,14,.28)" stroke-width=".8"/><circle cx="12" cy="12" r="15.5" stroke-width=".3"/>' + a[2] + '</svg>';
    if (url) { var i = el('img'); i.alt = ''; i.loading = 'lazy'; i.src = url.replace('/image/upload/', '/image/upload/f_auto,q_auto,c_fill,g_auto,w_800,h_500/'); i.onerror = function () { i.remove(); }; c.append(i); }
    return c;
  }
  function adminPicture(id, name, url) {   // admin accounts only; the server checks again
    var bar = el('div', '', null, 'cm-adm'), pick = el('input'); pick.type = 'file'; pick.accept = 'image/*'; pick.hidden = true;
    function save(u) { return call('card-bg-set', { card: id, url: u }).then(function () { HL().toast(u ? 'Picture updated' : 'Picture removed'); if (current === 'Communities') show('Communities'); }); }
    pick.onchange = function () { var f = pick.files[0]; pick.value = ''; if (f) upload('card-bg-upload', {}, 'photo', f).then(save).catch(function () {}); };
    var change = el('button', '', function () { pick.click(); }); change.innerHTML = CAM + (url ? ' Change' : ' Add photo'); change.type = 'button'; change.setAttribute('aria-label', 'Change ' + name + ' picture'); bar.append(change, pick);
    if (url) { var del = sure('Remove', function () { save('').catch(function () {}); }); del.type = 'button'; bar.append(del); }
    bar.append(chevron(bar, name));
    return bar;
  }
  document.head.append(el('style', '.hp .cm-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:12px 0}.hp .cm-tile{display:flex;flex-direction:column;min-width:0;background:#fff;color:#3b0a24;border:1px solid #ecdcc0;border-radius:20px;overflow:hidden;box-shadow:0 10px 24px -16px rgba(59,10,36,.45)}.hp .cm-tile:last-child:nth-child(odd){grid-column:1/-1}.hp .cm-tile:last-child:nth-child(odd) .cm-cover{aspect-ratio:16/7}.hp .cm-tile button.cm-open{display:block;width:100%;height:auto;margin:0;padding:0 0 8px;border:0;border-radius:0;background:none;color:#3b0a24;text-align:left}.cm-cover{position:relative;display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:16/11;overflow:hidden;background:linear-gradient(135deg,#8f1248,#3b0a24)}.cm-cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.cm-sym{width:auto;height:66%;filter:drop-shadow(0 4px 8px rgba(0,0,0,.35))}.cm-open b{display:block;margin:9px 12px 0;font:700 15px/1.3 "Noto Serif",Georgia,serif}.cm-open small{display:block;margin:2px 12px 0;opacity:.65}.hp .cm-tile button.cm-join{width:auto;height:40px;margin:auto 10px 10px;padding:0;border:1px solid #8f1248;border-radius:999px;background:#8f1248;color:#fff;font-weight:700}.hp .cm-tile button.cm-join.on{background:#fdf3f7;color:#8f1248}.cm-adm{display:flex;gap:6px;padding:8px 10px;border-top:1px dashed #ecdcc0}.hp .cm-adm button{flex:1;width:auto;height:auto;min-height:36px;margin:0;padding:4px 6px;border:1px solid #ecdcc0;border-radius:10px;background:#fff;color:#3b0a24;font-size:12px}.cm-cover.cm-hero{border-radius:20px;aspect-ratio:16/8;margin:0 0 4px}'));
  function qHead(h) {
    var s = h.stats, sec = el('section', '', null, 'qh'), top = el('div', '', null, 'qh-top'), t = el('div'), art = el('span', '', null, 'qh-art');
    t.append(el('small', 'Question of the day, ' + new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' })), el('h3', h.question));
    var path = /place|visit/i.test(h.question) ? '<circle cx="46" cy="52" r="36"/><ellipse cx="46" cy="52" rx="16" ry="36"/><path d="M10 52h72M16 33h60M16 71h60"/><path d="M70 4c-9 0-15 7-15 15 0 11 15 23 15 23s15-12 15-23c0-8-6-15-15-15z" fill="#be185d"/><circle cx="70" cy="19" r="5" fill="#fff"/>'
      : '<path d="M10 18h58v42H36L18 76V60h-8z"/><path d="M76 34h10v38h-8v12L64 72H46"/><path d="M39 50s-13-7-13-16a7 7 0 0 1 13-3 7 7 0 0 1 13 3c0 9-13 16-13 16z" fill="#be185d"/>';
    art.innerHTML = '<svg width="88" height="88" viewBox="0 0 96 96" fill="none" stroke="#f1d48c" stroke-width="1.5" aria-hidden="true">' + path + '</svg>';
    top.append(t, art); sec.append(top);
    if (s) {
      var nums = el('div', '', null, 'qh-nums'), bars = el('div', '', null, 'qh-bars'), max = Math.max.apply(null, s.week.concat(1));
      [['answers', s.answers], ['likes', s.likes], ['replies', s.replies]].forEach(function (n) { var d = el('div'); d.append(el('b', String(n[1])), el('span', n[0])); nums.append(d); });
      s.week.forEach(function (v, i) {
        var col = el('div'), bar = el('i'); bar.style.height = Math.max(4, Math.round(v / max * 48)) + 'px'; col.title = v + ' answers';
        col.append(bar, el('span', i === 6 ? 'Today' : new Date(Date.now() - (6 - i) * 864e5).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' }))); bars.append(col);
      });
      bars.setAttribute('role', 'img'); bars.setAttribute('aria-label', 'Answers over the last 7 days: ' + s.week.join(', '));
      sec.append(nums, bars);
    }
    var foot = el('div', '', null, 'qh-foot');
    if (s) { s.faces.forEach(function (f) { foot.append(avatar(f.name, f.photo)); }); }
    var more = s ? s.people - s.faces.length : 0;
    foot.append(el('span', !s ? '' : !s.people ? 'Be the first to answer' : more > 0 ? '+' + more + ' answered' : 'answered'));
    var go = el('button', 'Answer now', function () { room(h.today, h.question); }, 'qh-go'); go.type = 'button'; foot.append(go); sec.append(foot);
    return sec;
  }
  var views = {
    Communities: function () {
      Promise.all([call('home'), call('topics'), roomPics()]).then(function (r) { var h = home = r[0], pics = r[2].urls || {}, admin = r[2].admin === true; body.textContent = '';
        add(qHead(h));
        add(el('p', 'Join the topics you care about. Every room stays open to read and post.'));
        var mine = r[1].mine.slice(), grid = el('div', '', null, 'cm-grid');
        r[1].groups.forEach(function (g) {
          var tile = el('div', '', null, 'cm-tile'), go = el('button', '', function () { room(g.id, g.name); }, 'cm-open'); go.type = 'button';
          go.append(cover(g.id, pics[g.id]), el('b', g.name), el('small', g.members + (g.members === 1 ? ' member' : ' members')));
          var on = mine.indexOf(g.id) > -1, join = el('button', on ? 'Joined ✓' : 'Join', function () {
            var next = mine.indexOf(g.id) > -1 ? mine.filter(function (x) { return x !== g.id; }) : mine.concat(g.id);
            join.disabled = true;
            call('topics', { topics: next }).then(function (j) { mine = j.mine; show('Communities'); });
          }, 'cm-join' + (on ? ' on' : '')); join.type = 'button';
          tile.append(go, join); if (admin) tile.append(adminPicture(g.id, g.name, pics[g.id])); grid.append(tile);
        });
        add(grid);
        if (!r[1].chosen) add(el('button', 'Done', function () { call('topics', { topics: mine }).then(function () { box.remove(); }); }, 'hp-q'));
      });
    },
    Events: function () {
      call('events').then(function (r) { body.textContent = '';
        var t = el('input'), d = el('input'); t.placeholder = 'Event name and place or link'; t.maxLength = 200; d.type = 'datetime-local';
        var place = el('input'), pick = el('input'), cover = '', go = el('button', 'Create event', function () { call('event', { text: t.value, place: place.value, url: cover, at: new Date(d.value).getTime() }).then(views.Events); }, 'hp-q');
        place.placeholder = 'Where is it?'; place.maxLength = 80; pick.type = 'file'; pick.accept = 'image/*'; pick.setAttribute('aria-label', 'Cover photo');
        pick.onchange = function () { if (!pick.files[0]) return; go.disabled = true; upload('event-upload', {}, 'photo', pick.files[0]).then(function (url) { cover = url; HL().toast('Cover added'); }).catch(function () {}).then(function () { go.disabled = false; }); };
        add(t, d, place, el('small', 'Cover photo (optional)'), pick, go);
        r.items.forEach(function (x) { add(card(x, null, views.Events)); });
      });
    },
    Saved: function () {
      call('saved').then(function (r) { body.textContent = ''; r.items.forEach(function (x) { add(card(x, x.room, views.Saved)); }); });
      call('media-saved').then(function (r) {
        r.items.forEach(function (x) {
          var c = el('div', '', null, 'hp-c'); c.append(el('b', x.ownerName), el('div', x.caption));
          if (x.url) { var m = el(x.kind === 'video' ? 'video' : 'img'); m.src = x.url; m.controls = true; m.style.maxWidth = '100%'; c.append(m); }
          c.append(el('button', 'Remove', function () { call('media-save', { owner: x.ownerId, id: x.id }).then(function () { c.remove(); }); })); add(c);
        });
      });
    },
    'Close friends': function () {
      Promise.all([call('close'), HL().api('/social/follow-list', { uid: HL().me(), type: 'following' })]).then(function (r) {
        body.textContent = '';
        var ids = r[0].ids.slice(), find = el('input'), count = el('b', '', null, 'fr-n'), list = el('div');
        function total() { count.textContent = ids.length + (ids.length === 1 ? ' close friend' : ' close friends'); }
        find.placeholder = 'Search people you follow'; find.type = 'search';
        find.oninput = function () { var q = find.value.toLowerCase(); [].forEach.call(list.children, function (n) { n.hidden = n.dataset.n.indexOf(q) < 0; }); };
        (r[1].items || []).forEach(function (u) {
          var row = el('div', '', null, 'fr-row'), b = el('button', '', function () {
            var on = ids.indexOf(u.id) < 0; b.disabled = true;
            call('close-set', { id: u.id, on: on }).then(function () { if (on) ids.push(u.id); else ids.splice(ids.indexOf(u.id), 1); paint(); }).catch(function () {}).then(function () { b.disabled = false; });
          }, 'fr-b');
          function paint() { var on = ids.indexOf(u.id) > -1; b.textContent = on ? '✓ Added' : 'Add'; b.setAttribute('aria-pressed', on); row.classList.toggle('on', on); total(); }
          row.dataset.n = String(u.name).toLowerCase(); row.append(avatar(u.name, u.photo), el('b', u.name), b); paint(); list.append(row);
        });
        total(); add(el('p', 'Only these people see your “Close friends” statuses.'), count, find, list);
        if (!list.children.length) add(el('p', 'Follow people first, then add them here.'));
      });
    },
    Groups: function () {
      call('groups').then(function (r) { body.textContent = '';
        var n = el('input'), pic = el('input'), prev = el('button', '', function () { pic.click(); }, 'gp-pick'), file = null, form = el('div', '', null, 'gp-form'), side = el('div');
        n.placeholder = 'New group name'; n.maxLength = 40; pic.type = 'file'; pic.accept = 'image/*'; pic.hidden = true; prev.setAttribute('aria-label', 'Add group photo'); prev.innerHTML = CAM; n.className = 'gp-n';
        pic.onchange = function () { file = pic.files[0] || null; prev.style.backgroundImage = file ? 'url("' + URL.createObjectURL(file) + '")' : ''; prev.innerHTML = file ? '' : CAM; };
        var note = el('p'); note.setAttribute('role', 'status'); note.style.cssText = 'margin:0 0 8px;font-weight:600;color:#b91c1c';
        var mk = el('button', 'Create group', function () {
          var name = n.value.trim();
          if (!name) { note.textContent = 'Type a group name first.'; n.focus(); return; }
          mk.disabled = true; mk.textContent = 'Creating…'; note.textContent = '';
          call('group-create', { name: name }).then(function (g) {
            var made = { id: g.id, name: name, owner: true, count: 1, photo: '' };
            if (!file) return chat(made);
            return upload('group-upload', { g: g.id }, 'photo', file)
              .then(function (url) { return call('group-photo', { g: g.id, url: url }).then(function () { made.photo = url; }); })
              .catch(function () { HL().toast('Group created, but the photo could not be added'); })
              .then(function () { chat(made); });
          }).catch(function (e) { mk.disabled = false; mk.textContent = 'Create group'; note.textContent = (e && e.message) || 'Could not create the group. Try again.'; });
        }, 'hp-q');
        n.onkeydown = function (e) { if (e.key === 'Enter' && !mk.disabled) mk.click(); };
        side.append(n, mk); form.append(prev, side, pic); add(form, note);
        r.invites.forEach(function (g) { add(el('b', 'Invite: ' + g.name), el('button', 'Join', function () { call('group-join', { g: g.id }).then(views.Groups); }), el('button', 'Decline', function () { call('group-leave', { g: g.id }).then(views.Groups); })); });
        r.mine.forEach(function (g) { var b = el('button', '', function () { chat(g); }, 'gp-row'), t = el('span'); t.append(el('b', g.name), el('small', g.count + (g.count === 1 ? ' member' : ' members') + (g.owner ? ' · You manage this' : ''))); b.append(avatar(g.name, g.photo), t); add(b); });
      });
    },
    Trending: function () {
      call('trending').then(function (r) { body.textContent = '';
        if (!r.tags.length) return add(el('p', 'No hashtags yet. Add one to a caption.'));
        var row = el('div', '', null, 'tr-row'), out = el('div');
        r.tags.forEach(function (t, i) {
          var b = el('button', '', function () {
            [].forEach.call(row.children, function (n) { n.setAttribute('aria-pressed', n === b); });
            out.textContent = '';
            r.items.forEach(function (x) { if (x.tags.indexOf(t[0]) < 0) return; var c = el('article', '', null, 'tr-post'), h = el('header'); h.append(avatar(x.name), el('b', x.name));
              if (x.url) c.append(gate(x));
              c.append(h, rich(x.text, 'tr-t')); out.append(c); });
          }, 'tr-card tr-' + (i % 3));
          b.append(el('i', String(i + 1)), el('b', t[0]), el('small', t[1] + (t[1] === 1 ? ' post' : ' posts'))); row.append(b);
        });
        add(row, out); row.firstChild.click();
      });
    }
  };
  function chat(g) {
    body.textContent = '';
    var log = el('div'), t = el('textarea'), people = el('div'), owner = false, latest = 0; t.maxLength = 500; t.placeholder = 'Message. Type @ to tag a member'; t.dataset.mn = '1';
    var pin = el('div', '', null, 'gm-pin'), who = el('div', '', null, 'gm-typing'); pin.hidden = true;
    function fail() {}
    function act(route, data) { return call(route, Object.assign({ g: g.id }, data)).then(load).catch(fail); }
    var send2 = act;
    function chips(c, x) {   // one slim action row; the other reactions sit under ⋯ (or show once someone has used them)
      var bar = c.querySelector('.gm-chips'), more = el('div', '', null, 'gm-re2'); bar.textContent = '';
      function act(name, label, text, fn, on) { var b = el('button', '', fn); b.innerHTML = gi(name); if (text) b.append(el('i', String(text))); b.setAttribute('aria-label', label); if (on) b.setAttribute('aria-pressed', 'true'); bar.append(b); return b; }
      function eng(i) { var n = c.querySelector('.hp-bar'); if (n && n.children[i]) n.children[i].click(); }
      act('heart', 'Like', x.likes || '', function () { send2('like', { id: x.id }); }, x.liked);
      act('chat', 'Comments', x.n || '', function () { c.querySelector('.gm-acts').hidden = false; c.classList.add('open'); eng(1); });
      act('reply', 'Reply', 'Reply', function () { replying = x.id; quote.textContent = 'Replying to ' + x.name + ' ✕'; quote.hidden = false; t.focus(); });
      act('share', 'Share', '', function () { eng(2); });
      act('more', 'More', '', function () { var m = c.querySelector('.gm-acts'); m.hidden = !m.hidden; c.classList.toggle('open', !m.hidden); }).className = 'gm-dots';
      (x.reacts || []).forEach(function (r) { var b = el('button', r.e + (r.n ? ' ' + r.n : ''), function () { send2('group-react', { id: x.id, e: r.e }); }); if (r.on) b.setAttribute('aria-pressed', 'true'); if (!r.n) b.className = 'gm-x'; more.append(b); });
      bar.append(more);
    }
    function poll(c, x) {
      var box = c.querySelector('.gm-poll'); if (!box || !x.poll) return; box.textContent = ''; box.append(el('b', x.poll.q));
      x.poll.o.forEach(function (o, i) { var b = el('button', o.t + ' (' + o.n + ')', function () { act('group-vote', { id: x.id, i: i }); }); if (o.on) b.setAttribute('aria-pressed', 'true'); box.append(b); });
    }
    function bubble(x) {
      var c = el('div', '', null, 'hp-c gm' + (x.mine ? ' gm-me' : '')); c.dataset.id = x.id;
      var h = el('header'); h.append(avatar(x.name, x.photo), el('b', x.mine ? 'You' : x.name), el('small', x.at ? new Date(x.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '')); c.append(h);
      if (x.reply) c.append(el('blockquote', x.reply.name + ': ' + x.reply.text, null, 'gm-q'));
      if (x.poll) c.append(el('div', '', null, 'gm-poll')); else if (x.items) { var strip = el('div', '', null, 'gm-strip'); x.items.forEach(function (m) { strip.append(thumb(m)); }); c.append(strip, el('small', x.items.length + ' items, swipe to see more', null, 'gm-time')); }
      else if (x.url) c.append(x.kind === 'voice' ? show_media(x) : thumb(x)); else c.append(rich(x.text, 'hp-t'));
      var meta = el('div'); meta.append(h.children[1], h.lastChild); h.append(meta);
      if (x.edited) c.classList.add('hp-ed');
      var acts = x.mine ? actions(c, x) : el('div', '', null, 'hp-act'); acts.classList.add('gm-acts'); acts.hidden = true;
      if (owner) acts.append(el('button', 'Pin', function () { act('group-pin', { id: x.id }); }));
      if (!x.mine) acts.append(sure('Report', function () { call('group-report', { g: g.id, id: x.id }).then(function () { c.remove(); HL().toast('Reported'); }); }));
      if (!x.mine && owner) acts.append(sure('Remove member', function () { call('group-kick', { g: g.id, who: x.by }).then(function () { HL().toast('Member removed'); }); }));
      acts.append(engage(x, { g: g.id })); c.append(el('div', '', null, 'gm-chips'), acts); return c;
    }
    function load() {
      return call('group-read', { g: g.id }).then(function (r) {
        var stick = !log.firstChild || body.scrollHeight - body.scrollTop - body.clientHeight < 120;
        owner = r.owner; if (r.members) { sub.textContent = ''; if (r.online !== undefined) { var on = el('span', r.online + ' online'); on.style.color = '#047857'; sub.append(on, ', '); } sub.append(r.members + (r.members === 1 ? ' member' : ' members')); }
        latest = r.items.length ? r.items[r.items.length - 1].at : 0;
        var ids = r.items.map(function (x) { return x.id; }), day = '';
        [].forEach.call(log.querySelectorAll('.gm-day'), function (n) { n.remove(); });
        [].slice.call(log.children).forEach(function (n) { if (ids.indexOf(n.dataset.id) < 0) n.remove(); });
        r.items.forEach(function (x) {
          var d = x.at ? new Date(x.at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : '';
          var c = log.querySelector('.gm[data-id="' + x.id + '"]');
          if (!c) { c = bubble(x); log.append(c); }
          else { var was = c.querySelector('.hp-t'); if (was && was.dataset.raw !== x.text) { was.replaceWith(rich(x.text, 'hp-t')); c.classList.toggle('hp-ed', !!x.edited); } }   // keeps a playing voice note from restarting
          if (d !== day) c.before(el('div', d === new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) ? 'Today' : d, null, 'gm-day')); day = d;
          chips(c, x); poll(c, x); var en = c.querySelector('.hp-en'); if (en) en.paint(x);
        });
        pin.textContent = ''; pin.hidden = !r.pinned;
        if (r.pinned) { pin.append(el('b', 'Pinned:'), el('span', r.pinned.name + ': ' + r.pinned.text)); if (owner) pin.append(el('button', 'Unpin', function () { act('group-pin', { id: '' }); })); }
        var n = r.typing || []; who.textContent = n.length ? n.join(', ') + (n.length > 1 ? ' are' : ' is') + ' typing…' : '';
        if (stick) body.scrollTop = body.scrollHeight;
      });
    }
    function actions(c, x) {
      var bar = el('div', '', null, 'hp-act');
      if (!x.kind) bar.append(el('button', 'Edit', function () {
        if (c.querySelector('.hp-edit')) return;
        var line = c.querySelector('.hp-t'), wrap = el('div', '', null, 'hp-edit'), area = el('textarea');
        area.maxLength = 500; area.value = line.dataset.raw; line.hidden = bar.hidden = true;
        function close() { wrap.remove(); line.hidden = bar.hidden = false; }
        var save = el('button', 'Save', function () {
          if (!area.value.trim()) return; save.disabled = true;
          call('group-edit', { g: g.id, id: x.id, text: area.value }).then(function () { close(); return load(); }).catch(function () { save.disabled = false; });
        });
        wrap.append(area, save, el('button', 'Cancel', close)); c.append(wrap); area.focus();
      }));
      var del = el('button', 'Delete', function () {
        if (del.textContent === 'Delete') { del.textContent = 'Tap again to delete'; setTimeout(function () { del.textContent = 'Delete'; }, 4000); return; }
        del.disabled = true;
        call('group-delete', { g: g.id, id: x.id }).then(function () { c.remove(); }).catch(function () { del.disabled = false; });
      });
      bar.append(del); return bar;
    }
    var media = tools(function (kind, file) { upload('group-upload', { g: g.id }, kind, file).then(function (url) { return call('group-send', { g: g.id, kind: kind, url: url }); }).then(load).catch(function () {}); }, function (files) {
      var items = [], kind = function (f) { return f.type.indexOf('video') === 0 ? 'video' : 'photo'; };
      if (files.some(function (f) { return f.size > 10e6; })) return HL().toast('Keep each file under 10 MB');
      files.reduce(function (p, f) { return p.then(function () { return upload('group-upload', { g: g.id }, kind(f), f).then(function (url) { items.push({ kind: kind(f), url: url }); }); }); }, Promise.resolve())
        .then(function () { return call('group-send', { g: g.id, items: items }); }).then(load).catch(function () { HL().toast('Could not send those files'); });
    });
    function invite() {
      HL().api('/social/follow-list', { uid: HL().me(), type: 'followers' }).then(function (r) {
        people.textContent = '';
        (r.items || []).forEach(function (u) { var b = el('button', 'Invite ' + u.name, function () { call('group-invite', { g: g.id, to: u.id }).then(function () { b.disabled = true; b.textContent = 'Invited ' + u.name; }); }, 'hp-q'); people.append(b); });
        if (!people.children.length) people.textContent = 'No followers to invite yet.';
      });
    }
    var replying = '', out = el('div'), quote = el('button', '', function () { replying = ''; quote.hidden = true; }, 'gm-q'); quote.hidden = true;
    function deliver(bubble, data) {
      var note = bubble.lastChild; bubble.onclick = null; bubble.classList.remove('gm-fail'); note.textContent = 'Sending…';
      call('group-send', data).then(function () { return load().catch(function () {}).then(function () { bubble.remove(); }); },
        function () { note.textContent = 'Not sent. Tap to retry'; bubble.classList.add('gm-fail'); bubble.onclick = function () { deliver(bubble, data); }; });
    }
    var send = el('button', 'Send', function () {
      var text = t.value.trim(); if (!text) return;
      var bubble = el('div', '', null, 'hp-c gm gm-me'); bubble.append(rich(text, 'hp-t'), el('small')); out.append(bubble);
      var data = { g: g.id, text: text, replyTo: replying }; t.value = ''; replying = ''; quote.hidden = true; body.scrollTop = body.scrollHeight; deliver(bubble, data);
    });
    var top = el('div', '', null, 'gm-top'), dock = el('div', '', null, 'gm-dock'), line = el('div', '', null, 'gm-line'), pop = el('div', '', null, 'gm-pop'), menu = el('div', '', null, 'gm-menu');
    var chg = el('input'); chg.type = 'file'; chg.accept = 'image/*'; chg.hidden = true;
    chg.onchange = function () { if (!chg.files[0]) return; upload('group-upload', { g: g.id }, 'photo', chg.files[0]).then(function (url) { return call('group-photo', { g: g.id, url: url }); }).then(function (r) { g.photo = r.photo; HL().toast('Group photo updated'); }).catch(function () {}); };
    var more = el('button', '⋯', function () { menu.hidden = !menu.hidden; }, 'gm-more'), back = el('button', '‹', function () { views.Groups(); }, 'gm-back'), ttl = el('div', '', null, 'gm-ttl');
    more.setAttribute('aria-label', 'Group options'); more.setAttribute('aria-haspopup', 'true'); back.setAttribute('aria-label', 'Back to groups');
    var sub = el('small', g.count ? g.count + (g.count === 1 ? ' member' : ' members') : ''); ttl.append(el('b', g.name), sub);
    menu.hidden = true; menu.append(el('button', 'Invite people', function () { menu.hidden = true; invite(); }));
    if (g.owner) menu.append(el('button', 'Change group photo', function () { menu.hidden = true; chg.click(); }));
    menu.append(sure('Leave group', function () { call('group-leave', { g: g.id }).then(function () { views.Groups(); }); }));
    top.append(back, avatar(g.name, g.photo), ttl, more, menu, chg);
    var plus = el('button', '+', function () { pop.hidden = !pop.hidden; }, 'gm-plus'); plus.setAttribute('aria-label', 'Attach or format text');
    pop.hidden = true; pop.append(media, formatBar(t));
    send.innerHTML = gi('send'); send.setAttribute('aria-label', 'Send'); send.className = 'gm-send';
    t.rows = 1; line.append(plus, t, send); var mic = el('button', '', function () { var b = [].filter.call(media.querySelectorAll('button'), function (n) { return /voice note|stop/i.test(n.textContent); })[0]; pop.hidden = false; if (b) b.click(); }, 'gm-mic');
    mic.setAttribute('aria-label', 'Record voice note'); mic.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 2.5a4 4 0 0 0-4 4v4a4 4 0 0 0 8 0v-4a4 4 0 0 0-4-4zM8 6.5h3M8 9.5h3M16 6.5h-3M16 9.5h-3M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8 21h8M8.5 21h7"/></svg>';
    log.className = 'gm-log'; log.addEventListener('click', function (e) { var m = e.target.closest('.gm-mw'); if (m) view([].slice.call(log.querySelectorAll('.gm-mw')), m); });
    if (!document.getElementById('gmStyle')) { var st = el('style', '.gm-log{background:#f8f0e8;padding:8px 4px;border-radius:14px}.hp .gm{position:relative;border:0;box-shadow:0 2px 10px rgba(59,10,36,.1);margin:10px 8px 6px 42px;max-width:78%;border-radius:4px 18px 18px 18px}.hp .gm.gm-me{margin:10px 8px 6px auto;border-radius:18px 4px 18px 18px}.hp .gm header b{color:#8f1248;font-size:13px}.hp .gm header .fx-av{position:absolute;left:-40px;top:0;width:32px;height:32px;box-shadow:0 0 0 1px #b8893a}.hp .gm-me header{display:none}.hp .gm:not(.gm-me){margin-left:44px!important;background:#fff!important}.gm-mic svg{flex:none}.hp .gm-mic,.gm-mic{padding:0!important}.gm-time{display:block;text-align:right;font-size:11px;opacity:.7}.gm-day{width:max-content;margin:12px auto 4px;padding:3px 12px;border-radius:99px;background:#f1e4cc;color:#3b0a24;font-size:12px}.hp .gm:not(.open) .gm-x{display:none}.gm-mw{position:relative;display:block;cursor:pointer}.gm-mw.gm-v::after{content:"\\25B6";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:44px;height:44px;line-height:44px;text-align:center;border-radius:50%;background:rgba(20,6,14,.6);color:#fff}.gm-strip{display:flex;gap:6px;width:250px;max-width:100%;overflow-x:auto;scroll-snap-type:x mandatory}.gm-strip .gm-mw{flex:0 0 82%;scroll-snap-align:start}.hp .gm .gm-strip .hp-m{height:260px;object-fit:cover}.gm-mic{display:inline-flex;align-items:center;justify-content:center;background:#fffaf2!important;color:#8f1248!important;border:1px solid #b8893a!important}.gm-full{position:fixed;inset:0;z-index:99995;background:#12070d;display:flex;flex-direction:column;color:#fff}.gm-full button{min-width:44px;min-height:44px;border:0;background:none;color:#fff;font-size:24px}.gm-top2{display:flex;justify-content:space-between;align-items:center;padding:env(safe-area-inset-top,0px) 12px 0}.gm-track{flex:1;min-height:0;display:flex;overflow-x:auto;scroll-snap-type:x mandatory}.gm-slide{flex:0 0 100%;scroll-snap-align:center;scroll-snap-stop:always;display:flex;align-items:center;justify-content:center}.gm-slide>*{max-width:100%;max-height:100%}.gm-thumbs{display:flex;gap:6px;overflow-x:auto;padding:10px}.gm-full .gm-thumbs button{flex:none;width:56px;height:56px;border-radius:10px;border:2px solid transparent;background:#333 center/cover;font-size:14px}.gm-full .gm-thumbs button[aria-current=true]{border-color:#d8b05a}'); st.id = 'gmStyle'; setTimeout(function () { document.head.append(st); }, 0); } line.insertBefore(mic, send);
    mic.addEventListener('click', function (e) { e.stopPropagation(); });
    var newPoll = el('button', '📊 Poll', function () {
      if (pop.querySelector('.gm-new')) return;
      var f = el('div', '', null, 'gm-new'), q = el('input'), o = [el('input'), el('input'), el('input')];
      q.placeholder = 'Your question'; q.maxLength = 120; o.forEach(function (i, n) { i.placeholder = 'Choice ' + (n + 1) + (n > 1 ? ' (optional)' : ''); i.maxLength = 60; });
      var go = el('button', 'Send poll', function () {
        var c = o.map(function (i) { return i.value.trim(); }).filter(Boolean);
        if (!q.value.trim() || c.length < 2) return HL().toast('Add a question and at least two choices');
        go.disabled = true; call('group-send', { g: g.id, poll: { q: q.value, o: c } }).then(function () { f.remove(); pop.hidden = true; return load(); }).catch(function () { go.disabled = false; });
      });
      f.append(q, o[0], o[1], o[2], go); pop.append(f);
    });
    pop.append(newPoll);
    // "Add to chat" sheet: four tiles that drive the existing buttons
    var find = function (re) { return [].filter.call(media.querySelectorAll('button'), function (n) { return re.test(n.textContent); })[0]; };
    var cam = el('input'); cam.type = 'file'; cam.accept = 'image/*'; cam.setAttribute('capture', 'environment'); cam.hidden = true;
    cam.onchange = function () { var f = cam.files[0]; cam.value = ''; if (f) upload('group-upload', { g: g.id }, 'photo', f).then(function (url) { return call('group-send', { g: g.id, kind: 'photo', url: url }); }).then(load).catch(function () {}); };
    var sheet = el('div', '', null, 'gm-sheet');
    function tile(icon, title, note, fn) { var b = el('button', '', fn); b.type = 'button'; b.innerHTML = '<span>' + gi(icon) + '</span>'; b.append(el('b', title), el('small', note)); sheet.append(b); return b; }
    tile('img', 'Photos and videos', 'Up to 10 files', function () { find(/photo/i).click(); });
    tile('cam', 'Camera', 'Take a new photo', function () { cam.click(); });
    var vt = tile('mic', 'Voice note', 'Hold a thought', function () { find(/voice note|stop/i).click(); });
    tile('poll', 'Poll', '2 to 4 choices', function () { newPoll.click(); });
    pop.prepend(el('h3', 'Add to chat'), sheet); pop.append(cam);
    new MutationObserver(function () { var on = !!find(/stop/i); mic.classList.toggle('rec', on); mic.innerHTML = gi(on ? 'stop' : 'mic'); vt.children[1].textContent = on ? 'Stop and send' : 'Voice note'; }).observe(media, { childList: true, subtree: true, characterData: true });
    var told = 0; t.addEventListener('input', function () { if (t.value && Date.now() - told > 3000) { told = Date.now(); call('group-typing', { g: g.id }).catch(fail); } });
    t.placeholder = 'Message or @tag';
    dock.append(quote, pop, line); add(top, pin, people, log, out, who, dock);
    var shut = function (e) { if (!dock.isConnected) return document.removeEventListener('click', shut); if (!dock.contains(e.target)) pop.hidden = true; if (!top.contains(e.target)) menu.hidden = true; };
    document.addEventListener('click', shut);
    load();
    (function poll() { setTimeout(function () { if (!log.isConnected) return; (document.hidden ? Promise.resolve() : load()).then(poll, function () {}); }, Date.now() - latest < 60000 ? 2000 : 5000); })();   // quicker while people are talking
  }
  setTimeout(function () { document.head.append(el('style', '.hp .gm-top{position:relative;top:auto}.hp .gm{max-width:82%;width:fit-content;min-width:200px;margin:6px 28px 6px 0;padding:9px 12px;border:1px solid #ecdcc0;border-radius:6px 18px 18px 18px;background:#fff;color:#3b0a24}.hp .gm.gm-me{margin:6px 0 6px auto;border-radius:18px 6px 18px 18px;background:#8f1248!important;border-color:#8f1248!important;color:#fff!important}.hp .gm header{margin:0 0 4px;padding:0;border:0;gap:8px}.hp .gm header .fx-av{width:24px;height:24px;font-size:11px}.hp .gm header small{margin-left:auto;opacity:.7;font-size:11px}.hp .gm[data-day]::before{content:attr(data-day);display:block;text-align:center;font-size:11px;opacity:.7;margin-bottom:6px}.hp .gm .hp-m{display:block;width:100%;max-height:320px;object-fit:contain;border-radius:12px;background:#000}.hp .gm audio.hp-m{background:transparent}.hp .gm .gm-chips,.hp .gm .gm-acts{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0 0}.hp .gm [hidden]{display:none}.hp .gm button{width:auto;min-height:32px;margin:0;padding:0 10px;border:1px solid #e0c68f;border-radius:99px;background:#fff;color:#3b0a24;font-size:12px;opacity:1}.hp .gm button[aria-pressed=true]{background:#f9d0e6;border-color:#be185d}.hp .gm-poll{display:flex;flex-direction:column;gap:6px}.hp .gm-me .fx-tag{color:#fff;background:rgba(255,255,255,.2)}.gm-pin{display:flex;gap:8px;align-items:center;margin:8px 0;padding:8px 12px;border:1px solid #e0c68f;border-radius:12px;font-size:13px}.gm-pin[hidden]{display:none}.gm-pin span{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.gm-typing{font-size:12px;opacity:.7;min-height:16px}.gm-mic{flex:none;width:40px;height:40px;min-height:0;padding:0;border-radius:50%}.gm-acts .hp-en{width:100%}.hp .gm-acts .hp-bar>button:first-child{display:none}.gm-new{display:flex;flex-direction:column;gap:6px}.hs .hs-card{flex:0 0 236px}.hs .hs-stats{display:flex;justify-content:space-around;text-align:center;border-top:1px solid #e8d9b8;border-bottom:1px solid #e8d9b8;padding:6px 0;font-size:11px}.hs .hs-card .hs-stats b{display:block;font:700 15px system-ui}.hs-note{text-align:center;font-size:12px;opacity:.8}.hs-act{display:flex;gap:6px;justify-content:center}.hs .hs-act .hs-f{margin:0;height:40px;align-self:auto}.hs .hs-alt{min-height:40px;border-radius:999px;border:1px solid #e0c68f;background:#fff;color:#3b0a24;padding:0 14px}.hs .hs-no{border:0;background:transparent;color:inherit;opacity:.7;min-height:36px}')); }, 0);
  var TILES = [['Communities', 'fa-people-group', 'Boards and the daily question'], ['Events', 'fa-calendar-days', 'Meet up and RSVP'], ['Groups', 'fa-comments', 'Chat with your circle'],
    ['Trending', 'fa-arrow-trend-up', 'Popular hashtags'], ['Saved', 'fa-bookmark', 'Posts you kept'], ['Close friends', 'fa-star', 'Choose your inner circle']];
  document.head.append(el('style', '.gm-q{display:block;margin:4px 0;padding:6px 10px;border:0;border-left:3px solid #be185d;border-radius:6px;background:rgba(190,24,93,.09);color:inherit;font-size:13px;text-align:left;overflow-wrap:anywhere}.gm-q[hidden]{display:none}.hp .gm-re,.hp .hp-sure{background:none;border:0;color:inherit;opacity:.75;font-size:13px;padding:8px}.gm-fail{outline:2px solid #b91c1c;cursor:pointer}.ev-at{display:block;margin:4px 0}.hp button:focus-visible{outline:2px solid #be185d;outline-offset:2px}'));
  document.head.append(el('style', '.tr-post{display:flex;flex-direction:column;gap:8px}.tr-post .hp-m,.tr-gate{width:100%;border-radius:16px;max-height:340px;object-fit:cover}.tr-gate{position:relative;overflow:hidden}.tr-blur{filter:blur(26px);transform:scale(1.1)}.tr-veil{position:absolute;inset:0;display:flex;flex-direction:column;gap:6px;align-items:center;justify-content:center;background:rgba(40,30,40,.55);color:#fff;text-align:center}.tr-veil button{min-height:44px;padding:0 20px;border-radius:12px;border:1px solid #fff;background:transparent;color:#fff;font-weight:600}.tr-t{white-space:pre-wrap;line-height:1.5;overflow-wrap:anywhere}.fx-tag{background:rgba(190,24,93,.1);color:#9d174d;border-radius:999px;padding:2px 8px;font-weight:600}'
  + '.gp-form{display:flex;gap:12px;align-items:center}.gp-form>div{flex:1;display:flex;flex-direction:column;gap:8px}.gp-pick{flex:none;width:72px;height:72px;border-radius:50%;border:1.5px dashed #b8893a;background:#fff center/cover;color:inherit;font-size:12px}.gp-row{display:flex;gap:12px;align-items:center;width:100%;text-align:left;margin:8px 0;padding:12px;border:1px solid #ecdcc0;border-radius:18px;background:#fff;color:inherit;font:inherit}.gp-row .fx-av{width:52px;height:52px;border:2px solid #b8893a;background-size:cover;background-position:center;flex:none}.gp-row small{display:block;opacity:.75}'
  + '.hs-card{flex:0 0 156px;height:auto;display:flex;flex-direction:column;gap:6px;padding:8px;background:#fff;border:1px solid #ecdcc0;box-shadow:none;border-radius:18px;color:#3b0a24}.hs-ph{position:relative;height:136px;border-radius:12px;overflow:hidden}.hs-ph img{transition:opacity .22s}.hs-dots{position:absolute;left:0;right:0;bottom:6px;display:flex;gap:4px;justify-content:center}.hs-dots i{width:5px;height:5px;border-radius:50%;background:rgba(255,255,255,.6)}.hs-dots i.on{background:#fff}.hs-v{position:absolute;left:6px;top:6px;width:22px;height:22px;border-radius:50%;background:#fff;color:#1d9bf0;font-size:12px;display:flex;align-items:center;justify-content:center}.hs-card .hs-f{min-height:44px;border-radius:12px;border:0;background:#3b0a24;color:#fdf8f5;font-weight:600}'
  + '.pcd-fab{width:auto!important;height:52px!important;padding:0 16px 0 8px!important;border-radius:999px!important;border:1px solid #b8893a!important;background:#3b0a24!important;color:#fdf8f5!important;display:flex!important;align-items:center;gap:10px;box-shadow:0 8px 22px -6px rgba(59,10,36,.5);transition:transform .12s,background .12s}.pcd-fab::after{content:"Post";font:600 16px Georgia,serif;letter-spacing:.04em}.pcd-fab .pcd-avimg{width:36px;height:36px;border-radius:50%;overflow:hidden;flex:none;display:flex;align-items:center;justify-content:center;background:#f6ead0;color:#3b0a24}.pcd-fab .pcd-avimg img{width:100%;height:100%;object-fit:cover}.pcd-fab .pcd-badge{position:static!important;order:3;width:20px!important;height:20px!important;background:#d8b05a!important;color:#3b0a24!important;border:0!important}.pcd-fab:active{transform:scale(.96);background:#26061a!important}.pcd-fab:focus-visible{outline:2px solid #d8b05a;outline-offset:3px}'));
  document.addEventListener('click', function (e) { if (box && e.target.closest && e.target.closest('.hp [data-mn]')) box.remove(); }, true);   // opening a tagged profile closes this sheet
  // Delayed so it lands after the sheet styles. The app's own .fx-av rule resets background-size, which left photos looking like flat colours.
  setTimeout(function () { document.head.append(el('style', '.hp .fx-av{background-size:cover;background-position:center;background-repeat:no-repeat}'
    + '.hp .hp-body .fr-row{gap:10px;min-height:48px;padding:4px 0;margin:0}.hp .hp-body .fr-row .fx-av{width:40px;height:40px;font-size:16px;border-width:1.5px}.hp .hp-body .fr-row>b{font-size:14px}'
    + '.hp .hp-body .fr-row .fr-b{height:30px;min-width:72px;margin:0;padding:0 12px;font-size:11px}.hp .hp-body input[type=search]{margin:4px 0 6px;padding:8px 12px;font-size:14px}')); }, 0);
  var current;
  function show(k) { body.textContent = 'Loading…'; views[k](); }
  function open(k, then) {
    if (box) box.remove();
    current = k; box = el('div', '', function (e) { if (e.target === box) box.remove(); }, 'hp');
    var sheet = el('div', '', null, 'hp-s'), head = el('header'), x = el('button', '×', function () { box.remove(); });
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', k); x.setAttribute('aria-label', 'Close');
    head.append(el('h2', k), x); body = el('div', '', null, 'hp-body'); sheet.append(head, body); box.append(sheet); document.body.append(box); if (then) { body.textContent = 'Loading…'; then(); } else show(k);
  }
  window.HLHub = function (m) {
    if (m.k === 'hubg') return open('Groups', function () { chat({ id: m.g, name: 'Group' }); });
    open('Communities', function () { room(m.room, 'Community'); });
  };
  var explore;
  function mountExplore() {
    var root = document.getElementById('exploreRoot');
    if (!root || !(window.HL && HL().meData && HL().meData()) || (explore && explore.isConnected)) return;
    explore = el('div'); var grid = el('div', '', null, 'hx-g');
    TILES.forEach(function (t) {
      var b = el('button', '', function () { open(t[0]); }, 'hx-t'); b.type = 'button';
      b.append(el('i', '', null, 'fa-solid ' + t[1]), el('b', t[0]), el('small', t[2])); grid.append(b);
    });
    var q = el('section', '', null, 'hx-q'), text = el('p', 'Join today’s conversation'), count = el('span', '', null, 'hx-n'), today;
    function go(write) { if (!today) return open('Communities'); open('Communities', function () { room(today.today, today.question); if (write) setTimeout(function () { var t = body.querySelector('textarea'); if (t) t.focus(); }, 900); }); }
    var row = el('div', '', null, 'hx-r');
    row.append(el('button', 'Share your answer', function () { go(true); }, 'hx-a'), el('button', 'Read answers', function () { go(false); }, 'hx-b'));
    q.append(el('small', '✦ Question of the day · ' + new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' })), text, count, row);
    explore.append(q, grid); root.append(explore);
    cardPictures(q, grid);
    var here = explore;
    showSuggested(here);
    HL().api('/hub/home', {}).then(function (h) { today = h; text.textContent = h.question;
      return HL().api('/hub/posts', { room: h.today }).then(function (r) { var n = r.items.length; count.textContent = n ? (n >= 50 ? '50+' : n) + (n === 1 ? ' answer' : ' answers') + ' so far' : 'Be the first to answer'; });
    }).catch(function () {});
  }
  document.head.append(el('style', ".hp{position:fixed;inset:0;z-index:99990;display:flex;align-items:stretch;justify-content:flex-end;background:rgba(30,6,20,.55);animation:hp-f .2s ease-out}@keyframes hp-f{from{opacity:0}to{opacity:1}}@keyframes hp-r{from{transform:translateX(100%)}to{transform:none}}@media (prefers-reduced-motion:reduce){.hp,.hp-s{animation:none!important}}.hp-s{width:calc(100% - 12px);max-width:520px;height:100%;padding-top:env(safe-area-inset-top,0px);box-sizing:border-box;animation:hp-r .28s cubic-bezier(.2,.8,.2,1);display:flex;flex-direction:column;background:var(--card,#fff);color:var(--ink,#3b0a24);border-radius:24px 0 0 24px;border-left:3px solid #c9a24d;overflow:hidden}.hp-s header{display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid rgba(201,162,77,.3)}.hp-s h2{margin:0;font:700 21px 'Noto Serif',Georgia,serif}.hp-s header button{width:38px;height:38px;border-radius:50%;font-size:22px;line-height:1}.hp-body{flex:1;overflow:auto;padding:14px 14px calc(24px + env(safe-area-inset-bottom,0px))}.hp button,.hp input,.hp textarea{font:inherit;color:inherit;background:transparent;border:1px solid rgba(201,162,77,.55);border-radius:12px;padding:10px 14px;margin:4px}.hp input,.hp textarea,.hp .hp-q{display:block;width:100%;margin:8px 0;text-align:left;box-sizing:border-box}.hp-c{border:1px solid rgba(201,162,77,.3);border-radius:16px;padding:14px;margin:10px 0;white-space:pre-wrap;overflow-wrap:anywhere}.hp-c small{display:block;opacity:.7}.hx,.hs{margin:18px 12px;padding:16px 14px;border-radius:22px;border:1px solid rgba(201,162,77,.3);background:var(--card,#fff);color:var(--ink,#3b0a24);box-shadow:0 8px 24px rgba(59,10,36,.07)}.hx h3,.hs h3{margin:0 0 12px;font:700 19px 'Noto Serif',Georgia,serif}.hx-g{display:grid;grid-template-columns:1fr 1fr;gap:10px}.hx-t{display:flex;flex-direction:column;align-items:flex-start;gap:3px;text-align:left;font:inherit;color:inherit;background:transparent;border:1px solid rgba(201,162,77,.35);border-radius:16px;padding:12px}.hx-t i{color:#be185d;font-size:18px;margin-bottom:5px}.hx-t small{opacity:.65;font-size:12px}.fd-bar{flex-wrap:wrap}.fd-bar .fd-ab{min-width:0!important;padding-left:6px!important;padding-right:6px!important}"));
  document.head.append(el('style', "#exploreRoot{padding:14px 16px 24px}.hx-q{position:relative;overflow:hidden;padding:28px 22px 22px;text-align:center;border-radius:26px;background:radial-gradient(120% 90% at 50% 0%,#5a1238,#24061a);color:#fff;border:1px solid #b8923f;box-shadow:0 14px 30px rgba(46,8,28,.28)}.hx-q:before{content:'';position:absolute;inset:7px;border:1px solid rgba(241,212,140,.28);border-radius:20px;pointer-events:none}.hx-q small{color:#f1d48c;letter-spacing:2px;text-transform:uppercase;font-weight:700;font-size:10px}.hx-q p{margin:16px 0 8px;font:600 24px/1.35 'Noto Serif',Georgia,serif}.hx-n{display:block;min-height:18px;font-size:12px;color:#e9cfdd}.hx-r{position:relative;display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:16px}.hx-r button{min-height:44px;padding:0 20px;border-radius:99px;font-weight:700}.hx-a{border:0;background:#f1d48c;color:#2e081c}.hx-b{border:1px solid rgba(241,212,140,.6);background:transparent;color:#f1d48c}.hp-act{display:flex;gap:8px;justify-content:flex-end;margin-top:6px}.hp-act[hidden]{display:none}.hp-ed>.hp-t:after{content:' (edited)';font-size:11px;opacity:.55}.hp-edit textarea{width:100%}#exploreRoot .hx-g{margin-top:14px;gap:12px}#exploreRoot .hx-t{min-height:128px;justify-content:space-between;padding:16px;border-radius:22px;background:var(--card,#fff)}#exploreRoot .hx-t b{font:700 17px 'Noto Serif',Georgia,serif}#exploreRoot .hx-t i{font-size:24px}#exploreRoot .hx-t:nth-child(2){background:rgba(236,72,153,.09)}#exploreRoot .hx-t:nth-child(3){background:rgba(201,162,77,.14)}#exploreRoot .hx-t:nth-child(4){background:#8f1248;color:#fff}#exploreRoot .hx-t:nth-child(4) i{color:#f1d48c}"));
  setInterval(mountExplore, 1500);
  var TRASH = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/></svg>', CHEV = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 6l-6 6 6 6"/></svg>';
  function chevron(holder, name) {   // admin picture buttons stay folded away until asked for
    var b = el('button', '', function (e) { e.stopPropagation(); b.setAttribute('aria-expanded', holder.classList.toggle('open')); }, 'hx-tg');
    b.type = 'button'; b.innerHTML = CHEV; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'Picture options for ' + name); return b;
  }
  function cardPictures(q, grid) {
    var keys = ['communities', 'events', 'groups', 'trending', 'saved', 'close'], names = TILES.map(function (t) { return t[0]; });
    var cards = [{ key: 'question', name: 'Question of the day', el: q }].concat([].map.call(grid.children, function (e, i) { return { key: keys[i], name: names[i], el: e }; }));
    var pick = el('input'), target = null; pick.type = 'file'; pick.accept = 'image/*,video/*'; pick.hidden = true;
    function paint(c, url) {
      var vid = isVid(url), still = vid ? poster(url) : url.replace('/image/upload/', '/image/upload/f_auto,q_auto,w_800/');
      var src = url ? 'url("' + encodeURI(still) + '")' : '';
      var old = c.el.querySelector('video.hx-bgv'); if (old) { old.pause(); if (tabIO) tabIO.unobserve(old); old.remove(); }
      if (vid) c.el.prepend(tabVideo(url));
      c.el.classList.toggle('hx-pic', !!url);
      if (c.key === 'question') c.el.style.backgroundImage = url ? 'linear-gradient(rgba(20,4,14,.3),rgba(20,4,14,.45)),' + src : '';
      else c.el.style.setProperty('--pic', src || 'none');
      if (c.remove) c.remove.hidden = !url;
    }
    function save(c, url) { return call('card-bg-set', { card: c.key, url: url, kind: isVid(url) ? 'video' : 'photo' }).then(function (r) { paint(c, r.url || ''); HL().toast(r.url ? 'Thumbnail updated' : 'Thumbnail removed'); }); }
    function controls(c, i) {
      var box = el('span', '', null, 'hx-cam');
      var add = el('button', '', function () { target = c; pick.click(); });
      add.innerHTML = CAM;
      c.remove = el('button', '', function () { save(c, '').catch(function () {}); }); c.remove.innerHTML = TRASH;
      add.type = c.remove.type = 'button'; add.setAttribute('aria-label', 'Change ' + c.name + ' picture'); c.remove.setAttribute('aria-label', 'Remove ' + c.name + ' picture');
      box.append(c.remove, add, chevron(box, c.name));
      if (c.key === 'question') c.el.append(box);
      else { box.style.gridArea = c.el.style.gridArea; grid.append(box); }
    }
    cards.slice(1).forEach(function (c, i) { c.el.style.gridArea = (Math.floor(i / 2) + 1) + ' / ' + (i % 2 + 1); });
    pick.onchange = function () {
      var f = pick.files[0], c = target; pick.value = ''; if (!f || !c) return;
      upload('card-bg-upload', {}, f.type.indexOf('video') === 0 ? 'video' : 'photo', f).then(function (url) { return save(c, url); }).catch(function () {});
    };
    HL().api('/hub/card-bg', {}).then(function (r) {
      if (r.admin === true) { cards.forEach(controls); q.append(pick); }
      cards.forEach(function (c) { paint(c, (r.urls || {})[c.key] || ''); });
    }).catch(function () {});
  }
  document.head.append(el('style', '#exploreRoot .hx-t.hx-pic{position:relative;isolation:isolate;overflow:hidden}#exploreRoot .hx-t.hx-pic:before,#exploreRoot .hx-t.hx-pic:after{content:"";position:absolute;inset:0;pointer-events:none}#exploreRoot .hx-t.hx-pic:before{z-index:-2;background:var(--pic) center/cover}#exploreRoot .hx-t.hx-pic:after{z-index:-1;background:var(--card,#fff);opacity:.8}#exploreRoot .hx-t.hx-pic:nth-child(2):after{background:#fce4f0}#exploreRoot .hx-t.hx-pic:nth-child(3):after{background:#f6e8e0}#exploreRoot .hx-t.hx-pic:nth-child(4):after{background:#8f1248}html[data-theme="dark"] #exploreRoot .hx-t.hx-pic:nth-child(2):after,html[data-theme="dark"] #exploreRoot .hx-t.hx-pic:nth-child(3):after{background:var(--card,#26141f)}.hx-q.hx-pic{background-size:cover;background-position:center}.hx-cam{display:flex;gap:4px;justify-self:end;align-self:start;margin:6px;z-index:1}.hx-q>.hx-cam{position:absolute;right:8px;bottom:8px;margin:0;flex-direction:column}.hx-cam button{display:flex;align-items:center;justify-content:center;width:32px;height:32px;opacity:.82;border-radius:50%;border:1px solid #e0c68f;background:#fff;color:#3b0a24;font-size:16px;padding:0}.hx-cam [hidden]{display:none}#exploreRoot .hx-t.hx-pic{justify-content:flex-end;min-height:140px}#exploreRoot .hx-t.hx-pic:after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(transparent 45%,rgba(20,4,14,.65))!important;opacity:1!important}#exploreRoot .hx-t.hx-pic i{position:absolute;top:8px;left:8px;width:32px;height:32px;margin:0;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(36,6,26,.72);border:1px solid #d9b87a;color:#f4dca6!important;font-size:14px!important}#exploreRoot .hx-t.hx-pic b,#exploreRoot .hx-t.hx-pic small,#exploreRoot .hx-t.hx-pic span{color:rgba(255,255,255,.84)!important;text-shadow:0 1px 3px rgba(0,0,0,.65)}'));
  document.head.append(el('style', '#exploreRoot .hx-q.hx-pic{background-size:cover;background-position:center}#exploreRoot .hx-q.hx-pic p,#exploreRoot .hx-q.hx-pic small,#exploreRoot .hx-q.hx-pic .hx-n{text-shadow:0 1px 4px rgba(0,0,0,.85)}#exploreRoot .hx-q.hx-pic p{color:rgba(255,255,255,.9)}.hx-cam:not(.open) button:not(.hx-tg),.cm-adm:not(.open) button:not(.hx-tg){display:none}.hx-tg svg{transition:transform .2s}.open>.hx-tg svg{transform:rotate(180deg)}.hx-q>.hx-cam{flex-direction:column}.hx-q>.hx-cam .hx-tg svg{transform:rotate(90deg)}.hx-q>.hx-cam.open .hx-tg svg{transform:rotate(-90deg)}.cm-adm{justify-content:flex-end}.hp .cm-adm button.hx-tg{flex:none;width:36px;padding:0;display:flex;align-items:center;justify-content:center}'));
  var rail, railAt = 0, tabIO = null;
  // admin card thumbnails can be a picture or a short video
  function isVid(u) { return /\/video\/upload\//.test(u || ''); }
  function small(u) { return u.replace('/video/upload/', '/video/upload/f_mp4,q_auto,w_600/').replace(/\.[A-Za-z0-9]+$/, '.mp4'); }
  function tabVideo(url) {   // its own observer: the Spotlight strip resets its observer on every refresh
    var v = document.createElement('video'); v.className = 'hx-bgv'; v.muted = v.defaultMuted = v.loop = v.playsInline = true; v.preload = 'none';
    v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true'); v.poster = poster(url); v.src = small(url);
    if (!calm && 'IntersectionObserver' in window) {
      tabIO = tabIO || new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting && !document.hidden) e.target.play().catch(function () {}); else e.target.pause(); }); }, { threshold: 0.4 });
      tabIO.observe(v);
    }
    return v;
  }
  document.addEventListener('visibilitychange', function () {
    document.querySelectorAll('video.hx-bgv').forEach(function (v) {
      if (document.hidden) v.pause(); else if (tabIO) { tabIO.unobserve(v); tabIO.observe(v); }
    });
  });
  document.head.append(el('style', '#exploreRoot video.hx-bgv,.sx-row video.hx-bgv{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit;pointer-events:none;z-index:-2}#exploreRoot .hx-q.hx-pic{isolation:isolate}#exploreRoot .hx-q.hx-pic:after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(rgba(20,4,14,.3),rgba(20,4,14,.45));pointer-events:none}.sx-row .sx-qt video.hx-bgv{z-index:0}'));
  function spot() {
    var bar = document.getElementById('feedBar');
    if (!bar || !(window.HL && HL().meData && HL().meData()) || bar.closest('.hidden') || document.hidden || Date.now() - railAt < 60000) return;
    railAt = Date.now();
    var get = function (p) { return HL().api('/hub/' + p, {}).catch(function () { return {}; }); };
    Promise.all([get('home'), get('events'), get('feed'), get('card-bg')]).then(function (r) {
      var row = el('div', '', null, 'sx-row'), sec = el('section', '', null, 'sx');
      if (railIO) railIO.disconnect();
      function card(cls, kind, title, note, fn, photo, video) {
        var b = el('button', '', fn, 'sx-c ' + cls); b.type = 'button';
        if (video) { photo = photo || poster(video); b.append(sxVideo(video, photo), el('i', '', null, 'sx-sc')); }
        if (photo || video) b.classList.add('sx-p');
        if (photo) b.style.backgroundImage = 'linear-gradient(transparent 58%,rgba(20,8,14,.68)),url("' + encodeURI(photo) + '")';
        b.append(el('small', kind), el('b', title), el('span', note)); row.append(b); return b;
      }
      var pics = r[3].urls || {};
      function sized(url) { return 'url("' + encodeURI(url.replace('/image/upload/', '/image/upload/f_auto,q_auto,w_600/')) + '")'; }
      function qcard(photo, q, line, fn) {   // question card: an uploaded answer photo shows whole; the faint strip covers only the question
        var b = el('button', '', fn, 'sx-c sx-qc'), t = el('div', '', null, 'sx-qt'); b.type = 'button';
        if (photo) t.style.backgroundImage = 'url("' + encodeURI(photo) + '")';
        else {
          if (isVid(pics.question)) { var qv = sxVideo(small(pics.question), poster(pics.question)); qv.className = 'hx-bgv'; t.append(qv); }
          else if (pics.question) { t.style.backgroundImage = 'linear-gradient(transparent 40%,rgba(20,4,14,.6)),' + sized(pics.question); t.classList.add('sx-own'); }
          t.append(el('span', 'Question of the day', null, 'sx-ql'));
        }
        if (photo) { var pic = new Image(); pic.onload = function () { var r = pic.naturalWidth / pic.naturalHeight, wide = Math.min((b.offsetHeight || 320) * r, window.innerWidth * .92); b.style.flex = '0 0 ' + wide + 'px'; b.style.height = b.style.minHeight = wide / r + 'px'; b.style.alignSelf = 'flex-start'; t.style.backgroundSize = 'cover'; }; pic.src = photo; }
        b.setAttribute('aria-label', 'Question of the day: ' + q); b.append(t, el('b', q, null, 'sx-qb')); row.append(b);
        return b;
      }
      var h = r[0], anyNew = false;
      (r[2].items || []).forEach(function (x) {   // newest first, so a new post appears at the left
        var key = (x.g || x.room) + ':' + x.id, fresh = railSeen.size > 0 && !railSeen.has(key), go = function () { if (x.g) open('Groups', function () { chat({ id: x.g, name: x.title }); }); else open('Communities', function () { room(x.room, x.title); }); }, c;
        railSeen.add(key); if (fresh) anyNew = true;
        if (/^q-/.test(x.room || '') && x.kind !== 'video' && x.kind !== 'voice') c = qcard(x.kind === 'photo' ? x.url : '', h.question || x.title, (x.name || '') + (x.text ? ': ' + x.text : ''), go);
        else c = card('sx-p', x.title, x.text || (x.kind === 'voice' ? 'Voice note' : x.kind === 'video' ? 'Video' : 'Photo'), x.name + ' · ♥ ' + (x.likes || 0) + ' · 💬 ' + (x.n || 0), go, x.kind === 'photo' ? x.url : '', x.kind === 'video' && /^https:\/\//.test(x.url) ? x.url : '');
        if (fresh) { c.classList.add('sx-new'); c.append(el('span', 'New', null, 'sx-n')); }
      });
      if (h.question) qcard('', h.question, '', function () { open('Communities', function () { room(h.today, h.question); }); });
      TILES.forEach(function (t, i) { card('sx-t' + i, 'Explore', t[0], t[2], function () { open(t[0]); }).prepend(el('i', '', null, 'fa-solid ' + t[1])); });
      var keys = ['communities', 'events', 'groups', 'trending', 'saved', 'close'];   // the admin's card pictures, under each design
      keys.forEach(function (k, i) { var c = row.querySelector('.sx-t' + i); if (c && pics[k]) { c.classList.add('sx-bg'); c.style.setProperty('--pic', isVid(pics[k]) ? 'url("' + encodeURI(poster(pics[k])) + '")' : sized(pics[k]));
        if (isVid(pics[k])) { var cv = sxVideo(small(pics[k]), poster(pics[k])); cv.className = 'hx-bgv'; c.prepend(cv); } } });
      (r[1].items || []).slice(0, 4).forEach(function (x) { card('sx-e', 'Event', x.text, [new Date(x.at).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }), x.place, x.count + ' going'].filter(Boolean).join(', '), function () { open('Events'); }, x.url); });
      var left = rail ? rail.lastChild.scrollLeft : 0;
      if (rail) rail.remove(); rail = sec; sec.append(el('h3', 'Explore'), row); bar.after(sec); row.scrollLeft = left; if (anyNew && left > 0) setTimeout(function () { row.scrollTo({ left: 0, behavior: 'smooth' }); }, 60);
    });
  }
  // Explore videos play by themselves (muted, looping) while they are on screen, and stop when scrolled away or the app is hidden.
  var railSeen = new Set(), railIO = null, calm = (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || !!(navigator.connection && navigator.connection.saveData);
  function poster(u) { return /\/video\/upload\//.test(u) ? u.replace('/video/upload/', '/video/upload/so_0,w_400,q_auto/').replace(/\.[A-Za-z0-9]+(\?.*)?$/, '.jpg') : ''; }
  function sxVideo(url, thumb) {
    var v = document.createElement('video'); v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.preload = 'none'; v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.src = url; if (thumb) v.poster = thumb;
    if (!calm && 'IntersectionObserver' in window) {
      railIO = railIO || new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting && !document.hidden) { e.target.play().catch(function () {}); } else e.target.pause(); }); }, { threshold: 0.6 });
      railIO.observe(v);
    }
    return v;
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) document.querySelectorAll('.sx-c video').forEach(function (v) { v.pause(); }); });
  document.head.append(el('style', ".sx-qc{padding:0!important;gap:0!important;background:#2a0a1c!important;color:#fff;align-items:stretch!important}.sx-qt{position:absolute;inset:0;background:#4a1230 center/cover}.sx-ql{position:absolute;left:10px;top:10px;background:rgba(20,8,14,.62);color:#f0cf86;border-radius:999px;padding:4px 9px;font:700 9px system-ui;letter-spacing:.14em;text-transform:uppercase}.sx-qb{position:relative;z-index:1;margin-top:auto;width:100%;padding:12px 14px;box-sizing:border-box;display:flex;flex-direction:column;gap:8px;text-align:left;background:rgba(26,6,18,.93);border-top:1px solid #b8893a}.sx-qb b{position:static;color:#fff;font:700 17px/1.25 'Noto Serif',Georgia,serif;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.sx-qa{position:relative;align-self:flex-start;padding:2px 0;border-bottom:1px solid #d8b05a;color:#f0cf86;font:600 10px system-ui;letter-spacing:.16em;text-transform:uppercase}.sx-qa::after{content:' →'}.sx-qa::before{content:'';position:absolute;inset:-10px -8px}.sx-qs{font-size:12px;color:#e8d9c8;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.sx-n{position:absolute;left:12px;top:12px;z-index:2;background:#d8b05a;color:#3b0a24;border-radius:999px;padding:3px 10px;font:700 10px system-ui;letter-spacing:.1em;text-transform:uppercase}.sx-new{animation:sx-in .45s ease-out}@keyframes sx-in{from{opacity:0;transform:translateX(-48px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.sx-new{animation:none}}"));
  document.head.append(el('style', ".hp [hidden]{display:none!important}.hp .hp-body{overflow-x:hidden}.fx-av{background-size:cover;background-position:center}.hp .gp-form{display:flex;gap:8px;align-items:center;margin:4px 0 10px}.hp .gp-form>div{flex:1;display:flex;gap:8px;align-items:center;min-width:0}.hp .gp-pick{flex:none;width:40px;height:40px;min-height:0;padding:0;border-radius:50%;border:1.5px dashed #b8893a;background:#fff center/cover;color:inherit;display:flex;align-items:center;justify-content:center}.hp .gp-n{flex:1;min-width:0;min-height:40px;height:40px;border-radius:999px;padding:0 14px;font-size:14px}.hp .gp-form .hp-q{flex:none;height:40px;min-height:0;padding:0 16px;border-radius:999px;background:#3b0a24;border-color:#3b0a24;color:#fdf8f5;font:600 13px system-ui;margin:0}.hp .gp-row{border:0;border-bottom:1px solid #f3e9d8;border-radius:0;background:transparent;padding:10px 2px;margin:0}.hp .gm-top{position:sticky;top:0;z-index:4;display:flex;align-items:center;gap:10px;padding:8px 0 10px;background:var(--card,#fff);border-bottom:1px solid #ecdcc0}.hp .gm-top .fx-av{width:40px;height:40px;border:2px solid #b8893a}.hp .gm-ttl{flex:1;min-width:0;display:flex;flex-direction:column}.hp .gm-ttl b{font:700 17px 'Noto Serif',Georgia,serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hp .gm-ttl small{font-size:12px;opacity:.7}.hp .gm-back,.hp .gm-more{flex:none;width:40px;height:40px;min-height:0;padding:0;border-radius:50%;border:1px solid #ecdcc0;background:transparent;font-size:20px;line-height:1;color:inherit}.hp .gm-back{border:0;font-size:26px;width:32px}.hp .gm-menu{position:absolute;right:0;top:100%;z-index:6;width:200px;display:flex;flex-direction:column;padding:6px;background:#fff;border:1px solid #ecdcc0;border-radius:14px;box-shadow:0 12px 28px -10px rgba(59,10,36,.4)}.hp .gm-menu button{min-height:44px;text-align:left;border:0;background:transparent;padding:0 12px;font:inherit;color:inherit;opacity:1}.hp .gm-menu .hp-sure{color:#b91c1c}.hp .gm-line{display:flex;gap:8px;align-items:flex-end}.hp .gm-line textarea{flex:1;min-width:0;min-height:40px;max-height:120px;border-radius:20px;padding:9px 14px;resize:none}.hp .gm-plus,.hp .gm-send{flex:none;width:40px;height:40px;min-height:0;padding:0;border-radius:50%;font-size:18px;line-height:1}.hp .gm-plus{border:1px solid #ecdcc0;background:transparent;color:inherit}.hp .gm-send{border:0;background:#9b1150;color:#fff}.hp .gm-pop{margin-bottom:8px;padding:8px;border:1px solid #ecdcc0;border-radius:14px;background:#fff;box-shadow:0 10px 24px -12px rgba(59,10,36,.4);display:flex;flex-direction:column;gap:8px}.hp .hp-c.gm{max-width:88%;margin:8px 0;padding:8px 12px;border:0;border-radius:16px 16px 16px 4px;background:#f7f1ea}.hp .hp-c.gm.gm-me{margin-left:auto;border-radius:16px 16px 4px 16px;background:#fce7f3}.hp .gm header .fx-av{width:24px;height:24px;font-size:11px}.hp .fr-n{display:inline-block;background:#fce7f3;color:#8f1347;border-radius:999px;padding:3px 12px;font:700 12px system-ui;margin:4px 0 10px}.hp .fr-row{display:flex;align-items:center;gap:12px;padding:8px 0;min-height:60px}.hp .fr-row b{flex:1;font-size:16px;min-width:0}.hp .fr-row .fx-av{width:44px;height:44px;border:2px solid #b8893a}.hp .fr-b{position:relative;flex:none;height:32px;min-height:0;padding:0 16px;border-radius:999px;border:1px solid #b8893a;background:transparent;color:inherit;font:600 12px system-ui;letter-spacing:.08em;text-transform:uppercase}.hp .fr-b::before{content:'';position:absolute;inset:-8px -4px}.hp .fr-row.on .fr-b{background:#3b0a24;border-color:#3b0a24;color:#fdf8f5}"));
  setInterval(spot, 2000);
  setTimeout(function () { document.head.append(el('style', '.sx-row .sx-qc{flex-basis:200px;position:relative}.sx-row .sx-qt{background-size:contain;background-repeat:no-repeat;background-position:center}.sx-row .sx-qt.sx-own{background-size:cover}.sx-row .sx-qb{position:relative;z-index:1;margin:auto auto 8px;width:auto;max-width:calc(100% - 16px);box-sizing:border-box;padding:6px 10px;border:0;border-radius:8px;background:rgba(255,255,255,.65);color:#3b0a24;font:700 14px/1.3 "Noto Serif",Georgia,serif;text-align:center;display:block}.sx-row .sx-bg{position:relative;isolation:isolate}.sx-row .sx-bg:before,.sx-row .sx-bg:after{content:"";position:absolute;inset:0;pointer-events:none}.sx-row .sx-bg:before{z-index:-2;background:var(--pic) center/cover}.sx-row .sx-bg:after{z-index:-1;background:var(--card,#fff);opacity:.8}.sx-row .sx-t1.sx-bg:after{background:#8f1248}.sx-row .sx-t3.sx-bg:after{background:#f1d48c}.sx-row .sx-c.sx-bg{justify-content:flex-end}.sx-row .sx-c.sx-bg:after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(transparent 45%,rgba(20,4,14,.65))!important;opacity:1!important}.sx-row .sx-c.sx-bg i{position:absolute;top:8px;left:8px;width:32px;height:32px;margin:0;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(36,6,26,.72);border:1px solid #d9b87a;color:#f4dca6!important;font-size:14px!important}.sx-row .sx-c.sx-bg b,.sx-row .sx-c.sx-bg small,.sx-row .sx-c.sx-bg span{color:rgba(255,255,255,.84)!important;text-shadow:0 1px 3px rgba(0,0,0,.65)}.sx-row .sx-c.sx-bg>small{display:none}')); }, 0);
  document.head.append(el('style', ".sx h3{margin:14px 16px 10px;font:700 19px 'Noto Serif',Georgia,serif}.sx-row,.tr-row{display:flex;gap:12px;overflow-x:auto;padding:0 14px 8px;scroll-snap-type:x proximity;scrollbar-width:none}.sx-c{flex:0 0 164px;height:212px;scroll-snap-align:start;display:flex;flex-direction:column;align-items:flex-start;gap:7px;padding:15px;text-align:left;border-radius:22px;border:1px solid rgba(201,162,77,.55);background:var(--card,#fff) center/cover;color:var(--ink,#3b0a24);overflow:hidden}.sx-c i{font-size:26px;color:#be185d}.sx-c small{font-size:11px;font-weight:700;opacity:.7}.sx-c b{margin-top:auto;font:700 16px/1.3 'Noto Serif',Georgia,serif;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}.sx-c span{font-size:12px;opacity:.75}.sx-c video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit}.sx-c{position:relative}.sx-sc{position:absolute;left:0;right:0;bottom:0;height:45%;background:linear-gradient(transparent,rgba(20,8,14,.7))}.sx-c>small,.sx-c>b,.sx-c>span{position:relative;z-index:1}.sx-c.sx-p small,.sx-c.sx-p b,.sx-c.sx-p span{color:#fff;opacity:1;text-shadow:0 1px 4px rgba(0,0,0,.85),0 0 10px rgba(0,0,0,.45)}.sx-q,.sx-p{background-color:#2e081c;color:#fff}.sx-t1,.sx-e{background-color:#8f1248;color:#fff}.sx-t1 i,.sx-e i{color:#f1d48c}.sx-t2,.sx-t5{background-image:linear-gradient(160deg,rgba(201,162,77,.3),transparent)}.sx-t3{background-color:#f1d48c;color:#2e081c}.sx-t0,.sx-t4{background-image:linear-gradient(200deg,rgba(190,24,93,.18),transparent)}"));
  document.head.append(el('style', ".fx-tag{color:#be185d;font-weight:700}.fx-bar{display:flex}.hp .fx-bar button{min-width:38px;padding:5px;font-family:Georgia,serif;font-weight:700}.fx-av{flex:none;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:50%;background:#8f1248 center/cover;color:#f1d48c;font-weight:700}.tr-row{padding:2px 0 14px}.hp .tr-card{flex:0 0 172px;height:132px;margin:0;scroll-snap-align:start;display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-start;text-align:left;border-radius:20px;background:#2e081c;color:#fff}.hp .tr-1{background:#8f1248}.hp .tr-2{background:#4a1942}.tr-card i{margin-bottom:auto;font:italic 700 30px Georgia,serif;color:#f1d48c}.tr-card b{max-width:100%;overflow:hidden;text-overflow:ellipsis}.tr-card small{opacity:.75}.hp .tr-card[aria-pressed=true]{outline:2px solid #c9a24d;outline-offset:-5px}.tr-post{padding:16px 4px;border-bottom:1px solid rgba(201,162,77,.3);white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}.tr-post header,.gm header,.gm-top,.fr-row,.gm-line{display:flex;align-items:center;gap:10px}.tr-post header{margin-bottom:8px}.fr-n{display:block;color:#be185d}.fr-row{padding:10px;border-radius:18px}.fr-row[hidden]{display:none}.fr-row.on{background:rgba(201,162,77,.13)}.fr-row>b{flex:1;min-width:0}.hp .fr-b{border-radius:99px;min-width:92px}.hp .fr-b[aria-pressed=true]{background:#8f1248;color:#f1d48c}.gm-top h3{flex:1;margin:0;font:700 18px 'Noto Serif',Georgia,serif}.hp .gm{margin:10px 28px 10px 0;border-radius:6px 20px 20px 20px;background:rgba(201,162,77,.09)}.hp .gm-me{margin:10px 0 10px 28px;border-radius:20px 6px 20px 20px;background:rgba(190,24,93,.09);border-color:rgba(190,24,93,.25)}.gm header{margin-bottom:8px}.gm header .fx-av{width:30px;height:30px;font-size:13px}.gm header small{margin-left:auto}.gm>button,.gm .hp-act button{border:0;font-size:12px;opacity:.6}.gm-dock{position:sticky;bottom:-24px;margin:0 -14px -24px;padding:8px 14px 14px;background:var(--card,#fff);border-top:1px solid rgba(201,162,77,.4)}.hp .gm-line textarea{flex:1;min-width:0;margin:4px 0;resize:none;border-radius:22px}.hp .gm-line button{border-radius:99px;background:#8f1248;color:#fff}.gm-dock .hp-tools{margin:0}"));
  // Ask members who never chose topics, once per visit (and not again for 3 days if they close it).
  var asked = false;
  setTimeout(function ask() {
    if (asked) return;
    if (!(window.HL && HL().meData && HL().meData()) || document.getElementById('hlModeSheet') || (box && box.isConnected)) return setTimeout(ask, 5000);
    asked = true;
    try { if (Date.now() - (+localStorage.getItem('hl_topics_later') || 0) < 3 * 864e5) return; } catch (e) {}
    HL().api('/hub/topics', {}).then(function (r) {
      if (r.chosen || (box && box.isConnected)) return;
      try { localStorage.setItem('hl_topics_later', String(Date.now())); } catch (e) {}
      open('Communities');
    }).catch(function () {});
  }, 15000);
  // ask the server first; if it fails or has nobody, pick from the members the app has loaded (retrying while they load)
  function suggest(body, tries) {
    var local = function () {
      return Promise.resolve(window.HLSuggest ? window.HLSuggest() : []).then(function (u) {
        if (u.length || (tries || 0) >= 4) return { users: u };
        return new Promise(function (ok) { setTimeout(ok, 3000); }).then(function () { return suggest(body, (tries || 0) + 1); });
      });
    };
    return HL().api('/social/suggested-follows', body).then(function (r) { return r.users && r.users.length ? r : local(); }, function (e) { console.warn('suggested', e); return local().then(function (r) { r.why = (e && e.message) || 'no connection'; return r; }); });
  }
  // Explore always says something here: the cards, or why there are none, with a way to try again
  var PEOPLE_ICON = '<svg width="76" height="76" viewBox="0 0 76 76" fill="none" aria-hidden="true"><circle cx="38" cy="38" r="36" stroke="#b8893a" stroke-width="1.5"/><circle cx="38" cy="38" r="30" stroke="#b8893a" stroke-width=".7"/><g stroke="#8f1248" stroke-width="2.2"><circle cx="31" cy="31" r="7"/><path d="M18 53c2-16 24-16 26 0M46 26a6 6 0 0 1 0 12M49 41c6 2 9 6 10 11"/></g></svg>';
  function showSuggested(here) {
    var box = el('section', '', null, 'hs hs-state'), load = el('div', '', null, 'hs-orbit');
    load.append(el('i', '', null, 'hs-sh'), el('i', '', null, 'hs-sh'), el('i', '', null, 'hs-sh'));
    box.setAttribute('aria-live', 'polite');
    box.append(load, el('h3', 'Finding people for you'), el('p', 'Looking at your interests and communities.'), el('i', '', null, 'hs-sh hs-line')); here.append(box);
    suggest({}).then(function (r) {
      if (r.users && r.users.length) return box.replaceWith(people(r.users).sec);
      state(!!r.why);
    }).catch(function (e) { console.warn('suggested', e); state(true); });
    function state(failed) {
      var acts = el('div', '', null, 'hs-acts'), again = el('button', 'Try again', function () { box.remove(); showSuggested(here); }, failed ? 'hs-main' : 'hs-alt');
      box.textContent = '';
      if (!failed) { var art = el('span'); art.innerHTML = PEOPLE_ICON; box.append(art); acts.append(el('button', 'Explore communities', function () { open('Communities'); }, 'hs-main')); }
      acts.append(again);
      box.append(el('h3', failed ? 'Suggestions didn’t load' : 'You’re all caught up'), el('p', failed ? 'Check your connection, then try again.' : 'No new people to suggest right now. New members will show up here.'), acts);
    }
  }
  function icon(n) { var i = el('i', '', null, 'fa-solid fa-' + n); i.setAttribute('aria-hidden', 'true'); return i; }
  function people(users) {
    var sec = el('section', '', null, 'hs'), row = el('div', '', null, 'hs-row');
    users.forEach(function (u) {
      var c = el('div', '', null, 'hs-card'); c.dataset.id = u.id; var ph = el('div', '', null, 'hs-ph'), on = false, list = (u.photos && u.photos.length ? u.photos : [u.photo]).filter(Boolean), k = 0;
      // photos sit side by side: swipe to see them; they also play by themselves, pausing while the person touches them
      var strip = el('div', '', null, 'hs-strip'), dots, held = 0; ph.append(strip);
      function mark() {
        if (!dots || !strip.clientWidth) return;
        k = Math.max(0, Math.min(dots.children.length - 1, Math.round(strip.scrollLeft / strip.clientWidth)));
        [].forEach.call(dots.children, function (d, i) { d.className = i === k ? 'on' : ''; });
      }
      function fill(list) {
      strip.textContent = ''; if (dots) { dots.remove(); dots = null; }
      list.forEach(function (p, i) {
        var img = el('img'), fast = String(p).replace('/image/upload/', '/image/upload/f_auto,q_auto,w_800/'), retried = fast === p;
        img.alt = u.name + (list.length > 1 ? ', photo ' + (i + 1) : ''); img.loading = 'lazy';
        img.onerror = function () {   // optimised copy failed: try the original; if that fails too, drop this photo and its dot
          if (!retried) { retried = true; img.src = p; return; }
          img.remove(); if (dots && dots.lastChild) dots.lastChild.remove(); mark();
        };
        img.src = fast; strip.append(img);
      });
      if (list.length > 1) { dots = el('div', '', null, 'hs-dots'); list.forEach(function () { dots.append(el('i')); }); dots.children[0].className = 'on'; ph.append(dots); }
      }
      fill(list);
      // only one photo from the server: look up the rest of this member's photos
      if (list.length < 2 && window.HLPhotos) window.HLPhotos(u.id).then(function (all) { if (all.length > 1) fill(all); }).catch(function (e) { console.warn('member photos', e); });
      strip.addEventListener('scroll', mark, { passive: true });
      ['pointerdown', 'touchstart', 'touchmove', 'touchend', 'wheel'].forEach(function (n) { strip.addEventListener(n, function () { held = Date.now(); }, { passive: true }); });
      if (!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
        var was = false, tm = setInterval(function () {
          if (!c.isConnected) { if (was && c.closest('.hs-full')) clearInterval(tm); return; }
          was = true;
          if (document.hidden || strip.children.length < 2 || Date.now() - held < 5000) return;   // waits 5s after a touch, then carries on
          strip.scrollTo({ left: ((k + 1) % strip.children.length) * strip.clientWidth, behavior: 'smooth' });
        }, 3200 + Math.floor(Math.random() * 800));
      }
      var follow = el('button', 'Follow', function () {
        if (on && !follow.dataset.sure) {   // unfollowing takes a second tap
          follow.dataset.sure = '1'; follow.textContent = 'Tap to unfollow';
          setTimeout(function () { if (follow.dataset.sure) { delete follow.dataset.sure; paint(); } }, 3000); return;
        }
        delete follow.dataset.sure; follow.disabled = true;
        HL().api('/social/follow', { targetId: u.id, follow: !on }).then(function (j) {
          if (j.following !== on && c.followers != null) stFr.textContent = c.followers += j.following ? 1 : -1;
          on = j.following; paint();
        }).catch(function (e) { paint(); HL().toast((e && e.message) || 'Could not update'); }).then(function () { follow.disabled = false; });
      }, 'hs-f');
      function paint() { follow.textContent = on ? '✓ Following' : 'Follow'; follow.classList.toggle('on', on); follow.setAttribute('aria-pressed', on); }
      var no = el('button', 'Not interested', function () {
        no.disabled = true;
        HL().api('/social/not-interested', { id: u.id }).then(function () {
          var gone = el('div', '', null, 'hs-card hs-gone'), undo = el('button', 'Undo', function () {
            undo.disabled = true;
            HL().api('/social/not-interested', { id: u.id, undo: true }).then(function () { gone.replaceWith(c); no.disabled = false; }).catch(function () { undo.disabled = false; HL().toast('Could not undo'); });
          }, 'hs-no');
          gone.append(el('small', 'You won’t see ' + u.name + ' here again'), undo); c.replaceWith(gone);
        }).catch(function (e) { no.disabled = false; HL().toast((e && e.message) || 'Could not save'); });
      }, 'hs-no');
      function profile() { if (window.openProfile) window.openProfile(u.id); }
      strip.addEventListener('click', profile);
      var nm = el('div', '', null, 'hs-nm'), who = el('button', u.name, profile, 'hs-go'); who.type = 'button'; nm.append(who); if (u.verified) { var sl = el('span', '✓', null, 'hs-sl'); sl.setAttribute('title', 'Verified'); nm.append(sl); }
      var line = u.shared ? u.shared + (u.shared === 1 ? ' shared interest' : ' shared interests') : u.active ? 'Active today' : (u.city || '\u00a0');
      var meta = el('small', '', null, 'hs-meta'), city = el('span', u.city || 'Location not set'); meta.append(icon('location-dot'), city);
      var stats = el('div', '', null, 'hs-st');
      function num(v) { return v == null ? '–' : v; }
      function stat(v, label) { var d = el('div'), n = el('b', num(v)); d.append(n, el('span', label)); stats.append(d); return n; }
      var stFr = stat(u.followers, 'Followers'); stat(u.following, 'Following'); var stPo = stat(u.posts, 'Posts'); c.followers = u.followers;
      var acts = el('div', '', null, 'hs-row2'); acts.append(follow, el('button', 'View profile', profile, 'hs-vp'));
      c.append(ph, nm, meta, stats, acts, no); row.append(c);
      c.fill = function (info) { if (!u.city && info.city) city.textContent = info.city; if (u.posts == null) stPo.textContent = info.posts; };
    });
    var cards = [].slice.call(row.children);
    HL().api('/social/card-info', { ids: users.map(function (u) { return u.id; }) }).then(function (r) {
      var skip = new Set(r.hidden);
      cards.forEach(function (c) { if (skip.has(c.dataset.id)) c.remove(); else if (r.cards[c.dataset.id]) c.fill(r.cards[c.dataset.id]); });
      if (!row.children.length) sec.remove();
    }).catch(function (e) { console.warn('card info', e); });
    var hd = el('div', '', null, 'hs-hd'); hd.append(el('h3', 'Suggested for you')); sec.append(hd, row);
    // the cards slide along by themselves, one at a time, then start again; a touch pauses them for 5 seconds
    if (!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      var held = 0, seen = false;
      ['pointerdown', 'touchstart', 'touchmove', 'touchend', 'wheel', 'focusin'].forEach(function (n) { row.addEventListener(n, function () { held = Date.now(); }, { passive: true }); });
      var slide = setInterval(function () {
        if (!sec.isConnected) { if (seen && sec.closest('.hs-full')) clearInterval(slide); return; }
        seen = true;
        var box = row.getBoundingClientRect(), cards = row.children, at = row.scrollLeft;
        if (document.hidden || Date.now() - held < 5000 || !box.width || box.bottom < 0 || box.top > window.innerHeight) return;   // only while on screen
        if (cards.length < 2 || row.scrollWidth <= row.clientWidth + 4) return;   // nothing to slide (the See all grid)
        var next = [].find.call(cards, function (c) { return c.offsetLeft - cards[0].offsetLeft > at + 8; });
        row.scrollTo({ left: !next || at + row.clientWidth >= row.scrollWidth - 4 ? 0 : next.offsetLeft - cards[0].offsetLeft, behavior: 'smooth' });
      }, 4500);
    }
    var all = el('button', 'See all', function () { seeAll(all); }, 'hs-all-b'); hd.append(all);
    return { sec: sec, row: row };
  }
  function seeAll(btn) {
    btn.disabled = true;
    suggest({ all: true }).then(function (r) {
      if (!r.users || !r.users.length) return HL().toast('No more suggestions right now');
      var w = el('div', '', null, 'hs-full'), made = people(r.users), back = el('button', '‹ Back', close, 'hs-back');
      function close() { w.remove(); document.removeEventListener('keydown', esc); }
      function esc(e) { if (e.key === 'Escape') close(); }
      w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', 'Suggested for you');
      w.addEventListener('click', function (e) { if (e.target.closest('.hs-go, .hs-strip')) close(); });   // runs after the profile opens, so it is not hidden behind this screen
      document.addEventListener('keydown', esc); w.append(back, made.sec); document.body.append(w); back.focus();
    }).catch(function (e) { HL().toast((e && e.message) || 'Could not load suggestions'); }).then(function () { btn.disabled = false; });
  }
  document.head.append(el('style', '.hs{position:relative}.hs .hs-all-b{position:absolute;top:14px;right:14px;min-height:40px;padding:0 14px;border:1px solid #e0c68f;border-radius:99px;background:#fff;color:#3b0a24;font:600 13px system-ui}.hs-full{position:fixed;inset:0;z-index:99991;overflow-y:auto;background:#fffaf2;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)}.hs-full .hs-back{min-height:44px;margin:8px 12px 0;padding:0 16px;border:0;background:none;color:#3b0a24;font:600 15px system-ui}.hs-full .hs{padding:14px 10px;margin:0 auto;max-width:760px;border:0;box-shadow:none}.hs-full .hs-all-b{display:none}.hs-full .hs-row{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));overflow:visible}.hs-full .hs .hs-ph{height:220px}.hs-full .hs .hs-card{min-width:0}.hs-full .hs-act{flex-wrap:wrap}'));
  var sugDone = false;
  function suggestions() {
    var bar = document.getElementById('feedBar');
    if (sugDone || !bar || !(window.HL && HL().meData && HL().meData()) || bar.closest('.hidden')) return;
    sugDone = true;
    suggest({}).then(function (r) {
      if (!r.users || !r.users.length) return;
      var made = people(r.users), sec = made.sec, row = made.row;
      var list = document.getElementById('feedList');
      function place() { if (sec.isConnected || !row.children.length) return; var posts = list.querySelectorAll('.fd-card'), at = posts[2] || posts[posts.length - 1]; if (at) at.after(sec); else list.append(sec); }
      new MutationObserver(place).observe(list, { childList: true }); place();
    }).catch(function () { sugDone = false; });
  }
  document.head.append(el('style', ".hs{margin:18px 12px;padding:18px 14px;border-radius:26px;border:1px solid #ecdcc0;background:#fffaf2;box-shadow:0 10px 30px -16px rgba(59,10,36,.25)}.hs .hs-eye{font:700 10px system-ui;letter-spacing:.2em;text-transform:uppercase;color:#7a5a1a}.hs h3{margin:4px 0 8px;font:700 24px 'Noto Serif',Georgia,serif;color:#3b0a24}.hs-rule{height:1px;margin-bottom:14px;background:linear-gradient(90deg,#b8893a,transparent)}.hs-row{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding-bottom:6px}.hs .hs-card{position:relative;flex:0 0 170px;height:auto;scroll-snap-align:start;display:flex;flex-direction:column;gap:8px;padding:8px;background:#fff;border:1px solid #e8d9b8;border-radius:22px;overflow:visible;box-shadow:0 10px 24px -14px rgba(59,10,36,.35);color:#3b0a24}.hs .hs-card::after{display:none}.hs .hs-ph{position:relative;height:300px;border-radius:15px;overflow:hidden;background:#efe3d2}.hs .hs-ph::after{content:'';position:absolute;inset:0;border-radius:15px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.4);pointer-events:none}.hs .hs-card img{position:static;width:100%;height:100%;object-fit:cover;display:block;transition:opacity .22s}.hs .hs-x{position:absolute;top:8px;right:8px;width:28px;height:28px;border:0;border-radius:50%;background:rgba(20,8,14,.45);color:#fff;font-size:16px;line-height:1}.hs .hs-x::before{content:'';position:absolute;inset:-8px}.hs-dots{display:flex;gap:4px;justify-content:center;margin-top:-2px}.hs-dots i{width:5px;height:5px;border-radius:3px;background:#e3d3b0;transition:width .25s,background .25s}.hs-dots i.on{width:14px;background:#d8b05a}.hs-nm{display:flex;gap:6px;align-items:center;justify-content:center;padding:0 4px;min-width:0}.hs .hs-card b{position:static;color:#3b0a24;font:700 18px 'Noto Serif',Georgia,serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hs-sl{flex:none;width:16px;height:16px;border-radius:50%;background:#d8b05a;color:#3b0a24;font-size:10px;font-weight:700;display:flex;align-items:center;justify-content:center}.hs .hs-card small{position:static;display:block;text-align:center;color:#8a6a7c;font:600 10px system-ui;letter-spacing:.16em;text-transform:uppercase;opacity:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hs .hs-f{position:relative;left:auto;right:auto;bottom:auto;align-self:center;height:32px;min-height:0;padding:0 22px;margin:2px 0 4px;border:1px solid #3b0a24;border-radius:999px;background:#3b0a24;color:#fdf8f5;font:600 11px system-ui;letter-spacing:.14em;text-transform:uppercase;transition:background .2s,color .2s,border-color .2s}.hs .hs-f::before{content:'';position:absolute;inset:-6px -8px}.hs .hs-f.on{background:transparent;border-color:#b8893a;color:#3b0a24}.hs .hs-f:disabled{opacity:.6}.hs .hs-f:focus-visible,.hs .hs-x:focus-visible{outline:2px solid #b8893a;outline-offset:2px}"));
  setInterval(suggestions, 3000);
  setTimeout(function () { document.head.append(el('style', '.hs .hs-row .hs-ph{height:333px!important}.hs-full .hs .hs-row .hs-ph{height:220px!important}.hs-card .hs-nm{justify-content:center}.hs-meta{display:flex;flex-wrap:wrap;justify-content:center;gap:2px 12px;font-size:12px;line-height:16px;color:#7d5c6d}.hs-meta i{margin-right:4px;color:#be185d}.hs-st{display:grid;grid-template-columns:repeat(3,1fr);background:#fffaf0;border:1px solid #f0e2c6;border-radius:12px;padding:5px 0;text-align:center}.hs-st div+div{border-left:1px solid #f0e2c6}.hs-st b{display:block;font:700 15px/18px Georgia,serif}.hs-st span{font-size:11px;color:#7d5c6d}.hs-st i{margin-right:3px;color:#b8893a}.hs-row2{display:flex;gap:6px}.hs-row2 .hs-f{flex:1;margin:0;min-height:44px}.hs-no{min-height:44px;padding:0 12px;border:1px solid #e0c68f;border-radius:99px;background:#fff;color:#3b0a24;font:600 12px system-ui}.hs-card.hs-gone{justify-content:center;align-items:center;text-align:center}.hs{padding:10px 6px!important}.hs .hs-hd{margin:0 4px 8px}.hs .hs-hd h3{font-size:18px}.hs .hs-hd .hs-all-b{min-height:34px;padding:0 12px}.hs .hs-row{gap:8px}.hs .hs-row .hs-card{flex:0 0 228px!important;gap:5px;padding:5px;border-radius:16px}.hs .hs-row .hs-ph{height:210px!important}.hs-full .hs .hs-row .hs-ph{height:170px!important}.hs-card .hs-nm,.hs-card .hs-go{font-size:15px;line-height:18px}.hs-meta{font-size:11px;line-height:14px;gap:0 8px}.hs-st{padding:3px 0;border-radius:10px}.hs-st b{font-size:13px;line-height:15px}.hs-st span{font-size:10px;line-height:12px}.hs-st i{display:none}.hs .hs-card .hs-row2 .hs-f{min-height:36px!important;height:36px;padding:0 6px;font-size:11px;letter-spacing:.04em}.hs .hs-card .hs-no{min-height:36px;padding:0 8px;font-size:11px}.hs-card .hs-nm,.hs-card .hs-go{font:700 16px/20px \'Noto Serif\',Georgia,serif;color:#3b0a24}.hs .hs-card .hs-meta{font-size:12px;line-height:15px;margin-top:-3px}.hs .hs-card .hs-st{background:none;border:0;border-top:1px solid #f0e2c6;border-radius:0;margin:1px 8px 0;padding:6px 0 1px}.hs .hs-card .hs-st div+div{border:0}.hs .hs-card .hs-st b{font:700 14px/17px system-ui}.hs .hs-card .hs-st span{font-size:11px;line-height:14px}.hs .hs-card .hs-row2 .hs-f,.hs-vp{flex:1;min-height:36px;height:36px;margin:0;padding:0 4px;border:1px solid #b8893a;border-radius:99px;font:700 12px system-ui!important;letter-spacing:0!important;text-transform:none}.hs-vp{background:#fff;color:#3b0a24}.hs .hs-card .hs-row2 .hs-f{background:linear-gradient(135deg,#5a1238,#2f0a20);color:#fff}.hs .hs-card .hs-no{border:0;background:none;min-height:32px;color:#7d5c6d;font:500 12px system-ui}')); }, 0);
  document.head.append(el('style', '[data-hub][aria-pressed="true"]{color:#be185d!important}'));
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-hub]'); if (!b || b.disabled) return;
    b.disabled = true;
    call(b.dataset.hub, { owner: b.dataset.o, id: b.dataset.id }).then(function (r) {
      b.setAttribute('aria-pressed', r.on);
      HL().toast(b.dataset.hub === 'repost' ? (r.on ? 'Reposted to your followers' : 'Repost removed') : (r.on ? 'Saved' : 'Removed from saved'));
    }).catch(function () {}).then(function () { b.disabled = false; });
  });
})();// floating post button: one even ring, photo centred inside it, plus badge on the corner
document.head.appendChild(document.createElement('style')).textContent = '.pcd-fabwrap .pcd-fab{position:relative!important;width:60px!important;height:60px!important;min-width:60px;padding:0!important;margin-top:-60px!important;border-radius:50%!important;border:2px solid #d8b05a!important;background:#3b0a24!important;overflow:visible!important;display:block!important}.pcd-fabwrap .pcd-fab::after{content:none!important}.pcd-fabwrap .pcd-fab .pcd-avimg{position:absolute!important;top:3px!important;left:3px!important;right:auto!important;bottom:auto!important;width:50px!important;height:50px!important;margin:0!important;border-radius:50%!important}.pcd-fabwrap .pcd-fab .pcd-badge{position:absolute!important;right:-2px!important;bottom:-2px!important;width:22px!important;height:22px!important;z-index:1}';

// line icons in place of emojis (buttons and labels only, never what people typed), and the approved layout
(function () {
  var D = { '🎙': 'M12 2.5a4 4 0 0 0-4 4v4a4 4 0 0 0 8 0v-4a4 4 0 0 0-4-4zM8 6.5h3M8 9.5h3M16 6.5h-3M16 9.5h-3M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8 21h8', '📷': 'M4 7h4l1.5-2h5L16 7h4v12H4zM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
    '📊': 'M5 20V11M12 20V4M19 20v-6', '💬': 'M4 5h16v11H9l-5 4z', '↗': 'M12 15V4M8 8l4-4 4 4M5 12v8h14v-8', '❤': 'M12 20s-8-4.8-8-11a4.3 4.3 0 0 1 8-2.3A4.3 4.3 0 0 1 20 9c0 6.2-8 11-8 11z',
    '😂': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM7.500 14h9c-1.500 4-7.500 4-9 0zM8 9.500l2-1M16 9.500l-2-1', '👍': 'M7 11v9H4v-9zM7 11l4-7c2 0 3 1 2 5h6l-2 11H7', '🔥': 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 0 2 1 3 2 3 1-3 0-5 1-8z',
    '📍': 'M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11zM12 8v4', '✓': 'M5 12l5 5 9-10', '➤': 'M4 12l16-8-6 16-3-6z', '⏹': 'M7 7h10v10H7z' };
  D['♥'] = D['♡'] = D['❤']; var re = /(🎙|📷|📊|💬|↗|❤|♥|♡|😂|👍|🔥|📍|✓|➤|⏹)\uFE0F?/u;
  function fix(n) {
    var p = n.parentElement; if (!p || !p.closest('.hp,.sx') || !p.closest('button,small,.sx-c') || p.closest('.hp-t,textarea')) return;
    var parts = n.nodeValue.split(new RegExp(re.source, 'gu')); if (parts.length < 2) return;
    var f = document.createDocumentFragment();
    parts.forEach(function (t, i) { if (!(i % 2)) return f.append(t);
      var v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), a = { viewBox: '0 0 24 24', width: '1.25em', height: '1.25em', fill: t === '♥' ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', role: 'img', 'aria-label': { '🎙': 'Voice', '📷': 'Photo', '📊': 'Poll', '💬': 'Comments', '↗': 'Share', '😂': 'Laugh', '👍': 'Like', '🔥': 'Fire', '📍': 'Place', '✓': 'Yes', '➤': 'Send', '⏹': 'Stop' }[t] || 'Love' };
      Object.keys(a).forEach(function (k) { v.setAttribute(k, a[k]); }); v.style.verticalAlign = '-.25em'; v.style.display = 'inline-block';
      var path = document.createElementNS(v.namespaceURI, 'path'); path.setAttribute('d', D[t]); v.append(path); f.append(v); });
    n.replaceWith(f);
  }
  function walk(x) { if (x.nodeType === 3) return fix(x); var w = document.createTreeWalker(x, 4), l = []; while (w.nextNode()) l.push(w.currentNode); l.forEach(fix); }
  new MutationObserver(function (m) { m.forEach(function (r) { if (r.type === 'characterData') fix(r.target); else r.addedNodes.forEach(walk); }); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  setTimeout(function () { document.head.appendChild(document.createElement('style')).textContent =
    '.hp .gm,.hp .gm.gm-me{width:calc(100% - 52px)!important;max-width:none!important;box-sizing:border-box}.hp .gm .hp-m:not(audio){width:100%!important;height:320px;object-fit:cover}.hp .gm .gm-strip{width:100%}' +
    '.hp .gm-pop:not([hidden]){display:grid!important;grid-template-columns:repeat(3,1fr);gap:8px}.gm-pop .hp-tools{display:contents}.gm-pop>:not(.hp-tools):not(button){grid-column:1/-1;order:2}.hp .gm-pop button{width:100%;margin:0}' +
    '.hp .cm-qotd{background:#3b0a24!important;color:#fff!important;height:auto;border-radius:22px;padding:18px;text-align:left;white-space:normal;font:700 18px "Noto Serif",Georgia,serif;border:1px solid #b8893a}' +
    '.cm-room{display:flex;align-items:center;gap:12px;padding:11px 12px;margin:10px 0;background:#fff;color:#3b0a24;border:1px solid #ecdcc0;border-radius:20px;box-shadow:0 8px 22px -14px rgba(59,10,36,.35)}.cm-ic{flex:none;width:46px;height:46px;border-radius:14px;background:#8f1248;color:#f4dca6;display:flex;align-items:center;justify-content:center;font:700 19px "Noto Serif",Georgia,serif}' +
    '.hp .cm-room .cm-go{flex:1!important;min-width:0;height:auto;margin:0;padding:0;border:0;background:none;color:#3b0a24;text-align:left}.cm-go b{display:block;font:700 16px "Noto Serif",Georgia,serif}.cm-go small{display:block;opacity:.7}.hp .cm-room>button:last-child{width:auto!important;flex:none;margin:0}' +
    '.cm-compose,.hp .cm-post{background:#fff;color:#3b0a24;border:1px solid #ecdcc0;border-radius:20px;padding:14px;margin:0 0 12px;box-shadow:0 8px 22px -14px rgba(59,10,36,.35)}.cm-compose{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.cm-compose>*{flex:1 1 100%}.cm-compose textarea{width:100%;box-sizing:border-box;border-radius:16px;resize:none}.cm-compose .hp-tools{flex:1 1 100%;margin:0;display:flex;flex-wrap:wrap;gap:8px}.hp .cm-compose .cm-post-btn{flex:none;width:auto;height:42px;margin:0 0 0 auto;padding:0 24px;background:#8f1248;border-color:#8f1248;color:#fff}' +
    '.cm-who{display:flex;gap:10px;align-items:center;margin-bottom:8px}.cm-who b,.cm-who small{display:block}.cm-who small{opacity:.65;font-size:12px}.hp .cm-post .hp-m:not(audio){width:100%;border-radius:14px;max-height:420px;object-fit:cover}' +
    '.sx-row{padding-left:16px!important;scroll-padding-left:16px}'; }, 0);
  // added last (and after the delayed sheets) so these win
  setTimeout(function () { document.head.append(Object.assign(document.createElement('style'), { textContent: "@keyframes hs-sh{from{background-position:120% 0}to{background-position:-120% 0}}.hs-sh{display:block;background:linear-gradient(100deg,#f8e6ee 30%,#fff8e8 50%,#f8e6ee 70%);background-size:220% 100%;animation:hs-sh 1.4s linear infinite}.hs.hs-state{display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center}.hs.hs-state h3{margin:0;font-size:18px}.hs-state p{margin:0;font-size:13px;line-height:1.45;color:#70505f}.hs-orbit{display:flex;align-items:center;gap:10px}.hs-orbit i{width:40px;height:40px;border-radius:50%;border:2px solid #e8d3a6}.hs-orbit i:nth-child(2){width:52px;height:52px}.hs-line{width:70%;height:8px;border-radius:4px}.hs-acts{display:flex;gap:8px;width:100%}.hs-acts button{flex:1;min-height:44px;border-radius:99px;font-weight:700}.hs-acts .hs-main{border:1px solid #3b0a24;background:#3b0a24;color:#fff}.hs .hs-row .hs-card{flex:0 0 148px;gap:6px;padding:8px;border-radius:18px}.hs .hs-row .hs-ph{height:104px;border-radius:12px;background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='52' height='52' fill='none'%3E%3Ccircle cx='26' cy='26' r='24' stroke='%23b8893a' stroke-width='1.5'/%3E%3Cpath d='M26 36s-11-6-11-14a6 6 0 0 1 11-3 6 6 0 0 1 11 3c0 8-11 14-11 14z' stroke='%238f1248' stroke-width='2'/%3E%3C/svg%3E\") center/52px no-repeat,linear-gradient(100deg,#f8e6ee 30%,#fff8e8 50%,#f8e6ee 70%) 0 0/220% 100%;animation:hs-ph 1.4s linear infinite}@keyframes hs-ph{from{background-position:center,120% 0}to{background-position:center,-120% 0}}.hs .hs-strip img{color:transparent;cursor:pointer}.hs-full .hs .hs-row .hs-ph{height:150px}.hs .hs-go{min-height:32px;min-width:0;padding:0;border:0;background:none;color:inherit;font:700 14px system-ui;text-align:left;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.qh{margin:10px 0;padding:16px;border-radius:22px;border:1px solid #b8893a;background:#3b0a24;color:#fff;display:flex;flex-direction:column;gap:14px}.qh-top{display:flex;gap:10px}.qh-top>div{flex:1;min-width:0}.qh small{color:#f1d48c;font-size:12px}.hp .qh h3{margin:6px 0 0;font:700 22px/1.25 'Noto Serif',Georgia,serif;color:#fff}.qh-art{flex:none}.qh-nums{display:flex;text-align:center;border-block:1px solid #6b3350;padding:10px 0}.qh-nums div{flex:1}.qh-nums b{display:block;font:700 22px Georgia,serif;color:#f1d48c}.qh span{font-size:11px;color:#e9cbd9}.qh-bars{display:flex;gap:6px;height:68px}.qh-bars div{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px}.qh-bars i{width:100%;border-radius:4px;background:#8f4a68}.qh-bars div:last-child i{background:#f1d48c}.qh-foot{display:flex;align-items:center;gap:6px}.qh-foot>span:not(.fx-av){flex:1}.hp .qh .qh-go{min-height:44px;margin:0;padding:0 18px;border:0;border-radius:99px;background:#f1d48c;color:#3b0a24;font-weight:700}@media(prefers-reduced-motion:reduce){.hs-sh,.hs .hs-row .hs-ph{animation:none}}" })); }, 50);
})();

setTimeout(function () { document.head.appendChild(document.createElement('style')).textContent =
  '.hp .gm-log{background:#f7f1ea!important;padding:10px!important}.hp .gm-log .gm.gm{width:100%!important;max-width:none!important;margin:10px 0 0!important;padding:12px 12px 0!important;border:0!important;border-radius:18px!important;background:#fff!important;color:#3b0a24!important;box-shadow:0 6px 18px -12px rgba(59,10,36,.4)}' +
  '.hp .gm-log .gm.gm header{display:flex!important;align-items:center;gap:10px;margin:0 0 8px}.hp .gm-log .gm.gm header .fx-av{position:static;width:34px;height:34px}.hp .gm-log .gm.gm header>div{margin-right:auto;text-align:left}.hp .gm-log header b{color:#3b0a24;display:block}.hp .gm-log header small{display:block;margin:0;font-size:11px}.hp .gm-log .gm .hp-m:not(audio){height:290px;border-radius:12px}' +
  '.hp .gm-log .gm .gm-chips{display:flex;flex-wrap:wrap;align-items:center;gap:2px;margin:8px 0 0!important;border-top:1px solid #ecdcc0}.hp .gm-log .gm-chips>button{display:inline-flex;align-items:center;gap:5px;width:auto;height:44px;padding:0 8px;border:0;background:none;color:#7a5a6a;font:600 12px system-ui}.gm-chips i{font-style:normal}.hp .gm-log .gm-chips>button[aria-pressed=true]{color:#be185d;background:none}.hp .gm-log .gm-chips>.gm-dots{margin-left:auto}' +
  '.gm-re2{display:flex;gap:6px;flex-basis:100%}.gm-re2 button{margin:0 0 8px}.hp .gm-log .gm:not(.open) .gm-re2 .gm-x{display:none}.hp .gm-log .gm-acts .hp-bar{display:none}.hp .gm-log .gm .gm-acts:not([hidden]){padding-bottom:10px}' +
  '.hp .gm-send{display:inline-flex;align-items:center;justify-content:center;padding:0;background:#3b0a24!important;border-color:#3b0a24!important;color:#fff!important}.hp .gm-mic.rec{background:#b91c1c!important;color:#fff!important}' +
  '.hp .gm-pop:not([hidden]){display:block!important;background:#fffaf5;border-top:2px solid #b8893a;border-radius:28px 28px 16px 16px;padding:14px 14px 16px;max-height:62vh;overflow:auto}.gm-pop h3{margin:0 0 12px;font:700 19px "Noto Serif",Georgia,serif}.gm-pop .hp-tools{display:none!important}.gm-pop>button:not(.gm-re){display:none}' +
  '.gm-sheet{display:grid;grid-template-columns:1fr 1fr;gap:10px}.hp .gm-sheet button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;width:100%;height:auto;min-height:104px;margin:0;padding:8px;border:1px solid #ecdcc0;border-radius:18px;background:#fff;color:#3b0a24;font-size:14px}.gm-sheet span{width:44px;height:44px;border-radius:50%;background:#3b0a24;color:#f4dca6;display:flex;align-items:center;justify-content:center}.gm-sheet small{font-size:11px;opacity:.7}' +
  '.gm-pop>:not(.gm-sheet):not(h3):not(.gm-new):not(input):not(.hp-tools):not(button){display:flex!important;margin-top:12px;border:1px solid #ecdcc0;border-radius:99px}.hp .gm-pop>div:not(.gm-sheet):not(.gm-new):not(.hp-tools) button{flex:1;border:0;background:none;height:44px}' +
  '.hs{margin:14px 6px!important;padding:14px 8px!important}.hs-hd{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:0 4px 12px}.hs .hs-hd h3{margin:0;font-size:21px}.hs .hs-hd .hs-all-b{position:static;flex:none}.hs .hs-row .hs-card{flex:0 0 min(328px,calc(100vw - 72px))!important;padding:6px}.hs .hs-row .hs-ph{height:400px!important}.hs-full .hs .hs-row .hs-card{flex:none!important}.hs-full .hs .hs-row .hs-ph{height:220px!important}.hs .hs-row .hs-card{gap:0!important;padding:6px!important}.hs .hs-row .hs-card{flex:0 0 min(248px,calc(100vw - 120px))!important}.hs-full .hs .hs-row .hs-card{flex:none!important}.hs .hs-row .hs-ph,.hs-full .hs .hs-row .hs-ph{flex:none;width:100%;height:auto!important;aspect-ratio:41/50;background:#e8d9c6}.hs .hs-ph::before{content:"Member photo";position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#3b0a24;font:14px system-ui}.hs .hs-strip{position:absolute;inset:0;z-index:1;display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}.hs .hs-strip::-webkit-scrollbar{display:none}.hs .hs-strip img{flex:0 0 100%;min-width:0;scroll-snap-align:start;scroll-snap-stop:always}.hs .hs-ph .hs-x{z-index:2}.hs .hs-dots{margin-top:8px}.hs .hs-note{margin-top:8px}.hs .hs-ph img[hidden]{display:none}.hs .hs-nm{margin-top:14px}.hs .hs-card .hs-nm b{font-size:21px}.hs .hs-card small{font:400 14px system-ui;letter-spacing:0;text-transform:none;margin:2px 0 12px}.hs .hs-stats{padding:10px 0}.hs .hs-stats>div{flex:1}.hs .hs-card .hs-stats b{font:700 20px system-ui}.hs .hs-stats span{font-size:12px;color:#7d5a6c}.hs .hs-act{gap:8px;margin-top:12px}.hs .hs-act .hs-f,.hs .hs-act .hs-alt{flex:1 1 0;height:44px;min-height:44px;margin:0;padding:0 10px;border:1px solid #b8893a;border-radius:999px;font:600 14px system-ui;letter-spacing:0;text-transform:none;white-space:nowrap}.hs .hs-act .hs-f.on{background:transparent}.hs .hs-no{min-height:40px;margin-top:4px;font:14px system-ui;color:#7d5a6c;opacity:1}/* compact, refined footer */.hs .hs-row .hs-card{border-color:#e6d3a8!important;box-shadow:0 14px 30px -18px rgba(59,10,36,.45)!important}.hs .hs-row .hs-card .hs-ph,.hs-full .hs .hs-row .hs-card .hs-ph{aspect-ratio:9/10}.hs .hs-ph::after{box-shadow:inset 0 -44px 34px -26px rgba(30,6,20,.45)!important;z-index:1}.hs .hs-row .hs-ph .hs-dots{position:absolute;left:0;right:0;bottom:8px;margin:0;z-index:2;pointer-events:none}.hs .hs-row .hs-ph .hs-dots i{background:rgba(255,255,255,.55)}.hs .hs-row .hs-ph .hs-dots i.on{background:#f1d48c}.hs .hs-row .hs-card .hs-nm{margin-top:9px}.hs .hs-row .hs-card .hs-nm b{font-size:18px;line-height:1.25}.hs .hs-row .hs-card small{font-size:12px;margin:0 0 7px}.hs .hs-row .hs-stats{padding:6px 0 0;margin:0 10px;border-bottom:0;border-top-color:#efe3c6}.hs .hs-row .hs-card .hs-stats b{font-size:15px;line-height:1.2}.hs .hs-row .hs-stats span{display:block;font-size:10.5px}.hs .hs-row .hs-note{margin-top:4px;font-size:11px}.hs .hs-row .hs-act{margin-top:8px;padding:0 2px}.hs .hs-row .hs-act .hs-f,.hs .hs-row .hs-act .hs-alt{height:38px;min-height:38px;font-size:13px}.hs .hs-row .hs-act .hs-f:not(.on){background:linear-gradient(135deg,#5a1238,#2e0820)}.hs .hs-row .hs-no{min-height:30px;margin-top:2px;font-size:11.5px}'; }, 0);