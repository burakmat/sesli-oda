// Masa çizim katmanı (three.js): sahne, istek üzerine çizim, animasyonlar, ışın testi.
// Boşta kare çizilmez: yalnız guncelle/kamera/animasyon/kalite değişince requestAnimationFrame istenir.
import * as THREE from '/vendor/three.module.min.js';
import { KAPAK, resimCiz } from './bilesen/sanat.mjs';
import { fark } from './fark.mjs';
import { HAZIR, MASA, sinirla } from './kamera.mjs';
import { atlas, setAtlas, yuzUv } from './bilesen/yuzler.mjs';
import { resimGecerli, sayac } from './bilesen/resimler.mjs';
import { setArkasi, setKarti, setSurum } from './bilesen/setler.mjs';
import { OYUNCU_RENKLERI } from './oyuncu.mjs';

const KART_W = 6.3, KART_H = 8.8;
const PUL_R = 2.2, PUL_Y = 0.8;
const ZAR_B = 3.2; // sahne/serbest.mjs YUKSEK.zar = ZAR_B / 2
const TAHTA_B = 50;
const KAPASITE = 600; // örnek (instance) üst sınırı; masa sınırı 300
const KALDIRMA = 1.5;
const KAYMA_MS = 180, YUVARLANMA_MS = 750, KARISMA_MS = 900, CEVIRME_MS = 420;
const DOKUNUS_MS = 1600, DOKUNUS_SON_MS = 300; // işlem çerçevesi: bu kadar durur, son kısmında içeri çekilir
const CERCEVE = 0.75; // oyuncu çerçevesinin kalınlığı (birim, her yanda)
const FOV = 45;
const KALITELER = {
  dusuk: { oran: 1, aa: false, golge: false, duz: false },
  orta: { oran: 1.5, aa: true, golge: false, duz: false },
  yuksek: { oran: 2, aa: true, golge: true, duz: false },
  duz: { oran: 1, aa: false, golge: false, duz: true },
};
// Figür renkleri: 0..9 oyuncu paleti (oyuncu.mjs), 10..13 nötr (siyah, beyaz, gri, kahve). Sunucu FIGUR_RENK = 14.
const FIGUR_RENK = [...OYUNCU_RENKLERI.map((r) => parseInt(r.slice(1), 16)), 0x494861, 0xefefe8, 0x8a8f98, 0x8b5a2b];
// Figür ölçüleri: r taban yarıçapı (isabet/çerçeve), h boy. Geometriler tabanı y=0'da kurulur.
const FIGUR = {
  piyon: { r: 1.1, h: 3.1 }, isci: { r: 1.45, h: 1 }, ev: { r: 1.3, h: 1.1 }, kale: { r: 1.45, h: 1.1 },
  yol: { r: 2.3, h: 0.9 }, kup: { r: 0.85, h: 1.5 }, canavar: { r: 1.65, h: 1.45 },
};
const GOVDE_RENK = { kart: 0xd9d6cc, kare: 0x8f7d62, altigen: 0x8f7d62 };
const PUL_RENK = [0xc0392b, 0x2f6fdb, 0x2e9e5b, 0xe0b024, 0x23262d, 0xeceae2, 0x8e4fc4, 0xe07b2a];
// Zar yüzleri (BoxGeometry sırası: +x, -x, +y, -y, +z, -z); karşılıklı toplam 7.
const ZAR_DEGER = [3, 4, 1, 6, 2, 5];
const ZAR_NORMAL = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

const DEG = Math.PI / 180;
const ease = (p) => 1 - Math.pow(1 - p, 3);
const lerp = (a, b, t) => a + (b - a) * t;
const aciFark = (a, b) => ((((b - a) % 360) + 540) % 360) - 180; // en kısa yol

function tema() {
  let s = null;
  try { s = getComputedStyle(document.documentElement); } catch (e) { s = null; }
  const oku = (ad, yedek) => ((s && s.getPropertyValue(ad).trim()) || yedek);
  return { accent: oku('--accent', '#8B9CFF'), surface: oku('--surface', '#16181E'), text: oku('--text', '#E8E9ED') };
}

function yuvarlakDikdortgen(w, h, r) {
  const x = -w / 2, y = -h / 2;
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ShapeGeometry(s, 4);
  const p = g.attributes.position, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) + w / 2) / w, (p.getY(i) + h / 2) / h);
  g.rotateX(-Math.PI / 2); // yüzü yukarı bakar, şeklin üstü -z
  return g;
}

function yuvarlakKup(b, r) {
  const seg = 12;
  const g = new THREE.BoxGeometry(b, b, b, seg, seg, seg);
  const p = g.attributes.position, n = g.attributes.normal;
  const h = b / 2 - r;
  const v = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
  const per = (seg + 1) * (seg + 1);
  const uvA = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(Math.max(-h, Math.min(h, v.x)), Math.max(-h, Math.min(h, v.y)), Math.max(-h, Math.min(h, v.z)));
    d.copy(v).sub(c);
    if (d.lengthSq() > 0) {
      d.normalize();
      v.copy(c).addScaledVector(d, r);
      n.setXYZ(i, d.x, d.y, d.z);
    }
    p.setXYZ(i, v.x, v.y, v.z);
    // yüz başına 3x2 atlas hücresi
    const f = Math.floor(i / per), col = f % 3, row = Math.floor(f / 3);
    uvA.setXY(i, (uvA.getX(i) + col) / 3, 1 - (row + 1) / 2 + uvA.getY(i) / 2);
  }
  return g;
}

// Silüetli ahşap parçalar, üstten bakıldığında da biçimleri seçilebilsin diye yüzü yukarı bakar.
function figurGeo(sekil) {
  const yatik = (sekil2, derinlik, egim = 0.12) => {
    const g = new THREE.ExtrudeGeometry(sekil2, { depth: derinlik, bevelEnabled: true, bevelThickness: egim, bevelSize: egim, bevelSegments: 2, curveSegments: 10 });
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    g.translate(0, -(min.y + max.y) / 2, -min.z);
    g.rotateX(-Math.PI / 2);
    return g;
  };
  const yol = (noktalar) => { const s = new THREE.Shape(); noktalar.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
  switch (sekil) {
    case 'isci': {
      const s = new THREE.Shape();
      s.moveTo(-1.2, 0.12); s.lineTo(-0.35, 0.12); s.quadraticCurveTo(0, 0.9, 0.35, 0.12); s.lineTo(1.2, 0.12);
      s.quadraticCurveTo(0.65, 0.95, 0.7, 1.25); s.quadraticCurveTo(1.35, 1.35, 1.2, 1.75); s.lineTo(0.42, 1.8);
      s.absarc(0, 2.18, 0.48, -0.5, Math.PI + 0.5, false);
      s.lineTo(-1.2, 1.75); s.quadraticCurveTo(-1.35, 1.35, -0.7, 1.25); s.quadraticCurveTo(-0.65, 0.95, -1.2, 0.12);
      return yatik(s, 0.75);
    }
    case 'ev': return yatik(yol([[-1.0, 0.12], [1.0, 0.12], [1.0, 1.25], [0, 2.15], [-1.0, 1.25]]), 0.85);
    case 'kale': return yatik(yol([[-1.1, 0.1], [1.1, 0.1], [1.1, 2.75], [0.7, 2.75], [0.7, 2.4], [0.22, 2.4], [0.22, 2.75], [-0.22, 2.75], [-0.22, 2.4], [-0.7, 2.4], [-0.7, 2.75], [-1.1, 2.75]]), 0.9, 0.1);
    case 'canavar': {
      const s = new THREE.Shape();
      s.moveTo(-1.15, 0.1);
      for (let i = 0; i < 4; i++) s.quadraticCurveTo(-1.15 + i * 0.575 + 0.29, 0.5, -1.15 + (i + 1) * 0.575, 0.1);
      s.lineTo(1.25, 1.9); s.lineTo(0.95, 2.55); s.lineTo(1.25, 3.2); s.lineTo(0.55, 2.85);
      s.quadraticCurveTo(0, 3.1, -0.55, 2.85); s.lineTo(-1.25, 3.2); s.lineTo(-0.95, 2.55); s.lineTo(-1.25, 1.9);
      s.closePath();
      for (const x of [-.52, .52]) {
        const goz = new THREE.Path();
        goz.absarc(x, 1.92, .32, 0, Math.PI * 2, true);
        s.holes.push(goz);
      }
      return yatik(s, 1.2, .07);
    }
    case 'yol': { const g = new THREE.BoxGeometry(4.4, 0.9, 0.8); g.translate(0, 0.45, 0); return g; }
    case 'kup': { const g = yuvarlakKup(1.5, 0.18); g.translate(0, 0.75, 0); return g; }
    default: {
      const p = [[0, 0], [1.1, 0], [1.1, 0.32], [0.85, 0.52], [0.55, 1.0], [0.42, 1.8], [0.72, 1.95], [0.72, 2.1], [0.4, 2.22],
        [0.5, 2.32], [0.58, 2.5], [0.58, 2.7], [0.5, 2.9], [0.3, 3.04], [0, 3.1]].map(([x, y]) => new THREE.Vector2(x, y));
      return new THREE.LatheGeometry(p, 24);
    }
  }
}

function zarAtlasi(renkler) {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 512;
  const g = c.getContext('2d');
  const noktalar = {
    1: [[.5, .5]], 2: [[.28, .28], [.72, .72]], 3: [[.28, .28], [.5, .5], [.72, .72]],
    4: [[.28, .28], [.72, .28], [.28, .72], [.72, .72]],
    5: [[.28, .28], [.72, .28], [.5, .5], [.28, .72], [.72, .72]],
    6: [[.3, .26], [.7, .26], [.3, .5], [.7, .5], [.3, .74], [.7, .74]],
  };
  ZAR_DEGER.forEach((deger, f) => {
    const x = (f % 3) * 256, y = Math.floor(f / 3) * 256;
    g.fillStyle = '#f2efe6';
    g.fillRect(x, y, 256, 256);
    g.fillStyle = deger === 1 ? '#c23a3a' : '#1d2027'; // sabit koyu mürekkep: tema ne olursa olsun okunur
    for (const [px, py] of noktalar[deger]) {
      g.beginPath();
      g.arc(x + px * 256, y + py * 256, deger === 1 ? 36 : 26, 0, Math.PI * 2);
      g.fill();
    }
  });
  return c;
}

// Renk metnini THREE.Color'a çevirir; çözülemezse yedek.
function renkOku(metin, yedek) {
  const c = new THREE.Color(yedek);
  try { c.set(metin); } catch (e) { c.set(yedek); }
  return c;
}

function gurultu(boy, adet, guc) {
  const c = document.createElement('canvas');
  c.width = c.height = boy;
  const g = c.getContext('2d');
  for (let i = 0; i < adet; i++) {
    const a = Math.random() * guc;
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,' + a + ')' : 'rgba(0,0,0,' + a + ')';
    g.fillRect(Math.random() * boy, Math.random() * boy, 1, 1);
  }
  return c;
}

