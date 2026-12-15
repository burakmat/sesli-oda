// ---------- Masa: Serbest masa modeli (saf) ----------
// Masadaki bileşenleri (kart, deste, zar, pul, tahta resmi) tutar; ağ, kilit ve kayıttan habersizdir.
// Sunucu otoriterdir: kapalı kartın değeri, destedeki kartların sırası ve başkasının elindeki kartlar
// view() çıktısına ASLA girmez; view() kişiye özel üretilir. Hatalar { error } ile döner, st yerinde değişir.

const { deck, shuffle, SUITS } = require('../kart/cards');

const LIMIT = { BILESEN: 300, RESIM: 20 };
const MASA = { x: 100, z: 60 }; // konum aralığı [-x, x] × [-z, z]
const YAPISMA = 6;
const YOK = { error: 'Bu parça bulunamadı.' };
const RESIM_RE = /^card-img\/[\w-]{36}$/;

const create = () => ({ seq: 1, items: [], kilit: false });

// Masanın sınırına kırpılmış, 1 ondalığa yuvarlanmış [x, z]; sayı değilse null.
function kirp(x, z) {
  if (typeof x !== 'number' || typeof z !== 'number' || !Number.isFinite(x) || !Number.isFinite(z)) return null;
  const k = (v, m) => Math.round(Math.max(-m, Math.min(m, v)) * 10) / 10 + 0; // + 0: -0 olmasın
  return [k(x, MASA.x), k(z, MASA.z)];
}

// x/z verilmezse masanın ortasından, sıraya göre küçük kaydırmayla (üst üste binmesin).
function varsayilanYer(seq) {
  const n = seq % 12;
  return [(n % 4 - 1.5) * 8, (Math.floor(n / 4) - 1) * 8];
}

function ekle(st, ad, spec, rnd = Math.random) {
  if (!spec || typeof spec !== 'object') return { error: 'Geçersiz parça.' };
  if (st.items.length >= LIMIT.BILESEN) return { error: `Masada en fazla ${LIMIT.BILESEN} parça olabilir.` };
  let yer;
  if (spec.x === undefined && spec.z === undefined) yer = kirp(...varsayilanYer(st.seq));
  else yer = kirp(spec.x, spec.z);
  if (!yer) return { error: 'Geçersiz konum.' };
  const [x, z] = yer;
  const id = 'b' + st.seq;
  let it;
  switch (spec.tur) {
    case 'deste': {
      const kartlar = deck();
      if (spec.joker) kartlar.push({ j: 1 }, { j: 2 });
      it = { id, tur: 'deste', kartlar: shuffle(kartlar, rnd), x, z, aci: 0, acik: false };
      break;
    }
    case 'zar':
      it = { id, tur: 'zar', deger: Math.floor(rnd() * 6) + 1, atis: 0, x, z };
      break;
    case 'pul':
      if (!Number.isInteger(spec.renk) || spec.renk < 0 || spec.renk > 7) return { error: 'Geçersiz pul rengi.' };
      it = { id, tur: 'pul', renk: spec.renk, x, z };
      break;
    case 'tahta':
      if (typeof spec.resim !== 'string' || !RESIM_RE.test(spec.resim)) return { error: 'Geçersiz resim.' };
      if (st.items.filter((b) => b.tur === 'tahta').length >= LIMIT.RESIM) return { error: `Masaya en fazla ${LIMIT.RESIM} resim eklenebilir.` };
      it = { id, tur: 'tahta', resim: spec.resim, x, z, aci: 0 };
      break;
    default:
      return { error: 'Geçersiz parça.' };
  }
  st.seq++;
  st.items.push(it);
  return { id };
}

