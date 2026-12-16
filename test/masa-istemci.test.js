// Masa istemcisinin saf parçaları: sahne yerleşimi, fark, kamera, girdi.
const { test } = require('node:test');
const assert = require('node:assert/strict');

const yukle = (f) => import('../public/masa/' + f + '.mjs');

test('layout: ben alt kenarda, başkasının eli kapalı ve koltuğunda', async () => {
  const { layout } = await yukle('sahne/serbest');
  const { MASA } = await yukle('kamera');
  const durum = { bilesenler: [
    { id: 'b1', tur: 'kart', x: 5, z: 6, aci: 0, acik: false, kod: null },
    { id: 'b2', tur: 'deste', x: 0, z: 0, aci: 0, acik: false, adet: 10, ust: null },
    { id: 'b3', tur: 'pul', x: 1, z: 1, renk: 2 },
    { id: 'b4', tur: 'zar', x: 2, z: 2, deger: 4, atis: 1 },
    { id: 'b5', tur: 'tahta', x: 0, z: 0, aci: 0, resim: 'card-img/x' },
    { id: 'b6', tur: 'kart', sahip: 'Ben', kod: { r: 5, s: 'H' } },
    { id: 'el:Ali', tur: 'el', sahip: 'Ali', adet: 3 },
    { id: 'el:Veli', tur: 'el', sahip: 'Veli', adet: 2 },
  ] };
  const s = layout(durum, { ben: 'Ben', oturanlar: ['Ali', 'Ben'] });
  const y = (id) => s.masa.find((b) => b.id === id).konum[1];
  assert.equal(y('b1'), 0.05); assert.equal(y('b3'), 0.4); assert.equal(y('b4'), 1.0); assert.equal(y('b5'), 0.01);
  assert.equal(y('b2'), 10 * 0.03);
  const ali = s.masa.filter((b) => b.sahip === 'Ali');
  assert.equal(ali.length, 3);
  assert.deepEqual(ali.map((b) => b.id), ['el:Ali:0', 'el:Ali:1', 'el:Ali:2']);
  assert.ok(ali.every((b) => b.kod === null && b.acik === false));
  assert.ok(Math.abs(Math.hypot(ali[1].konum[0] - ali[0].konum[0], ali[1].konum[2] - ali[0].konum[2]) - 3) < 0.1);
  // Ali, Ben'in karşısında (2 kişi): üst kenar
  assert.ok(ali[1].konum[2] < 0);
  // oturanlarda olmayan Veli de koltuk alır
  assert.equal(s.masa.filter((b) => b.sahip === 'Veli').length, 2);
  // kendi kartım yalnız el listesinde, açık
  assert.equal(s.el.length, 1); assert.equal(s.el[0].acik, true);
  assert.ok(!s.masa.some((b) => b.id === 'b6'));
  // ben alt kenarda
  const benElim = layout({ bilesenler: [{ id: 'el:Ben', tur: 'el', sahip: 'Ben', adet: 1 }] }, { ben: 'Ben', oturanlar: ['Ben', 'Ali'] });
  assert.ok(benElim.masa.length <= 1);
  const solo = layout({ bilesenler: [{ id: 'el:Ali', tur: 'el', sahip: 'Ali', adet: 1 }] }, { ben: 'Ben', oturanlar: ['Ben', 'Ali'] });
  assert.ok(solo.masa[0].konum[2] < 0 && MASA.z + 8 > 0);
});

test('layout: ben koltuğu [0, *, MASA.z + 8]', async () => {
  const { layout } = await yukle('sahne/serbest');
  const { MASA } = await yukle('kamera');
  // ben'in koltuğu diğerlerinin koltuğu hesabında dolaylı; 3 kişide Ali ve Veli üst yarıda ya da yanlarda
  const s = layout({ bilesenler: [{ id: 'el:Ali', tur: 'el', sahip: 'Ali', adet: 1 }, { id: 'el:Veli', tur: 'el', sahip: 'Veli', adet: 1 }] },
    { ben: 'Ben', oturanlar: ['Ben', 'Ali', 'Veli'] });
  const [a, v] = ['Ali', 'Veli'].map((n) => s.masa.find((b) => b.sahip === n).konum);
  assert.ok(a[0] > 0 && v[0] < 0); // saat yönünde dağılım, simetrik
  assert.ok(Math.abs(a[0] + v[0]) < 1e-6);
  assert.ok(Math.abs(a[2] - v[2]) < 1e-6 && a[2] < MASA.z + 8);
});

test('layout: el sıralaması S, H, D, C; joker sonda', async () => {
  const { layout } = await yukle('sahne/serbest');
  const kodlar = [{ r: 14, s: 'C' }, { r: 2, s: 'S' }, { j: 1 }, { r: 5, s: 'H' }];
  const durum = { bilesenler: kodlar.map((kod, i) => ({ id: 'k' + i, tur: 'kart', sahip: 'Ben', kod })) };
  const { el } = layout(durum, { ben: 'Ben', oturanlar: ['Ben'] });
  assert.deepEqual(el.map((b) => b.kod), [{ r: 2, s: 'S' }, { r: 5, s: 'H' }, { r: 14, s: 'C' }, { j: 1 }]);
});

test('fark: aynı liste boş sonuç; eklenen, silinen, değişen', async () => {
  const { fark } = await yukle('fark');
  const a = { id: 'a', tur: 'kart', kod: null, acik: false, konum: [1, 0.05, 2], aci: 0 };
  const b = { id: 'b', tur: 'pul', kod: null, acik: false, konum: [3, 0.4, 4], aci: 0, renk: 1 };
  assert.deepEqual(fark([a, b], [{ ...a, konum: [...a.konum] }, { ...b }]), { eklenen: [], silinen: [], degisen: [] });
  const a2 = { ...a, konum: [1, 0.05, 9] };
  const c = { id: 'c', tur: 'zar', kod: null, acik: false, konum: [0, 1, 0], aci: 0 };
  const f = fark([a, b], [a2, c]);
  assert.deepEqual(f.eklenen, [c]); assert.deepEqual(f.silinen, ['b']); assert.deepEqual(f.degisen, [a2]);
  assert.equal(fark([a], [{ ...a, acik: true }]).degisen.length, 1);
  assert.equal(fark([{ ...a, kod: { r: 2, s: 'S' } }], [{ ...a, kod: { r: 2, s: 'S' } }]).degisen.length, 0);
});

test('kamera: sinirla, HAZIR, yaklas, kaydir, dondur', async () => {
  const k = await yukle('kamera');
  assert.deepEqual(k.sinirla({ uzaklik: 9999, egim: 5, hedef: [999, -999], yon: 400 }), { uzaklik: 220, egim: 25, hedef: [100, -60], yon: 40 });
  assert.equal(k.sinirla({ uzaklik: 1, egim: 99, hedef: [0, 0], yon: -10 }).yon, 350);
  assert.deepEqual(k.MASA, { x: 100, z: 60 });
  for (const h of Object.values(k.HAZIR)) assert.deepEqual(k.sinirla(h), h);
  const u = k.HAZIR.ustten;
  assert.ok(k.yaklas(u, 2).uzaklik < u.uzaklik);
  assert.equal(k.yaklas(u, 1e-9).uzaklik, 220);
  assert.equal(k.yaklas(u, 1e9).uzaklik, 40);
  assert.equal(u.uzaklik, 170); // girdi değişmez
  const g = k.kaydir(u, 100, 0);
  assert.ok(g.hedef[0] > 0 && Math.abs(g.hedef[1]) < 1e-9);
  const d = k.kaydir({ ...u, yon: 90 }, 100, 0); // yon 90: sağ -> +z
  assert.ok(Math.abs(d.hedef[0]) < 1e-9 && d.hedef[1] > 0);
  const yakin = k.kaydir({ ...u, uzaklik: 50 }, 10, 0).hedef[0];
  assert.ok(yakin < k.kaydir(u, 10, 0).hedef[0]); // hız uzaklıkla orantılı
  assert.equal(k.dondur(u, -30).yon, 330);
});

test('girdi: tekerlek eşlemesi', async () => {
  const { tekerlek } = await yukle('girdi');
  const z = tekerlek({ deltaY: 10, ctrlKey: true });
  assert.equal(z.tur, 'yakinlastir'); assert.ok(Math.abs(z.oran - 0.905) < 0.001);
  assert.deepEqual(tekerlek({ deltaX: 3, deltaY: 5, shiftKey: true }), { tur: 'dondur', d: 3 });
  assert.deepEqual(tekerlek({ deltaX: 0, deltaY: 5, shiftKey: true }), { tur: 'dondur', d: 5 });
  assert.deepEqual(tekerlek({ deltaX: 2, deltaY: 3 }), { tur: 'kaydir', dx: 2, dy: 3 });
  // Fare tekerleği: satır kipi ya da tam sayı >= 50 dikey adım yakınlaştırır; küçük/kesirli touchpad deltası kaydırır.
  const notch = tekerlek({ deltaX: 0, deltaY: 100 });
  assert.equal(notch.tur, 'yakinlastir');
  assert.ok(notch.oran < 1 && notch.oran > 0.5, String(notch.oran));
  assert.ok(tekerlek({ deltaX: 0, deltaY: -100 }).oran > 1);
  const satir = tekerlek({ deltaX: 1, deltaY: 2, deltaMode: 1 });
  assert.equal(satir.tur, 'yakinlastir');
  assert.ok(satir.oran < 1);
  assert.deepEqual(tekerlek({ deltaX: 0, deltaY: 12.5 }), { tur: 'kaydir', dx: 0, dy: 12.5 });
  assert.deepEqual(tekerlek({ deltaX: 0, deltaY: 30 }), { tur: 'kaydir', dx: 0, dy: 30 });
  assert.deepEqual(tekerlek({ deltaX: 4, deltaY: 120 }), { tur: 'kaydir', dx: 4, dy: 120 });
  assert.deepEqual(tekerlek({ deltaX: 0, deltaY: 120.5 }), { tur: 'kaydir', dx: 0, dy: 120.5 });
  assert.equal(tekerlek({ deltaX: 0, deltaY: 100, shiftKey: true }).tur, 'dondur');
  assert.equal(tekerlek({ deltaX: 0, deltaY: 100, ctrlKey: true }).tur, 'yakinlastir');
});

