// Kart yüzü/arka yüz doku atlası. uv() saftır (Node'da test edilir); atlas() yalnız tarayıcıda çağrılır.
// Set kartları (setler.mjs) ikinci atlastadır: setAtlas(); yuzUv() hangi atlas ve hücre olduğunu söyler.
import { setHucresi, setHucreSayisi, setHucreleri } from './setler.mjs';
// Düzen: 8 sütun x 7 satır = 56 hücre; 0 = arka yüz, 1-2 = joker, 3..54 = S, H, D, C x 2..14.
export const ATLAS = 2048;
export const SUTUN = 8;
export const SATIR = 7;
const TAKIMLAR = ['S', 'H', 'D', 'C'];
const KENAR = 4 / ATLAS; // hücre kenarında doku sızmasına karşı iç pay

function hucre(kod) {
  if (!kod) return 0;
  if (kod.j === 1 || kod.j === 2) return kod.j;
  const t = TAKIMLAR.indexOf(kod.s);
  if (t < 0 || !Number.isInteger(kod.r) || kod.r < 2 || kod.r > 14) return 0;
  return 3 + t * 13 + (kod.r - 2);
}

// kod | null (arka yüz) -> [u0, v0, u1, v1]; v yukarı doğru artar (canvas üstten başlar, flipY).
export function uv(kod) {
  const i = hucre(kod);
  const sx = i % SUTUN, sy = Math.floor(i / SUTUN);
  return [
    sx / SUTUN + KENAR,
    1 - (sy + 1) / SATIR + KENAR,
    (sx + 1) / SUTUN - KENAR,
    1 - sy / SATIR - KENAR,
  ];
}

const DEGER = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const SIMGE = { S: '♠', H: '♥', D: '♦', C: '♣' };
// Mantıksal kart çizim alanı (oran 6.3 : 8.8); hücreye ölçeklenir.
const KW = 250, KH = 349;

