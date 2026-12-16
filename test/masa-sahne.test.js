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
