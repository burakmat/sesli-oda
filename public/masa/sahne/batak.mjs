// Batak sahnesi (saf): kural motoru görünümü -> çizilecek SahneBilesen listeleri, HUD ögeleri, tıklama.
import { koltukYeri, oturmaSirasi, kapaliEl, KART_Y } from './ortak.mjs';

export const baslik = 'Batak'; // kural HUD'unun üst satırında görünen oyun adı
export const elBoyu = 13; // en dolu el (kamera çerçevesi yelpazeyi buna göre ayırır)

const kartId = (c) => `k:${c.r}${c.s}`;
const KOZ = { S: '♠ Maça', H: '♥ Kupa', D: '♦ Karo', C: '♣ Sinek' };

function secimHud(view) {
  const legal = view.legal || [];
  if (!legal.length) return null;
  if (view.phase === 'bid') {
    const secenekler = legal.filter((h) => h.type === 'pass' || h.type === 'bid')
      .map((h) => ({ etiket: h.type === 'pass' ? 'Pas' : String(h.n), hamle: h }));
    return secenekler.length ? { tur: 'secim', baslik: 'İhale', secenekler } : null;
  }
  if (view.phase === 'trump') {
    const secenekler = legal.filter((h) => h.type === 'trump').map((h) => ({ etiket: KOZ[h.s] || h.s, hamle: h }));
    return secenekler.length ? { tur: 'secim', baslik: 'Koz seç', secenekler } : null;
  }
  return null;
}

function skorEk(view, ad) {
  if (view.phase === 'bid') {
    const b = (view.bids || {})[ad];
    if (b === 'pass') return 'pas';
    return b ? `${b} dedi` : undefined;
  }
  const el = `${(view.tricks || {})[ad] | 0} el`;
  return ad === view.bidder ? `söz ${view.high} · ${el}` : el;
}

// secenek.halka: koltuk halkasının yarıçapları { x, z } (ortak.mjs HALKA; dar ekranda masa.mjs daha dar verir).
export function layout(view, { halka } = {}) {
  const oyuncular = view.players || [];
  const ben = oyuncular.includes(view.me) ? view.me : null;
  const sira = oturmaSirasi(oyuncular, view.me);
  const n = sira.length || 1;
  const oynanir = new Set(view.playable || []);
  const masa = [];
  const el = [];

  sira.forEach((ad, i) => {
    const yer = koltukYeri(i, n, halka);
    const e = (view.hands || {})[ad] || [];
    if (ad === ben) {
      e.forEach((c, k) => {
        if (c) el.push({ id: kartId(c), tur: 'kart', kod: { r: c.r, s: c.s }, acik: true, oynanir: oynanir.has(k) });
      });
    } else masa.push(...kapaliEl(ad, e.length, yer));
  });

  (view.trick || []).forEach((t, k) => {
    const i = sira.indexOf(t.by);
    if (i < 0) return;
    const yer = koltukYeri(i, n, halka);
    masa.push({ id: kartId(t.card), tur: 'kart', kod: { r: t.card.r, s: t.card.s }, acik: true, konum: [yer.x * 0.2, KART_Y + k * 0.01, yer.z * 0.2], aci: yer.aci });
  });

  const hud = [{
    tur: 'skor',
    satirlar: oyuncular.map((ad) => {
      const s = { ad, puan: (view.scores || {})[ad] | 0, sira: ad === view.turn };
      const ek = skorEk(view, ad);
      if (ek !== undefined) s.ek = ek;
      return s;
    }),
  }];
  const secim = secimHud(view);
  if (secim) hud.push(secim);
  if (view.trump) hud.push({ tur: 'bilgi', metin: `Koz: ${KOZ[view.trump] || view.trump}` });
  if (view.handNo) hud.push({ tur: 'bilgi', metin: `El ${view.handNo} / ${view.rounds}` });
  return { masa, el, hud };
}

export function click(view, id) {
  const ben = view.me;
  if (!(view.players || []).includes(ben)) return null;
  const e = (view.hands || {})[ben] || [];
  const i = e.findIndex((c) => c && kartId(c) === id);
  if (i < 0) return null;
  return (view.playable || []).includes(i) ? { type: 'play', i } : null;
}
