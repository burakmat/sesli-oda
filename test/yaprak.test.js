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

test('Kızıl Yaprak: tek başına gard son karede bile yalnızca blok yapar', () => {
  for (const left of [1, 8, 18]) {
    const g = closeDuel();
    attack(g, 0);
    advance(g, g.sides[0].wind - left);
    guard(g, 1);
    advance(g, left);
    assert.equal(g.event.kind, 'block');
    assert.equal(g.sides[1].hp, 3);
    assert.equal(g.sides[1].parries, 0);
    attack(g, 1);
    assert.equal(g.sides[1].state, 'block');
  }
});

test('Kızıl Yaprak: iki koltuk ve iki yön için son sekiz adım, yanlış yön, erken seçim ve karşı vuruş', () => {
  for (const i of [0, 1]) for (const direction of [-1, 1]) for (const left of [1, 8, 9]) {
    for (const correct of [false, true]) {
      const g = closeDuel(), j = 1 - i;
      input(g, i, direction, false, true);
      assert.equal(view(g).sides[i].direction, direction);
      guard(g, j);
      advance(g, g.sides[i].wind - left);
      const selected = correct ? direction : -direction;
      input(g, j, selected, true, false);
      guard(g, j);
      input(g, j, -selected, true, false);
      guard(g, j, false);
      assert.equal(view(g).sides[j].direction, selected);
      assert.equal(g.sides[j].state, 'deflect');
      advance(g, left);
      if (!correct || left > 8) {
        assert.equal(g.event.kind, 'hit');
        assert.equal(g.event.miss, left > 8 ? 'early' : 'wrong');
        assert.equal(g.sides[j].hp, 2);
        assert.equal(g.sides[j].parries, 0);
        continue;
      }
      assert.equal(g.event.kind, 'parry');
      assert.equal(g.sides[j].parries, 1);
      assert.equal(g.sides[j].hp, 3);
      attack(g, j);
      assert.ok(g.sides[j].counter);
      advance(g, g.freeze + g.sides[j].wind);
      assert.equal(g.event.kind, 'counter');
      assert.equal(g.sides[i].hp, 2);
    }
  }
});

test('Kızıl Yaprak: tutulan yön gardı tetiklemez, boşa savuşturma kilitlenir', () => {
  const g = closeDuel(), f = g.sides[1];
  input(g, 1, -1, false, false);
  input(g, 1, -1, true, false);
  advance(g, 3);
  input(g, 1, -1, true, false);
  assert.equal(f.state, 'guard');
  guard(g, 1);
  input(g, 1, 1, true, false);
  advance(g, 9);
  assert.equal(f.state, 'lower');
  assert.equal(f.lock, 21);
  for (let n = 0; n < 21; n++) {
    guard(g, 1, false);
    guard(g, 1);
    input(g, 1, -1, true, false);
    assert.ok(!['guard', 'deflect'].includes(f.state));
    step(g);
  }
});

test('Kızıl Yaprak: bot da önce gard alır ve yönü zamanında seçer', () => {
  for (const [chance, result] of [[.1, 'parry'], [.36, 'hit'], [.5, 'block']]) {
    const g = closeDuel();
    g.bot = 1;
    attack(g, 0);
    const states = new Set();
    for (let n = 0; n < g.sides[0].wind; n++) {
      step(g, () => chance);
      states.add(g.sides[1].state);
    }
    assert.ok(states.has('guard'));
    assert.equal(states.has('deflect'), result !== 'block');
    assert.equal(g.event.kind, result);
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
  const turn = [a, b, c].map(s => until(s, 'yaprak:frame', f => f.sides[1].state === 'deflect'));
  b.emit('yaprak:input', { ...action, move: -1, attack: false, guard: true });
  for (const frame of await Promise.all(turn)) assert.equal(frame.sides[1].direction, -1);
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
