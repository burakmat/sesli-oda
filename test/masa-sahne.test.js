const { test } = require('node:test');
const assert = require('node:assert/strict');

const yukle = (f) => import('../public/masa/' + f + '.mjs');

test('ortak: oturmaSirasi ben\'i başa alır, oyun sırasını korur; izleyicide sıra aynı', async () => {
  const { oturmaSirasi } = await yukle('sahne/ortak');
  const o = ['A', 'B', 'C', 'D'];
  assert.deepEqual(oturmaSirasi(o, 'C'), ['C', 'D', 'A', 'B']);
  assert.deepEqual(oturmaSirasi(o, 'A'), ['A', 'B', 'C', 'D']);
  const x = oturmaSirasi(o, 'X');
  assert.deepEqual(x, o);
  assert.notEqual(x, o);
});

test('ortak: kapaliEl adet kadar tekil kimlik, yelpaze ortası koltukta', async () => {
  const { kapaliEl, koltukYeri, KART_Y } = await yukle('sahne/ortak');
  const yer = koltukYeri(0, 2);
  const el = kapaliEl('B', 5, yer);
  assert.equal(el.length, 5);
  assert.equal(new Set(el.map((k) => k.id)).size, 5);
  assert.equal(el[0].id, 'el:B:0');
  assert.ok(el.every((k) => k.tur === 'kart' && k.kod === null && k.acik === false && k.sahip === 'B' && k.aci === yer.aci));
  assert.ok(Math.abs(el[2].konum[0] - yer.x) < 1e-9 && Math.abs(el[2].konum[2] - yer.z) < 1e-9);
  assert.equal(el[0].konum[1], KART_Y);
  assert.ok(Math.abs(el[1].konum[1] - (KART_Y + 0.01)) < 1e-9);
  assert.deepEqual(kapaliEl('B', 0, yer), []);
});

// ---- Pişti sahnesi ----
function pistiGoruntu(oyuncular, ad, degis) {
  const P = require('../games/kart/pisti');
  const g = P.create(oyuncular, [], {});
  if (degis) degis(g);
  return { ...P.view(g, ad), me: ad, legal: P.legal(g, ad) };
}
function pistiSirali(oyuncular) {
  const P = require('../games/kart/pisti');
  const g = P.create(oyuncular, [], {});
  return { P, g, ad: g.players[g.turn] };
}

test('pisti sahnesi: kimlikler tekil; elim açık ve sırası gelince oynanır; başkasının eli kapalı', async () => {
  const { layout } = await yukle('sahne/pisti');
  const { P, g, ad } = pistiSirali(['Ali', 'Veli', 'Can']);
  const diger = g.players.find((p) => p !== ad);
  const v = { ...P.view(g, ad), me: ad, legal: P.legal(g, ad) };
  const s = layout(v);
  const idler = [...s.masa.map((b) => b.id), ...s.el.map((b) => b.id)];
  assert.equal(new Set(idler).size, idler.length);
  assert.equal(s.el.length, 4);
  assert.ok(s.el.every((k) => k.tur === 'kart' && k.acik && k.kod && k.oynanir === true && /^k:\d+[SHDC]$/.test(k.id)));
  const kapali = s.masa.filter((b) => b.sahip === diger);
  assert.equal(kapali.length, 4);
  assert.ok(kapali.every((k) => k.kod === null && !k.acik));
  // sırası değilken oynanamaz
  const d = { ...P.view(g, diger), me: diger, legal: P.legal(g, diger) };
  assert.ok(layout(d).el.every((k) => k.oynanir === false));
});

test('pisti sahnesi: masa üstündeki parçalar masa sınırında (|x| ≤ MASA.x, |z| ≤ MASA.z); el yelpazeleri koltukta', async () => {
  const { layout } = await yukle('sahne/pisti');
  const { MASA } = await yukle('kamera');
  for (const n of [2, 3, 4]) {
    const oy = ['A', 'B', 'C', 'D'].slice(0, n);
    const s = layout(pistiGoruntu(oy, 'A', (g) => { for (const p of oy) g.taken[p] = new Array(7).fill(g.pile[0]); }));
    for (const b of s.masa) {
      if (b.sahip) { assert.ok(Math.abs(b.konum[0]) > MASA.x - 20 || Math.abs(b.konum[2]) > MASA.z); continue; }
      assert.ok(Math.abs(b.konum[0]) <= MASA.x && Math.abs(b.konum[2]) <= MASA.z, `${b.id} sınır dışı`);
    }
    assert.equal(s.masa.filter((b) => b.id.startsWith('alinan:')).length, n);
    assert.ok(s.masa.some((b) => b.id === 'deste'));
    assert.ok(s.masa.some((b) => b.tur === 'kart' && b.acik && !b.sahip));
  }
});