function yuvarlak(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function yuzCiz(g, kod, r) {
  g.fillStyle = r.kagit;
  g.fillRect(0, 0, KW, KH);
  g.strokeStyle = r.ince;
  g.lineWidth = 3;
  yuvarlak(g, 12, 12, KW - 24, KH - 24, 14);
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (kod.j) {
    g.fillStyle = kod.j === 1 ? r.vurgu : r.murekkep;
    g.font = 'bold 150px sans-serif';
    g.fillText('★', KW / 2, KH / 2 - 10);
    g.font = 'bold 30px sans-serif';
    g.fillText('JOKER', KW / 2, KH - 52);
    g.fillText('J', 38, 50);
    return;
  }
  const renk = kod.s === 'H' || kod.s === 'D' ? r.kirmizi : r.murekkep;
  const deger = DEGER[kod.r] || String(kod.r);
  g.fillStyle = renk;
  g.font = 'bold 150px sans-serif';
  g.fillText(SIMGE[kod.s], KW / 2, KH / 2 + 34);
  g.font = (deger.length > 1 ? 'bold 56px' : 'bold 66px') + ' sans-serif';
  g.fillText(deger, 52, 58);
  g.font = '40px sans-serif';
  g.fillText(SIMGE[kod.s], 52, 112);
  // sağ alt köşe: 180 derece döndürülmüş aynısı
  g.save();
  g.translate(KW, KH);
  g.rotate(Math.PI);
  g.font = (deger.length > 1 ? 'bold 56px' : 'bold 66px') + ' sans-serif';
  g.fillText(deger, 52, 58);
  g.font = '40px sans-serif';
  g.fillText(SIMGE[kod.s], 52, 112);
  g.restore();
}

function arkaCiz(g, r) {
  g.fillStyle = r.arka;
  g.fillRect(0, 0, KW, KH);
  g.strokeStyle = r.vurgu;
  g.lineWidth = 5;
  yuvarlak(g, 16, 16, KW - 32, KH - 32, 16);
  g.stroke();
  // sade eşkenar dörtgen deseni
  g.globalAlpha = 0.5;
  g.lineWidth = 2;
  g.beginPath();
  const adim = 36;
  for (let i = -KH; i < KW + KH; i += adim) {
    g.moveTo(i, 28); g.lineTo(i + KH, KH + 28);
    g.moveTo(i, KH - 28); g.lineTo(i + KH, -28);
  }
  g.save();
  yuvarlak(g, 28, 28, KW - 56, KH - 56, 10);
  g.clip();
  g.stroke();
  g.restore();
  g.globalAlpha = 1;
  g.fillStyle = r.vurgu;
  g.beginPath();
  g.moveTo(KW / 2, KH / 2 - 44); g.lineTo(KW / 2 + 32, KH / 2); g.lineTo(KW / 2, KH / 2 + 44); g.lineTo(KW / 2 - 32, KH / 2);
  g.closePath();
  g.fill();
}

// renkler: { accent, surface, text } (CSS değişkenlerinden okunmuş renk metinleri).
export function atlas(renkler = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = ATLAS;
  const g = c.getContext('2d');
  const yedek = { accent: '#8B9CFF', surface: '#16181E', text: '#E8E9ED' };
  const r0 = { ...yedek, ...renkler };
  const r = {
    kagit: '#f6f3ea',
    murekkep: '#1d2027',
    kirmizi: '#c23a3a',
    ince: r0.accent,
    vurgu: r0.accent,
    arka: r0.surface,
  };
  const hw = ATLAS / SUTUN, hh = ATLAS / SATIR;
  const kodlar = [null, { j: 1 }, { j: 2 }];
  for (const s of TAKIMLAR) for (let n = 2; n <= 14; n++) kodlar.push({ r: n, s });
  kodlar.forEach((kod, i) => {
    g.save();
    g.translate((i % SUTUN) * hw, Math.floor(i / SUTUN) * hh);
    g.beginPath();
    g.rect(0, 0, hw, hh);
    g.clip();
    g.scale(hw / KW, hh / KH);
    if (kod) yuzCiz(g, kod, r); else arkaCiz(g, r);
    g.restore();
  });
  return c;
}

// ---- Set kartları atlası ----
// Hücreler kart oranında (250 : 349); genişlik 2048, yükseklik satır sayısına göre (en çok 4096).
export function setAtlasOlcu(n = setHucreSayisi()) {
  let sutun = 8;
  const hh = (s) => Math.floor((ATLAS / s) * (KH / KW));
  while (Math.ceil(Math.max(1, n) / sutun) * hh(sutun) > 4096) sutun++;
  const satir = Math.max(1, Math.ceil(Math.max(1, n) / sutun));
  return { sutun, satir, hw: ATLAS / sutun, hh: hh(sutun), w: ATLAS, h: satir * hh(sutun) };
}

// Kartın atlası ve uv kutusu: { atlas: 0 | 1, uv: [u0, v0, u1, v1] }. Set kartı (kod.k) ya da kapalı set kartı (arka)
// set atlasındadır; bilinmeyen set kartı iskambil arka yüzüne düşer.
export function yuzUv(kod, arka) {
  const i = setHucresi({ kod, arka });
  if (i < 0) return { atlas: 0, uv: uv(kod && kod.k === undefined ? kod : null) };
  const o = setAtlasOlcu();
  const sx = i % o.sutun, sy = Math.floor(i / o.sutun);
  const ku = 4 / o.w, kv = 4 / o.h;
  return { atlas: 1, uv: [sx / o.sutun + ku, 1 - ((sy + 1) * o.hh) / o.h + kv, (sx + 1) / o.sutun - ku, 1 - (sy * o.hh) / o.h - kv] };
}

// Uzun ad yazısını sığdırır (yazı tipi küçülür).
function sigdir(g, metin, x, y, en, boy) {
  let b = boy;
  do { g.font = `bold ${b}px sans-serif`; b -= 2; } while (b > 14 && g.measureText(metin).width > en);
  g.fillText(metin, x, y);
}

function setYuzCiz(g, c) {
  const yazi = c.yazi || '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (c.deger !== undefined) {
    // Sayı kartı: kağıt zemin, renkli kenar, ortada büyük sayı, köşelerde küçük sayı.
    g.fillStyle = '#f6f3ea';
    g.fillRect(0, 0, KW, KH);
    g.strokeStyle = c.renk;
    g.lineWidth = 14;
    yuvarlak(g, 14, 14, KW - 28, KH - 28, 16);
    g.stroke();
    g.fillStyle = c.renk;
    yuvarlak(g, 46, 74, KW - 92, KH - 148, 60);
    g.fill();
    g.fillStyle = '#ffffff';
    g.font = 'bold 120px sans-serif';
    g.fillText(c.deger, KW / 2, KH / 2 + 6);
    g.fillStyle = c.renk;
    g.font = 'bold 44px sans-serif';
    g.fillText(c.deger, 46, 48);
    g.save();
    g.translate(KW, KH);
    g.rotate(Math.PI);
    g.fillText(c.deger, 46, 48);
    g.restore();
    return;
  }
  g.fillStyle = c.renk || '#444';
  g.fillRect(0, 0, KW, KH);
  g.strokeStyle = 'rgba(255,255,255,.55)';
  g.lineWidth = 4;
  yuvarlak(g, 14, 14, KW - 28, KH - 28, 14);
  g.stroke();
  g.fillStyle = yazi;
  if (c.alt) {
    g.globalAlpha = 0.8;
    g.font = 'bold 24px sans-serif';
    g.fillText(c.alt.toLocaleUpperCase('tr'), KW / 2, 46);
    g.globalAlpha = 1;
  }
  if (c.simge) {
    g.font = '118px sans-serif';
    g.fillText(c.simge, KW / 2, KH / 2 - 6);
    // Köşe simgesi: elde kartlar üst üste binince görünen sol şeritte kart tanınsın.
    g.font = '40px sans-serif';
    g.fillText(c.simge, 44, 92);
  }
  sigdir(g, c.ad || '', KW / 2, KH - 56, KW - 40, 40);
}

function setArkaCiz(g, a) {
  arkaCiz(g, { arka: a.renk || '#222', vurgu: a.vurgu || '#ccc' });
  if (a.yazi) {
    g.fillStyle = a.renk || '#222';
    yuvarlak(g, 40, KH / 2 + 62, KW - 80, 48, 12);
    g.fill();
    g.fillStyle = a.vurgu || '#ccc';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    sigdir(g, a.yazi, KW / 2, KH / 2 + 87, KW - 100, 30);
  }
}

export function setAtlas() {
  const hucreler = setHucreleri();
  const o = setAtlasOlcu(hucreler.length);
  const c = document.createElement('canvas');
  c.width = o.w;
  c.height = o.h;
  const g = c.getContext('2d');
  hucreler.forEach((h, i) => {
    g.save();
    g.translate((i % o.sutun) * o.hw, Math.floor(i / o.sutun) * o.hh);
    g.beginPath();
    g.rect(0, 0, o.hw, o.hh);
    g.clip();
    g.scale(o.hw / KW, o.hh / KH);
    if (h.kart) setYuzCiz(g, h.kart); else setArkaCiz(g, h.arka);
    g.restore();
  });
  return c;
}
