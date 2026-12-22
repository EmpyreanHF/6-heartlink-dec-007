/* Heart Link: shows alerts while the app is closed.
   Must be served from the same folder as index.html (e.g. https://your-site/firebase-messaging-sw.js). */
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyD6x9xwLcl4iPhvBA9_lCsFDaHJyJNyg44",
  authDomain: "love-connect-d9fdb.firebaseapp.com",
  projectId: "love-connect-d9fdb",
  storageBucket: "love-connect-d9fdb.firebasestorage.app",
  messagingSenderId: "978905926948",
  appId: "1:978905926948:web:79fb3e90b1e1a6555437b1"
});
const messaging = firebase.messaging();

// a new version of this file takes over at once, so fixes to alerts reach phones without waiting for every tab to close
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// Chat messages and photo comments get a Reply box inside the notification (like WhatsApp): type, send, and keep going without opening the app.
const REPLY_ACTION = { action: 'reply', type: 'text', title: 'Reply', placeholder: 'Type a reply...' };

// The server sends data-only messages; the app shows its own banner when it is open and focused,
// so this only runs when nobody is looking at the app.
messaging.onBackgroundMessage(payload => {
  const d = payload.data || {};
  if (d.type === 'incall') {          // someone is calling: stays on screen and vibrates until it is tapped or replaced
    return self.registration.showNotification(d.title || 'Heart Link', {
      body: d.body || 'Incoming call', icon: d.icon || undefined, tag: d.tag || d.nid, renotify: true, requireInteraction: true,
      vibrate: [400, 200, 400, 200, 400, 200, 400], actions: [{ action: 'answer', title: 'Answer' }], data: d
    });
  }
  return self.registration.showNotification(d.title || 'Heart Link', {
    body: d.body || '',
    icon: d.icon || undefined,
    tag: d.tag || d.nid,          // same alert never stacks twice
    ...((d.type === 'message' || d.type === 'mention') && d.reply ? { actions: [REPLY_ACTION] } : {}),
    data: d
  });
});

// Sends the typed reply, then puts the notification back with "You: ..." so the conversation can go on from the notification.
async function sendQuickReply(n, d, text) {
  const title = n.title || d.title || 'Heart Link', icon = n.icon || d.icon || undefined, tag = n.tag || d.tag || d.nid;
  const again = (body, silent) => self.registration.showNotification(title, { body, icon, tag, silent: !!silent, actions: [REPLY_ACTION], data: d });
  try {
    const r = await fetch(new URL(d.rk === 'media' ? '/media/quick-reply' : '/chat/quick-reply', self.location.origin).href, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: d.reply, text })
    });
    if (r.ok) return again('You: ' + text, true);
    const j = await r.json().catch(() => ({}));
    return r.status === 401 ? self.registration.showNotification(title, { body: 'This reply expired. Tap to open Heart Link.', icon, tag, data: d })
                            : again((j && j.error) || 'Your reply was not sent. Tap to open Heart Link.');
  } catch {
    return again('No connection. Your reply was not sent.');
  }
}

// Tapping an alert opens the app on that alert (focuses it if it is already open).
self.addEventListener('notificationclick', e => {
  const d = e.notification.data || {};
  if (e.action === 'reply' && d.reply) {
    const text = String(e.reply || '').trim();
    if (text) { e.waitUntil(sendQuickReply(e.notification, d, text)); return; }
  }
  e.notification.close();
  e.waitUntil((async () => {
    const list = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if ('focus' in c) { await c.focus(); c.postMessage({ type: 'flc-open', nid: d.nid }); return; }
    }
    return clients.openWindow(new URL('./?nf=' + encodeURIComponent(d.nid || ''), self.registration.scope).href);
  })());
});