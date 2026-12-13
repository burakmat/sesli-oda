'use strict';

// Tek saat ve iki eşit oyuncu. İstemciler yalnız tuş durumlarını yollar.
// Bütün süreler 60 Hz'lik sunucu adımlarındadır. Bot da aynı kurallara tabidir.
const { randomUUID } = require('node:crypto');
const HZ = 60;
const COUNTDOWN = 3 * HZ;
const LIMIT = 90 * HZ;
const PARRY = 8;
const MIN_GUARD = 8;
const GUARD = 36;
const GUARD_LOCK = 21;
const GAP = 83;
const WIND = [27, 23, 25];
const reach = [121, 119, 133];
const distance = g => g.sides[1].x - g.sides[0].x;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function side(x) {
  return { x, hp: 3, state: 'idle', age: 0, dur: 0, style: 0, seq: 0, wind: 0, serial: 0,
    move: 0, direction: 0, speed: 0, held: false, lock: 0, parries: 0, counter: false };
}
function create(players, bot = -1) {
  return { id: randomUUID(), players: players.slice(), bot, tick: -COUNTDOWN, freeze: 0,
    sides: [side(192), side(448)], done: false, winner: null, reason: '', event: null,
    brain: { wait: 31, react: -1, blockUntil: 0 }, paused: false };
}
function enter(f, state, dur = 0) {
  f.state = state;
  f.age = 0;
  f.dur = dur;
  f.speed = 0;
  f.serial++;
}
function finish(g, index, reason) {
  g.done = true;
  g.paused = false;
  g.winner = g.players[index] ?? null;
  g.reason = reason;
  g.sides.forEach((f, i) => {
    f.move = 0;
    enter(f, index < 0 ? 'idle' : i === index ? 'win' : 'down');
  });
}
function lower(f) {
  f.lock = GUARD_LOCK;
  enter(f, 'lower', 11);
}
function input(g, index, move, guard, attack) {
  const f = g.sides[index];
  if (!f || g.done || g.paused || g.tick < 0) return;
  // Yönler ekrana göredir. K'den önce tutulan yön veya otomatik tekrar sayılmaz.
  const turn = guard && f.held && !f.move && move !== 0;
  f.move = move;
  const raise = guard && !f.held;
  f.held = guard;
  if (f.state === 'guard' && !guard && f.age >= MIN_GUARD) lower(f);
  const counter = f.state === 'success';
  if (g.freeze && !counter) return;
  if (raise && !f.lock && f.state === 'idle') {
    f.direction = 0;
    enter(f, 'guard', GUARD);
  } else if (turn && f.state === 'guard') {
    // Bir kez yön seçilince gard biter. Tuşu bırakmak veya diğer yöne basmak seçimi değiştirmez.
    f.direction = move;
    enter(f, 'deflect', PARRY);
  } else if (attack && (counter || f.state === 'idle')) {
    // J tek başına sıradaki saldırıyı yapar. Yön + J, rakibin okuyacağı tarafı seçer.
    f.style = counter ? 2 : move ? (move < 0 ? 0 : 1) : f.seq++ % 3;
    f.direction = f.style === 1 ? 1 : -1;
    f.wind = counter ? 10 : WIND[f.style];
    f.counter = counter;
    enter(f, 'strike', f.wind + (counter ? 22 : 26));
  }
}

