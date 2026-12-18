// Kart yüzü/arka yüz doku atlası. uv() saftır (Node'da test edilir); atlas() yalnız tarayıcıda çağrılır.
// Set kartları (setler.mjs) ikinci atlastadır: setAtlas(); yuzUv() hangi atlas ve hücre olduğunu söyler.
import { resimCiz } from './sanat.mjs';
import { setArkasi, setBicim, setDili, setHucresi, setHucreSayisi, setHucreleri, setKarti } from './setler.mjs';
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
// Hücreler kart oranında (250 : 349); genişlik 2048, yükseklik satır sayısına göre (en çok 4096). Biçimli kartlar
// (kare/altıgen karo, yuvarlak jeton) hücrenin üstündeki 250 x 250 karede çizilir; uv kutuları o kareyi gösterir.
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
  const kare = setBicim(kod, arka).bicim !== 'kart';
  const alt = kare ? sy * o.hh + o.hw : (sy + 1) * o.hh; // biçimli: hücrenin üstündeki kare
  return { atlas: 1, uv: [sx / o.sutun + ku, 1 - alt / o.h + kv, (sx + 1) / o.sutun - ku, 1 - (sy * o.hh) / o.h - kv] };
}

// Uzun ad yazısını sığdırır (yazı tipi küçülür).
function sigdir(g, metin, x, y, en, boy, kalin = true) {
  let b = boy;
  do { g.font = `${kalin ? 'bold ' : ''}${b}px sans-serif`; b -= 2; } while (b > 12 && g.measureText(metin).width > en);
  g.fillText(metin, x, y);
}

// Metni sözcük sözcük satırlara böler; en çok `satir` satıra sığana kadar yazı küçülür. Ortalanmış yazar.
function metinYaz(g, metin, x, y, en, boy, satir) {
  const sozler = String(metin || '').split(/\s+/).filter(Boolean);
  if (!sozler.length) return;
  let b = boy, satirlar;
  for (;;) {
    g.font = `${b}px sans-serif`;
    satirlar = [];
    let s = '';
    for (const w of sozler) {
      const d = s ? s + ' ' + w : w;
      if (g.measureText(d).width > en && s) { satirlar.push(s); s = w; } else s = d;
    }
    if (s) satirlar.push(s);
    if (satirlar.length <= satir || b <= 11) break;
    b -= 1;
  }
  const ara = b * 1.18;
  const y0 = y - ((satirlar.length - 1) * ara) / 2;
  satirlar.forEach((l, i) => g.fillText(l, x, y0 + i * ara));
}

function altigenYol(g, cx, cy, r) {
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (90 + i * 60); // sivri tepe: köşe yukarıda
    const x = cx + Math.cos(a) * r, y = cy - Math.sin(a) * r;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.closePath();
}

// Biçimin kırpma yolu (250 x 250 kare içinde).
function bicimYolu(g, bicim) {
  if (bicim === 'altigen') altigenYol(g, KW / 2, KW / 2, KW / 2 - 1);
  else if (bicim === 'yuvarlak') { g.beginPath(); g.arc(KW / 2, KW / 2, KW / 2 - 1, 0, Math.PI * 2); }
  else yuvarlak(g, 1, 1, KW - 2, KW - 2, 16);
}

function rozet(g, x, y, r, renk, metin, yazi = '#2a2010') {
  g.fillStyle = renk;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.35)'; g.stroke();
  g.fillStyle = yazi;
  sigdir(g, String(metin), x, y + 1, r * 1.6, r * 1.15);
}

// Sıra köy baskısındaki soldan sağa, yukarıdan aşağıya 24 hücreyi izler.
const KOY = ['degirmen', 'hizar', 'arilik', 'firin', 'ambar', 'cesme', 'kopru', 'kule', 'han', 'bagevi', 'okul', 'konak',
  'oduncu', 'tasci', 'arici', 'coban', 'tuccar', 'asci', 'ozan', 'kahya', 'gezgin', 'usta', 'degirmenci', 'bekci'];
// Sipariş kartlarının hedefi, aynı adı taşıyan arazinin çizimiyle gösterilir.
const HEDEFLER = ['baskent', 'pazar', 'vaha', 'tuzla', 'ocak', 'orman', 'bag', 'ova'];