// Bir bileşenin `ad` kişisi için görünümü; gizli bilgi burada elenir.
function bilesenGorunum(b, ad) {
  if (b.tur === 'kart') {
    // Başkasının elindeki kartlar tek tek yayınlanmaz (kimlik/sıra izi bırakmasın); view() 'el' özetini ekler.
    if (b.sahip) return { id: b.id, tur: 'kart', sahip: b.sahip, kod: b.sahip === ad ? b.kod : null };
    return { id: b.id, tur: 'kart', x: b.x, z: b.z, aci: b.aci, acik: b.acik, kod: b.acik ? b.kod : null };
  }
  if (b.tur === 'deste') {
    return { id: b.id, tur: 'deste', x: b.x, z: b.z, aci: b.aci, acik: b.acik, adet: b.kartlar.length, ust: b.acik ? b.kartlar.at(-1) || null : null };
  }
  return { ...b };
}

function view(st, ad) {
  const bilesenler = [];
  const eller = new Map(); // başkalarının eli: sahip -> kart sayısı
  for (const b of st.items) {
    if (b.tur === 'kart' && b.sahip && b.sahip !== ad) eller.set(b.sahip, (eller.get(b.sahip) || 0) + 1);
    else bilesenler.push(bilesenGorunum(b, ad));
  }
  for (const [sahip, adet] of eller) bilesenler.push({ id: 'el:' + sahip, tur: 'el', sahip, adet });
  return { kilit: !!st.kilit, bilesenler };
}


const bul = (st, id) => st.items.find((b) => b.id === id);
// Masada duran (elde olmayan) bileşen; yoksa null.
const masada = (st, id) => {
  const b = typeof id === 'string' ? bul(st, id) : null;
  return b && !(b.tur === 'kart' && b.sahip) ? b : null;
};
const sinirDolu = () => ({ error: `Masada en fazla ${LIMIT.BILESEN} parça olabilir.` });

function tasi(st, ad, id, x, z) {
  const b = masada(st, id);
  if (!b) return { ...YOK };
  const yer = kirp(x, z);
  if (!yer) return { error: 'Geçersiz konum.' };
  [b.x, b.z] = yer;
  return {};
}

// Bırakılan kart/deste, merkezi YAPISMA içindeki en yakın destenin üstüne girer.
function birak(st, ad, id, x, z) {
  const b = masada(st, id);
  if (!b) return { ...YOK };
  const yer = kirp(x, z);
  if (!yer) return { error: 'Geçersiz konum.' };
  [b.x, b.z] = yer;
  if (b.tur !== 'kart' && b.tur !== 'deste') return {};
  let hedef = null, en = Infinity;
  for (const d of st.items) {
    if (d.tur !== 'deste' || d === b) continue;
    const m = Math.hypot(d.x - b.x, d.z - b.z);
    if (m <= YAPISMA && m < en) { hedef = d; en = m; }
  }
  // Yüzü farklı olan birleşmez: kapalı kart açık destenin üstünde görünür olurdu.
  if (!hedef || hedef.acik !== b.acik) return {};
  if (b.tur === 'kart') hedef.kartlar.push(b.kod);
  else hedef.kartlar.push(...b.kartlar);
  st.items.splice(st.items.indexOf(b), 1);
  return { birlesti: hedef.id };
}

function cevir(st, ad, id) {
  const b = masada(st, id);
  if (!b) return { ...YOK };
  if (b.tur === 'kart') b.acik = !b.acik;
  else if (b.tur === 'deste') { b.acik = !b.acik; b.kartlar.reverse(); }
  else return { error: 'Bu parça çevrilemez.' };
  return {};
}

function karistir(st, ad, id, rnd = Math.random) {
  const b = masada(st, id);
  if (!b) return { ...YOK };
  if (b.tur !== 'deste') return { error: 'Yalnız deste karıştırılır.' };
  shuffle(b.kartlar, rnd);
  b.acik = false;
  return {};
}

