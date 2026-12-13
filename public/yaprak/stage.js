import {
  g,
  ctx,
  setG,
  layer,
  C,
  S,
  R,
  abs,
  floor,
  clamp,
  mix,
  rect,
  grad,
  halo,
  line,
  lines,
  poly,
  oval,
  local,
} from './drawing.js';
import { ink, gold, sun } from './fighters.js';
// Autumn lake. The camera tracks the duel on the bridge.
const W = 640,
  H = 360,
  Y = 283,
  shore = 249,
  front = 320;
let seed = 7993;
function rand(a = 0, b = 1) {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return a + ((b - a) * seed) / 4294967296;
}
function choice(array) {
  return array[floor(rand(0, array.length))];
}
let scenery = layer(680, 383),
  deck = layer(1160, 180),
  sunpath = layer(640, 82),
  fronds = layer(740, H),
  vine = layer(W, H);
function leaf(x, y, s, a, c, h, sy = 1) {
  const { p, l } = local(x, y, a, s, s * sy);
  if (s < 0.41) {
    p(c, [-8, 0, -1, -3, 6, 0, 1, 3]);
    return;
  }
  p(
    c,
    [
      -2, 2, -7, 2, -5, 0, -10, -5, -4, -4, -6, -10, -2, -6, 0, -13, 3, -6, 7, -9, 5, -3, 10, -4, 6, 0, 8, 1, 2, 3, 3,
      6, 0, 4, -3, 6,
    ]
  );
  l(h, [0, 6, 0, -6]);
  l(h, [0, 2, 5, -3]);
  l(c, [0, 4, -2, 9]);
}
function piling(x, y, h, side) {
  let { p, l, d } = local(x, y, 0, side, 1);
  let a = -h;
  p('#221426', [-9, 1, -9, a + 6, -11, a + 5, -11, a + 1, 11, a + 1, 11, a + 6, 9, a + 6, 9, 0], ink, 2);
  p('#8a3332', [-6, 0, -6, a + 6, 6, a + 6, 6, 0]);
  p('#48192b', [-8, 0, -8, a + 6, -2, a + 6, -2, 0]);
  l('#f2612f', [6, -1, 6, a + 7], 3);
  l(gold, [8, a + 8, 8, -2]);
  for (let m of [a + 6, a + 11, -4]) {
    p(ink, [-10, m, 9, m, 10, m + 3, -10, m + 3]);
    l('#a5653e', [-8, m + 1, 7, m + 1]);
    l(sun, [2, m + 1, 9, m + 1]);
  }
  p('#331e2b', [-12, a + 4, -11, a, 0, a - 3, 11, a, 12, a + 4], ink);
  l(gold, [-8, a, -1, a - 2, 10, a]);
  l(sun, [-2, a - 2, 10, a]);
  p('#51313c', [-5, a - 3, -5, a - 7, 0, a - 17, 5, a - 7, 5, a - 3], ink);
  p('#c88142', [-2, a - 3, 0, a - 16, 5, a - 7, 4, a - 3]);
  l(sun, [0, a - 15, 5, a - 7, 5, a - 5]);
  l('#2a1425', [-7, a - 4, 6, a - 4], 2);
  l(gold, [-6, a - 5, 6, a - 5]);
}
let leafColors = [
  ['#9c1831', '#eb4328'],
  ['#db2c1f', '#ff7a27'],
  ['#ff4626', '#ffb737'],
  ['#aa102a', '#f54f25'],
  ['#ff8330', '#ffcb59'],
];
function makeStage(valley) {
  setG(scenery);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(valley, 0, 0, 680, 383);
  g.imageSmoothingEnabled = false;
  // Soft atmospheric perspective keeps the figures distinct against the trees.
  rect(grad(148, 292, '#ff976100', '#ff9e6530', '#ffcca545'), 0, 148, 680, 144);
  setG(deck);
  g.translate(260, -200);
  for (const side of [1, -1]) {
    let x = 320 - 310 * side;
    for (let i = -2; i < 1; i++) {
      let u = x + i * 107 * side;
      lines('#1d1023', [u, 220, u + 27 * side, 230, u + 54 * side, 233, u + 78 * side, 231, u + 107 * side, 220], 4);
      lines('#ac5531', [u, 218, u + 27 * side, 228, u + 54 * side, 231, u + 78 * side, 229, u + 107 * side, 218]);
      piling(u, 251, 49, side);
    }
  }
  rect('#130f20', -260, shore, 1160, 131);
  rect('#e5834f', -260, shore, 1160, 1);
  rect('#783c44', -260, shore + 2, 1160, 1);
  let edges = [252, 259, 270, 283, 299, 318];
  for (let j = 0; j < edges.length - 1; j++) {
    let y = edges[j],
      ny = edges[j + 1] - 1,
      h = ny - y;
    for (let i = -10; i < 11; i++) {
      let len = 91 + j * 16,
        xx = 320 + len * (i + [0.17, 0.63, 0.36, 0.88, 0.58][j]),
        end = xx + len - 1;
      if (xx > 940 || end < -330) continue;
      let a = xx + (xx - 320) * h * 0.002,
        b = end + (end - 320) * h * 0.002;
      let col = choice(['#402037', '#331d35', '#442339', '#512539', '#34203a', '#472039']);
      poly(col, [xx, y, end, y, b, ny, a, ny]);
      lines('#996057', [xx + 1, y, end - 1, y, b - 1, ny]);
      line('#1c1228', a + 1, ny, b, ny);
      line('#5d3543', a + 2, ny - 1, b - 1, ny - 1);
      for (let k = 0; k < h * 1.8; k++) {
        let v = rand(0, 1),
          q = mix(xx, a, v),
          r = rand(0, len - 6),
          size = rand(2, Math.min(35, len - r - 1));
        rect(
          choice(['#190e2688', '#ee785237', '#eb656334', '#a64e4e59', '#1b193084']),
          q + r,
          y + v * (h - 2) + 1,
          size,
          choice([1, 1, 1, 2])
        );
      }
      for (let n of [xx + 6, end - 6]) {
        rect('#160d23', n, y + 2, 3, 2);
        rect('#b9725f', n + 1, y + 2, 2);
      }
    }
  }
  rect('#0c0b1f', -260, 318, 1160, 61);
  rect('#7b3a3c', -260, 318, 1160, 2);
  for (let j = -4; j < 11; j++) {
    let x = j * 96 + 13;
    rect('#251327', x, 320, 94, 11);
    rect('#492138', x + 1, 320, 93, 2);
    rect('#39192d', x + 1, 325, 93, 1);
    rect('#231329', x - 9, 332, 19, 40);
    rect('#32182c', x - 21, 331, 43, 5);
    poly('#180f24', [x - 20, 336, x + 21, 336, x + 14, 343, x - 14, 343]);
    rect('#4f2737', x - 10, 320, 20, 3);
    rect('#100e22', x - 6, 321, 12, 13);
    rect('#663236', x - 6, 321, 12, 1);
    rect('#9a5a3d', x - 1, 325, 3, 3);
  }
  for (let i = 0; i < 298; i++) {
    let x = rand(-220, 860),
      y = choice([rand(250, 259), rand(300, 320), rand(252, 320)]);
    if (rand() > 0.4 && abs(x - 320) < 177) continue;
    let s = rand(0.24, 0.83),
      c = choice(leafColors);
    oval('#140d2266', x, y + 1, s * 9, s * 2);
    leaf(x, y, s, rand(-0.2, 0.2), ...c, rand(0.18, 0.55));
  }
  setG(sunpath);
  for (let i = 0; i < 450; i++) {
    let y = rand(0, 70),
      q = rand(-1, 1) * rand(15, 210),
      size = rand(2, 38);
    g.globalAlpha = rand(0.13, 0.75) * (1 - abs(q) / 215);
    rect(choice(['#e95220', '#ff7f2a', '#c04126', '#ffb64c', '#da4b2b']), 320 + q - size / 2, y, size, rand(1, 3));
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 110; i++) rect('#ffd679a3', rand(269, 365), rand(0, 70), rand(1, 13), 1);
  setG(fronds);
  g.translate(50, 0);
  for (let side of [1, -1]) {
    let x = 320 - side * 312;
    for (let i = 0; i < 110; i++) {
      let u = rand(-75, 82),
        ax = x + side * u,
        ay = 335 + rand(-5, 28) + u * 0.3;
      let h = rand(13, 65),
        dx = rand(-18, 22);
      poly(choice(['#0f0d1f', '#1e1128', '#3c1832', '#181129']), [
        ax,
        ay,
        ax + dx * 0.25,
        ay - h * 0.55,
        ax + dx,
        ay - h,
        ax + dx * 0.49,
        ay - h * 0.55,
        ax + 6,
        ay,
      ]);
    }
    for (let i = 0; i < 132; i++) {
      let u = rand(-54, 157),
        ax = x + side * u,
        ay = 311 + rand(-12, 42) + u * 0.33;
      let c = choice([
        ['#3e1027', '#77132f'],
        ['#650f2d', '#a9252b'],
        ['#280f29', '#5c1229'],
        ...leafColors.slice(0, 2),
      ]);
      leaf(ax, ay, rand(0.44, 1.6), rand(-2, 2), ...c);
    }
  }
  setG(vine);
  let shade = g.createRadialGradient(320, 180, 153, 320, 180, 381);
  shade.addColorStop(0, '#21081900');
  shade.addColorStop(0.68, '#160b2218');
  shade.addColorStop(1, '#0a041668');
  rect(shade, 0, 0, 640, 360);
  rect(grad(0, 87, '#0b081cba', '#28132d44', '#170b1700'), 0, 0, 640, 87);
  rect(grad(298, 360, '#08051400', '#09071745', '#08061683'), 0, 298, 640, 62);
  setG(ctx);
}
const leaves = Array.from({ length: 46 }, (_, i) => ({
  x: rand(0, 820),
  y: rand(0, 368),
  speed: rand(8, 34),
  s: i < 8 ? rand(0.72, 1.32) : rand(0.16, 0.54),
  k: rand(1, 5),
  t: rand(0, 88),
  c: choice(leafColors),
}));
function drift(t, fore, assets) {
  for (let b of leaves) {
    if (fore !== b.s > 0.6) continue;
    let y = ((b.y + t * b.speed) % 384) - 28,
      x = ((b.x + t * (b.speed * 0.85) + S(t * 1.3 + b.t) * 18 + 1000) % 820) - 85;
    if (x > 675 || x < -30) continue;
    let w = S(t * b.k + b.t);
    g.globalAlpha = fore ? 0.87 : 0.82;
    if (!fore && b.k > 3.35) {
      const tile = floor(t * 10 + b.t) % 6;
      g.drawImage(assets.petals, 12 * tile, 0, 12, 7, R(x), R(y), 12, 7);
    } else leaf(x, y, b.s, S(t * 1.6 + b.t) * 1.4 + 0.6, ...b.c, 0.12 + 0.88 * abs(w));
  }
  g.globalAlpha = 1;
}
function lake(t, camera, assets) {
  let x = R(-20 - (camera.x - 320) * 0.085),
    y = -39;
  g.drawImage(scenery.canvas, x, y);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.046 + 0.022 * S(t * 0.56);
  g.drawImage(assets.rays, x + 24, y, 424, 267);
  g.restore();
  for (let v = 263; v < 303; v += 2) {
    let dx = R(S(v * 67 + t * 2.2) * 1.5 + S(v * 3 - t * 1.4));
    g.drawImage(scenery.canvas, 0, v, 680, 1, x + dx, v + y, 680, 1);
  }
  for (let i = 0; i < 70; i++) {
    let a = clamp(S(i * 13.24 + t * (1.2 + i * 0.016))) ** 8,
      pos = x + 340 + S(i * 83.81) * (33 + i);
    g.globalAlpha = a;
    rect('#fffbd9', pos + C(t * 2 + i) * 4, 225 + ((i * 33) % 25), (i % 5) + 1);
    if (i % 7 === 2) rect('#fffdda', pos + C(t * 2 + i) * 4 + 1, 224 + ((i * 33) % 25), 1, 3);
  }
  g.globalAlpha = 1;
  halo(x + 340, 94, 120, '#ff621c', 0.18);
  halo(x + 340, 207, 120, '#ff8935', 0.31);
  for (let [px, py] of [
    [55, 146],
    [34, 185],
    [665, 98],
    [666, 154],
  ])
    halo(x + px, y + py, 25, '#ff5315', 0.67 + 0.14 * S(t * 3 + px));
  for (let i = 0; i < 63; i++) {
    let px = 320 + 315 * S(i * 293.4 + t * 0.02),
      py = (i * 73 + 3560 - t * (2 + (i % 4))) % 340;
    g.globalAlpha = clamp(0.46 + 0.45 * S(i * 9 + t * 1.4));
    rect('#ffe4a6', px, py, i % 10 ? 1 : 2, 1);
  }
  g.globalAlpha = 1;
}
function bridge(t, camera) {
  g.drawImage(deck.canvas, R(320 - camera.x) - 260, 200);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.54;
  g.drawImage(sunpath.canvas, -R((camera.x - 320) * 0.09), 249);
  g.globalAlpha = 1;
  rect(grad(249, 320, '#ee814445', '#e47c3325', '#c0431820'), 0, 249, 640, 71);
  g.restore();
  halo(320, 252, 125, '#f96b27', 0.45);
  for (let i = 0; i < 42; i++) {
    let n = i * 93.28;
    g.globalAlpha = clamp(S(t * 2.3 + n)) ** 6 * 0.8;
    rect('#ffe984', 317 + C(n * 7.16) * (63 + i), 249 + (n % 62), (i % 6) + 1);
  }
  g.globalAlpha = 1;
}

export { makeStage, drift, lake, bridge, leaf, fronds, vine, Y };