test('pisti sahnesi: izleyicide el boş, players[0] alt koltukta, click null', async () => {
  const { layout, click } = await yukle('sahne/pisti');
  const { koltukYeri } = await yukle('sahne/ortak');
  const v = pistiGoruntu(['Ali', 'Veli'], 'Ali');
  const iz = { ...v, me: 'Izleyici', legal: [], hands: Object.fromEntries(v.players.map((p) => [p, v.hands[p].map(() => null)])) };
  const s = layout(iz);
  assert.deepEqual(s.el, []);
  const yer = koltukYeri(0, 2);
  const ilk = s.masa.filter((b) => b.sahip === 'Ali');
  assert.equal(ilk.length, 4);
  assert.ok(ilk.every((k) => k.aci === yer.aci));
  assert.equal(click({ ...v, me: 'Izleyici' }, layout(v).el[0].id), null);
});

test('pisti sahnesi: click elimdeki legal karta play hamlesi, başkasına/desteye null', async () => {
  const { layout, click } = await yukle('sahne/pisti');
  const { P, g, ad } = pistiSirali(['Ali', 'Veli']);
  const diger = g.players.find((p) => p !== ad);
  const v = { ...P.view(g, ad), me: ad, legal: P.legal(g, ad) };
  const id = layout(v).el[0].id;
  const h = click(v, id);
  assert.equal(h.type, 'play');
  assert.equal(`k:${g.hands[ad][h.i].r}${g.hands[ad][h.i].s}`, id);
  assert.equal(click(v, 'deste'), null);
  assert.equal(click(v, 'el:' + diger + ':0'), null);
  const c = g.hands[diger][0];
  assert.equal(click(v, `k:${c.r}${c.s}`), null);
  assert.equal(click({ ...v, legal: [] }, id), null);
});

test('pisti sahnesi: flash bilgi satırı, pişti sayısı skorda', async () => {
  const { layout } = await yukle('sahne/pisti');
  const bilgi = (f) => layout(pistiGoruntu(['Ali', 'Veli'], 'Ali', (g) => { g.flash = f; })).hud.find((h) => h.tur === 'bilgi');
  assert.equal(bilgi({ type: 'pisti', by: 'Ali' }).metin, 'Ali: Pişti! +10');
  assert.equal(bilgi({ type: 'jpisti', by: 'Ali' }).metin, 'Ali: Valeyle pişti! +20');
  assert.equal(bilgi({ type: 'take', by: 'Ali', n: 5 }).metin, 'Ali yığını aldı (5 kart)');
  assert.equal(bilgi(null), undefined);
  const s = layout(pistiGoruntu(['Ali', 'Veli'], 'Ali', (g) => { g.pistis.Ali = 2; })).hud.find((h) => h.tur === 'skor');
  assert.equal(s.satirlar.find((r) => r.ad === 'Ali').ek, '2 pişti');
  assert.equal(s.satirlar.find((r) => r.ad === 'Veli').ek, undefined);
  assert.equal(s.satirlar.filter((r) => r.sira).length, 1);
});

// ---- Batak sahnesi ----
function batakSeri(tohum = 7) {
  let x = tohum;
  return () => ((x = (x * 16807) % 2147483647) / 2147483647);
}
function batakKur(ilerle) {
  const B = require('../games/kart/batak');
  const g = B.create(['Ali', 'Veli', 'Can', 'Deniz'], [], {}, batakSeri());
  if (ilerle) ilerle(B, g);
  return { B, g };
}
const batakGor = (B, g, ad) => ({ ...B.view(g, ad), me: ad, legal: B.legal(g, ad) });
// ihaleyi 'ad' alır (diğerleri pas), koz seçilir -> oyun evresi
function batakOyna(B, g, koz = 'H') {
  let guard = 0;
  while (g.phase === 'bid' && guard++ < 10) {
    const ad = g.players[g.turn];
    B.act(g, ad, g.bids[g.players[g.dealer]] === undefined && ad === g.players[(g.dealer + 1) % 4] ? { type: 'bid', n: 7 } : { type: 'pass' });
  }
  B.act(g, g.bidder, { type: 'trump', s: koz });
}

