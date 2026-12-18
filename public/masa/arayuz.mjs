import { KAPAK, KAPAK_URL } from './bilesen/sanat.mjs';

export function h(etiket, sinif, metin, oz = {}) {
  const e = document.createElement(etiket);
  if (sinif) e.className = sinif;
  if (metin !== undefined) e.textContent = metin;
  for (const [k, v] of Object.entries(oz)) e.setAttribute(k, v);
  return e;
}
export function dugme(metin, onclick, sinif = 'sm', oz = {}) {
  const b = h('button', sinif, metin, { type: 'button', ...oz });
  b.onclick = onclick;
  return b;
}

export function simge(ad) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'ic');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '#i-' + ad);
  svg.append(use);
  return svg;
}

export function ikonDugme(ad, etiket, tikla, gizle = true) {
  const d = dugme(undefined, tikla, 'sm masa-ikon', { title: etiket, 'aria-label': etiket });
  d.append(simge(ad));
  if (!gizle) d.append(h('span', '', etiket));
  return d;
}

export function kapak(id) {
  const kutu = h('span', 'masa-kapak', undefined, { 'aria-hidden': 'true' });
  const i = KAPAK[id] ?? 8;
  const img = h('img', '', undefined, { src: KAPAK_URL, alt: '', draggable: 'false' });
  img.style.transform = `translate(${-(i % 3 + 0.5) * 100 / 3}%, ${-(Math.floor(i / 3) + 0.5) * 100 / 3}%)`;
  kutu.append(img);
  return kutu;
}

const TUR = {
  kervan: 'Keşif ve ticaret', yayla: 'Köy kurma', magara: 'Ortak macera',
  meclis: 'Gizli rol', vampir: 'Gizli rol', yabanci: 'Soru ve tahmin',
  renkli: 'Kart oyunu', serbest: 'Kendi düzenin',
};

export function oyunKarti(st, sec) {
  const d = dugme(undefined, sec, 'masa-set', { 'aria-label': st.ad });
  d.dataset.set = st.id;
  const bilgi = h('span', 'masa-set-bilgi');
  bilgi.append(h('span', 'masa-tur', TUR[st.id]), h('strong', '', st.ad));
  d.append(kapak(st.id), bilgi);
  // Renkli Sayılar'da aralık, desteyle önerilen Dizi ve Grup oyununun aralığıdır.
  const aralik = st.kisi || (st.id === 'renkli' ? [2, 6] : null);
  const etiket = h('span', 'masa-set-sayi');
  if (aralik) etiket.append(simge('users'), aralik.join('–') + (st.anlatici ? ' + 1' : ''));
  else etiket.append(simge('plus'));
  d.append(etiket);
  return d;
}
