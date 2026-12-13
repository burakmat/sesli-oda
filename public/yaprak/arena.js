import {
  g,
  ctx,
  setG,
  C,
  S,
  PI,
  R,
  abs,
  floor,
  clamp,
  mix,
  step,
  ease,
  rnd,
  pick,
  rect,
  grad,
  halo,
  line,
  lines,
  poly,
  oval,
  local,
} from './drawing.js';
import { fighter, sheet, sx, sy, SCALE, ink, gold } from './fighters.js';
import { makeStage, drift, lake, bridge, leaf, fronds, vine, Y } from './stage.js';
import { label, crest, diamond, cream, soft, brass, border } from './type.js';
import { score, sfx } from './sound.js';
export { audio } from './sound.js';
const FX = [],
  rings = [],
  echoes = [],
  marks = [],
  camera = { x: 320, z: 1, kick: 0, shake: 0 };
let left,
  right,
  glow = 0,
  hitShade = 0,
  clock = 0;
const cue = 0.295,
  parryWindow = 8 / 60;
const assets = {};
function dust(x, n, side) {
  for (let i = 0; i < n; i++)
    emit(
      x + rnd(-10, 13),
      Y - rnd(0, 2),
      rnd(18, 99) * side,
      rnd(-63, -22),
      rnd(0.13, 0.44),
      pick(['#ffa351', '#e74625', '#ffca6b', '#e97a47']),
      rnd(1, 2.3),
      254,
      'leaf'
    );
}
function emit(x, y, vx, vy, life, c, size = 1, gravity = 235, type = 'spark') {
  FX.push({ x, y, vx, vy, life, c, size, gravity, type, age: 0 });
}
function flash(x, y, kind, dir, n = 1) {
  let blue = kind === 'parry',
    hit = kind === 'cut',
    power = blue ? 1.22 : n;
  let cols = blue
    ? ['#faffff', '#a6ffff', '#84fff5', '#fff4ba']
    : hit
      ? ['#ff5441', '#ffe591', '#ff7338', '#fffacd']
      : ['#ff932d', '#ffffca', '#ffdc69', '#ffae4f'];
  if (!hit) y = Y - 77;
  rings.push({ x, y, kind, power, age: 0, dur: hit ? 0.24 : 0.32, angle: rnd(-0.4, 0.4) });
  for (let f of [left, right]) f.stamp = '';
  for (let i = 0; i < (blue ? 48 : hit ? 25 : 34) * n; i++) {
    let angle = rnd(-PI, PI),
      d = rnd(58, 365) * power;
    emit(
      x,
      y,
      C(angle) * d + (hit ? dir * 100 : 0),
      S(angle) * d * 0.8 - 43,
      rnd(0.142, 0.55),
      pick(cols),
      rnd(0.8, 2.2),
      rnd(140, 574)
    );
  }
  if (hit) {
    let a = dir > 0 ? -0.37 : -2.72;
    marks.push({ x, y, age: 0, angle: a, dur: 0.23, c: n > 1.1 ? '#82fffa' : '#ff874e' });
    for (let i = 0; i < 8 * n; i++)
      emit(
        x,
        y,
        dir * rnd(61, 225),
        rnd(-155, 2),
        rnd(0.32, 0.68),
        pick(['#93223a', '#ff4d23', '#ffc336']),
        rnd(2, 4),
        293,
        'leaf'
      );
  }
  glow = blue ? 0.069 : 0.092 * n;
  camera.shake = blue ? 4 : 3.1 * n;
  camera.kick = blue ? 0.065 : 0.036 * n;
}
function updateFx(dt) {
  for (let list of [FX, marks, rings, echoes]) {
    for (let i = list.length - 1; i >= 0; i--) {
      let p = list[i];
      p.age += dt;
      if (p.age > (p.dur || p.life)) {
        list.splice(i, 1);
        continue;
      }
      if (list === FX) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - 1.6 * dt;
        p.vy += p.gravity * dt;
        if (p.y > Y + 2) {
          p.vy *= -0.24;
          p.y = Y + 2;
          p.vx *= 0.58;
        }
      }
    }
  }
}
function star(x, y, size, col, a = 0) {
  let { p } = local(x, y, a, size, size * 0.91);
  p(col, [-1, 0, -0.16, -0.11, 0, -0.92, 0.11, -0.11, 1, 0, 0.12, 0.12, 0, 1, -0.09, 0.12]);
}
function drawSprite(f, reflection = false) {
  let x = R(f.x + 320 - camera.x),
    ground = Y + 1;
  g.save();
  g.translate(x, ground);
  g.scale(f.sign * SCALE, SCALE);
  if (reflection) {
    g.globalAlpha = 0.23;
    g.scale(1, -0.48);
    for (let i = 0; i < 46; i += 3) {
      g.drawImage(f.pic.canvas, 0, sy - i - 3, 304, 3, -sx + R(S(clock + i * 71)), -i - 3, 304, 3);
    }
  } else g.drawImage(f.pic.canvas, -sx, -sy);
  g.restore();
}
function shadow(f) {
  let x = R(f.x + 320 - camera.x);
  oval('#120d2444', x, Y + 1, 78, 9);
  oval('#12091e78', x, Y + 2, 58, 6);
  oval('#110a21aa', x, Y, 45, 4);
  drawSprite(f, true);
}
function traceBlade(f) {
  if (f.state !== 'strike') return;
  let q = f.age - f.wind;
  if (q < -0.066 || q > 0.172) return;
  let x = R(f.x + 320 - camera.x),
    sign = f.sign;
  let c = f.enemy ? '#ff6b38' : '#5bfff6';
  let p = clamp((q + 0.065) / 0.12),
    opacity = (1 - step(0.023, 0.171, q)) * ease(-0.065, -0.015, q);
  g.save();
  g.translate(x, Y);
  g.scale(sign, 1);
  g.globalAlpha = opacity;
  if (f.style === 2) {
    let b = f.tip[0],
      h = f.tip[1];
    if (f.counter) {
      let frame = clamp(floor((q + 0.065) * 26), 0, 5);
      g.drawImage(assets.slash, frame * 63, 0, 63, 55, 12, -122, 148, 129);
    }
    poly(c + '91', [b - 146, h + 7, b + 23, h - 2, b - 20, h + 10, b - 8, h + 4, b - 68, h + 13]);
    poly('#fffcea', [b - 112, h + 7, b + 25, h - 2, b - 6, h + 3]);
    line(c, b - 122, h + 15, b - 22, h + 5);
  } else {
    let upper = f.style === 1,
      cx = 13,
      cy = upper ? -57 : -64,
      sa = upper ? 1.04 : -2.36,
      ea = upper ? -1.06 : 0.45;
    let head = mix(sa, ea, clamp((p + 0.09) * 1.24)),
      tail = mix(sa, ea, step(-0.005, 0.18, q));
    for (let [r, width, col, a, b] of [
      [118, 23, c + '65', 0, 0],
      [121, 11, c + 'ad', 0.13, 0.05],
      [120, 7, '#fffee4', 0.14, 0],
      [124, 1, '#fffdf6', 0.05, 0.12],
      [112, 1, '#ffffff', 0.31, 0.23],
      [128, 1, c, 0.5, 0.09],
    ]) {
      let pts = [],
        back = [];
      for (let i = 0; i <= 24; i++) {
        let v = i / 24,
          m = mix(a, 1 - b, v),
          angle = mix(tail, head, m),
          radius = r * (0.89 + 0.11 * m),
          inner = radius - width * S(v * PI) ** 0.77;
        pts.push(cx + radius * C(angle), cy + radius * S(angle) * 0.71);
        back.unshift(cx + inner * C(angle), cy + inner * S(angle) * 0.71);
      }
      poly(col, pts.concat(back));
    }
  }
  g.restore();
}
function cues(f) {
  let x = R(f.x + 320 - camera.x),
    sign = f.sign;
  let tipX = x + f.tip[0] * sign,
    tipY = Y + f.tip[1];
  if (f.state === 'strike' && f.wind - f.age <= cue && !f.landed) {
    let a = step(f.wind - cue, f.wind, f.age),
      r = 11 + 7 * S(a * PI);
    let bx = x + (f.hand[0] + (f.tip[0] - f.hand[0]) * 0.8) * sign,
      by = Y + mix(f.hand[1], f.tip[1], 0.8);
    halo(bx, by, 47, '#ff1811', 0.95);
    star(bx, by, r * 1.4, '#c40d28', a * 0.35);
    star(bx, by, r, '#fffad4', a * 0.35);
    star(bx, by, r * 0.63, '#ffcd69', a * 0.35 + 0.74);
    rect('#fff', bx - 2, by - 2, 5, 5);
    halo(bx, by, 13, '#ff4f26');
    halo(x - 20, Y - 86, 31, '#fa3821', 0.52);
  } else if (f.state === 'guard' && f.age < parryWindow) {
    let a = 1 - f.age / parryWindow;
    halo(tipX, tipY, 32, '#38bfff', a);
    star(tipX, tipY, 13 * a, '#dcffff', 0.23);
    g.globalAlpha = a * 0.74;
    lines('#8bfffe', [tipX, tipY, tipX + 8, tipY + 30, tipX + 5, tipY + 52, tipX - 2, tipY + 70], 1);
    g.globalAlpha = 1;
  } else if (f.state === 'idle') {
    let u = ((clock + (f.enemy ? 3 : 0)) % 5.6) / 0.48;
    if (u <= 1) {
      let tx = x + mix(f.hand[0], f.tip[0], u) * sign,
        ty = Y + mix(f.hand[1], f.tip[1], u);
      halo(tx, ty, 16, f.enemy ? '#ff6836' : '#38cfff', S(u * PI));
      star(tx, ty, S(u * PI) * 6, '#fffedf');
    }
  }
}
function drawFx() {
  let dx = 320 - camera.x;
  for (let m of marks) {
    let u = m.age / m.dur,
      z = 1 - u;
    let x = m.x + dx,
      y = m.y;
    let { p } = local(x, y, m.angle);
    g.globalAlpha = z;
    p(m.c, [-97, -1, 12, -6 * z, 150, 0, 7, 5 * z]);
    p('#fffdea', [-114, 0, 0, -3 * z, 147, 0, 18, 3 * z]);
    g.globalAlpha = 1;
  }
  for (let f of rings) {
    let u = f.age / f.dur,
      q = 1 - u,
      x = f.x + dx,
      y = f.y,
      blue = f.kind === 'parry',
      col = blue ? '#45ffff' : '#ff862b';
    let r = R((1 - q ** 3) * 58 * f.power) + 5;
    halo(x, y, 77 * f.power, col, q * 0.56);
    g.globalAlpha = q * q;
    if (f.kind !== 'cut') {
      for (let i = 0; i < 10; i++) {
        let a = i * 0.66 + f.angle,
          pts = [];
        for (let j = 0; j < 6; j++) pts.push(x + C(a + j * 0.09) * r, y + S(a + j * 0.09) * r);
        lines(i % 3 ? col : '#fffee2', pts, q > 0.7 ? 2 : 1);
      }
    }
    star(x, y, 60 * q * f.power, col, f.angle);
    star(x, y, 42 * q * f.power, '#fffcef', f.angle + 0.08);
    star(x, y, 24 * q * f.power, '#fff', f.angle + 0.75);
    halo(x, y, 22, '#fffac6', q);
    if (blue) {
      const frame = Math.min(7, floor(u * 8));
      g.globalAlpha = 1 - u * 0.55;
      g.drawImage(assets.sparkles, frame * 53, 0, 53, 35, R(x) - 82, R(y) - 54, 164, 108);
    }
    g.globalAlpha = 1;
  }
  for (let b of FX) {
    let t = b.age / b.life,
      x = b.x + dx;
    g.globalAlpha = 1 - t ** 2;
    if (b.type === 'spark') {
      let len = (1 - t) * 0.056;
      line(b.c, x - b.vx * len, b.y - b.vy * len, x, b.y, R(b.size));
      rect('#ffffdb', x, b.y, 2, 2);
      if (b.size > 1.9) halo(x, b.y, 9, b.c, 0.66);
    } else leaf(x, b.y, b.size * 0.21, b.age * 12, b.c, '#ffbe48', C(b.age * 13));
    g.globalAlpha = 1;
  }
}
function render() {
  let dx = 320 - camera.x,
    z = camera.z + camera.kick;
  let j = R(rnd(-camera.shake, camera.shake)),
    k = R(rnd(-camera.shake, camera.shake));
  setG(ctx);
  g.save();
  g.translate(320 + j, 213 + k);
  g.scale(z, z);
  g.translate(-320, -213);
  lake(clock, camera, assets);
  drift(clock, false, assets);
  bridge(clock, camera);
  for (let r of rings)
    if (r.kind === 'parry') {
      g.globalAlpha = 0.48 * (1 - ease(0.03, 0.26, r.age));
      rect('#160c31', 0, 0, 640, 360);
      g.globalAlpha = 1;
    }
  for (let f of [left, right]) {
    let needs = rings.length || f.state === 'strike' || f.walk > 0.035 || f.flash > 0 || f.state === 'down' ? 40 : 18;
    let stamp = f.serial + ':' + floor(clock * needs);
    if (f.stamp !== stamp) {
      if (f.state === 'strike' && abs(f.age - f.wind) < 0.081 && f.stamp) {
        let a = sheet();
        a.drawImage(f.pic.canvas, 0, 0);
        echoes.push({ pic: a, x: f.x, age: 0, dur: 0.112, sign: f.sign });
      }
      fighter(f, floor(clock * 24) / 24, rings.at(-1));
      f.stamp = stamp;
    }
    shadow(f);
  }
  for (let f of echoes) {
    g.save();
    g.translate(R(f.x + dx - f.sign * 6), Y);
    g.scale(f.sign * SCALE, SCALE);
    g.globalAlpha = 0.18 * (1 - f.age / f.dur);
    g.drawImage(f.pic.canvas, -sx, -sy);
    g.restore();
  }
  let order = right.state === 'strike' || right.state === 'win' ? [left, right] : [right, left];
  for (let f of order) {
    drawSprite(f);
    traceBlade(f);
    cues(f);
  }
  drawFx();
  g.drawImage(fronds.canvas, R(-50 + dx * 0.19), 0);
  drift(clock, true, assets);
  g.restore();
  g.drawImage(vine.canvas, 0, 0);
  if (glow > 0) {
    g.globalAlpha = glow;
    rect('#fff7bd', 0, 0, 640, 360);
    g.globalAlpha = 1;
  }
  if (hitShade > 0) {
    let v = g.createRadialGradient(320, 180, 105, 320, 180, 356);
    v.addColorStop(0, '#bc133600');
    v.addColorStop(1, '#d41627');
    g.globalAlpha = hitShade;
    rect(v, 0, 0, 640, 360);
    g.globalAlpha = 1;
  }
  hud();
}