test('batak sahnesi: ihalede seçenekler legal ile aynı, sırası olmayanda secim yok', async () => {
  const { layout } = await yukle('sahne/batak');
  const { B, g } = batakKur();
  const ad = g.players[g.turn];
  const diger = g.players.find((p) => p !== ad);
  const v = batakGor(B, g, ad);
  const secim = layout(v).hud.find((h) => h.tur === 'secim');
  assert.equal(secim.baslik, 'İhale');
  assert.equal(secim.secenekler.length, v.legal.length);
  assert.equal(secim.secenekler[0].etiket, 'Pas');
  assert.deepEqual(secim.secenekler[0].hamle, { type: 'pass' });
  assert.deepEqual(secim.secenekler.slice(1).map((o) => o.etiket), v.legal.slice(1).map((h) => String(h.n)));
  assert.deepEqual(secim.secenekler.slice(1).map((o) => o.hamle), v.legal.slice(1));
  assert.equal(layout(batakGor(B, g, diger)).hud.find((h) => h.tur === 'secim'), undefined);
  // ihale satırı: ek yok -> pas / N dedi
  B.act(g, ad, { type: 'bid', n: 7 });
  const sonraki = g.players[g.turn];
  B.act(g, sonraki, { type: 'pass' });
  const s = layout(batakGor(B, g, diger)).hud.find((h) => h.tur === 'skor');
  assert.equal(s.satirlar.find((r) => r.ad === ad).ek, '7 dedi');
  assert.equal(s.satirlar.find((r) => r.ad === sonraki).ek, 'pas');
  const hic = g.players.find((p) => g.bids[p] === undefined);
  assert.equal(s.satirlar.find((r) => r.ad === hic).ek, undefined);
});

test('batak sahnesi: koz seçiminde dört seçenek', async () => {
  const { layout } = await yukle('sahne/batak');
  const { B, g } = batakKur((B, g) => {
    B.act(g, g.players[g.turn], { type: 'bid', n: 7 });
    while (g.phase === 'bid') B.act(g, g.players[g.turn], { type: 'pass' });
  });
  assert.equal(g.phase, 'trump');
  const v = batakGor(B, g, g.bidder);
  const s = layout(v);
  const secim = s.hud.find((h) => h.tur === 'secim');
  assert.equal(secim.baslik, 'Koz seç');
  assert.deepEqual(secim.secenekler.map((o) => o.etiket), ['♠ Maça', '♥ Kupa', '♦ Karo', '♣ Sinek']);
  assert.deepEqual(secim.secenekler.map((o) => o.hamle), [{ type: 'trump', s: 'S' }, { type: 'trump', s: 'H' }, { type: 'trump', s: 'D' }, { type: 'trump', s: 'C' }]);
  assert.equal(s.hud.find((h) => h.tur === 'bilgi' && h.metin.startsWith('Koz')), undefined);
  assert.ok(s.hud.some((h) => h.tur === 'bilgi' && h.metin === 'El 1 / 3'));
  const sk = s.hud.find((h) => h.tur === 'skor').satirlar.find((r) => r.ad === g.bidder);
  assert.equal(sk.ek, 'söz 7 · 0 el');
});

