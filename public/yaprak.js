'use strict';

// Kızıl Yaprak. Oyun açılana dek çizimler ve sesler yüklenmez.
// Tek soket, odanın ses kanalı ve ortak lobi kullanılır.
(() => {
  const root = $('game-yaprak'), canvas = $('yaprak-canvas');
  const keys = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyJ: 'attack', KeyK: 'guard' };
  const held = new Map();
  let fadeTimer;
  const guardButton = root.querySelector('[data-yk="guard"]');
  function meter() {
    const f = game?.sides[slot];
    if (!f || !$('yaprak-touch').offsetWidth) return;
    const guarding = f.state === 'guard';
    const fraction = 1 - (guarding ? f.age / f.dur : f.lock / 21);
    guardButton.style.setProperty('--guard', Math.max(0, fraction * 100) + '%');
    guardButton.classList.toggle('waiting', f.lock > 0);
    guardButton.classList.toggle('raised', guarding);
  }
  let game = null, slot = -1, active = false, supported = true, loading = null, scene = null, sound = true;
  const shown = () => !root.hidden && !$('games').hidden && !document.hidden && root.getClientRects().length > 0;
  const playing = () => active && slot >= 0 && game && !game.done && !game.paused && socket.connected;
  const name = n => n === BOT_NAME ? (I18N.lang === 'en' ? 'Computer' : 'Bilgisayar') : n;
  const controls = () => [...held.values()];

  function send(attack = false) {
    if (!playing()) return;
    const values = controls();
    socket.emit('yaprak:input', {
      id: game.id, move: Number(values.includes('right')) - Number(values.includes('left')),
      guard: values.includes('guard'), attack
    });
  }
  function clear() {
    if (!held.size) return;
    held.clear();
    send();
  }
  function down(id, action) {
    if (!playing() || held.has(id)) return;
    held.set(id, action);
    send(action === 'attack');
  }
  function up(id) {
    if (held.delete(id)) send();
  }
  function audio() {
    clearTimeout(fadeTimer);
    const audible = active && game && !game.paused && sound;
    if (audible && game.done) {
      fadeTimer = setTimeout(() => scene?.audio(audioCtx, sfxBus, false, sound), 1350);
    } else scene?.audio(audioCtx, sfxBus, Boolean(audible), sound);
  }
  function display() {
    const next = shown();
    if (!next) clear();
    const changed = next !== active;
    active = next;
    if (changed && socket.connected) socket.emit('yaprak:watch', active);
    if (active && !loading) {
      loading = import('/yaprak/arena.js?v=1').then(async mod => {
        await mod.init();
        scene = mod;
        scene.sync(game, slot, true);
        scene.visible(active);
        audio();
      }).catch(err => {
        console.error('Kızıl Yaprak', err);
        $('yaprak-status').textContent = 'Sahne yüklenemedi. Sayfayı yenile.';
        loading = null;
      });
    }
    scene?.visible(active);
    audio();
  }
  function toolbar() {
    const live = game && !game.done;
    const status = $('yaprak-status');
    root.classList.toggle('no-server', !supported);
    if (!supported) status.textContent = 'Kızıl Yaprak bu sunucuda henüz etkin değil.';
    else if (!game) status.textContent = 'Kızıl Yaprak';
    else if (game.done) status.textContent = game.winner ? name(game.winner) + ' kazandı' : 'Berabere';
    else status.textContent = game.players.map(name).join('  ×  ');
    $('yaprak-touch').hidden = !live || slot < 0;
    $('yaprak-end').hidden = !live || slot < 0;
    $('yaprak-again').hidden = !game?.done || slot < 0 || Boolean(lobbies.yaprak);
    $('yaprak-help').hidden = Boolean(live && slot < 0);
    $('yaprak-help').textContent = matchMedia('(pointer: coarse),(max-width: 680px)').matches
      ? 'Savun tuşuna son anda bas, ardından Saldır ile karşılık ver.'
      : 'A / D hareket · J saldır · K savun. Son anda savunup J ile karşılık ver.';
    $('yaprak-sound').textContent = sound ? 'Ses açık' : 'Ses kapalı';
    $('yaprak-sound').setAttribute('aria-pressed', String(sound));
  }
  function set(data, available = true) {
    supported = available;
    const refresh = game?.id !== data?.id || game?.paused !== data?.paused;
    if (refresh || data?.done) held.clear();
    game = data || null;
    slot = game?.players.indexOf(myName) ?? -1;
    renderLobby('yaprak');
    toolbar();
    scene?.sync(game, slot, refresh);
    display();
  }
  LOBBY.yaprak = {
    title: 'Kızıl Yaprak', tab: 'yaprak', running: () => Boolean(game && !game.done),
    last: () => game, hint: 'Tek başına bilgisayarla oyna veya odadan bir rakip bekle.'
  };
  window.setYaprak = (data, available) => {
    const watching = active;
    set(data, available);
    // Yeni soket aynı maçla geri gelebilir. Eski soketin aboneliği taşınmaz.
    if (watching && active && available && socket.connected) socket.emit('yaprak:watch', true);
  };
  socket.on('yaprak', data => set(data, supported));
  socket.on('yaprak:frame', frame => {
    if (!game || game.done || frame.id !== game.id || frame.tick < game.tick) return;
    const start = game.tick < 0 && frame.tick >= 0;
    Object.assign(game, frame);
    if (start) send();
    scene?.sync(game, slot);
    if (active) meter();
  });
  socket.on('lobbies', toolbar);
  socket.on('disconnect', () => held.clear());
  $('yaprak-sound').onclick = () => { sound = !sound; toolbar(); audio(); };
  $('yaprak-again').onclick = () => lobbyEmit('lobby:open', 'yaprak', { again: true });
  confirmButton($('yaprak-end'), 'Emin misin? Tekrar bas', () => {
    if (game && !game.done && slot >= 0 && socket.connected) socket.emit('yaprak:resign', game.id);
  });
  $('yaprak-full').hidden = !root.requestFullscreen;
  $('yaprak-full').onclick = () => {
    const promise = document.fullscreenElement === root ? document.exitFullscreen() : root.requestFullscreen();
    promise.catch(() => {});
  };
  document.addEventListener('fullscreenchange', () => {
    $('yaprak-full').textContent = document.fullscreenElement === root ? 'Küçült' : 'Tam ekran';
  });
  // Ok tuşları odadaki oynatıcının zamanını değiştirmesin. Sohbet yazarken oyun tuş yakalamaz.
  window.addEventListener('keydown', e => {
    const action = keys[e.code];
    if (!action || !playing() || e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) down(e.code, action);
  }, true);
  window.addEventListener('keyup', e => up(e.code));
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', display);
  document.addEventListener('langchange', toolbar);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  for (const el of [canvas, ...root.querySelectorAll('[data-yk]')]) {
    el.addEventListener('pointerdown', e => {
      if (!playing()) return;
      const action = el.dataset.yk || (e.pointerType === 'mouse' && (e.button === 2 ? 'guard' : e.button === 0 ? 'attack' : null));
      if (!action) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      down(e.pointerId, action);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(event, e => up(e.pointerId));
  }
  const observer = new MutationObserver(display);
  for (const node of [root, $('games'), $('room-screen')]) observer.observe(node, { attributes: true, attributeFilter: ['hidden'] });
  renderLobby('yaprak');
  display();
})();