function bounds(g) {
  const [a, b] = g.sides;
  a.x = clamp(a.x, 34, 606 - GAP);
  b.x = clamp(b.x, 34 + GAP, 606);
  if (distance(g) < GAP) {
    const mid = (a.x + b.x) / 2;
    a.x = mid - GAP / 2;
    b.x = mid + GAP / 2;
  }
}
function separate(g, d) {
  // Kenara sıkışan oyuncunun da kendini toparlayacağı mesafe kalsın.
  const width = Math.max(distance(g), d);
  const mid = clamp((g.sides[0].x + g.sides[1].x) / 2, 34 + width / 2, 606 - width / 2);
  g.sides[0].x = mid - width / 2;
  g.sides[1].x = mid + width / 2;
}
function impact(g, kind, attacker, pause) {
  g.event = { kind, attacker, tick: g.tick };
  g.freeze = pause;
}
function resolve(g, i) {
  const a = g.sides[i], b = g.sides[1 - i];
  if (distance(g) > reach[a.style]) return;
  if (b.state === 'strike' && b.age <= b.wind && b.wind - b.age <= 3 && distance(g) <= reach[b.style]) {
    // Yakın zamanlı iki geçerli vuruşta ilk koltuğun önceliği yok.
    for (const f of g.sides) enter(f, 'recoil', 20);
    impact(g, 'clash', i, 4);
    separate(g, 137);
  } else if (b.state === 'deflect' && b.direction === a.direction) {
    b.lock = GUARD_LOCK;
    b.parries++;
    enter(a, 'recoil', 41);
    enter(b, 'success', 26);
    impact(g, 'parry', i, 6);
    separate(g, 112);
  } else if (b.state === 'guard') {
    enter(a, 'recoil', 22);
    enter(b, 'block', 16);
    b.lock = GUARD_LOCK + 8;
    impact(g, 'block', i, 3);
    separate(g, 126);
  } else {
    const miss = b.state === 'deflect' ? 'wrong' : b.state === 'lower' && b.direction ? 'early' : '';
    b.hp--;
    enter(b, 'hurt', 26);
    impact(g, a.counter ? 'counter' : 'hit', i, b.hp ? 5 : 9);
    if (miss) g.event.miss = miss;
    if (!b.hp) {
      separate(g, 151);
      finish(g, i, 'ko');
    } else separate(g, 174);
  }
}

function computer(g, random) {
  const i = g.bot, f = g.sides[i], foe = g.sides[1 - i], ai = g.brain;
  const gap = distance(g);
  if (foe.state === 'strike' && ai.react !== foe.serial) {
    ai.react = foe.serial;
    const r = random();
    ai.raiseAt = r < .77 ? foe.wind - 14 : -1;
    ai.turnAt = r < .38 ? foe.wind - 5 : -1;
    ai.direction = r < .32 ? foe.direction : -foe.direction;
  }
  ai.wait--;
  let move = 0, attack = false;
  if (f.state === 'success') attack = f.age > 7;
  else if (f.state === 'guard' && foe.state === 'strike' && ai.turnAt >= 0 && foe.age >= ai.turnAt) {
    move = ai.direction;
    ai.turnAt = -1;
  } else if (f.state === 'idle') {
    if (foe.state === 'strike' && foe.age >= ai.raiseAt && ai.raiseAt >= 0 &&
        foe.wind > foe.age && gap < 174 && !f.lock) {
      ai.blockUntil = g.tick + 18;
      ai.wait = 21;
    } else if (foe.state === 'strike' && foe.age < foe.wind && ai.raiseAt >= 0 && !f.lock && gap < 182) {
      // İlk hazırlıkta kılıcını kaldırmaz, seçtiği ana kadar bekler.
      move = 0;
    } else if (gap > 143) move = i ? -1 : 1;
    else if (ai.wait <= 0) {
      attack = true;
      move = random() < .5 ? -1 : 1;
      ai.wait = 71 + Math.floor(random() * 29);
    } else if (gap < 103) move = i ? 1 : -1;
  }
  input(g, i, move, ai.blockUntil > g.tick, attack);
}

function step(g, random = Math.random) {
  if (g.done || g.paused) return;
  g.event = null;
  if (g.freeze > 0) { g.freeze--; return; }
  if (++g.tick < 0) return;
  if (g.bot >= 0) computer(g, random);
  const before = g.sides.map(f => f.x);
  for (const [i, f] of g.sides.entries()) {
    if (f.lock > 0) f.lock--;
    f.age++;
    // Son adımda da temas geçerli. Bir sonraki adımda açık kalır.
    if (f.state === 'deflect') {
      if (f.age > PARRY) lower(f);
    } else if (f.state === 'guard' && (f.age >= GUARD || (!f.held && f.age > MIN_GUARD))) lower(f);
    else if (f.dur && f.age >= f.dur) enter(f, 'idle');
    if (f.state === 'idle') f.x += f.move * (f.move === (i ? -1 : 1) ? 2.55 : 2.17);
    if (f.state === 'strike' && f.age <= f.wind && f.age > f.wind - 6) {
      f.x += (i ? -1 : 1) * (f.counter ? 6 : 5);
    }
  }
  bounds(g);
  for (const [i, f] of g.sides.entries()) {
    f.speed = f.state === 'idle' ? f.x - before[i] : 0;
    if (f.state === 'strike' && f.age === f.wind) resolve(g, i);
  }
  if (!g.done && g.tick >= LIMIT) {
    const diff = g.sides[0].hp - g.sides[1].hp;
    finish(g, diff === 0 ? -1 : diff > 0 ? 0 : 1, 'time');
  }
}

