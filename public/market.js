/* =====================================================================================================
   HEART LINK MARKETPLACE (app screen).  FILE NAME: market.js   (index.html loads it; it needs market-server.js on the server)
   Opens full screen from  Profile > Marketplace  with  openMarketplace().
   Browse, search, post your products, message the seller, report, mark as sold, and (paid in coins) Boost or Seller Pro.
   Heart Link does not handle any money for the goods: buyer and seller agree between themselves.
   ===================================================================================================== */
(function () {
  'use strict';
  if (window.openMarketplace && window.openMarketplace._ready) return;
  const HL = () => window.HL || {};
  const api = (p, b) => HL().api(p, b);
  const toast = m => { m = String(m == null ? '' : m).trim(); if (!m) return; try { const host = root || document.body; host.querySelectorAll('.mk-toast').forEach(x => x.remove()); const el = document.createElement('div'); el.className = 'mk-toast'; el.setAttribute('role', 'status'); el.textContent = m; host.appendChild(el); setTimeout(() => el.remove(), 4500); } catch { (HL().toast || alert)(m); } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => /^https:\/\//.test(String(u || '')) ? esc(u) : '';
  const money = (p, c) => p == null ? 'Ask seller' : p === 0 ? 'Free' : (c === 'USD' ? '$' : '₦') + Number(p).toLocaleString(undefined, { maximumFractionDigits: 2 });
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'now' : m < 60 ? m + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : Math.round(m / 1440) + 'd'; };
  const isVid = u => /\/video\/upload\//.test(String(u || ''));
  const poster = (u, w) => String(u).replace('/video/upload/', '/video/upload/so_0,w_' + (w || 600) + ',f_jpg/').replace(/\.[A-Za-z0-9]+$/, '.jpg');
  const agoL = t => { const n = Math.round((Date.now() - t) / 60000), u = (v, w) => v + ' ' + w + (v === 1 ? '' : 's') + ' ago'; return n < 1 ? 'Just now' : n < 60 ? u(n, 'minute') : n < 1440 ? u(Math.round(n / 60), 'hour') : u(Math.round(n / 1440), 'day'); };
  /* ---- listing description display (read-only; the post form and saving are untouched) ----
     *bold*  **bold**  _italic_  ~strike~  `mono`  # heading  - bullets  1. numbers  > quote, plus tap-able chips for links, YouTube
     (with thumbnail), WhatsApp links, e-mails and phone numbers (call + WhatsApp). Long text folds behind Show more / Show less. */
  const DESC_RX = /([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}|https?:\/\/[^\s<>"]+|www\.[^\s<>"]+|(?:\+?234[\s-]?|0)[789][01]\d[\s-]?\d{3}[\s-]?\d{4}|\+\d{1,3}[\s-]?\d{2,4}[\s-]?\d{3,4}[\s-]?\d{3,4}|\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|co|ng|me|app|tv|info|biz|edu|gov|us|uk|ly|be|gl|link|live|store|shop|site|online|xyz|ai)\b(?:\/[^\s<>"]*)?)/gi;
  const ytId = u => { try { const w = new URL(u), h = w.hostname.replace(/^www\.|^m\./, '').toLowerCase(); let id = '';
    if (h === 'youtu.be') id = w.pathname.slice(1).split('/')[0]; else if (/(^|\.)youtube(-nocookie)?\.com$/.test(h)) id = w.searchParams.get('v') || (/^\/(shorts|embed|live)\/([\w-]{11})/.exec(w.pathname) || [])[2] || '';
    return /^[\w-]{11}$/.test(id) ? id : ''; } catch { return ''; } };
  const descLink = (raw, ytq) => {
    let url = raw, tail = ''; const tm = /[.,!?;:)\]]+$/.exec(url); if (tm) { tail = tm[0]; url = url.slice(0, -tail.length); }
    if (/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(url)) return `<a class="mk-lk" href="mailto:${esc(url)}"><i class="fa-solid fa-envelope" aria-hidden="true"></i><span>${esc(url)}</span></a>` + esc(tail);
    if (/^[\d+]/.test(url)) {                                                                   // phone number: call + WhatsApp
      let dg = url.replace(/\D/g, ''); if (dg.length < 10 || dg.length > 15) return esc(raw);
      if (/^0[789]/.test(dg) && dg.length === 11) dg = '234' + dg.slice(1);
      return `<a class="mk-lk ph" href="tel:+${dg}"><i class="fa-solid fa-phone" aria-hidden="true"></i><span>${esc(url)}</span></a><a class="mk-lk wa" href="https://wa.me/${dg}" target="_blank" rel="noopener noreferrer nofollow ugc" aria-label="Chat on WhatsApp"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i></a>` + esc(tail);
    }
    const href = /^https?:\/\//i.test(url) ? url : 'https://' + url; let host = ''; try { host = new URL(href).hostname.replace(/^www\./, '').toLowerCase(); } catch { return esc(raw); }
    const id = ytId(href), yt = !!id || /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(host), wa = /(^|\.)(wa\.me|whatsapp\.com)$/.test(host);
    if (id && ytq && ytq.length < 2 && !ytq.includes(id)) ytq.push(id);
    let label = url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, ''); if (label.length > 34) label = label.slice(0, 33) + '\u2026';
    return `<a class="mk-lk${yt ? ' yt' : wa ? ' wa' : ''}" href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow ugc"><i class="${yt ? 'fa-brands fa-youtube' : wa ? 'fa-brands fa-whatsapp' : 'fa-solid fa-link'}" aria-hidden="true"></i><span>${esc(label)}</span></a>` + esc(tail);
  };
  const descInline = (text, ytq) => {
    const keep = []; let raw = String(text);
    raw = raw.replace(DESC_RX, (m, g, off, all) => { if (off > 0 && /[\w]/.test(all.charAt(off - 1)) && /^[\d+]/.test(m)) return m; keep.push(descLink(m, ytq)); return '\u0001' + (keep.length - 1) + '\u0001'; });
    let h = esc(raw);
    h = h.replace(/`([^`\n]+?)`/g, '<code>$1</code>');
    h = h.replace(/(^|[^\w*])\*\*?([^*\n]+?)\*\*?(?=$|[^\w*])/g, '$1<b>$2</b>');
    h = h.replace(/(^|[^\w_])_([^_\n]+?)_(?=$|[^\w_])/g, '$1<em>$2</em>');
    h = h.replace(/(^|[^\w~])~([^~\n]+?)~(?=$|[^\w~])/g, '$1<s>$2</s>');
    return h.replace(/\u0001(\d+)\u0001/g, (a, i) => keep[+i] || '');
  };
  const fmtDesc = s => {
    const src = String(s || '').replace(/\r/g, ''), lines = src.split('\n'); let out = '', list = '', ytq = [];
    const flush = () => { ytq.splice(0).forEach(id => { out += `<a class="mk-yt" href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener noreferrer nofollow ugc" aria-label="Watch on YouTube"><img alt="" loading="lazy" src="https://i.ytimg.com/vi/${id}/hqdefault.jpg"><i class="fa-solid fa-play" aria-hidden="true"></i></a>`; }); };
    const close = () => { if (list) { out += '</' + list + '>'; list = ''; flush(); } };
    lines.forEach(raw => { const l = raw.trim(); let m;
      if (!l) { close(); return; }
      if ((m = /^#{1,3}\s+(.+)$/.exec(l))) { close(); out += `<p class="mk-hd">${descInline(m[1], ytq)}</p>`; flush(); return; }
      if ((m = /^[-\u2022\u00b7*]\s+(.+)$/.exec(l))) { if (list !== 'ul') { close(); out += '<ul>'; list = 'ul'; } out += `<li>${descInline(m[1], ytq)}</li>`; return; }
      if ((m = /^\d{1,2}[.)]\s+(.+)$/.exec(l))) { if (list !== 'ol') { close(); out += '<ol>'; list = 'ol'; } out += `<li>${descInline(m[1], ytq)}</li>`; return; }
      close();
      if ((m = /^>\s?(.*)$/.exec(l))) { out += `<p class="mk-q">${descInline(m[1], ytq) || '&nbsp;'}</p>`; flush(); return; }
      const kv = /^([A-Za-z][A-Za-z ]{1,24}):\s+(.+)$/.exec(l);
      out += kv ? `<p><b>${esc(kv[1])}:</b> ${descInline(kv[2], ytq)}</p>` : `<p>${descInline(l, ytq)}</p>`; flush(); });
    close();
    const long = src.length > 320 || lines.filter(x => x.trim()).length > 7;
    return long ? `<div class="mk-dbox">${out}</div><button type="button" class="mk-more" data-a="descmore" aria-expanded="false"><span>Show more</span><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button>` : out;
  };
  const VEH = { vehicles: 'Vehicles', heavy: 'Heavy duty vehicles' };      // always offered, shown first; the server list (market-server.js CATS) decides what can be saved
  const fmtAmt=s=>{ s=String(s==null?'':s).replace(/[^0-9.]/g,''); const i=s.indexOf('.'); let a=i<0?s:s.slice(0,i), d=i<0?null:s.slice(i+1).replace(/\./g,'').slice(0,2); a=a.replace(/^0+(?=\d)/,'').replace(/\B(?=(\d{3})+(?!\d))/g,','); return d===null?a:(a||'0')+'.'+d; };
  const normCfg = c => { if (c && c.categories) c.categories = Object.assign({}, VEH, c.categories); return c; };
  const left = t => { const h = Math.max(0, Math.round((t - Date.now()) / 36e5)); return h >= 48 ? Math.round(h / 24) + ' days' : h + ' hours'; };

  const CSS = `
.mk{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:var(--mk-bg);color:var(--mk-ink);font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;-webkit-font-smoothing:antialiased;
  --mk-bg:#fff7fb;--mk-card:#fff;--mk-ink:#3b0a24;--mk-mute:#6b7280;--mk-pink:#be185d;--mk-line:#fbcfe8;--mk-ok:#047857;--mk-bad:#b91c1c;--mk-gold:#b45309}
html[data-theme="dark"] .mk{--mk-bg:#1a0f16;--mk-card:#26141f;--mk-ink:#fde7f3;--mk-mute:#c9a3b8;--mk-pink:#f9a8d4;--mk-line:#4a2438;--mk-ok:#6ee7b7;--mk-bad:#fca5a5;--mk-gold:#fcd34d}
.mk[hidden]{display:none}.mk *{box-sizing:border-box}
.mk-top{display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 10px;border-bottom:1px solid var(--mk-line);background:var(--mk-bg)}
.mk-top h2{flex:1;margin:0;font-size:20px;line-height:1.2;font-weight:800;letter-spacing:-.01em;color:var(--mk-pink)}
.mk-body{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px 12px calc(env(safe-area-inset-bottom,0px) + 90px)}
.mk button,.mk input,.mk textarea,.mk select{font:inherit;border-radius:12px;border:1px solid var(--mk-line);padding:9px 12px;background:var(--mk-card);color:var(--mk-ink);min-height:44px}
.mk input,.mk textarea,.mk select{width:100%;font-size:16px}.mk textarea{resize:none;line-height:1.5}.mk ::placeholder{color:var(--mk-mute);opacity:.7}.mk button{cursor:pointer;font-weight:700}
.mk button.p{background:var(--mk-pink);border-color:var(--mk-pink);color:#fff}html[data-theme="dark"] .mk button.p{color:#3b0a24}
.mk button.d{color:var(--mk-bad);border-color:var(--mk-bad)}.mk button.ok{color:var(--mk-ok);border-color:var(--mk-ok)}.mk button.ic{width:44px;padding:0}
.mk button:disabled{opacity:.5}.mk button:focus-visible,.mk input:focus-visible,.mk textarea:focus-visible,.mk select:focus-visible{outline:2px solid var(--mk-pink);outline-offset:2px}
.mk-chips{display:flex;gap:8px;overflow-x:auto;padding:10px 0 10px;scrollbar-width:none;-webkit-overflow-scrolling:touch}.mk-chips::-webkit-scrollbar{display:none}.mk-chips button{flex:none;border-radius:99px;min-height:38px;padding:6px 16px;font-size:14px;font-weight:600;white-space:nowrap;color:var(--mk-mute)}
.mk-chips button.on{background:var(--mk-pink);border-color:var(--mk-pink);color:#fff}html[data-theme="dark"] .mk-chips button.on{color:#3b0a24}
.mk-strip{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x proximity;-webkit-overflow-scrolling:touch;margin:0 -12px;padding:0 12px 8px}.mk-strip .mk-card{flex:none;width:calc((100% - 22px) / 2.3);min-width:150px;max-width:220px;scroll-snap-align:start}
.mk-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(min-width:700px){.mk-grid{grid-template-columns:repeat(4,1fr)}}
.mk-card{display:block;text-align:left;padding:0!important;overflow:hidden;font-weight:400!important;background:var(--mk-card);border:1px solid var(--mk-line);border-radius:14px}
.mk-card img{display:block;width:100%;aspect-ratio:1;object-fit:cover;background:var(--mk-line)}.mk-card .t{display:flex;flex-direction:column;gap:3px;padding:10px 12px 12px}.mk-card span{display:block;font-size:13px;color:var(--mk-mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mk-card .mk-ct{font-size:15px;font-weight:600;line-height:1.3;color:var(--mk-ink);white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.mk-card .mk-cp{display:block;font-size:17px;font-weight:800;letter-spacing:-.01em;color:var(--mk-pink)}.mk-card .mk-cm{font-size:12.5px;line-height:1.4}.mk-card .mk-cm i{margin-left:5px;color:var(--mk-ok)}
.mk-ph{position:relative}.mk-cnt{position:absolute;right:6px;top:6px;border-radius:99px;padding:1px 9px;font-size:11px;font-weight:800;background:rgba(28,9,20,.72);color:#fff}.mk-tag{position:absolute;left:6px;bottom:6px;border-radius:99px;padding:2px 10px;font-size:11px;font-weight:800;background:#15803d;color:#fff;box-shadow:0 2px 6px rgba(0,0,0,.3)}.mk-tag.s{background:var(--mk-bad);color:#fff}
.mk-toast{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 96px);transform:translateX(-50%);width:max-content;max-width:min(92%,360px);background:var(--mk-ink);color:var(--mk-bg);padding:11px 16px;border-radius:14px;font-size:14px;line-height:1.4;text-align:center;z-index:50;box-shadow:0 6px 20px rgba(0,0,0,.28);pointer-events:none}
.mk-card .mk-tag{left:8px;bottom:8px;display:inline-flex;align-items:center;gap:5px;background:#15803d;color:#fff;font-size:11.5px;font-weight:700;line-height:1;letter-spacing:.03em;padding:5px 10px 5px 8px;border:1px solid rgba(255,255,255,.4);box-shadow:none;white-space:nowrap;text-shadow:none;opacity:1}.mk-card .mk-tag i{font-size:10px;margin:0;color:#fff}.mk-card .mk-tag.s{background:var(--mk-bad);color:#fff;border-color:transparent}html[data-theme="dark"] .mk-card .mk-tag.s{color:#3b0a24}
.mk-card .mk-cnt{color:#fff;background:rgba(28,9,20,.78);font-size:11.5px;font-weight:700;line-height:1;padding:5px 9px;display:inline-flex;align-items:center;gap:5px;opacity:1}.mk-card .mk-cnt i{color:#fff;margin:0}
.mk-box{background:var(--mk-card);border:1px solid var(--mk-line);border-radius:14px;padding:12px 14px;margin:10px 0}.mk-mute{color:var(--mk-mute);font-size:13px}
.mk label{display:block;font-size:13px;font-weight:700;letter-spacing:.01em;margin:14px 0 6px}.mk label small{display:block;margin-top:2px;font-size:12px;font-weight:400;color:var(--mk-mute)}
.mk-note{display:flex;gap:10px;align-items:flex-start;margin:2px 0 16px;padding:10px 12px;border:1px solid var(--mk-line);border-radius:12px;background:var(--mk-card);color:var(--mk-mute);font-size:13px;line-height:1.5}.mk-note i{flex:none;margin-top:2px;color:var(--mk-ok)}
.mk-h{display:flex;align-items:center;gap:8px;margin:18px 0 10px;font-size:16px;font-weight:800;letter-spacing:-.005em;color:var(--mk-ink)}.mk-h:first-child{margin-top:4px}.mk-h i{color:var(--mk-gold);font-size:14px}
.mk-fine{margin:12px 0 0;padding:0;list-style:none;font-size:12.5px;line-height:1.55;color:var(--mk-mute)}.mk-fine li{position:relative;margin:0 0 4px;padding-left:16px}.mk-fine li::before{content:'';position:absolute;left:3px;top:.6em;width:5px;height:5px;border-radius:50%;background:var(--mk-line)}.mk-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px}.mk-row>*{flex:1}
.mk-car{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:6px;border-radius:14px}.mk-car video{flex:none;width:100%;max-height:60vh;background:#000;scroll-snap-align:center;border-radius:14px}.mk-pics i.pl{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:28px;height:28px;border-radius:50%;background:rgba(28,9,20,.7);color:#fff;font-size:11px;display:flex;align-items:center;justify-content:center;pointer-events:none}.mk-car img{flex:none;width:100%;max-height:60vh;object-fit:contain;background:var(--mk-line);scroll-snap-align:center;border-radius:14px}
.mk-pill{display:inline-block;font-size:12px;font-weight:700;border-radius:99px;padding:1px 10px;border:1px solid var(--mk-line);margin:0 4px 4px 0}.mk-pill.g{color:var(--mk-gold);border-color:var(--mk-gold)}.mk-pill.o{color:var(--mk-ok);border-color:var(--mk-ok)}.mk-pill.b{color:var(--mk-bad);border-color:var(--mk-bad)}
.mk-who{display:flex;gap:10px;align-items:center}.mk-who img,.mk-who i{width:44px;height:44px;border-radius:50%;object-fit:cover;background:var(--mk-line);flex:none}
.mk-pics{display:flex;gap:8px;flex-wrap:wrap}.mk-pics div{position:relative;width:84px;height:84px}.mk-pics img{width:84px;height:84px;object-fit:cover;border-radius:12px;border:1px solid var(--mk-line)}
.mk-pics div button{position:absolute;right:-6px;top:-6px;width:28px;height:28px;min-height:28px;padding:0;border-radius:50%}.mk-add{width:84px;height:84px;font-size:26px;border-style:dashed!important}
.mk-bar{height:6px;border-radius:6px;background:var(--mk-line);overflow:hidden;margin-top:8px}.mk-bar i{display:block;height:100%;width:0;background:var(--mk-pink);transition:width .2s}
.mk-sheet{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.5);display:flex;align-items:flex-end}.mk-sheet>div{width:100%;max-height:88vh;overflow:auto;background:var(--mk-bg);color:var(--mk-ink);border-radius:20px 20px 0 0;padding:16px 16px calc(env(safe-area-inset-bottom,0px) + 18px);
  --mk-bg:#fff7fb;--mk-card:#fff;--mk-ink:#3b0a24;--mk-mute:#6b7280;--mk-pink:#be185d;--mk-line:#fbcfe8;--mk-ok:#047857;--mk-bad:#b91c1c;--mk-gold:#b45309}
html[data-theme="dark"] .mk-sheet>div{--mk-bg:#1a0f16;--mk-card:#26141f;--mk-ink:#fde7f3;--mk-mute:#c9a3b8;--mk-pink:#f9a8d4;--mk-line:#4a2438;--mk-ok:#6ee7b7;--mk-bad:#fca5a5;--mk-gold:#fcd34d}
.mk.mk-sheeted .mk-fab{display:none}.mk-sheet>div{box-shadow:0 -8px 30px rgba(0,0,0,.25)}.mk-sheet h3{margin:0 0 6px;color:var(--mk-pink)}.mk-opt{display:flex;justify-content:space-between;align-items:center;width:100%;text-align:left;margin-top:8px}.mk-fab{position:fixed;right:16px;bottom:calc(env(safe-area-inset-bottom,0px) + 18px);z-index:2;box-shadow:0 6px 18px rgba(0,0,0,.25);border-radius:99px!important;padding:0 20px!important}
.mk-empty{color:var(--mk-mute);text-align:center;padding:36px 12px}
.mk a.mk-wa{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:9px 14px;border-radius:12px;background:#16a34a;border:1px solid #16a34a;color:#fff;font-weight:700;text-decoration:none}
.mk-act{display:flex;align-items:center;gap:10px;margin:10px 0 0}.mk .mk-act button{display:inline-flex;align-items:center;gap:7px;border-radius:99px;min-height:40px;padding:0 14px}
.mk .mk-act button.on{color:var(--mk-bad);border-color:var(--mk-bad)}.mk .mk-act button.on i{font-weight:900}.mk .mk-act .mk-sh{margin-left:auto;width:44px;padding:0;justify-content:center}
.mk-st{display:inline-flex;align-items:center;gap:6px;color:var(--mk-mute);font-size:14px}.mk-stats{display:flex;gap:10px}.mk-card .mk-stats span{display:inline-flex;gap:4px;align-items:center;font-size:12px}
.mk-sec{margin:14px 0 0;padding-top:12px;border-top:1px solid var(--mk-line)}.mk-sec h4{margin:0 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--mk-mute);font-weight:800}
.mk-desc p{margin:0 0 7px;line-height:1.6;font-size:15px}.mk-desc ul{margin:2px 0 8px;padding-left:20px}.mk-desc li{margin:0 0 4px;line-height:1.55;font-size:15px}.mk-desc b{font-weight:700}
.mk-desc ol{margin:2px 0 8px;padding-left:22px}.mk-desc s{opacity:.75}.mk-desc code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.92em;padding:1px 5px;border-radius:6px;background:var(--mk-line)}
.mk-desc .mk-hd{font-weight:800;font-size:16px;margin:10px 0 5px}.mk-desc .mk-q{padding:2px 0 2px 10px;border-left:3px solid var(--mk-line);color:var(--mk-mute)}
.mk .mk-lk{display:inline-flex;align-items:center;gap:5px;max-width:100%;padding:1px 9px;margin:1px 2px;border-radius:12px;background:#fce7f3;color:#be185d;font-weight:700;font-size:13px;text-decoration:none;vertical-align:baseline;word-break:break-all}.mk .mk-lk span{overflow:hidden;text-overflow:ellipsis}
.mk .mk-lk.yt{background:#fee2e2;color:#dc2626}.mk .mk-lk.wa{background:#dcfce7;color:#15803d}.mk .mk-lk.ph{background:#e0f2fe;color:#0369a1}
html[data-theme="dark"] .mk .mk-lk{background:#2b1220;color:#f47bb8}html[data-theme="dark"] .mk .mk-lk.yt{background:#2d1313;color:#fca5a5}html[data-theme="dark"] .mk .mk-lk.wa{background:#10261b;color:#86efac}html[data-theme="dark"] .mk .mk-lk.ph{background:#0f2433;color:#7dd3fc}
.mk .mk-yt{position:relative;display:block;max-width:320px;margin:4px 0 10px;border-radius:12px;overflow:hidden;border:1px solid var(--mk-line);background:#000;aspect-ratio:16/9}.mk .mk-yt img{width:100%;height:100%;object-fit:cover;display:block}
.mk .mk-yt i{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(220,38,38,.92);color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;padding-left:3px}
.mk-dbox{max-height:11.5em;overflow:hidden;position:relative;-webkit-mask-image:linear-gradient(#000 70%,transparent);mask-image:linear-gradient(#000 70%,transparent)}.mk-dbox.open{max-height:none;-webkit-mask-image:none;mask-image:none}
.mk .mk-more{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 14px;border-radius:99px;color:var(--mk-pink);font-weight:700}.mk .mk-more i{transition:transform .2s}.mk .mk-more.on i{transform:rotate(180deg)}
.mk-meta{display:flex;gap:14px;flex-wrap:wrap;margin:12px 0 0;color:var(--mk-mute);font-size:13px}.mk-meta i{margin-right:5px}
.mk-seller-l{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--mk-mute);font-weight:800}
.mk-safe{display:flex;gap:12px;align-items:flex-start;margin:14px 0 0;padding:12px 14px;border-radius:14px;border:1px solid var(--mk-line);background:var(--mk-card)}.mk-safe>i{color:var(--mk-ok);font-size:20px;margin-top:2px}
.mk-safe b{display:block;margin-bottom:4px}.mk-safe ul{margin:0;padding-left:18px;color:var(--mk-mute);font-size:13px;line-height:1.55}
.mk-search{position:sticky;top:-12px;z-index:3;margin:-12px -12px 0;padding:12px;background:var(--mk-bg)}
.mk-sbox{position:relative}.mk-sbox>i{position:absolute;left:14px;top:50%;transform:translateY(-50%);color:var(--mk-mute);font-size:15px;pointer-events:none}
.mk-sbox input{padding-left:40px;padding-right:44px;border-radius:99px;min-height:46px}.mk-sbox input::-webkit-search-cancel-button{display:none}
.mk .mk-x{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:38px;height:38px;min-height:0;padding:0;border-radius:50%;border:0;background:transparent;color:var(--mk-mute)}.mk .mk-x[hidden]{display:none}
.mk-recrow{display:flex;justify-content:space-between;align-items:center;padding-top:8px}.mk .mk-recrow button{border:0;background:none;min-height:36px;color:var(--mk-pink);padding:0 4px}
.mk-reclist{padding-top:2px}.mk-reclist button i{font-size:12px;margin-right:4px}
/* compact cards: bigger photo, small text, slim header (display only) */
.mk-top{padding:calc(env(safe-area-inset-top,0px) + 6px) 10px 6px;gap:8px}.mk-top h2{font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mk-top button.ic{width:36px;height:36px;min-height:36px;border-radius:11px}
.mk-search{padding:8px 12px;margin:-12px -12px 0}.mk-sbox input{min-height:40px;padding-top:6px;padding-bottom:6px;font-size:15px}
.mk-grid{gap:8px}.mk-body{padding-top:8px}
.mk-card .mk-ph{aspect-ratio:4/5;background:var(--mk-line);overflow:hidden;display:flex;align-items:center;justify-content:center}
.mk-card .mk-ph::before{content:"\\f03e";font-family:"Font Awesome 6 Free";font-weight:900;font-size:30px;color:var(--mk-mute);opacity:.5;position:absolute}
.mk-card .mk-ph img{position:relative;width:100%;height:100%;aspect-ratio:auto;object-fit:cover}
.mk-card .t{padding:7px 9px 8px;gap:2px}
.mk-card .mk-ct{font-size:13px;line-height:17px;-webkit-line-clamp:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
.mk-card .mk-cp{font-size:14px;line-height:18px}
.mk-card .mk-r2{display:flex;align-items:center;gap:6px}.mk-card .mk-r2 .mk-cm{flex:1;min-width:0;font-size:11px;line-height:15px}.mk-card .mk-r2 .mk-cm i{margin-left:4px;font-size:11px}
.mk-card .mk-stats{gap:6px;flex:none}.mk-card .mk-stats span{font-size:11px;gap:2px}.mk-card .mk-stats i{font-size:11px}
.mk-card .mk-cnt{top:6px;right:6px;padding:3px 7px;font-size:11px;gap:3px}.mk-card .mk-tag{left:6px;bottom:6px;padding:4px 8px 4px 6px;font-size:10.5px}
.mk-strip .mk-card{width:calc((100% - 22px) / 2.3)}
`;

  let root, body, titleEl, backBtn, S = { cfg: null, cat: '', q: '', items: [], featured: [], next: 0, view: 'browse', stack: [], busy: false };

  function ensure() {
    if (root) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement('div'); root.className = 'mk'; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Marketplace');
    root.innerHTML = '<div class="mk-top"><button class="ic" id="mkBack" aria-label="Back"><i class="fa-solid fa-arrow-left"></i></button><h2 id="mkTitle">Marketplace</h2><button class="ic" id="mkMine" aria-label="My listings"><i class="fa-solid fa-store"></i></button></div><div class="mk-body" id="mkBody"></div>';
    document.body.appendChild(root);
    body = root.querySelector('#mkBody'); titleEl = root.querySelector('#mkTitle'); backBtn = root.querySelector('#mkBack');
    backBtn.onclick = back; root.querySelector('#mkMine').onclick = () => go('mine');
    root.addEventListener('click', onClick);
  }
  function show() { ensure(); root.hidden = false; document.documentElement.style.overflow = 'hidden'; }
  function close() { S.onCreated = null; if (root) root.hidden = true; document.documentElement.style.overflow = ''; closeSheet(); }
  function back() { const p = S.stack.pop(); if (!p) return close(); render(p.view, p.view === 'browse' ? false : p.arg, true); }
  function go(view, arg) { S.stack.push({ view: S.view, arg: S.arg }); render(view, arg); }
  async function render(view, arg, isBack) {
    S.view = view; S.arg = arg; body.scrollTop = 0;
    try { await ({ browse, item, mine, sell })[view](arg); } catch (e) { body.innerHTML = `<div class="mk-empty">${esc(e.message || 'Something went wrong')}<div class="mk-row"><button data-a="retry">Try again</button></div></div>`; }
  }

  /* ---------- browse ---------- */
  async function browse(reset) {
    titleEl.textContent = 'Marketplace';
    if (!S.cfg) S.cfg = normCfg(await api('/market/config'));
    if (reset !== false || !S.items.length) { S.items = []; S.featured = []; S.next = 0; await load(true); }
    drawBrowse();
  }
  async function load(first) {
    if (S.busy) return; S.busy = true;
    try { const r = await api('/market/feed', { category: S.cat, q: S.q, cursor: first ? 0 : S.next }); if (first) S.featured = r.featured; S.items = S.items.concat(r.items); S.next = r.next; }
    finally { S.busy = false; }
  }
  const compact = n => { n = Number(n) || 0; return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n); };
  const statsHtml = x => `<span class="mk-stats"><span><i class="fa-regular fa-heart" aria-hidden="true"></i>${compact(x.likes)}</span><span><i class="fa-regular fa-eye" aria-hidden="true"></i>${compact(x.views)}</span></span>`;
  const actHtml = x => {
    const shareable = ['active', 'sold'].includes(x.status);
    return `<div class="mk-act">${x.own ? `<span class="mk-st"><i class="fa-regular fa-heart" aria-hidden="true"></i>${compact(x.likes)} like${x.likes === 1 ? '' : 's'}</span>`
      : `<button type="button" data-a="like" class="${x.liked ? 'on' : ''}" aria-pressed="${x.liked ? 'true' : 'false'}" aria-label="${x.liked ? 'Unlike' : 'Like'}"><i class="fa-${x.liked ? 'solid' : 'regular'} fa-heart" aria-hidden="true"></i><span>${compact(x.likes)}</span></button>`}
      <span class="mk-st"><i class="fa-regular fa-eye" aria-hidden="true"></i>${compact(x.views)} view${x.views === 1 ? '' : 's'}</span>${x.own && x.shares ? `<span class="mk-st"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i>${compact(x.shares)}</span>` : ''}
      ${shareable ? '<button type="button" class="mk-sh" data-a="share" aria-label="Share this listing"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i></button>' : ''}</div>`;
  };
  const paintAct = () => { const el = body.querySelector('.mk-act'); if (el && S.cur) el.outerHTML = actHtml(S.cur); };
  async function shareListing() {
    const x = S.cur; if (!x) return;
    const url = x.shareUrl || `${location.origin}/m/${x.id}`, title = `${money(x.price, x.currency)} \u00B7 ${x.title}`, text = `${title} on Heart Link Marketplace`; let done = false;
    try { if (navigator.share) { await navigator.share({ title, text, url }); done = true; } else throw 0; }
    catch (e) { if (e && e.name === 'AbortError') return; try { await navigator.clipboard.writeText(url); toast('Link copied'); done = true; } catch { prompt('Copy this link', url); } }
    if (done && !x.own) api('/market/share', { id: x.id }).catch(() => {});
  }
  async function likeListing() {
    const x = S.cur; if (!x || x.own || S.liking) return; S.liking = true;
    const on = !x.liked; x.liked = on; x.likes = Math.max(0, (x.likes || 0) + (on ? 1 : -1)); paintAct();
    try { const r = await api('/market/like', { id: x.id, on }); x.liked = r.liked; x.likes = r.likes; }
    catch (err) { x.liked = !on; x.likes = Math.max(0, x.likes + (on ? -1 : 1)); toast(err.message || 'Could not save your like'); }
    S.liking = false; paintAct();
  }
  const cardHtml = (x, big) => `<button class="mk-card" data-a="open" data-id="${esc(x.id)}"><div class="mk-ph"><img loading="lazy" alt="" src="${safeUrl(x.photo)}">${x.photos > 1 ? `<span class="mk-cnt"><i class="fa-solid ${(x.list || []).some(isVid) ? 'fa-video' : 'fa-images'}"></i> ${x.photos}</span>` : ''}${x.boosted ? '<span class="mk-tag"><i class="fa-solid fa-star" aria-hidden="true"></i>Featured</span>' : ''}</div><div class="t"><span class="mk-ct">${esc(x.title)}</span><b class="mk-cp">${esc(money(x.price, x.currency))}</b><div class="mk-r2"><span class="mk-cm">${(() => { const pl = [x.city, x.state && x.state !== x.city ? x.state : ''].filter(Boolean).join(', '), cd = x.condition === 'new' ? 'New' : x.condition === 'used' ? 'Used' : ''; return esc([pl, cd].filter(Boolean).join(' · ')) || ' '; })()}${x.verified ? '<i class="fa-solid fa-circle-check" role="img" aria-label="Verified seller"></i>' : ''}</span>${statsHtml(x)}</div></div></button>`;
  /* search: type and results update by themselves (no Enter needed); the box keeps focus because only the results area is redrawn */
  const recents = () => { try { return JSON.parse(localStorage.getItem('mk_recent') || '[]').filter(x => typeof x === 'string').slice(0, 6); } catch { return []; } };
  const saveRecent = v => { v = String(v || '').trim(); if (v.length < 2) return; try { localStorage.setItem('mk_recent', JSON.stringify([v].concat(recents().filter(x => x.toLowerCase() !== v.toLowerCase())).slice(0, 6))); } catch {} };
  function drawRecent() {
    const el = body.querySelector('#mkRec'); if (!el) return; const r = recents();
    el.innerHTML = !S.q && r.length ? `<div class="mk-recrow"><span class="mk-mute">Recent searches</span><button type="button" data-a="clrrec">Clear</button></div><div class="mk-chips mk-reclist">${r.map(x => `<button type="button" data-a="recent" data-q="${esc(x)}"><i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i> ${esc(x)}</button>`).join('')}</div>` : '';
  }
  async function runSearch() {
    const my = S.tok = (S.tok || 0) + 1, res = body.querySelector('#mkRes'); if (res) res.innerHTML = '<div class="mk-empty">Searching...</div>';
    try { const r = await api('/market/feed', { category: S.cat, q: S.q, cursor: 0 }); if (my !== S.tok) return; S.featured = r.featured; S.items = r.items; S.next = r.next; }
    catch (e) { if (my !== S.tok) return; toast(e.message || 'Could not search'); }
    drawResults();
  }
  function drawResults() {
    const el = body.querySelector('#mkRes'); if (!el) return; const cats = S.cfg.categories, n = S.featured.length + S.items.length;
    const head = S.q && n ? `<p class="mk-mute" style="margin:2px 0 4px">${n}${S.next ? '+' : ''} result${n === 1 ? '' : 's'} for \u201c${esc(S.q)}\u201d</p>` : '';
    el.innerHTML = head + (n ? `${S.featured.length ? `<h3 class="mk-h"><i class="fa-solid fa-star" aria-hidden="true" style="color:#15803d"></i>Featured</h3><div class="mk-strip">${S.featured.map(x => cardHtml(x)).join('')}</div>${S.items.length ? `<h3 class="mk-h">${S.q ? 'More results' : 'Newest'}</h3>` : ''}` : ''}${S.items.length ? `<div class="mk-grid">${S.items.map(x => cardHtml(x)).join('')}</div>` : ''}`
      : (S.q || S.cat ? `<div class="mk-empty"><b>No listings match${S.q ? ` \u201c${esc(S.q)}\u201d` : ''}${S.cat ? ` in ${esc(cats[S.cat] || S.cat)}` : ''}</b><br>Try a shorter word or check the spelling.<div class="mk-row">${S.q ? '<button data-a="clearq">Clear search</button>' : ''}${S.cat ? '<button data-a="cat" data-c="">All categories</button>' : ''}</div></div>` : '<div class="mk-empty">Nothing here yet. Be the first to post something.</div>'))
      + (S.next ? '<div class="mk-row"><button data-a="more">Show more</button></div>' : '');
  }
  function drawBrowse() {
    const cats = S.cfg.categories, chips = `<button data-a="cat" data-c="" class="${S.cat ? '' : 'on'}">All</button>` + Object.entries(cats).map(([k, n]) => `<button data-a="cat" data-c="${k}" class="${S.cat === k ? 'on' : ''}">${esc(n)}</button>`).join('');
    body.innerHTML = `<div class="mk-search"><div class="mk-sbox"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i><input id="mkQ" type="search" enterkeyhint="search" autocomplete="off" placeholder="Search products, brands, places" value="${esc(S.q)}" aria-label="Search the market"><button type="button" class="mk-x" data-a="clearq" aria-label="Clear search"${S.q ? '' : ' hidden'}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div></div>
      <div id="mkRec"></div><div class="mk-chips mk-catchips">${chips}</div>
      <div class="mk-note"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i><span>Heart Link does not handle payments. Meet in a public place and pay only when you have seen the item.</span></div>
      <div id="mkRes"></div><button class="p mk-fab" data-a="sell"><i class="fa-solid fa-plus"></i> Sell</button>`;
    drawRecent(); drawResults();
    const q = body.querySelector('#mkQ'), x = body.querySelector('.mk-x'); let tm;
    const norm = () => q.value.trim().replace(/\s+/g, ' ');
    q.oninput = () => { x.hidden = !q.value; clearTimeout(tm); tm = setTimeout(() => { const v = norm(); if (v === S.q) return; S.q = v; drawRecent(); runSearch(); }, 350); };
    q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(tm); S.q = norm(); saveRecent(S.q); drawRecent(); q.blur(); runSearch(); } };
  }

  /* ---------- one listing ---------- */
  async function item(id) {
    titleEl.textContent = 'Listing'; body.innerHTML = '<div class="mk-empty">Loading...</div>';
    const x = (await api('/market/get', { id })).item; S.cur = x;
    const photos = (x.photoList || []).map(u => isVid(u) ? `<video controls playsinline preload="metadata" poster="${safeUrl(poster(u))}" src="${safeUrl(u)}"></video>` : `<img alt="" src="${safeUrl(u)}">`).join('');
    const status = x.status === 'sold' ? '<span class="mk-pill b">Sold</span>' : x.status === 'review' ? '<span class="mk-pill b">Hidden: under review</span>' : x.status === 'removed' ? '<span class="mk-pill b">Removed</span>' : x.boosted ? `<span class="mk-pill g">Featured · ${left(x.boostUntil)} left</span>` : x.expired ? '<span class="mk-pill b">Expired</span>' : '';
    body.innerHTML = `<div class="mk-car">${photos}</div>
      <div class="mk-box"><div style="font-size:24px;font-weight:800">${esc(money(x.price, x.currency))}</div><div style="font-size:17px;font-weight:700;margin:2px 0 6px">${esc(x.title)}</div>
        <div>${status}<span class="mk-pill">${esc((x.category === 'other' && x.categoryOther) || (S.cfg && S.cfg.categories[x.category]) || x.category)}</span>${x.condition ? `<span class="mk-pill">${x.condition === 'new' ? 'New' : 'Used'}</span>` : ''}${x.city ? `<span class="mk-pill">${esc(x.city)}</span>` : ''}</div>
        ${actHtml(x)}
        ${x.description ? `<div class="mk-sec"><h4>Description</h4><div class="mk-desc">${fmtDesc(x.description)}</div></div>` : ''}<div class="mk-meta"><span><i class="fa-regular fa-clock" aria-hidden="true"></i>Posted ${agoL(x.createdAt)}</span></div></div>
      <div class="mk-seller-l" style="margin:14px 2px 0">Seller</div><div class="mk-box mk-who" style="margin-top:6px"><img alt="" src="${safeUrl(x.sellerPhoto)}"><div style="flex:1;min-width:0"><b>${esc(x.sellerName)}</b>${x.verified ? ' <span class="mk-pill o">Verified</span>' : ''}${x.pro ? ' <span class="mk-pill g">Pro seller</span>' : ''}</div></div>
      ${x.own ? ownerButtons(x) : `<div class="mk-row"><button class="p" data-a="msg" data-id="${esc(x.sellerId)}"><i class="fa-solid fa-comment"></i> Message seller</button>${x.wa ? `<a class="mk-wa" data-a="wa" href="${safeUrl(x.wa)}" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Chat on WhatsApp</a>` : ''}<button data-a="report" style="flex:none">Report</button></div>
        <div class="mk-safe"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i><div><b>Buy safely</b><ul><li>Meet in a public place.</li><li>Inspect the item before you pay.</li><li>Never send money in advance.</li><li>Report anything that looks like a scam.</li></ul></div></div>`}`;
  }
  function ownerButtons(x) {
    const live = x.status === 'active' && !x.expired;
    return `<div class="mk-row">${live ? `<button class="p" data-a="boost">Boost this listing</button><button class="ok" data-a="sold">Mark as sold</button>` : ''}${x.status === 'sold' || x.expired ? '<button class="ok" data-a="renew">Put back on the market</button>' : ''}</div>
      <div class="mk-row"><button data-a="edit">Edit</button><button class="d" data-a="del">Delete</button></div>${x.reports ? `<p class="mk-mute">${x.reports} member${x.reports > 1 ? 's have' : ' has'} reported this listing.</p>` : ''}`;
  }

  /* ---------- my listings ---------- */
  async function mine() {
    titleEl.textContent = 'My listings'; body.innerHTML = '<div class="mk-empty">Loading...</div>';
    if (!S.cfg) S.cfg = normCfg(await api('/market/config')); else api('/market/config').then(c => { S.cfg = normCfg(c); }).catch(() => {});
    const r = await api('/market/mine'), c = S.cfg;
    const pro = c.proUntil > Date.now();
    body.innerHTML = `<div class="mk-box"><b>${pro ? `Seller Pro · ${left(c.proUntil)} left` : 'Free seller'}</b><div class="mk-mute">You can have ${pro ? c.limits.pro : c.limits.free} active listings. You have ${r.items.filter(i => ['active', 'review'].includes(i.status)).length}.</div>
      <div class="mk-row"><button class="p" data-a="pro">${pro ? 'Extend Seller Pro' : 'Get Seller Pro'}</button><button data-a="wallet"><i class="fa-solid fa-coins"></i> ${Number(c.coins || 0).toLocaleString()} coins</button>${pro ? `<button data-a="waSet"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> ${c.wa ? 'WhatsApp: +' + esc(c.wa) : 'Add your WhatsApp'}</button>` : ''}</div>${pro && !c.wa ? '<div class="mk-mute" style="margin-top:8px">Add your WhatsApp number so buyers can chat with you from your listings.</div>' : ''}</div>
      ${r.items.length ? `<div class="mk-grid">${r.items.map(x => `<button class="mk-card" data-a="open" data-id="${esc(x.id)}"><div class="mk-ph"><img loading="lazy" alt="" src="${safeUrl(x.photo)}">${x.status !== 'active' ? `<span class="mk-tag s">${x.status === 'sold' ? 'Sold' : x.status === 'review' ? 'Hidden' : 'Removed'}</span>` : x.boosted ? '<span class="mk-tag"><i class="fa-solid fa-star" aria-hidden="true"></i>Featured</span>' : ''}</div><div class="t"><b>${esc(money(x.price, x.currency))}</b><span>${esc(x.title)}</span>${statsHtml(x)}</div></button>`).join('')}</div>` : '<div class="mk-empty">You have not posted anything yet.</div>'}
      <button class="p mk-fab" data-a="sell"><i class="fa-solid fa-plus"></i> Sell</button>`;
  }

  /* ---------- sell / edit ---------- */
  function shrink(file) {
    return new Promise((ok, no) => { const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { const m = Math.min(1, 1280 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * m); c.height = Math.round(im.height * m);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => b ? ok(b) : no(new Error('Could not read that photo')), 'image/jpeg', 0.82); }; im.onerror = () => { URL.revokeObjectURL(u); no(new Error('That file is not a photo')); }; im.src = u; });
  }
  function cloudPost(cloud, vid, fd, onp) {
    return new Promise((ok, no) => { const x = new XMLHttpRequest();
      x.open('POST', `https://api.cloudinary.com/v1_1/${cloud}/${vid ? 'video' : 'image'}/upload`); x.timeout = 180000; x.upload.onprogress = e => e.lengthComputable && onp(e.loaded / e.total);
      x.onload = () => { let j = null; try { j = JSON.parse(x.responseText); } catch {}
        if (j && j.secure_url) return ok({ url: j.secure_url, id: j.public_id, ...(vid ? { type: 'video' } : {}) });
        console.warn('market upload failed', x.status, x.responseText); no(new Error((j && j.error && j.error.message) || ('Upload failed (' + x.status + ')'))); };
      x.onerror = () => no(new Error('No connection to the photo server')); x.ontimeout = () => no(new Error('Upload timed out. Try a smaller file.')); x.send(fd); });
  }
  async function upload(blob, onp, kind) {
    const vid = kind === 'video', uid = HL().me(), want = `flc-market/${uid}/`, fd = new FormData();
    fd.append('upload_preset', 'ml_default'); fd.append('public_id', want + Date.now().toString(36) + Math.random().toString(16).slice(2, 14)); fd.append('file', blob, vid ? 'v.mp4' : 'p.jpg');
    let r = null;
    try { r = await cloudPost('mi7osvee', vid, fd, onp); } catch (e) { console.warn('market: unsigned upload failed, retrying with a signed upload:', e && e.message); }
    if (!r || !String(r.id).includes(want)) {      // the server drops any picture that is not stored as flc-market/<uid>/..., so retry with the server-signed upload, which always names it correctly
      if (r) console.warn('market: Cloudinary saved the file as', r.id, '(expected a name containing', want + '), retrying with a signed upload');
      const sg = await api('/market/signature', {}), sfd = new FormData(); Object.entries(sg.fields || {}).forEach(([k, v]) => sfd.append(k, v)); sfd.append('file', blob, vid ? 'v.mp4' : 'p.jpg');
      r = await cloudPost(sg.cloudName || 'mi7osvee', vid, sfd, onp);
    }
    return r;
  }
  async function sell(editId) {
    if (!S.cfg) S.cfg = normCfg(await api('/market/config'));
    let x = null; if (editId) x = (await api('/market/get', { id: editId })).item;
    titleEl.textContent = x ? 'Edit listing' : 'Sell something';
    S.form = { id: x ? x.id : '', photos: x ? (x.photos || []).slice() : [] };
    const c = S.cfg, cats = Object.entries(c.categories).map(([k, n]) => `<option value="${k}"${x && x.category === k ? ' selected' : ''}>${esc(n)}</option>`).join('');
    body.innerHTML = `<div class="mk-box"><label>Photos and video<small>Up to ${c.limits.photos} in all. One video, 60 seconds at most.</small></label><div class="mk-pics" id="mkPics"></div><input id="mkFile" type="file" accept="image/*,video/*" multiple hidden><div class="mk-bar" id="mkBar" hidden><i></i></div>
      <label for="mkT">Title</label><input id="mkT" maxlength="80" placeholder="What are you selling?" value="${esc(x ? x.title : '')}">
      <div class="mk-row"><div><label for="mkP">Price <small>Optional</small></label><input id="mkP" inputmode="decimal" placeholder="e.g. 8500" value="${x && x.price != null ? x.price : ''}"></div><div><label for="mkCur">Currency</label><select id="mkCur"><option value="NGN">₦ Naira</option><option value="USD"${x && x.currency === 'USD' ? ' selected' : ''}>$ Dollar</option></select></div></div>
      <div class="mk-row"><div><label for="mkC">Category</label><select id="mkC"><option value="">Choose</option>${cats}</select><input id="mkCO" maxlength="40" placeholder="What kind of item is it?" aria-label="Type of item" style="margin-top:8px;${x && x.category === 'other' ? '' : 'display:none'}" value="${esc(x && x.category === 'other' ? (x.categoryOther || '') : '')}"></div><div><label for="mkN">Condition</label><select id="mkN"><option value="">Not applicable</option><option value="new"${x && x.condition === 'new' ? ' selected' : ''}>New</option><option value="used"${x && x.condition === 'used' ? ' selected' : ''}>Used</option></select></div></div>
      <label for="mkD">Description</label><textarea id="mkD" rows="4" maxlength="1000" placeholder="Size, colour, where you can meet...">${esc(x ? x.description : '')}</textarea>
      <ul class="mk-fine">${c.contactsAllowed ? '' : '<li>No phone numbers, links or social handles. Buyers message you in the app.</li>'}<li>Weapons, drugs, adult items, stolen or fake goods are not allowed.</li><li>Heart Link does not take any money for your items.</li></ul>
      <div class="mk-row"><button class="p" data-a="post" id="mkPost">${x ? 'Save changes' : 'Post listing'}</button></div></div>`;
    drawPics(); body.querySelector('#mkFile').onchange = onPick;
    const selC = body.querySelector('#mkC'), co = body.querySelector('#mkCO');
    const pr = body.querySelector('#mkP'); pr.value = fmtAmt(pr.value); pr.addEventListener('input', () => { pr.value = fmtAmt(pr.value); });
    selC.onchange = () => { co.style.display = selC.value === 'other' ? '' : 'none'; if (selC.value === 'other') co.focus(); };
  }
  function drawPics() {
    const el = body.querySelector('#mkPics'), max = S.cfg.limits.photos; if (!el) return;
    el.innerHTML = S.form.photos.map((p, i) => `<div><img alt="" src="${safeUrl(p.type === 'video' ? poster(p.url, 200) : p.url)}">${p.type === 'video' ? '<i class="fa-solid fa-play pl" aria-hidden="true"></i>' : ''}<button class="d" data-a="rmpic" data-i="${i}" aria-label="Remove photo">×</button></div>`).join('') + (S.form.photos.length < max ? '<button class="mk-add" data-a="pick" aria-label="Add photo">+</button>' : '');
  }
  function vidCheck(f) {
    return new Promise((ok, no) => { if (f.size > 50 * 1048576) return no(new Error('That video is too large. Keep it under 50 MB.'));
      const v = document.createElement('video'), u = URL.createObjectURL(f); v.preload = 'metadata';
      v.onloadedmetadata = () => { URL.revokeObjectURL(u); v.duration > 61 ? no(new Error('That video is too long. Keep it under 60 seconds.')) : ok(); };
      v.onerror = () => { URL.revokeObjectURL(u); no(new Error('That video cannot be read. Try an MP4.')); }; v.src = u; });
  }
  async function onPick(e) {
    const files = [...e.target.files], max = S.cfg.limits.photos, maxV = S.cfg.limits.videos || 1, bar = body.querySelector('#mkBar'); e.target.value = '';
    console.log('market: picked', files.map(f => f.type + ' ' + f.size)); if (files.length) toast('Adding photo...');
    for (const f of files) { if (S.form.photos.length >= max) break;
      try { const vid = /^video\//.test(f.type);
        if (vid && S.form.photos.filter(p => p.type === 'video').length >= maxV) throw new Error('Only one video per listing');
        if (vid) await vidCheck(f);
        console.log('market: preparing'); bar.hidden = false; bar.firstChild.style.width = '4%'; const blob = vid ? f : await shrink(f);
        S.form.photos.push(await upload(blob, p => { bar.firstChild.style.width = Math.max(4, Math.round(p * 100)) + '%'; }, vid ? 'video' : 'image')); drawPics(); } catch (err) { toast(err.message || 'Could not add that file'); } }
    bar.hidden = true;
  }
  async function post(btn) {
    const v = id => body.querySelector(id).value, f = S.form;
    if (!f.photos.some(p => p.type !== 'video')) return toast('Add at least one photo (a video alone is not enough)');
    if (v('#mkC') === 'other' && v('#mkCO').trim().length < 2) return toast('Type what kind of item this is');
    const data = { id: f.id, title: v('#mkT'), price: v('#mkP').replace(/,/g, ''), currency: v('#mkCur'), category: v('#mkC'), categoryOther: v('#mkC') === 'other' ? v('#mkCO').trim() : '', condition: v('#mkN'), description: v('#mkD'), photos: f.photos };
    btn.disabled = true; const t = btn.textContent; btn.textContent = 'Saving...';
    try { const url = f.id ? '/market/update' : '/market/create'; let r; try { r = await api(url, data); } catch (e0) { if (/Pick a category/i.test((e0 && e0.message) || '') && VEH[data.category]) r = await api(url, { ...data, categoryOther: VEH[data.category], category: 'other' }); else throw e0; } toast(f.id ? 'Saved' : 'Your listing is live'); S.items = []; if (!f.id && S.onCreated) { const cb = S.onCreated; S.onCreated = null; close(); try { cb(r.id); } catch (e2) { console.warn('after listing', e2); } return; } S.stack = [{ view: 'browse' }]; await render('item', f.id || r.id); }
    catch (e) { console.warn('market save failed:', (e && e.status) || '', (e && e.message) || e, JSON.stringify(f.photos.map(p => p.id))); toast(e.message); btn.disabled = false; btn.textContent = t; }
  }

  /* ---------- sheets: report, boost, pro ---------- */
  let sheet;
  function openSheet(html) { ensure(); closeSheet(); sheet = document.createElement('div'); sheet.className = 'mk-sheet'; sheet.innerHTML = `<div>${html}</div>`; root.appendChild(sheet); root.classList.add('mk-sheeted'); }
  function closeSheet() { if (sheet) { sheet.remove(); sheet = null; } if (root) root.classList.remove('mk-sheeted'); }
  function reportSheet() {
    openSheet(`<h3>Report this listing</h3><p class="mk-mute">Three different members reporting hides it until our team looks at it.</p>
      <select id="mkRs" aria-label="Reason"><option value="scam">Scam or fraud</option><option value="prohibited">Not allowed (weapons, drugs, adult, stolen)</option><option value="fake">Fake or misleading</option><option value="offensive">Offensive</option><option value="spam">Spam</option><option value="other">Something else</option></select>
      <textarea id="mkRd" rows="3" maxlength="500" placeholder="Tell us more (optional)" style="margin-top:8px"></textarea><div class="mk-row"><button data-a="closeSheet">Cancel</button><button class="p" data-a="sendReport">Send report</button></div>`);
  }
  async function boostSheet() {
    const c = S.cfg = normCfg(await api('/market/config'));
    openSheet(`<h3>Boost this listing</h3><p class="mk-mute">A boosted listing is shown at the top of the market for the days you choose, so more people see it. You have ${Number(c.coins).toLocaleString()} coins.</p>
      ${Object.entries(c.boosts).map(([k, b]) => `<button class="mk-opt" data-a="doBoost" data-p="${k}"><span>${b.days} days</span><b>${b.coins} coins</b></button>`).join('')}<div class="mk-row"><button data-a="buycoins" data-from="boost"><i class="fa-solid fa-coins"></i> Buy coins</button><button data-a="closeSheet">Close</button></div>`);
  }
  async function proSheet() {
    const c = S.cfg = normCfg(await api('/market/config'));
    openSheet(`<h3>Seller Pro</h3><p class="mk-mute">${c.pro.days} days of Seller Pro: up to ${c.limits.pro} active listings instead of ${c.limits.free}, a Pro seller badge, a Chat on WhatsApp button on your listings, and your listings are shown to every member in Spotlight. You have ${Number(c.coins).toLocaleString()} coins.</p>
      <button class="mk-opt p" data-a="doPro"><span>${c.pro.days} days</span><b>${c.pro.coins} coins</b></button><div class="mk-row"><button data-a="buycoins" data-from="pro"><i class="fa-solid fa-coins"></i> Buy coins</button><button data-a="closeSheet">Close</button></div>`);
  }
  function waSheet() {
    openSheet(`<h3>Your WhatsApp number</h3><p class="mk-mute">Buyers who tap Chat on WhatsApp on your listings will message this number, with the item and its picture already in the message. Only Seller Pro listings show the button. Use your country code, for example 2348031234567 (or 08031234567).</p>
      <input id="mkWa" inputmode="tel" autocomplete="tel" placeholder="2348031234567" value="${esc((S.cfg && S.cfg.wa) || '')}" aria-label="WhatsApp number"><div class="mk-row"><button data-a="closeSheet">Cancel</button><button class="p" data-a="saveWa">Save</button></div>${S.cfg && S.cfg.wa ? '<div class="mk-row"><button class="d" data-a="clearWa">Remove my number</button></div>' : ''}`);
  }
  /* Buy coins: opens the app's Google Play top-up sheet right on top of the Marketplace. The Marketplace is only hidden (not closed), so when the
     sheet closes the member is back on the same listing with the Boost / Seller Pro sheet re-opened and the new coin balance showing. */
  function buyCoins(from) {
    if (typeof window.payChoice !== 'function') { toast('Google Play could not open. Refresh the app and try again.'); return; }
    closeSheet(); root.style.visibility = 'hidden';
    const modal = document.getElementById('checkoutModal');
    const back = () => { root.style.visibility = ''; if (from === 'pro') proSheet().catch(() => {}); else if (from === 'boost') boostSheet().catch(() => {}); };
    try { window.payChoice(); } catch { back(); return; }
    if (!modal) return back();
    const mo = new MutationObserver(() => { if (modal.classList.contains('hidden')) { mo.disconnect(); back(); } });
    mo.observe(modal, { attributes: true, attributeFilter: ['class'] });
  }
  function needCoins(e, from) { if (e && /INSUFFICIENT/.test(e.message || '')) { toast('You need more coins. Opening Google Play...'); buyCoins(from); return true; } return false; }

  /* ---------- clicks ---------- */
  async function onClick(e) {
    if (sheet && e.target === sheet) return closeSheet();   // tap on the dark area closes the sheet
    const t = e.target.closest('[data-a]'); if (!t) return; const d = t.dataset, a = d.a;
    try {
      if (a === 'closeSheet') return closeSheet();
      if (a === 'descmore') { const w = t.previousElementSibling, on = w.classList.toggle('open'); t.classList.toggle('on', on); t.setAttribute('aria-expanded', on ? 'true' : 'false'); t.querySelector('span').textContent = on ? 'Show less' : 'Show more'; return; }
      if (a === 'retry') return render(S.view, S.arg);
      if (a === 'open') { if (S.q) saveRecent(S.q); return go('item', d.id); }
      if (a === 'cat') { S.cat = d.c; body.querySelectorAll('.mk-catchips button').forEach(b => b.classList.toggle('on', b.dataset.c === S.cat)); return runSearch(); }
      if (a === 'clearq') { S.q = ''; const q = body.querySelector('#mkQ'); if (q) { q.value = ''; q.focus(); } const x = body.querySelector('.mk-x'); if (x) x.hidden = true; drawRecent(); return runSearch(); }
      if (a === 'recent') { S.q = d.q; const q = body.querySelector('#mkQ'); if (q) q.value = d.q; const x = body.querySelector('.mk-x'); if (x) x.hidden = false; drawRecent(); return runSearch(); }
      if (a === 'clrrec') { try { localStorage.removeItem('mk_recent'); } catch {} return drawRecent(); }
      if (a === 'more') { t.disabled = true; await load(false); return drawResults(); }
      if (a === 'sell') return go('sell');
      if (a === 'edit') return go('sell', S.cur.id);
      if (a === 'pick') return body.querySelector('#mkFile').click();
      if (a === 'rmpic') { S.form.photos.splice(Number(d.i), 1); return drawPics(); }
      if (a === 'post') return post(t);
      if (a === 'msg') { close(); return window.startDM ? window.startDM(d.id) : toast('Open the seller profile to message them'); }
      if (a === 'buycoins') return buyCoins(d.from);
      if (a === 'wallet') { close(); return window.switchTab && window.switchTab('wallet'); }
      if (a === 'wa') { if (S.cur) api('/market/wa-click', { id: S.cur.id }).catch(() => {}); return; }      // the link itself opens WhatsApp
      if (a === 'waSet') return waSheet();
      if (a === 'saveWa' || a === 'clearWa') { const v = a === 'clearWa' ? '' : document.getElementById('mkWa').value; t.disabled = true; try { const r = await api('/market/whatsapp', { number: v }); S.cfg.wa = r.wa; closeSheet(); toast(r.wa ? 'WhatsApp number saved' : 'WhatsApp number removed'); return render('mine'); } catch (err) { t.disabled = false; throw err; } }
      if (a === 'like') return likeListing();
      if (a === 'share') return shareListing();
      if (a === 'report') return reportSheet();
      if (a === 'sendReport') { const r = document.getElementById('mkRs').value, dt = document.getElementById('mkRd').value; t.disabled = true; await api('/market/report', { id: S.cur.id, reason: r, details: dt }); closeSheet(); return toast('Thank you. We will look at this listing.'); }
      if (a === 'boost') return boostSheet();
      if (a === 'pro') return proSheet();
      if (a === 'doBoost') { t.disabled = true; try { await api('/market/boost', { id: S.cur.id, plan: d.p }); closeSheet(); toast('Your listing is featured'); S.items = []; return render('item', S.cur.id); } catch (err) { t.disabled = false; if (!needCoins(err, 'boost')) throw err; return; } }
      if (a === 'doPro') { t.disabled = true; try { await api('/market/pro', {}); closeSheet(); toast('Seller Pro is on'); return render('mine'); } catch (err) { t.disabled = false; if (!needCoins(err, 'pro')) throw err; return; } }
      if (a === 'sold' || a === 'renew') { await api('/market/status', { id: S.cur.id, status: a === 'sold' ? 'sold' : 'active' }); S.items = []; toast(a === 'sold' ? 'Marked as sold' : 'Back on the market'); return render('item', S.cur.id); }
      if (a === 'del') { if (!confirm('Delete this listing? This cannot be undone.')) return; await api('/market/delete', { id: S.cur.id }); S.items = []; toast('Deleted'); return back(); }
    } catch (err) { toast(err.message || 'Something went wrong'); if (t && t.disabled) t.disabled = false; }
  }

  false && (window.openMarketplace = function () { show(); S.stack = []; S.cat = S.cat || ''; render('browse', true); });   // superseded: could not open one listing
  /* openMarketplace()          -> Marketplace browse screen (unchanged)
     openMarketplace(listingId) -> opens that listing directly; Back goes to browse. Used by the Marketplace strip on the Moments tab. */
  window.openMarketplace = function (listingId) {
    show(); S.cat = S.cat || '';
    if (typeof listingId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(listingId)) { S.stack = [{ view: 'browse', arg: false }]; render('item', listingId); }
    else { S.stack = []; render('browse', true); }
  };
  window.openMarketplace._ready = true;
  /* Live room: open the new-listing form straight away; when the listing is published the marketplace closes and cb(listingId) runs. */
  window.openMarketplace.sellForLive = function (cb) { show(); S.stack = []; S.onCreated = typeof cb === 'function' ? cb : null; render('sell'); };
  /* A shared link (/m/<id> sends people to /?mk=<id>): remember the listing, and open it as soon as the member is signed in. */
  (function () {
    try { const q = new URLSearchParams(location.search), id = q.get('mk'); if (id && /^[A-Za-z0-9_-]{1,64}$/.test(id)) { sessionStorage.setItem('flc_mk', id); q.delete('mk'); history.replaceState(history.state, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } } catch {}
    let id = null; try { id = sessionStorage.getItem('flc_mk'); } catch {} if (!id) return;
    let tries = 0; const tm = setInterval(() => {
      if (++tries > 900) return clearInterval(tm);      // gives up after about 15 minutes
      let me = ''; try { me = HL().me && HL().me(); } catch {} if (!me) return;
      clearInterval(tm); try { sessionStorage.removeItem('flc_mk'); } catch {} window.openMarketplace(id);
    }, 1000);
  })();
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && root && !root.hidden) { if (sheet) closeSheet(); else back(); } });
})();