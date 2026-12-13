'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, client, ack, next } = require('./helpers');
const { create, input, step, view } = require('../games/yaprak');

const closeDuel = () => {
  const g = create(['Ak', 'Al']);
  g.tick = 0;
  g.sides[0].x = 250;
  g.sides[1].x = 390;
  return g;
};
const advance = (g, count) => { for (let i = 0; i < count; i++) step(g); };
const attack = (g, i) => input(g, i, 0, false, true);
const guard = (g, i, held = true) => input(g, i, 0, held, false);

test('Kızıl Yaprak: iki tarafta da üçüncü net isabet bitirir, uzaktan vuruş boşa gider', () => {
  for (const i of [0, 1]) {
    const g = create(['Ak', 'Al']);
    attack(g, i);
    assert.equal(g.sides[i].state, 'idle');
    advance(g, 180);
    attack(g, i);
    advance(g, 65);
    assert.equal(g.sides[1 - i].hp, 3);
    for (const hp of [2, 1, 0]) {
      g.sides[0].x = 250;
      g.sides[1].x = 390;
      attack(g, i);
      advance(g, 65);
      assert.equal(g.sides[1 - i].hp, hp);
      assert.equal(g.done, hp === 0);
    }
    assert.equal(g.winner, g.players[i]);
    assert.equal(g.sides[1 - i].state, 'down');
    const end = view(g);
    attack(g, 1 - i);
    advance(g, 60);
    assert.deepEqual(view(g), end);
  }
});

test('Kızıl Yaprak: son sekiz adım savuşturma, dokuzuncusu blok. Karşı vuruş bir can alır', () => {
  for (const late of [8, 9]) {
    const g = closeDuel();
    attack(g, 0);
    advance(g, g.sides[0].wind - late);
    guard(g, 1);
    advance(g, late);
    assert.equal(g.sides[1].hp, 3);
    assert.equal(g.event.kind, late === 8 ? 'parry' : 'block');
    assert.equal(g.sides[1].parries, late === 8 ? 1 : 0);
    attack(g, 1);
    if (late === 8) {
      assert.ok(g.sides[1].counter);
      advance(g, g.freeze + g.sides[1].wind);
      assert.equal(g.event.kind, 'counter');
      assert.equal(g.sides[0].hp, 2);
    } else assert.equal(g.sides[1].state, 'block');
  }
});

test('Kızıl Yaprak: boşa savunma, basılı tutma ve hızlı bırakıp basma pencereyi yenilemez', () => {
  const g = closeDuel(), f = g.sides[1];
  guard(g, 1);
  advance(g, 13);
  guard(g, 1);
  assert.equal(f.age, 13);
  guard(g, 1, false);
  assert.equal(f.lock, 21);
  for (let i = 0; i < 21; i++) {
    guard(g, 1); guard(g, 1, false);
    assert.notEqual(f.state, 'guard');
    step(g);
  }
  guard(g, 1);
  assert.equal(f.state, 'guard');
  advance(g, 75);
  guard(g, 1);
  assert.equal(f.state, 'idle');
  attack(g, 0);
  advance(g, g.sides[0].wind);
  assert.equal(f.hp, 2);
});

test('Kızıl Yaprak: eşzamanlı çarpışma, süre ve tek kişilik bilgisayar rakibi', () => {
  const g = closeDuel();
  attack(g, 0); attack(g, 1);
  advance(g, 27);
  assert.equal(g.event.kind, 'clash');
  assert.deepEqual(g.sides.map(f => f.hp), [3, 3]);
  advance(g, 5500);
  assert.equal(g.reason, 'time');
  assert.equal(g.winner, null);
  const solo = create(['Ak', 'Bot'], 1);
  advance(solo, 1200);
  assert.equal(solo.winner, 'Bot');
  assert.equal(solo.sides[0].hp, 0);
});

function until(socket, event, predicate, delay = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(event, onEvent); reject(new Error(event + ' zaman aşımı')); }, delay);
    function onEvent(value) {
      if (!predicate(value)) return;
      clearTimeout(timer);
      socket.off(event, onEvent);
      resolve(value);
    }
    socket.on(event, onEvent);
  });
}

test('Kızıl Yaprak: iki soket, salt izleme, kimlik kontrolü, bağlantı kopması ve rövanş', async t => {
  const srv = await startServer({ env: { REJOIN_GRACE_MS: '1000' } });
  const clients = [];
  t.after(async () => { clients.forEach(c => c.close()); await srv.stop(); });
  async function join(name) {
    const s = await client(srv.url, name);
    clients.push(s);
    const res = await ack(s, 'join', { token: s.token, clientId: name });
    assert.ok(!res.error);
    return [s, res.yaprak];
  }
  const [a] = await join('Ak');
  const [b] = await join('Al');
  const lobby = { game: 'yaprak' };
  const opened = until(a, 'lobbies', l => l.yaprak?.players.length === 1);
  a.emit('bot:set', false);
  a.emit('lobby:open', lobby);
  await opened;
  const joined = until(a, 'lobbies', l => l.yaprak?.players.length === 2);
  b.emit('lobby:join', lobby);
  await joined;
  const started = next(a, 'yaprak');
  a.emit('lobby:start', lobby);
  const game = await started;
  assert.deepEqual(game.players, ['Ak', 'Al']);
  const [c, late] = await join('Göz');
  assert.equal(late.id, game.id);
  for (const s of [a, b, c]) s.emit('yaprak:watch', true);
  const action = { id: game.id, move: 1, guard: false, attack: true };
  await until(c, 'yaprak:frame', f => f.tick >= 0);
  c.emit('yaprak:resign', game.id);
  c.emit('yaprak:input', action);
  a.emit('yaprak:input', { ...action, id: 'önceki' });
  b.emit('yaprak:input', { ...action, move: 999 });
  const unchanged = await until(a, 'yaprak:frame', f => f.tick >= 6);
  assert.deepEqual(unchanged.sides.map(f => f.state), ['idle', 'idle']);
  const seen = [a, b, c].map(s => until(s, 'yaprak:frame', f => f.sides[1].state === 'guard'));
  b.emit('yaprak:input', { ...action, move: 0, attack: false, guard: true });
  const states = await Promise.all(seen);
  assert.deepEqual(states[0], states[1]);
  assert.deepEqual(states[1], states[2]);
  const paused = until(a, 'yaprak', g => g.paused);
  b.close();
  await paused;
  const resumed = until(a, 'yaprak', g => !g.paused && !g.done);
  const [b2, restored] = await join('Al');
  assert.equal(restored.id, game.id);
  await resumed;
  const ended = until(c, 'yaprak', g => g.done);
  b2.emit('yaprak:resign', game.id);
  assert.equal((await ended).winner, 'Ak');
  const again = until(a, 'lobbies', l => l.yaprak?.players.length === 2);
  a.emit('lobby:open', { ...lobby, again: true });
  await again;
  const later = until(b2, 'yaprak', g => g.id !== game.id);
  a.emit('lobby:start', lobby);
  const rematch = await later;
  assert.deepEqual(rematch.sides.map(f => f.hp), [3, 3]);
  const left = until(a, 'yaprak', g => g.done);
  b2.close();
  assert.equal((await left).reason, 'left');
});
