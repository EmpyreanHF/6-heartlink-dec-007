/* Heart Link: Dating / Social mode (client side). Loaded from index.html like matchmaking.js; the server half is social-mode-server.js.

   Social only members get a Market tab in the bottom bar (the Marketplace is open to everyone; dating members reach it from Profile).

   Two ways to use the app, chosen at sign-up and changeable in Settings:
     Dating & social  (the default)  everything
     Social only                     no Discover / Nearby / Matchmaking, no likes, not shown to daters

   It talks to the app only through window.HL (api, meData, toast) and window.switchTab / window.reloadDeck.
   If this file fails to load the app simply behaves as Dating & social. */
(function () {
  'use strict';
  var HL = function () { return window.HL || {}; };
  var $ = function (id) { return document.getElementById(id); };
  function md() { try { return HL().meData && HL().meData(); } catch (e) { return null; } }
  function isSocial() { var m = md(); return !!(m && m.mode === 'social'); }

  /* ----- styles (kept here so the module is self-contained) ----- */
  var css = document.createElement('style');
  css.textContent =
    'html.hl-social .nav-btn[data-target="swipe"],html.hl-social .nav-btn[data-target="nearby"],html.hl-social .nav-btn[data-target="match"],html.hl-social .fs-mm{display:none!important}' +
    'html.hl-social .nav-mk{display:flex!important}' +
    '.hl-ms{position:fixed;inset:0;z-index:99999;background:rgba(20,6,14,.55);display:flex;align-items:flex-end;justify-content:center}' +
    '.hl-ms-b{width:100%;max-width:460px;background:var(--card,#fff);color:var(--ink,#3b0a24);border-radius:20px 20px 0 0;padding:20px 18px calc(18px + env(safe-area-inset-bottom,0px))}' +
    '.hl-ms-b h3{margin:0 0 4px;font-size:19px}.hl-ms-b p{margin:0 0 12px;font-size:14px;opacity:.75}' +
    '.hl-ms-o{display:block;width:100%;text-align:left;border:2px solid #fbcfe8;background:transparent;color:inherit;border-radius:14px;padding:12px 14px;margin:8px 0;font:inherit}' +
    '.hl-ms-o.on{border-color:#be185d}.hl-ms-o b{display:block;font-size:16px}.hl-ms-o small{display:block;opacity:.75;margin-top:2px}' +
    '.hl-ms-l{display:block;width:100%;background:none;border:0;color:inherit;opacity:.7;padding:12px;font:inherit;font-weight:600}.hl-ms-e{color:#b91c1c;font-size:13px;min-height:18px}';
  document.head.appendChild(css);

  /* ----- apply the mode to the screen ----- */
  function apply() {
    var soc = isSocial();
    document.documentElement.classList.toggle('hl-social', soc);
    var sub = $('flsModeSub'); if (sub) sub.textContent = soc ? 'Social only' : 'Dating & social';
    if (soc) {
      var cur = document.querySelector('.tab-view:not(.hidden)'), id = cur ? cur.id.replace('tab-', '') : '';
      if (['swipe', 'nearby', 'match'].indexOf(id) > -1 && window.switchTab) try { window.switchTab('feed'); } catch (e) {}
    }
  }

  /* ----- sign-up step: the two cards ----- */
  window.suPickMode = function (b) {
    var inp = $('aMode'); if (inp) inp.value = b.dataset.v;
    b.parentNode.querySelectorAll('.su-opt').forEach(function (x) { x.classList.toggle('on', x === b); });
    var g = $('suGoalBox'); if (g) g.classList.toggle('hidden', b.dataset.v === 'social');
  };
  // after the account exists: tell the server (one retry, the first call can land before the profile is written)
  function saveAtSignup(mode) {
    var m = mode === 'social' ? 'social' : 'dating', save = function () { return HL().api('/profile/mode', { mode: m }); };
    save().catch(function () { setTimeout(function () { save().catch(function (e) { console.warn('mode', e); }); }, 2500); });
  }

  /* ----- the picker (Settings, and the one-time prompt for existing members) ----- */
  function openPicker(first) {
    if ($('hlModeSheet')) return;
    var cur = isSocial() ? 'social' : 'dating', w = document.createElement('div'); w.id = 'hlModeSheet'; w.className = 'hl-ms';
    w.innerHTML = '<div class="hl-ms-b" role="dialog" aria-modal="true" aria-label="How do you use Heart Link"><h3>How do you use Heart Link?</h3><p>' +
      (first ? 'Choose how you want to use the app. You can change it any time in Settings.' : 'You can switch whenever you like.') + '</p>' +
      '<button type="button" data-m="dating" class="hl-ms-o' + (cur === 'dating' ? ' on' : '') + '"><b>Dating &amp; social</b><small>Meet people near you, match and chat, plus posts, lives and friends.</small></button>' +
      '<button type="button" data-m="social" class="hl-ms-o' + (cur === 'social' ? ' on' : '') + '"><b>Social only</b><small>Friends, posts, statuses and lives. You will not appear in Discover or Nearby and nobody can like you.</small></button>' +
      '<div class="hl-ms-e" id="hlMsErr"></div><button type="button" class="hl-ms-l" data-m="x">' + (first ? 'Decide later' : 'Cancel') + '</button></div>';
    document.body.appendChild(w);
    w.addEventListener('click', function (e) {
      var b = e.target.closest('[data-m]');
      if (!b) { if (e.target === w) w.remove(); return; }
      var m = b.dataset.m;
      if (m === 'x') { if (first) try { localStorage.setItem('hl_mode_later', String(Date.now())); } catch (er) {} w.remove(); return; }
      if (m === cur && !first) { w.remove(); return; }
      b.disabled = true;
      HL().api('/profile/mode', { mode: m }).then(function () {
        var me = md(); if (me) me.mode = m;
        apply(); w.remove();
        HL().toast(m === 'social' ? 'You are now using Heart Link for social only.' : 'You are now on Dating & social.');
        if (m === 'dating' && window.reloadDeck) try { window.reloadDeck(); } catch (er) {}
      }).catch(function (err) { b.disabled = false; var el = $('hlMsErr'); if (el) el.textContent = (err && err.message) || 'Could not save. Try again.'; });
    });
  }
  // existing members who never chose get asked once (again after 3 days if they pick "Decide later")
  function prompt() {
    try {
      var me = md(); if (!me || me.mode || $('hlModeSheet')) return;
      if (Date.now() - (+localStorage.getItem('hl_mode_later') || 0) < 3 * 864e5) return;
    } catch (e) { return; }
    openPicker(true);
  }

  window.HLSocial = { isSocial: isSocial, apply: apply, openPicker: openPicker, prompt: prompt, saveAtSignup: saveAtSignup };
})();