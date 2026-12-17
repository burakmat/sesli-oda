// ---------- Masa: hazır setler (saf) ----------
// Veri public/masa/setler.json'da (istemci kart yüzlerini aynı dosyadan çizer). Set kartının kodu { k: kartId }.
// Kural yok: set yalnız masaya desteleri ve tek kartları yerleştirir; kişi sayısına göre adet verinin tablosundan gelir.

const VERI = require('../../public/masa/setler.json');

const KARTLAR = new Map(Object.entries(VERI.kartlar || {}));
const SETLER = new Map((VERI.setler || []).map((s) => [s.id, s]));

// Kart biçimleri: arka yüz tanımı (arkalar[a].bicim) bütün kartlarına geçer. kart: iskambil boyu; kare/altigen: karo;
// yuvarlak: jeton. Sunucu biçimi yalnız birleşme (aynı biçim) ve döndürme adımı için bilir; boyutlar istemcide.
const BICIMLER = ['kart', 'kare', 'altigen', 'yuvarlak'];
// Figürler: oyun taşları (piyon, işçi, ev, kale, yol, küp, yaratık). Renk 0..9 oyuncu paleti, 10..13 nötr.
const FIGURLER = ['piyon', 'isci', 'ev', 'kale', 'yol', 'kup', 'canavar'];
const FIGUR_RENK = 14;

const setKartiMi = (k) => typeof k === 'string' && KARTLAR.has(k);
// Kartın arka yüzü (yalnız set kartları; iskambil kartı için null).
const arkaOf = (kod) => (kod && typeof kod.k === 'string' && KARTLAR.has(kod.k) ? KARTLAR.get(kod.k).arka : null);

const VARSAYILAN_BOY = { kart: 6.3, kare: 12, altigen: 12, yuvarlak: 4 };
// Biçimli kartın boyu (kare: kenar, altıgen: köşeden köşeye, yuvarlak: çap); arkalar[a].boy yoksa varsayılan.
function boyOf(kod) {
  const c = kod && typeof kod.k === 'string' ? KARTLAR.get(kod.k) : null;
  const a = c && VERI.arkalar[c.arka];
  const b = a && Number.isFinite(a.boy) && a.boy > 0 ? a.boy : null;
  return b || VARSAYILAN_BOY[bicimOf(kod)];
}

// Set kartının biçimi (arkasından); iskambil ve bilinmeyen kart 'kart'.
function bicimOf(kod) {
  const c = kod && typeof kod.k === 'string' ? KARTLAR.get(kod.k) : null;
  const b = c && VERI.arkalar[c.arka] && VERI.arkalar[c.arka].bicim;
  return BICIMLER.includes(b) ? b : 'kart';
}

// Adet: sayı ya da kişi sayısına göre tablo ({ "5": 3, ... }).
function adetOf(v, kisi) {
  if (Number.isInteger(v)) return v;
  if (v && typeof v === 'object') { const n = v[String(kisi)]; return Number.isInteger(n) ? n : 0; }
  return 0;
}