test('girdi: secimOlay kuralları 1-7', async () => {
  const { yeniSecim, secimOlay } = await yukle('girdi');
  // 1
  let r = secimOlay(yeniSecim(), { tur: 'bas', id: 'a', x: 0, z: 0 });
  assert.equal(r.secim.durum, 'basili'); assert.deepEqual(r.eylem, { tur: 'tut', id: 'a' });
  // 2
  let q = secimOlay(r.secim, { tur: 'hareket', x: 2, z: 0 });
  assert.equal(q.secim.durum, 'basili'); assert.equal(q.eylem, null);
  q = secimOlay(r.secim, { tur: 'hareket', x: 10, z: 0 });
  assert.equal(q.secim.durum, 'surukluyor'); assert.deepEqual(q.eylem, { tur: 'tasi', id: 'a', x: 10, z: 0 });
  q = secimOlay(q.secim, { tur: 'hareket', x: 12, z: 1 });
  assert.deepEqual(q.eylem, { tur: 'tasi', id: 'a', x: 12, z: 1 });
  // 3
  q = secimOlay(q.secim, { tur: 'birak', x: 13, z: 2 });
  assert.equal(q.secim.durum, 'bos'); assert.deepEqual(q.eylem, { tur: 'birak', id: 'a', x: 13, z: 2 });
  // 4, 5
  q = secimOlay(r.secim, { tur: 'birak', x: 0, z: 0 });
  assert.equal(q.secim.durum, 'tasiyor'); assert.equal(q.eylem, null);
  q = secimOlay(q.secim, { tur: 'hareket', x: 5, z: 5 });
  assert.equal(q.secim.durum, 'tasiyor'); assert.deepEqual(q.eylem, { tur: 'tasi', id: 'a', x: 5, z: 5 });
  q = secimOlay(q.secim, { tur: 'bas', id: 'zzz', x: 5, z: 5 });
  assert.equal(q.secim.durum, 'tasiyor'); assert.equal(q.eylem, null);
  q = secimOlay(q.secim, { tur: 'birak', x: 6, z: 6 });
  assert.equal(q.secim.durum, 'bos'); assert.deepEqual(q.eylem, { tur: 'birak', id: 'a', x: 6, z: 6 });
  // 6
  for (const s of [r.secim, secimOlay(r.secim, { tur: 'hareket', x: 10, z: 0 }).secim, secimOlay(r.secim, { tur: 'birak', x: 0, z: 0 }).secim]) {
    const i = secimOlay(s, { tur: 'iptal' });
    assert.equal(i.secim.durum, 'bos'); assert.deepEqual(i.eylem, { tur: 'geriAl', id: 'a' });
  }
  assert.equal(secimOlay(yeniSecim(), { tur: 'iptal' }).eylem, null);
  // 7
  const bos = yeniSecim();
  q = secimOlay(bos, { tur: 'bas', id: null, x: 1, z: 1 });
  assert.deepEqual(q.secim, bos); assert.equal(q.eylem, null);
});

// ---------- el-secim.mjs: el istakası seçimi ----------
test('el-secim: tık seçer, aynı karta tık seçimi kaldırır, başka karta tık seçimi taşır; tık kartı asla oynamaz', async () => {
  const { yeniElSecim, elOlay } = await yukle('el-secim');
  let r = elOlay(yeniElSecim(), { tur: 'kartTik', id: 'a' });
  assert.deepEqual(r, { durum: { secili: 'a' }, eylem: null });
  r = elOlay(r.durum, { tur: 'kartTik', id: 'b' });
  assert.deepEqual(r, { durum: { secili: 'b' }, eylem: null });
  r = elOlay(r.durum, { tur: 'kartTik', id: 'b' });
  assert.deepEqual(r, { durum: { secili: null }, eylem: null });
  // Bozuk/eksik girdi: durum korunur.
  assert.deepEqual(elOlay({ secili: 'a' }, { tur: 'kartTik' }), { durum: { secili: 'a' }, eylem: null });
  assert.deepEqual(elOlay(undefined, { tur: 'bilinmez' }), { durum: { secili: null }, eylem: null });
  assert.deepEqual(elOlay({ secili: 'a' }, null), { durum: { secili: 'a' }, eylem: null });
});

test('el-secim: seçiliyken masaya tık oraya açık koyar, Alt+tık kapalı; masa dışı tık ve Esc seçimi kaldırır', async () => {
  const { elOlay } = await yukle('el-secim');
  const s = { secili: 'a' };
  assert.deepEqual(elOlay(s, { tur: 'masaTik', x: 12.5, z: -3, alt: false }),
    { durum: { secili: null }, eylem: { tur: 'masayaKoy', id: 'a', x: 12.5, z: -3, acik: true } });
  assert.deepEqual(elOlay(s, { tur: 'masaTik', x: 1, z: 2, alt: true }).eylem, { tur: 'masayaKoy', id: 'a', x: 1, z: 2, acik: false });
  // Konumu olmayan masa tıklaması (masanın dışı) koymaz, seçimi kaldırır.
  assert.deepEqual(elOlay(s, { tur: 'masaTik', x: null, z: null }), { durum: { secili: null }, eylem: null });
  assert.deepEqual(elOlay(s, { tur: 'masaTik', x: NaN, z: 1 }), { durum: { secili: null }, eylem: null });
  assert.deepEqual(elOlay(s, { tur: 'bosTik' }), { durum: { secili: null }, eylem: null });
  assert.deepEqual(elOlay(s, { tur: 'esc' }), { durum: { secili: null }, eylem: null });
  // Seçim yokken masa tıklaması el için bir şey değildir.
  assert.deepEqual(elOlay({ secili: null }, { tur: 'masaTik', x: 1, z: 1 }), { durum: { secili: null }, eylem: null });
});

test('el-secim: seçiliyken desteye tık desteye ekler; seçim yokken bir şey yapmaz', async () => {
  const { elOlay } = await yukle('el-secim');
  assert.deepEqual(elOlay({ secili: 'a' }, { tur: 'desteTik', id: 'd1' }),
    { durum: { secili: null }, eylem: { tur: 'desteyeEkle', id: 'a', desteId: 'd1' } });
  assert.deepEqual(elOlay({ secili: null }, { tur: 'desteTik', id: 'd1' }), { durum: { secili: null }, eylem: null });
  assert.deepEqual(elOlay({ secili: 'a' }, { tur: 'desteTik' }), { durum: { secili: 'a' }, eylem: null });
});

test('el-secim: Enter seçili (ya da odaktaki) kartı masanın ortasına açık koyar, Shift+Enter kapalı', async () => {
  const { elOlay, ORTA } = await yukle('el-secim');
  assert.deepEqual(ORTA, { x: 0, z: 0 });
  assert.deepEqual(elOlay({ secili: 'a' }, { tur: 'enter', shift: false }),
    { durum: { secili: null }, eylem: { tur: 'masayaKoy', id: 'a', x: 0, z: 0, acik: true } });
  assert.deepEqual(elOlay({ secili: 'a' }, { tur: 'enter', shift: true }).eylem, { tur: 'masayaKoy', id: 'a', x: 0, z: 0, acik: false });
  // Odaktaki kart (klavye) seçili olmasa da oynanır; başka seçili kart varsa seçimi kalır.
  assert.deepEqual(elOlay({ secili: null }, { tur: 'enter', id: 'b' }),
    { durum: { secili: null }, eylem: { tur: 'masayaKoy', id: 'b', x: 0, z: 0, acik: true } });
  assert.deepEqual(elOlay({ secili: 'a' }, { tur: 'enter', id: 'b' }).durum, { secili: 'a' });
  assert.deepEqual(elOlay({ secili: null }, { tur: 'enter' }), { durum: { secili: null }, eylem: null });
});

test('el-secim: sürükle-bırak açık koyar ve yalnız o kart seçiliyse seçimi kaldırır; masa dışına bırakma bir şey yapmaz', async () => {
  const { elOlay } = await yukle('el-secim');
  assert.deepEqual(elOlay({ secili: null }, { tur: 'surukleBirak', id: 'a', x: 5, z: 6 }),
    { durum: { secili: null }, eylem: { tur: 'masayaKoy', id: 'a', x: 5, z: 6, acik: true } });
  assert.deepEqual(elOlay({ secili: 'a' }, { tur: 'surukleBirak', id: 'a', x: 5, z: 6 }).durum, { secili: null });
  assert.deepEqual(elOlay({ secili: 'b' }, { tur: 'surukleBirak', id: 'a', x: 5, z: 6 }).durum, { secili: 'b' });
  assert.deepEqual(elOlay({ secili: 'b' }, { tur: 'surukleBirak', id: 'a', x: null, z: null }), { durum: { secili: 'b' }, eylem: null });
});