function yuvarlakYol(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// Baskı zemini. Izgaralar gerçek karo boylarında ve masanın merkezine sabit.
// Görsel kılavuzlar oyun alanını sınırlamaz, kenarların dışında da oynanabilir.
const BASKI = {
  kervan: ['#412218', '#ffcf82', 106, 72], yayla: ['#10392f', '#f7dd91', 110, 68],
  magara: ['#082639', '#7ee8ed', 96, 68], meclis: ['#331521', '#efc17a', 108, 60],
  vampir: ['#211631', '#ffaec1', 120, 84], yabanci: ['#112e3c', '#eeb861', 108, 60],
  renkli: ['#141f44', '#fdebab', 62, 48],
};

function baskiCiz(g, id, P, W, H) {
  const [taban, renk, w, h] = BASKI[id];
  g.save();
  g.translate(W / 2, H / 2);
  g.scale(P, P);
  g.fillStyle = taban;
  g.fillRect(-MASA.x, -MASA.z, MASA.x * 2, MASA.z * 2);
  const x = -w / 2, y = -h / 2;
  g.save();
  yuvarlakYol(g, x, y, w, h, 4);
  g.clip();
  resimCiz(g, KAPAK[id], x, y, w, h);
  const isik = g.createRadialGradient(0, 0, 0, 0, 0, w * .66);
  isik.addColorStop(0, taban + 'ee');
  isik.addColorStop(.52, taban + 'c9');
  isik.addColorStop(1, taban + '40');
  g.fillStyle = isik;
  g.fillRect(x, y, w, h);
  g.restore();
  g.strokeStyle = renk + '88';
  for (const [pay, kalin] of [[0, .34], [1, .12]]) {
    g.lineWidth = kalin;
    yuvarlakYol(g, x + pay, y + pay, w - 2 * pay, h - 2 * pay, 4 - pay);
    g.stroke();
  }
  g.strokeStyle = renk + '80';
  g.fillStyle = taban + '80';
  g.lineWidth = .16;
  function yuva(cx, cy, en, boy) {
    yuvarlakYol(g, cx - en / 2, cy - boy / 2, en, boy, 1);
    g.fill(); g.stroke();
  }
  if (id === 'kervan') {
    const r = 6;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      if (Math.abs(i + j) > 2) continue;
      const cx = Math.sqrt(3) * r * (i + j / 2), cy = 1.5 * r * j;
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k + .5) * Math.PI / 3;
        g.lineTo(cx + Math.cos(a) * (r - .23), cy + Math.sin(a) * (r - .23));
      }
      g.closePath(); g.fill(); g.stroke();
    }
    yuva(0, -27, 40, 7);
    yuva(36, 6, 5, 5);
    for (const cx of [-36, 36]) yuva(cx, 0, 16, 33);
  } else if (id === 'magara') {
    for (const cx of [-12, 0, 12]) for (const cy of [-12, 0, 12]) yuva(cx, cy, 11.6, 11.6);
    yuva(0, -25, 50, 11);
    for (const cx of [-30, 30]) yuva(cx, 0, 17, 39);
  } else if (id === 'yayla') {
    yuva(-38, -1.75, 10, 39);
    yuva(0, -21, 50, 7);
    yuva(0, -3.75, 64, 25.5);
    for (let j = -2; j <= 2; j++) yuva(j * 8, 17, 7, 10);
  } else {
    g.save();
    if (id === 'vampir') g.scale(46 / 30, 1);
    const r = id === 'vampir' ? 30 : id === 'renkli' ? 12 : 22;
    for (const c of [r, r - 1, r * .5]) {
      g.beginPath(); g.arc(0, 0, c, 0, Math.PI * 2); g.stroke();
    }
    for (let i = 0; i < 72; i++) {
      g.rotate(Math.PI / 36);
      g.beginPath(); g.moveTo(0, r - 1); g.lineTo(0, r - (i % 6 ? 1.5 : 2.5)); g.stroke();
    }
    g.restore();
  }
  g.restore();
}

// Masa kumaşı (tek parça, birim başına 10 px): ince doku, ortası aydınlık kenarı koyu, kenarda dikiş, ortada silik amblem.
function kumasDokusu(taban, set, c = document.createElement('canvas')) {
  const P = 10, W = MASA.x * 2 * P, H = MASA.z * 2 * P;
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#' + taban.getHexString();
  g.fillRect(0, 0, W, H);
  if (BASKI[set]) baskiCiz(g, set, P, W, H);
  g.fillStyle = g.createPattern(gurultu(256, 9000, 0.09), 'repeat');
  g.fillRect(0, 0, W, H);
  const isik = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.62);
  isik.addColorStop(0, set ? 'rgba(255,240,200,0.03)' : 'rgba(255,240,200,0.13)');
  isik.addColorStop(0.55, 'rgba(255,240,200,0.03)');
  isik.addColorStop(1, 'rgba(0,0,0,0.42)');
  g.fillStyle = isik;
  g.fillRect(0, 0, W, H);
  // Dikiş
  g.save();
  g.setLineDash([2.2 * P, 1.4 * P]);
  g.lineWidth = 0.35 * P;
  g.strokeStyle = 'rgba(255,244,214,0.2)';
  yuvarlakYol(g, 4 * P, 4 * P, W - 8 * P, H - 8 * P, 6 * P);
  g.stroke();
  g.restore();
  if (BASKI[set]) return c;
  // Amblem: iki halka ve sekiz kollu yıldız
  g.save();
  g.translate(W / 2, H / 2);
  g.strokeStyle = 'rgba(255,244,214,0.075)';
  g.lineWidth = 0.3 * P;
  for (const r of [21, 19.4]) { g.beginPath(); g.arc(0, 0, r * P, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = 'rgba(255,244,214,0.05)';
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const r = (i % 2 ? 4.5 : i % 4 ? 12 : 17) * P, a = (i / 16) * Math.PI * 2 - Math.PI / 2;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  g.restore();
  return c;
}

// Ahşap kenar dokusu: damarlar x yönünde; ExtrudeGeometry uv'leri dünya birimindedir (repeat ile ölçeklenir).
function ahsapDokusu() {
  const W = 1024, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const zemin = g.createLinearGradient(0, 0, 0, H);
  zemin.addColorStop(0, '#5a3720'); zemin.addColorStop(0.5, '#6a4227'); zemin.addColorStop(1, '#55331d');
  g.fillStyle = zemin;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    const y0 = Math.random() * H, gen = 2 + Math.random() * 6, faz = Math.random() * 6;
    g.strokeStyle = Math.random() < 0.6 ? `rgba(30,15,6,${0.12 + Math.random() * 0.2})` : `rgba(255,210,160,${0.05 + Math.random() * 0.08})`;
    g.lineWidth = 0.6 + Math.random() * 1.8;
    g.beginPath();
    for (let x = 0; x <= W; x += 16) g.lineTo(x, y0 + Math.sin(x / 90 + faz) * gen + Math.sin(x / 23 + faz * 2) * gen * 0.3);
    g.stroke();
  }
  g.fillStyle = g.createPattern(gurultu(128, 2500, 0.08), 'repeat');
  g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / 60, 1 / 14);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Arka plan: masanın üstündeki lambadan gelen sıcak, yumuşak ışık halesi.
function arkaPlanDokusu(koyu) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const orta = koyu.clone().lerp(new THREE.Color(0x6b4a2a), 0.35).multiplyScalar(1.5);
  const kenar = koyu.clone().multiplyScalar(0.4);
  const gr = g.createRadialGradient(256, 200, 10, 256, 256, 380);
  gr.addColorStop(0, '#' + orta.getHexString());
  gr.addColorStop(1, '#' + kenar.getHexString());
  g.fillStyle = gr;
  g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Pulun üst yüzü: kenarda kısa beyaz çentikler ve ince iç halka (fiş görünümü); saydam, pulun renginin üstüne biner.