// Seti kurmak için masaya konacak parçalar:
// [{ tur: 'deste', kodlar, x, z, acik } | { tur: 'kart', kod, x, z, acik, aci } | { tur: 'figur', sekil, renk, x, z, aci }].
// kisi: setin aralığına kırpılır (aralığı olmayan sette yok sayılır). Destede "@grup" kartı, setin `secim.grup`
// listesinden kurulum başına bir kez rastgele seçilen karttır (ör. herkese aynı gizli yer). yeniTur: yalnız
// `yeniTur` işaretli parçalar (yeni tur için yeni rastgele seçimle). `oyuncu: true` parça her oyuncu için setin
// `oyuncuYerleri[i]` noktasına göre (x, z o noktadan uzaklık) tekrarlanır; figürün rengi oyuncunun sırasıdır.
// Figür parçası `adet` (sayı ya da kişi tablosu) kadar, `ara` aralıkla ve `sutun` sütunlu dizilir. Hata: { error }.
// renkler: masadakilerin oyuncu renk sıraları (0..9); i. oyuncunun figürleri renkler[i] renginde olur (yoksa ya da
// eksikse kullanılmayan en küçük renk), böylece herkes kendi rengindeki taşları alır.
function setParcalari(id, kisi, { rnd = Math.random, yeniTur = false, renkler = [] } = {}) {
  const s = typeof id === 'string' ? SETLER.get(id) : null;
  if (!s) return { error: 'Böyle bir set yok.' };
  if (yeniTur && !s.parcalar.some((p) => p.yeniTur)) return { error: 'Bu sette yeni tur yok.' };
  let n = null;
  if (Array.isArray(s.kisi)) {
    const [a, b] = s.kisi;
    n = Number.isInteger(kisi) ? Math.min(b, Math.max(a, kisi)) : a;
  }
  const secilen = new Map();
  const coz = (k) => {
    if (!k.startsWith('@')) return k;
    const grup = k.slice(1);
    if (!secilen.has(grup)) {
      const l = (s.secim && s.secim[grup]) || [];
      secilen.set(grup, l[Math.floor(rnd() * l.length)]);
    }
    return secilen.get(grup);
  };
  const parcalar = [];
  const koy = (p, ox, oz, oyuncu) => {
    const x = (p.x || 0) + ox, z = (p.z || 0) + oz;
    const aci = Number.isFinite(p.aci) ? p.aci : 0;
    if (Number.isInteger(p.zar)) {
      for (let i = 0; i < Math.min(p.zar, 6); i++) parcalar.push({ tur: 'zar', x: x + i * 4.5, z });
      return;
    }
    if (p.figur) {
      if (!FIGURLER.includes(p.figur)) return;
      const renk = Number.isInteger(p.renk) ? p.renk : oyuncu ?? 10;
      const adet = adetOf(p.adet === undefined ? 1 : p.adet, n);
      const ara = Number.isFinite(p.ara) ? p.ara : 3.2;
      const sutun = Number.isInteger(p.sutun) && p.sutun > 0 ? p.sutun : adet;
      for (let i = 0; i < adet; i++) {
        parcalar.push({ tur: 'figur', sekil: p.figur, renk, x: x + (i % sutun) * ara, z: z + Math.floor(i / sutun) * ara, aci });
      }
      return;
    }
    if (p.kart) { if (KARTLAR.has(p.kart)) parcalar.push({ tur: 'kart', kod: { k: p.kart }, x, z, acik: p.acik === true, aci }); return; }
    const kodlar = [];
    for (const [k, v] of p.kartlar) {
      const kart = coz(k);
      if (!KARTLAR.has(kart)) continue;
      for (let i = adetOf(v, n); i > 0; i--) kodlar.push({ k: kart });
    }
    if (kodlar.length) parcalar.push({ tur: 'deste', kodlar, x, z, acik: p.acik === true });
  };
  const yerler = Array.isArray(s.oyuncuYerleri) ? s.oyuncuYerleri : [];
  const oyuncuRenk = [];
  for (const r of Array.isArray(renkler) ? renkler : []) {
    if (Number.isInteger(r) && r >= 0 && r < 10 && !oyuncuRenk.includes(r)) oyuncuRenk.push(r);
  }
  for (let r = 0; oyuncuRenk.length < yerler.length && r < 10; r++) if (!oyuncuRenk.includes(r)) oyuncuRenk.push(r);
  for (const p of s.parcalar) {
    if (yeniTur && !p.yeniTur) continue;
    if (p.oyuncu) {
      // anlatici: kişi sayısına girmeyen anlatıcının da taşı konur (hangi rengin onun olduğunu sunucu bilmez).
      const k = Math.min((n ?? 1) + (s.anlatici === true ? 1 : 0), yerler.length);
      for (let i = 0; i < k; i++) koy(p, yerler[i][0], yerler[i][1], oyuncuRenk[i] ?? i % FIGUR_RENK);
    } else koy(p, 0, 0, null);
  }
  return { parcalar, kisi: n };
}

// Setin turluk kartları (yeniTur parçalarının olası bütün kartları, "@grup" listeleri açılarak): yeni turda
// önceki turun bu kartları ellerden ve masadan toplanır. Böyle parça yoksa boş küme.
function turKartlari(id) {
  const s = SETLER.get(id);
  const kume = new Set();
  if (!s) return kume;
  for (const p of s.parcalar) {
    if (!p.yeniTur || !p.kartlar) continue;
    for (const [k] of p.kartlar) {
      if (k.startsWith('@')) for (const x of (s.secim && s.secim[k.slice(1)]) || []) kume.add(x);
      else kume.add(k);
    }
  }
  return kume;
}

module.exports = { VERI, KARTLAR, SETLER, BICIMLER, FIGURLER, FIGUR_RENK, setKartiMi, arkaOf, bicimOf, boyOf, adetOf, setParcalari, turKartlari };
