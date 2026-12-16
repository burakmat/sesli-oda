// Hazır set kayıtları (saf): public/masa/setler.json bir kez yüklenir (masa.mjs fetch eder, testler dosyadan okur).
// Set kartının kodu { k: kartId }; kapalı set kartı ve destesi sunucudan yalnız `arka` (arka yüz anahtarı) ile gelir.
//
// Atlas paketleri: her kart ve arka yüz onu ilk kullanan setin paketindedir. Set atlası yalnız masada görülmüş
// paketlerin hücrelerini taşır (bir oyunun kartları büyük hücrelerde, okunur kalır); yeni bir paketin kartı ilk kez
// sorulunca paket etkinleşir, hücre sıraları yeniden kurulur ve setSurum() artar (çizenler atlası yeniden çizer).
// Hücre sırası: etkinleşme sırasıyla paketler; her pakette önce arka yüzler, sonra kartlar (veri sırasıyla).

export const BICIMLER = ['kart', 'kare', 'altigen', 'yuvarlak'];
const VARSAYILAN_BOY = { kart: 6.3, kare: 12, altigen: 12, yuvarlak: 4 };

let kayit = bos();

function bos() {
  return {
    arkalar: new Map(), kartlar: new Map(), setler: [], sira: new Map(),
    paket: new Map(),   // 'a:arka' | 'k:kart' -> paket adı
    paketler: new Map(), // paket adı -> { arkalar: [], kartlar: [] }
    aktif: [], hucre: new Map(), surum: 0,
  };
}

export function setleriYukle(veri) {
  const k = bos();
  if (veri && typeof veri === 'object') {
    for (const [ad, a] of Object.entries(veri.arkalar || {})) if (a && typeof a === 'object') k.arkalar.set(ad, a);
    for (const [ad, c] of Object.entries(veri.kartlar || {})) if (c && typeof c === 'object' && k.arkalar.has(c.arka)) k.kartlar.set(ad, c);
    for (const s of Array.isArray(veri.setler) ? veri.setler : []) {
      if (!s || typeof s.id !== 'string' || typeof s.ad !== 'string') continue;
      k.setler.push({
        id: s.id, ad: s.ad, aciklama: s.aciklama || '', kisi: Array.isArray(s.kisi) ? [s.kisi[0], s.kisi[1]] : null,
        yeniTur: Array.isArray(s.parcalar) && s.parcalar.some((p) => p && p.yeniTur),
        kurallar: Array.isArray(s.kurallar) ? s.kurallar.filter((x) => typeof x === 'string') : [],
      });
      // Setin kullandığı kartlar (ve arkaları) setin paketine; daha önceki bir sette görülen ondadır.
      const kartlar = [];
      for (const p of Array.isArray(s.parcalar) ? s.parcalar : []) {
        if (!p) continue;
        if (typeof p.kart === 'string') kartlar.push(p.kart);
        for (const [ad] of Array.isArray(p.kartlar) ? p.kartlar : []) {
          if (typeof ad !== 'string') continue;
          if (ad.startsWith('@')) kartlar.push(...((s.secim && s.secim[ad.slice(1)]) || []));
          else kartlar.push(ad);
        }
      }
      for (const ad of kartlar) {
        const c = k.kartlar.get(ad);
        if (!c) continue;
        if (!k.paket.has('k:' + ad)) k.paket.set('k:' + ad, s.id);
        if (!k.paket.has('a:' + c.arka)) k.paket.set('a:' + c.arka, s.id);
      }
    }
  }
  for (const ad of k.kartlar.keys()) k.sira.set(ad, k.sira.size);
  // Paket listeleri veri sırasıyla (setsiz kart/arka '_' paketinde).
  const ekle = (anahtar, tur, ad) => {
    const p = k.paket.get(anahtar) || '_';
    k.paket.set(anahtar, p);
    if (!k.paketler.has(p)) k.paketler.set(p, { arkalar: [], kartlar: [] });
    k.paketler.get(p)[tur].push(ad);
  };
  for (const ad of k.arkalar.keys()) ekle('a:' + ad, 'arkalar', ad);
  for (const ad of k.kartlar.keys()) ekle('k:' + ad, 'kartlar', ad);
  kayit = k;
}

export const setListesi = () => kayit.setler;
export const setKarti = (k) => (typeof k === 'string' && kayit.kartlar.get(k)) || null;
export const setArkasi = (a) => (typeof a === 'string' && kayit.arkalar.get(a)) || null;

function hucreleriKur() {
  kayit.hucre = new Map();
  let i = 0;
  for (const p of kayit.aktif) {
    const l = kayit.paketler.get(p);
    for (const ad of l.arkalar) kayit.hucre.set('a:' + ad, i++);
    for (const ad of l.kartlar) kayit.hucre.set('k:' + ad, i++);
  }
  kayit.surum++;
}

// Set atlasındaki hücre: kart kodu ({ k }) ya da arka yüz anahtarı; bilinmiyorsa -1. Paketi etkin değilse etkinleşir.
export function setHucresi({ kod, arka } = {}) {
  let anahtar = null;
  if (kod && typeof kod.k === 'string') { if (kayit.kartlar.has(kod.k)) anahtar = 'k:' + kod.k; else return -1; }
  else if (!kod && typeof arka === 'string' && kayit.arkalar.has(arka)) anahtar = 'a:' + arka;
  if (!anahtar) return -1;
  if (!kayit.hucre.has(anahtar)) {
    const p = kayit.paket.get(anahtar);
    if (!p || kayit.aktif.includes(p)) return -1;
    kayit.aktif.push(p);
    hucreleriKur();
  }
  return kayit.hucre.get(anahtar);
}
export const setHucreSayisi = () => kayit.hucre.size;
// Atlas sürümü: paket etkinleşince artar (atlas yeniden çizilmeli, uv'ler yeniden hesaplanmalı).
export const setSurum = () => kayit.surum;
export const aktifPaketler = () => [...kayit.aktif];
// Atlas çizimi için sırayla: [{ arka } | { kart, bicim }] (yalnız etkin paketler).
export function setHucreleri() {
  const l = [];
  for (const p of kayit.aktif) {
    const pk = kayit.paketler.get(p);
    for (const ad of pk.arkalar) l.push({ arka: kayit.arkalar.get(ad) });
    for (const ad of pk.kartlar) l.push({ kart: kayit.kartlar.get(ad), bicim: setBicim({ k: ad }).bicim });
  }
  return l;
}
// El sıralaması için: verideki sıra (bilinmeyen sonda).
export const setSirasi = (k) => kayit.sira.get(k) ?? 1e6;

// Kartın (ya da kapalıyken arka yüzünün) biçimi ve boyu: { bicim, boy }. İskambil ve bilinmeyen: kart.
export function setBicim(kod, arka) {
  let a = null;
  if (kod && typeof kod.k === 'string') { const c = kayit.kartlar.get(kod.k); a = c ? kayit.arkalar.get(c.arka) : null; }
  else if (!kod && typeof arka === 'string') a = kayit.arkalar.get(arka) || null;
  const bicim = a && BICIMLER.includes(a.bicim) ? a.bicim : 'kart';
  const boy = a && Number.isFinite(a.boy) && a.boy > 0 ? a.boy : VARSAYILAN_BOY[bicim];
  return { bicim, boy };
}
