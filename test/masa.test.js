// Masa (Serbest masa) sunucu bağlayıcısı: kilit, kişiye özel görünüm, yönetim, hız sınırı, resim.
require('./preload');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, client, ack, http, next } = require('./helpers');

let srv;
const ADMIN = 'test:osyalcin';
const sockets = [];
const KILIT_HATA = 'Masa kilitli; yalnız oda sahibi değiştirebilir.';
const TUTULU = 'Bu parçayı başkası tutuyor.';
// Geçerli en küçük PNG (imza + IHDR/IDAT/IEND).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

before(async () => {
  srv = await startServer({ env: { REJOIN_GRACE_MS: '200' } });
  const r = await http(srv.url, 'POST', '/auth/register', { body: { name: 'Msahip', password: 'hesap-sifre' } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
});
after(async () => {
  for (const s of sockets) s.close();
  await srv?.stop();
});

let seq = 0;
async function oda(owner = 'Msahip') {
  const r = await http(srv.url, 'POST', '/rooms', { token: ADMIN, body: { name: `Masa ${++seq}`, owner } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.json.room.id;
}
async function girdi(id, name) {
  const s = await client(srv.url, name);
  sockets.push(s);
  const r = await ack(s, 'join', { token: s.token, clientId: name + seq, room: id });
  assert.equal(r.error, undefined, JSON.stringify(r));
  return s;
}
// İki kişi aynı odada, masayı açmış.
async function ikili() {
  const id = await oda();
  const ali = await girdi(id, 'Ali');
  const veli = await girdi(id, 'Veli');
  const a = await ack(ali, 'masa:ac');
  const v = await ack(veli, 'masa:ac');
  return { id, ali, veli, a, v };
}
const sessiz = (s, event, ms = 300) => new Promise((resolve, reject) => {
  const on = (d) => { clearTimeout(t); s.off(event, on); reject(new Error(`beklenmeyen ${event}: ${JSON.stringify(d)}`)); };
  const t = setTimeout(() => { s.off(event, on); resolve(); }, ms);
  s.on(event, on);
});
// Koşulu sağlayan ilk olayı bekler (öteki soketin eski yayınları araya girebilir).
const until = (s, event, ok, ms = 3000) => new Promise((resolve, reject) => {
  const t = setTimeout(() => { s.off(event, on); reject(new Error(`${event} gelmedi`)); }, ms);
  function on(d) { if (ok(d)) { clearTimeout(t); s.off(event, on); resolve(d); } }
  s.on(event, on);
});
const bul = (view, id) => view.bilesenler.find((b) => b.id === id);

test('masa:ac iki kişiye aynı listeyi, kapalı kartları kod: null ile verir', async () => {
  const { ali, veli, a, v } = await ikili();
  assert.deepEqual(a.durum.bilesenler, []);
  assert.deepEqual(a.tutulan, {});
  assert.deepEqual((await ack(veli, 'masa:ac')).durum, v.durum); // yeniden açmak zararsız
  const e = await ack(ali, 'masa:islem', { tur: 'cek', id: (await ack(ali, 'masa:ekle', { tur: 'deste' })).id, hedef: { x: 10, z: 10 } });
  assert.ok(e.id);
  const A = (await ack(ali, 'masa:ac')).durum;
  const V = (await ack(veli, 'masa:ac')).durum;
  assert.deepEqual(A.bilesenler, V.bilesenler);
  assert.equal(bul(A, e.id).kod, null);
  assert.equal(bul(A, e.id).acik, false);
});

test('ekle deste: öteki kişi masa:durum alır, adet 52', async () => {
  const { ali, veli } = await ikili();
  const got = until(veli, 'masa:durum', (x) => x.bilesenler.length > 0);
  const r = await ack(ali, 'masa:ekle', { tur: 'deste' });
  assert.ok(r.id, JSON.stringify(r));
  const d = await got;
  assert.equal(bul(d, r.id).adet, 52);
  assert.equal(bul(d, r.id).ust, null);
  assert.ok(d.surum > 0);
});

test('aynı kartı aynı anda tutan ikiden yalnız biri alır', async () => {
  const { ali, veli } = await ikili();
  const { id } = await ack(ali, 'masa:ekle', { tur: 'zar' });
  const sonuc = await Promise.all([ack(ali, 'masa:tut', { id }), ack(veli, 'masa:tut', { id })]);
  const hatalar = sonuc.filter((r) => r.error);
  assert.equal(hatalar.length, 1, JSON.stringify(sonuc));
  assert.equal(hatalar[0].error, TUTULU);
  assert.equal(sonuc.filter((r) => !r.error).length, 1);
  // Başkasının tuttuğuna işlem de yapılamaz.
  const tutan = sonuc[0].error ? veli : ali;
  const yok = sonuc[0].error ? ali : veli;
  assert.deepEqual(await ack(yok, 'masa:islem', { tur: 'zar', id }), { error: TUTULU });
  assert.deepEqual(await ack(yok, 'masa:birak', { id, x: 0, z: 0 }), { error: TUTULU });
  assert.deepEqual(await ack(tutan, 'masa:birak', { id, x: 5, z: 5 }), {});
  assert.deepEqual(await ack(yok, 'masa:tut', { id }), {});
});

test('masa:tasi kilitsiz yayılmaz; kilitliyken yalnız ötekine gider', async () => {
  const { ali, veli } = await ikili();
  const { id } = await ack(ali, 'masa:ekle', { tur: 'pul', renk: 1 });
  ali.emit('masa:tasi', { id, x: 20, z: 5 });
  await sessiz(veli, 'masa:tasindi');
  const tut = next(veli, 'masa:tutuldu');
  await ack(ali, 'masa:tut', { id });
  assert.deepEqual(await tut, { id, by: 'Ali' });
  const got = next(veli, 'masa:tasindi');
  const own = sessiz(ali, 'masa:tasindi');
  ali.emit('masa:tasi', { id, x: 30, z: 7 });
  assert.deepEqual(await got, { id, x: 30, z: 7, by: 'Ali' });
  await own;
  // Kilit sahibi olmayan taşıyamaz.
  const bos = sessiz(ali, 'masa:tasindi');
  veli.emit('masa:tasi', { id, x: -50, z: 0 });
  await bos;
});

test('cek el: çeken kodu görür, öteki null; eli tek bileşen olarak görür', async () => {
  const { ali, veli } = await ikili();
  const { id } = await ack(ali, 'masa:ekle', { tur: 'deste' });
  const aD = until(ali, 'masa:durum', (d) => d.bilesenler.some((b) => b.tur === 'kart'));
  const vD = until(veli, 'masa:durum', (d) => d.bilesenler.some((b) => b.tur === 'el'));
  const r = await ack(ali, 'masa:islem', { tur: 'cek', id, hedef: 'el' });
  assert.ok(r.id, JSON.stringify(r));
  const [a, v] = [await aD, await vD];
  assert.ok(bul(a, r.id).kod);
  assert.equal(bul(a, r.id).sahip, 'Ali');
  assert.equal(bul(v, r.id), undefined);
  assert.deepEqual(bul(v, 'el:Ali'), { id: 'el:Ali', tur: 'el', sahip: 'Ali', adet: 1 });
  assert.ok(!JSON.stringify(v).includes('"kod":{'), 'başkasının kartı sızdı');
  // Başkasının eline işlem "bulunamadı" olur.
  assert.deepEqual(await ack(veli, 'masa:tut', { id: 'el:Ali' }), { error: 'Bu parça bulunamadı.' });
  assert.deepEqual(await ack(veli, 'masa:islem', { tur: 'sil', id: r.id }), { error: 'Bu parça bulunamadı.' });
});

test('tutarken soketi kapanınca kilit düşer', async () => {
  const { ali, veli } = await ikili();
  const z = await ack(ali, 'masa:ekle', { tur: 'zar' });
  await ack(ali, 'masa:tut', { id: z.id });
  const du = next(veli, 'masa:tutuldu');
  await new Promise((r) => { ali.once('disconnect', r); ali.close(); });
  assert.deepEqual(await du, { id: z.id, by: null });
});

test('eski soketin yerine aynı clientId ile yenisi girince kilit hemen düşer', async () => {
  const id = await oda();
  const eski = await client(srv.url, 'Ali');
  sockets.push(eski);
  assert.equal((await ack(eski, 'join', { token: eski.token, clientId: 'ali-sabit', room: id })).error, undefined);
  const veli = await girdi(id, 'Veli');
  await ack(eski, 'masa:ac');
  await ack(veli, 'masa:ac');
  const z = await ack(eski, 'masa:ekle', { tur: 'zar' });
  await ack(eski, 'masa:tut', { id: z.id });
  const du = next(veli, 'masa:tutuldu');
  const yeni = await client(srv.url, 'Ali');
  sockets.push(yeni);
  const r = await ack(yeni, 'join', { token: yeni.token, clientId: 'ali-sabit', room: id });
  assert.equal(r.error, undefined, JSON.stringify(r));
  assert.deepEqual(await du, { id: z.id, by: null });
  await ack(yeni, 'masa:ac');
  assert.deepEqual(await ack(yeni, 'masa:tut', { id: z.id }), {});
});

test('kilitli masada tutan üyenin bırakması KILITLI hatası alır, parça yerinde kalır', async () => {
  const id = await oda('Msahip');
  const uye = await girdi(id, 'Uye');
  const sahip = await girdi(id, 'Msahip');
  await ack(uye, 'masa:ac');
  await ack(sahip, 'masa:ac');
  const z = await ack(uye, 'masa:ekle', { tur: 'pul', renk: 3, x: 10, z: 10 });
  assert.deepEqual(await ack(uye, 'masa:tut', { id: z.id }), {});
  const du = until(sahip, 'masa:tutuldu', (d) => d.by === null);
  assert.deepEqual(await ack(sahip, 'masa:yonet', { tur: 'kilit', acik: true }), {});
  assert.deepEqual(await du, { id: z.id, by: null }); // üyenin tutuşu kilitlenirken düştü
  assert.deepEqual(await ack(uye, 'masa:birak', { id: z.id, x: -40, z: -40 }), { error: KILIT_HATA });
  uye.emit('masa:tasi', { id: z.id, x: -40, z: -40 });
  const b = bul((await ack(sahip, 'masa:ac')).durum, z.id);
  assert.deepEqual([b.x, b.z], [10, 10]);
});

test('oda değiştiren kişi eski masanın masa:durum\'unu almaz (gerçek sunucu)', async () => {
  const A = await oda();
  const B = await oda();
  const ali = await girdi(A, 'Ali');
  const veli = await girdi(A, 'Veli');
  await ack(ali, 'masa:ac');
  await ack(veli, 'masa:ac');
  // Aynı hesap başka odaya girince eski soket odadan çıkarılır (yeni soket B'ye girer).
  const yeni = await client(srv.url, 'Ali');
  sockets.push(yeni);
  const kicked = next(ali, 'kicked');
  assert.equal((await ack(yeni, 'join', { token: yeni.token, clientId: 'ali-b', room: B })).error, undefined);
  await kicked;
  const a1 = sessiz(ali, 'masa:durum', 500);
  const a2 = sessiz(yeni, 'masa:durum', 500);
  assert.ok((await ack(veli, 'masa:ekle', { tur: 'zar' })).id);
  await a1;
  await a2;
});

test('left(): odadan çıkan soket kanaldan ve kilitlerden düşer, masa:durum almaz', async () => {
  const gonderilen = [];
  const bagli = new Map();
  const mk = (sid, ad) => {
    const handlers = {};
    const sock = {
      id: sid, data: {}, handlers,
      on: (e, f) => { handlers[e] = f; }, join() {}, leave() {},
      emit: (e, d) => gonderilen.push([sid, e, d]),
      to: () => ({ emit: () => {}, volatile: { emit: () => {} } }),
    };
    bagli.set(sid, sock);
    return { sock, ad };
  };
  const users = new Map([['s1', { name: 'Ali' }], ['s2', { name: 'Veli' }]]);
  const io = { to: () => ({ emit: (e, d) => gonderilen.push(['kanal', e, d]) }), sockets: { sockets: bagli } };
  const masa = require('../games/masa').create({
    io, getRoom: () => ({ users }), store: { save() {} }, keepImage: () => null, forgetImage() {}, canManage: () => false,
  });
  const a = mk('s1', 'Ali').sock;
  const v = mk('s2', 'Veli').sock;
  masa.bind(a, () => 'oda');
  masa.bind(v, () => 'oda');
  const call = (s, e, m) => new Promise((r) => s.handlers[e](m, r));
  await call(a, 'masa:ac');
  await call(v, 'masa:ac');
  const { id } = await call(a, 'masa:ekle', { tur: 'zar' });
  assert.deepEqual(await call(a, 'masa:tut', { id }), {});
  masa.left(a);
  assert.ok(gonderilen.some(([k, e, d]) => k === 'kanal' && e === 'masa:tutuldu' && d.id === id && d.by === null));
  gonderilen.length = 0;
  await call(v, 'masa:ekle', { tur: 'pul', renk: 1 });
  assert.ok(gonderilen.some(([sid, e]) => sid === 's2' && e === 'masa:durum'));
  assert.ok(!gonderilen.some(([sid, e]) => sid === 's1' && e === 'masa:durum'), 'çıkan soket durum aldı');
});

test('yenileme payı dolunca ayrılanın eli ortada kapalı desteye döner', async () => {
  const { ali, veli } = await ikili();
  const { id } = await ack(ali, 'masa:ekle', { tur: 'deste' });
  await ack(ali, 'masa:islem', { tur: 'dagit', id, kisiler: ['Ali'], n: 3 });
  const dagitimdan = (await ack(veli, 'masa:ac')).durum;
  assert.equal(bul(dagitimdan, 'el:Ali').adet, 3);
  const du = until(veli, 'masa:durum', (x) => !x.bilesenler.some((b) => b.tur === 'el'), 4000);
  ali.close();
  const d = await du;
  assert.equal(bul(d, 'el:Ali'), undefined);
  const yeni = d.bilesenler.find((b) => b.tur === 'deste' && b.adet === 3);
  assert.ok(yeni, JSON.stringify(d));
  assert.equal(yeni.acik, false);
  assert.equal(yeni.ust, null);
});

test('kilit: üye yönetemez; sahip kilitleyince üye ekleyemez', async () => {
  const id = await oda('Msahip');
  const uye = await girdi(id, 'Uye');
  const sahip = await girdi(id, 'Msahip');
  await ack(uye, 'masa:ac');
  await ack(sahip, 'masa:ac');
  assert.deepEqual(await ack(uye, 'masa:yonet', { tur: 'kilit', acik: true }), { error: 'Bunu yalnız oda sahibi yapabilir.' });
  assert.deepEqual(await ack(uye, 'masa:yonet', { tur: 'temizle' }), { error: 'Bunu yalnız oda sahibi yapabilir.' });
  assert.ok((await ack(uye, 'masa:ekle', { tur: 'zar' })).id);
  const got = until(uye, 'masa:durum', (x) => x.kilit);
  assert.deepEqual(await ack(sahip, 'masa:yonet', { tur: 'kilit', acik: true }), {});
  assert.equal((await got).kilit, true);
  assert.deepEqual(await ack(uye, 'masa:ekle', { tur: 'zar' }), { error: KILIT_HATA });
  assert.ok((await ack(sahip, 'masa:ekle', { tur: 'zar' })).id);
  const bosalt = await ack(sahip, 'masa:yonet', { tur: 'temizle' });
  assert.deepEqual(bosalt, {});
  assert.deepEqual((await ack(uye, 'masa:ac')).durum.bilesenler, []);
});

test('hız sınırı: art arda 15 işlemde en az biri reddedilir', async () => {
  const { ali } = await ikili();
  const { id } = await ack(ali, 'masa:ekle', { tur: 'deste' });
  const sonuc = await Promise.all(Array.from({ length: 15 }, () => ack(ali, 'masa:islem', { tur: 'cevir', id })));
  assert.ok(sonuc.some((r) => r.error === 'Biraz bekle, çok hızlı.'), JSON.stringify(sonuc));
});

test('zar saniyede bir', async () => {
  const { ali } = await ikili();
  const { id } = await ack(ali, 'masa:ekle', { tur: 'zar' });
  const a = await ack(ali, 'masa:islem', { tur: 'zar', id });
  assert.ok(a.deger >= 1 && a.deger <= 6, JSON.stringify(a));
  assert.deepEqual(await ack(ali, 'masa:islem', { tur: 'zar', id }), { error: 'Biraz bekle, çok hızlı.' });
});

test('bozuk girdi çökertmez, bulunamadı döner', async () => {
  const { ali } = await ikili();
  for (const bozuk of [null, [], 'x', { tur: 'cevir', id: 5 }, { tur: 'cevir', id: ['b1'] }, { tur: 'yok', id: 'b1' }]) {
    const r = await ack(ali, 'masa:islem', bozuk);
    assert.equal(r.error, 'Bu parça bulunamadı.', JSON.stringify(bozuk));
  }
  assert.equal((await ack(ali, 'masa:tut', null)).error, 'Bu parça bulunamadı.');
  assert.equal((await ack(ali, 'masa:ekle', null)).error, 'Geçersiz parça.');
  assert.equal((await ack(ali, 'masa:islem', { tur: 'dagit', id: 'b1', kisiler: ['Hayalet'], n: 1 })).error, 'Geçersiz oyuncu listesi.');
  ali.emit('masa:tasi', null);
  ali.emit('masa:kapat');
  assert.equal((await ack(ali, 'masa:ekle', { tur: 'zar' })).error, 'Masa açık değil.');
});

test('tahta resmi: PNG kabul edilir ve sunulur; sahte PNG reddedilir', async () => {
  const { ali, veli } = await ikili();
  const got = until(veli, 'masa:durum', (x) => x.bilesenler.length > 0);
  const r = await ack(ali, 'masa:ekle', { tur: 'tahta', data: PNG, type: 'image/png' });
  assert.ok(r.id, JSON.stringify(r));
  const t = bul(await got, r.id);
  assert.match(t.resim, /^card-img\/[\w-]{36}$/);
  const res = await fetch(`${srv.url}/${t.resim}`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/png');
  const msg = 'Bu resim eklenemedi (desteklenmeyen tür ya da çok büyük).';
  assert.deepEqual(await ack(ali, 'masa:ekle', { tur: 'tahta', data: Buffer.from('bu bir resim degil'), type: 'image/png' }), { error: msg });
  assert.deepEqual(await ack(ali, 'masa:ekle', { tur: 'tahta', data: Buffer.alloc(3 * 1024 * 1024 + 1, 1), type: 'image/png' }), { error: msg });
  // Silinince resim gider.
  assert.deepEqual(await ack(ali, 'masa:islem', { tur: 'sil', id: r.id }), {});
  assert.equal((await fetch(`${srv.url}/${t.resim}`)).status, 404);
});
