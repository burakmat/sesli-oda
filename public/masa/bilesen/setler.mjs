// Hazır set kayıtları (saf): public/masa/setler.json bir kez yüklenir (masa.mjs fetch eder, testler dosyadan okur).
// Set kartının kodu { k: kartId }; kapalı set kartı ve destesi sunucudan yalnız `arka` (arka yüz anahtarı) ile gelir.
// Hücre sırası: önce arka yüzler, sonra kartlar (veri sırasıyla); yuzler.mjs set atlasını bu sırayla çizer.

let kayit = bos();

function bos() {
  return { arkalar: new Map(), kartlar: new Map(), setler: [], hucre: new Map(), sira: new Map() };
}

export function setleriYukle(veri) {
  const k = bos();
  if (veri && typeof veri === 'object') {
    for (const [ad, a] of Object.entries(veri.arkalar || {})) if (a && typeof a === 'object') k.arkalar.set(ad, a);
    for (const [ad, c] of Object.entries(veri.kartlar || {})) if (c && typeof c === 'object' && k.arkalar.has(c.arka)) k.kartlar.set(ad, c);
    for (const s of Array.isArray(veri.setler) ? veri.setler : []) {
      if (s && typeof s.id === 'string' && typeof s.ad === 'string') k.setler.push({
        id: s.id, ad: s.ad, aciklama: s.aciklama || '', kisi: Array.isArray(s.kisi) ? [s.kisi[0], s.kisi[1]] : null,
        yeniTur: Array.isArray(s.parcalar) && s.parcalar.some((p) => p && p.yeniTur),
      });
    }
  }
  let i = 0;
  for (const ad of k.arkalar.keys()) k.hucre.set('a:' + ad, i++);
  for (const ad of k.kartlar.keys()) { k.sira.set(ad, k.sira.size); k.hucre.set('k:' + ad, i++); }
  kayit = k;
}

export const setListesi = () => kayit.setler;
export const setKarti = (k) => (typeof k === 'string' && kayit.kartlar.get(k)) || null;
export const setArkasi = (a) => (typeof a === 'string' && kayit.arkalar.get(a)) || null;
// Set atlasındaki hücre: kart kodu ({ k }) ya da arka yüz anahtarı; bilinmiyorsa -1.
export function setHucresi({ kod, arka } = {}) {
  if (kod && typeof kod.k === 'string') return kayit.hucre.get('k:' + kod.k) ?? -1;
  if (!kod && typeof arka === 'string') return kayit.hucre.get('a:' + arka) ?? -1;
  return -1;
}
export const setHucreSayisi = () => kayit.hucre.size;
// Atlas çizimi için sırayla: [{ arka } | { kart }].
export function setHucreleri() {
  return [...[...kayit.arkalar.values()].map((arka) => ({ arka })), ...[...kayit.kartlar.values()].map((kart) => ({ kart }))];
}
// El sıralaması için: verideki sıra (bilinmeyen sonda).
export const setSirasi = (k) => kayit.sira.get(k) ?? 1e6;
