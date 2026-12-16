// Masa kamerası (saf): durum, hazır açılar, sınırlar ve kaydır/yaklaş/döndür.
// Kamera durumu: { hedef: [x, z], uzaklik, egim (derece), yon (derece, 0..360) }.
export const MASA = { x: 100, z: 60 };

export const HAZIR = {
  ustten: { hedef: [0, 0], uzaklik: 170, egim: 80, yon: 0 },
  koltugum: { hedef: [0, 20], uzaklik: 120, egim: 45, yon: 0 },
  elim: { hedef: [0, 45], uzaklik: 70, egim: 35, yon: 0 },
};

const kisit = (v, alt, ust) => Math.min(ust, Math.max(alt, v));
const sayi = (v, yedek) => (Number.isFinite(v) ? v : yedek);

export function sinirla(k) {
  const hedef = Array.isArray(k.hedef) ? k.hedef : [0, 0];
  const yon = sayi(k.yon, 0);
  return {
    hedef: [kisit(sayi(hedef[0], 0), -MASA.x, MASA.x), kisit(sayi(hedef[1], 0), -MASA.z, MASA.z)],
    uzaklik: kisit(sayi(k.uzaklik, 170), 40, 220),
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