test('el-secim: el değişince seçim korunur; seçili kart elden çıkarsa seçim temizlenir', async () => {
  const { elOlay } = await yukle('el-secim');
  assert.deepEqual(elOlay({ secili: 'a' }, { tur: 'elDegisti', idler: ['x', 'a', 'y'] }), { durum: { secili: 'a' }, eylem: null });
  assert.deepEqual(elOlay({ secili: 'a' }, { tur: 'elDegisti', idler: ['x', 'y'] }), { durum: { secili: null }, eylem: null });
  assert.deepEqual(elOlay({ secili: 'a' }, { tur: 'elDegisti' }), { durum: { secili: null }, eylem: null });
});

test('uv: arka yüz, kartlar ve 55 hücre ayrık, [0,1] içinde', async () => {
  const { uv } = await yukle('bilesen/yuzler');
  const gecerli = (u) => Array.isArray(u) && u.length === 4 && u.every((v) => v >= 0 && v <= 1) && u[0] < u[2] && u[1] < u[3];
  const arka = uv(null);
  assert.ok(gecerli(arka));
  const a = uv({ r: 2, s: 'S' }), b = uv({ r: 3, s: 'S' });
  assert.ok(gecerli(a) && gecerli(b));
  assert.notDeepEqual(a, b);
  assert.notDeepEqual(a, arka);
  const hepsi = [arka, uv({ j: 1 }), uv({ j: 2 })];
  for (const s of ['S', 'H', 'D', 'C']) for (let r = 2; r <= 14; r++) hepsi.push(uv({ r, s }));
  assert.equal(hepsi.length, 55);
  assert.ok(hepsi.every(gecerli));
  assert.equal(new Set(hepsi.map((u) => u.join(','))).size, 55);
});

test('resimler: yol koruması ve başvuru sayacı', async () => {
  const { resimGecerli, sayac } = await yukle('bilesen/resimler');
  const u = '123e4567-e89b-12d3-a456-426614174000';
  assert.equal(resimGecerli('card-img/' + u), true);
  for (const k of ['//evil.com/x', 'http://x/y', '/card-img/' + u, 'card-img/kisa', 'card-img/' + u + '/../x', '', null, undefined, 5]) assert.equal(resimGecerli(k), false, String(k));
  const s = sayac();
  assert.equal(s.al('a'), 1); assert.equal(s.al('a'), 2);
  assert.equal(s.birak('a'), false); assert.equal(s.say('a'), 1);
  assert.equal(s.birak('a'), true); assert.equal(s.say('a'), 0);
  assert.equal(s.birak('a'), false); // fazladan bırakma sıfırı yeniden bildirmez
});

// ---------- ag.mjs ----------
function sahteSoket() {
  const gidenler = [];
  const dinleyiciler = new Map();
  return {
    gidenler,
    dinleyiciler,
    emit: (olay, ...a) => gidenler.push({ olay, a }),
    on: (olay, f) => { if (!dinleyiciler.has(olay)) dinleyiciler.set(olay, new Set()); dinleyiciler.get(olay).add(f); },
    off: (olay, f) => dinleyiciler.get(olay)?.delete(f),
    kayitli: () => [...dinleyiciler.values()].reduce((t, s) => t + s.size, 0),
  };
}
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

test('ag: taşıma 50 ms\'de bir; ilki hemen, aralık sonunda son konum', async () => {
  const { baglan } = await yukle('ag');
  const s = sahteSoket();
  const ag = baglan(s, {});
  for (let i = 1; i <= 5; i++) ag.tasi('b1', i, i * 2);
  const tasimalar = () => s.gidenler.filter((g) => g.olay === 'masa:tasi');
  assert.equal(tasimalar().length, 1);
  assert.deepEqual(tasimalar()[0].a[0], { id: 'b1', x: 1, z: 2 });
  await bekle(90);
  assert.equal(tasimalar().length, 2);
  assert.deepEqual(tasimalar()[1].a[0], { id: 'b1', x: 5, z: 10 });
  await bekle(70);
  assert.equal(tasimalar().length, 2); // fazladan gönderim yok
  ag.kapat();
});

test('ag: bırakınca bekleyen taşıma düşer; kapat dinleyicileri kaldırır', async () => {
  const { baglan } = await yukle('ag');
  const s = sahteSoket();
  const ag = baglan(s, { durum() {}, tutuldu() {}, tasindi() {} });
  const p = ag.ac();
  assert.equal(s.kayitli(), 3);
  assert.equal(s.gidenler.at(-1).olay, 'masa:ac');
  s.gidenler.at(-1).a.at(-1)({ durum: { bilesenler: [] }, tutulan: {} }); // ack
  assert.deepEqual(await p, { durum: { bilesenler: [] }, tutulan: {} });
  ag.tasi('b1', 1, 1); ag.tasi('b1', 2, 2);
  ag.birak('b1', 3, 3);
  await bekle(80);
  assert.equal(s.gidenler.filter((g) => g.olay === 'masa:tasi').length, 1);
  ag.kapat();
  assert.equal(s.kayitli(), 0);
  assert.equal(s.gidenler.at(-1).olay, 'masa:kapat');
  ag.ac(); // ikinci açışta yeniden kurulur
  assert.equal(s.kayitli(), 3);
  ag.kapat();
  assert.equal(s.kayitli(), 0);
});

test('ag: hamle masa:hamle ack\'li yollar; oyun ack\'siz', async () => {
  const { baglan } = await yukle('ag');
  const s = sahteSoket();
  const ag = baglan(s, {});
  const p = ag.hamle('pisti', 42, { type: 'play', i: 1 });
  const g = s.gidenler.at(-1);
  assert.equal(g.olay, 'masa:hamle');
  assert.deepEqual(g.a[0], { key: 'pisti', id: 42, hamle: { type: 'play', i: 1 } });
  assert.equal(typeof g.a[1], 'function');
  g.a[1]({ error: 'Bu hamle şu an yapılamaz.' });
  assert.deepEqual(await p, { error: 'Bu hamle şu an yapılamaz.' });
  ag.oyun('bitir', 'batak');
  assert.deepEqual(s.gidenler.at(-1), { olay: 'masa:oyun', a: [{ tur: 'bitir', key: 'batak' }] });
  ag.kapat();
});

test('hud: elImza yalnız kimlik, kart kodu ya da seçim değişince değişir', async () => {
  const { elImza } = await yukle('hud');
  const el = [{ id: 'b1', kod: { r: 5, s: 'H' } }, { id: 'b2', kod: { j: 1 } }];
  assert.equal(elImza(el), elImza(el.map((b) => ({ ...b, konum: [1, 2, 3], acik: true }))));
  assert.notEqual(elImza(el), elImza(el.slice(1)));
  assert.notEqual(elImza(el), elImza([{ id: 'b1', kod: { r: 6, s: 'H' } }, el[1]]));
  assert.notEqual(elImza(el), elImza(el, 'b1'));
  assert.equal(elImza([]), elImza(null));
});

test('masa: halka ben\'den sonrakileri ortak halka sırasıyla dizer', async () => {
  const { halka } = await yukle('masa');
  const ortak = ['Ali', 'Ayşe', 'Veli', 'Zeynep'];
  assert.deepEqual(halka(ortak, 'Veli'), ['Zeynep', 'Ali', 'Ayşe']);
  assert.deepEqual(halka(ortak, 'Ali'), ['Ayşe', 'Veli', 'Zeynep']);
  assert.deepEqual(halka(ortak, 'Yok'), ortak);
});

test('masa: oyunKaydi görünümün geldiği anı (alindi) korur; yoksa şimdiyi damgalar; aynı görünümde ilk damga kalır', async () => {
  const { oyunKaydi } = await yukle('masa');
  const game = { id: 'g1', now: 1000 };
  // Modül sonradan yüklendi: app.js 5000'de damgaladı, oyunGeldi 9000'de çağrıldı -> 5000 kalır
  const d = new WeakMap();
  assert.deepEqual(oyunKaydi({ key: 'pisti', game, alindi: 5000 }, d, 9000), { key: 'pisti', game, alindi: 5000 });
  // Aynı görünüm yeniden verilince (ac() secenek.oyun()) ilk damga kalır
  assert.equal(oyunKaydi({ key: 'pisti', game, alindi: 7000 }, d, 12000).alindi, 5000);
  // alindi yoksa ya da sayı değilse şimdi
  const g2 = { id: 'g2' };
  assert.equal(oyunKaydi({ key: 'batak', game: g2 }, new WeakMap(), 3000).alindi, 3000);
  assert.equal(oyunKaydi({ key: 'batak', game: { id: 'g3' }, alindi: NaN }, new WeakMap(), 4000).alindi, 4000);
  // Oyun kapandı: null, undefined ya da game: null -> null (serbest masa geri gelir)
  const suren = { key: 'pisti', game, alindi: 5000 };
  assert.equal(oyunKaydi(null, d, 1, suren), null);
  assert.equal(oyunKaydi(undefined, d, 1, suren), null);
  assert.equal(oyunKaydi({ key: 'pisti', game: null }, d, 1, suren), null);
  // Bozuk yük yok sayılır: süren oyun (ya da serbest masa) olduğu gibi kalır
  assert.equal(oyunKaydi({ key: '../x', game }, d, 1, suren), suren);
  assert.equal(oyunKaydi({ key: 'Pisti', game }, d, 1, suren), suren);
  assert.equal(oyunKaydi({ game }, d, 1, suren), suren);
  assert.equal(oyunKaydi('pisti', d, 1, suren), suren);
  assert.equal(oyunKaydi({ key: 'pisti', game: 'x' }, d, 1, suren), suren);
  assert.equal(oyunKaydi({ key: '../x', game }, d, 1, null), null);
  assert.equal(oyunKaydi({ key: '../x', game }, d, 1), null);
});