function frame(g) {
  return { id: g.id, tick: g.tick, freeze: g.freeze, paused: g.paused, event: g.event,
    sides: g.sides.map(({ x, hp, state, age, dur, serial, speed, style, wind, counter, lock, parries, direction }) =>
      ({ x: Math.round(x * 10) / 10, hp, state, age, dur, serial, speed, style, wind, counter, lock, parries, direction })) };
}
function view(g) {
  return !g ? null : { ...frame(g), players: g.players, bot: g.bot, done: g.done, winner: g.winner, reason: g.reason };
}

function setup({ io, getRoom, postSystem, BOT }) {
  const timers = new Map();
  function clear(code) {
    clearInterval(timers.get(code));
    timers.delete(code);
  }
  function send(room) {
    io.to(room.code).emit('yaprak', view(room.yaprak));
  }
  function complete(room) {
    clear(room.code);
    send(room);
    const name = room.yaprak.winner;
    postSystem(room, name ? `${name === BOT ? 'Bilgisayar' : name} Kızıl Yaprak düellosunu kazandı.` : 'Kızıl Yaprak düellosu berabere bitti.');
  }
  function left(room, name) {
    const g = room.yaprak;
    if (!g || g.done || !g.players.includes(name)) return;
    finish(g, 1 - g.players.indexOf(name), 'left');
    complete(room);
  }
  function start(room, by, players) {
    clear(room.code);
    const pair = players.length === 1 ? [players[0], BOT] : players;
    const g = room.yaprak = create(pair, pair.indexOf(BOT));
    g.withRoomBot = players.includes(BOT);
    postSystem(room, `${by} Kızıl Yaprak düellosunu başlattı.`);
    send(room);
    let last = performance.now(), debt = 0, stamp = '';
    timers.set(room.code, setInterval(() => {
      const now = performance.now();
      debt += Math.min(100, now - last);
      last = now;
      const present = new Set(Array.from(room.users.values(), u => u.name));
      const missing = g.players.some(n => n !== BOT && !present.has(n));
      if (missing !== g.paused) {
        g.paused = missing;
        for (const f of g.sides) { f.held = false; f.move = 0; }
        send(room);
      }
      if (missing) { debt = 0; return; }
      while (debt >= 1000 / HZ) {
        debt -= 1000 / HZ;
        step(g);
        if (g.done) return complete(room);
        const next = g.sides[0].serial + '/' + g.sides[1].serial;
        const important = g.event || stamp !== next || g.tick === 0;
        stamp = next;
        if (!important && (g.freeze || g.tick % 3)) continue;
        const data = frame(g);
        for (const id of room.users.keys()) {
          const s = io.sockets.sockets.get(id);
          if (s?.data.yaprakRoom === room.code) (important ? s : s.volatile).emit('yaprak:frame', data);
        }
      }
    }, 1000 / HZ));
  }
  function bind(socket, code) {
    const current = () => code() && getRoom(code());
    let nextAllowed = 0;
    socket.on('yaprak:watch', on => {
      const room = current();
      if (!room) return;
      socket.data.yaprakRoom = on === true ? room.code : null;
      if (on === true) socket.emit('yaprak', view(room.yaprak));
    });
    socket.on('yaprak:input', data => {
      const room = current(), g = room?.yaprak;
      if (!g || g.done || !data || data.id !== g.id || ![-1, 0, 1].includes(data.move) ||
          typeof data.guard !== 'boolean' || typeof data.attack !== 'boolean') return;
      const i = g.players.indexOf(room.users.get(socket.id)?.name);
      if (i < 0 || i === g.bot) return;
      // Kısa tuş çiftlerini ve bırakmayı koru, sürekli saldırı paketlerini sınırla.
      const now = performance.now();
      const attack = data.attack && now >= nextAllowed;
      if (attack) nextAllowed = now + 65;
      input(g, i, data.move, data.guard, attack);
    });
    socket.on('yaprak:resign', id => {
      const room = current();
      if (room?.yaprak && room.yaprak.id === id) left(room, room.users.get(socket.id)?.name);
    });
  }
  return { start, bind, left, clear, view };
}
module.exports = { setup, create, input, step, view };