function cek(st, ad, desteId, hedef) {
  const d = masada(st, desteId);
  if (!d || d.tur !== 'deste') return { ...YOK };
  if (!d.kartlar.length) return { error: 'Deste boş.' };
  let yer = [0, 0];
  if (hedef !== 'el') {
    yer = kirp(hedef && hedef.x, hedef && hedef.z);
    if (!yer) return { error: 'Geçersiz konum.' };
  }
  if (d.kartlar.length > 1 && st.items.length >= LIMIT.BILESEN) return sinirDolu();
  const kod = d.kartlar.pop();
  const id = 'b' + st.seq++;
  const el = hedef === 'el';
  st.items.push({ id, tur: 'kart', kod, x: yer[0], z: yer[1], aci: 0, acik: el ? false : d.acik, sahip: el ? ad : null });
  if (!d.kartlar.length) st.items.splice(st.items.indexOf(d), 1);
  return { id };
}

function dagit(st, ad, desteId, kisiler, n) {
  const d = masada(st, desteId);
  if (!d || d.tur !== 'deste') return { ...YOK };
  if (!Array.isArray(kisiler) || !kisiler.length || kisiler.length > 20 || new Set(kisiler).size !== kisiler.length
    || kisiler.some((k) => typeof k !== 'string' || !k)) return { error: 'Geçersiz oyuncu listesi.' };
  if (!Number.isInteger(n) || n < 1 || n > 13) return { error: 'Kart sayısı 1 ile 13 arasında olmalı.' };
  const toplam = kisiler.length * n;
  if (d.kartlar.length < toplam) return { error: 'Yeterli kart yok.' };
  if (st.items.length - (d.kartlar.length === toplam ? 1 : 0) + toplam > LIMIT.BILESEN) return sinirDolu();
  for (let i = 0; i < n; i++) {
    for (const k of kisiler) {
      st.items.push({ id: 'b' + st.seq++, tur: 'kart', kod: d.kartlar.pop(), x: 0, z: 0, aci: 0, acik: false, sahip: k });
    }
  }
  if (!d.kartlar.length) st.items.splice(st.items.indexOf(d), 1);
  return {};
}

function elineAl(st, ad, id) {
  const b = masada(st, id);
  if (!b || b.tur !== 'kart') return { ...YOK };
  b.sahip = ad;
  b.acik = false;
  return {};
}

function masayaKoy(st, ad, id, x, z, acik) {
  const b = typeof id === 'string' ? bul(st, id) : null;
  if (!b || b.tur !== 'kart' || b.sahip !== ad) return { ...YOK };
  const yer = kirp(x, z);
  if (!yer) return { error: 'Geçersiz konum.' };
  [b.x, b.z] = yer;
  b.acik = acik === true;
  b.sahip = null;
  b.id = 'b' + st.seq++; // yeni kimlik: elden çıkan kart, önceki görünür kimliğiyle eşleştirilemesin
  // Yeni konum: dizideki eski yeri de iz bırakmasın; yeni oynanan her kart gibi sona gider.
  st.items.splice(st.items.indexOf(b), 1);
  st.items.push(b);
  return { id: b.id };
}

function zarAt(st, ad, id, rnd = Math.random) {
  const b = masada(st, id);
  if (!b || b.tur !== 'zar') return { ...YOK };
  b.deger = 1 + Math.floor(rnd() * 6);
  b.atis++;
  return { deger: b.deger };
}

function sil(st, ad, id) {
  const b = typeof id === 'string' ? bul(st, id) : null;
  if (!b || (b.tur === 'kart' && b.sahip && b.sahip !== ad)) return { ...YOK };
  st.items.splice(st.items.indexOf(b), 1);
  return b.tur === 'tahta' ? { resim: b.resim } : {};
}

function temizle(st) {
  const resimler = st.items.filter((b) => b.tur === 'tahta').map((b) => b.resim);
  st.items = [];
  return { resimler };
}

// Ayrılanın eli masanın ortasında yeni, kapalı bir desteye toplanır.
function ayrildi(st, ad, rnd = Math.random) {
  const el = st.items.filter((b) => b.tur === 'kart' && b.sahip === ad);
  if (!el.length) return {};
  st.items = st.items.filter((b) => !el.includes(b));
  st.items.push({ id: 'b' + st.seq++, tur: 'deste', kartlar: shuffle(el.map((k) => k.kod), rnd), x: 0, z: 0, aci: 0, acik: false });
  return {};
}