test('masa: oyunGeldi bozuk yükte süren oyunu bırakmaz (modül durumu)', async () => {
  const m = await yukle('masa');
  // Masa kapalı (ac çağrılmadı): planla çizim istemez; yalnız durum değişir
  m.oyunGeldi({ key: 'pisti', game: { id: 'g9' }, alindi: 1 });
  assert.equal(m.surenOyun()?.key, 'pisti');
  m.oyunGeldi({ key: '../kotu', game: { id: 'x' } });
  assert.equal(m.surenOyun()?.game.id, 'g9');
  m.oyunGeldi(null);
  assert.equal(m.surenOyun(), null);
});

test('masa: sahne yüklenemezse artan beklemeyle sınırlı kez yeniden denenir, sonunda uyarılır', async () => {
  const m = await yukle('masa');
  const bekleyen = [];
  const uyarilar = [];
  const sec = { bekle: (f, ms) => bekleyen.push([f, ms]), uyar: (t) => uyarilar.push(t) };
  const hata = () => Promise.reject(new Error('ağ'));
  for (let i = 0; i < 3; i++) {
    await m.sahneYukle('denemesahne', hata(), sec);
    assert.equal(bekleyen.length, 1, `deneme ${i + 1} yeniden planlanır`);
    const [f, ms] = bekleyen.pop();
    assert.equal(ms, [1000, 3000, 8000][i]);
    f(); // bekleme bitti: kayıt silinir, sonraki çizim yeniden yükler
    assert.equal(m.sahneKaydi('denemesahne'), undefined);
  }
  assert.deepEqual(uyarilar, []);
  await m.sahneYukle('denemesahne', hata(), sec);
  assert.equal(bekleyen.length, 0, 'son denemeden sonra yeniden denenmez');
  assert.deepEqual(uyarilar, ['Oyun sahnesi yüklenemedi; sayfayı yenile.']);
  // Başarılı yükleme sayacı sıfırlar ve modülü kaydeder
  const sahne = { layout() {}, click() {} };
  await m.sahneYukle('denemesahne', hata(), sec);
  assert.equal(bekleyen.pop()[1], 1000, 'yeni seri baştan başlar');
  await m.sahneYukle('denemesahne', Promise.resolve(sahne), sec);
  assert.equal(m.sahneKaydi('denemesahne'), sahne);
});

test('kontrol: tutma reddedilince hızlı sürükleme yerel konumu temizlenir, ağa bırakma gitmez', async () => {
  const { bagla } = await yukle('kontrol');
  const olaylar = {};
  const tuval = { addEventListener: (o, f) => { olaylar[o] = f; }, removeEventListener() {}, focus() {}, setPointerCapture() {}, releasePointerCapture() {} };
  let nokta = [0, 0];
  const yerelGecmis = [];
  const bildirimler = [];
  const birakmalar = [];
  let tutCoz;
  const ag = {
    tut: () => new Promise((r) => { tutCoz = r; }),
    tasi() {},
    birak: (...a) => { birakmalar.push(a); return Promise.resolve({}); },
    islem: () => Promise.resolve({}),
  };
  const kontrol = bagla(tuval, {
    cizim: { isin: () => ({ id: 'b1', masa: nokta }), vurgula() {}, kaldir() {} },
    ag,
    hud: { toast: (m) => bildirimler.push(m), menu() {} },
    kameraAl: () => ({}),
    kameraKoy() {},
    bul: () => ({ id: 'b1', tur: 'zar', x: 1, z: 1 }),
    yerel: (id, x, z) => yerelGecmis.push([id, x ?? null, z ?? null]),
  });
  const olay = (tur, x, y) => ({ type: tur, button: 0, pointerType: 'mouse', pointerId: 1, clientX: x, clientY: y, ctrlKey: false, preventDefault() {} });
  nokta = [1, 1];
  olaylar.pointerdown(olay('pointerdown', 10, 10));
  nokta = [30, 30];
  olaylar.pointermove(olay('pointermove', 40, 40));
  olaylar.pointerup(olay('pointerup', 40, 40)); // tut cevabından önce bırakıldı
  tutCoz({ error: 'Bu parçayı başkası tutuyor.' });
  await bekle(20);
  assert.ok(yerelGecmis.some(([, x]) => x === 30)); // sürüklerken yerel konum verildi
  assert.deepEqual(yerelGecmis.at(-1), ['b1', null, null]); // ... ve sonunda silindi
  assert.deepEqual(birakmalar, []);
  assert.deepEqual(bildirimler, ['Bu parçayı başkası tutuyor.']);
  kontrol.coz();
});

// ---------- kisayollar.mjs ----------
test('kisayollar: her satırın tuşu/açıklaması var, çakışma yok, rakamlar kart çeker, C kamera, ? liste', async () => {
  const { KISAYOLLAR, GRUPLAR, kisayolBul, tusAdi, listeGruplari } = await yukle('kisayollar');
  const ARALIK = ['kart', 'deste', 'zar', 'pul', 'tahta', null];
  for (const k of KISAYOLLAR) {
    assert.ok(k.eylem && GRUPLAR.includes(k.grup), JSON.stringify(k));
    assert.ok(typeof k.etiket === 'string' && k.etiket && typeof k.ne === 'string' && k.ne, `açıklama yok: ${k.eylem}`);
    assert.ok(Array.isArray(k.tuslar));
    if (k.hedef) assert.ok(k.hedef.every((t) => ARALIK.includes(t)));
  }
  // Çakışma: aynı tuş + örtüşen Shift durumu + örtüşen hedef iki eylemde olamaz.
  for (let i = 0; i < KISAYOLLAR.length; i++) {
    for (let j = i + 1; j < KISAYOLLAR.length; j++) {
      const a = KISAYOLLAR[i], b = KISAYOLLAR[j];
      const ortakTus = a.tuslar.filter((t) => b.tuslar.includes(t));
      if (!ortakTus.length) continue;
      const shiftOrtusur = a.shift === undefined || b.shift === undefined || a.shift === b.shift;
      const hedefler = (k) => k.hedef || ARALIK;
      const hedefOrtusur = hedefler(a).some((t) => hedefler(b).includes(t));
      assert.ok(!(shiftOrtusur && hedefOrtusur), `çakışma: ${a.eylem} / ${b.eylem} (${ortakTus})`);
    }
  }
  // Rakamlar 0-9 destede kart çeker; kartta ya da boşta bir şey yapmaz.
  for (const r of '1234567890') {
    assert.equal(kisayolBul({ key: r, code: 'Digit' + r }, 'deste').eylem, 'cek');
    assert.equal(kisayolBul({ key: r, code: 'Numpad' + r }, 'deste').eylem, 'cek');
    assert.equal(kisayolBul({ key: r, code: 'Digit' + r }, 'kart'), null);
    assert.equal(kisayolBul({ key: r, code: 'Digit' + r }, null), null);
  }
  assert.equal(kisayolBul({ key: 'c', code: 'KeyC' }, null).eylem, 'kameraGec');
  assert.equal(kisayolBul({ key: 'C', code: 'KeyC', shiftKey: true }, 'deste').eylem, 'kameraGec');
  assert.equal(kisayolBul({ key: '?', code: 'Slash', shiftKey: true }, null).eylem, 'liste');
  assert.equal(kisayolBul({ key: '/', code: 'Slash', shiftKey: true }, null).eylem, 'liste');
  // Türkçe Q: Shift+7 '/' verir ama listeyi açmaz; destede 7 kart çeker
  assert.equal(kisayolBul({ key: '/', code: 'Digit7', shiftKey: true }, null), null);
  assert.equal(kisayolBul({ key: '/', code: 'Digit7', shiftKey: true }, 'deste').eylem, 'cek');
  assert.equal(kisayolBul({ key: 'Escape' }, null).eylem, 'iptal');
  assert.equal(kisayolBul({ key: 'h' }, 'deste').eylem, 'cekBir');
  assert.equal(kisayolBul({ key: 'h' }, 'kart').eylem, 'elineAl');
  assert.equal(kisayolBul({ key: 'h' }, 'zar'), null);
  assert.equal(kisayolBul({ key: 'k' }, 'deste').eylem, 'karistir');
  assert.equal(kisayolBul({ key: 'a' }, 'deste').eylem, 'desteyeEkle');
  assert.equal(kisayolBul({ key: 'r' }, 'zar').eylem, 'zarAt');
  assert.equal(kisayolBul({ key: 'R', shiftKey: true }, null).eylem, 'zarlar');
  assert.equal(kisayolBul({ key: 'R', shiftKey: true }, 'zar').eylem, 'zarlar');
  assert.equal(kisayolBul({ key: 'r' }, null), null);
  // Enter / Shift+Enter: seçili el kartını oynar (imleç nerede olursa olsun).
  assert.equal(kisayolBul({ key: 'Enter', code: 'Enter' }, null).eylem, 'elAcikKoy');
  assert.equal(kisayolBul({ key: 'Enter', code: 'Enter' }, 'deste').eylem, 'elAcikKoy');
  assert.equal(kisayolBul({ key: 'Enter', code: 'Enter', shiftKey: true }, 'kart').eylem, 'elKapaliKoy');
  assert.ok(listeGruplari().flatMap((g) => g.satirlar).some((r) => r.etiket === 'Alt+tık'));
  // NumLock kapalıyken sayı tuşu ok adı olur: rakam sayılmaz.
  assert.equal(tusAdi({ key: 'ArrowUp', code: 'Numpad8' }), 'ArrowUp');
  // Liste her satırı gruplar halinde verir.
  assert.equal(listeGruplari().flatMap((g) => g.satirlar).length, KISAYOLLAR.length);
  assert.deepEqual(listeGruplari().map((g) => g.grup), GRUPLAR);
});

