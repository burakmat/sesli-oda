import { g, setG, layer, local, rect, line, poly, grad, halo, clamp, R } from './drawing.js';
import { label, diamond, soft, cream, brass, border } from './type.js';

const aqua = '#71fff0',
  amber = '#ffbf62',
  red = '#ff7959';
const touch = matchMedia('(pointer: coarse), (max-width: 680px)');
const text = (tr, en) => (document.documentElement.lang === 'en' ? en : tr);
const keys = [
  { id: 'left', key: 'A', x: 37, color: cream, dir: -1, title: ['SOL', 'LEFT'] },
  { id: 'right', key: 'D', x: 136, color: cream, dir: 1, title: ['SAĞ', 'RIGHT'] },
  { id: 'attack', key: 'J', x: 411, color: red, title: ['SALDIR', 'STRIKE'] },
  { id: 'guard', key: 'K', x: 510, color: '#91e1ff', title: ['SAVUN', 'GUARD'] },
];
export function setupControls() {
  for (const item of keys) {
    const el = document.querySelector('#yaprak-touch [data-yk="' + item.id + '"]');
    if (!el) continue;
    el.style.setProperty('--key-x', item.x / 6.4 + '%');
    item.surface = layer(76, 56);
    item.surface.canvas.setAttribute('aria-hidden', 'true');
    el.prepend(item.surface.canvas);
  }
}

function plate(x, y, w, h, fill, stroke, cut = 4) {
  poly(
    fill,
    [
      x + cut,
      y,
      x + w - cut,
      y,
      x + w,
      y + cut,
      x + w,
      y + h - cut,
      x + w - cut,
      y + h,
      x + cut,
      y + h,
      x,
      y + h - cut,
      x,
      y + cut,
    ],
    stroke
  );
}
function arrow(x, y, sign, color) {
  const { p, l } = local(x, y, 0, sign, 1);
  p(color, [-10, -3, 0, -3, 0, -8, 10, 0, 0, 8, 0, 3, -10, 3, -7, 0], border);
  l('#fff9db', [-8, -2, 1, -2, 1, -6, 7, -1]);
}
function symbol(item, x, y) {
  if (item.dir) return arrow(x, y, item.dir, item.color);
  const { p, l, d } = local(x, y);
  if (item.id === 'attack') {
    p('#f78454', [-5, 2, 6, -10, 11, -11, 10, -6, -1, 5], border);
    l('#fff6d3', [-4, 2, 7, -9, 10, -10], 2);
    l('#e34334', [-10, 10, -3, 3], 3);
    l(cream, [-8, 0, -1, 7], 2);
    d('#ffce65', -10, 8, 3);
  } else {
    p('#153950', [-9, -7, 0, -10, 9, -7, 8, 3, 4, 8, 0, 11, -5, 7, -8, 3], '#99ecff');
    p('#3595b3', [-6, -5, 0, -7, 0, 8, -5, 3]);
    l('#ecffff', [-8, -6, 0, -9, 8, -6]);
    diamond(x, y - 1, 3, '#e6faff');
  }
}
function keyFace(item, on, lit, fraction, locked, mobile) {
  const x = mobile ? 1 : item.x,
    y = (mobile ? 1 : 314) + (on ? 2 : 0);
  const w = mobile ? 73 : 93,
    h = mobile ? 49 : 35;
  const accent = lit ? aqua : locked ? '#885664' : item.color;
  const accentOn = on || lit;
  plate(x - 1, y + 2, w + 2, h + 2, '#0a0716', '#0a0716', 6);
  plate(x, y, w, h + 2, accentOn ? '#487274' : '#582739', border, 5);
  plate(
    x,
    y,
    w,
    h,
    grad(y, y + h, accentOn ? '#30585f' : '#392036', on ? '#213b46' : '#140f23'),
    accentOn ? aqua : brass,
    5
  );
  line(accent, x + 6, y + 1, x + w - 6, y + 1);
  line('#815557', x + 4, y + 5, x + 4, y + h - 5);
  if (!mobile) {
    plate(x + 7, y + 6, 23, 23, on ? accent : '#1a1226', accent, 3);
    label(item.key, x + 19, y + 11, on ? border : accent, 2, 1, false);
  }
  symbol(item, mobile ? x + 36 : x + 43, mobile ? y + 17 : y + 17);
  label(text(...item.title), mobile ? x + 36 : x + 74, y + (mobile ? 33 : 14), accentOn ? '#ffffff' : soft, 1, 1);
  if (fraction !== null) {
    rect('#0b0a17', x + 7, y + h - 5, w - 13, 3);
    rect(locked ? red : accent, x + 7, y + h - 5, (w - 13) * clamp(fraction), 2);
  }
}

