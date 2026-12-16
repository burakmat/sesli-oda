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
