import {
  g,
  setG,
  layer,
  C,
  S,
  PI,
  R,
  abs,
  clamp,
  mix,
  asRad,
  step,
  ease,
  rect,
  line,
  lines,
  poly,
  local,
} from './drawing.js';
// Kızıl Yaprak — articulated pixel drawings. A point is one source texel.
const ink = '#100e20',
  black = '#100e1b',
  deep = '#1b162c',
  gold = '#e69847',
  sun = '#ffda83',
  glint = '#fff5c4',
  red = '#d92131',
  wine = '#591634';
const jade = ['#101428', '#14243a', '#153d50', '#166163', '#269483', '#6fd6ad', '#c2f6bd'];
const ruby = ['#1a0e23', '#38142e', '#701535', '#ab1934', '#d93732', '#ff6944', '#ffb35e'];
const silk = ['#362447', '#744259', '#b87b78', '#f1b598', '#ffdfb6', '#fff5de', '#fffbea'];
const steel = ['#100e1f', '#19172e', '#2e2944', '#4b4058', '#786077', '#b8837c'];
const flare = ['#390e2b', '#66102b', '#a51636', '#dc2134', '#ff4828', '#ff8743', '#ffcf74'];
const sx = 145,
  sy = 164,
  SCALE = 1.2;
function sheet() {
  return layer(304, 186);
}
function foot(x, y, a, foe, rear) {
  const { p, l, d } = local(x, y, a);
  p(ink, [-6, -16, 6, -16, 5, -6, 12, -4, 14, -1, 13, 0, -6, 0, -7, -3]);
  p(rear ? '#674057' : '#b67867', [-5, -15, 4, -15, 4, -6, 10, -4, -4, -3]);
  p('#342035', [-5, -12, 5, -10, 4, -8, -4, -10]);
  p('#342035', [-5, -7, 4, -9, 4, -7, -5, -4]);
  p(foe ? '#bf3432' : '#874329', [-5, -4, 4, -5, 11, -3, 12, -2, -5, -2]);
  l(rear ? '#b05e3d' : gold, [-5, -2, 12, -2]);
  l(ink, [4, -5, 7, -3, 11, -3]);
  d(sun, 2, -7, 2, 2);
}
function trousers(x, y, w, fx, fy, lift, foe, rear, wind) {
  // Baggy pleats form an articulated triangle between the hip, knee and heel.
  let dx = fx - x,
    dy = fy - y,
    dir = rear ? -1 : 1,
    kx = dx * 0.62 + (rear ? 5 : 8),
    ky = dy * 0.42 - 3 - lift * 0.5;
  const { p, l, d } = local(x, y),
    big = foe ? 1.1 : 1;
  let low = dy - 8,
    ff = dx - (rear ? 3 : 4),
    a = rear ? -11 : -9;
  foot(fx, fy, rear ? lift * 0.033 : lift * -0.035, foe, rear);
  let pal = rear
    ? ['#121021', '#1b162b', '#29213a', '#43324b', '#805467']
    : foe
      ? ['#120f21', '#21162f', '#3b213e', '#5f344c', '#9b5766']
      : ['#0f1222', '#181b32', '#2a2c45', '#42425e', '#6d6377'];
  p(
    pal[1],
    [
      a,
      -4,
      9,
      -4,
      kx + 9,
      ky - 4,
      kx + 10,
      ky + 2,
      dx + 9,
      low - 6,
      dx + 8,
      low - 3,
      dx + 11,
      low - 1,
      dx + 7,
      low + 1,
      ff - 5,
      low + 1,
      dx - 14,
      low - 2,
      dx - 12,
      low - 6,
      kx - 11,
      ky + 3,
    ],
    ink,
    2
  );
  p(pal[2], [
    2,
    0,
    8,
    0,
    kx + 8,
    ky - 4,
    kx + 10,
    ky,
    dx + 6,
    low - 5,
    dx + 9,
    low - 2,
    dx,
    low - 4,
    dx + 1,
    low - 8,
    kx + 2,
    ky + 4,
    dx - 2,
    low - 1,
    ff - 5,
    low,
    dx - 8,
    low - 5,
    kx - 5,
    ky + 5,
  ]);
  p(pal[0], [0, 1, kx - 1, ky + 1, dx - 6, low - 4, dx - 7, low, dx - 11, low - 1, kx - 9, ky + 3]);
  p(pal[3], [6, 3, kx + 6, ky - 3, kx + 8, ky, dx + 5, low - 7, kx + 5, ky + 2, kx, ky + 6]);
  p(pal[1], [2, 2, kx, ky, kx + 1, ky + 1, dx - 9, low - 2, kx - 4, ky]);
  l(pal[4], [kx + 5, ky - 3, kx + 8, ky - 1, kx + 8, ky + 2, dx + 7, low - 7]);
  l(pal[0], [dx - 12, low - 3, dx - 5, low - 2, dx + 4, low - 4, dx + 7, low - 2], 2);
  l(foe ? '#b16542' : '#887076', [dx - 8, low - 2, dx - 3, low - 2, dx + 2, low - 3]);
  if (!rear) l(gold, [kx + 6, ky - 4, kx + 9, ky - 2, kx + 10, ky + 2]);
}
function ribbon(x, y, time, vel, len, wide, flip, pal) {
  const n = 16,
    top = [],
    bot = [];
  for (let i = 0; i <= n; i++) {
    let u = i / n,
      sw = S(7 * u - time * 4 + flip * 1.4),
      bounce = S(11 * u - time * 5 + flip);
    let X = x - u * (len + vel * 8) + sw * 4 * u,
      Y = y + u * (flip ? 20 : 7) - vel * 16 * u + 6 * sw * u + 5 * bounce * u + 3 * S(3 * u - time * 3);
    let h = wide * (1 - u * 0.6) * (1 + sw * 0.16);
    top.push(R(X), R(Y - h));
    bot.unshift(R(X + (i == n ? 5 : 0)), R(Y + h));
  }
  poly(pal[3], top.concat(bot), ink, 2);
  for (let i = 0; i < n; i++) {
    let j = i * 2,
      k = (n - i) * 2;
    let strip = (a, b) => {
      let pt = (z, t) => [mix(top[z], bot[2 * n - z], t), mix(top[z + 1], bot[2 * n - z + 1], t)];
      return [...pt(j, a), ...pt(j + 2, a), ...pt(j + 2, b), ...pt(j, b)];
    };
    poly(pal[flip ? 2 : 3], strip(0, 0.96));
    poly(pal[flip ? 1 : 2], strip(0.7, 0.95));
    if (top[j + 3] < top[j + 1]) poly(pal[flip ? 3 : 4], strip(0.09, 0.57));
    if ((i > 5 && i < 9) || i > 13) poly(pal[1], strip(0.56, 0.87));
  }
  lines(pal[flip ? 3 : 5], top);
  lines(pal[0], bot);
}
function mantle(x, y, a, t, v, foe, pal) {
  const { p, l, d } = local(x, y, a),
    u = R(3 * S(t * 4)),
    q = R(v * 9),
    end = -40 - q + u,
    ey = foe ? 26 : 21;
  p(pal[1], [-12, -24, 7, -13, 15, 8, 19, 15, -2, 12, -18, 21, end - 5, ey - 4, end + 9, 8, -21, 0], ink, 2);
  p(pal[2], [-9, -14, 0, 4, -9, 17, end - 4, ey - 5, end + 14, 5]);
  p(pal[0], [end - 5, ey - 4, end + 4, ey - 10, -14, 13, -7, 6, -11, 17, -22, 20]);
  // Wind-swept outer hem
  let hx = end - 3,
    hy = ey - 1 - q * 0.4;
  p(
    pal[3],
    [-11, -25, -3, -12, -3, 0, -12, 16, -23, 20, hx + 8, hy, hx - 1, hy - 4, hx + 6, hy - 5, -27, 1, -20, -16],
    ink,
    2
  );
  p(pal[4], [-12, -23, -11, -9, -21, 0, -24, 6, hx + 4, hy - 5, -27, 1, -20, -16]);
  p(pal[2], [-8, -13, -5, -4, -14, 9, -25, 14, -17, 7]);
  p(pal[1], [-9, -5, -3, -2, -12, 15, -23, 18, hx + 8, hy - 1, -24, 14, -18, 10, -11, 4]);
  p(pal[4], [-17, 0, -21, 7, -31, 12, -25, 6]);
  l(pal[5], [hx + 2, hy - 5, -29, 4, -22, -6, -20, -14]);
  l(pal[6], [-27, 1, -23, -5]);
  l(gold, [hx + 3, hy - 4, hx + 10, hy - 2, -23, 16, -14, 12]);
  l(sun, [hx + 8, hy - 3, hx + 13, hy - 3]);
  l(pal[0], [-12, -3, -20, 0, -13, 1, -8, -1], 2);
  // Embroidered gold leaves
  for (let [cx, cy, b] of [
    [-25, 9, 1],
    [-32, 12, 0],
    [-21, 4, 0],
  ]) {
    l(gold, [cx - 3, cy + 2, cx + 2, cy - 1]);
    if (b)
      p(sun, [
        cx - 1,
        cy + 1,
        cx - 3,
        cy - 2,
        cx - 1,
        cy - 1,
        cx + 1,
        cy - 4,
        cx + 1,
        cy - 1,
        cx + 4,
        cy - 1,
        cx + 1,
        cy + 1,
        cx,
        cy + 3,
      ]);
  }
}
function jacket(x, y, a, foe, pal) {
  const { p, l, d } = local(x, y, a);
  p(
    pal[2],
    [-11, -28, 7, -29, 13, -24, 13, -16, 10, -9, 11, 1, 14, 10, 2, 15, -7, 12, -12, 6, -14, -15, -15, -23],
    ink,
    2
  );
  p(pal[4], [2, -26, 11, -25, 12, -17, 7, -7, 1, -5, -3, -12]);
  p(pal[0], [0, -25, 9, -22, 7, -15, 2, -12, -4, -21]);
  p(foe ? '#fbb582' : '#ffd9a4', [5, -25, 10, -24, 0, -10, -5, -11]);
  p(pal[2], [9, -24, 12, -21, 11, -16, 1, -7, -2, -10]);
  p(pal[3], [-12, -25, -6, -25, 9, -10, 6, -8, 2, -10, -6, -14, -11, -13]);
  p(pal[1], [-7, -25, -2, -26, 9, -12, 8, -8]);
  l(gold, [-6, -26, -1, -20, 8, -11]);
  l(sun, [10, -23, 6, -18]);
  p(pal[0], [-11, 2, 6, 0, 3, 9, -4, 12, -11, 7]);
  p(pal[3], [7, 1, 10, 0, 13, 9, 7, 13, 3, 12]);
  l(pal[5], [10, 1, 13, 9, 9, 11]);
  p('#432036', [-13, -9, 9, -9, 12, -7, 10, 0, -3, 2, -13, -1], ink);
  p('#b65032', [-12, -8, 8, -8, 10, -5, 10, -2, -4, 0, -12, -2]);
  l(gold, [-12, -8, 9, -8, 10, -6], 2);
  l(sun, [-8, -8, 6, -8]);
  l('#742739', [-11, -4, 3, -3, 10, -5], 2);
  l(gold, [-9, -2, 3, -2, 10, -4]);
  p(gold, [0, -6, 3, -8, 6, -6, 6, -3, 3, -1, 0, -3], ink);
  d(glint, 2, -6, 2, 3);
  l(gold, [-7, -3, -10, 5, -13, 7], 2);
  p(foe ? sun : red, [-13, 6, -11, 6, -12, 13, -16, 12]);
  d(sun, -13, 6, 2);
}
function sheath(x, y, a, foe) {
  const { p, l, d } = local(x - 3, y - 3, a - 0.37);
  p(deep, [-62, -4, -6, -3, 0, 2, -30, 2, -54, 1, -63, 0], ink);
  l(foe ? '#c04c46' : '#587189', [-60, -3, -34, -2, -9, -2]);
  for (let k of [-62, -58, -40, -39, -15, -12]) l(gold, [k, -3, k, 0]);
  l(glint, [-63, -3, -61, -3]);
}
function arm(ax, ay, hx, hy, pal, foe, far) {
  let dx = hx - ax,
    dy = hy - ay,
    dist = Math.hypot(dx, dy),
    u = clamp((37 - dist) / 16),
    ex = mix(ax, hx, 0.51) - u * 5,
    ey = mix(ay, hy, 0.54) + u * 10 + 2;
  let b = Math.atan2(ey - ay, ex - ax),
    len = Math.hypot(ey - ay, ex - ax);
  let { p, l, d } = local(ax, ay, b);
  let j = len - 1;
  p(far ? pal[1] : pal[2], [-6, -5, 0, -10, 9, -9, j + 3, -7, j + 6, 6, j + 2, 10, 3, 11, -5, 6, -8, -1], ink, 2);
  p(pal[3], [-6, -3, -1, -8, 7, -8, j + 1, -6, j + 2, -1, 8, -3, 3, -1, 5, 0, -4, 4]);
  if (!far) {
    p(pal[4], [-6, -3, 0, -8, 7, -7, 11, -5, 4, -5, -1, -2, 6, -3, -1, 0, -5, 3]);
    l(pal[5], [-6, -4, 0, -9, 5, -9, 10, -7]);
    l(pal[6], [-6, -4, -3, -7]);
    p(pal[1], [-3, 4, 6, 3, 1, 6, 11, 4, 8, 1, j + 2, -2, j + 5, 6, j + 2, 9, 3, 9]);
    l(gold, [j, -6, j + 1, -3, j + 3, 6, j + 1, 8]);
    l(sun, [j - 1, -6, j, -4]);
    // Small shoulder crest
    p(sun, [-3, -1, 0, -4, 3, -1, 0, 2]);
    d(pal[2], 0, -2, 1, 2);
  }
  ({ p, l, d } = local(ex, ey, Math.atan2(hy - ey, hx - ex)));
  j = Math.hypot(hy - ey, hx - ex);
  p(steel[1], [-3, -4, 0, -6, j, -4, j, 4, -1, 5, -4, 3], ink, 2);
  p(steel[3], [-3, -4, 1, -5, j - 2, -3, j - 2, -1, 2, -2, -3, 0]);
  l(foe ? '#ed6847' : '#adb7b9', [0, -5, j - 3, -4]);
  for (let i = 0; i < j - 3; i += 4) {
    l(i === 0 ? gold : steel[4], [i, -4, i + 2, 1, i + 1, 3]);
    l(ink, [i + 1, 1, i + 2, 4]);
  }
  l(gold, [j - 5, -4, j - 4, 3], 2);
}
function blade(x, y, a, foe, bright) {
  const { p, l, d } = local(x, y, a),
    edge = foe ? '#ff9885' : '#b2ffff',
    shine = bright ? '#ffffff' : '#fffde9';
  p(ink, [-17, -2, 10, -2, 10, 2, -17, 2], ink);
  l(foe ? '#940c2a' : '#336576', [-15, 0, 8, 0], 2);
  for (let i = -14; i <= 4; i += 4) d(gold, i, -1, 2, 2);
  l(sun, [-17, -2, -17, 2], 2);
  p('#bc702c', [5, -6, 8, -5, 9, -2, 9, 4, 7, 7, 5, 6], ink, 2);
  l(sun, [6, -5, 7, -1, 7, 5], 2);
  d(glint, 6, -5, 2);
  // Curved edge and bright, broken temper line
  p(foe ? '#812e48' : '#45749a', [9, -2, 38, -2, 56, -3, 65, -5, 62, -1, 57, 1, 38, 2, 9, 2], ink, 2);
  p(foe ? '#fd7267' : '#85c7d8', [10, -1, 44, -1, 56, -2, 63, -4, 59, -1, 36, 1, 10, 1]);
  l(shine, [9, 1, 37, 1, 55, 0, 61, -2, 64, -4], 2);
  l(edge, [10, -2, 37, -2, 55, -3, 63, -5]);
  l(glint, [9, -2, 9, 1], 2);
  l(gold, [11, -2, 11, 1], 2);
  for (let q of [23, 24, 36, 54]) l(shine, [q, -1, q + 2, -2]);
}
function hand(x, y, a, foe) {
  let { p, l, d } = local(x, y, a);
  p(foe ? '#66213a' : '#a34f45', [-5, -3, -3, -5, 1, -5, 4, -2, 4, 3, 1, 5, -4, 4, -6, 0], ink);
  p(foe ? '#ac3b37' : '#ec9362', [-4, -3, 0, -4, 3, -2, 3, 2, -2, 3, -4, 1]);
  l(foe ? gold : '#ffd091', [-4, -2, -2, -4, 1, -4, 3, -2], 2);
  l('#4b1c31', [1, 0, 4, 1]);
  d(sun, 2, -3, 2);
}
function kasa(x, y, a, t) {
  const { p, l, d } = local(x, y, a);
  // Lacquered blue-black hair and shadow across the visible eye
  const h = R(S(t * 5) * 2);
  p(
    '#141127',
    [-17, -24, 8, -28, 13, -20, 12, -7, 7, -2, 0, 1, -11, 1, -22, 4, -17, -3, -25 + h, 0, -19, -8, -21, -11],
    ink,
    2
  );
  p('#36304b', [-20, -12, -5, -22, -10, -6, -20, 0, -16, -6, -23, -2, -18, -9]);
  p('#242039', [-11, -19, -6, -11, -10, -2, -16, 0, -12, -6, -17, -4]);
  l('#885158', [-20, -11, -19, -9, -23, -3]);
  l('#b35c46', [-22, 2, -17, -1, -14, -4]);
  p('#a9523b', [-4, -16, 12, -17, 12, -10, 15, -8, 13, -6, 12, -2, 6, 1, -4, -2], ink);
  p('#fbac70', [2, -13, 12, -13, 12, -10, 15, -8, 12, -6, 11, -4, 5, -4, 0, -8]);
  p('#64263a', [-3, -17, 13, -18, 12, -12, 10, -11, 2, -11, 0, -4]);
  p(ink, [3, -13, 12, -11, 8, -7, 5, -8]);
  p('#ffe4ae', [5, -11, 11, -10, 9, -8, 6, -8]);
  d(ink, 9, -10, 2, 3);
  d(glint, 10, -10);
  l('#ffdda1', [13, -10, 14, -8, 13, -7]);
  p(deep, [-5, -7, 1, -6, 8, -8, 13, -7, 11, 0, 4, 2, -4, 0], ink);
  l('#796076', [1, -5, 8, -7, 12, -6]);
  l('#423850', [4, -2, 10, -5, 11, -4]);
  p(ink, [-9, -21, 6, -21, 3, -11, 3, -7, 0, -10, -3, -5, -5, 0, -5, -8, -9, -4, -7, -10]);
  l('#48415d', [-3, -16, -3, -10, -5, -5]);
  d('#874650', -10, -6, 3);
  d(gold, -10, -5, 2, 3);
  d(sun, -10, -4);
  // Underbrim
  p('#511b29', [-39, -14, -23, -22, 11, -24, 35, -15, 20, -14, 7, -15, -10, -13, -24, -11], ink, 2);
  l('#a3442c', [-36, -14, -25, -13, -16, -14]);
  // Woven straw panels
  p(
    '#bf602a',
    [
      -40, -16, -24, -25, -10, -35, -5, -39, 0, -39, 9, -32, 22, -24, 35, -17, 36, -15, 28, -14, 7, -15, -11, -14,
      -26, -13, -39, -14,
    ],
    ink,
    2
  );
  p('#824027', [-38, -16, -14, -31, -24, -20, -11, -23, -17, -16, 4, -18, 19, -15, -8, -15, -25, -14]);
  p('#e28b34', [-30, -21, -10, -34, -6, -38, 0, -38, 12, -29, 31, -18, 7, -20, -11, -20, -17, -19]);
  p('#f5ad45', [-18, -25, -7, -35, 0, -37, 15, -26, 22, -22, 0, -24]);
  p('#ffda73', [-10, -31, -5, -37, -1, -37, 9, -29, -1, -31]);
  p('#8a3627', [-10, -34, -5, -39, 0, -39, 5, -34, 0, -33, -6, -33]);
  for (let k = -3; k <= 3; k++) {
    let i = k * 10 - 2,
      j = k * 1.8 - 3;
    l('#8b3f2b', [j, -33, j + (i - j) * 0.47, -24, i, -16]);
    l(k < 0 ? '#cf7935' : '#ffe486', [j + 2, -33, j + (i - j) * 0.47 + 2, -24, i + 2, -17]);
  }
  l('#aa5027', [-24, -24, -11, -26, 7, -26, 20, -24]);
  l('#ffe185', [-17, -24, -10, -25, 8, -25, 19, -23]);
  l('#87362b', [-34, -18, -14, -20, 4, -21, 23, -20, 32, -18]);
  for (let i = -27; i <= 27; i += 3) {
    d(i < 0 ? '#bd652b' : '#ffda6b', i, -18 + R(abs(i) / 18), 1, 2);
    if (abs(i) < 15) d('#ffdc73', i + 1, -24, 1, 2);
  }
  l('#e8903b', [-38, -16, -25, -15, -12, -16, 7, -17, 27, -16, 35, -16]);
  l('#ffe290', [-11, -16, 8, -17, 29, -16, 35, -16]);
  l(glint, [0, -38, 12, -29, 24, -22, 35, -17]);
  l('#f6ac4c', [-39, -16, -25, -24, -9, -35]);
  l('#421b2b', [-9, -35, -2, -35, 2, -36], 2);
  l(glint, [-6, -39, -1, -39, 1, -37]);
  // Small tassel tied to the brim
  l(ink, [-27, -14, -28 + h, -7, -30 + h, -2], 2);
  l('#f34b27', [-27, -14, -28 + h, -7, -30 + h, -2]);
  d(gold, -27 + h, -9, 2, 3);
  p('#aa1c32', [-32 + h, -3, -28 + h, -4, -28 + h, 1, -34 + h, 6], ink);
  l('#ff6836', [-30 + h, -3, -33 + h, 4]);
  d(sun, -31 + h, -3, 2);
}
function mane(x, y, a, t, v) {
  let { p, l, d } = local(x, y, a),
    fl = R(S(t * 4) * 3 - v * 7),
    b = R(S(t * 3 + 0.25) * 3);
  p(
    silk[2],
    [
      -9,
      -23,
      -14,
      -33,
      -23,
      -36,
      -31,
      -35,
      -38,
      -29,
      -48,
      -24,
      -40,
      -24,
      -48,
      -15,
      -51,
      -6 + fl,
      -60,
      0 + fl,
      -46,
      -1 + fl,
      -51,
      6 + fl,
      -42,
      3 + fl,
      -35,
      -2 + fl,
      -39,
      6 + fl,
      -28,
      -1,
      -22,
      -11,
      -16,
      -15,
    ],
    ink,
    2
  );
  p(silk[1], [
    -19,
    -22,
    -35,
    -24,
    -41,
    -14,
    -49,
    -7 + fl,
    -42,
    -9 + fl,
    -53,
    -1 + fl,
    -43,
    -4 + fl,
    -46,
    2 + fl,
    -33,
    -8 + fl,
    -38,
    -2 + fl,
    -29,
    -5,
    -26,
    -13,
  ]);
  p(silk[4], [
    -17,
    -24,
    -24,
    -35,
    -34,
    -31,
    -44,
    -25,
    -36,
    -26,
    -46,
    -16,
    -48,
    -9 + fl,
    -54,
    -4 + fl,
    -44,
    -8 + fl,
    -38,
    -18,
    -40,
    -10 + fl,
    -32,
    -16,
    -30,
    -23,
  ]);
  p(silk[5], [-17, -28, -23, -35, -32, -33, -41, -27, -29, -30, -38, -23, -33, -24, -23, -29]);
  l(silk[6], [-43, -26, -30, -35, -22, -35, -16, -32]);
  l(silk[3], [-33, -13, -41, -5 + fl, -47, -2 + fl]);
  l(silk[5], [-33, -26, -45, -14, -51, -6 + fl]);
  l(silk[1], [-28, -20, -37, -11, -40, -4 + fl, -45, 1 + fl]);
  p(wine, [-21, -25, -15, -35, -10, -33, -11, -21, -19, -18], ink, 2);
  l('#ff422c', [-20, -23, -17, -30, -14, -32], 3);
  l(gold, [-18, -22, -15, -29, -13, -31]);
  l('#361832', [-31, -39, -10, -22], 3);
  l(gold, [-31, -39, -10, -22]);
  d(sun, -32, -40, 3);
}
function fox(x, y, a, t) {
  let { p, l, d } = local(x, y, a),
    f = R(2 * S(t * 5));
  p(
    silk[2],
    [
      -18,
      -24,
      -13,
      -30,
      -6,
      -32,
      8,
      -29,
      13,
      -21,
      8,
      -6,
      -8,
      6,
      -15,
      5,
      -23,
      8 + f,
      -20,
      1,
      -25,
      2,
      -21,
      -8,
      -22,
      -16,
    ],
    ink,
    2
  );
  p(silk[4], [-18, -25, -10, -30, -1, -27, -5, -12, -12, -7, -16, -1, -16, -10, -23, 0, -19, -14, -20, -17]);
  p(silk[3], [-16, -14, -12, -8, -11, 3, -20, 6 + f, -15, 0, -11, -10]);
  l(silk[6], [-20, -19, -17, -26, -10, -29]);
  l(silk[1], [-12, -24, -15, -17, -21, -8]);
  // Far ear
  p('#fdd098', [7, -24, 14, -37, 16, -41, 16, -23, 12, -16], ink, 2);
  p(red, [11, -23, 15, -35, 15, -25, 13, -22]);
  // Faceted festival mask
  p(
    silk[4],
    [-12, -22, -7, -29, 3, -30, 12, -27, 17, -19, 15, -11, 21, -8, 19, -5, 14, 0, 8, 2, -2, -3, -10, -8],
    ink,
    2
  );
  p(silk[2], [-11, -21, -7, -24, -3, -16, 1, -11, 13, -5, 18, -6, 13, -1, 8, 1, 1, -3, -9, -8]);
  p(silk[3], [-8, -23, -1, -29, 4, -25, 3, -19, 5, -12, -1, -9, -8, -12]);
  p(silk[5], [-5, -26, 2, -29, 11, -27, 16, -19, 14, -13, 19, -8, 10, -7, 4, -11, 1, -19]);
  l(silk[6], [5, -29, 12, -26, 16, -19, 15, -12]);
  // Ruby lacquer
  p('#bf1630', [2, -27, 8, -25, 11, -19, 7, -23, 4, -23]);
  p(red, [11, -25, 13, -21, 12, -19, 11, -22]);
  d(gold, 10, -19, 2);
  p('#d11931', [-3, -20, 2, -17, 6, -17, 11, -14, 5, -10, 0, -10, 4, -12, 0, -15]);
  p('#260e25', [0, -17, 5, -15, 9, -15, 12, -13, 7, -11, 4, -12], ink);
  l('#ff642b', [5, -14, 9, -13]);
  d('#fff797', 8, -14, 2);
  p('#c1112b', [-6, -14, -2, -11, 6, -9, 1, -8, -4, -10]);
  l('#db2131', [-3, -8, 2, -7, 6, -8]);
  p('#26152b', [16, -8, 20, -9, 21, -7, 18, -5]);
  l('#48213a', [9, -5, 12, -4, 17, -5]);
  l('#b91f32', [7, -4, 11, -2, 14, -3]);
  // Near ear and knot
  p(silk[4], [-10, -17, -16, -30, -16, -43, -10, -40, -2, -34, 1, -27, -3, -23], ink, 2);
  p('#8c1530', [-10, -22, -14, -33, -14, -39, -6, -33, -3, -26]);
  p('#e32b34', [-10, -25, -13, -37, -6, -32, -4, -27, -8, -30]);
  l(glint, [-15, -42, -7, -36, -3, -31, -2, -27]);
  l('#ff6737', [-12, -35, -7, -31, -5, -28]);
  l('#b17363', [-14, -23, -11, -21, -7, -23, -8, -19]);
  p(red, [-16, -16, -13, -20, -10, -19, -7, -15, -10, -12, -15, -12], ink);
  d(sun, -13, -17, 3, 3);
  l(gold, [-12, -12, -14, -6, -14 + f, -1], 2);
  l(ink, [-16, -12, -17, -3]);
  d(sun, -16, -9, 3);
  p(flare[3], [-16 + f, -6, -12 + f, -6, -13 + f, 4, -17 + f, 5, -20 + f, 6], ink);
  l('#ff7431', [-15 + f, -5, -17 + f, 4]);
  d(glint, -16 + f, -6, 3, 2);
}
function collar(x, y, a, foe) {
  const { p, l, d } = local(x, y, a),
    q = foe ? ruby : flare;
  p(q[2], [-18, -2, -14, -6, -7, -5, 3, -2, 13, -3, 12, 3, 5, 7, -4, 6, -13, 3, -17, 5], ink, 2);
  p(q[3], [-17, -1, -12, -5, -5, -3, 2, 0, 12, -1, 9, 3, 3, 5, -4, 1, -11, 0, -14, 3]);
  l(q[4], [-15, -3, -10, -4, 2, 1, 8, 1, 11, -1], 2);
  l(q[5], [-13, -4, -10, -4, -3, -1]);
  l(q[6], [8, 1, 11, 0]);
  if (foe) {
    l(gold, [-9, 2, 1, 4, 9, 4]);
    d(sun, 4, 3, 3);
    d('#ee4131', 5, 4);
  }
}
// hip offset, height, body pitch, head pitch, grip position, weapon bearing, stance width
function tween(a, b, t) {
  return a.map((v, i) => mix(v, b[i], t));
}
const deflect = [-4, 31, -6, -6, 20, 55, -60, 25],
  repel = [-7, 31, -21, -14, 6, 66, -127, 24],
  wound = [-11, 32, -24, -24, 7, 33, 56, 25],
  high = [-5, 36, -4, -5, 20, 85, -134, 21],
  low = [-8, 28, 9, 7, 4, 30, 72, 23],
  stab = [-5, 31, 6, 5, 6, 52, -5, 23],
  slice = [10, 25, 28, 11, 45, 38, 29, 31],
  rise = [8, 35, 17, -5, 41, 71, -56, 29],
  push = [12, 26, 28, 6, 50, 52, -4, 32];