// Keep the instruction at a stable screen position, independent of the camera and the player's seat.
export function drawControls(mine, foe) {
  const mobile = touch.matches,
    guarded = mine.state === 'guard',
    turning = mine.state === 'deflect';
  const canRespond = guarded || (mine.state === 'idle' && !mine.lock);
  const threat = canRespond && foe.state === 'strike' && !foe.landed && !foe.counter;
  const ready = mine.state === 'success';
  const open = threat && foe.wind - foe.age <= 8 / 60;
  const lock = mine.lock > 0;
  const fraction = guarded || turning ? 1 - mine.age / mine.dur : 1 - mine.lock / 21;
  const screen = g;
  for (const item of keys) {
    if (mobile && !item.surface) continue;
    if (mobile) setG(item.surface);
    const on = item.dir
      ? turning
        ? mine.direction === item.dir
        : mine.speed * item.dir > 0
      : item.id === 'attack'
        ? mine.state === 'strike'
        : guarded || turning;
    const lit = item.dir
      ? open && guarded && item.dir === foe.direction
      : item.id === 'attack'
        ? ready
        : threat && mine.state === 'idle' && !lock;
    const guard = item.id === 'guard';
    if (mobile) g.clearRect(0, 0, 76, 56);
    keyFace(item, on, lit, guard ? fraction : null, guard && lock, mobile);
  }
  setG(screen);
  const hue = ready || open || turning ? aqua : threat ? amber : cream;
  if (mobile) {
    g.save();
    g.translate(320, 333);
    g.scale(1.35, 1.35);
    g.translate(-320, -333);
  }
  plate(240, 315, 160, 35, '#140e21ef', threat || ready ? hue : brass, 7);
  for (const x of [248, 392]) diamond(x, 333, 2, hue);
  if (ready) {
    label(mobile ? text('SALDIR', 'STRIKE') : text('J  KARŞILIK', 'J  COUNTER'), 320, 326, hue, 2, 1);
  } else if (mine.state === 'recoil') {
    label(text('SENDELEDİN', 'STAGGERED'), 320, 329, red, 1, 1);
  } else if (turning || threat) {
    const dir = turning ? mine.direction : foe.direction;
    arrow(273, 333, dir, hue);
    label(
      turning
        ? text('SAVUŞTUR', 'DEFLECT')
        : open
          ? text('ŞİMDİ', 'NOW')
          : guarded
            ? text('BEKLE', 'WAIT')
            : mobile
              ? text('SAVUN', 'GUARD')
              : text('K TUT', 'HOLD K'),
      323,
      325,
      hue,
      1,
      1
    );
    if (!mobile) label(dir < 0 ? 'A' : 'D', 365, 326, hue, 2, 1);
    else arrow(367, 333, dir, hue);
    rect('#513243', 295, 338, 51, 3);
    rect(hue, 295, 338, 51 * clamp(turning ? fraction : foe.age / foe.wind), 3);
  } else {
    const title = lock
      ? text('GARD KİLİTLİ', 'GUARD LOCKED')
      : guarded
        ? text('BLOK', 'BLOCK')
        : text('SAVUŞTURMA', 'PARRY');
    label(title, 320, 322, lock ? red : cream, 1, 1);
    if (lock) {
      rect('#52313b', 285, 338, 70, 3);
      rect(red, 285, 338, 70 * clamp(fraction), 3);
    } else {
      label(mobile ? text('SAVUN', 'GUARD') : text('K TUT', 'HOLD K'), 291, 336, soft, 1, 1);
      line(brass, 311, 339, 321, 339);
      poly(cream, [319, 336, 323, 339, 319, 342]);
      label(mobile ? text('YÖN', 'DIR') : 'A / D', 348, 336, soft, 1, 1);
    }
  }
  if (mobile) g.restore();
}

// The arrow and closing ticks communicate both the input and the timing without relying on color.
export function attackTell(f, x) {
  const open = f.wind - f.age <= 8 / 60,
    color = open ? aqua : amber;
  const y = 83,
    offset = 17 + R(16 * clamp(1 - f.age / f.wind));
  x = clamp(R(x), 40, 600);
  if (open) halo(x, y, 31, '#6efbff', 0.55);
  plate(x - 17, y - 12, 34, 24, '#180e22f2', color, 5);
  arrow(x, y, f.direction, color);
  for (const side of [-1, 1]) {
    const a = x + side * offset;
    line(border, a, y - 7, a, y + 7, 4);
    line(color, a, y - 6, a, y + 6, 2);
  }
}
