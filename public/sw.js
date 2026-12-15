// Service worker: only makes the site installable as a desktop/mobile app (PWA).
// It deliberately caches nothing and has no fetch handler, so every request goes to the
// network as before and a deploy is visible immediately (see the no-cache note in server.js).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