function pose(f, t, touch) {
  const e = f.enemy,
    idle = f.state === 'idle',
    s = f.age,
    breath = S(t * 3 + (e ? 2 : 0)),
    w = f.walk,
    cycle = f.gait;
  let base = e ? [0, 39, 6, 1, 23, 41, 19, 17] : [0, 35, 10, 1, 24, 45, -20, 19];
  let home = base.slice();
  home[1] += breath * 1.3 - abs(S(cycle)) * w * 3;
  home[3] += breath * 1.7;
  home[4] += S(cycle) * w * 3;
  home[5] += breath * 1.6;
  home[6] += S(t * 3 - 0.7) * 2;
  home[2] += f.dir * w * 7;
  let q = home;
  if (f.state === 'strike') {
    let prep = [high, low, stab][f.style],
      end = [slice, rise, push][f.style],
      u = f.wind;
    let r = f.style === 2 ? 0.083 : 0.116;
    let pre = u - r * 0.57;
    let bent = tween(home, prep, ease(0, pre * 0.76, s));
    if (f.style === 0) bent[6] = mix(home[6], prep[6], ease(0, pre * 0.8, s));
    let slash = ease(pre, pre + r, s);
    q = tween(bent, end, slash);
    if (f.style !== 2) q[6] = mix(bent[6], end[6], ease(pre - 0.022, pre + r - 0.015, s));
    let finish = ease(u + 0.108, u + f.recover, s);
    q = tween(q, home, finish);
  } else if (f.state === 'guard') {
    q = tween(home, deflect, ease(0, 0.053, s));
  } else if (f.state === 'block' || f.state === 'lower') {
    q = tween(deflect, home, ease(0.027, f.dur, s));
    if (f.state === 'block') q[0] -= 4 * (1 - s / f.dur);
  } else if (f.state === 'success') {
    q = tween([0, 31, 4, -3, 28, 58, -52, 26], home, ease(0.112, 0.34, s));
  } else if (f.state === 'recoil') {
    q = tween(repel, home, ease(0.14, f.dur, s));
    q[6] += S(s * 34) * 8 * (1 - step(0, 0.31, s));
  } else if (f.state === 'hurt') {
    q = tween(wound, home, ease(0.065, f.dur, s));
    q[1] += S(step(0, 0.21, s) * PI) * 5;
  } else if (f.state === 'down') {
    let v = ease(0.14, 0.6, s);
    q = tween(wound, [-6, 19, 33, 23, 24, 14, 9, 24], v);
    q = tween(q, [0, 17, 51, 42, 27, 8, 5, 23], ease(0.68, 1.28, s));
  } else if (f.state === 'win') {
    q = tween(home, [0, 39, 1, -6, 17, 37, 29, 14], ease(0.18, 0.96, s));
  }
  // Meet at the same pixel on both blades for each parry and simultaneous strike.

  if (touch && touch.kind !== 'cut' && touch.age < 0.147) {
    let reach = abs(f.x - touch.x) / SCALE,
      grip = clamp(reach - 23, 15, 29);
    let meet = [1, 32, 8, 4, grip, 77 / SCALE - (reach - grip) * 0.86, -40, 23];
    q = tween(meet, q, ease(0.056, 0.147, touch.age));
  }
  return q;
}
function fighter(f, t, touch) {
  let old = g;
  setG(f.pic);
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  let e = f.enemy,
    pal = e ? ruby : jade;
  let q = pose(f, t, touch),
    x = sx + R(q[0]),
    y = sy - R(q[1]),
    a = asRad(q[2]),
    ha = asRad(q[3]),
    hx = sx + R(q[4]),
    hy = sy - R(q[5]),
    angle = asRad(q[6]),
    span = q[7];
  let nx = R(x + S(a) * 27),
    ny = R(y - C(a) * 27),
    swing = f.walk * S(f.gait) * 13,
    bend = f.walk * C(f.gait) * 6,
    liftA = R(Math.max(0, bend)),
    liftB = R(Math.max(0, -bend));
  let v =
    f.walk * f.dir * 0.64 +
    (f.state === 'strike'
      ? ease(f.wind - 0.1, f.wind, f.age) * (1 - step(f.wind + 0.06, f.wind + f.recover, f.age))
      : 0);
  let hand2x = hx - R(11 * C(angle)),
    hand2y = hy - R(11 * S(angle));
  if (!e) {
    ribbon(nx - 11, ny, t, v, 66, 4, true, flare);
    ribbon(nx - 9, ny, t, v, 81, 5, false, flare);
  } else {
    ribbon(nx - 12, ny, t + 0.7, v, 61, 4, true, ruby);
    mane(nx, ny, ha, t, v);
  }
  trousers(x - 3, y - 1, 14, sx - R(span + swing), sy - 1 - liftA, liftA, e, true, v);
  trousers(x + 2, y, 14, sx + R(span + swing), sy - liftB, liftB, e, false, v);
  mantle(x, y, a, t, v, e, pal);
  sheath(x, y, a * 0.33, e);
  arm(nx + 6, ny + 7, hx, hy, pal, e, true);
  jacket(x, y, a, e, pal);
  if (e) fox(nx, ny, ha, t);
  else kasa(nx, ny, ha, t);
  collar(nx, ny, a * 0.4, e);
  arm(nx - 8, ny + 9, hand2x, hand2y, pal, e, false);
  blade(hx, hy, angle, e, f.state === 'strike');
  hand(hand2x, hand2y, angle, e);
  hand(hx, hy, angle, e);
  if (f.flash > 0) {
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = clamp(f.flash * 8) * 0.86;
    rect('#fff8dc', 0, 0, 304, 186);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }
  f.tip = [(hx - sx + 64 * C(angle) + 4 * S(angle)) * SCALE, (hy - sy + 64 * S(angle) - 4 * C(angle)) * SCALE];
  f.hand = [(hx - sx) * SCALE, (hy - sy) * SCALE];
  f.bearing = angle;
  setG(old);
}

export { fighter, sheet, sx, sy, SCALE, ink, gold, sun };