// ---------- Kayıt ----------
const encode = (st) => JSON.parse(JSON.stringify({ seq: st.seq, kilit: !!st.kilit, items: st.items }));

const kodGecerli = (k) => !!k && typeof k === 'object' && (
  (Number.isInteger(k.r) && k.r >= 2 && k.r <= 14 && SUITS.includes(k.s)) || (k.j === 1 || k.j === 2));
const kodTemiz = (k) => (k.j ? { j: k.j } : { r: k.r, s: k.s });
const aciTemiz = (a) => (typeof a === 'number' && Number.isFinite(a) ? a : 0);

// Tek bileşeni doğrular; bozuksa null.
function bilesenTemiz(b) {
  if (!b || typeof b !== 'object' || typeof b.id !== 'string' || !/^b\d{1,9}$/.test(b.id)) return null;
  const yer = kirp(b.x, b.z);
  if (!yer) return null;
  const [x, z] = yer;
  switch (b.tur) {
    case 'kart': {
      if (!kodGecerli(b.kod)) return null;
      const sahip = b.sahip === null || b.sahip === undefined ? null : b.sahip;
      if (sahip !== null && (typeof sahip !== 'string' || !sahip)) return null;
      return { id: b.id, tur: 'kart', kod: kodTemiz(b.kod), x, z, aci: aciTemiz(b.aci), acik: b.acik === true, sahip };
    }
    case 'deste':
      if (!Array.isArray(b.kartlar) || !b.kartlar.length || b.kartlar.length > 2000 || !b.kartlar.every(kodGecerli)) return null;
      return { id: b.id, tur: 'deste', kartlar: b.kartlar.map(kodTemiz), x, z, aci: aciTemiz(b.aci), acik: b.acik === true };
    case 'zar':
      if (!Number.isInteger(b.deger) || b.deger < 1 || b.deger > 6) return null;
      return { id: b.id, tur: 'zar', deger: b.deger, atis: Number.isInteger(b.atis) && b.atis > 0 ? b.atis : 0, x, z };
    case 'pul':
      if (!Number.isInteger(b.renk) || b.renk < 0 || b.renk > 7) return null;
      return { id: b.id, tur: 'pul', renk: b.renk, x, z };
    case 'tahta':
      if (typeof b.resim !== 'string' || !RESIM_RE.test(b.resim)) return null;
      return { id: b.id, tur: 'tahta', resim: b.resim, x, z, aci: aciTemiz(b.aci) };
    default:
      return null;
  }
}

function decode(data) {
  const st = create();
  try {
    if (!data || typeof data !== 'object') return st;
    const liste = Array.isArray(data) ? data : data.items;
    if (!Array.isArray(data)) st.kilit = data.kilit === true;
    if (!Array.isArray(liste)) return st;
    const gorulen = new Set();
    let resim = 0, enBuyuk = 0;
    for (const ham of liste) {
      if (st.items.length >= LIMIT.BILESEN) break;
      const b = bilesenTemiz(ham);
      if (!b || gorulen.has(b.id)) continue;
      if (b.tur === 'tahta' && ++resim > LIMIT.RESIM) continue;
      gorulen.add(b.id);
      enBuyuk = Math.max(enBuyuk, Number(b.id.slice(1)));
      st.items.push(b);
    }
    const seq = Array.isArray(data) ? 1 : data.seq;
    st.seq = Math.max(1, Number.isInteger(seq) && seq >= 1 && seq <= 1e9 ? seq : 1, enBuyuk + 1);
  } catch {
    return create();
  }
  return st;
}

module.exports = { LIMIT, MASA, YAPISMA, create, ekle, view, kirp, tasi, birak, cevir, karistir, cek, dagit, elineAl, masayaKoy, zarAt, sil, temizle, ayrildi, encode, decode };
