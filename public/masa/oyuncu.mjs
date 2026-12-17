// Oyuncu renkleri (saf): sunucu masaya oturan herkese bir sıra verir (durum.renkler: { ad: sıra }); renk buradan.
// Kontrol edilen parça (tutulan, sürüklenen, başkasının elindeki kartlar) o kişinin renginde çerçevelenir.

// Uzunluk sunucudaki RENK_SAYISI (games/masa.js) ile aynı. Yeşil kumaşta ve birbirinden ayırt edilebilir.
export const OYUNCU_RENKLERI = ['#ff5c5c', '#4da3ff', '#ffd43b', '#b67dff', '#ff922b', '#22d3c5', '#ff7eb6', '#a3e635', '#f4f4f4', '#6c7bff'];

export function oyuncuRengi(renkler, ad) {
  const i = renkler && typeof ad === 'string' && Object.hasOwn(renkler, ad) ? renkler[ad] : null;
  return Number.isInteger(i) && i >= 0 ? OYUNCU_RENKLERI[i % OYUNCU_RENKLERI.length] : null;
}

// Kalıcı çerçeveler: id -> renk. Başkalarının el kartları sahibinin renginde; tutulan parça tutanın, benim
// sürüklediğim parça benim rengimde (tutma, eli geçersiz kılar).
// masa: sahne listesi ({ id, sahip? }), tutulan: Map<id, ad>, yerel: sürüklediğim kimlikler (Iterable).
export function cerceveler({ masa = [], tutulan = new Map(), yerel = [], ben = null, renkler = {} } = {}) {
  const m = new Map();
  for (const b of masa) {
    if (!b || !b.sahip || b.sahip === ben) continue;
    const r = oyuncuRengi(renkler, b.sahip);
    if (r) m.set(b.id, r);
  }
  for (const [id, ad] of tutulan) {
    const r = oyuncuRengi(renkler, ad);
    if (r) m.set(id, r);
  }
  const benim = oyuncuRengi(renkler, ben);
  if (benim) for (const id of yerel) m.set(id, benim);
  return m;
}

// Lejant: masadaki (odadaki ve rengi olan) kişiler, ben önce, sonra ada göre; kart: eldeki kart sayısı.
export function oyuncuListesi(renkler, adlar, ben, kartlar = {}) {
  const tum = [...new Set([ben, ...(adlar || [])].filter(Boolean))];
  const kartSayi = (ad) => (Object.hasOwn(kartlar || {}, ad) && Number.isInteger(kartlar[ad]) && kartlar[ad] > 0 ? kartlar[ad] : 0);
  return tum
    .map((ad) => ({ ad, renk: oyuncuRengi(renkler, ad), ben: ad === ben, kart: kartSayi(ad) }))
    .filter((o) => o.renk)
    .sort((a, b) => (a.ben === b.ben ? a.ad.localeCompare(b.ad, 'tr') : a.ben ? -1 : 1));
}

// Eldeki kart sayıları: { ad: adet }. eller: layout().eller (başkaları), elim: benim elimdeki kart sayısı.
export function kartSayilari(eller, ben, elim) {
  const m = {};
  for (const e of eller || []) if (e && e.sahip && e.adet > 0) m[e.sahip] = (m[e.sahip] || 0) + e.adet;
  if (ben && elim > 0) m[ben] = elim;
  return m;
}

// Elin içe (masa ortasına doğru) bu kadar ötesine etiket konur: kart yarı boyu (4.4) + boşluk.
export const ETIKET_ICERI = 8;

// Başkalarının elleri için masa üstü etiketler: [{ anahtar, ad, adet, renk, x, z }].
export function elEtiketleri(eller, renkler) {
  const l = [];
  for (const e of eller || []) {
    if (!e || !e.sahip || !(e.adet > 0) || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
    const u = Math.hypot(e.x, e.z);
    const k = u > ETIKET_ICERI ? (u - ETIKET_ICERI) / u : 0;
    l.push({ anahtar: e.sahip, ad: e.sahip, adet: e.adet, renk: oyuncuRengi(renkler, e.sahip), x: e.x * k, z: e.z * k });
  }
  return l;
}