function pulUstDokusu() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.translate(64, 64);
  g.fillStyle = 'rgba(255,255,255,0.92)';
  for (let i = 0; i < 6; i++) {
    g.save();
    g.rotate((i / 6) * Math.PI * 2);
    g.fillRect(-9, -63, 18, 14);
    g.restore();
  }
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 3;
  g.setLineDash([6, 5]);
  g.beginPath(); g.arc(0, 0, 38, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const KART_VS = `
  attribute vec4 uvKutu;
  varying vec2 vUv;
  void main() {
    vUv = mix(uvKutu.xy, uvKutu.zw, uv);
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }`;
// u >= 1: set kartları atlası (u - 1). İki doku da örneklenir (türev/mipmap koşulsuz kalsın), biri seçilir.
const KART_FS = `
  uniform sampler2D atlas;
  uniform sampler2D atlas2;
  varying vec2 vUv;
  void main() {
    vec4 a = texture2D(atlas, vUv);
    vec4 b = texture2D(atlas2, vUv - vec2(1.0, 0.0));
    gl_FragColor = mix(a, b, step(1.0, vUv.x));
    #include <colorspace_fragment>
  }`;

// Not: antialias WebGL bağlamı oluşturulurken sabitlenir; sonradan kalite() ile değişmez (yalnız piksel oranı,
// gölge ve ortografik kamera değişir).
// resimUrl (yalnız geliştirme aracı için): resim -> adres; verilmezse yalnız 'card-img/<uuid>' yüklenir.
// Tarayıcı yalnız yazılım (yavaş) WebGL veriyorsa true: katı bağlam alınamaz, gevşek bağlam alınır.
function yavasMi() {
  const dene = (tur, seceneklerle) => {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext(tur, seceneklerle ? { failIfMajorPerformanceCaveat: true } : undefined);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      return !!gl;
    } catch (e) { return false; }
  };
  if (dene('webgl2', true) || dene('webgl', true)) return false;
  return dene('webgl2', false) || dene('webgl', false);
}