test('batak sahnesi: yerdeki kartlar atanın tarafında, açık; yalnız playable kartlar oynanır', async () => {
  const { layout, click } = await yukle('sahne/batak');
  const { koltukYeri } = await yukle('sahne/ortak');
  const { B, g } = batakKur();
  batakOyna(B, g, 'H');
  assert.equal(g.phase, 'play');
  // iki kart at
  const atan = [];
  for (let k = 0; k < 2; k++) {
    const ad = g.players[g.turn];
    atan.push(ad);
    B.act(g, ad, { type: 'play', i: B.legal(g, ad)[0].i });
  }
  const ben = g.players[g.turn];
  const v = batakGor(B, g, ben);
  const s = layout(v);
  const sira = [ben, ...Array.from({ length: 3 }, (_, k) => g.players[(g.players.indexOf(ben) + k + 1) % 4])];
  for (const t of g.trick) {
    const yer = koltukYeri(sira.indexOf(t.by), 4);
    const b = s.masa.find((x) => x.id === `k:${t.card.r}${t.card.s}`);
    assert.ok(b && b.acik && b.tur === 'kart');
    assert.deepEqual(b.kod, { r: t.card.r, s: t.card.s });
    assert.ok(Math.abs(b.konum[0] - yer.x * 0.2) < 1e-9 && Math.abs(b.konum[2] - yer.z * 0.2) < 1e-9);
    assert.equal(b.aci, yer.aci);
  }
  // oynanir = playable indeksleri; click yalnız onlara
  assert.ok(v.playable.length > 0);
  s.el.forEach((k, i) => assert.equal(k.oynanir, v.playable.includes(i)));
  s.el.forEach((k, i) => {
    const h = click(v, k.id);
    if (v.playable.includes(i)) assert.deepEqual(h, { type: 'play', i });
    else assert.equal(h, null);
  });
  // bilgi + skor satırı
  assert.ok(s.hud.some((h) => h.tur === 'bilgi' && h.metin === 'Koz: ♥ Kupa'));
  assert.ok(s.hud.some((h) => h.tur === 'bilgi' && h.metin === 'El 1 / 3'));
  const sk = s.hud.find((h) => h.tur === 'skor').satirlar;
  assert.equal(sk.find((r) => r.ad === g.bidder).ek, 'söz 7 · 0 el');
  assert.ok(sk.filter((r) => r.ad !== g.bidder).every((r) => r.ek === '0 el'));
  assert.equal(sk.filter((r) => r.sira).length, 1);
  // başkasının kartına / olmayan kimliğe null
  assert.equal(click(v, 'el:' + atan[0] + ':0'), null);
  assert.equal(click(v, 'k:99X'), null);
  // sırası değilken hiçbiri oynanamaz
  const bekleyen = g.players.find((p) => p !== ben);
  const d = batakGor(B, g, bekleyen);
  assert.ok(layout(d).el.every((k) => k.oynanir === false));
});

test('batak sahnesi: kimlikler tekil, izleyicide el boş', async () => {
  const { layout, click } = await yukle('sahne/batak');
  const { koltukYeri } = await yukle('sahne/ortak');
  const { B, g } = batakKur();
  batakOyna(B, g, 'S');
  for (let k = 0; k < 4; k++) { const ad = g.players[g.turn]; B.act(g, ad, { type: 'play', i: B.legal(g, ad)[0].i }); }
  assert.equal(g.phase, 'trickEnd');
  const ad = g.players[0];
  const s = layout(batakGor(B, g, ad));
  const idler = [...s.masa.map((b) => b.id), ...s.el.map((b) => b.id)];
  assert.equal(new Set(idler).size, idler.length);
  assert.equal(s.masa.filter((b) => b.acik).length, 4); // trickEnd: kartlar yerinde
  assert.equal(s.el.length, 12);
  const iz = { ...B.view(g, 'Izleyici'), me: 'Izleyici', legal: [] };
  const si = layout(iz);
  assert.deepEqual(si.el, []);
  assert.equal(si.hud.find((h) => h.tur === 'secim'), undefined);
  const yer = koltukYeri(0, 4);
  const ilk = si.masa.filter((b) => b.sahip === g.players[0]);
  assert.equal(ilk.length, 12);
  assert.ok(ilk.every((k) => k.aci === yer.aci));
  assert.equal(click({ ...iz }, s.el[0].id), null);
});

// ---- Koltuk halkası ve kamera çerçevesi ----
test('ortak: koltukYeri varsayılan halkada masa kenarının dışında; halka verilince onun yarıçaplarında', async () => {
  const { koltukYeri, HALKA } = await yukle('sahne/ortak');
  const { MASA } = await yukle('kamera');
  assert.deepEqual(HALKA, { x: MASA.x + 8, z: MASA.z + 8 });
  const yak = (a, b) => Math.abs(a - b) < 1e-9;
  const alt = koltukYeri(0, 4);
  assert.ok(yak(alt.x, 0) && yak(alt.z, HALKA.z) && alt.aci === 0);
  const sag = koltukYeri(1, 4);
  assert.ok(yak(sag.x, HALKA.x) && yak(sag.z, 0) && yak(sag.aci, 90));
  const dar = { x: 50, z: 68 };
  assert.ok(yak(koltukYeri(1, 4, dar).x, 50) && yak(koltukYeri(2, 4, dar).z, -68));
  assert.deepEqual(koltukYeri(1, 4, {}), sag, 'eksik halka varsayılana döner');
  assert.deepEqual(koltukYeri(1, 4, { x: NaN, z: -3 }), sag);
});

