// Masa kamerası (saf): durum, hazır açılar, sınırlar ve kaydır/yaklaş/döndür.
// Kamera durumu: { hedef: [x, z], uzaklik, egim (derece), yon (derece, 0..360), ust? }. ust yalnız kurallı oyunun
// çerçevesinde verilir: uzaklığın üst sınırını UZAK.ust'e dek açar (çok koltuklu masa dar ekrana sığsın), kaydır/
// yaklaş/döndür onu korur.
export const MASA = { x: 100, z: 60 };
export const UZAK = { alt: 40, ust: 220, enUst: 420 };
export const FOV = 45; // dikey görüş açısı (derece; cizim.mjs aynı değeri kullanır)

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
  const ust = Number.isFinite(k.ust) ? kisit(k.ust, UZAK.ust, UZAK.enUst) : null;
  const s = {
    hedef: [kisit(sayi(hedef[0], 0), -MASA.x, MASA.x), kisit(sayi(hedef[1], 0), -MASA.z, MASA.z)],
    uzaklik: kisit(sayi(k.uzaklik, 170), UZAK.alt, ust ?? UZAK.ust),
    egim: kisit(sayi(k.egim, 80), 25, 80),
    yon: ((yon % 360) + 360) % 360,
  };
  if (ust !== null) s.ust = ust;
  return s;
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

// Masa düzlemindeki [x, z] noktasının ekrandaki yeri (piksel; sol üst 0,0). cizim.mjs kameraKonum ile aynı geometri:
// kamera hedefin uzaklik kadar gerisinde, egim kadar yukarıda; yon=0'da izleyici +z'de. Kameranın arkasındaysa null.
export function izdus(k, [x, z], en, boy) {
  const e = (k.egim * Math.PI) / 180, y = (k.yon * Math.PI) / 180;
  const px = x - k.hedef[0], pz = z - k.hedef[1];
  const sag = px * Math.cos(y) + pz * Math.sin(y);   // ekranda sağa
  const asagi = -px * Math.sin(y) + pz * Math.cos(y); // ekranda aşağıya (izleyiciye doğru)
  const derinlik = k.uzaklik - asagi * Math.cos(e);
  if (derinlik <= 0.1) return null;
  const t = Math.tan((FOV * Math.PI) / 360);
  const ny = (-asagi * Math.sin(e)) / (derinlik * t);
  const nx = sag / (derinlik * t * (en / boy));
  return [((nx + 1) / 2) * en, ((1 - ny) / 2) * boy];
}

// Kurallı oyunun çerçevesi (saf): verilen masa noktalarının hepsi tuvalin içinde (kenar payı bırakarak) ve hiçbir
// engel dikdörtgeninin (HUD paneli, istaka; tuvale göre piksel { x0, y0, x1, y1 }) dışında kalacak en küçük uzaklık.
// Uzaklık arttıkça noktalar hedefin izdüşümüne (tuvalin ortası) yaklaşır; adım adım aranır. Sığmazsa üst sınır döner.
export function cerceve(noktalar, { en, boy, egim, yon = 0, hedef = [0, 0], engeller = [], kenar = 6, alt = 60, ust = UZAK.enUst, adim = 2 }) {
  const sigar = (uzaklik) => noktalar.every((n) => {
    const p = izdus({ hedef, uzaklik, egim, yon }, n, en, boy);
    if (!p) return false;
    const [x, y] = p;
    if (x < kenar || x > en - kenar || y < kenar || y > boy - kenar) return false;
    return !engeller.some((r) => x > r.x0 - kenar && x < r.x1 + kenar && y > r.y0 - kenar && y < r.y1 + kenar);
  });
  for (let d = alt; d < ust; d += adim) if (sigar(d)) return d;
  return ust;
}

// cerceve'nin hedefi de kaydıran hâli (saf): engel (ör. sol üstteki panel) sahnenin bir yanını örtüyorsa, hedefi masa
// düzleminde biraz kaydırmak daha yakın bir kamera verebilir. Hedefler [0, 0]'dan uzaklık sırasıyla denenir; bir kaydırma
// ancak uzaklığı en az `kazanc` kısaltıyorsa seçilir (gereksiz kaymasın). { hedef, uzaklik } döner.
export function cerceveAra(noktalar, secenek, { menzil = [30, 40], adim = 5, kazanc = 6 } = {}) {
  const adaylar = [];
  for (let x = -menzil[0]; x <= menzil[0]; x += adim) for (let z = -menzil[1]; z <= menzil[1]; z += adim) adaylar.push([x, z]);
  adaylar.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  let en = { hedef: [0, 0], uzaklik: cerceve(noktalar, { ...secenek, hedef: [0, 0] }) };
  for (const hedef of adaylar) {
    if (!hedef[0] && !hedef[1]) continue;
    const ust = en.uzaklik - kazanc;
    if (ust <= (secenek.alt ?? 60)) break;
    const uzaklik = cerceve(noktalar, { ...secenek, hedef, ust });
    if (uzaklik < ust) en = { hedef, uzaklik };
  }
  return en;
}
