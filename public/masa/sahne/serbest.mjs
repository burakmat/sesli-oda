// Serbest masa sahne yerleşimi (saf): sunucu görünümü -> çizilecek SahneBilesen listeleri.
import { MASA } from '../kamera.mjs';
import { setSirasi } from '../bilesen/setler.mjs';

const SIRA_RENK = { S: 0, H: 1, D: 2, C: 3 };
const YUKSEK = { tahta: 0.01, kart: 0.05, pul: 0.4, zar: 1.6 }; // zar: cizim.mjs ZAR_B / 2
const ARALIK = 3; // yelpazede kartlar arası

// Elde: iskambil (takım, değer), joker, sonra set kartları (veri sırasıyla).
function elSirasi(a, b) {
  const ka = a.kod.k !== undefined, kb = b.kod.k !== undefined;
  if (ka || kb) return ka && kb ? setSirasi(a.kod.k) - setSirasi(b.kod.k) : ka ? 1 : -1;
  const ja = !!a.kod.j, jb = !!b.kod.j;
  if (ja || jb) return ja === jb ? 0 : ja ? 1 : -1;
  return (SIRA_RENK[a.kod.s] ?? 9) - (SIRA_RENK[b.kod.s] ?? 9) || a.kod.r - b.kod.r;
}

// Koltuklar: ben alt kenarda [0, MASA.z + 8]; diğerleri oturanlar sırasıyla eşit açıyla.
function koltuklar(ben, oturanlar) {
  const adlar = [ben];
  for (const a of oturanlar || []) if (!adlar.includes(a)) adlar.push(a);
  return { adlar, koltuk(ad) {
    let i = adlar.indexOf(ad);
    if (i < 0) { adlar.push(ad); i = adlar.length - 1; }
    return i;
  } };
}

function koltukYeri(i, n) {
  const a = (2 * Math.PI * i) / n;
  return { x: Math.sin(a) * (MASA.x + 8), z: Math.cos(a) * (MASA.z + 8), aci: (a * 180) / Math.PI };
}

export function layout(durum, { ben, oturanlar = [] } = {}) {
  const liste = Array.isArray(durum) ? durum : (durum && durum.bilesenler) || [];
  const masa = [], elim = [];
  const eller = new Map(); // sahip -> adet
  const elArkalari = new Map(); // sahip -> { arka: sayı } (set kartlarının arka yüzleri)
  for (const b of liste) {
    if (b.tur === 'el') {
      eller.set(b.sahip, (eller.get(b.sahip) || 0) + (b.adet | 0));
      if (b.arkalar && typeof b.arkalar === 'object') elArkalari.set(b.sahip, b.arkalar);
      continue;
    }
    if (b.tur === 'kart' && b.sahip) {
      if (b.sahip === ben && b.kod) elim.push({ id: b.id, tur: 'kart', kod: b.kod, acik: true, konum: [0, YUKSEK.kart, 0], aci: 0, sahip: b.sahip });
      else eller.set(b.sahip, (eller.get(b.sahip) || 0) + 1);
      continue;
    }
    const s = { id: b.id, tur: b.tur, kod: b.kod ?? null, acik: !!b.acik, konum: [b.x || 0, 0, b.z || 0], aci: b.aci || 0 };
    if (b.tur === 'deste') { s.adet = b.adet; s.konum[1] = b.adet * 0.03; if (b.ust) s.ust = b.ust; }
    else s.konum[1] = YUKSEK[b.tur] ?? 0.05;
    if (b.renk !== undefined) s.renk = b.renk;
    if (b.resim !== undefined) s.resim = b.resim;
    if (b.deger !== undefined) s.deger = b.deger;
    if (b.atis !== undefined) s.atis = b.atis;
    if (b.karisma !== undefined) s.karisma = b.karisma;
    if (typeof b.arka === 'string') s.arka = b.arka;
    masa.push(s);
  }
  elim.sort(elSirasi);

  const k = koltuklar(ben, oturanlar);
  for (const sahip of eller.keys()) k.koltuk(sahip);
  const n = k.adlar.length;
  const elOzet = []; // başkalarının elleri: { sahip, adet, x, z, aci } (etiket ve kamera sığdırma için)
  for (const [sahip, adet] of eller) {
    if (sahip === ben) continue; // kendi elim 'el' listesinde
    const { x, z, aci } = koltukYeri(k.koltuk(sahip), n);
    elOzet.push({ sahip, adet, x, z, aci });
    const r = (aci * Math.PI) / 180;
    const tx = Math.cos(r), tz = -Math.sin(r); // koltuğun yelpaze doğrultusu
    // Arka yüzler: önce iskambil (arkasız), sonra set kartları arka anahtarına göre.
    const arkalar = [];
    for (const [a, n] of Object.entries(elArkalari.get(sahip) || {})) for (let j = 0; j < n && arkalar.length < adet; j++) arkalar.push(a);
    const iskambil = adet - arkalar.length;
    for (let i = 0; i < adet; i++) {
      const o = (i - (adet - 1) / 2) * ARALIK;
      const kart = { id: `el:${sahip}:${i}`, tur: 'kart', kod: null, acik: false, konum: [x + tx * o, YUKSEK.kart + i * 0.01, z + tz * o], aci, sahip };
      if (i >= iskambil) kart.arka = arkalar[i - iskambil];
      masa.push(kart);
    }
  }
  return { masa, el: elim, eller: elOzet };
}
