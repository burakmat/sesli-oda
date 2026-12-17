// Masa: işaret (ping) ve perde (uyuyanlara masa kapanır): sunucu yayını, kişiye özel görünüm, yetki, kendiliğinden kalkma.
require('./preload');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, client, ack, http } = require('./helpers');

let srv;
const ADMIN = 'test:osyalcin';
const sockets = [];
const UYKU = 'Perde indi: şimdi masaya dokunamazsın.';
const HIZLI = 'Biraz bekle, çok hızlı.';

before(async () => {
  srv = await startServer({ env: { REJOIN_GRACE_MS: '200', MASA_UPLOAD_COOLDOWN_MS: '0', MASA_PERDE_BEKLE_MS: '400' } });
  const r = await http(srv.url, 'POST', '/auth/register', { body: { name: 'Msahip', password: 'hesap-sifre' } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
});
after(async () => {
  for (const s of sockets) s.close();
  await srv?.stop();
});

const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

let seq = 0;
async function oda(owner = 'Msahip') {
  const r = await http(srv.url, 'POST', '/rooms', { token: ADMIN, body: { name: `Perde ${++seq}`, owner } });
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
// Masayı açmış üç kişi (Ali, Veli, Can); oda sahibi ayrı.
async function uclu() {
  const id = await oda();
  const ali = await girdi(id, 'Ali');
  const veli = await girdi(id, 'Veli');
  const can = await girdi(id, 'Can');
  for (const s of [ali, veli, can]) await ack(s, 'masa:ac');
  await bekle(120); // yeni gelenin renk yayınları bitsin
  return { id, ali, veli, can };
}
const sessiz = (s, event, ms = 300) => new Promise((resolve, reject) => {
  const on = (d) => { clearTimeout(t); s.off(event, on); reject(new Error(`beklenmeyen ${event}: ${JSON.stringify(d)}`)); };
  const t = setTimeout(() => { s.off(event, on); resolve(); }, ms);
  s.on(event, on);
});
const until = (s, event, ok, ms = 3000) => new Promise((resolve, reject) => {
  const t = setTimeout(() => { s.off(event, on); reject(new Error(`${event} gelmedi`)); }, ms);
  function on(d) { if (ok(d)) { clearTimeout(t); s.off(event, on); resolve(d); } }
  s.on(event, on);
});

// ---- İşaret ----

test('işaret: uyanık herkese gider (gönderene gitmez), durum değişmez; sınır, geçersiz değer ve hız sınırı', async () => {
  const { ali, veli, can } = await uclu();
  const v = until(veli, 'masa:isaret', (d) => d.by === 'Ali');
  const c = until(can, 'masa:isaret', (d) => d.by === 'Ali');
  const kendine = sessiz(ali, 'masa:isaret', 400);
  const durumYok = sessiz(veli, 'masa:durum', 400);
  assert.deepEqual(await ack(ali, 'masa:isaret', { x: 10, z: -5 }), {});
  // Hemen ardından ikincisi hız sınırına takılır; sonra masa dışı nokta masa kenarına kırpılır.
  assert.deepEqual(await ack(ali, 'masa:isaret', { x: 1, z: 1 }), { error: HIZLI });
  assert.deepEqual(await v, { by: 'Ali', x: 10, z: -5 });
  assert.deepEqual(await c, { by: 'Ali', x: 10, z: -5 });
  await kendine;
  await durumYok; // işaret masayı değiştirmez, yayın/kayıt yok
  await bekle(450);
  const k = until(veli, 'masa:isaret', (d) => d.x === 100 && d.z === -60);
  assert.deepEqual(await ack(ali, 'masa:isaret', { x: 9999, z: -9999 }), {});
  assert.deepEqual(await k, { by: 'Ali', x: 100, z: -60 });
  await bekle(450);
  for (const kotu of [null, {}, { x: 'a', z: 1 }, { x: 1, z: NaN }, { x: Infinity, z: 0 }, [1, 2]]) {
    assert.equal((await ack(ali, 'masa:isaret', kotu)).error, 'Geçersiz nokta.', JSON.stringify(kotu));
  }
});

test('işaret: masa açık değilken reddedilir', async () => {
  const id = await oda();
  const ali = await girdi(id, 'Ali');
  assert.deepEqual(await ack(ali, 'masa:isaret', { x: 0, z: 0 }), { error: 'Masa açık değil.' });
});

// ---- Perde ----

test('perde: uyuyana boş masa, uyanıklara tam masa ve uyuyanlar listesi; el de gizlenir', async () => {
  const { ali, veli, can } = await uclu();
  const { id: deste } = await ack(ali, 'masa:ekle', { tur: 'deste', x: 0, z: 0 });
  await ack(can, 'masa:ekle', { tur: 'zar', x: 20, z: 20 });
  assert.equal((await ack(can, 'masa:islem', { tur: 'cek', id: deste, hedef: 'el', adet: 2 })).idler.length, 2);
  const cD = until(can, 'masa:durum', (d) => d.perde?.uyuyor === true);
  const vD = until(veli, 'masa:durum', (d) => d.perde && d.perde.uyuyor === false);
  assert.deepEqual(await ack(ali, 'masa:perde', { acik: true, uyanik: ['Veli'], mesaj: 'Köy uyuyor' }), {});
  const uyku = await cD;
  assert.deepEqual(uyku.bilesenler, [], 'uyuyana parça (el dahil) gitti');
  assert.equal(uyku.perde.mesaj, 'Köy uyuyor');
  assert.equal(uyku.perde.yonetebilir, false);
  assert.equal(uyku.perde.uyanik, undefined, 'uyuyan kimin uyanık olduğunu öğrenmemeli');
  assert.equal(uyku.surum, 0, 'değişiklik sayacı uyuyana masadaki etkinliği sızdırır');
  const uyanik = await vD;
  assert.ok(uyanik.bilesenler.some((b) => b.id === deste));
  assert.deepEqual(uyanik.perde.uyanik, ['Ali', 'Veli']); // perdeyi indiren kendini uyutmaz
  // Yeniden açınca da (yenileme) uyuyan hâlâ boş görür.
  const yeni = await ack(can, 'masa:ac');
  assert.deepEqual(yeni.durum.bilesenler, []);
  assert.deepEqual(yeni.tutulan, {});
  // Perde kalkınca uyuyan elini ve masayı geri alır.
  const cGeri = until(can, 'masa:durum', (d) => !d.perde && d.bilesenler.length > 0);
  assert.deepEqual(await ack(veli, 'masa:perde', { acik: false }), {});
  const geri = await cGeri;
  assert.ok(geri.bilesenler.some((b) => b.tur === 'kart' && b.sahip === 'Can' && b.kod), 'Can kendi elini geri görmeli');
});

test('perde: uyuyan dokunamaz (tut, işlem, ekle, işaret, yönet); yayınlar ona gitmez', async () => {
  const { ali, veli, can } = await uclu();
  const z = await ack(ali, 'masa:ekle', { tur: 'pul', renk: 1, x: 5, z: 5 });
  const { id: deste } = await ack(ali, 'masa:ekle', { tur: 'deste', x: -30, z: -30 });
  await bekle(100);
  const uyudu = until(can, 'masa:durum', (d) => d.perde?.uyuyor === true);
  assert.deepEqual(await ack(ali, 'masa:perde', { acik: true, uyanik: ['Veli'] }), {});
  await uyudu;
  for (const [olay, msg] of [
    ['masa:tut', { id: z.id }],
    ['masa:birak', { id: z.id, x: 0, z: 0 }],
    ['masa:islem', { tur: 'karistir', id: deste }],
    ['masa:ekle', { tur: 'zar' }],
    ['masa:isaret', { x: 1, z: 1 }],
  ]) assert.deepEqual(await ack(can, olay, msg), { error: UYKU }, olay);
  // Uyanıkların hareketi, işlemi ve işareti uyuyana gitmez.
  const gizli = [sessiz(can, 'masa:tutuldu', 600), sessiz(can, 'masa:tasindi', 600), sessiz(can, 'masa:dokundu', 600), sessiz(can, 'masa:isaret', 600), sessiz(can, 'masa:durum', 600)];
  assert.deepEqual(await ack(veli, 'masa:tut', { id: z.id }), {});
  ali.emit('masa:tasi', { id: z.id, x: 1, z: 1 }); // Ali tutmuyor: yok sayılır
  veli.emit('masa:tasi', { id: z.id, x: 30, z: 30 });
  assert.deepEqual(await ack(veli, 'masa:birak', { id: z.id, x: 30, z: 30 }), {});
  assert.deepEqual(await ack(veli, 'masa:islem', { tur: 'karistir', id: deste }), {});
  assert.deepEqual(await ack(veli, 'masa:isaret', { x: 3, z: 3 }), {});
  await Promise.all(gizli);
});

test('perde: uyuyan perdeyi kaldıramaz ya da değiştiremez; uyanık olan listeyi değiştirir ve kendini uyutmaz', async () => {
  const { ali, veli, can } = await uclu();
  const uyudu = until(can, 'masa:durum', (d) => d.perde?.uyuyor === true);
  assert.deepEqual(await ack(ali, 'masa:perde', { acik: true, uyanik: ['Veli'] }), {});
  await uyudu;
  assert.deepEqual(await ack(can, 'masa:perde', { acik: false }), { error: UYKU });
  assert.deepEqual(await ack(can, 'masa:perde', { acik: true, uyanik: ['Can'] }), { error: UYKU });
  // Veli listeyi değiştirir: Can uyanır, Ali uyur; Veli kendini çıkarsa da uyanık kalır.
  const cUyan = until(can, 'masa:durum', (d) => d.perde && d.perde.uyuyor === false);
  const aUyku = until(ali, 'masa:durum', (d) => d.perde?.uyuyor === true);
  assert.deepEqual(await ack(veli, 'masa:perde', { acik: true, uyanik: ['Can'], mesaj: 'Gece' }), {});
  const c = await cUyan;
  assert.deepEqual(c.perde.uyanik, ['Can', 'Veli']);
  assert.equal(c.perde.mesaj, 'Gece');
  await aUyku;
});

test('perde: geçersiz liste reddedilir; herkes uyanıksa perde kalkar; mesaj kırpılır', async () => {
  const { ali, veli, can } = await uclu();
  for (const kotu of [undefined, 'Veli', ['Yok'], [1], new Array(41).fill('Veli')]) {
    assert.deepEqual(await ack(ali, 'masa:perde', { acik: true, uyanik: kotu }), { error: 'Geçersiz oyuncu listesi.' }, JSON.stringify(kotu));
  }
  const uzun = 'x'.repeat(200);
  const d = until(can, 'masa:durum', (x) => x.perde?.uyuyor === true);
  assert.deepEqual(await ack(ali, 'masa:perde', { acik: true, uyanik: ['Veli'], mesaj: uzun }), {});
  assert.equal((await d).perde.mesaj.length, 60);
  const bos = until(can, 'masa:durum', (x) => x.perde?.uyuyor === true && x.perde.mesaj === 'Köy uyuyor');
  assert.deepEqual(await ack(ali, 'masa:perde', { acik: true, uyanik: ['Veli'], mesaj: '   ' }), {});
  await bos;
  const kalk = until(can, 'masa:durum', (x) => !x.perde);
  assert.deepEqual(await ack(ali, 'masa:perde', { acik: true, uyanik: ['Veli', 'Can'] }), {});
  await kalk;
  assert.ok(veli);
});

test('perde: uyuyanın tuttuğu parça perde inince serbest kalır; ona bırakma ve taşıma işlemez', async () => {
  const { ali, veli, can } = await uclu();
  const z = await ack(ali, 'masa:ekle', { tur: 'pul', renk: 2, x: 5, z: 5 });
  assert.deepEqual(await ack(can, 'masa:tut', { id: z.id }), {});
  const du = until(veli, 'masa:tutuldu', (d) => d.id === z.id && d.by === null);
  assert.deepEqual(await ack(ali, 'masa:perde', { acik: true, uyanik: ['Veli'] }), {});
  await du;
  assert.deepEqual(await ack(can, 'masa:birak', { id: z.id, x: 50, z: 50 }), { error: UYKU });
  assert.deepEqual(await ack(veli, 'masa:tut', { id: z.id }), {}); // artık serbest
});

test('perde: yeni giren uyur; perdeyi kaldırınca tutulanlar haritası uyananlara gider', async () => {
  const { id, ali, veli } = await uclu();
  const z = await ack(ali, 'masa:ekle', { tur: 'pul', renk: 2, x: 5, z: 5 });
  assert.deepEqual(await ack(ali, 'masa:perde', { acik: true, uyanik: ['Ali'] }), {});
  assert.deepEqual(await ack(ali, 'masa:tut', { id: z.id }), {});
  const yeni = await girdi(id, 'Deniz');
  const a = await ack(yeni, 'masa:ac');
  assert.equal(a.durum.perde.uyuyor, true);
  assert.deepEqual(a.durum.bilesenler, []);
  const harita = until(veli, 'masa:tutulanlar', (d) => d.tutulan[z.id] === 'Ali');
  assert.deepEqual(await ack(ali, 'masa:perde', { acik: false }), {});
  assert.deepEqual((await harita).tutulan, { [z.id]: 'Ali' });
});

test('perde: oda yöneticisi uyusa da kaldırabilir (yonetebilir)', async () => {
  const id = await oda('Msahip');
  const ali = await girdi(id, 'Ali');
  const sahip = await girdi(id, 'Msahip');
  await ack(ali, 'masa:ac');
  await ack(sahip, 'masa:ac');
  const uyku = until(sahip, 'masa:durum', (d) => d.perde?.uyuyor === true);
  assert.deepEqual(await ack(ali, 'masa:perde', { acik: true, uyanik: ['Ali'] }), {});
  assert.equal((await uyku).perde.yonetebilir, true);
  const uyan = until(sahip, 'masa:durum', (d) => !d.perde);
  assert.deepEqual(await ack(sahip, 'masa:perde', { acik: false }), {});
  await uyan;
});

test('perde: uyanıkların hepsi masadan çıkınca yenileme payından sonra kendiliğinden kalkar; dönen uyanık sayacı iptal eder', async () => {
  const { ali, veli, can } = await uclu();
  const uyudu = until(can, 'masa:durum', (d) => d.perde?.uyuyor === true);
  assert.deepEqual(await ack(ali, 'masa:perde', { acik: true, uyanik: ['Veli'] }), {});
  await uyudu;
  // Ali çıkıp payı dolmadan döner: Veli zaten uyanık, perde yerinde kalır.
  ali.emit('masa:kapat');
  veli.emit('masa:kapat');
  await bekle(150);
  await ack(veli, 'masa:ac');
  await bekle(600);
  const hala = (await ack(can, 'masa:ac')).durum;
  assert.equal(hala.perde?.uyuyor, true, 'uyanık döndü, perde kalkmamalı');
  // Bu kez uyanıkların ikisi de çıkar ve dönmez: perde kalkar, Can masayı görür.
  const uyan = until(can, 'masa:durum', (d) => !d.perde, 2500);
  veli.emit('masa:kapat');
  await uyan;
});

test('perde: oda boşalıp masa silinince (purge) perde kalmaz', async () => {
  const id = await oda();
  const ali = await girdi(id, 'Ali');
  const veli = await girdi(id, 'Veli');
  await ack(ali, 'masa:ac');
  await ack(veli, 'masa:ac');
  assert.deepEqual(await ack(ali, 'masa:perde', { acik: true, uyanik: ['Ali'] }), {});
  ali.close();
  veli.close();
  await bekle(500);
  const yeni = await girdi(id, 'Zeynep').catch(() => null);
  if (!yeni) return; // oda kapanmış olabilir; perde de gitmiştir
  const a = await ack(yeni, 'masa:ac');
  assert.equal(a.durum?.perde, undefined);
});
