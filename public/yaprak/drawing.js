'use strict';
const canvas = document.getElementById('yaprak-canvas'),
  ctx = canvas.getContext('2d', { alpha: false }),
  C = Math.cos,
  S = Math.sin,
  PI = Math.PI,
  TAU = 2 * PI,
  R = Math.round,
  abs = Math.abs,
  floor = Math.floor,
  clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)),
  mix = (a, b, t) => a + (b - a) * t,
  asRad = (d) => (d * PI) / 180,
  step = (a, b, t) => clamp((t - a) / (b - a)),
  smooth = (x) => x * x * (3 - 2 * x),
  ease = (a, b, t) => smooth(step(a, b, t)),
  rnd = (a = 0, b = 1) => a + (b - a) * Math.random(),
  pick = (arr) => arr[floor(rnd(0, arr.length))];
function layer(w, h) {
  const a = document.createElement('canvas');
  a.width = w;
  a.height = h;
  const g = a.getContext('2d');
  g.imageSmoothingEnabled = false;
  return g;
}
ctx.imageSmoothingEnabled = false;
let g = ctx;
function rect(c, x, y, w = 1, h = 1) {
  g.fillStyle = c;
  g.fillRect(R(x), R(y), R(w), R(h));
}
function grad(y1, y2, ...cols) {
  let l = g.createLinearGradient(0, y1, 0, y2);
  cols.forEach((c, i) => l.addColorStop(i / (cols.length - 1), c));
  return l;
}
function halo(x, y, r, color, power = 1) {
  g.save();
  g.globalAlpha *= clamp(power);
  g.globalCompositeOperation = 'lighter';
  let a = g.createRadialGradient(x, y, 0, x, y, r);
  a.addColorStop(0, color);
  a.addColorStop(0.32, color + '6a');
  a.addColorStop(1, color + '00');
  rect(a, x - r, y - r, 2 * r, 2 * r);
  g.restore();
}
function line(c, x0, y0, x1, y1, w = 1) {
  x0 = R(x0);
  y0 = R(y0);
  x1 = R(x1);
  y1 = R(y1);
  if (!Number.isFinite(x0 + y0 + x1 + y1)) return;
  let dx = abs(x1 - x0),
    sx = x0 < x1 ? 1 : -1,
    dy = -abs(y1 - y0),
    sy = y0 < y1 ? 1 : -1,
    e = dx + dy,
    q = w >> 1;
  g.fillStyle = c;
  for (;;) {
    g.fillRect(x0 - q, y0 - q, w, w);
    if (x0 === x1 && y0 === y1) break;
    let t = e * 2;
    if (t >= dy) {
      e += dy;
      x0 += sx;
    }
    if (t <= dx) {
      e += dx;
      y0 += sy;
    }
  }
}
function lines(c, xy, w = 1, loop = false) {
  for (let i = loop ? 0 : 2; i < xy.length; i += 2) {
    let j = i === 0 ? xy.length : i;
    line(c, xy[j - 2], xy[j - 1], xy[i], xy[i + 1], w);
  }
}
function poly(c, xy, edge = null, w = 1) {
  let mi = Infinity,
    ma = -Infinity,
    n = xy.length;
  for (let i = 1; i < n; i += 2) {
    mi = Math.min(mi, xy[i]);
    ma = Math.max(ma, xy[i]);
  }
  g.fillStyle = c;
  for (let y = R(mi); y <= ma; y++) {
    let xs = [];
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      if (xy[i + 1] > y != xy[j + 1] > y)
        xs.push(R(xy[i] + ((y - xy[i + 1]) / (xy[j + 1] - xy[i + 1])) * (xy[j] - xy[i])));
    }
    if (xs.length > 2) xs.sort((a, b) => a - b);
    for (let x = 0; x < xs.length - 1; x += 2) g.fillRect(xs[x], y, xs[x + 1] - xs[x] + 1, 1);
  }
  if (edge) lines(edge, xy, w, true);
}
function oval(c, x, y, w, h) {
  g.fillStyle = c;
  for (let i = -floor(h); i <= floor(h); i++) {
    let a = R(w * Math.sqrt(1 - (i * i) / (h + 0.3) ** 2));
    g.fillRect(R(x) - a, R(y) + i, 2 * a + 1, 1);
  }
}
function local(x, y, angle = 0, scale = 1, ys = scale) {
  let a = C(angle),
    b = S(angle);
  let pt = (u, v) => [R(x + u * scale * a - v * ys * b), R(y + u * scale * b + v * ys * a)],
    pts = (xy) => {
      let p = [];
      for (let i = 0; i < xy.length; i += 2) p.push(...pt(xy[i], xy[i + 1]));
      return p;
    };
  return {
    pt,
    p: (col, xy, edge, w) => poly(col, pts(xy), edge, w),
    l: (col, xy, w) => lines(col, pts(xy), w),
    d: (col, u, v, s = 1, h = s) => rect(col, ...pt(u, v), s, h),
  };
}

function setG(context) {
  g = context;
}
export {
  g,
  ctx,
  setG,
  layer,
  C,
  S,
  PI,
  TAU,
  R,
  abs,
  floor,
  clamp,
  mix,
  asRad,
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
};