function zenginKartCiz(g, c) {
  const tehlike = c.arka === 'bm-tehlike';
  if (c.arka === 'yk-koy') {
    fon(g, c.renk, KOY.indexOf(c.id.slice(5)), 230, 'koy');
  } else if (c.arka === 'kr-siparis') {
    const hedef = HEDEFLER.find((k) => setKarti('kr-' + k)?.ad === c.ad);
    fon(g, c.renk, ARAZI['kr-' + hedef], 230, 'karo');
  } else fon(g, c.renk, tehlike ? 15 : ROL[c.id], 230, 'rol');
  g.fillStyle = '#fff1d2';
  g.fillRect(0, 218, KW, KH - 218);
  g.fillStyle = c.renk || '#10131c';
  g.fillRect(0, 0, KW, 46);
  g.fillStyle = '#fff9ea';
  if (c.alt) sigdir(g, c.alt.toLocaleUpperCase(setDili()), c.puan ? 101 : 125, 29, 152, 22);
  if (c.puan !== undefined) rozet(g, KW - 42, 40, 25, '#ffda78', c.puan);
  if (c.ust) {
    g.fillStyle = '#10131ce8';
    yuvarlak(g, 16, 134, KW - 32, 36, 12);
    g.fill();
    g.fillStyle = '#fff';
    sigdir(g, c.ust, 125, 154, KW - 44, 26, false);
  }
  if (tehlike && c.simge) {
    g.font = '58px sans-serif';
    g.fillText(c.simge, 125, 117);
  }
  g.fillStyle = '#fff9ea';
  sigdir(g, c.ad || '', 125, 195, KW - 36, 33);
  g.fillStyle = '#24201a';
  metinYaz(g, c.metin, 125, 278, KW - 38, 21, 5);
  cerceve(g, KH);
}