// ---------- kontrol.bagla: klavye ve desteye ekleme ----------
async function kisayolDuzeni(oz = {}) {
  const { bagla } = await yukle('kontrol');
  const olaylar = {};
  const tuval = { addEventListener: (o, f) => { olaylar[o] = f; }, removeEventListener() {}, focus() {}, setPointerCapture() {}, releasePointerCapture() {} };
  const d = { yer: { id: 'd1', masa: [5, 5] }, islemler: [], birakmalar: [], kameralar: [], bildirimler: [], menuler: [], liste: 0, secili: null, temizlendi: 0, yerel: [], kaldirilan: [], haricler: [], elOlaylar: [], ipuclari: [], tutlar: [], vurgular: [] };
  const sonuclar = { cek: { idler: ['b9'] }, zarlar: { degerler: [{ id: 'z1', deger: 3 }, { id: 'z2', deger: 5 }, { id: 'z3', deger: 1 }], toplam: 9 } };
  const ag = {
    tut: (id) => { d.tutlar.push(id); return Promise.resolve({}); },
    tasi() {},
    birak: (...a) => { d.birakmalar.push(a); return Promise.resolve({}); },
    islem: (o) => { d.islemler.push(o); return Promise.resolve(sonuclar[o.tur] || {}); },
  };
  let kam = { hedef: [0, 20], uzaklik: 120, egim: 45, yon: 0 }; // HAZIR.koltugum
  const kontrol = bagla(tuval, {
    cizim: {
      isin: (x, y, haric) => (d.yer.id === haric ? { id: null, masa: d.yer.masa } : d.yer),
      vurgula: (id) => d.vurgular.push(id),
      kaldir: (id, acik) => d.kaldirilan.push([id, acik]),
    },
    ag,
    hud: {
      toast: (m) => d.bildirimler.push(m), menu: (...a) => d.menuler.push(a), kisayollar: () => d.liste++, secili: () => d.secili,
      seciliTemizle: () => { d.temizlendi++; }, elOlay: (o) => { d.elOlaylar.push(o); }, ipucu: (o) => d.ipuclari.push(o),
    },
    kameraAl: () => kam,
    kameraKoy: (k) => { kam = k; d.kameralar.push(k); },
    bul: (id) => ({ id, tur: id.startsWith('d') ? 'deste' : id.startsWith('z') ? 'zar' : 'kart', x: 0, z: 0 }),
    yerel: (id, x) => d.yerel.push([id, x ?? null]),
    ...oz,
  });
  const fare = (tur, x = 10, y = 10) => ({ type: tur, button: 0, pointerType: 'mouse', pointerId: 1, clientX: x, clientY: y, ctrlKey: false, preventDefault() {} });
  const tus = (key, oz = {}) => {
    const e = { key, code: oz.code || (/^\d$/.test(key) ? 'Digit' + key : ''), shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, ...oz, preventDefault() { e.engellendi = true; } };
    olaylar.keydown(e);
    return e;
  };
  const imlec = () => olaylar.pointermove(fare('pointermove', 50, 50));
  return { olaylar, d, kontrol, fare, tus, imlec, kam: () => kam };
}

test('kontrol: destenin üstünde rakam o kadar kartı ele çeker, 0 = 10; K karıştırır, H tek kart', async () => {
  const { d, kontrol, tus, imlec } = await kisayolDuzeni();
  imlec();
  tus('3');
  tus('0', { code: 'Numpad0' });
  tus('K');
  tus('h');
  assert.deepEqual(d.islemler, [
    { tur: 'cek', id: 'd1', hedef: 'el', adet: 3 },
    { tur: 'cek', id: 'd1', hedef: 'el', adet: 10 },
    { tur: 'karistir', id: 'd1' },
    { tur: 'cek', id: 'd1', hedef: 'el', adet: 1 },
  ]);
  assert.equal(d.kameralar.length, 0); // 1/2/3 artık kamera değil
  kontrol.coz();
});

test('kontrol: kartın üstünde H eline alır, rakam bir şey yapmaz; zarın üstünde R, Shift+R bütün zarlar ve toplam bildirimi', async () => {
  const { d, kontrol, tus, imlec } = await kisayolDuzeni();
  imlec();
  d.yer = { id: 'k1', masa: [1, 1] };
  tus('h');
  const e = tus('2');
  assert.equal(e.engellendi, undefined);
  assert.deepEqual(d.islemler, [{ tur: 'elineAl', id: 'k1' }]);
  d.islemler.length = 0;
  d.yer = { id: 'z1', masa: [1, 1] };
  tus('r');
  tus('R', { shiftKey: true });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(d.islemler, [{ tur: 'zar', id: 'z1' }, { tur: 'zarlar' }]);
  assert.ok(d.bildirimler.includes('Zarlar: 3, 5, 1 — toplam 9'), JSON.stringify(d.bildirimler));
  // Shift+R masanın boş yerinde de çalışır.
  d.yer = { id: null, masa: [1, 1] };
  d.islemler.length = 0;
  tus('R', { shiftKey: true });
  assert.deepEqual(d.islemler, [{ tur: 'zarlar' }]);
  kontrol.coz();
});

test('kontrol: C hazır açılar arasında sırayla geçer, ? listeyi açar, imleç tuval dışındayken hedef kısayolu çalışmaz', async () => {
  const { d, kontrol, tus, olaylar, imlec, kam } = await kisayolDuzeni();
  tus('3'); // imleç hiç tuvalde olmadı
  assert.deepEqual(d.islemler, []);
  tus('c'); // koltuğum -> elim
  assert.equal(kam().uzaklik, 70);
  tus('c'); // elim -> üstten
  assert.equal(kam().uzaklik, 170);
  tus('c'); // üstten -> koltuğum
  assert.equal(kam().uzaklik, 120);
  tus('?', { code: 'Slash', shiftKey: true });
  assert.equal(d.liste, 1);
  imlec();
  olaylar.pointerleave();
  tus('3');
  assert.deepEqual(d.islemler, []);
  kontrol.coz();
});

test('kontrol: taşırken desteye tıklamak kartı desteye ekler (bırakma değil); hata olursa kart yerine döner', async () => {
  const { d, kontrol, olaylar, fare } = await kisayolDuzeni();
  d.yer = { id: 'k1', masa: [1, 1] };
  olaylar.pointerdown(fare('pointerdown', 10, 10));
  olaylar.pointerup(fare('pointerup', 10, 10)); // tıkla-al: taşıma durumu
  await new Promise((r) => setTimeout(r, 5));
  d.yer = { id: 'd1', masa: [20, 20] }; // imleç destenin üstünde
  olaylar.pointermove(fare('pointermove', 60, 60));
  olaylar.pointerdown(fare('pointerdown', 60, 60));
  olaylar.pointerup(fare('pointerup', 60, 60));
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(d.islemler, [{ tur: 'desteyeEkle', id: 'k1', desteId: 'd1' }]);
  assert.deepEqual(d.birakmalar, []); // birak yok
  assert.deepEqual(d.yerel.at(-1), ['k1', null]);
  kontrol.coz();
});

test('kontrol: A taşınan kartı imlecin altındaki desteye ekler; elde seçili kart varken desteye tıklamak onu ekler', async () => {
  const { d, kontrol, olaylar, fare, tus } = await kisayolDuzeni();
  d.yer = { id: 'k1', masa: [1, 1] };
  olaylar.pointerdown(fare('pointerdown', 10, 10));
  olaylar.pointerup(fare('pointerup', 10, 10));
  await new Promise((r) => setTimeout(r, 5));
  d.yer = { id: 'd1', masa: [20, 20] };
  olaylar.pointermove(fare('pointermove', 60, 60));
  const e = tus('a');
  assert.equal(e.engellendi, true);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(d.islemler, [{ tur: 'desteyeEkle', id: 'k1', desteId: 'd1' }]);
  assert.deepEqual(d.birakmalar, []);
  // El istakasında seçili kart: A ve tıklama el seçimine desteTik olarak gider (ekleme kararı el-secim.mjs'te).
  d.islemler.length = 0;
  d.secili = 'b77';
  tus('a');
  olaylar.pointerdown(fare('pointerdown', 60, 60));
  olaylar.pointerup(fare('pointerup', 60, 60));
  assert.deepEqual(d.elOlaylar, [{ tur: 'desteTik', id: 'd1' }, { tur: 'desteTik', id: 'd1' }]);
  assert.deepEqual(d.islemler, []);
  // Seçili kart yokken A (elde ya da taşınan kart da yok) bir şey yapmaz.
  d.secili = null;
  d.islemler.length = 0;
  tus('a');
  assert.deepEqual(d.islemler, []);
  kontrol.coz();
});

