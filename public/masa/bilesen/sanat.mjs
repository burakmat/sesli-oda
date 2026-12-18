// Kapakların 3×3 atlasındaki sırası. Son hücre yedek pusula görseli.
export const KAPAK = { kervan: 0, yayla: 1, magara: 2, meclis: 3, vampir: 4, yabanci: 5, renkli: 6, serbest: 7 };
const ATLAS = {
  kapak: { dosya: 'kapaklar', sutun: 3, satir: 3 },
  karo: { dosya: 'karolar', sutun: 4, satir: 4 },
  yer: { dosya: 'yerler', sutun: 5, satir: 4 },
  rol: { dosya: 'roller', sutun: 4, satir: 4 },
  koy: { dosya: 'koy', sutun: 6, satir: 4 },
};
const adres = (a) => new URL(`../${a.dosya}.webp`, import.meta.url).href;
export const KAPAK_URL = adres(ATLAS.kapak);
let yenile;

async function yukle(a) {
  const img = new Image();
  img.src = adres(a);
  try { await img.decode(); } catch { return; } // Çizim yoksa renk ve yazılarla devam et.
  a.resim = img;
}

// Yalnız kapaklar açılışta indirilir. Diğer atlaslar ilk kez çizildiklerinde istenir.
export function sanatYukle(degisti) {
  yenile = degisti;
  return ATLAS.kapak.istek ||= yukle(ATLAS.kapak);
}

// Kaynak hücreyi esnetmeden ortadan kırp. Hücrenin dış kenarları komşu resme taşmasın.
export function resimCiz(g, i, x, y, w, h, tur = 'kapak') {
  const a = ATLAS[tur];
  if (!Number.isInteger(i) || i < 0 || i >= a.sutun * a.satir) return;
  if (!a.resim) {
    if (yenile) a.istek ||= yukle(a).then(yenile);
    return;
  }
  const en = a.resim.width / a.sutun, boy = a.resim.height / a.satir;
  const s = Math.min((en - 10) / w, (boy - 10) / h);
  g.drawImage(a.resim, (i % a.sutun + 0.5) * en - w * s / 2, (Math.floor(i / a.sutun) + 0.5) * boy - h * s / 2,
    w * s, h * s, x, y, w, h);
}
