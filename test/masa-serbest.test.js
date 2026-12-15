// Serbest masa modeli (saf): bileşen ekleme, sınırlar, kırpma ve kişiye özel görünüm.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../games/masa/serbest');
const seeded = (s) => () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);

test('serbest: 52 ve 54 kartlık deste karışık eklenir, kartlar görünümde yok', () => {
  const st = S.create();
  const { id } = S.ekle(st, 'Ali', { tur: 'deste' }, seeded(1));
  const j = S.ekle(st, 'Ali', { tur: 'deste', joker: true }, seeded(2));
  const v = S.view(st, 'Ali');
  assert.deepEqual(v.bilesenler.map((b) => b.adet), [52, 54]);
  assert.equal(v.bilesenler[0].ust, null);
  assert.ok(!('kartlar' in v.bilesenler[0]));
  assert.notDeepEqual(st.items[0].kartlar, st.items[1].kartlar.slice(0, 52)); // karışık
  for (const d of st.items) assert.equal(new Set(d.kartlar.map((k) => JSON.stringify(k))).size, d.kartlar.length);
  assert.match(id, /^b\d+$/); assert.ok(j.id);
});
test('serbest: zar 1-6, pul renk 0-7, tahta yalnız card-img/<uuid>', () => {
  const st = S.create();
  const z = S.ekle(st, 'Ali', { tur: 'zar' }, seeded(3));
  assert.ok(z.id);
  assert.ok(st.items[0].deger >= 1 && st.items[0].deger <= 6);
  assert.ok(S.ekle(st, 'Ali', { tur: 'pul', renk: 0 }).id);
  assert.ok(S.ekle(st, 'Ali', { tur: 'pul', renk: 7 }).id);
  assert.ok('error' in S.ekle(st, 'Ali', { tur: 'pul', renk: 8 }));
  assert.ok('error' in S.ekle(st, 'Ali', { tur: 'pul', renk: -1 }));
  assert.ok('error' in S.ekle(st, 'Ali', { tur: 'pul' }));
  assert.ok('error' in S.ekle(st, 'Ali', { tur: 'bilinmez' }));
  const uuid = '123e4567-e89b-12d3-a456-426614174000';
  assert.ok(S.ekle(st, 'Ali', { tur: 'tahta', resim: 'card-img/' + uuid }).id);
  assert.ok('error' in S.ekle(st, 'Ali', { tur: 'tahta', resim: 'http://x' }));
  assert.ok('error' in S.ekle(st, 'Ali', { tur: 'tahta', resim: '../a' }));
  assert.ok('error' in S.ekle(st, 'Ali', { tur: 'tahta', resim: 'card-img/../../etc/passwd-aaaaaaaaaaaaaaaaaaa' }));
  assert.equal(st.items.length, 4); // hatalılar eklenmedi
});
test('serbest: 300 bileşen sınırı', () => {
  const st = S.create();
  for (let i = 0; i < 300; i++) assert.ok(S.ekle(st, 'Ali', { tur: 'pul', renk: 0 }).id);
  assert.deepEqual(S.ekle(st, 'Ali', { tur: 'pul', renk: 0 }), { error: 'Masada en fazla 300 parça olabilir.' });
});
test('serbest: 20 resim sınırı', () => {
  const st = S.create();
  const uuid = (i) => '123e4567-e89b-12d3-a456-4266141740' + String(i).padStart(2, '0');
  for (let i = 0; i < 20; i++) assert.ok(S.ekle(st, 'Ali', { tur: 'tahta', resim: 'card-img/' + uuid(i) }).id);
  assert.deepEqual(S.ekle(st, 'Ali', { tur: 'tahta', resim: 'card-img/' + uuid(20) }), { error: 'Masaya en fazla 20 resim eklenebilir.' });
});
test('serbest: kirp masa dışını sınıra çeker, sayı olmayanı reddeder', () => {
  assert.deepEqual(S.kirp(500, -500), [100, -60]);
  assert.deepEqual(S.kirp(12.345, 3), [12.3, 3]);
  assert.equal(S.kirp(NaN, 0), null);
  assert.equal(S.kirp('5', 0), null);
  assert.equal(S.kirp(Infinity, 0), null);
});
test('serbest: verilen x/z kırpılır, bozuk x/z reddedilir, verilmezse üst üste binmez', () => {
  const st = S.create();
  const a = S.ekle(st, 'Ali', { tur: 'pul', renk: 1, x: 999, z: -999 });
  assert.deepEqual([st.items[0].x, st.items[0].z], [100, -60]);
  assert.ok(a.id);
  assert.ok('error' in S.ekle(st, 'Ali', { tur: 'pul', renk: 1, x: 'a', z: 0 }));
  S.ekle(st, 'Ali', { tur: 'zar' });
  S.ekle(st, 'Ali', { tur: 'zar' });
  const [, p, q] = st.items;
  assert.ok(p.x !== q.x || p.z !== q.z);
});
test('serbest: görünümde zar/pul/tahta aynen, deste açıksa üst kart görünür', () => {
  const st = S.create();
  S.ekle(st, 'Ali', { tur: 'zar' }, seeded(5));
  S.ekle(st, 'Ali', { tur: 'pul', renk: 2 });
  S.ekle(st, 'Ali', { tur: 'deste' }, seeded(6));
  const v = S.view(st, 'Veli');
  assert.deepEqual(v.bilesenler[0], st.items[0]);
  assert.deepEqual(v.bilesenler[1], st.items[1]);
  assert.equal(v.kilit, false);
  st.items[2].acik = true;
  const d = S.view(st, 'Veli').bilesenler[2];
  assert.deepEqual(d.ust, st.items[2].kartlar.at(-1));
  assert.equal(d.adet, 52);
  assert.ok(!('kartlar' in d));
});
test('serbest: kart görünümü kapalıyken değeri vermez, elde yalnız sahibine', () => {
  const st = S.create();
  st.items.push({ id: 'b1', tur: 'kart', kod: { r: 5, s: 'H' }, x: 1, z: 2, aci: 0, acik: false, sahip: null });
  st.items.push({ id: 'b2', tur: 'kart', kod: { r: 9, s: 'S' }, x: 1, z: 2, aci: 0, acik: true, sahip: null });
  st.items.push({ id: 'b3', tur: 'kart', kod: { r: 2, s: 'C' }, x: 0, z: 0, aci: 0, acik: false, sahip: 'Ali' });
  const v = S.view(st, 'Veli').bilesenler;
  assert.deepEqual(v[0], { id: 'b1', tur: 'kart', x: 1, z: 2, aci: 0, acik: false, kod: null });
  assert.deepEqual(v[1].kod, { r: 9, s: 'S' });
  assert.deepEqual(v[2], { id: 'b3', tur: 'kart', sahip: 'Ali', kod: null });
  assert.deepEqual(S.view(st, 'Ali').bilesenler[2], { id: 'b3', tur: 'kart', sahip: 'Ali', kod: { r: 2, s: 'C' } });
});