test('kisayollar: Türkçe Q ve AZERTY düzenlerinde simgeler e.key ile çözülür, rakam koduna kapılmaz', async () => {
  const { tusAdi, kisayolBul } = await yukle('kisayollar');
  // Türkçe Q: '+' = Shift+4 (Digit4), '=' = Shift+0 (Digit0)
  assert.equal(tusAdi({ key: '+', code: 'Digit4', shiftKey: true }), '+');
  assert.equal(kisayolBul({ key: '+', code: 'Digit4', shiftKey: true }, 'deste').eylem, 'yaklas'); // deste üstünde de yakınlaştırır
  assert.equal(kisayolBul({ key: '=', code: 'Digit0', shiftKey: true }, 'deste').eylem, 'yaklas');
  assert.equal(kisayolBul({ key: '+', code: 'Equal' }, null).eylem, 'yaklas');
  assert.equal(kisayolBul({ key: '=', code: 'Equal' }, null).eylem, 'yaklas');
  // Türkçe Q: '4' ve '0' normal rakamdır
  assert.equal(kisayolBul({ key: '4', code: 'Digit4' }, 'deste').eylem, 'cek');
  // AZERTY: '-' Digit6 üstünde, '?' KeyM üstünde (Shift+,)
  assert.equal(tusAdi({ key: '-', code: 'Digit6' }), '-');
  assert.equal(kisayolBul({ key: '-', code: 'Digit6' }, 'deste').eylem, 'yaklas');
  assert.equal(kisayolBul({ key: '?', code: 'KeyM', shiftKey: true }, null).eylem, 'liste');
  assert.equal(kisayolBul({ key: '?', code: 'KeyM', shiftKey: true }, 'deste').eylem, 'liste'); // menü açmaz
  // AZERTY: rakamlar Shift ister; key '&' iken Digit1 yedeği rakam sayılır
  assert.equal(tusAdi({ key: '&', code: 'Digit1', shiftKey: false }), '1');
  assert.equal(tusAdi({ key: '1', code: 'Digit1', shiftKey: true }), '1');
});

test('kontrol: deste/zar taşırken desteye tıklamak ve A desteyeEkle göndermez, normal bırakır', async () => {
  const { d, kontrol, olaylar, fare, tus } = await kisayolDuzeni();
  d.yer = { id: 'd2', masa: [1, 1] }; // taşıdığım parça bir deste
  olaylar.pointerdown(fare('pointerdown', 10, 10));
  olaylar.pointerup(fare('pointerup', 10, 10)); // tıkla-al
  await new Promise((r) => setTimeout(r, 5));
  d.yer = { id: 'd1', masa: [20, 20] };
  olaylar.pointermove(fare('pointermove', 60, 60));
  tus('a');
  olaylar.pointerdown(fare('pointerdown', 60, 60));
  olaylar.pointerup(fare('pointerup', 60, 60));
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(d.islemler.filter((o) => o.tur === 'desteyeEkle'), []);
  assert.deepEqual(d.birakmalar, [['d2', 20, 20]]); // birleşme birak ile (sunucuda YAPISMA)
  kontrol.coz();
});

test('kontrol: basılı tutulan tuş (repeat) çekme/karıştırma/atma/eklemeyi yinelemez', async () => {
  const { d, kontrol, tus, imlec } = await kisayolDuzeni();
  imlec();
  tus('3'); tus('3', { repeat: true }); tus('3', { repeat: true });
  tus('k'); tus('k', { repeat: true });
  tus('R', { shiftKey: true }); tus('R', { shiftKey: true, repeat: true });
  assert.deepEqual(d.islemler.map((o) => o.tur), ['cek', 'karistir', 'zarlar']);
  // Kamera tuşları deste üstündeyken de her tekrarda çalışır.
  const once = d.kameralar.length;
  tus('ArrowLeft'); for (let i = 0; i < 4; i++) tus('ArrowLeft', { repeat: true });
  assert.equal(d.kameralar.length - once, 5);
  tus('+'); for (let i = 0; i < 4; i++) tus('+', { repeat: true });
  assert.equal(d.kameralar.length - once, 10);
  tus('q'); for (let i = 0; i < 4; i++) tus('q', { repeat: true });
  assert.equal(d.kameralar.length - once, 15);
  kontrol.coz();
});

test('kontrol: taşıdığım kartı H ele alınca tutuş biter, sonraki tıklama birak göndermez', async () => {
  const { d, kontrol, olaylar, fare, tus } = await kisayolDuzeni();
  d.yer = { id: 'k1', masa: [1, 1] };
  olaylar.pointerdown(fare('pointerdown', 10, 10));
  olaylar.pointerup(fare('pointerup', 10, 10));
  await new Promise((r) => setTimeout(r, 5));
  olaylar.pointermove(fare('pointermove', 60, 60));
  tus('h');
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(d.islemler, [{ tur: 'elineAl', id: 'k1' }]);
  d.yer = { id: null, masa: [30, 30] };
  olaylar.pointerdown(fare('pointerdown', 70, 70));
  olaylar.pointerup(fare('pointerup', 70, 70));
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(d.birakmalar, []);
  kontrol.coz();
});

test('kontrol: Esc el seçimine esc olarak gider; A desteTik', async () => {
  const { d, kontrol, tus, imlec } = await kisayolDuzeni();
  imlec();
  d.secili = 'b5';
  tus('a');
  tus('Escape');
  assert.deepEqual(d.elOlaylar, [{ tur: 'desteTik', id: 'd1' }, { tur: 'esc' }]);
  assert.deepEqual(d.islemler, []);
  kontrol.coz();
});

test('kontrol: elde seçili kart varken masaya tık koyar (Alt: kapalı), masa dışı tık kaldırır; masadaki parçayı tutmaz, sürükleme kamerayı kaydırır', async () => {
  const { d, kontrol, olaylar, fare } = await kisayolDuzeni();
  const tik = (x, y, oz = {}) => {
    olaylar.pointerdown({ ...fare('pointerdown', x, y), ...oz });
    olaylar.pointerup({ ...fare('pointerup', x + 1, y), ...oz }); // 4 px altı kıpırdama tık sayılır
  };
  d.secili = 'b5';
  d.yer = { id: null, masa: [7, 8] };
  tik(10, 10);
  tik(10, 10, { altKey: true });
  d.yer = { id: 'k1', masa: [3, 4] }; // masadaki bir kartın üstü: tutulmaz, kart oraya konur
  tik(10, 10);
  d.yer = { id: null, masa: null }; // ufuk (masa düzlemi yok)
  tik(10, 10);
  d.yer = { id: null, masa: [140, 0] }; // masa yüzeyinin sınırı ötesi
  tik(10, 10);
  // Sürükleme: kamera kayar, el olayı yok.
  d.yer = { id: null, masa: [7, 8] };
  const once = d.kameralar.length;
  olaylar.pointerdown(fare('pointerdown', 10, 10));
  olaylar.pointermove(fare('pointermove', 40, 40));
  olaylar.pointerup(fare('pointerup', 40, 40));
  assert.ok(d.kameralar.length > once);
  // Dokunmatikte ikinci parmak (kıstırma) tıklamayı iptal eder.
  olaylar.pointerdown({ ...fare('pointerdown', 10, 10), pointerType: 'touch', pointerId: 5 });
  olaylar.pointerdown({ ...fare('pointerdown', 90, 90), pointerType: 'touch', pointerId: 6 });
  olaylar.pointerup({ ...fare('pointerup', 90, 90), pointerType: 'touch', pointerId: 6 });
  olaylar.pointerup({ ...fare('pointerup', 10, 10), pointerType: 'touch', pointerId: 5 });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(d.elOlaylar, [
    { tur: 'masaTik', x: 7, z: 8, alt: false },
    { tur: 'masaTik', x: 7, z: 8, alt: true },
    { tur: 'masaTik', x: 3, z: 4, alt: false },
    { tur: 'bosTik' },
    { tur: 'bosTik' },
  ]);
  assert.deepEqual(d.tutlar, []);
  assert.deepEqual(d.islemler, []);
  assert.deepEqual(d.birakmalar, []);
  // Seçim yokken aynı tık masadaki kartı tutar (eski akış).
  d.secili = null;
  d.yer = { id: 'k1', masa: [3, 4] };
  olaylar.pointerdown(fare('pointerdown', 10, 10));
  assert.deepEqual(d.tutlar, ['k1']);
  kontrol.coz();
});

test('kontrol: Enter / Shift+Enter seçili el kartını oynar; seçim yokken Enter bir şey yapmaz', async () => {
  const { d, kontrol, tus, imlec } = await kisayolDuzeni();
  imlec(); // imleç destenin üstünde olsa da Enter el kartı içindir
  d.secili = 'b5';
  const e1 = tus('Enter', { code: 'Enter' });
  const e2 = tus('Enter', { code: 'Enter', shiftKey: true });
  tus('Enter', { code: 'Enter', repeat: true }); // basılı tutulunca yinelenmez
  assert.equal(e1.engellendi, true);
  assert.equal(e2.engellendi, true);
  assert.deepEqual(d.elOlaylar, [{ tur: 'enter', shift: false }, { tur: 'enter', shift: true }]);
  d.secili = null;
  d.elOlaylar.length = 0;
  const e3 = tus('Enter', { code: 'Enter' });
  assert.equal(e3.engellendi, undefined);
  assert.deepEqual(d.elOlaylar, []);
  assert.deepEqual(d.islemler, []);
  kontrol.coz();
});

test('kontrol: seçili el kartıyla imleç ipucu (masa/deste/yok) ve yalnız deste vurgusu', async () => {
  const { d, kontrol, olaylar, fare } = await kisayolDuzeni();
  d.secili = 'b5';
  d.yer = { id: 'd1', masa: [1, 1] };
  olaylar.pointermove(fare('pointermove', 20, 30));
  d.yer = { id: 'k1', masa: [2, 2] };
  olaylar.pointermove({ ...fare('pointermove', 21, 31), altKey: true });
  d.yer = { id: null, masa: null };
  olaylar.pointermove(fare('pointermove', 22, 32));
  olaylar.pointerleave();
  assert.deepEqual(d.ipuclari, [
    { x: 20, y: 30, hedef: 'deste', alt: false },
    { x: 21, y: 31, hedef: 'masa', alt: true },
    { x: 22, y: 32, hedef: null, alt: false },
    null,
  ]);
  // Seçiliyken masadaki kart vurgulanmaz (tık onu tutmaz, oraya koyar); deste vurgulanır.
  assert.deepEqual(d.vurgular.slice(0, 2), ['d1', null]);
  kontrol.coz();
});

