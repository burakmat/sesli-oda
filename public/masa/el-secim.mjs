// El istakası seçimi (saf): kendi elimdeki kartlara gelen tık, sürükle-bırak, klavye ve masa tıklamalarını
// seçim durumuna ve oynama eylemine çevirir. hud.mjs durumu tutar ve eylemi ağa uygular; kontrol.mjs elde seçili kart
// varken masaya/desteye tıklamayı buraya olay olarak verir. Kural seti:
//   - kartTik: seç / seçimi kaldır (aynı kart) / seçimi taşı (başka kart). Tık kartı asla masaya atmaz.
//   - masaTik { x, z, alt }: seçili kart o noktaya açık konur (alt: kapalı); konumsuz (masa dışı) tık seçimi kaldırır.
//   - desteTik: seçili kart destenin en üstüne eklenir.
//   - enter { shift, id }: odaktaki (yoksa seçili) kart masanın ortasına açık konur (shift: kapalı).
//   - surukleBirak { id, x, z }: kart bırakılan yere açık konur (konumsuz: masa dışı, bir şey olmaz).
//   - bosTik, esc: seçim kalkar. elDegisti { idler }: seçili kart elden çıktıysa seçim kalkar.
// durum: { secili: id | null }. eylem: null | { tur: 'masayaKoy', id, x, z, acik } | { tur: 'desteyeEkle', id, desteId }.

export const ORTA = { x: 0, z: 0 };

export function yeniElSecim() {
  return { secili: null };
}

const sayi = (v) => typeof v === 'number' && Number.isFinite(v);
const kimlik = (v) => typeof v === 'string' && v !== '';

export function elOlay(durum, olay) {
  const s = durum && kimlik(durum.secili) ? { secili: durum.secili } : yeniElSecim();
  const o = olay && typeof olay === 'object' ? olay : {};
  const ayni = { durum: s, eylem: null };
  const bos = { durum: yeniElSecim(), eylem: null };
  // Oynanan kart seçiliyse seçim kalkar; başka kart oynandıysa seçim yerinde kalır.
  const sonra = (id) => ({ secili: s.secili === id ? null : s.secili });
  const koy = (id, x, z, acik) => ({ tur: 'masayaKoy', id, x, z, acik });
  switch (o.tur) {
    case 'kartTik':
      if (!kimlik(o.id)) return ayni;
      return { durum: { secili: s.secili === o.id ? null : o.id }, eylem: null };
    case 'masaTik':
      if (!s.secili) return ayni;
      if (!sayi(o.x) || !sayi(o.z)) return bos;
      return { durum: yeniElSecim(), eylem: koy(s.secili, o.x, o.z, !o.alt) };
    case 'desteTik':
      if (!s.secili || !kimlik(o.id)) return ayni;
      return { durum: yeniElSecim(), eylem: { tur: 'desteyeEkle', id: s.secili, desteId: o.id } };
    case 'enter': {
      const id = kimlik(o.id) ? o.id : s.secili;
      if (!id) return ayni;
      return { durum: sonra(id), eylem: koy(id, ORTA.x, ORTA.z, !o.shift) };
    }
    case 'surukleBirak':
      if (!kimlik(o.id) || !sayi(o.x) || !sayi(o.z)) return ayni;
      return { durum: sonra(o.id), eylem: koy(o.id, o.x, o.z, true) };
    case 'bosTik':
    case 'esc':
      return bos;
    case 'elDegisti':
      if (s.secili && !(Array.isArray(o.idler) && o.idler.includes(s.secili))) return bos;
      return ayni;
    default:
      return ayni;
  }
}
