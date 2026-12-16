// Pişti sahnesi (saf): kural motoru görünümü -> çizilecek SahneBilesen listeleri, HUD ögeleri, tıklama.
import { koltukYeri, oturmaSirasi, kapaliEl, KART_Y, desteX } from './ortak.mjs';

export const baslik = 'Pişti'; // kural HUD'unun üst satırında görünen oyun adı
export const elBoyu = 4; // en dolu el (kamera çerçevesi yelpazeyi buna göre ayırır)

const kartId = (c) => `k:${c.r}${c.s}`;
const SIRA_RENK = { S: 0, H: 1, D: 2, C: 3 };

function flashMetni(f) {
  if (!f) return null;
  if (f.type === 'pisti') return `${f.by}: Pişti! +10`;
  if (f.type === 'jpisti') return `${f.by}: Valeyle pişti! +20`;
  if (f.type === 'take') return `${f.by} yığını aldı (${f.n} kart)`;
  return null;
}

// secenek.halka: koltuk halkasının yarıçapları { x, z } (ortak.mjs HALKA; dar ekranda masa.mjs daha dar verir).
export function layout(view, { halka } = {}) {
  const oyuncular = view.players || [];
  const ben = oyuncular.includes(view.me) ? view.me : null;
  const sira = oturmaSirasi(oyuncular, view.me);
  const n = sira.length || 1;
  const legalI = new Set((view.legal || []).filter((h) => h.type === 'play').map((h) => h.i));
  const masa = [];

  if (view.deckCount > 0) masa.push({ id: 'deste', tur: 'deste', kod: null, acik: false, konum: [-desteX(halka), view.deckCount * 0.03, 0], aci: 0, adet: view.deckCount });
  const alt = Math.max(0, (view.pileCount || 0) - 1);
  if (alt > 0) masa.push({ id: 'yigin', tur: 'deste', kod: null, acik: false, konum: [0, alt * 0.03, 0], aci: 0, adet: alt });
  const ust = (view.pile || [])[0];
  if (ust) masa.push({ id: kartId(ust), tur: 'kart', kod: { r: ust.r, s: ust.s }, acik: true, konum: [0, alt * 0.03 + KART_Y, 0], aci: 0 });

  const el = [];
  sira.forEach((ad, i) => {
    const yer = koltukYeri(i, n, halka);
    const adet = (view.taken || {})[ad] | 0;
    if (adet > 0) masa.push({ id: `alinan:${ad}`, tur: 'deste', kod: null, acik: false, konum: [yer.x / 2, adet * 0.03, yer.z / 2], aci: yer.aci, adet });
    const e = (view.hands || {})[ad] || [];
    if (ad === ben) {
      e.forEach((c, k) => {
        if (c) el.push({ id: kartId(c), tur: 'kart', kod: { r: c.r, s: c.s }, acik: true, oynanir: legalI.has(k), _k: k });
      });
    } else masa.push(...kapaliEl(ad, e.length, yer));
  });
  el.sort((a, b) => (SIRA_RENK[a.kod.s] ?? 9) - (SIRA_RENK[b.kod.s] ?? 9) || a.kod.r - b.kod.r);
  for (const k of el) delete k._k;

  const hud = [{
    tur: 'skor',
    satirlar: oyuncular.map((ad) => {
      const s = { ad, puan: (view.scores || {})[ad] | 0, sira: ad === view.turn };
      const p = (view.pistis || {})[ad] | 0;
      if (p > 0) s.ek = `${p} pişti`;
      return s;
    }),
  }];
  const bilgi = flashMetni(view.flash);
  if (bilgi) hud.push({ tur: 'bilgi', metin: bilgi });
  return { masa, el, hud };
}

export function click(view, id) {
  const ben = view.me;
  if (!(view.players || []).includes(ben)) return null;
  const e = (view.hands || {})[ben] || [];
  const i = e.findIndex((c) => c && kartId(c) === id);
  if (i < 0) return null;
  return (view.legal || []).some((h) => h.type === 'play' && h.i === i) ? { type: 'play', i } : null;
}