// Can ve savunma ayrı okunur. Kalpler yalnız gerçek isabetle eksilir.
const en = () => document.documentElement.lang === 'en';
const tr = (t, e) => (en() ? e : t);
let player = -1,
  match = null,
  endedAt = 0,
  notice = null,
  seenHit = -1,
  received = 0,
  raf = 0,
  previous = 0;
function ribbonHud(f, i) {
  const mirror = i === 1,
    own = player === i;
  const hue = mirror ? '#ff8462' : '#83ffda';
  g.save();
  if (mirror) {
    g.translate(640, 0);
    g.scale(-1, 1);
  }
  poly('#160e24eb', [32, 15, 202, 15, 184, 47, 32, 47], ink, 2);
  lines(brass, [38, 15, 202, 15, 184, 47, 35, 47]);
  line(cream, 41, 15, 132, 15);
  for (let n = 0; n < 3; n++) {
    const x = 56 + n * 25,
      alive = n < f.hp;
    const bounce = f.flash > 0 && n === f.hp ? R(f.flash * 36) : 0;
    g.drawImage(assets.heart, alive ? 64 : 0, 0, 16, 16, x - bounce / 2, 19 - bounce, 23 + bounce, 23 + bounce);
  }
  const guarding = f.state === 'guard';
  const fraction = guarding ? clamp(1 - f.age / f.dur) : clamp(1 - f.lock / 21);
  rect('#502b3a', 132, 35, 50, 4);
  rect(guarding ? '#ffe68f' : f.lock ? '#bf6156' : hue, 132, 35, 50 * fraction, 3);
  if (!f.lock) rect('#fff4ca', 132, 35, 50 * fraction);
  line(hue, 207, 15, 190, 46);
  line(gold, 211, 15, 203, 29);
  g.restore();
  crest(mirror ? 606 : 34, 31, mirror);
  label(mirror ? tr('KİTSUNE', 'KITSUNE') : tr('RONİN', 'RONIN'), mirror ? 482 : 157, 22, soft, 1, 1);
  if (own) {
    let x = mirror ? 574 : 66;
    poly(hue, [x - 6, 52, x + 6, 52, x, 57], ink);
    label(tr('SEN', 'YOU'), x + (mirror ? -19 : 19), 51, soft, 1, 1);
  }
}
function tag(text, y, color = soft, z = 1) {
  let w = R(text.length * 3 * z) + 12;
  poly('#170e24e8', [325 - w, y - 6, 325 + w, y - 6, 315 + w, y + 6 + 7 * z, 315 - w, y + 6 + 7 * z], brass);
  label(text, 320, y, color, z, 1);
}
function hud() {
  ribbonHud(left, 0);
  ribbonHud(right, 1);
  const remain = match ? clamp(Math.ceil(90 - match.tick / 60), 0, 90) : 90;
  oval(ink, 320, 31, 22, 22);
  oval(brass, 320, 30, 21, 21);
  oval(border, 320, 30, 20, 20);
  for (let x of [293, 347]) diamond(x, 30, 3, cream, ink);
  label(String(remain).padStart(2, '0'), 320, 23, remain <= 10 ? '#ff7b58' : soft, 2, 1);
  if (match?.paused) tag(tr('BAĞLANTI BEKLENİYOR', 'RECONNECTING'), 113, soft, 2);
  else if (match?.done && clock - endedAt > 0.92) {
    const won = match.players.indexOf(match.winner);
    const title =
      won < 0
        ? tr('BERABERE', 'DRAW')
        : player < 0
          ? won === 0
            ? 'RONİN'
            : 'KİTSUNE'
          : won === player
            ? tr('ZAFER', 'VICTORY')
            : tr('YENİLGİ', 'DEFEAT');
    g.save();
    g.globalAlpha = ease(0.92, 1.25, clock - endedAt);
    rect(grad(120, 360, '#180e2200', '#120a22c4', '#0c081bee'), 0, 120, 640, 240);
    leaf(320, 188, 1.35, -0.4, '#ff592b', cream);
    label(title, 320, 210, won === player || won < 0 ? soft : '#ffb585', 4, 1, true, 2);
    label([left, right].map((f) => f.parries).join('  /  '), 320, 263, cream, 2, 1);
    label(tr('SAVUŞTURMA', 'PARRIES'), 320, 287, soft, 1, 1);
    g.restore();
  } else if (match && match.tick < 0) {
    tag(String(Math.ceil(-match.tick / 60)), 103, cream, 3);
  } else if (notice && clock - notice.at < 0.49) {
    tag(notice.text, 91, notice.color, 2);
  }
  if (!match?.done) {
    if (match && player < 0) {
      tag(tr('İZLİYORSUN', 'SPECTATING'), 336);
      return;
    }
    if (matchMedia('(pointer: coarse),(max-width: 680px)').matches) return;
    const mine = player === 1 ? right : left;
    const keys = [
      ['A', tr('SOL', 'LEFT'), mine.speed < 0],
      ['D', tr('SAĞ', 'RIGHT'), mine.speed > 0],
      ['J', tr('SALDIR', 'STRIKE'), mine.state === 'strike'],
      ['K', tr('SAVUN', 'GUARD'), mine.state === 'guard'],
    ];
    let x = 320 - keys.reduce((n, k) => n + k[1].length * 3 + 20, 0) + 9;
    for (const [key, title, on] of keys) {
      rect(brass, x, 332, 16, 16);
      rect(on ? cream : ink, x + 1, 333, 14, 14);
      line(cream, x + 1, 332, x + 14, 332);
      label(key, x + 8, 337, on ? ink : cream, 1, 1, false);
      label(title, x + 22, 337, soft);
      x += 40 + title.length * 6;
    }
  }
}

