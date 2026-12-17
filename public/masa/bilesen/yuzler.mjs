// Kart yüzü/arka yüz doku atlası. uv() saftır (Node'da test edilir); atlas() yalnız tarayıcıda çağrılır.
// Set kartları (setler.mjs) ikinci atlastadır: setAtlas(); yuzUv() hangi atlas ve hücre olduğunu söyler.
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

// Metinli kart (bedel, puan, etki): üstte tür, solda bedel, sağda puan, ortada simge ve ad, altta etki paneli.
function zenginKartCiz(g, c) {
  const yazi = c.yazi || '#ffffff';
  g.fillStyle = c.renk || '#444';
  g.fillRect(0, 0, KW, KH);
  g.strokeStyle = 'rgba(255,255,255,.5)';
  g.lineWidth = 4;
  yuvarlak(g, 12, 12, KW - 24, KH - 24, 14);
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = yazi;
  if (c.alt) {
    g.globalAlpha = 0.8;
    sigdir(g, c.alt.toLocaleUpperCase(setDili()), KW / 2, 36, 130, 20);
    g.globalAlpha = 1;
  }
  if (c.puan !== undefined) rozet(g, KW - 44, 44, 25, '#f0c75e', c.puan);
  if (c.ust) {
    g.fillStyle = 'rgba(0,0,0,.32)';
    yuvarlak(g, 26, 58, KW - 52, 40, 12);
    g.fill();
    g.fillStyle = yazi;
    sigdir(g, c.ust, KW / 2, 79, KW - 64, 26, false);
  }
  if (c.simge) {
    g.font = '70px sans-serif';
    g.fillText(c.simge, KW / 2, c.ust ? 142 : 120);
  }
  g.fillStyle = yazi;
  sigdir(g, c.ad || '', KW / 2, c.ust ? 196 : 180, KW - 44, 32);
  if (c.metin) {
    g.fillStyle = 'rgba(250,246,236,.92)';
    yuvarlak(g, 22, 218, KW - 44, KH - 240, 12);
    g.fill();
    g.fillStyle = '#24201a';
    metinYaz(g, c.metin, KW / 2, 218 + (KH - 240) / 2, KW - 64, 20, 4);
  }
}