test('kontrol: yalnizKamera parça tutmaz, parçanın üstünden sürükleme kamerayı kaydırır, hedef kısayolu çalışmaz', async () => {
  const { d, kontrol, olaylar, fare, tus } = await kisayolDuzeni({ yalnizKamera: true });
  d.yer = { id: 'k1', masa: [3, 4] };
  olaylar.pointerdown(fare('pointerdown', 10, 10));
  olaylar.pointermove(fare('pointermove', 40, 40));
  olaylar.pointerup(fare('pointerup', 40, 40));
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(d.tutlar, []);
  assert.ok(d.kameralar.length > 0);
  // İmleç k1 üstündeyken hedef kısayolları, '?' listesi, Shift+R ve sağ tık menüsü kapalı.
  olaylar.pointermove(fare('pointermove', 50, 50));
  tus('k');
  tus('1');
  tus('h');
  tus('?', { code: 'Slash', shiftKey: true });
  tus('R', { shiftKey: true });
  olaylar.contextmenu({ ...fare('contextmenu', 50, 50), button: 2 });
  assert.deepEqual(d.islemler, []);
  assert.equal(d.liste, 0);
  assert.deepEqual(d.menuler, []);
  assert.deepEqual(d.vurgular, []);
  // Kamera tuşları aynen çalışır.
  const once = d.kameralar.length;
  tus('ArrowLeft');
  tus('c');
  assert.equal(d.kameralar.length, once + 2);
  kontrol.coz();
});

test('kontrol: kurallı oyunda C tuşu oturtulmuş kameraya döner (hazir)', async () => {
  const cerceve = { hedef: [0, -15], uzaklik: 198, egim: 65, yon: 0, ust: 247 };
  const { d, kontrol, tus } = await kisayolDuzeni({ yalnizKamera: true, hazir: () => cerceve });
  tus('c');
  tus('c');
  assert.deepEqual(d.kameralar, [cerceve, cerceve]);
  assert.notEqual(d.kameralar[0].hedef, cerceve.hedef, 'kopya verilir');
  kontrol.coz();
  // hazir null: hazır açılar arasında geçilir
  const b = await kisayolDuzeni({ hazir: () => null });
  b.tus('c');
  assert.equal(b.d.kameralar[0].uzaklik, 70); // koltugum -> elim
  b.kontrol.coz();
});

test('kamera: sinirla ust ile uzaklık sınırını açar (en çok UZAK.enUst), kaydır/yaklaş korur', async () => {
  const k = await yukle('kamera');
  assert.equal(k.sinirla({ uzaklik: 300 }).uzaklik, 220);
  assert.equal(k.sinirla({ uzaklik: 9999 }).ust, undefined);
  const c = k.sinirla({ hedef: [0, 0], uzaklik: 300, egim: 65, yon: 0, ust: 320 });
  assert.deepEqual(c, { hedef: [0, 0], uzaklik: 300, egim: 65, yon: 0, ust: 320 });
  assert.equal(k.yaklas(c, 0.5).uzaklik, 320);
  assert.equal(k.kaydir(c, 10, 0).ust, 320);
  assert.equal(k.dondur(c, 10).ust, 320);
  assert.equal(k.sinirla({ uzaklik: 9999, ust: 9999 }).uzaklik, k.UZAK.enUst);
  assert.equal(k.sinirla({ uzaklik: 200, ust: 10 }).ust, 220); // ust 220'den aşağı inmez
});

test('kamera: izdus cizim geometrisiyle; hedef tuvalin ortası, yakın kenar aşağıda, yon döndürür', async () => {
  const k = await yukle('kamera');
  const kam = { hedef: [0, 0], uzaklik: 200, egim: 65, yon: 0 };
  assert.deepEqual(k.izdus(kam, [0, 0], 1000, 600), [500, 300]);
  const yakin = k.izdus(kam, [0, 50], 1000, 600);
  const uzak = k.izdus(kam, [0, -50], 1000, 600);
  assert.ok(yakin[1] > 300 && uzak[1] < 300);
  assert.ok(300 - uzak[1] < yakin[1] - 300, 'perspektif: uzak taraf küçük görünür');
  const sag = k.izdus(kam, [50, 0], 1000, 600);
  assert.ok(sag[0] > 500 && Math.abs(sag[1] - 300) < 1e-9);
  // yon 90: masanın +z'si ekranın sağı
  const d = k.izdus({ ...kam, yon: 90 }, [0, 50], 1000, 600);
  assert.ok(d[0] > 500 && Math.abs(d[1] - 300) < 1e-6);
  // Tam üstten (egim 80), dikey FOV 45: hedefteki yarı yükseklik uzaklik * tan(22.5)
  const ust = { hedef: [0, 0], uzaklik: 100, egim: 90, yon: 0 };
  const kenar = k.izdus(ust, [0, -100 * Math.tan(Math.PI / 8)], 800, 600);
  assert.ok(Math.abs(kenar[1]) < 1e-6);
});

test('kamera: cerceve bütün noktaları tuvale ve engellerin dışına sığdıran en küçük uzaklığı verir', async () => {
  const k = await yukle('kamera');
  const noktalar = [[-110, 0], [110, 0], [0, -75], [0, 75]];
  const sec = { en: 1000, boy: 650, egim: 65 };
  const d = k.cerceve(noktalar, sec);
  const icinde = (uz, en, boy, engeller = []) => noktalar.every((n) => {
    const [x, y] = k.izdus({ hedef: [0, 0], uzaklik: uz, egim: 65, yon: 0 }, n, en, boy);
    return x >= 6 && x <= en - 6 && y >= 6 && y <= boy - 6 && !engeller.some((r) => x > r.x0 - 6 && x < r.x1 + 6 && y > r.y0 - 6 && y < r.y1 + 6);
  });
  assert.ok(icinde(d, 1000, 650));
  assert.ok(!icinde(d - 2, 1000, 650), 'bir adım yakını sığmaz');
  // Dar (dikey) tuval daha uzak kamera ister
  assert.ok(k.cerceve(noktalar, { ...sec, en: 390, boy: 600 }) > d);
  // Alttaki istaka bandı yakın koltuğu yukarı iter: uzaklık artar, nokta bandın üstünde kalır
  const engeller = [{ x0: 0, y0: 560, x1: 1000, y1: 650 }];
  const de = k.cerceve(noktalar, { ...sec, engeller });
  assert.ok(de > d && icinde(de, 1000, 650, engeller));
  // Sığmazsa üst sınır
  assert.equal(k.cerceve(noktalar, { ...sec, engeller: [{ x0: 0, y0: 0, x1: 1000, y1: 650 }] }), k.UZAK.enUst);
  // cerceveAra: hedef ancak uzaklığı en az 6 kısaltıyorsa kayar; sol üst panel varsa kaydırma daha yakın kamera verir
  const a0 = k.cerceveAra(noktalar, sec);
  assert.ok(a0.hedef[0] === 0 && a0.hedef[1] === 0 ? a0.uzaklik === d : a0.uzaklik <= d - 6);
  assert.deepEqual(k.cerceveAra([[-5, -5], [5, 5]], sec), { hedef: [0, 0], uzaklik: 60 });
  const panel = [{ x0: 8, y0: 8, x1: 308, y1: 330 }];
  const ara = k.cerceveAra(noktalar, { ...sec, engeller: panel });
  assert.ok(ara.uzaklik < k.cerceve(noktalar, { ...sec, engeller: panel }));
  assert.equal(k.cerceve(noktalar, { ...sec, engeller: panel, hedef: ara.hedef }), ara.uzaklik);
});

test('kural-hud: sureKaldi kendi süremi yerel saat farkıyla verir, süre yoksa null', async () => {
  const { sureKaldi } = await yukle('kural-hud');
  const game = { me: 'Ali', now: 1000, deadlines: { Ali: 31000 } };
  // İstemci saati sunucudan 5 sn ileride: yerel 6000 = sunucu 1000 (30 sn kaldı); yerel 11000 = sunucu 6000 (25 sn).
  assert.equal(sureKaldi(game, 6000, 5000), 30);
  assert.equal(sureKaldi(game, 11000, 5000), 25);
  assert.equal(sureKaldi(game, 11500, 5000), 25); // kesirli saniye yukarı yuvarlanır (24,5 -> 25)
  assert.equal(sureKaldi({ ...game, deadlines: {} }, 6000, 5000), null);
  assert.equal(sureKaldi({ ...game, deadlines: { Veli: 31000 } }, 6000, 5000), null);
  assert.equal(sureKaldi(game, 40000, 5000), 0); // süre geçti
});

