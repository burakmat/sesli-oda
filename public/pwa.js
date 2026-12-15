// PWA: registers the service worker (public/sw.js) and shows the "Uygulamayı yükle" button
// in the room list when the browser offers installation (Chrome/Edge: beforeinstallprompt).
// Safari has no prompt event; there the user installs via File > Add to Dock.
(function () {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  let deferred = null;
  const button = () => document.getElementById('install-app');

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event;
    const btn = button();
    if (btn) btn.hidden = false;
  });

  window.addEventListener('appinstalled', () => {
    deferred = null;
    const btn = button();
    if (btn) btn.hidden = true;
  });

  document.addEventListener('click', (event) => {
    const btn = event.target.closest && event.target.closest('#install-app');
    if (!btn || !deferred) return;
    const prompt = deferred;
    deferred = null;
    btn.hidden = true;
    prompt.prompt();
  });
})();
