// ---------- Masa: Serbest masa modeli (saf) ----------
// Masadaki bileşenleri (kart, deste, zar, pul, tahta resmi) tutar; ağ, kilit ve kayıttan habersizdir.
// Sunucu otoriterdir: kapalı kartın değeri, destedeki kartların sırası ve başkasının elindeki kartlar
// view() çıktısına ASLA girmez; view() kişiye özel üretilir. Hatalar { error } ile döner, st yerinde değişir.

const { deck, shuffle } = require('../kart/cards');

const LIMIT = { BILESEN: 300, RESIM: 20 };
const MASA = { x: 100, z: 60 }; // konum aralığı [-x, x] × [-z, z]
const YAPISMA = 6;
const RESIM_RE = /^card-img\/[\w-]{36}$/;

const create = () => ({ seq: 1, items: [], kilit: false });

// Masanın sınırına kırpılmış, 1 ondalığa yuvarlanmış [x, z]; sayı değilse null.
function kirp(x, z) {
  if (typeof x !== 'number' || typeof z !== 'number' || !Number.isFinite(x) || !Number.isFinite(z)) return null;
  const k = (v, m) => Math.round(Math.max(-m, Math.min(m, v)) * 10) / 10;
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
    if (b.sahip) return { id: b.id, tur: 'kart', sahip: b.sahip, kod: b.sahip === ad ? b.kod : null };
    return { id: b.id, tur: 'kart', x: b.x, z: b.z, aci: b.aci, acik: b.acik, kod: b.acik ? b.kod : null };
  }
  if (b.tur === 'deste') {
    return { id: b.id, tur: 'deste', x: b.x, z: b.z, aci: b.aci, acik: b.acik, adet: b.kartlar.length, ust: b.acik ? b.kartlar.at(-1) || null : null };
  }
  return { ...b };
}

const view = (st, ad) => ({ kilit: !!st.kilit, bilesenler: st.items.map((b) => bilesenGorunum(b, ad)) });

module.exports = { LIMIT, MASA, YAPISMA, create, ekle, view, kirp };