// Mağara karosu: kaya zemin, açık kenarlara giden geçitler (kenar: üst, sağ, alt, sol için '1'/'0'), ortada oda.
function magaraCiz(g, c) {
  g.fillStyle = '#0c1c32';
  g.fillRect(0, 0, KW, KW);
  g.globalAlpha = 0.48;
  resimCiz(g, 2, 0, 0, KW, KW);
  g.globalAlpha = 0.18;
  for (let i = 0; i < 90; i++) {
    const x = (i * 97) % KW, y = (i * 53 + (i % 7) * 31) % KW;
    g.fillStyle = i % 2 ? '#5a4a3a' : '#0d0a08';
    g.beginPath(); g.arc(x, y, 4 + (i % 5) * 3, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  const k = String(c.kenar || '0000');
  const m = KW / 2, w = 84;
  g.fillStyle = '#2a808c';
  if (k[0] === '1') g.fillRect(m - w / 2, 0, w, m);
  if (k[1] === '1') g.fillRect(m, m - w / 2, m, w);
  if (k[2] === '1') g.fillRect(m - w / 2, m, w, m);
  if (k[3] === '1') g.fillRect(0, m - w / 2, m, w);
  g.beginPath(); g.arc(m, m, 66, 0, Math.PI * 2); g.fill();
  // Geçit ağızları: kenarda açık renk şerit (karolar birleşirken eşleşme kolay görünsün).
  g.fillStyle = '#a2fbf0';
  if (k[0] === '1') g.fillRect(m - w / 2, 0, w, 6);
  if (k[1] === '1') g.fillRect(KW - 6, m - w / 2, 6, w);
  if (k[2] === '1') g.fillRect(m - w / 2, KW - 6, w, 6);
  if (k[3] === '1') g.fillRect(0, m - w / 2, 6, w);
  g.strokeStyle = 'rgba(0,0,0,.5)';
  g.lineWidth = 4;
  g.strokeRect(2, 2, KW - 4, KW - 4);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (c.simge) { g.font = '58px sans-serif'; g.fillText(c.simge, m, m - 14); }
  g.fillStyle = '#0e1a29ed';
  yuvarlak(g, 40, c.simge ? 150 : 104, KW - 80, c.metin ? 58 : 34, 10);
  g.fill();
  g.fillStyle = '#f4e6c8';
  sigdir(g, c.ad || '', m, c.simge ? 167 : 121, KW - 96, 22);
  if (c.metin) { g.fillStyle = '#a2fbf0'; metinYaz(g, c.metin, m, c.simge ? 192 : 146, KW - 92, 15, 2); }
}

// Görseller çeviriden bağımsız kimliklere bağlı. Rol ve yer aynı sahneyi paylaşır.
const ARAZI = {
  'kr-orman': 0, 'kr-ocak': 1, 'kr-ova': 2, 'kr-bag': 10, 'kr-tuzla': 11, 'kr-vaha': 12, 'kr-pazar': 7, 'kr-baskent': 13,
  'yk-e-orman': 0, 'yk-e-ocak': 1, 'yk-e-tarla': 2, 'yk-e-kovan': 3, 'yk-e-muhtar': 4, 'yk-e-dere': 5,
  'yk-e-kahve': 6, 'yk-e-pazar': 7, 'yk-e-senlik': 8, 'yk-e-usta': 9,
  'yk-m-ilk': 15, 'yk-m-yaz': 2, 'yk-m-son': 10, 'yk-m-kis': 14,
};
const YERLER = ['hastane', 'okul', 'uzay', 'korsan', 'sahil', 'restoran', 'sinema', 'hayvanat', 'kayak', 'ucak',
  'banka', 'sirk', 'denizalti', 'karakol', 'dugun', 'kutuphane', 'hamam', 'pazar', 'stadyum', 'tren'];
const ROL = {
  'kv-koylu': 0, 'kv-vampir': 1, 'kv-doktor': 2, 'kv-gozcu': 3,
  'mc-sadik': 4, 'mc-hain': 5, 'mc-lider': 6, 'ay-yabanci': 7,
  'bm-r-rehber': 8, 'bm-r-hekim': 9, 'bm-r-dalgic': 10, 'bm-r-kazici': 11, 'bm-r-isikci': 12, 'bm-r-avci': 13,
};
const SET_KAPAK = { mc: 3, kv: 4, ay: 5, bm: 2, yk: 1, kr: 0, rs: 6 };

function fon(g, renk, i, boy, tur) {
  g.fillStyle = renk || '#34354c';
  g.fillRect(0, 0, KW, boy);
  resimCiz(g, i, 0, 0, KW, boy, tur);
  const golge = g.createLinearGradient(0, 0, 0, boy);
  golge.addColorStop(0, '#0d101844');
  golge.addColorStop(0.38, '#0d101800');
  golge.addColorStop(0.78, '#0d1018eb');
  golge.addColorStop(1, '#0a0e16');
  g.fillStyle = golge;
  g.fillRect(0, 0, KW, boy);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
}

function serit(g, metin, renk, y = 33) {
  if (!metin) return;
  g.fillStyle = renk;
  yuvarlak(g, 32, y - 18, KW - 64, 36, 18);
  g.fill();
  g.fillStyle = '#fffdf1';
  sigdir(g, metin.toLocaleUpperCase(setDili()), KW / 2, y + 1, KW - 78, 20);
}

function cerceve(g, boy, renk = '#ffdf97') {
  g.lineWidth = 4;
  g.strokeStyle = renk;
  yuvarlak(g, 8, 8, KW - 16, boy - 16, 13);
  g.stroke();
}

// Açık eylem ve mevsim karoları. Kısa metinlerde daha büyük punto.
function kareCiz(g, c) {
  if (c.kenar) return magaraCiz(g, c);
  fon(g, c.renk, ARAZI[c.id], KW, 'karo');
  serit(g, c.alt, '#15212ad9');
  g.fillStyle = '#fff9e9';
  sigdir(g, c.ad || '', 125, 144, 216, 34);
  g.fillStyle = '#fff0ce';
  metinYaz(g, c.metin, 125, 201, 213, 23, 3);
  cerceve(g, KW, '#fff0cd');
}

function altigenCiz(g, c) {
  g.save();
  altigenYol(g, 125, 125, 125);
  g.clip();
  fon(g, c.renk, ARAZI[c.id], KW, 'karo');
  g.fillStyle = '#fffbef';
  sigdir(g, c.ad || '', 125, 150, 180, 34);
  g.fillStyle = '#ffdc88';
  if (c.alt) sigdir(g, c.alt, 125, 182, 146, 23);
  g.strokeStyle = '#ffde91';
  g.lineWidth = 6;
  altigenYol(g, 125, 125, 115);
  g.stroke();
  g.restore();
}

function yuvarlakCiz(g, c) {
  const m = KW / 2;
  const kagit = c.yazi || '#fffbe7';
  g.fillStyle = c.renk || '#555';
  g.beginPath(); g.arc(m, m, m, 0, Math.PI * 2); g.fill();
  for (const [r, kalinlik] of [[114, 10], [95, 3]]) {
    g.strokeStyle = kagit;
    g.lineWidth = kalinlik;
    g.beginPath(); g.arc(m, m, r, 0, Math.PI * 2); g.stroke();
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = kagit;
  g.font = 'bold 144px sans-serif';
  g.fillText(c.deger ?? c.simge ?? '', m, m + 8, 172);
}

function setYuzCiz(g, c) {
  if (c.__bicim === 'kare') return kareCiz(g, c);
  if (c.__bicim === 'altigen') return altigenCiz(g, c);
  if (c.__bicim === 'yuvarlak') return yuvarlakCiz(g, c);
  if (c.metin !== undefined || c.ust !== undefined || c.puan !== undefined) return zenginKartCiz(g, c);
  if (c.deger !== undefined) {
    g.fillStyle = c.renk;
    g.fillRect(0, 0, KW, KH);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.strokeStyle = '#ffffff30';
    for (let i = 0; i < 8; i++) {
      g.beginPath();
      g.ellipse(125, 175, 76 + i * 15, 115 + i * 16, 0.56, 0, 2 * Math.PI);
      g.stroke();
    }
    g.fillStyle = '#fff7df';
    g.beginPath(); g.arc(125, 175, 89, 0, 2 * Math.PI); g.fill();
    g.fillStyle = c.renk;
    sigdir(g, String(c.deger), 125, 182, 144, 148);
    for (let i = 0; i < 2; i++) {
      g.fillStyle = '#fff7df';
      sigdir(g, String(c.deger), 49, 49, 60, 48);
      g.translate(KW, KH); g.rotate(Math.PI);
    }
    cerceve(g, KH, '#fff7df');
    return;
  }
  const yer = YERLER.indexOf(c.id.replace(/^ay-(r-)?/, ''));
  const rol = ROL[c.id];
  const resimli = yer >= 0 || rol !== undefined;
  fon(g, c.renk, yer >= 0 ? yer : rol, KH, yer >= 0 ? 'yer' : 'rol');
  serit(g, c.alt, '#10131cdb');
  if (!resimli && c.simge) {
    g.font = '108px sans-serif';
    g.fillStyle = '#fff7da';
    g.fillText(c.simge, 125, 164);
  }
  g.fillStyle = '#fff7e3';
  sigdir(g, c.ad || '', 125, 287, KW - 34, 44);
  cerceve(g, KH);
}

function setArkaCiz(g, a) {
  const bicim = a.bicim || 'kart';
  const boy = bicim === 'kart' ? KH : KW;
  g.save();
  if (bicim !== 'kart') { bicimYolu(g, bicim); g.clip(); }
  if (bicim === 'yuvarlak') {
    yuvarlakCiz(g, { renk: a.renk, deger: a.yazi || '✦', yazi: a.vurgu });
    g.restore();
    return;
  }
  const tehlike = a.id === 'bm-tehlike';
  fon(g, a.renk, tehlike ? 15 : SET_KAPAK[a.id.split('-')[0]], boy, tehlike ? 'rol' : 'kapak');
  g.strokeStyle = a.vurgu;
  g.lineWidth = 6;
  if (bicim === 'altigen') { altigenYol(g, 125, 125, 116); g.stroke(); }
  else cerceve(g, boy, a.vurgu);
  if (a.yazi) {
    g.fillStyle = a.renk;
    g.fillRect(0, boy * .61, KW, 62);
    g.fillStyle = '#ffedae';
    sigdir(g, a.yazi, 125, boy * .61 + 32, bicim === 'altigen' ? 132 : 206, 41);
  }
  g.restore();
}

// Hücre çizimi: kart için biçim bilgisi eklenir (setYuzCiz biçimi okur).
function hucreCiz(g, h) {
  if (h.kart) setYuzCiz(g, { ...h.kart, __bicim: h.bicim });
  else setArkaCiz(g, h.arka);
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
    hucreCiz(g, h);
    g.restore();
  });
  return c;
}

// Yakından bakış: kartın (kapalıysa arka yüzünün) büyük, keskin çizimi. Biçimli kart kare tuvaldedir.
// renkler: iskambil için atlas() ile aynı { accent, surface, text }. Bilinmeyen kart: null.
export function yuzResmi(kod, arka, { olcek = 2.4, renkler = {} } = {}) {
  const { bicim } = setBicim(kod, arka);
  const c = document.createElement('canvas');
  c.width = Math.round(KW * olcek);
  c.height = Math.round((bicim === 'kart' ? KH : KW) * olcek);
  const g = c.getContext('2d');
  g.scale(olcek, olcek);
  if (kod && kod.k !== undefined) {
    const kart = setKarti(kod.k);
    if (!kart) return null;
    setYuzCiz(g, { ...kart, __bicim: bicim });
  } else if (!kod && arka && setArkasi(arka)) {
    setArkaCiz(g, setArkasi(arka));
  } else {
    const yedek = { accent: '#8B9CFF', surface: '#16181E', text: '#E8E9ED' };
    const r0 = { ...yedek, ...renkler };
    const r = { kagit: '#f6f3ea', murekkep: '#1d2027', kirmizi: '#c23a3a', ince: r0.accent, vurgu: r0.accent, arka: r0.surface };
    if (kod) yuzCiz(g, kod, r); else arkaCiz(g, r);
  }
  return c;
}
