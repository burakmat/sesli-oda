import { g, R, rect, poly, oval } from './drawing.js';
// Hand-drawn 5 by 7 pixel type, including Turkish capitals.
const abc = {
  ' ': [0, 0, 0, 0, 0, 0, 0],
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [15, 16, 16, 16, 16, 16, 15],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [15, 16, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 21, 19, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 21, 10],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 19, 21, 25, 17, 14],
  1: [4, 12, 4, 4, 4, 4, 14],
  2: [14, 17, 1, 2, 4, 8, 31],
  3: [30, 1, 1, 14, 1, 1, 30],
  4: [2, 6, 10, 18, 31, 2, 2],
  5: [31, 16, 16, 30, 1, 1, 30],
  6: [14, 16, 16, 30, 17, 17, 14],
  7: [31, 1, 2, 4, 8, 8, 8],
  8: [14, 17, 17, 14, 17, 17, 14],
  9: [14, 17, 17, 15, 1, 1, 14],
  '/': [1, 1, 2, 4, 8, 16, 16],
  '.': [0, 0, 0, 0, 0, 0, 4],
  ':': [0, 4, 4, 0, 4, 4, 0],
  '-': [0, 0, 0, 31, 0, 0, 0],
};
function label(str, x, y, c = '#ffebbd', z = 1, align = 0, shadow = true, tracking = 1) {
  if (shadow) label(str, x + z, y + z, '#0c081c', z, align, false, tracking);
  x -= R(((5 + tracking) * str.length - tracking) * z * align * 0.5);
  for (let a of str) {
    let k = { İ: 'I', Ş: 'S', Ü: 'U', Ç: 'C', Ğ: 'G', Ö: 'O' }[a] || a;
    let dots = (row, n) => {
      for (let j = 0; j < 5; j++) if (row & (16 >> j)) rect(c, x + j * z, y + n * z, z, z);
    };
    if (a === 'İ') dots(4, -1.55);
    if (a === 'Ü' || a === 'Ö') dots(10, -1.65);
    if (a === 'Ş' || a === 'Ç') {
      dots(4, 7);
      dots(8, 8);
    }
    if (a === 'Ğ') {
      dots(17, -2.2);
      dots(14, -1.4);
    }
    (abc[k] || abc[' ']).forEach(dots);
    x += (5 + tracking) * z;
  }
}
const cream = '#ffe3a3',
  brass = '#b67744',
  border = '#160e22',
  soft = '#ffefc4';
function diamond(x, y, r, c, edge) {
  poly(c, [x - r, y, x, y - r, x + r, y, x, y + r], edge);
}
function crest(x, y, masked, portrait) {
  oval(border, x, y + 1, 19, 19);
  oval(brass, x, y, 18, 18);
  oval(cream, x, y - 1, 17, 17);
  oval('#170f24', x, y, 17, 17);
  oval(masked ? '#64ccf4' : '#ffae61', x, y, 15, 15);
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.arc(0, 0, 14.5, 0, Math.PI * 2);
  g.clip();
  if (masked) {
    g.scale(-1, 1);
    g.drawImage(portrait, 95, 74, 17, 17, -17, -15, 34, 34);
  } else {
    g.drawImage(portrait, 89, 69, 24, 24, -16, -17, 32, 32);
  }
  g.restore();
}

export { label, crest, diamond, cream, soft, brass, border };