test('kural-hud: siraMetni dağıtım beklemesini, kendi sıramı ve başkasının sırasını ayırır', async () => {
  const { siraMetni, dagitiliyor } = await yukle('kural-hud');
  const game = { me: 'Ali', now: 1000, turn: 'Ali', hold: null };
  assert.equal(siraMetni(game, 1000, 0), 'Sıra sende');
  assert.equal(siraMetni({ ...game, turn: 'Veli' }, 1000, 0), 'Sıra: Veli');
  assert.equal(siraMetni({ ...game, hold: 3000 }, 1000, 0), 'Kartlar dağıtılıyor…');
  assert.equal(dagitiliyor({ ...game, hold: 3000 }, 1000, 0), true);
  // Bekleme sunucu saatine göre bitti (yerel saat 2 sn ileride): sıra metnine döner.
  assert.equal(dagitiliyor({ ...game, hold: 3000 }, 5500, 2000), false);
  assert.equal(siraMetni({ ...game, hold: 3000 }, 5500, 2000), 'Sıra sende');
  assert.equal(siraMetni({ ...game, turn: null }, 1000, 0), '');
  assert.equal(siraMetni({ ...game, done: true }, 1000, 0), '');
});

test('kural-hud: sonucBasligi berabere, kazandın (takımda da) ya da kazananın adı', async () => {
  const { sonucBasligi } = await yukle('kural-hud');
  const st = (a, b) => [{ name: a[0], score: a[1] }, { name: b[0], score: b[1] }];
  assert.equal(sonucBasligi({ me: 'Ali', standings: st(['Ali', 30], ['Veli', 10]) }), 'Kazandın!');
  assert.equal(sonucBasligi({ me: 'Ali', standings: st(['Veli & Ali', 30], ['Can & Cem', 10]) }), 'Kazandın!');
  assert.equal(sonucBasligi({ me: 'Ali', standings: st(['Veli', 30], ['Ali', 10]) }), 'Veli kazandı');
  assert.equal(sonucBasligi({ me: 'Ali', standings: st(['Veli', 10], ['Ali', 10]) }), 'Berabere');
  assert.equal(sonucBasligi({ me: 'Ali', standings: [] }), '');
});

test('kural-hud: siralamaSiniflari beraberlikte birinciyi vurgulamaz; kendi (takım) satırımı işaretler', async () => {
  const { siralamaSiniflari } = await yukle('kural-hud');
  const st = (...r) => r.map(([name, score]) => ({ name, score }));
  assert.deepEqual(siralamaSiniflari({ me: 'Ali', standings: st(['Ali', 10], ['Veli', 10]) }), ['ben', '']);
  assert.deepEqual(siralamaSiniflari({ me: 'Ali', standings: st(['Veli', 30], ['Ali', 10]) }), ['kazanan', 'ben']);
  assert.deepEqual(siralamaSiniflari({ me: 'Ali', standings: st(['Can & Cem', 30], ['Veli & Ali', 10]) }), ['kazanan', 'ben']);
  assert.deepEqual(siralamaSiniflari({ me: 'Ali', standings: st(['Veli & Ali', 30], ['Can & Cem', 10]) }), ['ben kazanan', '']);
  assert.deepEqual(siralamaSiniflari({ me: 'Ali', standings: [] }), []);
  assert.deepEqual(siralamaSiniflari({ me: 'İzleyen', standings: st(['A', 5], ['B', 5], ['C', 1]) }), ['', '', '']);
});

test('zarOzeti: atlanan zar varsa bildirir', async () => {
  const { zarOzeti } = await yukle('kisayollar');
  const r = { degerler: [{ id: 'a', deger: 2 }, { id: 'b', deger: 4 }], toplam: 6, atlanan: 0 };
  assert.equal(zarOzeti(r), 'Zarlar: 2, 4 — toplam 6');
  assert.equal(zarOzeti({ ...r, atlanan: 2 }), 'Zarlar: 2, 4 — toplam 6 (2 zar atılmadı)');
});

// ---- kural-hud: küçük sahte DOM (yalnız kur/goster/ciz'in kullandıkları) ----
function sahteDom() {
  const yeni = (tag) => {
    const e = {
      tagName: tag.toUpperCase(), children: [], parentElement: null, attrs: {}, dataset: {}, style: { setProperty() {} },
      hidden: false, disabled: false, onclick: null, _metin: '', className: '',
      get classList() {
        const ad = () => this.className.split(/\s+/).filter(Boolean);
        return {
          add: (...c) => { this.className = [...new Set([...ad(), ...c])].join(' '); },
          remove: (...c) => { this.className = ad().filter((x) => !c.includes(x)).join(' '); },
          contains: (c) => ad().includes(c),
          toggle: (c, zorla) => {
            const var_ = ad().includes(c);
            const olsun = zorla === undefined ? !var_ : Boolean(zorla);
            if (olsun) this.classList.add(c); else this.classList.remove(c);
            return olsun;
          },
        };
      },
      get textContent() { return this._metin + this.children.map((c) => c.textContent).join(''); },
      set textContent(v) { this.children = []; this._metin = String(v); },
      get childElementCount() { return this.children.length; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      append(...c) { for (const x of c) { x.parentElement = this; this.children.push(x); } },
      replaceChildren(...c) { this.children = []; this._metin = ''; this.append(...c); },
      remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((x) => x !== this); },
      contains(x) { for (let p = x; p; p = p.parentElement) if (p === this) return true; return false; },
      querySelectorAll(sec) {
        const out = [];
        const gez = (e) => { for (const c of e.children) { if (eslesir(c, sec)) out.push(c); gez(c); } };
        gez(this);
        return out;
      },
      querySelector(sec) { return this.querySelectorAll(sec)[0] || null; },
      focus() { globalThis.document.activeElement = this; },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 40, width: 100, height: 40 }),
      getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }),
      toBlob() {},
    };
    return e;
  };
  const eslesir = (e, sec) => {
    if (sec === '[data-odak]') return e.dataset.odak !== undefined;
    if (sec.startsWith('.')) return sec.slice(1).split(':')[0].split('.').every((c) => e.className.split(' ').includes(c));
    return e.tagName === sec.toUpperCase();
  };
  return { createElement: yeni, activeElement: null, documentElement: yeni('html') };
}

test('kural-hud: Oyunu bitir düğmesi görünümler arasında aynı öğe; seçim şeridi ayrı; dar ekran Skor düğmesi aria-expanded', async () => {
  const eski = { document: globalThis.document };
  globalThis.document = sahteDom();
  try {
    const { kur } = await yukle('kural-hud');
    const kap = document.createElement('div');
    const giden = [];
    const hud = kur(kap, { ag: { oyun: (tur, key) => giden.push([tur, key]), hamle: async () => ({}) } });
    const panel = kap.querySelector('.masa-kural-panel');
    const serit = kap.querySelector('.masa-kural-serit');
    const bul = (metin) => kap.querySelectorAll('button').find((b) => b.textContent === metin);
    const game = (o = {}) => ({ id: 1, me: 'Ali', players: ['Ali', 'Veli'], humans: ['Ali', 'Veli'], turn: 'Ali', done: false, now: 0, ...o });
    const sahne = (hud) => ({ el: [], hud, baslik: 'Batak' });
    const secim = { tur: 'secim', baslik: 'İhale', secenekler: [{ etiket: 'Pas', hamle: { type: 'pass' } }, { etiket: '7', hamle: { type: 'bid', n: 7 } }] };
    const skor = { tur: 'skor', satirlar: [{ ad: 'Ali', puan: 0 }, { ad: 'Veli', puan: 0 }] };
    hud.goster({ key: 'batak', game: game() }, sahne([skor, secim]));
    const bitir = bul('Oyunu bitir');
    assert.ok(bitir);
    // Seçim panelde değil şeritte
    assert.equal(serit.hidden, false);
    assert.ok(serit.contains(bul('Pas')) && !panel.contains(bul('Pas')));
    assert.ok(panel.contains(kap.querySelector('.masa-kural-skor')));
    // Yeni görünüm: düğme aynı öğe kalır (arada gelen tıklama kaybolmaz)
    bitir.onclick();
    assert.equal(bitir.textContent, 'Emin misin? Tekrar bas');
    assert.ok(bitir.className.includes('danger'));
    hud.goster({ key: 'batak', game: game({ turn: 'Veli' }) }, sahne([skor]));
    assert.equal(bul('Emin misin? Tekrar bas'), bitir);
    assert.equal(serit.hidden, true, 'seçim yoksa şerit gizli');
    bitir.onclick();
    assert.deepEqual(giden, [['bitir', 'batak']]);
    assert.equal(bitir.textContent, 'Oyunu bitir');
    // Skor düğmesi: başta kapalı (dar ekranda CSS öğeleri gizler), basınca açılır
    const ac = kap.querySelector('.masa-kural-ac');
    assert.equal(ac.getAttribute('aria-expanded'), 'false');
    assert.equal(ac.getAttribute('aria-controls'), 'masa-kural-ogeler');
    assert.ok(panel.className.includes('ozet'));
    ac.onclick();
    assert.equal(ac.getAttribute('aria-expanded'), 'true');
    assert.ok(!panel.className.includes('ozet'));
    // Bitince panel 'bitti' sınıfı alır (dar ekranda uzun olabilir); bitir gizlenir
    hud.goster({ key: 'batak', game: game({ done: true, standings: [{ name: 'Ali', score: 3 }, { name: 'Veli', score: 3 }] }) }, sahne([skor]));
    assert.ok(panel.className.includes('bitti'));
    assert.equal(kap.querySelector('.masa-kural-alt').hidden, true);
    const satirlar = kap.querySelector('.masa-kural-siralama').children;
    assert.deepEqual(satirlar.map((li) => li.className), ['ben', ''], 'beraberlikte birinci vurgulanmaz');
    hud.gizle();
    assert.equal(ac.getAttribute('aria-expanded'), 'false');
    hud.coz();
  } finally {
    globalThis.document = eski.document;
  }
});
