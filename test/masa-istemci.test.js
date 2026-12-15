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
