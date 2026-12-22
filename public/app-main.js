import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, deleteUser, reauthenticateWithCredential, EmailAuthProvider } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getMessaging, getToken, deleteToken, isSupported as fcmSupported } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, getDocs, addDoc, collection, query, where, orderBy, limit, startAfter, onSnapshot, runTransaction, serverTimestamp, increment, arrayUnion, deleteDoc, deleteField, getAggregateFromServer, count as fsCount, sum as fsSum } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* ============ CONFIG — fill these in ============ */
const firebaseConfig = false && { apiKey:"", authDomain:"", projectId:"", storageBucket:"", messagingSenderId:"", appId:"" } || {
  apiKey: "AIzaSyD6x9xwLcl4iPhvBA9_lCsFDaHJyJNyg44",
  authDomain: "love-connect-d9fdb.firebaseapp.com",
  projectId: "love-connect-d9fdb",
  storageBucket: "love-connect-d9fdb.firebasestorage.app",
  messagingSenderId: "978905926948",
  appId: "1:978905926948:web:79fb3e90b1e1a6555437b1"
};
const CLOUDINARY = false && { cloudName:"", uploadPreset:"" } || { cloudName:"mi7osvee", uploadPreset:"ml_default" };          // unsigned upload preset
const VAPID_KEY = "BIOA1Vshh7vgXckEEp4gDSk7qVAgulNye49Em-YAnyiiPgV_0DkmlghOmBzmSQAZohMGSkb9Rb93w4SC-aQaGJU";   // <-- Firebase console > Project settings > Cloud Messaging > Web Push certificates > "Key pair" (needed for alerts when the app is closed)
const PROMO_TOKENS = 120, CALL_COST_PER_MIN = 10, CREATOR_SHARE = 0.8;
const CALLS_ENABLED = true;  // calls are billed by the server (Render) and use Agora for media
/* The app and the server are one Render Web Service, so on the live site the server is simply this same address.
   When the page is opened from localhost / a file (a local preview), there is no server on that address (that was the "Server error 404"),
   so it asks once for your Render URL and remembers it. Paste it as RENDER_URL below to stop being asked. */
const RENDER_URL = '';   // e.g. 'https://your-service.onrender.com'
const FLC_LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|)$/.test(location.hostname) || location.protocol === 'file:';
const API_BASE = (() => {
  if (!FLC_LOCAL) return location.origin;      // live site: the server is this same address
  let u = RENDER_URL || '';
  try { const q = new URLSearchParams(location.search).get('api'); if (q) { u = q; localStorage.setItem('flc_api', q); } } catch {}
  try { u = u || localStorage.getItem('flc_api') || ''; } catch {}
  u = String(u).trim(); if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
  return u ? u.replace(/\/+$/, '') : '';       // empty = not connected yet (the connect box below asks for it)
})();
/* Connect box: shown in a local preview (file:// or localhost) until a server address is saved. No prompt() (preview apps block it). */
function flcServerBox(msg){
  if (!FLC_LOCAL || document.getElementById('flcSrv')) return;
  const d = document.createElement('div'); d.id = 'flcSrv';
  d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(17,24,39,.72);display:flex;align-items:center;justify-content:center;padding:22px;font-family:system-ui,sans-serif';
  d.innerHTML = `<div style="background:#fff;color:#111827;border-radius:22px;padding:22px 20px;width:100%;max-width:380px;box-shadow:0 20px 50px rgba(0,0,0,.4)"><h3 style="font-size:18px;font-weight:800;margin:0 0 6px">Connect to your server</h3><p style="font-size:13px;color:#6b7280;margin:0 0 12px;line-height:1.4">${msg || 'This page is running from a file, so it has no server. Paste your Render address.'}</p><input id="flcSrvIn" type="url" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="https://your-service.onrender.com" value="${API_BASE}" style="width:100%;box-sizing:border-box;padding:13px 14px;border:1.5px solid #f9a8d4;border-radius:14px;background:#fdf2f8;font-size:15px;outline:0"><p id="flcSrvMsg" style="font-size:12.5px;color:#b91c1c;margin:8px 0 0;min-height:16px"></p><div style="display:flex;gap:10px;margin-top:8px"><button type="button" id="flcSrvX" style="flex:1;padding:13px;border-radius:999px;border:1px solid #d1d5db;background:#fff;font-weight:700">Later</button><button type="button" id="flcSrvGo" style="flex:1.4;padding:13px;border-radius:999px;background:#db2777;color:#fff;font-weight:800">Connect</button></div></div>`;
  document.body.appendChild(d);
  const msgEl = d.querySelector('#flcSrvMsg'), inp = d.querySelector('#flcSrvIn');
  d.querySelector('#flcSrvX').onclick = () => d.remove();
  d.querySelector('#flcSrvGo').onclick = async () => {
    let u = inp.value.trim(); if (!u) { msgEl.textContent = 'Paste the address first.'; return; }
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u; u = u.replace(/\/+$/, ''); msgEl.style.color = '#6b7280'; msgEl.textContent = 'Checking… (a sleeping Render server can take up to a minute)';
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 70000), r = await fetch(u + '/fx/rates', { signal: ctl.signal }); clearTimeout(t);
      if (!r.ok) throw new Error('The server answered ' + r.status + '. Check the address.');
      localStorage.setItem('flc_api', u); msgEl.style.color = '#15803d'; msgEl.textContent = 'Connected. Reloading…'; setTimeout(() => location.reload(), 500);
    } catch (e) { msgEl.style.color = '#b91c1c'; msgEl.textContent = e.name === 'AbortError' ? 'No answer. Is the Render service running?' : (e.message === 'Failed to fetch' ? 'Cannot reach that address. Check it and your internet.' : e.message); }
  };
}
window.flcServerBox = flcServerBox;   // from the browser console: flcServerBox() to change the server
if (FLC_LOCAL && !API_BASE) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => flcServerBox()); else flcServerBox(); }
const PACKS = [{id:'starter',tokens:50,bonus:5,usd:0.99,desc:'Good for 5+ minutes of calls'},{id:'popular',tokens:150,bonus:15,usd:2.99,desc:'Great value'},{id:'mega',tokens:500,bonus:100,usd:8.99,desc:'Best value'}];
const ptot = p => p.tokens + (p.bonus||0);      // tokens credited for a pack: base + bonus   // USD; the server sends the real prices (see loadPayoutCfg)
const FL_ICO = Object.fromEntries(Object.entries({
  '🌹':['fa-spa','rose'],'☕':['fa-mug-hot',''],'💖':['fa-heart','rose'],'💕':['fa-heart','rose'],'💘':['fa-heart-circle-bolt','rose'],'♥':['fa-heart','rose'],'❤':['fa-heart','rose'],
  '🏎':['fa-car-side',''],'💍':['fa-ring',''],'🪙':['fa-coins',''],'🎤':['fa-microphone',''],'👋':['fa-hand',''],'✨':['fa-wand-magic-sparkles',''],'💬':['fa-comment-dots','sky'],
  '💌':['fa-envelope-open-text','rose'],'🧸':['fa-paw',''],'🥂':['fa-champagne-glasses',''],'🍫':['fa-cookie-bite',''],'👑':['fa-crown',''],'💎':['fa-gem','sky'],
  '⚜':['fa-stamp',''],'🦚':['fa-feather-pointed','green'],'🏰':['fa-chess-rook',''],'🏆':['fa-trophy',''],'🍾':['fa-wine-bottle',''],'💰':['fa-sack-dollar',''],
  '✈':['fa-plane','sky'],'🏝':['fa-umbrella-beach',''],'🛥':['fa-sailboat','sky'],'🔥':['fa-fire',''],'🌟':['fa-star',''],'⭐':['fa-star',''],'🎆':['fa-burst',''],
  '🎇':['fa-wand-sparkles',''],'🌈':['fa-rainbow','sky'],'🎟':['fa-ticket',''],'📊':['fa-chart-simple',''],'✔':['fa-circle-check','green'],'🎥':['fa-video',''],'📷':['fa-camera',''],'📸':['fa-camera',''],'📞':['fa-phone',''],
  '🥇':['fa-medal',''],'🥈':['fa-medal','silver'],'🥉':['fa-medal','bronze'],'😊':['fa-face-smile',''],'🥁':['fa-drum',''],'⚽':['fa-futbol',''],'🍲':['fa-bowl-food',''],'💃':['fa-person-dress',''],'🎸':['fa-guitar',''],'💸':['fa-money-bill-wave',''],'🚘':['fa-car',''],'⌚':['fa-clock',''],'🚙':['fa-truck-monster',''],'🏟':['fa-futbol','']
}).map(([k,v])=>[k,v]));
/* ico(e): an emoji from the gift/sticker data (or from older messages) drawn as a classic gold icon. Unknown emoji stay as they are. */
function ico(e){ const k=String(e||'').replace(/\uFE0F/g,''), m=FL_ICO[k]; return m?`<i class="fa-solid ${m[0]} fl-ic ${m[1]}" aria-hidden="true"></i>`:String(e||''); }
/* rich(t): escape the text, then turn any known emoji in it into icons. */
function rich(t){ return esc(t).replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u2B50][\uFE0F]?/gu, m=>ico(m)); }
const GIFTS = [{name:'Rose',emoji:'🌹',cost:2,img:'rose.webp'},{name:'Coffee',emoji:'☕',cost:5},{name:'Golden Heart',emoji:'💖',cost:10},{name:'Princess',emoji:'👑',cost:20,img:'t-princess.webp'},
  {name:'Teddy Bear',emoji:'🧸',cost:30,img:'t-teddy-bear.webp'},{name:'Swallow & Soup',emoji:'🍲',cost:40,img:'t-swallow-soup.webp'},{name:'Luxury Ride',emoji:'🏎️',cost:50},
  {name:'Football',emoji:'⚽',cost:60,img:'t-football.webp'},{name:'Gift Box',emoji:'🎁',cost:70,img:'t-gift-box.webp'},{name:'Royal Drum',emoji:'🥁',cost:75,img:'t-royal-drum.webp'},{name:'Crystal Penlight',emoji:'✨',cost:80,img:'t-crystal-penlight.webp'},
  {name:'Dance Party',emoji:'💃',cost:90,img:'t-dance-party.webp'},{name:'Diamond Ring',emoji:'💍',cost:100,img:'t-diamond-ring.webp'},{name:'Heart Link Bouquet',emoji:'💐',cost:120,img:'t-heartlink-bouquet.webp'},
  {name:'Aura Nocturne',emoji:'🧴',cost:140,img:'t-aura-nocturne.webp'},{name:'Kisser',emoji:'😘',cost:180},{name:'Heart Link Token',emoji:'🪙',cost:200,img:'t-heart-link-token.webp'},{name:'Money Gun',emoji:'💸',cost:250,img:'t-money-gun.webp'},
  {name:'Heart Link Chronometer',emoji:'🕰️',cost:350,img:'t-heartlink-chronometer.webp'},{name:'Diamond Guitar',emoji:'🎸',cost:400,img:'t-diamond-guitar.webp'},
  {name:'Loyal Shepherd',emoji:'🐕',cost:450,img:'t-loyal-shepherd.webp'},{name:'Champions Cup',emoji:'🏆',cost:500,img:'t-champions-cup.webp'},{name:'Heart Windmill',emoji:'🏡',cost:550,img:'t-heart-windmill.webp'},{name:'Golden Lion',emoji:'🦁',cost:600,img:'t-golden-lion.webp'},{name:'Dream Team',emoji:'⚽',cost:650,img:'t-dream-team.webp'},
  {name:'Diamond SUV',emoji:'🚘',cost:750,img:'t-diamond-suv.webp'},{name:'Heart Link Victory',emoji:'🏅',cost:800,img:'t-heartlink-victory.webp'},{name:'Royal Limousine',emoji:'🚘',cost:900,img:'t-royal-limousine.webp'},{name:'Football Arena',emoji:'🏟️',cost:1000,img:'t-football-arena.webp'},
  {name:'Private Jet',emoji:'✈️',cost:1250,img:'t-private-jet.webp'},{name:'Universe',emoji:'🌌',cost:1500,img:'t-universe.webp'},{name:'Luxury Yacht',emoji:'🛥️',cost:1750,img:'t-luxury-yacht.webp'},{name:'Coin Vault',emoji:'🏦',cost:2000,img:'t-coin-vault.webp'},
  {name:'Candy Parade',emoji:'🍬',cost:150,img:'t-candy-parade.webp'},{name:'Tender Kiss',emoji:'💋',cost:260,img:'t-tender-kiss.webp'},{name:'Orchard Blessing',emoji:'🍎',cost:220,img:'t-orchard-blessing.webp'},{name:'Sweet Heaven',emoji:'🍨',cost:300,img:'t-sweet-heaven.webp'},{name:'Movie Date',emoji:'🍿',cost:320,img:'t-movie-date.webp'},{name:'Chocolate Fountain',emoji:'🍫',cost:380,img:'t-chocolate-fountain.webp'},{name:'Studio Premiere',emoji:'🎬',cost:1100,img:'t-studio-premiere.webp'}];
GIFTS.sort((a,b)=>a.cost-b.cost);
/* The premium gifts have pictures/clips in the "gifts" folder next to index.html (see GIFT_ASSETS). gIcon(g): thumbnail if the gift has one, else the classic icon. */
const GIFT_ASSETS = 'gifts/';
/* Premium vector icons for every gift: gold / ruby / silver gradients, hairline bronze outline. They are the default picture, and also the fallback whenever a photo in /gifts is missing or fails to load. */
const GIFT_SVG=(()=>{
  const G='url(#glG)', R='url(#glR)', S='url(#glS)', B='url(#glB)', K='#3b0a24';
  const sv=i=>`<svg class="gf-svg" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="#7c4a03" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round">${i}</svg>`;
  const wheel=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#1f0a1a"/><circle cx="${x}" cy="${y}" r="${r*.42}" fill="${S}" stroke="none"/>`;
  const mane=Array.from({length:10},(_,k)=>{ const a=k*Math.PI/5; return `<circle cx="${(32+20*Math.cos(a)).toFixed(1)}" cy="${(32+20*Math.sin(a)).toFixed(1)}" r="8" fill="#d99a1f"/>`; }).join('');
  const suv=(fill,extra)=>`<path d="M6 46V32c0-3 2-5 5-5l4-11c1-2 2-3 4-3h26c2 0 3 1 4 3l4 11c3 0 5 2 5 5v14z" fill="${fill}"/><path d="M18 17h28l3 9H15z" fill="#bae6fd"/><path d="M32 17v9" stroke="#7c4a03"/><circle cx="12" cy="36" r="2.4" fill="#fde68a"/><circle cx="52" cy="36" r="2.4" fill="#fde68a"/>${wheel(17,47,6)}${wheel(47,47,6)}${extra||''}`;
  const clock=(cx,cy,r)=>`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${G}"/><circle cx="${cx}" cy="${cy}" r="${r-4.5}" fill="#fffbeb"/><path d="M${cx} ${cy-r+7}v2M${cx} ${cy+r-9}v2M${cx-r+7} ${cy}h2M${cx+r-9} ${cy}h2" stroke="#7c4a03" stroke-width="1.4"/><path d="M${cx} ${cy}V${cy-8}M${cx} ${cy}l5.500 3.500" stroke="${K}" stroke-width="1.6"/>`;
  return {
    'Rose':sv(`<path d="M32 38v18" stroke="#166534" stroke-width="2"/><path d="M32 51c-7 0-11-4-12-9 7-1 11 3 12 9z" fill="#22c55e" stroke="#166534"/><path d="M32 8c-9 0-15 6-15 14 0 7 5 13 15 16 10-3 15-9 15-16 0-8-6-14-15-14z" fill="${R}"/><path d="M24 20c2-4 8-6 12-3 3 2 3 7-1 9-4 2-9 0-9-4M28 22c1-2 4-2 5 0" stroke="#fff" stroke-opacity=".6"/>`),
    'Coffee':sv(`<path d="M20 8c-3 4 3 6 0 11M28 6c-3 4 3 7 0 13M36 8c-3 4 3 6 0 11" stroke="#b7791f" stroke-width="1.6"/><path d="M12 26h32v9c0 10-7 17-16 17s-16-7-16-17z" fill="${G}"/><path d="M44 29h3c4 0 6 3 6 6s-2 6-6 6h-4" stroke-width="2.4"/><ellipse cx="28" cy="54" rx="19" ry="3.500" fill="${S}"/>`),
    'Golden Heart':sv(`<path d="M32 55C13 42 8 28 15 19c5-6 14-5 17 3 3-8 12-9 17-3 7 9 2 23-17 36z" fill="${R}" stroke="#b7791f" stroke-width="2"/><path d="M19 24c2-4 7-4 9-1" stroke="#fff" stroke-opacity=".65" stroke-width="2"/>`),
    'Teddy Bear':sv(`<circle cx="17" cy="16" r="7" fill="${G}"/><circle cx="47" cy="16" r="7" fill="${G}"/><path d="M18 56c1-8 7-11 14-11s13 3 14 11z" fill="${G}"/><circle cx="32" cy="30" r="19" fill="${G}"/><ellipse cx="32" cy="37" rx="8.500" ry="6.500" fill="#fde68a"/><path d="M29 34h6l-3 3.500z" fill="${K}"/><circle cx="25" cy="27" r="2" fill="${K}" stroke="none"/><circle cx="39" cy="27" r="2" fill="${K}" stroke="none"/><path d="M26 49l6-3 6 3-6 3z" fill="${R}"/>`),
    'Swallow & Soup':sv(`<path d="M22 6c-3 4 3 6 0 10M32 4c-3 4 3 7 0 12M42 6c-3 4 3 6 0 10" stroke="#b7791f" stroke-width="1.6"/><path d="M20 33c0-10 5-15 12-15s12 5 12 15z" fill="#fef3c7"/><path d="M8 33h48c0 13-10 21-24 21S8 46 8 33z" fill="${G}"/><ellipse cx="32" cy="33" rx="24" ry="4.500" fill="#d97706"/><path d="M24 57h16" stroke-width="2.4"/>`),
    'Luxury Ride':sv(`<path d="M6 44v-5c0-4 3-6 8-7l9-8c2-2 4-3 7-3h7c4 0 7 2 10 6l4 4c6 1 9 3 9 8v5z" fill="${R}"/><path d="M25 29l6-5h8c3 0 5 2 7 5z" fill="#bae6fd"/>${wheel(19,44,6)}${wheel(47,44,6)}<path d="M8 40h6" stroke="#fde68a" stroke-width="2"/>`),
    'Football':sv(`<circle cx="32" cy="32" r="22" fill="#f8fafc"/><path d="M32 20l9 6.500-3.500 10.500h-11L23 26.500z" fill="#1f2937" stroke="#1f2937"/><path d="M32 20V10M41 26.500l10-3M37.500 37l6 8.500M26.500 37l-6 8.500M23 26.500l-10-3" stroke="#1f2937"/>`),
    'Royal Drum':sv(`<path d="M12 22v22c0 4 9 8 20 8s20-4 20-8V22z" fill="${R}"/><ellipse cx="32" cy="22" rx="20" ry="7" fill="#fde68a"/><path d="M14 28l6 15 6-13 6 15 6-15 6 13 6-15" stroke="#fde68a" stroke-width="1.4"/><path d="M45 5l-11 14M19 5l11 14" stroke-width="2.4"/>`),
    'Crystal Penlight':sv(`<rect x="29" y="30" width="6" height="26" rx="3" fill="${S}"/><path d="M32 4l5 9 9 2-6 7 1 10-9-4-9 4 1-10-6-7 9-2z" fill="${B}"/>`),
    'Dance Party':sv(`<circle cx="32" cy="35" r="19" fill="${S}"/><path d="M13 35h38M32 16v38M18 23c8 4 20 4 28 0M18 47c8-4 20-4 28 0M24 18c-4 10-4 26 0 34M40 18c4 10 4 26 0 34" stroke="#64748b" stroke-width=".9"/><path d="M32 16V8M28 8h8" stroke-width="2"/><path d="M54 10l1.600 3.400L59 15l-3.400 1.600L54 20l-1.600-3.400L49 15l3.400-1.600z" fill="${G}"/>`),
    'Diamond Ring':sv(`<circle cx="32" cy="42" r="14" stroke="${G}" stroke-width="5"/><path d="M24 10h16l6 8-14 14-14-14z" fill="${B}"/><path d="M18 18h28M26 10l-2 8 8 14M38 10l2 8-8 14" stroke="#0369a1" stroke-width=".9"/>`),
    'Heart Link Bouquet':sv(`<circle cx="21" cy="24" r="8" fill="#fb7185"/><circle cx="43" cy="24" r="8" fill="#fda4af"/><circle cx="32" cy="15" r="9" fill="${G}"/><circle cx="32" cy="15" r="3" fill="#b7791f"/><path d="M14 34h36L36 58h-8z" fill="${R}"/><path d="M25 45h14" stroke="#fde68a" stroke-width="2.400"/>`),
    'Heart Link Token':sv(`<circle cx="32" cy="32" r="22" fill="${G}"/><circle cx="32" cy="32" r="16.500" stroke="#fff" stroke-opacity=".7" stroke-width="1.300"/><path d="M32 43c-11-7-13-14-9.500-18 3-3 7-2 9.500 2 2.500-4 6.500-5 9.500-2 3.500 4 1.500 11-9.500 18z" fill="${R}" stroke="#7f1d3a"/>`),
    'Money Gun':sv(`<rect x="44" y="8" width="14" height="8" rx="1" fill="#22c55e" stroke="#166534" transform="rotate(-18 51 12)"/><rect x="46" y="22" width="14" height="8" rx="1" fill="#4ade80" stroke="#166534" transform="rotate(10 53 26)"/><circle cx="53" cy="12" r="1.800" fill="#fde68a" stroke="none"/><path d="M6 26h36v9H30l-3 3v11c0 2-2 4-4 4h-5c-2 0-3-2-3-4V35H6z" fill="${S}"/><path d="M10 29h28" stroke="#fff" stroke-opacity=".7"/>`),
    'Princess':sv(`<path d="M10 44L6 18l14 12 12-18 12 18 14-12-4 26z" fill="${G}"/><rect x="10" y="44" width="44" height="8" rx="2" fill="${R}"/><circle cx="32" cy="26" r="3" fill="#fffbeb"/>`),
    'Kisser':sv(`<path d="M8 33c6-9 14-12 24-8 10-4 18-1 24 8-6 13-15 20-24 20S14 46 8 33z" fill="${R}"/><path d="M8 33c8 3 16 4 24 4s16-1 24-4" stroke="#7f1d3a" stroke-width="1.4"/><path d="M18 30c4-4 9-4 14-1 5-3 10-3 14 1" stroke="#fff" stroke-opacity=".6" stroke-width="1.6"/><path d="M52 8l1.600 3.400L57 13l-3.400 1.600L52 18l-1.600-3.400L47 13l3.400-1.600z" fill="${G}"/>`),
    'Dream Team':sv(`<circle cx="32" cy="32" r="22" fill="#f8fafc"/><path d="M32 20l9 6.500-3.500 10.500h-11L23 26.500z" fill="#1f2937" stroke="#1f2937"/><path d="M32 20V10M41 26.500l10-3M37.500 37l6 8.500M26.500 37l-6 8.500M23 26.500l-10-3" stroke="#1f2937"/><path d="M52 6l1.600 3.400L57 11l-3.400 1.600L52 16l-1.600-3.400L47 11l3.400-1.600z" fill="${G}"/>`),
    'Royal Limousine':sv(suv(R)),
    'Heart Link Chronometer':sv(`<rect x="28" y="4" width="8" height="8" rx="2" fill="${G}"/>${clock(32,38,22)}`),
    'Diamond Guitar':sv(`<g transform="rotate(32 32 32)"><rect x="30" y="8" width="4" height="28" fill="#7c4a03"/><rect x="27.500" y="3" width="9" height="9" rx="1.500" fill="${G}"/><circle cx="32" cy="47" r="10" fill="${R}"/><circle cx="32" cy="35" r="7.500" fill="${R}"/><circle cx="32" cy="43" r="3" fill="#1f0a1a"/><path d="M32 49l3.500 3.500-3.500 5-3.500-5z" fill="${B}" stroke="#0369a1"/></g>`),
    'Loyal Shepherd':sv(`<path d="M15 6l11 15-13 6zM49 6L38 21l13 6z" fill="${G}"/><path d="M32 20c-12 0-18 8-18 18 0 10 7 18 18 18s18-8 18-18c0-10-6-18-18-18z" fill="${G}"/><path d="M23 40c0-4 4-6 9-6s9 2 9 6c0 5-4 10-9 10s-9-5-9-10z" fill="#fef3c7"/><ellipse cx="32" cy="38" rx="3.500" ry="2.500" fill="#1f0a1a"/><circle cx="24" cy="31" r="2" fill="${K}" stroke="none"/><circle cx="40" cy="31" r="2" fill="${K}" stroke="none"/><path d="M32 40v4M28 46c2 2 6 2 8 0"/>`),
    'Champions Cup':sv(`<path d="M18 12h-8c0 8 3 13 9 14M46 12h8c0 8-3 13-9 14" stroke-width="2.200"/><path d="M18 8h28v14c0 9-6 15-14 15s-14-6-14-15z" fill="${G}"/><path d="M29 37h6v11h-6z" fill="${G}"/><rect x="22" y="48" width="20" height="8" rx="1.500" fill="#4b1d3f"/><path d="M32 13l2.400 5 5.400.6-4 3.700 1.100 5.400L32 25l-4.900 2.700 1.100-5.400-4-3.700 5.400-.6z" fill="#fffbeb" stroke="#b7791f" stroke-width=".8"/>`),
    'Golden Lion':sv(`${mane}<circle cx="32" cy="33" r="15" fill="${G}"/><circle cx="21" cy="21" r="4" fill="#d99a1f"/><circle cx="43" cy="21" r="4" fill="#d99a1f"/><ellipse cx="32" cy="40" rx="7.500" ry="5.500" fill="#fef3c7"/><path d="M29 36h6l-3 3.500z" fill="${K}"/><circle cx="26" cy="30" r="1.800" fill="${K}" stroke="none"/><circle cx="38" cy="30" r="1.800" fill="${K}" stroke="none"/><path d="M32 39.500v3M29 44c1.500 1 4.500 1 6 0"/>`),
    'Diamond SUV':sv(suv(S,`<path d="M32 28l4 4-4 6-4-6z" fill="${B}" stroke="#0369a1"/>`)),
    'Heart Link Victory':sv(`<path d="M18 4h11l5 20-9 2zM46 4H35l-5 20 9 2z" fill="${R}"/><circle cx="32" cy="41" r="17" fill="${G}"/><circle cx="32" cy="41" r="12.500" stroke="#fff" stroke-opacity=".7"/><path d="M32 33l2.600 5.300 5.800.8-4.200 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800-4.200-4.100 5.800-.8z" fill="#fffbeb" stroke="#b7791f" stroke-width=".8"/>`),
    'Football Arena':sv(`<path d="M10 28V10M54 28V10" stroke-width="2"/><rect x="5" y="5" width="10" height="6" rx="1" fill="${G}"/><rect x="49" y="5" width="10" height="6" rx="1" fill="${G}"/><path d="M5 30v14c0 7 12 12 27 12s27-5 27-12V30z" fill="${S}"/><ellipse cx="32" cy="30" rx="27" ry="11" fill="${G}"/><ellipse cx="32" cy="30" rx="18" ry="6.500" fill="#16a34a"/><path d="M32 23.500v13" stroke="#fff"/>`),
    'Universe':sv(`<circle cx="32" cy="32" r="23" fill="#1e1b4b"/><circle cx="32" cy="32" r="9" fill="${G}"/><ellipse cx="32" cy="32" rx="21" ry="7" transform="rotate(-25 32 32)" stroke="#c4b5fd" stroke-width="1.800"/><circle cx="18" cy="16" r="1.200" fill="#fff" stroke="none"/><circle cx="48" cy="20" r="1.400" fill="#fff" stroke="none"/><circle cx="46" cy="48" r="1.200" fill="#fff" stroke="none"/><circle cx="16" cy="44" r="1" fill="#fff" stroke="none"/><circle cx="38" cy="12" r="1" fill="#fff" stroke="none"/>`)
  };
})();
const gSvg = name => GIFT_SVG[name] || '';
(function(){ const defs=`<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs><linearGradient id="glG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".45" stop-color="#f5b82e"/><stop offset="1" stop-color="#b7791f"/></linearGradient><linearGradient id="glR" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fb7185"/><stop offset=".6" stop-color="#be123c"/><stop offset="1" stop-color="#7f1d3a"/></linearGradient><linearGradient id="glS" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8fafc"/><stop offset=".5" stop-color="#cbd5e1"/><stop offset="1" stop-color="#64748b"/></linearGradient><linearGradient id="glB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e0f2fe"/><stop offset=".5" stop-color="#7dd3fc"/><stop offset="1" stop-color="#0ea5e9"/></linearGradient></defs></svg>`; const add=()=>{ if(!document.getElementById('glG')) document.body.insertAdjacentHTML('beforeend',defs); }; if(document.body) add(); else document.addEventListener('DOMContentLoaded',add); })();
function gImgFail(el){ const h=gSvg(el.dataset.g); if(h) el.outerHTML=h; else el.style.visibility='hidden'; }
const gIcon = g => g.img ? `<img class="gf-img" src="${GIFT_ASSETS}${g.img}" data-g="${esc(g.name)}" alt="" loading="lazy" decoding="async" onerror="gImgFail(this)">` : (gSvg(g.name)||ico(g.emoji));
Object.assign(window,{gImgFail});
const ROOM_CATS = ['All','Lagos','Music','Chill','Dating Talk','Games','Speed Dating','Ask Me Anything','Ice-breakers'];
/* ================================================ */

const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let autoHandleTried = false;
let me = null, meData = null, deck = [], allUsers = [], deckIdx = 0, signup = false, geo = null;
let conv = null, convUnsub = null, call = null, roomCat = 'All', unsubMe = null, giftTarget = null, swiping = false, hb = null, PAYOUT = { usdPerToken:0.013, min:250, payoutsEnabled:false }, wdUnsub = null, earnUnsub = null, wdDocs = [];

/* ---------- helpers exposed to inline handlers ---------- */
const expose = o => Object.assign(window, o);
const VERIFY_MIN = 500;
/* ---------- premium badges: blue seal = verified, gold crown seal = Chief Admin ---------- */
const VB_SEAL='M12.00 1.00 L14.43 2.92 L17.50 2.47 L18.65 5.35 L21.53 6.50 L21.08 9.57 L23.00 12.00 L21.08 14.43 L21.53 17.50 L18.65 18.65 L17.50 21.53 L14.43 21.08 L12.00 23.00 L9.57 21.08 L6.50 21.53 L5.35 18.65 L2.47 17.50 L2.92 14.43 L1.00 12.00 L2.92 9.57 L2.47 6.50 L5.35 5.35 L6.50 2.47 L9.57 2.92Z';
function vbadge(u,px){
  if(!u||!(u.verified||u.badge==='chief')) return ''; const ch=u.badge==='chief', g=ch?'vbGold':'vbBlue', sz=px||16, lab=ch?'Chief Admin':'Verified';
  const mark=ch?'<path d="M7.2 15.6 6.3 9.4 9.7 12.1 12 8 14.3 12.1 17.7 9.4 16.8 15.6Z" fill="#fff"/><rect x="7.4" y="16.4" width="9.2" height="1.5" rx=".7" fill="#fff"/>':'<path d="M7.8 12.4l2.9 2.9 5.6-6" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>';
  return `<svg class="vb ${ch?'vb-chief':'vb-ver'}" width="${sz}" height="${sz}" viewBox="0 0 24 24" role="img" aria-label="${lab}"><title>${lab}</title><path d="${VB_SEAL}" fill="url(#${g})" stroke="url(#${g})" stroke-width="1.4" stroke-linejoin="round"/><path d="${VB_SEAL}" fill="url(#vbShine)"/>${mark}</svg>`;
}
const vbTag=u=>u&&u.badge==='chief'?'<span class="vb-tag">Chief Admin</span>':'';
      // followers needed before the verified badge can be requested
/* ---- strangers: someone I do not follow and have not matched with ---- */
const pvFolCache = {};
async function pvFollows(a,b){ const k=a+'_'+b, c=pvFolCache[k]; if(c&&Date.now()-c.t<60000) return c.v; try{ const sn=await getDoc(doc(db,'follows',k)); pvFolCache[k]={v:sn.exists(),t:Date.now()}; return sn.exists(); }catch{ return false; } }
const pvAccGet = () => { try{ return JSON.parse(localStorage.getItem('flStrAcc_'+me)||'[]'); }catch{ return []; } };
const pvAccAdd = mid => { try{ const a=pvAccGet(); if(!a.includes(mid)){ a.push(mid); localStorage.setItem('flStrAcc_'+me,JSON.stringify(a.slice(-500))); } }catch{} };
let pvStrSet = new Set(), pvStrOpen = false;
async function pvIsStrangerChat(m,mid,oid){ if(!m.dm||m.lastFrom===me||pvAccGet().includes(mid)) return false; if(m.viaStatus&&!pvOf(meData).dnd) return false; return !(await pvFollows(me,oid)); }
async function pvCanMessage(oid){
  const u=userMap[oid]||allUsers.find(x=>x.id===oid); if(!pvOf(u).dnd) return true;
  try{ const ms=await getDoc(doc(db,'matches',[me,oid].sort().join('_'))); if(ms.exists()&&(!ms.data().dm||ms.data().lastFrom===oid)) return true; }catch{}
  if(await pvFollows(oid,me)) return true;
  toast(((u&&u.name)||'This person').split(' ')[0]+' only accepts messages from people they follow.'); return false;
}
/* a random id that stays on this browser; the server uses it to spot several accounts on one device */
function deviceId(){
  let id=''; try{ id=localStorage.getItem('flc_dev')||''; }catch{}
  if(!id){ const m=document.cookie.match(/(?:^|; )flc_dev=([A-Za-z0-9-]+)/); id=m?m[1]:''; }
  if(!/^[A-Za-z0-9-]{16,64}$/.test(id)) id=(crypto.randomUUID?crypto.randomUUID():Date.now().toString(16)+Math.random().toString(16).slice(2)+Math.random().toString(16).slice(2)).replace(/[^A-Za-z0-9-]/g,'').slice(0,40);
  try{ localStorage.setItem('flc_dev',id); }catch{}
  try{ document.cookie='flc_dev='+id+'; max-age=63072000; path=/; SameSite=Lax'; }catch{}
  return id;
}
const coarse = x => Math.round(x*100)/100;   // saved locations are rounded to ~1 km so nobody can read an exact position from a profile
const km = (a,b,c,d) => { const r=x=>x*Math.PI/180, h=Math.sin(r(c-a)/2)**2+Math.cos(r(a))*Math.cos(r(c))*Math.sin(r(d-b)/2)**2; return 6371*2*Math.asin(Math.sqrt(h)); };
/* privacy switches live on users/<id>.pv = { loc, online, seen, video, dnd, collapse, invite }; other people's switches are honoured here */
const pvOf = u => (u && u.pv) || {};
const pvHid = (u,k) => !!(u && u.id!==me && u.pv && u.pv[k]);
const distOf = u => (!pvHid(u,'loc') && meData?.lat!=null && u.lat!=null) ? Math.round(km(meData.lat,meData.lng,u.lat,u.lng)) : null;
const online = u => !pvHid(u,'online') && !u.away && u.lastSeen?.toMillis && Date.now() - u.lastSeen.toMillis() < 5*60*1000;
const firstPhoto = u => (u.media||[]).find(m=>m&&m.url&&m.kind!=='video')?.url || `https://ui-avatars.com/api/?background=f43f5e&color=fff&size=400&name=${encodeURIComponent(u.name||'?')}`;
const show = id => { const e=$(id); e.classList.remove('hidden'); e.classList.add('flex'); };
const closeModal = id => { const e=$(id); e.classList.add('hidden'); e.classList.remove('flex'); if(id==='verifyModal'){ try{ vReset(); }catch{} } if(id==='checkoutModal'){ try{ tuReset(); }catch{} } };

/* ---------- AUTH + REGISTRATION ---------- */
expose({ closeModal,
  toggleAuthMode(){ signup=!signup; $('signupFields').classList.toggle('hidden',!signup); $('authBtn').textContent=signup?'Create Account':'Sign In'; $('authToggle').innerHTML=signup?'Already have an account? <b>Sign in</b>':'New here? <b>Create account</b>'; $('forgotBtn').classList.toggle('hidden',signup);
    $('tabIn').classList.toggle('on',!signup); $('tabUp').classList.toggle('on',signup); $('authSub').textContent=signup?'Create your free account and start meeting people.':'Welcome back. Sign in to meet singles near you.';
    $('aPass').autocomplete=signup?'new-password':'current-password'; $('authErr').textContent=''; try{ suGo(signup?1:0); }catch(e){ console.warn(e); } $('authView').scrollTop=0; },
  setAuthTab(m){ $('authView').classList.remove('au-wel-on'); $('authView').scrollTop=0; if(signup!==(m==='up')) window.toggleAuthMode(); },
  captureLocation(){
    if(!navigator.geolocation) return void window.fcAlert('Geolocation not supported');
    navigator.geolocation.getCurrentPosition(async p=>{
      geo={lat:p.coords.latitude,lng:p.coords.longitude};
      $('aCoords').textContent=`Lat ${geo.lat.toFixed(5)}, Lng ${geo.lng.toFixed(5)}`;
      try{ const r=await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=16&lat=${geo.lat}&lon=${geo.lng}`)).json(), a=r.address||{};
        $('aCountry').value=a.country||''; $('aState').value=a.state||''; $('aCity').value=a.city||a.town||a.county||''; $('aHood').value=a.suburb||a.neighbourhood||a.village||''; }catch{}
    },()=>window.fcAlert('Allow location access to find people near you.',{title:'Location is off',icon:'fa-location-dot'}),{enableHighAccuracy:true});
  },
  async submitAuth(){
    $('authErr').textContent=''; if(signup&&suStepN<4) return suNext();
    const email=$('aEmail').value.trim(), pass=$('aPass').value;
    try{
      if(!signup){ window.__celebrate='login'; await signInWithEmailAndPassword(auth,email,pass); return; }
      const age=+$('aAge').value; if(!$('aTerms').checked) throw new Error('Please confirm you are 18 or older and accept the Terms and Privacy Policy.'); if(!$('aName').value.trim()||age<18) throw new Error('Enter your name and an age of 18 or above.');
      if(false && !geo) throw new Error('Please capture your location first.'); // location is now optional
      try{ const rc=($('aRef').value||'').trim().toUpperCase(); if(/^[A-Z0-9]{4,12}$/.test(rc)) localStorage.setItem('flc_ref',rc); }catch{}
      window.__celebrate='signup';
      const cred=await createUserWithEmailAndPassword(auth,email,pass);
      await setDoc(doc(db,'users',cred.user.uid),{
        name:$('aName').value.trim(), age, gender:$('aGender').value, occupation:$('aJob').value.trim(), goal:($('aMode').value==='social'?'':$('aGoal').value), bio:$('aBio').value.trim(),
        country:$('aCountry').value.trim(), state:$('aState').value.trim(), city:$('aCity').value.trim(), neighborhood:$('aHood').value.trim(),
        lat:(false && geo.lat) || (geo?coarse(geo.lat):null), lng:(false && geo.lng) || (geo?coarse(geo.lng):null), media:[], tokens:PROMO_TOKENS, creatorBalance:0, lastSeen:serverTimestamp(), createdAt:serverTimestamp()
      });
      try{ window.HLSocial&&window.HLSocial.saveAtSignup($('aMode').value); }catch{}      // Dating & social or Social only
      suUploadPhoto(cred.user.uid).catch(e=>console.warn('first photo',e));      // the first photo goes up in the background, never blocks sign-up
    }catch(e){ window.__celebrate=null; $('authErr').textContent=e.message.replace('Firebase: ',''); }
  },
  async logout(){
    if(!(await ask({title:'Log out?',text:'You will need your email and password to sign back in. Alerts on this device will stop until you do.',ok:'Log out'}))) return;
    try{ await pushUnregister(); }catch{} signOut(auth);
  },
  openForgot(){ $('fpEmail').value=$('aEmail').value.trim(); $('fpMsg').textContent=''; $('fpMsg').style.color=''; $('fpBtn').disabled=false; $('fpBtn').textContent='Send link'; show('forgotModal'); setTimeout(()=>$('fpEmail').focus(),50); },
  async sendReset(){
    const email=$('fpEmail').value.trim(), msg=$('fpMsg'), btn=$('fpBtn'); msg.style.color='';
    if(!/^\S+@\S+\.\S+$/.test(email)){ msg.textContent='Enter a valid email address.'; return; }
    btn.disabled=true; btn.textContent='Sending…'; msg.textContent='';
    let ok=true;
    try{ await sendPasswordResetEmail(auth,email); }
    catch(e){
      if(e.code==='auth/user-not-found'){ /* same message as success, so nobody can probe which emails exist */ }
      else if(e.code==='auth/invalid-email'){ ok=false; msg.textContent='That email address does not look right.'; }
      else if(e.code==='auth/too-many-requests'){ ok=false; msg.textContent='Too many attempts. Please wait a few minutes and try again.'; }
      else if(e.code==='auth/network-request-failed'){ ok=false; msg.textContent='No connection. Check your internet and try again.'; }
      else { ok=false; msg.textContent=(e.message||'Could not send the email.').replace('Firebase: ',''); }
    }
    if(!ok){ btn.disabled=false; btn.textContent='Send link'; return; }
    msg.style.color='#047857'; msg.textContent='If an account exists for that email, a reset link is on its way. Check your inbox and spam folder.';
    let n=30; btn.textContent='Resend in '+n+'s'; const t=setInterval(()=>{ n--; if(n<=0){ clearInterval(t); btn.disabled=false; btn.textContent='Resend link'; } else btn.textContent='Resend in '+n+'s'; },1000);
  },
});

/* ---------- Registration stepper: 4 short steps (email, about you, looking for, photo). Everything else is added later. ---------- */
let suStepN=0, suFile=null, suPrevUrl='', suSeq=0;
const SU_T=[null,['What’s your email?','You’ll use it to sign in and keep your account safe.'],['Tell us about you','Just the basics. You can add more any time.'],['How will you use Heart Link?','Pick one. You can change it any time in Settings.'],['Add your best photo','A clear first photo gets noticed. Add more later.']];
function suGo(n){
  suStepN=n; const on=n>0; $('authView').classList.toggle('su-on',on); $('suHead').classList.toggle('hidden',!on);
  document.querySelectorAll('#authView [data-st]').forEach(e=>e.classList.toggle('hidden',on&&+e.dataset.st!==n));
  if(!on) return;
  $('suT').textContent=SU_T[n][0]; $('suS').textContent=SU_T[n][1]; $('suN').textContent=n+'/4';
  document.querySelectorAll('#suHead .su-segs i').forEach((e,i)=>e.classList.toggle('on',i<n));
  $('authBtn').textContent=n<4?'Continue':'Create account'; $('authErr').textContent=''; $('authView').scrollTop=0;
  if(n===4){ try{ if(!localStorage.getItem('hl_beauty')) hlBeautySet('natural'); }catch{} hlBeautyPaint(); suPaintPh(); }
}
function suBack(){ if(suStepN<=1) window.toggleAuthMode(); else suGo(suStepN-1); }
function suNext(){
  const err=m=>{ $('authErr').textContent=m; }; $('authErr').textContent=''; const n=suStepN;
  if(n===1){ if(!/^\S+@\S+\.\S+$/.test($('aEmail').value.trim())) return err('Enter a valid email address.'); if($('aPass').value.length<6) return err('Your password needs at least 6 characters.'); }
  if(n===2){
    if(!$('aName').value.trim()) return err('Enter your first name.');
    const d=+$('aDD').value, m=+$('aMM').value, y=+$('aYY').value, dt=new Date(y,m-1,d);
    if(!(y>1900&&m>=1&&m<=12&&d>=1&&dt.getFullYear()===y&&dt.getMonth()===m-1&&dt.getDate()===d)) return err('Enter your birthday as day, month and year.');
    const now=new Date(); let age=now.getFullYear()-y; if(now<new Date(now.getFullYear(),m-1,d)) age--;
    if(age<18) return err('You must be 18 or older to join Heart Link.'); if(age>100) return err('Check your birth year.');
    $('aAge').value=age;
  }
  if(n===3&&!$('aTerms').checked) return err('Please confirm you are 18 or older and accept the Terms and Privacy Policy.');
  if(n<4) suGo(n+1);
}
function suPickG(b){ $('aGender').value=b.dataset.v; b.parentNode.querySelectorAll('.su-chip').forEach(x=>x.classList.toggle('on',x===b)); }
function suPickGoal(b){ $('aGoal').value=b.dataset.v; b.parentNode.querySelectorAll('.su-opt').forEach(x=>x.classList.toggle('on',x===b)); }
function suSkipPhoto(){ suFile=null; window.submitAuth(); }
function suPhotoPick(inp){ const f=inp.files&&inp.files[0]; inp.value=''; if(!f) return; if(!/^image\//.test(f.type)) return toast('Please choose a photo.'); suFile=f; suPaintPh(); }
async function suPaintPh(){
  const box=$('suPh'); if(!box) return; const my=++suSeq;
  if(!suFile){ box.innerHTML='<span>+</span>'; return; }
  try{ const f=await hlEnhancePhoto(suFile,hlBeautyLevel(),720); if(my!==suSeq) return; if(suPrevUrl) URL.revokeObjectURL(suPrevUrl); suPrevUrl=URL.createObjectURL(f); box.innerHTML=`<img src="${suPrevUrl}" alt="Your photo"><em>Main</em>`; }catch(e){ console.warn('preview',e); }
}
async function suUploadPhoto(uid){
  const f0=suFile; suFile=null; if(!f0||!CLOUDINARY.cloudName) return;
  const f=await hlEnhancePhoto(f0,hlBeautyLevel()), r=await cloudXHR(f,'photo',()=>{});
  await updateDoc(doc(db,'users',uid),{media:arrayUnion({kind:'photo',url:r.secure_url,id:r.public_id})});
}

/* ---------- Photo quality + Beauty glow (runs on the phone before upload; photos only) ----------
   Quality: photos keep up to 2560px on the long side and are saved at high JPEG quality; a photo that is already fine is sent untouched.
   Beauty glow: finds skin by colour (works for all skin tones), softens it while keeping some texture, lifts the light, and sharpens eyes and hair. */
const HL_BEAUTY={off:0,natural:.35,soft:.6,glow:.85};
function hlBeautyLevel(){ try{ const v=localStorage.getItem('hl_beauty'); return v in HL_BEAUTY?v:'off'; }catch{ return 'off'; } }
function hlBeautySet(v){ try{ localStorage.setItem('hl_beauty',v); }catch{} }
function hlBeautyPaint(){ const v=hlBeautyLevel(); document.querySelectorAll('.su-bq').forEach(b=>b.classList.toggle('on',b.dataset.v===v)); }
function hlBeautyPick(b){ hlBeautySet(b.dataset.v); hlBeautyPaint(); if(suStepN===4&&suFile) suPaintPh(); }
function hlBeauty(c,x,k){
  const w=c.width, h=c.height, im=x.getImageData(0,0,w,h), d=im.data, L=Math.max(w,h), r=Math.max(3,Math.round(L/420));
  const sw=Math.max(8,Math.round(w/r)), sh=Math.max(8,Math.round(h/r)), a=document.createElement('canvas'); a.width=sw; a.height=sh;
  const ax=a.getContext('2d'); ax.imageSmoothingQuality='high'; ax.drawImage(c,0,0,sw,sh);
  const b=document.createElement('canvas'); b.width=w; b.height=h; const bx=b.getContext('2d',{willReadFrequently:true}); bx.imageSmoothingQuality='high'; bx.drawImage(a,0,0,w,h);
  const bd=bx.getImageData(0,0,w,h).data, lut=new Uint8ClampedArray(256), g=1-.2*k; for(let i=0;i<256;i++) lut[i]=255*Math.pow(i/255,g);
  for(let i=0;i<d.length;i+=4){
    const br=bd[i], bg=bd[i+1], bb=bd[i+2], Y=.299*br+.587*bg+.114*bb, cb=128-.168736*br-.331264*bg+.5*bb, cr=128+.5*br-.418688*bg-.081312*bb;
    let m=Math.min(cb-77,130-cb,cr-133,178-cr,(Y-28)*.5)/10; m=m<0?0:m>1?1:m;       // 0 = not skin, 1 = skin (soft edge)
    const o0=d[i], o1=d[i+1], o2=d[i+2], s=m*k*.85, sh=.45*(1-m)*k;
    let R=o0+(br-o0)*s, G=o1+(bg-o1)*s, B=o2+(bb-o2)*s;
    R+=(o0-br)*sh; G+=(o1-bg)*sh; B+=(o2-bb)*sh;
    R=R<0?0:R>255?255:R; G=G<0?0:G>255?255:G; B=B<0?0:B>255?255:B;
    d[i]=R+(lut[R|0]-R)*m; d[i+1]=G+(lut[G|0]-G)*m; d[i+2]=B+(lut[B|0]-B)*m*.98;
  }
  x.putImageData(im,0,0);
}
async function hlEnhancePhoto(file,level,max){
  max=max||2560; const k=HL_BEAUTY[level]||0; let bmp;
  try{ bmp=await createImageBitmap(file,{imageOrientation:'from-image'}); }catch{ try{ bmp=await createImageBitmap(file); }catch{ return file; } }
  const sc=Math.min(1,max/Math.max(bmp.width,bmp.height)), w=Math.round(bmp.width*sc), h=Math.round(bmp.height*sc);
  if(!k&&sc===1&&max>=2560&&file.size<3*1048576&&/jpe?g|webp/i.test(file.type)){ if(bmp.close) bmp.close(); return file; }
  const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d',{willReadFrequently:true}); x.imageSmoothingQuality='high'; x.drawImage(bmp,0,0,w,h); if(bmp.close) bmp.close();
  if(k){ try{ hlBeauty(c,x,k); }catch(e){ console.warn('beauty',e); } }
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',max>=2560?.92:.85)); if(!blob) return file;
  return new File([blob],(file.name||'photo').replace(/\.\w+$/,'')+'.jpg',{type:'image/jpeg'});
}

/* ---------- Beauty glow for video ----------
   Live rooms and calls: the camera track uses the built-in beauty effect of the video SDK (if the phone supports it).
   Uploaded videos: each frame goes through a small GPU shader (same skin softening, light lift and sharpening as photos), then is
   re-recorded with its sound. That runs at normal playback speed, so only videos up to 2 minutes are processed; others upload untouched. */
const HL_LIVE_FX={natural:{lighteningContrastLevel:1,lighteningLevel:.4,smoothnessLevel:.4,rednessLevel:.1,sharpnessLevel:.3},
  soft:{lighteningContrastLevel:1,lighteningLevel:.6,smoothnessLevel:.65,rednessLevel:.2,sharpnessLevel:.4},
  glow:{lighteningContrastLevel:2,lighteningLevel:.8,smoothnessLevel:.85,rednessLevel:.3,sharpnessLevel:.5}};
async function hlLiveBeauty(track){
  const l=hlBeautyLevel(); if(l==='off'||!track||!track.setBeautyEffect) return;
  try{ await track.setBeautyEffect(true,HL_LIVE_FX[l]); }catch(e){ console.warn('live beauty',e); }
}
const HL_VID_MAX=185;      // longest video the in-phone re-encoder (beauty glow / compressor) will take, seconds
let hlVidQ=Promise.resolve();
function hlEnhanceVideo(file,level,onPct,compress){ const run=()=>hlEnhanceVideoNow(file,level,onPct||(()=>{}),compress); const p=hlVidQ.then(run,run); hlVidQ=p.catch(()=>{}); return p; }
async function hlEnhanceVideoNow(file,level,onPct,compress){
  const k=HL_BEAUTY[level]||0; if(!k&&!compress) return file;      // compress: reels are re-encoded smaller (720p, ~2 Mbps) even with Beauty glow off
  const what=k?'Beauty glow':'Compression';
  const MR=window.MediaRecorder, AC=window.AudioContext||window.webkitAudioContext, cv=document.createElement('canvas');
  const gl=cv.getContext('webgl',{premultipliedAlpha:false,antialias:false});
  const mime=MR&&MR.isTypeSupported?['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(t=>MR.isTypeSupported(t)):'';
  if(!MR||!AC||!gl||!cv.captureStream||!mime){ toast(what+' for videos is not supported on this phone. Uploading the original.'); return file; }
  const url=URL.createObjectURL(file), v=document.createElement('video'); v.playsInline=true; v.setAttribute('playsinline',''); v.preload='auto'; v.src=url;
  let ac=null, stream=null, alive=true, rec=null;
  const cleanup=()=>{ alive=false; try{ v.pause(); }catch{} try{ if(rec&&rec.state!=='inactive') rec.stop(); }catch{} try{ stream&&stream.getTracks().forEach(t=>t.stop()); }catch{} try{ ac&&ac.close(); }catch{} try{ const e=gl.getExtension('WEBGL_lose_context'); e&&e.loseContext(); }catch{} URL.revokeObjectURL(url); };
  try{
    await new Promise((res,rej)=>{ v.onloadedmetadata=res; v.onerror=()=>rej(new Error('Could not read the video')); });
    const dur=v.duration;
    if(!isFinite(dur)||dur>HL_VID_MAX){ toast('Videos longer than 3 minutes upload without '+(k?'Beauty glow':'compression')+'.'); cleanup(); return file; }
    if(!k&&file.size*8/dur<2.6e6){ cleanup(); return file; }      // already small enough, keep the original quality
    const sc=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight)); cv.width=Math.max(2,Math.round(v.videoWidth*sc/2)*2); cv.height=Math.max(2,Math.round(v.videoHeight*sc/2)*2);
    const sh=(t,src)=>{ const o=gl.createShader(t); gl.shaderSource(o,src); gl.compileShader(o); if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr=gl.createProgram();
    gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,!k?'precision mediump float;varying vec2 v;uniform sampler2D t;void main(){gl_FragColor=vec4(texture2D(t,v).rgb,1.);}':`precision mediump float;varying vec2 v;uniform sampler2D t;uniform vec2 px;uniform float k;
void main(){
  vec3 o=texture2D(t,v).rgb,b=o;
  for(int i=0;i<8;i++){float a=float(i)*.7854;vec2 d=vec2(cos(a),sin(a));b+=texture2D(t,v+d*px*2.).rgb+texture2D(t,v+d*px*4.5).rgb;}
  b/=17.;
  vec3 c=b*255.;float Y=.299*c.r+.587*c.g+.114*c.b,cb=128.-.168736*c.r-.331264*c.g+.5*c.b,cr=128.+.5*c.r-.418688*c.g-.081312*c.b;
  float q=min(min(min(cb-77.,130.-cb),min(cr-133.,178.-cr)),(Y-28.)*.5),m=clamp(q/10.,0.,1.),s=m*k*.85,e=.45*(1.-m)*k;
  vec3 col=clamp(mix(o,b,s)+(o-b)*e,0.,1.);
  col=mix(col,pow(col,vec3(1.-.2*k)),m);
  gl_FragColor=vec4(col,1.);
}`));
    gl.linkProgram(pr); if(!gl.getProgramParameter(pr,gl.LINK_STATUS)) throw new Error('shader');
    gl.useProgram(pr); gl.viewport(0,0,cv.width,cv.height);
    const buf=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,buf); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    const loc=gl.getAttribLocation(pr,'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    gl.uniform2f(gl.getUniformLocation(pr,'px'),1/cv.width,1/cv.height); gl.uniform1f(gl.getUniformLocation(pr,'k'),k);
    const tex=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]].forEach(a=>gl.texParameteri(gl.TEXTURE_2D,a[0],a[1]));
    stream=cv.captureStream(30); ac=new AC(); await ac.resume().catch(()=>{});
    const src=ac.createMediaElementSource(v), dst=ac.createMediaStreamDestination(); src.connect(dst); dst.stream.getAudioTracks().forEach(t=>stream.addTrack(t));
    rec=new MR(stream,{mimeType:mime,videoBitsPerSecond:k?4e6:2.2e6,audioBitsPerSecond:k?128e3:96e3}); const chunks=[]; rec.ondataavailable=e=>{ if(e.data&&e.data.size) chunks.push(e.data); };
    const stopped=new Promise(res=>{ rec.onstop=res; }); let ended=false;
    const draw=()=>{ if(!alive) return; try{ gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,v); gl.drawArrays(gl.TRIANGLE_STRIP,0,4); }catch{} onPct(Math.min(99,Math.round(v.currentTime/dur*100))); next(); };
    const next=()=>{ if(v.requestVideoFrameCallback) v.requestVideoFrameCallback(draw); else requestAnimationFrame(draw); };
    v.onended=()=>{ ended=true; if(rec.state!=='inactive') rec.stop(); };
    rec.start(1000); await v.play(); next();
    const dog=setTimeout(()=>{ if(!ended){ ended=false; try{ rec.stop(); }catch{} } },(dur+25)*1000);
    await stopped; clearTimeout(dog);
    const ok=ended&&chunks.length; cleanup();
    if(!ok){ toast(what+' could not finish. Uploading the original.'); return file; }
    const ext=/mp4/.test(mime)?'.mp4':'.webm', blob=new Blob(chunks,{type:mime.split(';')[0]});
    if(!k&&blob.size>=file.size) return file;      // never hand back a bigger file
    return new File([blob],(file.name||'video').replace(/\.\w+$/,'')+ext,{type:blob.type});
  }catch(e){ console.warn('video beauty',e); cleanup(); toast(what+' could not be applied. Uploading the original.'); return file; }
}

/* ---------- Profile preview: tap an avatar in a live room or a chat to see bio data, Follow and Message without leaving the screen ---------- */
let pkId=null, pkFol=false, pkSeq=0;
function pkPaint(p){
  const all=pvMedia(p), loc=pvHid(p,'loc')?'':[p.neighborhood,p.city,p.state,p.country].filter(Boolean).join(', '), seen=p.lastSeen&&p.lastSeen.toMillis?p.lastSeen.toMillis():0;
  const sub=[p.handle?'@'+p.handle:'',(pvHid(p,'seen')||pvHid(p,'online'))?'':(online(p)?'Online now':(seen?'Active '+ago(seen):''))].filter(Boolean).join(' · ');
  const rows=[['Age',p.age],['Gender',p.gender==='male'?'Man':p.gender==='female'?'Woman':p.gender],['Work',p.occupation],['Looking for',p.mode==='social'?'':p.goal],['Location',loc]].filter(r=>r[1]);
  $('pkBody').innerHTML=`<div class="pk-av${(p.verified||p.badge==='chief')?' gold':''}"><img src="${esc(firstPhoto(p))}" alt="" data-f="${esc(fbPhoto(p.name))}" onerror="this.onerror=null;this.src=this.dataset.f"></div>
    <h3 class="pk-nm">${esc(p.name||'Someone')}${p.age?', '+esc(p.age):''} ${vbadge(p,20)}${vbTag(p)}</h3>${sub?`<p class="pk-sub">${esc(sub)}</p>`:''}
    ${mediaStripHTML(p,'sm')}
    <div class="sx-strip"><div><b id="pkFols">${compact(p.followers)}</b><span>Followers</span></div><div><b>${compact(p.following)}</b><span>Following</span></div><div><b>${all.length}</b><span>Media</span></div></div>
    <div class="pk-info">${p.bio?`<p class="pf-about" style="margin-bottom:10px">${esc(p.bio)}</p>`:''}${rows.length?`<div class="pf-info">${rows.map(r=>`<div><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}</div>`:'<p class="pk-sub" style="text-align:center">No bio data yet.</p>'}</div>
    ${p.id===me?'':`<div class="sx-actions"><button type="button" id="pkFolBtn" class="sx-btn pri" onclick="peekFollow()"></button><button type="button" class="sx-btn sec" onclick="peekChat()"><i class="fa-regular fa-message"></i> Message</button></div>`}
    <button type="button" class="pk-more" onclick="peekFull()">View full profile</button>`;
  pkFollowPaint();
}
function pkFollowPaint(){ const b=$('pkFolBtn'); if(!b) return; b.className='sx-btn pri'+(pkFol?' on':''); b.innerHTML=pkFol?'<i class="fa-solid fa-check"></i> Following':'<i class="fa-solid fa-plus"></i> Follow'; }
async function openPeek(id,self){
  if(!id||(id===me&&self!==true)) return; if(blocked.has(id)||blockedBy.has(id)) return toast('This profile isn’t available.');
  const my=++pkSeq; pkId=id; pkFol=false; let p=userMap[id]||allUsers.find(u=>u.id===id);
  if(!p){ try{ const sn=await getDoc(doc(db,'users',id)); if(sn.exists()) p=userMap[id]={id,...sn.data()}; }catch(e){ console.warn('peek load',e); } }
  if(my!==pkSeq) return; if(!p) return toast('This profile is no longer available.');
  if(!userMap[id]) userMap[id]=p; pkPaint(p); show('peekModal');
  try{
    const [u,f]=await Promise.all([getDoc(doc(db,'users',id)),getDoc(doc(db,'follows',`${me}_${id}`))]); if(my!==pkSeq) return;
    pkFol=f.exists(); pkPaint(u.exists()?{id,...u.data()}:p);       // fresh follower counts and follow state
  }catch(e){ console.warn('peek info',e); }
}
function closePeek(){ pkId=null; pkSeq++; closeModal('peekModal'); }
async function peekFollow(){
  const id=pkId; if(!id) return; const want=!pkFol; pkFol=want; pkFollowPaint();
  try{
    const j=await api('/social/follow',{targetId:id,follow:want}); pkFol=j.following; if(userMap[id]) userMap[id].followers=j.followers; try{ ltFollowSync(id,j.following); }catch(e){}
    if(pkId===id&&$('pkFols')) $('pkFols').textContent=compact(j.followers);
    if(rs&&rs.room&&rs.room.hostId===id){ rs.following=j.following; if(rs.hostUser) rs.hostUser.followers=j.followers; paintRvHead(); }
    toast(want?'You are following them':'Unfollowed');
  }catch(e){ pkFol=!want; toast(e.message); }
  if(pkId===id) pkFollowPaint();
}
async function peekChat(){
  const id=pkId; if(!id) return;
  if(rs){ const host=rs.isHost; if(!(await ask({title:host?'End your live room?':'Leave this live?',text:host?'Opening a chat closes your live room for everyone who is watching.':'Opening a chat takes you out of the live room.',ok:'Open chat',danger:host,icon:'fa-message'}))) return; closePeek(); window.closeConv(true); }
  else closePeek();
  window.startDM(id);
}
function peekFull(){ const id=pkId; closePeek(); if(id) window.openProfile(id); }
expose({ openPeek, closePeek, peekFollow, peekChat, peekFull });
/* ---------- Live room cards: Follow button (state is kept in sync with the profile preview and the live room header) ---------- */
function ltSetFollow(id,on){
  document.querySelectorAll('.lt-fol').forEach(b=>{ if(b.dataset.fh!==id) return; b.dataset.on=on?'1':''; b.classList.toggle('on',!!on); b.innerHTML=on?'<i class="fa-solid fa-check"></i> Following':'<i class="fa-solid fa-plus"></i> Follow'; });
}
function ltFollowSync(id,on){ try{ pvFolCache[me+'_'+id]={v:!!on,t:Date.now()}; ltSetFollow(id,!!on); }catch(e){} }
async function ltFollow(btn){
  const id=btn&&btn.dataset.fh; if(!id||!me||id===me) return; const cur=btn.dataset.on==='1', want=!cur; ltSetFollow(id,want);
  try{ const j=await api('/social/follow',{targetId:id,follow:want}); ltFollowSync(id,j.following); if(userMap[id]) userMap[id].followers=j.followers; toast(j.following?'You are following them':'Unfollowed'); }
  catch(e){ ltSetFollow(id,cur); toast(e.message); }
}
function ltPaintFollows(){   // after the list redraws, look up who I already follow (cached for a minute) and fix the buttons
  document.querySelectorAll('.lt-fol[data-fh]').forEach(b=>{ const id=b.dataset.fh; if(!me||!id||b.dataset.chk) return; b.dataset.chk='1';
    pvFollows(me,id).then(v=>{ if(!!v!==(b.dataset.on==='1')) ltSetFollow(id,!!v); }).catch(()=>{}); });
}
{ const rl=document.getElementById('roomList'); if(rl){ try{ new MutationObserver(()=>ltPaintFollows()).observe(rl,{childList:true}); }catch(e){} } }
expose({ ltFollow });
expose({ suBack, suNext, suPickG, suPickGoal, suSkipPhoto, suPhotoPick, hlBeautyPick });

const endResume=()=>{ const d=document.documentElement; d.classList.add('hl-ready'); d.classList.remove('hl-resume'); d.classList.remove('hl-authed'); d.removeAttribute('data-rt'); };
onAuthStateChanged(auth, async u=>{
  if(unsubMe){unsubMe();unsubMe=null;}
  if(wdUnsub){wdUnsub();wdUnsub=null;} if(earnUnsub){earnUnsub();earnUnsub=null;} if(holdUnsub){holdUnsub();holdUnsub=null;} holdDocs=[]; if(kycUnsub){kycUnsub();kycUnsub=null;} kycDoc=null; payFrozen=false; nbUsers=[]; nbAt=0; hist.items=[]; hist.last=null; hist.done=false; if(rs) leaveRoom(false);
  if(hb){clearInterval(hb);hb=null;}
  if(chatsUnsub){chatsUnsub();chatsUnsub=null;chatDocs=[];}
  if(incomingUnsub){incomingUnsub();incomingUnsub=null;}
  if(nUnsub){nUnsub();nUnsub=null;} nItems=[]; paintBadges();
  // signed out after using the app: start clean, so nothing built for the last account (admin camera buttons, its suggestions) stays for the next one
  if(!u && meData){ try{ localStorage.removeItem('hlAuthed'); }catch{} location.reload(); return; }
  if(!u){ me=null; meData=null; try{ localStorage.removeItem('hlAuthed'); }catch{} endResume(); $('mainView').classList.add('hidden'); $('authView').classList.remove('hidden'); try{ window.hlSplashDone&&window.hlSplashDone(); }catch(e){} return; }
  me=u.uid;
  let snap=null, tries=0;      // one read, then retry only while the signup write has not landed yet
  try{ snap=await getDoc(doc(db,'users',me)); while(!snap.exists()&&tries++<10){ await new Promise(r=>setTimeout(r,400)); snap=await getDoc(doc(db,'users',me)); } }
  catch(e){ console.warn('profile load',e); $('authErr').textContent='Could not reach the server. Check your connection and reopen the app.'; endResume(); $('mainView').classList.add('hidden'); $('authView').classList.remove('hidden'); try{ window.hlSplashDone&&window.hlSplashDone(); }catch(_){} return; }
  if(!snap.exists()){ endResume(); $('authErr').textContent='Profile not found. Please create your account again.'; try{ window.hlSplashDone&&window.hlSplashDone(); }catch(_){} await signOut(auth); return; }
  unsubMe=onSnapshot(doc(db,'users',me),s=>{ if(!s.exists())return; meData={id:me,...s.data()}; paintMe();
    if(!meData.handle&&meData.name&&!autoHandleTried){ autoHandleTried=true; api('/profile/handle-auto',{}).then(r=>{ if(r&&r.handle&&meData&&!meData.handle){ meData.handle=r.handle; try{ paintHandle(); }catch{} } }).catch(()=>{ autoHandleTried=false; setTimeout(()=>{ autoHandleTried=false; },60000); }); }      // a handle is made from the name so anyone can be @tagged
  });
  $('authView').classList.add('hidden'); $('mainView').classList.remove('hidden');
  const RES=document.documentElement.classList.contains('hl-resume'); try{ localStorage.setItem('hlAuthed','1'); }catch{}
  if(RES){ const rt=document.documentElement.getAttribute('data-rt'); endResume(); if(rt) switchTab(rt); }      // back on the same section right away, data fills in behind it
  { const em=String((auth.currentUser&&auth.currentUser.email)||'').toLowerCase(); if(em==='heartlink43+review@gmail.com'||em==='heartlink43@gmail.com'||(meData&&meData.badge==='chief')) api('/badge/sync',{}).then(r=>{ if(r&&r.badge==='chief'&&meData){ meData.badge='chief'; meData.verified=true; try{ paintMe(); }catch{} } }).catch(()=>{}); }      // the server decides who wears the Chief Admin badge
  hb=setInterval(()=>me&&!document.hidden&&updateDoc(doc(db,'users',me),{lastSeen:serverTimestamp(),away:false}).catch(()=>{}),120000);      // not while the app is in the background
  updateDoc(doc(db,'users',me),{lastSeen:serverTimestamp(),away:false}).catch(()=>{});
  try{ await Promise.race([loadUsers(), new Promise(r=>setTimeout(r,6000))]); renderPacks(); }catch(e){ console.warn('boot',e); }      // a slow deck never holds the whole app hostage
  if(!RES) switchTab(isSocial()?'feed':'swipe'); try{ window.hlSplashDone&&window.hlSplashDone(); }catch(e){} try{ window.flRestore&&window.flRestore(); }catch(e){}
  const __newUser=window.__celebrate==='signup'; setTimeout(()=>{ try{ if(!__newUser&&window.HLSocial) window.HLSocial.prompt(); setTimeout(pushNudge,__newUser?9000:3500); }catch{} },4000);
  if(window.__celebrate){ const k=window.__celebrate; window.__celebrate=null; setTimeout(()=>{ try{ window.hlCelebrate(k,(snap.data().name||'').trim().split(' ')[0]); }catch{} },700); }
  watchIncoming(); watchNotifs(); watchCashout(); loadPayoutCfg();
  api('/abuse/device',{deviceId:deviceId()}).catch(()=>{});      // links accounts that share a device (anti-abuse)
});

/* ---------- ECONOMY: free call minutes, creator share, pending referral commission (the server owns every number) ---------- */
function paintEconomy(){
  const e=window.__econ||{}, pm=(meData&&meData.promoCredits)||0;
  const a=$('walPromo'); if(a){ a.hidden=!pm; a.innerHTML=pm?`Free call time: <b>${pm}</b> minute${pm>1?'s':''} (used first, calls only)`:''; }
  const b=$('walTier'); if(b){ const show=e.tierPct!=null&&((meData&&meData.creatorBalance)||e.exp||e.followers); b.hidden=!show; b.innerHTML=show?`Your share: <b>${e.tierPct}%</b> of purchased tokens spent on you${e.nextTier?` · ${e.nextTier.pct}% at ${e.nextTier.followers.toLocaleString()} followers`:''} · Rank points: <b>${e.exp||0}</b>`:''; }
  const c=$('walPend'); if(c){ const p=e.pendingCommissionBeans||0; c.hidden=!p; c.innerHTML=p?`Referral earnings on hold: <b>${p}</b> tokens (${e.escrowDays||7} days)`:''; }
}
async function loadEconomy(){ try{ window.__econ=await api('/economy/me'); paintEconomy(); }catch{} }
/* Dating / Social mode is its own file (social-mode.js); this is only the thin hook into it. */
const isSocial=()=>!!(window.HLSocial&&window.HLSocial.isSocial());
function paintMe(){
  try{ window.HLSocial&&window.HLSocial.apply(); }catch{}
  try{ refMaybeClaim(); }catch{}
  $('hdrLoc').textContent=[meData.neighborhood,meData.city].filter(Boolean).join(', ')||'—';
  $('tokDisp').textContent=meData.tokens; $('walTokens').textContent=meData.tokens; $('walCreator').textContent=meData.creatorBalance||0;
  paintEconomy(); if(!window.__econBoot){ window.__econBoot=1; loadEconomy(); }
  $('pName').innerHTML=esc(`${meData.name}, ${meData.age}`)+' '+vbadge(meData,20)+vbTag(meData);
  { const ab=$('pAvBadge'); if(ab) ab.innerHTML=vbadge(meData,30); const vt=$('vTileT'); if(vt) vt.textContent=(meData.verified||meData.badge==='chief')?'Verified account':'Get verified'; }
  $('pMeta').textContent=`${meData.city||''}${meData.state?', '+meData.state:''} • ${meData.occupation||''}`;
  $('pGoal').textContent=meData.mode==='social'?'Using Heart Link for friends and social':`Looking for: ${meData.goal||'—'}`; $('pBio').textContent=meData.bio?`"${meData.bio}"`:'';
  { const rows=[['Name',meData.name],['Age',meData.age],['Gender',meData.gender==='male'?'Man':meData.gender==='female'?'Woman':meData.gender],['Work',meData.occupation],['Looking for',meData.mode==='social'?'':meData.goal],['Location',[meData.neighborhood,meData.city,meData.state,meData.country].filter(Boolean).join(', ')]].filter(r=>r[1]);
    window._bioRows=rows; { const g=k=>{ const x=rows.find(r=>r[0]===k); return x?x[1]:''; }; $('pInfo').innerHTML=`<button type="button" class="bio-thumb" onclick="openBio()" aria-label="Open bio data"><span class="bio-ico"><i class="fa-solid fa-id-card"></i></span><span class="bio-tx"><b>Bio data</b><small>${esc([g('Name'),g('Age'),g('Work')].filter(Boolean).join(' · '))}</small></span><i class="fa-solid fa-chevron-right bio-chev"></i></button>`; } $('pInfo').style.display=rows.length?'':'none'; }
  $('pAvatar').innerHTML=`<img src="${esc(firstPhoto(meData))}" class="w-full h-full object-cover">`; try{ pcdAvatar(); }catch{}
  { const t=$('pTag'); if(t) t.textContent=(meData.bio||'').trim()||'Add a short bio to introduce yourself';
    const l=$('pTopLoc'); if(l) l.textContent=[meData.neighborhood,meData.city].filter(Boolean).join(', ')||'Set your location';
    const vb=$('vBar'); if(vb) vb.style.width=((meData.verified||meData.badge==='chief')?100:Math.min(100,Math.round((meData.followers||0)/VERIFY_MIN*100)))+'%'; }
  { const ci=$('pCoverImg'), cu=meData.coverUrl||''; if(ci){ if(cu){ if(ci.getAttribute('src')!==cu) ci.src=cu; } else ci.removeAttribute('src'); ci.classList.toggle('hidden',!cu); $('pCoverDel').classList.toggle('hidden',!cu); $('pCoverTxt').textContent=cu?'Change cover':'Add cover'; } }
  $('stFollowers').textContent=compact(meData.followers); $('stFollowing').textContent=compact(meData.following);
  { const vs=$('vTileSub'); if(vs) vs.textContent=meData.badge==='chief'?'Chief Admin badge':meData.verified?'You are verified':((meData.followers||0)>=VERIFY_MIN?'Ready: take your selfie':`${compact(meData.followers||0)} / ${VERIFY_MIN} followers needed`); }
  renderMyMedia(); paintCashout(); paintComplete(); try{ phGifts(); }catch{} checkPhotoGate(); try{ tuRender(); }catch{} try{ paintHandle(); }catch{}
}

/* ---------- DISCOVERY ---------- */
let blocked=new Set(), blockedBy=new Set(), userMap={}, sheetFns=[], askRes=null, editing=null;
async function loadBlocks(){
  try{
    const [a,b]=await Promise.all([getDocs(query(collection(db,'blocks'),where('by','==',me))),getDocs(query(collection(db,'blocks'),where('blocked','==',me)))]);
    blocked=new Set(a.docs.map(d=>d.data().blocked)); blockedBy=new Set(b.docs.map(d=>d.data().by));
  }catch(e){ console.warn('blocks unavailable',e); }
}
const updateBlkCount=()=>{ const e=$('blkCount'); if(e) e.textContent=blocked.size; };
const fbPhoto = n => `https://ui-avatars.com/api/?background=f43f5e&color=fff&size=600&bold=true&name=${encodeURIComponent(n||'?')}`;
/* bridge for missions.js (Missions & Ranks screen): it only reads, shows and asks the server to claim */
// a member's own photos (up to 4), for the "Suggested for you" cards when the server sends only one
window.HLPhotos = async id => {
  let u = userMap[id] || allUsers.find(x => x.id === id);
  if (!u) { const sn = await getDoc(doc(db,'users',id)); u = sn.exists() ? sn.data() : null; }
  return ((u && u.media) || []).filter(m => m && m.kind !== 'video' && typeof m.url === 'string' && m.url.startsWith('https://')).slice(0, 4).map(m => m.url);
};
// suggestions picked from the members already loaded, for when the server cannot answer (local preview)
window.HLSuggest = () => fcLocalSuggest('');
window.HL = { api:(p,b)=>api(p,b), me:()=>me, meData:()=>meData, toast:m=>toast(m), fbPhoto:n=>fbPhoto(n),
  goMoments:()=>{ try{ window.switchTab&&window.switchTab('feed'); }catch{} },
  postMoment: async (file,caption,listing,gal)=>{ const r=await cloudXHR(file,'photo',()=>{}), cap=String(caption||'').trim().slice(0,2000), base={kind:'photo',url:r.secure_url,id:r.public_id,...(cap?{caption:cap}:{})},
      urls=(Array.isArray(gal)?gal:[]).filter(u=>/^https:\/\//.test(String(u||''))).slice(0,5), add=x=>updateDoc(doc(db,'users',me),{media:arrayUnion(x)});
    try{ await add(listing?{...base,listing:String(listing),...(urls.length>1?{gal:urls}:{})}:base); }
    catch(e){ if(!listing) throw e; try{ await add({...base,listing:String(listing)}); }catch(e2){ await add(base); } } } };   // if the database refuses an extra field, the post still goes out (first without the photo list, then without the link)
/* Profile Settings sheet: groups the secondary screens (Missions, wallet, legal, log out) so the profile hub stays short */
let flsRoot=null;
function flsClose(){ if(flsRoot) flsRoot.classList.add('hidden'); }
function flsTheme(){ return document.documentElement.dataset.theme==='dark'?'Dark':'Light'; }
function flsEnsure(){
  if(flsRoot) return;
  const row=(act,ic,t,sub)=>`<button type="button" class="fs-r" data-act="${act}"><span class="fs-i"><i class="${ic}" aria-hidden="true"></i></span><span class="fs-t"><b>${t}</b>${sub?`<small>${sub}</small>`:''}</span><i class="fa-solid fa-chevron-right fs-go" aria-hidden="true"></i></button>`;
  const link=(href,ic,t)=>`<a class="fs-r" href="${href}" target="_blank" rel="noopener"><span class="fs-i"><i class="${ic}" aria-hidden="true"></i></span><span class="fs-t"><b>${t}</b></span><i class="fa-solid fa-chevron-right fs-go" aria-hidden="true"></i></a>`;
  flsRoot=document.createElement('div'); flsRoot.className='fs hidden'; flsRoot.setAttribute('role','dialog'); flsRoot.setAttribute('aria-label','Settings');
  flsRoot.innerHTML='<div class="fs-top"><button type="button" class="fs-back" data-act="close" aria-label="Back"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i></button><h2>Settings</h2></div><div class="fs-body">'
    +'<div class="fs-lab">Account</div><div id="flsDetails" class="fs-det"></div><div class="fs-g">'+row('edit','fa-solid fa-user-pen','Edit profile','Name, age, bio, work &amp; location')+row('verify','fa-solid fa-circle-check','Get verified','<span id="flsVerSub">Earn the verified badge</span>')+'</div>'
    +'<div class="fs-lab">Rewards</div><div class="fl-tiles" style="margin:0"><button type="button" data-act="missions" class="fl-tile fl-tile-violet"><span class="fl-tile-ic"><i class="fa-solid fa-trophy" aria-hidden="true"></i></span><span class="fl-tile-tx"><b>Missions &amp; ranks</b><small>Goals, rewards &amp; your card</small></span></button><button type="button" data-act="wallet" class="fl-tile fl-tile-gold"><span class="fl-tile-ic"><i class="fa-solid fa-wallet" aria-hidden="true"></i></span><span class="fl-tile-tx"><b>Wallet &amp; tokens</b><small>Balance &amp; purchases</small></span></button></div>'
    +'<div class="fs-lab fs-mm">Matchmaking</div><div class="fs-g fs-mm">'+row('matchmaking','fa-solid fa-heart','Matchmaking','Serious relationships and marriage only')+'</div>'
    +'<div class="fs-lab">Preferences</div><div class="fs-g">'+row('mode','fa-solid fa-people-group','How I use Heart Link','<span id="flsModeSub"></span>')+row('alerts','fa-regular fa-bell','Notifications','')+row('theme','fa-solid fa-moon','Appearance','<span id="flsTheme"></span>')+row('privacy','fa-solid fa-user-shield','Privacy settings','')+row('blocked','fa-solid fa-ban','Blocked users','<span id="flsBlkSlot"></span>')+'</div>'
    +'<div class="fs-lab">Safety &amp; legal</div><div class="fs-g">'+link('privacy.html','fa-solid fa-lock','Privacy policy')+link('child-safety.html','fa-solid fa-shield-halved','Child safety standards')+link('terms.html','fa-solid fa-file-lines','Terms of use')+row('delete','fa-solid fa-trash','Delete my data','')+'</div>'
    +'<button type="button" class="fs-r fs-out" data-act="logout"><span class="fs-i"><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i></span><span class="fs-t"><b>Log out</b><small>Sign out on this device</small></span></button></div>';
  (document.getElementById('app')||document.body).appendChild(flsRoot);
  { const det=flsRoot.querySelector('#flsDetails'); ['pComplete','pHandle','pInfo'].forEach(id=>{ const e=document.getElementById(id); if(e&&det) det.appendChild(e); }); const bs=flsRoot.querySelector('#flsBlkSlot'), bc=document.getElementById('blkCount'); if(bs&&bc) bs.appendChild(bc); }
  flsRoot.addEventListener('click',e=>{ const b=e.target.closest('[data-act]'); if(!b) return; const a=b.dataset.act, W=window;
    if(a==='close') return flsClose();
    if(a==='missions') return W.openMissions&&W.openMissions();
    if(a==='mode') return W.HLSocial&&W.HLSocial.openPicker(false);
    if(a==='matchmaking'){ flsClose(); return W.openMatchmaking&&W.openMatchmaking(); }
    if(a==='theme'){ W.flTheme&&W.flTheme(); const s=document.getElementById('flsTheme'); if(s) s.textContent=flsTheme(); return; }
    flsClose();
    if(a==='edit') W.openEditProfile&&W.openEditProfile();
    else if(a==='verify') W.openVerify&&W.openVerify();
    else if(a==='wallet') W.switchTab&&W.switchTab('wallet');
    else if(a==='alerts') W.switchTab&&W.switchTab('alerts');
    else if(a==='privacy') W.openPrivacy&&W.openPrivacy();
    else if(a==='blocked') W.openBlocked&&W.openBlocked();
    else if(a==='delete') W.openDelete&&W.openDelete();
    else if(a==='logout') W.logout&&W.logout(); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&flsRoot&&!flsRoot.classList.contains('hidden')&&!document.querySelector('.ms:not(.hidden)')) flsClose(); });
}
(function(){ try{ const d=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML');
  ['pName','pAvatar','pInfo','pHandle','pComplete'].forEach(id=>{ const e=document.getElementById(id); if(!e) return;
    Object.defineProperty(e,'innerHTML',{configurable:true,get(){ return d.get.call(this); },set(v){ if(this.__v===v) return; this.__v=v; d.set.call(this,v); }}); }); }catch{} })();
expose({ openGallery(){ const g=document.getElementById('galView'); if(g) g.classList.remove('hidden'); }, closeGallery(){ const g=document.getElementById('galView'); if(g) g.classList.add('hidden'); },
  openFlSettings(){ flsEnsure(); const s=document.getElementById('flsTheme'); if(s) s.textContent=flsTheme(); { const vs=document.getElementById('vTileSub'), fv=document.getElementById('flsVerSub'); if(vs&&fv) fv.textContent=vs.textContent; } flsRoot.classList.remove('hidden'); const b=flsRoot.querySelector('.fs-back'); if(b) b.focus(); } });
expose({ flImgErr(img){ if(img.dataset.fb) return; img.dataset.fb=1; img.src=fbPhoto(img.dataset.name); } });
function renderCard(){
  const c=$('cardStack'), p=deck[deckIdx], up=$('upNext');
  if(!p){
    up.innerHTML='';
    c.innerHTML=`<div class="fl-empty"><div class="fl-empty-ico"><i class="fa-solid fa-heart-pulse"></i></div><h3>No more profiles nearby</h3><p>You've seen everyone for now. New singles join every day.</p><button onclick="reloadDeck()" class="fl-btn-pill"><i class="fa-solid fa-rotate"></i> Refresh</button></div>`;
    return;
  }
  const d=distOf(p), photos=(p.media||[]).filter(m=>m.kind==='photo'), n=photos.length;
  const nxt=deck.slice(deckIdx+1,deckIdx+4);
  nxt.slice(0,2).forEach(u=>{ const i=new Image(); i.src=firstPhoto(u); });
  up.innerHTML = nxt.length ? `<span>Up next</span><div class="fl-thumbs">${nxt.map(u=>`<img src="${esc(firstPhoto(u))}" alt="" data-name="${esc(u.name)}" onerror="flImgErr(this)">`).join('')}${deck.length-deckIdx-1>3?`<b>+${deck.length-deckIdx-4}</b>`:''}</div>` : '';
  const peek=(u,cls)=>u?`<div class="fl-card ${cls}"><img class="fl-photo" src="${esc(firstPhoto(u))}" alt="" data-name="${esc(u.name)}" onerror="flImgErr(this)" draggable="false"><div class="fl-veil"></div></div>`:'';
  c.innerHTML=`${peek(deck[deckIdx+2],'fl-peek2')}${peek(deck[deckIdx+1],'fl-peek1')}
  <div id="topCard" class="fl-card fl-top card-drag cursor-grab">
    <img class="fl-photo" src="${esc(firstPhoto(p))}" alt="${esc(p.name)}" data-name="${esc(p.name)}" onerror="flImgErr(this)" draggable="false">
    <div class="fl-shade"></div>
    ${n>1?`<div class="fl-segs">${photos.map((_,i)=>`<i class="${i===0?'on':''}"></i>`).join('')}</div>`:''}
    <div class="fl-topchips">
      ${d!=null?`<span class="fl-chip"><i class="fa-solid fa-location-arrow"></i> ${d} km away</span>`:'<span></span>'}
      ${online(p)?`<span class="fl-chip fl-chip-on"><b></b> Online</span>`:''}
    </div>
    <div id="stampL" class="fl-stamp fl-stamp-l">NOPE</div>
    <div id="stampR" class="fl-stamp fl-stamp-r">LIKE</div>
    <div class="fl-info">
      <h3>${esc(p.name)}<span>${esc(p.age)}</span>${vbadge(p,18)}</h3>
      <p class="fl-loc"><i class="fa-solid fa-location-dot"></i> ${esc(pvHid(p,'loc')?'':[p.neighborhood,p.city].filter(Boolean).join(', '))}</p>
      <div class="fl-tags">${p.occupation?`<span class="fl-chip"><i class="fa-solid fa-briefcase"></i> ${esc(p.occupation)}</span>`:''}${p.goal?`<span class="fl-chip fl-chip-rose"><i class="fa-solid fa-heart"></i> ${esc(p.goal)}</span>`:''}</div>
      ${p.bio?`<p class="fl-bio">${esc(p.bio)}</p>`:''}
      ${(p.interests||[]).length?`<div class="fl-tags">${p.interests.slice(0,4).map(i=>`<span class="fl-chip">${esc(i)}</span>`).join('')}</div>`:''}
      <p class="fl-hint"><i class="fa-regular fa-hand-pointer"></i> Tap for all photos &amp; videos</p>
    </div>
  </div>`;
  attachDrag($('topCard'),p);
}
function attachDrag(el,p){
  // The card sticks to the finger, a quick flick counts as much as a long drag, and it springs back softly. A tap opens the photos.
  let sx=0,sy=0,dx=0,dy=0,t0=0,drag=false,moving=false,turn=1,trail=[],raf=0;
  const next=el.parentNode.querySelector('.fl-peek1');
  const paint=()=>{ raf=0; el.style.transform=`translate3d(${dx}px,${dy}px,0) rotate(${turn*dx/22}deg)`;
    $('stampR').style.opacity=Math.min(1,Math.max(0,dx/80)); $('stampL').style.opacity=Math.min(1,Math.max(0,-dx/80));
    if(next){ const k=Math.min(1,Math.abs(dx)/130); next.style.transition='none'; next.style.transform=`translateY(${14*(1-k)}px) scale(${.955+.045*k})`; } };
  const stop=()=>{ cancelAnimationFrame(raf); raf=0; drag=false; };
  const reset=()=>{ stop(); el.style.transition='transform .45s cubic-bezier(.18,.89,.32,1.28)'; el.style.transform=''; $('stampR').style.opacity=$('stampL').style.opacity=0;
    if(next){ next.style.transition='transform .3s'; next.style.transform=''; } };
  el.style.touchAction='none'; el.style.willChange='transform';
  el.onpointerdown=e=>{ if(swiping||!e.isPrimary) return; drag=true; moving=false; dx=dy=0; sx=e.clientX; sy=e.clientY; t0=e.timeStamp; trail=[[sx,t0]];
    const r=el.getBoundingClientRect(); turn=sy>r.top+r.height/2?-1:1;   // held low, the card tilts the other way, like a real one
    el.style.transition='none'; try{ el.setPointerCapture(e.pointerId); }catch{} };
  el.onpointermove=e=>{ if(!drag||!e.isPrimary) return;
    const mx=e.clientX-sx, my=e.clientY-sy;
    if(!moving){ if(Math.abs(mx)<4||Math.abs(my)>Math.abs(mx)*1.4) return; moving=true; }   // up or down alone still does nothing
    dx=mx; dy=my*.35; trail.push([e.clientX,e.timeStamp]); while(trail.length>2&&e.timeStamp-trail[0][1]>100) trail.shift();
    if(!raf) raf=requestAnimationFrame(paint); };
  el.onpointercancel=reset;
  el.onpointerup=e=>{ if(!drag) return; stop();
    if(moving){
      const q=trail[0], v=(e.clientX-q[0])/Math.max(16,e.timeStamp-q[1]);   // px per ms over the last moments
      const flick=Math.abs(v)>.35&&Math.abs(dx)>25&&v*dx>0, far=Math.abs(dx)>el.offsetWidth*.28&&!(Math.abs(v)>.35&&v*dx<0);
      if(flick||far) doSwipe(dx>0?'like':'pass',{y:dy*1.6,turn,ms:Math.max(180,Math.min(320,320-Math.abs(v)*100))});
      else reset();
    }
    else if(e.timeStamp-t0<600 && Math.abs(e.clientX-sx)<10 && Math.abs(e.clientY-sy)<10){ reset(); openCardPhotos(p); }
    else reset(); };
}
function openCardPhotos(p){          // tap on the card: swipe sideways through that person's pictures
  userMap[p.id]=userMap[p.id]||p;
  if(!(p.media||[]).some(m=>m&&m.url)) return openProfile(p.id);
  window.openUserLightbox(p.id,0,'');
}
async function doSwipe(action,fly){
  const p=deck[deckIdx]; if(!p||swiping)return; swiping=true;
  const el=$('topCard'), ms=fly?fly.ms:320, side=action==='like'?1:-1;
  if(el){ el.style.transition=`transform ${ms}ms cubic-bezier(.25,.6,.4,1),opacity ${ms}ms ease-in`; el.style.transform=`translate3d(${side*window.innerWidth*1.3}px,${fly?fly.y:0}px,0) rotate(${side*(fly?fly.turn:1)*24}deg)`; el.style.opacity=0;
    const n=el.parentNode.querySelector('.fl-peek1'); if(n){ n.style.transition=`transform ${ms}ms ease-out`; n.style.transform='translateY(0) scale(1)'; } }
  deckIdx++; if(deck.length-deckIdx<6) topUpDeck(); setTimeout(()=>{ renderCard(); swiping=false; },ms-30);
  try{
    const r=await api('/social/swipe',{targetId:p.id,action});     // the server saves the swipe, makes the match and sends the alert
    if(r.matched) setTimeout(()=>showMatchCard(p),300);
  }catch(e){ console.error('swipe failed',e); toast(e.status===429||e.status===403?e.message:'Could not save that swipe. Check your connection.'); }
}

/* ---------- PREMIUM "IT'S A MATCH" CARD (replaces the browser alert) ---------- */
function showMatchCard(p){
  if(!document.getElementById('mxStyle')){
    const st=document.createElement('style'); st.id='mxStyle';
    st.textContent=`
    .mx-back{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(18,8,13,.72);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);opacity:0;transition:opacity .25s}
    .mx-back.on{opacity:1}
    .mx-card{width:100%;max-width:292px;background:#fffaf4;border:.5px solid #c9a24a;border-radius:22px;padding:8px;box-shadow:0 24px 60px rgba(0,0,0,.45);transform:translateY(14px) scale(.94);opacity:0;transition:transform .35s cubic-bezier(.2,.9,.3,1.2),opacity .25s}
    .mx-back.on .mx-card{transform:none;opacity:1}
    .mx-in{border:.5px solid #e6d3a3;border-radius:15px;padding:22px 18px 16px;text-align:center;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
    .mx-orn{display:flex;align-items:center;justify-content:center;gap:8px;color:#b8923a;font-size:11px;margin-bottom:4px}
    .mx-orn:before,.mx-orn:after{content:"";height:.5px;width:28px;background:#c9a24a}
    .mx-eye{margin:0 0 14px;font-size:10px;letter-spacing:.3em;text-transform:uppercase;color:#8a6a1f;font-weight:600}
    .mx-av{display:flex;align-items:center;justify-content:center;margin-bottom:16px;position:relative}
    .mx-av img{width:72px;height:72px;border-radius:50%;object-fit:cover;border:2px solid #c9a24a;background:#f1e4e8}
    .mx-av img:first-child{margin-right:-13px;position:relative;z-index:1}.mx-av img:nth-child(2){margin-left:-13px}
    .mx-heart{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:28px;height:28px;border-radius:50%;background:#fffaf4;border:.5px solid #c9a24a;color:#9d174d;display:flex;align-items:center;justify-content:center;z-index:2;font-size:12px}
    .mx-t{margin:0 0 6px;font-family:Georgia,"Times New Roman",serif;font-size:27px;font-weight:400;color:#2a0a18;letter-spacing:.01em}
    .mx-s{margin:0 0 18px;font-size:13px;line-height:1.55;color:#6b5560}.mx-s b{color:#7a1744;font-weight:600}
    .mx-b{display:block;width:100%;border-radius:12px;font:inherit;cursor:pointer}
    .mx-pri{background:#7a1744;border:.5px solid #5e1034;color:#f6e7c1;min-height:44px;font-size:14px;font-weight:600;letter-spacing:.04em;margin-bottom:8px}
    .mx-ghost{background:transparent;border:.5px solid #d9c593;color:#6b5560;min-height:40px;font-size:13px}
    @media (prefers-reduced-motion:reduce){.mx-back,.mx-card{transition:none}}`;
    document.head.appendChild(st);
  }
  const old=document.getElementById('mxBack'); if(old) old.remove();
  const mu=(typeof meData!=='undefined'&&meData)||(typeof userMap!=='undefined'&&userMap[me])||{name:'You'};
  const b=document.createElement('div'); b.className='mx-back'; b.id='mxBack';
  b.setAttribute('role','dialog'); b.setAttribute('aria-modal','true'); b.setAttribute('aria-label',"It's a match");
  b.innerHTML=`<div class="mx-card"><div class="mx-in">
    <div class="mx-orn"><i class="fa-solid fa-gem"></i></div>
    <p class="mx-eye">Mutual interest</p>
    <div class="mx-av"><img src="${esc(firstPhoto(mu))}" alt="You" data-name="${esc(mu.name||'You')}" onerror="window.flImgErr&&window.flImgErr(this)"><img src="${esc(firstPhoto(p))}" alt="${esc(p.name)}" data-name="${esc(p.name)}" onerror="window.flImgErr&&window.flImgErr(this)"><span class="mx-heart"><i class="fa-solid fa-heart"></i></span></div>
    <h3 class="mx-t">It’s a match</h3>
    <p class="mx-s">You and <b>${esc(p.name)}</b> have liked each other. Begin the conversation.</p>
    <button type="button" class="mx-b mx-pri" id="mxSay"><i class="fa-solid fa-comment" style="margin-right:7px"></i>Say hello</button>
    <button type="button" class="mx-b mx-ghost" id="mxClose">Keep discovering</button>
  </div></div>`;
  const close=()=>{ b.classList.remove('on'); setTimeout(()=>b.remove(),250); document.removeEventListener('keydown',esc2); };
  const esc2=e=>{ if(e.key==='Escape') close(); };
  b.addEventListener('click',e=>{ if(e.target===b) close(); });
  document.body.appendChild(b);
  b.querySelector('#mxClose').onclick=close;
  false && (b.querySelector('#mxSay').onclick=()=>{ close(); try{ window.startDM(p.id); }catch(e){ console.error(e); } });
  b.querySelector('#mxSay').onclick=()=>{ close(); try{ if(p.mm) return; if(p.id) window.startDM(p.id); else window.switchTab('chats'); }catch(e){ console.error(e); } };
  document.addEventListener('keydown',esc2);
  requestAnimationFrame(()=>b.classList.add('on'));
  setTimeout(()=>{ try{ b.querySelector('#mxSay').focus(); }catch{} },300);
}
/* Matchmaking (matchmaking.js) announces a mutual match with a native alert that shows the site URL.
   Catch only that message and show the elegant match card instead. Every other alert passes through untouched. */
(function(){
  if(window.__mxAlertBridge) return; window.__mxAlertBridge=true;
  const nativeAlert=window.alert.bind(window);
  window.alert=function(msg){
    const m=/^It['\u2019]s a match with (.+?)!\s*Say hi in Chats\.?$/i.exec(String(msg==null?'':msg).trim());
    if(!m) return nativeAlert(msg);
    const name=m[1], pool=[].concat(Object.values(typeof userMap!=='undefined'&&userMap||{}), typeof allUsers!=='undefined'&&allUsers||[]);
    const p=pool.find(u=>u&&u.name===name)||{name};
    try{ showMatchCard(p); }catch(e){ console.error(e); nativeAlert(msg); }
  };
  window.HL&&(window.HL.matched=p=>showMatchCard(p));
})();
function swipeChat(){ const p=deck[deckIdx]; if(!p) return toast('No profile to message right now. Tap Refresh to find more people.'); window.startDM(p.id,{popup:true}); }

/* ---------- ADVERTS (pushed from /admin.html) ---------- */
const adState = {}, adById = {}, adSeenAt = {};
function adsFor(place){                       // cached list for a place; fetches in the background and repaints that place when it arrives
  const st = adState[place] || (adState[place] = { at: 0, list: [], busy: false });
  if (!st.busy && Date.now() - st.at > 300000) {
    st.busy = true;
    api('/ads/feed', { placement: place }).then(r => {
      const next = r.ads || [], changed = next.map(a => a.id).join() !== st.list.map(a => a.id).join();
      st.list = next; next.forEach(a => { adById[a.id] = a; }); st.at = Date.now();
      if (changed) adRefresh(place);
    }).catch(() => { st.at = Date.now() - 240000; }).finally(() => { st.busy = false; });   // on failure try again in a minute
  }
  return st.list;
}
function adRefresh(place){
  try {
    if (place === 'nearby' && !$('tab-nearby').classList.contains('hidden') && !nbLoading) renderNearby();
    if (place === 'live' && window.__rooms && !$('tab-rooms').classList.contains('hidden')) { $('roomList').innerHTML = roomsHtml(window.__rooms); adWatch($('roomList')); }
  } catch (e) { console.warn('ad refresh', e); }
}
function adImp(id, place){                     // count a view (at most once per 30 s per advert)
  const k = id + place, now = Date.now(); if (adSeenAt[k] && now - adSeenAt[k] < 30000) return; adSeenAt[k] = now;
  api('/ads/event', { id, type: 'view' }).catch(() => {});
}
const adIO = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; adIO.unobserve(e.target); adImp(e.target.dataset.adid, e.target.dataset.ap);
}), { threshold: .5 }) : null;
function adWatch(root){ if (!adIO || !root) return; root.querySelectorAll('[data-adid]').forEach(el => { if (el.dataset.w) return; el.dataset.w = '1'; adIO.observe(el); }); }
function adMedia(a, cls){
  return a.videoUrl ? `<video class="${cls||''}" src="${esc(a.videoUrl)}" poster="${esc(a.imageUrl)}" muted loop playsinline autoplay preload="metadata"></video>` : `<img class="${cls||''}" src="${esc(a.imageUrl)}" alt="" loading="lazy" draggable="false">`;
}
function adCard(a, place){
  return `<div class="ad-card${a.linkUrl?'':' nolink'}" data-adid="${esc(a.id)}" data-ap="${place}" ${a.linkUrl?`onclick="adOpen('${esc(a.id)}','${place}')"`:''}>
    ${adMedia(a)}<div class="ad-shade"></div><span class="ad-tag">Sponsored${a.sponsor?' · '+esc(a.sponsor):''}</span>
    <div class="ad-info"><b>${esc(a.title)}</b>${a.body?`<span>${esc(a.body)}</span>`:''}${a.linkUrl?`<u class="ad-cta">${esc(a.cta||'Learn more')}</u>`:''}</div></div>`;
}
function adSlide(a){      // one slide in the gallery viewer, shown between users' photos and videos
  return `<div class="fl-lb-slide"><div class="ad-lb${a.linkUrl?' link':''}" ${a.linkUrl?`onclick="adOpen('${esc(a.id)}','lightbox')"`:''}>
    ${adMedia(a,'fl-lb-media')}<span class="ad-tag">Sponsored${a.sponsor?' · '+esc(a.sponsor):''}</span><b>${esc(a.title)}</b>${a.body?`<p>${esc(a.body)}</p>`:''}${a.linkUrl?`<u class="ad-cta">${esc(a.cta||'Learn more')}</u>`:''}</div></div>`;
}
function adLb(base, j){   // adds an advert after every 3rd item (never as the last slide) and finds where the chosen item moved to
  const ads = adsFor('lightbox'); if (!ads.length || base.length < 2) return { list: base, idx: j };
  const list = []; let idx = j, n = 0;
  base.forEach((m, i) => { if (i === j) idx = list.length; list.push(m); if (i % 3 === 2 && i < base.length - 1) list.push({ kind: 'ad', ad: ads[n++ % ads.length] }); });
  return { list, idx };
}
function adMix(items, from, place){   // Nearby: a wide advert after every 6th person
  const ads = adsFor(place); let out = '';
  items.forEach((u, i) => { out += nbCard(u, from + i); const g = from + i + 1; if (ads.length && g % 6 === 0) out += adCard(ads[(g / 6 - 1) % ads.length], place); });
  return out;
}
expose({ adOpen(id, place){
  const a = adById[id]; if (!a || !a.linkUrl) return;
  api('/ads/event', { id, type: 'click' }).catch(() => {});
  window.open(a.linkUrl, '_blank', 'noopener');
} });

/* ---------- STATUS (24-hour updates) ---------- */
const ST_BG = [['#ec4899','#be185d'],['#8b5cf6','#4c1d95'],['#0ea5e9','#1e3a8a'],['#10b981','#064e3b'],['#f59e0b','#9a3412'],['#ef4444','#7f1d1d'],['#14b8a6','#134e4a'],['#6366f1','#312e81'],['#f472b6','#fb923c'],['#22d3ee','#a78bfa'],['#111827','#374151'],['#84cc16','#166534']];
const ST_FONT = ["700 28px system-ui,sans-serif","italic 700 28px Georgia,serif","600 26px ui-monospace,Menlo,monospace","700 30px 'Brush Script MT','Segoe Script',cursive"];
const ST_EMO = ['❤️','😂','😮','😢','🙏','👍','🔥','😍'];
const stBg = i => { const c = ST_BG[i] || ST_BG[0]; return `linear-gradient(160deg,${c[0]},${c[1]})`; };
const stLS = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || ''); return v == null ? d : v; } catch { return d; } };
const stSeen = new Set(stLS('flc_stseen', [])), stMute = new Set(stLS('flc_stmute', []));
const stSave = () => { try { localStorage.setItem('flc_stseen', JSON.stringify([...stSeen].slice(-600))); localStorage.setItem('flc_stmute', JSON.stringify([...stMute])); } catch {} };
let stData = { mine: [], groups: [] }, stLoadedAt = 0, stBusy = false, stv = null;
const stMyPhoto = () => ((meData?.media || []).find(m => m && m.kind === 'photo' && m.url) || {}).url || '';
const stAv = (name, photo, cls) => `<div class="st-av ${cls || ''}"><span>${esc(initials(name))}</span>${photo ? `<img src="${esc(photo)}" alt="" onerror="this.remove()">` : ''}</div>`;
const stUnseen = g => g.items.some(i => !stSeen.has(i.id));
function stOrder(){ const un = stData.groups.filter(g => !stMute.has(g.uid)); return [...un.filter(stUnseen), ...un.filter(g => !stUnseen(g))]; }
function stRing(items, mine){       // one segment per update; grey once seen
  const n = items.length; if (!n) return 'transparent';
  const gap = n > 1 ? 5 : 0, seg = 360 / n, parts = []; let p = 0;
  items.forEach((it, i) => {
    const a = i * seg + gap / 2, b = (i + 1) * seg - gap / 2, c = mine || !stSeen.has(it.id) ? '#db2777' : '#cbd5e1';
    if (a > p) parts.push(`transparent ${p}deg ${a}deg`); parts.push(`${c} ${a}deg ${b}deg`); p = b;
  });
  if (p < 360) parts.push(`transparent ${p}deg 360deg`);
  return `conic-gradient(from 0deg,${parts.join(',')})`;
}
function stLoad(force){
  if (!me || stBusy || (!force && Date.now() - stLoadedAt < 30000)) return;
  stBusy = true;
  api('/status/feed', {}).then(r => {
    const groups = (r.groups || []).filter(g => !blocked.has(g.uid) && !blockedBy.has(g.uid));
    stData = { mine: r.mine || [], groups }; stLoadedAt = Date.now();
    const live = new Set([...stData.mine, ...groups.flatMap(g => g.items)].map(i => i.id)); [...stSeen].forEach(id => { if (!live.has(id)) stSeen.delete(id); }); stSave();
    stTray(); try { if (!$('stMine').classList.contains('hidden')) stMyPaint(); } catch {} adsFor('status'); stDeep(); try{ liveDeep(); }catch(e){}
  }).catch(e => console.warn('status', e)).finally(() => { stBusy = false; });
}
/* preview tile (WhatsApp / Facebook style): first frame of a video, the photo, or the text card; circle avatar is kept when there is nothing to show */
const stDur = d => { d = Math.round(+d || 0); return d > 0 ? `${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}` : ''; };
function stThumb(s){
  if (!s) return '';
  if (s.kind === 'text') return `<div class="st-tt" style="background:${stBg(s.bg)}"><p style="font:${ST_FONT[s.font] || ST_FONT[0]};font-size:12px">${esc(String(s.text || '').slice(0, 70))}</p></div>`;
  if (s.kind === 'image') return `<img src="${esc(s.url)}" alt="" loading="lazy" draggable="false" onerror="this.remove()">`;
  const u = String(s.url || ''), cl = /\/video\/upload\//.test(u);
  const poster = cl ? u.replace('/video/upload/', '/video/upload/so_0,w_300,c_limit,f_jpg/').replace(/\.[a-z0-9]+(\?.*)?$/i, '.jpg') : '';
  return `<video src="${esc(u)}"${poster ? ` poster="${esc(poster)}"` : ''} autoplay muted loop playsinline preload="metadata" disablepictureinpicture></video>`;   // plays silently inside the tile
}
function stTile(name, photo, items, isMine, click, cls, label, plus){
  const s = isMine ? items[items.length - 1] : (items.find(i => !stSeen.has(i.id)) || items[items.length - 1]), seen = !isMine && !items.some(i => !stSeen.has(i.id)), d = s && s.kind === 'video' ? stDur(s.duration) : '';
  return `<div class="st-it st-tl${cls || ''}" onclick="${click}"><div class="st-tile${seen ? ' seen' : ''}">${stThumb(s)}<div class="st-tav">${stAv(name, photo)}</div>${s && s.kind === 'video' ? `<span class="st-pb"><i class="fa-solid fa-play"></i>${d}</span>` : ''}${items.length > 1 ? `<span class="st-cn">${items.length}</span>` : ''}<div class="st-tn">${esc(label)}</div></div>${plus ? '<button type="button" class="st-plus st-pt" onclick="event.stopPropagation();stNew()" aria-label="Add status">+</button>' : ''}</div>`;
}
function stTray(){
  const host = $('stTray'); if (!host) return;
  const mine = stData.mine, order = stOrder(), muted = stData.groups.filter(g => stMute.has(g.uid));
  const me1 = mine.length ? stTile(meData?.name || 'Me', stMyPhoto(), mine, true, 'stMyList()', '', 'My status', true)
    : `<div class="st-it" onclick="stOpenMine()"><div class="st-ring empty">${stAv(meData?.name || 'Me', stMyPhoto())}</div><button type="button" class="st-plus" onclick="event.stopPropagation();stNew()" aria-label="Add status">+</button><span>My status</span></div>`;
  const one = (g, cls) => g.items.length ? stTile(g.name, g.photo, g.items, false, `stOpen('${esc(g.uid)}')`, cls, String(g.name || 'Someone').split(' ')[0], false)
    : `<div class="st-it${cls || ''}" onclick="stOpen('${esc(g.uid)}')"><div class="st-ring" style="background:${stRing(g.items)}">${stAv(g.name, g.photo)}</div><span>${esc(String(g.name || 'Someone').split(' ')[0])}</span></div>`;
  let h = me1, sawFriend = false;
  order.forEach((g, i) => { if (!g.friend && sawFriend && order[i - 1].friend) h += '<i class="st-div"></i>'; if (g.friend) sawFriend = true; h += one(g); });
  h += muted.map(g => one(g, ' mut')).join('');
  host.innerHTML = `<div class="st-h"><b>Status</b><small>${stData.groups.length || mine.length ? 'Disappears after 24 hours' : 'No updates yet. Be the first!'}</small></div><div class="st-row">${h}</div>`;
  host.querySelectorAll('.st-tile video').forEach(v => { v.muted = true; v.playsInline = true; const p = v.play(); if (p && p.catch) p.catch(() => {}); });   // autoplay (muted) like WhatsApp / Facebook
}
/* ----- viewer ----- */
function stBuild(uid){
  if (uid === '__me') return [{ t: 'u', g: { uid: me, name: 'My status', photo: stMyPhoto(), items: stData.mine, mine: true } }];
  const g0 = stData.groups.find(g => g.uid === uid); if (!g0) return [];
  if (stMute.has(uid)) return [{ t: 'u', g: g0 }];
  const order = stOrder(), seq = order.slice(Math.max(0, order.findIndex(g => g.uid === uid))), ads = adsFor('status'), q = [];
  seq.forEach((g, i) => { q.push({ t: 'u', g }); if (ads.length && i % 3 === 2 && i < seq.length - 1) q.push({ t: 'ad', ad: ads[Math.floor(i / 3) % ads.length] }); });
  return q;
}
async function stFromChat(sid, owner){      // tapped the status card inside a chat: open that very status
  const find = () => {
    if (owner === me) { const k = stData.mine.findIndex(x => x.id === sid); return k < 0 ? null : { g: { uid: me, name: 'My status', photo: stMyPhoto(), items: stData.mine, mine: true }, k }; }
    const g = stData.groups.find(x => x.uid === owner), k = g ? g.items.findIndex(x => x.id === sid) : -1; return k < 0 ? null : { g, k };
  };
  let f = find();
  if (!f) { try { const r = await api('/status/feed', {}); stData = { mine: r.mine || [], groups: (r.groups || []).filter(g => !blocked.has(g.uid) && !blockedBy.has(g.uid)) }; stLoadedAt = Date.now(); stTray(); } catch {} f = find(); }
  if (!f) return toast('That status has expired or is no longer available');
  stStart([{ t: 'u', g: f.g }]); stv.si = f.k; stShow();
}
function stOpen(uid){ const q = stBuild(uid); if (q.length) stStart(q); }
function stMyThumb(s){      // sharp card thumbnail: Cloudinary renders it at 2x, text statuses keep their colours and readable words
  if (s.kind === 'text') return `<div class="st-tt" style="background:${stBg(s.bg)}"><p style="font:${ST_FONT[s.font] || ST_FONT[0]};font-size:11px">${esc(String(s.text || '').slice(0, 80))}</p></div>`;
  const u = String(s.url || ''), q = 'c_fill,g_auto,w_240,h_240,q_auto:best,dpr_2.0';
  if (s.kind === 'image') return `<img src="${esc(/\/image\/upload\//.test(u) ? u.replace('/image/upload/', '/image/upload/' + q + ',f_auto/') : u)}" alt="" loading="lazy" decoding="async" draggable="false" onerror="this.remove()">`;
  const poster = /\/video\/upload\//.test(u) ? u.replace('/video/upload/', '/video/upload/so_0,' + q + ',f_jpg/').replace(/\.[a-z0-9]+(\?.*)?$/i, '.jpg') : '';
  return `${poster ? `<img src="${esc(poster)}" alt="" loading="lazy" decoding="async" draggable="false" onerror="this.remove()">` : `<video src="${esc(u)}" muted playsinline preload="metadata"></video>`}<span class="st-mp"><i class="fa-solid fa-play"></i>${s.duration ? ' ' + stDur(s.duration) : ''}</span>`;
}
function stMyPaint(){
  const box = $('stMineList'); if (!box) return;
  box.innerHTML = stData.mine.map((s, i) => [s, i]).sort((a, b) => (b[0].createdAt || 0) - (a[0].createdAt || 0)).map(([s, i]) => `<div class="st-mr" onclick="stMyOpen(${i})" role="button"><div class="st-mt">${stMyThumb(s)}</div><div class="st-mi"><b>${s.views || 0} ${s.views === 1 ? 'view' : 'views'}</b><small>${stWhen(s.createdAt)}</small><em>${s.privacy === 'close' ? 'Close friends' : s.privacy === 'matches' ? 'Matches only' : 'Everyone'}</em></div><button type="button" onclick="event.stopPropagation();stMyMenu(${i},this)" aria-label="More options"><i class="fa-solid fa-ellipsis-vertical"></i></button></div>`).join('');
}
function stMyList(){ if (!stData.mine.length) return stNew(); stMyPaint(); show('stMine'); }
function stMyOpen(i){ if (!stData.mine[i]) return; stStart(stBuild('__me')); stv.si = i; stShow(); }
function stMyUrl(s){ const base = (FLC_LOCAL && API_BASE) ? API_BASE + '/' : location.origin + location.pathname; return `${base}?st=${encodeURIComponent(me)}&sid=${encodeURIComponent(s.id)}`; }
function stMyMenuClose(){ document.querySelectorAll('#stMine .st-pop, #stMine .st-pop-bg').forEach(e => e.remove()); }
function stMyMenu(i, btn){
  stMyMenuClose(); const s = stData.mine[i], host = $('stMine'); if (!s || !host) return;
  const hr = host.getBoundingClientRect(), br = btn.getBoundingClientRect();
  const bg = document.createElement('div'); bg.className = 'st-pop-bg'; bg.onclick = stMyMenuClose;
  const m = document.createElement('div'); m.className = 'st-pop'; m.style.top = Math.min(br.bottom - hr.top - 6, hr.height - 300) + 'px';
  m.innerHTML = [['Forward', 'stMyFwd'], ['Save', 'stMySave'], ['Share…', 'stMyShare'], ['Share to Instagram', 'stMyInsta'], ['Delete', 'stMyDel']].map(([t, f]) => `<button type="button" data-f="${f}">${t}</button>`).join('');
  m.onclick = e => { const b = e.target.closest('button[data-f]'); if (!b) return; stMyMenuClose(); window[b.dataset.f](i); };
  host.appendChild(bg); host.appendChild(m);
}
async function stMyFile(s){      // the status as a file: the photo / video itself, or a picture of the text card
  if (s.kind !== 'text') { const r = await fetch(s.url), b = await r.blob(); return new File([b], (s.kind === 'video' ? 'status.mp4' : 'status.jpg'), { type: b.type || (s.kind === 'video' ? 'video/mp4' : 'image/jpeg') }); }
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), col = ST_BG[s.bg] || ST_BG[0];
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, col[0]); g.addColorStop(1, col[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const fam = (ST_FONT[s.font] || ST_FONT[0]).replace(/^(italic )?\d+ \d+px /, '').replace(/^(\d+ )?\d+px /, ''), sty = /italic/.test(ST_FONT[s.font] || '') ? 'italic ' : '';
  const L = s.text.length, size = L > 350 ? 46 : L > 200 ? 56 : L > 90 ? 70 : 88; x.font = `${sty}700 ${size}px ${fam}`; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'top';
  const lines = []; String(s.text).split('\n').forEach(par => { let line = ''; par.split(/\s+/).forEach(w => { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > W - 160 && line) { lines.push(line); line = w; } else line = t; }); lines.push(line); });
  const lh = size * 1.25, top = Math.max(120, (H - lines.length * lh) / 2); lines.forEach((l, k) => x.fillText(l, W / 2, top + k * lh));
  const b = await new Promise(ok => c.toBlob(ok, 'image/png')); return new File([b], 'status.png', { type: 'image/png' });
}
async function stMyFwd(i){      // send this status to one of my chats as a link
  const s = stData.mine[i]; if (!s) return; const rows = (typeof onRows !== 'undefined' && onRows) || [];
  if (!rows.length) return toast('You have no chats to forward to yet.');
  const old = $('stFwdOv'); if (old) old.remove();
  const ov = document.createElement('div'); ov.id = 'stFwdOv'; ov.className = 'fl-fo'; ov.style.zIndex = 130; ov.onclick = e => { if (e.target === ov) ov.remove(); };
  ov.innerHTML = `<div><div class="fl-fo-h"><b>Forward to…</b><button type="button" aria-label="Close"><i class="fa-solid fa-xmark"></i></button></div><div class="fl-fo-l">${rows.map(r => { const nm = (r.u && r.u.name) || 'Chat', ph = r.u ? firstPhoto(r.u) : ''; return `<button type="button" class="fl-fo-r" data-m="${esc(r.id)}" data-o="${esc(r.oid)}"><img src="${esc(ph || fbPhoto(nm))}" alt=""><b>${esc(nm)}</b></button>`; }).join('')}</div></div>`;
  ov.querySelector('.fl-fo-h button').onclick = () => ov.remove();
  ov.querySelector('.fl-fo-l').onclick = async e => {
    const b = e.target.closest('.fl-fo-r'); if (!b || b.disabled) return; const oid = b.dataset.o;
    if (blocked.has(oid) || blockedBy.has(oid)) return toast("You can't message this person.");
    if (!(await pvCanMessage(oid))) return; b.disabled = true;
    try { await api('/chat/send', { matchId: b.dataset.m, text: 'My status on Heart Link\n' + stMyUrl(s) }); pvAccAdd(b.dataset.m); ov.remove(); toast('Forwarded.'); }
    catch (err) { b.disabled = false; toast(err.message || 'Could not forward. Try again.'); }
  };
  (document.getElementById('app') || document.body).appendChild(ov);
}
async function stMySave(i){
  const s = stData.mine[i]; if (!s) return;
  try {
    toast('Saving…'); const f = await stMyFile(s), u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast('Saved to your downloads');
  } catch (e) { if (s.url) window.open(s.url, '_blank'); else toast('Could not save this status.'); }
}
async function stMyShare(i){      // the phone's share sheet (Bluetooth, nearby devices, any app): the file when possible, the link otherwise
  const s = stData.mine[i]; if (!s) return;
  if (!navigator.share) { const u = stMyUrl(s); try { await navigator.clipboard.writeText(u); toast('Link copied'); } catch { window.fcCopy(u, 'Copy this link'); } return; }
  try {
    try { toast('Preparing…'); const f = await stMyFile(s); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text: (s.caption || 'My status on Heart Link') + '\n' + stMyUrl(s) }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    await navigator.share({ title: 'My status on Heart Link', text: 'My status on Heart Link', url: stMyUrl(s) });
  } catch (e) { if (!(e && e.name === 'AbortError')) toast('Could not share. Try again.'); }
}
async function stMyInsta(i){      // pick Instagram in the share sheet; with no share sheet, save the file and open Instagram
  const s = stData.mine[i]; if (!s) return;
  try {
    const f = await stMyFile(s);
    if (navigator.canShare && navigator.canShare({ files: [f] })) { toast('Choose Instagram'); await navigator.share({ files: [f] }); return; }
    await stMySave(i); toast('Saved. Open Instagram and add it to your story.'); setTimeout(() => { try { location.href = 'instagram://story-camera'; } catch {} }, 900);
  } catch (e) { if (!(e && e.name === 'AbortError')) toast('Could not share to Instagram.'); }
}
async function stMyDel(i){
  const it = stData.mine[i]; if (!it || !(await window.fcConfirm({title:'Delete this status?',msg:'People will no longer see it.'}))) return;
  try { await api('/status/delete', { id: it.id }); } catch (e) { return toast(e.message); }
  stData.mine.splice(i, 1); stTray(); if (!stData.mine.length) closeModal('stMine'); else stMyPaint(); stLoad(true);
}
function stOpenMine(){ if (!stData.mine.length) return stNew(); stStart(stBuild('__me')); }
function stStart(queue){
  stv = { queue, qi: 0, si: 0, raf: 0, last: 0, elapsed: 0, dur: 5000, video: null, pauseBy: new Set(), viewed: new Set(), liked: new Set(), cnt: 0 };
  const g = queue[0].g; if (g && !g.mine) { const k = g.items.findIndex(i => !stSeen.has(i.id)); if (k > 0) stv.si = k; }
  show('stView'); stShow();
}
function stPause(r){ if (!stv) return; stv.pauseBy.add(r); if (stv.video) stv.video.pause(); }
function stResume(r){ if (!stv) return; stv.pauseBy.delete(r); if (!stv.pauseBy.size && stv.video) stv.video.play().catch(() => {}); }
const ST_MORE = '<button type="button" class="st-more" hidden onclick="stvMore(this)" aria-label="Show more" aria-expanded="false"><i class="fa-solid fa-chevron-down"></i></button>';
function stvMore(b){      // chevron: show the whole text / back to 3 lines (the status waits while the text is open)
  const box = b.closest('.st-s-text,.st-s-cap'); if (!box) return; const open = box.classList.toggle('open');
  b.setAttribute('aria-expanded', open ? 'true' : 'false'); b.setAttribute('aria-label', open ? 'Show less' : 'Show more'); b.firstElementChild.className = 'fa-solid fa-chevron-' + (open ? 'up' : 'down');
  open ? stPause('more') : stResume('more');
}
function stShow(){
  if (!stv) return;
  const it = stv.queue[stv.qi]; if (!it) return stvClose();
  cancelAnimationFrame(stv.raf); stv.video = null; stv.elapsed = 0; stv.last = 0; stv.pauseBy.delete('input'); stv.pauseBy.delete('sheet'); stv.pauseBy.delete('more'); $('stvSheet').classList.add('hidden');
  const stage = $('stvStage'), isAd = it.t === 'ad', g = isAd ? null : it.g, s = g ? g.items[stv.si] : null;
  let html = '', foot = '', name, time, av, nBars, hasVideo = false;
  if (isAd) {
    const a = it.ad; hasVideo = !!a.videoUrl; nBars = 1; name = a.sponsor || 'Sponsored'; time = 'Sponsored'; av = stAv(name, '', 'sm'); stv.dur = 6000;
    html = `<div class="st-s-ad">${adMedia(a)}<div class="st-s-adi"><span class="ad-tag" style="align-self:flex-start">Sponsored</span><b>${esc(a.title)}</b>${a.body ? `<p>${esc(a.body)}</p>` : ''}${a.linkUrl ? `<u class="ad-cta" onclick="adOpen('${esc(a.id)}','status')">${esc(a.cta || 'Learn more')}</u>` : ''}</div></div>`;
    adImp(a.id, 'status');
  } else {
    nBars = g.items.length; name = g.name; time = ago(s.createdAt); av = stAv(g.name, g.photo, 'sm');
    if (s.kind === 'text') { const L = s.text.length, sz = L > 350 ? 17 : L > 200 ? 21 : L > 90 ? 25 : 30; html = `<div class="st-s-text" style="background:${stBg(s.bg)}"><div class="st-tw"><p class="st-clamp" style="font:${ST_FONT[s.font] || ST_FONT[0]};font-size:${sz}px">${esc(s.text)}</p>${ST_MORE}</div></div>`; stv.dur = Math.min(15000, 4000 + L * 40); }
    else if (s.kind === 'image') { html = `<div class="st-s-media"><img src="${esc(s.url)}" alt="" draggable="false"></div>${s.caption ? `<div class="st-s-cap"><p class="st-clamp">${esc(s.caption)}</p>${ST_MORE}</div>` : ''}`; stv.dur = 6000; }
    else { hasVideo = true; html = `<div class="st-s-media"><video src="${esc(s.url)}" playsinline autoplay></video></div>${s.caption ? `<div class="st-s-cap"><p class="st-clamp">${esc(s.caption)}</p>${ST_MORE}</div>` : ''}`; stv.dur = 15000; }
    if (g.mine) foot = stEye(s);
    else {
      foot = `${stAct(s)}<div class="st-react">${ST_EMO.map(e => `<button type="button" onclick="stvReact('${e}')">${e}</button>`).join('')}</div><div class="st-reply"><input id="stvIn" maxlength="300" placeholder="Reply to ${esc(String(g.name).split(' ')[0])}…" autocomplete="off" onfocus="stvPause('input')" onblur="stvResume('input')" onkeydown="if(event.key==='Enter')stvReply()"><button type="button" onclick="stvReply()" aria-label="Send"><i class="fa-solid fa-paper-plane"></i></button></div>`;
      stSeen.add(s.id); stSave();
      if (!stv.viewed.has(s.id)) { stv.viewed.add(s.id); api('/status/view', { id: s.id }).then(r => { if (!r || !r.ok) return; s.liked = !!r.liked; s.likes = r.likes || 0; s.comments = r.comments || 0; const cc = stCur(); if (cc && cc.s.id === s.id) stPaintCounts(cc); }).catch(() => {}); }
    }
  }
  stage.innerHTML = html;
  stage.querySelectorAll('.st-clamp').forEach(p => { const b = p.parentNode.querySelector('.st-more'); if (b && p.scrollHeight > p.clientHeight + 1) b.hidden = false; });      // chevron only when there is more than 3 lines
  $('stvBars').innerHTML = Array.from({ length: nBars }, (_, j) => `<span class="st-bar"><i class="${j === (isAd ? 0 : stv.si) ? 'cur' : ''}" style="width:${j < (isAd ? 0 : stv.si) ? 100 : 0}%"></i></span>`).join('');
  $('stvAv').innerHTML = av; $('stvName').textContent = name; $('stvTime').textContent = time; $('stvFoot').innerHTML = foot;
  if (!isAd && g.mine) stvCounts();
  clearInterval(stv.cnt); stv.cnt = (!isAd && g.mine) ? setInterval(() => { if (stv && $('stvSheet').classList.contains('hidden')) stvCounts(); }, 10000) : 0;   // owner: keep the counts fresh
  $('stvMenuB').style.display = isAd ? 'none' : ''; $('stvShareB').style.display = isAd ? 'none' : '';
  if (hasVideo) {
    const v = stage.querySelector('video'); stv.video = v;
    v.onended = () => stNext(); v.onerror = () => setTimeout(stNext, 800);
    v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
  }
  stv.raf = requestAnimationFrame(stTick);
}
function stTick(){
  if (!stv) return;
  stv.raf = requestAnimationFrame(stTick);
  const now = performance.now(), dt = stv.last ? now - stv.last : 0; stv.last = now;
  if (stv.pauseBy.size) return;
  const v = stv.video; let frac;
  if (v && isFinite(v.duration) && v.duration > 0) frac = v.currentTime / v.duration;
  else if (v) frac = 0;
  else { stv.elapsed += dt; frac = stv.elapsed / stv.dur; if (frac >= 1) return stNext(); }
  const bar = document.querySelector('#stvBars i.cur'); if (bar) bar.style.width = Math.min(100, frac * 100) + '%';
}
function stNext(){
  if (!stv) return; const it = stv.queue[stv.qi], n = it.t === 'u' ? it.g.items.length : 1;
  if (stv.si + 1 < n) { stv.si++; stShow(); }
  else if (stv.qi + 1 < stv.queue.length) { stv.qi++; stv.si = 0; stShow(); }
  else stvClose();
}
function stPrev(){
  if (!stv) return;
  if (stv.si > 0) stv.si--;
  else if (stv.qi > 0) { stv.qi--; if (stv.queue[stv.qi].t === 'ad' && stv.qi > 0) stv.qi--; stv.si = 0; }
  stShow();
}
function stvProfile(){        // tap the avatar or the name: close the status and open that person's profile
  const it = stv && stv.queue[stv.qi]; if (!it || it.t !== 'u' || !it.g || !it.g.uid) return;
  const uid = it.g.uid; stvClose(); openProfile(uid);
}
function stvClose(){
  if (!stv) return; cancelAnimationFrame(stv.raf); clearInterval(stv.cnt);
  try { if (stv.video) { stv.video.pause(); stv.video.removeAttribute('src'); stv.video.load(); } } catch {}
  stv = null; $('stvStage').innerHTML = ''; closeModal('stView'); stTray();
}
function stSheet(html){ $('stvSheet').innerHTML = html; $('stvSheet').classList.remove('hidden'); stPause('sheet'); }
function stSheetClose(){ $('stvSheet').classList.add('hidden'); stResume('sheet'); }
const stCur = () => { const it = stv && stv.queue[stv.qi]; return it && it.t === 'u' ? { g: it.g, s: it.g.items[stv.si] } : null; };
(function(){      // tap right = next, tap left = back, hold = pause, swipe down = close
  const st = document.getElementById('stvStage'); if (!st) return; let d = null;
  st.addEventListener('pointerdown', e => { d = { x: e.clientX, y: e.clientY, t: Date.now(), hold: false }; d.h = setTimeout(() => { if (d) { d.hold = true; stPause('hold'); } }, 220); });
  st.addEventListener('pointerup', e => {
    if (!d) return; clearTimeout(d.h); const dx = e.clientX - d.x, dy = e.clientY - d.y, dt = Date.now() - d.t, hold = d.hold; d = null;
    if (hold) stResume('hold');
    if (dy > 110 && dy > Math.abs(dx) && !st.querySelector('.st-s-text.open,.st-s-cap.open')) return stvClose();
    if (e.target.closest && (e.target.closest('.ad-cta') || e.target.closest('.st-more'))) return;
    if (st.querySelector('.st-s-text.open,.st-s-cap.open')) return;      // reading the full text: taps and scrolling do not skip the status
    if (!$('stvSheet').classList.contains('hidden')) return stSheetClose();   // a tap outside an open sheet just closes it
    if (!hold && dt < 350 && Math.abs(dx) < 12 && Math.abs(dy) < 12) { const r = st.getBoundingClientRect(); (e.clientX - r.left < r.width * .3) ? stPrev() : stNext(); }
  });
  st.addEventListener('pointercancel', () => { if (d) { clearTimeout(d.h); if (d.hold) stResume('hold'); d = null; } });
  document.addEventListener('visibilitychange', () => { document.hidden ? stPause('hidden') : stResume('hidden'); });
})();
async function stvReact(emoji){
  const c = stCur(); if (!c) return;
  const f = document.createElement('div'); f.className = 'st-float'; f.textContent = emoji; $('stvStage').appendChild(f); setTimeout(() => f.remove(), 1200);
  try { await api('/status/react', { id: c.s.id, emoji }); } catch (e) { toast(e.message); }
}
async function stvReply(){
  const c = stCur(), inp = $('stvIn'); if (!c || !inp) return; const text = inp.value.trim(); if (!text) return;
  inp.disabled = true;
  try { const r = await api('/status/reply', { id: c.s.id, text }); inp.value = ''; toast(r && r.chat ? 'Reply sent to chat' : 'Reply sent'); inp.blur(); } catch (e) { toast(e.message); }
  inp.disabled = false;
}
function stvMenu(){
  const c = stCur(); if (!c) return;
  stSheet(`<div class="st-sh-h"><b>${c.g.mine ? 'My status' : esc(c.g.name)}</b><button type="button" onclick="stSheetClose()"><i class="fa-solid fa-xmark"></i></button></div>` +
    (c.g.mine ? `<button type="button" class="st-mi bad" onclick="stvDelete()"><i class="fa-solid fa-trash"></i> Delete this status</button>`
      : `<button type="button" class="st-mi" onclick="stvMute()"><i class="fa-solid ${stMute.has(c.g.uid) ? 'fa-bell' : 'fa-bell-slash'}"></i> ${stMute.has(c.g.uid) ? 'Unmute' : 'Mute'} ${esc(c.g.name)}’s status</button>`));
}
function stvMute(){
  const c = stCur(); if (!c) return; const u = c.g.uid, on = !stMute.has(u);
  on ? stMute.add(u) : stMute.delete(u); stSave(); toast(on ? 'Muted. Their updates move to the end.' : 'Unmuted'); stvClose();
}
async function stvDelete(){
  const c = stCur(); if (!c || !(await window.fcConfirm({title:'Delete this status?',msg:'People will no longer see it.'}))) return;
  try { await api('/status/delete', { id: c.s.id }); } catch (e) { return toast(e.message); }
  c.g.items.splice(stv.si, 1); stSheetClose();
  if (!c.g.items.length) return stvClose();
  stv.si = Math.min(stv.si, c.g.items.length - 1); stShow(); stLoad(true);
}
const stEye = s => `<div class="st-eye"><button type="button" onclick="stvViewers('views')"><i class="fa-solid fa-eye"></i> <b>${s.views || 0}</b> ${s.views === 1 ? 'view' : 'views'}</button><i class="st-dot">·</i><button type="button" onclick="stvComments()" aria-label="Comments"><i class="fa-solid fa-comment"></i> <b>${s.comments || 0}</b></button><i class="st-dot">·</i><button type="button" onclick="stvViewers('reacts')" aria-label="Likes"><i class="fa-solid fa-heart"></i> <b>${s.reacts || 0}</b></button><i class="st-dot">·</i><button type="button" onclick="stvShare()" aria-label="Share link"><i class="fa-solid fa-link"></i></button></div>`;
const stAct = s => `<div class="st-act"><button type="button" id="stvLikeB" class="${s.liked ? 'on' : ''}" onclick="stvLike()" aria-label="Like"><i class="fa-${s.liked ? 'solid' : 'regular'} fa-heart"></i> <b>${s.likes || ''}</b></button><button type="button" onclick="stvComments()" aria-label="Comments"><i class="fa-regular fa-comment"></i> <b id="stvCmN">${s.comments || ''}</b></button><button type="button" onclick="stvShare()" aria-label="Share link"><i class="fa-solid fa-link"></i></button></div>`;
function stPaintLike(s){ const b = $('stvLikeB'); if (!b) return; b.classList.toggle('on', !!s.liked); b.innerHTML = `<i class="fa-${s.liked ? 'solid' : 'regular'} fa-heart"></i> <b>${s.likes || ''}</b>`; }
function stPaintCounts(c){      // keep the like / comment numbers in the footer in step
  if (c.g.mine) { const f = $('stvFoot'); if (f && !f.querySelector('.st-react')) f.innerHTML = stEye(c.s); }
  else { const n = $('stvCmN'); if (n) n.textContent = c.s.comments || ''; stPaintLike(c.s); }
}
async function stvLike(){      // heart: tap again to take it back
  const c = stCur(); if (!c || c.g.mine || !stv || stv.likeBusy) return; const s = c.s, was = !!s.liked; stv.likeBusy = true;
  s.liked = !was; s.likes = Math.max(0, (s.likes || 0) + (was ? -1 : 1)); stPaintLike(s);
  if (!was) { const f = document.createElement('div'); f.className = 'st-float'; f.textContent = '❤️'; $('stvStage').appendChild(f); setTimeout(() => f.remove(), 1200); }
  try { const r = await api('/status/like', { id: s.id, on: !was }); s.liked = r.liked; s.likes = r.likes; }
  catch (e) { s.liked = was; s.likes = Math.max(0, (s.likes || 0) + (was ? 1 : -1)); toast(e.message); }
  if (stv) stv.likeBusy = false; const cc = stCur(); if (cc && cc.s.id === s.id) stPaintLike(s);
}
async function stvShare(){      // share link: opens this person's status for whoever taps it
  const c = stCur(); if (!c) return;
  const url = `${location.origin}${location.pathname}?st=${encodeURIComponent(c.g.uid)}&sid=${encodeURIComponent(c.s.id)}`;
  const title = c.g.mine ? 'My status on Heart Link' : `${c.g.name}’s status on Heart Link`;
  stPause('share');
  try { if (navigator.share) await navigator.share({ title, text: title, url }); else throw 0; }
  catch (e) {
    if (!(e && e.name === 'AbortError')) { try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { window.fcCopy(url,'Copy this link'); } }
  }
  stResume('share');
}
let stDeepDone = false;
function stDeep(){      // someone tapped a shared status link
  if (stDeepDone) return; stDeepDone = true;
  const p = new URLSearchParams(location.search), u = p.get('st'); if (!u) return;
  try { const q = new URLSearchParams(location.search); q.delete('st'); q.delete('sid'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } catch {}
  if (u === me) { stOpenMine(); }
  else if (stData.groups.some(g => g.uid === u)) stOpen(u);
  else return toast('This status isn’t available any more');
  const sid = p.get('sid'); if (sid && stv) { const g = stv.queue[0] && stv.queue[0].g, k = g ? g.items.findIndex(x => x.id === sid) : -1; if (k > 0) { stv.si = k; stShow(); } }
}
async function stvComments(){      // public comments with a composer
  const c = stCur(); if (!c) return;
  stSheet(`<div class="st-sh-h"><b id="stCmT">Comments</b><button type="button" onclick="stSheetClose()" aria-label="Close"><i class="fa-solid fa-xmark"></i></button></div><div id="stCmList" class="st-cm-list"><p class="st-none">Loading…</p></div><div class="st-cm-bar"><input id="stCmIn" maxlength="300" placeholder="Add a comment…" autocomplete="off" onkeydown="if(event.key==='Enter')stvCommentSend()"><button type="button" id="stCmGo" onclick="stvCommentSend()" aria-label="Send comment"><i class="fa-solid fa-paper-plane"></i></button></div>`);
  await stvCommentsLoad(); setTimeout(() => { const i = $('stCmIn'); if (i) i.focus(); }, 60);
}
async function stvCommentsLoad(){
  const c = stCur(), box = $('stCmList'); if (!c || !box) return;
  try {
    const r = await api('/status/comments', { id: c.s.id }); if (!stv || !$('stCmList')) return;
    c.s.comments = r.total; c.s.likes = r.likes; if (!c.g.mine) c.s.liked = r.liked;
    const t = $('stCmT'); if (t) t.textContent = `Comments${r.items.length ? ' ' + r.items.length : ''}`;
    box.innerHTML = r.items.length ? r.items.map(v => `<div class="st-vr">${stAv(v.name, v.photo)}<div><b>${esc(v.mine ? 'You' : v.name)}</b><small>${v.at ? ago(v.at) : ''}</small><p>${cmText(v.text)}</p></div>${v.canDelete ? `<button type="button" class="st-cm-x" onclick="stvCommentDel('${esc(v.id)}')" aria-label="Delete comment"><i class="fa-solid fa-trash"></i></button>` : ''}</div>`).join('') : '<p class="st-none">No comments yet. Say something nice.</p>';
    box.scrollTop = box.scrollHeight; stPaintCounts(c);
  } catch (e) { box.innerHTML = `<p class="st-none">${esc(e.message || 'Couldn’t load comments')}</p>`; }
}
async function stvCommentSend(){
  const c = stCur(), inp = $('stCmIn'), go = $('stCmGo'); if (!c || !inp) return; const text = inp.value.trim(); if (!text) return;
  inp.disabled = true; go.disabled = true;
  try { await api('/status/comment', { id: c.s.id, text }); inp.value = ''; mnHide(); await stvCommentsLoad(); }
  catch (e) { toast(e.message); }
  inp.disabled = false; go.disabled = false; inp.focus();
}
async function stvCommentDel(cid){
  const c = stCur(); if (!c) return;
  try { await api('/status/comment-delete', { id: c.s.id, commentId: cid }); await stvCommentsLoad(); } catch (e) { toast(e.message); }
}
async function stvCounts(){      // fills in the reply / reaction numbers for the status you are looking at
  const c = stCur(); if (!c || !c.g.mine) return; const id = c.s.id;
  try {
    const [r, cm] = await Promise.all([api('/status/viewers', { id }), api('/status/comments', { id }).catch(() => null)]), cc = stCur(); if (!cc || cc.s.id !== id) return;
    const rows = r.items.filter(v => !blocked.has(v.id) && !blockedBy.has(v.id));
    cc.s.views = r.total; cc.s.reacts = rows.filter(v => v.react).length; if (cm) cc.s.comments = cm.total;
    const f = $('stvFoot'); if (f && !f.querySelector('.st-react')) f.innerHTML = stEye(cc.s);
  } catch {}
}
function stWhen(ms){      // "39 minutes ago", "Today, 8:19 AM", "Yesterday, 6:02 PM"
  const d = new Date(ms), n = new Date(), m = Math.round((n - d) / 60000);
  if (m < 1) return 'Just now'; if (m < 60) return m + (m === 1 ? ' minute ago' : ' minutes ago');
  const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), diff = Math.round((day(n) - day(d)) / 864e5);
  return (diff <= 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString([], { day: 'numeric', month: 'short' })) + ', ' + t;
}
function stvChat(uid){ stvClose(); try { closeModal('stMine'); } catch {} window.startDM(uid); }      // chat with someone who viewed my status
async function stvViewers(mode){      // mode: views (everyone) | replies | reacts
  const c = stCur(); if (!c) return; mode = mode === 'replies' || mode === 'reacts' ? mode : 'views';
  const head = t => `<div class="st-sh-h"><b>${t}</b><span class="st-sh-i">${mode === 'views' ? '<button type="button" onclick="stvShare()" aria-label="Share link"><i class="fa-solid fa-share"></i></button><button type="button" onclick="stvDelete()" aria-label="Delete status"><i class="fa-solid fa-trash"></i></button>' : ''}<button type="button" onclick="stSheetClose()" aria-label="Close"><i class="fa-solid fa-xmark"></i></button></span></div>`;
  stSheet(head(mode === 'replies' ? 'Replies' : mode === 'reacts' ? 'Reactions' : 'Viewed by') + `<p class="st-none">Loading…</p>`);
  try {
    const r = await api('/status/viewers', { id: c.s.id }); if (!stv) return;
    const all = r.items.filter(v => !blocked.has(v.id) && !blockedBy.has(v.id)), nRep = all.filter(v => v.reply).length, nRea = all.filter(v => v.react).length;
    c.s.views = r.total; c.s.replies = nRep; c.s.reacts = nRea;
    const rows = mode === 'replies' ? all.filter(v => v.reply) : mode === 'reacts' ? all.filter(v => v.react) : all;
    const none = mode === 'replies' ? 'No replies yet.' : mode === 'reacts' ? 'No reactions yet.' : 'No one has viewed this yet.';
    const title = mode === 'replies' ? `Replies ${nRep}` : mode === 'reacts' ? `Reactions ${nRea}` : `Viewed by ${r.total}`;
    stSheet(head(title) + (rows.length ? rows.map(v => `<div class="st-vr">${stAv(v.name, v.photo)}<div><b>${esc(v.name)}</b><small>${v.at ? stWhen(v.at) : ''}</small>${v.reply ? `<p>“${esc(v.reply)}”</p>` : ''}</div>${v.react ? `<em>${esc(v.react)}</em>` : ''}<button type="button" class="st-vc" onclick="stvChat('${esc(v.id)}')" aria-label="Message ${esc(v.name)}"><i class="fa-regular fa-message"></i></button></div>`).join('') : `<p class="st-none">${none}</p>`));
    const f = $('stvFoot'); if (f && !f.querySelector('.st-react')) f.innerHTML = stEye(c.s);
  } catch (e) { stSheetClose(); toast(e.message); }
}
/* ----- composer ----- */
const ST_MAX_PICK = 10;      // photos / videos per post (the server allows 20 new updates an hour)
let stc = { mode: 'text', bg: 0, font: 0, privacy: 'public', items: [], busy: false };
function stNew(){
  (stc.items || []).forEach(i => { try { URL.revokeObjectURL(i.obj); } catch {} });
  stc = { mode: 'text', bg: Math.floor(Math.random() * 12), font: 0, privacy: 'public', items: [], busy: false };
  $('stTxt').value = ''; $('stCap').value = ''; $('stPrev').innerHTML = ''; $('stFile').value = ''; $('stPickT').textContent = 'Choose photos or videos'; $('stProg').classList.add('hidden');
  stMode('text'); show('stComp');
}
function stMode(m){
  stc.mode = m; $('stCText').classList.toggle('hidden', m !== 'text'); $('stCMedia').classList.toggle('hidden', m !== 'media');
  document.querySelectorAll('#stComp .st-c-tabs button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); stPaintC();
}
function stPaintC(){
  const t = $('stTxt'); $('stCText').style.background = stBg(stc.bg); t.style.font = ST_FONT[stc.font]; $('stCnt').textContent = `${t.value.length}/700`;
  $('stPriv').innerHTML = stc.privacy === 'close' ? '<i class="fa-solid fa-star"></i> Close friends' : stc.privacy === 'matches' ? '<i class="fa-solid fa-heart"></i> Matches only' : '<i class="fa-solid fa-earth-africa"></i> Everyone';
  $('stPost').disabled = stc.busy || (stc.mode === 'text' ? !t.value.trim() : !stc.items.length);
  $('stPost').innerHTML = stc.busy ? 'Posting…' : '<i class="fa-solid fa-paper-plane"></i> ' + (stc.mode === 'media' && stc.items.length > 1 ? 'Post ' + stc.items.length + ' updates' : 'Post status');
}
function stBgNext(){ stc.bg = (stc.bg + 1) % ST_BG.length; stPaintC(); }
function stFontNext(){ stc.font = (stc.font + 1) % ST_FONT.length; stPaintC(); }
function stPrivToggle(){ stc.privacy = { public: 'matches', matches: 'close', close: 'public' }[stc.privacy]; stPaintC(); toast({ public: 'Everyone can see this', matches: 'Only your matches can see this', close: 'Only your close friends can see this' }[stc.privacy]); }
function stPrevPaint(){
  const box = $('stPrev'); box.classList.toggle('multi', stc.items.length > 1);
  box.innerHTML = stc.items.map((it, i) => `<div class="st-pv">${it.kind === 'image' ? `<img src="${it.obj}" alt="">` : `<video src="${it.obj}" muted playsinline ${stc.items.length > 1 ? '' : 'controls'}></video>`}<button type="button" onclick="stPickDel(${i})" aria-label="Remove"><i class="fa-solid fa-xmark"></i></button></div>`).join('');
  $('stPickT').textContent = stc.items.length ? (stc.items.length < ST_MAX_PICK ? 'Add more' : 'Maximum reached') : 'Choose photos or videos';
  stPaintC();
}
function stPickDel(i){ const it = stc.items[i]; if (!it || stc.busy) return; try { URL.revokeObjectURL(it.obj); } catch {} stc.items.splice(i, 1); stPrevPaint(); }
async function stPick(inp){
  const files = [...(inp.files || [])]; inp.value = ''; if (!files.length || stc.busy) return;
  let skipped = 0, bad = '';
  for (const f of files) {
    if (stc.items.length >= ST_MAX_PICK) { skipped++; continue; }
    const ext = ((f.name || '').match(/\.(\w+)$/) || [])[1]; const xl = (ext || '').toLowerCase();
    const kind = (f.type.startsWith('video/') || /^(mp4|mov|m4v|3gp|webm|mkv)$/.test(xl)) ? 'video' : (f.type.startsWith('image/') || /^(jpe?g|png|webp|gif|heic|heif)$/.test(xl)) ? 'image' : '';
    if (!kind) { bad = 'Choose photos or videos'; continue; }
    if (f.size > (kind === 'video' ? 80 : 20) * 1048576) { bad = kind === 'video' ? 'A video is too big (max 80 MB)' : 'A photo is too big (max 20 MB)'; continue; }
    const obj = URL.createObjectURL(f);
    if (kind === 'image') { stc.items.push({ file: f, kind, dur: 0, obj }); continue; }
    const dur = await new Promise(ok => { const v = document.createElement('video'); v.preload = 'metadata'; v.muted = true; v.playsInline = true; v.onloadedmetadata = () => ok(v.duration || 0); v.onerror = () => ok(-1); setTimeout(() => ok(0), 8000); v.src = obj; });
    if (dur < 0) { URL.revokeObjectURL(obj); bad = 'Could not read a video'; continue; }
    if (dur > 60.5) { URL.revokeObjectURL(obj); bad = 'Videos can be up to 60 seconds'; continue; }
    stc.items.push({ file: f, kind, dur, obj });
  }
  stPrevPaint();
  if (skipped) toast('You can add up to ' + ST_MAX_PICK + ' at a time'); else if (bad) toast(bad);
}
async function stCompClose(){
  if (stc.busy) return;
  if ((stc.mode === 'text' ? $('stTxt').value.trim() : stc.items.length) && !(await window.fcConfirm({title:'Discard this status?',msg:"What you've added will be lost.",yes:'Discard',no:'Keep editing',icon:'fa-circle-xmark'}))) return;
  closeModal('stComp');
}
async function stPost(){
  if (stc.busy) return;
  try {
    if (stc.mode === 'text') {
      const t = $('stTxt').value.trim(); if (!t) return; stc.busy = true; stPaintC();
      await api('/status/create', { kind: 'text', text: t, bg: stc.bg, font: stc.font, privacy: stc.privacy });
    } else {
      if (!stc.items.length) return; stc.busy = true; stPaintC();
      const bar = $('stProg'), n = stc.items.length, cap = $('stCap').value.trim(); bar.classList.remove('hidden'); bar.firstElementChild.style.width = '0';
      let done = 0;
      for (const it of stc.items.slice()) {      // one update per photo / video, in the order they were chosen (the caption goes on the first)
        let up = it.file;      // phone photos are shrunk (max 1920px) and big videos compressed first, so Cloudinary never refuses them for size
        try {
          if (it.kind === 'image') { $('stPost').textContent = 'Preparing ' + (done + 1) + '/' + n + '…'; up = await hlEnhancePhoto(up, 'off', 1920); }
          else if (up.size > 20 * 1048576) up = await hlEnhanceVideo(up, 'off', pc => { bar.firstElementChild.style.width = ((done + pc / 200) / n * 100) + '%'; $('stPost').textContent = 'Compressing ' + pc + '%'; }, true);
        } catch (e) { console.warn('status prepare', e); up = it.file; }
        try { if (up === it.file) up = new File([await up.arrayBuffer()], up.name || 'status', { type: up.type || (it.kind === 'video' ? 'video/mp4' : 'image/jpeg') }); } catch (e) { console.warn('status copy', e); }
        $('stPost').textContent = 'Posting ' + (done + 1) + '/' + n + '…';
        const sig = await api('/status/media-signature', { kind: it.kind });      // signed by our server, exactly like chat photos (the unsigned preset was being refused)
        const sendUp = () => uploadCloud(sig, up, it.kind, p => { bar.firstElementChild.style.width = ((done + p / 100) / n * 100) + '%'; });
        const r = await sendUp().catch(async e => { if (!/network/i.test(e.message)) throw e; await new Promise(k => setTimeout(k, 1500)); return sendUp(); });
        await api('/status/create', { kind: it.kind, url: r.url, caption: done === 0 ? cap : '', duration: it.dur, privacy: stc.privacy });
        done++; $('stPost').textContent = 'Posting ' + done + '/' + n + '…';
      }
    }
    stc.busy = false; (stc.items || []).forEach(i => { try { URL.revokeObjectURL(i.obj); } catch {} }); stc.items = []; $('stTxt').value = ''; closeModal('stComp'); toast(stc.mode === 'media' ? 'Status posted' : 'Status posted'); stLoad(true);
  } catch (e) { toast(e.message || 'Could not post. Please try again.'); stLoad(true); }
  stc.busy = false; $('stProg').classList.add('hidden'); stPaintC();
}
expose({ stOpen, stMyMenu, stMyFwd, stMySave, stMyShare, stMyInsta, stMyList, stMyOpen, stMyDel, stvChat, stFromChat, stPickDel, stvMore, stOpenMine, stNew, stMode, stPaintC, stBgNext, stFontNext, stPrivToggle, stPick, stCompClose, stPost, stvClose, stvProfile, stvMenu, stvMute, stvDelete, stvViewers, stvReact, stvReply, stSheetClose, stvLike, stvComments, stvCommentSend, stvCommentDel, stvShare, stvPause: stPause, stvResume: stResume });

/* ---------- NEARBY SINGLES (search + premium cards) ---------- */
const NB_PAGE = 20, nbDefault = { q:'', gender:'all', min:18, max:80, radius:0, online:false, fresh:false, sort:'near' };
let nbf = { ...nbDefault }, nbShown = NB_PAGE, nbObs = null, nbT = null;
/* Nearby starts on the opposite gender: men see women, women see men. It only happens once per visit, so if the person taps
   another tab (Everyone / their own gender) that choice is respected. */
const oppGender = g => g === 'male' ? 'female' : g === 'female' ? 'male' : '';
/* Who a person wants to see is a saved choice ('all' | 'male' | 'female'), shared by Nearby and Discover. Until they pick, it is the opposite gender;
   afterwards it is whatever they chose, so men can look for men (friends) and women for women, and follow them from any profile. */
const meetKey = () => 'flc_meet_' + me;
const getMeet = () => { try { const v = localStorage.getItem(meetKey()); return ['all','male','female'].includes(v) ? v : ''; } catch { return ''; } };
const setMeet = v => { try { v ? localStorage.setItem(meetKey(), v) : localStorage.removeItem(meetKey()); } catch {} };
const meetGender = mg => { const v = getMeet(); return v ? (v === 'all' ? '' : v) : oppGender(mg); };     // '' = everyone
let nbGAuto = false, myG = '';
async function myGenderNow(){      // the profile can still be loading when the first lists are asked for, so read it straight from the database
  if (meData && meData.gender) return (myG = meData.gender);
  if (myG) return myG;
  try { const sn = await getDoc(doc(db, 'users', me)); if (sn.exists()) myG = sn.data().gender || ''; } catch {}
  return myG;
}
function nbAutoGender(){
  const mg = (meData && meData.gender) || myG, saved = getMeet(); if (nbGAuto || (!mg && !saved)) return; nbGAuto = true;
  const o = saved || oppGender(mg); if (!o) return;
  nbf.gender = o; document.querySelectorAll('#nbSeg button').forEach(b => b.classList.toggle('on', b.dataset.g === o));
}
let nbErr = false, nbUsers = [], nbCursor = 0, nbDone = false, nbLoading = false, nbSeq = 0, nbAt = 0, nbEmpty = 0;
const tms = u => u.createdAt?.toMillis?.() || 0;
const isNew = u => { const t = tms(u); return !!t && Date.now() - t < 7*864e5; };
function nbList(){
  nbAutoGender();
  const q = nbf.q.trim().toLowerCase().replace(/^@/,'');
  const a = nbUsers.filter(u => {
    if (blocked.has(u.id) || blockedBy.has(u.id)) return false;
    if (nbf.gender !== 'all' && u.gender !== nbf.gender) return false;
    const age = Number(u.age) || 0; if (age && (age < nbf.min || age > nbf.max)) return false;
    if (nbf.radius) { const d = distOf(u); if (d == null || d > nbf.radius) return false; }
    if (nbf.online && !online(u)) return false;
    if (nbf.fresh && !isNew(u)) return false;
    if (q && ![u.name, u.handle, u.city, u.state, u.neighborhood, u.occupation].filter(Boolean).join(' ').toLowerCase().includes(q)) return false;
    return true;
  });
  const by = { near:(x,y)=>(distOf(x)??1e9)-(distOf(y)??1e9), newest:(x,y)=>tms(y)-tms(x), active:(x,y)=>(y.lastSeen?.toMillis?.()||0)-(x.lastSeen?.toMillis?.()||0) }[nbf.sort];
  return a.sort(by);
}
const CTRY_ISO={'nigeria':'NG','ghana':'GH','cameroon':'CM','kenya':'KE','south africa':'ZA','uganda':'UG','tanzania':'TZ','rwanda':'RW','senegal':'SN',"cote d'ivoire":'CI',"côte d'ivoire":'CI','ivory coast':'CI','benin':'BJ','togo':'TG','niger':'NE','chad':'TD','sierra leone':'SL','liberia':'LR','gambia':'GM','the gambia':'GM','ethiopia':'ET','egypt':'EG','morocco':'MA','algeria':'DZ','tunisia':'TN','zambia':'ZM','zimbabwe':'ZW','namibia':'NA','botswana':'BW','angola':'AO','democratic republic of the congo':'CD','dr congo':'CD','congo':'CG','republic of the congo':'CG','gabon':'GA','mali':'ML','burkina faso':'BF','guinea':'GN','sudan':'SD','somalia':'SO','mozambique':'MZ','malawi':'MW','equatorial guinea':'GQ','united kingdom':'GB','uk':'GB','england':'GB','united states':'US','united states of america':'US','usa':'US','canada':'CA','ireland':'IE','germany':'DE','france':'FR','italy':'IT','spain':'ES','portugal':'PT','netherlands':'NL','belgium':'BE','switzerland':'CH','sweden':'SE','norway':'NO','denmark':'DK','poland':'PL','united arab emirates':'AE','uae':'AE','saudi arabia':'SA','qatar':'QA','india':'IN','china':'CN','japan':'JP','brazil':'BR','australia':'AU','new zealand':'NZ','turkey':'TR','jamaica':'JM','trinidad and tobago':'TT'};
function ctryFlag(name){
  const n=String(name||'').trim().toLowerCase(); if(!n) return '';
  const c=/^[a-z]{2}$/.test(n)?n.toUpperCase():CTRY_ISO[n]; if(!c) return '';
  return String.fromCodePoint(...[...c].map(ch=>127397+ch.charCodeAt(0)));
}
window.nbVideo=async function(oid){
  if(!CALLS_ENABLED) return void window.fcAlert('Voice and video calls are coming soon.');
  if(oid===me) return;
  if(blocked.has(oid)||blockedBy.has(oid)) return toast("You can't call this person.");
  const u=userMap[oid]||allUsers.find(x=>x.id===oid); if(!u) return;
  const mid=[me,oid].sort().join('_');
  try{
    if(!(await pvCanMessage(oid))) return;
    const ref=doc(db,'matches',mid);
    if(!(await getDoc(ref)).exists()) await setDoc(ref,{members:[me,oid],names:{[me]:meData.name,[oid]:u.name},dm:true,createdAt:serverTimestamp()});
  }catch(e){ console.error('nbVideo',e); return toast('Could not start the call.'); }
  window.startCall('video',{type:'chat',matchId:mid,oid,title:u.name});     // rings straight away; the chat screen is never opened
};
let nbPop=[], nbPopG=null, nbPopBusy=false;
async function nbPopLoad(){
  if(nbPopBusy) return; nbPopBusy=true; const g=nbf.gender;
  try{ const r=await api('/social/popular',{gender:g==='all'?'':g}); nbPop=(r.users||[]).map(wrapUser); }
  catch(e){ console.warn('popular: server route missing, reading Firestore directly',e);
    try{ const sn=await getDocs(query(collection(db,'users'),orderBy('followers','desc'),limit(40)));
      nbPop=sn.docs.map(d=>({id:d.id,...d.data()})).filter(u=>u.id!==me&&(u.media||[]).length&&u.age>=18&&(u.followers||0)>0&&(g==='all'||!g||u.gender===g)).slice(0,12); }
    catch(e2){ console.warn('popular unavailable',e2); nbPop=[]; } }
  nbPop.forEach(u=>{ userMap[u.id]=u; });
  nbPopG=g; nbPopBusy=false; nbPopRow();
}
function nbPopRow(){
  const el=$('nbPop'); if(!el) return;
  if(nbPopG!==nbf.gender){ if(!nbPopBusy) nbPopLoad(); }
  const a=nbf.q.trim()?[]:nbPop.filter(u=>!blocked.has(u.id)&&!blockedBy.has(u.id)&&u.id!==me).slice(0,10);
  el.classList.toggle('hidden',!a.length);
  el.innerHTML=a.length?`<div class="nbn-h"><b>Most popular</b><small class="nbp-sub">Top members by followers</small></div><div class="nbp-r">${a.map((u,i)=>`<div class="nbp-c"><span class="nbp-chip">#${i+1} <i class="fa-solid fa-heart"></i> ${compact(u.followers||0)}</span>${nbCard(u,i)}</div>`).join('')}</div>`:'';
}
function nbNewRow(){
  const el=$('nbNew'); if(!el) return;
  const a=(nbf.q.trim()?[]:nbList().filter(isNew)).slice(0,12);
  el.classList.toggle('hidden',!a.length);
  el.innerHTML=a.length?`<div class="nbn-h"><b>New here</b></div><div class="nbn-r">${a.map(u=>{ const c=pvHid(u,'loc')?'':(u.country||''), f=ctryFlag(c); return `<button type="button" class="nbn" onclick="openProfile('${esc(u.id)}')" aria-label="Open ${esc(u.name)}'s profile"><span class="nbn-av"><img loading="lazy" src="${esc(firstPhoto(u))}" alt="" data-f="${esc(fbPhoto(u.name))}" onerror="this.onerror=null;this.src=this.dataset.f">${f?`<i class="nbn-f">${f}</i>`:''}</span><b>${esc(String(u.name||'').split(' ')[0])}</b>${c?`<small>${esc(c)}</small>`:''}</button>`; }).join('')}</div>`:'';
}
function nbCard(u, i){
  const d = distOf(u), n = (u.media||[]).length, loc = pvHid(u,'loc') ? '' : (u.neighborhood || u.city || ''), ct = pvHid(u,'loc') ? '' : (u.country || ''), vc = u.id !== me && !(pvOf(u).video);
  return `<div class="nb-card" style="--i:${i%NB_PAGE}" onclick="openProfile('${esc(u.id)}')" role="button" aria-label="Open ${esc(u.name)}'s profile">
    <img loading="lazy" src="${esc(firstPhoto(u))}" alt="" data-f="${esc(fbPhoto(u.name))}" onload="this.parentNode.style.animation='none';this.parentNode.style.background='#e5e7eb'" onerror="this.onerror=null;this.src=this.dataset.f">
    ${isNew(u) ? '<span class="nb-pill nb-new"><i class="fa-solid fa-hand-sparkles"></i> New</span>' : ''}
    ${n ? `<span class="nb-pill nb-cam"><i class="fa-solid fa-camera"></i>${n}</span>` : ''}
    <div class="nb-shade"></div>
    <div class="nb-info">
      <div class="nb-name">${online(u) ? '<i class="nb-on"></i>' : ''}<span>${esc(u.name)}<small>, ${esc(u.age)}</small></span></div>
      <div class="nb-meta"><i class="fa-solid fa-location-dot"></i><span>${esc(loc)}${d != null ? ` · ${d} km` : ''}</span></div>
      ${ct ? `<div class="nb-ct"><span class="nb-fl">${ctryFlag(ct)}</span><span>${esc(ct)}</span></div>` : ''}
    </div>
    ${vc ? `<button type="button" class="nb-vc" aria-label="Start a video call with ${esc(u.name)}" onclick="event.stopPropagation();nbVideo('${esc(u.id)}')"><i class="fa-solid fa-video"></i></button>` : ''}</div>`;
}
function nbChips(){
  const c = [];
  if (nbf.min !== nbDefault.min || nbf.max !== nbDefault.max) c.push(['age', `Age ${nbf.min}–${nbf.max}`]);
  if (nbf.radius) c.push(['radius', `Within ${nbf.radius} km`]);
  if (nbf.online) c.push(['online', 'Online now']);
  if (nbf.fresh) c.push(['fresh', 'New members']);
  if (nbf.sort !== 'near') c.push(['sort', nbf.sort === 'newest' ? 'Newest first' : 'Recently active']);
  $('nbChips').innerHTML = c.map(([k, t]) => `<button class="nb-chip" onclick="nbDrop('${k}')">${t} <i class="fa-solid fa-xmark"></i></button>`).join('');
  const b = $('nbFBadge'); b.textContent = c.length; b.classList.toggle('hidden', !c.length);
}
/* Nearby asks the server for pages (everyone, not just the swipe deck) and keeps adding as you scroll. */
async function nbLoad(reset){
  if (!(meData && meData.gender) && !myG) await myGenderNow();
  nbAutoGender();
  if (nbLoading && !reset) return;
  const seq = ++nbSeq;
  if (reset) { nbUsers = []; nbCursor = 0; nbDone = false; nbShown = NB_PAGE; nbEmpty = 0; }
  nbErr = false;
  nbLoading = true; renderNearby();
  let added = 0;
  try {
    const r = await api('/social/discover', { includeSwiped: true, q: nbf.q.trim(), minAge: nbf.min, maxAge: nbf.max, maxKm: nbf.radius, gender: nbf.gender === 'all' ? '' : nbf.gender, cursor: nbCursor });
    if (seq !== nbSeq) return;
    nbCursor = r.cursor; nbDone = r.done; nbAt = Date.now();
    const have = new Set(nbUsers.map(u => u.id));
    r.users.map(wrapUser).filter(u => !have.has(u.id)).forEach(u => { userMap[u.id] = u; nbUsers.push(u); added++; });
  } catch (e) { if (seq === nbSeq) { console.warn('nearby', e); toast(e.message || 'Could not load people'); nbDone = true; nbErr = true; } }
  if (seq === nbSeq) { nbLoading = false; if (!reset) nbShown += NB_PAGE; renderNearby(); if ((!added || !nbList().length) && !nbDone && nbEmpty++ < 8) nbLoad(false); }       // an empty page (everyone filtered out) keeps looking
}
function nbEnter(){ if (!nbUsers.length || Date.now() - nbAt > 120000) nbLoad(true); else renderNearby(); }
let nbSug = [], nbSugAt = 0, nbSugBusy = false;
async function nbSuggest(){            // closest people + newest members (men and women), ignoring the filters, so Nearby is never a blank page
  if (nbSugBusy || (nbSug.length && Date.now() - nbSugAt < 120000)) return;
  nbSugBusy = true;
  let us = [];
  try {
    const r = await api('/social/discover', { includeSwiped: true, minAge: 18, maxAge: 80, maxKm: 0, gender: nbf.gender === 'all' ? '' : nbf.gender, cursor: 0 });
    us = r.users.map(wrapUser);
  } catch (e) { console.warn('suggested', e); }
  if (!us.length) us = [...nbUsers, ...allUsers, ...Object.values(userMap)];      // fall back to anyone already loaded
  const seenAll = new Set();
  us = us.filter(u => u && u.id && u.id !== me && (nbf.gender === 'all' || u.gender === nbf.gender) && !seenAll.has(u.id) && seenAll.add(u.id) && !blocked.has(u.id) && !blockedBy.has(u.id));
  us.forEach(u => { userMap[u.id] = u; });
  const byDist = (x, y) => (distOf(x) ?? 1e9) - (distOf(y) ?? 1e9);
  const near = [...us].sort(byDist).slice(0, 6), seen = new Set(near.map(u => u.id));
  const fresh = us.filter(u => !seen.has(u.id) && isNew(u)).sort((x, y) => tms(y) - tms(x)).slice(0, 6);
  nbSug = [...near, ...fresh];
  if (nbSug.length) nbSugAt = Date.now();
  nbSugBusy = false;
  if (!nbList().length && !nbLoading) renderNearby();
}
function renderNearby(){
  const list = nbList(), slice = list.slice(0, nbShown), first = nbLoading && !nbUsers.length;
  const sug = !list.length && !first && !nbErr ? nbSug.filter(u => !blocked.has(u.id) && !blockedBy.has(u.id)) : [];
  if (!list.length && !first && !nbErr) nbSuggest();
  const filtered = !!nbf.q.trim() || nbf.gender !== 'all' || nbf.min !== nbDefault.min || nbf.max !== nbDefault.max || !!nbf.radius || nbf.online || nbf.fresh;
  $('nbCount').textContent = first ? 'Finding people around you…' : nbErr ? 'Could not load people' : (!list.length && sug.length) ? 'Showing people you might like' : `${list.length}${nbDone ? '' : '+'} ${list.length === 1 && nbDone ? 'person' : 'people'} ${nbf.radius ? `within ${nbf.radius} km` : 'near you'}`;
  let html = adMix(slice, 0, 'nearby');
  if (!html && !first) {
    if (nbErr) html = `<div class="nb-empty"><i class="fa-regular fa-face-frown"></i><b>Couldn't load people</b>Check your connection and try again.<br><button onclick="nbRefresh()">Retry</button></div>`;
    else if (sug.length) html = `<div class="nb-empty has-sug"><b>${filtered ? 'No exact matches' : 'No one nearby yet'}</b>${filtered ? 'Try widening the age range or distance. Meanwhile, here are some people you might like.' : 'Here are some people you might like.'}</div><h3 class="nb-sug-t">Suggested for you</h3>${sug.map((u, i) => nbCard(u, i)).join('')}`;
    else if (!nbLoading && !nbSugBusy) html = `<div class="nb-empty"><i class="fa-regular fa-face-smile-beam"></i><b>${filtered ? 'No one matches yet' : 'No one nearby yet'}</b>${filtered ? 'Try widening the age range or distance.' : 'New singles join every day. Check back soon.'}</div>`;
  }
  $('nearbyGrid').innerHTML = html; adWatch($('nearbyGrid'));
  $('nbMore').classList.toggle('hidden', slice.length >= list.length && nbDone);
  nbChips(); nbNewRow(); nbPopRow();
  if (!nbObs) { nbObs = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) nbMore(); }, { root: document.querySelector('main'), rootMargin: '400px' }); nbObs.observe($('nbMore')); }
}
function nbMore(){
  const list = nbList();
  if (nbShown >= list.length) { if (!nbDone) nbLoad(false); return; }
  const from = nbShown; nbShown += NB_PAGE;
  $('nearbyGrid').insertAdjacentHTML('beforeend', adMix(list.slice(from, nbShown), from, 'nearby')); adWatch($('nearbyGrid'));
  $('nbMore').classList.toggle('hidden', nbShown >= list.length && nbDone);
}
const nbRefresh = () => { nbLoad(true); }; window.nbRefresh = nbRefresh;
expose({
  nbSearch(v){ try{ window.nbHandleHint&&window.nbHandleHint(v); }catch{} clearTimeout(nbT); nbT = setTimeout(() => { nbf.q = v; nbRefresh(); }, 180); },
  nbGender(g){ nbGAuto = true; nbSug = []; setMeet(g); nbf.gender = g; document.querySelectorAll('#nbSeg button').forEach(b => b.classList.toggle('on', b.dataset.g === g)); nbRefresh(); },
  nbOpenFilters(){ $('nbMin').value = nbf.min; $('nbMax').value = nbf.max; $('nbRad').value = nbf.radius; $('nbSort').value = nbf.sort; $('nbOnline').checked = nbf.online; $('nbFresh').checked = nbf.fresh; $('nbAgeLbl').textContent = `${nbf.min} – ${nbf.max}`; show('filterModal'); },
  nbApply(){
    let mn = Math.max(18, parseInt($('nbMin').value, 10) || 18), mx = Math.min(99, parseInt($('nbMax').value, 10) || 80); if (mn > mx) [mn, mx] = [mx, mn];
    Object.assign(nbf, { min: mn, max: mx, radius: +$('nbRad').value, sort: $('nbSort').value, online: $('nbOnline').checked, fresh: $('nbFresh').checked });
    closeModal('filterModal'); nbRefresh();
  },
  nbReset(){ const keep = { q: nbf.q, gender: nbf.gender }; nbf = { ...nbDefault, ...keep }; closeModal('filterModal'); nbRefresh(); },
  nbDrop(k){ if (k === 'age') { nbf.min = nbDefault.min; nbf.max = nbDefault.max; } else if (k === 'radius') nbf.radius = 0; else if (k === 'online') nbf.online = false; else if (k === 'fresh') nbf.fresh = false; else if (k === 'sort') nbf.sort = 'near'; nbRefresh(); }
});

async function openProfile(id){
  adsFor('lightbox');     // warm the adverts for this person's gallery
  if (id === me) { switchTab('profile'); return; }
  if (blocked.has(id) || blockedBy.has(id)) return toast('This profile isn’t available.');
  let p = userMap[id] || allUsers.find(u => u.id === id);
  if (!p) { try{ const sn = await getDoc(doc(db,'users',id)); if (sn.exists()) p = userMap[id] = { id, ...sn.data() }; }catch(e){ console.warn('profile load',e); } }
  if (!p) return toast('This profile is no longer available.');
  if (id !== me && Date.now() - (viewedAt[id] || 0) > 3600e3) { viewedAt[id] = Date.now(); api('/social/view', { targetId:id }).catch(()=>{}); }
  try{
    pvUser = p.id; pvFilter = 'all';
    $('profileBody').innerHTML = profileHTML(p);
    $('profileModal').scrollTop = 0;
    show('profileModal'); mfWatchCounts(p.id); loadFollowInfo(p.id);
  }catch(e){ console.error('profile render', e); toast('Could not open this profile. Please try again.'); }
}

/* ---------- Auto-scrolling, swipeable media strip (profile sheet + full profile). Tap a thumbnail to open the full viewer. ---------- */
function mediaStripHTML(p, size){
  const all = pvMedia(p); if (!all.length) return '';
  const big = size === 'lg', w = big ? 128 : 88, h = big ? 164 : 112;
  const items = all.map((m, j) => {
    const vid = m.kind === 'video';
    return `<button type="button" class="mxs-t" style="width:${w}px;height:${h}px" aria-label="Open ${vid ? 'video' : 'photo'} ${j + 1} of ${all.length}" onclick="openUserLightbox('${esc(p.id)}',${j},'all')">`
      + (vid ? `<video src="${esc(m.url)}#t=0.6" preload="metadata" muted playsinline></video><span class="mxs-play"><i class="fa-solid fa-play"></i></span>`
             : `<img src="${esc(m.url)}" alt="" loading="lazy" draggable="false" onerror="this.style.opacity=0">`) + `</button>`;
  }).join('');
  const nPh = all.filter(m => m.kind !== 'video').length, nVd = all.length - nPh;
  const sub = [nPh ? nPh + (nPh === 1 ? ' photo' : ' photos') : '', nVd ? nVd + (nVd === 1 ? ' video' : ' videos') : ''].filter(Boolean).join(' · ');
  return `<div class="mxs-wrap"><div class="mxs-lbl"><b>${big ? 'Gallery' : 'Photos &amp; videos'}</b><span>${sub}</span></div><div class="mxs" data-auto="1">${items}</div></div>`;
}
(function(){
  if (window.__mxsLoop) return; window.__mxsLoop = true;
  const st = document.createElement('style');
  st.textContent = `
  .mxs-wrap{margin:12px 0 2px;text-align:left}
  .mxs-lbl{display:flex;justify-content:space-between;align-items:baseline;margin:0 2px 8px}
  .mxs-lbl b{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#7a1744;font-weight:800}
  .mxs-lbl span{font-size:12px;color:#8a7a84}
  .mxs{display:flex;gap:10px;overflow-x:auto;overflow-y:hidden;padding:2px 4px 6px;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;touch-action:pan-x pan-y;-webkit-mask-image:linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent);mask-image:linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent)}
  .mxs::-webkit-scrollbar{display:none}
  .mxs-t{flex:none;position:relative;border-radius:16px;overflow:hidden;padding:0;border:1.5px solid #fff;outline:.5px solid #f0cfe0;background:#f1e4e8;cursor:pointer;box-shadow:0 8px 18px -12px rgba(122,23,68,.5)}
  .mxs-t img,.mxs-t video{width:100%;height:100%;object-fit:cover;display:block;pointer-events:none}
  .mxs-play{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;font-size:18px;background:rgba(20,10,16,.22);pointer-events:none}
  .mxs-t:active{transform:scale(.97)}
  html[data-theme="dark"] .mxs-lbl b{color:#f9a8d4}html[data-theme="dark"] .mxs-t{border-color:#241830;outline-color:#3a2a46;background:#241830}`;
  document.head.appendChild(st);
  const state = new WeakMap(), reduce = matchMedia('(prefers-reduced-motion:reduce)');
  const hold = (el, ms) => { const s = state.get(el) || {}; s.until = Date.now() + ms; s.x = null; state.set(el, s); };
  ['pointerdown','touchstart','wheel','mousedown'].forEach(ev => document.addEventListener(ev, e => { const el = e.target.closest && e.target.closest('.mxs'); if (el) hold(el, 4000); }, { passive: true, capture: true }));
  document.addEventListener('scroll', e => { const el = e.target; if (el && el.classList && el.classList.contains('mxs')) { const s = state.get(el); if (s && s.x != null && Math.abs(el.scrollLeft - s.x) > 1.5) hold(el, 4000); } }, { passive: true, capture: true });
  let last = 0;
  const tick = t => {
    const dt = Math.min(48, t - last || 16); last = t;
    if (!reduce.matches && !document.hidden) document.querySelectorAll('.mxs[data-auto]').forEach(el => {
      const max = el.scrollWidth - el.clientWidth; if (max < 8 || !el.offsetParent) return;
      const s = state.get(el) || {}; state.set(el, s);
      if (s.until && Date.now() < s.until) return;
      if (s.x == null || Math.abs(el.scrollLeft - s.x) > 1.5) s.x = el.scrollLeft;
      if (s.dir == null) s.dir = 1;
      if (s.pauseEnd && Date.now() < s.pauseEnd) return;
      s.x += s.dir * 0.028 * dt;
      if (s.x >= max) { s.x = max; s.dir = -1; s.pauseEnd = Date.now() + 900; }
      else if (s.x <= 0) { s.x = 0; s.dir = 1; s.pauseEnd = Date.now() + 900; }
      el.scrollLeft = s.x;
    });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();
/* ----- another person's full profile dashboard: photo, name, bio data, stats, photos + videos ----- */
let pvUser = null, pvFilter = 'all';
const pvMedia = p => (p.media || []).filter(m => m && m.url).map((m, i) => ({ ...m, i }));
function pvGalleryHTML(p){
  const all = pvMedia(p), ph = all.filter(m => m.kind !== 'video'), vd = all.filter(m => m.kind === 'video');
  const list = pvFilter === 'photo' ? ph : pvFilter === 'video' ? vd : all;
  const tab = (k, label, n, icon) => `<button type="button" class="${pvFilter === k ? 'on' : ''}" onclick="pvTab('${k}')">${icon}${label} <em class="fl-cnt">${n}</em></button>`;
  return `<div class="pf-tabs">${tab('all','All',all.length,'')}${tab('photo','Photos',ph.length,'<i class="fa-regular fa-image"></i> ')}${tab('video','Videos',vd.length,'<i class="fa-solid fa-video"></i> ')}</div>`
    + (list.length ? `<div class="fl-gal">${list.map((m, j) => tile(m, { click: `openUserLightbox('${esc(p.id)}',${j},'${pvFilter}')`, big: list.length >= 3 && j === 0, owner: p.id })).join('')}</div>`
      : `<p class="text-xs text-gray-400 text-center py-6">${all.length ? 'Nothing in this tab yet.' : 'No photos or videos uploaded yet.'}</p>`);
}
function profileHTML(p){
  const all = pvMedia(p), nPh = all.filter(m => m.kind !== 'video').length, nVd = all.length - nPh;
  const joined = p.createdAt?.toMillis?.(), seen = p.lastSeen?.toMillis?.();
  const rows = [['Age', p.age], ['Gender', p.gender], ['Location', pvHid(p,'loc') ? '' : [p.neighborhood, p.city, p.state, p.country].filter(Boolean).join(', ')], ['Work', p.occupation], ['Looking for', p.mode==='social'?'':p.goal],
    ['Member since', joined ? new Date(joined).toLocaleDateString(undefined, { month:'long', year:'numeric' }) : ''], ['Last active', (pvHid(p,'seen')||pvHid(p,'online')) ? '' : (online(p) ? 'Online now' : (seen ? ago(seen) : ''))]].filter(r => r[1]);
  const hero = `<div class="pf-hero" ${all.length ? `onclick="openUserLightbox('${esc(p.id)}',0,'all')"` : ''}><img src="${esc(firstPhoto(p))}" alt="" data-f="${esc(fbPhoto(p.name))}" onerror="this.onerror=null;this.src=this.dataset.f">
    ${all.length ? `<span class="nb-pill nb-cam" style="top:auto;bottom:14px"><i class="fa-solid fa-camera"></i> ${all.length}</span>` : ''}<div class="pf-shade"></div></div>`;
  return `${hero}
    <div class="pf-id space-y-1.5">
      <h2>${online(p) ? '<i class="nb-on"></i>' : ''}${esc(p.name)}${p.age ? ', ' + esc(p.age) : ''} ${vbadge(p,20)}${vbTag(p)}</h2>
      ${p.handle?`<p class="pf-sub" style="font-weight:800;color:#be185d">@${esc(p.handle)}</p>`:''}
      <p class="pf-sub"><i class="fa-solid fa-location-dot" style="color:#db2777"></i> ${esc((pvHid(p,'loc') ? '' : [p.neighborhood, p.city, p.state, p.country].filter(Boolean).join(', ')) || 'Location not shared')}</p>
      ${mediaStripHTML(p,'lg')}
      <div class="sx-strip"><button type="button" onclick="openFollowList('${esc(p.id)}','followers')"><b id="pfFol">${compact(p.followers)}</b><span>Followers</span></button><button type="button" onclick="openFollowList('${esc(p.id)}','following')"><b id="pfFing">${compact(p.following)}</b><span>Following</span></button><div><b>${all.length}</b><span>Media</span></div></div>
      <div class="sx-actions"><button type="button" id="pfFollowBtn" onclick="toggleFollow('${esc(p.id)}')" class="sx-btn pri"><i class="fa-solid fa-plus"></i> Follow</button><button type="button" class="sx-btn sec" onclick="startDM('${esc(p.id)}')"><i class="fa-regular fa-message"></i> Message</button></div>
      <div id="pfRel" class="sx-rel"></div>
      <div><button onclick="reportUser('${esc(p.id)}')" class="fl-report-btn"><i class="fa-regular fa-flag"></i> Report</button> <button onclick="blockUser('${esc(p.id)}')" class="fl-report-btn"><i class="fa-solid fa-ban"></i> Block</button></div>
    </div>
    <div class="fl-stats"><div><b>${nPh}</b><span>Photos</span></div><div><b>${nVd}</b><span>Videos</span></div></div>
    ${p.bio ? `<div class="space-y-2"><h3 class="text-sm font-bold">About</h3><p class="pf-about">${esc(p.bio)}</p></div>` : ''}
    ${rows.length ? `<div class="space-y-2"><h3 class="text-sm font-bold">Bio data</h3><div class="pf-info">${rows.map(r => `<div><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}</div></div>` : ''}
    ${(p.interests || []).length ? `<div class="space-y-2"><h3 class="text-sm font-bold">Interests</h3><div class="pf-chips">${p.interests.map(i => `<span class="fl-chip fl-chip-rose">${esc(i)}</span>`).join('')}</div></div>` : ''}
    ${(p.prompts || []).map(x => `<div class="pf-prompt"><b>${esc(x.q)}</b><p>${esc(x.a)}</p></div>`).join('')}
    <div class="space-y-2"><h3 class="text-sm font-bold">Photos &amp; videos</h3><div id="pvGal">${pvGalleryHTML(p)}</div></div>
    <div class="pf-bar">
      <button class="pf-round" style="color:#94a3b8" onclick="passProfile('${esc(p.id)}')" aria-label="Pass"><i class="fa-solid fa-xmark"></i></button>
      <button class="pf-write" onclick="startDM('${esc(p.id)}')">Write</button>
      <button class="pf-round" style="color:#db2777" onclick="likeProfile('${esc(p.id)}')" aria-label="Like"><i class="fa-solid fa-heart"></i></button>
    </div>`;
}
expose({ pvTab(k){ pvFilter = k; const p = userMap[pvUser] || allUsers.find(x => x.id === pvUser); if (p && $('pvGal')) $('pvGal').innerHTML = pvGalleryHTML(p); } });
const viewedAt = {};
const dropFromDeck = id => { const i = deck.findIndex(x => x.id === id); if (i >= 0) { deck.splice(i, 1); if (i < deckIdx) deckIdx--; renderCard(); } };
expose({
  async likeProfile(id){
    const p = userMap[id] || allUsers.find(u => u.id === id); if (!p || id === me) return;
    try{
      const r = await api('/social/swipe', { targetId:id, action:'like' });   // the server saves it and alerts them
      toast(r.matched ? `It’s a match with ${p.name}!` : `Interest sent to ${p.name}. They’ll be notified.`);
      dropFromDeck(id); closeModal('profileModal');
    }catch(e){ console.error('like',e); toast(e.status===429||e.status===403?e.message:'Could not send your like. Try again.'); }
  },
  async passProfile(id){
    const p = userMap[id] || allUsers.find(u => u.id === id);
    try{ await api('/social/swipe', { targetId:id, action:'pass' }); }catch(e){ console.warn('pass',e); }
    dropFromDeck(id); closeModal('profileModal');
    toast(p ? `Not interested in ${p.name}. They won’t be shown again.` : 'Marked as not interested.');
  }
});
expose({ openProfile });

/* ---------- PROFILE MEDIA (Cloudinary) ---------- */
let galFilter='all', galList=[], lbList=[], lbIdx=0, lbMine=false, reportTarget=null;
function toast(msg){
  msg=String(msg==null?'':msg).trim(); if(!msg) return;
  document.querySelectorAll('.fl-toast').forEach(x=>x.remove());                       // one card at a time
  const bad=/could not|couldn'?t|can'?t|cannot|failed|error|not allowed|try again|invalid|blocked|too many|unable|denied|expired|no connection/i.test(msg);
  const good=!bad&&/\b(on|off|sent|saved|copied|added|updated|confirmed|done|success|thanks|welcome|approved|joined|unlocked)\b\.?/i.test(msg);
  const kind=bad?'err':good?'ok':'info';
  const m=msg.match(/^(.{3,42}?[.!?])\s+(.+)$/);                                    // first sentence = title, rest = detail
  const title=m?m[1].replace(/[.]$/,''):(bad?'Something went wrong':good?'Done':'Heads up'), body=m?m[2]:msg;
  const t=document.createElement('div'); t.className='fl-toast '+kind; t.setAttribute('role',bad?'alert':'status');
  const ic=document.createElement('div'); ic.className='tt-ic'; ic.innerHTML='<i class="fa-solid '+(bad?'fa-wifi':good?'fa-check':'fa-heart')+'"></i>';
  if(bad&&!/connection|network|offline/i.test(msg)) ic.innerHTML='<i class="fa-solid fa-triangle-exclamation"></i>';
  const tx=document.createElement('div'); tx.className='tt-tx';
  const a=document.createElement('div'); a.className='tt-t'; a.textContent=title; tx.appendChild(a);
  if(m||bad||good){ const b=document.createElement('div'); b.className='tt-m'; b.textContent=body; tx.appendChild(b); }
  const bar=document.createElement('div'); bar.className='tt-bar';
  t.append(ic,tx,bar); (document.querySelector('.hp')||$('app')).appendChild(t);   // show above an open panel (Groups etc.)
  setTimeout(()=>t.classList.add('out'),2800); setTimeout(()=>t.remove(),3200);
}
/* ---------- MEDIA LIKES + COMMENTS (photos & videos) ---------- */
const mfKey=(uid,mid)=>uid+'_'+String(mid||'').replace(/[^A-Za-z0-9_-]/g,'_');
const hasMyPhoto=()=>(meData?.media||[]).some(m=>m&&m.kind==='photo'&&m.url);
let lbOwner=null, mfUnsubs=[], mfCounts={}, mfCountUnsubs={};
function mfBadge(o,m){
  const c=mfCounts[mfKey(o,m.id)]; if(!c||(!c.likeCount&&!c.commentCount)) return '';
  return `<span class="fl-eng">${c.likeCount?`<span><i class="fa-solid fa-heart"></i> ${c.likeCount}</span>`:''}${c.commentCount?`<span><i class="fa-solid fa-comment"></i> ${c.commentCount}</span>`:''}</span>`;
}
function mfWatchCounts(uid){   // live like/comment counts for the tiles of one person's gallery
  if(!uid||mfCountUnsubs[uid]) return;
  if(uid!==me) Object.keys(mfCountUnsubs).forEach(k=>{ if(k!==me){ mfCountUnsubs[k](); delete mfCountUnsubs[k]; } });
  mfCountUnsubs[uid]=onSnapshot(query(collection(db,'mediaFeed'),where('ownerId','==',uid)),sn=>{
    sn.forEach(d=>{ mfCounts[d.id]=d.data(); });
    if(uid===me) renderMyMedia();
    else if(pvUser===uid&&$('pvGal')){ const p=userMap[uid]||allUsers.find(x=>x.id===uid); if(p) $('pvGal').innerHTML=pvGalleryHTML(p); }
  },e=>{ console.warn('media counts',e); delete mfCountUnsubs[uid]; });
}
let mfGiftPick=null;
function mfGiftPaint(){
  $('lbBal').textContent=`Your balance: ${meData?.tokens??0} tokens`;
  $('lbGiftGrid').innerHTML=GIFTS.map(g=>`<button type="button" class="fl-gs-it${mfGiftPick===g.name?' on':''}" onclick="mfGiftSel('${g.name}')"><span>${gIcon(g)}</span><b>${g.name}</b><small>${g.cost} tokens</small></button>`).join('');
  const g=GIFTS.find(x=>x.name===mfGiftPick), go=$('lbGiftGo'); go.disabled=!g; go.textContent=g?`Send ${g.name} · ${g.cost} tokens`:'Choose a gift';
}
function mfStop(){ mfUnsubs.forEach(u=>u()); mfUnsubs=[]; }
function mfPaintLike(on){ $('lbLike').classList.toggle('on',on); $('lbLike').firstElementChild.className=on?'fa-solid fa-heart':'fa-regular fa-heart'; }
function mfPaintComments(list){
  list=list.filter(c=>!blocked.has(c.from)&&!blockedBy.has(c.from)).reverse();
  const box=$('lbCmList');
  box.innerHTML=list.length?list.map(c=>{
    const gift=c.type==='gift', canDel=!gift&&(c.from===me||lbOwner===me), t=c.createdAt?.toMillis?.();
    return `<div class="fl-cm${gift?' fl-cm-gift':''}"><img src="${esc(c.fromPhoto||'')}" alt="" onerror="this.style.visibility='hidden'"><div><b>${esc(c.fromName||'User')}</b><small>${t?ago(t):''}</small><p>${cmText(c.text)}</p></div>${canDel?`<button onclick="mfDelete('${esc(c.id)}')" aria-label="Delete comment"><i class="fa-solid fa-trash"></i></button>`:''}</div>`;
  }).join(''):'<p class="fl-cm-empty">No comments yet. Say something nice.</p>';
  box.scrollTop=box.scrollHeight;
}
function mfBox(){   // people without a photo see a button instead of the comment box
  $('lbCmBox').innerHTML=hasMyPhoto()
    ? `<input id="lbCmIn" maxlength="500" placeholder="Add a comment…" autocomplete="off" onkeydown="if(event.key==='Enter')mfSend()"><button onclick="mfSend()" aria-label="Send"><i class="fa-solid fa-paper-plane"></i></button>`
    : `<button class="fl-cm-need" onclick="mfNeedPhoto()"><i class="fa-solid fa-camera"></i> Add a photo to like or comment</button>`;
}
/* ---------- @MENTIONS: @handle tags a person, @all (owner only) tags everyone who follows the owner ---------- */
const MN_RE=/(^|[^A-Za-z0-9_.@])@([A-Za-z0-9][A-Za-z0-9_.]{1,18}[A-Za-z0-9])(?![A-Za-z0-9_@])/g;
const cmText=t=>esc(t).replace(MN_RE,(m,pre,h)=>h.toLowerCase()==='all'?`${pre}<span class="mn-all">@${h}</span>`:`${pre}<a class="mn" role="button" data-mn="${h.toLowerCase()}">@${h}</a>`);
let mnBox=null, mnInp=null, mnT=null, mnSeq=0;
function mnClose(){ if(mnBox){ mnBox.remove(); mnBox=null; } mnInp=null; }
function mnHide(){ clearTimeout(mnT); mnSeq++; mnClose(); }
function mnIsOwner(inp){ if(inp.id==='pcmText'||(inp.dataset&&inp.dataset.mn)) return false; if(inp.id==='msgInput') return !!(conv&&conv.hostId===me); if(inp.id==='lbCmIn') return lbOwner===me; const c=stCur(); return !!(c&&c.g&&c.g.mine); }
function mnPaint(inp,items){
  if(!items.length) return mnClose();
  if(!mnBox){ mnBox=document.createElement('div'); mnBox.className='mn-box'; document.body.appendChild(mnBox);
    mnBox.addEventListener('mousedown',e=>e.preventDefault());            // keep the keyboard up while choosing
    mnBox.addEventListener('click',e=>{ const b=e.target.closest('[data-pick]'); if(!b||!mnInp) return; e.preventDefault(); e.stopPropagation(); mnPick(mnInp,b.dataset.pick); }); }
  mnInp=inp; const r=inp.getBoundingClientRect();
  mnBox.style.left=Math.max(8,r.left)+'px'; mnBox.style.width=Math.min(r.width,innerWidth-16)+'px'; mnBox.style.bottom=(innerHeight-r.top+6)+'px';
  mnBox.innerHTML=items.map(i=>i.all
    ? `<button type="button" class="mn-row" data-pick="all"><span class="mn-ic"><i class="fa-solid fa-users"></i></span><span><b>@all</b><small>Everyone who follows you</small></span></button>`
    : `<button type="button" class="mn-row" data-pick="${esc(i.handle)}"><img src="${esc(i.photo)}" alt="" onerror="this.style.visibility='hidden'"><span><b>${esc(i.name||'Someone')}</b><small>@${esc(i.handle)}</small></span></button>`).join('');
}
function mnPick(inp,h){
  const pos=inp.selectionStart??inp.value.length, before=inp.value.slice(0,pos), after=inp.value.slice(pos);
  const nb=before.replace(/@[A-Za-z0-9_.]{0,20}$/,'@'+h+' '); let v=nb+after; if(inp.maxLength>0) v=v.slice(0,inp.maxLength);
  inp.value=v; mnHide(); inp.focus(); try{ inp.setSelectionRange(nb.length,nb.length); }catch{}
  if(inp.id==='msgInput'){ try{ syncComposer(); }catch{} }
  if(inp.id==='pcmText'){ try{ pcmSync(); }catch{} }
}
function mnSuggest(inp){
  const pos=inp.selectionStart??inp.value.length, m=/(^|[^A-Za-z0-9_.@])@([A-Za-z0-9_.]{0,20})$/.exec(inp.value.slice(0,pos));
  if(!m) return mnHide(); const q=m[2].toLowerCase(), owner=mnIsOwner(inp), seq=++mnSeq;
  const mk=u=>({handle:String(u.handle).toLowerCase(),name:u.name,photo:firstPhoto(u),id:u.id}), seen=new Set();
  const ok=u=>u&&u.handle&&u.id!==me&&!blocked.has(u.id)&&!blockedBy.has(u.id)&&!seen.has(u.id)&&(!q||String(u.handle).toLowerCase().startsWith(q)||(q.length>=2&&String(u.name||'').toLowerCase().includes(q)));
  const out=[]; if(owner&&'all'.startsWith(q)) out.push({all:true});
  for(const u of allUsers){ if(out.length>=6) break; if(ok(u)){ seen.add(u.id); out.push(mk(u)); } }
  mnPaint(inp,out);
  clearTimeout(mnT); if(!q||out.filter(i=>!i.all).length>=5) return;          // not enough on the phone yet: ask the server for handles that start with this
  mnT=setTimeout(async()=>{ try{
    const r=await api('/social/mention-search',{q}); if(seq!==mnSeq) return;
    (r.items||[]).forEach(i=>{ if(out.length<8&&i.uid&&!seen.has(i.uid)&&i.uid!==me&&!blocked.has(i.uid)&&!blockedBy.has(i.uid)){ seen.add(i.uid); out.push({handle:i.handle,name:i.name,photo:i.photo||fbPhoto(i.name),id:i.uid}); } });
    mnPaint(inp,out); }catch(e){ console.warn('mention search',e); } },200);
}
const mnOn=t=>t&&(t.id==='pcmText'||(t.dataset&&t.dataset.mn==='1')||t.id==='lbCmIn'||t.id==='stCmIn'||(t.id==='msgInput'&&conv&&conv.type==='room'));      // private chats get no suggestions
document.addEventListener('input',e=>{ const t=e.target; if(mnOn(t)) mnSuggest(t); });
document.addEventListener('focusout',e=>{ const t=e.target; if(mnOn(t)) setTimeout(mnHide,450); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&mnBox) mnHide(); });
document.addEventListener('click',e=>{            // tap a highlighted @name: leave the viewer and open that profile
  const a=e.target.closest&&e.target.closest('[data-mn]'); if(!a) return; e.preventDefault(); e.stopPropagation();
  const h=a.dataset.mn; try{ if(!$('lightbox').classList.contains('hidden')) closeLightbox(); }catch{} try{ if(stv) stvClose(); }catch{}
  setTimeout(()=>window.flOpenHandle&&window.flOpenHandle(h),60);
},true);
function mfWatch(){
  mfStop(); const m=lbList[lbIdx], ok=!!(m&&m.id&&lbOwner);
  $('lbEng').style.display=ok?'':'none';
  if(!ok){ closeModal('lbCm'); closeModal('lbGiftSheet'); return; }
  $('lbGift').style.display=lbOwner===me?'none':'';   // you can't gift yourself
  const key=mfKey(lbOwner,m.id);
  $('lbLikeN').textContent='0'; $('lbCmN').textContent='0'; mfPaintLike(false); $('lbCmList').innerHTML='';
  mfUnsubs.push(onSnapshot(doc(db,'mediaFeed',key),s=>{ const d=s.data()||{}; $('lbLikeN').textContent=d.likeCount||0; $('lbCmN').textContent=d.commentCount||0; },()=>{}));
  mfUnsubs.push(onSnapshot(doc(db,'mediaFeed',key,'likes',me),s=>mfPaintLike(s.exists()),()=>{}));
  mfUnsubs.push(onSnapshot(query(collection(db,'mediaFeed',key,'comments'),orderBy('createdAt','desc'),limit(100)),sn=>mfPaintComments(sn.docs.map(d=>({id:d.id,...d.data()}))),()=>{}));
}
expose({
  mfGift(){ if(lbOwner===me) return; closeModal('lbCm'); mfGiftPick=null; mfGiftPaint(); show('lbGiftSheet'); },
  mfGiftClose(){ closeModal('lbGiftSheet'); },
  mfGiftSel(n){ mfGiftPick=n; try{ GiftFX.preload(n); }catch{} mfGiftPaint(); },
  async mfGiftSend(){
    const g=GIFTS.find(x=>x.name===mfGiftPick), m=lbList[lbIdx]; if(!g||!m||!m.id||lbOwner===me) return;
    $('lbGiftGo').disabled=true;
    try{
      await api('/media/gift',{ownerId:lbOwner,mediaId:m.id,giftName:g.name});
      closeModal('lbGiftSheet');
      giftAnim(g.emoji,{name:g.name,cost:g.cost,from:'You'});   // inside the viewer so it shows on top
      toast(`${g.name} sent`);
    }catch(e){ if(e.status===402){ closeLightbox(); show('checkoutModal'); } else toast(e.message); }
    mfGiftPaint();
  },
  mfNeedPhoto(){ closeLightbox(); gateSkippedFor=null; show('photoGate'); toast('Add a photo first to like or comment.'); },
  async mfLike(){
    const m=lbList[lbIdx]; if(!m||!m.id) return;
    if(!hasMyPhoto()) return window.mfNeedPhoto();
    try{ await api('/media/like',{ownerId:lbOwner,mediaId:m.id}); }
    catch(e){ if(e.status===403&&/photo/i.test(e.message)) window.mfNeedPhoto(); else toast(e.message); }
  },
  mfToggleCm(open){ $('lbCm').classList.remove('full'); const want=open===undefined?$('lbCm').classList.contains('hidden'):open; if(want){ closeModal('lbGiftSheet'); mfBox(); show('lbCm'); } else closeModal('lbCm'); },
  async mfSend(){
    const inp=$('lbCmIn'), m=lbList[lbIdx], text=(inp?.value||'').trim(); if(!text||!m||!m.id) return;
    if(!hasMyPhoto()) return window.mfNeedPhoto();
    inp.disabled=true;
    try{ await api('/media/comment',{ownerId:lbOwner,mediaId:m.id,text}); inp.value=''; mnHide(); }
    catch(e){ if(e.status===403&&/photo/i.test(e.message)) window.mfNeedPhoto(); else toast(e.message); }
    inp.disabled=false; inp.focus();
  },
  async mfDelete(cid){
    const m=lbList[lbIdx]; if(!m||!m.id||!(await window.fcConfirm({title:'Delete this comment?',msg:"You can't undo this."}))) return;
    try{ await api('/media/comment-delete',{ownerId:lbOwner,mediaId:m.id,commentId:cid}); }catch(e){ toast(e.message); }
  }
});
function tile(m,{click,big=false,main=false,del=null,owner=null}){
  const vid=m.kind==='video';
  return `<div class="fl-tile${big?' fl-tile-big':''}" onclick="${click}">
    ${vid?`<video src="${esc(m.url)}#t=0.6" preload="metadata" muted playsinline></video><span class="fl-play"><i class="fa-solid fa-play"></i></span><span class="fl-kind"><i class="fa-solid fa-video"></i></span>`:`<img src="${esc(m.url)}" alt="" loading="lazy" onerror="this.style.opacity=0">`}
    ${main?'<span class="fl-main">Main</span>':''}
    ${owner&&m.id?mfBadge(owner,m):''}
    ${m.caption?`<span class="fl-tcap">${esc(m.caption)}</span>`:''}
    ${del!=null?`<button class="fl-tile-del fl-tile-edit" aria-label="Edit" onclick="event.stopPropagation();mediaEdit(${del})"><i class="fa-solid fa-pen"></i></button><button class="fl-tile-del" aria-label="Delete" onclick="event.stopPropagation();delMedia(${del})"><i class="fa-solid fa-trash"></i></button>`:''}
  </div>`;
}
function renderMyMedia(){
  mfWatchCounts(me);
  const all=(meData.media||[]).map((m,i)=>({...m,i}));
  const ph=all.filter(m=>m.kind!=='video'), vd=all.filter(m=>m.kind==='video');
  const list=galFilter==='photo'?ph:galFilter==='video'?vd:all; galList=list;
  $('cntAll').textContent=all.length; $('cntPhoto').textContent=ph.length; $('cntVideo').textContent=vd.length;
  $('stPhotos').textContent=ph.length; $('stVideos').textContent=vd.length; $('stTokens').textContent=meData.tokens;
  { const gs=$('galTileSub'); if(gs) gs.textContent=`${ph.length} photo${ph.length===1?'':'s'} · ${vd.length} video${vd.length===1?'':'s'}`; }
  ['all','photo','video'].forEach(k=>$('gal-'+k).classList.toggle('on',k===galFilter));
  const mainIdx=all.find(m=>m.kind==='photo')?.i;
  $('myMedia').innerHTML=list.length
    ? list.map((m,j)=>tile(m,{click:`openMyLightbox(${j})`,big:list.length>=3&&j===0,main:m.i===mainIdx,del:m.i,owner:me})).join('')
    : `<div class="fl-gal-empty"><i class="fa-regular fa-images"></i><p>${all.length?'Nothing in this tab yet.':'Your gallery is empty. Add photos and short videos so people get to know you.'}</p><label for="mediaInput" class="fl-btn-pill cursor-pointer"><i class="fa-solid fa-plus"></i> Add photos or videos</label></div>`;
}
function lbShow(){   // builds the swipeable strip for the current list and jumps to the chosen item
  if(!lbList[lbIdx]){ closeLightbox(); return; }
  const st=$('lbStage');
  st.innerHTML=lbList.map(m=>m.kind==='ad'?adSlide(m.ad):m.kind==='text'?`<div class="fl-lb-slide"><div class="fl-lb-txt">${esc(m.text||'')}</div></div>`:`<div class="fl-lb-slide">${m.kind==='video'?`<video src="${esc(m.url)}" controls playsinline preload="metadata" class="fl-lb-media"></video>`:`<img src="${esc(m.url)}" alt="" draggable="false" class="fl-lb-media">`}</div>`).join('');
  $('lbWho').textContent=lbOwner===me?'My gallery':(userMap[lbOwner]?.name||'');
  $('lbDel').style.display=lbMine?'':'none'; $('lbEdit').style.display=lbMine?'':'none';
  document.querySelectorAll('.fl-lb-nav').forEach(b=>b.style.display=lbList.length>1?'':'none');
  $('lbDots').innerHTML=lbList.length>1&&lbList.length<=12?lbList.map(()=>'<i></i>').join(''):'';
  requestAnimationFrame(()=>{ st.scrollLeft=lbIdx*st.clientWidth; });   // runs once the viewer is on screen
  lbActivate();
}
function lbActivate(){   // the item in view: counter, dots, play only its video, load its likes + comments
  { const cur=lbList[lbIdx], real=lbList.filter(m=>m.kind!=='ad'), pos=lbList.slice(0,lbIdx+1).filter(m=>m.kind!=='ad').length;
    $('lbCount').textContent=cur&&cur.kind==='ad'?'Sponsored':`${pos} of ${real.length}`;
    if(cur&&cur.kind==='ad') adImp(cur.ad.id,'lightbox'); }
  lbCapPaint();
  [...$('lbDots').children].forEach((d,i)=>d.classList.toggle('on',i===lbIdx));
  [...$('lbStage').children].forEach((sl,i)=>{ const v=sl.querySelector('video'); if(!v) return; if(i===lbIdx) v.play().catch(()=>{}); else v.pause(); });
  mfWatch();
}
function closeLightbox(){ try{ $('lbCm').classList.remove('full'); }catch{} try{ $('lbStage').innerHTML=''; mfStop(); }catch(e){ console.warn('lightbox close',e); } closeModal('lbCm'); closeModal('lbGiftSheet'); closeModal('lightbox'); }
async function delMedia(i){
  if(!(await window.fcConfirm({title:'Delete this item?',msg:'It will be removed from your gallery for good.'}))) return false;
  const m=[...(meData.media||[])]; m.splice(i,1); await updateDoc(doc(db,'users',me),{media:m}); return true;
}
/* ----- multi upload: pick many, preview, upload with progress ----- */
let upQueue=[], upBusy=false, upSeq=0;
const UP_MAX=20, upSize=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';
function cloudXHR(file,kind,onPct){
  return new Promise((res,rej)=>{
    const x=new XMLHttpRequest(); x.open('POST',`https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/${kind==='video'?'video':'image'}/upload`);
    x.upload.onprogress=e=>{ if(e.lengthComputable) onPct(Math.round(e.loaded/e.total*100)); };
    x.onload=()=>{ let r={}; try{ r=JSON.parse(x.responseText); }catch{} r.secure_url?res(r):rej(new Error(r.error?.message||('Upload failed ('+x.status+')'))); };
    x.onerror=()=>rej(new Error('Network error'));
    const fd=new FormData(); fd.append('file',file); fd.append('upload_preset',CLOUDINARY.uploadPreset); x.send(fd);
  });
}
function upPaint(){
  const q=upQueue, has=q.length>0; try{ hlBeautyPaint(); }catch{}
  $('upDrop').classList.toggle('hidden',has); $('upGrid').classList.toggle('hidden',!has); $('upGo').classList.toggle('hidden',!has);
  $('upGrid').innerHTML=q.map(x=>`<div class="up-t is-${x.state}" data-up="${x.id}">
    ${x.kind==='video'?`<video src="${x.url}#t=0.5" muted playsinline preload="metadata"></video><span class="up-kind"><i class="fa-solid fa-video"></i></span>`:`<img src="${x.url}" alt="">`}
    ${x.state==='ready'||x.state==='err'?`<button class="up-x" onclick="upRemove(${x.id})" aria-label="Remove"><i class="fa-solid fa-xmark"></i></button>`:''}
    ${x.state==='done'?'<span class="up-st"><i class="fa-solid fa-check"></i></span>':x.state==='err'?`<span class="up-st">${esc(x.msg)}</span>`:''}
    <span class="up-bar"><i style="width:${x.pct}%"></i></span></div>`).join('')
    + (has&&!upBusy&&q.length<UP_MAX?'<label for="mediaInput" class="up-add" aria-label="Add more"><i class="fa-solid fa-plus"></i></label>':'');
  const pend=q.filter(x=>x.state==='ready'||x.state==='err'), done=q.filter(x=>x.state==='done').length, bad=q.filter(x=>x.state==='err').length;
  $('upSummary').textContent=!has?'':upBusy?`Uploading ${Math.min(done+1,q.length)} of ${q.length}…`:pend.length?`${pend.length} selected · ${upSize(pend.reduce((n,x)=>n+x.file.size,0))}`:'All done';
  const go=$('upGo'); go.disabled=upBusy||!pend.length;
  go.textContent=upBusy?'Uploading…':bad?`Retry ${bad} failed`:pend.length?`Upload ${pend.length} ${pend.length===1?'item':'items'}`:'Done';
}
function uploadMedia(inp){   // called when files are chosen: queue them and open the sheet
  const files=[...inp.files]; inp.value=''; if(!files.length) return;
  if(!CLOUDINARY.cloudName) return void window.fcAlert('Set CLOUDINARY.cloudName and uploadPreset in the config.');
  let skipped=0;
  files.forEach(f=>{
    const v=f.type.startsWith('video'), i=f.type.startsWith('image');
    if((!v&&!i)||upQueue.length>=UP_MAX){ skipped++; return; }
    upQueue.push({id:++upSeq,file:f,kind:v?'video':'photo',url:URL.createObjectURL(f),state:'ready',pct:0,msg:''});
  });
  if(skipped) toast(`${skipped} file${skipped>1?'s were':' was'} skipped (photos and videos only, up to ${UP_MAX} at a time).`);
  upPaint(); upCapSync(); show('upModal');
}
async function upStart(){
  if(upBusy) return;
  const todo=upQueue.filter(x=>x.state==='ready'||x.state==='err'); if(!todo.length) return;
  upBusy=true; todo.forEach(x=>{ x.state='ready'; x.pct=0; x.msg=''; }); upPaint();
  let n=0;
  const worker=async()=>{
    while(n<todo.length){
      const x=todo[n++]; x.state='up'; upPaint();
      try{
        const ff=x.kind==='photo'?await hlEnhancePhoto(x.file,hlBeautyLevel()):await hlEnhanceVideo(x.file,hlBeautyLevel(),pc=>{ const e=$('upSummary'); if(e) e.textContent='Applying Beauty glow… '+pc+'%'; }); const r=await cloudXHR(ff,x.kind,p=>{ x.pct=p; const b=document.querySelector(`[data-up="${x.id}"] .up-bar i`); if(b) b.style.width=p+'%'; });
        await updateDoc(doc(db,'users',me),{media:arrayUnion({kind:x.kind,url:r.secure_url,id:r.public_id,...((x.caption||'').trim()?{caption:x.caption.trim().slice(0,2000)}:{})})});
        x.state='done'; x.pct=100;
      }catch(e){ x.state='err'; x.msg=e.message||'Failed'; }
      upPaint();
    }
  };
  await Promise.all([worker(),worker()]); upBusy=false; upPaint();
  const ok=upQueue.filter(x=>x.state==='done').length;
  if(!upQueue.some(x=>x.state==='err')){ toast(ok===1?'Added to your gallery':`${ok} items added to your gallery`); setTimeout(upClose,700); }
}
function upRemove(id){ const x=upQueue.find(q=>q.id===id); if(x) URL.revokeObjectURL(x.url); upQueue=upQueue.filter(q=>q.id!==id); if(!upQueue.length) closeModal('upModal'); upPaint(); upCapSync(); }
function upClose(){
  if(upBusy) return toast('Still uploading. One moment…');
  upQueue.forEach(x=>URL.revokeObjectURL(x.url)); upQueue=[]; upPaint(); upCapSync(); closeModal('upModal');
}
/* ----- profile composer: text and/or one photo or video, posted without opening the gallery ----- */
let pcmFile=null, pcmMore=[], pcmUrls=[], pcmBusy=false;
function pcmSync(){ const t=$('pcmText'); if(!t) return; $('pcmN').textContent=t.value.length+'/2000'; $('pcmGo').disabled=pcmBusy||(pcdROn()?!rlFile:!(t.value.trim()||pcmFile||pcdKOn())); t.style.height='auto'; t.style.height=Math.min(200,Math.max(56,t.scrollHeight))+'px'; try{ pcdSync(); }catch{} }
function pcmClear(){ const p=$('pcmPrev'); if(pcmFile&&p.dataset.u) URL.revokeObjectURL(p.dataset.u); pcmUrls.forEach(u=>URL.revokeObjectURL(u)); pcmUrls=[]; pcmMore=[]; pcmFile=null; p.innerHTML=''; p.dataset.u=''; p.classList.add('hidden'); $('pcmFile').value=''; pcmSync(); }
function pcmPick(inp){
  const all=[...(inp.files||[])].filter(x=>x.type.startsWith('video')||x.type.startsWith('image')); inp.value=''; if(!all.length) return toast('Choose a photo or a video.');
  if(all.length>5) toast('Up to 5 items in one post. The first 5 were kept.');
  const fs=all.slice(0,5), f=fs[0], v=f.type.startsWith('video');
  pcmClear(); pcmFile=f; pcmMore=fs.slice(1); const u=URL.createObjectURL(f), p=$('pcmPrev'); p.dataset.u=u;
  if(fs.length>1){ const us=fs.map(x=>URL.createObjectURL(x)); pcmUrls=us.slice(1);
    p.innerHTML=`<div style="display:flex;gap:6px;overflow-x:auto">${fs.map((x,k)=>(x.type.startsWith('video')?`<video src="${us[k]}#t=0.5" muted playsinline preload="metadata"`:`<img src="${us[k]}" alt=""`)+' style="width:84px;height:84px;object-fit:cover;border-radius:10px;flex:none">').join('')}</div><button type="button" onclick="pcmClear()" aria-label="Remove all"><i class="fa-solid fa-xmark"></i></button><small style="display:block;margin-top:4px">${fs.length} items. People will swipe through them.</small>`;
    p.classList.remove('hidden'); pcmSync(); return; }
  p.innerHTML=(v?`<video src="${u}#t=0.5" muted playsinline preload="metadata"></video>`:`<img src="${u}" alt="">`)+'<button type="button" onclick="pcmClear()" aria-label="Remove"><i class="fa-solid fa-xmark"></i></button>';
  p.classList.remove('hidden'); pcmSync();
}
async function pcmPost(){
  if(pcmBusy) return; const t=$('pcmText'), text=t.value.trim(); if(!text&&!pcmFile) return;
  if(!CLOUDINARY.cloudName&&pcmFile) return void window.fcAlert('Set CLOUDINARY.cloudName and uploadPreset in the config.');
  pcmBusy=true; pcmSync(); const go=$('pcmGo'), bar=$('pcmBar'); go.textContent='Posting…';
  try{
    if(pcmFile&&pcmMore.length){
      const all=[pcmFile,...pcmMore], urls=[]; let first=null; bar.classList.remove('hidden'); bar.firstElementChild.style.width='3%';
      for(let i=0;i<all.length;i++){ const f=all[i], kind=f.type.startsWith('video')?'video':'photo', ff=kind==='photo'?await hlEnhancePhoto(f,hlBeautyLevel()):await hlEnhanceVideo(f,hlBeautyLevel(),()=>{});
        const r=await cloudXHR(ff,kind,p=>{ bar.firstElementChild.style.width=Math.max(3,Math.round((i+p/100)/all.length*100))+'%'; }); urls.push(r.secure_url); if(!first) first={kind,url:r.secure_url,id:r.public_id}; }
      const base={...first,...(text?{caption:text.slice(0,2000)}:{})}, ref=doc(db,'users',me);
      try{ await updateDoc(ref,{media:arrayUnion({...base,gal:urls})}); }catch(e){ await updateDoc(ref,{media:arrayUnion(base)}); toast('Posted, but only the first item could be saved.'); }
      if(/@[A-Za-z0-9]/.test(text)) api('/social/media-tag',{mediaId:first.id}).catch(()=>{});
    } else if(pcmFile){
      const kind=pcmFile.type.startsWith('video')?'video':'photo'; bar.classList.remove('hidden'); bar.firstElementChild.style.width='3%';
      const ff=kind==='photo'?await hlEnhancePhoto(pcmFile,hlBeautyLevel()):await hlEnhanceVideo(pcmFile,hlBeautyLevel(),pc=>{ bar.firstElementChild.style.width=Math.max(3,pc/2)+'%'; });
      const r=await cloudXHR(ff,kind,p=>{ bar.firstElementChild.style.width=Math.max(3,p)+'%'; });
      await updateDoc(doc(db,'users',me),{media:arrayUnion({kind,url:r.secure_url,id:r.public_id,...(text?{caption:text.slice(0,2000)}:{})})});
      if(/@[A-Za-z0-9]/.test(text)) api('/social/media-tag',{mediaId:r.public_id}).catch(()=>{});
    } else await api('/social/post',{text});
    t.value=''; pcmClear(); toast('Posted to Spotlight'); feedAt=0; try{ if(!$('tab-feed').classList.contains('hidden')) feedLoad(true); }catch{}
  }catch(e){ toast((e&&e.message||'Could not post. Try again.').replace('Firebase: ','')); }
  pcmBusy=false; go.textContent='Post'; bar.classList.add('hidden'); pcmSync();
}
expose({ pcmInput:pcmSync, pcmPick, pcmPost, pcmClear });

/* ----- profile composer drawer: circle + button, Write Moment / Upload Media tabs. Posting itself is still pcmPost (above); this only shows, hides and labels it. ----- */
let pcdFrom=null;
function pcdOv(){
  let o=$('pcdOv'); if(o) return o;
  const d=$('pcdDrawer'); if(!d) return null;
  o=document.createElement('div'); o.id='pcdOv'; o.className='pcd-ov'; o.hidden=true;
  o.innerHTML='<div class="pcd-sheet" role="dialog" aria-modal="true" aria-label="Create a post"><div class="pcd-grab" aria-hidden="true"></div></div>';
  d.hidden=false; o.firstChild.appendChild(d); document.body.appendChild(o);   // same elements and ids, now shown as a pop-up sheet
  o.addEventListener('click',e=>{ if(e.target===o&&!pcmBusy) pcdSet(false); });
  return o;
}
function pcdSet(open,from){
  const o=pcdOv(); if(!o) return; const bs=document.querySelectorAll('.pcd-plus');
  if(open){
    if(from) pcdFrom=from; o.hidden=false; document.body.classList.add('pcd-lock'); bs.forEach(b=>b.setAttribute('aria-expanded','true')); pcmSync();
    const t=$('pcmText'); if(t&&$('pcdPanW').classList.contains('on')) setTimeout(()=>{ try{ t.focus({preventScroll:true}); }catch{} },60);
    return;
  }
  o.hidden=true; document.body.classList.remove('pcd-lock'); bs.forEach(b=>b.setAttribute('aria-expanded','false'));
  const f=pcdFrom||$('pcdToggle'); if(f){ try{ f.focus({preventScroll:true}); }catch{} }
}
function pcdAvatar(){ if(!meData) return; const u=firstPhoto(meData); document.querySelectorAll('.pcd-avimg').forEach(a=>{ if(a.dataset.u===u) return; a.dataset.u=u; a.innerHTML=`<img src="${esc(u)}" alt="" onerror="this.remove()">`; }); }
function pcdToggle(el){ const o=pcdOv(); if(o) pcdSet(o.hidden, el&&el.nodeType?el:null); }
function pcdTab(k){
  k=k==='K'?'K':k==='R'?'R':'W';
  ['W','K','R'].forEach(n=>{ const on=n===k, t=$('pcdTab'+n), p=$('pcdPan'+n); if(!t||!p) return; t.classList.toggle('on',on); t.setAttribute('aria-selected',String(on)); t.tabIndex=on?0:-1; p.classList.toggle('on',on); });
  const pv=$('pcmPrev'); if(pv) pv.style.display=k==='W'?'':'none'; pcmSync();
  if(k==='K') mkcDraw();   // paints the "Add photos" button (it was only drawn after a photo was picked, so it never showed first)
}
function pcdSync(){
  const l=$('pcdFileLbl'); if(!l) return;
  l.textContent=pcmFile?(pcmFile.name||'Media selected'):'Add a photo or video (optional)';
  $('pcdFileSub').textContent=pcmFile?'Tap to choose a different file. Your text becomes the caption.':'Text only is fine. One photo or video per post.';
  const go=$('pcmGo'); if(go) go.textContent=pcmBusy?'Posting…':'Publish';
  const c=$('pcdCancel'); if(c) c.disabled=pcmBusy;
}
function pcdCancel(){
  if(pcmBusy) return toast('Still posting. One moment…');
  const t=$('pcmText'); if(t) t.value=''; pcmClear(); mkcReset(); rlReset(); pcdTab('W'); pcdSet(false);
}
async function pcdPublish(){
  if(pcdROn()) return rlPublish();
  if(pcdKOn()) return mkcPublish();
  await pcmPost();
  const t=$('pcmText'); if(!pcmBusy&&t&&!t.value.trim()&&!pcmFile){ pcdTab('W'); pcdSet(false); }   // closes only after a successful post
}
/* ----- composer, Marketplace tab: lists the item in the Marketplace (same /market/create as the Marketplace screen) and shares it to Moments as a photo post ----- */
const pcdKOn=()=>{ const p=$('pcdPanK'); return !!(p&&p.classList.contains('on')); };
let mkcPhotos=[], mkcBlobs=[];
const mkcSafe=u=>/^https:\/\//.test(String(u||''))?esc(u):'';
function mkcShrink(file){
  return new Promise((ok,no)=>{ const im=new Image(), u=URL.createObjectURL(file); im.onload=()=>{ const m=Math.min(1,1280/Math.max(im.width,im.height)), c=document.createElement('canvas'); c.width=Math.round(im.width*m); c.height=Math.round(im.height*m);
    c.getContext('2d').drawImage(im,0,0,c.width,c.height); URL.revokeObjectURL(u); c.toBlob(b=>b?ok(b):no(new Error('Could not read that photo')),'image/jpeg',0.82); }; im.onerror=()=>{ URL.revokeObjectURL(u); no(new Error('That file is not a photo')); }; im.src=u; });
}
const fmtAmt=s=>{ s=String(s==null?'':s).replace(/[^0-9.]/g,''); const i=s.indexOf('.'); let a=i<0?s:s.slice(0,i), d=i<0?null:s.slice(i+1).replace(/\./g,'').slice(0,2); a=a.replace(/^0+(?=\d)/,'').replace(/\B(?=(\d{3})+(?!\d))/g,','); return d===null?a:(a||'0')+'.'+d; };
const MKC_VID_MB=50, MKC_VID_SEC=60;
const mkcIsVid=p=>!!p&&p.type==='video';
const mkcPoster=u=>String(u).replace('/video/upload/','/video/upload/so_0,w_400,h_400,c_fill,f_jpg/').replace(/\.[A-Za-z0-9]+$/,'.jpg');
function mkcVidCheck(f){
  return new Promise((ok,no)=>{ if(f.size>MKC_VID_MB*1048576) return no(new Error('That video is too large. Keep it under '+MKC_VID_MB+' MB.'));
    const v=document.createElement('video'), u=URL.createObjectURL(f); v.preload='metadata';
    v.onloadedmetadata=()=>{ URL.revokeObjectURL(u); v.duration>MKC_VID_SEC+1?no(new Error('That video is too long. Keep it under '+MKC_VID_SEC+' seconds.')):ok(); };
    v.onerror=()=>{ URL.revokeObjectURL(u); no(new Error('That video cannot be read. Try an MP4.')); }; v.src=u; });
}
function mkcCloud(cloud,vid,fd,onp){
  return new Promise((ok,no)=>{ const x=new XMLHttpRequest(); x.open('POST',`https://api.cloudinary.com/v1_1/${cloud}/${vid?'video':'image'}/upload`); x.timeout=180000; x.upload.onprogress=e=>e.lengthComputable&&onp(e.loaded/e.total);
    x.onload=()=>{ let j=null; try{ j=JSON.parse(x.responseText); }catch{} if(j&&j.secure_url) return ok({url:j.secure_url,id:j.public_id,...(vid?{type:'video'}:{})}); console.warn('market upload failed',x.status,x.responseText); no(new Error((j&&j.error&&j.error.message)||('Upload failed ('+x.status+')'))); };
    x.onerror=()=>no(new Error('No connection to the photo server')); x.ontimeout=()=>no(new Error('Upload timed out. Try a smaller file.')); x.send(fd); });
}
async function mkcUpload(blob,onp,kind){
  const vid=kind==='video', name=vid?'v.mp4':'p.jpg', want=`flc-market/${me}/`, fd=new FormData();
  fd.append('upload_preset',CLOUDINARY.uploadPreset); fd.append('public_id',want+Date.now().toString(36)+Math.random().toString(16).slice(2,14)); fd.append('file',blob,name);
  let r=null;
  try{ r=await mkcCloud(CLOUDINARY.cloudName,vid,fd,onp); }catch(e){ console.warn('market: unsigned upload failed, retrying with a signed upload:',e&&e.message); }
  if(!r||!String(r.id).includes(want)){      // the server drops any picture that is not stored as flc-market/<uid>/..., so retry with the server-signed upload, which always names it correctly
    if(r) console.warn('market: Cloudinary saved the file as',r.id,'(expected a name containing',want+'), retrying with a signed upload');
    const sg=await api('/market/signature',{}), sfd=new FormData(); Object.entries(sg.fields||{}).forEach(([k,v])=>sfd.append(k,v)); sfd.append('file',blob,name);
    r=await mkcCloud(sg.cloudName||CLOUDINARY.cloudName,vid,sfd,onp);
  }
  return r;
}
function mkcDraw(){
  const el=$('mkcPics'); if(!el) return;
  el.innerHTML=mkcPhotos.map((p,i)=>`<div class="mkc-pic"><img alt="" src="${mkcIsVid(p)?mkcSafe(mkcPoster(p.url)):mkcSafe(p.url)}">${mkcIsVid(p)?'<i class="fa-solid fa-play mkc-play" aria-hidden="true"></i>':''}<button type="button" onclick="mkcRemove(${i})" aria-label="Remove photo"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div>`).join('')+(mkcPhotos.length===0?'<label class="mkc-add mkc-add-big" for="mkcFile"><i class="fa-solid fa-camera" aria-hidden="true"></i><span>Add photos or a video<small>Up to 5 items, one video (max 60 seconds)</small></span></label>':mkcPhotos.length<5?'<label class="mkc-add" for="mkcFile" aria-label="Add photo"><i class="fa-solid fa-plus" aria-hidden="true"></i></label>':'');
}
async function mkcPick(inp){
  const files=[...inp.files], bar=$('mkcBar'); inp.value='';
  console.log('market: picked',files.map(f=>f.type+' '+f.size)); if(files.length) toast('Adding photo...');
  for(const f of files){ if(mkcPhotos.length>=5) break;
    try{ const vid=/^video\//.test(f.type);
      if(vid&&mkcPhotos.some(mkcIsVid)) throw new Error('Only one video per listing');
      if(vid) await mkcVidCheck(f);
      bar.classList.remove('hidden'); bar.firstElementChild.style.width='4%';
      const blob=vid?f:await mkcShrink(f), r=await mkcUpload(blob,pc=>{ bar.firstElementChild.style.width=Math.max(4,Math.round(pc*100))+'%'; },vid?'video':'image'); mkcPhotos.push(r); mkcBlobs.push(vid?null:blob); mkcDraw(); }
    catch(e){ toast((e&&e.message)||'Could not add that file'); } }
  bar.classList.add('hidden');
}
function mkcRemove(i){ mkcPhotos.splice(i,1); mkcBlobs.splice(i,1); mkcDraw(); }
function mkcReset(){ mkcPhotos=[]; mkcBlobs=[]; ['mkcT','mkcP','mkcD','mkcC','mkcN','mkcCO'].forEach(id=>{ const e=$(id); if(e) e.value=''; }); const co=$('mkcCO'); if(co) co.classList.add('hidden'); const c=$('mkcCur'); if(c) c.value='NGN'; mkcDraw(); }
function mkcCatChange(sel){ const co=$('mkcCO'); if(!co) return; co.classList.toggle('hidden',sel.value!=='other'); if(sel.value==='other') co.focus(); }
async function mkcPublish(){
  if(pcmBusy) return;
  const val=id=>String($(id).value||'').trim(), title=val('mkcT'), cat=val('mkcC');
  if(!mkcPhotos.some(p=>!mkcIsVid(p))) return toast('Add at least one photo (a video alone is not enough)');
  if(title.length<3) return toast('Give the item a title of at least 3 letters');
  if(!cat) return toast('Pick a category');
  const catOther=cat==='other'?val('mkcCO'):''; if(cat==='other'&&catOther.length<2) return toast('Type what kind of item this is');
  const price=val('mkcP').replace(/,/g,''), cur=val('mkcCur')==='USD'?'USD':'NGN', desc=val('mkcD');
  pcmBusy=true; pcmSync(); $('pcmGo').textContent='Posting…';
  try{
    const mkBody={title,price,currency:cur,category:cat,categoryOther:catOther,condition:val('mkcN'),description:desc,photos:mkcPhotos}; let made;
    try{ made=await api('/market/create',mkBody); }
    catch(e0){ const VL={vehicles:'Vehicles',heavy:'Heavy duty vehicles'}; if(/Pick a category/i.test((e0&&e0.message)||'')&&VL[cat]) made=await api('/market/create',{...mkBody,category:'other',categoryOther:VL[cat]}); else throw e0; }
    const sym=cur==='USD'?'$':'₦', cap=('For sale: '+title+(price!==''&&!isNaN(+price)?' · '+sym+Number(price).toLocaleString(undefined,{maximumFractionDigits:2}):'')+(desc?'\n'+desc:'')+'\nListed in Marketplace').slice(0,2000);
    try{ await window.HL.postMoment(new File([mkcBlobs.find(Boolean)],'item.jpg',{type:'image/jpeg'}),cap,made&&made.id,[...mkcPhotos].sort((a,b)=>mkcIsVid(a)-mkcIsVid(b)).map(p=>p.url)); toast('Listed in Marketplace and shared to Spotlight'); }
    catch(e){ toast('Listed in Marketplace. Could not share it to Spotlight.'); }
    mkcReset(); feedAt=0; try{ if(!$('tab-feed').classList.contains('hidden')) feedLoad(true); mpLoad(true); }catch{}
    pcmBusy=false; pcdTab('W'); pcdSet(false);
  }catch(e){ console.warn('market save failed:',(e&&e.status)||'',(e&&e.message)||e,JSON.stringify(mkcPhotos.map(p=>p.id))); toast((e&&e.message||'Could not list the item. Try again.').replace('Firebase: ','')); }
  pcmBusy=false; pcmSync();
}
expose({ mkcPick, mkcRemove, mkcCatChange, fmtAmt });
expose({ pcdToggle, pcdTab, pcdCancel, pcdPublish });
document.addEventListener('keydown',e=>{
  const o=$('pcdOv'); if(!o||o.hidden) return;
  if(e.key==='Escape'&&!pcmBusy){ pcdSet(false); return; }
  const tb=e.target.closest&&e.target.closest('.pcd-tab');
  if(tb&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){ e.preventDefault(); const ord=['W','K'], k=ord[(ord.indexOf(tb.dataset.t)+1)%2]; pcdTab(k); const n=$('pcdTab'+k); if(n) n.focus(); }
});
(function pcdWire(){
  const box=$('pcd'); if(!box) return;
  box.addEventListener('keydown',e=>{
    const d=$('pcdDrawer'); if(e.key==='Escape'&&d&&!d.hidden&&!pcmBusy){ pcdSet(false); return; }
    const tb=e.target.closest&&e.target.closest('.pcd-tab');
    if(tb&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){ e.preventDefault(); const k=tb.dataset.t==='W'?'K':'W'; pcdTab(k); const n=$('pcdTab'+k); if(n) n.focus(); }
  });
})();

/* ----- Marketplace strip at the top of Moments. Read-only: it reads the same /market/feed the Marketplace screen uses (featured first, then newest)
         and never touches the Moments feed code. Tapping a card opens that listing in the Marketplace screen. ----- */
const MP_CATS={vehicles:'Vehicles',heavy:'Heavy duty vehicles',fashion:'Fashion',phones:'Phones & gadgets',home:'Home & living',beauty:'Beauty & care',food:'Food & drinks',gifts:'Gifts & flowers',art:'Art & crafts',other:'Other'};
const MP_MAX=12, MP_STALE=180000;
const mpVid=u=>/\/video\/upload\//.test(String(u||'')), mpPoster=u=>String(u).replace('/video/upload/','/video/upload/so_0,w_600,f_jpg/').replace(/\.[A-Za-z0-9]+$/,'.jpg');
let mpItems=[], mpAt=0, mpBusy=false;
const mpHttps=u=>/^https:\/\//.test(String(u||''))?esc(u):'';
const mpMoney=(p,c)=>p==null?'Ask seller':p===0?'Free':(c==='USD'?'$':'₦')+Number(p).toLocaleString(undefined,{maximumFractionDigits:2});
function mpCard(x){
  const nm=String(x.sellerName||'Member'), ini=esc((nm.trim().charAt(0)||'?').toUpperCase()), ph=mpHttps(x.photo), sp=mpHttps(x.sellerPhoto), price=mpMoney(x.price,x.currency),
    urls=(Array.isArray(x.list)&&x.list.length?x.list:[x.photo]).map(mpHttps).filter(Boolean);
  return `<div class="mp-card" data-id="${esc(x.id)}" role="button" tabindex="0" aria-label="${esc(x.title)}, ${esc(price)}, sold by ${esc(nm)}">
    <div class="mp-card-media"><i class="fa-regular fa-image mp-ph" aria-hidden="true"></i>${urls.length?`<div class="mp-gal" aria-label="${urls.length} photo${urls.length>1?'s':''}">${urls.map((u,i)=>mpVid(u)?`<video class="mp-product-img" src="${u}" poster="${mpHttps(mpPoster(u))}" controls playsinline preload="none"></video>`:`<img class="mp-product-img" src="${u}" alt="" ${i?'loading="lazy" ':''}decoding="async">`).join('')}</div>`:''}${urls.length>1?`<span class="mp-count" aria-hidden="true"><i class="fa-solid ${urls.some(mpVid)?'fa-video':'fa-images'}"></i> <b>1</b>/${urls.length}</span>`:''}<span class="mp-price-pill">${esc(price)}</span>${x.boosted?'<span class="mp-feat"><i class="fa-solid fa-star" aria-hidden="true"></i>Featured</span>':''}
      <div class="mp-seller-badge"><span class="mp-ini" aria-hidden="true">${ini}</span>${sp?`<img src="${sp}" alt="" loading="lazy" decoding="async">`:''}${x.verified?'<span class="mp-verified-dot" title="Verified seller"></span>':''}</div></div>
    <div class="mp-card-body"><span class="mp-category">${x.pro?'<b class="mp-pro">PRO</b> ':''}${esc((x.category==='other'&&x.categoryOther)||MP_CATS[x.category]||'Marketplace')}</span><h3 class="mp-product-name">${esc(x.title)}</h3>
      <div class="mp-card-footer"><span class="mp-seller-name">${esc(nm)}</span><span class="mp-quick-btn" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17L17 7M7 7h10v10"/></svg></span></div></div></div>`;
}
function mpPaint(){
  const s=$('mpMoment'), tr=$('mpTrack'); if(!s||!tr) return;
  if(!mpItems.length){ s.hidden=true; tr.innerHTML=''; return; }
  const keep=tr.scrollLeft; tr.innerHTML=mpItems.map(mpCard).join(''); tr.removeAttribute('aria-busy'); s.hidden=false; tr.scrollLeft=keep; try{ mkgUpgrade(); }catch{}
}
async function mpLoad(force){
  if(mpBusy||!me) return; if(!force&&mpItems.length&&Date.now()-mpAt<MP_STALE) return;
  mpBusy=true; const s=$('mpMoment'), tr=$('mpTrack');
  if(!mpItems.length&&s&&tr){ tr.setAttribute('aria-busy','true'); tr.innerHTML='<div class="mp-card mp-sk" aria-hidden="true"><div class="mp-card-media"></div><div class="mp-card-body"><i></i><i></i></div></div>'.repeat(4); s.hidden=false; }
  try{
    const j=await api('/market/feed',{category:'',q:'',cursor:0}), seen=new Set(), out=[];
    [...(j.featured||[]),...(j.pro||[]),...(j.items||[])].forEach(x=>{ if(x&&x.id&&x.title&&!seen.has(x.id)){ seen.add(x.id); out.push(x); } });
    mpItems=out.slice(0,MP_MAX); mpAt=Date.now();
  }catch(e){ console.warn('Marketplace strip',e&&e.message||e); }
  mpBusy=false; mpPaint();
}
function mpOpen(id){ if(typeof window.openMarketplace==='function') window.openMarketplace(id); else toast('Marketplace is still loading. Try again in a moment.'); }
(function mpWire(){
  const tf=$('tab-feed'), tr=$('mpTrack'), s=$('mpMoment'); if(!tf||!tr||!s) return;
  const shown=()=>!tf.classList.contains('hidden');
  new MutationObserver(()=>{ if(shown()) mpLoad(); }).observe(tf,{attributes:true,attributeFilter:['class']});
  tf.addEventListener('click',e=>{ if(e.target.closest('.fd-rf[aria-label="Refresh"]')) mpLoad(true); });
  tr.addEventListener('click',e=>{ if(e.target.closest('video')) return; const c=e.target.closest('.mp-card[data-id]'); if(c) mpOpen(c.dataset.id); });   // playing a video must not open the listing
  tr.addEventListener('keydown',e=>{ if(e.key!=='Enter'&&e.key!==' ') return; const c=e.target.closest('.mp-card[data-id]'); if(c){ e.preventDefault(); mpOpen(c.dataset.id); } });
  tr.addEventListener('scroll',e=>{ const g=e.target; if(!g||!g.classList||!g.classList.contains('mp-gal')) return; const b=g.parentNode.querySelector('.mp-count b'); if(b) b.textContent=String(Math.round(g.scrollLeft/Math.max(1,g.clientWidth))+1); },true);   // photo counter follows the swipe
  tr.addEventListener('error',e=>{ const t=e.target; if(t&&t.tagName==='IMG') t.classList.add('mp-bad'); },true);
  const all=$('mpAll'); if(all) all.addEventListener('click',()=>mpOpen());
  if(shown()) mpLoad();
})();
/* ----- Marketplace posts in Moments: swipe through every photo and the video of the listing, with a counter and dots.
         New posts carry their own list (m.gal); older posts borrow it from the strip's listing data when it is loaded. ----- */
function mkgUrls(m){
  const g=Array.isArray(m.gal)&&m.gal.length>1?m.gal:((mpItems.find(x=>x&&x.id===m.listing)||{}).list||[]);
  return [...new Set(g.map(mpHttps).filter(Boolean))].slice(0,5);
}
function mkgUpgrade(){
  document.querySelectorAll('#feedList .fd-m[data-mk]:not([data-g]),#feedList .fd-m[data-gal]:not([data-g])').forEach(box=>{
    const card=box.closest('.fd-card'), i=card?parseInt(card.id.slice(3),10):-1, m=feedItems[i]; if(!m) return;
    const urls=mkgUrls(m); if(urls.length<2) return;
    box.dataset.g='1'; const n=urls.length, hasV=urls.some(mpVid);
    const first=box.querySelector(':scope > img, :scope > video'); if(first) first.remove();
    box.insertAdjacentHTML('afterbegin',`<div class="mkg" tabindex="0" role="group" aria-roledescription="carousel" aria-label="${n} items${box.dataset.mk?' for sale':''}. Swipe sideways to see them">${urls.map((u,k)=>mpVid(u)
      ?`<div class="mkg-s" aria-label="Video ${k+1} of ${n}"><video src="${u}" poster="${mpHttps(mpPoster(u))}" playsinline muted loop preload="none"></video><button type="button" class="mkg-play" aria-label="Play or pause video"><i class="fa-solid fa-play" aria-hidden="true"></i></button><button type="button" class="mkg-mute" aria-label="Sound"><i class="fa-solid fa-volume-xmark" aria-hidden="true"></i></button></div>`
      :`<div class="mkg-s" aria-label="Photo ${k+1} of ${n}"><img src="${u}" alt="" ${k?'loading="lazy" ':''}decoding="async" onerror="this.style.opacity=0"></div>`).join('')}</div>`
      +`<span class="mkg-n" aria-hidden="true"><i class="fa-solid ${hasV?'fa-video':'fa-images'}"></i> <b>1</b>/${n}</span><div class="mkg-dots" aria-hidden="true">${urls.map((u,k)=>`<i${k?'':' class="on"'}></i>`).join('')}</div>`);
  });
}
(function mkgWire(){
  const fl=$('feedList'); if(!fl) return;
  const idx=g=>Math.min(g.children.length-1,Math.max(0,Math.round(g.scrollLeft/Math.max(1,g.clientWidth))));
  let raf=0;
  fl.addEventListener('scroll',e=>{ const g=e.target; if(!g||!g.classList||!g.classList.contains('mkg')) return;
    cancelAnimationFrame(raf); raf=requestAnimationFrame(()=>{ const k=idx(g), p=g.parentNode, b=p.querySelector('.mkg-n b');
      if(b) b.textContent=String(k+1); p.querySelectorAll('.mkg-dots i').forEach((d,j)=>d.classList.toggle('on',j===k));
      [...g.children].forEach((s,j)=>{ const v=s.querySelector('video'); if(v&&j!==k&&!v.paused) v.pause(); }); }); },true);   // the counter follows the swipe, and a video stops when you swipe away
  fl.addEventListener('play',e=>{ const v=e.target; if(v&&v.closest&&v.closest('.mkg-s')){ v.closest('.mkg-s').classList.add('on'); try{ feedOnlyOne(v); }catch{} } },true);
  fl.addEventListener('pause',e=>{ const v=e.target; if(v&&v.closest&&v.closest('.mkg-s')) v.closest('.mkg-s').classList.remove('on'); },true);
  fl.addEventListener('click',e=>{
    const pb=e.target.closest&&e.target.closest('.mkg-play'), mb=e.target.closest&&e.target.closest('.mkg-mute');
    if(pb){ const v=pb.parentNode.querySelector('video'); if(v){ if(v.paused){ v.muted=!feedSound; v.play().catch(()=>{ v.muted=true; v.play().catch(()=>{}); }); } else v.pause(); } }
    if(mb){ const v=mb.parentNode.querySelector('video'); if(v){ v.muted=!v.muted; mb.firstElementChild.className=v.muted?'fa-solid fa-volume-xmark':'fa-solid fa-volume-high'; } }
  });
  fl.addEventListener('dblclick',e=>{ const im=e.target.closest&&e.target.closest('.mkg-s img'); if(!im) return; const c=im.closest('.fd-card'); if(c) try{ window.feedAct('like',parseInt(c.id.slice(3),10),true); }catch{} });
  fl.addEventListener('keydown',e=>{ const g=e.target; if(!g||!g.classList||!g.classList.contains('mkg')) return; if(e.key==='ArrowRight'||e.key==='ArrowLeft'){ e.preventDefault(); g.scrollBy({left:(e.key==='ArrowRight'?1:-1)*g.clientWidth,behavior:'smooth'}); } });
})();
async function submitReport(){
  const r=document.querySelector('input[name="rpReason"]:checked');
  if(!r){ $('rpErr').textContent='Please choose a reason.'; return; }
  if(!reportTarget) return;
  const id=reportTarget.id; $('rpBtn').disabled=true;
  try{
    await addDoc(collection(db,'reports'),{from:me,to:id,reason:r.value,details:$('rpDetails').value.trim().slice(0,500),createdAt:serverTimestamp()});
    api('/social/swipe',{targetId:id,action:'pass'}).catch(()=>{});
    const at=deck.findIndex(u=>u.id===id); if(at>-1){ deck.splice(at,1); if(at<deckIdx) deckIdx--; renderCard(); }
    closeModal('reportModal'); closeModal('profileModal'); toast('Report sent. Thank you for keeping Heart Link safe.');
  }catch(e){ console.error(e); $('rpErr').textContent='Could not send the report. Please try again.'; }
  $('rpBtn').disabled=false;
}
async function confirmDelete(){
  const user=auth.currentUser, pass=$('delPass').value, err=m=>{ $('delErr').textContent=m; };
  if(!user) return;
  if(!pass) return err('Enter your password to confirm.');
  if($('delConfirm').value.trim().toUpperCase()!=='DELETE') return err('Type DELETE to confirm.');
  const btn=$('delBtn'); btn.disabled=true; btn.textContent='Deleting…'; err('');
  try{ await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,pass)); }
  catch(e){ err('Incorrect password. Nothing was deleted.'); btn.disabled=false; btn.textContent='Delete forever'; return; }
  const uid=me;
  unsubMe&&unsubMe(); unsubMe=null; delivUnsub&&delivUnsub(); delivUnsub=null; hb&&clearInterval(hb); hb=null; convUnsub&&convUnsub(); convUnsub=null;
  const kill=async refs=>{ await Promise.all(refs.map(r=>deleteDoc(r).catch(()=>{}))); };
  try{
    const ms=await getDocs(query(collection(db,'matches'),where('members','array-contains',uid)));
    for(const d of ms.docs){ const msgs=await getDocs(collection(db,'matches',d.id,'messages')); await kill(msgs.docs.map(x=>x.ref)); await kill([d.ref]); }
  }catch(e){ console.warn('matches cleanup',e); }
  try{ await kill((await getDocs(query(collection(db,'swipes'),where('from','==',uid)))).docs.map(x=>x.ref)); }catch(e){ console.warn(e); }
  try{ await kill((await getDocs(query(collection(db,'swipes'),where('to','==',uid)))).docs.map(x=>x.ref)); }catch(e){ console.warn(e); }
  try{
    const rs=await getDocs(query(collection(db,'rooms'),where('hostId','==',uid)));
    for(const r of rs.docs){ await kill((await getDocs(collection(db,'rooms',r.id,'messages'))).docs.map(x=>x.ref)); await kill([r.ref]); }
  }catch(e){ console.warn(e); }
  try{ await kill((await getDocs(query(collection(db,'blocks'),where('by','==',uid)))).docs.map(x=>x.ref)); }catch(e){ console.warn(e); }
  try{ await deleteDoc(doc(db,'users',uid)); await deleteUser(user); }
  catch(e){ console.error(e); err('Could not finish deleting your account. Please log in again and retry.'); btn.disabled=false; btn.textContent='Delete forever'; return; }
  closeModal('deleteModal'); btn.textContent='Delete forever'; $('delPass').value=''; $('delConfirm').value='';
  window.fcAlert('Your account has been permanently deleted.',{title:'Account deleted'});
}
expose({
  uploadMedia, upStart, upClose, upRemove, delMedia, submitReport, confirmDelete, closeLightbox,
  openEditProfile(){
    const m=meData||{}, set=(id,v)=>{ $(id).value=v==null?'':v; };
    set('eName',m.name); set('eAge',m.age); set('eJob',m.occupation); set('eBio',m.bio); set('eCountry',m.country); set('eState',m.state); set('eCity',m.city); set('eHood',m.neighborhood);
    $('eGender').value=m.gender==='male'?'male':'female';
    $('eAge').disabled=false; $('eGender').disabled=(m.gender==='male'||m.gender==='female'); $('eGender').title=$('eGender').disabled?'Gender is locked after sign-up. Contact support to correct a mistake.':'';
    const g=$('eGoal'); if(m.goal && ![...g.options].some(o=>o.value===m.goal)) g.add(new Option(m.goal,m.goal)); g.value=m.goal||'Not sure yet';
    $('eBioN').textContent=($('eBio').value.length)+'/300'; $('eErr').textContent=''; $('eMsg').innerHTML='&nbsp;'; editGeo=null; $('eSave').disabled=false; $('eSave').textContent='Save changes';
    show('editModal');
  },
  editBio(){ window.openEditProfile(); },
  editLocate(){
    if(!navigator.geolocation) return ($('eErr').textContent='Location is not supported on this device.');
    $('eMsg').textContent='Finding your location…'; $('eErr').textContent='';
    navigator.geolocation.getCurrentPosition(async p=>{
      editGeo={lat:p.coords.latitude,lng:p.coords.longitude};
      try{ const r=await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=16&lat=${editGeo.lat}&lon=${editGeo.lng}`)).json(), a=r.address||{};
        $('eCountry').value=a.country||''; $('eState').value=a.state||''; $('eCity').value=a.city||a.town||a.county||''; $('eHood').value=a.suburb||a.neighbourhood||a.village||''; $('eMsg').textContent='Location updated. Tap Save to keep it.'; }
      catch{ $('eMsg').textContent='Coordinates captured. Fill in the place names, then tap Save.'; }
    },()=>{ $('eMsg').innerHTML='&nbsp;'; $('eErr').textContent='Location permission denied. You can type your place instead.'; },{enableHighAccuracy:true});
  },
  async saveProfile(){
    const v=id=>$(id).value.trim(), err=$('eErr'), btn=$('eSave'); err.textContent='';
    const age=Math.floor(+$('eAge').value);
    if(v('eName').length<2) return err.textContent='Please enter your full name.';
    if(!(age>=18&&age<=99)) return err.textContent='Age must be a number from 18 to 99.';
    // only fields that really changed are written
    const all={ name:v('eName').slice(0,60), age, gender:$('eGender').value, occupation:v('eJob').slice(0,60), goal:$('eGoal').value, bio:v('eBio').slice(0,300),
      country:v('eCountry'), state:v('eState'), city:v('eCity'), neighborhood:v('eHood') };
    if(editGeo){ all.lat=coarse(editGeo.lat); all.lng=coarse(editGeo.lng); }
    const data={}; for(const k in all){ if(all[k]!==(meData||{})[k]) data[k]=all[k]; }
    if(!Object.keys(data).length){ closeModal('editModal'); return toast('No changes to save'); }
    btn.disabled=true; btn.textContent='Saving…';
    try{ await updateDoc(doc(db,'users',me),data); Object.assign(meData,data); paintMe();
      if(userMap[me]) Object.assign(userMap[me],data); allUsers.forEach(u=>{ if(u.id===me) Object.assign(u,data); });
      closeModal('editModal'); toast('Profile updated'); }
    catch(e){ err.textContent=(e.message||'Could not save. Try again.').replace('Firebase: ',''); btn.disabled=false; btn.textContent='Save changes'; }
  },
  setGalFilter(k){ galFilter=k; renderMyMedia(); },
  openMyLightbox(j){ lbList=galList; lbMine=true; lbOwner=me; lbIdx=j; lbShow(); show('lightbox'); },
  openUserLightbox(uid,j,f){ const u=userMap[uid]||allUsers.find(x=>x.id===uid); if(!u)return; const all=pvMedia(u); const base=f==='photo'?all.filter(m=>m.kind!=='video'):f==='video'?all.filter(m=>m.kind==='video'):all, mx=adLb(base,j); lbList=mx.list; lbMine=false; lbOwner=uid; lbIdx=mx.idx; lbShow(); show('lightbox'); },
  lbStep(d){ if(!lbList.length)return; const from=lbIdx, st=$('lbStage'); lbIdx=(lbIdx+d+lbList.length)%lbList.length; st.scrollTo({left:lbIdx*st.clientWidth,behavior:Math.abs(lbIdx-from)>1?'auto':'smooth'}); lbActivate(); },
  async lbDelete(){ const m=lbList[lbIdx]; if(m && await delMedia(m.i)) closeLightbox(); },
  reportUser(id){ const u=allUsers.find(x=>x.id===id); reportTarget={id}; $('rpWho').textContent=u?u.name:'this user'; document.querySelectorAll('input[name="rpReason"]').forEach(i=>i.checked=false); $('rpDetails').value=''; $('rpErr').textContent=''; show('reportModal'); },
  reportCard(){ const p=deck[deckIdx]; if(!p) return toast('No profile on screen to report.'); window.reportUser(p.id); },
  openDelete(){ $('delTokens').textContent=meData?.tokens??0; $('delPass').value=''; $('delConfirm').value=''; $('delErr').textContent=''; $('delBtn').disabled=true; show('deleteModal'); }
});
(()=>{ const lb=$('lightbox'); let lastHit=0;      // viewer buttons: pointerup + click fallback, so a tap always lands
  const acts={ close:()=>closeLightbox(), del:()=>window.lbDelete(), edit:()=>window.lbEdit(), like:()=>window.mfLike(), cm:()=>window.mfToggleCm(), cmx:()=>window.mfToggleCm(false),
    gift:()=>window.mfGift(), giftx:()=>window.mfGiftClose(), prev:()=>window.lbStep(-1), next:()=>window.lbStep(1) };
  const run=(e,fromPointer)=>{ const b=e.target.closest&&e.target.closest('[data-lb]'); if(!b||!lb.contains(b)) return;
    const now=Date.now(); if(fromPointer){ if(e.pointerType==='mouse'&&e.button) return; lastHit=now; } else if(now-lastHit<700) return;
    e.preventDefault(); e.stopPropagation();
    /* The viewer hides on pointerup, but the browser still sends the tap's click afterwards, and by then the finger is over
       whatever sits beneath the viewer (the profile icon / page). Swallow that one trailing click so it cannot land there. */
    if(fromPointer&&/^(close|cmx|giftx|del)$/.test(b.dataset.lb)){ const eat=ev=>{ ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); };
      document.addEventListener('click',eat,true); setTimeout(()=>document.removeEventListener('click',eat,true),500); }
    const f=acts[b.dataset.lb]; if(f){ try{ const r=f(); if(r&&r.catch) r.catch(x=>console.warn('lightbox',x)); }catch(x){ console.warn('lightbox',x); } } };
  lb.addEventListener('pointerup',e=>run(e,true),true);
  lb.addEventListener('click',e=>run(e,false),true);
})();
(()=>{ const st=$('lbStage'); let t=null;
  st.addEventListener('scroll',()=>{ clearTimeout(t); t=setTimeout(()=>{   // swiping is native scroll-snap; this runs once it settles
    if(!st.clientWidth||$('lightbox').classList.contains('hidden')) return;
    const i=Math.round(st.scrollLeft/st.clientWidth); if(i!==lbIdx&&lbList[i]){ lbIdx=i; lbActivate(); }
  },110); },{passive:true});
  document.addEventListener('keydown',e=>{ if($('lightbox').classList.contains('hidden'))return; if(e.key==='Escape')closeLightbox(); if(e.key==='ArrowRight')window.lbStep(1); if(e.key==='ArrowLeft')window.lbStep(-1); });
})();

/* ---------- CHATS (matches) ---------- */
let chatsUnsub=null, chatDocs=[];
const delivSent=new Set(); let delivUnsub=null;
function markDelivered(docs){       // their message reached my device: one report per new message
  docs.forEach(d=>{ const m=d.data(), t=m.lastAt?.toMillis?.()||0; if(!t||!m.lastFrom||m.lastFrom===me) return;
    if((m.deliv?.[me]?.toMillis?.()||0)>=t) return; const k=d.id+':'+t; if(delivSent.has(k)) return; delivSent.add(k);
    api('/chat/receipt',{matchId:d.id,kind:'delivered'}).catch(()=>delivSent.delete(k)); });
}
function renderChats(){
  try{ stLoad(); }catch(e){ console.warn(e); }
  if(!chatsUnsub){
    chatsUnsub=onSnapshot(query(collection(db,'matches'),where('members','array-contains',me)),snap=>{ chatDocs=snap.docs; paintChats(); },e=>console.warn('chats listener',e));
  }
  paintChats();
}
/* WhatsApp-style clock: today = 11:31 PM, yesterday = Yesterday, this week = weekday, older = dd/mm/yyyy */
const msgClock=ms=>ms?new Date(ms).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}):'';
function listStamp(ms){
  if(!ms) return '';
  const d=new Date(ms), n=new Date(), day0=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime();
  const diff=Math.round((day0(n)-day0(d))/86400000);
  if(diff<=0) return msgClock(ms);
  if(diff===1) return 'Yesterday';
  if(diff<7) return d.toLocaleDateString([], {weekday:'long'});
  return d.toLocaleDateString('en-GB');
}
/* People who are online right now, as a row of avatars above the chat list (matches first, then people from Swipe/Nearby). Tap one to chat. */
let onRows=[], onKey='';
/* Matches: people you both liked (tap to chat) + people who showed interest in you (tap to see them and like back). */
function paintMatches(){
  const box=$('matchStrip'); if(!box) return;
  const matched=new Set(onRows.map(r=>r.oid));
  const fresh=onRows.filter(r=>!r.hasMsg);                       // matched, nobody has said hi yet
  const seen=new Set(), keen=[];
  nItems.filter(n=>n.type==='like'&&n.from&&!matched.has(n.from)&&visibleN(n)).sort((a,b)=>nMs(b)-nMs(a)).forEach(n=>{ if(!seen.has(n.from)){ seen.add(n.from); keen.push(n); } });
  const person=(name,photo,go,aria,soft)=>`<button type="button" class="on-it" onclick="${go}" aria-label="${aria}"><span class="on-av mt"><img src="${esc(photo)}" alt="" data-name="${esc(name)}" onerror="flImgErr(this)" draggable="false"><span class="mt-heart${soft?' soft':''}"><i class="fa-solid fa-heart"></i></span></span><span class="on-nm">${esc((name||'').split(' ')[0])}</span></button>`;
  const items=[
    ...fresh.slice(0,30).map(r=>person(r.u.name,firstPhoto(r.u),`openMatchCard('${r.id}','${r.oid}')`,'Message '+esc(r.u.name),false)),
    ...keen.slice(0,30).map(n=>{ const nm=n.fromName||userMap[n.from]?.name||'Someone'; return person(nm,nPhoto(n),`openLikeCard('${esc(n.from)}')`,'Message '+esc(nm),true); })
  ];
  const html=items.length?`<div class="on-row">${items.join('')}</div>`:'';
  box.classList.toggle('hidden',!html);
  const me_=$('matchEmpty'); if(me_) me_.classList.toggle('hidden',!!html);
  if(typeof ppFill==='function'&&ppKind==='m') setTimeout(ppFill,0);
  const bd=$('csMBadge'); if(bd){ const c=fresh.length+keen.length; bd.textContent=c>99?'99+':c; bd.classList.toggle('hidden',!c); }
  if(box._k===html) return; box._k=html; box.innerHTML=html;
}
let mcCur=null;
function openMatchCard(mid,oid){
  const u=userMap[oid]||(onRows.find(r=>r.oid===oid)||{}).u;
  if(!u) return window.openChat(mid,oid);
  mcCur={mid,oid};
  $('mcEye').textContent='It’s a match'; $('mcProf').classList.add('hidden');
  const nm=(u.name||'them').split(' ')[0];
  $('mcThem').dataset.name=u.name||''; $('mcThem').src=firstPhoto(u);
  $('mcMe').dataset.name=(meData&&meData.name)||''; $('mcMe').src=firstPhoto(meData||{});
  $('mcTitle').textContent='You and '+nm;
  $('mcSub').textContent='Say hi to '+nm+' and start the conversation.';
  $('mcInput').value=''; mcSync(); show('matchModal');
  setTimeout(()=>{ try{ $('mcInput').focus(); }catch{} },200);
}
async function openLikeCard(oid,kind){
  if(oid===me) return;
  if(blocked.has(oid)||blockedBy.has(oid)) return toast("You can't message this person.");
  { const _u=userMap[oid]; if(_u&&pvOf(_u).dnd&&!(await pvCanMessage(oid))) return; }
  const n=nItems.find(x=>x.type==='like'&&x.from===oid);
  let u=userMap[oid];
  if(!u){ try{ const sn=await getDoc(doc(db,'users',oid)); if(sn.exists()) u=userMap[oid]={id:oid,...sn.data()}; }catch(e){ console.warn('like card',e); } }
  if(!u) u={id:oid,name:(n&&n.fromName)||'Someone'};
  const mid=[me,oid].sort().join('_');
  try{
    const sn=await getDoc(doc(db,'matches',mid));
    if(!sn.exists()) await setDoc(doc(db,'matches',mid),{members:[me,oid],names:{[me]:(meData&&meData.name)||'',[oid]:u.name||''},dm:true,createdAt:serverTimestamp()});
  }catch(e){ console.error('like card',e); return openProfile(oid); }
  mcCur={mid,oid};
  const nm=(u.name||'them').split(' ')[0];
  $('mcEye').textContent=nm+(kind==='online'?' is online now':' is interested in you'); $('mcProf').classList.remove('hidden');
  $('mcThem').dataset.name=u.name||''; $('mcThem').src=(u.media&&u.media.length)?firstPhoto(u):((n&&nPhoto(n))||firstPhoto(u));
  $('mcMe').dataset.name=(meData&&meData.name)||''; $('mcMe').src=firstPhoto(meData||{});
  $('mcTitle').textContent='You and '+nm;
  $('mcSub').textContent='Say hi to '+nm+' and start the conversation.';
  $('mcInput').value=''; mcSync(); show('matchModal');
  setTimeout(()=>{ try{ $('mcInput').focus(); }catch{} },200);
}
function mcProfile(){ if(!mcCur) return; const {oid}=mcCur; closeModal('matchModal'); openProfile(oid); }
let ppKind='';
function csTab(k){
  document.querySelectorAll('#csTabs button').forEach(b=>b.classList.toggle('on',b.dataset.k===k));
  if(k==='c'){ ppKind=''; closeModal('peopleModal'); return; }
  ppKind=k; ppFill(); show('peopleModal');
}
function ppClose(){ ppKind=''; closeModal('peopleModal'); document.querySelectorAll('#csTabs button').forEach(b=>b.classList.toggle('on',b.dataset.k==='c')); }
function ppFill(){
  if(!ppKind) return;
  const m=ppKind==='m', items=m?(($('matchStrip').querySelector('.on-row')||{}).innerHTML||''):(($('onlineRow')||{}).innerHTML||'');
  $('ppTitle').textContent=m?'Matches':'Online now';
  $('ppBody').innerHTML=items.trim()?`<div class="on-row">${items}</div>`:(m?'<div class="pp-empty"><b>No matches yet</b>When you and someone like each other, they show up here.</div>':'<div class="pp-empty"><b>No one online right now</b>People who are active will appear here.</div>');
}
function mcSync(){ $('mcSend').disabled=!$('mcInput').value.trim(); }
function mcChip(b){ $('mcInput').value=b.textContent; mcSync(); $('mcInput').focus(); }
async function mcSend(){
  const t=$('mcInput').value.trim(); if(!t||!mcCur) return;
  const {mid,oid}=mcCur;
  if(blocked.has(oid)||blockedBy.has(oid)) return toast("You can't message this person.");
  if(!(await pvCanMessage(oid))) return;
  const btn=$('mcSend'); btn.disabled=true;
  try{ await api('/chat/send',{matchId:mid,text:t}); pvAccAdd(mid); closeModal('matchModal'); window.openChat(mid,oid); }
  catch(e){ console.error('match send',e); toast(e.status===429||e.status===403?e.message:'Could not send. Check your connection and try again.'); mcSync(); }
}
function mcOpenChat(){ if(!mcCur) return; const {mid,oid}=mcCur; closeModal('matchModal'); window.openChat(mid,oid); }
expose({ csTab, ppClose, openMatchCard, openLikeCard, mcProfile, mcSync, mcChip, mcSend, mcOpenChat });
function paintOnline(){
  const box=$('onlineStrip'), row=$('onlineRow'); if(!box||!row) return;
  const seen=new Set(), list=[];
  const add=u=>{ if(!u||!u.id||u.id===me||seen.has(u.id)||blocked.has(u.id)||blockedBy.has(u.id)||!online(u)) return; seen.add(u.id); list.push(u); };
  onRows.forEach(r=>add(r.u)); allUsers.forEach(add);
  list.sort((a,b)=>(b.lastSeen?.toMillis?.()||0)-(a.lastSeen?.toMillis?.()||0));
  const shown=list.slice(0,40), key=shown.map(u=>u.id+'|'+firstPhoto(u)).join(',');
  box.classList.toggle('hidden',!shown.length);
  const oe=$('onlineEmpty'); if(oe) oe.classList.toggle('hidden',!!shown.length);
  if(typeof ppFill==='function'&&ppKind==='o') setTimeout(ppFill,0);
  const ob=$('csOBadge'); if(ob){ ob.textContent=shown.length>99?'99+':shown.length; ob.classList.toggle('hidden',!shown.length); }
  if(key===onKey) return; onKey=key;            // nothing changed: leave the row (and its scroll position) alone
  const left=row.scrollLeft;
  row.innerHTML=shown.map(u=>`<button type="button" class="on-it" onclick="openLikeCard('${esc(u.id)}','online')" aria-label="Message ${esc(u.name)}"><span class="on-av"><img src="${esc(firstPhoto(u))}" alt="" data-name="${esc(u.name)}" onerror="flImgErr(this)" draggable="false"><b></b></span><span class="on-nm">${esc(String(u.name||'').split(' ')[0])}</span></button>`).join('');
  row.scrollLeft=left;
}
setInterval(()=>{ if(me&&$('tab-chats')&&!$('tab-chats').classList.contains('hidden')) paintOnline(); },60000);
const TK = n => `<svg viewBox="0 0 ${n>1?20:14} 12" width="${n>1?19:13}" height="11.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 6.5l3.6 3.6L12.5 2"/>${n>1?'<path d="M9.6 9.4l.8.7L18.5 2"/>':''}</svg>`;
const unreadCache = {};
async function paintUnread(rows){        // the number of new messages on each unread chat
  for(const r of rows.filter(x=>x.unread)){
    const key=r.id+'|'+r.ts+'|'+r.myRead;
    if(!unreadCache[key]){ try{ const q=await getDocs(query(collection(db,'matches',r.id,'messages'),orderBy('createdAt','desc'),limit(30)));
      unreadCache[key]=q.docs.map(d=>d.data()).filter(m=>m.from!==me&&(m.createdAt?.toMillis?.()||0)>r.myRead).length; }catch(e){ console.warn('unread count',e); continue; } }
    const n=unreadCache[key], el=document.querySelector(`#chatList [data-un="${r.id}"]`);
    if(el&&n){ el.textContent=n>=30?'30+':n; el.classList.add('cl-num'); el.setAttribute('aria-label',n+' new'); }
  }
}
function chatFilter(){ const q=($('chatSearch')?.value||'').trim().toLowerCase();
  document.querySelectorAll('#chatList .cl-row').forEach(el=>{ el.style.display=!q||el.textContent.toLowerCase().includes(q)?'':'none'; }); }
document.addEventListener('input',e=>{ if(e.target.id==='chatSearch') chatFilter(); });
async function paintChats(){
  const rows=[], strRows=[], myPv=pvOf(meData), useStr=!!(myPv.dnd||myPv.collapse);
  for(const d of chatDocs){
    const m=d.data(), oid=(m.members||[]).find(x=>x!==me);
    if(!oid||blocked.has(oid)||blockedBy.has(oid)) continue;
    if(m.dm && !m.lastAt) continue;                      // a DM shell nobody has written in yet
    let u=userMap[oid];
    if(!u){ try{ const s=await getDoc(doc(db,'users',oid)); if(s.exists()) u=userMap[oid]={id:oid,...s.data()}; }catch{} }
    if(!u) continue;
    const stranger=useStr&&await pvIsStrangerChat(m,d.id,oid);
    const lastMs=m.lastAt?.toMillis?.()||0, myRead=m.reads?.[me]?.toMillis?.()||0, theirRead=m.reads?.[oid]?.toMillis?.()||0, theirDeliv=Math.max(m.deliv?.[oid]?.toMillis?.()||0,theirRead);
    (stranger?strRows:rows).push({id:d.id,oid,u,last:m.lastMessage||'You matched! Say hi',ts:(lastMs||m.createdAt?.toMillis?.()||0),mineLast:m.lastFrom===me,hasMsg:!!lastMs,myRead,
      unread:!!lastMs&&m.lastFrom&&m.lastFrom!==me&&myRead<lastMs,
      tick:m.lastFrom===me&&lastMs?(theirRead>=lastMs?'read':theirDeliv>=lastMs?'delivered':'sent'):''});
  }
  rows.sort((x,y)=>y.ts-x.ts); strRows.sort((x,y)=>y.ts-x.ts);
  pvStrSet=new Set(strRows.map(r=>r.oid)); if(!strRows.length) pvStrOpen=false;
  onRows=rows; paintMatches(); paintOnline(); try{ onlWatch(rows.concat(strRows).map(r=>r.oid)); }catch{}
  const rowHTML=r=>{
    const tk=r.tick?`<span class="fl-tk ${r.tick}" style="margin:0 4px 0 0">${TK(r.tick==='sent'?1:2)}</span>`:'';
    return `<div onclick="openChat('${r.id}','${r.oid}')" class="cl-row ${r.unread?'cl-new ':''}p-3.5 flex items-center gap-3 hover:bg-gray-900/50 cursor-pointer">
    <div role="button" aria-label="View ${esc(r.u.name)}'s profile" onclick="event.stopPropagation();openPeek('${r.oid}')" class="relative w-14 h-14 flex-none rounded-full overflow-hidden border-2 border-pink-500 cursor-pointer"><img src="${esc(firstPhoto(r.u))}" class="w-full h-full object-cover"><span data-pres="${r.oid}" class="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full ring-2 ring-gray-900 ${online(r.u)?'bg-green-400':'bg-gray-500'}"></span></div>
    <div class="flex-1 min-w-0">
      <div class="cl-top"><h4 class="cl-name">${esc(r.u.name)}</h4>${r.hasMsg?`<span class="cl-time${r.unread?' unread':''}">${listStamp(r.ts)}</span>`:''}</div>
      <div class="cl-bot"><p class="cl-last${r.unread?' unread':''}">${tk}${r.mineLast?'':''}${clPrev(fmtStrip(r.last))}</p>${r.unread?`<span class="cl-dot" data-un="${r.id}" aria-label="New message"></span>`:''}</div>
    </div><button onclick="event.stopPropagation();chatMenu('${r.id}','${r.oid}')" aria-label="Chat options" class="fl-dots"><i class="fa-solid fa-ellipsis-vertical"></i></button></div>`;
  };
  const strUnread=strRows.filter(r=>r.unread).length;
  const head=pvStrOpen
    ? `<div onclick="closeStrangers()" class="cl-row p-3.5 flex items-center gap-3 cursor-pointer"><div class="w-14 h-14 flex-none rounded-full flex items-center justify-center" style="background:#fce7f3;color:#db2777"><i class="fa-solid fa-arrow-left"></i></div><div class="flex-1 min-w-0"><h4 class="cl-name">Stranger messages</h4><p class="cl-last">Back to chats</p></div></div>`
    : strRows.length ? `<div onclick="openStrangers()" class="cl-row p-3.5 flex items-center gap-3 cursor-pointer"><div class="w-14 h-14 flex-none rounded-full flex items-center justify-center" style="background:#fce7f3;color:#db2777"><i class="fa-solid fa-user-secret text-lg"></i></div><div class="flex-1 min-w-0"><div class="cl-top"><h4 class="cl-name">Stranger messages</h4></div><div class="cl-bot"><p class="cl-last${strUnread?' unread':''}">${strRows.length} ${strRows.length===1?'person':'people'} you don’t follow</p>${strUnread?'<span class="cl-dot" aria-label="New message"></span>':''}</div></div></div>` : '';
  const list=pvStrOpen?strRows:rows;
  $('chatList').innerHTML=head+(list.map(rowHTML).join('')||(pvStrOpen?'':'<p class="text-xs text-gray-400 text-center py-10">No conversations yet. Message someone from their profile.</p>'));
  chatFilter(); paintUnread(list);
}
expose({ openStrangers(){ pvStrOpen=true; paintChats(); }, closeStrangers(){ pvStrOpen=false; paintChats(); } });
/* Message ticks (your own messages in 1:1 chats): clock = sending, one grey tick = sent, two grey = delivered, two red = read. */
function tickSlot(id,m,mine){ return mine&&conv&&conv.type==='chat'&&(!m.type||m.type==='text'||m.type==='voice'||m.type==='sticker'||m.type==='media') ? `<span class="fl-tk" data-tk="${id}" aria-hidden="true"></span>` : ''; }
function paintTicks(){
  if(!conv||conv.type!=='chat') return;
  const rd=conv.reads?.[conv.oid]?.toMillis?.()||0, dl=Math.max(conv.deliv?.[conv.oid]?.toMillis?.()||0,rd);
  document.querySelectorAll('#msgs [data-tk]').forEach(el=>{
    if(el.dataset.st==='failed') return;          // a message that did not go out keeps its red retry mark
    const m=conv.msgs.get(el.dataset.tk), ts=m?.createdAt?.toMillis?.()||0;
    let st='sending', html='<i class="fa-regular fa-clock"></i>', label='Sending';
    if(ts){ if(rd>=ts){ st='read'; html=TK(2); label='Read'; }
      else if(dl>=ts){ st='delivered'; html=TK(2); label='Delivered'; }
      else { st='sent'; html=TK(1); label='Sent'; } }
    if(el.dataset.st!==st){ el.dataset.st=st; el.className='fl-tk '+st; el.innerHTML=html; el.title=label; }
  });
}
let readT=null, readLast=0;
function markChatRead(){        // I am looking at this chat: tell the server so the sender's ticks turn red
  if(!conv||conv.type!=='chat'||document.hidden) return;
  const wait=Math.max(0,readLast+2000-Date.now()); clearTimeout(readT);
  readT=setTimeout(()=>{ if(!conv||conv.type!=='chat'||document.hidden) return; readLast=Date.now(); api('/chat/receipt',{matchId:conv.matchId,kind:'read'}).catch(()=>{}); },wait);
}
document.addEventListener('visibilitychange',()=>{ if(!document.hidden) markChatRead(); });
/* Emoji-only messages show large, as in WhatsApp: one is biggest, two and three a step smaller each, four or more stay normal. */
function emoSize(t){
  const s=String(t||'').replace(/\s+/g,''); if(!s||s.length>60) return 0;
  const g=window.Intl&&Intl.Segmenter ? Array.from(new Intl.Segmenter().segment(s),x=>x.segment) : s.match(/(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*)|./gu);
  if(g.length>3||!g.every(x=>/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u.test(x)&&!/^[©®™]$/.test(x))) return 0;
  return g.length;
}
// the movement suits the emoji; it plays for a new message, and again when the emoji is tapped
const emoMove = t => /❤|💕|💖|💘|💗|💓|🥰|😍|😘/u.test(t)?'beat' : /😂|🤣|😆|😅/u.test(t)?'laugh' : /🥳|🎉|🎊|💃|🕺|🔥/u.test(t)?'party' : /👍|👏|🙏|👋|💪/u.test(t)?'wave' : /😢|😭|😞|😔/u.test(t)?'sad' : 'bounce';
function msgBody(t,ms){ const n=emoSize(t); if(!n) return lkBody(t); const fresh=!ms||Date.now()-ms<10000;
  return `<span class="fl-big fl-big${n} mv-${emoMove(t)}${fresh?' play':''}">${lkBody(t)}</span>`; }
document.addEventListener('click',e=>{ const el=e.target.closest&&e.target.closest('#msgs .fl-big'); if(!el) return; el.classList.remove('play'); void el.offsetWidth; el.classList.add('play'); });
function bubble(id,m,mine){
  if(conv&&conv.type==='chat'&&hidHas(id)) return '';
  if(m.type==='voice') return voiceRow(id,m,mine);
  if(m.type==='media') return mediaRow(id,m,mine);
  if(m.type==='sticker') return stickerRow(id,m,mine);
  if(m.type==='presence'){ const k=m.kind==='leave'?'leave':m.kind==='like'?'like':'join', t=k==='leave'?'left':k==='like'?'sent a like to the host ❤️':'joined';
    return `<div data-mid="${id}" class="rv-pr ${k}"><span><b>${esc(m.fromName||'Someone')}</b> ${t}</span></div>`; }
  if(m.type==='system') return `<div data-mid="${id}" class="text-center"><span class="inline-block text-[12px] bg-amber-500/15 text-amber-200 rounded-xl px-3 py-1.5"><i class="fa-solid fa-circle-info"></i> ${esc(m.text)}</span></div>`;
  if(conv&&conv.type==='room') return roomRow(id,m,mine);
  return `<div data-mid="${id}" class="flex items-end gap-1 ${mine?'justify-end':'justify-start'}"><div ${mine?`onclick="msgMenu('${id}')"`:''} class="max-w-[75%] px-3 py-2 rounded-2xl text-sm ${mine?'bg-pink-600 cursor-pointer':'bg-gray-800'}">${conv.type==='room'&&!mine?`<b class="text-[10px] text-pink-300 block cursor-pointer" onclick="openProfile('${esc(m.from)}')">${esc(m.fromName)}</b>`:''}${conv.type==='room'&&!mine&&conv.hostId===me?`<button class="text-[10px] text-gray-400 underline" onclick="modUser('${esc(m.from)}','${esc(m.fromName)}')">moderate</button>`:''}${m.fwd?FWD_TAG:''}${rpQuote(m)}${stQuote(m)}${msgBody(m.text,m.createdAt?.toMillis?.())}${m.edited?'<em class="fl-edited">edited</em>':''}<span class="fl-mt">${msgClock(m.createdAt?.toMillis?.())}</span></div>${!mine&&conv.type==='chat'&&!m.once?`<button type="button" class="fl-mm" onclick="msgMenu('${id}')" aria-label="Options"><i class="fa-solid fa-ellipsis-vertical"></i></button>`:''}${tickSlot(id,m,mine)}</div>`;
}
const RV_COL=[['#fce7f3','#9d174d'],['#ede9fe','#5b21b6'],['#dcfce7','#166534'],['#e0f2fe','#075985'],['#fef3c7','#92400e'],['#ffe4e6','#9f1239']];
function roomRow(id,m,mine){      // live room comment: small avatar, pink name, one tidy line of text
  const c=RV_COL[hashN(String(m.from||''))%RV_COL.length], isHost=conv&&m.from===conv.hostId, nm=m.fromName||'Guest';
  const av=`<div class="rv-cav" data-av="${esc(m.from)}" style="background:${c[0]};color:${c[1]}"${mine?'':` onclick="openPeek('${esc(m.from)}')"`}>${esc(initials(nm))}${(()=>{ const ph=m.fromPhoto||rvPhoto(m.from); if(!ph) rvFetchPhoto(m.from); return ph?`<img src="${esc(ph)}" alt="" onerror="this.remove()">`:''; })()}</div>`;
  const rep=!mine&&conv&&conv.hostId===me?`<button type="button" class="rv-rp" onclick="rvReply('${id}')" aria-label="Reply"><i class="fa-solid fa-reply"></i></button>`:'';
  const mod=!mine&&conv&&conv.hostId===me?`<button type="button" class="rv-mod" onclick="modUser('${esc(m.from)}','${esc(nm)}')" aria-label="Moderate"><i class="fa-solid fa-ellipsis"></i></button>`:'';
  return `<div data-mid="${id}" class="rv-cm${mine?' me':''}"${mine?` onclick="msgMenu('${id}')"`:''}>${av}<div class="rv-cb">${rvQuote(m)}<span class="rv-cn"${mine?'':` onclick="openPeek('${esc(m.from)}')"`}>${mine?'You':esc(nm)}</span>${isHost?'<span class="rv-host">host</span>':''}<span class="rv-ct">${msgClock(m.createdAt?.toMillis?.())}</span><span class="rv-cx"><span class="fl-mtext">${cmText(m.text)}</span>${m.edited?'<em class="fl-edited">edited</em>':''}</span></div>${mod}${rep}</div>`;
}

/* ----- live room: host reply cards, full-screen stage, host on-screen message ----- */
let rvRep=null, annSecs=10, annT=null, rvKeep=false, rvHist=[], rvSwBusy=false, rvHinted=false;
function rvQuote(m,label){      // the small "card thumbnail" that quotes the guest a reply is for
  const q=m&&m.replyTo; if(!q) return '';
  return rvQuoteCard(q.from,q.name,q.text,label);
}
function rvQuoteCard(from,name,text,label){
  const nm=name||'Guest', c=RV_COL[hashN(String(from||''))%RV_COL.length], ph=from?rvPhoto(from):'';
  return `<div class="rv-q"><span class="rv-qth" style="background:${c[0]};color:${c[1]}">${esc(initials(nm))}${ph?`<img src="${esc(ph)}" alt="" onerror="this.remove()">`:''}</span><span class="rv-qt"><b>${label?esc(label)+' ':''}${esc(nm)}</b><span>${esc(text||'')}</span></span></div>`;
}
function paintReplyBar(){
  const b=$('rvReplyBar'); if(!b) return;
  if(!rvRep){ b.classList.add('hidden'); b.innerHTML=''; return; }
  b.innerHTML=rvQuoteCard(rvRep.from,rvRep.name,rvRep.text,'Replying to')+'<button type="button" onclick="rvReplyClear()" aria-label="Cancel reply"><i class="fa-solid fa-xmark"></i></button>';
  b.classList.remove('hidden');
}
function rvReply(id){
  if(!conv||conv.type!=='room'||conv.hostId!==me) return;
  const m=conv.msgs.get(id); if(!m||!m.text||m.from===me) return;
  rvRep={id,from:m.from,name:m.fromName||'Guest',text:String(m.text).slice(0,120)};
  paintReplyBar(); $('msgInput').focus();
}
function rvReplyClear(){ rvRep=null; paintReplyBar(); }
function rvExpand(){
  if(!conv||conv.type!=='room') return;
  closeEmoji(); $('convView').classList.add('rv-full'); try{ paintHostRail(); }catch(e){}
  setTimeout(()=>{ const b=$('msgs'); if(b) b.scrollTop=b.scrollHeight; },60);
  if(rvCanSwipe()&&!rvHinted){ rvHinted=true; toast('Swipe up or down on the video to watch another live'); }
}
function hostSheetClose(){ const s=$('hostSheet'); if(s) s.classList.remove('open'); const c=$('rvCol'); if(c) c.classList.remove('on'); }
function rvColTap(){      // host in full screen: the chevron drops the control panel down; everyone else: back to the card view
  const cv=$('convView'), s=$('hostSheet');
  if(rs&&rs.isHost&&s){ const o=!s.classList.contains('open'); s.classList.toggle('open',o); $('rvCol').classList.toggle('on',o); return; }
  rvCollapse(); }
(function(){ const s=$('hostSheet'); if(!s) return;
  s.addEventListener('click',e=>{ const b=e.target.closest('button'); if(b&&!/^(Mic|Camera)$/.test(b.getAttribute('aria-label')||'')) hostSheetClose(); });
  document.addEventListener('pointerdown',e=>{ if(s.classList.contains('open')&&!s.contains(e.target)&&!e.target.closest('#rvCol')) hostSheetClose(); });
})();
function rvCollapse(){ hostSheetClose(); try{ paintHostRail(); }catch(e){} }      // there is no half screen any more: lives always stay full screen
function paintTopG(){      // top 3 gifters at the top of the live: gold, silver, bronze
  const b=$('rvTopG'), cv=$('convView'); if(!b||!cv) return; const t=(rs&&rs.top)||[];
  if(!rs||!t.length){ b.classList.add('hidden'); b.innerHTML=''; b._k=''; cv.classList.remove('tg-on'); return; }
  const cols=['#fbbf24','#cbd5e1','#d97706'], top3=t.slice(0,3).map(g=>{ const ph=g.id?rvPhoto(g.id):''; if(g.id&&!ph) rvFetchPhoto(g.id); return {n:g.name||'',ph}; }), k=JSON.stringify(top3);
  if(b._k!==k){ b._k=k; b.innerHTML=top3.map((g,i)=>`<span class="g" style="left:${6+i*18}px;--rc:${cols[i]}">${g.ph&&/^https:\/\//.test(g.ph)?`<img src="${esc(g.ph)}" alt="" onerror="this.remove()">`:esc(initials(g.n||'?'))}</span><span class="n" style="left:${26+i*18}px;--rc:${cols[i]}">${i+1}</span>`).join('')+'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0V4zM12 13v4M9 20h6"/></svg>'; }
  b.classList.remove('hidden'); cv.classList.add('tg-on');
}
function rvQuickSend(t){ const i=$('msgInput'); if(!i||!t) return; i.value=t; try{ syncComposer(); }catch(e){} window.sendMsg(); }
async function rvShare(){      // share a link that opens this live
  const w=rs; if(!w||!w.room) return; if(w.room.private) return toast('This live is private, so it cannot be shared.');
  const url=/^https?:$/.test(location.protocol)?`${location.origin}/l/${encodeURIComponent(w.id)}`:`${location.origin}${location.pathname}?live=${encodeURIComponent(w.id)}`, r=w.room, title=r.title||'a live';
  const text=w.isHost?`I am live on Heart Link: ${title}`:`Watch ${r.hostName||'this host'} live on Heart Link: ${title}`;
  if(navigator.share){ try{ await navigator.share({title:'Heart Link',text,url}); return; }catch(e){ if(e&&e.name==='AbortError') return; } }
  toast(await copyText(url)?'Link copied':'Could not share. Copy the link instead.');
}
let liveDeepDone=false;
function liveDeep(){      // someone tapped a shared live link
  if(liveDeepDone) return; liveDeepDone=true;
  const q=new URLSearchParams(location.search), id=q.get('live'); if(!id) return;
  try{ q.delete('live'); history.replaceState(null,'',location.pathname+(q.toString()?'?'+q:'')+location.hash); }catch{}
  if(!/^[A-Za-z0-9]{10,40}$/.test(id)) return;
  setTimeout(()=>{ try{ window.joinRoom(id); }catch(e){} },600);
}
function rvAsk(){ const i=$('msgInput'); if(!i) return; if(!i.value) i.value='Question: '; i.focus(); try{ syncComposer(); }catch(e){} }
/* ----- full screen: tap anywhere on the live and hearts float upward; other viewers see them too ----- */
const rnd=(a,b)=>a+Math.random()*(b-a);
const RX=[{k:'heart',n:'Love',g:'Golden Heart',e:'💖'},{k:'lion',n:'Lion',g:'Golden Lion',e:'🦁'},{k:'rose',n:'Rose',g:'Rose',e:'🌹'},{k:'ring',n:'Ring',g:'Diamond Ring',e:'💍'},{k:'cup',n:'Champion',g:'Champions Cup',e:'🏆'},{k:'crown',n:'Crown',g:'Princess',e:'👑'}];
let rvCur='heart', rvLikeBy={};
const RV_HEART='<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 55C13 42 8 28 15 19c5-6 14-5 17 3 3-8 12-9 17-3 7 9 2 23-17 36z" fill="#ef4444"/><path d="M19 24c2-4 7-4 9-1" stroke="#fff" stroke-opacity=".7" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
const rvSymHtml=k=>{ if(k==='heart') return RV_HEART; const s=RX.find(o=>o.k===k)||RX[0]; return (s.g&&gSvg(s.g))||s.e; };      // the gold gift art where we have it
function rvHeart(x,y,sym,bub){
  const L=document.getElementById('rvHearts')||(()=>{ const d=document.createElement('div'); d.id='rvHearts'; d.className='rv-hearts'; d.setAttribute('aria-hidden','true'); document.body.appendChild(d); return d; })();
  if(L.childElementCount>70) return;
  const h=document.createElement('span'), px=v=>Math.round(v)+'px';
  h.className='rv-heart'; h.innerHTML=rvSymHtml(sym||rvCur);
  if(bub){ const mi=document.getElementById('msgInput'), r=mi&&mi.getBoundingClientRect(); if(r&&r.width){ x=r.right-rnd(24,Math.min(110,Math.max(30,r.width-20))); y=r.top; } h.classList.add('rv-hb'); }      // love bubbles rise from the message bar      // the same love icon as the gift catalog's Golden Heart
  h.style.left=px(x-16); h.style.top=px(y-16);
  h.style.setProperty('--s',px(bub?rnd(17,28):rnd(24,40))); h.style.setProperty('--d',rnd(2.2,3.2).toFixed(2)+'s'); h.style.setProperty('--y',px(-rnd(300,Math.max(340,Math.min(560,y-120)))));
  h.style.setProperty('--x1',px(rnd(-34,34))); h.style.setProperty('--x2',px(rnd(-40,40))); h.style.setProperty('--x3',px(rnd(-30,30))); h.style.setProperty('--r',Math.round(rnd(-28,28))+'deg');
  h.addEventListener('animationend',()=>h.remove()); L.appendChild(h);
}
function rvBurst(n,pool){ for(let i=0;i<n;i++) setTimeout(()=>rvHeart(innerWidth-46+rnd(-16,16),innerHeight-120,pool&&pool.length?pool[Math.floor(Math.random()*pool.length)]:'heart',true),i*rnd(70,170)); }      // other people's symbols rise from the bottom-right
function rvRxPool(now,w){      // which symbols did other people send since the last update (mine already floated when I tapped)
  const pool=[], prev=w.rxPrev||{}; w.rxPrev={...(now||{})}; if(!now) return pool; const mine=w.selfRx||(w.selfRx={});
  for(const s in now){ let x=(now[s]||0)-(prev[s]||0); if(x<=0) continue; const m=Math.min(x,mine[s]||0); mine[s]=(mine[s]||0)-m; x-=m; for(let i=0;i<Math.min(x,10);i++) pool.push(s); }
  return pool; }
const rvFmt=n=>n<1000?String(n):(n<10000?(n/1000).toFixed(1).replace(/\.0$/,''):Math.round(n/1000))+'K';
function rvLikeCount(){ const el=document.getElementById('rvLikeN'); if(el) el.textContent=rs?rvFmt((rs.likes||0)+(rs.selfLikes||0)):'0'; }      // room total + my taps the server has not echoed back yet
let rvLikeN=0, rvLikeT=null;
function rvLikeSend(){ rvLikeT=null; const n=rvLikeN, by=rvLikeBy; rvLikeN=0; rvLikeBy={}; if(!rs||!n) return; api(`/rooms/${rs.id}/like`,{n,by}).catch(()=>{}); }      // the host's hearts float for viewers too; the server does not count them as likes
function rvTap(x,y,sym,bub){
  const s=RX.some(o=>o.k===sym)?sym:rvCur; rvHeart(x,y,s,bub); if(!rs) return;
  if(!rs.isHost) rs.selfLikes=Math.min((rs.selfLikes||0)+1,500);
  rvLikeN++; rvLikeBy[s]=(rvLikeBy[s]||0)+1; if(!rs.isHost){ const sx=rs.selfRx||(rs.selfRx={}); sx[s]=Math.min((sx[s]||0)+1,500); } rvLikeCount();
  if(!rvLikeT) rvLikeT=setTimeout(rvLikeSend,rs.liked?2000:150);      // the first one goes straight away so everyone sees "sent a like"
  rs.liked=true;
}
(function(){ const cv=document.getElementById('convView'); if(!cv) return; let p=null;
  const skip='button,a,input,textarea,select,[onclick],[role="button"],#composer,#roomHead,#goalBar,#pinBar,#pollBar,#roundBar,.rv-rbar,#rvNew,#guestPanel,#stageCtl';
  cv.addEventListener('pointerdown',e=>{ p=!cv.classList.contains('rv-full')||(e.pointerType==='mouse'&&e.button!==0)||e.target.closest(skip)?null:{x:e.clientX,y:e.clientY,t:Date.now(),id:e.pointerId}; });
  cv.addEventListener('pointerup',e=>{ if(!p||e.pointerId!==p.id) return; const q=p; p=null; if(Math.hypot(e.clientX-q.x,e.clientY-q.y)<12&&Date.now()-q.t<450) rvTap(e.clientX,e.clientY); });      // a swipe or a scroll is not a tap
  cv.addEventListener('pointercancel',()=>{ p=null; });
})();
(function(){ const cv=document.getElementById('convView'); if(!cv||document.getElementById('rvLike')) return;
  const b=document.createElement('button'); b.id='rvLike'; b.type='button'; b.className='rv-like'; b.setAttribute('aria-label','Send reactions'); b.setAttribute('aria-haspopup','true'); b.setAttribute('aria-expanded','false');
  const paint=init=>{ b.innerHTML=`<span class="ic">${rvSymHtml(rvCur)}</span><b id="rvLikeN">0</b>`; if(!init) rvLikeCount(); };      // not at load: the room state does not exist yet
  const tray=document.createElement('div'); tray.id='rvRx'; tray.className='rv-rx'; tray.setAttribute('role','menu'); let tm=null;
  tray.innerHTML=RX.map(o=>`<button type="button" role="menuitem" data-k="${o.k}" aria-label="${o.n}">${rvSymHtml(o.k)}</button>`).join('');
  const mark=()=>tray.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x.dataset.k===rvCur));
  const close=()=>{ clearTimeout(tm); tray.classList.remove('open'); b.setAttribute('aria-expanded','false'); }, arm=()=>{ clearTimeout(tm); tm=setTimeout(close,4500); };
  let lp=null, lpd=false;      // tap = a love bubble from the message bar; press and hold = pick another symbol
  b.addEventListener('pointerdown',()=>{ lpd=false; clearTimeout(lp); lp=setTimeout(()=>{ lpd=true; mark(); tray.classList.add('open'); b.setAttribute('aria-expanded','true'); arm(); },450); });
  ['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,()=>clearTimeout(lp)));
  b.addEventListener('click',()=>{ if(lpd){ lpd=false; return; } if(tray.classList.contains('open')) return close(); rvTap(0,0,rvCur,true); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); });
  tray.addEventListener('click',e=>{ const x=e.target.closest('button[data-k]'); if(!x) return; rvCur=x.dataset.k; mark(); paint(); rvTap(innerWidth-46+rnd(-14,14),innerHeight-130,rvCur,true); arm(); });
  document.addEventListener('pointerdown',e=>{ if(tray.classList.contains('open')&&!tray.contains(e.target)&&!b.contains(e.target)) close(); });
  paint(true); cv.appendChild(tray);
  const hd=document.getElementById('roomHead'), col=document.getElementById('rvCol'); if(hd&&col) hd.insertBefore(b,col); else cv.appendChild(b); })();
/* ----- full-screen live extras: an entry banner when someone joins, and a running gift feed whose rows count up as combos ----- */
const rvAv=(name,photo)=>`<span class="av">${photo&&/^https:\/\//.test(photo)?`<img src="${esc(photo)}" alt="" onerror="this.remove()">`:esc(initials(name))}</span>`;
const rvEnQ=[]; let rvEnBusy=false;
function rvEntry(name,uid){ const cv=$('convView'); if(!cv||!cv.classList.contains('rv-full')) return;
  if(rvEnQ.length>=3) rvEnQ.shift(); rvEnQ.push({name,uid}); if(!rvEnBusy) rvEnNext(); }
function rvEnNext(){ const box=$('rvEntry'), q=rvEnQ.shift(); if(!box||!q){ rvEnBusy=false; return; } rvEnBusy=true;
  let ph=q.uid?rvPhoto(q.uid):''; if(q.uid&&!ph) rvFetchPhoto(q.uid);
  const d=document.createElement('div'); d.className='rv-en'; d.innerHTML=`${rvAv(q.name,ph)}<span class="tx"><b>${esc(q.name||'Someone')}</b> joined the live</span>`;
  box.textContent=''; box.appendChild(d);
  setTimeout(()=>{ d.classList.add('out'); setTimeout(()=>{ d.remove(); rvEnNext(); },420); },2800); }
const rvGfRows=new Map();
function rvGfArm(key,r){ clearTimeout(r.t); r.t=setTimeout(()=>{ r.el.classList.add('out'); setTimeout(()=>{ r.el.remove(); if(rvGfRows.get(key)===r) rvGfRows.delete(key); },360); },4500); }
function rvGiftTick(m){ const box=$('rvGifts'), cv=$('convView'); if(!box||!cv||!cv.classList.contains('rv-full')||!m) return;
  const key=(m.from||'')+'|'+(m.giftName||m.emoji||''), add=Math.max(1,Math.floor(Number(m.qty))||1); let r=rvGfRows.get(key);
  if(r&&r.el.isConnected){ r.n+=add; const x=r.el.querySelector('.x'); x.textContent='x'+r.n; x.classList.remove('bump'); void x.offsetWidth; x.classList.add('bump'); rvGfArm(key,r); return; }
  let ph=m.fromPhoto||(m.from?rvPhoto(m.from):''); if(!ph&&m.from) rvFetchPhoto(m.from);
  const el=document.createElement('div'); el.className='rv-gf';
  el.innerHTML=`${rvAv(m.fromName,ph)}<span class="tx"><b>${esc(m.fromName||'Someone')}</b><span>sent ${esc(m.giftName||'a gift')}</span></span><span class="gi">${(typeof gSvg==='function'&&gSvg(m.giftName))||esc(m.emoji||'🎁')}</span><span class="x"></span>`;
  while(box.children.length>=3) box.firstElementChild.remove();
  box.appendChild(el); r={el,n:add,t:0}; rvGfRows.set(key,r); if(add>1) el.querySelector('.x').textContent='x'+add; rvGfArm(key,r); }
function rvExtrasClear(){ rvEnQ.length=0; rvEnBusy=false; rvGfRows.forEach(r=>clearTimeout(r.t)); rvGfRows.clear(); const a=$('rvEntry'), b=$('rvGifts'); if(a) a.textContent=''; if(b) b.textContent=''; }
function rvReset(){ rvExtrasClear(); if(!rvKeep){ $('convView').classList.remove('rv-full'); rvHist=[]; } rvRep=null; paintReplyBar(); }
(function(){ const st=document.getElementById('roomStage'); if(st) st.addEventListener('click',e=>{
  if(Date.now()-(window.__rvDragAt||0)<500||$('convView').classList.contains('rv-full')||e.target.closest('button,a,input,[onclick],[role="button"]')) return; rvExpand(); }); })();
function annHide(){ clearTimeout(annT); const b=$('rvBanner'); if(b){ b.classList.add('hidden'); delete b.dataset.k; } }
function paintAnnounce(a){      // the host's timed message on the video, same for everyone (uses the shared clock)
  const b=$('rvBanner'); if(!b) return; clearTimeout(annT);
  const left=a&&a.until?a.until-(Date.now()+clockSkew):0;
  if(!a||!a.text||left<=0){ annHide(); return; }
  $('rvBanTx').textContent=a.text; $('rvBanBy').textContent='Message from '+(a.by||'the host');
  $('rvBanX').classList.toggle('hidden',!(rs&&rs.isHost));
  b.classList.remove('hidden');
  if(b.dataset.k!==String(a.at)){ b.dataset.k=String(a.at); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
  const bar=$('rvBanBar'), total=Math.max(1000,(a.seconds||10)*1000);
  bar.style.transition='none'; bar.style.width=Math.min(100,left/total*100)+'%'; void bar.offsetWidth;
  bar.style.transition=`width ${left}ms linear`; bar.style.width='0%';
  annT=setTimeout(annHide,left+60);
}
function annDur(n){ annSecs=n; document.querySelectorAll('#annDur .rv-chip').forEach(b=>b.classList.toggle('on',+b.dataset.s===n)); }
function annPre(b){ $('annTx').value=b.textContent; }
function annTag(b){ const t=$('annTx'); t.value=(b.dataset.t+' '+t.value).slice(0,160); t.focus(); }
function openAnnounce(){
  if(!rs||!rs.isHost||!conv) return;
  $('annTx').value=''; $('annErr').textContent=''; annDur(10);
  const seen=new Map();
  [...conv.msgs.values()].reverse().forEach(m=>{ if(seen.size<5&&m.from&&m.from!==me&&m.fromName&&(!m.type||m.type==='text')&&!seen.has(m.from)) seen.set(m.from,m.fromName); });
  const chips=[...seen].map(([uid,nm])=>{ const u=userMap[uid]||allUsers.find(x=>x.id===uid), h=u&&u.handle; return `<button type="button" class="rv-chip" data-t="${esc(h?'@'+String(h).toLowerCase():nm)}" onclick="annTag(this)">@${esc(nm)}</button>`; });
  $('annTags').innerHTML=chips.length?chips.join(''):'<span class="rv-sub" style="margin:0">Guests who chat will show up here.</span>';
  $('annOff').classList.toggle('hidden',!(rs.room&&rs.room.announce&&rs.room.announce.until>Date.now()+clockSkew));
  show('annModal');
}
async function annPost(){
  if(!rs||!rs.isHost||!conv) return; const t=$('annTx').value.trim();
  if(!t) return $('annErr').textContent='Write the message to show.';
  try{
    try{ await api(`/rooms/${rs.id}/mod`,{action:'announce',text:t,seconds:annSecs}); }
    catch(e){
      if(/invalid action/i.test((e&&e.message)||'')){      // older server without the announce action: save it straight to the room
        const now=Date.now()+(typeof clockSkew==='number'?clockSkew:0);
        try{ await updateDoc(doc(db,'rooms',rs.id),{announce:{text:t.slice(0,160),by:(rs.room&&rs.room.hostName)||(meData&&meData.name)||'',at:now,seconds:annSecs,until:now+annSecs*1000}}); }
        catch(e2){ $('annErr').textContent='Needs the latest server.js on Render. Redeploy it and try again.'; return; }
      } else throw e;
    }
    closeModal('annModal');
    if(/(^|[^A-Za-z0-9_.@])@[A-Za-z0-9]/.test(t)){       // a tagged guest also gets the normal @mention alert
      try{ const mr=await addDoc(collection(db,conv.path),{type:'text',text:t,from:me,fromName:meData.name,createdAt:serverTimestamp()}); api(`/rooms/${conv.roomId}/mention`,{messageId:mr.id}).catch(()=>{}); }catch{}
    }
  }catch(e){ $('annErr').textContent=e.message||'Could not post. Try again.'; }
}
async function annClear(){ if(!rs||!rs.isHost) return; closeModal('annModal');
  try{ await api(`/rooms/${rs.id}/mod`,{action:'unannounce'}); }
  catch(e){
    if(/invalid action/i.test((e&&e.message)||'')){ try{ await updateDoc(doc(db,'rooms',rs.id),{announce:deleteField()}); }catch(e2){ toast('Needs the latest server.js on Render.'); } }
    else toast(e.message);
  } }

/* ----- full screen: viewers swipe up / down on the video to move to another live room ----- */
function rvCanSwipe(){ return !!(rs&&!rs.isHost&&!(rs.guests&&rs.guests.has(me))&&conv&&conv.type==='room'); }
async function rvLiveList(){       // live, free, public rooms that are not yours, most-watched first
  let list=[];
  try{ const sn=await getDocs(query(collection(db,'rooms'),where('status','==','live'),limit(30))); list=sn.docs.map(d=>({id:d.id,...d.data()})); }
  catch{ list=(feedLiveRooms||[]).concat(window.__rooms||[]); }
  const seen=new Set();
  return list.filter(r=>r&&r.id&&r.status==='live'&&!r.private&&!(r.entryFee>0)&&r.hostId!==me&&!blocked.has(r.hostId)&&!blockedBy.has(r.hostId)&&!seen.has(r.id)&&seen.add(r.id))
    .sort((a,b)=>(b.viewers||0)-(a.viewers||0));
}
async function rvGo(dir){        // dir 1 = next live (swipe up), -1 = the one before (swipe down)
  if(rvSwBusy||!rvCanSwipe()) return false; rvSwBusy=true; const cur=rs.id;
  try{
    const list=await rvLiveList(), others=list.filter(r=>r.id!==cur); let next=null;
    if(dir<0){ while(rvHist.length&&!next){ const id=rvHist.pop(); next=others.find(r=>r.id===id)||null; } }
    if(!next&&others.length){ const i=list.findIndex(r=>r.id===cur), k=i<0?(dir>0?0:list.length-1):(i+dir+list.length)%list.length; next=list[k]&&list[k].id!==cur?list[k]:others[0]; }
    if(!next){ toast('No other live rooms right now'); return false; }
    if(dir>0) rvHist.push(cur);
    rvKeep=true; await joinRoom(next.id);
    if(rs&&rs.id===next.id){ api(`/rooms/${cur}/leave`).catch(()=>{}); return true; }
    if(dir>0) rvHist.pop();
    return false;
  }finally{ rvKeep=false; rvSwBusy=false; }
}
(function(){ const st=document.getElementById('roomStage'); if(!st) return;
  let y0=0,x0=0,t0=0,drag=false,live=false,pid=null;
  const put=dy=>{ st.style.transform=`translateY(${dy}px)`; st.style.opacity=String(Math.max(.35,1-Math.abs(dy)/500)); };
  const back=anim=>{ st.style.transition=anim?'transform .22s ease,opacity .22s ease':''; st.style.transform=''; st.style.opacity=''; if(anim) setTimeout(()=>{ st.style.transition=''; },240); };
  st.addEventListener('pointerdown',e=>{ if(!rvCanSwipe()||rvSwBusy||e.target.closest('button,a,input,[onclick],[role="button"]')) return;
    live=true; drag=false; y0=e.clientY; x0=e.clientX; t0=Date.now(); pid=e.pointerId; });
  st.addEventListener('pointermove',e=>{ if(!live||e.pointerId!==pid) return; const dy=e.clientY-y0, dx=e.clientX-x0;
    if(!drag){ if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)*1.3){ drag=true; try{ st.setPointerCapture(pid); }catch{} } else return; }
    st.style.transition='none'; put(dy*.5); });
  const end=async e=>{ if(!live||e.pointerId!==pid) return; live=false; if(!drag) return; drag=false; window.__rvDragAt=Date.now();
    const dy=e.clientY-y0, v=Math.abs(dy)/Math.max(1,Date.now()-t0);
    if(Math.abs(dy)>90||(Math.abs(dy)>40&&v>.5)){
      const dir=dy<0?1:-1; st.style.transition='transform .18s ease,opacity .18s ease'; st.style.transform=`translateY(${dir>0?-70:70}px)`; st.style.opacity='0';
      const ok=await rvGo(dir); if(ok) back(false);
      if(ok&&st.animate) st.animate([{transform:`translateY(${dir>0?60:-60}px)`,opacity:0},{transform:'none',opacity:1}],{duration:240,easing:'ease-out'}); else if(!ok) back(true);
    } else back(true);
  };
  st.addEventListener('pointerup',end); st.addEventListener('pointercancel',end);
})();
expose({rvColTap,rvReply,rvReplyClear,rvExpand,rvCollapse,openAnnounce,annPost,annClear,annPre,annTag,annDur,rvToBottom,rvQuickSend,rvAsk,rvShare});
let rvNewN=0;
function rvNewReset(){ rvNewN=0; const b=document.getElementById('rvNew'); if(b) b.classList.add('hidden'); }
function rvToBottom(){ const bx=$('msgs'); bx.scrollTo({top:bx.scrollHeight,behavior:'smooth'}); rvNewReset(); }
(function(){ const bx=document.getElementById('msgs'); if(bx) bx.addEventListener('scroll',()=>{ if(bx.scrollHeight-bx.scrollTop-bx.clientHeight<60) rvNewReset(); },{passive:true}); })();
function giftLine(m){
  if(!(conv&&conv.type==='room')) return `<div class="text-center text-[11px] text-yellow-300">${ico(m.emoji)} ${esc(m.fromName)} sent ${esc(m.giftName)} (${esc(m.cost)} tokens)</div>`;
  /* live room: the gift's picture sits next to the message; tap it to replay the clip right there */
  const g=GIFTS.find(x=>x.name===m.giftName), src=GiftFX.clip(m.giftName);
  return `<div class="gl-row"><button type="button" class="gl-th"${src?` data-src="${esc(src)}" onclick="giftReplay(this)" aria-label="Replay ${esc(m.giftName)}"`:' tabindex="-1"'}>${g?gIcon(g):ico(m.emoji)}${src?'<i class="fa-solid fa-play gl-pl"></i>':''}</button><div class="gl-tx"><b>${esc(m.fromName)}</b> sent <em>${esc(m.giftName)}</em><small>${ico(m.emoji)} ${esc(m.cost)} tokens</small></div></div>`;
}
function giftReplay(btn){ try{
  if(btn._stop){ btn._stop(); return; }
  const src=btn.dataset.src; if(!src) return;
  const keep=btn.innerHTML, v=document.createElement('video'); v.className='gl-vid'; v.muted=true; v.loop=true; v.playsInline=true; v.setAttribute('playsinline',''); v.src=src;
  let t=0; const stop=()=>{ clearTimeout(t); btn._stop=null; try{ v.pause(); }catch{} if(v.parentNode===btn) btn.innerHTML=keep; };
  btn._stop=stop; btn.innerHTML=''; btn.appendChild(v); t=setTimeout(stop,10000);
  const p=v.play(); if(p&&p.catch) p.catch(stop);
}catch(e){ console.warn('gift replay',e); } }
/* ---------- GIFT BOX (private chats): every gift in this chat is kept in a small corner box instead of lines in the thread ----------
   Badge = number of gifts in the chat. Tap the box to open Received / Sent lists; Close shrinks it back. A gift that arrives live pops the box
   in (or bumps the badge) and shows "Congratulations!" for a gift you received, "Gift sent" for one you sent. */
const gb={list:[],newIds:new Set(),open:false,tab:'',timer:0};
const gbPlural=n=>n+(n===1?' gift':' gifts');
const gbName=m=>m.giftName==='a tip'?'Tip':(m.giftName||'Gift');
function gbSize(){ const p=$('gbPn'); if(p) p.style.width=gb.open?Math.min(300,($('convView').clientWidth||320)-20)+'px':'46px'; }
function gbPaint(){
  const box=$('gbox'); if(!box) return;
  const n=gb.list.length, inn=gb.list.filter(x=>!x.mine), out=gb.list.filter(x=>x.mine);
  box.classList.toggle('hidden',!n); box.classList.toggle('has-new',gb.newIds.size>0);
  if(gb.tab==='in'&&!inn.length&&out.length) gb.tab='out'; else if(gb.tab==='out'&&!out.length&&inn.length) gb.tab='in'; else if(!gb.tab) gb.tab=inn.length?'in':'out';
  const cur=gb.tab==='in'?inn:out, tot=cur.reduce((s,x)=>s+(Number(x.m.cost)||0),0), who=esc((conv&&conv.title)||'them');
  $('gbN').textContent=n;
  $('gbH').setAttribute('aria-label',gbPlural(n)+' in this chat');
  $('gbT').innerHTML=`<b>Gifts in this chat</b><small>${inn.length} received · ${out.length} sent</small>`;
  $('gbTabs').innerHTML=`<button type="button" class="${gb.tab==='in'?'on':''}" onclick="gbTab('in')">Received (${inn.length})</button><button type="button" class="${gb.tab==='out'?'on':''}" onclick="gbTab('out')">Sent (${out.length})</button>`;
  const fresh=gb.tab==='in'?cur.filter(x=>gb.newIds.has(x.id)):[], cg=$('gbCg');
  cg.classList.toggle('hidden',!fresh.length);
  if(fresh.length){ const f=fresh[fresh.length-1]; cg.innerHTML=`<b>Congratulations!</b> You received ${fresh.length===1?'a new gift':gbPlural(fresh.length)}: ${esc(gbName(f.m))} from ${esc(f.m.fromName||'someone')}.`; }
  $('gbLs').innerHTML=cur.length?cur.slice().reverse().map(x=>{
    const m=x.m, gf=GIFTS.find(q=>q.name===m.giftName), nw=gb.newIds.has(x.id);
    return `<div class="gb-row${nw?' nw':''}"><span class="gb-ic">${gf?gIcon(gf):ico(m.emoji)}</span><span class="gb-n"><b>${esc(gbName(m))}${nw?'<em>New</em>':''}</b><small>${gb.tab==='in'?'From '+esc(m.fromName||'someone'):'To '+who}${x.ts?' · '+ago(x.ts):''}</small></span><button type="button" class="gb-play" onclick="gbPlay('${esc(x.id)}')" aria-label="Play ${esc(gbName(m))} again"><i class="fa-solid fa-play"></i></button><span class="gb-tk"><i class="fa-solid fa-coins"></i> ${esc(m.cost)}</span></div>`;
  }).join(''):`<div class="gb-empty">${gb.tab==='in'?'No gifts received yet.':'You haven’t sent a gift in this chat yet.'}</div>`;
  $('gbFt').textContent=`Total ${tot} tokens ${gb.tab==='in'?'received':'sent'}`;
  gbSize();
}
function gbToggle(force){
  const want=typeof force==='boolean'?force:!gb.open; if(want===gb.open) return;
  gb.open=want; $('gbox').classList.toggle('open',want); $('gbH').setAttribute('aria-expanded',want);
  if(want){ $('gbTs').classList.remove('on'); } else { gb.newIds.clear(); gbPaint(); }
  gbSize();
}
function gbClose(){ gbToggle(false); }
function gbTab(t){ gb.tab=t; gbPaint(); }
function gbPlay(id){      // replay a gift from the box (also how a gift that arrived while you were offline is watched)
  const x=gb.list.find(q=>q.id===id); if(!x) return; const m=x.m;
  if(!GiftFX.on){ try{ GiftFX.setOn(true); }catch{} }
  giftAnim(m.emoji,{name:m.giftName,cost:m.cost,from:x.mine?'You':m.fromName,photo:m.fromPhoto});
}
function gbToast(m,mine){
  const t=$('gbTs'), n=gb.list.filter(x=>x.mine===mine).length, who=esc(mine?((conv&&conv.title)||'them'):(m.fromName||'someone'));
  t.innerHTML=mine?`<b>Gift sent</b>${esc(gbName(m))} (${esc(m.cost)} tokens) to ${who}. ${gbPlural(n)} sent so far.`:`<b>Congratulations!</b>You received ${esc(gbName(m))} (${esc(m.cost)} tokens) from ${who}. ${gbPlural(n)} received so far.`;
  t.classList.add('on'); clearTimeout(gb.timer); gb.timer=setTimeout(()=>t.classList.remove('on'),4500);
}
function gbAdd(id,m,mine,live,ts){
  if(gb.list.some(x=>x.id===id)) return;
  const wasEmpty=!gb.list.length, box=$('gbox'), bx=$('gbBx'), bd=$('gbN');
  gb.list.push({id,m,mine,ts});
  if(live){ if(!mine) gb.newIds.add(id); if(!gb.open) gb.tab=mine?'out':'in'; }
  gbPaint();
  if(!live) return;
  if(wasEmpty){ box.classList.remove('gb-pop'); void box.offsetWidth; box.classList.add('gb-pop'); }
  else { bd.classList.remove('bump'); void bd.offsetWidth; bd.classList.add('bump'); }
  bx.classList.remove('wob'); void bx.offsetWidth; bx.classList.add('wob');
  if(!gb.open) gbToast(m,mine);
}
function gbRemove(id){ const i=gb.list.findIndex(x=>x.id===id); if(i<0) return; gb.list.splice(i,1); gb.newIds.delete(id); gbPaint(); }
function gbReset(){
  gb.list=[]; gb.newIds=new Set(); gb.open=false; gb.tab=''; clearTimeout(gb.timer);
  const b=$('gbox'); if(!b) return; b.classList.add('hidden'); b.classList.remove('open','has-new','gb-pop'); $('gbTs').classList.remove('on'); $('gbH').setAttribute('aria-expanded','false'); gbSize();
}
window.addEventListener('resize',gbSize);
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&gb.open) gbClose(); });
expose({gbToggle,gbClose,gbTab,gbPlay});
function openConv(c){
  $('convView').classList.remove('cv-sheet');
  convUnsub&&convUnsub(); vnStop(); endRec(); closeViewer(); endMedia(); closeEmoji(); cancelEdit(); rvReset(); conv=c; c.msgs=new Map(); $('convTitle').textContent=c.title; $('convSub').textContent=c.sub; $('msgs').innerHTML=''; gbReset();
  { const rm=c.type==='room'; ['roomStage','roomHead','rvTop'].forEach(i=>$(i).classList.toggle('hidden',!rm)); $('convHead').classList.toggle('hidden',rm); $('convView').classList.toggle('room',rm); $('emojiBtn').classList.toggle('hidden',rm); $('attachBtn').classList.toggle('hidden',rm); $('annBtn').classList.toggle('hidden',!(rm&&c.hostId===me)); }
  { const hd=$('convTitle').parentElement, tgt=c.type==='chat'?c.oid:c.hostId;
    hd.onclick = tgt && tgt!==me ? ()=>openPeek(tgt) : null; hd.style.cursor = hd.onclick ? 'pointer' : '';
    const av=$('convAv'), cu=c.type==='chat'?(userMap[c.oid]||allUsers.find(x=>x.id===c.oid)):null;
    av.classList.toggle('hidden',!cu); av.innerHTML=cu?`<img src="${esc(firstPhoto(cu))}" alt="">`:''; av.onclick=cu?()=>openPeek(c.oid):null; }
  $('convActions').innerHTML=c.type==='chat'?`<button onclick="startCall('voice')" class="w-9 h-9 rounded-full bg-gray-800 text-green-400"><i class="fa-solid fa-phone"></i></button><button onclick="startCall('video')" class="w-9 h-9 rounded-full bg-gray-800 text-sky-400"><i class="fa-solid fa-video"></i></button><button id="secBtn" onclick="toggleChatLock()" aria-label="Secure chat" class="sec-btn w-9 h-9 rounded-full bg-gray-800 text-gray-500"><i class="fa-solid fa-shield-halved"></i></button><button onclick="chatMenu('${c.matchId}','${c.oid}')" aria-label="Chat options" class="w-9 h-9 rounded-full bg-gray-800 text-gray-500"><i class="fa-solid fa-ellipsis-vertical"></i></button>`:'';
  show('convView'); syncChatLock(c); Secure.refresh(); fcInit(c);
  emo.tab='free'; $('emoTabPrem').classList.toggle('hidden',c.type!=='chat'); syncComposer();
  let first=true;
  convUnsub=onSnapshot(c.type==='room'?query(collection(db,c.path),orderBy('createdAt','desc'),limit(150)):query(collection(db,c.path),orderBy('createdAt'),limit(200)),snap=>{
    const stick=(()=>{ const bx=$('msgs'); return bx.scrollHeight-bx.scrollTop-bx.clientHeight<160; })();   // only jump to the newest message if you are already near the bottom
    const chs=snap.docChanges(); if(c.type==='room') chs.reverse();      // the room query runs newest-first: put the changes back in time order
    chs.forEach(ch=>{
      const id=ch.doc.id; let m=ch.doc.data(); const mine=m.from===me, el=()=>$('msgs').querySelector(`[data-mid="${id}"]`);
      if(ch.type==='removed'){ c.msgs.delete(id); el()?.remove(); gbRemove(id); if(editing===id) cancelEdit(); return; }
      if(ch.type==='modified'){ if(m.type==='gift')return; { const o=c.msgs.get(id); if(o&&o.replyTo&&!m.replyTo) m={...m,replyTo:o.replyTo}; } c.msgs.set(id,m); const e=el(); if(e) e.outerHTML=bubble(id,m,mine); return; }
      const ts=m.createdAt?.toMillis?.(); if(c.clearedAt && ts && ts<=c.clearedAt) return;
      if(m.type==='presence'&&first&&(!ts||Date.now()-ts>45000)) return;      // old joins and leaves are not replayed when you walk in
      let pk=null; if(mine&&c.type==='chat'&&m.type!=='gift'){ pk=pendFind(id,m); const pi=pk&&pendInfo.get(pk); if(pi&&pi.rp&&!m.replyTo) m={...m,replyTo:pi.rp}; }      // keep the reply tag even if the saved copy came back without it
      c.msgs.set(id,m);
      if(m.type==='gift'){ if(!first && !mine && Date.now()-(ts||Date.now())<15000) giftAnim(m.emoji,{name:m.giftName,cost:m.cost,from:m.fromName,photo:m.fromPhoto});
        if(c.type==='chat') gbAdd(id,m,mine,!first&&Date.now()-(ts||Date.now())<15000,ts);      // private chat: the gift goes into the corner gift box
        else{ $('msgs').insertAdjacentHTML('beforeend',`<div data-mid="${id}">${giftLine(m)}</div>`); if(!first&&Date.now()-(ts||Date.now())<15000) rvGiftTick(m); } }
      else{ if(m.type==='sticker'&&!first&&!mine&&Date.now()-(ts||Date.now())<15000) giftAnim(m.emoji);
        { const pe=pk?pendEl(pk):null;        // my own message that was already on screen: replace it in place, never show it twice
          if(pe){ pe.outerHTML=bubble(id,m,mine); pendInfo.delete(pk); } else $('msgs').insertAdjacentHTML('beforeend',bubble(id,m,mine)); } }
      if(m.type==='presence'&&c.type==='room'&&!first&&!mine&&m.kind!=='leave'&&m.kind!=='like'&&Date.now()-(ts||Date.now())<15000) rvEntry(m.fromName,m.from);
      { const bx=$('msgs'); if(first||mine||stick) bx.scrollTop=bx.scrollHeight; if(first) rvNewReset(); else if(!mine&&!stick&&c.type==='room'&&m.type!=='presence'){ rvNewN++; $('rvNewN').textContent=rvNewN; $('rvNew').classList.remove('hidden'); } } });
    first=false; paintIce(); paintTicks();
    if(c.type==='chat' && snap.docChanges().some(ch=>ch.type==='added'&&ch.doc.data().from!==me)) markChatRead();
  });
  if(c.type==='chat'){        // the other person's delivered / read marks live on the match document
    onlWatch([c.oid]); onlPaint();
    const u1=convUnsub, u2=onSnapshot(doc(db,'matches',c.matchId),s=>{ const d=s.data()||{}; c.reads=d.reads||{}; c.deliv=d.deliv||{}; paintTicks(); },()=>{});
    convUnsub=()=>{ u1(); u2(); };
    markChatRead();
  }
}
function syncLast(){
  if(!conv||conv.type!=='chat') return;
  const arr=[...conv.msgs.values()].filter(x=>x.type!=='gift'), last=arr[arr.length-1];
  updateDoc(doc(db,'matches',conv.matchId),{lastMessage:lastLabel(last)}).catch(()=>{});
}
function cancelEdit(){ editing=null; try{ cReplyClear(); }catch{} if($('msgInput')) $('msgInput').value=''; $('editBar').classList.add('hidden'); $('sendBtn').innerHTML='<i class="fa-solid fa-paper-plane"></i>'; syncComposer(); }

/* generic sheet + confirm dialog */
function openSheet(title,items){
  sheetFns=items.map(i=>i.fn); $('actTitle').textContent=title;
  $('actList').innerHTML=items.map((it,i)=>`<button class="fl-menu-item${it.danger?' danger':''}" onclick="sheetPick(${i})"><i class="${it.icon}"></i><span>${esc(it.label)}</span></button>`).join('');
  show('actSheet');
}
function ask({title,text,ok='Confirm',danger=true,icon,cancel='Cancel',variant=''}){
  return new Promise(res=>{ $('askTitle').textContent=title; $('askIc').innerHTML=`<i class="fa-solid ${icon||(danger?'fa-triangle-exclamation':'fa-circle-question')}"></i>`; const d=$('askIc').parentNode; d.dataset.tone=danger?'bad':'info'; if(variant) d.dataset.var=variant; else delete d.dataset.var; $('askText').textContent=text; const b=$('askOk'); b.textContent=ok; const c=$('askCancel'); if(c) c.textContent=cancel;
    b.className=danger?'fl-btn-danger-solid flex-1':'fl-btn-pill !mt-0 flex-1 justify-center'; askRes=res; show('askModal'); });
}
function askOld({title,text,ok='Confirm',danger=true,icon}){      // superseded: no cancel label / variant
  return new Promise(res=>{ $('askTitle').textContent=title; $('askIc').innerHTML=`<i class="fa-solid ${icon||(danger?'fa-triangle-exclamation':'fa-circle-question')}"></i>`; $('askIc').parentNode.dataset.tone=danger?'bad':'info'; $('askText').textContent=text; const b=$('askOk'); b.textContent=ok;
    b.className=danger?'fl-btn-danger-solid flex-1':'fl-btn-pill !mt-0 flex-1 justify-center'; askRes=res; show('askModal'); });
}

/* message actions */
async function deleteMsg(id){
  if(!await ask({title:'Delete this message?',text:'It will be removed for everyone in this chat.',ok:'Delete'})) return;
  try{ const m=conv.msgs.get(id);
    if(m&&m.type==='voice') await api('/chat/voice-delete',{matchId:conv.matchId,messageId:id});   // server removes the audio file too
    else if(m&&m.type==='media') await api('/chat/media-delete',{matchId:conv.matchId,messageId:id});   // server removes the file too
    else await deleteDoc(doc(db,conv.path,id));
    conv.msgs.delete(id); syncLast(); toast('Message deleted.'); }
  catch(e){ console.error(e); toast('Could not delete the message.'); }
}

/* ---- live online / offline: watch the people I chat with so the dot and the chat header never go stale ---- */
let onlU=new Map(), onlMe='', onlT=0;
function onlText(u){ if(!u) return {t:'',on:false};
  if(pvHid(u,'online')) return {t:'',on:false};                       // they chose to hide their online status
  if(online(u)) return {t:'online',on:true};
  const ms=u.lastSeen&&u.lastSeen.toMillis?u.lastSeen.toMillis():0;
  return {t:(!pvHid(u,'seen')&&ms)?'last seen '+ago(ms):'offline',on:false}; }
function onlPaint(){
  document.querySelectorAll('[data-pres]').forEach(el=>{ const u=userMap[el.dataset.pres], on=!!u&&online(u); el.classList.toggle('bg-green-400',on); el.classList.toggle('bg-gray-500',!on); });
  if(conv&&conv.type==='chat'&&conv.oid){ const p=onlText(userMap[conv.oid]), s=$('convSub');
    if(s){ s.classList.toggle('fl-sub-on',p.on); s.innerHTML=p.on?'<span class="fl-pon"></span>online':esc(p.t); } } }
function onlWatch(ids){ if(!me) return; if(onlMe!==me){ onlU.forEach(f=>{ try{ f(); }catch{} }); onlU=new Map(); onlMe=me; }
  (ids||[]).filter(Boolean).slice(0,40).forEach(oid=>{ if(onlU.has(oid)||oid===me) return;
    onlU.set(oid,onSnapshot(doc(db,'users',oid),s=>{ if(!s.exists()) return; const d={id:oid,...s.data()}; userMap[oid]?Object.assign(userMap[oid],d):(userMap[oid]=d); clearTimeout(onlT); onlT=setTimeout(onlPaint,400); },()=>{ onlU.delete(oid); })); }); }
setInterval(()=>{ try{ onlPaint(); }catch{} },30000);          // "online" runs out by itself when someone stops using the app
if(!window.__presVis){ window.__presVis=1; let lb=0, gone=false;
  const beat=()=>{ if(!me||document.hidden||(!gone&&Date.now()-lb<20000)) return; lb=Date.now(); gone=false; updateDoc(doc(db,'users',me),{lastSeen:serverTimestamp(),away:false}).catch(()=>{}); };
  const away=()=>{ if(!me||gone) return; gone=true; updateDoc(doc(db,'users',me),{lastSeen:serverTimestamp(),away:true}).catch(()=>{}); };   // app left or closed: show offline right away (last seen = this moment)
  document.addEventListener('visibilitychange',()=>document.hidden?away():beat()); window.addEventListener('focus',beat); window.addEventListener('pagehide',away); window.addEventListener('pageshow',beat); }

/* ---- reply (tag), forward, long-press menu and "delete for me" for 1:1 chats ---- */
let cRep=null;
const FWD_TAG='<small class="fl-fwd"><i class="fa-solid fa-share"></i> Forwarded</small>';
const rqTxt=t=>String(t==null?'':t).replace(/^(?:📷|🎥|🎤|📄)\s*/u,'');      // the tag shows the word (and the picture), not a camera emoji
const msgPlain=m=>m.type==='media'?(m.caption?String(m.caption):(m.kind==='video'?'🎥 Video':m.kind==='file'?'📄 '+(m.name||'Document'):'📷 Photo')):m.type==='voice'?'Voice note':m.type==='sticker'?'Sticker '+(m.emoji||''):fmtStrip(String(m.text||''));
function rqIsVoice(q){ return !!q&&(q.kind==='voice'||String(q.text||'').replace(/^🎤\s*/u,'')==='Voice note'); }
function rqVoice(q){      // the voice note itself, as a small bubble under the name: play icon, wave, length
  let h=0; String(q.id||'').split('').forEach(c=>{ h=(h*31+c.charCodeAt(0))>>>0; });
  const bars=Array.from({length:16},(_,i)=>{ h=(h*1103515245+12345)>>>0; return `<i style="height:${28+(h>>>16)%68}%"></i>`; }).join('');
  return `<div class="fl-rq-vn"><i class="fa-solid fa-play"></i><span class="w">${bars}</span><em>${q.dur?fmtDur(q.dur):'<i class="fa-solid fa-microphone"></i>'}</em></div>`; }
function rpQuote(m){ const q=m&&m.replyTo; if(!q||!q.id||!conv||conv.type!=='chat') return '';
  const th=q.thumb&&/^https:\/\//.test(q.thumb)?`<img src="${esc(q.thumb)}" alt="" loading="lazy" onerror="this.remove()">`:'';
  return `<div class="fl-rq${th?' fl-rq-th':''}" onclick="event.stopPropagation();rpJump('${esc(q.id)}')">${th?'<div>':''}<b>${q.from===me?'You':esc(q.name||'Message')}</b>${rqIsVoice(q)?rqVoice(q):`<span>${esc(rqTxt(q.text))}</span>`}${th?'</div>'+th:''}</div>`; }
function stQuote(m){ const q=m&&m.statusRe; if(!q||!conv||conv.type!=='chat') return '';
  const t=q.text||(q.kind==='video'?'Video':q.kind==='image'?'Photo':'Status'), th=q.url&&/^https:\/\//.test(q.url)?`<img src="${esc(q.url)}" alt="" loading="lazy">`:'';
  const own=m.from===me?(conv.oid||''):me;      // a reply I sent is on the other person's status; a reply I received is on mine
  return `<div class="fl-rq fl-rq-st" onclick="event.stopPropagation();stFromChat('${esc(q.id)}','${esc(own)}')" role="button" aria-label="Open status"><div><b><i class="fa-solid fa-circle-notch"></i> Status</b><span>${esc(t)}</span></div>${th}</div>`; }
function rpJump(id){ const e=$('msgs')&&$('msgs').querySelector(`[data-mid="${id}"]`); if(!e) return toast('That message is no longer here.');
  e.scrollIntoView({block:'center',behavior:'smooth'}); e.classList.remove('fl-flash'); void e.offsetWidth; e.classList.add('fl-flash'); setTimeout(()=>e.classList.remove('fl-flash'),1600); }
function cReplyPaint(){ const b=$('cReplyBar'); if(!b) return;
  if(!cRep){ b.classList.add('hidden'); b.innerHTML=''; try{ syncComposer(); }catch{} return; }      // v-share: mic comes back when the tag is cleared
  const th=cRep.thumb&&/^https:\/\//.test(cRep.thumb)?`<img src="${esc(cRep.thumb)}" alt="" onerror="this.remove()">`:'';
  b.innerHTML=`<div><b>Replying to ${cRep.from===me?'yourself':esc(cRep.name||'message')}</b>${rqIsVoice(cRep)?rqVoice(cRep):`<span>${esc(rqTxt(cRep.text))}</span>`}</div>${th}<button type="button" onclick="cReplyClear()" aria-label="Cancel reply"><i class="fa-solid fa-xmark"></i></button>`;
  b.classList.remove('hidden'); try{ syncComposer(); }catch{} }
function cReplyClear(){ cRep=null; cReplyPaint(); }
/* ---- instant send: pending messages stay on screen with a clock until the server confirms; failed ones can be tapped to retry ---- */
const pendSend=new Map(), pendInfo=new Map();      // pendInfo keeps each instant bubble until the saved copy has replaced it
function pendFind(id,m){
  if(m.cid&&pendEl(m.cid)) return m.cid;
  for(const [k,p] of pendInfo){ if(!pendEl(k)){ pendInfo.delete(k); continue; }
    if(p.sid?p.sid===id:(p.matchId===(conv&&conv.matchId)&&p.text===m.text&&(!m.type||m.type==='text'))) return k; }
  return null; }
function pendEl(cid){ return $('msgs')&&$('msgs').querySelector(`[data-mid="p_${cid}"]`); }
async function pendPost(p){
  const tk=pendEl(p.cid)?.querySelector('[data-tk]');
  if(tk){ tk.className='fl-tk'; tk.dataset.st='sending'; tk.innerHTML='<i class="fa-regular fa-clock"></i>'; tk.title='Sending'; }
  try{ const r=await api('/chat/send',{matchId:p.matchId,text:p.text,cid:p.cid,...(p.rp?{replyTo:p.rp}:{})}); pvAccAdd(p.matchId); pendSend.delete(p.cid);
    if(r&&r.id){ p.sid=r.id; const pe=pendEl(p.cid), real=$('msgs')&&$('msgs').querySelector(`[data-mid="${r.id}"]`);
      if(pe&&real&&conv&&conv.msgs.get(r.id)){ const mm=conv.msgs.get(r.id); if(p.rp&&!mm.replyTo) mm.replyTo=p.rp; real.outerHTML=bubble(r.id,mm,true); pe.remove(); pendInfo.delete(p.cid); paintTicks(); } } }
  catch(e){ console.error('send',e);
    if(e&&(e.status===429||e.status===403)){            // refused for good: take the bubble back and give the text to the box
      pendSend.delete(p.cid); pendInfo.delete(p.cid); pendEl(p.cid)?.remove();
      if(p.rp&&!cRep){ cRep=p.rp; cReplyPaint(); } if(!$('msgInput').value){ $('msgInput').value=p.text; syncComposer(); }
      toast(e.message||'Could not send.'); return; }
    const el=pendEl(p.cid), t2=el&&el.querySelector('[data-tk]');          // connection problem: keep the bubble, tap it to try again
    if(t2){ t2.className='fl-tk failed'; t2.dataset.st='failed'; t2.style.color='#dc2626'; t2.innerHTML='<i class="fa-solid fa-circle-exclamation"></i>'; t2.title='Not sent. Tap to retry'; }
    if(el){ el.style.cursor='pointer'; el.onclick=()=>{ el.onclick=null; el.style.cursor=''; if(t2) t2.style.color=''; pendPost(p); }; }
    toast('Not sent. Tap the message to try again.'); }
}
/* ---- text formatting, link recognition, smart paste and the formatting menu for 1:1 chats ---- */
const URL_RE=/(^|[\s(\[{])((?:https?:\/\/|www\.)[^\s<>"']+|(?:[a-z0-9-]+\.)*(?:youtu\.be|youtube\.com|wa\.me|whatsapp\.com|instagram\.com|instagr\.am|facebook\.com|fb\.watch|fb\.me|fb\.com|docs\.google\.com|drive\.google\.com)\/[^\s<>"']*)/gi;
const lkSplit=raw=>{ let url=String(raw), tail=''; for(;;){ const c=url.slice(-1); if(!c) break;
  if('.,!?;:\'"'.includes(c)||(c===')'&&(url.match(/\(/g)||[]).length<(url.match(/\)/g)||[]).length)||(c===']'&&!url.includes('['))||c==='}'){ tail=c+tail; url=url.slice(0,-1); } else break; }
  return {url,tail}; };
function lkHref(u){ let s=String(u).trim(); if(!/^https?:\/\//i.test(s)) s='https://'+s;
  try{ const x=new URL(s); if(!/^https?:$/.test(x.protocol)||!x.hostname.includes('.')) return ''; return x.href; }catch{ return ''; } }
const LK_DOC={pdf:['PDF document','fa-solid fa-file-pdf','#dc2626'],doc:['Word document','fa-solid fa-file-word','#2563eb'],docx:['Word document','fa-solid fa-file-word','#2563eb'],
  xls:['Excel spreadsheet','fa-solid fa-file-excel','#16a34a'],xlsx:['Excel spreadsheet','fa-solid fa-file-excel','#16a34a'],csv:['CSV file','fa-solid fa-file-csv','#16a34a'],
  ppt:['PowerPoint','fa-solid fa-file-powerpoint','#ea580c'],pptx:['PowerPoint','fa-solid fa-file-powerpoint','#ea580c'],txt:['Text file','fa-solid fa-file-lines','#6b7280'],
  zip:['Archive','fa-solid fa-file-zipper','#a16207'],rar:['Archive','fa-solid fa-file-zipper','#a16207'],'7z':['Archive','fa-solid fa-file-zipper','#a16207']};
/* Our own media share links (/v/image/... and /v/video/...): never shown as a long address. They become a thumbnail card, the caption stays as text. */
const MEDIA_URL_G=/https?:\/\/[^\s<>"']+?\/v\/(?:image|video)\/flc-[^\s<>"']+/gi, MEDIA_LINK=/^https?:\/\/[^\/?#]+\/v\/(image|video)\/(flc-[^?#]+)$/i;
function lkMedia(href){ const m=MEDIA_LINK.exec(String(href||'')); if(!m) return null; try{ const k=m[1].toLowerCase(); return {kind:k,thumb:new URL(href).origin+'/vt/'+k+'/'+m[2]}; }catch{ return null; } }
const lkNoMedia=t=>String(t==null?'':t).replace(MEDIA_URL_G,'').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
function lkInfo(href){
  const mm=lkMedia(href); if(mm) return {card:true,kind:'media',media:mm.kind,title:mm.kind==='video'?'Video':'Photo',sub:mm.kind==='video'?'Tap to watch':'Tap to view',icon:mm.kind==='video'?'fa-solid fa-video':'fa-solid fa-image',color:'#db2777',thumb:mm.thumb};
  let x; try{ x=new URL(href); }catch{ return {card:false}; }
  const h=x.hostname.toLowerCase().replace(/^(www|m|mobile|web|l|lm|touch|music)\./,''), p=x.pathname.replace(/\/+$/,''), seg=p.split('/').filter(Boolean), q=x.searchParams;
  const sub=(h+(p&&p!=='/'?p:'')).slice(0,60);
  const YT=/^[A-Za-z0-9_-]{11}$/;
  if(h==='youtu.be'||h==='youtube.com'||h==='youtube-nocookie.com'){
    let id='', title='YouTube video';
    if(h==='youtu.be') id=seg[0]||''; else if(p==='/watch') id=q.get('v')||''; else if(['shorts','live','embed','v'].includes(seg[0])) id=seg[1]||'';
    if(seg[0]==='shorts') title='YouTube Short'; else if(seg[0]==='live') title='YouTube live stream';
    if(YT.test(id)) return {card:true,kind:'youtube',title,sub,icon:'fa-brands fa-youtube',color:'#ff0000',thumb:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'};
    if(p==='/playlist'||q.get('list')) return {card:true,kind:'youtube',title:'YouTube playlist',sub,icon:'fa-brands fa-youtube',color:'#ff0000'};
    if(seg[0]&&(seg[0][0]==='@'||['channel','c','user'].includes(seg[0]))) return {card:true,kind:'youtube',title:'YouTube channel',sub,icon:'fa-brands fa-youtube',color:'#ff0000'};
    return {card:true,kind:'youtube',title:'YouTube',sub,icon:'fa-brands fa-youtube',color:'#ff0000'};
  }
  if(h==='wa.me'||h==='api.whatsapp.com'||h==='whatsapp.com'||h==='chat.whatsapp.com'){
    if(h==='chat.whatsapp.com') return {card:true,kind:'whatsapp',title:'WhatsApp group invite',sub:'Tap to join the group',icon:'fa-brands fa-whatsapp',color:'#25d366'};
    if(seg[0]==='channel') return {card:true,kind:'whatsapp',title:'WhatsApp channel',sub:'Tap to open',icon:'fa-brands fa-whatsapp',color:'#25d366'};
    const num=(h==='wa.me'?seg[0]:q.get('phone')||'').replace(/\D/g,'');
    return {card:true,kind:'whatsapp',title:'WhatsApp chat',sub:num.length>=7?'+'+num:'Tap to open the chat',icon:'fa-brands fa-whatsapp',color:'#25d366'};
  }
  if(h==='instagram.com'||h==='instagr.am'){
    const t=seg[0], u=seg[0]&&!['p','reel','reels','tv','stories','explore','accounts','direct'].includes(seg[0])?seg[0]:'';
    const mk=title=>({card:true,kind:'instagram',title,sub,icon:'fa-brands fa-instagram',color:'#d62976'});
    if(t==='p') return mk('Instagram post'); if(t==='reel'||t==='reels') return mk('Instagram reel'); if(t==='tv') return mk('Instagram video');
    if(t==='stories') return mk('Instagram story'+(seg[1]?' · @'+seg[1]:'')); if(u) return mk('Instagram profile · @'+u); return mk('Instagram');
  }
  if(['facebook.com','fb.com','fb.watch','fb.me','fb.gg'].includes(h)){
    const mk=title=>({card:true,kind:'facebook',title,sub,icon:'fa-brands fa-facebook-f',color:'#1877f2'}), s0=seg[0]||'';
    if(h==='fb.watch'||s0==='watch'||s0==='reel'||s0==='reels'||p.includes('/videos/')) return mk('Facebook video');
    if(s0==='groups') return mk('Facebook group'); if(s0==='marketplace') return mk('Facebook Marketplace'); if(s0==='events') return mk('Facebook event');
    if(s0==='share'||p.includes('/posts/')||p==='/story.php'||p==='/permalink.php'||s0==='photo'||s0==='photos') return mk('Facebook post');
    if(s0==='profile.php'||s0) return mk('Facebook page or profile'); return mk('Facebook');
  }
  if(h==='docs.google.com'){ const k=seg[0], mk=(t,i,c)=>({card:true,kind:'doc',title:t,sub:h,icon:i,color:c});
    if(k==='document') return mk('Google Doc','fa-solid fa-file-lines','#4285f4'); if(k==='spreadsheets') return mk('Google Sheet','fa-solid fa-file-excel','#0f9d58');
    if(k==='presentation') return mk('Google Slides','fa-solid fa-file-powerpoint','#f59e0b'); if(k==='forms') return mk('Google Form','fa-solid fa-clipboard-list','#7e57c2'); }
  if(h==='drive.google.com') return {card:true,kind:'doc',title:seg[0]==='drive'||seg[0]==='folders'?'Google Drive folder':'Google Drive file',sub:h,icon:'fa-brands fa-google-drive',color:'#1fa463'};
  const ext=((seg[seg.length-1]||'').split('.').pop()||'').toLowerCase();
  if(seg.length&&/\./.test(seg[seg.length-1])&&LK_DOC[ext]){ let nm=seg[seg.length-1]; try{ nm=decodeURIComponent(nm); }catch{}
    const d=LK_DOC[ext]; return {card:true,kind:'doc',title:nm.slice(0,80),sub:d[0]+' · '+h,icon:d[1],color:d[2]}; }
  return {card:false};
}
function lkFind(t){
  const clean=String(t==null?'':t).replace(/```[\s\S]*?```|`[^`\n]*`/g,' '), out=[];
  for(const m of clean.matchAll(URL_RE)){ const L=lkSplit(m[2]), href=lkHref(L.url); if(!href) continue; out.push({href,raw:L.url,info:lkInfo(href)}); }
  return out;
}
function lkCard(info,href,draft){
  if(info.kind==='media'){
    const vid=info.media==='video', thumb=`<span class="fm"><i class="${info.icon} ph" aria-hidden="true"></i><img src="${esc(info.thumb)}" alt="" loading="lazy" onerror="this.style.display='none'">${vid?'<span class="pl"><i class="fa-solid fa-play" aria-hidden="true"></i></span>':''}</span>`,
      tx=`<span class="tx"><b><i class="${info.icon}" aria-hidden="true"></i> ${esc(info.title)}</b><small>${esc(info.sub)}</small></span>`;
    if(draft) return `<div class="fl-lc fl-lm">${thumb}<div class="lr">${tx}</div></div>`;
    return `<div class="fl-lc fl-lm"><a class="mo" href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow" onclick="event.stopPropagation()" aria-label="Open ${esc(info.title.toLowerCase())}">${thumb}</a><div class="lr"><a class="mo" href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow" onclick="event.stopPropagation()" tabindex="-1">${tx}</a></div><div class="ac"><button type="button" class="cl sh" data-url="${esc(href)}" data-kind="${esc(info.media)}" onclick="event.stopPropagation();lkShare(this)" aria-label="Share ${esc(info.title.toLowerCase())}"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i><span>Share</span></button><button type="button" class="cl" data-url="${esc(href)}" onclick="event.stopPropagation();lkCopy(this)" aria-label="Copy link"><i class="fa-regular fa-copy" aria-hidden="true"></i><span>Copy link</span></button></div></div>`;
  }
  const media=info.thumb?`<img class="th" src="${esc(info.thumb)}" alt="" loading="lazy" onerror="this.style.display='none'">`:`<span class="ic" style="background:${info.color}"><i class="${info.icon}" aria-hidden="true"></i></span>`;
  const body=`${media}<span class="tx"><b>${esc(info.title)}</b><small>${esc(info.sub)}</small></span>`;
  return draft?`<div class="fl-lc">${body}</div>`:`<a class="fl-lc" href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow" onclick="event.stopPropagation()">${body}</a>`;
}
function lkCards(t,only){ const seen=new Set(); let h=''; for(const x of lkFind(t)){ if(!x.info.card||seen.has(x.href)) continue; const isM=x.info.kind==='media'; if((only==='media'&&!isM)||(only==='rest'&&isM)) continue; seen.add(x.href); h+=lkCard(x.info,x.href,false); if(seen.size>=2) break; } return h; }
function lkCopy(btn){ const u=btn.dataset.url||'', lab=btn.querySelector('span'), ic=btn.querySelector('i');
  const done=()=>{ btn.classList.add('ok'); if(lab) lab.textContent='Copied'; if(ic) ic.className='fa-solid fa-check'; try{ toast('Link copied'); }catch{}
    clearTimeout(btn._t); btn._t=setTimeout(()=>{ btn.classList.remove('ok'); if(lab) lab.textContent='Copy link'; if(ic) ic.className='fa-regular fa-copy'; },1800); };
  const old=()=>{ try{ const ta=document.createElement('textarea'); ta.value=u; ta.setAttribute('readonly',''); ta.style.cssText='position:fixed;opacity:0;top:0;left:0'; document.body.appendChild(ta); ta.select(); const ok=document.execCommand('copy'); ta.remove(); if(ok) return done(); }catch{} try{ window.fcCopy&&window.fcCopy(u,'Copy this link'); }catch{} };
  try{ if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(done,old); else old(); }catch{ old(); } }
function lkShare(btn){      // share sheet: WhatsApp and other apps, plus copy link
  const u=btn.dataset.url||'', k=btn.dataset.kind==='video'?'video':'photo', txt='Check out this '+k+' on Heart Link';
  const t=encodeURIComponent(txt), e=encodeURIComponent(u), all=encodeURIComponent(txt+' '+u), go=l=>()=>{ window.open(l,'_blank','noopener'); };
  const items=[
    {icon:'fa-brands fa-whatsapp',label:'WhatsApp',fn:go('https://wa.me/?text='+all)},
    {icon:'fa-brands fa-facebook',label:'Facebook',fn:go('https://www.facebook.com/sharer/sharer.php?u='+e)},
    {icon:'fa-brands fa-telegram',label:'Telegram',fn:go('https://t.me/share/url?url='+e+'&text='+t)},
    {icon:'fa-brands fa-twitter',label:'X (Twitter)',fn:go('https://twitter.com/intent/tweet?text='+all)},
    {icon:'fa-regular fa-envelope',label:'Email',fn:()=>{ location.href='mailto:?subject='+t+'&body='+all; }},
    {icon:'fa-regular fa-comment',label:'Text message',fn:()=>{ location.href='sms:?&body='+all; }},
    {icon:'fa-regular fa-copy',label:'Copy link',fn:async()=>toast(await copyText(u)?'Link copied':'Could not copy.')}];
  if(navigator.share) items.push({icon:'fa-solid fa-ellipsis',label:'More apps…',fn:async()=>{ try{ await navigator.share({title:'Heart Link',text:txt,url:u}); }catch{} }});
  openSheet('Share this '+k,items);
}
function lkBody(t){ const tx=fmtText(t); return lkCards(t,'media')+(tx.trim()?`<span class="fl-mtext">${tx}</span>`:'')+lkCards(t,'rest'); }      // thumbnail card first, then the caption, then other link cards
const FM_B=/(^|[\s>(\[{;"“‘'—-])\*([^\s*](?:[^\n*]*[^\s*])?)\*(?=$|[\s<&.,!?;:)\]}-])/g,
      FM_I=/(^|[\s>(\[{;"“‘'—-])_([^\s_](?:[^\n_]*[^\s_])?)_(?=$|[\s<&.,!?;:)\]}-])/g,
      FM_S=/(^|[\s>(\[{;"“‘'—-])~([^\s~](?:[^\n~]*[^\s~])?)~(?=$|[\s<&.,!?;:)\]}-])/g;
function fmtText(t){
  t=String(t==null?'':t).replace(/[\u0001\u0002]/g,'');
  const keep=[], put=h=>{ keep.push(h); return '\u0001'+(keep.length-1)+'\u0002'; };
  t=t.replace(/```([\s\S]+?)```/g,(m,c)=>put('<span class="fl-pre">'+esc(c.replace(/^\n+|\n+$/g,''))+'</span>'));
  t=t.replace(/`([^`\n]+)`/g,(m,c)=>put('<code>'+esc(c)+'</code>'));
  let hadMedia=false;
  t=t.replace(URL_RE,(m,pre,raw)=>{ const L=lkSplit(raw), h=lkHref(L.url); if(!h) return m;
    if(lkMedia(h)){ hadMedia=true; return pre; }      // shown as a thumbnail card instead of the long address
    return pre+put('<a class="fl-url" href="'+esc(h)+'" target="_blank" rel="noopener noreferrer nofollow" onclick="event.stopPropagation()">'+esc(L.url.length>70?L.url.slice(0,67)+'…':L.url)+'</a>')+L.tail; });
  if(hadMedia) t=t.replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').replace(/^\s+|\s+$/g,'');
  let h=esc(t).replace(FM_B,'$1<strong>$2</strong>').replace(FM_I,'$1<em>$2</em>').replace(FM_S,'$1<s>$2</s>');
  h=h.replace(MN_RE,(m,pre,hd)=>hd.toLowerCase()==='all'?`${pre}<span class="mn-all">@${hd}</span>`:`${pre}<a class="mn" role="button" data-mn="${hd.toLowerCase()}">@${hd}</a>`);
  const items=[]; let q=[];
  const flush=()=>{ if(q.length){ items.push({bq:1,h:'<span class="fl-bq">'+q.join('<br>')+'</span>'}); q=[]; } };
  h.split('\n').forEach(l=>{ const m=l.match(/^&gt;\s?(.*)$/); if(m){ q.push(m[1]); return; } flush(); items.push({bq:0,h:l.replace(/^(\s*)[-*]\s+(?=\S)/,'$1• ')}); });
  flush();
  h=items.map((it,i)=>it.h+(i<items.length-1&&!it.bq&&!items[i+1].bq?'<br>':'')).join('');
  return h.replace(/\u0001(\d+)\u0002/g,(m,i)=>keep[+i]||'');
}
const CL_SVG = {
  '📷': '<svg class="cl-ic" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M9 4h6l1.4 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.6z" fill="#db2777"/><path d="M2 9h20v1.2H2z" fill="#fbcfe8" opacity=".5"/><circle cx="12" cy="13.2" r="4.7" fill="#fdf2f8"/><circle cx="12" cy="13.2" r="3.1" fill="#831843"/><circle cx="13.1" cy="12" r=".95" fill="#fbcfe8"/></svg>',
  '🎥': '<svg class="cl-ic" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><rect x="2" y="6" width="14" height="12" rx="3" fill="#db2777"/><path d="M17.5 10.4l4.5-2.9v9l-4.5-2.9z" fill="#831843"/><circle cx="6.4" cy="10" r="1.1" fill="#fbcfe8"/></svg>',
  '🔒': '<svg class="cl-ic" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M7.5 10V7.5a4.5 4.5 0 0 1 9 0V10" fill="none" stroke="#831843" stroke-width="2.2" stroke-linecap="round"/><rect x="4.5" y="10" width="15" height="11" rx="2.6" fill="#db2777"/><circle cx="12" cy="15" r="1.7" fill="#fdf2f8"/><rect x="11.2" y="15.5" width="1.6" height="3" rx=".8" fill="#fdf2f8"/></svg>'
};
function clPrev(t){      // chat-list preview: the lock / photo / video emoji become brand-pink vector icons, everything else keeps the usual icon treatment
  let s = String(t == null ? '' : t).replace(/\uFE0F/g, ''), out = '', m;
  while ((m = /^(🔒|📷|🎥)\s*/u.exec(s))) { out += CL_SVG[m[1]]; s = s.slice(m[0].length); }
  return out + rich(s);
}
function fmtStrip(t){ let kind='', s=String(t==null?'':t).replace(MEDIA_URL_G,(u)=>{ kind=/\/v\/video\//i.test(u)?'video':'image'; return ' '; }).replace(/```([\s\S]*?)```/g,'$1').replace(/`([^`\n]+)`/g,'$1');
  for(let i=0;i<2;i++) s=s.replace(/(^|[\s(\[{>])([*_~])([^\s*_~](?:[^\n*_~]*[^\s*_~])?)\2(?=$|[\s.,!?;:)\]}])/g,'$1$3');
  s=s.replace(/^\s*>\s?/gm,'').replace(/^(\s*)[-*]\s+/gm,'$1• ').replace(/\s*\n+\s*/g,' ').trim(); return s||(kind==='video'?'🎥 Video':kind?'📷 Photo':''); }
/* pasted links lose their tracking tails (utm_*, fbclid, igsh, si ...) */
function lkClean(text){
  return String(text).replace(URL_RE,(m,pre,raw)=>{ const L=lkSplit(raw); if(!/^https?:\/\//i.test(L.url)) return m;
    try{ const x=new URL(L.url), host=x.hostname.replace(/^www\./,''), yt=/(^|\.)(youtube\.com|youtu\.be)$/.test(host); let ch=false;
      [...x.searchParams.keys()].forEach(k=>{ if(/^utm_/i.test(k)||['fbclid','igsh','igshid','gclid','mibextid','mc_cid','mc_eid'].includes(k)||(yt&&(k==='si'||k==='feature'))){ x.searchParams.delete(k); ch=true; } });
      if(!ch) return m; return pre+x.href.replace(/\?$/,'')+L.tail; }catch{ return m; } });
}
/* rich text from a web page or document becomes WhatsApp-style marks: *bold* _italic_ ~strike~ `code` > quote, bullets, line breaks */
function htmlToWa(html){
  let doc; try{ doc=new DOMParser().parseFromString(html,'text/html'); }catch{ return null; }
  const SKIP=new Set(['script','style','meta','link','head','title','svg','img','video','audio','iframe','button','input','select','textarea','noscript']);
  const mark=(m,s)=>s.split('\n').map(l=>l.trim()?l.match(/^\s*/)[0]+m+l.trim()+m+l.match(/\s*$/)[0]:l).join('\n');
  function walk(n,st){
    if(n.nodeType===3) return st.pre?n.nodeValue:n.nodeValue.replace(/\s+/g,' ');
    if(n.nodeType!==1) return '';
    const tag=n.tagName.toLowerCase(); if(SKIP.has(tag)) return '';
    const sty=n.style||{}, fw=String(sty.fontWeight||''), bold=!st.b&&(((tag==='b'||tag==='strong')&&!/^(normal|400)$/.test(fw))||/^(bold|[6-9]00)$/.test(fw)||/^h[1-6]$/.test(tag)),
      ital=!st.i&&(tag==='i'||tag==='em'||sty.fontStyle==='italic'), strike=!st.s&&(tag==='s'||tag==='strike'||tag==='del'||/line-through/.test(sty.textDecorationLine||sty.textDecoration||'')),
      s2={...st,b:st.b||bold,i:st.i||ital,s:st.s||strike,pre:st.pre||tag==='pre'};
    let ol=0; const kids=()=>Array.from(n.childNodes).map(c=>{ if(tag==='ol'&&c.nodeType===1&&c.tagName.toLowerCase()==='li') ol++; return walk(c,{...s2,n:ol}); }).join('');
    if(tag==='br') return '\n';
    let o;
    if(tag==='pre'){ const c=kids().replace(/^\n+|\n+$/g,''); return c.trim()?'\n```\n'+c+'\n```\n':''; }
    if(tag==='code'&&!st.pre){ const c=kids(); return c.trim()?'`'+c.trim()+'`':c; }
    if(tag==='a'){ const href=n.getAttribute('href')||'', c=kids().trim(); if(!/^https?:\/\//i.test(href)) return c; return (!c||c===href||c.replace(/^https?:\/\//,'')===href.replace(/^https?:\/\//,''))?href:c+' ('+href+')'; }
    o=kids();
    if(strike) o=mark('~',o); if(ital) o=mark('_',o); if(bold) o=mark('*',o);
    if(tag==='li') return '\n'+(st.n?st.n+'. ':'• ')+o.trim()+'\n';
    if(tag==='blockquote') return '\n'+o.trim().split('\n').map(l=>'> '+l).join('\n')+'\n';
    if(tag==='p') return '\n\n'+o.trim()+'\n\n';
    if(/^(div|section|article|header|footer|h[1-6]|ul|ol|tr|table|figure)$/.test(tag)) return '\n'+o+'\n';
    if(tag==='td'||tag==='th') return o+' ';
    return o;
  }
  const out=walk(doc.body,{b:false,i:false,s:false,pre:false});
  return out.replace(/[ \t]+\n/g,'\n').replace(/\n[ \t]+/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}
let lkOff='';
function lkDraft(){
  const box=$('lkPrev'), ta=$('msgInput'); if(!box) return;
  const x=(conv&&conv.type==='chat'&&!editing&&ta)?lkFind(ta.value).find(l=>l.info.card&&l.href!==lkOff):null;
  if(!x){ box.classList.add('hidden'); box.innerHTML=''; return; }
  box.innerHTML=lkCard(x.info,x.href,true)+'<button type="button" class="fl-lkx" aria-label="Remove preview"><i class="fa-solid fa-xmark"></i></button>';
  box.dataset.h=x.href; box.classList.remove('hidden');
}
function fmtSync(){
  const ta=$('msgInput'); if(!ta) return;
  ta.style.height=''; if(ta.value){ ta.style.height='auto'; ta.style.height=Math.min(ta.scrollHeight+(ta.offsetHeight-ta.clientHeight),140)+'px'; }
  const b=$('fmtBtn'); if(b) b.classList.toggle('hidden',!(conv&&conv.type==='chat'));
  ['aiBtn','dictBtn'].forEach(id=>{ const x=$(id); if(x) x.classList.toggle('hidden',!(conv&&conv.type==='chat')); }); if(!(conv&&conv.type==='chat')){ const am=$('aiMenu'); if(am) am.classList.add('hidden'); }
  if(!(conv&&conv.type==='chat')) fmtClose();
  lkDraft();
}
const FM_ITEMS=[['bold','fa-solid fa-bold','Bold','*text*'],['italic','fa-solid fa-italic','Italic','_text_'],['strike','fa-solid fa-strikethrough','Strikethrough','~text~'],['mono','fa-solid fa-code','Monospace','```text```'],['quote','fa-solid fa-quote-left','Quote','> text'],['bullet','fa-solid fa-list-ul','Bullet list','- item'],['number','fa-solid fa-list-ol','Numbered list','1. item']];
function fmtOpen(){ const m=$('fmtMenu'); if(m){ m.classList.remove('hidden'); $('fmtBtn')&&$('fmtBtn').setAttribute('aria-expanded','true'); } }
function fmtClose(){ const m=$('fmtMenu'); if(m){ m.classList.add('hidden'); $('fmtBtn')&&$('fmtBtn').setAttribute('aria-expanded','false'); } }
function fmtApply(k){
  const ta=$('msgInput'); if(!ta) return; ta.focus();
  let s=ta.selectionStart, e=ta.selectionEnd, v=ta.value, ns, ne;
  const M={bold:'*',italic:'_',strike:'~',mono:'```'}[k];
  if(M){
    const sel=v.slice(s,e), lead=sel.match(/^\s*/)[0].length, trail=sel.trim()?sel.match(/\s*$/)[0].length:0, a=s+lead, b=e-trail;
    if(!sel.trim()){ v=v.slice(0,s)+M+M+v.slice(e); ns=ne=s+M.length; }
    else{ const inner=v.slice(a,b);
      if(v.slice(a-M.length,a)===M&&v.slice(b,b+M.length)===M){ v=v.slice(0,a-M.length)+inner+v.slice(b+M.length); ns=a-M.length; ne=ns+inner.length; }
      else if(inner.length>2*M.length&&inner.startsWith(M)&&inner.endsWith(M)){ const i2=inner.slice(M.length,-M.length); v=v.slice(0,a)+i2+v.slice(b); ns=a; ne=a+i2.length; }
      else{ v=v.slice(0,a)+M+inner+M+v.slice(b); ns=a+M.length; ne=ns+inner.length; } }
  } else {
    const ls=v.lastIndexOf('\n',s-1)+1; let le=v.indexOf('\n',e); if(le<0) le=v.length;
    const lines=v.slice(ls,le).split('\n'), rx={quote:/^>\s?/,bullet:/^[-*•]\s+/,number:/^\d+\.\s+/}[k], any=/^(>\s?|[-*•]\s+|\d+\.\s+)/;
    const all=lines.every(l=>rx.test(l));
    const out=lines.map((l,i)=>all?l.replace(rx,''):(k==='quote'?'> ':k==='bullet'?'- ':(i+1)+'. ')+l.replace(any,''));
    const nt=out.join('\n'); v=v.slice(0,ls)+nt+v.slice(le);
    if(lines.length===1&&!lines[0].trim()){ ns=ne=ls+nt.length; } else { ns=ls; ne=ls+nt.length; }
  }
  if(ta.maxLength>0&&v.length>ta.maxLength) return;
  ta.value=v; try{ ta.setSelectionRange(ns,ne); }catch{} syncComposer();
}
function fmtInsert(ta,txt){
  const s=ta.selectionStart, e=ta.selectionEnd, max=ta.maxLength>0?ta.maxLength:1e9, room=max-(ta.value.length-(e-s)); if(room<=0) return;
  txt=txt.slice(0,room); ta.value=ta.value.slice(0,s)+txt+ta.value.slice(e); const p=s+txt.length; try{ ta.setSelectionRange(p,p); }catch{} syncComposer();
}
(function(){
  const ta=$('msgInput'); if(!ta||!ta.parentNode) return;
  const bar=$('composer')||ta.parentNode;
  const btn=document.createElement('button'); btn.type='button'; btn.id='fmtBtn'; btn.className='hidden cmp-tile';
  btn.setAttribute('aria-label','Text formatting'); btn.setAttribute('aria-haspopup','true'); btn.setAttribute('aria-expanded','false'); btn.innerHTML='<i class="fa-solid fa-font" aria-hidden="true"></i><span>Format</span>'; ($('cmpTools')||bar).insertBefore(btn,$('aiBtn')||null);
  const prev=document.createElement('div'); prev.id='lkPrev'; prev.className='hidden fl-lkp'; bar.parentNode.insertBefore(prev,bar);
  const menu=document.createElement('div'); menu.id='fmtMenu'; menu.className='fl-fm hidden'; menu.setAttribute('role','menu');
  menu.innerHTML=FM_ITEMS.map(i=>`<button type="button" class="fl-fmi" role="menuitem" data-k="${i[0]}"><i class="${i[1]}" aria-hidden="true"></i><span>${i[2]}</span><em>${esc(i[3])}</em></button>`).join(''); bar.appendChild(menu);
  menu.addEventListener('mousedown',e=>e.preventDefault()); btn.addEventListener('mousedown',e=>e.preventDefault());
  menu.addEventListener('click',e=>{ const b=e.target.closest('[data-k]'); if(!b) return; fmtApply(b.dataset.k); fmtClose(); });
  btn.addEventListener('click',()=>{ menu.classList.contains('hidden')?fmtOpen():fmtClose(); });
  document.addEventListener('pointerdown',e=>{ if(!menu.classList.contains('hidden')&&!menu.contains(e.target)&&!btn.contains(e.target)) fmtClose(); });
  prev.addEventListener('click',e=>{ if(e.target.closest('.fl-lkx')){ lkOff=prev.dataset.h||''; lkDraft(); } });
  ta.addEventListener('input',fmtSync);
  ta.addEventListener('keydown',e=>{
    if(e.isComposing) return;
    const chat=!!conv&&conv.type==='chat';
    if(chat&&(e.ctrlKey||e.metaKey)&&!e.altKey){ const k=e.key.toLowerCase(); if(k==='b'){ e.preventDefault(); fmtApply('bold'); return; } if(k==='i'){ e.preventDefault(); fmtApply('italic'); return; } }
    if(e.key==='Escape'){ fmtClose(); return; }
    if(e.key!=='Enter') return;
    if(chat&&(e.shiftKey||matchMedia('(pointer:coarse)').matches)) return;           // new line (on a phone the Enter key adds a line, the send button sends)
    e.preventDefault(); fmtClose(); window.sendMsg&&window.sendMsg(); });
  ta.addEventListener('paste',e=>{
    const cd=e.clipboardData; if(!cd) return; const chat=!!conv&&conv.type==='chat';
    let html=cd.getData('text/html'), plain=cd.getData('text/plain'), out=null;
    if(chat&&html&&/<(b|strong|i|em|s|strike|del|code|pre|li|a|h[1-6]|blockquote)[\s>]/i.test(html)){ out=htmlToWa(html); if(!out||!out.trim()) out=null; }
    if(out==null) out=plain; if(out==null||out==='') return;
    out=out.replace(/\r\n?/g,'\n').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n');
    out=chat?lkClean(out):out.replace(/\s*\n+\s*/g,' ');
    e.preventDefault(); fmtInsert(ta,out); });
})();

/* ---- the + button opens the tray (gift, emoji, files, format, AI, dictate) ---- */
(function(){
  const plus=$('cmpPlus'), tools=$('cmpTools'); if(!plus||!tools) return;
  const set=o=>{ tools.classList.toggle('open',o); plus.classList.toggle('on',o); plus.setAttribute('aria-expanded',o?'true':'false'); };
  plus.addEventListener('mousedown',e=>e.preventDefault());
  plus.addEventListener('click',()=>{ const o=!tools.classList.contains('open'); if(o){ try{ fmtClose(); }catch{} const am=$('aiMenu'); if(am) am.classList.add('hidden'); } set(o); });
  tools.addEventListener('click',e=>{ if(e.target.closest('button')) setTimeout(()=>set(false),0); });
  document.addEventListener('pointerdown',e=>{ if(tools.classList.contains('open')&&!tools.contains(e.target)&&!plus.contains(e.target)) set(false); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape') set(false); });
  const ta=$('msgInput'); if(ta) ta.addEventListener('focus',()=>set(false));
})();
/* ---- AI writing help + dictation for the chat composer ---- */
(function(){
  const b=$('aiBtn'), m=$('aiMenu'); if(!b||!m) return;
  let busy=false, prev=null;
  const label=t=>{ const s=b.querySelector('span'); if(s) s.textContent=t; };
  const close=()=>{ m.classList.add('hidden'); b.setAttribute('aria-expanded','false'); };
  b.addEventListener('mousedown',e=>e.preventDefault()); m.addEventListener('mousedown',e=>e.preventDefault());
  b.addEventListener('click',()=>{ if(busy) return;
    if(!m.classList.contains('hidden')) return close();
    try{ fmtClose(); }catch{} try{ closeEmoji(); }catch{}
    $('aiUndo').classList.toggle('hidden',prev==null); m.classList.remove('hidden'); b.setAttribute('aria-expanded','true'); });
  document.addEventListener('pointerdown',e=>{ if(!m.classList.contains('hidden')&&!m.contains(e.target)&&!b.contains(e.target)) close(); });
  m.addEventListener('click',async e=>{
    const k=e.target.closest('[data-k]'); if(!k) return; close();
    const mode=k.dataset.k, ta=$('msgInput'); if(!ta||!conv||conv.type!=='chat') return;
    if(mode==='undo'){ if(prev!=null){ ta.value=prev; prev=null; syncComposer(); ta.focus(); } return; }
    const text=ta.value.trim();
    if(mode!=='reply'&&!text) return toast('Type a message first, then pick an AI option.');
    const context=[...conv.msgs.values()].filter(x=>(!x.type||x.type==='text')&&x.text).slice(-6).map(x=>({me:x.from===me,text:String(x.text).slice(0,300)}));
    if(mode==='reply'&&!context.length) return toast('There is nothing to reply to yet.');
    busy=true; b.classList.add('on'); label('Thinking…');
    try{
      const r=await api('/chat/ai',{mode,text:text.slice(0,1000),context}), out=String((r&&r.text)||'').trim();
      if(!out) throw new Error('empty');
      prev=ta.value; ta.value=out.slice(0,ta.maxLength>0?ta.maxLength:2000); syncComposer(); ta.focus();
    }catch(err){ console.warn('ai',err); toast(err&&(err.status===429||err.status===503)?err.message:'AI could not help right now. Try again.'); }
    finally{ busy=false; b.classList.remove('on'); label('AI'); }
  });
})();
(function(){
  const b=$('dictBtn'); if(!b) return;
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition; let r=null, on=false;
  const label=t=>{ const s=b.querySelector('span'); if(s) s.textContent=t; };
  const stop=()=>{ on=false; b.classList.remove('on'); label('Dictate'); const x=r; r=null; try{ x&&x.stop(); }catch{} };
  b.addEventListener('mousedown',e=>e.preventDefault());
  b.addEventListener('click',()=>{
    if(on) return stop();
    if(!SR) return toast('Dictation is not available in this browser. Use the microphone on your keyboard.');
    const ta=$('msgInput'); if(!ta) return;
    const s0=ta.selectionStart==null?ta.value.length:ta.selectionStart, e0=ta.selectionEnd==null?s0:ta.selectionEnd, head=ta.value.slice(0,s0), tail=ta.value.slice(e0), max=ta.maxLength>0?ta.maxLength:2000; let fin='';
    r=new SR(); r.lang=navigator.language||'en-US'; r.interimResults=true; r.continuous=true;
    r.onresult=ev=>{ let tmp=''; for(let i=ev.resultIndex;i<ev.results.length;i++){ const t=ev.results[i][0].transcript; if(ev.results[i].isFinal) fin+=t; else tmp+=t; }
      const sp=head&&!/\s$/.test(head)?' ':''; ta.value=(head+sp+fin+tmp+tail).slice(0,max); syncComposer(); };
    r.onerror=ev=>{ stop(); toast(ev.error==='not-allowed'||ev.error==='service-not-allowed'?'Allow microphone access to dictate.':'Dictation stopped.'); };
    r.onend=()=>{ if(on) stop(); };
    try{ r.start(); on=true; b.classList.add('on'); label('Listening…'); }catch(e){ stop(); toast('Could not start dictation.'); }
  });
  document.addEventListener('visibilitychange',()=>{ if(document.hidden&&on) stop(); });
})();

/* ---- swipe a message to the right to reply (like WhatsApp) ---- */
(function(){
  const box=$('msgs'); if(!box) return;
  let row=null,x0=0,y0=0,dx=0,lock=0,hit=false,ic=null;
  const TH=56, MAX=90;
  const ok=r=>{ if(!conv||conv.type!=='chat'||!r) return false; const m=conv.msgs.get(r.dataset.mid); return !!m&&m.type!=='gift'&&m.type!=='presence'&&m.type!=='system'; };
  box.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'&&e.button!==0) return;
    if(e.target.closest('input,textarea,audio,video,canvas,button,a')) return;
    const r=e.target.closest('[data-mid]'); if(!r||r.parentNode!==box||!ok(r)) return;
    row=r; x0=e.clientX; y0=e.clientY; dx=0; lock=0; hit=false; });
  box.addEventListener('pointermove',e=>{
    if(!row) return; const a=e.clientX-x0, b=e.clientY-y0;
    if(!lock){ if(Math.abs(b)>10&&Math.abs(b)>Math.abs(a)){ row=null; return; }              // it is a scroll, leave it alone
      if(a>10&&a>Math.abs(b)*1.5){ lock=1; try{ box.setPointerCapture(e.pointerId); }catch{}
        row.style.position='relative'; ic=document.createElement('span'); ic.className='fl-swi'; ic.innerHTML='<i class="fa-solid fa-reply"></i>'; row.appendChild(ic); }
      else return; }
    dx=Math.max(0,Math.min(a,MAX)); const k=dx>TH?TH+(dx-TH)*.3:dx, p=Math.min(1,dx/TH);
    row.style.transition='none'; row.style.transform=`translateX(${k}px)`;
    ic.style.opacity=p; ic.style.transform=`scale(${.5+.5*p})`; ic.classList.toggle('on',dx>=TH);
    if(dx>=TH&&!hit){ hit=true; try{ navigator.vibrate&&navigator.vibrate(12); }catch{} }
    e.preventDefault(); });
  const end=()=>{
    if(!row) return; const r=row, id=r.dataset.mid, go=lock===1&&dx>=TH, was=lock===1; row=null;
    if(was){ r.style.transition='transform .18s ease-out'; r.style.transform='';
      setTimeout(()=>{ r.style.transition=''; r.style.position=''; r.querySelector('.fl-swi')?.remove(); },200);
      const nt=ev=>{ ev.stopPropagation(); ev.preventDefault(); };                                   // a swipe must not also count as a tap
      box.addEventListener('click',nt,true); setTimeout(()=>box.removeEventListener('click',nt,true),150); }
    if(go) cReplySet(id); };
  box.addEventListener('pointerup',end); box.addEventListener('pointercancel',end);
})();
function cReplySet(id){ const m=conv&&conv.msgs.get(id); if(!m||conv.type!=='chat'||m.type==='gift') return;
  const th=(m.type==='media'&&!m.once&&m.kind!=='file'&&typeof m.url==='string'&&/^https:\/\//.test(m.url))?mThumb(m).replace('w_480','w_120'):'';      // the picture itself (or a video's first frame) goes in the tag, not an icon
  cRep={id,from:m.from,name:m.fromName||(m.from===me?(meData&&meData.name)||'':''),text:msgPlain(m).slice(0,140),...(m.type==='media'?{kind:m.kind==='video'?'video':m.kind==='file'?'file':'image'}:{}),...(m.type==='voice'?{kind:'voice',dur:Math.round(+m.duration||0)}:{}),...(th&&th.length<=400?{thumb:th}:{})}; cReplyPaint(); $('msgInput').focus(); }
let hidC={k:'',s:new Set()};
function hidHas(id){ const k=conv&&conv.matchId; if(!k) return false; if(hidC.k!==k){ let a=[]; try{ a=JSON.parse(localStorage.getItem('flc_hid_'+k)||'[]'); }catch{} hidC={k,s:new Set(Array.isArray(a)?a:[])}; } return hidC.s.has(id); }
function hideMsg(id){ if(!conv||conv.type!=='chat') return; hidHas(id); hidC.s.add(id); try{ localStorage.setItem('flc_hid_'+hidC.k,JSON.stringify([...hidC.s].slice(-500))); }catch{}
  const e=$('msgs').querySelector(`[data-mid="${id}"]`); if(e) e.remove(); toast('Deleted for you.'); }
let fwdSrc=null;
function fwdOpen(id){ const m=conv&&conv.msgs.get(id); if(!m) return; const rows=(typeof onRows!=='undefined'&&onRows)||[]; if(!rows.length) return toast('You have no chats to forward to yet.');
  fwdSrc={matchId:conv.matchId,id}; fwdClose(true);
  const ov=document.createElement('div'); ov.id='fwdOv'; ov.className='fl-fo'; ov.onclick=e=>{ if(e.target===ov) fwdClose(); };
  ov.innerHTML=`<div><div class="fl-fo-h"><b>Forward to…</b><button type="button" onclick="fwdClose()" aria-label="Close"><i class="fa-solid fa-xmark"></i></button></div><input id="fwdQ" class="inp" placeholder="Search" oninput="fwdFilter()" autocomplete="off"><div class="fl-fo-l" id="fwdList">${rows.map(r=>{ const nm=(r.u&&r.u.name)||'Chat', ph=r.u?firstPhoto(r.u):''; return `<button type="button" class="fl-fo-r" data-n="${esc(nm.toLowerCase())}" onclick="fwdSend('${esc(r.id)}','${esc(r.oid)}',this)">${ph?`<img src="${esc(ph)}" alt="">`:`<i>${esc(initials(nm))}</i>`}<span>${esc(nm)}</span></button>`; }).join('')}</div></div>`;
  (document.getElementById('app')||document.body).appendChild(ov); }
function fwdClose(quiet){ const o=$('fwdOv'); if(o) o.remove(); if(!quiet) fwdSrc=null; }
function fwdFilter(){ const q=($('fwdQ').value||'').trim().toLowerCase(); document.querySelectorAll('#fwdList .fl-fo-r').forEach(b=>{ b.style.display=!q||b.dataset.n.includes(q)?'':'none'; }); }
async function fwdSend(toMatch,oid,btn){ const s=fwdSrc; if(!s||(btn&&btn.disabled)) return;
  if(blocked.has(oid)||blockedBy.has(oid)) return toast("You can't message this person.");
  if(!(await pvCanMessage(oid))) return;
  if(btn) btn.disabled=true;
  try{ await api('/chat/forward',{fromMatchId:s.matchId,messageId:s.id,toMatchId:toMatch}); pvAccAdd(toMatch); fwdClose(); toast('Forwarded.'); }
  catch(e){ console.error('forward',e); if(btn) btn.disabled=false; toast(e.status===429||e.status===403||e.status===400?e.message:'Could not forward. Try again.'); } }
async function msgShareOld(id){      // opens the phone's own share sheet (Bluetooth, Nearby Share, WhatsApp, Drive, nearby devices, any app)
  const m=conv&&conv.msgs.get(id); if(!m) return;
  try{
    if(!m.type||m.type==='text'){ const t=String(m.text||''); if(navigator.share){ await navigator.share({text:t}); } else toast(await copyText(t)?'Copied. Paste it into any app.':'Could not share.'); return; }
    if(m.type==='media'&&typeof m.url==='string'&&/^https:\/\//.test(m.url)){
      const cap=m.caption?String(m.caption):'';
      if(!navigator.share){ toast(await copyText(m.url)?'Link copied. Paste it into any app.':'Could not share.'); return; }
      toast('Preparing…');
      try{ const r=await fetch(m.url), b=await r.blob(), nm=m.name||(m.kind==='video'?'video.mp4':m.kind==='file'?'document':'photo.jpg'), f=new File([b],nm,{type:b.type||(m.kind==='video'?'video/mp4':'image/jpeg')});
        if(navigator.canShare&&navigator.canShare({files:[f]})){ await navigator.share({files:[f],...(cap?{text:cap}:{})}); return; } }
      catch(e){ if(e&&e.name==='AbortError') return; }      // file could not be fetched or shared as a file: share the link instead
      await navigator.share({...(cap?{text:cap}:{}),url:m.url}); return;
    }
    toast('This message cannot be shared.');
  }catch(e){ if(e&&e.name==='AbortError') return; console.warn('share',e); toast('Could not share. Try again.'); }
}

/* v-share: phone share sheet for text, photos, videos, documents and voice notes; a menu with the big apps when the browser has no share sheet */
function shareFallback(text,url){
  const t=encodeURIComponent(text||''), u=encodeURIComponent(url||''), all=encodeURIComponent([text,url].filter(Boolean).join(' '));
  const go=l=>()=>{ window.open(l,'_blank','noopener'); };
  openSheet('Share to…',[
    {icon:'fa-brands fa-whatsapp',label:'WhatsApp',fn:go('https://wa.me/?text='+all)},
    {icon:'fa-brands fa-facebook',label:'Facebook',fn:go('https://www.facebook.com/sharer/sharer.php?u='+u+(t?'&quote='+t:''))},
    {icon:'fa-brands fa-telegram',label:'Telegram',fn:go('https://t.me/share/url?url='+u+'&text='+t)},
    {icon:'fa-brands fa-twitter',label:'X (Twitter)',fn:go('https://twitter.com/intent/tweet?text='+all)},
    {icon:'fa-regular fa-copy',label:'Copy (paste into TikTok, Instagram…)',fn:async()=>toast(await copyText([text,url].filter(Boolean).join(' '))?'Copied. Paste it into any app.':'Could not copy.')}]);
}
async function msgShare(id){
  const m=conv&&conv.msgs.get(id); if(!m) return;
  const isV=m.type==='voice', url=m.url?(isV?playUrl(m.url):m.url):'';
  const cap=m.caption?String(m.caption):'';
  try{
    if(!m.type||m.type==='text'){ const t=String(m.text||''); if(navigator.share){ await navigator.share({text:t}); } else shareFallback(t,''); return; }
    if((m.type==='media'&&!m.once||isV)&&/^https:\/\//.test(url)){
      const surl=(m.kind==='video'||m.kind==='image')&&!isV?(siteMediaLink(url,m.kind)||url):url;      // link fallback = our site, not Cloudinary
      if(!navigator.share){ shareFallback(cap,surl); return; }
      /* Big files (a video especially) are shared as a link: phones refuse to hand a large video to another app ("the video can not be shared, try again later"). Small files still go as the real file. */
      if((m.kind==='video'||m.kind==='image')&&!isV){ if(await shareMediaFile(url,m.kind,cap)) return; await navigator.share({...(cap?{text:cap}:{}),url:surl}); return; }      // whole file first (progress shown); our own site link only if the file cannot be shared
      if(false&&m.kind==='video'&&!isV){ await navigator.share({...(cap?{text:cap}:{}),url}); return; }      // a video goes as a link straight away: no waiting, so the phone still allows the share sheet to open
      const LIM15=15e6, isBigV=m.kind==='video'&&!isV, LIM=isBigV?110e6:LIM15;      // whole video is downloaded first (up to the 100 MB upload cap), then shared
      toast(isBigV?'Downloading video… 0%':'Preparing…');
      try{
        const r=await fetch(url), len=+r.headers.get('content-length')||0, ct=(r.headers.get('content-type')||'').toLowerCase();
        const okType0=!(m.kind==='video'&&!isV)||/video\/mp4/.test(ct); const okType=!(m.kind==='video'&&!isV)||/video\//.test(ct);
        if(r.ok&&okType&&(!len||len<=LIM)){
          let b;
          if(isBigV&&r.body&&r.body.getReader){ const rd=r.body.getReader(), parts=[]; let got=0, shown=-1; for(;;){ const {done,value}=await rd.read(); if(done) break; parts.push(value); got+=value.length; if(len){ const pc=Math.floor(got*100/len/10)*10; if(pc!==shown){ shown=pc; toast('Downloading video… '+pc+'%'); } } } b=new Blob(parts,{type:ct||'video/mp4'}); }
          else b=await r.blob();
          if(b.size<=LIM){
            const nm=isV?'voice-note.mp3':(m.name||(m.kind==='video'?'video.mp4':m.kind==='file'?'document':'photo.jpg')), f=new File([b],nm,{type:b.type||(isV?'audio/mpeg':m.kind==='video'?'video/mp4':'image/jpeg')});
            if(navigator.canShare&&navigator.canShare({files:[f]})){
              const shareNow=()=>navigator.share({files:[f],...((cap||(surl&&surl!==url))?{text:[cap,surl!==url?surl:''].filter(Boolean).join('\n')}:{})});      // caption + our site link
              try{ await shareNow(); return; }
              catch(e2){ if(e2&&e2.name==='AbortError') return;
                if(e2&&e2.name==='NotAllowedError'&&isBigV){ openSheet('Video ready to share',[{icon:'fa-solid fa-arrow-up-from-bracket',label:'Share video',fn:async()=>{ try{ await shareNow(); }catch(e3){ if(!(e3&&e3.name==='AbortError')) shareFallback(cap,surl); } }}]); return; }
                throw e2; }
            }
          }
        } else if(r.body&&r.body.cancel){ try{ r.body.cancel(); }catch(_){} }
      }catch(e){ if(e&&e.name==='AbortError') return; }      // could not be shared as a file: share the link instead
      await navigator.share({...(cap?{text:cap}:{}),url:surl}); return;
    }
    toast('This message cannot be shared.');
  }catch(e){
    if(e&&e.name==='AbortError') return; console.warn('share',e);
    if(/^https:\/\//.test(url)) return shareFallback(cap,(m.kind==='video'||m.kind==='image')&&!isV?(siteMediaLink(url,m.kind)||url):url);      // the phone's share sheet failed: offer WhatsApp / Telegram / Copy link instead of an error
    toast('Could not share. Try again.');
  }
}
async function msgDownload(id){      // saves the photo, video, document or voice note to the phone
  const m=conv&&conv.msgs.get(id); if(!m||typeof m.url!=='string') return;
  const isV=m.type==='voice', url=isV?playUrl(m.url):m.url; if(!/^https:\/\//.test(url)) return toast('Could not download this.');
  const ext=(String(m.publicId||url).split('?')[0].match(/\.([a-z0-9]{2,5})$/i)||[])[1];
  const nm=isV?'voice-note.mp3':(m.name||('heart-link-'+Date.now()+'.'+(ext||(m.kind==='video'?'mp4':'jpg'))));
  const save=(href,blob)=>{ const a=document.createElement('a'); a.href=href; a.download=nm; a.rel='noopener'; document.body.appendChild(a); a.click(); a.remove(); if(blob) setTimeout(()=>URL.revokeObjectURL(href),4000); };
  toast('Downloading…');
  try{ const r=await fetch(url); if(!r.ok) throw new Error('http '+r.status); save(URL.createObjectURL(await r.blob()),true); toast('Saved to your downloads.'); }
  catch(e){ console.warn('download',e); save(url.replace('/upload/','/upload/fl_attachment/')); }      // fallback: Cloudinary sends it as an attachment
}
function copyMsg(t){ t=String(t||''); const ok=()=>toast('Copied.'); try{ navigator.clipboard.writeText(t).then(ok,()=>toast('Could not copy.')); }catch{ toast('Could not copy.'); } }
/* long press (or right-click) on any message in a 1:1 chat opens the same menu a tap on your own message opens */
(function(){ let tm=null, sx=0, sy=0, lastFire=0;
  const rowOf=e=>{ const t=e.target; if(!t||!t.closest||t.closest('a,button,video,input,textarea,.fl-media-play')) return null; if(!conv||conv.type!=='chat') return null; const r=t.closest('#msgs [data-mid]'); return r||null; };
  const clear=()=>{ clearTimeout(tm); tm=null; };
  document.addEventListener('touchstart',e=>{ const r=rowOf(e); clear(); if(!r) return; const p=e.touches[0]; sx=p.clientX; sy=p.clientY;
    tm=setTimeout(()=>{ tm=null; lastFire=Date.now(); try{ navigator.vibrate&&navigator.vibrate(15); }catch{} window.msgMenu&&window.msgMenu(r.dataset.mid); },480); },{passive:true});
  document.addEventListener('touchmove',e=>{ if(!tm) return; const p=e.touches[0]; if(Math.abs(p.clientX-sx)>10||Math.abs(p.clientY-sy)>10) clear(); },{passive:true});
  ['touchend','touchcancel','scroll'].forEach(ev=>document.addEventListener(ev,clear,{passive:true,capture:true}));
  document.addEventListener('click',e=>{ if(Date.now()-lastFire<700){ e.stopPropagation(); e.preventDefault(); } },true);   // the finger lifting after a long press must not also "tap"
  document.addEventListener('contextmenu',e=>{ const r=rowOf(e); if(!r) return; e.preventDefault(); lastFire=Date.now(); window.msgMenu&&window.msgMenu(r.dataset.mid); });
})();
expose({ cReplyClear, rpJump, fwdClose, fwdFilter, fwdSend, msgDownload, shareFallback });

/* chat-level actions */
async function clearChat(mid){
  if(!await ask({title:'Clear chat history?',text:'Messages are cleared from your screen only. The other person keeps their copy.',ok:'Clear chat'})) return;
  try{
    const ref=doc(db,'matches',mid); await updateDoc(ref,{[`cleared.${me}`]:serverTimestamp()});
    const ts=(await getDoc(ref)).data()?.cleared?.[me]?.toMillis?.()||Date.now();
    if(conv&&conv.matchId===mid){ conv.clearedAt=ts; conv.msgs=new Map(); $('msgs').innerHTML=''; cancelEdit(); }
    toast('Chat history cleared.');
  }catch(e){ console.error(e); toast('Could not clear the chat.'); }
}
async function deleteChat(mid){
  if(!await ask({title:'Delete this conversation?',text:'The match and every message will be deleted for both of you. This cannot be undone.',ok:'Delete conversation'})) return;
  try{
    const msgs=await getDocs(collection(db,'matches',mid,'messages'));
    await Promise.all(msgs.docs.filter(d=>d.data().type==='voice').map(d=>api('/chat/voice-delete',{matchId:mid,messageId:d.id}).catch(()=>{})));   // also removes the audio files
    await Promise.all(msgs.docs.filter(d=>d.data().type==='media').map(d=>api('/chat/media-delete',{matchId:mid,messageId:d.id}).catch(()=>{})));   // photos and videos too
    await Promise.all(msgs.docs.map(d=>deleteDoc(d.ref).catch(()=>{})));
    await deleteDoc(doc(db,'matches',mid));
    if(conv&&conv.matchId===mid) window.closeConv();
    renderChats(); toast('Conversation deleted.');
  }catch(e){ console.error(e); toast('Could not delete the conversation.'); }
}

/* blocking */
async function blockUser(id){
  const name=userMap[id]?.name||'this person';
  if(!await ask({title:`Block ${name}?`,text:"They'll disappear from your swipes, nearby list and chats, and you won't show up for them. You can unblock them any time from your profile.",ok:'Block'})) return;
  try{ await setDoc(doc(db,'blocks',`${me}_${id}`),{by:me,blocked:id,createdAt:serverTimestamp()}); }
  catch(e){ console.error(e); return toast('Could not block. Please try again.'); }
  blocked.add(id);
  const at=deck.findIndex(x=>x.id===id); if(at>-1){ deck.splice(at,1); if(at<deckIdx) deckIdx--; }
  allUsers=allUsers.filter(x=>x.id!==id);
  if(conv&&conv.oid===id) window.closeConv();
  if(call&&call.oid===id) window.endCall();
  closeModal('profileModal'); renderCard(); renderNearby(); renderChats(); updateBlkCount(); toast(`${name} blocked.`);
}
function renderBlocked(){
  $('blkList').innerHTML=[...blocked].map(id=>{ const u=userMap[id];
    return `<div class="fl-blk-row"><img src="${esc(u?firstPhoto(u):fbPhoto('?'))}" alt=""><b>${esc(u?.name||'Unknown user')}</b><button onclick="unblockUser('${esc(id)}')" class="fl-btn-soft !flex-none !py-1.5 !px-3">Unblock</button></div>`; }).join('')
    ||'<p class="text-xs text-gray-500 text-center py-6">You haven\'t blocked anyone.</p>';
}
expose({
  async openChat(mid,oid){
    if(oid===me) return toast("You can't message yourself.");
    const u=userMap[oid]||allUsers.find(x=>x.id===oid); if(!u) return; giftTarget=oid;
    let clearedAt=0; try{ clearedAt=(await getDoc(doc(db,'matches',mid))).data()?.cleared?.[me]?.toMillis?.()||0; }catch{}
    openConv({type:'chat',path:`matches/${mid}/messages`,matchId:mid,oid,title:u.name,sub:online(u)?'online':'offline',clearedAt});
    markMsgRead(oid);
  },
  closeConv(force){ if(rs&&rs.isHost&&force!==true){ ask({title:'End your live room?',text:'Closing this screen ends your live room for everyone who is watching.',ok:'End live room',icon:'fa-tower-broadcast'}).then(y=>{ if(y) window.closeConv(true); }); return; } if(rs) leaveRoom(false); Secure.set('chat',false); Secure.set('room',false); convUnsub&&convUnsub(); convUnsub=null; vnStop(); endRec(); closeViewer(); endMedia(); closeEmoji(); cancelEdit(); rvReset(); conv=null; closeModal('convView'); $('convView').classList.remove('cv-sheet'); $('iceRow')&&$('iceRow').classList.add('hidden'); if(call)callMinimize(); },
  async sendMsg(){
    const t=$('msgInput').value.trim(); if(!t||!conv)return;
    if(conv.type==='chat' && (blocked.has(conv.oid)||blockedBy.has(conv.oid))) return toast("You can't message this person.");
    if(conv.type==='chat' && !editing && !(await pvCanMessage(conv.oid))) return;
    if(editing){
      const id=editing; cancelEdit();
      try{ await updateDoc(doc(db,conv.path,id),{text:t,edited:true,editedAt:serverTimestamp()}); conv.msgs.get(id)&&(conv.msgs.get(id).text=t); syncLast(); }
      catch(e){ console.error(e); toast('Could not edit the message.'); }
      return;
    }
    $('msgInput').value=''; syncComposer(); mnHide();
    if(conv.type==='chat'){                                       // private chats go through the server (checks, rate limit, alert + push)
      const rp=cRep; cReplyClear();
      const cid='c'+Date.now().toString(36)+Math.random().toString(36).slice(2,8), p={cid,matchId:conv.matchId,text:t,rp};
      pendSend.set(cid,p); pendInfo.set(cid,p);
      { const bx=$('msgs'), nowMs=Date.now();                         // the bubble appears at once with a clock; the server's copy replaces it a moment later
        bx.insertAdjacentHTML('beforeend',bubble('p_'+cid,{type:'text',text:t,from:me,fromName:(meData&&meData.name)||'',createdAt:{toMillis:()=>nowMs},...(rp?{replyTo:rp}:{})},true));
        bx.scrollTop=bx.scrollHeight; }
      pendPost(p);
      return;
    }
    try{ const rp=(conv.type==='room'&&rvRep)?{replyTo:{id:rvRep.id,from:rvRep.from,name:rvRep.name,text:rvRep.text}}:{};
      const mr=await addDoc(collection(db,conv.path),{type:'text',text:t,from:me,fromName:meData.name,createdAt:serverTimestamp(),...rp}); rvReplyClear();
      if(conv.type==='room'&&/(^|[^A-Za-z0-9_.@])@[A-Za-z0-9]/.test(t)) api(`/rooms/${conv.roomId}/mention`,{messageId:mr.id}).catch(e=>{ if(e&&e.status===429) toast(e.message); }); }   // @mentions: the server sends the alerts
    catch(e){ console.error('send',e); if(!$('msgInput').value){ $('msgInput').value=t; syncComposer(); } toast('Could not send. Try again.'); }
  },
  cancelEdit, askDone(v){ closeModal('askModal'); askRes&&askRes(v); askRes=null; },
  sheetPick(i){ closeModal('actSheet'); sheetFns[i]&&sheetFns[i](); },
  msgMenu(id){ const m=conv?.msgs.get(id); if(!m||m.type==='gift'||m.type==='presence'||m.type==='system') return;
    const own=m.from===me, chat=conv.type==='chat'; if(!own&&!chat) return;
    const canEdit=own&&(!m.type||m.type==='text'), isText=!m.type||m.type==='text', locked=typeof Secure!=='undefined'&&Secure.active, items=[];
    if(chat) items.push({icon:'fa-solid fa-reply',label:'Reply',fn:()=>cReplySet(id)});
    /* v-share: Forward (inside Heart Link), Share… (phone share sheet: WhatsApp, Facebook, TikTok, ...) and Download now cover text, photos, videos, documents AND voice notes.
       old: if(chat&&!locked&&(isText||(m.type==='media'&&!m.once))) { Forward + Share… } */
    { const isMedia=m.type==='media'&&!m.once&&typeof m.url==='string', isVoice=m.type==='voice'&&typeof m.url==='string', can=chat&&(isText||isMedia||isVoice);
      const gate=f=>locked?()=>toast('Secure chat is on. Tap the shield at the top to turn it off first.'):f;
      if(can){ items.push({icon:'fa-solid fa-share',label:'Forward',fn:gate(()=>fwdOpen(id))}); items.push({icon:'fa-solid fa-arrow-up-from-bracket',label:'Share…',fn:gate(()=>msgShare(id))}); if(isMedia||isVoice) items.push({icon:'fa-regular fa-copy',label:'Copy link',fn:gate(()=>msgCopyLink(id))}); }
      if(chat&&(isMedia||isVoice)) items.push({icon:'fa-solid fa-download',label:'Download',fn:gate(()=>msgDownload(id))}); }
    if(!locked&&(isText||(m.type==='media'&&m.caption&&!m.once))) items.push({icon:'fa-regular fa-copy',label:'Copy',fn:()=>copyMsg(isText?m.text:m.caption)});
    if(canEdit) items.push({icon:'fa-solid fa-pen',label:'Edit message',fn:()=>{ cReplyClear(); editing=id; $('msgInput').value=m.text; $('editBar').classList.remove('hidden'); $('sendBtn').innerHTML='<i class="fa-solid fa-check"></i>'; syncComposer(); $('msgInput').focus(); }});
    if(own) items.push({icon:'fa-solid fa-trash',label:canEdit?'Delete message':m.type==='media'?'Delete for everyone':m.type==='voice'?'Delete voice note':'Delete sticker',danger:true,fn:()=>deleteMsg(id)});
    else items.push({icon:'fa-solid fa-trash',label:'Delete for me',danger:true,fn:()=>hideMsg(id)});
    openSheet(own?(canEdit?'Your message':m.type==='media'?(m.kind==='video'?'Your video':m.kind==='file'?'Your document':'Your photo'):m.type==='voice'?'Your voice note':'Your sticker'):'Message',items); },
  chatMenu(mid,oid){ const name=userMap[oid]?.name||'this person';
    openSheet(name,[
      {icon:'fa-solid fa-eraser',label:'Clear chat history',fn:()=>clearChat(mid)},
      {icon:'fa-solid fa-ban',label:`Block ${name}`,fn:()=>blockUser(oid)},
      {icon:'fa-regular fa-flag',label:`Report ${name}`,fn:()=>window.reportUser(oid)},
      {icon:'fa-solid fa-trash',label:'Delete conversation',danger:true,fn:()=>deleteChat(mid)}]); },
  blockUser, blockCard(){ const p=deck[deckIdx]; if(!p) return toast('No profile on screen to block.'); blockUser(p.id); },
  openBlocked(){ renderBlocked(); show('blockedModal'); },
  async unblockUser(id){
    try{ await deleteDoc(doc(db,'blocks',`${me}_${id}`)); }catch(e){ console.error(e); return toast('Could not unblock. Please try again.'); }
    blocked.delete(id); await loadUsers(); renderBlocked(); renderNearby(); toast('Unblocked.');
  }
});

/* ---------- GIFTS & TIPS (token → creator wallet) ---------- */
/* ---------- GIFT EFFECTS ENGINE ----------
   Full-screen canvas scenes for gifts, tips and stickers. Every gift name has its own scene (see SC below); a name with no scene
   falls back to a burst of its emoji sized by price. Tiers by tokens: 1 (<10) light, 2 (<50) burst, 3 (<100) big, 4 (100+) cinematic.
   Tier 3-4 scenes play one at a time (the rest queue). Repeats of the same gift from the same person within 4.5s become a combo
   (x2, x3 ...) that replays a lighter version instead of stacking full scenes. Honours "reduce motion" (banner only), a saved
   effects on/off switch and a saved sound on/off switch. To add a gift: add it to GIFTS here and GIFT_CATALOG in server.js, then
   (optionally) add a scene named exactly like the gift to SC. */
const GiftFX=(()=>{
  const LS='flc_fx', LSS='flc_fx_snd';
  let on=true, snd=true; try{ on=localStorage.getItem(LS)!=='0'; snd=localStorage.getItem(LSS)!=='0'; }catch{}
  const reduce=!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const dens=(navigator.hardwareConcurrency||4)<=4?.6:1, CAP=dens<1?150:280;
  const PINK=['#fbcfe8','#f9a8d4','#f472b6','#ec4899','#db2777'], GOLD=['#fef3c7','#fde68a','#fbbf24','#f6c453'], RED=['#7f1d1d','#9f1239','#be123c','#e11d48','#fb7185'], CONF=['#fbbf24','#f472b6','#60a5fa','#34d399','#fff','#fb923c'];
  const VEIL=[.2,.36,.5,.56], now=()=>performance.now()/1000;
  const R=(a,b)=>a+Math.random()*(b-a), pick=a=>a[Math.floor(Math.random()*a.length)];
  const pop=t=>{ const c1=1.70158, c3=c1+1; return 1+c3*Math.pow(t-1,3)+c1*Math.pow(t-1,2); }, ease=t=>1-Math.pow(1-t,3), smooth=t=>t*t*(3-2*t);
  let cv=null, cx=null, box=null, W=0, H=0, dpr=1, raf=0, lt=0, P=[], A=[], Q=[], bigBusy=false, smallN=0, combo=null, bt=0, veil=0, veilLvl=0, veilUntil=0, ac=null;

  function mount(){
    if(cv) return true; const app=document.getElementById('app'); if(!app) return false;
    cv=document.createElement('canvas'); cv.id='fxCanvas'; cv.setAttribute('aria-hidden','true'); app.appendChild(cv);
    box=document.createElement('div'); box.className='fx-banner'; box.setAttribute('role','status'); app.appendChild(box);
    cx=cv.getContext('2d'); size(); window.addEventListener('resize',size); return true;
  }
  function size(){ if(!cv) return; const r=cv.parentNode.getBoundingClientRect(); dpr=Math.min(2,window.devicePixelRatio||1); W=r.width; H=r.height; cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr); }
  function add(p){ if(P.length>=CAP) return; P.push(Object.assign({x:0,y:0,vx:0,vy:0,g:0,drag:0,sway:0,rot:0,vr:0,s:10,t:0,ttl:1.5,sh:'heart',c:'#f472b6',a:1,fade:.3,grow:0,sp:R(0,6.28),delay:0},p)); }
  function act(ttl,fn,d){ A.push({t:0,ttl,fn,d:d||0}); }
  function glow(x,y,r,c){ const g=cx.createRadialGradient(x,y,0,x,y,r); g.addColorStop(0,c); g.addColorStop(1,'rgba(255,255,255,0)'); cx.fillStyle=g; cx.beginPath(); cx.arc(x,y,r,0,6.283); cx.fill(); }

  const SH={
    heart(s){ cx.beginPath(); cx.moveTo(0,s*.42); cx.bezierCurveTo(-s*1.05,-s*.1,-s*.55,-s*.85,0,-s*.38); cx.bezierCurveTo(s*.55,-s*.85,s*1.05,-s*.1,0,s*.42); cx.fill(); },
    petal(s){ cx.beginPath(); cx.moveTo(0,-s); cx.bezierCurveTo(s*.9,-s*.5,s*.7,s*.7,0,s); cx.bezierCurveTo(-s*.7,s*.7,-s*.9,-s*.5,0,-s); cx.fill(); },
    spark(s){ cx.beginPath(); cx.moveTo(0,-s); cx.quadraticCurveTo(s*.12,-s*.12,s,0); cx.quadraticCurveTo(s*.12,s*.12,0,s); cx.quadraticCurveTo(-s*.12,s*.12,-s,0); cx.quadraticCurveTo(-s*.12,-s*.12,0,-s); cx.fill(); },
    dot(s){ cx.beginPath(); cx.arc(0,0,s,0,6.283); cx.fill(); },
    rect(s){ cx.fillRect(-s,-s*.4,s*2,s*.8); },
    streak(s,p){ cx.strokeStyle=p.c; cx.lineWidth=2; cx.lineCap='round'; cx.beginPath(); cx.moveTo(0,0); cx.lineTo(-s,0); cx.stroke(); },
    wisp(s){ const g=cx.createRadialGradient(0,0,0,0,0,s); g.addColorStop(0,'rgba(255,255,255,.6)'); g.addColorStop(1,'rgba(255,255,255,0)'); cx.fillStyle=g; cx.beginPath(); cx.arc(0,0,s,0,6.283); cx.fill(); },
    emoji(s,p){ cx.font=Math.round(s*2)+'px serif'; cx.textAlign='center'; cx.textBaseline='middle'; cx.fillText(p.ch||'',0,0); },
    coin(s){ cx.fillStyle='#b7791f'; SH.dot(s); cx.fillStyle='#f6c453'; SH.dot(s*.86); cx.strokeStyle='#b7791f'; cx.lineWidth=Math.max(1,s*.12); cx.beginPath(); cx.arc(0,0,s*.64,0,6.283); cx.stroke(); cx.fillStyle='#9a6212'; cx.save(); cx.translate(0,s*.02); SH.heart(s*.34); cx.restore(); },
    gem(s){ const g=[[-s,-s*.35],[-s*.55,-s*.85],[s*.55,-s*.85],[s,-s*.35],[0,s]]; cx.beginPath(); g.forEach((q,i)=>i?cx.lineTo(q[0],q[1]):cx.moveTo(q[0],q[1])); cx.closePath(); cx.fill();
      cx.strokeStyle='rgba(255,255,255,.85)'; cx.lineWidth=Math.max(1,s*.06); cx.stroke(); cx.beginPath(); cx.moveTo(-s,-s*.35); cx.lineTo(s,-s*.35); cx.moveTo(-s*.55,-s*.85); cx.lineTo(-s*.25,-s*.35); cx.lineTo(0,s); cx.moveTo(s*.55,-s*.85); cx.lineTo(s*.25,-s*.35); cx.lineTo(0,s); cx.moveTo(-s*.25,-s*.35); cx.lineTo(0,-s*.85); cx.lineTo(s*.25,-s*.35); cx.stroke(); }
  };
  function rose(x,y,s,r){ cx.save(); cx.translate(x,y); cx.rotate(r*.15); const cols=['#7f1d1d','#9f1239','#be123c','#e11d48','#fb7185'];
    for(let ring=0;ring<2;ring++){ const n=ring?5:6, rad=ring?s*.28:s*.5; for(let i=0;i<n;i++){ cx.save(); cx.rotate(i*(6.283/n)+ring*.5); cx.translate(0,-rad*.7); cx.fillStyle=cols[ring?3:1+(i%2)]; SH.petal(s*(ring?.38:.55)); cx.restore(); } }
    cx.strokeStyle='#fecdd3'; cx.lineWidth=Math.max(1.5,s*.06); cx.beginPath(); for(let a=0;a<9;a+=.2){ const rr=s*.04*a+1; cx.lineTo(Math.cos(a)*rr,Math.sin(a)*rr); } cx.stroke(); cx.restore(); }
  function cup(x,y,s){ cx.save(); cx.translate(x,y); cx.fillStyle='#fbcfe8'; cx.beginPath(); cx.ellipse(0,s*.55,s*.78,s*.13,0,0,6.283); cx.fill();
    cx.fillStyle='#fff'; cx.beginPath(); cx.moveTo(-s*.5,-s*.3); cx.lineTo(s*.5,-s*.3); cx.quadraticCurveTo(s*.5,s*.55,0,s*.55); cx.quadraticCurveTo(-s*.5,s*.55,-s*.5,-s*.3); cx.fill();
    cx.strokeStyle='#fff'; cx.lineWidth=s*.11; cx.beginPath(); cx.arc(s*.54,s*.02,s*.22,-1.3,1.3); cx.stroke();
    cx.fillStyle='#7c3f1d'; cx.beginPath(); cx.ellipse(0,-s*.3,s*.5,s*.12,0,0,6.283); cx.fill(); cx.fillStyle='#ec4899'; cx.save(); cx.translate(0,s*.12); SH.heart(s*.2); cx.restore(); cx.restore(); }
  function gheart(s){ const g=cx.createLinearGradient(-s,-s,s,s); g.addColorStop(0,'#fff3b0'); g.addColorStop(.35,'#fbbf24'); g.addColorStop(.72,'#d97706'); g.addColorStop(1,'#92400e');
    cx.fillStyle=g; cx.strokeStyle='rgba(146,64,14,.55)'; cx.lineWidth=Math.max(1,s*.05); SH.heart(s); cx.stroke();
    cx.save(); cx.fillStyle='rgba(255,255,255,.78)'; cx.beginPath(); cx.ellipse(-s*.42,-s*.22,s*.22,s*.09,-.75,0,6.283); cx.fill(); cx.restore(); }
  function car(x,y,s,rot){ cx.save(); cx.translate(x,y); cx.scale(s,s); cx.lineJoin='round';
    { const bg=cx.createLinearGradient(0,-62,0,-8); bg.addColorStop(0,'#fff1b8'); bg.addColorStop(.4,'#f6c453'); bg.addColorStop(1,'#a16207'); cx.fillStyle=bg; } cx.strokeStyle='#92400e'; cx.lineWidth=2.5; cx.beginPath(); cx.moveTo(-98,-14); cx.lineTo(-98,-26); cx.quadraticCurveTo(-98,-32,-86,-34); cx.lineTo(-52,-40); cx.quadraticCurveTo(-34,-62,4,-62); cx.lineTo(36,-62); cx.quadraticCurveTo(62,-60,76,-40); cx.lineTo(92,-36); cx.quadraticCurveTo(100,-34,100,-24); cx.lineTo(100,-14); cx.quadraticCurveTo(100,-8,92,-8); cx.lineTo(-90,-8); cx.quadraticCurveTo(-98,-8,-98,-14); cx.closePath(); cx.fill(); cx.stroke();
    cx.strokeStyle='#fde68a'; cx.lineWidth=3; cx.beginPath(); cx.moveTo(-96,-22); cx.lineTo(98,-22); cx.stroke();
    cx.fillStyle='rgba(255,255,255,.88)'; cx.beginPath(); cx.moveTo(-30,-42); cx.quadraticCurveTo(-16,-58,6,-58); cx.lineTo(18,-58); cx.lineTo(18,-42); cx.closePath(); cx.fill(); cx.beginPath(); cx.moveTo(26,-58); cx.lineTo(38,-58); cx.quadraticCurveTo(54,-56,62,-42); cx.lineTo(26,-42); cx.closePath(); cx.fill();
    [-58,58].forEach(wx=>{ cx.save(); cx.translate(wx,-8); cx.fillStyle='#2b1020'; cx.beginPath(); cx.arc(0,0,15,0,6.283); cx.fill(); cx.fillStyle='#f9a8d4'; cx.beginPath(); cx.arc(0,0,8,0,6.283); cx.fill(); cx.strokeStyle='#2b1020'; cx.lineWidth=2; cx.rotate(rot); for(let i=0;i<5;i++){ cx.rotate(6.283/5); cx.beginPath(); cx.moveTo(0,0); cx.lineTo(0,-8); cx.stroke(); } cx.restore(); });
    cx.fillStyle='#fff'; cx.beginPath(); cx.ellipse(96,-26,4,3,0,0,6.283); cx.fill(); cx.fillStyle='#f43f5e'; cx.fillRect(-100,-28,4,6); cx.restore(); }

  const SC={
    Rose(o){ const m=o.m, x0=W*.14, y0=H*.62;
      if(!m){ const ra=getArt('Rose'); act(2.2,u=>{ const k=Math.min(1,u/.2), s=Math.min(W*.13,54)*pop(k)*(u>.8?1-(u-.8)/.2:1); if(s<=0) return; const yy=y0-ease(u)*H*.06; glow(x0,yy,s*2.1,'rgba(225,29,72,.45)'); if(ra._ok){ cx.save(); cx.translate(x0,yy); cx.rotate(Math.sin(u*5)*.12); cx.drawImage(ra,-s*1.15,-s*1.15,s*2.3,s*2.3); cx.restore(); } else rose(x0,yy,s,u*3); }); }
      for(let i=0;i<(m?16:52)*dens;i++) add({sh:'petal',x:R(0,W),y:R(-H*.3,-10),vx:R(-24,24),vy:R(90,170),sway:R(25,60),rot:R(0,6.3),vr:R(-3,3),fl:R(3,7),s:R(5,10),c:pick(RED),ttl:R(2.6,4),fade:.2,delay:R(0,m?.5:1.2)});
      for(let i=0;i<14*dens;i++){ const a=R(0,6.283), v=R(90,210); add({sh:'petal',x:x0,y:y0,vx:Math.cos(a)*v,vy:Math.sin(a)*v-50,g:170,drag:1.3,rot:a,vr:R(-4,4),fl:R(3,7),s:R(5,9),c:pick(RED),ttl:R(1.4,2.2),fade:.4,delay:.2}); }
      return m?3:3.8; },
    Coffee(o){ const x=W/2, m=o.m;
      if(!m) act(2.6,u=>{ const e=u<.3?pop(u/.3):1, a=u>.8?1-(u-.8)/.2:1; cx.save(); cx.globalAlpha=a; cup(x,H*.6-u*H*.08,Math.min(W*.2,80)*e); cx.restore(); });
      for(let i=0;i<(m?6:18)*dens;i++) add({sh:'wisp',x:x+R(-26,26),y:H*.58,vx:R(-8,8),vy:R(-110,-70),sway:R(10,22),s:R(14,24),grow:22,ttl:R(1.6,2.4),fade:.5,delay:R(0,1.2)});
      for(let i=0;i<(m?4:10)*dens;i++) add({sh:'heart',x:x+R(-30,30),y:H*.56,vx:R(-20,20),vy:R(-130,-80),sway:R(14,30),rot:R(-.4,.4),s:R(6,11),c:pick(PINK),ttl:R(1.6,2.4),fade:.4,delay:R(.2,1.4)});
      return 3; },
    'Golden Heart'(o){ const m=o.m, sx=W*.8, sy=H*.88, ex=W*.5, ey=H*.34; let acc=0, burst=false;
      act(m?2.4:3.2,(u,dt)=>{ const k=Math.min(1,u/.78), e=ease(k), q=1-e, x=q*q*sx+2*q*e*W*.98+e*e*ex, y=q*q*sy+2*q*e*H*.5+e*e*ey;
        const sc=(.45+.55*pop(Math.min(1,u/.25)))*(1+Math.sin(u*14)*.03), s=Math.min(W*.2,86)*sc*(m?.8:1), a=u>.84?1-(u-.84)/.16:1;
        glow(x,y,s*2.4,'rgba(251,191,36,'+(.5*a).toFixed(2)+')'); cx.save(); cx.globalAlpha=a; cx.translate(x,y); gheart(s); cx.restore();
        acc+=dt*(m?45:100); while(acc>1&&k<1){ acc--; add({sh:'spark',x:x+R(-s*.5,s*.5),y:y+s*.35+R(0,s*.6),vx:R(-14,14),vy:R(10,55),s:R(2,6.5),c:pick(['#fff',...GOLD]),tw:1,ttl:R(.7,1.5),fade:.6}); }
        if(u>=.78&&!burst){ burst=true; for(let i=0;i<(m?10:26)*dens;i++){ const b=R(0,6.283), v=R(60,200); add({sh:i%3?'spark':'heart',x:ex,y:ey,vx:Math.cos(b)*v,vy:Math.sin(b)*v-30,g:90,drag:1.2,s:R(4,10),c:pick(GOLD),tw:1,ttl:R(.9,1.6),fade:.5}); } } });
      return m?2.6:3.4; },
    'Luxury Ride'(o){ const s=Math.min(W*.7,340)/200, y0=H*.9, m=o.m, D=m?2.2:3.4; let acc=0;
      act(D,u=>{ const a=u<.12?u/.12:u>.8?(1-u)/.2:1, g=cx.createLinearGradient(0,H*.55,0,H); g.addColorStop(0,'rgba(20,6,16,0)'); g.addColorStop(1,'rgba(20,6,16,'+(.6*a).toFixed(2)+')'); cx.fillStyle=g; cx.fillRect(0,H*.55,W,H*.45); });
      act(D,(u,dt)=>{ const k=Math.min(1,u/.88), cxp=-230*s+(W+460*s)*smooth(k), bob=Math.sin(u*40)*1.2*s;
        if(!m) glow(cxp+110*s,y0-30*s,150*s,'rgba(255,236,170,.38)');
        car(cxp,y0+bob,s,cxp*.06); acc+=dt*(m?60:110); while(acc>1){ acc--;
          add({sh:'spark',x:cxp-90*s+R(-20,60)*s,y:y0+R(-70,6)*s,vx:-R(20,140),vy:R(-30,10),s:R(2.5,6.5),c:pick(['#fff',...GOLD]),tw:1,ttl:R(.7,1.4),fade:.5});
          if(Math.random()<.4) add({sh:'streak',x:cxp-100*s,y:y0+R(-60,6)*s,vx:-R(260,520),s:R(30,90)*s,c:pick(['#fff','#fde68a']),ttl:R(.35,.6),fade:.5}); } });
      return m?2.4:3.6; },
    'Diamond Ring'(o){ const x=W/2, y=H*.42, m=o.m, R2=Math.max(W,H);
      if(!m){
        act(3.8,u=>{ const a=u<.12?u/.12:u>.82?(1-u)/.18:1; cx.save(); cx.globalCompositeOperation='lighter'; cx.translate(x,y); cx.rotate(u*.9); cx.globalAlpha=.36*a;
          for(let i=0;i<18;i++){ cx.rotate(6.283/18); const w=(i%2?9:20)*(1+.25*Math.sin(u*12+i)); cx.fillStyle=i%3?'#fde68a':'#fff7d6'; cx.beginPath(); cx.moveTo(0,0); cx.lineTo(-w,-R2); cx.lineTo(w,-R2); cx.closePath(); cx.fill(); } cx.restore(); });
        act(3.8,u=>{ const k=Math.min(1,u/.3), e=pop(k), yy=y-(1-ease(k))*H*.3, a=u>.84?1-(u-.84)/.16:1, s=Math.min(W*.24,104)*e; glow(x,yy,s*2.8,'rgba(255,240,190,.55)'); cx.save(); cx.globalAlpha=a; cx.translate(x,yy); cx.scale(.3+.7*Math.abs(Math.cos(u*3.6)),1);
          cx.strokeStyle='#fbbf24'; cx.lineWidth=s*.17; cx.beginPath(); cx.arc(0,s*.52,s*.66,0,6.283); cx.stroke(); cx.strokeStyle='#b7791f'; cx.lineWidth=s*.04; cx.beginPath(); cx.arc(0,s*.52,s*.6,0,6.283); cx.stroke();
          cx.translate(0,-s*.32); cx.fillStyle='#f0f9ff'; SH.gem(s*.5); const sw=(u*3)%1; if(sw<.4){ cx.fillStyle='rgba(255,255,255,'+(.9*Math.sin(sw/.4*3.14)).toFixed(2)+')'; cx.translate(-s*.3+sw*s*1.5,-s*.2); SH.spark(s*.3); } cx.restore(); });
        act(.55,u=>{ cx.fillStyle='rgba(255,255,255,'+(.7*(1-u)).toFixed(2)+')'; cx.fillRect(0,0,W,H); },.25); }
      for(let i=0;i<(m?26:90)*dens;i++){ const a=R(0,6.283), d=R(40,W*.5); add({sh:'spark',x:x+Math.cos(a)*d,y:y+Math.sin(a)*d*.9,vy:R(-12,12),s:R(4,12),c:pick(['#fff','#fff',...GOLD]),tw:1,ttl:R(1.2,2.4),fade:.5,delay:R(.2,1.8)}); }
      return m?2.6:4.2; },
    Goal(o){
      act(3.6,u=>{ const a=u<.1?u/.1:u>.7?(1-u)/.3:1, g=cx.createRadialGradient(W/2,-H*.05,0,W/2,-H*.05,H*.55); g.addColorStop(0,'rgba(255,236,150,'+(.9*a).toFixed(2)+')'); g.addColorStop(1,'rgba(255,236,150,0)'); cx.fillStyle=g; cx.fillRect(0,0,W,H); });
      for(let b=0;b<4;b++){ const fx=R(W*.2,W*.8), fy=R(H*.12,H*.42), dl=b*.45; for(let j=0;j<30*dens;j++){ const a=R(0,6.283), v=R(90,200); add({sh:'streak',x:fx,y:fy,vx:Math.cos(a)*v,vy:Math.sin(a)*v,g:50,drag:1.5,rot:a,s:R(10,20),c:pick(GOLD),ttl:R(.9,1.3),fade:.5,delay:dl}); } }
      for(let i=0;i<70*dens;i++) add({sh:'heart',x:R(0,W),y:R(-H*.3,-10),vx:R(-20,20),vy:R(110,200),sway:R(20,45),rot:R(-.4,.4),vr:R(-1,1),s:R(5,11),c:pick(GOLD),ttl:R(2.4,3.6),fade:.2,delay:R(0,1.4)});
      for(let i=0;i<70*dens;i++) add({sh:'rect',x:R(0,W),y:R(-H*.3,-10),vx:R(-30,30),vy:R(120,230),sway:R(20,50),rot:R(0,6.3),vr:R(-6,6),fl:R(4,9),s:R(2.5,5),c:pick(CONF),ttl:R(2.4,3.6),fade:.2,delay:R(0,1.4)});
      return 4.2; },
    Tip(o){ const n=Math.min(60,Math.round((8+(o.cost||5)*.6)*dens*(o.m?.5:1)));
      for(let i=0;i<n;i++) add({sh:'coin',x:R(0,W),y:R(-H*.3,-10),vy:R(170,300),g:140,fl:R(5,10),s:R(9,15),ttl:R(2.2,3.2),fade:.2,delay:R(0,1.1),rot:R(-.4,.4)});
      return 3.4; },
    Emoji(o){ const t=o.tier, n=Math.round((6+t*5)*dens*(o.m?.5:1)), ch=o.emoji||'💖';
      for(let i=0;i<n;i++) add({sh:'emoji',ch,x:W/2+R(-60,60),y:H*.72,vx:R(-90,90),vy:R(-300,-150),g:200,s:R(13,22),rot:R(-.5,.5),vr:R(-1,1),ttl:R(1.6,2.4),fade:.35,delay:R(0,.35)});
      if(t>=3) for(let i=0;i<24*dens;i++) add({sh:'spark',x:R(0,W),y:R(H*.2,H*.8),s:R(4,9),c:pick(GOLD),tw:1,ttl:R(1,2),fade:.5,delay:R(0,1)});
      return 2.6; }
  };

  /* ----- premium gifts: video clips (VID) and photo cards (IMGS). Files live in GIFT_ASSETS. blend = the clip has a black background, so it is
     screen-blended and the black disappears; otherwise it plays as a framed card. They always count as cinematic (tier 4, one at a time). ----- */
  const VID={'Candy Parade':{src:'candy-parade.mp4',dur:10,veil:.5},'Tender Kiss':{src:'tender-kiss.mp4',dur:10,veil:.5,port:1},'Orchard Blessing':{src:'orchard-blessing.mp4',dur:10,veil:.5},'Sweet Heaven':{src:'sweet-heaven.mp4',dur:10,veil:.5},'Movie Date':{src:'movie-date.mp4',dur:10,veil:.5},'Chocolate Fountain':{src:'chocolate-fountain.mp4',dur:10,veil:.5},'Studio Premiere':{src:'studio-premiere.mp4',dur:10,veil:.5,port:1},'Teddy Bear':{src:'teddy-bear.mp4',dur:10,veil:.55},'Royal Drum':{src:'royal-drum.mp4',dur:10,blend:1,veil:.35},'Heart Link Token':{src:'heart-link-token.mp4',dur:10,blend:1,veil:.4},
    'Champions Cup':{src:'champions-cup.mp4',dur:10,veil:.6},'Football Arena':{src:'football-arena.mp4',dur:10,veil:.6},
    'Swallow & Soup':{src:'swallow-soup.mp4',dur:10,blend:1,veil:.45},'Football':{src:'football.mp4',dur:10,blend:1,veil:.4},'Dance Party':{src:'dance-party.mp4',dur:10,blend:1,veil:.4},
    'Diamond Guitar':{src:'diamond-guitar.mp4',dur:10,blend:1,veil:.4},'Diamond SUV':{src:'diamond-suv.mp4',dur:10,veil:.6},'Money Gun':{src:'money-gun.webm',dur:10,alpha:1,veil:.3},
    'Crystal Penlight':{src:'crystal-penlight.mp4',dur:10,blend:1,veil:.4},'Universe':{src:'universe.mp4',dur:10,blend:1,veil:.4},'Loyal Shepherd':{src:'loyal-shepherd.mp4',dur:10,blend:1,veil:.4,port:1},'Golden Lion':{src:'golden-lion.mp4',dur:10,blend:1,veil:.4,port:1},
    'Heart Link Bouquet':{src:'heartlink-bouquet.mp4',dur:10,veil:.55,port:1},'Heart Link Chronometer':{src:'heartlink-chronometer-v2.mp4',dur:10,blend:1,veil:.4},'Heart Link Victory':{src:'heartlink-victory.mp4',dur:10,veil:.6},
    'Kisser':{src:'kisser.mp4',dur:10,blend:1,veil:.2,port:1,full:1},   /* blend: the clip has a pure black background, so the black disappears. full: plays big over the host in a live room instead of parking beside the chat feed */
    'Dream Team':{src:'dream-team.mp4',dur:10,blend:1,veil:.4,port:1},'Royal Limousine':{src:'royal-limousine.mp4',dur:10,blend:1,veil:.4,port:1},
    'Coin Vault':{src:'coin-vault-v2.mp4',dur:20,veil:.55},
    'Gift Box':{src:'gift-box.mp4',dur:10,veil:.5},'Aura Nocturne':{src:'aura-nocturne.mp4',dur:10,veil:.5},'Heart Windmill':{src:'heart-windmill.mp4',dur:10,veil:.5},
    'Private Jet':{src:'private-jet.mp4',dur:10,veil:.55},'Luxury Yacht':{src:'luxury-yacht.mp4',dur:10,veil:.55}};
  const NOALPHA=/^((?!chrome|android|crios|edg).)*(safari|iphone|ipad)/i.test((navigator&&navigator.userAgent)||'');   // Safari/iOS can't play transparent WebM: screen-blend it instead
  const IMGS={'Princess':'princess.webp'}, IC={};
  function getImg(n){ let im=IC[n]; if(!im){ im=new Image(); im.onload=()=>{ im._ok=1; }; im.onerror=()=>{ im._bad=1; }; im.src=GIFT_ASSETS+IMGS[n]; IC[n]=im; } return im; }
  const ART={'Rose':'rose.webp'}, AC={};
  function getArt(n){ let im=AC[n]; if(!im){ im=new Image(); im.onload=()=>{ im._ok=1; }; im.src=GIFT_ASSETS+ART[n]; AC[n]=im; } return im; }
  function preload(n){ try{ const c=VID[n]; if(c&&!c.pre){ const v=document.createElement('video'); v.preload='auto'; v.muted=true; v.src=GIFT_ASSETS+c.src; c.pre=v; } if(IMGS[n]) getImg(n); if(ART[n]) getArt(n); }catch{} }
  function rrect(x,y,w,h,r){ cx.beginPath(); cx.moveTo(x+r,y); cx.arcTo(x+w,y,x+w,y+h,r); cx.arcTo(x+w,y+h,x,y+h,r); cx.arcTo(x,y+h,x,y,r); cx.arcTo(x,y,x+w,y,r); cx.closePath(); }
  function vidScene(o){ const c=VID[o.name], layer=cv&&cv.parentNode;
    if(o.m||!layer){ for(let i=0;i<30*dens;i++) add({sh:'spark',x:R(0,W),y:R(H*.2,H*.8),s:R(4,10),c:pick(GOLD),tw:1,ttl:R(1,2),fade:.5,delay:R(0,.8)}); return 2.4; }
    const wrap=document.createElement('div'); wrap.className='fx-vid'+((c.blend&&!o.dock)?' dark':(c.blend||(c.alpha&&NOALPHA))?' blend':c.alpha?' alpha':' card');      // dark: outside a live room the clip's black background stays visible (only live rooms see through it)
    const v=document.createElement('video');
    v.setAttribute('playsinline',''); v.playsInline=true; v.preload='auto'; v.muted=!snd; v.src=GIFT_ASSETS+c.src; wrap.appendChild(v); layer.appendChild(wrap);
    if(o.dock&&!c.full){ const ms=document.getElementById('msgs'); if(ms){ const ar=layer.getBoundingClientRect(), mr=ms.getBoundingClientRect();   // live room: park the clip beside the chat feed
        if(mr.height>80){ wrap.classList.add('dock'); if(c.port) wrap.classList.add('port'); wrap.style.cssText='right:'+Math.round(ar.right-mr.right+8)+'px;bottom:'+Math.round(ar.bottom-mr.bottom+8)+'px;width:'+Math.round(c.port?Math.min(mr.width*.36,210):Math.min(mr.width*.56,320))+'px;max-height:'+Math.round(mr.height-16)+'px'; } } }
    const dim=!(o.dock&&!c.full); let over=false; const end=()=>{ if(over) return; over=true; if(dim) veilUntil=0; wrap.classList.remove('on'); try{ v.pause(); }catch{} setTimeout(()=>wrap.remove(),700); };
    const fail=()=>{ if(over) return; end(); SC.Emoji(Object.assign({},o,{tier:4})); kick(); };   // clip could not load: fall back to an emoji burst
    v.addEventListener('ended',end); v.addEventListener('error',fail);
    v.addEventListener('timeupdate',()=>{ if(v.duration&&v.currentTime>v.duration-.7) wrap.classList.remove('on'); });
    const go=()=>{ if(over) return; wrap.classList.add('on'); if(dim){ veilLvl=Math.max(now()<veilUntil?veilLvl:0,Math.min(c.veil,.4)); veilUntil=Math.max(veilUntil,now()+Math.min(c.dur,(isFinite(v.duration)&&v.duration>0?v.duration:c.dur))+.4); kick(); } const pr=v.play(); if(pr&&pr.catch) pr.catch(()=>{ v.muted=true; const p2=v.play(); if(p2&&p2.catch) p2.catch(fail); }); };   // blocked with sound? retry muted
    if(v.readyState>=3) go(); else v.addEventListener('canplay',go,{once:true});
    setTimeout(()=>{ if(!over&&v.readyState<2) fail(); },12000);   // slow mobile data: give a clip 12s to start before falling back to the emoji burst
    setTimeout(end,(c.dur+1)*1000);
    return c.dur; }
  function photoScene(n,o,cfg){ const im=getImg(n), D=cfg.D; let fb=false;
    if(o.m){ for(let i=0;i<30*dens;i++) add({sh:'spark',x:R(0,W),y:R(H*.2,H*.8),s:R(4,10),c:pick(GOLD),tw:1,ttl:R(1,2),fade:.5,delay:R(0,.8)}); return 2.4; }
    act(D,u=>{ if(im._bad){ if(!fb){ fb=true; SC.Emoji(Object.assign({},o,{tier:4})); } return; } if(!im._ok) return;
      const slide=cfg.mode==='slide', k=Math.min(1,u/cfg.in), e=slide?ease(k):pop(k), a=u>.86?1-(u-.86)/.14:1, cw=Math.min(W*cfg.wf,cfg.max), ch=cw*im.naturalHeight/im.naturalWidth, zoom=1+u*.06;
      const x=W/2+(slide?(1-e)*W*.9:0), y=H*cfg.y, sc=slide?zoom:Math.max(.01,e)*zoom;
      cx.save(); cx.globalAlpha=a; cx.translate(x,y); if(!slide) cx.rotate((1-Math.min(1,e))*-.25); cx.scale(sc,sc);
      glow(0,0,cw*.85,cfg.glow);
      cx.save(); rrect(-cw/2,-ch/2,cw,ch,cw*.05); cx.clip(); cx.drawImage(im,-cw/2,-ch/2,cw,ch);
      const sw=(u-cfg.sw)/.22; if(sw>0&&sw<1){ const bx=-cw/2+(cw+ch)*sw-ch*.5, g=cx.createLinearGradient(bx-ch*.25,-ch/2,bx+ch*.25,ch/2); g.addColorStop(0,'rgba(255,255,255,0)'); g.addColorStop(.5,'rgba(255,255,255,.45)'); g.addColorStop(1,'rgba(255,255,255,0)'); cx.fillStyle=g; cx.fillRect(-cw/2,-ch/2,cw,ch); }
      cx.globalCompositeOperation='lighter'; cfg.over(u,cw,ch); cx.restore();
      rrect(-cw/2,-ch/2,cw,ch,cw*.05); cx.strokeStyle=cfg.edge; cx.lineWidth=2; cx.stroke(); cx.restore(); });
    for(let i=0;i<70*dens;i++) add({sh:'spark',x:W/2+R(-W*.45,W*.45),y:H*cfg.y+R(-H*.22,H*.22),s:R(4,11),c:pick(['#fff',...GOLD]),tw:1,ttl:R(1,2.2),fade:.5,delay:R(.3,2.6)});
    if(cfg.mode==='slide') for(let i=0;i<16*dens;i++) add({sh:'streak',x:R(W*.6,W*1.1),y:H*cfg.y+R(-H*.12,H*.12),vx:-R(500,900),rot:Math.PI,s:R(40,110),c:pick(['#fff','#fde68a','#fca5a5']),ttl:R(.3,.55),fade:.5,delay:R(0,.35)});
    return D; }
  const PHOTO={
    'Princess':{mode:'pop',in:.25,wf:.92,max:460,y:.42,glow:'rgba(244,114,182,.38)',edge:'rgba(253,230,138,.85)',sw:.42,D:4.2,
      over(u,cw,ch){ [[.5,.42],[.37,.33],[.63,.33],[.5,.24]].forEach((h,i)=>glow(-cw/2+h[0]*cw,-ch/2+h[1]*ch,cw*(i?.06:.1),'rgba(255,214,235,'+(.8*(.55+.45*Math.sin(u*16+i*1.7))).toFixed(2)+')')); }}
  };
  Object.keys(VID).forEach(k=>{ SC[k]=vidScene; });
  Object.keys(PHOTO).forEach(k=>{ SC[k]=o=>photoScene(k,o,PHOTO[k]); });

  function upd(p,dt){ if(p.delay>0){ p.delay-=dt; return true; } p.t+=dt; if(p.t>=p.ttl) return false;
    if(p.drag){ const k=Math.max(0,1-p.drag*dt); p.vx*=k; p.vy*=k; } p.vy+=p.g*dt;
    p.x+=p.vx*dt+(p.sway?Math.cos(p.t*2.4+p.sp)*p.sway*dt:0); p.y+=p.vy*dt; p.rot+=p.vr*dt; if(p.grow) p.s+=p.grow*dt; return p.y<H+80&&p.y>-H*.5; }
  function drawP(p){ const u=p.t/p.ttl; let a=p.a; if(u>1-p.fade) a*=Math.max(0,(1-u)/p.fade); else if(p.t<.12) a*=p.t/.12; if(a<=.01) return;
    cx.save(); cx.globalAlpha=a; cx.translate(p.x,p.y); if(p.rot) cx.rotate(p.rot); const sc=p.tw?.45+.55*Math.abs(Math.sin(p.t*7+p.sp)):1;
    if(p.fl) cx.scale(Math.cos(p.t*p.fl+p.sp),1); cx.fillStyle=p.c; SH[p.sh](p.s*sc,p); cx.restore(); }
  function frame(ts){ raf=0; const dt=Math.min(.05,(ts-lt)/1000||.016); lt=ts;
    cx.setTransform(dpr,0,0,dpr,0,0); cx.clearRect(0,0,W,H);
    const vt=now()<veilUntil?veilLvl:0; veil+=(vt-veil)*Math.min(1,dt*5); if(veil>.01){ cx.fillStyle='rgba(46,10,36,'+veil.toFixed(3)+')'; cx.fillRect(0,0,W,H); }
    let j=0; for(let i=0;i<A.length;i++){ const a=A[i]; if(a.d>0){ a.d-=dt; A[j++]=a; continue; } a.t+=dt; if(a.t>=a.ttl) continue; cx.save(); a.fn(a.t/a.ttl,dt); cx.restore(); A[j++]=a; } A.length=j;
    j=0; for(let i=0;i<P.length;i++){ const p=P[i]; if(upd(p,dt)){ if(p.delay<=0) drawP(p); P[j++]=p; } } P.length=j;
    if(P.length||A.length||veil>.01||vt>0) kick(); else cx.clearRect(0,0,W,H); }
  function kick(){ if(!raf&&cv){ raf=requestAnimationFrame(frame); } }

  function ping(tier){ if(!snd) return; try{ ac=ac||new (window.AudioContext||window.webkitAudioContext)(); if(ac.state==='suspended') ac.resume();
      [[880],[659,880],[523,659,880],[523,659,784,1047,1319]][tier-1].forEach((f,i)=>{ const o=ac.createOscillator(), g=ac.createGain(), t0=ac.currentTime+i*.09; o.type='sine'; o.frequency.value=f; g.gain.setValueAtTime(0,t0); g.gain.linearRampToValueAtTime(.06,t0+.02); g.gain.exponentialRampToValueAtTime(.0001,t0+.5); o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0+.55); }); }catch{} }
  function banner(o,n){ if(!box||!o.from||(!o.name&&!o.preview)) return; box.textContent=''; box.className='fx-banner t'+o.tier;
    const el=(t,c,x)=>{ const e=document.createElement(t); if(c) e.className=c; if(x!==undefined) e.textContent=x; return e; };
    const b=t=>el('b','',t), ini=String(o.from||'?').trim().charAt(0).toUpperCase()||'?', av=el('span','fx-av');
    if(o.photo){ const im=document.createElement('img'); im.alt=''; im.src=o.photo; im.onerror=()=>{ im.remove(); av.textContent=ini; }; av.append(im); } else av.textContent=ini;
    const tx=el('span','fx-txt');
    if(o.preview) tx.append('Preview · ',b(o.name)); else if(o.name==='Tip') tx.append(b(o.from),' tipped ',b((o.cost||0)+' tokens')); else tx.append(b(o.from),' sent '+(/^[aeiou]/i.test(o.name)?'an ':'a '),b(o.name),' (+'+(o.cost||0)+' tokens)');
    box.append(av,tx);
    if(o.emoji){ const ic=el('span','fx-ic'); const h=ico(o.emoji); if(h.indexOf('<i ')===0) ic.innerHTML=h; else ic.textContent=String(o.emoji); box.append(ic); }
    if(n>1) box.append(el('span','fx-x','x'+n));
    void box.offsetWidth; box.classList.add('on'); clearTimeout(bt); bt=setTimeout(()=>box.classList.remove('on'),o.tier>=3?3600:2300); }

  function run(o){ if(!mount()) return 1; size(); const d=(SC[o.name]||SC.Emoji)(o)||2.5;
    if(!o.m&&!VID[o.name]){ veilLvl=Math.max(now()<veilUntil?veilLvl:0,VID[o.name]?VID[o.name].veil:VEIL[o.tier-1]); veilUntil=Math.max(veilUntil,now()+d); }
    if(!VID[o.name]||o.m) ping(o.m?1:o.tier); kick(); return d; }   // the clips bring their own sound
  function launch(o){ if(!o.m) banner(o,1); const d=run(o); if(o.m) return; if(o.tier>=3){ bigBusy=true; setTimeout(()=>{ bigBusy=false; next(); },d*1000); } else { smallN++; setTimeout(()=>{ smallN--; next(); },d*700); } }
  function next(){ while(Q.length){ const o=Q[0]; if(o.tier>=3?bigBusy:smallN>=4) break; Q.shift(); launch(o); } }
  const tierOf=(name,c)=>{ c=Number(c)||0; if(VID[name]||IMGS[name]) return 4; if(name==='Tip') return c>=100?3:c>=20?2:1; return c<10?1:c<50?2:c<100?3:4; };

  function play(opt){ if(!on||!opt) return; const o={name:opt.name,emoji:opt.emoji,cost:Number(opt.cost)||0,from:opt.from,photo:opt.photo,preview:!!opt.preview,dock:!!opt.dock,m:false}; o.tier=tierOf(o.name,o.cost);
    if(reduce){ mount(); banner(o,1); return; }
    const key=(o.from||'')+'|'+(o.name||o.emoji), t=now();
    if(!o.preview&&o.name&&combo&&combo.key===key&&t-combo.t<4.5){ combo.n++; combo.t=t; o.m=true; banner(o,combo.n); launch(o); return; }
    combo=o.preview?null:{key,n:1,t};
    if(o.tier>=3&&bigBusy){ Q.push(o); if(Q.length>5) Q.splice(Q.findIndex(x=>x.tier<3)>=0?Q.findIndex(x=>x.tier<3):0,1); return; }
    if(o.tier<3&&smallN>=4){ if(o.tier>1) Q.push(o); return; }
    launch(o); }

  return { play, preload, clip:n=>VID[n]?GIFT_ASSETS+VID[n].src:null,
    get on(){ return on; }, get snd(){ return snd; },
    setOn(v){ on=!!v; try{ localStorage.setItem(LS,on?'1':'0'); }catch{} if(!on){ P=[]; A=[]; Q=[]; veilUntil=0; try{ document.querySelectorAll('.fx-vid').forEach(e=>e.remove()); }catch{} } },
    setSnd(v){ snd=!!v; try{ localStorage.setItem(LSS,snd?'1':'0'); }catch{} },
    _t:{ SC, get P(){ return P; }, get A(){ return A; }, frame:()=>frame(performance.now()+16), setW(w,h){ W=w; H=h; } } };
})();

/* giftAnim(emoji, {name, cost, from}): called when a gift/tip/sticker is sent or arrives. */
function giftAnim(emoji,o){ o=o||{}; try{ GiftFX.play({emoji,name:o.name,cost:o.cost,from:o.from,photo:o.photo,dock:!!(conv&&conv.type==='room')}); }catch(e){ console.warn('gift fx',e); } }
function fxPaint(){ const a=$('gfFxBtn'), b=$('gfSndBtn'); if(a){ a.classList.toggle('on',GiftFX.on); a.innerHTML=`<i class="fa-solid fa-wand-magic-sparkles"></i> Effects ${GiftFX.on?'on':'off'}`; }
  if(b){ b.classList.toggle('on',GiftFX.snd); b.innerHTML=`<i class="fa-solid fa-volume-${GiftFX.snd?'high':'xmark'}"></i> Sound ${GiftFX.snd?'on':'off'}`; } }
(function(){      // comments sheet: swipe up on the handle or title to fill the whole screen, swipe down to shrink or close
  const sh=document.getElementById('lbCm'); if(!sh) return; let y0=null;
  const grab=e=>e.target.closest&&e.target.closest('#lbGrab,.fl-lb-cmh')&&!e.target.closest('button');
  sh.addEventListener('touchstart',e=>{ y0=grab(e)?e.touches[0].clientY:null; },{passive:true});
  sh.addEventListener('touchend',e=>{ if(y0==null) return; const dy=e.changedTouches[0].clientY-y0; y0=null;
    if(dy<-35) sh.classList.add('full'); else if(dy>35){ if(sh.classList.contains('full')) sh.classList.remove('full'); else window.mfToggleCm&&window.mfToggleCm(false); } },{passive:true});
  const g=document.getElementById('lbGrab'); if(g) g.addEventListener('click',()=>sh.classList.toggle('full'));
})();
expose({ giftReplay, toggleFx(){ GiftFX.setOn(!GiftFX.on); fxPaint(); },
  toggleFxSound(){ GiftFX.setSnd(!GiftFX.snd); fxPaint(); },
  previewGift(){ const g=GIFTS.find(x=>x.name===gfSel); if(!g) return; if(!GiftFX.on){ GiftFX.setOn(true); fxPaint(); } GiftFX.play({name:g.name,emoji:g.emoji,cost:g.cost,from:'You',preview:true,dock:false}); } });
const TEST_ADMIN_EMAILS = ['heartlink43+review@gmail.com','heartlink43@gmail.com'];
const isTestAdmin = () => TEST_ADMIN_EMAILS.includes(((auth.currentUser && auth.currentUser.email) || '').toLowerCase());   // UI only: the server decides who really gets free gifts
const giftCtx = () => ({ type: conv.type==='room' ? 'room' : 'chat', id: conv.path.split('/')[1] });   // matches/{id}/messages or rooms/{id}/messages
let gfSel=null;
const gfTarget=()=>{ const room=conv.type==='room', to=room?conv.hostId:conv.oid, u=userMap[to];
  const name=room?((rs&&rs.room&&rs.room.hostName)||'the host'):((u&&u.name)||conv.title||'them');
  const photo=room?((rs&&rs.room&&rs.room.hostPhoto)||fbPhoto(name)):(u?firstPhoto(u):fbPhoto(name));
  return {to,name,photo,self:to===me&&!isTestAdmin(),room}; };
function gfPaint(){
  const t=gfTarget(), bal=meData.tokens||0, g=GIFTS.find(x=>x.name===gfSel), cta=$('gfCta');
  $('gfBal').textContent=isTestAdmin()?'∞':bal.toLocaleString(); fxPaint(); { const pv=$('gfPrev'); if(pv) pv.classList.toggle('hidden',!g||t.self); }
  $('giftGrid').innerHTML=GIFTS.map(x=>`<button type="button" onclick="giftPick('${x.name}')" class="gf-card${gfSel===x.name?' sel':''}${t.self?' dim':''}">${gfSel===x.name?'<i class="fa-solid fa-check gf-tick"></i>':''}<span class="em">${gIcon(x)}</span><b>${x.name}</b><span class="cost"><i class="fa-solid fa-coins"></i> ${x.cost}</span></button>`).join('');
  cta.dataset.topup='';
  if(t.self){ cta.disabled=true; cta.textContent='You can’t gift yourself'; return; }
  if(!g){ cta.disabled=true; cta.textContent='Select a gift'; return; }
  cta.disabled=false;
  if(bal<g.cost&&!isTestAdmin()){ cta.dataset.topup='1'; cta.textContent=`Top up tokens (${g.cost-bal} more needed)`; return; }
  cta.textContent=`Send ${g.name} · ${g.cost} tokens`;
}
expose({
  openGift(){ if(!conv) return; const t=gfTarget(); gfSel=null;
    $('gfAv').src=t.photo; $('gfName').textContent=t.name;
    $('gfNote').innerHTML=t.self?`<div class="gf-note"><i class="fa-solid fa-circle-info" style="margin-top:2px"></i><span>${t.room?'This is your own live room. Gifts and tips come from your viewers.':'You can’t send a gift to yourself.'}</span></div>`:'';
    $('tipRow').classList.toggle('hidden',!(t.room&&!t.self)); $('tipAmt').value='';
    $('gfChips').innerHTML=[5,10,20,50].map(n=>`<button type="button" onclick="tipPick(${n})">${n}</button>`).join('');
    gfPaint(); show('giftModal'); },
  giftPick(name){ gfSel=name; try{ GiftFX.preload(name); }catch{} gfPaint(); },
  tipPick(n){ $('tipAmt').value=n; [...$('gfChips').children].forEach(b=>b.classList.toggle('on',+b.textContent===n)); },
  async sendGift(name){
    if(name) gfSel=name; const g=GIFTS.find(x=>x.name===gfSel); if(!g||!conv) return; if(gfTarget().self) return;
    const b=$('gfCta'); if(b.dataset.topup==='1'){ closeModal('giftModal'); show('checkoutModal'); return; }
    b.disabled=true; b.textContent='Sending…';
    try{ await api('/chat/gift',{giftName:g.name,context:giftCtx()}); closeModal('giftModal'); giftAnim(g.emoji,{name:g.name,cost:g.cost,from:'You'}); gfSel=null; }
    catch(e){ closeModal('giftModal'); if(e.status===402) show('checkoutModal'); else toast(e.message||'Could not send the gift'); }
  },
  async sendTip(){
    const a=Math.floor(+$('tipAmt').value); if(!a||a<1) return toast('Enter an amount to tip.'); if(conv.hostId===me&&!isTestAdmin()) return toast('You can’t tip yourself.');
    if((meData.tokens||0)<a&&!isTestAdmin()){ closeModal('giftModal'); show('checkoutModal'); return; }
    try{ await api('/chat/gift',{tokens:a,context:giftCtx()}); $('tipAmt').value=''; closeModal('giftModal'); giftAnim('🪙',{name:'Tip',cost:a,from:'You'}); }
    catch(e){ closeModal('giftModal'); if(e.status===402) show('checkoutModal'); else toast(e.message||'Could not send the tip'); }
  }
});

/* ---------- DIRECT MESSAGES (start a chat with anyone, no match needed) ---------- */
expose({
  async startDM(oid,opts){
    if(oid===me) return toast("You can't message yourself.");
    if(blocked.has(oid)||blockedBy.has(oid)) return toast("You can't message this person.");
    let u=userMap[oid]||allUsers.find(x=>x.id===oid);
    if(!u){ try{ const sn=await getDoc(doc(db,'users',oid)); if(sn.exists()) u=userMap[oid]={id:oid,...sn.data()}; }catch(e){ console.warn('startDM load',e); } }
    if(!u) return toast('Could not open the chat. Try again.');
    if(!(await pvCanMessage(oid))) return;
    const mid=[me,oid].sort().join('_'), ref=doc(db,'matches',mid);
    try{
      const s=await getDoc(ref);
      if(!s.exists()) await setDoc(ref,{members:[me,oid],names:{[me]:meData.name,[oid]:u.name},dm:true,createdAt:serverTimestamp()});
    }catch(e){ console.error('startDM',e); return toast('Could not open the chat.'); }
    closeModal('profileModal');
    if(opts&&opts.popup){ await window.openChat(mid,oid); if(conv&&conv.oid===oid) $('convView').classList.add('cv-sheet'); }   // pop-up over the swipe screen, no tab change
    else { switchTab('chats'); window.openChat(mid,oid); }
  }
});

/* ---------- VOICE NOTES + EMOJI / PREMIUM STICKER CATALOG (chat) ---------- */
const VOICE_MAX=180;                      // seconds (the server allows the same)
const fmtDur=s=>{ s=Math.max(0,Math.floor(Number(s)||0)); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
const lastLabel=m=>!m?'':m.type==='media'?(m.once?'🔒 ':'')+(m.kind==='video'?'🎥 Video':m.kind==='file'?'📄 Document':'📷 Photo'):m.type==='voice'?'🎤 Voice message':m.type==='sticker'?((m.emoji||'')+' Sticker').trim():(m.text||'');
const playUrl=u=>String(u).replace(/\.[a-z0-9]+$/i,'.mp3');   // Cloudinary turns any recording into mp3, so every phone can play it

/* Mic button shows when the box is empty (chats only); send button shows when there is text or you are editing. */
function syncComposer(){
  const inp=$('msgInput'), mic=$('micBtn'), snd=$('sendBtn'); if(!inp||!mic||!snd) return;
  const chat=!!conv&&conv.type==='chat', has=inp.value.trim().length>0, tagged=(()=>{ try{ return !!cRep; }catch{ return false; } })(), showMic=chat&&!has&&!editing&&!tagged;      // v-share: no mic while a message is tagged (old: showMic=chat&&!has&&!editing)
  mic.classList.toggle('hidden',!showMic); snd.classList.toggle('hidden',showMic);
  try{ fmtSync(); }catch{}
}

/* ----- recorder ----- */
let rec=null;
const pickMime=()=>['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg;codecs=opus'].find(t=>window.MediaRecorder&&MediaRecorder.isTypeSupported(t))||'';
function recNote(t){ $('recNote').textContent=t||''; $('recNote').classList.toggle('hidden',!t); $('recWave').classList.toggle('hidden',!!t); }
function drawLive(r){
  const w=$('recWave'), N=28; if(!w) return; if(w.children.length!==N) w.innerHTML='<i></i>'.repeat(N);
  const last=r.peaks.slice(-N);
  [...w.children].forEach((el,i)=>{ const v=last[i-(N-last.length)]; el.style.height=(v==null?4:Math.max(8,Math.min(100,v)))+'%'; });
}
async function startRec(){
  if(rec||!conv||conv.type!=='chat') return;
  if(blocked.has(conv.oid)||blockedBy.has(conv.oid)) return toast("You can't message this person.");
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder) return toast('Voice notes are not supported on this browser.');
  cancelEdit(); closeEmoji();
  let stream;
  try{ stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}}); }
  catch(e){ return toast(e&&e.name==='NotAllowedError'?'Allow microphone access to record voice notes.':'No microphone found.'); }
  if(rec||!conv){ stream.getTracks().forEach(t=>t.stop()); return; }
  let mr; try{ const mime=pickMime(); mr=new MediaRecorder(stream,mime?{mimeType:mime}:undefined); }
  catch(e){ stream.getTracks().forEach(t=>t.stop()); return toast('Voice notes are not supported on this browser.'); }
  const r=rec={mr,stream,chunks:[],mime:mr.mimeType||'audio/webm',t0:Date.now(),peaks:[],blob:null,bars:[],dur:0,up:null,sending:false,matchId:conv.matchId,ctx:null,tick:null,clock:null};
  r.stopped=new Promise(res=>{ mr.onstop=res; });
  mr.ondataavailable=e=>{ if(e.data&&e.data.size) r.chunks.push(e.data); };
  mr.onerror=()=>{ toast('Recording failed.'); endRec(); };
  mr.start(250);
  try{                                           // live level meter (and the waveform that is saved with the note)
    const AC=window.AudioContext||window.webkitAudioContext; r.ctx=new AC(); r.ctx.resume&&r.ctx.resume();
    const an=r.ctx.createAnalyser(); an.fftSize=256; r.ctx.createMediaStreamSource(stream).connect(an);
    const buf=new Uint8Array(an.fftSize);
    r.tick=setInterval(()=>{ an.getByteTimeDomainData(buf); let s=0; for(const v of buf){ const d=(v-128)/128; s+=d*d; }
      r.peaks.push(Math.min(100,Math.round(Math.sqrt(s/buf.length)*320))); drawLive(r); },100);
  }catch{}
  r.clock=setInterval(()=>{ const s=(Date.now()-r.t0)/1000; $('recTime').textContent=fmtDur(s); if(s>=VOICE_MAX) sendRec(); },250);
  recNote(''); $('recTime').textContent='0:00'; $('recSend').disabled=false;
  $('recBar').classList.remove('hidden'); $('composer').classList.add('hidden');
}
function endRec(){
  const r=rec; if(!r) return; rec=null;
  clearInterval(r.clock); clearInterval(r.tick);
  try{ if(r.mr.state!=='inactive'){ r.mr.onstop=null; r.mr.stop(); } }catch{}
  try{ r.stream.getTracks().forEach(t=>t.stop()); }catch{}
  try{ r.ctx&&r.ctx.close(); }catch{}
  $('recBar').classList.add('hidden'); $('composer').classList.remove('hidden'); $('recWave').innerHTML=''; recNote(''); $('recSend').disabled=false;
}
async function finishCapture(r){
  if(r.blob) return;
  clearInterval(r.clock); clearInterval(r.tick);
  const ms=Date.now()-r.t0; r.dur=Math.max(1,Math.round(ms/1000)); r.tooShort=ms<1000;
  if(r.mr.state!=='inactive') r.mr.stop();
  await r.stopped;
  r.stream.getTracks().forEach(t=>t.stop()); try{ r.ctx&&r.ctx.close(); }catch{}
  r.blob=new Blob(r.chunks,{type:r.mime});
  const n=32, p=r.peaks;                          // squeeze the level history into 32 bars for the playback waveform
  if(p.length>=n){ const step=p.length/n, bars=[];
    for(let i=0;i<n;i++){ const a=Math.floor(i*step), sl=p.slice(a,Math.max(a+1,Math.floor((i+1)*step))); bars.push(sl.reduce((x,y)=>x+y,0)/sl.length); }
    const mx=Math.max(...bars,1); r.bars=bars.map(v=>Math.max(8,Math.round(v/mx*100))); }
}
async function sendRec(){
  const r=rec; if(!r||r.sending) return; r.sending=true;
  $('recSend').disabled=true; recNote('Sending…');
  try{
    await finishCapture(r);
    if(r.tooShort){ toast('Too short. Keep the mic going a little longer.'); endRec(); return; }
    if(!r.up){                                    // upload once; a retry reuses the file that is already up
      const sig=await api('/chat/voice-signature'), ext=/mp4|aac/.test(r.mime)?'m4a':/ogg/.test(r.mime)?'ogg':'webm';
      const fd=new FormData(); fd.append('file',r.blob,'voice.'+ext); fd.append('api_key',sig.apiKey); fd.append('timestamp',sig.timestamp); fd.append('signature',sig.signature); fd.append('folder',sig.folder);
      const j=await (await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/video/upload`,{method:'POST',body:fd})).json();
      if(!j.secure_url||!j.public_id) throw new Error(j.error?.message||'Upload failed');
      r.up={url:j.secure_url,publicId:j.public_id};
    }
    await api('/chat/send-voice',{matchId:r.matchId,url:r.up.url,publicId:r.up.publicId,duration:Math.min(r.dur,VOICE_MAX),peaks:r.bars});
    endRec();
  }catch(e){
    console.error('voice',e); if(rec!==r) return;
    r.sending=false; $('recSend').disabled=false; recNote('Not sent. Tap send to try again.');
    toast(e.status===429||e.status===403?e.message:'Could not send the voice note.');
  }
}
function cancelRec(){ if(rec&&!rec.sending) endRec(); }
window.addEventListener('pagehide',()=>endRec());

/* ----- player ----- */
let vn=null, vnRate=1;                            // vn = {id,audio} (one note plays at a time)
const vnEl=id=>$('msgs').querySelector(`[data-vn="${id}"]`);
function vnPaint(id,pct,playing){
  const e=vnEl(id); if(!e) return;
  const bars=e.querySelectorAll('.fl-vn-wave i'), n=Math.round(pct*bars.length);
  bars.forEach((b,i)=>b.classList.toggle('on',i<n));
  e.querySelector('.fl-vn-play i').className=playing?'fa-solid fa-pause':'fa-solid fa-play';
}
function vnStop(){
  if(!vn) return; const {id,audio}=vn; vn=null;
  audio.onpause=audio.onended=audio.onerror=audio.ontimeupdate=audio.onplay=null; audio.pause(); audio.removeAttribute('src'); audio.load();
  vnPaint(id,0,false); const t=vnEl(id)?.querySelector('.fl-vn-t'); if(t) t.textContent=fmtDur(conv?.msgs.get(id)?.duration);
}
function vnPlay(id){
  if(vn&&vn.id===id){ if(vn.audio.paused) vn.audio.play().catch(()=>{}); else vn.audio.pause(); return; }
  const m=conv?.msgs.get(id); if(!m||!m.url) return;
  vnStop();
  const a=new Audio(playUrl(m.url)); a.preload='auto'; vn={id,audio:a};
  const dur=()=>isFinite(a.duration)&&a.duration>0?a.duration:(m.duration||1);
  a.onplay=()=>{ a.playbackRate=vnRate; vnPaint(id,a.currentTime/dur(),true); };
  a.onpause=()=>{ if(vn&&vn.id===id) vnPaint(id,a.currentTime/dur(),false); };
  a.ontimeupdate=()=>{ vnPaint(id,a.currentTime/dur(),!a.paused); const t=vnEl(id)?.querySelector('.fl-vn-t'); if(t) t.textContent=fmtDur(a.currentTime); };
  a.onended=()=>vnStop();
  a.onerror=()=>{ toast('Could not play this voice note.'); vnStop(); };
  a.play().catch(()=>{ if(vn&&vn.id===id){ toast('Could not play this voice note.'); vnStop(); } });
}
function vnSeek(ev,id){
  if(!vn||vn.id!==id) return vnPlay(id);
  const r=ev.currentTarget.getBoundingClientRect(), pct=Math.min(1,Math.max(0,(ev.clientX-r.left)/r.width)), a=vn.audio;
  const d=isFinite(a.duration)&&a.duration>0?a.duration:(conv?.msgs.get(id)?.duration||0); if(d) a.currentTime=pct*d;
}
function vnSpeed(){
  vnRate=vnRate===1?1.5:vnRate===1.5?2:1;
  document.querySelectorAll('.fl-vn-spd').forEach(b=>{ b.textContent=vnRate+'×'; }); if(vn) vn.audio.playbackRate=vnRate;
}
function peaksFor(id,m){
  if(Array.isArray(m.peaks)&&m.peaks.length>3) return m.peaks.map(n=>Math.max(8,Math.min(100,Number(n)||0)));
  let h=0; for(const c of id) h=(h*31+c.charCodeAt(0))>>>0;      // no saved waveform: draw a steady one from the id
  return Array.from({length:32},()=>{ h=(h*1664525+1013904223)>>>0; return 18+(h>>>24)%70; });
}
function voiceRow(id,m,mine){
  const bars=peaksFor(id,m).map(p=>`<i style="height:${p}%"></i>`).join('');
  return `<div data-mid="${id}" class="flex items-end gap-1 ${mine?'justify-end':'justify-start'}"><div class="max-w-[84%] px-3 py-2 rounded-2xl ${mine?'bg-pink-600':'bg-gray-800'}">${m.fwd?FWD_TAG:''}<div class="fl-vn" data-vn="${id}"><button type="button" class="fl-vn-play" onclick="vnPlay('${id}')" aria-label="Play voice note"><i class="fa-solid fa-play"></i></button><div class="fl-vn-mid" onclick="vnSeek(event,'${id}')"><div class="fl-vn-wave">${bars}</div><span class="fl-vn-t">${fmtDur(m.duration)}</span></div><button type="button" class="fl-vn-spd" onclick="vnSpeed()">${vnRate}×</button><button type="button" class="fl-vn-more" onclick="msgMenu('${id}')" aria-label="Voice note options"><i class="fa-solid fa-ellipsis-vertical"></i></button></div><span class="fl-mt">${msgClock(m.createdAt?.toMillis?.())}</span></div>${tickSlot(id,m,mine)}</div>`;
}
function stickerRow(id,m,mine){
  return `<div data-mid="${id}" class="flex items-end gap-1 ${mine?'justify-end':'justify-start'}"><div ${mine?`onclick="msgMenu('${id}')"`:''} class="fl-stk${mine?' mine':''}"><span class="fl-stk-e">${ico(m.emoji)}</span><small>${esc(m.name||'')}</small><span class="fl-mt" style="display:block;text-align:right">${msgClock(m.createdAt?.toMillis?.())}</span></div>${tickSlot(id,m,mine)}</div>`;
}

/* ----- emoji panel: free emoji + premium stickers (tokens) ----- */
const FREE_EMOJI={
  Smileys:'😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 😶 😐 😑 😬 🙄 😯 😴 🤤 😷 🤒 🤕 😈 💀 👻 🤡'.split(' '),
  Love:'❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 😍 🥰 😘 💋 💌 🌹 🥀 🌷 🌸 💐 💏 💑 😻'.split(' '),
  Gestures:'👍 👎 👏 🙌 👐 🤲 🤝 🙏 ✌️ 🤞 🤟 🤘 👌 🤏 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 🤙 💪 ✍️ 🤳 🙋 🙆 🙅 🤷 🤦 👀 🧠'.split(' '),
  Party:'🎉 🎊 🎈 🎁 🎂 🍰 🥂 🍾 🎆 🎇 ✨ 🌟 ⭐ 💫 🔥 💯 🎶 🎵 🎤 🎧 💃 🕺 🎯 🏆 🥇 👑 💎 🎀 🧸'.split(' '),
  Food:'🍕 🍔 🍟 🌭 🌮 🌯 🍗 🍖 🍣 🍜 🍝 🍩 🍪 🍫 🍬 🍭 🍦 🍓 🍒 🍑 🍉 🍍 🥭 🍌 🍎 🍋 🥑 🌽 ☕ 🍵 🍷 🍸 🍹 🍺 🥤 🧁'.split(' '),
  Nature:'🌞 🌙 ⛅ 🌈 ⚡ ❄️ 🌊 🌴 🌺 🌻 🍀 🐶 🐱 🦋 🐝 🦄 🐼 🐯 🦁 🚗 ✈️ 🚀 🏖️ 🏝️ 🗺️ 🏠 🌍 📸 🎬 ⚽ 🏀'.split(' '),
};
/* Premium catalog. Keep ids, names and prices in sync with STICKERS in server.js (the server price always wins). */
const EMO_PACKS=[
  {name:'Romance',tag:'Rose gold',items:[{id:'cupid',e:'💘',n:'Cupid',c:3},{id:'rose',e:'🌹',n:'Red Rose',c:3},{id:'letter',e:'💌',n:'Love Letter',c:3},{id:'teddy',e:'🧸',n:'Teddy Hug',c:4},{id:'cheers',e:'🥂',n:'Cheers',c:4},{id:'choc',e:'🍫',n:'Sweet Treat',c:3}]},
  {name:'Royal',tag:'Fit for a crown',items:[{id:'crown',e:'👑',n:'Crown',c:10},{id:'diamond',e:'💎',n:'Diamond',c:15},{id:'seal',e:'⚜️',n:'Royal Seal',c:8},{id:'peacock',e:'🦚',n:'Peacock',c:8},{id:'castle',e:'🏰',n:'Castle',c:12},{id:'trophy',e:'🏆',n:'Champion',c:10}]},
  {name:'Luxe Life',tag:'Go big',items:[{id:'bubbly',e:'🍾',n:'Champagne',c:12},{id:'money',e:'💰',n:'Money Bag',c:10},{id:'jet',e:'✈️',n:'Private Jet',c:25},{id:'island',e:'🏝️',n:'Island Escape',c:20},{id:'yacht',e:'🛥️',n:'Yacht',c:30},{id:'ride',e:'🏎️',n:'Fast Ride',c:20}]},
  {name:'Sparkle',tag:'Light it up',items:[{id:'fire',e:'🔥',n:'Fire',c:2},{id:'spark',e:'✨',n:'Sparkles',c:2},{id:'star',e:'🌟',n:'Shining Star',c:3},{id:'fw',e:'🎆',n:'Fireworks',c:5},{id:'spk',e:'🎇',n:'Sparkler',c:4},{id:'rbow',e:'🌈',n:'Rainbow',c:4}]},
];
const STK=Object.fromEntries(EMO_PACKS.flatMap(p=>p.items).map(s=>[s.id,s]));
let emo={tab:'free',cat:'Recent',sel:null,busy:false};
const emoRecents=()=>{ try{ return JSON.parse(localStorage.getItem('flc_emo_recent')||'[]'); }catch{ return []; } };
function renderBuy(){
  const b=$('emoBuy'), s=STK[emo.sel]; if(!s||emo.tab!=='prem'){ b.classList.add('hidden'); return; }
  const have=meData?.tokens||0, short=have<s.c;
  b.innerHTML=`<span class="fl-buy-e">${ico(s.e)}</span><div class="flex-1 min-w-0"><b>${esc(s.n)}</b><small>${s.c} tokens${short?' · you need '+(s.c-have)+' more':''}</small></div><button type="button" class="fl-buy-btn" onclick="emoSend()">${short?'Get tokens':'Send'}</button>`;
  b.classList.remove('hidden');
}
function renderEmoji(){
  const prem=emo.tab==='prem', body=$('emoBody'), cats=$('emoCats'), rc=emoRecents();
  $('emoTabFree').classList.toggle('on',!prem); $('emoTabPrem').classList.toggle('on',prem);
  $('emoBal').classList.toggle('hidden',!prem); $('emoBalN').textContent=meData?.tokens||0;
  cats.classList.toggle('hidden',prem);
  if(!prem){
    $('emoBuy').classList.add('hidden');
    if(emo.cat==='Recent'&&!rc.length) emo.cat='Smileys';
    const names=[...(rc.length?['Recent']:[]),...Object.keys(FREE_EMOJI)];
    cats.innerHTML=names.map(n=>`<button type="button" class="${n===emo.cat?'on':''}" onclick="emoCat('${n}')">${n}</button>`).join('');
    const list=emo.cat==='Recent'?rc:(FREE_EMOJI[emo.cat]||[]);
    body.innerHTML=`<div class="fl-emo-grid">${list.map(ch=>`<button type="button" onclick="emoAdd('${ch}')">${ch}</button>`).join('')}</div>`;
    body.scrollTop=0; return;
  }
  body.innerHTML=EMO_PACKS.map(p=>`<div class="fl-pack"><h4>${esc(p.name)}<span>${esc(p.tag)}</span></h4><div class="fl-pgrid">${p.items.map(s=>`<button type="button" class="fl-pc${emo.sel===s.id?' sel':''}" data-id="${s.id}" onclick="emoPick('${s.id}')"><span>${ico(s.e)}</span><b>${esc(s.n)}</b><em><i class=\"fa-solid fa-coins fl-ic\"></i> ${s.c}</em></button>`).join('')}</div></div>`).join('');
  renderBuy();
}
function toggleEmoji(){
  const p=$('emojiPanel'); if(!p.classList.contains('hidden')) return closeEmoji();
  if(!conv) return; emo.sel=null; if(conv.type!=='chat') emo.tab='free';
  p.classList.remove('hidden'); $('emojiBtn').classList.add('on'); renderEmoji(); $('msgs').scrollTop=$('msgs').scrollHeight;
}
function closeEmoji(){ const p=$('emojiPanel'); if(!p) return; p.classList.add('hidden'); $('emojiBtn').classList.remove('on'); emo.sel=null; }
function emoTab(t){ if(t==='prem'&&conv?.type!=='chat') return; emo.tab=t; emo.sel=null; renderEmoji(); }
function emoCat(n){ emo.cat=n; renderEmoji(); }
function emoAdd(ch){
  const i=$('msgInput'), s=i.selectionStart??i.value.length, e=i.selectionEnd??s;
  i.value=i.value.slice(0,s)+ch+i.value.slice(e);
  try{ i.setSelectionRange(s+ch.length,s+ch.length); }catch{}
  try{ localStorage.setItem('flc_emo_recent',JSON.stringify([ch,...emoRecents().filter(x=>x!==ch)].slice(0,24))); }catch{}
  syncComposer();
}
function emoPick(id){
  emo.sel=emo.sel===id?null:id;
  document.querySelectorAll('.fl-pc').forEach(b=>b.classList.toggle('sel',b.dataset.id===emo.sel));   // no full re-render, so the list keeps its scroll spot
  renderBuy();
}
async function emoSend(){
  const s=STK[emo.sel]; if(!s||!conv||conv.type!=='chat'||emo.busy) return;
  if(blocked.has(conv.oid)||blockedBy.has(conv.oid)) return toast("You can't message this person.");
  if((meData?.tokens||0)<s.c){ closeEmoji(); return show('checkoutModal'); }
  emo.busy=true; const btn=document.querySelector('.fl-buy-btn'); if(btn) btn.disabled=true;
  try{ await api('/chat/sticker',{matchId:conv.matchId,stickerId:s.id}); closeEmoji(); giftAnim(s.e); }
  catch(e){ if(e.status===402){ closeEmoji(); show('checkoutModal'); } else { toast(e.status===429||e.status===403?e.message:'Could not send the sticker. Try again.'); if(btn) btn.disabled=false; } }
  finally{ emo.busy=false; }
}
expose({ syncComposer, startRec, sendRec, cancelRec, vnPlay, vnSeek, vnSpeed, toggleEmoji, closeEmoji, emoTab, emoCat, emoAdd, emoPick, emoSend });


/* ---------- PHOTOS + VIDEOS in chat, with WhatsApp-style view-once ---------- */
const MEDIA_MAX={image:15*1024*1024,video:100*1024*1024,file:10*1024*1024}, VIDEO_SEC=300;
let mq=null;      // the photo/video being prepared: {file,kind,once,dur,w,h,url,up,sending,matchId}
let mv=null;      // the item open in the full-screen viewer: {id,once}
const mThumb=m=>{ const u=m.url||''; if(!u) return '';
  return m.kind==='video' ? u.replace('/video/upload/','/video/upload/so_0,w_480,c_limit,q_auto/').replace(/\.[a-z0-9]+$/i,'.jpg')
                          : u.replace('/image/upload/','/image/upload/w_480,c_limit,q_auto,f_auto/'); };
function pickMedia(){ if(!conv||conv.type!=='chat') return; if(blocked.has(conv.oid)||blockedBy.has(conv.oid)) return toast("You can't message this person."); closeEmoji(); $('mediaFile').click(); }
function squash(file){            // phone photos are huge: shrink to 1600px JPEG before upload (GIFs left alone)
  return new Promise(res=>{
    if(file.type==='image/gif') return res(null);
    const u=URL.createObjectURL(file), im=new Image();
    im.onload=()=>{ try{ const k=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight)), w=Math.round(im.naturalWidth*k), h=Math.round(im.naturalHeight*k), c=document.createElement('canvas'); c.width=w; c.height=h; c.getContext('2d').drawImage(im,0,0,w,h);
      c.toBlob(b=>{ URL.revokeObjectURL(u); res(b?{blob:b,w,h}:null); },'image/jpeg',.86); }catch{ URL.revokeObjectURL(u); res(null); } };
    im.onerror=()=>{ URL.revokeObjectURL(u); res(null); }; im.src=u;
  });
}
async function mediaChosen(inp){
  const f=inp.files&&inp.files[0]; inp.value=''; if(!f||!conv||conv.type!=='chat') return;
  const ext=(/\.(pdf|docx?)$/i.exec(f.name)||[])[1]?.toLowerCase()||'';
  const kind=ext?'file':f.type.startsWith('video/')?'video':f.type.startsWith('image/')?'image':'';
  if(!kind) return toast('Choose a photo, video, PDF or Word file.');
  if(f.size>MEDIA_MAX[kind]) return toast(kind==='file'?'That document is too large (max 10 MB).':kind==='video'?'That video is too large (max 100 MB).':'That photo is too large (max 15 MB).');
  endMedia(); mq={file:f,kind,once:false,dur:0,w:0,h:0,url:'',up:null,sending:false,ext,name:f.name,size:f.size};
  $('msOnce').classList.toggle('hidden',kind==='file'); $('msHint').classList.toggle('hidden',kind==='file');
  if(kind==='file'){
    $('msPrev').innerHTML=`<div class="fl-doc big"><i class="fa-solid ${docIcon(f.name)}"></i><div><b>${esc(f.name)}</b><small>${docSize(f.size)}</small></div></div>`;
  }else if(kind==='image'){
    const sq=await squash(f); if(sq){ mq.file=sq.blob; mq.w=sq.w; mq.h=sq.h; }
    mq.url=URL.createObjectURL(mq.file);
    if(!mq.w){ await new Promise(r=>{ const im=new Image(); im.onload=()=>{ mq.w=im.naturalWidth; mq.h=im.naturalHeight; r(); }; im.onerror=r; im.src=mq.url; }); }
    $('msPrev').innerHTML=`<img src="${mq.url}" alt="">`;
  }else{
    mq.url=URL.createObjectURL(f);
    const ok=await new Promise(r=>{ const v=document.createElement('video'), tm=setTimeout(()=>r(false),6000); v.preload='metadata'; v.onloadedmetadata=()=>{ clearTimeout(tm); mq.dur=isFinite(v.duration)?v.duration:0; mq.w=v.videoWidth; mq.h=v.videoHeight; r(true); }; v.onerror=()=>{ clearTimeout(tm); r(false); }; v.src=mq.url; });
    if(!ok){ mq.dur=0; mq.w=0; mq.h=0; $('msPrev').innerHTML=`<div class="fl-doc big"><i class="fa-solid fa-film"></i><div><b>${esc(f.name||'Video')}</b><small>${docSize(f.size)} · preview not available</small></div></div>`; }      // the phone can't preview this format, but it can still be sent
    else{
      if(mq.dur>VIDEO_SEC+1){ endMedia(); return toast('Videos can be up to 5 minutes.'); }
      $('msPrev').innerHTML=`<video src="${mq.url}" controls playsinline muted></video>`; }
  }
  $('msCap').value=''; $('msProg').classList.add('hidden'); $('msGo').disabled=false; paintOnce(); show('mediaSend');
}
function paintOnce(){
  const on=!!mq&&mq.once; $('msOnce').classList.toggle('on',on); $('msOnce').setAttribute('aria-pressed',on);
  $('msHint').innerHTML=on?'<b>View once is ON.</b> It disappears after they open it. They cannot replay it, and it is deleted from our servers.':'Tap <b>1</b> to let them see it only once.';
}
function toggleOnce(){ if(!mq||mq.sending||mq.up) return; mq.once=!mq.once; paintOnce(); }
function endMedia(){ if(mq&&mq.url){ try{ URL.revokeObjectURL(mq.url); }catch{} } mq=null; const p=$('msPrev'); if(p) p.innerHTML=''; closeModal('mediaSend'); }
function cancelMedia(){ if(mq&&mq.sending&&!mq.failed) return toast('Still sending…'); endMedia(); }
function uploadCloud(sig,file,kind,onp){
  return new Promise((res,rej)=>{
    const fd=new FormData(); fd.append('file',file,kind==='video'?(file.name||'video.mp4'):kind==='file'?(file.name||'document'):'photo.jpg'); if(sig.publicId) fd.append('public_id',sig.publicId);
    fd.append('api_key',sig.apiKey); fd.append('timestamp',sig.timestamp); fd.append('signature',sig.signature); if(sig.folder) fd.append('folder',sig.folder); if(sig.type) fd.append('type',sig.type);
    const x=new XMLHttpRequest(); x.open('POST',`https://api.cloudinary.com/v1_1/${sig.cloudName}/${kind==='video'?'video':kind==='file'?'raw':'image'}/upload`);
    x.upload.onprogress=e=>{ if(e.lengthComputable) onp(Math.round(e.loaded/e.total*100)); };
    x.onload=()=>{ let j={}; try{ j=JSON.parse(x.responseText); }catch{} (j.secure_url&&j.public_id)?res({url:j.secure_url,publicId:j.public_id}):rej(new Error(j.error?.message||'Upload failed')); };
    x.onerror=()=>rej(new Error('Network error')); x.send(fd);
  });
}
async function sendMedia(){
  const q=mq; if(!q||q.sending||!conv||conv.type!=='chat') return;
  if(blocked.has(conv.oid)||blockedBy.has(conv.oid)) return toast("You can't message this person.");
  q.sending=true; q.failed=false; q.matchId=conv.matchId; $('msGo').disabled=true; $('msProg').classList.remove('hidden');
  const bar=$('msProg').firstElementChild; bar.style.width='3%';
  try{
    if(!q.up){ const sig=await api('/chat/media-signature',{kind:q.kind,once:q.once,ext:q.ext}); q.up=await uploadCloud(sig,q.file,q.kind,p=>{ bar.style.width=Math.max(3,p)+'%'; }); }
    await api('/chat/send-media',{matchId:q.matchId,kind:q.kind,once:q.once,url:q.up.url,publicId:q.up.publicId,caption:$('msCap').value.trim().slice(0,300),duration:Math.round(q.dur||0),w:q.w||0,h:q.h||0,...(q.kind==='file'?{name:q.name,size:q.size}:{}),...(cRep?{replyTo:cRep}:{})});
    if(mq===q){ endMedia(); cReplyClear(); }
  }catch(e){
    console.error('media',e,e&&e.data); if(mq!==q) return; q.sending=false; q.failed=true; $('msGo').disabled=false; bar.style.width='0';
    toast(e&&e.message&&!/^(Failed to fetch|Network error|Load failed)$/i.test(e.message)?e.message:'Could not send. Check your connection and tap send to try again.');
  }
}
function mediaRow(id,m,mine){
  const vid=m.kind==='video', noun=vid?'Video':m.kind==='file'?'Document':'Photo', capT=lkNoMedia(m.caption), cap=capT?`<p class="fl-mcap">${esc(capT)}</p>`:'';
  let body;
  if(m.once){
    if(m.opened) body=`<div class="fl-once-card done"><span class="fl-once-ic">1</span><div><b>${noun} · Opened</b><small>${mine?'They viewed it':'You viewed it'}</small></div></div>`;
    else if(mine) body=`<div class="fl-once-card" onclick="msgMenu('${id}')"><span class="fl-once-ic">1</span><div><b>${noun}</b><small>View once · not opened yet</small></div></div>`;
    else body=`<div class="fl-once-card" onclick="mediaOpen('${id}')"><span class="fl-once-ic">1</span><div><b>${noun}</b><small>Tap to view once</small></div></div>`;
  }else if(m.kind==='file'){
    body=`<div class="fl-doc" onclick="mediaOpen('${id}')"><i class="fa-solid ${docIcon(m.name)}"></i><div><b>${esc(m.name||'Document')}</b><small>${docSize(m.size)} · Tap to open</small></div></div>`;
  }else{
    const r=(m.w&&m.h)?Math.max(.62,Math.min(1.5,m.w/m.h)):1;
    body=`<div class="fl-media" style="aspect-ratio:${r.toFixed(3)}" onclick="mediaOpen('${id}')"><img src="${esc(mThumb(m))}" loading="lazy" alt="">${vid?'<span class="fl-media-play"><i class="fa-solid fa-play"></i></span>':''}${vid&&m.duration?`<em>${fmtDur(m.duration)}</em>`:''}</div>`;
  }
  return `<div data-mid="${id}" class="flex items-end gap-1 ${mine?'justify-end':'justify-start'}">${mine?`<button type="button" class="fl-mm" onclick="msgMenu('${id}')" aria-label="Options"><i class="fa-solid fa-ellipsis-vertical"></i></button>`:''}<div class="fl-mbub${mine?' mine':''}">${m.fwd?FWD_TAG:''}${rpQuote(m)}${body}${m.once&&m.opened?'':cap}<span class="fl-mt">${msgClock(m.createdAt?.toMillis?.())}</span></div>${!mine&&conv.type==='chat'&&!m.once?`<button type="button" class="fl-mm" onclick="msgMenu('${id}')" aria-label="Options"><i class="fa-solid fa-ellipsis-vertical"></i></button>`:''}${tickSlot(id,m,mine)}</div>`;
}
async function mediaOpen(id){
  const m=conv?.msgs.get(id); if(!m||m.type!=='media'||mv) return;
  if(!m.once) return showViewer(m,m.url,false,id);
  if(m.from===me||m.opened) return;
  mv={id,once:true,loading:true};
  try{ const r=await api('/chat/media-open',{matchId:conv.matchId,messageId:id}); if(!mv||mv.id!==id) return; mv.loading=false; showViewer(m,r.url,true); }
  catch(e){ mv=null; toast(e.status===410?'This was already opened.':'Could not open it. Try again.'); }
}
const docIcon=n=>/\.pdf$/i.test(n||'')?'fa-file-pdf':'fa-file-word';
const docSize=b=>b>1048576?(b/1048576).toFixed(1)+' MB':Math.max(1,Math.round((b||0)/1024))+' KB';
const docLib=src=>new Promise((ok,no)=>{ const s=document.createElement('script'); s.src=src; s.onload=ok; s.onerror=()=>{ s.remove(); no(new Error('Viewer did not load')); }; document.head.appendChild(s); });
async function docFetch(url,id){      // straight from the file host first; if that is blocked (PDF delivery off, CORS), the server fetches it for the two people in the chat
  try{ const r=await fetch(url); if(r.ok) return await r.arrayBuffer(); }catch{}
  if(!id||!conv||conv.type!=='chat') throw new Error('File unavailable');
  const t=await auth.currentUser.getIdToken();
  const r=await fetch(API_BASE+'/chat/doc',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify({matchId:conv.matchId,messageId:id})});
  if(!r.ok) throw new Error('File unavailable ('+r.status+')'); return r.arrayBuffer();
}
async function showDoc(m,url,token){
  const st=$('mvStage'), name=m.name||'Document', live=()=>mv===token;
  st.innerHTML=`<div class="fl-doc-bar"><b>${esc(name)}</b><button type="button">Download</button></div><div class="fl-doc-body">Loading…</div>`;
  const body=st.lastElementChild; let buf;
  st.querySelector('button').onclick=()=>{ if(!buf) return window.open(url,'_blank','noopener'); const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([buf])); a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),4000); };
  try{
    buf=await docFetch(url,token&&token.id); if(!live()) return;
    if(/\.pdf$/i.test(url)){
      const base='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
      if(!window.pdfjsLib){ await docLib(base+'pdf.min.js'); await docLib(base+'pdf.worker.min.js'); }
      // isEvalSupported:false stops a hostile PDF from running script (files come from other users)
      const pdf=await pdfjsLib.getDocument({data:buf.slice(0),isEvalSupported:false}).promise, total=Math.min(pdf.numPages,30); body.textContent='';
      for(let i=1;i<=total&&live();i++){ const p=await pdf.getPage(i), vp=p.getViewport({scale:Math.min(2.5,(body.clientWidth||360)*Math.min(devicePixelRatio||1,2)/p.getViewport({scale:1}).width)}), c=document.createElement('canvas');
        c.width=vp.width; c.height=vp.height; body.appendChild(c); await p.render({canvasContext:c.getContext('2d'),viewport:vp}).promise; }
      if(pdf.numPages>total) body.insertAdjacentText('beforeend','Download to see all '+pdf.numPages+' pages.');
    }else if(/\.docx$/i.test(url)){
      if(!window.mammoth) await docLib('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js');
      const out=await mammoth.convertToHtml({arrayBuffer:buf.slice(0)}); if(!live()) return;
      const fr=document.createElement('iframe'); fr.setAttribute('sandbox','');   // no scripts, no access to the app
      fr.srcdoc=`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><meta name="viewport" content="width=device-width"><style>body{font:15px/1.55 sans-serif;padding:14px;word-wrap:break-word}img,table{max-width:100%}td{border:1px solid #ccc;padding:4px}</style>${out.value||'This document is empty.'}`;
      body.textContent=''; body.appendChild(fr);
    }else body.textContent='Old .doc files cannot be previewed. Tap Download to open it.';
  }catch(e){ console.warn('doc preview',e); if(live()) body.textContent='Could not preview this document. Tap Download to open it.'; }
}
function showViewer(m,url,once,mid){
  mv={id:mid||mv?.id||'',once,matchId:conv?.matchId};
  { const sb=$('mvShare'); if(sb) sb.classList.toggle('hidden',!!once); const cb=$('mvCopy'); if(cb) cb.classList.toggle('hidden',!!once); }      // view-once media can never be shared
  const st=$('mvStage'); st.classList.toggle('once',once); st.classList.toggle('doc',m.kind==='file');
  if(m.kind==='file'){ $('mvOnce').classList.add('hidden'); $('mvCap').classList.add('hidden'); show('mvView'); return showDoc(m,url,mv); }
  const list=once?[]:mvList(), at=list.findIndex(x=>x.id===(mid||mv.id));
  if(!once&&list.length>1&&at>=0) return showGallery(list,at);      // several photos/videos in this chat: swipe left / right between them
  $('mvCount').classList.add('hidden');
  st.innerHTML=m.kind==='video'
    ? `<video src="${esc(url)}" controls autoplay playsinline ${once?'controlsList="nodownload noremoteplayback" disablePictureInPicture':''}></video>`
    : `<img src="${esc(url)}" alt="" draggable="false">`;
  const v=st.firstElementChild; if(once&&v) v.oncontextmenu=e=>e.preventDefault();
  $('mvOnce').classList.toggle('hidden',!once);
  const c=$('mvCap'); c.textContent=m.caption||''; c.classList.toggle('hidden',!m.caption);
    show('mvView');
}
function mvShareNow(){ if(mv&&mv.id&&!mv.once) msgShare(mv.id); }      // Share button in the viewer: the photo/video on screen (follows swipes)
function mvCopyNow(){ if(mv&&mv.id&&!mv.once) msgCopyLink(mv.id); }      // Copy link button in the viewer: same link Share would send, for people who do not want to share directly
async function msgCopyLink(id){      // copies our own site link (/v/...) for a photo/video, or the file link for documents and voice notes
  const m=conv&&conv.msgs.get(id); if(!m||m.once||typeof m.url!=='string') return;
  if(typeof Secure!=='undefined'&&Secure.active) return toast('Secure chat is on. Tap the shield at the top to turn it off first.');
  const isV=m.type==='voice', url=isV?playUrl(m.url):m.url; if(!/^https:\/\//.test(url)) return toast('There is no link to copy.');
  const link=(m.kind==='video'||m.kind==='image')&&!isV?(siteMediaLink(url,m.kind)||url):url;
  toast(await copyText(link)?'Link copied':'Could not copy the link.');
}
function mvList(){      // the photos and videos of this chat in the order they appear on screen (view-once and documents are never part of the swipe)
  const out=[], seen=new Set();
  document.querySelectorAll('#msgs [data-mid]').forEach(e=>{ const id=e.dataset.mid, x=conv&&conv.msgs.get(id); if(x&&!seen.has(id)&&x.type==='media'&&!x.once&&x.kind!=='file'&&typeof x.url==='string'&&x.url){ seen.add(id); out.push({id,m:x}); } });
  return out;
}
function showGallery(list,at){
  const st=$('mvStage'), cnt=$('mvCount'), cap=$('mvCap'); let cur=-1;
  $('mvOnce').classList.add('hidden');
  st.innerHTML=`<div class="fl-mv-track">${list.map((x,i)=>`<div class="fl-mv-slide" data-i="${i}">${x.m.kind==='video'?'<video controls playsinline preload="none"></video>':'<img alt="" draggable="false">'}</div>`).join('')}</div>`;
  const tr=st.firstElementChild, slides=[...tr.children];
  const load=i=>{ const x=list[i]; if(!x) return; const el=slides[i].firstElementChild; if(!el.getAttribute('src')) el.setAttribute('src',x.m.url); };
  const go=i=>{
    if(i===cur||i<0||i>=list.length) return; cur=i;
    slides.forEach((sl,j)=>{ const v=sl.querySelector('video'); if(v&&j!==i){ try{ v.pause(); }catch{} } });
    [i-1,i,i+1].forEach(load);
    const m=list[i].m, v=slides[i].querySelector('video'); if(v){ try{ const p=v.play(); if(p&&p.catch) p.catch(()=>{}); }catch{} }
    cnt.textContent=(i+1)+' / '+list.length; cnt.classList.remove('hidden');
    cap.textContent=m.caption||''; cap.classList.toggle('hidden',!m.caption);
    mv.id=list[i].id;
  };
  show('mvView');
  requestAnimationFrame(()=>{ tr.scrollLeft=at*tr.clientWidth; go(at); });
  let t=0; tr.addEventListener('scroll',()=>{ clearTimeout(t); t=setTimeout(()=>go(Math.round(tr.scrollLeft/(tr.clientWidth||1))),60); },{passive:true});
  mvKeys=e=>{ if(e.key==='ArrowRight') tr.scrollBy({left:tr.clientWidth,behavior:'smooth'}); else if(e.key==='ArrowLeft') tr.scrollBy({left:-tr.clientWidth,behavior:'smooth'}); };
  document.addEventListener('keydown',mvKeys);
}
let mvKeys=null;
function syncViewerMark(){}
function closeViewer(){
  const v=mv; mv=null; const st=$('mvStage'); if(!st) return;
  st.querySelectorAll('video').forEach(vd=>{ try{ vd.pause(); vd.removeAttribute('src'); vd.load(); }catch{} });
  if(mvKeys){ document.removeEventListener('keydown',mvKeys); mvKeys=null; }
  const mc=$('mvCount'); if(mc) mc.classList.add('hidden');
  st.innerHTML=''; closeModal('mvView');
  if(v&&v.once&&!v.loading&&v.matchId&&v.id) api('/chat/media-done',{matchId:v.matchId,messageId:v.id}).catch(()=>{});   // server deletes the file
}
document.addEventListener('visibilitychange',()=>{ if(document.hidden&&mv&&mv.once) closeViewer(); });
expose({ syncViewerMark, pickMedia, mediaChosen, toggleOnce, sendMedia, cancelMedia, mediaOpen, closeViewer, mvShareNow, mvCopyNow });

/* ---------- CALLS: Agora carries audio/video, the Render server issues tokens and bills ---------- */
async function api(path,body){
  const t=await auth.currentUser.getIdToken();
  if(FLC_LOCAL&&!API_BASE){ flcServerBox(); throw new Error('Connect to your server first'); }
  const r=await fetch(API_BASE+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t,...(typeof USE_PLAY!=='undefined'&&USE_PLAY?{'X-Client':'play'}:{})},body:JSON.stringify(body||{})});
  const j=await r.json().catch(()=>({}));
  if(!r.ok){ if(FLC_LOCAL&&(r.status===404||r.status===405)) fetch(API_BASE+'/health').then(h=>{ if(!h.ok) throw 0; console.warn('Server is up, but it has no route '+path); }).catch(()=>flcServerBox('The server was not found at '+(API_BASE||'this page')+'. Paste your Render address.')); throw Object.assign(new Error(j.error||('Server error '+r.status)),{status:r.status,code:j.code,data:j}); }
  return j;
}
/* ---------- ringtone (WebAudio, no files) + volume ---------- */
const Ring=(()=>{
  let ctx=null, master=null, iv=null, vol=0.8, seq=0; try{ const v=parseFloat(localStorage.getItem('flc_vol')); if(v>=0&&v<=1) vol=v; }catch{}
  function ensure(){ if(!ctx){ const C=window.AudioContext||window.webkitAudioContext; if(!C) return null; ctx=new C(); master=ctx.createGain(); master.gain.value=vol; master.connect(ctx.destination); }
    if(ctx.state==='suspended') ctx.resume().catch(()=>{}); return ctx; }
  function beep(freqs,t0,dur){ freqs.forEach(f=>{ const o=ctx.createOscillator(), g=ctx.createGain(); o.type='sine'; o.frequency.value=f;
    g.gain.setValueAtTime(0,t0); g.gain.linearRampToValueAtTime(.45,t0+.03); g.gain.setValueAtTime(.45,t0+Math.max(.04,dur-.06)); g.gain.linearRampToValueAtTime(0,t0+dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0+dur+.03); }); }
  return {
    unlock(){ ensure(); },
    end(){ const c=ensure(); if(!c) return; const t=ctx.currentTime+.02; beep([523],t,.14); beep([392],t+.18,.14); beep([294],t+.36,.28); if(navigator.vibrate) navigator.vibrate(60); },   // hang-up tone
    start(mode){ this.stop(); const c=ensure(); if(!c) return; const my=seq;
      const play=mode==='in'?()=>{ const t=ctx.currentTime+.03; beep([880,1109],t,.26); beep([880,1109],t+.38,.26); beep([988,1319],t+.8,.55); if(navigator.vibrate) navigator.vibrate([350,150,350,150,500]); }
        :()=>{ const t=ctx.currentTime+.03; beep([440,480],t,1);  beep([440,480],t+1.2,1); };   // dialling: double ring-back tone
      // the audio engine can still be asleep when a call arrives: ring the moment it is running, never before
      const go=()=>{ if(my!==seq) return; play(); iv=setInterval(()=>{ if(ctx.state!=='running'){ ctx.resume().catch(()=>{}); return; } play(); },mode==='in'?2800:4000); };
      if(c.state==='running') go(); else c.resume().then(go,()=>{}); },
    stop(){ seq++; if(iv){ clearInterval(iv); iv=null; } try{ navigator.vibrate&&navigator.vibrate(0); }catch{} },
    setVol(v){ vol=Math.max(0,Math.min(1,v)); if(master) master.gain.value=vol; try{ localStorage.setItem('flc_vol',String(vol)); }catch{} },
    get vol(){ return vol; }
  };
})();
['pointerdown','touchstart','keydown'].forEach(ev=>window.addEventListener(ev,()=>Ring.unlock(),{passive:true}));

/* ---------- Secure mode: "lock screen" for chats, calls and private rooms ---------- */
/* A web page cannot switch off the phone's own screenshot or screen-recording. What this does: hides the content
   the moment the app loses focus, blocks copy / select / long-press / drag / print, reacts to the PrintScreen key,
   and tiles a watermark with the viewer's name so any leaked capture can be traced. */
const Secure=(()=>{
  const why=new Set(); let away=false, flashing=false, locked=false, ft=null, wmOn=false; try{ wmOn=localStorage.getItem('flc_wm')==='1'; }catch{}   // watermark is OFF by default; the droplet buttons turn it on
  const wm=()=>{ const t=esc(`${(meData&&meData.name)||'Heart Link'} · ${String(me||'').slice(0,6)}`);
    return `<svg xmlns='http://www.w3.org/2000/svg' width='230' height='150'><text x='115' y='80' text-anchor='middle' transform='rotate(-24 115 75)' font-family='sans-serif' font-size='15' font-weight='700' fill='rgba(128,128,140,0.28)'>${t}</text></svg>`; };
  function paint(){
    const on=why.size>0; document.body.classList.toggle('sec-on',on);
    const m=$('secMark'); if(m){ const showWm=wmOn&&(why.has('call')||why.has('room')); m.classList.toggle('hidden',!showWm); if(showWm) m.style.backgroundImage=`url("data:image/svg+xml,${encodeURIComponent(wm())}")`; }
    if(!on) locked=false; const s=$('secShield'); if(s) s.classList.toggle('hidden',!(on&&(away||flashing||locked)));
    const cb=$('secBtn'); if(cb) cb.classList.toggle('on',why.has('chat'));
    const kb=$('callLockBtn'); if(kb) kb.classList.toggle('on',why.has('call'));
    document.querySelectorAll('.wm-btn').forEach(b=>{ b.classList.toggle('on',wmOn); b.setAttribute('aria-pressed',wmOn); });
  }
  const setAway=v=>{ away=v; if(v&&why.size) locked=true; paint(); };
  document.addEventListener('visibilitychange',()=>setAway(document.hidden));
  window.addEventListener('blur',()=>setAway(true)); window.addEventListener('focus',()=>setAway(document.hidden));
  window.addEventListener('pagehide',()=>setAway(true)); window.addEventListener('pageshow',()=>setAway(document.hidden));
  const flash=()=>{ if(!why.size) return; flashing=true; paint(); try{ navigator.clipboard&&navigator.clipboard.writeText(''); }catch{} clearTimeout(ft); ft=setTimeout(()=>{ flashing=false; paint(); },2500); };
  document.addEventListener('keydown',e=>{ if(e.key==='PrintScreen'||((e.ctrlKey||e.metaKey)&&e.shiftKey&&/^[s34]$/i.test(e.key))) flash(); },true);
  document.addEventListener('keyup',e=>{ if(e.key==='PrintScreen') flash(); },true);
  ['contextmenu','copy','cut','dragstart'].forEach(ev=>document.addEventListener(ev,e=>{ if(!why.size) return; const t=e.target; if(ev!=='contextmenu'&&ev!=='dragstart'&&t&&t.closest&&t.closest('input,textarea')) return; e.preventDefault(); },true));
  return { unlock(){ if(!away){ locked=false; flashing=false; paint(); } }, get wm(){ return wmOn; }, setWm(v){ wmOn=!!v; try{ localStorage.setItem('flc_wm',wmOn?'1':'0'); }catch{} paint(); if(typeof syncViewerMark==='function') syncViewerMark(); },
    set(k,on){ if(on) why.add(k); else why.delete(k); paint(); }, has:k=>why.has(k), get active(){ return why.size>0; }, refresh:paint };
})();
const lockKey=c=>'flc_sec_'+(c&&c.matchId||'');
function syncChatLock(c){ let on=false; try{ on=c&&c.type==='chat'&&localStorage.getItem(lockKey(c))==='1'; }catch{} Secure.set('chat',!!on); }
const callPhoto=(id,name)=>{ const u=userMap[id]; return u?firstPhoto(u):fbPhoto(name||''); };

let callUnsub=null, incomingUnsub=null, incoming=null, incomingTimer=null;
const mmss=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');

function openCallUI(title,kind,status,photo){
  const nm=title.includes('•')?title.split('•').slice(1).join('•').trim():title, cv=$('callView');
  cv.classList.remove('live','vid','cv-min'); cv.style.top=cv.style.left=cv.style.right='';
  $('callWho').textContent=nm; $('callStatus').textContent=status||''; $('callTimer').textContent='00:00'; $('callTimer').classList.add('hidden');
  $('callKindPill').innerHTML=`<i class="fa-solid ${kind==='video'?'fa-video':'fa-phone'}"></i> ${kind==='video'?'Video':'Voice'} call`;
  const ph=photo||fbPhoto(nm); $('callAv').innerHTML=`<img src="${esc(ph)}" alt="">`; $('callBg').style.backgroundImage=`url("${ph.replace(/"/g,'%22')}")`;
  $('localVid').classList.toggle('hidden',kind!=='video'); $('remoteVid').classList.add('hidden'); $('voiceIcon').classList.remove('hidden');
  $('cbCam').classList.toggle('hide',kind!=='video'); $('cbFlip').classList.toggle('hide',kind!=='video');
  $('muteBtn').innerHTML='<i class="fa-solid fa-microphone"></i>'; $('muteBtn').classList.remove('on'); $('muteLbl').textContent='Mute';
  $('camBtn').innerHTML='<i class="fa-solid fa-video"></i>'; $('camBtn').classList.remove('on');
  paintSpeaker(false);
  Secure.refresh(); show('callView');
}
function paintSpeaker(off){ const b=$('volBtn'); b.innerHTML=`<i class="fa-solid ${off?'fa-volume-xmark':'fa-volume-high'}"></i>`; b.classList.toggle('on',!off); b.setAttribute('aria-pressed',!off); }
async function joinMedia(c,kind){
  const cl=AgoraRTC.createClient({mode:'rtc',codec:'vp8'}); call.client=cl;
  cl.on('user-published',async(user,mt)=>{
    await cl.subscribe(user,mt);
    if(mt==='video'){ $('remoteVid').classList.remove('hidden'); $('voiceIcon').classList.add('hidden'); $('callView').classList.add('vid'); user.videoTrack.play('remoteVid'); }
    if(mt==='audio'){ call.rAudio=user.audioTrack; try{ user.audioTrack.setVolume(call.spkOff?0:100); }catch{} user.audioTrack.play(); }
  });
  cl.on('user-left',()=>{ if(call&&call.active) window.endCall(); });
  await cl.join(c.appId,c.channel,c.token,c.uid);
  const tracks=[];
  try{
    call.mic=await AgoraRTC.createMicrophoneAudioTrack(); tracks.push(call.mic);
    if(kind==='video'){ call.cam=await openLiveCam(); hlLiveBeauty(call.cam); tracks.push(call.cam); call.cam.play('localVid'); }
  }catch(e){ console.warn('media',e); toast('Microphone/camera blocked. Allow access in your browser to be heard.'); }
  if(tracks.length) await cl.publish(tracks);
}
function watchCall(id){
  callUnsub&&callUnsub();
  callUnsub=onSnapshot(doc(db,'calls',id),s=>{
    const d=s.data(); if(!d||!call||call.id!==id) return;
    if(d.status==='active'&&!call.active) beginActive();
    if(d.status==='ringing'&&d.ringingAt&&!call.active&&!call.ringing&&call.role==='caller'){ call.ringing=true; $('callStatus').textContent='Ringing…'; }
    if(d.status==='ended'||d.status==='declined'){
      toast(d.status==='declined'?'Call declined.':d.endReason==='nofunds'?'Call ended: out of tokens.':'Call ended.');
      cleanupCall();
    }
  });
}
function beginActive(){
  call.active=true; CallKeep.on(); clearTimeout(call.ring); Ring.stop(); $('callView').classList.add('live'); $('callTimer').classList.remove('hidden'); $('callStatus').textContent='Connected';
  call.since=Date.now(); call.timer=setInterval(()=>{ call.secs=Math.round((Date.now()-call.since)/1000); $('callTimer').textContent=mmss(call.secs); },1000);
  if(call.role==='caller'){
    call.src=(meData.promoCredits||0)>0&&meData.gender==='male'?'promo':'paid';
    call.tick=setInterval(async()=>{                      // the server charges each new minute
      try{ const r=await api(`/calls/${call.id}/tick`); if(r&&r.source){ if(call.src==='promo'&&r.source==='paid') toast('Your free minute is used. Calls now cost 10 tokens a minute.'); call.src=r.source; loadEconomy(); } }
      catch(e){ if(e.status===402) show('checkoutModal'); }  // server also ends the call; the snapshot cleans up
    },20000);
  }
}
/* keep a call alive when the screen dims or locks: screen wake lock, a silent audio loop so the browser keeps the page running, and lock-screen controls */
const CallKeep={ lock:null, el:null,
  async on(){ try{ if(navigator.wakeLock&&!this.lock){ this.lock=await navigator.wakeLock.request('screen'); this.lock.addEventListener('release',()=>{ this.lock=null; }); } }catch{}
    try{ if(!this.el){ const n=8000, b=new Uint8Array(44+n), v=new DataView(b.buffer), w=(o,s)=>[...s].forEach((ch,i)=>b[o+i]=ch.charCodeAt(0)); w(0,'RIFF'); v.setUint32(4,36+n,true); w(8,'WAVEfmt '); v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,1,true); v.setUint32(24,8000,true); v.setUint32(28,8000,true); v.setUint16(32,1,true); v.setUint16(34,8,true); w(36,'data'); v.setUint32(40,n,true); b.fill(128,44);
        this.el=new Audio(URL.createObjectURL(new Blob([b],{type:'audio/wav'}))); this.el.loop=true; this.el.volume=.01; }
      this.el.play().catch(()=>{}); }catch{}
    try{ if('mediaSession' in navigator){ navigator.mediaSession.metadata=new MediaMetadata({title:'Heart Link call',artist:'Call in progress'}); navigator.mediaSession.playbackState='playing'; navigator.mediaSession.setActionHandler('hangup',()=>window.endCall()); } }catch{} },
  off(){ try{ this.lock&&this.lock.release(); }catch{} this.lock=null; try{ this.el&&this.el.pause(); }catch{} try{ if('mediaSession' in navigator){ navigator.mediaSession.playbackState='none'; navigator.mediaSession.setActionHandler('hangup',null); } }catch{} } };
document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&call){ if(call.active) CallKeep.on(); if(call.rAudio){ try{ call.rAudio.play(); }catch{} } } });
function callMinimize(){ const cv=$('callView'); if(!cv||!call) return; cv.classList.add('cv-min'); }
function callRestore(){ const cv=$('callView'); if(!cv) return; cv.classList.remove('cv-min'); cv.style.top=cv.style.left=cv.style.right=''; }
(function(){   // drag the floating call window; a tap (no drag) brings the full call screen back
  const tap=document.getElementById('cvMiniTap'), cv=document.getElementById('callView'); if(!tap||!cv) return;
  let sx=0,sy=0,ox=0,oy=0,moved=false,pid=null;
  tap.addEventListener('pointerdown',e=>{ pid=e.pointerId; moved=false; sx=e.clientX; sy=e.clientY; const r=cv.getBoundingClientRect(), p=cv.offsetParent.getBoundingClientRect(); ox=r.left-p.left; oy=r.top-p.top; try{ tap.setPointerCapture(pid); }catch{} });
  tap.addEventListener('pointermove',e=>{ if(e.pointerId!==pid) return; const dx=e.clientX-sx, dy=e.clientY-sy; if(!moved&&Math.abs(dx)+Math.abs(dy)<8) return; moved=true;
    const p=cv.offsetParent.getBoundingClientRect(), w=cv.offsetWidth, h=cv.offsetHeight; let x=Math.max(4,Math.min(p.width-w-4,ox+dx)), y=Math.max(4,Math.min(p.height-h-4,oy+dy));
    cv.style.right='auto'; cv.style.left=x+'px'; cv.style.top=y+'px'; });
  const end=e=>{ if(e.pointerId!==pid) return; pid=null; try{ tap.releasePointerCapture(e.pointerId); }catch{} if(!moved) callRestore(); };
  tap.addEventListener('pointerup',end); tap.addEventListener('pointercancel',end);
})();
expose({ callMinimize, callRestore });
function cleanupCall(){
  const c=call; call=null; if(!c) return; Ring.stop(); CallKeep.off(); try{ Ring.end(); }catch{} Secure.set('call',false); $('callView').classList.remove('live','vid','cv-min'); $('callView').style.top=$('callView').style.left=$('callView').style.right='';
  clearInterval(c.timer); clearInterval(c.tick); clearTimeout(c.ring);
  callUnsub&&callUnsub(); callUnsub=null;
  try{ c.mic&&c.mic.close(); c.cam&&c.cam.close(); c.client&&c.client.leave(); }catch{}
  $('remoteVid').innerHTML=''; $('localVid').innerHTML=''; closeModal('callView');
}
function showIncoming(id,d){
  const u=userMap[d.from]; incoming={id,kind:d.kind,from:d.from};
  $('incWho').textContent=u?.name||d.fromName||'Someone';
  $('incKind').innerHTML=d.kind==='video'?'<i class="fa-solid fa-video"></i> Video call':'<i class="fa-solid fa-phone"></i> Voice call';
  const ph=u?firstPhoto(u):fbPhoto(d.fromName); $('incAvatar').innerHTML=`<img src="${esc(ph)}" alt="">`; $('incBg').style.backgroundImage=`url("${ph.replace(/"/g,'%22')}")`; $('incSil').classList.remove('on');
  $('incVolRange').value=Math.round(Ring.vol*100); api(`/calls/${id}/ringing`).catch(()=>{}); show('incomingView'); Ring.start('in'); clearTimeout(incomingTimer); incomingTimer=setTimeout(hideIncoming,45000);
}
function hideIncoming(){ incoming=null; clearTimeout(incomingTimer); Ring.stop(); closeModal('incomingView'); }
function watchIncoming(){
  incomingUnsub&&incomingUnsub();
  incomingUnsub=onSnapshot(query(collection(db,'calls'),where('to','==',me),where('status','==','ringing')),snap=>{
    snap.docChanges().forEach(ch=>{
      const id=ch.doc.id, d=ch.doc.data();
      if(ch.type==='removed'){ if(incoming&&incoming.id===id) hideIncoming(); return; }
      const fresh=d.createdAt?.toMillis && Date.now()-d.createdAt.toMillis()<45000;
      if(fresh&&!call&&!incoming&&!blocked.has(d.from)&&!blockedBy.has(d.from)){ if(d.kind==='video'&&pvOf(meData).video){ api('/calls/'+id+'/decline').catch(()=>{}); } else showIncoming(id,d); }
    });
  },e=>console.warn('incoming listener',e));
}
expose({
  async startCall(kind,target){
    const C=target||conv;
    if(!CALLS_ENABLED) return void window.fcAlert('Voice and video calls are coming soon.');
    if(call||!C||C.type!=='chat') return;
    if(kind==='video'){ if(pvOf(meData).video) return toast('Video chat is turned off in your privacy settings.'); const ou=userMap[C.oid]; if(pvOf(ou).video) return toast(((ou&&ou.name)||'This person')+' has turned off video chat.'); }
    if(!window.AgoraRTC) return void window.fcAlert('The call engine did not load. Check your connection and refresh.');
    if((meData.tokens||0)<CALL_COST_PER_MIN && !((meData.promoCredits||0)>0 && meData.gender==='male') && !(meData.gender==='female' && meData.verified)){ show('checkoutModal'); return; }
    call={kind,role:'caller',oid:C.oid,secs:0,active:false};
    openCallUI(`${kind==='video'?'Video':'Voice'} call • ${C.title}`,kind,'Calling…',callPhoto(C.oid,C.title)); Ring.start('out');
    try{
      const c=await api('/calls/start',{matchId:C.matchId,kind});
      call.id=c.callId; watchCall(c.callId);
      await joinMedia(c,kind);
      call.ring=setTimeout(()=>{ if(call&&!call.active){ toast('No answer.'); window.endCall(); } },45000);
    }catch(e){
      cleanupCall();
      if(e.status===402) show('checkoutModal'); else window.fcAlert(e.message==='Failed to fetch'?'Cannot reach the server. Check API_BASE.':e.message);
    }
  },
  async acceptCall(){
    if(!incoming||call) return; const {id,kind,from}=incoming, u=userMap[from]; hideIncoming();
    call={id,kind,role:'callee',oid:from,secs:0,active:false};
    openCallUI(`${kind==='video'?'Video':'Voice'} call • ${u?.name||''}`,kind,'Connecting…',callPhoto(from,u?.name));
    try{ const c=await api(`/calls/${id}/accept`); watchCall(id); await joinMedia(c,kind); }
    catch(e){ cleanupCall(); window.fcAlert(e.status===402?'The caller has run out of tokens.':e.message); }
  },
  async declineCall(){ if(!incoming) return; const id=incoming.id; hideIncoming(); try{ await api(`/calls/${id}/decline`); }catch{} },
  async endCall(){ const c=call; if(!c) return; const id=c.id; cleanupCall(); if(id){ try{ await api(`/calls/${id}/end`); }catch{} } },
  toggleMute(){ if(!call||!call.mic) return; const on=call.mic.enabled; call.mic.setEnabled(!on); $('muteBtn').innerHTML=`<i class="fa-solid ${on?'fa-microphone-slash':'fa-microphone'}"></i>`; $('muteBtn').classList.toggle('on',on); $('muteLbl').textContent=on?'Unmute':'Mute'; },
  toggleCam(){ if(!call||!call.cam) return; const on=call.cam.enabled; call.cam.setEnabled(!on); $('camBtn').innerHTML=`<i class="fa-solid ${on?'fa-video-slash':'fa-video'}"></i>`; $('camBtn').classList.toggle('on',on); },
  async flipCam(){ if(!call||!call.cam) return; try{ const cams=await AgoraRTC.getCameras(); if(cams.length<2) return toast('No other camera found.'); call.camIdx=((call.camIdx||0)+1)%cams.length; await call.cam.setDevice(cams[call.camIdx].deviceId); }catch(e){ toast('Could not switch camera.'); } },
  toggleSpeaker(){ if(!call) return; call.spkOff=!call.spkOff; try{ call.rAudio&&call.rAudio.setVolume(call.spkOff?0:100); }catch{} paintSpeaker(call.spkOff); },
  setCallVol(v){ Ring.setVol(+v/100); },   // incoming-call ringtone
  silenceRing(){ Ring.stop(); $('incSil').classList.add('on'); },
  unlockShield(){ Secure.unlock(); },
  toggleWatermark(){ Secure.setWm(!Secure.wm); toast(Secure.wm?'Name watermark on.':'Name watermark off.'); },
  toggleCallLock(){ const on=!Secure.has('call'); Secure.set('call',on); toast(on?'Secure call on. Video hides when you leave the app and copying is blocked.':'Secure call off.'); },
  toggleChatLock(){ if(!conv||conv.type!=='chat') return; const on=!Secure.has('chat'); try{ localStorage.setItem(lockKey(conv),on?'1':'0'); }catch{} Secure.set('chat',on);
    toast(on?'Secure chat on. Content hides when you leave the app and copying is blocked.':'Secure chat off.'); }
});

/* ---------- WALLET & PAYMENTS ---------- */
// The server confirms the purchase with Google Play and adds the tokens. The page can't credit itself.
async function verifyPurchase(provider, payload){
  for (let i = 0; i < 4; i++) {                           // retry briefly: the provider can take a moment to mark the payment paid
    try{
      const r = await api('/wallet/verify', { provider, ...payload });
      if (r.pending) { tu.busy = false; tu.view = 'wait'; tuRender(); show('checkoutModal'); return true; }   // Google Play is still taking the payment: nothing to retry, tokens arrive on their own
      if (tuLast) tuLast.ref = r.ref || payload.reference || payload.transactionId || '';
      if (r.already) { closeModal('checkoutModal'); window.fcAlert('This payment was already added to your balance.',{title:'Already added'}); } else tuSuccess(r.tokens);
      return true;
    }catch(e){
      if (/canceled/i.test(e.message||'')) { tu.busy = false; tu.view = 'pick'; tu.err = 'This payment was canceled, so you were not charged.'; tuRender(); show('checkoutModal'); return false; }
      if (e.status && e.status < 500 && e.status !== 400 && e.status !== 404) break;   // 403, 429...: retrying won't help
      await new Promise(r => setTimeout(r, 2000 * (i + 1)));
    }
  }
  tu.view = 'pick'; tu.err = 'We could not confirm your payment yet. If you were charged, your tokens are added automatically within a few minutes. Contact support if they do not appear.'; tuRender(); show('checkoutModal');
  return false;
}
/* ---------- CREATOR CASH-OUT ---------- */
/* ---------- MONEY: USD is the app's currency. Any other currency is only a conversion at the current exchange rate. ---------- */
const CCY_LIST = ['USD','NGN','GHS','KES','ZAR','UGX','TZS','XOF','EGP','MAD','GBP','EUR','CAD','AUD','INR','AED','BRL','MXN','PHP'];
const AMBIG_SYM = new Set(['CAD','AUD','MXN']);          // these share the $ sign with USD, so show their own prefix
let FX = { rates:{USD:1}, live:false }, ccy = 'USD';
function nf(code, v){ try{ return new Intl.NumberFormat('en-US',{style:'currency',currency:code,currencyDisplay:AMBIG_SYM.has(code)?'symbol':'narrowSymbol'}).format(v); }catch{ return code+' '+(+v).toFixed(2); } }
const usd = v => nf('USD', Number(v)||0);
const hasLocal = () => ccy!=='USD' && !!FX.rates[ccy];
const toLocal = v => (Number(v)||0) * (FX.rates[ccy]||1);
const usdx = v => hasLocal() ? `${usd(v)} ≈ ${nf(ccy,toLocal(v))}` : usd(v);
const locHtml = v => hasLocal() ? `<small class="tu-loc">≈ ${nf(ccy,toLocal(v))}</small>` : '';
function wdAmt(w){      // a withdrawal: new ones are stored in USD, old ones were naira
  if (w.usd==null) return '₦' + Math.round(Number(w.ngn)||0).toLocaleString();
  return usd(w.usd) + (w.currency && w.currency!=='USD' && w.local!=null ? ` ≈ ${nf(w.currency,Number(w.local))}` : '');
}
function fillCcySelects(){
  const opts = CCY_LIST.filter(c => c==='USD' || FX.rates[c]).map(c => `<option value="${c}" ${c===ccy?'selected':''}>${c}${c==='USD'?' · US dollar (base)':''}</option>`).join('');
  ['ccySel','wdCcy'].forEach(id => { const e=$(id); if(e) e.innerHTML = opts; });
  const n=$('fxNote'); if(n) n.textContent = !FX.live ? 'Live exchange rates are unavailable, so amounts show in USD.' : hasLocal() ? `1 USD = ${nf(ccy,FX.rates[ccy])} · rates are for reference` : '';
}
function repaintMoney(){ fillCcySelects(); try{ if(me){ paintCashout(); paintWithdrawals(); renderPacks(); } }catch(e){ console.warn('money repaint',e); } }
async function loadFx(){
  try{ const r = await fetch(API_BASE+'/fx/rates'); if (r.ok) FX = await r.json(); }catch{}
  let c=''; try{ c = localStorage.getItem('flc_ccy') || ''; }catch{}
  ccy = FX.rates && FX.rates[c] ? c : 'USD';
  repaintMoney();
}
const bankKey = () => 'flc_bank_' + me + (ccy==='NGN' ? '' : '_' + ccy);
expose({ setCcy(c){
  ccy = (c==='USD' || FX.rates[c]) ? c : 'USD'; try{ localStorage.setItem('flc_ccy', ccy); }catch{}
  repaintMoney();
  if (!$('withdrawModal').classList.contains('hidden')) { wdMode(); }
} });
let payFrozen=false;
async function loadPayoutCfg(){ try{ const r = await fetch(API_BASE+'/payout/config',{headers:(typeof USE_PLAY!=='undefined'&&USE_PLAY?{'X-Client':'play'}:{})}); if (r.ok) PAYOUT = await r.json(); }catch{}
  if (Array.isArray(PAYOUT.packs)) PACKS.forEach(p => { const x = PAYOUT.packs.find(y => y.id===p.id); if (x) { p.usd = x.usd; p.tokens = x.tokens; p.bonus = x.bonus||0; } });   // the server owns the prices and bonuses
  await loadFx(); try{ payFrozen = !!(await api('/payout/status')).frozen; }catch{} paintCashout(); paintKyc(); }
let holdUnsub=null, holdDocs=[];
const heldTokens = () => holdDocs.filter(x => x.at > Date.now()).reduce((n, x) => n + x.t, 0);
const availBal = () => Math.max(0, ((meData && meData.creatorBalance) || 0) - heldTokens());
function payoutsOn(){ if (typeof USE_PLAY !== 'undefined' && USE_PLAY) return false; return PAYOUT.payoutsEnabled === true || PAYOUT.payoutsEnabled === 'web'; }   // 'web' = shown in a normal browser, hidden inside the Play app
function paintCashout(){
  const po = payoutsOn(); document.body.classList.toggle('no-payouts', !po);
  paintCashout0();
  if (!po) {       // no cash-out: earnings are tokens you can convert and spend
    const bal = (meData && meData.creatorBalance) || 0, held = Math.min(bal, heldTokens()), av = availBal();
    $('coNgn').textContent = av + ' tokens'; $('coLocal').textContent = '';
    $('coHold').textContent = held ? `${held} more tokens are on a ${PAYOUT.holdDays || 3}-day hold before you can convert them.` : '';
  }
}
async function convertEarnings(){
  const n = availBal(); if (n < 1) return toast('You have no earnings available to convert yet.');
  if (!(await window.fcConfirm({title:'Convert earnings?',msg:`Convert ${n} tokens of earnings into tokens you can spend?`,yes:'Convert',no:'Cancel',icon:'fa-coins'}))) return;
  try{ const r = await api('/wallet/convert-earnings', { tokens:n }); toast(`${r.tokens} tokens added to your balance.`); }
  catch(e){ toast(e.message || 'Could not convert your earnings. Try again.'); }
}
expose({ convertEarnings });
function paintCashout0(){
  const bal = (meData && meData.creatorBalance) || 0, held = Math.min(bal, heldTokens()), av = availBal();
  $('coNgn').textContent = usd(av * PAYOUT.usdPerToken); { const l=$('coLocal'); if(l) l.textContent = hasLocal() ? '≈ ' + nf(ccy, toLocal(av * PAYOUT.usdPerToken)) : ''; } $('walCreator2').textContent = av;
  $('coRate').textContent = '$' + (+PAYOUT.usdPerToken); $('coMin').textContent = PAYOUT.min;
  { const bar=$('walBar'); if(bar) bar.style.width = Math.min(100, Math.round(av/Math.max(1,PAYOUT.min)*100)) + '%'; }
  $('coHold').textContent = payFrozen ? 'Payouts are paused while we review your account. Contact support if you think this is a mistake.' : held ? `${held} more tokens (${usd(held * PAYOUT.usdPerToken)}) are on a ${PAYOUT.holdDays || 3}-day hold before you can withdraw them.` : '';
}
setInterval(() => { if (me) paintCashout(); }, 60000);
const WD_LABEL = { pending:'Pending review', paid:'Paid', rejected:'Rejected, tokens returned' };
function paintWithdrawals(){
  $('wdList').innerHTML = wdDocs.length ? wdDocs.slice(0,10).map(w => `<div class="co-row"><div><b>${wdAmt(w)}</b><span>${esc(w.tokens)} tokens · ${esc(w.bankName)}</span>${w.note?`<span>${esc(w.note)}</span>`:''}</div><span class="co-chip ${esc(w.status)}">${esc(WD_LABEL[w.status]||w.status)}</span></div>`).join('') : '<p class="co-empty">No withdrawals yet. Your payouts will appear here.</p>';
}
function watchCashout(){
  wdUnsub && wdUnsub(); earnUnsub && earnUnsub(); kycUnsub && kycUnsub();
  kycUnsub = onSnapshot(doc(db,'kyc',me), s => { kycDoc = s.exists() ? s.data() : null; paintKyc(); }, e => console.warn('kyc', e));
  wdUnsub = onSnapshot(query(collection(db,'withdrawals'), where('uid','==',me)), snap => {
    wdDocs = snap.docs.map(d => ({ id:d.id, ...d.data() })).sort((a,b) => (b.createdAt?.toMillis?.()||0) - (a.createdAt?.toMillis?.()||0));
    paintWithdrawals();
  }, e => console.warn('withdrawals', e));
  holdUnsub && holdUnsub();
  holdUnsub = onSnapshot(query(collection(db,'users',me,'earnings'), where('releaseAt','>',new Date())), s => {
    holdDocs = s.docs.map(d => ({ t: d.data().tokens || 0, at: d.data().releaseAt?.toMillis?.() || 0 })); paintCashout();
  }, e => console.warn('hold', e));
  earnUnsub = onSnapshot(query(collection(db,'users',me,'earnings'), orderBy('createdAt','desc'), limit(10)), snap => {
    $('earnList').innerHTML = snap.docs.length ? snap.docs.map(d => { const x = d.data();
      return `<div class="co-row"><div><b>${ico(x.emoji||'🪙')} ${esc(x.label||'Tip')}</b><span>from ${esc(x.fromName||'someone')} · ${ago(x.createdAt?.toMillis?.()||Date.now())}${x.releaseAt?.toMillis?.()>Date.now()?' · on hold':''}</span></div><span class="co-plus">+${esc(x.tokens)}</span></div>`; }).join('')
      : '<p class="co-empty">Gifts and tips you receive will show here.</p>';
  }, e => console.warn('earnings', e));
}
/* ---------- FULL EARNINGS + WITHDRAWAL HISTORY ---------- */
const H_TYPES=[['all','All'],['gift','Gifts'],['tip','Tips'],['call','Calls'],['room','Rooms']], H_RANGES=[['all','All time'],['7','7 days'],['30','30 days']];
var hist={tab:'e',type:'all',range:'all',items:[],last:null,done:false,loading:false,auto:0};
var pay={items:[],loading:false,err:''};
async function payLoad(){
  if(pay.loading) return; pay.loading=true; pay.err=''; histPaint();
  try{ const r=await api('/wallet/purchases'); pay.items=r.items||[]; }
  catch(e){ console.warn('purchases',e); pay.err='Could not load your top-ups. Please try again.'; }
  pay.loading=false; histPaint();
}
function histRows(){
  const cut=hist.range==='all'?0:Date.now()-Number(hist.range)*864e5;
  return hist.items.filter(x=>(hist.type==='all'||x.type===hist.type)&&(x.createdAt?.toMillis?.()||Date.now())>=cut);
}
function histPaint(){
  $('hTabE').className=hist.tab==='e'?'fl-btn-pill flex-1':'fl-btn-ghost flex-1'; $('hTabW').className=hist.tab==='w'?'fl-btn-pill flex-1':'fl-btn-ghost flex-1'; $('hTabP').className=hist.tab==='p'?'fl-btn-pill flex-1':'fl-btn-ghost flex-1';
  const list=$('hList');
  if(hist.tab==='p'){
    $('hFilters').innerHTML=''; $('hMore').classList.add('hidden');
    const ps=pay.items, ok=ps.filter(x=>x.status==='success'), tot=ok.reduce((n,x)=>n+(Number(x.tokens)||0),0), ST={success:['paid','Success'],pending:['pending','Pending'],failed:['rejected','Failed'],refunded:['rejected','Refunded']};
    $('hSum').textContent=ps.length?`${ok.length} successful top-up${ok.length===1?'':'s'} · ${tot} tokens`:'';
    list.innerHTML=ps.length?ps.map(x=>{ const st=x.status||'success', c=ST[st]||ST.success,
      note=st==='refunded'?' · Refunded by Google Play':st==='failed'?' · Canceled, you were not charged':st==='pending'?' · Waiting for Google Play':(x.ref?' · HL-'+esc(String(x.ref).replace(/[^A-Za-z0-9]/g,'').slice(-6).toUpperCase()):'');
      return `<div class="co-row"><div><b>${st==='success'?'+':''}${esc(x.tokens)} tokens${x.bonus?` <em class="tu-bonus">+${esc(x.bonus)} bonus</em>`:''}</b><span>${esc(new Date(x.at||Date.now()).toLocaleString([],{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}))} · Google Play${note}</span></div><div style="text-align:right">${x.usd!=null?`<b>${usd(x.usd)}</b><br>`:''}<span class="co-chip ${c[0]}" style="display:inline-block;margin-top:4px">${c[1]}</span></div></div>`; }).join('')
      :`<p class="co-empty">${pay.loading?'Loading…':pay.err||'No top-ups yet. Your Google Play purchases will show up here.'}</p>`;
    return;
  }
  if(hist.tab==='w'){
    $('hFilters').innerHTML=''; $('hMore').classList.add('hidden'); $('hSum').textContent=wdDocs.length?`${wdDocs.length} withdrawal${wdDocs.length===1?'':'s'}`:'';
    list.innerHTML=wdDocs.length?wdDocs.map(w=>`<div class="co-row"><div><b>${wdAmt(w)}</b><span>${esc(w.tokens)} tokens · ${esc(w.bankName)} · ${new Date(w.createdAt?.toMillis?.()||Date.now()).toLocaleDateString()}</span>${w.note?`<span>${esc(w.note)}</span>`:''}</div><span class="co-chip ${esc(w.status)}">${esc(WD_LABEL[w.status]||w.status)}</span></div>`).join(''):'<p class="co-empty">No withdrawals yet. Your payouts will appear here.</p>';
    return;
  }
  $('hFilters').innerHTML=H_TYPES.map(([k,t])=>`<button onclick="histType('${k}')" class="rm-chip ${hist.type===k?'on':''}">${t}</button>`).join('')+'<span style="width:10px;flex-shrink:0"></span>'+H_RANGES.map(([k,t])=>`<button onclick="histRange('${k}')" class="rm-chip ${hist.range===k?'on':''}">${t}</button>`).join('');
  const rows=histRows(), sum=rows.reduce((n,x)=>n+(Number(x.tokens)||0),0);
  $('hSum').textContent=rows.length?`${rows.length} earning${rows.length===1?'':'s'} · ${sum} tokens (${usd(sum*PAYOUT.usdPerToken)})${hist.done?'':' · older history available'}`:'';
  list.innerHTML=rows.length?rows.map(x=>{ const at=x.createdAt?.toMillis?.()||Date.now(), held=x.releaseAt?.toMillis?.()>Date.now();
    return `<div class="co-row"><div><b>${ico(x.emoji||'🪙')} ${esc(x.label||'Tip')}</b><span>from ${esc(x.fromName||'someone')} · ${new Date(at).toLocaleDateString()}${x.suspect?' · under review':held?' · on hold':''}</span></div><span class="co-plus">+${esc(x.tokens)}</span></div>`; }).join('')
    :`<p class="co-empty">${hist.loading?'Loading…':hist.done?'Nothing matches these filters.':'Nothing yet in the part loaded so far.'}</p>`;
  $('hMore').classList.toggle('hidden',hist.done); $('hMore').textContent=hist.loading?'Loading…':'Load older earnings';
}
async function histLoad(reset){
  if(hist.loading) return;
  if(reset){ hist.items=[]; hist.last=null; hist.done=false; hist.auto=0; }
  hist.loading=true; histPaint();
  try{
    const s=await getDocs(query(collection(db,'users',me,'earnings'),orderBy('createdAt','desc'),...(hist.last?[startAfter(hist.last)]:[]),limit(50)));
    hist.items=hist.items.concat(s.docs.map(d=>({id:d.id,...d.data()}))); hist.last=s.docs[s.docs.length-1]||hist.last; if(s.docs.length<50) hist.done=true;
  }catch(e){ console.warn('history',e); toast('Could not load your history.'); hist.done=true; }
  hist.loading=false; histPaint();
  if(!hist.done && hist.tab==='e' && histRows().length<15 && hist.auto++<5) histLoad(false);       // a narrow filter keeps looking back a few pages
}
expose({
  openHistory(t){ hist.tab=t==='w'?'w':t==='p'?'p':'e'; hist.type='all'; hist.range='all'; show('histModal'); if(hist.tab==='p') payLoad(); else if(hist.tab==='w') histPaint(); else histLoad(true); },
  histTab(t){ hist.tab=t; if(t==='p') payLoad(); else if(t==='e'&&!hist.items.length&&!hist.done) histLoad(true); else histPaint(); },
  histType(k){ hist.type=k; hist.auto=0; histPaint(); if(!hist.done&&histRows().length<15) histLoad(false); },
  histRange(k){ hist.range=k; hist.auto=0; histPaint(); if(!hist.done&&histRows().length<15) histLoad(false); },
  histMore(){ hist.auto=0; histLoad(false); }
});

/* ---------- APP-WIDE TOP GIFTERS ---------- */
const wkKey=()=>'w'+Math.floor((Date.now()-4*864e5)/(7*864e5));
let boardP='week';
async function showBoard(p){
  boardP=p==='all'?'all':'week';
  $('bTabW').className=boardP==='week'?'fl-btn-pill flex-1':'fl-btn-ghost flex-1'; $('bTabA').className=boardP==='all'?'fl-btn-pill flex-1':'fl-btn-ghost flex-1';
  $('bHide').checked=!!(meData&&meData.hideFromBoard); $('boardList').innerHTML='<p class="co-empty">Loading…</p>'; show('boardModal');
  const s=await getDocs(query(collection(db,'leaderboards',boardP==='week'?wkKey():'all','gifters'),orderBy('total','desc'),limit(20))).catch(()=>null);
  $('boardList').innerHTML=s&&s.docs.length?s.docs.map((d,i)=>`<div class="co-row"><div><b>${['🥇','🥈','🥉'][i]?ico(['🥇','🥈','🥉'][i]):(i+1)+'.'} ${esc(d.data().name||'Someone')}${d.id===me?' (you)':''}</b></div><span class="co-plus">${esc(d.data().total)} ${ico('🪙')}</span></div>`).join(''):`<p class="co-empty">No gifts ${boardP==='week'?'this week':'yet'}. Be the first!</p>`;
}
/* ---------- CHAT: Follow pop-up at the bottom, then "Suggested for you" cards (scroll sideways, follow one by one or Follow all) ---------- */
const FC_KEY='flc_fc_off'; let fcSeq=0;
const fcOffMap=()=>{ try{ return JSON.parse(localStorage.getItem(FC_KEY)||'{}'); }catch{ return {}; } };
async function fcInit(c){
  const box=$('fcBox'); if(!box) return; const seq=++fcSeq; box.classList.add('hidden','on'); box.classList.remove('on'); box.innerHTML='';
  if(!c||c.type!=='chat'||!c.oid||c.oid===me||fcOffMap()[c.oid]||blocked.has(c.oid)||blockedBy.has(c.oid)) return;
  let on=false; try{ on=await pvFollows(me,c.oid); }catch{}
  if(on||seq!==fcSeq||!conv||conv.oid!==c.oid) return;
  setTimeout(()=>{ if(seq!==fcSeq||!conv||conv.oid!==c.oid) return;      // let the chat open first, then slide the bar up
    const u=userMap[c.oid]||allUsers.find(x=>x.id===c.oid), nm=esc((u&&u.name)||'this person'), ph=u?esc(firstPhoto(u)):'';
    box.innerHTML=`<div class="fc-bar">${ph?`<img src="${ph}" alt="">`:''}<div class="fc-tx"><b>Follow ${nm}</b><small>See their updates and lives</small></div><button type="button" class="fc-go" onclick="fcFollow('${esc(c.oid)}',this)">+ Follow</button><button type="button" class="fc-x" aria-label="Not now" onclick="fcDismiss('${esc(c.oid)}')"><i class="fa-solid fa-xmark"></i></button></div>`;
    box.classList.remove('hidden'); requestAnimationFrame(()=>requestAnimationFrame(()=>box.classList.add('on'))); },700);
}
function fcHide(){ const b=$('fcBox'); if(!b) return; b.classList.remove('on'); setTimeout(()=>{ if(!b.classList.contains('on')){ b.classList.add('hidden'); b.innerHTML=''; } },300); }
function fcDismiss(id){ try{ const m=fcOffMap(); m[id]=Date.now(); localStorage.setItem(FC_KEY,JSON.stringify(m)); }catch{} fcHide(); }
async function fcFollow(id,btn){
  if(btn){ btn.disabled=true; btn.textContent='Following…'; }
  try{ await api('/social/follow',{targetId:id,follow:true}); pvFolCache[me+'_'+id]={v:true,t:Date.now()}; if(userMap[id]) userMap[id].followers=(userMap[id].followers||0)+1; }
  catch(e){ toast(e.message||'Could not follow'); if(btn){ btn.disabled=false; btn.textContent='+ Follow'; } return; }
  fcSuggest(id);
}
async function fcSuggest(id){
  const box=$('fcBox'); if(!box) return; const seq=++fcSeq, u=userMap[id]||allUsers.find(x=>x.id===id), nm=esc((u&&u.name)||'them');
  box.innerHTML=`<div class="fc-h"><b>Following ${nm} ✓ · Suggested for you</b><span><button type="button" class="fc-x" aria-label="Close" onclick="fcHide()"><i class="fa-solid fa-xmark"></i></button></span></div><div class="fc-row"><div class="fc-sk"></div><div class="fc-sk"></div><div class="fc-sk"></div></div>`;
  box.classList.remove('hidden'); requestAnimationFrame(()=>box.classList.add('on'));
  let us=[]; try{ us=(await api('/social/suggested-follows',{exclude:id})).users||[]; }catch(e){ console.warn('suggested follows',e); }
  if(!us.length){ try{ us=await fcLocalSuggest(id); }catch(e){ console.warn('local suggestions',e); } }      // server has no such route yet (or nothing to offer): suggest from the people already loaded in the app
  if(seq!==fcSeq) return;
  if(!us.length){ box.innerHTML=`<div class="fc-bar"><div class="fc-tx"><b>You follow ${nm} ✓</b></div><button type="button" class="fc-x" aria-label="Close" onclick="fcHide()"><i class="fa-solid fa-xmark"></i></button></div>`; setTimeout(()=>{ if(seq===fcSeq) fcHide(); },2200); return; }
  box.innerHTML=`<div class="fc-h"><b>Suggested for you</b><span><button type="button" class="fc-all" onclick="fcAll(this)">Follow all</button><button type="button" class="fc-x" aria-label="Close" onclick="fcHide()"><i class="fa-solid fa-xmark"></i></button></span></div>
  <div class="fc-row">${us.map(x=>`<div class="fc-card"><img src="${esc(x.photo)}" alt="" onclick="openProfile('${esc(x.id)}')" loading="lazy"><b>${esc(x.name)}</b><small>${esc([x.age,x.city].filter(Boolean).join(' · ')||x.goal||'')}</small><button type="button" class="fc-f" data-id="${esc(x.id)}" onclick="fcToggle(this)">+ Follow</button></div>`).join('')}</div>`;
}
async function fcLocalSuggest(exId){
  const mine=new Set((meData&&meData.interests)||[]), now=Date.now();
  const hasPic=u=>(u.media||[]).some(m=>m&&m.url&&m.kind!=='video');
  const pool=(allUsers||[]).filter(u=>u&&u.id&&u.id!==me&&u.id!==exId&&u.name&&hasPic(u)&&!blocked.has(u.id)&&!blockedBy.has(u.id));
  const top=pool.map(u=>{ const seen=u.lastSeen&&u.lastSeen.toMillis?u.lastSeen.toMillis():0;
    return {u,sc:(u.interests||[]).filter(x=>mine.has(x)).length*3+(u.verified?2:0)+(now-seen<86400000?2:0)+Math.random()}; })
    .sort((x,y)=>y.sc-x.sc).slice(0,150).map(x=>x.u);
  const found=[];       // check in batches until there are 12 you do not follow, so following many people does not empty the list
  for(let i=0;i<top.length&&found.length<12;i+=30){ const part=top.slice(i,i+30), flags=await Promise.all(part.map(u=>pvFollows(me,u.id))); found.push(...part.filter((u,j)=>!flags[j])); }
  return found.slice(0,12).map(u=>({id:u.id,name:String(u.name).slice(0,40),photo:firstPhoto(u),age:u.age||null,city:u.city||u.state||'',goal:u.goal||'',verified:!!u.verified}));
}
async function fcToggle(btn){
  const want=btn.dataset.on!=='1'; btn.disabled=true;
  try{ await api('/social/follow',{targetId:btn.dataset.id,follow:want}); btn.dataset.on=want?'1':''; btn.textContent=want?'Following':'+ Follow'; pvFolCache[me+'_'+btn.dataset.id]={v:want,t:Date.now()}; }
  catch(e){ toast(e.message||'Could not follow'); }
  btn.disabled=false;
}
async function fcAll(all){
  const bs=[...document.querySelectorAll('#fcBox .fc-f')].filter(b=>b.dataset.on!=='1'); if(!bs.length) return; all.disabled=true; all.textContent='Following…';
  for(let i=0;i<bs.length;i+=3) await Promise.all(bs.slice(i,i+3).map(b=>fcToggle(b)));
  const n=bs.filter(b=>b.dataset.on==='1').length; all.textContent='Following all'; if(n) toast(`You now follow ${n} more ${n===1?'person':'people'}`);
}
expose({ fcFollow, fcDismiss, fcHide, fcToggle, fcAll });
/* ---------- DAILY QUESTS (live section): tasks, Live Level, chests. All counting and rewards happen on the server. ---------- */
const qsAmt=(t,n)=>t.unit==='seconds'?Math.floor(n/60):n, qsUnit=t=>t.unit==='seconds'?' min':'';
function qsLeft(ms){ const h=Math.floor(ms/3600000), m=Math.floor(ms%3600000/60000); return h+'h '+m+'m'; }
async function paintQuests(){
  const box=$('qBody'); if(!box) return;
  try{
    const d=await api('/quests'), L=d.level, span=L.nextXp?L.nextXp-L.fromXp:1, pct=L.nextXp?Math.max(3,Math.min(100,Math.round((L.xp-L.fromXp)/span*100))):100;
    const row=t=>`<div class="qs-t ${t.done?'done':''}"><div class="qs-top"><b>${esc(t.title)}</b><span>${t.done?'Done ✓':`${qsAmt(t,t.progress)}/${qsAmt(t,t.target)}${qsUnit(t)}`}</span></div><div class="qs-bar"><i style="width:${Math.round(t.progress/t.target*100)}%"></i></div><small class="co-note">+${t.xp} XP</small></div>`;
    box.innerHTML=`<div class="qs-lv"><span class="qs-em">${esc(L.emoji)}</span><div style="flex:1"><b>Level ${L.n} · ${esc(L.name)}</b><small>${L.nextXp?`${esc(L.xp)} / ${esc(L.nextXp)} XP to ${esc(d.ladder[L.n]?d.ladder[L.n].name:'')}`:`${esc(L.xp)} XP · top level`}${L.bonusPct?` · +${L.bonusPct}% task XP`:''}</small><div class="qs-bar"><i style="width:${pct}%"></i></div></div></div>
    <p class="co-note">Level XP comes from gifts you send or receive in lives, plus these tasks (up to ${d.dailyXpCap} XP a day). Resets in ${qsLeft(d.resetsInMs)}.</p>
    <div class="qs-chests">${d.chests.map(c=>`<button class="${c.ready?'fl-btn-pill':'fl-btn-ghost'}" ${c.ready?`onclick="claimChest(${c.n})"`:'disabled'}>${c.claimed?'Opened ✓':c.ready?'Open chest':`Chest · ${c.need} tasks`}<br><small>${c.pts} pts${c.hotHours?` · ${c.hotHours}h hot feed`:''}</small></button>`).join('')}</div>
    <p class="co-note">${d.doneCount} task${d.doneCount===1?'':'s'} done today</p>
    <div class="qs-h">Hosting</div>${d.tasks.filter(t=>t.role==='host').map(row).join('')}
    <div class="qs-h">Watching</div>${d.tasks.filter(t=>t.role==='viewer').map(row).join('')}
    <div class="qs-h">Level rewards</div><p class="co-note" style="margin-top:0">${d.ladder.map(l=>`${l.reached?'✓ ':''}${esc(l.emoji)} ${esc(l.name)}${l.rewardLabel?` · ${esc(l.rewardLabel)}`:(l.mins&&l.rewardLabel===undefined?` · ${l.mins} free call min`:'')}`).join('<br>')}</p>
    ${d.pendingMinutes?`<p class="co-note">${d.pendingMinutes} free call minute${d.pendingMinutes===1?'':'s'} will arrive as live gifts top up the rewards fund.</p>`:''}`;
    if(d.minutesPaid) toast(`Level reward: ${d.paidLabel||(d.minutesPaid+' free call minute'+(d.minutesPaid===1?'':'s'))}`);
  }catch(e){ box.innerHTML=`<p class="co-empty">${esc(e.message||'Could not load quests. Try again.')}</p>`; }
}
async function openQuests(){ $('qBody').innerHTML='<p class="co-empty">Loading…</p>'; show('questModal'); await paintQuests(); }
async function claimChest(n){ try{ const r=await api('/quests/chest',{n}); toast(`Chest opened: +${r.pts} points${r.hotHours?` and ${r.hotHours}h in the hot feed`:''}`); paintQuests(); }catch(e){ toast(e.message); paintQuests(); } }
expose({ openQuests, claimChest });
expose({ showBoard, async boardHide(v){ try{ await api('/board/hide',{hide:!!v}); toast(v?'You are hidden from this list.':'You will show on this list again.'); showBoard(boardP); }catch(e){ toast(e.message); } } });

/* ---------- KYC + BANK DETAILS ---------- */
let kycDoc=null, kycUnsub=null;
const ID_LABEL={nin:'NIN',bvn:'BVN',drivers:'Driver’s licence',passport:'International passport',voters:'Voter’s card'};
function paintKyc(){
  const d=kycDoc, st=d?d.status:'none', box=$('kycBox'); if(!box) return;
  if(!payoutsOn()||PAYOUT.kycRequired===false){ box.innerHTML=''; return; }
  const map={
    none:['Verify your identity to withdraw','Takes about 2 minutes. Required once, by law and to keep payouts safe.','Verify now','#b45309'],
    pending:['Under review','We are checking your documents. This usually takes up to 24 hours.','','#1d4ed8'],
    approved:['Identity verified',`Verified as ${esc(d&&d.legalName||'')}. Withdrawals go to a bank account in this name.`,'','#047857'],
    rejected:['Verification not approved',esc((d&&d.note)||'Please try again with clearer photos.'),'Try again','#b91c1c'],
  }[st]||[];
  box.innerHTML=`<div style="border:1px solid #e5e7eb;border-radius:14px;padding:10px 12px;margin:10px 0;background:#fafafa"><b style="color:${map[3]};font-size:13px">${map[0]}</b><p class="co-note" style="margin:2px 0 0">${map[1]}</p>${map[2]?`<button onclick="openKyc()" class="fl-btn-pill" style="margin-top:8px">${map[2]}</button>`:''}</div>`;
}
async function kycUpload(file){
  const sig=await api('/kyc/upload-signature');
  const fd=new FormData(); fd.append('file',file); fd.append('api_key',sig.apiKey); fd.append('timestamp',sig.timestamp); fd.append('signature',sig.signature); fd.append('folder',sig.folder); fd.append('type','private');
  const r=await (await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`,{method:'POST',body:fd})).json();
  if(!r.public_id) throw new Error(r.error?.message||'Upload failed'); return {id:r.public_id,format:r.format};
}
function openWithdraw(){
  if (!payoutsOn()) return toast('Earnings can be converted to tokens in the app.');
  if(payFrozen) return toast('Payouts are paused while we review your account. Contact support.');
  if(PAYOUT.kycRequired!==false && (!kycDoc||kycDoc.status!=='approved')) return openKyc();
  const bal = availBal();
  $('wdAvail').textContent = bal; $('wdErr').textContent = ''; $('wdTokens').value = bal >= PAYOUT.min ? bal : '';
  $('wdName').value=(kycDoc&&kycDoc.legalName)||''; $('wdNameNote').textContent='';
  let sv={}; try{ sv=JSON.parse(localStorage.getItem(bankKey()) || '{}'); }catch{}
  $('wdAcct').value = sv.accountNumber || ''; $('wdBankTxt').value=sv.bankName||''; $('wdSwift').value=sv.swift||'';
  fillCcySelects(); wdMode(); show('withdrawModal');
}
// Bank details are typed in by hand: Nigerian naira needs a 10-digit account number; other currencies an account number or IBAN, with an optional SWIFT.
function wdMode(){
  const ng = ccy==='NGN', a = $('wdAcct');
  $('wdSwiftBox').classList.toggle('hidden', ng);
  a.maxLength = ng ? 10 : 34; a.inputMode = ng ? 'numeric' : 'text'; a.placeholder = ng ? '10 digits' : 'Account number or IBAN';
  $('wdBankTxt').placeholder = ng ? 'e.g. GTBank' : 'Bank name';
  $('wdNameNote').textContent = '';
  wdPreview();
}
function wdPreview(){
  const n = Math.floor(+$('wdTokens').value) || 0;
  const fee = Math.max(0, +PAYOUT.withdrawFeePct || 0);      // the cash-out fee the server takes (shown up front)
  $('wdNgn').textContent = n ? (fee ? `You will receive ${usdx(n*PAYOUT.usdPerToken*(1-fee/100))} after the ${fee}% cash-out fee (${usdx(n*PAYOUT.usdPerToken)} before)` : `You will receive ${usdx(n*PAYOUT.usdPerToken)}`) : `Minimum ${PAYOUT.min} tokens (${usd(PAYOUT.min*PAYOUT.usdPerToken)})`;
}
async function submitWithdraw(){
  const tokens = Math.floor(+$('wdTokens').value), accountNumber = $('wdAcct').value.replace(/\s/g,''), accountName = $('wdName').value.trim();
  const swift = ($('wdSwift').value||'').trim(), bankName = $('wdBankTxt').value.trim();
  const err = m => { $('wdErr').textContent = m; }, bal = availBal();
  if (!tokens || tokens < PAYOUT.min) return err(`The minimum withdrawal is ${PAYOUT.min} tokens.`);
  if (tokens > bal) return err('That is more than your available earnings.');
  if (bankName.length < 2) return err('Enter your bank name.');
  if (ccy==='NGN' ? !/^\d{10}$/.test(accountNumber) : !/^[A-Za-z0-9-]{4,34}$/.test(accountNumber)) return err(ccy==='NGN' ? 'The account number must be 10 digits.' : 'Enter a valid account number or IBAN.');
  if (accountName.length < 2) return err('Enter the name on the account.');
  const btn = $('wdBtn'); btn.disabled = true; err('');
  try{
    await api('/wallet/withdraw', { tokens, bankName, accountNumber, accountName, currency:ccy, swift });
    try{ localStorage.setItem(bankKey(), JSON.stringify({ bankName, accountNumber, swift })); }catch{}
    closeModal('withdrawModal'); toast('Withdrawal requested. We will review it shortly.');
  }catch(e){
    if(e.message==='KYC_REQUIRED'){ closeModal('withdrawModal'); openKyc(); }
    else { if(/payouts are paused/i.test(e.message||'')){ payFrozen=true; paintCashout(); } err(e.message || 'Could not send the request. Try again.'); }
  }
  btn.disabled = false;
}
function openKyc(){
  const st=kycDoc?kycDoc.status:'none';
  if(st==='pending') return toast('Your documents are under review.');
  if(st==='approved') return toast('You are already verified');
  ['kName','kDob','kNum'].forEach(i=>$(i).value=''); $('kName').value=meData&&meData.name?'':''; $('kType').value='nin'; $('kId').value=''; $('kSelfie').value=''; $('kConsent').checked=false; $('kErr').textContent='';
  $('kIdOk').textContent=''; $('kSelfieOk').textContent=''; show('kycModal');
}
async function submitKyc(){
  const err=m=>{ $('kErr').textContent=m; }, idF=$('kId').files[0], sF=$('kSelfie').files[0];
  const legalName=$('kName').value.trim(), dob=$('kDob').value, idType=$('kType').value, idNumber=$('kNum').value.trim();
  if(legalName.split(/\s+/).length<2) return err('Enter your full legal name (first and last name).');
  if(!dob) return err('Enter your date of birth.');
  if(!idNumber) return err('Enter your ID number.');
  if(!idF||!sF) return err('Add a photo of your ID and a selfie.');
  if(!$('kConsent').checked) return err('Please tick the consent box.');
  const btn=$('kBtn'); btn.disabled=true; err('Uploading securely…');
  try{
    const [idPhoto,selfie]=await Promise.all([kycUpload(idF),kycUpload(sF)]);
    err('Submitting…');
    await api('/kyc/submit',{legalName,dob,idType,idNumber,idPhoto,selfie,consent:true});
    closeModal('kycModal'); toast('Submitted. We will review it within 24 hours.');
  }catch(e){ err(e.message||'Could not submit. Try again.'); }
  btn.disabled=false;
}
expose({ openWithdraw, wdPreview, submitWithdraw, openKyc, submitKyc,
  kycPicked(inp,out){ $(out).textContent=inp.files[0]?inp.files[0].name.slice(0,28):''; } });


const pack = id => PACKS.find(p=>p.id===id);
const TU_TAG = { popular:['Most popular','pop'], mega:['Best value','val'] };
const PLAY_SKU = { starter:'tokens_starter', popular:'tokens_popular', mega:'tokens_mega' };   // same ids as the in-app products in Play Console
const IN_PLAY = 'getDigitalGoodsService' in window && 'PaymentRequest' in window;
const IN_TWA = (()=>{ const r = document.referrer.startsWith('android-app://'); try{ if(r) sessionStorage.setItem('flc_twa','1'); return sessionStorage.getItem('flc_twa')==='1'; }catch{ return r; } })();   // opened from the Play Store app
const USE_PLAY = IN_PLAY || IN_TWA;      // inside the Play app, tokens are sold through Google Play Billing only            // true only inside the Play Store app (Trusted Web Activity)
const TU_METHODS = [
  { id:'play',        name:'Google Play', sub:'Pay with your Google Play account', icon:'<i class="fa-brands fa-google-play"></i>' }
];
let tu = { pack:'popular', method:'play', view:'pick', ok:null, err:'', busy:false }, tuLast = null;
function tuReset(){ tu.view = 'pick'; tu.ok = null; tu.err = ''; tu.busy = false; tuRender(); }
function packRow(p, cls, click){
  const t = TU_TAG[p.id];
  return `<button type="button" class="tu-pack ${cls}" onclick="${click}">${t?`<span class="tu-tag ${t[1]}">${t[0]}</span>`:''}${cls!==''||click.startsWith('tuPick')?'<span class="tu-radio"></span>':''}<i class="fa-solid fa-coins tu-coin" aria-hidden="true"></i><span><b>${ptot(p)} tokens${p.bonus?` <em class="tu-bonus">+${p.bonus} bonus</em>`:''}</b><small>About ${Math.round(ptot(p)/10)} min of calls · $${(p.usd/ptot(p)).toFixed(3)} each</small></span><span class="tu-price">${usd(p.usd)}${locHtml(p.usd)}</span></button>`;
}
function tuRender(){
  const el = $('tuSheet'); if (!el || !meData) return;
  if (tu.view === 'ok' && tu.ok) {
    const o = tu.ok, m = TU_METHODS.find(x=>x.id===o.method), when = new Date(o.at||Date.now()).toLocaleString([],{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
    el.innerHTML = `<div class="tu-ok"><i class="fa-solid fa-coins burst" aria-hidden="true"></i><div class="e">PAYMENT CONFIRMED</div><div class="n">+${o.tokens} tokens</div><div style="font-size:13px;color:#d8a9c4">New balance: ${o.bal} tokens</div>
      <div class="tu-rows"><div class="r"><span>Amount</span><b>${usd(o.amount)}</b></div>${o.bonus?`<div class="r"><span>Bonus included</span><b>+${o.bonus} tokens</b></div>`:''}<div class="r"><span>Method</span><b>${m?m.name:''}</b></div><div class="r"><span>Date</span><b>${esc(when)}</b></div>${o.ref?`<div class="r"><span>Receipt</span><b>HL-${esc(String(o.ref).replace(/[^A-Za-z0-9]/g,'').slice(-6).toUpperCase())}</b></div>`:''}</div>
      <button type="button" class="tu-pay" onclick="closeModal('checkoutModal')">Back to wallet</button><button type="button" class="tu-ghost" onclick="closeModal('checkoutModal');openHistory('p')">View top-up history</button></div>`;
    return;
  }
  if (tu.view === 'wait') {
    el.innerHTML = `<div class="tu-grab"></div><div class="tu-wait"><i class="fa-solid fa-hourglass-half burst" aria-hidden="true"></i><h3>Payment pending</h3><p>Google Play is still confirming your payment. Your tokens are added automatically as soon as it goes through. You do not need to pay again.</p></div><button type="button" class="tu-pay" onclick="closeModal('checkoutModal')">Got it</button>`;
    return;
  }
  const p = pack(tu.pack) || PACKS[0], m = TU_METHODS.find(x=>x.id===tu.method) || TU_METHODS[0], bal = meData.tokens || 0;
  el.innerHTML = `<div class="tu-grab"></div>
    <div class="tu-head"><div><h3>Top up tokens</h3><p>Pick a pack. Tokens never expire.</p></div><span class="tu-bal"><i class="fa-solid fa-coins" aria-hidden="true"></i>${bal}</span></div>
    <div class="tu-list">${PACKS.map(x => packRow(x, x.id===tu.pack?'on':'', `tuPick('${x.id}')`)).join('')}</div>
    <div class="tu-sec">PAY WITH</div>
    ${TU_METHODS.map(x => `<button type="button" class="tu-meth ${x.id===tu.method?'on':''}" onclick="tuMethod('${x.id}')"><span class="ic ${x.cls||''}">${x.icon}</span><span><b>${x.name}</b><small>${x.sub}</small></span><span class="tu-radio"></span></button>`).join('')}
    <div class="tu-sum"><div><span>${ptot(p)} tokens${p.bonus?` (incl. ${p.bonus} bonus)`:''}</span><b>${usd(p.usd)}${locHtml(p.usd)}</b></div><div><span>New balance</span><b><i class="fa-solid fa-coins" aria-hidden="true"></i>${bal + ptot(p)} tokens</b></div></div>
    <button type="button" class="tu-pay" onclick="tuPay()" ${tu.busy?'disabled':''}><i class="fa-solid ${tu.busy?'fa-spinner fa-spin':'fa-lock'}"></i> ${tu.busy?'Waiting for Google Play…':'Pay '+usd(p.usd)}</button>${tu.err?`<div class="tu-err" role="alert">${esc(tu.err)}</div>`:''}
    <p class="tu-note">Prices are in USD${hasLocal()?`; ${ccy} amounts are for reference`:''}. Tokens are added once your payment is confirmed. Never charged twice.</p><p class="tu-note"><button type="button" class="co-link" onclick="closeModal('checkoutModal');openHistory('p')">Top-up history</button></p>`;
}
function tuSuccess(tokens){
  const o = tuLast || { pack:tu.pack, method:tu.method, before:meData.tokens||0 }, p = pack(o.pack) || PACKS[0];
  tu.ok = { tokens, bal:(o.before||0) + tokens, ref:o.ref||'', amount:p.usd, bonus:p.bonus||0, method:o.method, at:Date.now() }; tu.busy = false; tu.err = ''; tu.view = 'ok'; tuRender(); show('checkoutModal');
}
function renderPacks(){
  $('packs').innerHTML = '<h3 class="text-sm font-bold">Top up tokens</h3>' + PACKS.map(p => packRow(p, '', `payChoice('${p.id}')`)).join('');
  tuRender();
}
expose({
  payChoice(id){ if (id && pack(id)) tu.pack = id; tu.view = 'pick'; tuRender(); show('checkoutModal'); window.playRecover && window.playRecover(); },
  tuPick(id){ tu.pack = id; tu.err = ''; tuRender(); },
  tuMethod(id){ tu.method = id; tu.err = ''; tuRender(); },
  async tuPay(){
    if (tu.busy) return;
    const id = tu.pack; tuLast = { pack:id, method:tu.method, before:meData.tokens||0, ref:'' };
    tu.err = ''; tu.busy = true; tuRender();
    try{ await window.payPlay(id); } finally { tu.busy = false; if (tu.view === 'pick') tuRender(); }
  },
  async payPlay(id){   // Google Play Billing through the browser's Payment Request API (works inside the Play Store app)
    const sku = PLAY_SKU[id]; if (!sku) { tu.err = 'This pack is not available here.'; return; }
    if (!IN_PLAY) { tu.err = 'Tokens can be bought in the Heart Link app from Google Play.'; return; }
    let resp = null, ok = false;
    try{
      resp = await new PaymentRequest([{ supportedMethods:'https://play.google.com/billing', data:{ sku } }]).show();
      const token = resp.details && resp.details.purchaseToken; if (!token) throw new Error('No purchase token');
      ok = await verifyPurchase('play', { productId:sku, purchaseToken:token });   // the server checks it with Google, adds the tokens and consumes it
    }catch(e){ if (e && e.name !== 'AbortError') { console.warn('Play billing', e); tu.err = (e.name==='NotSupportedError'||e.name==='SecurityError') ? 'Google Play payment only opens inside the Heart Link app installed from Google Play (not in a web browser). Open the app from Google Play and try again.' : 'The payment was not completed. If you were charged, your tokens are added automatically within a few minutes.'; } }
    try{ if (resp) await resp.complete(ok ? 'success' : 'fail'); }catch{}
  },
  async playRecover(){   // a paid purchase that was never confirmed (app closed, network dropped) is re-checked the next time checkout opens
    if (!IN_PLAY) return;
    try{
      const svc = await window.getDigitalGoodsService('https://play.google.com/billing');
      for (const p of await svc.listPurchases()) if (Object.values(PLAY_SKU).includes(p.itemId)) await api('/wallet/verify', { provider:'play', productId:p.itemId, purchaseToken:p.purchaseToken }).catch(()=>{});
    }catch{}
  }
});

/* ---------- LIVE ROOMS (real audio/video, lifecycle, host controls, goals, paid + scheduled rooms) ---------- */
let roomsUnsub=null, rs=null, rmKind='video', modTarget=null;     // rs = the room I am in right now
const when = ms => ms ? new Date(ms).toLocaleString([], {weekday:'short', hour:'2-digit', minute:'2-digit'}) : '';
const goalPct = g => Math.min(100, Math.round((g.progress||0)/g.target*100));
const LVI = {"trophy": "<path d=\"M8 4h8v5a4 4 0 0 1-8 0V4Z\"/><path d=\"M8 6H5.2a.8.8 0 0 0-.8.8C4.4 9 6 10.8 8.2 11M16 6h2.8a.8.8 0 0 1 .8.8c0 2.2-1.6 4-3.8 4.2\"/><path d=\"M12 13v4M9 20h6M10 17h4\"/>", "video": "<rect x=\"3\" y=\"6\" width=\"12\" height=\"12\" rx=\"3\"/><path d=\"m15 10.5 5.2-3a.6.6 0 0 1 .9.5v8a.6.6 0 0 1-.9.5L15 13.5\"/>", "mic": "<rect x=\"9\" y=\"3\" width=\"6\" height=\"11\" rx=\"3\"/><path d=\"M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21\"/>", "eye": "<path d=\"M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z\"/><circle cx=\"12\" cy=\"12\" r=\"2.8\"/>", "ticket": "<path d=\"M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4V7.5Z\"/><path d=\"M14.5 6.5v11\" stroke-dasharray=\"1.6 2.4\"/>", "clock": "<circle cx=\"12\" cy=\"12\" r=\"8.5\"/><path d=\"M12 7.5V12l3 2\"/>", "bell": "<path d=\"M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5Z\"/><path d=\"M10 20.5a2 2 0 0 0 4 0\"/>", "arrow": "<path d=\"M5 12h14M13 6l6 6-6 6\"/>", "stop": "<rect x=\"7\" y=\"7\" width=\"10\" height=\"10\" rx=\"2\"/>"};
const lvi = (n,z=15) => `<svg class="lv-i" width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LVI[n]}</svg>`;
const ltFolOn = id => { const c=typeof pvFolCache!=='undefined'&&pvFolCache[me+'_'+id]; return !!(c&&c.v); };
const ltFolBtn = id => { const on=ltFolOn(id); return `<button type="button" class="lt-fol${on?' on':''}" data-fh="${esc(id)}" data-on="${on?'1':''}" onclick="event.stopPropagation();ltFollow(this)">${on?'<i class="fa-solid fa-check"></i> Following':'<i class="fa-solid fa-plus"></i> Follow'}</button>`; };
/* Live previews: the host photo fills the card at once; when a free public video live is mostly on screen for a moment, a muted video-only preview fades in.
   At most 2 play at a time, they stop when scrolled away / hidden / Data Saver, and never for private or paid rooms. */
const LP={max:2,act:new Map(),timers:new Map(),obs:null};
function lpOk(){ return !!window.AgoraRTC && !document.hidden && !(navigator.connection&&navigator.connection.saveData) && !rs && !call; }
function lpStop(id){
  clearTimeout(LP.timers.get(id)); LP.timers.delete(id);
  const st=LP.act.get(id); if(!st) return; st.dead=true; LP.act.delete(id);
  const el=document.querySelector(`.lt[data-rid="${id}"]`); if(el) el.classList.remove('pv-on');
  try{ st.vt&&st.vt.stop(); }catch{} try{ st.cl&&st.cl.leave(); }catch{}
}
async function lpStart(id){
  if(LP.act.has(id)||LP.act.size>=LP.max||!lpOk()) return;
  const st={dead:false,cl:null,vt:null}; LP.act.set(id,st);
  try{
    const j=await api(`/rooms/${id}/preview`); if(st.dead) return;
    const cl=AgoraRTC.createClient({mode:'live',codec:'vp8'}); st.cl=cl;
    await cl.setClientRole('audience');
    cl.on('user-published',async(u,type)=>{ if(type!=='video') return; try{
      await cl.subscribe(u,'video'); if(st.dead) return;
      const el=document.querySelector(`.lt[data-rid="${id}"]`), box=el&&el.querySelector('.lt-pv'); if(!box) return;
      st.vt=u.videoTrack; u.videoTrack.play(box,{fit:'cover'}); el.classList.add('pv-on');
    }catch{} });
    cl.on('user-unpublished',(u,type)=>{ if(type==='video'){ const el=document.querySelector(`.lt[data-rid="${id}"]`); if(el) el.classList.remove('pv-on'); } });
    await cl.join(j.creds.appId,j.creds.channel,j.creds.token,null);
    if(st.dead) lpStop(id);
  }catch{ lpStop(id); }
}
function lpKeep(){ const k=new Map(); LP.act.forEach((st,id)=>{ const b=document.querySelector(`.lt[data-rid="${id}"] .lt-pv`); if(b) k.set(id,b); }); return k; }
function lpScan(keep){
  const list=$('roomList'); if(!list) return;
  LP.act.forEach((st,id)=>{ const el=list.querySelector(`.lt[data-rid="${id}"].lt-pvok`), old=keep&&keep.get(id);
    if(el&&old){ el.replaceChild(old,el.querySelector('.lt-pv')); if(old.querySelector('video')) el.classList.add('pv-on'); } else lpStop(id); });
  if(!LP.obs) LP.obs=new IntersectionObserver(es=>es.forEach(e=>{ const id=e.target.dataset.rid;
    if(e.isIntersecting&&e.intersectionRatio>=.6){ if(!LP.timers.has(id)&&!LP.act.has(id)) LP.timers.set(id,setTimeout(()=>{ LP.timers.delete(id); lpStart(id); },900)); }
    else lpStop(id); }),{root:document.querySelector('main'),threshold:[0,.6]});
  list.querySelectorAll('.lt-pvok').forEach(el=>LP.obs.observe(el));
}
document.addEventListener('visibilitychange',()=>{ if(document.hidden) [...LP.act.keys()].forEach(lpStop); });
function roomCard(r){
  const live=r.status==='live', mine=r.hostId===me;
  const top = live ? `<span class="lt-live">LIVE</span><span class="lt-eye">${lvi('eye',14)} ${r.viewers||0}</span>` : `<span class="lt-live sched">${lvi('clock',12)} ${esc(when(r.startsAt))}</span><span class="lt-eye">${lvi(r.kind==='audio'?'mic':'video',14)}</span>`;
  const price = r.entryFee ? `<span class="lt-price"><i class="fa-solid fa-coins"></i>${r.entryFee}</span>` : `<span class="lt-price free">Free</span>`;
  const goal = r.goal ? `<div class="lt-goal" title="${esc(r.goal.label)}: ${r.goal.progress||0} / ${r.goal.target}"><i style="width:${goalPct(r.goal)}%"></i></div>` : '';
  let act, go;
  if(live){ go=`joinRoom('${r.id}')`; act=`${mine?`<button type="button" class="lt-end" onclick="event.stopPropagation();endRoom('${r.id}')">End</button>`:''}<button type="button" class="lt-go" aria-label="${mine?'Open my room':'Join'}" onclick="event.stopPropagation();${go}">${lvi('arrow',18)}</button>`; }
  else if(mine){ go=`startRoom('${r.id}')`; act=`<button type="button" class="lt-end" onclick="event.stopPropagation();endRoom('${r.id}')">Cancel</button><button type="button" class="lt-go" aria-label="Go live now" onclick="event.stopPropagation();${go}">${lvi('arrow',18)}</button>`; }
  else { go=`remindRoom('${r.id}')`; act=`<button type="button" class="lt-go soft" aria-label="Remind me" onclick="event.stopPropagation();${go}">${lvi('bell',18)}</button>`; }
  const hu=userMap[r.hostId]||{}, cty=pvHid(hu,'loc')?'':(hu.country||''), pvOkRoom=live&&!mine&&!r.private&&!(r.entryFee>0)&&r.kind!=='audio';
  const photo=r.hostPhoto||fbPhoto(r.hostName);
  return `<div class="lt${pvOkRoom?' lt-pvok':''}" data-rid="${esc(r.id)}" onclick="${go}">
    <img class="lt-bg" loading="lazy" src="${esc(photo)}" alt="" onerror="this.onerror=null;this.src='${esc(fbPhoto(r.hostName))}'">
    <div class="lt-pv"></div><div class="lt-sh"></div>
    <div class="lt-top">${top}</div>
    ${mine||!r.hostId?'':`<div class="lt-fw">${ltFolBtn(r.hostId)}</div>`}
    <div class="lt-in">
      <h3 class="lt-t">${esc(r.title)}</h3>
      <p class="lt-s"${mine?'':` role="button" onclick="event.stopPropagation();openPeek('${esc(r.hostId)}')"`}>${esc(r.hostName)} · ${esc(r.category)}</p>
      ${cty?`<p class="lt-s lt-c"><span class="nb-fl">${ctryFlag(cty)}</span>${esc(cty)}${r.city&&!pvHid(hu,'loc')?' · '+esc(r.city):''}</p>`:(r.city&&!pvHid(hu,'loc')?`<p class="lt-s lt-c">${esc(r.city)}</p>`:'')}${goal}
      <div class="lt-bot">${price}<div class="lt-acts">${act}</div></div></div></div>`;
}
const roomNewTile = () => `<button type="button" class="lt lt-new" onclick="createRoom()"><span class="plus"><svg class="lv-i" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span><b>Start a room</b><small>Go live now</small></button>`;
function roomsHtml(rooms){     // room cards with an advert after every 4th (or at the end when there are fewer)
  const ads=adsFor('live'); let h='';
  rooms.forEach((r,i)=>{ h+=roomCard(r); if(ads.length&&(i+1)%4===0) h+=adCard(ads[((i+1)/4-1)%ads.length],'live'); });
  if(rooms.length&&rooms.length<4&&ads.length) h+=adCard(ads[0],'live');
  return (rooms.length?h+roomNewTile():'')||`<div class="lx-empty"><div class="lx-ring"><div><i class="fa-solid fa-tower-broadcast"></i></div></div><h3>The stage is yours</h3><p>No one is live at the moment. Start a room and let people join the conversation.</p><button type="button" class="lx-b1" onclick="createRoom()"><i class="fa-solid fa-video"></i> Go live now</button><button type="button" class="lx-b2" onclick="Promise.resolve(createRoom()).then(()=>setTimeout(()=>{try{document.getElementById('rmWhen').focus()}catch(e){}},350))">Schedule for later</button><div class="lx-soon"><i class="fa-regular fa-bell"></i><span>Get notified when people you follow go live.</span></div></div>`;
}
function renderRooms(){
  $('roomCats').innerHTML=ROOM_CATS.map(c=>`<button type="button" onclick="setRoomCat('${c}')" class="lv-chip ${c===roomCat?'on':''}">${c}</button>`).join('');
  roomsUnsub&&roomsUnsub();
  roomsUnsub=onSnapshot(query(collection(db,'rooms'),where('status','in',['live','scheduled']),limit(50)),snap=>{
    const all=snap.docs.map(d=>({id:d.id,...d.data()})), liveN=all.filter(r=>r.status==='live'), watching=liveN.reduce((n,r)=>n+(r.viewers||0),0), soonN=all.length-liveN.length;
    $('lvStat').classList.toggle('hidden',!all.length);
    $('lvStat').innerHTML=all.length?`<span><i class="dot"></i><b>${liveN.length}</b> live now</span><span>${lvi('eye',14)} <b>${watching}</b> watching</span>${soonN?`<span>${lvi('clock',14)} <b>${soonN}</b> upcoming</span>`:''}`:'';
    const rooms=all.filter(r=>roomCat==='All'||r.category===roomCat)
      .sort((a,b)=>(a.status===b.status?0:a.status==='live'?-1:1)||(b.viewers||0)-(a.viewers||0)||(a.startsAt||0)-(b.startsAt||0));
    $('lvEye').textContent=liveN.length+' LIVE NOW';
    window.__rooms=rooms; { const keep=lpKeep(); $('roomList').innerHTML=roomsHtml(rooms); adWatch($('roomList')); lpScan(keep); }
  }, e=>console.warn('rooms',e));
}

/* the stage: host publishes, audience subscribes (Agora live mode) */
function teardown(w){
  if(!w) return;
  Mod.stop();
  clearInterval(w.timer); clearInterval(w.tick); (w.unsubs||[]).forEach(u=>{ try{u&&u();}catch{} });
  (w.tracks||[]).forEach(t=>{ try{t.stop();t.close();}catch{} });
  try{ w.client&&w.client.leave(); }catch{}
  $('stageVid').innerHTML=''; $('goalBar').classList.add('hidden'); $('pinBar').classList.add('hidden'); $('roundBar').classList.add('hidden'); $('pollBar').classList.add('hidden'); annHide();
  $('guestPanel').innerHTML=''; $('productCard').innerHTML=''; $('productCard')._k=''; $('stageCtl').innerHTML=''; $('hostRail').innerHTML=''; $('hostRail').classList.add('hidden'); $('convView').classList.remove('ctl-open','rail'); $('rvAct').innerHTML=''; $('rvClock').textContent='';
}
async function leaveRoom(serverKnows){ Secure.set('room',false); closeModal('privConsentModal'); closeModal('liveReportModal');
  const w=rs; rs=null; if(!w) return;
  teardown(w);
  if(!serverKnows) api(`/rooms/${w.id}/${w.isHost?'end':'leave'}`).catch(()=>{});
}
/* ---------- LIVE MODERATION (app side): scans my own camera while I am live, private warning, strike countdown, appeal,
   private-room consent, and "report this live". The server decides everything; this only sends frames and shows the answers. ---------- */
const Mod=(()=>{
  let cfg={intervalMs:3000,frameMaxPx:320,jpegQuality:0.6,graceSeconds:15}, on=false, cvs=null, vid=null, timer=null, busy=false, warnT=null, clockT=null, skew=0, pc=null;
  const pad=n=>String(n).padStart(2,'0');
  const fmt=ms=>{ const s=Math.max(0,Math.floor(ms/1000)), d=Math.floor(s/86400), h=Math.floor(s%86400/3600), m=Math.floor(s%3600/60); return (d?d+'d ':'')+pad(h)+':'+pad(m)+':'+pad(s%60); };
  async function status(){ try{ const j=await api('/moderation/status'); Object.assign(cfg,j.config||{}); on=!!j.enabled; skew=(j.now||Date.now())-Date.now(); return j; }catch{ return null; } }

  /* --- 1. frame scanner: one small picture of my own camera every few seconds --- */
  function grab(w){
    const tr=w.cam&&w.cam.getMediaStreamTrack&&w.cam.getMediaStreamTrack();
    if(!tr||tr.readyState!=='live'||tr.enabled===false) return null;
    if(!vid||vid._t!==tr){ vid=document.createElement('video'); vid.muted=true; vid.playsInline=true; vid.srcObject=new MediaStream([tr]); vid._t=tr; vid.play().catch(()=>{}); }
    if(!vid.videoWidth) return null;
    const k=Math.min(1,cfg.frameMaxPx/Math.max(vid.videoWidth,vid.videoHeight)), W=Math.max(2,Math.round(vid.videoWidth*k)), H=Math.max(2,Math.round(vid.videoHeight*k));
    cvs=cvs||document.createElement('canvas'); cvs.width=W; cvs.height=H; cvs.getContext('2d').drawImage(vid,0,0,W,H);
    const u=cvs.toDataURL('image/jpeg',cfg.jpegQuality); return u.slice(u.indexOf(',')+1);
  }
  function start(w){
    stop(); if(!w||w.kind!=='video'||!w.cam) return;
    status().then(()=>{ if(rs!==w||!on) return; timer=setInterval(()=>tick(w),cfg.intervalMs); tick(w); });
  }
  function stop(){ clearInterval(timer); timer=null; busy=false; banner(null); if(vid){ try{ vid.srcObject=null; }catch{} vid=null; } }
  async function tick(w){
    if(rs!==w){ stop(); return; }
    if(busy||!w.cam||(!w.isHost&&w.pub!=='on')) return;
    const img=grab(w); if(!img) return;
    busy=true;
    try{ handle(w,await api(`/rooms/${w.id}/frame`,{img})); }catch{ /* a failed scan never interrupts the live: the server and viewer reports are the backstop */ }
    busy=false;
  }
  function handle(w,r){
    if(r.state==='warning') banner(r.graceLeft);
    else if(r.state==='ok') banner(null);
    else if(r.state==='ended'||r.state==='removed'){
      stop();
      if(r.state==='ended'){ leaveRoom(true); window.closeConv(true); }
      openRestrict({kind:r.kind,removed:r.state==='removed'});
    }
  }

  /* --- 2. private warning banner with the 15-second grace timer (only the broadcaster ever sees it) --- */
  function banner(secs){
    const b=$('modBanner'); if(!b) return; clearInterval(warnT);
    if(secs==null){ b.classList.add('hidden'); return; }
    const priv=!!(rs&&rs.room&&rs.room.private);
    $('modBannerTxt').textContent=`Adjust camera or attire to comply with ${priv?'Heart Link live':'Public Live'} guidelines. Fix it in time or your live will end.`;
    let n=Math.max(0,secs); $('modBannerSec').textContent=n; b.classList.remove('hidden');
    warnT=setInterval(()=>{ n=Math.max(0,n-1); $('modBannerSec').textContent=n; },1000);
  }

  /* --- 3. Go Live restriction: why, countdown, strike, appeal --- */
  function copyFor(x){
    if(x.kind==='sexual_activity') return {title:'Your live was ended',why:'Sexual activity is not allowed on Heart Link. Our team will review what happened.'};
    if(x.kind==='reports') return {title:'Your live was paused',why:'Several viewers reported this live, so it was paused. Our team will review it.'};
    return {title:x.removed?'You were removed from the stage':'Your live was ended',why:'We detected nudity. Revealing outfits are fine, but nudity is not allowed on Heart Link.'};
  }
  async function openRestrict(extra){
    const j=await status();
    if(!j||!j.restricted){ if(extra) toast('Your live ended.'); return false; }
    const r=j.restricted, c=copyFor({kind:r.kind,removed:extra&&extra.removed}), s=Math.min(3,r.strike||1);
    $('mrTitle').textContent=c.title; $('mrWhy').textContent=c.why;
    $('mrStrike').textContent=r.kind==='reports'?'No strike yet. A person will check this live.':`Strike ${s} of 3. ${s===1?'Next time: 24 hours.':s===2?'Next time: 7 days.':'More violations are reviewed by our team and can lead to your account being removed.'}`;
    const ap=j.appeal, box=$('mrAppealBox'), btn=$('mrAppealBtn'), msg=$('mrAppealMsg');
    msg.textContent=''; box.classList.add('hidden'); btn.classList.add('hidden');
    if(ap&&ap.status==='open') msg.textContent='Appeal sent. Our team is reviewing it and this screen will update.';
    else if(j.canAppeal){ box.classList.remove('hidden'); btn.classList.remove('hidden'); $('mrText').value=''; }
    else if(ap&&ap.status==='denied') msg.textContent='We reviewed your appeal and the decision stands.'+(ap.note?' '+ap.note:'');
    clearInterval(clockT);
    const paint=()=>{
      const left=r.until-(Date.now()+skew);
      if(left<=0){ clearInterval(clockT); $('mrClock').textContent='00:00:00'; $('mrTitle').textContent='You can go live again'; $('mrWhy').textContent='Your pause is over. Please follow the live guidelines.'; $('mrStrike').textContent=''; box.classList.add('hidden'); btn.classList.add('hidden'); return; }
      $('mrClock').textContent=fmt(left);
    };
    paint(); clockT=setInterval(paint,1000); show('modRestrictModal'); return true;
  }
  async function sendAppeal(){
    const t=$('mrText').value.trim(); if(t.length<10) return toast('Tell us what happened in a sentence or two');
    const b=$('mrAppealBtn'); b.disabled=true;
    try{ await api('/moderation/appeal',{text:t}); toast('Appeal sent'); await openRestrict(); }catch(e){ toast(e.message||'Could not send your appeal'); }
    b.disabled=false;
  }

  /* --- 4. private room: age check + two-way consent --- */
  function ageNeeded(){ closeModal('privConsentModal'); closeModal('privModal'); toast('Private rooms are for verified adults. Verify your ID once to continue.'); openKyc(); }
  function askConsent(w,id,hostName){
    if(!$('privConsentModal').classList.contains('hidden')) return;
    pc={id:id||w.id,inRoom:!!w}; const who=hostName||(w&&w.room&&w.room.hostName)||'The host';
    $('pcTitle').textContent=`${who} invited you to a private room`; $('pcChk').checked=false; $('pcGo').disabled=true; $('pcErr').textContent=''; show('privConsentModal');
  }
  async function consentYes(){
    if(!pc) return; const b=$('pcGo'); b.disabled=true; $('pcErr').textContent='';
    try{
      await api(`/rooms/${pc.id}/private/consent`,{accept:true}); const x=pc; pc=null; closeModal('privConsentModal');
      if(x.inRoom) toast('You are in. This room is private: do not record or share it.'); else joinRoom(x.id);
    }catch(e){ if(e.code==='AGE_VERIFICATION_REQUIRED') ageNeeded(); else { $('pcErr').textContent=e.message||'Could not join'; b.disabled=false; } }
  }
  async function consentNo(){
    const x=pc; pc=null; closeModal('privConsentModal'); if(!x) return;
    try{ await api(`/rooms/${x.id}/private/consent`,{accept:false}); }catch{}
    if(x.inRoom&&rs){ leaveRoom(); window.closeConv(true); }
  }

  /* --- 5. report this live --- */
  function reportOpen(){
    if(!rs||rs.isHost) return;
    document.querySelectorAll('input[name="lrReason"]').forEach(i=>i.checked=false); $('lrDetails').value=''; $('lrErr').textContent=''; show('liveReportModal');
  }
  async function reportSend(){
    const r=document.querySelector('input[name="lrReason"]:checked'); if(!r) return $('lrErr').textContent='Pick a reason';
    if(!rs) return; const b=$('lrBtn'); b.disabled=true;
    try{ await api(`/rooms/${rs.id}/report-live`,{reason:r.value,details:$('lrDetails').value.trim()}); closeModal('liveReportModal'); toast('Report sent. Thank you for keeping Heart Link safe.'); }
    catch(e){ $('lrErr').textContent=e.message||'Could not send the report'; }
    b.disabled=false;
  }
  expose({ modSendAppeal:sendAppeal, privConsentYes:consentYes, privConsentNo:consentNo, liveReportOpen:reportOpen, liveReportSend:reportSend,
    privChkChange(){ $('pvGo').disabled=!$('pvChk').checked; }, pcChkChange(){ $('pcGo').disabled=!$('pcChk').checked; } });
  return { start, stop, status, openRestrict, askConsent, ageNeeded };
})();

/* ---------- LIVE ROOM v2: header + follow, goal, stage, 9 guest slots, pinned product, host / guest controls ---------- */
const MAX_GUESTS=9;
const TILE_GRAD=['linear-gradient(135deg,#0ea5e9,#0369a1)','linear-gradient(135deg,#a78bfa,#6d28d9)','linear-gradient(135deg,#ec4899,#9d174d)','linear-gradient(135deg,#34d399,#047857)','linear-gradient(135deg,#fbbf24,#b45309)','linear-gradient(135deg,#f472b6,#be185d)','linear-gradient(135deg,#22d3ee,#0e7490)','linear-gradient(135deg,#fb923c,#c2410c)','linear-gradient(135deg,#94a3b8,#475569)'];
function hashN(s){ let h=0; for(const c of String(s)) h=(h*31+c.charCodeAt(0))>>>0; return h; }
function initials(n){ return String(n||'?').replace(/[^\p{L}\p{N}]/gu,'').slice(0,2).toUpperCase()||'?'; }
function compact(n){ n=+n||0; if(n>=1e6) return (n/1e6).toFixed(n>=1e7?0:1).replace(/\.0$/,'')+'M'; if(n>=1e3) return (n/1e3).toFixed(n>=1e4?0:1).replace(/\.0$/,'')+'k'; return String(n); }
function money(p,c){ const sym={NGN:'₦',USD:'$',GBP:'£',EUR:'€'}[c||'USD']; const v=Number(p||0).toLocaleString('en-US',{maximumFractionDigits:2}); return sym?sym+v:`${c} ${v}`; }
const tsMs = t => (t&&t.toMillis&&t.toMillis())||0;
const productThumb = (img,cls,vid) => `<div class="rv-pimg ${cls||''}"><span class="rv-pph">Product<br>photo</span>${img?`<img src="${esc(img)}" alt="" referrerpolicy="no-referrer" onerror="this.style.display='none'">`:vid?`<video src="${esc(vid)}#t=0.1" muted playsinline preload="metadata" referrerpolicy="no-referrer" onerror="this.style.display='none'"></video>`:''}</div>`;
const productThumbOld = (img,cls) => `<div class="rv-pimg ${cls||''}"><span class="rv-pph">Product<br>photo</span>${img?`<img src="${esc(img)}" alt="" referrerpolicy="no-referrer" onerror="this.style.display='none'">`:''}</div>`;

/* ----- header: title, "<host> · 3.4k followers", Follow button (viewers) or top-gifters medal (host) ----- */
function paintRvHead(){
  const w=rs; if(!w||!w.room) return; const r=w.room, hu=w.hostUser||{};
  $('rvTitle').textContent=r.title||'';
  $('rvSub').textContent=`${r.hostName||''} · ${compact(hu.followers)} followers`;
  const av=$('rvAv'), key=r.hostPhoto||'#'+r.hostName;
  if(av.dataset.k!==key){ av.dataset.k=key; av.innerHTML=r.hostPhoto?`<img src="${esc(r.hostPhoto)}" alt="" onerror="this.remove()">`:esc(initials(r.hostName)); }
  $('rvAct').innerHTML = w.isHost
    ? `<div style="display:flex;align-items:center;gap:8px"><button type="button" class="rv-medal" style="background:#fdf2f8;color:#be185d;border:1px solid #be185d" onclick="openAdmin()" aria-label="Admin controls"><i class="fa-solid fa-shield-halved"></i></button><button type="button" class="rv-medal" onclick="showGifters()" aria-label="Top gifters"><i class="fa-solid fa-award"></i></button></div>`
    : `<div style="display:flex;align-items:center;gap:8px"><button type="button" class="rv-medal" style="background:#fff1f2;color:#be123c" onclick="reportUser('${esc(r.hostId)}')" aria-label="Report this live"><i class="fa-regular fa-flag"></i></button></div>`;
  $('rvTroph').classList.toggle('hidden',w.isHost);
  const fb=$('rvFol'); if(fb){ fb.classList.toggle('hidden',!!w.isHost); fb.classList.toggle('on',!!w.following); fb.textContent=w.following?'Following':'+ Follow'; }
  const qk=$('rvQuick'), sd=$('rvSide');
  if(qk){ qk.classList.toggle('hidden',!!w.isHost); if(!qk._i){ qk._i=1; qk.innerHTML=['Hi','Love this','Wow','How much?','Congrats'].map(t=>`<button type="button" onclick="rvQuickSend(this.textContent)">${t}</button>`).join(''); } }
  if(sd){ sd.classList.toggle('hidden',!!w.isHost); if(!sd._i){ sd._i=1; sd.innerHTML='<button type="button" class="g" onclick="openGift()" aria-label="Send a gift"><i class="fa-solid fa-gift"></i></button><button type="button" onclick="rvShare()" aria-label="Share the live"><i class="fa-solid fa-share-nodes"></i></button><button type="button" onclick="rvAsk()" aria-label="Ask a question"><i class="fa-solid fa-circle-question"></i></button>'; } }
  paintTopG();
}
function paintClock(){
  const w=rs, el=$('rvClock'); if(!el) return;
  const t=w&&w.isHost&&w.room?(tsMs(w.room.startedAt)||tsMs(w.room.createdAt)):0;
  if(!t){ el.textContent=''; return; }
  const s=Math.max(0,Math.floor((Date.now()+clockSkew-t)/1000));
  el.textContent=' · '+(s>=3600?Math.floor(s/3600)+':'+mmss(s%3600):mmss(s));
}

/* ----- guest strip: 9 slots; the host + 9 guests all publish live video/audio (10 streams) ----- */
function setTileVideo(t,on){ t.dataset.v=on?'1':''; t.classList.toggle('vid',on&&(!t._g||t._g.cam!==false)); }
function makeTile(g){
  const el=document.createElement('div'); el.className='rv-gt'; el.dataset.uid=g.id; el.style.background=TILE_GRAD[hashN(g.id)%TILE_GRAD.length];
  el.innerHTML='<img class="gpic" alt=""><div class="gv"></div><b class="gi"></b><span class="gn"></span><i class="gm fa-solid fa-microphone-slash"></i><button type="button" class="gx" aria-label="Take off stage"><i class="fa-solid fa-xmark"></i></button>';
  el.onclick=()=>guestTap(g.id); el.querySelector('.gx').onclick=ev=>{ ev.stopPropagation(); removeGuest(g.id); };
  return el;
}
function updateTile(el,g){
  el._g=g; el.querySelector('.gi').textContent=initials(g.name);
  { const im=el.querySelector('.gpic'), ph=g.photo||rvPhoto(g.id); if(ph){ if(im.getAttribute('src')!==ph){ im.onerror=()=>{ el.classList.remove('hasph'); }; im.src=ph; } el.classList.add('hasph'); } else { el.classList.remove('hasph'); rvFetchPhoto(g.id); } } el.querySelector('.gn').textContent=String(g.name||'').split(' ')[0];
  el.querySelector('.gm').style.display=g.mic===false?'flex':'none'; el.querySelector('.gx').style.display=rs&&rs.isHost?'flex':'none';
  el.classList.toggle('me',g.id===me); el.classList.toggle('vid',!!el.dataset.v&&g.cam!==false);
}
function paintGuests(){
  const w=rs; if(!w) return;
  const list=[...w.guests.values()].sort((a,b)=>a.at-b.at);
  for(const [id,el] of [...w.tiles]) if(!w.guests.has(id)){ el.remove(); w.tiles.delete(id); }
  if(!w.gridEl||!w.gridEl.isConnected){
    w.headEl=document.createElement('div'); w.headEl.className='rv-gh'; w.gridEl=document.createElement('div'); w.gridEl.className='rv-ggrid';
    $('guestPanel').replaceChildren(w.headEl,w.gridEl);
  }
  w.headEl.textContent='';
  const want=[];
  list.forEach(g=>{ let el=w.tiles.get(g.id); if(!el){ el=makeTile(g); w.tiles.set(g.id,el); } updateTile(el,g); want.push(el); });
  { const gp=$('guestPanel'); if(gp) gp.style.display=list.length?'':'none'; }
  // only touch the DOM where the order really changed, so playing video tiles are never re-inserted needlessly
  want.forEach((n,i)=>{ if(w.gridEl.children[i]!==n) w.gridEl.insertBefore(n,w.gridEl.children[i]||null); });
  while(w.gridEl.children.length>want.length) w.gridEl.lastChild.remove();
  paintBig();
}
function guestByAgoraUid(w,uid){ for(const g of w.guests.values()) if(g.agoraUid===uid) return g; return null; }
async function liveCamPortrait(cam){      // some phones and browsers hand back a landscape 1280x720 picture; ask the camera for an exact 9:16 crop (biggest size first) so the picture sent is a real portrait
  try{
    const tr=cam&&cam.getMediaStreamTrack&&cam.getMediaStreamTrack(), st=tr&&tr.getSettings&&tr.getSettings();
    if(!st||!st.width||!st.height) return;
    const was=st.width+'x'+st.height;
    if(st.width>st.height){
      for(const h of [1080,720,st.height]){
        const w=Math.round(h*9/16/2)*2;
        try{ await tr.applyConstraints({width:{exact:w},height:{exact:h},resizeMode:'crop-and-scale'}); const n=tr.getSettings(); if(n.width&&n.height&&n.width<n.height) break; }catch(e){ /* this size is not possible on this camera: try the next one */ }
      }
    }
    const n=tr.getSettings(); console.log('[live-cam] camera gave',was,'-> now',n.width+'x'+n.height);
    try{ toast('Camera '+n.width+'×'+n.height+(n.width<n.height?'':' (wide)')); }catch(e){}      // temporary, so the size can be read from a screenshot
  }catch(e){ console.warn('[live-cam] could not switch to portrait:',e&&e.message); }
}
async function liveCamPortraitOld(cam){      // superseded: asked for 720x1280, which a 1280x720 camera cannot supply      // some phones, browsers and webcams still hand back a landscape 1280x720 picture; crop it to 9:16 at the camera so viewers get a real portrait feed
  try{
    const tr=cam&&cam.getMediaStreamTrack&&cam.getMediaStreamTrack(), st=tr&&tr.getSettings&&tr.getSettings();
    if(!st||!st.width||!st.height||st.width<=st.height) return;
    await tr.applyConstraints({width:{ideal:720},height:{ideal:1280},aspectRatio:{ideal:9/16},resizeMode:'crop-and-scale'});
    const n=tr.getSettings(); console.log('[live-cam] camera gave',st.width+'x'+st.height,'-> now',n.width+'x'+n.height);
  }catch(e){ console.warn('[live-cam] could not switch to portrait:',e&&e.message); }
}
const LIVE_CAM={encoderConfig:{width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30},bitrateMin:900,bitrateMax:2400},optimizationMode:'detail'};      // landscape numbers on purpose: a phone held upright then returns a portrait 720x1280 picture (like Empyrean's live); the SDK steps the bitrate down by itself on weak networks
const LIVE_CAM_OLD={encoderConfig:{width:{ideal:720},height:{ideal:1280},frameRate:{ideal:30},bitrateMin:900,bitrateMax:2400},optimizationMode:'detail'};      // superseded: asked for portrait numbers, which this phone answered with a landscape 1280x720 picture
/* Opens the live camera and does not give up on the first "Could not start video source" (NOT_READABLE).
   That error means the phone refused to hand over the camera at that moment (busy, a lock still being released, or the
   requested size not available), so we wait a moment and try again: first the normal live settings, then smaller sizes,
   then each camera on the phone one by one. A denied permission is not retried. */
async function openLiveCam(){
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const plans=[LIVE_CAM,{encoderConfig:'480p_1',optimizationMode:'detail'},{}];
  let ids=[undefined]; try{ const cams=await AgoraRTC.getCameras(); cams.forEach(c=>{ if(c.deviceId) ids.push(c.deviceId); }); }catch(e){}
  let last=null;
  for(const plan of plans){
    for(const id of ids){
      try{ return await AgoraRTC.createCameraVideoTrack(id?{...plan,cameraId:id}:plan); }
      catch(e){
        last=e; console.warn('[live-cam] attempt failed:',e&&e.code,id||'default camera');
        if(e&&e.code==='PERMISSION_DENIED') throw e;
        await wait(400);
      }
    }
  }
  throw last;
}
/* Everyone who publishes sends a sharp stream AND a small 320x240 one. Viewers take the sharp one for the host
   and the small one for the guest tiles, so 10 streams stay light even on mobile data. */
async function enableLowStream(cl){
  try{ await cl.enableDualStream(); await cl.setLowStreamParameter({width:320,height:240,framerate:15,bitrate:200}); }catch(e){ console.warn('dual stream',e); }
}
/* ----- big screen: the host plus up to 3 guests the host brings up (the co-host is the first of them) ----- */
const BIG_MAX=3;
function gridMax(w){ return Math.max(0,Math.min(BIG_MAX,(Math.floor(Number(w&&w.room&&w.room.gridN))||BIG_MAX+1)-1)); }
function bigIds(w){ if(!w||w.kind==='audio') return []; return ((w.room&&w.room.stage)||[]).filter(id=>w.guests.has(id)).slice(0,gridMax(w)); }
function cellOf(key){ return $('stageVid').querySelector('.sv-cell[data-k="'+key+'"]'); }
function bigHolder(w,k){
  if(k==='host') return stageHolder(w.room||{},w.isHost);
  const g=w.guests.get(k)||{}, ph=g.photo||rvPhoto(k); if(!ph) rvFetchPhoto(k); return `<div class="sv-ph" style="background:${TILE_GRAD[hashN(k)%TILE_GRAD.length]}">${ph?`<img class="gp" src="${esc(ph)}" alt="" onerror="this.remove()">`:''}${esc(initials(g.name))}</div>`;
}
function paintBig(){
  const w=rs, box=$('stageVid'); if(!w||!box) return;
  const ids=bigIds(w), keys=['host',...ids];
  box.classList.add('sv'); ['n1','n2','n3','n4'].forEach(c=>box.classList.toggle(c,c==='n'+keys.length));
  $('roomStage').classList.toggle('split',keys.length===2); $('roomStage').classList.toggle('split4',keys.length>2);
  [...box.children].forEach(c=>{ const k=c.dataset.k;
    if(k&&keys.includes(k)) return;
    if(k){ for(const [u,v] of [...w.placed]) if(v==='b:'+k) w.placed.delete(u); const lp=w.placed.get('local'); if(lp&&c.contains(lp)) w.placed.delete('local'); }
    c.remove(); });
  keys.forEach((k,i)=>{
    let c=cellOf(k);
    if(!c){ c=document.createElement('div'); c.className='sv-cell'; c.dataset.k=k; c.innerHTML='<div class="sv-v"></div><span class="sv-n"></span><span class="sv-b"></span>'; c.querySelector('.sv-v').innerHTML=bigHolder(w,k); }
    const g=k==='host'?null:w.guests.get(k);
    c.querySelector('.sv-n').textContent=k==='host'?`${(w.room&&w.room.hostName)||'Host'} · Host`:(g&&g.name)||'Guest';
    const b=c.querySelector('.sv-b'); b.textContent=g&&g.cohost?'CO-HOST':''; b.style.display=g&&g.cohost?'':'none';
    if(box.children[i]!==c) box.insertBefore(c,box.children[i]||null);
  });
  w.tiles.forEach((t,id)=>t.classList.toggle('big',ids.includes(id)));
  placeHostCam(); placeLocal(); w.remote.forEach(placeRemote);
}
function placeHostCam(){
  const w=rs; if(!w||!w.isHost||!w.cam) return; const c=cellOf('host'); if(!c) return;
  const v=c.querySelector('.sv-v'); if(w.placed.get('hostcam')===v) return;
  v.innerHTML=''; v.classList.add('vid'); w.cam.play(v); w.placed.set('hostcam',v);
}
function placeLocal(){      // my own camera while I am a guest: in the big screen if the host brought me up, else in my tile
  const w=rs; if(!w||w.pub!=='on'||!w.cam) return;
  const big=bigIds(w).includes(me), c=big&&cellOf(me), t=w.tiles.get(me), el=big?(c&&c.querySelector('.sv-v')):(t&&t.querySelector('.gv'));
  if(!el||w.placed.get('local')===el) return;
  el.innerHTML=''; w.cam.play(el); w.placed.set('local',el);
  if(big){ el.classList.add('vid'); if(t) setTileVideo(t,false); } else if(t) setTileVideo(t,true);
}
function clearPlace(w,where){
  const k=where.slice(2);
  if(where[0]==='b'){ const c=cellOf(k); if(c){ const v=c.querySelector('.sv-v'); v.classList.remove('vid'); v.innerHTML=bigHolder(w,k); } }
  else { const t=w.tiles.get(k); if(t){ t.querySelector('.gv').innerHTML=''; setTileVideo(t,false); } }
}
function placeRemote(u){
  const w=rs; if(!w||!u.videoTrack) return;
  const g=guestByAgoraUid(w,u.uid), key=g?g.id:'host', big=key==='host'||bigIds(w).includes(key);
  const where=(big?'b:':'t:')+key, prev=w.placed.get(u.uid);
  if(prev===where) return;
  try{ w.client.setRemoteVideoStreamType(u.uid,big?0:1); }catch{}      // 0 = sharp, 1 = small
  if(big){ const c=cellOf(key); if(!c) return; const v=c.querySelector('.sv-v'); v.innerHTML=''; v.classList.add('vid'); u.videoTrack.play(v); }
  else { const t=w.tiles.get(key); if(!t) return;                       // the tile shows up with the next guest update
    const gv=t.querySelector('.gv'); gv.innerHTML=''; u.videoTrack.play(gv); setTileVideo(t,true); }
  if(prev) clearPlace(w,prev);
  w.placed.set(u.uid,where);
}
function unplace(u){
  const w=rs; if(!w) return; const k=w.placed.get(u.uid); w.placed.delete(u.uid);
  if(k) clearPlace(w,k);
}

/* ----- going on stage (viewer -> guest) and back ----- */
async function rejoinAudience(w){
  const cl=w.client; try{ await cl.leave(); }catch{}
  w.remote.clear(); w.placed.clear();
  const j=await api(`/rooms/${w.id}/join`);
  await cl.setClientRole('audience'); await cl.join(j.creds.appId,j.creds.channel,j.creds.token,null);
}
async function becomeGuest(w){
  w.busy=true; paintStageCtl();
  try{
    if(!window.AgoraRTC||!w.client) throw new Error('Live video is not ready');
    const j=await api(`/rooms/${w.id}/guest/token`), cl=w.client;
    try{ await cl.leave(); }catch{}
    w.remote.clear(); w.placed.clear();
    await cl.setClientRole('host');
    await cl.join(j.creds.appId,j.creds.channel,j.creds.token,j.creds.uid);
    const tracks=[]; const mic=await AgoraRTC.createMicrophoneAudioTrack(); tracks.push(mic); w.mic=mic;
    if(w.kind==='video'){ const cam=await openLiveCam(); await liveCamPortrait(cam); hlLiveBeauty(cam); tracks.push(cam); w.cam=cam; }
    if(j.guest&&j.guest.hostMuted) await mic.setEnabled(false);
    await enableLowStream(cl);
    w.gtracks=tracks; w.tracks.push(...tracks); await cl.publish(tracks); Mod.start(w);
    w.micOn=!(j.guest&&j.guest.hostMuted); w.camOn=true; w.pub='on'; toast('You are live on stage');
  }catch(e){
    console.warn(e); if(e&&e.code==='GO_LIVE_RESTRICTED') Mod.openRestrict(); else toast('Could not start your camera or microphone. Allow access and try again.');
    (w.gtracks||[]).forEach(t=>{ try{t.stop();t.close();}catch{} }); w.gtracks=null; w.mic=w.cam=null;
    await api(`/rooms/${w.id}/guest/leave`).catch(()=>{});
    try{ await rejoinAudience(w); }catch{}
  }
  w.busy=false; paintStageCtl(); paintGuests(); syncStage();
}
async function stepDown(w){
  Mod.stop(); w.busy=true;
  try{
    const g=w.gtracks||[]; g.forEach(t=>{ try{t.stop();t.close();}catch{} }); w.tracks=w.tracks.filter(t=>!g.includes(t)); w.gtracks=null; w.mic=w.cam=null;
    w.placed.delete('local'); await rejoinAudience(w);
  }catch(e){ console.warn(e); }
  w.pub=null; w.busy=false; paintStageCtl(); paintGuests(); syncStage();
}
function syncStage(){
  const w=rs; if(!w||w.isHost||w.busy) return;
  const g=w.guests.get(me);
  if(g&&!w.pub) becomeGuest(w);
  else if(!g&&w.pub) stepDown(w);
  else if(g&&w.pub==='on'&&g.hostMuted&&w.micOn&&w.mic){ w.mic.setEnabled(false); w.micOn=false; toast('The host muted your microphone'); paintStageCtl(); }
}

/* ----- pinned product card ----- */
const PP_ORDER=['mine','link','man'];
const ppMark=p=>p.listingId?'<span class="rv-pmk mk" title="Marketplace"><i class="fa-solid fa-store" aria-hidden="true"></i></span>':p.url?'<span class="rv-pmk lk" title="Shop link"><i class="fa-solid fa-link" aria-hidden="true"></i></span>':'<span class="rv-pmk tg" title="Product"><i class="fa-solid fa-tag" aria-hidden="true"></i></span>';      // the small mark on the product photo: store = marketplace listing, link = shop link, tag = added by hand
function ppList(room){      // every pinned product, in the order they were pinned: several My listings, several links, several typed in by hand (older rooms keep their one product per kind)
  const m=(room&&room.products)||{}, out=Object.keys(m).filter(k=>m[k]&&m[k].name).map(k=>({...m[k],slot:k}));
  out.sort((a,b)=>(a.at||0)-(b.at||0)||(a.slot<b.slot?-1:1));
  if(!out.length&&room&&room.product&&room.product.name) out.push({...room.product,slot:''}); return out;
}
function ppListOld(room){      // superseded: one product per kind; every pinned product of the room: My listings, From a link, Add manually (a room pinned before this update has one old-style product)
  const m=(room&&room.products)||{}, out=[]; PP_ORDER.forEach(k=>{ if(m[k]&&m[k].name) out.push({...m[k],slot:k}); });
  if(!out.length&&room&&room.product&&room.product.name) out.push({...room.product,slot:''}); return out;
}
function paintProduct(){
  const w=rs, box=$('productCard'); if(!box) return; const list=ppList(w&&w.room);
  if(!list.length){ box.innerHTML=''; box._k=''; return; }
  const k=JSON.stringify([list,!!w.isHost]); if(box._k===k) return; box._k=k;
  box.innerHTML=`<div class="rv-pstrip">${list.map(p=>{
    const go=!!(p.listingId||p.url), price=p.price==null?'Ask seller':p.price===0?'Free':money(p.price,p.currency);
    return `<div class="rv-prod link" onclick="ppExpand('${p.slot}')" role="button" aria-haspopup="dialog">${ppMark(p)}${productThumb(p.image,'',p.video)}<div class="rv-pt"><small>PINNED · ${esc(p.host||'')}</small><b>${esc(p.name)}</b><span>${esc(price)}</span></div>${w.isHost?`<button type="button" class="rv-unpin" onclick="event.stopPropagation();unpinProduct('${p.slot}')">Unpin</button>`:go?`<button type="button" class="rv-buy" onclick="event.stopPropagation();openProductLink('${p.slot}')"><i class="fa-solid fa-bag-shopping"></i> ${p.listingId?'View':'Buy'}</button>`:''}</div>`; }).join('')}</div>`;
}
function paintProductOld(){
  const w=rs, box=$('productCard'); if(!box) return; const p=w&&w.room&&w.room.product;
  if(!p){ box.innerHTML=''; box._k=''; return; }
  const k=JSON.stringify([p.url,p.name,p.price,p.image,p.currency,p.listingId,p.src,w.isHost]); if(box._k===k) return; box._k=k;
  const go=!!(p.listingId||p.url), price=p.price==null?'Ask seller':p.price===0?'Free':money(p.price,p.currency);
  box.innerHTML=`<div class="rv-pstrip"><div class=\"rv-prod ${w.isHost||!go?'':'link'}\" ${w.isHost||!go?'':'onclick=\"openProductLink()\" role=\"link\"'}>${productThumb(p.image)}<div class=\"rv-pt\"><small>PINNED · ${esc(p.host||'')}</small><b>${esc(p.name)}</b><span>${esc(price)}</span></div>${w.isHost?`<button type=\"button\" class=\"rv-unpin\" onclick=\"unpinProduct()\">Unpin</button>`:go?`<button type=\"button\" class=\"rv-buy\" onclick=\"event.stopPropagation();openProductLink()\"><i class=\"fa-solid fa-bag-shopping\"></i> ${p.listingId?'View':'Buy'}</button>`:''}</div></div>`;
}

/* ----- pinned product: tap a card to expand its details; the link banner inside is what opens the listing ----- */
function ppsClose(){ const o=document.getElementById('ppSheet'); if(o) o.remove(); document.removeEventListener('keydown',ppsKey); }
function ppsKey(e){ if(e.key==='Escape') ppsClose(); }
function ppExpand(slot){
  const rm=rs&&rs.room; if(!rm) return; const list=ppList(rm), p=list.find(x=>x.slot===slot)||(!slot&&list[0]); if(!p) return;
  ppsClose();
  const go=!!(p.listingId||p.url), price=p.price==null?'Ask seller':p.price===0?'Free':money(p.price,p.currency);
  const kind=p.listingId?(p.src==='empyrean'?'Empyrean Marketplace listing':'Heart Link Marketplace listing'):p.url?'Shop link':'Added by the host';
  const external=!p.listingId&&!!p.url;
  const bannerTxt=!go?'':p.listingId?(p.src==='empyrean'?'View this listing on Empyrean Marketplace':'View this listing in Marketplace'):`Open on ${p.host||'the shop site'}`;
  const media=p.image?`<img src="${esc(p.image)}" alt="" referrerpolicy="no-referrer" onerror="this.style.display='none'">`:p.video?`<video src="${esc(p.video)}#t=0.1" muted playsinline controls preload="metadata" referrerpolicy="no-referrer" onerror="this.style.display='none'"></video>`:'';
  const o=document.createElement('div'); o.id='ppSheet'; o.className='pp-ov'; o.setAttribute('role','dialog'); o.setAttribute('aria-label','Product details');
  o.innerHTML=`<div class="pp-card"><button type="button" class="pp-x" aria-label="Close" onclick="ppsClose()"><i class="fa-solid fa-xmark"></i></button>
    <div class="pp-media"><span class="pp-ph">Product<br>photo</span>${media}</div>
    <div class="pp-body"><small>${esc(kind)}${p.host?' · '+esc(p.host):''}</small><h3>${esc(p.name)}</h3><div class="pp-price">${esc(price)}</div>
    ${go?`<button type="button" class="pp-link" onclick="ppGo('${esc(p.slot||'')}')"><span><i class="fa-solid ${external?'fa-arrow-up-right-from-square':'fa-bag-shopping'}"></i> ${esc(bannerTxt)}</span><i class="fa-solid fa-chevron-right"></i></button>`:''}</div></div>`;
  o.addEventListener('click',e=>{ if(e.target===o) ppsClose(); });
  document.body.appendChild(o); document.addEventListener('keydown',ppsKey);
}
function ppGo(slot){ ppsClose(); openProductLink(slot); }      // same open rules as before (in-app listing, Empyrean tab, or external site with its confirm)
expose({ ppExpand, ppsClose, ppGo });

/* ----- host rail: one slim column on the right edge that scrolls vertically when it is too tall ----- */
function placeRail(){ const r=$('hostRail'), m=$('msgs'); if(!r||!m||r.classList.contains('hidden')) return; r.style.top=(m.offsetTop+6)+'px'; r.style.maxHeight=Math.max(120,m.offsetHeight-12)+'px'; }
function paintHostRail(){
  const w=rs, box=$('hostRail'), cv=$('convView'); if(!box||!cv) return;
  if(!w||!w.isHost){ box.innerHTML=''; box.classList.add('hidden'); cv.classList.remove('rail'); const s0=$('hostSheet'); if(s0){ s0.innerHTML=''; s0._k=''; } hostSheetClose(); const c0=$('rvCol'); if(c0){ c0.dataset.n='0'; c0.setAttribute('aria-label','Back to card view'); } return; }
  const open=w.railOpen!==false, n=w.reqs.length, priv=!!(w.room&&w.room.private);
  const b=(cls,ic,fn,label,extra,bc)=>`<button type="button" class="hr-b ${bc||''}" onclick="${fn}" aria-label="${label}"><span class="rv-ib ${cls}"><i class="fa-solid ${ic}"></i>${extra||''}</span><span>${label}</span></button>`;
  const html=open
    ? `<button type="button" class="hr-tg" onclick="toggleCtl()" aria-label="Hide host controls"><i class="fa-solid fa-chevron-up"></i></button><div class="hr-sc">${b(w.micOn?'':'off',w.micOn?'fa-microphone':'fa-microphone-slash','toggleMic()','Mic')}${w.kind==='audio'?'':b(w.camOn?'':'off',w.camOn?'fa-video':'fa-video-slash','toggleCam()','Camera')}${b('','fa-user-plus','openRequests()','Requests',n?`<em>${n}</em>`:'')}${b('','fa-link','openPinSheet()','Pin link')}${b('','fa-bullhorn','openAnnounce()','Message')}${b(priv?'on':'',priv?'fa-lock':'fa-lock-open','togglePrivate()',priv?'Go public':'Private')}${b('','fa-sliders','openHostTools()','More')}${b('end','fa-power-off','endMyRoom()','End live','','endl')}</div>`
    : `<button type="button" class="hr-tg" onclick="toggleCtl()" aria-label="Show host controls"><i class="fa-solid fa-sliders"></i></button>`;
  if(box._k!==html){ const st=box.querySelector('.hr-sc'), top=st?st.scrollTop:0; box.innerHTML=html; box._k=html; const s2=box.querySelector('.hr-sc'); if(s2) s2.scrollTop=top; }
  { const sh=$('hostSheet'), k2=[w.micOn,w.camOn,n,priv,w.kind,cv.classList.contains('rv-full')].join('|');
    if(sh&&sh._k!==k2){ sh._k=k2;
      sh.innerHTML=b(w.micOn?'':'off',w.micOn?'fa-microphone':'fa-microphone-slash','toggleMic()','Mic')+(w.kind==='audio'?'':b(w.camOn?'':'off',w.camOn?'fa-video':'fa-video-slash','toggleCam()','Camera'))+b('','fa-user-plus','openRequests()','Requests',n?`<em>${n}</em>`:'')+b('','fa-link','openPinSheet()','Pin link')+b(priv?'on':'',priv?'fa-lock':'fa-lock-open','togglePrivate()',priv?'Go public':'Private')+b('','fa-sliders','openHostTools()','More')+b('','fa-shield-halved','openAdmin()','Admin')+b('','fa-award','showGifters()','Gifters')+b('','fa-share-nodes','rvShare()','Share')+b('','fa-bullhorn','openAnnounce()','Message')+b('end','fa-power-off','endMyRoom()','End live','','endl'); }
    const cc=$('rvCol'); if(cc){ cc.dataset.n=String(n||0); cc.setAttribute('aria-label','Host controls'); } }
  box.classList.toggle('shut',!open); box.classList.remove('hidden'); cv.classList.add('rail'); cv.classList.toggle('rail-shut',!open);
  placeRail();
  if(!window._hrRO&&window.ResizeObserver&&$('msgs')){ window._hrRO=new ResizeObserver(placeRail); window._hrRO.observe($('msgs')); window.addEventListener('resize',placeRail); }
}
function paintAdmin(){
  const w=rs, box=$('adminBody'); if(!w||!box||!w.isHost) return;
  const vid=w.kind!=='audio', cur=Math.min(BIG_MAX+1,Math.floor(Number(w.room&&w.room.gridN))||BIG_MAX+1), seats=!!(w.room&&w.room.seatsLocked);
  const gs=[...w.guests.entries()];
  const rows=gs.length?gs.map(([id,g])=>`<div class="ad-row"><div class="ad-av">${esc(initials(g.name))}</div><div class="ad-nm">${esc(g.name||'Guest')}<small>${g.cohost?'Co-host':'On stage'}</small></div>${vid?`<button type="button" class="ad-mini ${g.cohost?'on':''}" onclick="adminGuest('${g.cohost?'uncohost':'cohost'}','${esc(id)}')">${g.cohost?'Remove co-host':'Make co-host'}</button>`:''}</div>`).join(''):'<p class="ad-empty">No one is on stage yet. Bring someone up from the requests list.</p>';
  const grids=[[1,'fa-square','Solo'],[2,'fa-table-columns','Split'],[3,'fa-table-cells-large','Trio'],[4,'fa-table-cells','Grid']];
  box.innerHTML=`${vid?`<div class="ad-h">Co-hosts</div>${rows}<button type="button" class="ad-add" onclick="closeModal('adminModal');openRequests()"><i class="fa-solid fa-user-plus"></i> Add co-host</button><div class="ad-h">Stage grid</div><div class="ad-grid">${grids.map(g=>`<button type="button" class="ad-g ${g[0]===cur?'on':''}" onclick="setGrid(${g[0]})"><i class="fa-solid ${g[1]}"></i>${g[2]}</button>`).join('')}</div>`:`<div class="ad-h">On stage</div>${rows}`}<div class="ad-h">Room</div><button type="button" class="ad-act" onclick="muteAllGuests()"><i class="fa-solid fa-microphone-slash"></i><span>Mute all guests</span></button><button type="button" class="ad-act" onclick="toggleSeats()"><i class="fa-solid fa-lock"></i><span>Lock stage seats</span><em>${seats?'ON':'OFF'}</em></button>`;
}
/* ----- host controls (collapsible) / guest controls / request button ----- */
function paintStageCtl(){
  const w=rs, box=$('stageCtl'); if(!w||!box) return;
  $('convView').classList.remove('ctl-open'); paintHostRail(); if(document.getElementById('adminModal')&&!$('adminModal').classList.contains('hidden')) paintAdmin();
  const ib=(cls,ic,fn,label,extra,lab2)=>`<button type="button" class="rv-row" onclick="${fn}" aria-label="${label}"><span class="rv-ib ${cls}"><i class="fa-solid ${ic}"></i>${extra||''}</span><span ${lab2||''}>${label}</span></button>`;
  const micB=ib(w.micOn?'':'off',w.micOn?'fa-microphone':'fa-microphone-slash','toggleMic()','Mic'), camB=w.kind==='audio'?'':ib(w.camOn?'':'off',w.camOn?'fa-video':'fa-video-slash','toggleCam()','Camera');
  if(w.isHost){
    const n=w.reqs.length;
    box.innerHTML='';
  } else if(w.pub==='on'){
    box.innerHTML=`<div class="rv-ctl"><div class="rv-ch"><b>You are on stage</b><i class="fa-solid fa-tower-broadcast"></i></div><div class="rv-ci">${micB}${camB}${ib('end','fa-arrow-right-from-bracket','leaveStage()','Leave stage','','class="endl"')}</div></div>`;
  } else if(w.guests.has(me)||w.busy){
    box.innerHTML=`<button type="button" class="rv-req dis" disabled>Joining the stage…</button>`;
  } else if(w.invited&&!(pvOf(meData).invite&&!w.following)){
    box.innerHTML=`<div class="rv-inv"><i class="fa-solid fa-microphone"></i> The host invited you on stage.<div><button type="button" class="rv-mini good" onclick="acceptInvite()">Join stage</button><button type="button" class="rv-mini bad" onclick="declineInvite()">Not now</button></div></div>`;
  } else if(w.requested){
    box.innerHTML=`<button type="button" class="rv-req soft" onclick="cancelRequest()"><i class="fa-solid fa-hourglass-half"></i> Request sent · tap to cancel</button>`;
  } else if(w.guests.size>=MAX_GUESTS){
    box.innerHTML=`<button type="button" class="rv-req dis" disabled>The stage is full</button>`;
  } else {
    box.innerHTML=`<button type="button" class="rv-req" onclick="requestGuest()"><i class="fa-solid fa-user-plus"></i> Request to join as guest</button>`;
  }
}

/* ----- the stage lifecycle ----- */
const SILHOUETTE='<svg viewBox="0 0 100 100" style="width:44%;max-height:92%;opacity:.95"><circle cx="50" cy="36" r="17" fill="#475569"/><path d="M14 100c0-22 15-36 36-36s36 14 36 36z" fill="#475569"/></svg>';
const stageHolder = (r,host) => r.kind==='audio'
  ? `<div class="rm-audio"><img src="${esc(r.hostPhoto||fbPhoto(r.hostName))}" alt=""><p>${host?'You are live (audio only)':'Listening to '+esc(r.hostName)}</p></div>`
  : SILHOUETTE;
function paintRoomChrome(d){
  const w=rs, prevP=!!(w&&w.room&&w.room.private); if(w) w.room=d;
  Secure.set('room',!!d.private); { const pb=$('rvPriv'); if(pb) pb.classList.toggle('hidden',!d.private); }
  if(w&&prevP!==!!d.private){ setTimeout(()=>{ if(rs===w){ paintStageCtl(); } },0);
    if(d.private&&!w.isHost){ setTimeout(()=>{ if(rs===w&&w.room&&w.room.private) api(`/rooms/${w.id}/ping`).then(p=>{ if(p&&p.needConsent) Mod.askConsent(w); }).catch(()=>{}); },3300); toast('The host made this room private. Total Lock is on.'); setTimeout(()=>{ if(rs===w&&w.room&&w.room.private&&!w.guests.has(me)&&!w.invited){ toast('This room is now private. Only guests on stage can stay.'); leaveRoom(true); window.closeConv(true); } },3000); } }
  $('viewerCt').textContent=d.viewers||0;
  if(w&&typeof d.likes==='number'){ const prev=w.likes; w.likes=d.likes; const pool=rvRxPool(d.reacts,w);
    if(typeof prev==='number'&&d.likes>prev){ let k=d.likes-prev; const mine=Math.min(k,w.selfLikes||0); w.selfLikes=(w.selfLikes||0)-mine; k-=mine; if(k>0) rvBurst(Math.min(k,10),pool); } }      // my own taps already floated up when I tapped
  if(w&&typeof d.hostHearts==='number'){ const hp=w.hostHearts; w.hostHearts=d.hostHearts; if(!w.isHost&&typeof hp==='number'&&d.hostHearts>hp) rvBurst(Math.min(d.hostHearts-hp,10),[RX.some(o=>o.k===d.hostSym)?d.hostSym:'heart']); }      // the host's own hearts
  rvLikeCount();
  const gb=$('goalBar');
  if(d.goal){ const gDone=(d.goal.progress||0)>=d.goal.target; if(w){ if(w.goalDone===false&&gDone) giftAnim('🎉',{name:'Goal',cost:100}); w.goalDone=gDone; } gb.classList.remove('hidden'); gb.title=d.goal.label||''; gb.innerHTML=`<b>${gDone?'Goal completed!':'Goal: '+esc(d.goal.target)+' tokens'}</b><div class="rv-gtrack"><i style="width:${goalPct(d.goal)}%"></i></div><em>${esc(d.goal.progress||0)}</em>`; } else gb.classList.add('hidden');
  const pb=$('pinBar');
  if(d.pinned&&d.pinned.text){ pb.classList.remove('hidden'); pb.innerHTML=`<i class="fa-solid fa-thumbtack"></i> ${esc(d.pinned.text)}`; } else pb.classList.add('hidden');
  paintAnnounce(d.announce);
  if(w){ w.round=d.roundActive&&d.round?d.round:null; }
  paintRound(); paintPoll(d.poll); paintProduct(); paintRvHead(); paintClock(); paintBig();
}
let clockSkew=0;      // server time minus this phone's time, so round countdowns match for everyone
function paintRound(){
  const b=$('roundBar'), r=rs&&rs.round; if(!r){ b.classList.add('hidden'); return; }
  const left=Math.max(0,Math.ceil((r.endsAt-(Date.now()+clockSkew))/1000));
  b.classList.remove('hidden'); b.innerHTML=`<b>Round ${esc(r.n)} of ${esc(r.total)} · ${mmss(left)}</b><br>${esc(r.q)}`;
}
function paintPoll(p){
  const b=$('pollBar'); if(!p){ b.classList.add('hidden'); return; }
  const tot=(p.ca||0)+(p.cb||0), pc=n=>tot?Math.round(n/tot*100):0, can=p.open&&!(rs&&rs.isHost);
  b.classList.remove('hidden');
  b.innerHTML=`<div class="pq"><i class="fa-solid fa-chart-simple"></i> ${esc(p.text)}${p.open?'':' · closed'}</div><div class="pr">${['a','b'].map(k=>`<button ${can?`onclick="votePoll('${k}')"`:'disabled'}><i style="width:${pc(p['c'+k]||0)}%"></i><span>${esc(p[k])} · ${pc(p['c'+k]||0)}%</span></button>`).join('')}</div><small>${tot} vote${tot===1?'':'s'}${can?' · tap to vote':''}</small>`;
}
async function startStage(id,creds,r,isHost){
  await leaveRoom(true);
  rs={id,isHost,kind:r.kind||'video',tracks:[],unsubs:[],timer:null,room:r,hostUser:null,guests:new Map(),tiles:new Map(),remote:new Map(),placed:new Map(),reqs:[],requested:false,invited:false,following:false,pub:null,busy:false,micOn:true,camOn:true,ctlOpen:false,mic:null,cam:null,gtracks:null};
  const mine=rs;
  try{ rvExpand(); }catch(e){}
  $('stageVid').innerHTML=''; paintRoomChrome(r); paintGuests(); paintStageCtl();
  $('rvAv').onclick=$('rvWho').onclick=()=>{ if(mine.room&&mine.room.hostId) openPeek(mine.room.hostId,isHost); };
  const guard=fn=>s=>{ if(rs===mine) fn(s); };
  mine.unsubs.push(onSnapshot(doc(db,'rooms',id), s=>{
    if(rs!==mine) return;
    const d=s.data();
    if(d&&d.status==='ended'&&mine.isHost&&(d.endReason==='moderation'||d.endReason==='reports')) setTimeout(()=>Mod.openRestrict({kind:d.endReason==='reports'?'reports':undefined}),500);
    if(!s.exists()||d.status==='ended'){ toast('This room has ended'); leaveRoom(true); window.closeConv(true); return; }
    paintRoomChrome(d);
  }));
  mine.unsubs.push(onSnapshot(query(collection(db,'rooms',id,'gifters'),orderBy('total','desc'),limit(3)), s=>{ mine.top=s.docs.map(x=>({...x.data(),id:x.id})); try{ paintTopG(); }catch(e){} }, ()=>{}));
  mine.unsubs.push(onSnapshot(doc(db,'users',r.hostId), guard(s=>{ mine.hostUser=s.data()||{}; paintRvHead(); }), ()=>{}));
  mine.unsubs.push(onSnapshot(collection(db,'rooms',id,'guests'), guard(s=>{
    mine.guests=new Map(s.docs.map(x=>[x.id,{id:x.id,...x.data(),at:tsMs(x.data().at)||1e15}]));
    paintGuests(); paintStageCtl(); syncStage();
  }), e=>console.warn('guests',e)));
  if(isHost){
    mine.unsubs.push(onSnapshot(collection(db,'rooms',id,'requests'), guard(s=>{
      mine.reqs=s.docs.map(x=>({id:x.id,...x.data()})).sort((a,b)=>tsMs(a.at)-tsMs(b.at));
      paintStageCtl(); if(!$('reqModal').classList.contains('hidden')) paintRequests();
    }), e=>console.warn('requests',e)));
  } else {
    mine.unsubs.push(onSnapshot(doc(db,'rooms',id,'requests',me), guard(s=>{ mine.requested=s.exists(); paintStageCtl(); }), ()=>{}));
    mine.unsubs.push(onSnapshot(doc(db,'rooms',id,'invites',me), guard(s=>{ mine.invited=s.exists(); paintStageCtl(); }), ()=>{}));
    mine.unsubs.push(onSnapshot(doc(db,'follows',`${me}_${r.hostId}`), guard(s=>{ mine.following=s.exists(); paintRvHead(); }), ()=>{}));
  }
  mine.tick=setInterval(()=>{ paintRound(); paintClock(); },1000);
  mine.timer=setInterval(async()=>{
    try{ const p=await api(`/rooms/${id}/ping`);
      if(rs===mine && p.needConsent && !mine.isHost) Mod.askConsent(mine);
      if(rs===mine && (p.ended||p.removed)){ toast(p.removed?'You were removed from this room':'This room has ended'); leaveRoom(true); window.closeConv(true); }
    }catch{}
  },30000);
  if(!window.AgoraRTC){ toast('Live video did not load. Check your connection and refresh.'); return; }
  try{
    const cl=AgoraRTC.createClient({mode:'live',codec:'vp8'}); mine.client=cl;
    await cl.setClientRole(isHost?'host':'audience');
    cl.on('user-published',async(u,type)=>{ try{
      await cl.subscribe(u,type); if(rs!==mine) return; mine.remote.set(u.uid,u);
      if(type==='video') placeRemote(u); else if(u.audioTrack) u.audioTrack.play();
    }catch(e){ console.warn(e); } });
    cl.on('user-unpublished',(u,type)=>{ if(rs===mine&&type==='video') unplace(u); });
    cl.on('user-left',u=>{ if(rs!==mine) return; unplace(u); mine.remote.delete(u.uid); });
    cl.on('token-privilege-will-expire',async()=>{ try{
      const t=mine.pub==='on'?(await api(`/rooms/${id}/guest/token`)).creds.token:(await api(`/rooms/${id}/join`)).creds.token; await cl.renewToken(t);
    }catch{} });
    await cl.join(creds.appId,creds.channel,creds.token,null);
    if(isHost){
      const mic=await AgoraRTC.createMicrophoneAudioTrack(); mine.tracks.push(mic); mine.mic=mic;
      if(mine.kind==='video'){
        try{ const cam=await openLiveCam(); await liveCamPortrait(cam); hlLiveBeauty(cam); mine.tracks.push(cam); mine.cam=cam; if(rs===mine) placeHostCam(); }
        catch(ce){      // camera would not open: stay live with sound instead of leaving a dead room, and say why
          console.warn('[live-cam] giving up',ce);
          toast(ce&&ce.code==='PERMISSION_DENIED'?'Camera is blocked. Allow camera access for this site in your browser settings, then go live again.':'Your camera is busy. Close other apps or tabs using the camera, then end this live and start again.');
        }
      }
      await enableLowStream(cl);
      await cl.publish(mine.tracks);
      Mod.start(mine);
    }
  }catch(e){ console.warn(e); toast(isHost?'Could not start your camera or microphone. Allow access and try again.':'Could not connect to the stream.'); }
}
async function joinRoom(id){
  if(call){ toast('End your call before joining a live.'); return; }
  try{ window.hlSpin&&window.hlSpin(true); }catch{}
  try{
    try{ const rd=(await getDoc(doc(db,'rooms',id))).data();
      if(rd&&rd.private&&rd.hostId!==me){ const [g,iv]=await Promise.all([getDoc(doc(db,'rooms',id,'guests',me)),getDoc(doc(db,'rooms',id,'invites',me))]);
        if(!g.exists()&&!iv.exists()) return toast('This room is private. Only guests the host invited can join.'); } }catch{}
    const j=await api(`/rooms/${id}/join`); clockSkew=(j.now||Date.now())-Date.now();
    const r=(await getDoc(doc(db,'rooms',id))).data(); if(!r) return toast('This room is no longer available.');
    if(j.paid) toast(`Ticket bought for ${j.paid} tokens`);
    openConv({type:'room',roomId:id,path:`rooms/${id}/messages`,hostId:r.hostId,title:r.title,sub:`Hosted by ${r.hostName}`});
    try{ $('convView').classList.add('rv-full'); }catch(e){}      // every live opens in full screen straight away
    { const rb=$('rvRep'); if(rb) rb.classList.toggle('hidden',!!j.host); }
    $('convActions').innerHTML='';
    await startStage(id,j.creds,r,!!j.host);
    if(!j.host) festiveShow('live',id);
    if(!j.host&&rvCanSwipe()&&!rvHinted){ rvHinted=true; toast('Swipe up or down on the video to watch another live'); }
  }catch(e){
    if(e.message==='INSUFFICIENT_TOKENS'){ toast('You need more tokens for this room.'); switchTab('wallet'); }
    else if(e.code==='PRIVATE_CONSENT_REQUIRED') Mod.askConsent(null,id,e.data&&e.data.hostName);
    else if(e.code==='AGE_VERIFICATION_REQUIRED') Mod.ageNeeded();
    else if(e.code==='GO_LIVE_RESTRICTED') Mod.openRestrict();
    else toast(e.message||'Could not join');
  }finally{ try{ window.hlSpin&&window.hlSpin(false); }catch{} }
}
/* ---------- Festive greeting card (Christmas / New Year) ----------
   Switched on, edited and switched off in the admin control panel (Festive tab), which also uploads a video / picture, a custom card and a logo for each of the three cards.
   GET /festive/current is public, so it also reaches people who have not signed in.
   Shown once a day when the site opens, and when someone joins a live (once per live per visit, and not right after another greeting). */
let festCfg=null, festAt=0, festShownAt=0;
async function festGet(){
  if(festCfg&&Date.now()-festAt<300000) return festCfg;
  try{ const r=await fetch(API_BASE+'/festive/current',{cache:'no-store'}); festCfg=r.ok?await r.json():{active:false}; }catch{ festCfg={active:false}; }
  festAt=Date.now(); return festCfg;
}
const festYear=()=>{ const d=new Date(); return d.getMonth()>=6?d.getFullYear()+1:d.getFullYear(); };
const festBurst=(x,y,r,c)=>{ let t=''; for(let i=0;i<12;i++){ const a=i*Math.PI/6, co=Math.cos(a), si=Math.sin(a); t+=`<line x1="${(x+co*r*.35).toFixed(1)}" y1="${(y+si*r*.35).toFixed(1)}" x2="${(x+co*r).toFixed(1)}" y2="${(y+si*r).toFixed(1)}"/><circle cx="${(x+co*r*1.14).toFixed(1)}" cy="${(y+si*r*1.14).toFixed(1)}" r="1.8" stroke="none" fill="${c}"/>`; } return `<g stroke="${c}" stroke-width="1.6" stroke-linecap="round" fill="none">${t}</g>`; };
const FEST_STARS='<g fill="#fff7ea" opacity=".9"><circle cx="30" cy="20" r="2"/><circle cx="76" cy="52" r="1.6"/><circle cx="116" cy="14" r="2"/><circle cx="206" cy="30" r="2"/><circle cx="252" cy="14" r="1.6"/><circle cx="244" cy="62" r="2"/><circle cx="166" cy="44" r="1.4"/><circle cx="12" cy="72" r="1.6"/></g>';
const FEST_TREE='<g id="festTr"><rect x="-4" y="46" width="8" height="12" fill="#6b3a1e"/><polygon points="0,-8 26,22 -26,22" fill="#1f7a3d"/><polygon points="0,6 32,40 -32,40" fill="#2b9a4f"/><polygon points="0,20 38,56 -38,56" fill="#1f7a3d"/><polygon points="0,-24 4,-14 15,-14 6,-8 9,3 0,-3 -9,3 -6,-8 -15,-14 -4,-14" fill="#f3c94a"/><circle cx="-10" cy="22" r="3.5" fill="#d92d3a"/><circle cx="9" cy="14" r="3.5" fill="#f3c94a"/><circle cx="-18" cy="42" r="3.5" fill="#fff7ea"/><circle cx="16" cy="40" r="3.5" fill="#d92d3a"/><circle cx="0" cy="34" r="3.5" fill="#f3c94a"/><circle cx="-6" cy="50" r="3" fill="#d92d3a"/><circle cx="22" cy="52" r="3" fill="#fff7ea"/></g>';
const FEST_SANTA='<rect x="106" y="120" width="68" height="60" rx="26" fill="#d92d3a"/><rect x="132" y="122" width="16" height="40" fill="#fff7ea"/><circle cx="140" cy="104" r="17" fill="#f6c9a4"/><path d="M123 106Q124 132 140 134Q156 132 157 106Q148 117 140 116Q132 117 123 106Z" fill="#fff"/><ellipse cx="133" cy="110" rx="7" ry="4" fill="#fff"/><ellipse cx="147" cy="110" rx="7" ry="4" fill="#fff"/><circle cx="140" cy="105" r="3.2" fill="#e8977d"/><circle cx="133" cy="100" r="1.8" fill="#222"/><circle cx="147" cy="100" r="1.8" fill="#222"/><circle cx="127" cy="106" r="3" fill="#f3a0a0" opacity=".7"/><circle cx="153" cy="106" r="3" fill="#f3a0a0" opacity=".7"/><path d="M122 90Q122 62 148 60Q168 62 162 90Z" fill="#d92d3a"/><rect x="119" y="84" width="42" height="11" rx="5.5" fill="#fff7ea"/><circle cx="162" cy="62" r="6.5" fill="#fff7ea"/>';
const festGift=(x,y,c)=>`<g><rect x="${x}" y="${y+4}" width="22" height="18" fill="${c}"/><rect x="${x+9}" y="${y+4}" width="4" height="18" fill="#f3c94a"/><rect x="${x-2}" y="${y}" width="26" height="6" fill="${c}"/><rect x="${x+9}" y="${y}" width="4" height="6" fill="#f3c94a"/></g>`;
function festHeroSvg(th){
  const head='<svg viewBox="0 0 280 165" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Festive scene">';
  if(th==='newyear'){
    return head+`<rect width="280" height="165" fill="#0b1230"/>${FEST_STARS}${festBurst(54,52,30,'#f4e4b4')}${festBurst(234,46,27,'#e3b94a')}${festBurst(146,30,20,'#fff7ea')}<text x="140" y="104" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="44" fill="#f4e4b4">${festYear()}</text><rect y="138" width="280" height="30" fill="#060a1c"/><g fill="#0b1230"><rect x="8" y="124" width="16" height="16"/><rect x="30" y="116" width="14" height="24"/><rect x="236" y="120" width="18" height="20"/><rect x="258" y="128" width="14" height="12"/></g><g fill="#f4e4b4"><path d="M112 112L130 112Q129 130 121 132Q113 130 112 112Z"/><rect x="120" y="132" width="2" height="11"/><rect x="114" y="142" width="14" height="2.5" rx="1"/><path d="M150 112L168 112Q167 130 159 132Q151 130 150 112Z" transform="rotate(8 159 130)"/><rect x="158" y="132" width="2" height="11" transform="rotate(8 159 130)"/><rect x="152" y="142" width="14" height="2.5" rx="1" transform="rotate(8 159 130)"/></g></svg>`;
  }
  if(th==='easter'){
    const egg=(x,y,c,d)=>`<g transform="translate(${x} ${y})"><ellipse rx="17" ry="22" fill="${c}"/><path d="M-16 -2Q-8 6 0 -2T16 -2" stroke="${d}" stroke-width="3" fill="none"/><path d="M-14 9Q-7 16 0 9T14 9" stroke="${d}" stroke-width="3" fill="none"/></g>`;
    return head+`<rect width="280" height="165" fill="#cfe9ff"/><ellipse cx="140" cy="190" rx="220" ry="62" fill="#7cc576"/><ellipse cx="60" cy="176" rx="120" ry="40" fill="#5fb15f"/>${egg(80,126,'#ffd86b','#e0679a')}${egg(140,112,'#f6a5c0','#fff7ea')}${egg(200,126,'#9ad0f5','#ffd86b')}<g fill="#fff7ea" opacity=".9"><circle cx="40" cy="30" r="9"/><circle cx="52" cy="28" r="12"/><circle cx="66" cy="32" r="8"/><circle cx="220" cy="42" r="9"/><circle cx="233" cy="38" r="12"/><circle cx="247" cy="43" r="8"/></g></svg>`;
  }
  if(th==='eid'){
    return head+`<rect width="280" height="165" fill="#06382c"/>${FEST_STARS}<circle cx="140" cy="76" r="42" fill="#e8c968"/><circle cx="154" cy="70" r="38" fill="#06382c"/><polygon points="176,50 179,59 188,59 181,65 184,74 176,69 168,74 171,65 164,59 173,59" fill="#e8c968"/><path d="M0 165V132Q20 112 40 132V116Q46 96 52 116V132Q70 112 90 132V165Z" fill="#042a21"/><path d="M190 165V134Q210 112 230 134V112Q236 90 242 112V134Q262 116 280 134V165Z" fill="#042a21"/><g fill="#e8c968"><circle cx="70" cy="40" r="2"/><circle cx="214" cy="30" r="2"/></g></svg>`;
  }
  const both=th==='both', bg=both?'#141a3a':'#12332a';
  return head+`<defs>${FEST_TREE}</defs><rect width="280" height="165" fill="${bg}"/>${FEST_STARS}${both?festBurst(50,40,24,'#f4e4b4')+festBurst(236,38,22,'#e3b94a'):''}<ellipse cx="140" cy="176" rx="200" ry="34" fill="#fff7ea"/><use href="#festTr" transform="translate(46 100) scale(.62)"/><use href="#festTr" transform="translate(236 104) scale(.56)"/>${festGift(66,136,'#2b9a4f')}${festGift(192,138,'#d92d3a')}${FEST_SANTA}</svg>`;
}
const FS={
  bell:'<path d="M0 -9Q9 -9 9 0L9 4L-9 4L-9 0Q-9 -9 0 -9Z" fill="#f3c94a"/><circle cx="0" cy="7" r="2.5" fill="#f3c94a"/>',
  cane:'<g fill="none" stroke-linecap="round"><path d="M-6 9L-6 -4Q-6 -10 0 -10Q6 -10 6 -4" stroke="#fff7ea" stroke-width="4"/><path d="M-6 6L-6 3M-6 -1L-6 -3M-3 -9L-1 -10M4 -8L5 -6" stroke="#7f0f1e" stroke-width="4"/></g>',
  star:'<polygon points="0,-10 3,-3 10,-3 4.5,2 6.5,9 0,5 -6.5,9 -4.5,2 -10,-3 -3,-3" fill="#f3c94a"/>',
  gift:'<rect x="-9" y="-3" width="18" height="12" rx="1" fill="#fff7ea"/><rect x="-2" y="-3" width="4" height="12" fill="#d92d3a"/><rect x="-10" y="-7" width="20" height="5" rx="1" fill="#fff7ea"/><rect x="-2" y="-7" width="4" height="5" fill="#d92d3a"/>',
  holly:'<ellipse cx="-4" cy="2" rx="6" ry="3" fill="#2e9b52" transform="rotate(-25 -4 2)"/><ellipse cx="4" cy="2" rx="6" ry="3" fill="#2e9b52" transform="rotate(25 4 2)"/><circle cx="-1" cy="0" r="2.6" fill="#f3c94a"/><circle cx="2" cy="1" r="2.6" fill="#d92d3a"/>',
  spark:'<path d="M0 -10Q1.5 -1.5 10 0Q1.5 1.5 0 10Q-1.5 1.5 -10 0Q-1.5 -1.5 0 -10Z" fill="#f4e4b4"/>',
  glass:'<path d="M-6 -9L6 -9Q5 3 0 4Q-5 3 -6 -9Z" fill="#f4e4b4"/><rect x="-1" y="4" width="2" height="6" fill="#f4e4b4"/><rect x="-5" y="9" width="10" height="2" rx="1" fill="#f4e4b4"/>'
};
function festSym(th){
  const set=th==='newyear'?['star','spark','glass','spark','star']:(th==='easter'||th==='eid')?['star','spark','star','spark','star']:th==='both'?['bell','cane','star','spark','gift','holly']:['bell','cane','star','gift','holly'], n=set.length, w=210;
  return `<svg class="fest-sym" viewBox="0 0 ${w} 28" width="${w*.9}" height="25" aria-hidden="true">${set.map((k,i)=>`<g transform="translate(${((i+.5)*w/n).toFixed(1)} 14)">${FS[k]}</g>`).join('')}</svg>`;
}
function festLights(th){
  const gold=th==='newyear'||th==='eid'||th==='easter', cols=gold?['#f4e4b4','#fff7ea','#e3b94a','#fff7ea']:['#f3c94a','#fff7ea','#2e9b52','#f3c94a','#fff7ea','#2e9b52'], wire=gold?'#f4e4b4':'#14532d';
  return `<svg class="fest-lights" viewBox="0 0 330 26" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6Q41 26 82 8T165 8T248 8T330 6" fill="none" stroke="${wire}" stroke-width="2"/>${[20,62,104,146,188,230,272,312].map((x,i)=>`<circle cx="${x}" cy="${i%2?17:13}" r="5" fill="${cols[i%cols.length]}"/>`).join('')}</svg>`;
}
const FEST_WIDE={
  christmas:{sym:['🎄','🎁','❄️','✨','🌟','🔔','❤️'],top:'🎄 ✨ 🌟 ✨ 🎄',bot:'🎁 🎄 ❄️ 🎁',kick:'Season’s Greetings',head:'Merry Christmas',sub:'& A Blessed New Year',tick:['🎄 Merry Christmas & Happy New Year','🎁 Warm Connections & Festive Joy','❤️ Heart Link — Meet. Match. Go live.','✨ Peace, Love & Blessings']},
  newyear:{sym:['🎆','🥂','✨','🎉','🌟','🎇'],top:'🎆 ✨ 🥂 ✨ 🎆',bot:'🎉 🥂 🎇 🎉',kick:'Cheers to',head:'Happy New Year',sub:'',tick:['🎆 Happy New Year','🥂 New Beginnings & Big Dreams','❤️ Heart Link — Meet. Match. Go live.','✨ Peace, Love & Blessings']},
  easter:{sym:['🐣','🌷','🥚','✨','🐰','🌼'],top:'🌷 ✨ 🐣 ✨ 🌷',bot:'🥚 🐰 🌼 🥚',kick:'Joyful Greetings',head:'Happy Easter',sub:'',tick:['🐣 Happy Easter','🌷 Hope, Joy & New Life','❤️ Heart Link — Meet. Match. Go live.','✨ Peace, Love & Blessings']},
  eid:{sym:['🌙','⭐','✨','🕌','🌟'],top:'🌙 ✨ ⭐ ✨ 🌙',bot:'⭐ 🌙 ✨ ⭐',kick:'Blessed Greetings',head:'Eid Mubarak',sub:'',tick:['🌙 Eid Mubarak','⭐ Peace, Joy & Blessings','❤️ Heart Link — Meet. Match. Go live.','✨ Love & Togetherness']}
};
function festWide(sl,md,th,c){      // a landscape (e.g. 16:9) greeting fills only a band of the card: decorate the space above and below it
  const go=(w,h)=>{
    if(!w||!h||w/h<1.2||sl.classList.contains('fest-wide')) return;
    const d=FEST_WIDE[th]||FEST_WIDE.christmas, tx=x=>String(x==null?'':x).replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
    const pts=()=>{ let t=''; for(let i=0;i<7;i++) t+=`<i style="left:${(Math.random()*90).toFixed(1)}%;font-size:${(13+Math.random()*11).toFixed(0)}px;animation-duration:${(4.5+Math.random()*3.5).toFixed(2)}s;animation-delay:${(Math.random()*5).toFixed(2)}s">${d.sym[i%d.sym.length]}</i>`; return t; };
    const both=th==='both', head=both?'Merry Christmas':d.head, sub=both?'& A Happy New Year':d.sub;
    const tick=d.tick.map(x=>`<span>${tx(x)}</span>`).join(''), wish=[];
    String(c&&c.message||'').split(/\n+/).map(x=>x.trim()).filter(Boolean).slice(0,3).forEach(x=>wish.push(`<p>${tx(x)}</p>`));
    if(!wish.length){ wish.push('<p>Wishing you joy, love, and warm connections this festive season. 🎄✨</p>','<p>Thank you for being part of the Heart Link family. 🎁❤️</p>'); }
    wish.push(`<p class="fw-sig">${tx(c&&c.signoff||'With love, the Heart Link Team 🌟')}</p>`);
    const top=document.createElement('div'), bot=document.createElement('div');
    top.className='fw-z fw-top'; top.setAttribute('aria-hidden','true');
    top.innerHTML=`<div class="fw-pt">${pts()}</div><div class="fw-in"><div class="fw-gar">${d.top}</div><div class="fw-kick">${tx(d.kick)}</div><div class="fw-head">${tx(head)}</div><div class="fw-mq"><div>${tick}${tick}</div></div></div>`;
    bot.className='fw-z fw-bot'; bot.setAttribute('aria-hidden','true');
    bot.innerHTML=`<div class="fw-pt">${pts()}</div><div class="fw-in">${sub?`<div class="fw-sub">${tx(sub)}</div>`:''}<div class="fw-vs"><div>${wish.join('')}${wish.join('')}</div></div><div class="fw-gar">${d.bot}</div></div>`;
    sl.classList.add('fest-wide'); sl.insertBefore(top,md); sl.appendChild(bot);
  };
  if(md.tagName==='VIDEO'){ if(md.readyState>=1) go(md.videoWidth,md.videoHeight); else md.addEventListener('loadedmetadata',()=>go(md.videoWidth,md.videoHeight),{once:true}); }
  else if(md.complete&&md.naturalWidth) go(md.naturalWidth,md.naturalHeight); else md.addEventListener('load',()=>go(md.naturalWidth,md.naturalHeight),{once:true});
}
function festMedia(m,loop){      // a picture, or a video from the admin upload (festiveShow starts it, with sound when it can)
  const el=document.createElement(m.type==='video'?'video':'img');
  if(m.url&&m.url.charAt(0)==='/') m={...m,url:location.origin+m.url};
  if(m.orig) el.addEventListener('error',()=>{ if(el.dataset.fb) return; el.dataset.fb='1'; el.src=m.orig; });
  if(m.type==='video'){ el.muted=true; el.loop=loop!==false; el.setAttribute('playsinline',''); el.preload='auto'; el.src=m.url; }
  else{ el.alt=''; el.src=m.url; }
  return el;
}
async function festiveShow(where,roomId){
  try{
    if(!API_BASE||document.hidden||document.getElementById('festCard')) return;
    const c=await festGet(); if(!c||!c.active||!c.title) return;
    const today=new Date().toISOString().slice(0,10);
    if(where==='open'){
      let o={}; try{ o=JSON.parse(localStorage.getItem('flc_fest')||'{}')||{}; }catch{}
      if(o.v===c.version&&o.d===today) return;
      try{ localStorage.setItem('flc_fest',JSON.stringify({v:c.version,d:today})); }catch{}
    }else{
      if(Date.now()-festShownAt<120000) return;                 // just saw it: do not stack it on top of the live
      let seen={}; try{ seen=JSON.parse(sessionStorage.getItem('flc_festlive')||'{}')||{}; }catch{}
      const k=roomId||'live'; if(seen[k]===c.version) return; seen[k]=c.version;
      try{ sessionStorage.setItem('flc_festlive',JSON.stringify(seen)); }catch{}
    }
    festShownAt=Date.now();
    const host=document.getElementById('app')||document.body, el=document.createElement('div'), th=['christmas','newyear','easter','eid'].includes(c.theme)?c.theme:'both';
    el.id='festCard'; el.className='fest'; el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true'); el.setAttribute('aria-label',c.title);
    const custom=c.card&&c.card.url, cards=(Array.isArray(c.cards)?c.cards:[]).filter(x=>x&&x.url);
    let boot=null;
    if(cards.length){      // the admin's greeting pictures / videos: swipe through them (on a live: just one, so the stream stays visible)
      let list=cards;
      if(where!=='open'){ let n=0; try{ n=+localStorage.getItem('flc_festi')||0; localStorage.setItem('flc_festi',String(n+1)); }catch{} list=[cards[n%cards.length]]; }
      el.innerHTML=`<div class="fest-box fest-cc fest-gal fest-${th}"><button type="button" class="fest-x" aria-label="Close">&times;</button><div class="fest-cm"><div class="fest-track"></div></div>${list.length>1?'<div class="fest-dots"></div>':''}<button type="button" class="fest-btn"></button></div>`;
      const track=el.querySelector('.fest-track'), dots=el.querySelector('.fest-dots');
      list.forEach((m,i)=>{ const sl=document.createElement('div'); sl.className='fest-sl'; const md=festMedia(m,list.length<2); sl.appendChild(md); festWide(sl,md,th,c); track.appendChild(sl); if(dots){ const d=document.createElement('i'); if(!i) d.className='on'; dots.appendChild(d); } });
      boot=()=>{
        if(list.length<2) return 0;
        const at=()=>Math.round(track.scrollLeft/Math.max(1,track.clientWidth)); let stop=false;
        track.addEventListener('scroll',()=>{ const k=at(); dots.querySelectorAll('i').forEach((d,i)=>d.classList.toggle('on',i===k)); },{passive:true});
        ['pointerdown','touchstart','wheel','keydown'].forEach(ev=>track.addEventListener(ev,()=>{ stop=true; },{passive:true}));
        if(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches) return 0;
        return setInterval(()=>{ const cs=track.children[at()]; if(stop||document.hidden||(cs&&cs.querySelector('video'))) return; const k=(at()+1)%list.length;   // a video slide moves on when it ends instead
        track.scrollTo({left:k*track.clientWidth,behavior:'smooth'}); },4500);
      };
    }else if(custom){
      el.innerHTML=`<div class="fest-box fest-cc fest-${th}"><button type="button" class="fest-x" aria-label="Close">&times;</button><div class="fest-cm"></div><button type="button" class="fest-btn"></button></div>`;
      el.querySelector('.fest-cm').appendChild(festMedia(c.card));
    }else{
      el.innerHTML=`<div class="fest-box fest-${th}"><button type="button" class="fest-x" aria-label="Close">&times;</button>${festLights(th)}<div class="fest-hero"><span class="fest-art"></span><div class="fest-logo"><i class="fa-solid fa-heart" aria-hidden="true"></i></div></div>
        <div class="fest-body"><h2></h2>${festSym(th)}<p class="fest-m"></p><p class="fest-s"></p><button type="button" class="fest-btn"></button></div></div>`;
      const hero=el.querySelector('.fest-hero'), art=el.querySelector('.fest-art');
      if(c.hero&&c.hero.url) art.replaceWith(festMedia(c.hero)); else art.outerHTML=festHeroSvg(th);
      if(c.logo&&c.logo.url){ const lg=el.querySelector('.fest-logo'); lg.textContent=''; lg.appendChild(festMedia({type:'image',url:c.logo.url})); }
      el.querySelector('h2').textContent=c.title; el.querySelector('.fest-m').textContent=c.message||''; el.querySelector('.fest-s').textContent=c.signoff||'';
      if(!c.message) el.querySelector('.fest-m').remove(); if(!c.signoff) el.querySelector('.fest-s').remove();
    }
    const q=s=>el.querySelector(s), box=q('.fest-box'); q('.fest-btn').textContent=c.button||'Thank you';
    // Video sound: plays with sound on app open; on a live it stays muted so it never talks over the stream.
    // Browsers may refuse sound before the first tap: then it plays muted, shows "Tap for sound", and the first tap turns sound on.
    const vids=[...el.querySelectorAll('video')], onLive=where!=='open'; let wantSnd=!onLive, tapped=false;
    const slideAt=()=>{ const tr=el.querySelector('.fest-track'); return tr?Math.round(tr.scrollLeft/Math.max(1,tr.clientWidth)):0; };
    const curV=()=>{ const tr=el.querySelector('.fest-track'); if(!tr) return vids[0]||null; const s=tr.children[slideAt()]; return s?s.querySelector('video'):null; };
    const sndBtn=vids.length&&!onLive?document.createElement('button'):null;
    const paintSnd=()=>{ if(!sndBtn) return; const v=curV(), on=!!v&&!v.muted; sndBtn.hidden=!v; sndBtn.classList.toggle('on',on); sndBtn.setAttribute('aria-label',on?'Turn sound off':'Turn sound on'); sndBtn.innerHTML=`<i class="fa-solid ${on?'fa-volume-high':'fa-volume-xmark'}" aria-hidden="true"></i>${on?'':'<span>Tap for sound</span>'}`; };
    // A video slide cannot be swiped away until it has finished (or failed / never started, so nobody gets stuck). Closing with the X still works.
    let wdog=0;
    const festLock=()=>{ const tr=el.querySelector('.fest-track'); if(!tr) return; const v=curV(), lock=!!v&&!v.loop&&!v._fin; tr.style.overflowX=lock?'hidden':''; tr.style.touchAction=lock?'none':''; tr.classList.toggle('fest-locked',lock); };
    const festFin=v=>{ v._fin=true; festLock(); };
    vids.forEach(v=>{ v.addEventListener('ended',()=>festFin(v)); v.addEventListener('error',()=>festFin(v)); });
    const festPlay=()=>{ const v=curV(); vids.forEach(x=>{ if(x!==v){ try{ x.pause(); }catch{} x.muted=true; } }); clearTimeout(wdog); festLock(); if(v&&!v._fin&&!v.loop) wdog=setTimeout(()=>{ if(v.currentTime<.1&&!v._fin) festFin(v); },9000); if(!v||document.hidden){ paintSnd(); return; }
      v.muted=!wantSnd; let p; try{ p=v.play(); }catch{} if(p&&p.catch) p.catch(()=>{ v.muted=true; paintSnd(); v.play().catch(()=>{}); }); paintSnd(); };
    if(sndBtn){ sndBtn.type='button'; sndBtn.className='fest-snd'; (q('.fest-cm')||q('.fest-hero')).appendChild(sndBtn);
      sndBtn.onclick=e=>{ e.stopPropagation(); tapped=true; const v=curV(); wantSnd=v?v.muted:!wantSnd; festPlay(); };
      const firstTap=e=>{ if(tapped||(e.target.closest&&e.target.closest('.fest-x,.fest-btn,.fest-snd'))) return; tapped=true; const v=curV(); if(v&&v.muted&&wantSnd){ v.muted=false; if(v.paused) v.play().catch(()=>{}); paintSnd(); } };
      ['touchend','click'].forEach(ev=>box.addEventListener(ev,firstTap,true)); }
    vids.forEach(v=>{ v.addEventListener('volumechange',paintSnd); if(!v.loop) v.addEventListener('ended',()=>{ v._fin=true; festLock(); const tr=el.querySelector('.fest-track'); if(tr) tr.scrollTo({left:((slideAt()+1)%tr.children.length)*tr.clientWidth,behavior:'smooth'}); }); });
    { const tr=el.querySelector('.fest-track'); if(tr){ let k0=0, st=0; tr.addEventListener('scroll',()=>{ clearTimeout(st); st=setTimeout(()=>{ const k=slideAt(); if(k!==k0){ k0=k; festPlay(); } },120); },{passive:true}); } }
    const festVis=()=>{ if(document.hidden) vids.forEach(v=>{ try{ v.pause(); }catch{} }); else festPlay(); };
    for(let i=0;i<16;i++){ const d=document.createElement('i'); d.className='fest-sp'; d.style.cssText=`left:${4+Math.random()*92}%;animation-duration:${5+Math.random()*5}s;animation-delay:${Math.random()*4}s;width:${3+Math.random()*3}px;height:${3+Math.random()*3}px`; box.appendChild(d); }
    let t=0, iv=0; const close=()=>{ clearTimeout(t); clearTimeout(wdog); clearInterval(iv); document.removeEventListener('keydown',key); document.removeEventListener('visibilitychange',festVis); el.querySelectorAll('video').forEach(v=>{ try{ v.pause(); }catch{} }); el.classList.add('out'); setTimeout(()=>el.remove(),260); };
    const key=e=>{ if(e.key==='Escape') close(); };
    q('.fest-x').onclick=close; q('.fest-btn').onclick=close; el.addEventListener('click',e=>{ if(e.target===el) close(); }); document.addEventListener('keydown',key);
    host.appendChild(el); if(boot) iv=boot(); document.addEventListener('visibilitychange',festVis); festPlay(); try{ q('.fest-btn').focus({preventScroll:true}); }catch{}
    if(where!=='open') t=setTimeout(close,12000);               // on a live it lets itself go, so it never hides the stream for long
  }catch(e){ console.warn('festive greeting',e); }
}
setTimeout(()=>festiveShow('open'),2800);
expose({
  joinRoom,
  setRoomCat(c){ roomCat=c; renderRooms(); },
  async createRoom(){
    { const m=await Mod.status(); if(m&&m.restricted) return Mod.openRestrict(); }
    $('rmCat').innerHTML=ROOM_CATS.slice(1).map(c=>`<option>${c}</option>`).join('');
    ['rmTitle','rmWhen','rmGoalL','rmGoalT','rmPush'].forEach(i=>$(i).value=''); $('rmFee').value=0; $('rmErr').textContent=''; setRmKind('video'); show('roomModal');
  },
  setRmKind,
  async submitRoom(){
    const title=$('rmTitle').value.trim(), w=$('rmWhen').value, startsAt=w?new Date(w).getTime():0;
    if(title.length<3) return $('rmErr').textContent='Give the room a title.';
    const btn=$('rmBtn'); btn.disabled=true; $('rmErr').textContent='';
    try{
      const j=await api('/rooms/create',{title,category:$('rmCat').value,kind:rmKind,entryFee:+$('rmFee').value||0,startsAt,goalLabel:$('rmGoalL').value,goalTarget:+$('rmGoalT').value||0,pushText:$('rmPush').value.trim()});
      closeModal('roomModal');
      if(j.status==='live') await joinRoom(j.id); else toast('Room scheduled. People can tap Remind me.');
    }catch(e){ if(e.code==='GO_LIVE_RESTRICTED'){ closeModal('roomModal'); Mod.openRestrict(); } else $('rmErr').textContent=e.message; }
    btn.disabled=false;
  },
  async startRoom(id){ if(call) return toast('End your call before going live.'); try{ await api(`/rooms/${id}/start`); await joinRoom(id); }catch(e){ if(e.code==='GO_LIVE_RESTRICTED') Mod.openRestrict(); else toast(e.message); } },
  endMyRoom(){ if(!rs||!rs.id) return toast('No live room to end.'); return window.endRoom(rs.id); },
  async endRoom(id){
    if(!await ask({title:'End your live?',text:'Everyone watching will be disconnected and the live will finish. You can go live again any time.',ok:'End live',cancel:'Keep streaming',icon:'fa-power-off',danger:true,variant:'live'})) return;
    try{ await api(`/rooms/${id}/end`); }catch(e){ toast(e.message); }
  },
  async endRoomOld(id){ if(!(await window.fcConfirm({title:'End this room?',msg:'Everyone in it will be disconnected.',yes:'End room',no:'Stay',icon:'fa-power-off'}))) return; try{ await api(`/rooms/${id}/end`); }catch(e){ toast(e.message); } },
  async remindRoom(id){ try{ await api(`/rooms/${id}/remind`); toast('We will remind you just before it starts.'); }catch(e){ toast(e.message); } },
  async showGifters(){
    if(!rs) return;
    const s=await getDocs(query(collection(db,'rooms',rs.id,'gifters'),orderBy('total','desc'),limit(10))).catch(()=>null);
    $('gifterList').innerHTML = s&&s.docs.length ? s.docs.map((d,i)=>`<div class="co-row"><div><b>${['🥇','🥈','🥉'][i]?ico(['🥇','🥈','🥉'][i]):(i+1)+'.'} ${esc(d.data().name||'Someone')}</b></div><span class="co-plus">${esc(d.data().total)} ${ico('🪙')}</span></div>`).join('') : '<p class="co-empty">No gifts yet. Be the first!</p>';
    show('giftersModal');
  },
  async togglePrivate(){ const w=rs; if(!w||!w.isHost) return; const on=!(w.room&&w.room.private);
    if(on){ $('pvChk').checked=false; $('pvGo').disabled=true; return show('privModal'); }
    try{ await api(`/rooms/${w.id}/mod`,{action:'private',on:false}); toast('Room is public again.'); }catch(e){ toast(e.message||'Could not change the room privacy.'); } },
  async confirmPrivate(){ const w=rs; if(!w||!w.isHost) return; const b=$('pvGo'); b.disabled=true;
    try{ await api(`/rooms/${w.id}/mod`,{action:'private',on:true,consent:true}); closeModal('privModal'); toast('Room is private. Total Lock is on.'); }catch(e){ if(e.code==='AGE_VERIFICATION_REQUIRED') Mod.ageNeeded(); else toast(e.message||'Could not make the room private.'); }
    b.disabled=false; },
  openAdmin(){ if(!rs||!rs.isHost) return; paintAdmin(); show('adminModal'); },
  async adminGuest(action,id){ const w=rs; if(!w||!w.isHost) return; try{ await api(`/rooms/${w.id}/guest/mod`,{action,target:id}); setTimeout(paintAdmin,500); }catch(e){ toast(e.message); } },
  async setGrid(n){ const w=rs; if(!w||!w.isHost) return;
    try{ await api(`/rooms/${w.id}/mod`,{action:'grid',n}); }
    catch(e){
      if(/invalid action/i.test((e&&e.message)||'')){      // older server without the grid action: save the layout straight to the room
        try{ await updateDoc(doc(db,'rooms',w.id),{gridN:n,stage:((w.room&&w.room.stage)||[]).slice(0,n-1)}); }
        catch(e2){ return toast('Stage grid needs the latest server.js on Render. Redeploy it and try again.'); }
      } else return toast((e&&e.message)||'Could not change the grid');
    }
    setTimeout(paintAdmin,500); },
  async muteAllGuests(){ const w=rs; if(!w||!w.isHost) return; const ids=[...w.guests.entries()].filter(([,g])=>!g.hostMuted).map(([id])=>id); if(!ids.length) return toast('No guests to mute.');
    try{ await Promise.all(ids.map(id=>api(`/rooms/${w.id}/guest/mod`,{action:'mute',target:id}))); toast('All guests muted.'); }catch(e){ toast(e.message); } },
  async toggleSeats(){ const w=rs; if(!w||!w.isHost) return; const on=!(w.room&&w.room.seatsLocked);
    try{ await api(`/rooms/${w.id}/mod`,{action:'seats',on}); toast(on?'Stage seats locked.':'Stage seats unlocked.'); setTimeout(paintAdmin,500); }catch(e){ toast(e.message); } },
  openHostTools(){ if(!rs||!rs.isHost) return; ['htPin','htGoalL','htGoalT','htRSec','htRN','htPQ','htPA','htPB'].forEach(i=>$(i).value=''); $('htErr').textContent=''; show('hostModal'); },
  async hostAct(action){
    if(!rs) return; const b={action};
    if(action==='pin'){ b.text=$('htPin').value.trim(); if(!b.text) return $('htErr').textContent='Type the message to pin.'; }
    if(action==='goal-clear'){ b.action='goal'; }
    if(action==='rounds-start'){ b.seconds=+$('htRSec').value||120; b.rounds=+$('htRN').value||6; if(b.seconds<30||b.seconds>600) return $('htErr').textContent='A round can last 30 to 600 seconds.'; if(b.rounds<2||b.rounds>20) return $('htErr').textContent='Pick 2 to 20 rounds.'; }
    if(action==='poll'){ b.text=$('htPQ').value.trim(); b.a=$('htPA').value.trim(); b.b=$('htPB').value.trim(); if(b.text.length<3||!b.a||!b.b) return $('htErr').textContent='Add a question and two options.'; }
    if(action==='goal'){ b.label=$('htGoalL').value.trim(); b.goalTarget=+$('htGoalT').value||0; if(!b.label||b.goalTarget<10) return $('htErr').textContent='Add a goal name and a target of at least 10 tokens.'; }
    try{ await api(`/rooms/${rs.id}/mod`,b); $('htErr').textContent=''; if(action!=='pin'&&action!=='goal') closeModal('hostModal'); else toast('Done'); }catch(e){ $('htErr').textContent=e.message; }
  },
  modUser(uid,name){ if(!rs||!rs.isHost) return; modTarget=uid; $('modWho').textContent=name||'this person'; show('modModal'); },
  async doMod(action){
    if(!rs||!modTarget) return;
    if(action==='ban'&&!(await window.fcConfirm({title:'Remove this person?',msg:'They will be removed from the room for good.',yes:'Remove',no:'Cancel',icon:'fa-user-xmark'}))) return;
    try{ await api(`/rooms/${rs.id}/mod`,{action,target:modTarget}); toast(action==='ban'?'Removed':action==='mute'?'Muted':'Unmuted'); closeModal('modModal'); }catch(e){ toast(e.message); }
  },
  viewModUser(){ closeModal('modModal'); if(modTarget) openProfile(modTarget); },
  async votePoll(k){ if(!rs) return; try{ await api(`/rooms/${rs.id}/vote`,{choice:k}); toast('Vote sent'); }catch(e){ toast(e.message); } },
  openModList(){ if(!rs||!rs.isHost) return; closeModal('hostModal'); show('listModal'); paintModList(); },
  async unmod(action,uid){ if(!rs) return; try{ await api(`/rooms/${rs.id}/mod`,{action,target:uid}); toast(action==='unban'?'They can join again':'Unmuted'); paintModList(); }catch(e){ toast(e.message); } },
});
async function paintModList(){
  const box=$('modList'); if(!rs) return; box.innerHTML='<p class="co-empty">Loading…</p>';
  try{
    const j=await api(`/rooms/${rs.id}/mod-list`);
    const row=(x,act,label)=>`<div class="ban-row"><img src="${esc(x.photo||fbPhoto(x.name))}" alt=""><b>${esc(x.name)}</b><button onclick="unmod('${act}','${esc(x.id)}')" class="fl-btn-soft">${label}</button></div>`;
    box.innerHTML=(j.bans.length?'<h4 class="co-sub">Removed from the room</h4>'+j.bans.map(x=>row(x,'unban','Let back in')).join(''):'')+(j.mutes.length?'<h4 class="co-sub">Muted in chat</h4>'+j.mutes.map(x=>row(x,'unmute','Unmute')).join(''):'')||'<p class="co-empty">Nobody is removed or muted.</p>';
  }catch(e){ box.innerHTML=`<p class="co-empty">${esc(e.message)}</p>`; }
}
function setRmKind(k){ rmKind=k; $('rmKindV').className=k==='video'?'fl-btn-pill flex-1':'fl-btn-ghost flex-1'; $('rmKindA').className=k==='audio'?'fl-btn-pill flex-1':'fl-btn-ghost flex-1'; }


/* ----- handlers: controls, guests, requests, product, follow ----- */
let ppSeq=0, ppTimer=null, pp={image:'',currency:'NGN',host:''}, gmTarget=null, ppUp='', ppSel='', ppSet=new Set(), ppItems=[], ppMode='mine', ppLoaded=false;
const listPrice=x=>x.price==null?'Ask seller':x.price===0?'Free':money(x.price,x.currency);
const ppPinnedMine=()=>new Set(ppList(rs&&rs.room).filter(p=>/^mine(_|$)/.test(p.slot)&&p.listingId&&ppItems.some(x=>x.id===p.listingId)).map(p=>p.listingId));
function ppGoSync(){      // the Pin button: how many listings are ticked, and whether anything changed
  const g=$('ppGo'); if(!g) return;
  if(ppMode!=='mine'){ g.textContent='Pin to live'; g.disabled=false; return; }
  const cur=ppPinnedMine(), dirty=cur.size!==ppSet.size||[...ppSet].some(id=>!cur.has(id));
  g.disabled=!dirty; g.textContent=!dirty?'Pin to live':ppSet.size?`Pin ${ppSet.size} to live`:'Unpin all';
}
function ppPaint(){      // several listings can be ticked at once; the ones already pinned start ticked
  const L=$('ppList'); if(!L) return; ppSet=new Set([...ppSet].filter(id=>ppItems.some(x=>x.id===id))); L.classList.toggle('rv-hs',!!ppItems.length);
  L.innerHTML=ppItems.length?ppItems.map(x=>{ const on=ppSet.has(x.id); return `<button type="button" class="rv-li${on?' on':''}" aria-pressed="${on}" onclick="ppChoose('${esc(x.id)}')">${productThumb(x.photo,'',x.video)}<span class="rv-lit"><b>${esc(x.title)}</b><span>${esc(listPrice(x))}</span></span><i class="${on?'fa-solid fa-circle-check':'fa-regular fa-circle'}" aria-hidden="true"></i></button>`; }).join(''):'<p class="rv-sub">You have no active listings yet. Upload one and it will be ready to pin.</p>';
  ppGoSync();
}
async function ppPinMine(){      // pins every ticked listing in one go and unpins the ones that were unticked
  const w=rs; if(!w) return; $('ppErr').textContent=''; const ids=[...ppSet]; $('ppGo').disabled=true;
  try{
    const out=await api(`/rooms/${w.id}/mod`,{action:'pin-product',listingIds:ids,slot:'mine'});
    if(rs===w&&w.room){ const m={...(w.room.products||{})}; Object.keys(m).forEach(k=>{ if(k==='mine'||k.startsWith('mine_')) delete m[k]; }); ((out&&out.items)||[]).forEach(z=>{ m[z.slot]={...z.item}; }); w.room.products=m; w.room.product=null; paintProduct(); }
    closeModal('prodModal'); toast(ids.length>1?`${ids.length} products pinned to your live`:ids.length?'Pinned to your live':'Unpinned');
  }catch(e){ const m=/failed to fetch/i.test((e&&e.message)||'')?'Could not reach the server. Check your internet and try again.':((e&&e.message)||'Could not pin. Try again.'); $('ppErr').textContent=m; toast(m); ppGoSync(); }
}
function ppPaintOld(){      // superseded: one listing at a time
  const L=$('ppList'); if(!L) return; if(ppSel&&!ppItems.some(x=>x.id===ppSel)) ppSel=''; L.classList.toggle('rv-hs',!!ppItems.length);
  L.innerHTML=ppItems.length?ppItems.map(x=>`<button type="button" class="rv-li${x.id===ppSel?' on':''}" onclick="ppChoose('${esc(x.id)}')">${productThumb(x.photo,'',x.video)}<span class="rv-lit"><b>${esc(x.title)}</b><span>${esc(listPrice(x))}</span></span><i class="${x.id===ppSel?'fa-solid fa-circle-check':'fa-regular fa-circle'}" aria-hidden="true"></i></button>`).join(''):'<p class="rv-sub">You have no active listings yet. Upload one and it will be ready to pin.</p>';
  const g=$('ppGo'); if(g&&ppMode==='mine') g.disabled=!ppSel;
}
const ppThumbV=(u,v)=>productThumb(u||'','big',v).replace('class="rv-pimg big"','id="ppImg" class="rv-pimg big"');
const ppThumb=u=>productThumb(u||'','big').replace('class="rv-pimg big"','id="ppImg" class="rv-pimg big"');
async function ppLoadMine(){
  const w=rs; ppLoaded=false; $('ppList').classList.remove('rv-hs'); $('ppList').innerHTML='<p class="rv-sub">Loading your listings…</p>';
  try{ const j=await api(`/rooms/${w.id}/my-listings`,{}); if(rs!==w) return; ppItems=j.items||[]; ppLoaded=true; ppPaint(); }
  catch(e){ $('ppList').innerHTML=''; $('ppErr').textContent=(e&&e.message)||'Could not load your listings. Try again.'; }
}
const needRoom=()=>{ if(!rs){ return false; } return true; };
let folUid=null, folType='followers', folItems=null;
function folTabs(){ $('folTitle').textContent=folType==='followers'?'Followers':'Following'; $('folTabF').classList.toggle('on',folType==='followers'); $('folTabG').classList.toggle('on',folType==='following'); }
expose({
  toggleCtl(){ if(!rs) return; rs.railOpen=rs.railOpen===false; paintHostRail(); },
  async toggleMic(){
    const w=rs; if(!w||!w.mic) return toast('Microphone is not ready yet');
    const g=w.guests.get(me); if(!w.isHost&&g&&g.hostMuted&&!w.micOn) return toast('The host muted you');
    const on=!w.micOn; try{ await w.mic.setEnabled(on); }catch{ return; } w.micOn=on; paintStageCtl();
    if(!w.isHost) api(`/rooms/${w.id}/guest/state`,{mic:on}).catch(()=>{});
  },
  async toggleCam(){
    const w=rs; if(!w||!w.cam) return toast('Camera is not ready yet');
    const on=!w.camOn; try{ await w.cam.setEnabled(on); }catch{ return; } w.camOn=on; paintStageCtl();
    if(!w.isHost) api(`/rooms/${w.id}/guest/state`,{cam:on}).catch(()=>{});
  },
  async requestGuest(){
    const w=rs; if(!w||w.isHost||w.requested||w.guests.has(me)) return;
    if(w.guests.size>=MAX_GUESTS) return toast('The stage is full');
    try{ await api(`/rooms/${w.id}/guest/request`); toast('Request sent to the host'); }catch(e){ toast(e.message); }
  },
  async cancelRequest(){ const w=rs; if(!w) return; try{ await api(`/rooms/${w.id}/guest/request`,{off:true}); }catch(e){ toast(e.message); } },
  async acceptInvite(){ const w=rs; if(!w) return; try{ await api(`/rooms/${w.id}/guest/accept`); }catch(e){ toast(e.message); } },
  async declineInvite(){ const w=rs; if(!w) return; try{ await api(`/rooms/${w.id}/guest/accept`,{decline:true}); }catch(e){ toast(e.message); } },
  async leaveStage(){ const w=rs; if(!w) return; try{ await api(`/rooms/${w.id}/guest/leave`); }catch(e){ toast(e.message); } },
  /* host: requests + invites */
  openRequests(){ if(!rs||!rs.isHost) return; show('reqModal'); paintRequests(); loadRoomViewers(); },
  async reqAct(action,uid){
    const w=rs; if(!w) return;
    try{ await api(`/rooms/${w.id}/guest/mod`,{action,target:uid}); if(action==='invite'){ toast('Invite sent'); w.invitedIds=(w.invitedIds||new Set()).add(uid); loadRoomViewers(true); } }catch(e){ toast(e.message); }
  },
  guestTap(id){ const w=rs; if(!w) return; if(id===me) return openPeek(id,true); if(!w.isHost) return openPeek(id);
    const g=w.guests.get(id); if(!g) return; gmTarget=id; $('gmWho').textContent=g.name||'Guest'; $('gmMute').textContent=g.hostMuted?'Let them unmute':'Mute microphone'; { const vid=w.kind!=='audio'; $('gmStage').style.display=$('gmCo').style.display=vid?'':'none'; $('gmStage').textContent=bigIds(w).includes(id)?'Remove from big screen':'Bring to big screen'; $('gmCo').textContent=g.cohost?'Remove co-host':'Make co-host'; } show('guestModal'); },
  async removeGuest(id){ const w=rs; if(!w||!w.isHost) return; const g=w.guests.get(id); if(!await ask({title:'Take off stage?',text:`${(g&&g.name)||'This guest'} goes back to the audience.`,ok:'Take off'})) return;
    try{ await api(`/rooms/${w.id}/guest/mod`,{action:'remove',target:id}); }catch(e){ toast(e.message); } },
  async guestAct(a){
    const w=rs; if(!w||!gmTarget) return; const id=gmTarget, g=w.guests.get(id);
    if(a==='profile'){ closeModal('guestModal'); return openProfile(id); }
    const action=a==='mute'?(g&&g.hostMuted?'unmute':'mute'):a==='stage'?(bigIds(w).includes(id)?'unstage':'stage'):a==='cohost'?(g&&g.cohost?'uncohost':'cohost'):'remove';
    try{ await api(`/rooms/${w.id}/guest/mod`,{action,target:id}); closeModal('guestModal'); }catch(e){ toast(e.message); }
  },
  /* product link */
  async openPinSheet(sel){
    if(!rs||!rs.isHost) return; ppSel=typeof sel==='string'?sel:''; ppItems=[]; ppSet=new Set(ppList(rs.room).filter(p=>/^mine(_|$)/.test(p.slot)&&p.listingId).map(p=>p.listingId)); if(ppSel) ppSet.add(ppSel);
    ['ppUrl','ppName','ppPrice'].forEach(i=>{ const e=$(i); if(e){ e.value=''; delete e.dataset.e; } });
    pp={image:'',currency:'NGN',host:''}; ppUp=''; $('ppImg').outerHTML=ppThumb(''); $('ppErr').textContent=''; $('ppNote').textContent='';
    show('prodModal'); window.ppTab('mine'); ppLoadMine();
  },
  ppTab(m){
    ppMode=m; const ids={mine:'ppP_mine',link:'ppP_link'};
    $('ppP_mine').classList.toggle('hidden',m!=='mine'); $('ppP_link').classList.toggle('hidden',m!=='link'); $('ppMan').classList.toggle('hidden',m!=='man');
    $('ppBox').classList.toggle('hidden',m==='mine'); $('ppNote').textContent=m==='mine'?'':($('ppNote').textContent||'');
    ['mine','link','man'].forEach(k=>$('ppT_'+k).classList.toggle('on',k===m)); $('ppErr').textContent='';
    false && ($('ppGo').disabled=m==='mine'?!ppSel:false);      // superseded: one listing
    ppGoSync();
    if(m==='link') setTimeout(()=>{ try{ $('ppUrl').focus(); }catch(e){} },50);
  },
  ppChoose(id){ id=String(id||''); if(ppSet.has(id)) ppSet.delete(id); else ppSet.add(id); ppPaint(); },      // tick or untick
  ppChooseOld(id){ ppSel=String(id||''); ppPaint(); },
  ppChanged(){
    clearTimeout(ppTimer); const url=$('ppUrl').value.trim();
    if(!/^https:\/\/[^\s/]+\.[^\s/]+/i.test(url)){ $('ppNote').textContent=url?'Paste a full https:// link.':''; return; }
    $('ppBox').classList.remove('hidden'); $('ppNote').textContent='Reading the link…';
    ppTimer=setTimeout(async()=>{
      const seq=++ppSeq, w=rs; if(!w) return;
      try{
        const j=await api(`/rooms/${w.id}/product-preview`,{url}); if(seq!==ppSeq) return;
        pp={image:ppUp||j.image||'',currency:j.currency||pp.currency||'NGN',host:j.host||''};
        if(!$('ppName').dataset.e) $('ppName').value=j.title||''; if(!$('ppPrice').dataset.e) $('ppPrice').value=j.price?money(j.price,pp.currency):'';
        pp.video=ppUp?'':(j.video||'');
        false && ($('ppImg').outerHTML=ppThumb(pp.image));
        $('ppImg').outerHTML=ppThumbV(pp.image,pp.video);
        $('ppNote').textContent=j.note||(j.title||j.price||pp.image?'Check the photo, name and price, then pin it. Tap the photo to change it.':'We could not find the details. Add the photo, name and price yourself.');
      }catch(e){ if(seq===ppSeq) $('ppNote').textContent=(e&&/failed to fetch|network/i.test(e.message||''))?'Could not read that link right now. Add the photo, name and price yourself, then pin it.':((e&&e.message)||'Could not read that link.'); }
    },450);
  },
  ppNew(){
    if(!window.openMarketplace||!window.openMarketplace.sellForLive) return toast('Marketplace is still loading. Try again in a moment.');
    closeModal('prodModal');
    window.openMarketplace.sellForLive(id=>{ if(rs&&rs.isHost) window.openPinSheet(id); });
  },
  async ppPin(){
    if(ppMode==='mine') return ppPinMine();
    const w=rs; if(!w) return; $('ppErr').textContent='';
    let body, shown;
    if(ppMode==='mine'){
      if(!ppSel) return $('ppErr').textContent='Pick the product to pin.';
      const x=ppItems.find(i=>i.id===ppSel); body={action:'pin-product',listingId:ppSel,slot:'mine'};
      shown=x&&{listingId:x.id,src:x.src,name:x.title,price:x.price,currency:x.currency,image:x.photo||'',host:x.src==='heartlink'?'Heart Link Marketplace':'Empyrean Marketplace',url:x.src==='heartlink'?'':`${location.origin}/?post=${encodeURIComponent(x.id)}`};
    }else{
      const url=ppMode==='link'?$('ppUrl').value.trim():'', name=$('ppName').value.trim(), ps=String($('ppPrice').value).replace(/[^\d.]/g,''), price=ps===''?null:parseFloat(ps);
      if(ppMode==='link'&&!/^https:\/\//i.test(url)) return $('ppErr').textContent='Paste a full https:// product link.';
      if(name.length<2) return $('ppErr').textContent='Give the product a name.';
      if(price!=null&&!(price>=0)) return $('ppErr').textContent='Enter a valid price, or leave it empty.';
      body={action:'pin-product',url,name,price,image:pp.image||'',video:pp.image?'':(pp.video||''),currency:pp.currency||'NGN',slot:ppMode};
      shown={url,name,price,currency:body.currency,image:body.image,host:url?(()=>{ try{ return new URL(url).hostname.replace(/^www\./,''); }catch(e){ return ''; } })():'Heart Link'};
    }
    $('ppGo').disabled=true;
    try{
      const out=await api(`/rooms/${w.id}/mod`,body);
      false && shown&&rs===w&&w.room&&(w.room.product={...shown,at:Date.now()});      // superseded: one pinned product
      { const it=(out&&out.item)||shown, sl=(out&&out.slot)||ppMode; if(it&&rs===w&&w.room){ w.room.products={...(w.room.products||{}),[sl]:{...it,at:Date.now()}}; w.room.product=null; paintProduct(); } }
      closeModal('prodModal'); toast('Pinned to your live');
    }catch(e){ const m=/failed to fetch/i.test((e&&e.message)||'')?'Could not reach the server. Check your internet and try again.':((e&&e.message)||'Could not pin. Try again.'); $('ppErr').textContent=m; toast(m); }
    $('ppGo').disabled=false;
  },
  async unpinProduct(slot){
    const w=rs; if(!w) return;
    try{
      await api(`/rooms/${w.id}/mod`,{action:'unpin-product',slot:slot||''});
      if(w.room){ if(slot&&w.room.products){ w.room.products={...w.room.products}; delete w.room.products[slot]; } else w.room.products=null; w.room.product=null; paintProduct(); }
    }catch(e){ toast(e.message); }
  },
  async unpinProductOld(){ const w=rs; if(!w) return; try{ await api(`/rooms/${w.id}/mod`,{action:'unpin-product'}); }catch(e){ toast(e.message); } },
  async openProductLink(slot){
    const rm=rs&&rs.room; if(!rm) return; const p=(slot&&rm.products&&rm.products[slot])||ppList(rm)[0]; if(!p) return;
    const goTo=u=>{ const a=document.createElement('a'); a.href=u; a.target='_blank'; a.rel='noopener noreferrer'; document.body.appendChild(a); a.click(); a.remove(); };      // an anchor opens reliably in phone web views; window.open with noopener did not
    if(p.listingId&&p.src==='empyrean'){ if(p.url) goTo(p.url); return; }      // the product's own page on Empyrean, in its own tab so the live keeps running
    if(p.listingId){ if(window.openMarketplace) window.openMarketplace(p.listingId); return; }      // a Heart Link listing opens inside the app
    if(!p.url) return;
    if(!await ask({title:'Open the shop link?',text:`This opens ${p.host} outside Heart Link. Only buy from sellers you trust.`,ok:'Open',danger:false})) return;
    goTo(p.url);
  },
  async openProductLinkOld(){
    const p=rs&&rs.room&&rs.room.product; if(!p) return;
    if(p.listingId&&p.src==='empyrean'){ if(p.url) window.open(p.url,'_blank','noopener'); return; }      // an Empyrean marketplace listing opens in its own tab, so the live keeps running
    if(p.listingId){ if(window.openMarketplace) window.openMarketplace(p.listingId); return; }      // a Heart Link listing opens inside the app
    if(!p.url) return;
    if(!await ask({title:'Open the shop link?',text:`This opens ${p.host} outside Heart Link. Only buy from sellers you trust.`,ok:'Open',danger:false})) return;
    window.open(p.url,'_blank','noopener,noreferrer');
  },
  /* follow */
  async toggleFollowHost(){
    const w=rs; if(!w||w.isHost||!w.room) return; const want=!w.following; w.following=want; paintRvHead();
    try{ const j=await api('/social/follow',{targetId:w.room.hostId,follow:want}); w.following=j.following; if(w.hostUser) w.hostUser.followers=j.followers; try{ ltFollowSync(w.room.hostId,j.following); }catch(e){} toast(want?`You follow ${w.room.hostName}`:'Unfollowed'); }
    catch(e){ w.following=!want; toast(e.message); }
    paintRvHead();
  },
  async toggleFollow(id){
    const b=$('pfFollowBtn'); if(!b||pvUser!==id) return; const want=b.dataset.on!=='1'; setFollowUI(id,want,null,null);
    try{ const j=await api('/social/follow',{targetId:id,follow:want}); setFollowUI(id,j.following,j.followers,null); if(userMap[id]) userMap[id].followers=j.followers; }
    catch(e){ setFollowUI(id,!want,null,null); toast(e.message); }
  },
  openMyFollows(type){ window.openFollowList(me,type); },
  async openFollowList(uid,type){
    folUid=uid; folType=type; folItems=null; $('folSearch').value=''; folTabs(); $('folList').innerHTML='<p class="sx-empty">Loading…</p>'; show('folModal');
    try{ const j=await api('/social/follow-list',{uid,type}); if(folUid!==uid||folType!==type) return; folItems=j.items||[]; window.folPaint(); }
    catch(e){ if(folUid===uid&&folType===type) $('folList').innerHTML=`<p class="sx-empty">${esc(e.message)}</p>`; }
  },
  folTab(t){ if(folUid) window.openFollowList(folUid,t); },
  folPaint(){
    if(!folItems) return; const q=($('folSearch').value||'').trim().toLowerCase();
    const list=folItems.filter(x=>!q||String(x.name||'').toLowerCase().includes(q));
    $('folTabF').textContent=folType==='followers'?`Followers · ${folItems.length}`:'Followers'; $('folTabG').textContent=folType==='following'?`Following · ${folItems.length}`:'Following';
    $('folList').innerHTML=list.map(x=>`<div class="sx-row"><img src="${esc(x.photo||fbPhoto(x.name))}" alt="" onclick="${x.you?'':`closeModal('folModal');openProfile('${esc(x.id)}')`}"><div class="tx" onclick="${x.you?'':`closeModal('folModal');openProfile('${esc(x.id)}')`}"><b>${esc(x.name)}${vbadge(x,15)}</b>${x.city?`<small>${esc(x.city)}</small>`:''}</div>${x.you?'':`<button type="button" class="rv-mini ${x.isFollowing?'bad':'good'}" data-on="${x.isFollowing?1:''}" onclick="folToggle('${esc(x.id)}',this)">${x.isFollowing?'Following':'Follow'}</button>`}</div>`).join('')
      ||`<div class="sx-empty"><i class="fa-solid ${q?'fa-magnifying-glass':'fa-user-group'}"></i>${q?'No one matches that name.':folType==='followers'?'No followers yet.':'Not following anyone yet.'}</div>`;
  },
  async folToggle(id,btn){
    const want=btn.dataset.on!=='1'; btn.disabled=true;
    try{ await api('/social/follow',{targetId:id,follow:want}); btn.dataset.on=want?'1':''; btn.textContent=want?'Following':'Follow'; btn.className='rv-mini '+(want?'bad':'good'); }
    catch(e){ toast(e.message); }
    btn.disabled=false;
  },
});
function paintRequests(){
  const w=rs; if(!w||!w.isHost) return;
  $('reqList').innerHTML=w.reqs.map(x=>`<div class="ban-row"><img src="${esc(x.photo||fbPhoto(x.name))}" alt=""><b style="flex:1;min-width:0">${esc(x.name||'Someone')}</b><button type="button" class="rv-mini good" onclick="reqAct('accept','${esc(x.id)}')">Accept</button><button type="button" class="rv-mini bad" onclick="reqAct('decline','${esc(x.id)}')" aria-label="Decline"><i class="fa-solid fa-xmark"></i></button></div>`).join('')||'<p class="co-empty">Nobody has asked to join yet.</p>';
}
async function loadRoomViewers(quiet){
  const w=rs; if(!w||!w.isHost) return; const box=$('reqViewers'); if(!quiet) box.innerHTML='<p class="co-empty">Loading…</p>';
  try{
    const j=await api(`/rooms/${w.id}/viewers`), asked=new Set(w.reqs.map(x=>x.id)), sent=w.invitedIds||new Set();
    box.innerHTML=j.items.filter(x=>!w.guests.has(x.id)&&!asked.has(x.id)).map(x=>`<div class="ban-row"><img src="${esc(x.photo||fbPhoto(x.name))}" alt=""><b style="flex:1;min-width:0">${esc(x.name)}</b>${sent.has(x.id)?'<span class="co-chip">Invited</span>':`<button type="button" class="rv-mini good" onclick="reqAct('invite','${esc(x.id)}')">Invite</button>`}</div>`).join('')||'<p class="co-empty">Nobody else is watching right now.</p>';
  }catch(e){ box.innerHTML=`<p class="co-empty">${esc(e.message)}</p>`; }
}
/* follow info on another person's profile */
let pfFy=false;
function setFollowUI(id,on,fol,fing,fy){
  if(pvUser!==id) return; const b=$('pfFollowBtn'); if(fy!==undefined) pfFy=!!fy;
  if(b){ b.className='sx-btn pri'+(on?' on':''); b.dataset.on=on?'1':''; b.innerHTML=on?'<i class="fa-solid fa-check"></i> Following':'<i class="fa-solid fa-plus"></i> Follow'; }
  if(fol!=null&&$('pfFol')) $('pfFol').textContent=compact(fol); if(fing!=null&&$('pfFing')) $('pfFing').textContent=compact(fing);
  const r=$('pfRel'); if(r) r.innerHTML=pfFy?(on?'<span class="sx-chip mut"><i class="fa-solid fa-user-group"></i> You follow each other</span>':'<span class="sx-chip"><i class="fa-solid fa-user-check"></i> Follows you</span>'):'';
}
async function loadFollowInfo(id){
  try{
    const [u,f,b]=await Promise.all([getDoc(doc(db,'users',id)),getDoc(doc(db,'follows',`${me}_${id}`)),getDoc(doc(db,'follows',`${id}_${me}`))]);
    const d=u.exists()?u.data():{}; setFollowUI(id,f.exists(),d.followers||0,d.following||0,b.exists());
  }catch(e){ console.warn('follow info',e); }
}

/* ---------- DISCOVER: server-side paging + filters ---------- */
const INTERESTS=['Music','Travel','Movies','Fitness','Foodie','Gaming','Faith','Art','Tech','Fashion','Sports','Reading','Dancing','Business'];
const PROMPT_QS=['A perfect first date is…','I geek out on…','My love language is…','The way to my heart is…','Two truths and a lie…','My Sunday looks like…'];
let FILT=(()=>{ try{ return JSON.parse(localStorage.getItem('flc_filt')||'{}'); }catch{ return {}; } })();
let discCursor=0, discDone=false, discLoading=false;
const wrapUser = u => ({ ...u, lastSeen:{toMillis:()=>u.lastSeen||0}, createdAt:{toMillis:()=>u.createdAt||0} });
async function fetchDiscover(reset){
  if(discLoading) return [];
  discLoading=true;
  try{
    if(reset){ discCursor=0; discDone=false; }
    const r=await api('/social/discover',{...FILT,gender:meetGender(await myGenderNow()),cursor:discCursor});
    discCursor=r.cursor; discDone=r.done;
    return r.users.map(wrapUser);
  } finally { discLoading=false; }
}
async function loadUsers(){
  await loadBlocks(); updateBlkCount(); userMap={};
  let users=[]; try{ users=await fetchDiscover(true); }catch(e){ console.warn('discover',e); toast(e.message||'Could not load people'); }
  users.forEach(u=>{ userMap[u.id]=u; });
  allUsers=users; deck=[...users]; deckIdx=0; renderCard();
}
async function topUpDeck(){
  if(discDone||discLoading) return;
  try{ const more=await fetchDiscover(false); more.forEach(u=>{ userMap[u.id]=u; }); allUsers=allUsers.concat(more); deck=deck.concat(more); }catch(e){ console.warn(e); }
}
let fSel=new Set();
expose({
  openFilters(){
    $('fMin').value=FILT.minAge||18; $('fMax').value=FILT.maxAge||99; $('fKm').value=FILT.maxKm||0; $('fGender').value=getMeet()?(getMeet()==='all'?'':getMeet()):oppGender((meData&&meData.gender)||myG); $('fVer').checked=!!FILT.verifiedOnly;
    fSel=new Set(FILT.interests||[]);
    $('fInterests').innerHTML=INTERESTS.map(i=>`<button type="button" onclick="toggleFI('${i}',this)" class="rm-chip ${fSel.has(i)?'on':''}">${i}</button>`).join(''); show('discoverFilterModal');
  },
  toggleFI(i,b){ fSel.has(i)?fSel.delete(i):fSel.add(i); b.classList.toggle('on',fSel.has(i)); },
  async applyFilters(){
    FILT={ minAge:Math.max(18,+$('fMin').value||18), maxAge:Math.min(99,+$('fMax').value||99), maxKm:+$('fKm').value||0, gender:$('fGender').value||'all', verifiedOnly:$('fVer').checked, interests:[...fSel] };
    try{ localStorage.setItem('flc_filt',JSON.stringify(FILT)); }catch{}
    setMeet(FILT.gender); nbGAuto=false; nbSug=[]; nbf.gender='all'; nbAutoGender(); document.querySelectorAll('#nbSeg button').forEach(b=>b.classList.toggle('on',b.dataset.g===nbf.gender)); nbUsers=[]; nbAt=0;      // one choice for Discover and Nearby
    closeModal('discoverFilterModal'); await loadUsers();
  },
  async resetFilters(){ FILT={}; setMeet(''); nbGAuto=false; nbSug=[]; nbf.gender='all'; nbUsers=[]; nbAt=0; try{ localStorage.removeItem('flc_filt'); }catch{} closeModal('discoverFilterModal'); await loadUsers(); },
});

/* ---------- ABOUT ME: interests + profile prompts ---------- */
let abSel=new Set(), editGeo=null;
expose({
  openAbout(){
    abSel=new Set(meData.interests||[]); $('abErr').textContent='';
    $('abInterests').innerHTML=INTERESTS.map(i=>`<button type="button" onclick="toggleAI('${i}',this)" class="rm-chip ${abSel.has(i)?'on':''}">${i}</button>`).join('');
    const cur=meData.prompts||[];
    $('abPrompts').innerHTML=[0,1,2].map(n=>`<label class="co-lab">Prompt ${n+1}</label><select id="abQ${n}" class="inp"><option value="">Skip</option>${PROMPT_QS.map(q=>`<option ${cur[n]&&cur[n].q===q?'selected':''}>${esc(q)}</option>`).join('')}</select><input id="abA${n}" maxlength="140" class="inp" style="margin-top:6px" placeholder="Your answer" value="${esc((cur[n]&&cur[n].a)||'')}">`).join('');
    show('aboutModal');
  },
  toggleAI(i,b){ if(abSel.has(i)) abSel.delete(i); else { if(abSel.size>=6) return toast('Pick up to 6'); abSel.add(i); } b.classList.toggle('on',abSel.has(i)); },
  async saveAbout(){
    const prompts=[0,1,2].map(n=>({q:$('abQ'+n).value,a:$('abA'+n).value.trim().slice(0,140)})).filter(p=>p.q&&p.a);
    try{ await updateDoc(doc(db,'users',me),{interests:[...abSel],prompts}); closeModal('aboutModal'); toast('Saved'); }catch(e){ $('abErr').textContent=e.message; }
  },
});

/* ---------- PROFILE COMPLETENESS, PHOTO GATE, VERIFICATION ---------- */
function paintComplete(){
  const m=meData||{}, photos=(m.media||[]).filter(x=>x&&x.kind==='photo'&&x.url).length;
  const items=[[photos>0,30,'Add a photo'],[photos>=3,10,'Add 3 or more photos'],[!!(m.bio&&m.bio.length>=20),15,'Write a bio of a sentence or two'],[!!m.occupation,5,'Add your job'],[!!m.goal,5,'Say what you are looking for'],[!!m.city,5,'Add your city'],[(m.interests||[]).length>=3,10,'Pick 3 interests'],[(m.prompts||[]).length>=1,10,'Answer a profile prompt'],[!!m.verified,10,'Get verified']];
  const pct=items.reduce((n,i)=>n+(i[0]?i[1]:0),0), next=items.find(i=>!i[0]);
  $('pComplete').innerHTML=`<div class="pc"><div class="pc-top"><b>Profile ${pct}% complete</b><span>${next?'Next: '+next[2]:'All set'}</span></div><div class="pc-bar"><i style="width:${pct}%"></i></div></div>`;
  try{ paintPh(pct,items); }catch(e){ console.warn('profile ring',e); }
}
/* Profile page: completeness ring around the photo + up to 3 quick-action chips for what is still missing */
const PH_STEP=[['Add a photo','openGallery()'],['Add more photos','openGallery()'],['Write your bio','openEditProfile()'],['Add your job','openEditProfile()'],['Say what you want','openEditProfile()'],['Add your city','openEditProfile()'],['Pick 3 interests','openAbout()'],['Answer a prompt','openAbout()'],['Get verified','openVerify()']];
function paintPh(pct,items){
  const arc=$('pcArc'), pc=$('pcPct'), box=$('pcBox'); if(!arc||!pc||!box) return;
  arc.setAttribute('stroke-dashoffset',(263.9*(1-pct/100)).toFixed(1)); pc.textContent=pct+'%';
  const miss=items.map((it,i)=>[it[0],i]).filter(x=>!x[0]).slice(0,3);
  box.classList.toggle('hidden',!miss.length);
  box.innerHTML=miss.length?`<div class="ph2-clt"><span>Make your profile stand out</span><span>${pct}%</span></div><div class="ph2-bar"><i style="width:${pct}%"></i></div><div class="ph2-chips">${miss.map(x=>`<button type="button" class="ph2-chip" onclick="${PH_STEP[x[1]][1]}"><i class="fa-solid fa-plus" aria-hidden="true"></i>${PH_STEP[x[1]][0]}</button>`).join('')}</div>`:'';
}
/* Gifts you have received: counted from your earnings (one aggregate read, refreshed when your creator balance changes or every 5 minutes) */
var phGiftAt=0, phGiftKey='';
async function phGifts(force){
  if(!me) return;
  const key=String((meData&&meData.creatorBalance)||0), now=Date.now();
  if(!force&&key===phGiftKey&&now-phGiftAt<300000) return;
  phGiftKey=key; phGiftAt=now;
  try{
    const r=await getAggregateFromServer(query(collection(db,'users',me,'earnings'),where('type','==','gift')),{n:fsCount(),t:fsSum('tokens')}), d=r.data(), n=d.n||0, t=d.t||0;
    $('stGifts').textContent=compact(n); $('stGiftsN').textContent=compact(n); $('stEarn').textContent=compact(t);
    $('gfTileSub').textContent=n?`${n} gift${n===1?'':'s'} · ${compact(t)} tokens`:'No gifts yet';
  }catch(e){ console.warn('gift stats',e); }
}
let gateSkippedFor=null;   // set when this person taps the X, so the next profile update does not pop the gate straight back up
function checkPhotoGate(){ const has=(meData?.media||[]).some(m=>m&&m.kind==='photo'&&m.url); if(has){ gateSkippedFor=null; closeModal('photoGate'); } else if(gateSkippedFor!==me) show('photoGate'); }
async function cloudUpload(file){
  const fd=new FormData(); fd.append('file',file); fd.append('upload_preset',CLOUDINARY.uploadPreset);
  const r=await (await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/image/upload`,{method:'POST',body:fd})).json();
  if(!r.secure_url) throw new Error(r.error?.message||'Upload failed'); return r;
}
expose({
  async uploadCover(inp){
    const f=inp.files&&inp.files[0]; inp.value=''; if(!f) return;
    if(!/^image\//.test(f.type)) return toast('Please choose an image.');
    if(f.size>12*1048576) return toast('That image is too large (max 12 MB).');
    const lab=inp.closest('.fl-cover-edit'), tx=$('pCoverTxt'); lab&&lab.classList.add('busy'); tx.textContent='Uploading…';
    try{ const r=await cloudUpload(f); await updateDoc(doc(db,'users',me),{coverUrl:r.secure_url}); meData.coverUrl=r.secure_url; paintMe(); toast('Cover photo updated.'); }
    catch(e){ toast(e.message||'Could not upload cover.'); tx.textContent=meData.coverUrl?'Change cover':'Add cover'; }
    lab&&lab.classList.remove('busy');
  },
  async removeCover(){
    if(!meData.coverUrl) return;
    try{ await updateDoc(doc(db,'users',me),{coverUrl:''}); meData.coverUrl=''; paintMe(); toast('Cover photo removed.'); }catch(e){ toast(e.message||'Could not remove cover.'); }
  },
  skipGate(){ gateSkippedFor=me; closeModal('photoGate'); toast('You can add a photo any time from your profile.'); },
  async gateUpload(inp){
    const f=inp.files[0]; if(!f) return; $('gateErr').textContent='Uploading…';
    try{ const r=await cloudUpload(f); await updateDoc(doc(db,'users',me),{media:arrayUnion({kind:'photo',url:r.secure_url,id:r.public_id})}); $('gateErr').textContent=''; }
    catch(e){ $('gateErr').textContent=e.message; }
    inp.value='';
  },
  async openVerify(){
    if(meData.verified||meData.badge==='chief') return toast('You are already verified');
    $('vStatus').textContent='';
    if((meData.followers||0)<VERIFY_MIN){ vGatePaint(); show('verifyModal'); return; }
    vReset(); $('vGate').classList.add('hidden'); $('vNote').classList.remove('hidden'); $('vPick').classList.remove('hidden');
    try{ const s=await getDoc(doc(db,'verifications',me)); if(s.exists()&&s.data().status==='pending'){ $('vStatus').textContent='Your face check is being reviewed. This usually takes a day.'; $('vPick').classList.add('hidden'); }
      else if(s.exists()&&s.data().status==='rejected') $('vStatus').textContent='Your last face check could not be matched. Try again in good light, facing the camera.'; }catch{}
    show('verifyModal');
  },
});

/* ---------- VERIFIED BADGE: needs 500 followers first ---------- */
function vGatePaint(){
  const f=meData.followers||0, pct=Math.min(100,Math.round(f/VERIFY_MIN*100)), left=Math.max(0,VERIFY_MIN-f), h=meData.handle;
  $('vNote').classList.add('hidden'); $('vPick').classList.add('hidden'); $('vGate').classList.remove('hidden');
  $('vGate').innerHTML=`<p class="co-note" style="margin:6px 0 0">The verified badge is for members with <b>${VERIFY_MIN} followers</b>. Share your link with friends and your community, and once you reach ${VERIFY_MIN} you can take your selfie.</p>
    <div class="vg-bar"><b style="width:${pct}%"></b></div><div class="vg-cnt"><span><b>${compact(f)}</b> followers</span><span>${compact(left)} to go</span></div>
    ${h?`<div class="vg-link">${esc(handleUrl(h).replace(/^https?:\/\//,''))}</div><div class="fl-row"><button type="button" class="fl-btn-ghost flex-1" onclick="copyHandle()"><i class="fa-regular fa-copy"></i> Copy link</button><button type="button" class="fl-btn-pill flex-1" onclick="vShare()"><i class="fa-solid fa-share-nodes"></i> Share my link</button></div>`
      :`<button type="button" class="fl-btn-pill w-full" onclick="vShare()"><i class="fa-solid fa-at"></i> Claim your @handle to get a link</button>`}`;
}
expose({ async vShare(){
  const h=meData&&meData.handle; if(!h){ closeModal('verifyModal'); return window.openHandle(); }
  const url=handleUrl(h), text=`Help me reach ${VERIFY_MIN} followers on Heart Link. Follow me: @${h}`;
  if(navigator.share){ try{ await navigator.share({title:'Heart Link',text,url}); return; }catch(e){ if(e&&e.name==='AbortError') return; } }
  toast(await copyText(url)?'Link copied':'Could not share. Copy the link instead.');
} });


/* ---------- badge face check: live camera only (short video + selfie), nothing from the gallery ---------- */
let vc={};
const vSleep=ms=>new Promise(r=>setTimeout(r,ms));
function vMsg(t){ const e=$('vcMsg'); if(e) e.textContent=t||''; }
function vCamStop(){ try{ vc.rec&&vc.rec.state!=='inactive'&&vc.rec.stop(); }catch{} if(vc.stream){ vc.stream.getTracks().forEach(t=>t.stop()); vc.stream=null; } const v=$('vcVid'); if(v) v.srcObject=null; }
function vReset(){
  vCamStop(); if(vc.vUrl) URL.revokeObjectURL(vc.vUrl); if(vc.pUrl) URL.revokeObjectURL(vc.pUrl); vc={};
  ['vCam','vReview','vcRec'].forEach(id=>{ const e=$(id); if(e) e.classList.add('hidden'); });
}
async function vStart(){
  if(vc.busy) return; if(meData.verified||meData.badge==='chief') return toast('You are already verified');
  if((meData.followers||0)<VERIFY_MIN) return vGatePaint();
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!window.MediaRecorder){ $('vStatus').textContent='This browser cannot record video. Open Heart Link in Chrome or the app to verify.'; return; }
  vReset(); vc.busy=true; $('vStatus').textContent=''; $('vPick').classList.add('hidden');
  let st; try{ st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:720},height:{ideal:960}},audio:false}); }
  catch{ vc.busy=false; $('vPick').classList.remove('hidden'); $('vStatus').textContent='Allow camera access to verify your face.'; return; }
  vc.stream=st; const v=$('vcVid'); v.srcObject=st; try{ await v.play(); }catch{} $('vCam').classList.remove('hidden');
  const alive=()=>vc.stream===st;
  try{
    vMsg('Fit your face inside the oval'); await vSleep(1600); if(!alive()) return;
    const mime=['video/webm;codecs=vp8','video/webm','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t))||'', chunks=[];
    const rec=new MediaRecorder(st,mime?{mimeType:mime,videoBitsPerSecond:1200000}:undefined); vc.rec=rec;
    rec.ondataavailable=e=>{ if(e.data&&e.data.size) chunks.push(e.data); };
    const done=new Promise(r=>{ rec.onstop=r; }); rec.start(); $('vcRec').classList.remove('hidden');
    for(const t of ['Look straight at the camera','Slowly turn your head left','Now slowly turn right','Look straight again']){ vMsg(t); await vSleep(1500); if(!alive()) return; }
    rec.stop(); await done; $('vcRec').classList.add('hidden');
    vc.video=new Blob(chunks,{type:(rec.mimeType||mime||'video/webm').split(';')[0]});
    for(const n of [3,2,1]){ vMsg('Selfie in '+n+'…'); await vSleep(800); if(!alive()) return; }
    vMsg('Smile!'); await vSleep(250); if(!alive()) return;
    const cv=document.createElement('canvas'); cv.width=v.videoWidth||720; cv.height=v.videoHeight||960; cv.getContext('2d').drawImage(v,0,0,cv.width,cv.height);
    vc.photo=await new Promise(r=>cv.toBlob(r,'image/jpeg',.9));
    if(!vc.photo||!vc.video||vc.video.size<15000) throw new Error('short');
    vCamStop(); $('vCam').classList.add('hidden');
    vc.pUrl=URL.createObjectURL(vc.photo); vc.vUrl=URL.createObjectURL(vc.video); $('vrImg').src=vc.pUrl; $('vrVid').src=vc.vUrl; $('vReview').classList.remove('hidden'); $('vSendBtn').disabled=false;
    vMsg(''); $('vStatus').textContent='Check that your face is clear, then send.'; vc.busy=false;
  }catch(e){ if(!alive()) return; vReset(); $('vPick').classList.remove('hidden'); $('vStatus').textContent='The face check did not work. Try again in good light.'; }
}
async function vSend(){
  if(!vc.photo||!vc.video||vc.busy) return; vc.busy=true; $('vSendBtn').disabled=true; $('vStatus').textContent='Uploading…';
  try{
    const sig=await api('/verify/signature',{});
    const up=async(blob,kind,name)=>{ const fd=new FormData(); fd.append('file',blob,name); fd.append('api_key',sig.apiKey); fd.append('timestamp',sig.timestamp); fd.append('signature',sig.signature); fd.append('folder',sig.folder);
      const j=await (await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/${kind}/upload`,{method:'POST',body:fd})).json(); if(!j.secure_url) throw new Error((j.error&&j.error.message)||'Upload failed'); return j.secure_url; };
    const [url,video]=await Promise.all([up(vc.photo,'image','selfie.jpg'),up(vc.video,'video','face.'+(/mp4/.test(vc.video.type)?'mp4':'webm'))]);
    await api('/verify/request',{url,video});
    vReset(); $('vPick').classList.add('hidden'); $('vStatus').textContent='Sent. We will review it shortly.'; return;
  }catch(e){ $('vStatus').textContent=e.message||'Upload failed. Try again.'; $('vSendBtn').disabled=false; }
  vc.busy=false;
}
expose({ vStart, vSend });

/* ---------- CHAT ice-breakers ---------- */
const ICE_LINES=['Hey! What is the best thing about your week so far?','Coffee date or dinner date?','What song is on repeat for you right now?','Jollof or fried rice? Choose wisely.','What is your ideal Sunday in Lagos?','Describe your perfect first date in one sentence.',
  'Hi, your profile made me smile. How is your day going?','What is the best meal you have eaten this month?','Beach day or movie night?','What is one thing you can not live without?','If you could travel anywhere tomorrow, where would you go?','What are you most passionate about?','Early bird or night owl?','What is your favourite Nollywood movie?','Afrobeats or R&B? Tell me your top artist.','What is something that always makes you laugh?','Be honest: are you a good cook?','What is your dream job, if money was no problem?','What is the most spontaneous thing you have ever done?','Suya or shawarma? This matters','What does a perfect weekend look like for you?','What is a skill you would love to learn this year?','Hey! What are you looking for on here?','Which is better: calling or texting?','What is your love language?','Tell me two truths and a lie about yourself.','What is the best advice you have ever received?','What is your favourite place in Lagos?','If we met for a drink, what would you order?','What is your go-to comfort food?'];
function paintIce(){
  const row=$('iceRow'); if(!row) return;
  if(!conv||conv.type!=='chat'||conv.msgs.size>0){ row.classList.add('hidden'); return; }
  const pick=[...ICE_LINES].sort(()=>Math.random()-.5).slice(0,6);
  row.innerHTML=pick.map(t=>`<button type="button" class="rm-chip" onclick="useIce(this.textContent)">${esc(t)}</button>`).join(''); row.classList.remove('hidden');
}
expose({ useIce(t){ $('msgInput').value=t; syncComposer(); $('msgInput').focus(); } });

/* ---------- NOTIFICATIONS ---------- */
const BASE_TITLE = document.title;
const NF = {
  view:   { icon:'fa-eye',        tone:'#6366f1', act:'View' },
  like:   { icon:'fa-heart',      tone:'#db2777', act:'View' },
  match:  { icon:'fa-star',       tone:'#f59e0b', act:'Say hi' },
  message:{ icon:'fa-comment',    tone:'#0ea5e9', act:'Reply' },
  gift:   { icon:'fa-gift',       tone:'#d946ef', act:'Open' },
  tip:    { icon:'fa-coins',      tone:'#d97706', act:'Open' },
  call:   { icon:'fa-phone-slash',tone:'#64748b', act:'Call back' },
  follow: { icon:'fa-user-plus',  tone:'#10b981', act:'View' },
  live:   { icon:'fa-video',      tone:'#e11d48', act:'Join' },
  status: { icon:'fa-circle-notch', tone:'#db2777', act:'View' },
  mention:{ icon:'fa-at',         tone:'#8b5cf6', act:'View' },
  other:  { icon:'fa-bell',       tone:'#64748b', act:'Open' }
};
const nfOf = t => NF[t] || NF.other;
const NF_GI = { likes:['fa-heart','#db2777'], views:['fa-eye','#6366f1'], messages:['fa-comment','#0ea5e9'], gifts:['fa-gift','#d946ef'], calls:['fa-phone-slash','#64748b'], follows:['fa-user-plus','#10b981'], live:['fa-video','#e11d48'] };
const NF_GROUPS = { likes:['like','match'], views:['view'], messages:['message','status','mention'], gifts:['gift','tip'], calls:['call'], follows:['follow'], live:['live'] };
const NF_LABEL = { likes:'Likes & matches', views:'Profile views', messages:'Messages', gifts:'Gifts & tips', calls:'Missed calls', follows:'New followers', live:'Live now (people you follow)' };
const nfGroup = t => Object.keys(NF_GROUPS).find(k => NF_GROUPS[k].includes(t));
let nItems = [], nUnsub = null, nFirst = true, nFilter = 'all', nprefs = { sound:true, browser:false, push:false, mute:{} }, actx = null, bannerT = null;
const prefKey = () => `flc_nprefs_${me}`;
function loadPrefs(){ try{ nprefs = { sound:true, browser:false, push:false, mute:{}, ...JSON.parse(localStorage.getItem(prefKey())||'{}') }; }catch{} }
function savePrefs(){ try{ localStorage.setItem(prefKey(), JSON.stringify(nprefs)); }catch{} }
const nMs = n => n.createdAt?.toMillis?.() || Date.now();
const visibleN = n => !nprefs.mute[nfGroup(n.type)] && !blocked.has(n.from) && !blockedBy.has(n.from);
const ago = t => { const s=(Date.now()-t)/1000; if(s<60) return 'just now'; if(s<3600) return Math.floor(s/60)+' min ago'; if(s<86400) return Math.floor(s/3600)+' h ago'; if(s<604800) return Math.floor(s/86400)+' d ago'; return new Date(t).toLocaleDateString(undefined,{day:'numeric',month:'short'}); };

/* ---------- REFERRALS: invite friends, earn a share when their purchased tokens are spent (the server decides and pays) ---------- */
const REF_REWARD=0;      // no sign-up bounty: invite earnings come from the friend's purchased-token spending
try{ const q=new URLSearchParams(location.search).get('ref'); if(q&&/^[A-Za-z0-9]{4,12}$/.test(q)){ localStorage.setItem('flc_ref',q.toUpperCase()); document.addEventListener('DOMContentLoaded',()=>{ const a=$('aRef'); if(a) a.value=q.toUpperCase(); try{ window.setAuthTab&&window.setAuthTab('up'); }catch{} }); } }catch{}
let refInfo=null, refBusy=false;
const refLink=c=>`${location.origin}/?ref=${encodeURIComponent(c)}`;
function refPaint(){
  const i=refInfo||{}; if(!$('rfCode')) return;
  $('rfCode').textContent=i.code||'------'; $('rfJoined').textContent=i.joined||0; $('rfRewarded').textContent=i.rewarded||0; $('rfEarned').textContent=(window.__econ&&window.__econ.pendingCommissionBeans)||0;
  $('rfNote').textContent=i.capReached?'You have reached the referral limit for now.':'';
}
async function refLoad(){ try{ refInfo=await api('/referral/me'); }catch(e){ if(!refInfo&&$('rfNote')) $('rfNote').textContent='Could not load your invite code. Try again in a moment.'; } refPaint(); }
async function refMaybeClaim(){      // a new member who joined with a code: ask the server to credit the inviter once the profile has a photo
  if(refBusy||!me||!meData) return; let c=null; try{ c=localStorage.getItem('flc_ref'); }catch{} if(!c||!hasMyPhoto()) return;
  refBusy=true;
  try{ const r=await api('/referral/claim',{code:c}); if(r&&r.status&&r.status!=='pending') localStorage.removeItem('flc_ref'); }
  catch(e){ if(e.status&&e.status>=400&&e.status<500&&e.status!==401&&e.status!==429){ try{ localStorage.removeItem('flc_ref'); }catch{} } }
  refBusy=false;
}
async function refShareText(){ if(!refInfo||!refInfo.code) await refLoad(); return refInfo&&refInfo.code?{code:refInfo.code,url:refLink(refInfo.code)}:null; }
expose({ refLoad,
  async refCopy(){ const t=await refShareText(); if(!t) return toast('Could not load your code.'); try{ await navigator.clipboard.writeText(t.code); toast('Code copied'); }catch{ window.fcCopy(t.code,'Copy your code'); } },
  async refShare(){ const t=await refShareText(); if(!t) return toast('Could not load your code.');
    const msg=`Join me on Heart Link. Use my code ${t.code} when you sign up.`;
    try{ if(navigator.share) await navigator.share({title:'Heart Link',text:msg,url:t.url}); else throw 0; }
    catch(e){ if(!(e&&e.name==='AbortError')){ try{ await navigator.clipboard.writeText(msg+' '+t.url); toast('Invite link copied'); }catch{ window.fcCopy(msg+' '+t.url,'Copy your invite'); } } } }
});

/* ---------- MOMENTS: photos and videos from the people I follow ---------- */
let feedItems=[], feedAt=0, feedBusy=false, feedUnsubs=[], feedLiked={}, feedFilter='all', feedIO=null, feedSound=false;
const feedKey=m=>mfKey(m.ownerId,m.id);
function feedStop(){ try{ feedPresStop(); }catch{} feedUnsubs.forEach(u=>u()); feedUnsubs=[]; if(feedIO){ feedIO.disconnect(); feedIO=null; } document.querySelectorAll('#feedList video').forEach(v=>{ try{ v.pause(); }catch{} }); }
/* ---- caption formatting (WhatsApp style): *bold*  _italic_  ~strike~  `mono`  > quote line, plus clickable links
   (https://, www., name.com, YouTube, WhatsApp, emails). Everything else, including every symbol and emoji, is shown exactly as typed. ---- */
const CAP_URL=/([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}|whatsapp:\/\/[^\s<>"]+|https?:\/\/[^\s<>"]+|www\.[^\s<>"]+|\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|co|ng|me|app|tv|info|biz|edu|gov|us|uk|ly|be|gl|link|live|store|shop|site|online|xyz|ai)\b(?:\/[^\s<>"]*)?)/gi;
function capInline(t){
  let h=esc(t);
  h=h.replace(/`([^`\n]+?)`/g,'<code>$1</code>');
  h=h.replace(/(^|[^\w*])\*\*?([^*\n]+?)\*\*?(?=$|[^\w*])/g,'$1<b>$2</b>');
  h=h.replace(/(^|[^\w_])_([^_\n]+?)_(?=$|[^\w_])/g,'$1<em>$2</em>');
  h=h.replace(/(^|[^\w~])~([^~\n]+?)~(?=$|[^\w~])/g,'$1<s>$2</s>');
  return h;
}
function capLink(raw){
  let url=raw, tail=''; const tm=/[.,!?;:)\]]+$/.exec(url); if(tm){ tail=tm[0]; url=url.slice(0,-tail.length); }
  if(/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(url)) return `<a class="fd-lk" href="mailto:${esc(url)}" onclick="event.stopPropagation()"><i class="fa-solid fa-envelope"></i><span>${esc(url)}</span></a>`+esc(tail);
  const deep=/^whatsapp:\/\//i.test(url), href=deep||/^https?:\/\//i.test(url)?url:'https://'+url;
  let host=''; try{ host=deep?'whatsapp.com':new URL(href).hostname.replace(/^www\./,'').toLowerCase(); }catch{ return esc(raw); }
  const yt=/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(host), wa=/(^|\.)(wa\.me|whatsapp\.com)$/.test(host);
  let label=url.replace(/^(https?|whatsapp):\/\//i,'').replace(/^www\./i,'').replace(/\/$/,''); if(label.length>34) label=label.slice(0,33)+'…';
  return `<a class="fd-lk${yt?' yt':wa?' wa':''}" href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow ugc" onclick="event.stopPropagation()"><i class="${yt?'fa-brands fa-youtube':wa?'fa-brands fa-whatsapp':'fa-solid fa-link'}"></i><span>${esc(label)}</span></a>`+esc(tail);
}
function fmtCap(text){
  let out='', prevQ=false;
  String(text||'').replace(/\r/g,'').split('\n').forEach((ln,idx)=>{
    const q=/^\s*>\s?(.*)$/.exec(ln), body=q?q[1]:ln; let h='', last=0, m; CAP_URL.lastIndex=0;
    while((m=CAP_URL.exec(body))){ h+=capInline(body.slice(last,m.index))+capLink(m[0]); last=m.index+m[0].length; }
    h+=capInline(body.slice(last));
    if(idx&&!q&&!prevQ) out+='\n';
    out+=q?`<span class="fd-q">${h||'&nbsp;'}</span>`:h; prevQ=!!q;
  });
  return out;
}
function feedCapToggle(cap){
  if(!cap) return; const open=cap.classList.toggle('open'), b=cap.parentNode.querySelector('.fd-more');
  if(b){ b.setAttribute('aria-expanded',open?'true':'false'); b.classList.toggle('on',open); b.querySelector('span').textContent=open?'Show less':'Show more'; }
}
function feedCapTap(e,cap){ if(e.target.closest&&e.target.closest('a')) return; feedCapToggle(cap); }
function feedCapInit(){      // show the chevron only on captions that are actually cut off
  document.querySelectorAll('#feedList .fd-capw').forEach(w=>{
    const cap=w.querySelector('.fd-cap'), b=w.querySelector('.fd-more'); if(!cap||!b||cap.classList.contains('open')) return;
    const txt=cap.textContent||'', more=cap.clientHeight?cap.scrollHeight>cap.clientHeight+1:(txt.length>140||txt.split('\n').length>3);
    b.hidden=!more;
  });
}
window.addEventListener('resize',()=>{ try{ feedCapInit(); }catch{} });
/* ---- Spotlight link cards: the first link in a post or caption gets a thumbnail card (photo or video frame, title, site, price) ---- */
const LP_VID=/\.(mp4|webm|mov|m4v)(\?|#|$)/i, LP_IMG=/\.(jpe?g|png|gif|webp|avif)(\?|#|$)/i, LP_MEM=new Map();
const LP_IC={instagram:'fa-brands fa-instagram',facebook:'fa-brands fa-facebook',tiktok:'fa-brands fa-tiktok',youtube:'fa-brands fa-youtube',whatsapp:'fa-brands fa-whatsapp',telegram:'fa-brands fa-telegram',empyrean:'fa-solid fa-store',heartlink:'fa-solid fa-store'};
function lpFirstUrl(text){
  const t=String(text||''); CAP_URL.lastIndex=0; let m;
  while((m=CAP_URL.exec(t))){
    let u=m[0].replace(/[.,!?;:)\]]+$/,''); if(!u||/^whatsapp:\/\//i.test(u)||/^[^\s@\/]+@[^\s@]+$/.test(u)) continue;
    if(!/^https?:\/\//i.test(u)) u='https://'+u; try{ const x=new URL(u); if(!/\./.test(x.hostname)) continue; return x.href; }catch{}
  } return '';
}
const lpHolder=u=>{ let host=''; try{ host=new URL(u).hostname.replace(/^www\./,''); }catch{} return `<a class="fd-lp" data-lp="${esc(u)}" href="${esc(u)}" target="_blank" rel="noopener noreferrer nofollow ugc" onclick="lpTap(event,this)"><div class="fd-lp-b"><i class="fa-solid fa-link"></i><span>${esc(host)}</span></div></a>`; };
function lpTap(e,el){ e.stopPropagation(); const id=el.dataset.mk; if(id&&window.openMarketplace){ e.preventDefault(); window.openMarketplace(id); } }
function lpFill(el,d){
  if(!el||!el.isConnected) return; const host=d.host||'', ic=LP_IC[d.platform]||'fa-solid fa-link', u=d.url||el.dataset.lp;
  const isVid=!!d.video||/^(tiktok|youtube)$/.test(d.platform)||/\/(reel|reels|watch|videos?)\b|fb\.watch/i.test(u);
  const media=d.image?`<img src="${esc(d.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`
    :d.video?`<video src="${esc(d.video)}#t=0.1" muted playsinline preload="metadata" referrerpolicy="no-referrer" onerror="this.remove()"></video>`:'';
  const price=d.price!==''&&d.price!=null&&!isNaN(d.price)?`<em>${esc(d.price===0?'Free':money(d.price,d.currency||'NGN'))}</em>`:'';
  const body=(d.title||d.desc||price)?`<div class="fd-lp-t">${d.title?`<b>${esc(d.title)}</b>`:''}${price}${d.desc?`<p>${esc(d.desc)}</p>`:''}<small><i class="${ic}"></i> ${esc(host)}</small></div>`:`<div class="fd-lp-t"><b>Open link</b><small><i class="${ic}"></i> ${esc(host)}</small></div>`;
  el.innerHTML=(media||d.image===''&&!d.title?`<div class="fd-lp-m${media?'':' none'}"><i class="fd-lp-ph ${ic}"></i>${media}${isVid&&media?'<span class="fd-lp-play"><i class="fa-solid fa-play"></i></span>':''}</div>`:'')+body;
  el.classList.add('done'); if(d.listingId&&d.src==='heartlink') el.dataset.mk=d.listingId; if(d.url) el.href=d.url;
}
async function lpLoad(el){
  const u=el.dataset.lp; if(!u||el.dataset.busy) return; el.dataset.busy='1';
  let host=''; try{ host=new URL(u).hostname.replace(/^www\./,''); }catch{}
  const direct=LP_VID.test(u)||/\/video\/upload\//.test(u)?{url:u,host,platform:'',video:u}:LP_IMG.test(u)?{url:u,host,platform:'',image:u}:null;
  const yt=/^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/i.exec(u);
  if(direct){ lpFill(el,direct); return; }
  if(LP_MEM.has(u)){ lpFill(el,LP_MEM.get(u)); return; }
  try{
    const d=await api('/feed/link-preview',{url:u}); const v=d&&d.host!==undefined?d:{url:u,host};
    if(yt&&!v.image) v.image=`https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`;      // YouTube always has a cover
    LP_MEM.set(u,v); lpFill(el,v);
  }catch(e){ const v={url:u,host,platform:'',image:yt?`https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`:''}; if(yt) lpFill(el,{...v,platform:'youtube'}); el.dataset.busy=''; }
}
let lpIO=null;
function lpHydrate(){
  const els=[...document.querySelectorAll('#feedList .fd-lp:not(.done)')]; if(!els.length) return;
  if(!('IntersectionObserver' in window)){ els.forEach(lpLoad); return; }
  if(!lpIO) lpIO=new IntersectionObserver(es=>es.forEach(en=>{ if(en.isIntersecting){ lpIO.unobserve(en.target); lpLoad(en.target); } }),{rootMargin:'400px 0px'});
  els.forEach(el=>{ if(LP_MEM.has(el.dataset.lp)) lpLoad(el); else lpIO.observe(el); });
}
function feedCard(m,i){
  if(m.you&&meData){ m.verified=!!(m.verified||meData.verified); if(meData.badge==='chief') m.badge='chief'; }
  const txt=m.kind==='text';
  const vid=m.kind==='video', owner=esc(m.ownerId), cap=m.caption||(m.you?((meData.media||[]).find(x=>x&&x.id===m.id)||{}).caption:'')||'';
  const media=vid
    ? `<video src="${esc(m.url)}#t=0.1" preload="metadata" playsinline muted loop controls controlslist="nodownload" onplay="feedOnlyOne(this)" onvolumechange="feedVol(this)"></video><button type="button" class="fd-snd" onclick="feedSnd(this)" aria-label="Sound"><i class="fa-solid fa-volume-xmark"></i></button>`
    : `<img src="${esc(m.url)}" alt="" loading="lazy" ondblclick="feedAct('like',${i},true)" onerror="this.style.opacity=0">`;
  const av=m.ownerPhoto?`<img src="${esc(m.ownerPhoto)}" alt="" onerror="this.remove()">`:'';
  return `<article class="fd-card" id="fd-${i}">
    ${m.repostedBy?`<div class="fd-ft"><i class="fa-solid fa-retweet"></i> ${esc(m.repostedBy)} reposted</div>`:''}
    <header class="fd-h"><button type="button" class="fd-av" onclick="openProfile('${owner}')" aria-label="Open profile"><span>${esc(initials(m.ownerName))}${av}</span></button>
      <div class="fd-nm"><b>${esc(m.you?'You':m.ownerName)}${vbadge(m,16)}</b><small>${m.at?esc(ago(m.at)):''} · ${txt?'Post':vid?'Video':'Photo'}</small></div><button type="button" class="fd-lv" data-lv="${owner}" hidden onclick="feedJoinLive('${owner}')" aria-label="Watch live"><i class="fd-lvdot"></i>LIVE <b>0</b></button>${m.you?`<div class="fd-own"><button type="button" onclick="feedOwn('edit',${i})" aria-label="Edit"><i class="fa-solid fa-pen"></i></button><button type="button" onclick="feedOwn('del',${i})" aria-label="Delete"><i class="fa-solid fa-trash"></i></button></div>`:''}</header>
    ${txt?`<div class="fd-tx">${fmtCap(m.caption||'')}</div>`:`<div class="fd-m"${m.listing?` data-mk="${esc(m.listing)}"`:Array.isArray(m.gal)&&m.gal.length>1?' data-gal="1"':''}>${media}<button type="button" class="fd-fs" onclick="mffOpen(${i})" aria-label="Full screen"><i class="fa-solid fa-expand"></i></button><i class="fa-solid fa-heart fd-pop" id="fdp-${i}"></i></div>`}
    ${cap&&!txt?`<div class="fd-capw"><div class="fd-cap" onclick="feedCapTap(event,this)">${fmtCap(cap)}</div><button type="button" class="fd-more" hidden aria-expanded="false" onclick="feedCapToggle(this.parentNode.querySelector('.fd-cap'))"><span>Show more</span><i class="fa-solid fa-chevron-down"></i></button></div>`:''}
    ${(()=>{ if(m.listing) return ''; const u=lpFirstUrl(m.caption||cap); return u?lpHolder(u):''; })()}
    ${m.listing?`<button type="button" class="fd-shop" onclick="window.openMarketplace&&openMarketplace('${esc(m.listing)}')"><i class="fa-solid fa-bag-shopping" aria-hidden="true"></i>View in Marketplace<i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>`:''}
    <div class="fd-bar">
      ${m.you?'':`<button type="button" class="fd-ab" data-hub="repost" data-o="${owner}" data-id="${esc(m.id)}" aria-label="Repost" aria-pressed="${!!m.reposted}"><i class="fa-solid fa-retweet"></i></button>`}
      <button type="button" class="fd-ab" data-hub="media-save" data-o="${owner}" data-id="${esc(m.id)}" aria-label="Save" aria-pressed="${!!m.saved}"><i class="fa-solid fa-bookmark"></i></button>
      <button type="button" class="fd-ab" id="fdlk-${i}" onclick="feedAct('like',${i})" aria-label="Like"><i class="fa-regular fa-heart"></i><span id="fdl-${i}">0</span></button>
      <button type="button" class="fd-ab" onclick="feedAct('comment',${i})" aria-label="Comments"><i class="fa-regular fa-comment"></i><span id="fdc-${i}">0</span></button>
      <span class="fd-ab fd-views" role="img" aria-label="Views"><i class="fa-solid fa-chart-simple" aria-hidden="true"></i><span class="fd-vn">0</span></span>
      <button type="button" class="fd-ab" onclick="feedAct('share',${i})" aria-label="Share"><i class="fa-regular fa-paper-plane"></i></button>
      ${m.kind==='text'?'':`<button type="button" class="fd-ab" onclick="feedAct('copylink',${i})" aria-label="Copy link"><i class="fa-regular fa-copy"></i></button>`}
      ${m.you?'':`<button type="button" class="fd-ab gift" onclick="feedAct('gift',${i})" aria-label="Send a gift"><i class="fa-solid fa-gift"></i><span id="fdg-${i}">0</span></button>`}
      <span class="fd-sp"></span>
      <button type="button" class="fd-ab" onclick="feedAct('download',${i})" aria-label="Download"><i class="fa-solid fa-download"></i></button>
    </div>
    <div class="fd-ft">Heart Link Spotlight</div>
  </article>`;
}
function feedPaintCounts(){
  try{ mffPaint(); }catch{}
  feedItems.forEach((m,i)=>{ const k=feedKey(m), c=mfCounts[k]||{}, l=$('fdl-'+i), cm=$('fdc-'+i), b=$('fdlk-'+i); if(!l) return;
    l.textContent=c.likeCount||0; if(cm) cm.textContent=c.commentCount||0; const g=$('fdg-'+i); if(g) g.textContent=c.giftCount||0;
    const on=!!feedLiked[k]; b.classList.toggle('on',on); b.firstElementChild.className=on?'fa-solid fa-heart':'fa-regular fa-heart'; });
}
function feedBarPaint(){
  const bar=$('feedBar'); if(!bar) return;
  bar.innerHTML=`<div class="fd-chips"><button type="button" class="${feedFilter==='all'?'on':''}" onclick="feedFilterSet('all')">All</button><button type="button" class="${feedFilter==='verified'?'on':''}" onclick="feedFilterSet('verified')"><i class="fa-solid fa-circle-check"></i> Verified</button></div>`
    +(meData&&!meData.verified?`<div class="fd-vbn"><i class="fa-solid fa-circle-check"></i><div><b>Get your verified badge</b><small>${(meData.followers||0)>=VERIFY_MIN?'Verified members stand out across Spotlight.':`Reach ${VERIFY_MIN} followers to unlock it · ${compact(meData.followers||0)}/${VERIFY_MIN}`}</small></div><button type="button" onclick="openVerify()">Verify</button></div>`:'');
}
function feedPaint(people){
  const box=$('feedList'); feedStop(); feedBarPaint(); try{ rlPaint(); }catch(e){ console.warn('reels strip',e); }
  if(feedItems.length&&feedFilter==='verified'&&!feedItems.some(m=>m.verified)){
    box.innerHTML='<div class="fd-empty"><i class="fa-solid fa-circle-check" style="color:#38bdf8"></i><h3>No verified posts yet</h3><p>Posts from verified members you follow will appear here.</p></div>'; return;
  }
  if(!feedItems.length){
    box.innerHTML=`<div class="fd-empty"><i class="fa-solid fa-images"></i><h3>No posts in Spotlight yet</h3><p>${people?'The people you follow have not shared any photos or videos yet.':'Follow people to see the photos and videos they share here.'}</p></div>`;
    return;
  }
  box.innerHTML=feedItems.map((m,i)=>(feedFilter==='verified'&&!m.verified)||rlIsReel(m)||m.listing?'':feedCard(m,i)).join('');      // reels live in the Reels strip and marketplace listings in the Marketplace strip, not the vertical list
  const owners=[...new Set(feedItems.map(m=>m.ownerId))].slice(0,30);
  for(let i=0;i<owners.length;i+=10){
    feedUnsubs.push(onSnapshot(query(collection(db,'mediaFeed'),where('ownerId','in',owners.slice(i,i+10))),sn=>{ sn.forEach(d=>{ mfCounts[d.id]=d.data(); }); feedPaintCounts(); },()=>{}));
  }
  feedPaintCounts(); feedAutoplay(); feedLivePaint(); feedPresStart(); feedCapInit(); setTimeout(feedCapInit,400); try{ lpHydrate(); }catch(e){ console.warn('link cards',e); } try{ mkgUpgrade(); }catch(e){ console.warn('listing gallery',e); }
  Promise.all(feedItems.map(m=>getDoc(doc(db,'mediaFeed',feedKey(m),'likes',me)).then(s=>{ feedLiked[feedKey(m)]=s.exists(); }).catch(()=>{}))).then(feedPaintCounts);
}
function feedDedupe(list){      // one post shows once: the same post id, the same uploaded file, or an identical text post by the same person
  const seen=new Set(), out=[];
  for(const m of list){
    if(!m) continue;
    const keys=[m.ownerId+'|id|'+m.id, m.url?m.ownerId+'|url|'+String(m.url).split('?')[0]:m.ownerId+'|txt|'+String(m.caption||'').trim()+'|'+(m.at||0)];
    if(keys.some(k=>seen.has(k))) continue;
    keys.forEach(k=>seen.add(k)); out.push(m);
  }
  return out;
}
async function feedLoad(force){
  if(feedBusy) return; if(!force&&feedItems.length&&Date.now()-feedAt<60000) return feedPaint(1);
  feedBusy=true; const box=$('feedList');
  if(!feedItems.length) box.innerHTML='<div class="fd-sk"></div><div class="fd-sk"></div>';
  try{
    const j=await api('/social/feed',{});
    let more=[]; if(isSocial()){ try{ more=(await api('/social/reels-explore',{})).items||[]; }catch(e){ console.warn('explore reels',e); } }      // social-only members: reels from everyone, so the strip is never empty
    feedItems=feedDedupe([...(j.items||[]),...more].filter(m=>!blocked.has(m.ownerId)&&!blockedBy.has(m.ownerId))); feedAt=Date.now(); feedPaint(j.people);
  }catch(e){ box.innerHTML=`<div class="fd-empty"><i class="fa-solid fa-triangle-exclamation"></i><h3>Could not load the feed</h3><p>${esc(e.message||'Try again in a moment.')}</p></div>`; }
  feedBusy=false;
}
function feedEnter(){ feedLiveStart(); feedLoad(false); setTimeout(feedCapInit,300); }
/* live-now strip: every live room with its viewer count, updated in real time; posts from someone who is live get a LIVE pill */
let feedLiveUnsub=null, feedLiveRooms=[];
function feedLiveStop(){ if(feedLiveUnsub){ try{ feedLiveUnsub(); }catch{} feedLiveUnsub=null; } }
function feedLiveStart(){
  if(feedLiveUnsub) return;
  feedLiveUnsub=onSnapshot(query(collection(db,'rooms'),where('status','==','live'),limit(30)),sn=>{
    feedLiveRooms=sn.docs.map(d=>({id:d.id,...d.data()})).filter(r=>!blocked.has(r.hostId)&&!blockedBy.has(r.hostId)).sort((a,b)=>(b.viewers||0)-(a.viewers||0));
    feedLivePaint();
  },e=>console.warn('feed live',e));
}
function feedLivePaint(){
  const box=$('feedLive'); if(!box) return;
  const list=feedLiveRooms, total=list.reduce((n,r)=>n+(r.viewers||0),0);
  box.innerHTML=list.length?`<div class="fd-lvh"><span><i class="fd-lvdot"></i> Live now</span><small><i class="fa-solid fa-eye"></i> <b>${compact(total)}</b> watching</small></div><div class="fd-lvr">${list.map(r=>`<button type="button" class="fd-lvc" onclick="joinRoom('${esc(r.id)}')"><span class="fd-lva"><img src="${esc(r.hostPhoto||fbPhoto(r.hostName))}" alt=""><em>LIVE</em></span><b>${esc(r.hostName||'Host')}</b><small><i class="fa-solid fa-eye"></i> ${compact(r.viewers||0)}</small></button>`).join('')}</div>`:'';
  const byHost={}; list.forEach(r=>{ if(!byHost[r.hostId]) byHost[r.hostId]=r; });
  document.querySelectorAll('#feedList [data-lv]').forEach(el=>{ const r=byHost[el.dataset.lv]; el.hidden=!r; if(r){ const b=el.querySelector('b'); if(b) b.textContent=compact(r.viewers||0); } });
}
/* people watching each post right now: every phone tells the server which posts are mostly on screen (every few seconds)
   and gets back how many people have each one open. Posts are matched by their key (data-pk on the card), never by position. */
const PRES_POLL=6000;
let feedPres=new Set(), feedPresIO=null, feedPresTimer=null, presDeb=null, presBusy=false, presSent=false; const presLast={};
const presEl=k=>{ const c=[...document.querySelectorAll('#feedList .fd-card')].find(x=>x.dataset.pk===k); return c&&c.querySelector('.fd-views'); };
function presPaint(k,n){      // views: counts up as people open the post; your own post can read 0 until someone else sees it
  const el=presEl(k); if(!el) return; n=Math.max(+n||0,0); if(!String(k).startsWith(me+'_')) n=Math.max(n,1);
  const b=el.querySelector('.fd-vn'); if(b) b.textContent=compact(n); el.setAttribute('aria-label',n+(n===1?' view':' views'));
  if(presLast[k]!=null&&n>presLast[k]){ el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } presLast[k]=n;
}
async function presSync(){
  if(presBusy||!me||document.hidden) return;
  const mark=[...feedPres].slice(0,12), read=[...document.querySelectorAll('#feedList .fd-card')].map(c=>c.dataset.pk).filter(Boolean).slice(0,40);
  if(!read.length) return; presBusy=true;
  try{
    const j=await Promise.race([api('/feed/views',{mark,read}),new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),9000))]);
    Object.keys(j.counts||{}).forEach(k=>presPaint(k,j.counts[k]));
  }catch(e){ console.warn('Moments views',e&&e.message||e); }
  presBusy=false;
}
let pdT=0, pdN=0;
function presDbgTap(){ const n=Date.now(); pdN=n-pdT<1500?pdN+1:1; pdT=n; if(pdN>=5){ pdN=0; try{ const v=localStorage.getItem('hl_pdbg')==='1'; localStorage.setItem('hl_pdbg',v?'0':'1'); toast(v?'Viewer debug off':'Viewer debug on: the pill now shows the server id'); }catch{} presSoon(); } }
expose({ presDbgTap });
const presSoon=()=>{ clearTimeout(presDeb); presDeb=setTimeout(presSync,300); };
function presOn(k){ if(!k||feedPres.has(k)) return; feedPres.add(k); if(!String(k).startsWith(me+'_')) presPaint(k,presLast[k]||1); presSoon(); }
function presOff(k){ if(!k||!feedPres.has(k)) return; feedPres.delete(k); presSoon(); }
function feedPresStop(){
  const had=feedPres.size>0||presSent; feedPres=new Set(); clearInterval(feedPresTimer); feedPresTimer=null; clearTimeout(presDeb); if(feedPresIO){ feedPresIO.disconnect(); feedPresIO=null; }
  presSent=false;
}
function feedPresStart(){
  if(feedPresIO){ feedPresIO.disconnect(); feedPresIO=null; } if(!window.IntersectionObserver||!me) return;
  document.querySelectorAll('#feedList .fd-card').forEach(c=>{ const m=feedItems[+String(c.id).replace('fd-','')]; if(m) c.dataset.pk=feedKey(m); });
  feedPresIO=new IntersectionObserver(es=>es.forEach(e=>{ const k=e.target.dataset.pk; const vis=e.isIntersecting&&(e.intersectionRatio>=0.4||e.intersectionRect.height>=window.innerHeight*0.35); if(vis) presOn(k); else presOff(k); }),{threshold:[0,.1,.2,.3,.4,.5,.6,.8,1]});
  document.querySelectorAll('#feedList .fd-card').forEach(c=>feedPresIO.observe(c));
  clearInterval(feedPresTimer); feedPresTimer=setInterval(presSync,PRES_POLL); presSoon();
}
document.addEventListener('visibilitychange',()=>{ if(!document.hidden) presSoon(); });
function feedJoinLive(ownerId){ const r=feedLiveRooms.find(x=>x.hostId===ownerId); if(r) joinRoom(r.id); }
function feedAutoplay(){      // videos play by themselves while they are mostly on screen, loop, and pause when they scroll away
  if(feedIO){ feedIO.disconnect(); feedIO=null; }
  const vids=document.querySelectorAll('#feedList video'); if(!vids.length||!window.IntersectionObserver) return;
  feedIO=new IntersectionObserver(es=>es.forEach(e=>{
    const v=e.target;
    if(e.isIntersecting&&e.intersectionRatio>=0.6){
      v.muted=!feedSound; const p=v.play(); if(p&&p.catch) p.catch(()=>{ v.muted=true; v.play().catch(()=>{}); });
    } else if(!v.paused) v.pause();
  }),{threshold:[0,0.6,1]});
  vids.forEach(v=>feedIO.observe(v));
}
function feedVol(v){ const b=v.parentNode&&v.parentNode.querySelector('.fd-snd'); if(b) b.firstElementChild.className=v.muted||v.volume===0?'fa-solid fa-volume-xmark':'fa-solid fa-volume-high'; }
function feedOnlyOne(v){ document.querySelectorAll('#feedList video').forEach(o=>{ if(o!==v) o.pause(); }); }
/* ===== Moments full screen: one post at a time, swipe up for the next, down for the one before ===== */
let mffIOl=null, mffIOp=null, mffSoundOn=false, mffHinted=false, mffCurI=-1;
window.hlSpin=on=>{ const e=document.getElementById('hlSpin'); if(e) e.classList.toggle('hidden',!on); };
function mffList(){ const o=[]; feedItems.forEach((m,i)=>{ if(m.kind==='text'||m.listing) return; if(rlMode&&!rlIsReel(m)) return; if(feedFilter!=='verified'||m.verified) o.push(i); }); return o; }
function mffSlide(i){
  const m=feedItems[i], vid=m.kind==='video', owner=esc(m.ownerId);
  const cap=m.caption||(m.you?((meData.media||[]).find(x=>x&&x.id===m.id)||{}).caption:'')||'';
  const av=m.ownerPhoto?`<img src="${esc(m.ownerPhoto)}" alt="" onerror="this.remove()">`:'';
  const rdy="this.closest('.mff-s').classList.add('rdy')";
  const media=vid
    ? `<video data-src="${esc(m.url)}" playsinline loop muted preload="none" onloadeddata="${rdy}" onplaying="${rdy}" onwaiting="this.closest('.mff-s').classList.remove('rdy')"></video>`
    : `<img data-src="${esc(m.url)}" alt="" onload="${rdy}" onerror="this.closest('.mff-s').classList.add('rdy')">`;
  return `<section class="mff-s" data-i="${i}">
    <div class="mff-m" onclick="mffTap(this)" ondblclick="mffAct('like',${i},true)">${media}</div>
    <i class="hl-ring mff-ring"></i><i class="fa-solid fa-heart mff-pop"></i><span class="mff-paused"><i class="fa-solid fa-play"></i></span>${vid?'<span class="rl-prog"><i></i></span>':''}
    <div class="mff-rail">
      <button type="button" class="mff-av" onclick="mffProfile('${owner}')" aria-label="Open profile"><span>${esc(initials(m.ownerName))}</span>${av}</button>
      <button type="button" class="mff-ab b-lk" onclick="mffAct('like',${i})" aria-label="Like"><i class="fa-regular fa-heart"></i><span class="n-l">0</span></button>
      <button type="button" class="mff-ab" onclick="mffAct('comment',${i})" aria-label="Comments"><i class="fa-regular fa-comment"></i><span class="n-c">0</span></button>
      ${m.you?'':`<button type="button" class="mff-ab" onclick="mffAct('gift',${i})" aria-label="Send a gift"><i class="fa-solid fa-gift"></i><span class="n-g">0</span></button>`}
      <button type="button" class="mff-ab" onclick="mffAct('share',${i})" aria-label="Share"><i class="fa-regular fa-paper-plane"></i><span class="n-s">Share</span></button>
      <button type="button" class="mff-ab" onclick="mffAct('download',${i})" aria-label="Download"><i class="fa-solid fa-download"></i><span>Save</span></button>
      ${vid?`<button type="button" class="mff-ab b-snd" onclick="mffSnd()" aria-label="Sound"><i class="fa-solid ${mffSoundOn?'fa-volume-high':'fa-volume-xmark'}"></i></button>`:''}
    </div>
    <div class="mff-info"><b>${esc(m.you?'You':m.ownerName)}${vbadge(m,15)}</b><small>${m.at?esc(ago(m.at)):''} · ${rlIsReel(m)&&vid?'Reel · <span class="mff-vw"></span>':vid?'Video':'Photo'}</small>${cap?`<p onclick="this.classList.toggle('open')">${fmtCap(cap)}</p>`:''}</div>
  </section>`;
}
function mffLoadEl(s){ const el=s.querySelector('[data-src]'); if(!el) return; el.src=el.dataset.src; el.removeAttribute('data-src'); if(el.tagName==='VIDEO') el.preload='auto'; }
function mffObserve(){
  const sc=$('mffScroll'); if(mffIOl) mffIOl.disconnect(); if(mffIOp) mffIOp.disconnect();
  mffIOl=new IntersectionObserver(es=>es.forEach(e=>{ if(e.isIntersecting) mffLoadEl(e.target); }),{root:sc,rootMargin:'100% 0px 100% 0px'});     // this one and its neighbours load ahead of time
  mffIOp=new IntersectionObserver(es=>es.forEach(e=>{
    const s=e.target, v=s.querySelector('video');
    if(e.isIntersecting&&e.intersectionRatio>=.6){
      mffCurI=+s.dataset.i; try{ rlLiveSet(); }catch{} const list=mffList(), pos=list.indexOf(mffCurI), m=feedItems[mffCurI];
      if(m){ $('mffWho').textContent=(m.you?'You':m.ownerName)+(pos>=0?'  ·  '+(pos+1)+' / '+list.length:''); }
      if(v){ mffLoadEl(s); v.muted=!mffSoundOn; s.classList.remove('pz'); const p=v.play(); if(p&&p.catch) p.catch(()=>{ v.muted=true; v.play().catch(()=>{}); }); }
    } else if(v){ v.pause(); }
  }),{root:sc,threshold:[0,.6,1]});
  sc.querySelectorAll('.mff-s').forEach(s=>{ mffIOl.observe(s); mffIOp.observe(s); });
}
function mffStop(){ try{ rlLiveStop(); }catch{} rlMode=false; if(mffIOl){ mffIOl.disconnect(); mffIOl=null; } if(mffIOp){ mffIOp.disconnect(); mffIOp=null; }
  const sc=document.getElementById('mffScroll'); if(sc){ sc.querySelectorAll('video').forEach(v=>{ try{ v.pause(); v.removeAttribute('src'); v.load(); }catch{} }); sc.innerHTML=''; } mffCurI=-1; }
function mffOpen(i){
  const list=mffList(); if(!list.length) return; if(!list.includes(i)) i=list[0];
  document.querySelectorAll('#feedList video').forEach(v=>{ try{ v.pause(); }catch{} });
  const box=$('mfFull'), sc=$('mffScroll');
  sc.innerHTML=list.map(mffSlide).join('')+'<section class="mff-s mff-end"><i class="fa-solid fa-circle-check"></i><h3>You’re all caught up</h3><button type="button" onclick="mffRefresh()">Refresh Spotlight</button></section>';
  box.classList.remove('hidden'); box.classList.add('flex');
  const t=sc.querySelector(`.mff-s[data-i="${i}"]`)||sc.firstElementChild; sc.scrollTop=t.offsetTop;
  mffObserve(); mffPaint();
  if(!mffHinted){ mffHinted=true; toast('Swipe up or down for the next post'); }
}
function mffOpenFirst(){ const l=mffList(); if(!l.length){ if(!feedItems.length) return feedLoad(true).then(()=>{ const x=mffList(); if(x.length) mffOpen(x[0]); }); return toast('Nothing to show yet'); } mffOpen(l[0]); }
function mffClose(){ const b=$('mfFull'); b.classList.add('hidden'); b.classList.remove('flex'); mffStop(); }
(function(){ const b=document.getElementById('mfFull'); if(!b) return;       // the phone's back button hides it through closeModal: stop the videos then too
  new MutationObserver(()=>{ if(b.classList.contains('hidden')) mffStop(); }).observe(b,{attributes:true,attributeFilter:['class']}); })();
function mffPaint(){
  try{ rlCounts(); }catch{}
  const sc=document.getElementById('mffScroll'); if(!sc) return;
  sc.querySelectorAll('.mff-s[data-i]').forEach(s=>{ const m=feedItems[+s.dataset.i]; if(!m) return; const k=feedKey(m), c=mfCounts[k]||{}, on=!!feedLiked[k];
    const set=(q,v)=>{ const e=s.querySelector(q); if(e) e.textContent=v; }; set('.n-l',c.likeCount||0); set('.n-c',c.commentCount||0); set('.n-g',c.giftCount||0); set('.n-s',c.shareCount?compact(c.shareCount):'Share');
    const b=s.querySelector('.b-lk'); if(b){ b.classList.toggle('on',on); b.firstElementChild.className=on?'fa-solid fa-heart':'fa-regular fa-heart'; } });
}
function mffTap(el){ const s=el.closest('.mff-s'), v=s.querySelector('video'); if(!v) return; if(v.paused){ v.play().catch(()=>{}); s.classList.remove('pz'); } else { v.pause(); s.classList.add('pz'); } }
function mffSnd(){ mffSoundOn=!mffSoundOn; feedSound=mffSoundOn;
  document.querySelectorAll('#mfFull .b-snd i').forEach(i=>{ i.className='fa-solid '+(mffSoundOn?'fa-volume-high':'fa-volume-xmark'); });
  const s=document.querySelector(`#mfFull .mff-s[data-i="${mffCurI}"]`), v=s&&s.querySelector('video'); if(v){ v.muted=!mffSoundOn; if(v.paused) v.play().catch(()=>{}); } }
async function mffAct(kind,i,dbl){
  if(kind==='like'&&dbl){ const s=document.querySelector(`#mfFull .mff-s[data-i="${i}"]`), p=s&&s.querySelector('.mff-pop'); if(p){ p.classList.remove('go'); void p.offsetWidth; p.classList.add('go'); } }
  try{ await window.feedAct(kind,i,dbl); }catch(e){ toast((e&&e.message)||'Something went wrong'); }
  mffPaint();
}
function mffProfile(id){ mffClose(); setTimeout(()=>{ try{ window.openProfile(id); }catch{} },60); }
async function mffRefresh(){ window.hlSpin(true); try{ await feedLoad(true); }catch{} window.hlSpin(false); const l=mffList(); if(!l.length){ mffClose(); return; } mffOpen(l[0]); }
/* ===== Reels =====
   A reel is a normal video in users/{me}.media with reel:true and dur (seconds). It is liked, commented on, gifted and counted exactly like every
   other Spotlight post (/media/like, /media/comment, mediaFeed counts), so nothing here is a second system. Added on top of that:
   the Reels strip under the Marketplace, a Reel tab in the "+" sheet (Spotlight and Profile), reel-only full screen, live "watching" count
   (/feed/watch), views (/feed/views) and a live share count (/media/share). */
var rlMode=false, rlFile=null, rlDurS=0, rlLiveT=null, rlLiveKey='', rlLiveBusy=false;
const RL_MB=100, RL_SEC=180, RL_PICK_MB=300;      // 3 minutes; 100 MB after compression; up to 300 MB picked
const rlIsReel=m=>!!(m&&m.reel&&m.kind==='video');      // only videos posted with the reel uploader
const rlPoster=u=>String(u).replace('/video/upload/','/video/upload/so_0,w_360,h_640,c_fill,g_auto,f_jpg/').replace(/\.[A-Za-z0-9]+$/,'.jpg');
const rlClock=s=>{ s=Math.max(0,Math.round(+s||0)); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
function pcdROn(){ const p=$('pcdPanR'); return !!(p&&p.classList.contains('on')); }
function rlIdx(){ const o=[]; feedItems.forEach((m,i)=>{ if(rlIsReel(m)&&(feedFilter!=='verified'||m.verified)) o.push(i); }); return o; }
function rlPaint(){
  const w=$('rlStrip'), t=$('rlTrack'); if(!w||!t) return;
  w.hidden=false;
  const mk=`<button type="button" class="rl-card rl-new" onclick="rlCompose()" aria-label="Create a reel"><i class="fa-solid fa-plus" aria-hidden="true"></i><b>Create a reel</b><small>Up to 3 minutes</small></button>`;
  t.innerHTML=mk+rlIdx().map(i=>{ const m=feedItems[i], k=feedKey(m), who=m.you?'You':m.ownerName;
    return `<button type="button" class="rl-card" onclick="rlOpen(${i})" aria-label="Watch the reel by ${esc(who)}"><img src="${esc(rlPoster(m.url))}" alt="" loading="lazy" onerror="this.remove()"><span class="rl-sh"></span>${m.dur?`<span class="rl-d">${rlClock(m.dur)}</span>`:''}<span class="rl-who"><img class="rl-av" src="${esc(m.ownerPhoto||fbPhoto(m.ownerName))}" alt="" onerror="this.remove()"><b>${esc(who)}</b></span><span class="rl-lk" data-k="${esc(k)}"><i class="fa-solid fa-heart" aria-hidden="true"></i><em>0</em></span></button>`; }).join('');
  rlCounts();
}
function rlCounts(){ document.querySelectorAll('#rlTrack .rl-lk').forEach(e=>{ const c=mfCounts[e.dataset.k]||{}; e.lastElementChild.textContent=compact(c.likeCount||0); }); }
function rlOpen(i){ rlMode=true; mffOpen(i); const b=$('mfFull'); if(b&&b.classList.contains('hidden')) rlMode=false; }
function rlOpenAll(){ const l=rlIdx(); if(!l.length) return rlCompose(); rlOpen(l[0]); }
function rlCompose(){ pcdSet(true,null); pcdTab('R'); }
/* live numbers for the reel on screen: people watching right now, total views. Polled while the full screen is open, stopped when it closes. */
function rlLiveSet(){
  const pill=$('mffLive'), m=feedItems[mffCurI]; if(!pill) return;
  if(!rlMode||!rlIsReel(m)){ rlLiveStop(); return; }
  const k=feedKey(m); if(k===rlLiveKey&&rlLiveT) return;
  rlLiveKey=k; rlLiveBusy=false; pill.hidden=false; pill.innerHTML='<i class="rl-dot"></i><span>Live</span>';
  rlLiveTick(); clearInterval(rlLiveT); rlLiveT=setInterval(rlLiveTick,6000);
}
function rlLiveStop(){
  const had=!!rlLiveKey; clearInterval(rlLiveT); rlLiveT=null; rlLiveKey=''; rlLiveBusy=false;
  const p=$('mffLive'); if(p) p.hidden=true;
  if(had) api('/feed/watch',{keys:[]}).catch(()=>{});      // tells the server this phone stopped watching
}
async function rlLiveTick(){
  if(rlLiveBusy||!rlLiveKey||document.hidden) return; rlLiveBusy=true; const k=rlLiveKey;
  try{
    const [w,v]=await Promise.all([api('/feed/watch',{keys:[k]}),api('/feed/views',{mark:[k],read:[k]})]);
    if(k!==rlLiveKey) return;
    const n=Math.max(+((w&&w.counts)||{})[k]||0,0), vw=Math.max(+((v&&v.counts)||{})[k]||0,0), p=$('mffLive');
    if(p) p.innerHTML='<i class="rl-dot"></i><span>'+(n>0?compact(n)+' watching':'Live')+'</span>';
    const s=document.querySelector(`#mfFull .mff-s[data-i="${mffCurI}"] .mff-vw`); if(s) s.textContent=compact(vw)+(vw===1?' view':' views');
  }catch(e){ console.warn('Reel live numbers',e&&e.message||e); }
  finally{ rlLiveBusy=false; }
}
/* v-sitelink: a share link on OUR site (/v/video/... or /v/image/...), never the raw res.cloudinary.com address */
function siteMediaLink(url,kind){
  try{
    const m=String(url||'').match(/^https:\/\/res\.cloudinary\.com\/[^/]+\/(video|image)\/upload\/(?:[^/]+\/)*?(?:v\d+\/)?(flc-[^?#]+)/); if(!m) return '';
    const base=/^https?:$/.test(location.protocol)?location.origin:((typeof FLC_LOCAL!=='undefined'&&FLC_LOCAL&&typeof API_BASE!=='undefined'&&API_BASE)||''); if(!base) return '';
    return base.replace(/\/+$/,'')+'/v/'+m[1]+'/'+m[2].split('/').map(encodeURIComponent).join('/');
  }catch(e){ return ''; }
}
/* v-sharefile: download the WHOLE photo/video first, then hand the real file to the phone's share sheet (like TikTok). Returns true when handled, false when the caller should share the link instead. */
async function shareMediaFile(url,kind,caption){
  if(!navigator.share||!navigator.canShare||!/^https:\/\//.test(url||'')) return false;
  const isVid=kind==='video', LIM=isVid?110e6:25e6;
  try{
    toast(isVid?'Downloading video… 0%':'Preparing…');
    const r=await fetch(url); if(!r.ok){ console.warn('shareMediaFile http',r.status); return false; }
    const len=+r.headers.get('content-length')||0; if(len&&len>LIM){ try{ r.body&&r.body.cancel(); }catch(_){} return false; }
    let ct=(r.headers.get('content-type')||'').toLowerCase().split(';')[0], b;
    if(r.body&&r.body.getReader){ const rd=r.body.getReader(), parts=[]; let got=0, shown=-1;
      for(;;){ const {done,value}=await rd.read(); if(done) break; parts.push(value); got+=value.length; if(got>LIM) return false;
        if(isVid&&len){ const pc=Math.floor(got*100/len/10)*10; if(pc!==shown){ shown=pc; toast('Downloading video… '+pc+'%'); } } }
      b=new Blob(parts,{type:ct}); }
    else b=await r.blob();
    const type=isVid?(/^video\//.test(ct)?ct:'video/mp4'):(/^image\//.test(ct)?ct:'image/jpeg');
    const ext={'video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm','image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'}[type]||(isVid?'mp4':'jpg');
    const f=new File([b],(isVid?'heart-link-video.':'heart-link-photo.')+ext,{type});
    if(!navigator.canShare({files:[f]})){ console.warn('shareMediaFile: phone cannot share this file',f.type,f.size); return false; }
    const link=siteMediaLink(url,kind)||'', txt=[caption?String(caption).slice(0,500):'',link].filter(Boolean).join('\n'), data={files:[f],...(txt?{text:txt}:{})}, go=()=>navigator.share(data);      // caption + our site link: the link is tappable in the other app
    try{ await go(); return true; }
    catch(e){ if(e&&e.name==='AbortError') return true;
      if(e&&e.name==='NotAllowedError'){ openSheet(isVid?'Video ready to share':'Photo ready to share',[{icon:'fa-solid fa-arrow-up-from-bracket',label:isVid?'Share video':'Share photo',fn:async()=>{ try{ await go(); }catch(e2){ if(!(e2&&e2.name==='AbortError')) toast('Could not share. Try again.'); } }}]); return true; }
      return false; }
  }catch(e){ if(e&&e.name==='AbortError') return true; console.warn('shareMediaFile',e); return false; }
}
function rlShared(m){ try{ api('/media/share',{ownerId:m.ownerId,mediaId:m.id}).catch(()=>{}); }catch{} }
(function(){ const sc=document.getElementById('mffScroll'); if(!sc) return;      // thin progress line along the bottom of each video
  sc.addEventListener('timeupdate',e=>{ const v=e.target; if(!v||v.tagName!=='VIDEO'||!v.duration) return; const s=v.closest('.mff-s'), b=s&&s.querySelector('.rl-prog i'); if(b) b.style.width=(v.currentTime/v.duration*100)+'%'; },true); })();
/* upload: Reel tab of the "+" sheet */
function rlReset(){
  const p=$('rlPrev'); if(p){ if(p.dataset.u) URL.revokeObjectURL(p.dataset.u); p.innerHTML=''; p.dataset.u=''; p.classList.add('hidden'); }
  const d=$('rlDrop'); if(d) d.classList.remove('hidden'); const c=$('rlCap'); if(c) c.value=''; const f=$('rlFile'); if(f) f.value='';
  rlFile=null; rlDurS=0; try{ pcmSync(); }catch{}
}
function rlPick(inp){
  const f=inp.files&&inp.files[0]; inp.value=''; if(!f) return;
  if(!f.type.startsWith('video')) return toast('Choose a video for your reel.');
  if(f.size>RL_PICK_MB*1048576) return toast('That video is too large. Keep it under '+RL_PICK_MB+' MB.');
  const u=URL.createObjectURL(f), v=document.createElement('video'); v.preload='metadata';
  v.onloadedmetadata=()=>{
    const d=v.duration||0; if(d>RL_SEC+1){ URL.revokeObjectURL(u); return toast('That video is too long. Keep reels under 3 minutes.'); }
    rlReset(); rlFile=f; rlDurS=Math.round(d); const p=$('rlPrev'); p.dataset.u=u;
    p.innerHTML=`<video src="${u}#t=0.5" muted playsinline loop preload="metadata"></video><button type="button" onclick="rlReset()" aria-label="Remove video"><i class="fa-solid fa-xmark"></i></button><span class="rl-pd">${rlClock(d)}</span>`;
    p.classList.remove('hidden'); $('rlDrop').classList.add('hidden'); pcmSync();
  };
  v.onerror=()=>{ URL.revokeObjectURL(u); toast('That video cannot be read. Try an MP4.'); }; v.src=u;
}
async function rlPublish(){
  if(pcmBusy||!rlFile) return;
  if(!CLOUDINARY.cloudName) return void window.fcAlert('Set CLOUDINARY.cloudName and uploadPreset in the config.');
  pcmBusy=true; pcmSync(); const go=$('pcmGo'), bar=$('rlBar'), cap=$('rlCap').value.trim().slice(0,2000); go.textContent='Posting…'; bar.classList.remove('hidden'); bar.firstElementChild.style.width='3%';
  try{
    const ff=await hlEnhanceVideo(rlFile,hlBeautyLevel(),pc=>{ bar.firstElementChild.style.width=Math.max(3,pc/2)+'%'; go.textContent='Compressing '+pc+'%'; },true);
    if(ff.size>RL_MB*1048576) throw new Error('That video is still too large after compression. Keep it under '+RL_MB+' MB.');
    go.textContent='Posting…';
    const r=await cloudXHR(ff,'video',p=>{ bar.firstElementChild.style.width=Math.max(50,50+p/2)+'%'; });
    const base={kind:'video',url:r.secure_url,id:r.public_id,...(cap?{caption:cap}:{})}; let tagged=true;
    try{ await updateDoc(doc(db,'users',me),{media:arrayUnion({...base,reel:true,...(rlDurS?{dur:rlDurS}:{})})}); }
    catch(e){ tagged=false; console.warn('Reel tag refused by the database:',e&&e.code,e&&e.message); await updateDoc(doc(db,'users',me),{media:arrayUnion(base)}); }      // if the database refuses the extra fields, the video still goes out as a normal post
    toast(tagged?'Reel posted':'Posted to Spotlight as a video'); rlReset(); pcdTab('W'); pcdSet(false); feedAt=0; try{ feedLoad(true); }catch{}
  }catch(e){ toast((e&&e.message||'Could not post. Try again.').replace('Firebase: ','')); }
  pcmBusy=false; go.textContent='Publish'; bar.classList.add('hidden'); pcmSync();
}
expose({ rlOpen, rlOpenAll, rlCompose, rlPick, rlReset, rlPublish });
expose({
  mffOpen, mffOpenFirst, mffClose, mffAct, mffSnd, mffTap, mffRefresh, mffProfile,
  feedLoad, feedOnlyOne, feedVol, feedJoinLive, feedCapToggle, feedCapTap,
  feedSnd(b){ const v=b.parentNode.querySelector('video'); if(!v) return; v.muted=!v.muted; feedSound=!v.muted; if(!v.muted&&v.paused) v.play().catch(()=>{}); },
  feedFilterSet(f){ feedFilter=f; feedPaint(1); },
  async feedAct(kind,i,dbl){
    const m=feedItems[i]; if(!m) return; const k=feedKey(m);
    if(kind==='like'){
      if(!hasMyPhoto()){ gateSkippedFor=null; show('photoGate'); return toast('Add a photo first to like or comment.'); }
      if(dbl){ const p=$('fdp-'+i); p.classList.remove('go'); void p.offsetWidth; p.classList.add('go'); if(feedLiked[k]) return; }
      const was=!!feedLiked[k]; feedLiked[k]=!was; feedPaintCounts();
      try{ const r=await api('/media/like',{ownerId:m.ownerId,mediaId:m.id}); if(r&&typeof r.liked==='boolean') feedLiked[k]=r.liked; }
      catch(e){ feedLiked[k]=was; toast(e.message); }
      feedPaintCounts();
    }
    else if(kind==='comment'){ lbList=[m.kind==='text'?{kind:'text',url:'',id:m.id,text:m.caption}:{kind:m.kind,url:m.url,id:m.id}]; lbMine=m.ownerId===me; lbOwner=m.ownerId; lbIdx=0; lbShow(); show('lightbox'); setTimeout(()=>window.mfToggleCm(true),60); }
    else if(kind==='gift'){ if(m.you) return; lbList=[m.kind==='text'?{kind:'text',url:'',id:m.id,text:m.caption}:{kind:m.kind,url:m.url,id:m.id}]; lbMine=false; lbOwner=m.ownerId; lbIdx=0; lbShow(); show('lightbox'); setTimeout(()=>window.mfGift(),60); }
    else if(kind==='share'){
      if(m.kind==='text'){ const t=(m.caption||'').slice(0,500); try{ if(navigator.share) await navigator.share({title:'Heart Link',text:t}); else throw 0; }catch(e){ if(!(e&&e.name==='AbortError')){ try{ await navigator.clipboard.writeText(t); toast('Text copied'); }catch{} } } return; }
      const title=`${m.you?'My':m.ownerName+'’s'} ${m.kind==='video'?'video':'photo'} on Heart Link`;
      if(await shareMediaFile(m.url,m.kind,m.caption||title)){ rlShared(m); return; }      // the real downloaded video/photo goes to the share sheet; the link is only the fallback below
      const surl=siteMediaLink(m.url,m.kind)||m.url;      // our own site link, not the Cloudinary address
      try{ if(navigator.share) { await navigator.share({title,text:title,url:surl}); rlShared(m); } else throw 0; }
      catch(e){ if(!(e&&e.name==='AbortError')){ try{ await navigator.clipboard.writeText(surl); toast('Link copied'); rlShared(m); }catch{ window.fcCopy(surl,'Copy this link'); } } }
    }
    else if(kind==='copylink'){ if(m.kind==='text'||!m.url) return; toast(await copyText(siteMediaLink(m.url,m.kind)||m.url)?'Link copied':'Could not copy the link.'); }
    else if(kind==='download'){
      if(m.kind==='text'){ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([m.caption||''],{type:'text/plain'})); a.download='heart-link-post.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),2000); toast('Saved as a text file'); return; }
      const url=m.url.includes('/upload/')?m.url.replace('/upload/','/upload/fl_attachment/'):m.url;
      const a=document.createElement('a'); a.href=url; a.download=''; a.rel='noopener'; document.body.appendChild(a); a.click(); a.remove(); toast('Download started');
    }
  }
});
function nCopy(n){
  const name = n.fromName || userMap[n.from]?.name || 'Someone';
  const b = { view:'viewed your profile', like:'is interested in you. Like them back to match!', match:'It’s a match! Say hello',
    message: n.text || 'sent you a message', gift:`sent you ${n.text || 'a gift'}`, tip:`tipped you ${n.text || ''}`,
    call:`Missed ${n.text === 'video' ? 'video' : 'voice'} call`, follow:'started following you', live: n.text || 'is live now', status: n.text || 'viewed your status' }[n.type] || 'did something';
  return { name, body: b };
}
const nPhoto = n => { const u = userMap[n.from]; return u ? firstPhoto(u) : (n.icon || fbPhoto(n.fromName)); };
// Senders who are not in the nearby/deck lists (so we have no photo for them yet): load their profile once, then repaint.
const nSenderAsked = new Set();
function nLoadSenders(list){
  const need = [...new Set(list.map(n => n.from))].filter(id => id && !userMap[id] && !nSenderAsked.has(id));
  if (!need.length) return;
  need.forEach(id => nSenderAsked.add(id));
  Promise.all(need.map(id => getDoc(doc(db,'users',id)).then(s => { if (s.exists()) userMap[id] = { id, ...s.data() }; }).catch(() => {})))
    .then(() => renderAlerts());
}

/* receiving */
function watchNotifs(){
  nUnsub && nUnsub(); loadPrefs(); nFirst = true;
  delivUnsub && delivUnsub(); delivUnsub = onSnapshot(query(collection(db,'matches'), where('members','array-contains',me)), snap => markDelivered(snap.docs), () => {});   // delivery ticks work from any tab
  if ('Notification' in window && Notification.permission === 'granted' && !nprefs.off) pushRegister().then(() => { nprefs.browser = true; nprefs.push = true; savePrefs(); }).catch(e => { nprefs.push = false; console.warn('push', e.message || e); });
  nUnsub = onSnapshot(query(collection(db,'notifications'), where('to','==',me)), snap => {
    nItems = snap.docs.map(d => ({ id:d.id, ...d.data() }));
    try{ paintMatches(); }catch{}
    if (!nFirst) snap.docChanges().forEach(ch => {
      if (ch.type === 'removed') return;
      const n = { id:ch.doc.id, ...ch.doc.data() }, t = n.createdAt?.toMillis?.();
      if (!n.read && (!t || Date.now() - t < 30000)) incomingN(n);
    });
    if (nFirst) pruneOld();
    nFirst = false; paintBadges(); openPendingNf();
    if (!$('tab-alerts').classList.contains('hidden')) renderAlerts();
  }, e => console.warn('notifications listener', e));
}
function pruneOld(){                                  // tidy: read items older than 30 days
  const cutoff = Date.now() - 30*864e5;
  nItems.filter(n => n.read && nMs(n) < cutoff).slice(0, 50).forEach(n => deleteDoc(doc(db,'notifications',n.id)).catch(()=>{}));
}
function incomingN(n){
  if (!visibleN(n)) return;
  if (n.type==='message' && pvOf(meData).dnd && pvStrSet.has(n.from)) return;      // do not disturb: strangers stay quiet
  if (n.type === 'message' && conv && conv.type === 'chat' && conv.oid === n.from && !$('convView').classList.contains('hidden')) { markRead([n.id]); return; }
  banner(n);
  if (nprefs.sound) ping();
  try{ navigator.vibrate && navigator.vibrate(40); }catch{}
  if (nprefs.browser && !nprefs.push && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    const c = nCopy(n); try{ new Notification(c.name, { body: c.body, icon: nPhoto(n), tag: n.id }); }catch{}
  }
}
function ping(){
  try{
    actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.setValueAtTime(1320, t + .09);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .3);
    o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + .32);
  }catch{}
}
function banner(n){
  document.querySelector('.nf-banner')?.remove(); clearTimeout(bannerT);
  const c = nCopy(n), el = document.createElement('div'); el.className = 'nf-banner';
  el.innerHTML = `<img src="${esc(nPhoto(n))}" alt=""><div style="min-width:0;flex:1"><b>${esc(c.name)}</b><span>${rich(c.body)}</span></div><i class="fa-solid ${nfOf(n.type).icon}" style="color:${nfOf(n.type).tone}"></i>`;
  el.onclick = () => { el.remove(); window.alOpen(n.id); };
  $('app').appendChild(el);
  bannerT = setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 5000);
}
function markRead(ids){
  ids = ids.filter(id => nItems.find(n => n.id === id && !n.read)); if (!ids.length) return;
  ids.forEach(id => { const n = nItems.find(x => x.id === id); if (n) n.read = true; });
  paintBadges(); if (!$('tab-alerts').classList.contains('hidden')) renderAlerts();
  ids.forEach(id => updateDoc(doc(db,'notifications',id), { read:true }).catch(()=>{}));
}
const markMsgRead = oid => markRead(nItems.filter(n => n.type === 'message' && n.from === oid && !n.read).map(n => n.id));
function setBadge(id, n){ if(id==='bellBadge') setBadge('pBellBadge', n); const e = $(id); if (!e) return; e.textContent = n > 99 ? '99+' : n; e.classList.toggle('hidden', !n); }
function paintBadges(){
  const un = nItems.filter(n => !n.read && visibleN(n));
  setBadge('bellBadge', un.length);
  setBadge('navChatBadge', new Set(un.filter(n => n.type === 'message').map(n => n.from)).size);
  document.title = (un.length ? `(${un.length > 99 ? '99+' : un.length}) ` : '') + BASE_TITLE;
}

/* ---------- PUSH (alerts while the app is closed; needs firebase-messaging-sw.js next to this page) ---------- */
const PT_KEY = 'flc_push_token';
let fcm = null, pendingNf = new URLSearchParams(location.search).get('nf');
async function pushSupported(){ try{ return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && await fcmSupported(); }catch{ return false; } }
async function pushRegister(fresh){
  if (!VAPID_KEY) throw new Error('VAPID_KEY_MISSING');
  if (!await pushSupported()) throw new Error('PUSH_UNSUPPORTED');
  if (Notification.permission !== 'granted') throw new Error('PERMISSION_DENIED');
  const reg = await navigator.serviceWorker.register('firebase-messaging-sw.js?v='+(window.FLC_BUILD||'1'));
  fcm = fcm || getMessaging(app);
  const opts = { vapidKey: VAPID_KEY, serviceWorkerRegistration: reg };
  let token = await getToken(fcm, opts);
  if (fresh) {      // the saved token is dead: drop it here and on the server, then ask Firebase for a new one
    if (token) await api('/push/unregister', { token }).catch(()=>{});
    await deleteToken(fcm);
    token = await getToken(fcm, opts);
  }
  if (!token) throw new Error('NO_TOKEN');
  await api('/push/register', { token, mute: nprefs.mute });
  try{ localStorage.setItem(PT_KEY, token); }catch{}
}
async function pushUnregister(){
  let t = null; try{ t = localStorage.getItem(PT_KEY); }catch{}
  if (t) await api('/push/unregister', { token:t }).catch(()=>{});
  try{ localStorage.removeItem(PT_KEY); }catch{}
  try{ fcm = fcm || getMessaging(app); await deleteToken(fcm); }catch{}
}
function pushSyncMute(){ let t = null; try{ t = localStorage.getItem(PT_KEY); }catch{} if (t && nprefs.push) api('/push/register', { token:t, mute:nprefs.mute }).catch(()=>{}); }
function openPendingNf(){
  if (!pendingNf) return; const id = pendingNf; pendingNf = null;
  try{ history.replaceState(null, '', location.pathname); }catch{}
  setTimeout(() => { if (nItems.find(n => n.id === id)) window.alOpen(id); }, 0);
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => {   // tapped a notification while the app was already open
  if (!e.data || e.data.type !== 'flc-open' || !e.data.nid) return;
  let tries = 0; const go = () => { if (nItems.find(n => n.id === e.data.nid)) window.alOpen(e.data.nid); else if (tries++ < 6) setTimeout(go, 500); }; go();
});

/* the Alerts tab */
function dayLabel(t){
  const d0 = new Date(); d0.setHours(0,0,0,0);
  const day = 864e5, diff = d0.getTime() - t;
  return t >= d0.getTime() ? 'Today' : diff <= day ? 'Yesterday' : diff < 7*day ? 'This week' : 'Earlier';
}
function renderJoined(){
  const a = allUsers.filter(isNew).slice(0, 12);
  const el = $('alJoined'); el.classList.toggle('hidden', !a.length);
  el.innerHTML = a.length ? `<h4>Just joined near you</h4><div class="al-strip">${a.map(u => `<button onclick="openProfile('${esc(u.id)}')"><img src="${esc(firstPhoto(u))}" alt=""><span>${esc((u.name||'').split(' ')[0])}</span></button>`).join('')}</div>` : '';
}
function renderAlerts(){
  renderJoined();
  const vis = nItems.filter(visibleN), unread = vis.filter(n => !n.read);
  const chip = (k, label) => { const c = k === 'all' ? unread.length : unread.filter(n => NF_GROUPS[k].includes(n.type)).length;
    return `<button class="al-chip ${nFilter===k?'on':''}" onclick="alFilter('${k}')">${label}${c?`<em>${c}</em>`:''}</button>`; };
  $('alChips').innerHTML = chip('all','All') + Object.keys(NF_GROUPS).filter(k => !nprefs.mute[k]).map(k => chip(k, NF_LABEL[k])).join('');
  $('alSub').textContent = unread.length ? `${unread.length} new ${unread.length===1?'alert':'alerts'}` : 'You’re all caught up';
  const items = vis.filter(n => nFilter === 'all' || NF_GROUPS[nFilter].includes(n.type)).sort((a,b) => nMs(b) - nMs(a)).slice(0, 100);
  nLoadSenders(items);
  let last = '', html = '';
  if (nFilter === 'all' && vis.length) {          // activity breakdown across every category
    const tiles = Object.keys(NF_GROUPS).filter(k => !nprefs.mute[k]).map(k => {
      const all = vis.filter(n => NF_GROUPS[k].includes(n.type)).length, nw = unread.filter(n => NF_GROUPS[k].includes(n.type)).length, g = NF_GI[k] || ['fa-bell','#64748b'];
      return all ? `<button type="button" class="al-tile" onclick="alFilter('${k}')"><span class="ic" style="background:${g[1]}"><i class="fa-solid ${g[0]}"></i></span><span class="tx"><b>${all}</b><small>${NF_LABEL[k]}</small></span>${nw?`<em>${nw} new</em>`:''}</button>` : '';
    }).join('');
    if (tiles) html += `<div class="al-brk"><div class="al-brk-h"><b>Activity breakdown</b><span>${vis.length} total · ${unread.length} new</span></div><div class="al-brk-g">${tiles}</div></div>`;
  }
  items.forEach(n => {
    const lab = dayLabel(nMs(n)); if (lab !== last) { html += `<div class="al-day">${lab}</div>`; last = lab; }
    const c = nCopy(n), f = nfOf(n.type);
    html += `<div class="al-row ${n.read?'':'is-new'}" onclick="alOpen('${n.id}')">
      <div class="al-av"><img src="${esc(nPhoto(n))}" alt=""><span class="al-ico" style="background:${f.tone}"><i class="fa-solid ${f.icon}"></i></span></div>
      <div class="al-body"><b>${esc(c.name)}</b><p>${rich(c.body)}</p><time>${ago(nMs(n))}</time></div>
      <button class="al-act" onclick="event.stopPropagation();alOpen('${n.id}')">${f.act}</button>
      <button class="al-x" onclick="event.stopPropagation();alDel('${n.id}')" aria-label="Dismiss"><i class="fa-solid fa-xmark"></i></button></div>`;
  });
  $('alList').innerHTML = html || `<div class="al-empty"><i class="fa-regular fa-bell"></i><b>No alerts yet</b>Likes, profile views, messages and gifts will show up here.</div>`;
}
/* friendly ask for permission (once a week at most) so people do not have to find the switch in Settings */
function pushNudge(){
  try{
    if(!me||!('Notification' in window)||Notification.permission!=='default'||nprefs.off||document.getElementById('hlPushAsk')) return;
    if(Date.now()-(+localStorage.getItem('hl_push_asked')||0)<7*864e5) return;
    localStorage.setItem('hl_push_asked',String(Date.now()));
  }catch{ return; }
  const w=document.createElement('div'); w.id='hlPushAsk'; w.className='hl-ms';
  w.innerHTML='<div class="hl-ms-b" role="dialog" aria-modal="true" aria-label="Turn on notifications"><h3>Never miss a message</h3><p>Get alerts on your phone for messages, calls and new followers, even when Heart Link is closed.</p><button type="button" class="hl-ms-o on" data-p="1"><b>Turn on notifications</b><small>Your phone will ask you to tap Allow.</small></button><button type="button" class="hl-ms-l" data-p="0">Not now</button></div>';
  document.body.appendChild(w);
  w.addEventListener('click',e=>{ const b=e.target.closest('[data-p]'); if(!b){ if(e.target===w) w.remove(); return; } w.remove(); if(b.dataset.p==='1') window.enableBrowserN(true); });
}
function renderPrefs(){
  const sw = (label, on, fn) => `<label class="nb-switch"><span>${label}</span><input type="checkbox" ${on?'checked':''} onchange="${fn}"></label>`;
  const canBrowser = 'Notification' in window;
  $('prefBody').innerHTML =
    `<div class="pref-sec">How you’re notified</div>` +
    sw('Sound', nprefs.sound, "toggleNPref('sound')") +
    (canBrowser ? sw(`Alerts when the app is closed${Notification.permission==='denied'?' (blocked in browser settings)':''}`, nprefs.browser && Notification.permission==='granted', "enableBrowserN(this.checked)") : '') +
    (canBrowser && Notification.permission==='denied' ? `<p class="pref-help">Alerts are blocked. Open your phone’s Settings, find Heart Link (or your browser), open Notifications and allow them. Then come back and turn this on.</p>` : '') +
    (canBrowser ? `<button type="button" class="pref-test" onclick="sendTestPush()"><i class="fa-regular fa-bell"></i> Send me a test notification</button>` : '') +
    `<div class="pref-sec">What you’re notified about</div>` +
    Object.keys(NF_GROUPS).filter(k=>!(isSocial()&&(k==='likes'||k==='views'))).map(k => sw(NF_LABEL[k], !nprefs.mute[k], `toggleNMute('${k}')`)).join('');
}
expose({
  alFilter(k){ nFilter = k; renderAlerts(); },
  alMarkAll(){ markRead(nItems.filter(n => !n.read).map(n => n.id)); toast('All caught up.'); },
  alDel(id){ nItems = nItems.filter(n => n.id !== id); paintBadges(); renderAlerts(); deleteDoc(doc(db,'notifications',id)).catch(()=>{}); },
  async alClear(){
    if (!nItems.length) return closeModal('alertPrefs');
    if (!await ask({ title:'Clear all alerts?', text:'This removes every alert from your list.', ok:'Clear all' })) return;
    const ids = nItems.map(n => n.id); nItems = []; paintBadges(); renderAlerts(); closeModal('alertPrefs');
    ids.forEach(id => deleteDoc(doc(db,'notifications',id)).catch(()=>{}));
  },
  alOpen(id){
    const n = nItems.find(x => x.id === id); if (!n) return; markRead([id]);
    if (n.type === 'live') return window.joinRoom(String(n.id).split('_')[1]);
    if (n.type === 'status') { const post = String(n.id).startsWith('statuspost_'); window.switchTab('chats'); stLoad(true); return setTimeout(() => post ? window.stOpen(n.from) : window.stOpenMine(), 900); }   // a friend's new status opens theirs; views, reactions and replies open yours
    if (n.type === 'mention') {      // open the photo (comments open) or the status where I was tagged
      const mt = n.meta || {};
      if ((mt.k === 'hub' || mt.k === 'hubg') && window.HLHub) return window.HLHub(mt);
      if (mt.k === 'room' && mt.id) return window.joinRoom(mt.id);
      if (mt.k === 'status' && mt.owner) { window.switchTab('chats'); stLoad(true); return setTimeout(() => mt.owner === me ? window.stOpenMine() : window.stOpen(mt.owner), 900); }
      if (mt.k === 'feed') return window.switchTab('feed');
      if (mt.k === 'media' && mt.owner && mt.media) {
        const u = userMap[mt.owner] || allUsers.find(x => x.id === mt.owner), list = u ? pvMedia(u) : [], j = list.findIndex(m => m && m.id === mt.media);
        if (u && j > -1) { window.openUserLightbox(mt.owner, j, 'all'); return setTimeout(() => window.mfToggleCm(true), 450); }
      }
      return window.openProfile(n.from);
    }
    if (n.type === 'message' || n.type === 'match' || n.type === 'call') return window.startDM(n.from);
    window.openProfile(n.from);
  },
  openAlertPrefs(){ renderPrefs(); show('alertPrefs'); },
  async sendTestPush(){
    if(!('Notification' in window)) return toast('This browser does not support notifications.');
    if(Notification.permission!=='granted') return toast('Turn on “Alerts when the app is closed” first and tap Allow when your phone asks.');
    try{ await pushRegister(); }catch(e){ return toast(e.message==='PUSH_UNSUPPORTED'?'This browser can’t receive alerts while the app is closed.':'Could not set up this device ('+(e.message||'error')+').'); }
    try{ let r=await api('/push/test',{});
      if(r && !(r.sent>0) && r.devices){ await pushRegister(true); r=await api('/push/test',{}); }
      toast(r&&r.sent>0?'Test sent. Close or minimise the app and it will arrive in a moment.':(r&&r.devices?'Still could not reach this device after a fresh setup. The problem is on the server side.':'This device is not registered yet. Try again.')); }
    catch(e){ toast(e.message||'The test failed. Try again.'); }
  },
  toggleNPref(k){ nprefs[k] = !nprefs[k]; savePrefs(); if (k === 'sound' && nprefs.sound) ping(); },
  toggleNMute(k){ nprefs.mute[k] = !nprefs.mute[k]; savePrefs(); paintBadges(); renderAlerts(); pushSyncMute(); },
  async enableBrowserN(on){
    nprefs.off = !on;
    if (!on) { nprefs.browser = false; nprefs.push = false; savePrefs(); await pushUnregister(); renderPrefs(); return; }
    try{ const p = await Notification.requestPermission(); nprefs.browser = p === 'granted'; if (p !== 'granted') toast('Allow notifications in your browser settings to turn this on.'); }catch{}
    if (nprefs.browser) {
      try{ await pushRegister(); nprefs.push = true; toast('Done. You’ll get alerts even when the app is closed.'); }
      catch(e){
        nprefs.push = false; console.warn('push', e.message || e);
        if (e.message === 'PUSH_UNSUPPORTED') toast('This browser can’t send alerts while closed. You’ll still get them while the app is open. On iPhone, add the app to your Home Screen first.');
      }
    }
    savePrefs(); renderPrefs();
  }
});

/* ---------- TABS ---------- */
expose({
  switchTab(t){
    if(isSocial()&&['swipe','nearby','match'].includes(t)) t='feed';
    const ORDER=['swipe','nearby','feed','explore','alerts','chats','rooms','wallet','profile'], cur=document.querySelector('.tab-view:not(.hidden)'), from=cur?cur.id.replace('tab-',''):null;
    document.querySelectorAll('.tab-view').forEach(e=>e.classList.add('hidden')); $(`tab-${t}`).classList.remove('hidden');
    if(from&&from!==t) $(`tab-${t}`).dataset.dir=ORDER.indexOf(t)>=ORDER.indexOf(from)?'f':'b'; else delete $(`tab-${t}`).dataset.dir;
    document.querySelectorAll('.nav-btn').forEach(b=>b.classList.toggle('on',b.dataset.target===t));
    const _h=document.getElementById('appHdr'); if(_h)_h.style.display=(t==='chats'||t==='profile')?'none':'';
    { const T={swipe:'Discover',nearby:'Nearby',feed:'Spotlight',explore:'Explore',alerts:'Alerts',rooms:'Live rooms',wallet:'Wallet',match:'Matchmaking',profile:'Profile'}, ti=$('hdrTitle'); if(ti)ti.textContent=T[t]||'Heart Link'; const sb=$('hdrSearch'); if(sb)sb.style.display=(t==='nearby')?'':'none'; const e1=$('hdrEy'), e2=$('hdrEyLive'); if(e1)e1.style.display=(t==='rooms')?'none':''; if(e2)e2.style.display=(t==='rooms')?'':'none'; }
    if(t==='feed')feedEnter(); else { feedStop(); feedLiveStop(); }
    if(t==='wallet')refLoad();
    if(t==='match'){ if(window.mmEnter) window.mmEnter(); else { const r=document.getElementById('mmRoot'); if(r) r.innerHTML='<div style="padding:22px;text-align:center"><b>Matchmaking could not load.</b><br>Make sure matchmaking.js is in the same folder as index.html, then refresh.</div>'; } } else if(window.mmLeave) window.mmLeave();
    if(t==='nearby')nbEnter(); if(t==='chats')renderChats(); if(t==='rooms')renderRooms(); if(t==='alerts')renderAlerts();
  },
  doSwipe, swipeChat, renderNearby, reloadDeck:loadUsers
});
/* Pin a product: upload your own product photo (the link preview is optional, so pinning works even when the link cannot be read) */
{
  const thumb=u=>productThumb(u||'','big').replace('class="rv-pimg big"','id="ppImg" class="rv-pimg big"');
  expose({
    ppPick(){ const f=$('ppFile'); if(f) f.click(); },
    async ppFileChosen(inp){
      const f=inp.files&&inp.files[0]; inp.value=''; if(!f) return;
      if(!/^image\//.test(f.type)) return $('ppErr').textContent='Choose a photo (JPG or PNG).';
      if(f.size>10*1024*1024) return $('ppErr').textContent='That photo is too big. Keep it under 10 MB.';
      $('ppErr').textContent=''; const wrap=$('ppUpWrap'), pct=$('ppUpPct'), local=URL.createObjectURL(f), before=ppUp;
      $('ppImg').outerHTML=thumb(local); wrap.classList.add('busy'); pct.textContent='0%'; $('ppGo').disabled=true;
      try{ const r=await cloudXHR(f,'photo',n=>{ pct.textContent=n+'%'; }); ppUp=r.secure_url; pp.image=ppUp; $('ppImg').outerHTML=thumb(ppUp); }
      catch(e){ ppUp=before; pp.image=before; $('ppImg').outerHTML=thumb(before); $('ppErr').textContent='Photo upload failed. '+((e&&e.message)||'Try again.'); }
      finally{ wrap.classList.remove('busy'); $('ppGo').disabled=false; try{ URL.revokeObjectURL(local); }catch{} }
    }
  });
}
/* Live video: a camera feed that is much wider than the tall phone screen was cropped by object-fit:cover and blown up (which is what made it blurry).
   When the crop would be big the picture is shown whole (contain); when it is small it still fills the screen (cover). */
{
  const fit=v=>{ try{
    if(!v||!v.videoWidth||!v.videoHeight) return; const box=v.closest('.sv-v'); if(!box) return;
    const r=box.getBoundingClientRect(); if(!r.width||!r.height) return;
    { const sv=box.closest('#stageVid'); if(sv&&v.closest('#convView.rv-full')&&(!sv.classList.contains('sv')||sv.classList.contains('n1'))){ v.style.setProperty('object-fit','cover','important'); return; } }      // full-screen live with one person on screen: always fill the portrait screen (a wide feed used to be shown whole, which left the 16:9 band)
    { const sv=box.closest('#stageVid'); if(sv&&(!sv.classList.contains('sv')||sv.classList.contains('n1'))){ v.style.setProperty('object-fit','cover','important'); return; } }      // half-screen live with one person on screen: fill the whole box, no dark bars at the sides (full-screen is handled above and is not touched)
    const ar=v.videoWidth/v.videoHeight, cr=r.width/r.height, crop=1-Math.min(ar/cr,cr/ar);
    v.style.setProperty('object-fit',crop>0.22?'contain':'cover','important');
  }catch(e){} };
  const all=()=>document.querySelectorAll('#stageVid .sv-v video').forEach(fit);
  ['loadedmetadata','resize','playing'].forEach(ev=>document.addEventListener(ev,e=>{ const t=e.target; if(t&&t.tagName==='VIDEO') fit(t); },true));
  window.addEventListener('resize',all); window.addEventListener('orientationchange',()=>setTimeout(all,300)); setInterval(all,1000);
}
/* Refresh on the "No more profiles" card: the original reloadDeck (= loadUsers) stays above; this wraps it so the tap always answers.
   It waits for a top-up already in flight (which used to make the reload return nothing), shows a spinner, times out, and says what it found. */
{
  const baseReload=loadUsers; let refreshing=false;
  expose({ async reloadDeck(){
    if(refreshing) return; refreshing=true;
    const btn=document.querySelector('#cardStack .fl-btn-pill'), ic=btn&&btn.querySelector('i'), label=btn&&btn.lastChild;
    if(btn){ btn.disabled=true; btn.style.opacity='.75'; ic&&ic.classList.add('fa-spin'); if(label&&label.nodeType===3) label.textContent=' Looking…'; }
    try{
      for(let i=0;i<30&&discLoading;i++) await new Promise(r=>setTimeout(r,200));
      await Promise.race([baseReload(), new Promise((_,no)=>setTimeout(()=>no(new Error('This is taking too long. Check your connection and try again.')),12000))]);
      toast(deck.length ? `Found ${deck.length} ${deck.length===1?'profile':'profiles'} for you.` : 'No new profiles yet. Widen your Filters or check the Nearby tab.');
    }catch(e){ toast((e&&e.message)||'Could not refresh. Try again.'); }
    finally{ refreshing=false; const b=document.querySelector('#cardStack .fl-btn-pill'); if(b){ b.disabled=false; b.style.opacity=''; const i2=b.querySelector('i'); i2&&i2.classList.remove('fa-spin'); const l2=b.lastChild; if(l2&&l2.nodeType===3) l2.textContent=' Refresh'; } }
  } });
}

/* ===== captions, edit/delete posts, live-room photos, handle ===== */
function upCapSync(){
  const box=$('upCapBox'), list=$('upCapList'); if(!box||!list) return;
  const q=upQueue; box.classList.toggle('hidden',!q.length); if(!q.length) box.classList.remove('open');
  const have=new Map([...list.children].filter(r=>r.dataset.cid).map(r=>[+r.dataset.cid,r]));
  have.forEach((r,id)=>{ if(!q.some(x=>x.id===id)) r.remove(); });
  q.forEach((x,k)=>{
    let r=have.get(x.id);
    if(!r){ r=document.createElement('div'); r.className='up-cap-row'; r.dataset.cid=x.id;
      r.innerHTML=`<span class="up-cap-th">${x.kind==='video'?`<video src="${x.url}#t=0.5" muted playsinline preload="metadata"></video>`:`<img src="${x.url}" alt="">`}</span><div class="up-cap-f"><textarea rows="1" maxlength="2000" placeholder="Write a caption or a long post…" aria-label="Caption"></textarea><small class="up-cap-n">0/2000</small></div>`;
      const inp=r.querySelector('textarea'), cn=r.querySelector('.up-cap-n'), fit=()=>{ inp.style.height='auto'; inp.style.height=Math.min(inp.scrollHeight,160)+'px'; };
      inp.value=x.caption||''; cn.textContent=inp.value.length+'/2000'; inp.oninput=()=>{ x.caption=inp.value; cn.textContent=inp.value.length+'/2000'; fit(); }; inp.onfocus=fit; }
    if(list.children[k]!==r) list.insertBefore(r,list.children[k]||null);
  });
  list.querySelectorAll('.up-cap-tg').forEach(b=>b.remove());
  if(q.length>1&&list.children[0]){ const open=box.classList.contains('open'), b=document.createElement('button'); b.type='button'; b.className='up-cap-tg'; b.setAttribute('aria-expanded',open?'true':'false');
    b.innerHTML=`<span>${open?'Hide':'+'+(q.length-1)+' more'}</span><i class="fa-solid fa-chevron-down"></i>`; b.onclick=()=>window.upCapToggle(); list.children[0].appendChild(b); }
}
window.upCapToggle=()=>{ $('upCapBox').classList.toggle('open'); upCapSync(); };

/* ---- Viewer caption: full formatting (bold, italic, strike, code, links, headings, lists, quotes, @mentions, #tags),
   a 2-line preview with a chevron at the end of line 2, and a full-screen reader when the chevron is opened ---- */
function lbFmt(text){
  const lines=String(text||'').replace(/\r/g,'').split('\n'); let out='', list='', gap=false;
  const close=()=>{ if(list){ out+='</'+list+'>'; list=''; } };
  const inl=s=>{
    let h='', last=0, m; CAP_URL.lastIndex=0;
    while((m=CAP_URL.exec(s))){ h+=capInline(s.slice(last,m.index))+capLink(m[0]); last=m.index+m[0].length; }
    h+=capInline(s.slice(last));
    let depth=0;      // @mentions and #tags only in plain text: never inside a tag, an entity or a link
    return h.split(/(<[^>]+>)/).map(p=>{
      if(p.charAt(0)==='<'){ if(/^<a[\s>]/i.test(p)) depth++; else if(/^<\/a>/i.test(p)) depth=Math.max(0,depth-1); return p; }
      if(depth) return p;
      return p.replace(/(^|[^\w&])([@#])([A-Za-z0-9_]{2,30}(?:\.[A-Za-z0-9_]+)*)/g,(a,pre,sym,w)=>pre+'<span class="'+(sym==='@'?'lbc-mn':'lbc-hx')+'">'+sym+w+'</span>');
    }).join('');
  };
  lines.forEach(ln=>{
    let m;
    if(!ln.trim()){ close(); if(!gap&&out) out+='<div class="lbc-gap"></div>'; gap=true; return; }
    gap=false;
    if((m=/^\s*#{1,3}\s+(.+)$/.exec(ln))){ close(); out+='<div class="lbc-h">'+inl(m[1])+'</div>'; return; }
    if(ln.length<=100&&/^\s*[^\w\s*#>\-]{0,6}\s*\*\*[^*\n]+\*\*\s*[^\w\s*]{0,6}\s*$/u.test(ln)){ close(); out+='<div class="lbc-h">'+inl(ln.replace(/\*\*/g,''))+'</div>'; return; }
    if((m=/^\s*[-*\u2022\u00b7]\s+(.+)$/.exec(ln))){ if(list!=='ul'){ close(); out+='<ul>'; list='ul'; } out+='<li>'+inl(m[1])+'</li>'; return; }
    if((m=/^\s*\d{1,2}[.)]\s+(.+)$/.exec(ln))){ if(list!=='ol'){ close(); out+='<ol>'; list='ol'; } out+='<li>'+inl(m[1])+'</li>'; return; }
    close();
    if((m=/^\s*>\s?(.*)$/.exec(ln))){ out+='<span class="lbc-q">'+(inl(m[1])||'&nbsp;')+'</span>'; return; }
    out+='<p class="lbc-p">'+inl(ln)+'</p>';
  });
  close(); return out;
}
function lbCapPaint(){
  const el=$('lbCap'); if(!el) return; const m=lbList[lbIdx], c=m&&m.kind!=='ad'&&m.caption?String(m.caption):'';
  const t=$('lbCapT'), b=$('lbCapB'), lb=$('lightbox');
  el.classList.remove('open'); if(lb) lb.classList.remove('cap-open');
  t.innerHTML=c?lbFmt(c):''; el.classList.toggle('hidden',!c);
  b.hidden=true; b.setAttribute('aria-expanded','false'); b.setAttribute('aria-label','Show full caption');
  if(!c) return;
  requestAnimationFrame(()=>{      // chevron only when the 2-line preview is actually cut off
    if(el.classList.contains('open')) return;
    b.hidden=!(t.clientHeight?t.scrollHeight>t.clientHeight+1:(c.length>100||c.split('\n').filter(x=>x.trim()).length>2));
  });
}
window.lbCapToggle=()=>{
  const el=$('lbCap'), b=$('lbCapB'), lb=$('lightbox'); if(!el||!b) return;
  const open=el.classList.toggle('open'); if(lb) lb.classList.toggle('cap-open',open);
  b.setAttribute('aria-expanded',open?'true':'false'); b.setAttribute('aria-label',open?'Show less':'Show full caption');
  const t=$('lbCapT'); if(t) t.scrollTop=0;
};
window.lbCapTap=e=>{ if(e.target.closest&&e.target.closest('a')) return; const el=$('lbCap'), b=$('lbCapB'); if(el&&!el.classList.contains('open')&&b&&!b.hidden) window.lbCapToggle(); };
let meIdx=-1, meCb=null, meTextId=null;
window.mediaEditText=(m,cb)=>{ meIdx=-1; meTextId=m.id; meCb=cb||null; $('meCap').value=m.caption||''; $('meN').textContent=$('meCap').value.length+'/2000'; $('meKind').textContent='Post'; $('meSave').disabled=false; $('meSave').textContent='Save'; show('mediaEdit'); };
window.mediaEdit=(idx,cb)=>{
  meTextId=null;
  const m=(meData.media||[])[idx]; if(!m) return toast('That item is no longer there.');
  meIdx=idx; meCb=cb||null; $('meCap').value=m.caption||''; $('meN').textContent=$('meCap').value.length+'/2000';
  $('meKind').textContent=m.kind==='video'?'Video':'Photo'; $('meSave').disabled=false; $('meSave').textContent='Save'; show('mediaEdit');
};
$('meCap').addEventListener('input',()=>{ $('meN').textContent=$('meCap').value.length+'/2000'; });
window.mediaEditSave=async()=>{
  if(meTextId){ const t=$('meCap').value.trim().slice(0,2000), btn=$('meSave'); if(!t) return toast('A post cannot be empty.'); btn.disabled=true; btn.textContent='Saving…';
    try{ await api('/social/post-edit',{id:meTextId,text:t}); closeModal('mediaEdit'); toast('Post updated'); const cb=meCb; meTextId=null; if(cb){ try{ cb(t); }catch{} } }
    catch(e){ toast((e&&e.message)||'Could not save. Try again.'); btn.disabled=false; btn.textContent='Save'; } return; }
  const list=[...(meData.media||[])]; if(!list[meIdx]) return closeModal('mediaEdit');
  const cap=$('meCap').value.trim().slice(0,2000), it={...list[meIdx]}; if(cap) it.caption=cap; else delete it.caption; list[meIdx]=it;
  const btn=$('meSave'); btn.disabled=true; btn.textContent='Saving…';
  try{
    await updateDoc(doc(db,'users',me),{media:list}); meData.media=list; closeModal('mediaEdit'); toast('Post updated');
    if(lbList[lbIdx]&&lbList[lbIdx].i===meIdx){ lbList[lbIdx].caption=cap; lbCapPaint(); }
    renderMyMedia(); if(meCb){ try{ meCb(cap); }catch{} }
  }catch(e){ toast((e.message||'Could not save. Try again.').replace('Firebase: ','')); btn.disabled=false; btn.textContent='Save'; }
};

/* ---------- compact confirm dialog (replaces native confirm for post deletes) ---------- */
window.fcConfirm=function(o){
  o=o||{};
  return new Promise(res=>{
    let done=false, root=null;
    const fin=v=>{ if(done) return; done=true; document.removeEventListener('keydown',key,true); if(root){ root.classList.add('fcc-out'); setTimeout(()=>{ try{ root.remove(); }catch{} },160); } res(v); };
    const key=e=>{ if(e.key==='Escape'){ e.preventDefault(); fin(false); } };
    try{
      if(!document.getElementById('fccCss')){
        const st=document.createElement('style'); st.id='fccCss';
        st.textContent=`.fcc{position:fixed;inset:0;z-index:2147483200;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(24,8,18,.55);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);animation:fccBg .16s ease-out}
.fcc.fcc-out{opacity:0;transition:opacity .16s}
.fcc-card{width:100%;max-width:292px;background:#fffaf5;color:#3b0f24;border:1px solid #d9b36a;border-radius:20px;padding:20px 18px 16px;text-align:center;box-shadow:0 18px 48px rgba(0,0,0,.35);animation:fccPop .18s cubic-bezier(.2,.9,.3,1.2)}
.fcc-ic{width:44px;height:44px;margin:0 auto 10px;border-radius:50%;background:#fbe4ea;border:1px solid #d9b36a;display:flex;align-items:center;justify-content:center;color:#a3204f;font-size:18px}
.fcc-t{font:600 18px/1.25 'Playfair Display',Georgia,serif;margin:0 0 4px}
.fcc-m{font:400 13px/1.45 system-ui,-apple-system,Roboto,sans-serif;color:#6b5560;margin:0 0 14px}
.fcc-b{display:flex;gap:8px}
.fcc-b button{flex:1;height:40px;border-radius:20px;font:600 14px system-ui,-apple-system,Roboto,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}
.fcc-f{width:100%;height:38px;margin:0 0 12px;padding:0 12px;border:1px solid #e4d3c3;border-radius:12px;background:#f6ece3;color:#3b0f24;font:400 12.5px system-ui,-apple-system,Roboto,sans-serif;text-overflow:ellipsis}
.fcc-no{background:transparent;color:#3b0f24;border:1px solid #d9b36a}
.fcc-yes{background:#a3204f;color:#fff;border:0}
.fcc-b button:active{transform:scale(.97)}
@keyframes fccBg{from{opacity:0}to{opacity:1}}
@keyframes fccPop{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:scale(1)}}`;
        document.head.appendChild(st);
      }
      root=document.createElement('div'); root.className='fcc'; root.setAttribute('role','alertdialog'); root.setAttribute('aria-modal','true');
      root.innerHTML=`<div class="fcc-card"><div class="fcc-ic"><i class="fa-solid ${esc(o.icon||'fa-trash-can')}"></i></div><p class="fcc-t">${esc(o.title||'Are you sure?')}</p>${o.msg?`<p class="fcc-m">${esc(o.msg)}</p>`:''}${o.field!=null?`<input class="fcc-f" type="text" readonly value="${esc(o.field)}">`:''}<div class="fcc-b">${o.single?'':`<button type="button" class="fcc-no">${esc(o.no||'Keep')}</button>`}<button type="button" class="fcc-yes">${esc(o.yes||'Delete')}</button></div></div>`;
      root.addEventListener('click',e=>{ if(e.target===root) fin(false); });
      const nb=root.querySelector('.fcc-no'); if(nb) nb.onclick=()=>fin(false);
      root.querySelector('.fcc-yes').onclick=async()=>{ if(o.field!=null){ const f=root.querySelector('.fcc-f'); try{ f.focus(); f.select(); f.setSelectionRange(0,99999); }catch{} try{ await navigator.clipboard.writeText(o.field); }catch{ try{ document.execCommand('copy'); }catch{} } } fin(true); };
      document.body.appendChild(root); document.addEventListener('keydown',key,true);
      (nb||root.querySelector('.fcc-yes')).focus();
    }catch(err){ console.warn(err); try{ res(window.confirm(o.title||'Are you sure?')); }catch{ res(false); } }
  });
};
window.fcAlert=function(msg,o){ o=o||{}; window.fcConfirm({title:o.title||'Heads up',msg:String(msg==null?'':msg),icon:o.icon||'fa-circle-info',yes:o.yes||'OK',single:true}); };
window.fcCopy=function(text,title){ return window.fcConfirm({title:title||'Copy this',field:String(text==null?'':text),icon:'fa-copy',yes:'Copy',no:'Close'}); };
const fcDelPost=()=>window.fcConfirm({title:'Delete this post?',msg:"It'll be removed for good. You can't undo this.",yes:'Delete',no:'Keep'});
window.mediaEditDelete=async()=>{
  if(meTextId){ const id=meTextId, cb=meCb; if(!(await fcDelPost())) return; closeModal('mediaEdit'); meTextId=null; try{ await api('/social/post-delete',{id}); if(cb){ try{ cb(null,true); }catch{} } toast('Post deleted'); }catch(e){ toast((e&&e.message)||'Could not delete'); } return; }
  const idx=meIdx; closeModal('mediaEdit');
  if(await delMedia(idx)){ if(!$('lightbox').classList.contains('hidden')) closeLightbox(); if(meCb){ try{ meCb(null,true); }catch{} } }
};
window.lbEdit=()=>{ const m=lbList[lbIdx]; if(!m||m.kind==='ad'||m.i==null||!lbMine) return; window.mediaEdit(m.i); };
window.feedOwn=async(act,i)=>{
  const m=feedItems[i]; if(!m||!m.you) return;
  if(m.kind==='text'){
    if(act==='edit'){ window.mediaEditText(m,(cap,deleted)=>{ if(deleted) feedItems.splice(i,1); else m.caption=cap; feedPaint(1); }); return; }
    if(!(await fcDelPost())) return; try{ await api('/social/post-delete',{id:m.id}); feedItems.splice(i,1); feedPaint(1); toast('Post deleted'); }catch(e){ toast(e.message||'Could not delete'); } return; }
  const idx=(meData.media||[]).findIndex(x=>x&&(x.id===m.id||x.url===m.url)); if(idx<0) return toast('Reload Spotlight and try again.');
  if(act==='edit') window.mediaEdit(idx,(cap,deleted)=>{ if(deleted){ feedItems.splice(i,1); } else m.caption=cap; feedPaint(1); });
  else if(await delMedia(idx)){ feedItems.splice(i,1); feedPaint(1); }
};

/* live room: show people's real photos (guests, stage, chat) */
const rvPh={}, rvPend=new Set();
const photoIn=u=>((u&&u.media)||[]).find(m=>m&&m.url&&m.kind!=='video')?.url||'';
function rvPhoto(uid){
  if(!uid) return '';
  if(rvPh[uid]) return rvPh[uid];
  const u=uid===me?meData:(userMap[uid]||allUsers.find(x=>x.id===uid));
  const p=photoIn(u)||(rs&&rs.guests&&rs.guests.get(uid)&&rs.guests.get(uid).photo)||'';
  if(p) rvPh[uid]=p; return p;
}
function rvFetchPhoto(uid){
  if(!uid||rvPh[uid]||rvPend.has(uid)) return; rvPend.add(uid);
  getDoc(doc(db,'users',uid)).then(sn=>{
    const p=sn.exists()?photoIn(sn.data()):''; if(!p) return; rvPh[uid]=p;
    document.querySelectorAll('.rv-cav').forEach(el=>{ if(el.dataset.av===uid&&!el.querySelector('img')){ const im=new Image(); im.alt=''; im.onerror=()=>im.remove(); im.src=p; el.appendChild(im); } });
    try{ if(rs) paintGuests(); }catch{} try{ paintTopG(); }catch{}
  }).catch(()=>{});
}


/* ---------- PRIVACY SETTINGS ---------- */
const PV_ITEMS=[
  ['Visibility',[['loc','Hide location','After turning this on, your location won’t appear in your profile, Nearby or your live room.'],['online','Hide your online status','After turning on, your online status will not be displayed.'],['seen','Hide your recent active time','After turning this on, others won’t see when you were last active.']]],
  ['Calls',[['video','Turn off video chat','You will not be able to start or receive video chats.']]],
  ['Messages and invitations',[['dnd','Do not disturb from strangers','After turning this on, people you don’t follow can’t start a chat with you and you get no alerts from them.'],['collapse','Stranger messages collapse','Messages from people you don’t follow are placed in a “Stranger messages” folder instead of your main chat list.'],['invite','Do not accept strangers’ stage invitations','After turning on, you will not get live-room stage invitations from hosts you don’t follow.']]]
];
function pvPaint(){
  const p=pvOf(meData);
  $('pvList').innerHTML=PV_ITEMS.map(g=>`<h4 class="ps-h">${g[0]}</h4>`+g[1].map(([k,t,d])=>`<div class="ps-row"><div class="ps-tx"><b>${t}</b><small>${d}</small></div><label class="ps-sw"><input type="checkbox" ${p[k]?'checked':''} onchange="pvSet('${k}',this.checked)" aria-label="${t}"><i></i></label></div>`).join('')).join('');
}
expose({
  openPrivacy(){ pvPaint(); show('privacyModal'); },
  async pvSet(k,v){
    if(!meData||!me) return; const old=!!pvOf(meData)[k]; meData.pv={...(meData.pv||{}),[k]:!!v};
    try{ await updateDoc(doc(db,'users',me),{['pv.'+k]:!!v}); if(k==='dnd'||k==='collapse'){ pvStrOpen=false; try{ paintChats(); }catch{} } }
    catch(e){ console.warn('privacy save',e); meData.pv[k]=old; pvPaint(); toast('Could not save that setting. Try again.'); }
  }
});

/* handle: searchable + shareable link */
const handleUrl=h=>location.origin+'/?u='+encodeURIComponent(h);
function paintHandle(){
  const box=$('pHandle'); if(!box||!meData) return; const h=meData.handle;
  box.innerHTML=h
    ? `<div class="hd-card"><div class="hd-top"><span class="hd-at">@</span><b>${esc(h)}</b><button type="button" class="hd-ed" onclick="openHandle()" aria-label="Change handle"><i class="fa-solid fa-pen"></i></button></div><p class="hd-url">${esc(handleUrl(h).replace(/^https?:\/\//,''))}</p><div class="hd-act"><button type="button" onclick="copyHandle()"><i class="fa-regular fa-copy"></i> Copy link</button><button type="button" class="pri" onclick="shareHandle()"><i class="fa-solid fa-share-nodes"></i> Share</button></div></div>`
    : `<button type="button" class="hd-claim" onclick="openHandle()"><span class="bio-ico"><i class="fa-solid fa-at"></i></span><span class="bio-tx"><b>Claim your @handle</b><small>A short link people can search and share</small></span><i class="fa-solid fa-chevron-right bio-chev"></i></button>`;
}
let hdT=null, hdTok=0, hdVal='';
const hdClean=v=>String(v||'').toLowerCase().replace(/^@/,'').replace(/[^a-z0-9_.]/g,'').slice(0,20);
const hdValid=v=>/^[a-z0-9][a-z0-9_.]{1,18}[a-z0-9]$/.test(v)&&!/[_.]{2}/.test(v);
window.openHandle=()=>{ $('hdIn').value=(meData&&meData.handle)||''; window.hdCheck(); show('handleModal'); setTimeout(()=>{ try{ $('hdIn').focus(); }catch{} },250); };
window.hdCheck=()=>{
  const inp=$('hdIn'), v=hdClean(inp.value); if(inp.value!==v) inp.value=v; hdVal=v; clearTimeout(hdT); const st=$('hdSt'), btn=$('hdGo'); btn.disabled=true; st.className='hd-st';
  if(!v){ st.textContent='3–20 letters, numbers, dots or underscores.'; return; }
  if(!hdValid(v)){ st.textContent='Use 3–20 letters, numbers, dots or underscores (no double dots).'; st.classList.add('bad'); return; }
  if(meData&&meData.handle===v){ st.textContent='This is your current handle.'; return; }
  st.textContent='Checking…'; const tok=++hdTok;
  hdT=setTimeout(async()=>{
    try{ const sn=await getDocs(query(collection(db,'users'),where('handle','==',v))); if(tok!==hdTok) return;
      const taken=sn.docs.some(d=>d.id!==me); st.textContent=taken?'That handle is taken.':'@'+v+' is available.'; st.classList.add(taken?'bad':'ok'); btn.disabled=taken; }
    catch(e){ if(tok!==hdTok) return; st.textContent='@'+v+' looks good. We will confirm when you save.'; btn.disabled=false; }
  },320);
};
window.hdSave=async()=>{
  const v=hdVal; if(!hdValid(v)) return; const btn=$('hdGo'), st=$('hdSt'); btn.disabled=true; btn.textContent='Saving…';
  try{
    try{ await api('/profile/handle',{handle:v}); }
    catch(e){
      if(/taken|available|use 3|letters/i.test(e.message||'')) throw e;
      const sn=await getDocs(query(collection(db,'users'),where('handle','==',v))); if(sn.docs.some(d=>d.id!==me)) throw new Error('That handle is taken.');
      await updateDoc(doc(db,'users',me),{handle:v});
    }
    meData.handle=v; if(userMap[me]) userMap[me].handle=v; allUsers.forEach(u=>{ if(u.id===me) u.handle=v; });
    paintHandle(); closeModal('handleModal'); toast('Your handle is @'+v);
  }catch(e){ st.textContent=(e.message||'Could not save the handle.').replace('Firebase: ',''); st.className='hd-st bad'; }
  btn.textContent='Save handle'; btn.disabled=false;
};
const copyText=async t=>{ try{ await navigator.clipboard.writeText(t); return true; }catch{ try{ const a=document.createElement('textarea'); a.value=t; a.style.position='fixed'; a.style.opacity='0'; document.body.appendChild(a); a.select(); const ok=document.execCommand('copy'); a.remove(); return ok; }catch{ return false; } } };
window.copyHandle=async()=>{ const h=meData&&meData.handle; if(!h) return; toast(await copyText(handleUrl(h))?'Link copied':'Could not copy. Long-press the link to copy it.'); };
window.shareHandle=async()=>{ const h=meData&&meData.handle; if(!h) return; const url=handleUrl(h);
  if(navigator.share){ try{ await navigator.share({title:'Heart Link',text:`Find me on Heart Link: @${h}`,url}); return; }catch(e){ if(e&&e.name==='AbortError') return; } }
  toast(await copyText(url)?'Link copied':'Could not share. Copy the link instead.'); };
window.shareMe=()=>{ if(meData&&meData.handle) return window.shareHandle(); toast('Your profile link is still being set up. Try again in a moment.'); };
window.flOpenHandle=async h=>{
  h=hdClean(h); if(!h) return;
  try{
    if(meData&&meData.handle===h) return window.switchTab('profile');
    const sn=await getDocs(query(collection(db,'users'),where('handle','==',h)));
    if(sn.empty) return toast('No one on Heart Link uses @'+h);
    const d=sn.docs[0]; userMap[d.id]={id:d.id,...d.data()}; openProfile(d.id);
  }catch(e){ toast('Could not open that profile.'); }
};
let nbHT=null;
window.nbHandleHint=v=>{
  clearTimeout(nbHT); const box=$('nbHandle'); if(!box) return; const raw=String(v||'').trim().toLowerCase();
  if(raw[0]!=='@'||raw.length<3){ box.classList.add('hidden'); box.innerHTML=''; return; }
  const h=hdClean(raw);
  nbHT=setTimeout(async()=>{
    try{ const sn=await getDocs(query(collection(db,'users'),where('handle','==',h))); box.classList.remove('hidden');
      if(sn.empty){ box.innerHTML=`<p class="nb-hand-none">No one uses @${esc(h)}</p>`; return; }
      const d=sn.docs[0], u={id:d.id,...d.data()}; userMap[u.id]=u;
      box.innerHTML=`<button type="button" class="nb-hand-row" onclick="openProfile('${esc(u.id)}')"><img src="${esc(firstPhoto(u))}" alt=""><span><b>${esc(u.name||'Someone')}</b><small>@${esc(u.handle)}</small></span></button>`;
    }catch{ box.classList.add('hidden'); }
  },300);
};