// yavasKabul: yavaş (yazılım) WebGL'i kullanıcı kabul etti; yoksa { yavas: true } döner (çağıran "Düz görünüm" önerir).
export async function kur(canvas, { kalite, resimUrl, yavasKabul = false } = {}) {
  let renderer;
  if (!yavasKabul && yavasMi()) return { yavas: true };
  try {
    const gecerli = KALITELER[kalite] ? kalite : null;
    let kayitli = null;
    try { kayitli = localStorage.getItem('masa-kalite'); } catch (e) { kayitli = null; }
    const ilk = gecerli || (KALITELER[kayitli] ? kayitli : null);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: ilk ? KALITELER[ilk].aa : true, powerPreference: 'default', failIfMajorPerformanceCaveat: !yavasKabul });
  } catch (e) {
    return { error: 'Bu tarayıcıda 3D masa açılamıyor.' };
  }
  if (!renderer.getContext()) return { error: 'Bu tarayıcıda 3D masa açılamıyor.' };

  // ---- Kalite seçimi ----
  let kaliteAd = KALITELER[kalite] ? kalite : null;
  let otomatik = false;
  if (!kaliteAd) {
    try { const k = localStorage.getItem('masa-kalite'); if (KALITELER[k]) kaliteAd = k; } catch (e) { /* yok say */ }
  }
  if (!kaliteAd) { kaliteAd = 'orta'; otomatik = true; }

  const renkler = tema();
  const scene = new THREE.Scene();
  const taban = renkOku(renkler.surface, '#16181E');
  // Açık temada (--surface beyaz) da koyu kalsın: parlaklık üst sınırlanır, sonra yeşil-mavi karışır.
  const lum = 0.2126 * taban.r + 0.7152 * taban.g + 0.0722 * taban.b;
  const koyu = lum > 0.08 ? taban.clone().multiplyScalar(0.08 / lum) : taban.clone();
  const kumas = koyu.clone().lerp(new THREE.Color(0x0f4d4a), 0.7).multiplyScalar(0.85);
  scene.add(new THREE.AmbientLight(0xfff4e2, 1.55));
  const gunes = new THREE.DirectionalLight(0xfff0dc, 1.5);
  gunes.position.set(-30, 80, 40);
  scene.add(gunes);

  // ---- Paylaşılan geometri/malzeme ----
  const kaynaklar = []; // yokEt için
  const tut = (o) => { kaynaklar.push(o); return o; };
  const atlasDoku = tut(new THREE.CanvasTexture(atlas({ ...renkler, surface: '#' + koyu.getHexString() })));
  atlasDoku.colorSpace = THREE.SRGBColorSpace;
  atlasDoku.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const kartGeo = tut(yuvarlakDikdortgen(KART_W, KART_H, 0.5));
  const uvOz = new THREE.InstancedBufferAttribute(new Float32Array(KAPASITE * 4), 4);
  uvOz.setUsage(THREE.DynamicDrawUsage);
  kartGeo.setAttribute('uvKutu', uvOz);
  // Set kartları atlası ilk set kartı görününce çizilir (kullanılmıyorsa bellek tutmaz); yeni bir setin kartı
  // görününce (setSurum artar) kare sonunda yeniden çizilir ve bir kare daha istenir (uv'ler yeni hücrelerle yazılsın).
  const bosDoku = tut(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1));
  bosDoku.needsUpdate = true;
  let setDoku = null, setDokuSurum = -1, setGerekli = false;
  const kartMat = tut(new THREE.ShaderMaterial({
    uniforms: { atlas: { value: atlasDoku }, atlas2: { value: bosDoku } }, vertexShader: KART_VS, fragmentShader: KART_FS,
  }));
  function setDokuYenile() {
    const eski = setDoku;
    setDoku = new THREE.CanvasTexture(setAtlas());
    setDoku.colorSpace = THREE.SRGBColorSpace;
    setDoku.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    kartMat.uniforms.atlas2.value = setDoku;
    setDokuSurum = setSurum();
    if (eski) eski.dispose();
  }
  // Yüz örnekleri biçime göre ayrı geometride (kart: iskambil boyu; kare/altıgen/yuvarlak: birim boy, ölçekle büyür).
  function yuzMesh(geo) {
    const uvA = new THREE.InstancedBufferAttribute(new Float32Array(KAPASITE * 4), 4);
    uvA.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('uvKutu', uvA);
    const mesh = new THREE.InstancedMesh(geo, kartMat, KAPASITE);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, uv: uvA, n: 0 };
  }
  const kartY = { mesh: new THREE.InstancedMesh(kartGeo, kartMat, KAPASITE), uv: uvOz, n: 0 };
  kartY.mesh.frustumCulled = false;
  scene.add(kartY.mesh);
  const kartlar = kartY.mesh;
  const yuzler = {
    kart: kartY,
    kare: yuzMesh(tut(yuvarlakDikdortgen(1, 1, 0.05))),
    altigen: yuzMesh(tut(new THREE.CircleGeometry(0.5, 6, Math.PI / 2).rotateX(-Math.PI / 2))),
    yuvarlak: yuzMesh(tut(new THREE.CircleGeometry(0.5, 40).rotateX(-Math.PI / 2))),
  };
  // Kartın uv kutusunu yazar; set atlasındaysa u 1 kaydırılır (KART_FS).
  function uvKoy(Y, i, kod, arkaAd) {
    const y = yuzUv(kod, arkaAd);
    const r = y.uv, k = y.atlas ? 1 : 0;
    if (k) setGerekli = true;
    Y.uv.setXYZW(i, r[0] + k, r[1], r[2] + k, r[3]);
  }

  // Gövdeler (deste yığını, karo ve jeton kalınlığı): üst yüzü y=0, ölçek y yüksekliği; renk örnek başına.
  const govdeMat = tut(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  function govdeMesh(geo) {
    geo.translate(0, -0.5, 0);
    const mesh = new THREE.InstancedMesh(tut(geo), govdeMat, KAPASITE);
    mesh.frustumCulled = false;
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(KAPASITE * 3), 3);
    scene.add(mesh);
    return { mesh, n: 0 };
  }
  const govdeler = {
    kutu: govdeMesh(new THREE.BoxGeometry(1, 1, 1)),
    altigen: govdeMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 6)),
    yuvarlak: govdeMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 40)),
  };
  const desteGovde = govdeler.kutu.mesh;

  // Figürler: biçim başına örnekli ağ, renk örnek başına.
  const figurMat = tut(new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x524539, shininess: 20 }));
  const figurler = {};
  for (const ad of Object.keys(FIGUR)) {
    const mesh = new THREE.InstancedMesh(tut(figurGeo(ad)), figurMat, KAPASITE);
    mesh.frustumCulled = false;
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(KAPASITE * 3), 3);
    scene.add(mesh);
    figurler[ad] = { mesh, n: 0 };
  }
  // Jeton gövdesi yüzün renginde (biraz koyu); kart/karo gövdesi sabit renk.
  const yuzRengi = (kod, arka) => {
    const c = kod && kod.k !== undefined ? setKarti(kod.k) : null;
    const a = !c && arka ? setArkasi(arka) : null;
    return (c && c.renk) || (a && a.renk) || '#777777';
  };

  const pulGeo = tut(new THREE.CylinderGeometry(PUL_R, PUL_R, PUL_Y, 28));
  const pullar = new THREE.InstancedMesh(pulGeo, tut(new THREE.MeshLambertMaterial({ color: 0xffffff })), KAPASITE);
  pullar.frustumCulled = false;
  pullar.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(KAPASITE * 3), 3);
  scene.add(pullar);
  const pulUstDoku = tut(pulUstDokusu());
  const pulUstleri = new THREE.InstancedMesh(tut(new THREE.CircleGeometry(PUL_R, 28).rotateX(-Math.PI / 2)),
    tut(new THREE.MeshLambertMaterial({ map: pulUstDoku, transparent: true, depthWrite: false })), KAPASITE);
  pulUstleri.frustumCulled = false;
  scene.add(pulUstleri);

  // Halka dalgası (zar durunca, karışma bitince, kart açılınca): eklemeli karışım; renk sönerek kaybolur.
  const dalgaMat = tut(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const dalgaMesh = new THREE.InstancedMesh(tut(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2)), dalgaMat, 64);
  dalgaMesh.frustumCulled = false;
  dalgaMesh.renderOrder = 4;
  dalgaMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(64 * 3), 3);
  dalgaMesh.count = 0;
  scene.add(dalgaMesh);
  const dalgalar = []; // { x, y, z, r0, r1, t0, sure, renk }
  const DALGA_RENK = new THREE.Color(0xffe2a8);
  function dalga(o, r0, r1, y = 0.05) {
    if (dalgalar.length >= 64) dalgalar.shift();
    const g = gecici.get(o.id) || null;
    const renk = (kalici.get(o.id) || (g && g.renk) || DALGA_RENK).clone();
    dalgalar.push({ x: o.k[0], y, z: o.k[2], r0, r1, t0: performance.now(), sure: 650, renk });
  }

  const zarDoku = tut(new THREE.CanvasTexture(zarAtlasi(renkler)));
  zarDoku.colorSpace = THREE.SRGBColorSpace;
  const zarlar = new THREE.InstancedMesh(tut(yuvarlakKup(ZAR_B, 0.3)), tut(new THREE.MeshLambertMaterial({ map: zarDoku })), KAPASITE);
  zarlar.frustumCulled = false;
  scene.add(zarlar);

  // Statik, tek yönlü sahte gölge: tek örnekli katman, parçanın yüksekliğiyle kayar.
  const golgeMat = tut(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
  const golgeler = new THREE.InstancedMesh(tut(yuvarlakDikdortgen(KART_W, KART_H, 0.5)), golgeMat, KAPASITE);
  golgeler.frustumCulled = false;
  golgeler.renderOrder = 1;
  scene.add(golgeler);

  // Oyuncu çerçeveleri: parçanın hemen altında, ondan biraz büyük renkli levha; parça ortasını örter, kenarı kalır.
  // Saydam geçişte gölgeden ve üzerine gelme vurgusundan sonra çizilir.
  const cerceveMat = tut(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false }));
  const cerceveKare = new THREE.InstancedMesh(kartGeo, cerceveMat, KAPASITE);
  const cerceveDaire = new THREE.InstancedMesh(tut(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2)), cerceveMat, KAPASITE);
  for (const m of [cerceveKare, cerceveDaire]) {
    m.frustumCulled = false;
    m.renderOrder = 3;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(KAPASITE * 3), 3);
    scene.add(m);
  }
  const kalici = new Map(); // id -> THREE.Color (tutulan, sürüklenen, başkasının eli)
  const gecici = new Map(); // id -> { renk: THREE.Color, t0 } (son işlem)

  // ---- Masa etiketleri (başkalarının eli: "Ad · adet") ----
  // HTML katman tuvalin hemen üstünde (HUD'un altında); konum her karede kameraya göre yansıtılır.
  let etiketKatman = null;
  const etiketler = new Map(); // anahtar -> { el, x, z }
  const etiketV = new THREE.Vector3();
  // İşaretler (ping): masa noktasında kısa süre genişleyen halka; aynı HTML katmanında, konum kameraya göre yansıtılır.
  const isaretler = new Set(); // { el, x, z, sayac }
  const ISARET_MS = 2800;
  function katmanAl() {
    if (!etiketKatman) {
      etiketKatman = document.createElement('div');
      etiketKatman.className = 'masa-etiketler';
      etiketKatman.setAttribute('aria-hidden', 'true');
      canvas.after(etiketKatman);
    }
    return etiketKatman;
  }
  function etiketYaz() {
    if (!etiketler.size && !isaretler.size) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (const e of [...etiketler.values(), ...isaretler]) {
      etiketV.set(e.x, 0.1, e.z).project(kamera);
      const icinde = etiketV.z < 1 && Math.abs(etiketV.x) <= 1.05 && Math.abs(etiketV.y) <= 1.05;
      e.el.hidden = !icinde;
      if (icinde) e.el.style.transform = `translate(${((etiketV.x + 1) / 2) * w}px, ${((1 - etiketV.y) / 2) * h}px) translate(-50%, -50%)`;
    }
  }

  const vurguMat = tut(new THREE.MeshBasicMaterial({ color: new THREE.Color(renkler.accent), transparent: true, opacity: 0.85, depthWrite: false }));
  const vurguMesh = new THREE.Mesh(kartGeo, vurguMat);
  vurguMesh.visible = false;
  vurguMesh.renderOrder = 2;
  scene.add(vurguMesh);

  // Masa: kumaş + çerçeve
  let baski = null;
  const kumasDoku = tut(new THREE.CanvasTexture(kumasDokusu(kumas)));
  kumasDoku.colorSpace = THREE.SRGBColorSpace;
  kumasDoku.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const masaMesh = new THREE.Mesh(tut(new THREE.PlaneGeometry(MASA.x * 2, MASA.z * 2).rotateX(-Math.PI / 2)),
    tut(new THREE.MeshBasicMaterial({ map: kumasDoku, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 })));
  scene.add(masaMesh);
  // Ahşap kenar: kumaşın kenarını hafifçe örten, yuvarlatılmış, kabarık çerçeve.
  const ahsapDoku = tut(ahsapDokusu());
  const kenarSekli = new THREE.Shape();
  const yol = (s, w, h, r) => {
    s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r);
    s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h);
    s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
  };
  yol(kenarSekli, MASA.x + 7, MASA.z + 7, 9);
  const delik = new THREE.Path();
  yol(delik, MASA.x - 0.4, MASA.z - 0.4, 3);
  kenarSekli.holes.push(delik);
  const kenarGeo = tut(new THREE.ExtrudeGeometry(kenarSekli, { depth: 1.2, bevelEnabled: true, bevelThickness: 0.7, bevelSize: 0.7, bevelSegments: 3, curveSegments: 10 }));
  kenarGeo.rotateX(-Math.PI / 2);
  const cerceve = new THREE.Mesh(kenarGeo, tut(new THREE.MeshLambertMaterial({ map: ahsapDoku })));
  cerceve.position.y = -0.9;
  scene.add(cerceve);
  const arkaDoku = tut(arkaPlanDokusu(koyu));
  scene.background = arkaDoku;

  // ---- Kamera ----
  let kamera = null;
  let duzKamera = false;
  const kamHedef = sinirla({ ...HAZIR.koltugum });
  const kamNow = { ...kamHedef, hedef: [...kamHedef.hedef] };
  let kamSure = 200;
  let kamIlk = true;
  let genislik = 1, yukseklik = 1;

  function kameraKur() {
    duzKamera = KALITELER[kaliteAd].duz;
    kamera = duzKamera
      ? new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1500)
      : new THREE.PerspectiveCamera(FOV, 1, 4, 1500);
    kameraBoyut();
  }
  function kameraBoyut() {
    const en = genislik / yukseklik;
    if (duzKamera) {
      const h = kamNow.uzaklik * Math.tan((FOV * DEG) / 2);
      kamera.left = -h * en; kamera.right = h * en; kamera.top = h; kamera.bottom = -h;
    } else {
      kamera.aspect = en;
    }
    kamera.updateProjectionMatrix();
  }
  function kameraKonum() {
    const e = kamNow.egim * DEG, y = kamNow.yon * DEG;
    const yatay = Math.cos(e) * kamNow.uzaklik;
    // yon=0: izleyici +z'de; kaydir() ile uyumlu: sağ = (cos y, sin y), ekran-aşağı = (-sin y, cos y)
    kamera.position.set(kamNow.hedef[0] - Math.sin(y) * yatay, Math.sin(e) * kamNow.uzaklik, kamNow.hedef[1] + Math.cos(y) * yatay);
    kamera.up.set(0, 1, 0);
    kamera.lookAt(kamNow.hedef[0], 0, kamNow.hedef[1]);
    kamera.updateMatrixWorld();
    if (duzKamera) kameraBoyut();
  }
  kameraKur();

  // ---- Parçalar ----
  const nesneler = new Map(); // id -> durum
  let sonMasa = [];
  let ilkGuncelleme = true;

  function yuzQuaternion(deger, aci) {
    const f = Math.max(0, ZAR_DEGER.indexOf(deger));
    const n = new THREE.Vector3(...ZAR_NORMAL[f]);
    const q = new THREE.Quaternion().setFromUnitVectors(n, new THREE.Vector3(0, 1, 0));
    return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (aci || 0) * DEG).multiply(q);
  }

  const dokular = new Map(); // resim -> { doku, oran, hazir, bekleyen }
  const dokuSayac = sayac(); // resim -> bu resmi kullanan tahta sayısı
  function resimDokusu(resim, bitince) {
    let d = dokular.get(resim);
    if (!d) {
      const url = resimUrl ? resimUrl(resim) : (resimGecerli(resim) ? '/' + resim : null);
      d = { doku: null, oran: 1, hazir: false, bekleyen: [] };
      dokular.set(resim, d);
      if (!url) d.hazir = true;
      else new THREE.TextureLoader().load(url, (t) => {
        if (yokEdildi || dokular.get(resim) !== d) { t.dispose(); return; } // geç geldi: kimse kullanmıyor
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        d.doku = t;
        d.oran = t.image && t.image.height ? t.image.width / t.image.height : 1;
        d.hazir = true;
        for (const f of d.bekleyen) f(d);
        d.bekleyen = [];
      }, undefined, () => { d.hazir = true; d.bekleyen = []; });
    }
    if (d.hazir) bitince(d); else d.bekleyen.push(bitince);
  }

  function tahtaKur(o) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x555555 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
    mesh.scale.set(TAHTA_B, 1, TAHTA_B);
    mesh.renderOrder = 0;
    scene.add(mesh);
    o.mesh = mesh;
    o.resim = o.b.resim || null;
    if (o.resim) {
      dokuSayac.al(o.resim);
      resimDokusu(o.resim, (d) => {
        if (o.mesh !== mesh || !d.doku) return;
        mat.map = d.doku; mat.color.set(0xffffff); mat.needsUpdate = true;
        const e = d.oran;
        mesh.scale.set(e >= 1 ? TAHTA_B : TAHTA_B * e, 1, e >= 1 ? TAHTA_B / e : TAHTA_B);
        istek();
      });
    }
  }
  function tahtaSil(o) {
    if (!o.mesh) return;
    scene.remove(o.mesh);
    o.mesh.geometry.dispose();
    o.mesh.material.dispose(); // doku paylaşımlı: malzeme onu serbest bırakmaz
    o.mesh = null;
    if (o.resim && dokuSayac.birak(o.resim)) {
      const d = dokular.get(o.resim);
      dokular.delete(o.resim); // yükleniyorsa onload bunu görüp dokuyu atar
      if (d && d.doku) d.doku.dispose();
    }
    o.resim = null;
  }

  function nesneYap(b, anlik) {
    const o = {
      id: b.id, tur: b.tur, b,
      k: [...b.konum], aci: b.aci || 0,
      an: null, kal: 0, kalHedef: 0, zar: null, kar: null, cev: null, yay: 0,
      q: b.tur === 'zar' ? yuzQuaternion(b.deger, b.aci) : null,
      mesh: null,
    };
    if (!anlik) o.an = { t0: performance.now(), sure: KAYMA_MS, k0: [b.konum[0], b.konum[1] + 4, b.konum[2]], k1: [...b.konum], a0: o.aci, a1: o.aci };
    if (b.tur === 'tahta') tahtaKur(o);
    return o;
  }

  function degistir(o, b) {
    const eski = o.b;
    const simdi = performance.now();
    o.b = b;
    o.tur = b.tur;
    const konumDegisti = eski.konum[0] !== b.konum[0] || eski.konum[1] !== b.konum[1] || eski.konum[2] !== b.konum[2];
    const aciDegisti = (eski.aci || 0) !== (b.aci || 0);
    if (konumDegisti || aciDegisti) {
      o.an = { t0: simdi, sure: KAYMA_MS, k0: [...o.k], k1: [...b.konum], a0: o.aci, a1: o.aci + aciFark(o.aci, b.aci || 0) };
    }
    if (b.tur === 'zar') {
      if ((b.atis || 0) > (eski.atis || 0)) {
        const eksen = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.6 + 0.2, Math.random() - 0.5).normalize();
        o.q = yuzQuaternion(b.deger, b.aci);
        o.zar = { t0: simdi, sure: YUVARLANMA_MS, eksen, tur: 3 + Math.random() * 2 };
      } else if (b.deger !== eski.deger || aciDegisti) {
        o.q = yuzQuaternion(b.deger, b.aci);
      }
    }
    if (b.tur === 'deste' && (b.karisma || 0) > (eski.karisma || 0)) o.kar = { t0: simdi, sure: KARISMA_MS };
    if ((b.tur === 'kart' || b.tur === 'deste') && !!b.acik !== !!eski.acik) {
      // Çevirme: önce eski yüz incelir, ortada yeni yüz görünür.
      o.cev = { t0: simdi, sure: CEVIRME_MS, kod: eski.acik ? (eski.tur === 'deste' ? eski.ust : eski.kod) || null : null, arka: eski.arka };
    }
    if (b.tur === 'tahta' && b.resim !== eski.resim) { tahtaSil(o); tahtaKur(o); }
  }

  // ---- Her kare: animasyonları ilerlet ----
  function ilerle(simdi, dt) {
    let canli = false;
    const kal = 1 - Math.exp(-dt / 0.05);
    for (const o of nesneler.values()) {
      if (o.an) {
        const p = Math.min(1, (simdi - o.an.t0) / o.an.sure);
        const e = ease(p);
        for (let i = 0; i < 3; i++) o.k[i] = lerp(o.an.k0[i], o.an.k1[i], e);
        o.aci = lerp(o.an.a0, o.an.a1, e);
        // Uzun kaymalarda parça hafif bir yay çizer (sürüklemenin küçük adımlarında yay yok).
        const mesafe = Math.hypot(o.an.k1[0] - o.an.k0[0], o.an.k1[2] - o.an.k0[2]);
        o.yay = mesafe > 4 ? Math.sin(p * Math.PI) * Math.min(3, mesafe * 0.05) : 0;
        if (p >= 1) { o.k = [...o.an.k1]; o.aci = o.an.a1; o.an = null; o.yay = 0; } else canli = true;
      }
      if (o.zar) {
        if ((simdi - o.zar.t0) / o.zar.sure >= 1) { o.zar = null; dalga(o, ZAR_B * 0.7, ZAR_B * 2.2); } else canli = true;
      }
      if (o.kar) {
        if ((simdi - o.kar.t0) / o.kar.sure >= 1) { o.kar = null; dalga(o, KART_W * 0.6, KART_W * 1.5, o.k[1] + 0.05); } else canli = true;
      }
      if (o.cev) {
        if ((simdi - o.cev.t0) / o.cev.sure >= 1) {
          o.cev = null;
          if (o.b.acik) dalga(o, KART_W * 0.55, KART_W * 1.2, o.k[1] + 0.05);
        } else canli = true;
      }
      if (o.kal !== o.kalHedef) {
        o.kal += (o.kalHedef - o.kal) * kal;
        if (Math.abs(o.kalHedef - o.kal) < 0.01) o.kal = o.kalHedef; else canli = true;
      }
    }
    // Süresi dolan işlem çerçeveleri (parçası hiç gelmemiş ya da silinmiş olanlar da) düşer.
    for (const [id, g] of gecici) { if (simdi - g.t0 >= DOKUNUS_MS) gecici.delete(id); else canli = true; }
    while (dalgalar.length && simdi - dalgalar[0].t0 >= dalgalar[0].sure) dalgalar.shift();
    if (dalgalar.length) canli = true;
    // kamera: üstel yumuşatma; süre ~ 4 zaman sabiti
    const tau = kamSure / 4000;
    const a = kamIlk ? 1 : 1 - Math.exp(-dt / tau);
    let bitti = true;
    const yak = (x, y) => { const v = lerp(x, y, a); if (Math.abs(v - y) > 0.01) bitti = false; return Math.abs(v - y) > 0.01 ? v : y; };
    kamNow.hedef = [yak(kamNow.hedef[0], kamHedef.hedef[0]), yak(kamNow.hedef[1], kamHedef.hedef[1])];
    kamNow.uzaklik = yak(kamNow.uzaklik, kamHedef.uzaklik);
    kamNow.egim = yak(kamNow.egim, kamHedef.egim);
    const yd = aciFark(kamNow.yon, kamHedef.yon);
    kamNow.yon = Math.abs(yd) * (1 - a) > 0.01 ? kamNow.yon + yd * a : kamHedef.yon;
    if (kamNow.yon !== kamHedef.yon) bitti = false;
    kamIlk = false;
    return canli || !bitti;
  }

  // ---- Örnekleri yaz ----
  const m4 = new THREE.Matrix4(), qa = new THREE.Quaternion(), qy = new THREE.Quaternion(), qs = new THREE.Quaternion();
  const pv = new THREE.Vector3(), sv = new THREE.Vector3(1, 1, 1);
  const yUstu = new THREE.Vector3(0, 1, 0);
  const renkTmp = new THREE.Color();
  const golgeVar = () => KALITELER[kaliteAd].golge;

  function konumY(o) { return o.k[1] + o.kal + o.yay; }
  function golgeYaz(o, n, en, boy, y) {
    qy.setFromAxisAngle(yUstu, o.aci * DEG);
    pv.set(o.k[0] + 0.6 + y * 0.55, 0.02, o.k[2] - 0.4 - y * 0.35);
    sv.set(en / KART_W, 1, boy / KART_H);
    m4.compose(pv, qy, sv);
    golgeler.setMatrixAt(n, m4);
    sv.set(1, 1, 1);
  }

  function karismaAn(o, simdi) {
    const p = Math.min(1, (simdi - o.kar.t0) / o.kar.sure);
    const q = (p * 2) % 1;
    const acil = Math.sin(q * Math.PI);
    return { q, acil, ayir: acil * KART_W * 0.5 };
  }

  // Oyuncu çerçevesi: kalıcı olan önce; yoksa son işlemin çerçevesi (sonunda içeri çekilerek kaybolur).
  let nck = 0, ncd = 0;
  function cerceveYaz(o, simdi) {
    let renk = kalici.get(o.id), guc = 1;
    if (!renk) {
      const g = gecici.get(o.id);
      if (!g) return;
      renk = g.renk;
      const kalan = DOKUNUS_MS - (simdi - g.t0);
      if (kalan <= 0) return;
      guc = Math.min(1, kalan / DOKUNUS_SON_MS);
    }
    const pay = CERCEVE * guc;
    const y = konumY(o);
    let w, h, yy, daire = false;
    const bicim = o.b.bicim || 'kart', taban = o.b.taban || 0;
    if ((o.tur === 'kart' || o.tur === 'deste') && bicim !== 'kart') {
      w = h = o.b.boy; daire = bicim !== 'kare'; yy = taban + o.kal + o.yay + 0.015;
    }
    else if (o.tur === 'kart') { w = KART_W; h = KART_H; yy = y - 0.02; }
    else if (o.tur === 'deste') { w = KART_W + (o.kar ? karismaAn(o, simdi).ayir * 2 : 0); h = KART_H; yy = o.kal + taban + 0.015; }
    else if (o.tur === 'figur') { const f = FIGUR[o.b.sekil] || FIGUR.piyon; w = h = f.r * 2; yy = y + 0.02; daire = true; }
    else if (o.tur === 'zar') { w = h = ZAR_B; yy = y - ZAR_B / 2 + 0.02; }
    else if (o.tur === 'pul') { w = h = PUL_R * 2; yy = y - PUL_Y / 2 + 0.02; daire = true; }
    else if (o.tur === 'tahta' && o.mesh) { w = o.mesh.scale.x; h = o.mesh.scale.z; yy = y - 0.005; }
    else return;
    qy.setFromAxisAngle(yUstu, o.aci * DEG);
    pv.set(o.k[0], Math.max(0.012, yy), o.k[2]);
    if (daire) {
      if (ncd >= KAPASITE) return;
      sv.set(w / 2 + pay, 1, h / 2 + pay);
      m4.compose(pv, qy, sv);
      cerceveDaire.setMatrixAt(ncd, m4);
      cerceveDaire.setColorAt(ncd++, renk);
    } else {
      if (nck >= KAPASITE) return;
      sv.set((w + pay * 2) / KART_W, 1, (h + pay * 2) / KART_H);
      m4.compose(pv, qy, sv);
      cerceveKare.setMatrixAt(nck, m4);
      cerceveKare.setColorAt(nck++, renk);
    }
    sv.set(1, 1, 1);
  }

  function yaz(simdi) {
    let np = 0, nz = 0, ng = 0;
    for (const Y of Object.values(yuzler)) Y.n = 0;
    for (const G of Object.values(govdeler)) G.n = 0;
    for (const F of Object.values(figurler)) F.n = 0;
    const K = yuzler.kart, GK = govdeler.kutu;
    // Gövde örneği: biçimin gövdesine, verilen genişlik/yükseklik/derinlik ve renkle.
    function govde(bicim, x, ust, z, en, boy, derin, renk) {
      const G = bicim === 'altigen' ? govdeler.altigen : bicim === 'yuvarlak' ? govdeler.yuvarlak : GK;
      if (G.n >= KAPASITE) return;
      sv.set(en, Math.max(0.05, boy), derin);
      pv.set(x, ust, z);
      m4.compose(pv, qy, sv);
      G.mesh.setMatrixAt(G.n, m4);
      G.mesh.setColorAt(G.n++, renk);
      sv.set(1, 1, 1);
    }
    // Karıştırılan deste: iki yarıya ayrılır, aradan kartlar ortaya uçar, yarılar yeniden birleşir (iki tur).
    function karismaYaz(o, simdi) {
      const { q, acil, ayir } = karismaAn(o, simdi);
      const yukseklik = Math.max(0.1, o.k[1]);
      const yarim = Math.max(0.05, yukseklik / 2);
      const a = o.aci * DEG, ca = Math.cos(a), sa = Math.sin(a);
      const kart = (dx, yy, aci) => {
        if (K.n >= KAPASITE) return;
        qy.setFromAxisAngle(yUstu, aci * DEG);
        pv.set(o.k[0] + dx * ca, yy, o.k[2] - dx * sa);
        m4.compose(pv, qy, sv);
        kartlar.setMatrixAt(K.n, m4);
        uvKoy(K, K.n, null, o.b.arka);
        K.n++;
      };
      for (const yan of [-1, 1]) {
        const dx = yan * ayir, aci = o.aci + yan * 8 * acil, ust = o.kal + yarim;
        kart(dx, ust, aci);
        qy.setFromAxisAngle(yUstu, aci * DEG);
        govde('kart', o.k[0] + dx * ca, ust - 0.01, o.k[2] - dx * sa, KART_W, yarim, KART_H, renkTmp.setHex(GOVDE_RENK.kart));
      }
      // Ayrılmış yarılardan ortaya uçan kartlar (sırayla sol/sağ).
      for (let i = 0; i < 4; i++) {
        const t = (q - 0.15 - i * 0.12) / 0.3;
        if (t <= 0 || t >= 1) continue;
        const yan = i % 2 ? 1 : -1;
        kart(yan * ayir * (1 - ease(t)), o.kal + yarim + 0.05 + Math.sin(t * Math.PI) * 1.8, o.aci + yan * 8 * (1 - t));
      }
      if (golgeVar() && ng < KAPASITE) golgeYaz(o, ng++, KART_W + ayir * 2, KART_H, yarim);
    }
    nck = 0; ncd = 0;
    for (const o of nesneler.values()) {
      const b = o.b, y = konumY(o);
      if (kalici.size || gecici.size) cerceveYaz(o, simdi);
      if (o.tur === 'deste' && o.kar && (b.bicim || 'kart') === 'kart') { karismaYaz(o, simdi); continue; }
      if (o.tur === 'kart' || o.tur === 'deste') {
        const bicim = b.bicim || 'kart';
        const Y = yuzler[bicim] || K;
        if (Y.n >= KAPASITE) continue;
        let kod = null, arka = b.arka, en = 1, kalk = 0;
        if (o.tur === 'deste') kod = b.acik ? (b.ust || null) : null;
        else kod = b.acik ? b.kod : null;
        if (o.cev) {
          // Kart uzun ekseni çevresinde döner gibi incelir; ilk yarıda eski yüz, sonra yeni yüz.
          const p = Math.min(1, (simdi - o.cev.t0) / o.cev.sure);
          en = Math.max(0.04, Math.abs(Math.cos(p * Math.PI)));
          kalk = Math.sin(p * Math.PI) * 2.2;
          if (p < 0.5) { kod = o.cev.kod; arka = o.cev.arka; }
        }
        qy.setFromAxisAngle(yUstu, o.aci * DEG);
        pv.set(o.k[0], y + kalk + (bicim === 'kart' ? 0 : 0.004), o.k[2]);
        const boy = bicim === 'kart' ? 1 : b.boy;
        sv.set(en * boy, 1, boy);
        m4.compose(pv, qy, sv);
        Y.mesh.setMatrixAt(Y.n, m4);
        uvKoy(Y, Y.n, kod, kod ? null : arka);
        Y.n++;
        sv.set(1, 1, 1);
        // Gövde: deste yığını; karo ve jeton tek başına da kalın (kart ince, gövdesiz).
        if (o.tur === 'deste' || bicim !== 'kart') {
          const yukseklik = y - o.kal - o.yay - (b.taban || 0);
          if (bicim === 'yuvarlak') renkTmp.set(yuzRengi(kod, arka)).multiplyScalar(0.72);
          else renkTmp.setHex(GOVDE_RENK[bicim] ?? GOVDE_RENK.kart);
          if (bicim === 'kart') govde('kart', o.k[0], y + kalk - 0.01, o.k[2], KART_W * en, yukseklik, KART_H, renkTmp);
          else govde(bicim, o.k[0], y + kalk - 0.002, o.k[2], b.boy * en, yukseklik, b.boy, renkTmp);
        }
        if (golgeVar() && ng < KAPASITE) golgeYaz(o, ng++, bicim === 'kart' ? KART_W : b.boy, bicim === 'kart' ? KART_H : b.boy, y);
      } else if (o.tur === 'figur') {
        const f = FIGUR[b.sekil] || FIGUR.piyon;
        const F = figurler[b.sekil] || figurler.piyon;
        if (F.n >= KAPASITE) continue;
        qy.setFromAxisAngle(yUstu, o.aci * DEG);
        pv.set(o.k[0], y, o.k[2]);
        m4.compose(pv, qy, sv);
        F.mesh.setMatrixAt(F.n, m4);
        renkTmp.setHex(FIGUR_RENK[b.renk] ?? 0xffffff);
        F.mesh.setColorAt(F.n++, renkTmp);
        if (golgeVar() && ng < KAPASITE) golgeYaz(o, ng++, f.r * 1.9, f.r * 1.9, y + f.h * 0.5);
      } else if (o.tur === 'pul') {
        if (np >= KAPASITE) continue;
        pv.set(o.k[0], y, o.k[2]);
        qy.setFromAxisAngle(yUstu, o.aci * DEG);
        m4.compose(pv, qy, sv);
        pullar.setMatrixAt(np, m4);
        renkTmp.setHex(PUL_RENK[(b.renk | 0) & 7] ?? 0xffffff);
        pullar.setColorAt(np, renkTmp);
        pv.y = y + PUL_Y / 2 + 0.015;
        m4.compose(pv, qy, sv);
        pulUstleri.setMatrixAt(np, m4);
        np++;
        if (golgeVar() && ng < KAPASITE) golgeYaz(o, ng++, PUL_R * 1.8, PUL_R * 1.8, y);
      } else if (o.tur === 'zar') {
        if (nz >= KAPASITE) continue;
        let yy = y;
        qa.copy(o.q);
        if (o.zar) {
          const p = Math.min(1, (simdi - o.zar.t0) / o.zar.sure);
          qs.setFromAxisAngle(o.zar.eksen, (1 - ease(p)) * o.zar.tur * Math.PI * 2);
          qa.premultiply(qs);
          yy += Math.abs(Math.sin(p * Math.PI * 2.5)) * 6 * Math.pow(1 - p, 1.4); // azalan sekmeler
        }
        pv.set(o.k[0], yy, o.k[2]);
        m4.compose(pv, qa, sv);
        zarlar.setMatrixAt(nz, m4);
        nz++;
        if (golgeVar() && ng < KAPASITE) golgeYaz(o, ng++, ZAR_B * 1.1, ZAR_B * 1.1, yy);
      } else if (o.tur === 'tahta' && o.mesh) {
        o.mesh.position.set(o.k[0], y, o.k[2]);
        o.mesh.rotation.y = o.aci * DEG;
      }
    }
    const goster = (mesh, n) => {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    };
    for (const Y of Object.values(yuzler)) { goster(Y.mesh, Y.n); Y.uv.needsUpdate = true; }
    for (const G of Object.values(govdeler)) { goster(G.mesh, G.n); if (G.mesh.instanceColor) G.mesh.instanceColor.needsUpdate = true; }
    for (const F of Object.values(figurler)) { goster(F.mesh, F.n); if (F.mesh.instanceColor) F.mesh.instanceColor.needsUpdate = true; }
    // Yeni bir setin kartı göründüyse (ya da ilk set kartı) atlas yeniden çizilir; uv'ler bir sonraki karede yazılır.
    if (setGerekli && (!setDoku || setDokuSurum !== setSurum())) { setDokuYenile(); istek(); }
    setGerekli = false;
    goster(pullar, np); if (pullar.instanceColor) pullar.instanceColor.needsUpdate = true;
    goster(pulUstleri, np);
    let ndl = 0;
    for (const d of dalgalar) {
      const p = Math.min(1, (simdi - d.t0) / d.sure);
      const r = lerp(d.r0, d.r1, ease(p));
      pv.set(d.x, d.y, d.z);
      sv.set(r, 1, r);
      m4.compose(pv, qa.identity(), sv);
      dalgaMesh.setMatrixAt(ndl, m4);
      renkTmp.copy(d.renk).multiplyScalar(0.9 * Math.pow(1 - p, 1.5));
      dalgaMesh.setColorAt(ndl++, renkTmp);
    }
    sv.set(1, 1, 1);
    goster(dalgaMesh, ndl); dalgaMesh.instanceColor.needsUpdate = true;
    goster(zarlar, nz);
    goster(golgeler, golgeVar() ? ng : 0);
    goster(cerceveKare, nck); if (cerceveKare.instanceColor) cerceveKare.instanceColor.needsUpdate = true;
    goster(cerceveDaire, ncd); if (cerceveDaire.instanceColor) cerceveDaire.instanceColor.needsUpdate = true;
  }

  function vurguYaz() {
    const o = vurguId ? nesneler.get(vurguId) : null;
    if (!o || o.tur === 'tahta') { vurguMesh.visible = false; return; }
    let w = KART_W, h = KART_H;
    if (o.tur === 'pul') { w = h = PUL_R * 2; } else if (o.tur === 'zar') { w = h = ZAR_B * 1.2; }
    else if (o.tur === 'figur') { w = h = (FIGUR[o.b.sekil] || FIGUR.piyon).r * 2.2; }
    else if ((o.b.bicim || 'kart') !== 'kart') { w = h = o.b.boy; }
    vurguMesh.visible = true;
    vurguMesh.position.set(o.k[0], (o.b.taban || 0) + 0.03, o.k[2]);
    vurguMesh.rotation.y = o.aci * DEG;
    vurguMesh.scale.set((w + 1.4) / KART_W, 1, (h + 1.4) / KART_H);
  }

  // ---- İstek üzerine çizim ----
  let vurguId = null;
  let bekliyor = false;
  let yokEdildi = false;
  let gorunur = true;
  let sonZaman = 0;
  let kareMs = 0;
  const kareler = [];
  let olcumIsinma = 0, olcumKare = 0, olcumToplam = 0, olcumSon = 0;

  function istek() {
    if (bekliyor || yokEdildi) return;
    bekliyor = true;
    requestAnimationFrame(kare);
  }

  function kare(simdi) {
    bekliyor = false;
    if (yokEdildi) return;
    if (!gorunur || document.hidden) { sonZaman = 0; olcumSon = 0; olcumIsinma = 0; olcumKare = 0; olcumToplam = 0; return; }
    const dt = sonZaman ? Math.min(0.1, (simdi - sonZaman) / 1000) : 0.016;
    sonZaman = simdi;
    const canli = ilerle(simdi, dt);
    kameraKonum();
    yaz(simdi);
    vurguYaz();
    etiketYaz();
    const t0 = performance.now();
    renderer.render(scene, kamera);
    kareMs = performance.now() - t0;
    kareler.push(simdi);
    while (kareler.length && simdi - kareler[0] > 1000) kareler.shift();

    let devam = canli;
    if (otomatik) {
      // 30 kare ölçümü: ardışık kareler arası ortalama
      // ilk 3 kare (shader derleme takılması) sayılmaz
      olcumIsinma++;
      if (olcumSon && olcumIsinma > 3) { olcumToplam += simdi - olcumSon; olcumKare++; }
      olcumSon = simdi;
      if (olcumKare >= 30) {
        otomatik = false;
        const secim = olcumToplam / olcumKare > 20 ? 'dusuk' : 'orta';
        try { localStorage.setItem('masa-kalite', secim); } catch (e) { /* yok say */ }
        if (secim !== kaliteAd) kaliteUygula(secim);
      } else {
        devam = true;
      }
    }
    if (devam) istek(); else sonZaman = 0;
  }

  // ---- Boyut ----
  let oran = KALITELER[kaliteAd].oran;
  function boyutla() {
    const r = canvas.getBoundingClientRect();
    genislik = Math.max(1, Math.round(r.width));
    yukseklik = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, oran));
    renderer.setSize(genislik, yukseklik, false);
    kameraBoyut();
    istek();
  }
  function kaliteUygula(ad) {
    kaliteAd = ad;
    oran = KALITELER[ad].oran;
    const duz = KALITELER[ad].duz;
    if (duz !== duzKamera) { kameraKur(); }
    boyutla();
  }

  let boyutGozlemci = null, gorunurluk = null;
  if (typeof ResizeObserver !== 'undefined') { boyutGozlemci = new ResizeObserver(() => boyutla()); boyutGozlemci.observe(canvas); }
  else window.addEventListener('resize', boyutla);
  if (typeof IntersectionObserver !== 'undefined') {
    gorunurluk = new IntersectionObserver((l) => {
      const son = l[l.length - 1];
      gorunur = !!son && son.isIntersecting;
      if (gorunur) istek();
    });
    gorunurluk.observe(canvas);
  }
  const gorunurlukOlay = () => { if (!document.hidden) { sonZaman = 0; istek(); } };
  document.addEventListener('visibilitychange', gorunurlukOlay);

  // ---- Bağlam kaybı ----
  const kayip = (e) => { e.preventDefault(); };
  const geri = () => {
    // Sahne son guncelle verisiyle yeniden kurulur.
    for (const o of nesneler.values()) tahtaSil(o);
    nesneler.clear();
    atlasDoku.needsUpdate = true; zarDoku.needsUpdate = true; kumasDoku.needsUpdate = true;
    ahsapDoku.needsUpdate = true; arkaDoku.needsUpdate = true; pulUstDoku.needsUpdate = true;
    if (setDoku) setDoku.needsUpdate = true;
    setDokuSurum = -1; // yeni bağlamda atlas yeniden çizilsin
    dalgalar.length = 0;
    for (const d of dokular.values()) if (d.doku) d.doku.needsUpdate = true;
    const son = sonMasa;
    sonMasa = [];
    ilkGuncelleme = true;
    cizim.guncelle({ masa: son, set: baski });
  };
  canvas.addEventListener('webglcontextlost', kayip);
  canvas.addEventListener('webglcontextrestored', geri);

  // ---- Işın testi ----
  const isinci = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function isinYarisi(ex, ey) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ex - r.left) / r.width) * 2 - 1, -(((ey - r.top) / r.height) * 2 - 1));
    kameraKonum();
    isinci.setFromCamera(ndc, kamera);
    return isinci.ray;
  }
  function duzlemNoktasi(ray, y) {
    const dy = ray.direction.y;
    if (Math.abs(dy) < 1e-6) return null;
    const t = (y - ray.origin.y) / dy;
    if (t < 0) return null;
    return [ray.origin.x + ray.direction.x * t, ray.origin.z + ray.direction.z * t, t];
  }

  const cizim = {
    guncelle({ masa, set = null } = {}) {
      if (baski !== set) {
        baski = set;
        kumasDokusu(kumas, set, kumasDoku.image);
        kumasDoku.needsUpdate = true;
      }
      const liste = Array.isArray(masa) ? masa : [];
      sonMasa = liste;
      const eskiListe = [...nesneler.values()].map((o) => o.b);
      const f = fark(eskiListe, liste);
      for (const id of f.silinen) {
        const o = nesneler.get(id);
        if (o) { tahtaSil(o); nesneler.delete(id); }
        if (vurguId === id) vurguId = null;
      }
      for (const b of f.eklenen) nesneler.set(b.id, nesneYap(b, ilkGuncelleme));
      for (const b of f.degisen) {
        const o = nesneler.get(b.id);
        if (!o) continue;
        if (o.b.tur !== b.tur) { tahtaSil(o); nesneler.set(b.id, nesneYap(b, true)); } else degistir(o, b);
      }
      ilkGuncelleme = false;
      istek();
    },

    kamera(k) {
      const s = sinirla(k || {});
      const hazir = Object.values(HAZIR).some((h) => {
        const z = sinirla(h);
        return Math.abs(z.hedef[0] - s.hedef[0]) < 0.01 && Math.abs(z.hedef[1] - s.hedef[1]) < 0.01
          && Math.abs(z.uzaklik - s.uzaklik) < 0.01 && Math.abs(z.egim - s.egim) < 0.01 && Math.abs(z.yon - s.yon) < 0.01;
      });
      kamSure = hazir ? 350 : 200;
      kamHedef.hedef = s.hedef; kamHedef.uzaklik = s.uzaklik; kamHedef.egim = s.egim; kamHedef.yon = s.yon;
      istek();
    },

    // Ekran (istemci) koordinatından masa üstü parça ve masa noktası; `haric` kimlikli parça (elimdeki) atlanır.
    isin(ekranX, ekranY, haric) {
      const ray = isinYarisi(ekranX, ekranY);
      let enIyi = null, enY = -Infinity;
      for (const o of nesneler.values()) {
        if (haric !== undefined && o.id === haric) continue;
        let ust, yarimW, yarimH, daire = false;
        const y = konumY(o);
        const bicim = o.b.bicim || 'kart';
        if ((o.tur === 'kart' || o.tur === 'deste') && bicim !== 'kart') {
          ust = y; yarimW = yarimH = bicim === 'altigen' ? o.b.boy * 0.47 : o.b.boy / 2; daire = bicim !== 'kare';
        }
        else if (o.tur === 'kart' || o.tur === 'deste') { ust = y; yarimW = KART_W / 2; yarimH = KART_H / 2; }
        else if (o.tur === 'figur') {
          const f = FIGUR[o.b.sekil] || FIGUR.piyon;
          ust = y + f.h * 0.55;
          if (o.b.sekil === 'yol') { yarimW = 2.3; yarimH = 0.7; } else { yarimW = yarimH = f.r * 1.15; daire = true; }
        }
        else if (o.tur === 'pul') { ust = y + PUL_Y / 2; yarimW = yarimH = PUL_R; daire = true; }
        else if (o.tur === 'zar') { ust = y + ZAR_B / 2; yarimW = yarimH = ZAR_B * 0.8; }
        else if (o.tur === 'tahta' && o.mesh) { ust = y; yarimW = o.mesh.scale.x / 2; yarimH = o.mesh.scale.z / 2; }
        else continue;
        const p = duzlemNoktasi(ray, ust);
        if (!p) continue;
        const dx = p[0] - o.k[0], dz = p[1] - o.k[2];
        const a = o.aci * DEG, c = Math.cos(a), s = Math.sin(a);
        const lx = dx * c - dz * s, lz = dx * s + dz * c;
        const icinde = daire ? lx * lx + lz * lz <= yarimW * yarimW : Math.abs(lx) <= yarimW && Math.abs(lz) <= yarimH;
        if (icinde && ust >= enY) { enY = ust; enIyi = o.id; }
      }
      const m = duzlemNoktasi(ray, 0);
      return { id: enIyi, masa: m ? [m[0], m[1]] : null };
    },

    // Kalıcı oyuncu çerçeveleri: Map<id, css renk>; verilen küme öncekinin yerine geçer.
    cerceveler(harita) {
      kalici.clear();
      for (const [id, renk] of harita || []) kalici.set(id, renkOku(renk, '#ffffff'));
      istek();
    },

    // Masa üstü etiketler: [{ anahtar, ad, adet, renk, x, z }]; verilen liste öncekinin yerine geçer.
    etiketler(liste) {
      const l = Array.isArray(liste) ? liste : [];
      if (!etiketKatman && l.length) katmanAl();
      const gorulen = new Set();
      for (const o of l) {
        if (!o || typeof o.anahtar !== 'string' || !Number.isFinite(o.x) || !Number.isFinite(o.z)) continue;
        gorulen.add(o.anahtar);
        let e = etiketler.get(o.anahtar);
        if (!e) {
          const el = document.createElement('div');
          el.className = 'masa-etiket';
          const ad = document.createElement('span');
          ad.className = 'masa-etiket-ad';
          const adet = document.createElement('span');
          adet.className = 'masa-etiket-adet';
          el.append(ad, adet);
          etiketKatman.append(el);
          e = { el, ad, adet, x: 0, z: 0 };
          etiketler.set(o.anahtar, e);
        }
        e.x = o.x; e.z = o.z;
        if (e.ad.textContent !== String(o.ad)) e.ad.textContent = String(o.ad);
        if (e.adet.textContent !== String(o.adet)) e.adet.textContent = String(o.adet);
        e.el.style.setProperty('--oyuncu', o.renk || 'var(--text)');
      }
      for (const [k, e] of etiketler) if (!gorulen.has(k)) { e.el.remove(); etiketler.delete(k); }
      istek();
    },

    // İşaret (ping): masa noktasında `renk`te halka; ad verilirse (başkasının işareti) halkanın altında yazar.
    isaret(x, z, renk, ad) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      const el = document.createElement('div');
      el.className = 'masa-isaret';
      el.style.setProperty('--oyuncu', renk || '#ffffff');
      el.append(document.createElement('span'), document.createElement('span'));
      if (typeof ad === 'string' && ad) {
        const et = document.createElement('em');
        et.textContent = ad;
        et.translate = false;
        el.append(et);
      }
      katmanAl().append(el);
      const o = { el, x, z, sayac: 0 };
      o.sayac = setTimeout(() => { el.remove(); isaretler.delete(o); }, ISARET_MS);
      isaretler.add(o);
      istek();
    },

    // Son işlem: bu parçalar kısa süre `renk` çerçevesiyle görünür.
    dokun(idler, renk) {
      if (!Array.isArray(idler) || !renk) return;
      const c = renkOku(renk, '#ffffff'), t0 = performance.now();
      for (const id of idler) if (typeof id === 'string') gecici.set(id, { renk: c, t0 });
      istek();
    },

    vurgula(id) {
      const yeni = id && nesneler.has(id) ? id : null;
      if (yeni === vurguId) return;
      vurguId = yeni;
      istek();
    },

    kaldir(id, acik) {
      const o = nesneler.get(id);
      if (!o) return;
      o.kalHedef = acik ? KALDIRMA : 0;
      istek();
    },

    kalite(k) {
      if (!KALITELER[k]) return;
      otomatik = false;
      try { localStorage.setItem('masa-kalite', k); } catch (e) { /* yok say */ }
      kaliteUygula(k);
    },

    // Masa noktasının (x, y yükseklik, z) ekran konumu (clientX/clientY); geliştirici konsolu ve tarayıcı denemeleri için.
    ekranda(x, z, y = 0.1) {
      const v = new THREE.Vector3(x, y, z).project(kamera);
      const r = canvas.getBoundingClientRect();
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
    },

    olcum() {
      const simdi = performance.now();
      while (kareler.length && simdi - kareler[0] > 1000) kareler.shift();
      return { cagri: renderer.info.render.calls, kareMs, son1snKare: kareler.length, doku: renderer.info.memory.textures };
    },

    yokEt() {
      yokEdildi = true;
      if (boyutGozlemci) boyutGozlemci.disconnect(); else window.removeEventListener('resize', boyutla);
      if (gorunurluk) gorunurluk.disconnect();
      document.removeEventListener('visibilitychange', gorunurlukOlay);
      canvas.removeEventListener('webglcontextlost', kayip);
      canvas.removeEventListener('webglcontextrestored', geri);
      for (const o of nesneler.values()) tahtaSil(o);
      nesneler.clear();
      for (const o of isaretler) clearTimeout(o.sayac);
      isaretler.clear();
      if (etiketKatman) etiketKatman.remove();
      etiketler.clear();
      for (const d of dokular.values()) if (d.doku) d.doku.dispose();
      for (const k of kaynaklar) if (k && k.dispose) k.dispose();
      for (const m of [...Object.values(yuzler).map((Y) => Y.mesh), ...Object.values(govdeler).map((G) => G.mesh), ...Object.values(figurler).map((F) => F.mesh), pullar, pulUstleri, zarlar, golgeler, cerceveKare, cerceveDaire, dalgaMesh]) m.dispose();
      if (setDoku) setDoku.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };

  kaliteUygula(kaliteAd);
  kameraKonum();
  return cizim;
}