// Mağara karosu: kaya zemin, açık kenarlara giden geçitler (kenar: üst, sağ, alt, sol için '1'/'0'), ortada oda.
function magaraCiz(g, c) {
  g.fillStyle = '#231d18';
  g.fillRect(0, 0, KW, KW);
  g.globalAlpha = 0.18;
  for (let i = 0; i < 90; i++) {
    const x = (i * 97) % KW, y = (i * 53 + (i % 7) * 31) % KW;
    g.fillStyle = i % 2 ? '#5a4a3a' : '#0d0a08';
    g.beginPath(); g.arc(x, y, 4 + (i % 5) * 3, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  const k = String(c.kenar || '0000');
  const m = KW / 2, w = 84;
  g.fillStyle = c.renk || '#5d4c3b';
  if (k[0] === '1') g.fillRect(m - w / 2, 0, w, m);
  if (k[1] === '1') g.fillRect(m, m - w / 2, m, w);
  if (k[2] === '1') g.fillRect(m - w / 2, m, w, m);
  if (k[3] === '1') g.fillRect(0, m - w / 2, m, w);
  g.beginPath(); g.arc(m, m, 66, 0, Math.PI * 2); g.fill();
  // Geçit ağızları: kenarda açık renk şerit (karolar birleşirken eşleşme kolay görünsün).
  g.fillStyle = '#e8c98a';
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
  g.fillStyle = 'rgba(20,16,12,.78)';
  yuvarlak(g, 40, c.simge ? 150 : 104, KW - 80, c.metin ? 58 : 34, 10);
  g.fill();
  g.fillStyle = '#f4e6c8';
  sigdir(g, c.ad || '', m, c.simge ? 167 : 121, KW - 96, 22);
  if (c.metin) { g.fillStyle = '#e8c98a'; metinYaz(g, c.metin, m, c.simge ? 192 : 146, KW - 92, 15, 2); }
}

// Kare karo (eylem/mevsim): renkli zemin, üstte tür, simge, ad, altta etki.
function kareCiz(g, c) {
  if (c.kenar) return magaraCiz(g, c);
  const yazi = c.yazi || '#ffffff';
  g.fillStyle = c.renk || '#444';
  g.fillRect(0, 0, KW, KW);
  g.strokeStyle = 'rgba(255,255,255,.45)';
  g.lineWidth = 4;
  yuvarlak(g, 10, 10, KW - 20, KW - 20, 14);
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = yazi;
  if (c.alt) { g.globalAlpha = 0.85; sigdir(g, c.alt.toLocaleUpperCase(setDili()), KW / 2, 30, KW - 50, 18); g.globalAlpha = 1; }
  if (c.simge) { g.font = '56px sans-serif'; g.fillText(c.simge, KW / 2, 82); }
  sigdir(g, c.ad || '', KW / 2, 136, KW - 40, 30);
  if (c.metin) {
    g.fillStyle = 'rgba(0,0,0,.28)';
    yuvarlak(g, 18, 158, KW - 36, 76, 10);
    g.fill();
    g.fillStyle = yazi;
    metinYaz(g, c.metin, KW / 2, 196, KW - 50, 20, 3);
  }
}

function altigenCiz(g, c) {
  const m = KW / 2;
  g.save();
  altigenYol(g, m, m, m - 1);
  g.clip();
  g.fillStyle = c.renk || '#555';
  g.fillRect(0, 0, KW, KW);
  // Hafif doku: rastgele benekler (deterministik).
  g.globalAlpha = 0.14;
  for (let i = 0; i < 70; i++) {
    g.fillStyle = i % 2 ? '#ffffff' : '#000000';
    g.beginPath(); g.arc((i * 89) % KW, (i * 61 + (i % 5) * 23) % KW, 3 + (i % 4) * 2, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,.55)';
  g.lineWidth = 5;
  altigenYol(g, m, m, m - 8);
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (c.simge) { g.font = '66px sans-serif'; g.fillText(c.simge, m, 92); }
  g.fillStyle = c.yazi || '#ffffff';
  g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 4;
  sigdir(g, c.ad || '', m, 156, 170, 26);
  if (c.alt) { g.globalAlpha = 0.9; sigdir(g, c.alt, m, 186, 150, 19, false); g.globalAlpha = 1; }
  g.shadowBlur = 0;
}

function yuvarlakCiz(g, c) {
  const m = KW / 2;
  g.fillStyle = c.renk || '#555';
  g.beginPath(); g.arc(m, m, m - 1, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.6)';
  g.lineWidth = 8;
  g.beginPath(); g.arc(m, m, m - 16, 0, Math.PI * 2); g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = c.yazi || '#ffffff';
  if (c.deger !== undefined) {
    g.font = 'bold 130px sans-serif';
    g.fillText(String(c.deger), m, m + 6);
    if (c.simge) { g.font = '40px sans-serif'; g.fillText(c.simge, m, 52); }
  } else if (c.simge) {
    g.font = '118px sans-serif';
    g.fillText(c.simge, m, m + 6);
  }
}

function setYuzCiz(g, c) {
  if (c.__bicim === 'kare') return kareCiz(g, c);
  if (c.__bicim === 'altigen') return altigenCiz(g, c);
  if (c.__bicim === 'yuvarlak') return yuvarlakCiz(g, c);
  if (c.metin !== undefined || c.ust !== undefined || c.puan !== undefined) return zenginKartCiz(g, c);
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
    g.fillText(c.alt.toLocaleUpperCase(setDili()), KW / 2, 46);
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
  const bicim = a.bicim && a.bicim !== 'kart' ? a.bicim : null;
  if (!bicim) {
    arkaCiz(g, { arka: a.renk || '#222', vurgu: a.vurgu || '#ccc' });
  } else {
    g.save();
    bicimYolu(g, bicim);
    g.clip();
    g.fillStyle = a.renk || '#222';
    g.fillRect(0, 0, KW, KW);
    g.strokeStyle = a.vurgu || '#ccc';
    g.globalAlpha = 0.35;
    g.lineWidth = 2;
    g.beginPath();
    for (let i = -KW; i < KW * 2; i += 28) { g.moveTo(i, 0); g.lineTo(i + KW, KW); }
    g.stroke();
    g.globalAlpha = 1;
    g.restore();
    g.strokeStyle = a.vurgu || '#ccc';
    g.lineWidth = 7;
    if (bicim === 'altigen') altigenYol(g, KW / 2, KW / 2, KW / 2 - 12);
    else if (bicim === 'yuvarlak') { g.beginPath(); g.arc(KW / 2, KW / 2, KW / 2 - 14, 0, Math.PI * 2); }
    else yuvarlak(g, 12, 12, KW - 24, KW - 24, 12);
    g.stroke();
  }
  if (a.yazi) {
    const y = bicim ? KW / 2 : KH / 2 + 87;
    g.fillStyle = a.renk || '#222';
    yuvarlak(g, 40, y - 25, KW - 80, 50, 12);
    g.fill();
    g.fillStyle = a.vurgu || '#ccc';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    sigdir(g, a.yazi, KW / 2, y, KW - 100, bicim === 'yuvarlak' ? 40 : 30);
  }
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