function model(i) {
  const x = i ? 448 : 192;
  return {
    x,
    from: x,
    target: x,
    enemy: !!i,
    sign: i ? -1 : 1,
    walk: 0,
    gait: 0,
    dir: 0,
    state: 'idle',
    hp: 3,
    lock: 0,
    age: 0,
    base: 0,
    speed: 0,
    pic: sheet(),
    flash: 0,
    serial: -1,
    stamp: '',
    parries: 0,
  };
}
function onContact(e) {
  const attack = e.attacker ? right : left,
    defend = e.attacker ? left : right;
  const hit = e.kind === 'hit' || e.kind === 'counter';
  if (hit) {
    const counter = e.kind === 'counter';
    defend.flash = 0.14;
    if (player === 1 - e.attacker) hitShade = 0.38;
    flash(defend.x - attack.sign * 10, Y - 60, 'cut', attack.sign, counter ? 1.36 : 1);
    dust(defend.x, 7, attack.sign);
    sfx(counter ? 'riposte' : 'cut');
  } else {
    const perfect = e.kind === 'parry',
      block = e.kind === 'block';
    notice = {
      at: clock,
      text: perfect ? tr('SAVUŞTURMA', 'PARRY') : block ? tr('BLOK', 'BLOCK') : tr('ÇARPIŞMA', 'CLASH'),
      color: perfect ? '#8dffef' : cream,
    };
    flash((attack.x + defend.x) / 2, Y - 70, e.kind, attack.sign, block ? 0.64 : 1);
    sfx(perfect ? 'deflect' : 'clash');
  }
}
// Sunucu kararlarını yeniden hesaplamadan iki paket arasında akıcı hareket çiz.
export function sync(data, index, initial = false) {
  const fresh = !left || match?.id !== data?.id;
  if (fresh || initial) {
    left = model(0);
    right = model(1);
    Object.assign(camera, { x: 320, z: 1, shake: 0, kick: 0 });
    FX.length = rings.length = marks.length = echoes.length = 0;
    glow = hitShade = 0;
    notice = null;
    seenHit = -1;
  }
  player = index;
  const ending = data?.done && !match?.done;
  match = data;
  if (!data) return;
  received = performance.now();
  for (const [i, f] of [left, right].entries()) {
    const p = data.sides[i];
    if (f.serial !== p.serial) {
      f.stamp = '';
      f.cued = false;
      f.swung = false;
      if (p.state === 'guard' && !initial) sfx('parry');
    }
    f.from = fresh || initial ? p.x : f.x;
    if (initial || fresh) f.x = p.x;
    f.target = p.x;
    Object.assign(f, {
      speed: p.speed,
      hp: p.hp,
      lock: p.lock,
      style: p.style,
      serial: p.serial,
      state: p.state,
      base: p.age / 60,
      age: p.age / 60,
      wind: p.wind / 60,
      dur: p.dur / 60,
      recover: (p.dur - p.wind) / 60,
      counter: p.counter,
      parries: p.parries,
    });
  }
  if (data.event && seenHit !== data.event.tick) {
    seenHit = data.event.tick;
    if (!initial && !fresh) onContact(data.event);
  }
  if (ending || fresh || initial) {
    endedAt = clock - (initial || fresh ? 1.4 : 0);
    if (ending && !initial && !fresh) sfx('end');
  }
}
function update(f, dt, elapsed) {
  let prev = f.x;
  f.x = mix(f.from, f.target, clamp(elapsed / 0.049));
  f.age = f.base + (match?.done ? clock - endedAt : match?.paused || match?.freeze ? 0 : Math.min(0.064, elapsed));
  f.flash = Math.max(0, f.flash - dt);
  if (f.speed) f.dir = Math.sign(f.speed) * f.sign;
  f.gait += (f.x - prev) * f.sign * 0.105;
  f.walk = mix(f.walk, f.speed ? 1 : 0, 1 - Math.exp(-22 * dt));
  f.landed = f.age >= f.wind;
  if (f.state === 'strike') {
    if (!f.cued && f.wind - f.age <= cue) {
      f.cued = true;
      if (player < 0 || player !== Number(f.enemy)) sfx('tell');
    }
    if (!f.swung && f.wind - f.age < 0.09) {
      f.swung = true;
      sfx(f.counter ? 'dash' : 'swing');
      dust(f.x - 14 * f.sign, 4, -f.sign);
    }
  }
}
function frame(now) {
  const dt = clamp((now - previous) / 1000, 0, 0.052),
    elapsed = Math.max(0, (now - received) / 1000);
  previous = now;
  if (!match?.paused) {
    clock += dt;
    for (const f of [left, right]) update(f, dt, elapsed);
    camera.shake *= Math.exp(-18 * dt);
    camera.kick *= Math.exp(-10 * dt);
    camera.x = mix(camera.x, clamp((left.x + right.x) / 2, 107, 533), 1 - Math.exp(-dt * 7));
    camera.z = mix(
      camera.z,
      match?.done ? 1.17 : clamp(1 + (256 - right.x + left.x) * 0.00078, 1, 1.14),
      1 - Math.exp(-dt * 4)
    );
    glow = Math.max(0, glow - 2 * dt);
    hitShade = Math.max(0, hitShade - dt * 1.6);
    updateFx(dt);
    if (match && !match.done && match.tick >= 0) score('fight');
  }
  render();
  raf = requestAnimationFrame(frame);
}
export function visible(on) {
  if (on && !raf) {
    previous = performance.now();
    raf = requestAnimationFrame(frame);
  }
  if (!on && raf) {
    cancelAnimationFrame(raf);
    raf = 0;
  }
}
export async function init() {
  const files = {
    valley: 'valley',
    petals: 'particle_leaf_pink',
    rays: 'raylight',
    heart: 'heart',
    sparkles: 'boost_sparkles',
    slash: 'slash_circular',
  };
  await Promise.all(
    Object.entries(files).map(async ([key, file]) => {
      const image = new Image();
      image.src = new URL('./art/' + file + '.png', import.meta.url).href;
      await image.decode();
      assets[key] = image;
    })
  );
  makeStage(assets.valley);
  sync(null, -1);
}
