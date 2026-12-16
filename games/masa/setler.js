// ---------- Masa: hazır setler (saf) ----------
// Veri public/masa/setler.json'da (istemci kart yüzlerini aynı dosyadan çizer). Set kartının kodu { k: kartId }.
// Kural yok: set yalnız masaya desteleri ve tek kartları yerleştirir; kişi sayısına göre adet verinin tablosundan gelir.

const VERI = require('../../public/masa/setler.json');

const KARTLAR = new Map(Object.entries(VERI.kartlar || {}));
const SETLER = new Map((VERI.setler || []).map((s) => [s.id, s]));

const setKartiMi = (k) => typeof k === 'string' && KARTLAR.has(k);
// Kartın arka yüzü (yalnız set kartları; iskambil kartı için null).
const arkaOf = (kod) => (kod && typeof kod.k === 'string' && KARTLAR.has(kod.k) ? KARTLAR.get(kod.k).arka : null);

// Adet: sayı ya da kişi sayısına göre tablo ({ "5": 3, ... }).
function adetOf(v, kisi) {
  if (Number.isInteger(v)) return v;
  if (v && typeof v === 'object') { const n = v[String(kisi)]; return Number.isInteger(n) ? n : 0; }
  return 0;
}

// Seti kurmak için masaya konacak parçalar: [{ tur: 'deste', kodlar, x, z, acik } | { tur: 'kart', kod, x, z, acik }].
// kisi: setin aralığına kırpılır (aralığı olmayan sette yok sayılır). Hata: { error }.
function setParcalari(id, kisi) {
  const s = typeof id === 'string' ? SETLER.get(id) : null;
  if (!s) return { error: 'Böyle bir set yok.' };
  let n = null;
  if (Array.isArray(s.kisi)) {
    const [a, b] = s.kisi;
    n = Number.isInteger(kisi) ? Math.min(b, Math.max(a, kisi)) : a;
  }
  const parcalar = [];
  for (const p of s.parcalar) {
    if (p.kart) { parcalar.push({ tur: 'kart', kod: { k: p.kart }, x: p.x, z: p.z, acik: p.acik === true }); continue; }
    const kodlar = [];
    for (const [k, v] of p.kartlar) for (let i = adetOf(v, n); i > 0; i--) kodlar.push({ k });
    if (kodlar.length) parcalar.push({ tur: 'deste', kodlar, x: p.x, z: p.z, acik: p.acik === true });
  }
  return { parcalar, kisi: n };
}

module.exports = { VERI, KARTLAR, SETLER, setKartiMi, arkaOf, adetOf, setParcalari };
