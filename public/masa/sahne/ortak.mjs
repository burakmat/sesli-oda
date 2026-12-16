// Serbest ve kurallı masa sahnelerinin ortak yardımcıları (saf).
import { MASA } from '../kamera.mjs';

export const KART_Y = 0.05;
const ARALIK = 3; // yelpazede kartlar arası
const KART = { W: 6.3, H: 8.8 }; // kart ölçüsü (cizim.mjs KART_W/KART_H ile aynı)
// Koltuk halkasının yarıçapları: masa kenarının biraz dışı. Kurallı sahneler dar (dikey) ekranda daha dar halka alır.
export const HALKA = { x: MASA.x + 8, z: MASA.z + 8 };
const halkaAl = (h) => ({
  x: Number.isFinite(h?.x) && h.x > 0 ? h.x : HALKA.x,
  z: Number.isFinite(h?.z) && h.z > 0 ? h.z : HALKA.z,
});
// Pişti destesinin ortadan uzaklığı halka genişliğiyle orantılı (varsayılan halkada 30).
export const desteX = (halka) => Math.round(halkaAl(halka).x * 0.28);

// i. koltuğun yeri; i=0 alt kenar [0, halka.z], açı derece.
export function koltukYeri(i, n, halka = HALKA) {
  const r = halkaAl(halka);
  const a = (2 * Math.PI * i) / n;
  return { x: Math.sin(a) * r.x, z: Math.cos(a) * r.z, aci: (a * 180) / Math.PI };
}

// Kurallı oyunun kamera çerçevesi için masa noktaları (saf): her koltuğun en dolu (elBoyu kartlık) yelpazesinin köşeleri,
// koltukların alınan yığınları (yer/2) ve orta (deste, yığın, el). El küçüldükçe değişmez. benOyuncu: alt koltuğun eli
// istakada, masada yalnız yığını var (yelpazesi çerçeveye girmez).
export function cerceveNoktalari(n, { halka = HALKA, elBoyu = 13, benOyuncu = false, pay = 2 } = {}) {
  const r = halkaAl(halka);
  const noktalar = [];
  const kare = (x, z, yx, yz) => noktalar.push([x - yx, z - yz], [x + yx, z - yz], [x - yx, z + yz], [x + yx, z + yz]);
  for (let i = 0; i < n; i++) {
    const yer = koltukYeri(i, n, r);
    const h = KART.H / 2 + pay;
    kare(yer.x / 2, yer.z / 2, h, h);
    if (i === 0 && benOyuncu) continue;
    const aci = (yer.aci * Math.PI) / 180;
    const tx = Math.cos(aci), tz = -Math.sin(aci); // yelpaze doğrultusu (kapaliEl ile aynı)
    const rx = Math.sin(aci), rz = Math.cos(aci);  // koltuktan dışarı
    const uzun = ((Math.max(1, elBoyu) - 1) / 2) * ARALIK + KART.W / 2 + pay;
    for (const a of [-1, 1]) for (const b of [-1, 1]) noktalar.push([yer.x + tx * uzun * a + rx * h * b, yer.z + tz * uzun * a + rz * h * b]);
  }
  kare(0, 0, desteX(r) + KART.W / 2 + pay, KART.H / 2 + pay);
  return noktalar;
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
