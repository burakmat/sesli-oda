// Masa kamerası (saf): durum, hazır açılar, sınırlar ve kaydır/yaklaş/döndür.
// Kamera durumu: { hedef: [x, z], uzaklik, egim (derece), yon (derece, 0..360) }.
export const MASA = { x: 100, z: 60 };

// Sabit hazır açılar. "Üstten" masada parça varken hazirKamera ile parçalara göre çerçevelenir; bu değer boş masa içindir.
export const HAZIR = {
  ustten: { hedef: [0, 0], uzaklik: 95, egim: 80, yon: 0 },
  koltugum: { hedef: [0, 12], uzaklik: 72, egim: 45, yon: 0 },
  elim: { hedef: [0, 45], uzaklik: 70, egim: 35, yon: 0 },
};

// Parçanın masadaki yarı boyu (dönüş bilinmediği için uzun kenar); tahta en fazla TAHTA_B (50) birimdir.
// Parça kendi yarı boyunu (p.yarim) verirse o kullanılır (ör. 12 birimlik karo).
const YARIM = { kart: 4.4, deste: 4.4, pul: 2.2, zar: 1, tahta: 25, figur: 2 };
const PAY = 8;              // çerçeve kenarında bırakılan boşluk (birim)
const USTTEN_ARALIK = [55, 380]; // uzun telefon ekranında geniş bir setin iki ucu da görünür
const YARI_FOV = (22.5 * Math.PI) / 180; // cizim.mjs FOV 45 (dikey)

// Hazır açı: 'ustten' masadaki parçaları ve başkalarının ellerini ekrana sığdırır, ötekiler sabittir.
// parcalar: durum bileşenleri ({ tur, x, z }); eller: başkalarının el kartlarının merkezleri ([x, z]);
// eller varken masa ortası da kutuya girer (yalnız bir el varsa kamera ona kilitlenmesin). oran: genişlik / yükseklik.
// kenar: { ust, alt } tuvalin üstte/altta HUD'la (araç çubuğu, elim) örtülen payı (yükseklik oranı, 0..0.45);
// kutu örtülmeyen banda sığdırılır.
export function hazirKamera(ad, { parcalar = [], eller = [], oran = 16 / 10, kenar = {} } = {}) {
  const sabit = HAZIR[ad] || HAZIR.ustten;
  if (ad !== 'ustten') return { ...sabit, hedef: [...sabit.hedef] };
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const elKartlari = (eller || []).filter((e) => Array.isArray(e) && Number.isFinite(e[0]) && Number.isFinite(e[1]));
  const tum = [...parcalar, ...elKartlari.map(([x, z]) => ({ tur: 'kart', x, z }))];
  if (elKartlari.length) tum.push({ tur: 'zar', x: 0, z: 0 });
  for (const p of tum) {
    if (!p || !(p.tur in YARIM) || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
    const r = Number.isFinite(p.yarim) && p.yarim > 0 ? p.yarim : YARIM[p.tur];
    x0 = Math.min(x0, p.x - r); x1 = Math.max(x1, p.x + r);
    z0 = Math.min(z0, p.z - r); z1 = Math.max(z1, p.z + r);
  }
  if (x0 === Infinity) return { ...sabit, hedef: [...sabit.hedef] };
  const en = Number.isFinite(oran) && oran > 0 ? oran : 16 / 10;
  const yarimX = (x1 - x0) / 2 + PAY, yarimZ = (z1 - z0) / 2 + PAY;
  const pay = (v) => (Number.isFinite(v) ? kisit(v, 0, 0.45) : 0);
  const ust = pay(kenar && kenar.ust), alt = pay(kenar && kenar.alt);
  const bant = 1 - ust - alt; // görünen yüksekliğin örtülmeyen oranı
  // Eğim 80'de yer düzleminde görünen yarı derinlik V ≈ uzaklık · tan(yarı FOV); yakın kenar biraz daha dar, %10 pay.
  // Kutu banda sığar: yarimZ <= bant · V. Ekranda z, 0.5 + (z - hedefZ) / 2V oranına düşer; kutu ortası bandın ortasına gelir.
  const t = Math.tan(YARI_FOV);
  const uzaklik = kisit(1.1 * Math.max(yarimZ / (t * bant), yarimX / (t * en)), USTTEN_ARALIK[0], USTTEN_ARALIK[1]);
  const V = uzaklik * t;
  return sinirla({
    hedef: [(x0 + x1) / 2, (z0 + z1) / 2 - (ust - alt) * V],
    uzaklik,
    egim: sabit.egim,
    yon: sabit.yon,
  });
}

const kisit = (v, alt, ust) => Math.min(ust, Math.max(alt, v));
const sayi = (v, yedek) => (Number.isFinite(v) ? v : yedek);

export function sinirla(k) {
  const hedef = Array.isArray(k.hedef) ? k.hedef : [0, 0];
  const yon = sayi(k.yon, 0);
  return {
    hedef: [kisit(sayi(hedef[0], 0), -MASA.x, MASA.x), kisit(sayi(hedef[1], 0), -MASA.z, MASA.z)],
    uzaklik: kisit(sayi(k.uzaklik, 170), 40, USTTEN_ARALIK[1]),
    egim: kisit(sayi(k.egim, 80), 25, 80),
    yon: ((yon % 360) + 360) % 360,
  };
}

// oran > 1 yakınlaştırır (uzaklık küçülür).
export function yaklas(k, oran) {
  if (!Number.isFinite(oran) || oran <= 0) return sinirla(k);
  return sinirla({ ...k, uzaklik: k.uzaklik / oran });
}

// (dx, dy) ekran yönünde: +dx sağa, +dy ekranda aşağı (izleyiciye doğru). yon'a göre masa düzlemine döner.
export function kaydir(k, dx, dy) {
  const a = (k.yon * Math.PI) / 180;
  const h = k.uzaklik * 0.002;
  const mx = (dx * Math.cos(a) - dy * Math.sin(a)) * h;
  const mz = (dx * Math.sin(a) + dy * Math.cos(a)) * h;
  return sinirla({ ...k, hedef: [k.hedef[0] + mx, k.hedef[1] + mz] });
}

export function dondur(k, d) {
  return sinirla({ ...k, yon: k.yon + d });
}