test('ortak: cerceveNoktalari koltuk yelpazelerini ve ortayı kapsar; el küçülse de aynı; oyuncunun alt yelpazesi yok', async () => {
  const { cerceveNoktalari, koltukYeri } = await yukle('sahne/ortak');
  for (const n of [2, 3, 4]) {
    const noktalar = cerceveNoktalari(n, { elBoyu: 13 });
    const maxX = Math.max(...noktalar.map((p) => Math.abs(p[0])));
    const maxZ = Math.max(...noktalar.map((p) => Math.abs(p[1])));
    for (let i = 0; i < n; i++) {
      const y = koltukYeri(i, n);
      assert.ok(Math.abs(y.x) < maxX && Math.abs(y.z) < maxZ, `koltuk ${i}/${n}`);
    }
  }
  // 13 kartlık yelpaze alt koltukta x yönünde ±(6·3 + 3.15 + 2) kadar
  const alt = cerceveNoktalari(2, { elBoyu: 13 }).filter((p) => p[1] > 60);
  assert.ok(Math.abs(Math.max(...alt.map((p) => p[0])) - 23.15) < 1e-9);
  // benOyuncu: alt koltukta yalnız yığın (yer/2) kalır
  const oyuncu = cerceveNoktalari(2, { elBoyu: 13, benOyuncu: true });
  assert.ok(Math.max(...oyuncu.map((p) => p[1])) < 50);
  assert.ok(Math.min(...oyuncu.map((p) => p[1])) < -70, 'üst koltuk yine içeride');
  // Dar halka
  const dar = cerceveNoktalari(4, { halka: { x: 50, z: 68 } });
  assert.ok(Math.max(...dar.map((p) => Math.abs(p[0]))) < 60);
});

test('pisti sahnesi: dar halkada yan koltuklar halkada, deste ortaya yaklaşır ve yan yığınla çakışmaz', async () => {
  const { layout } = await yukle('sahne/pisti');
  const { koltukYeri, desteX } = await yukle('sahne/ortak');
  const halka = { x: 50, z: 68 };
  assert.equal(desteX(), 30);
  assert.equal(desteX(halka), 14);
  const oy = ['A', 'B', 'C', 'D'];
  const v = pistiGoruntu(oy, 'A', (g) => { for (const p of oy) g.taken[p] = new Array(7).fill(g.pile[0]); });
  assert.equal(layout(v).masa.find((b) => b.id === 'deste').konum[0], -30, 'varsayılan yer değişmedi');
  const s = layout(v, { halka });
  const deste = s.masa.find((b) => b.id === 'deste');
  assert.equal(deste.konum[0], -14);
  const yanEl = s.masa.filter((b) => b.sahip === 'B');
  const yer = koltukYeri(1, 4, halka);
  assert.ok(yanEl.every((k) => Math.abs(k.konum[0] - yer.x) < 1e-9), 'yan koltuğun eli dar halkada');
  // Kart ayak izleri (aci 0: 6.3 x 8.8, aci 90: 8.8 x 6.3) masa üstünde (sahipsiz) birbirine girmez
  const iz = (b) => {
    const yatay = Math.round(b.aci) % 180 === 90;
    const [w, h] = yatay ? [8.8, 6.3] : [6.3, 8.8];
    return { x0: b.konum[0] - w / 2, x1: b.konum[0] + w / 2, z0: b.konum[2] - h / 2, z1: b.konum[2] + h / 2, id: b.id };
  };
  const masa = s.masa.filter((b) => !b.sahip && b.id !== 'yigin').map(iz);
  for (let i = 0; i < masa.length; i++) {
    for (let j = i + 1; j < masa.length; j++) {
      const a = masa[i], b = masa[j];
      if (a.id.startsWith('k:') || b.id.startsWith('k:')) continue; // ortadaki açık kart yığının üstünde
      const carpisir = a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
      assert.ok(!carpisir, `${a.id} ile ${b.id} çakışıyor`);
    }
  }
});

test('batak sahnesi: halka seçeneği yelpazeleri ve yerdeki kartları dar halkaya taşır', async () => {
  const { layout } = await yukle('sahne/batak');
  const { koltukYeri } = await yukle('sahne/ortak');
  const { B, g } = batakKur(() => {});
  const ad = g.players[0];
  const halka = { x: 50, z: 68 };
  const s = layout(batakGor(B, g, ad), { halka });
  const ikinci = g.players[1];
  const yer = koltukYeri(1, 4, halka);
  const yan = s.masa.filter((b) => b.sahip === ikinci);
  assert.equal(yan.length, 13);
  assert.ok(yan.every((k) => Math.abs(k.konum[0] - yer.x) < 1e-9));
});
