// Serbest ve kurallı masa sahnelerinin ortak yardımcıları (saf).
import { MASA } from '../kamera.mjs';

export const KART_Y = 0.05;
const ARALIK = 3; // yelpazede kartlar arası

// i. koltuğun yeri; i=0 alt kenar [0, MASA.z + 8], açı derece.
export function koltukYeri(i, n) {
  const a = (2 * Math.PI * i) / n;
  return { x: Math.sin(a) * (MASA.x + 8), z: Math.cos(a) * (MASA.z + 8), aci: (a * 180) / Math.PI };
}

// ben oyuncuysa başa alınır, oyun sırası dönerek korunur; değilse liste olduğu gibi (kopya).
export function oturmaSirasi(oyuncular, ben) {
  const k = oyuncular.indexOf(ben);
  if (k < 0) return oyuncular.slice();
  return oyuncular.slice(k).concat(oyuncular.slice(0, k));
}

// Koltuktaki kapalı kart yelpazesi.
export function kapaliEl(ad, adet, yer) {
  const { x, z, aci } = yer;
  const r = (aci * Math.PI) / 180;
  const tx = Math.cos(r), tz = -Math.sin(r); // koltuğun yelpaze doğrultusu
  const kartlar = [];
  for (let i = 0; i < adet; i++) {
    const o = (i - (adet - 1) / 2) * ARALIK;
    kartlar.push({ id: `el:${ad}:${i}`, tur: 'kart', kod: null, acik: false, konum: [x + tx * o, KART_Y + i * 0.01, z + tz * o], aci, sahip: ad });
  }
  return kartlar;
}
