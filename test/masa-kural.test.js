const test = require('node:test');
const assert = require('node:assert/strict');
const { OYUNLAR, SURE, liste } = require('../games/masa/kural');

test('kural: liste Pişti ve Batak\'ı ayar değerleriyle verir; motor nesneleri değişmez', () => {
  const l = liste();
  assert.deepEqual(l.map((o) => o.key), ['pisti', 'batak']);
  assert.deepEqual(l[0].ayar.degerler, [51, 101, 151]);
  assert.deepEqual(l[1].ayar.degerler, [3, 5, 8]);
  assert.equal(l[0].ayar.anahtar, 'target');
  assert.equal(l[1].ayar.anahtar, 'rounds');
  assert.ok(l[0].aciklama && l[0].title && l[0].min >= 1 && l[0].max >= l[0].min);
  assert.equal(require('../games/kart/pisti').meta.kip, undefined);
  assert.equal(require('../games/kart/batak').meta.kip, undefined);
  assert.equal(OYUNLAR.pisti.meta.kip, 'kurallı');
  assert.deepEqual(SURE, { pisti: 30000, batak: 45000 });
});

// Tüm oyuncular bilgisayar; her adımdan sonra her görünümde sızıntı denetimi
function gizliSizmaz(motor, oyuncular, adim = 2000) {
  let t = 7;
  const rnd = () => ((t = (t * 9301 + 49297) % 233280) / 233280);
  const g = motor.create(oyuncular, oyuncular, motor.meta.opts, rnd);
  const bakanlar = [...oyuncular, 'izleyici'];
  let n = 0;
  let sonLastPlay = null;
  let lastPlayEl = null;
  while (!g.done && n < adim) {
    const bekleyen = motor.waiting(g);
    if (bekleyen.length) {
      for (const ad of bekleyen) assert.equal(motor.act(g, ad, motor.bot(g, ad)), true);
    } else {
      motor.step(g);
    }
    n++;
    // lastPlay'in hangi dağıtımda kurulduğu izlenir; yalnız önceki dağıtımdan kalan (bayat) lastPlay aramadan hariç tutulur
    if (g.lastPlay !== sonLastPlay) { sonLastPlay = g.lastPlay; lastPlayEl = g.deal; }
    const bayat = !!g.lastPlay && lastPlayEl !== g.deal;
    const anahtar = (c) => JSON.stringify({ r: c.r, s: c.s });
    const deste = (g.deck || []).map(anahtar);
    for (const p of bakanlar) {
      const v = motor.view(g, p);
      for (const q of oyuncular) {
        if (q !== p) assert.ok(v.hands[q].every((c) => c === null), `${p} görünümünde ${q} eli açık`);
      }
      assert.ok(!('deck' in v), 'görünümde deck var');
      const js = JSON.stringify(bayat ? { ...v, lastPlay: null } : v);
      const gizli = [...deste];
      for (const q of oyuncular) if (q !== p) gizli.push(...g.hands[q].map(anahtar));
      for (const k of gizli) assert.ok(!js.includes(k), `${p} görünümünde gizli kart ${k}`);
    }
  }
  assert.ok(g.done, `oyun ${adim} adımda bitmedi`);
}

test('kural: gizlilik — bilgisayarlarla oynanan Pişti ve Batak\'ta hiçbir görünüm başkasının elini ya da desteyi vermez', () => {
  gizliSizmaz(OYUNLAR.pisti, ['A', 'B']);
  gizliSizmaz(OYUNLAR.pisti, ['A', 'B', 'C', 'D']);
  gizliSizmaz(OYUNLAR.batak, ['A', 'B', 'C', 'D']);
});

// ---------- Sunucu: masa:hamle, masa:oyun, tek oyun kuralı, giriş yükü ----------
const { before, after } = require('node:test');
const { startServer, client, ack, http } = require('./helpers');

const HATA = { error: 'Bu hamle şu an yapılamaz.' };
let srv;
const sockets = [];
before(async () => {
  srv = await startServer({ env: { REJOIN_GRACE_MS: '200' } });
});
after(async () => {
  for (const s of sockets) s.close();
  await srv?.stop();
});

let seq = 0;
async function oda() {
  const r = await http(srv.url, 'POST', '/rooms', { token: 'test:osyalcin', body: { name: `Masa Kural ${++seq}` } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.json.room.id;
}
// Odaya girer; giriş yanıtı s.giris'te.
async function girdi(id, name, clientId = name + seq) {
  const s = await client(srv.url, name);
  sockets.push(s);
  const r = await ack(s, 'join', { token: s.token, clientId, room: id });
  assert.equal(r.error, undefined, JSON.stringify(r));
  s.giris = r;
  return s;
}
const sessiz = (s, event, ms = 300) => new Promise((resolve, reject) => {
  const on = (d) => { clearTimeout(t); s.off(event, on); reject(new Error(`beklenmeyen ${event}: ${JSON.stringify(d)}`)); };
  const t = setTimeout(() => { s.off(event, on); resolve(); }, ms);
  s.on(event, on);
});
// Koşulu sağlayan ilk olayı bekler.
const until = (s, event, ok, ms = 3000) => new Promise((resolve, reject) => {
  const t = setTimeout(() => { s.off(event, on); reject(new Error(`${event} gelmedi`)); }, ms);
  function on(d) { if (ok(d)) { clearTimeout(t); s.off(event, on); resolve(d); } }
  s.on(event, on);
});
const pistiGorunum = (s, ok = () => true, ms = 3000) => until(s, 'masa:gorunum', (m) => m.key === 'pisti' && m.game && ok(m.game), ms).then((m) => m.game);

// Kurucu lobi açar, katılanlar girer, kurucu başlatır.
async function lobidenBaslat(game, kurucu, katilanlar = []) {
  const acildi = until(kurucu, 'lobbies', (l) => l[game]);
  kurucu.emit('lobby:open', { game });
  await acildi;
  for (const s of katilanlar) {
    const girdiLobi = until(kurucu, 'lobbies', (l) => l[game]?.players.length === katilanlar.indexOf(s) + 2);
    s.emit('lobby:join', { game });
    await girdiLobi;
  }
  kurucu.emit('lobby:start', { game });
}

test('sunucu: masa:pisti lobiden başlar; herkes kendi elini görür, başkasınınkini görmez, izleyici hiçbirini', async () => {
  const id = await oda();
  const ali = await girdi(id, 'Ali');
  const veli = await girdi(id, 'Veli');
  const can = await girdi(id, 'Can');
  assert.deepEqual(ali.giris.masaOyunlar.map((o) => o.key), ['pisti', 'batak']);
  assert.equal(ali.giris.masaOyun, null);
  const gelen = [ali, veli, can].map((s) => pistiGorunum(s));
  await lobidenBaslat('masa:pisti', ali, [veli]);
  const [a, v, c] = await Promise.all(gelen);
  assert.deepEqual([...a.players].sort(), ['Ali', 'Veli']);
  assert.ok(a.hands.Ali.length === 4 && a.hands.Ali.every(Boolean), 'Ali kendi elini görür');
  assert.ok(a.hands.Veli.every((k) => k === null), 'Ali Veli\'nin elini görmez');
  assert.ok(v.hands.Veli.every(Boolean));
  assert.ok(v.hands.Ali.every((k) => k === null), 'Veli Ali\'nin elini görmez');
  assert.ok(c.hands.Ali.every((k) => k === null) && c.hands.Veli.every((k) => k === null), 'izleyici hiçbir eli görmez');
  assert.deepEqual(c.legal, []);
  assert.ok(!('deck' in c));
});

test('sunucu: geçersiz hamleler hata döner, durum değişmez', async () => {
  const id = await oda();
  const ali = await girdi(id, 'Ali');
  const veli = await girdi(id, 'Veli');
  const ilk = pistiGorunum(ali);
  const hazirA = pistiGorunum(ali, (g) => !g.hold, 12000);
  const hazirV = pistiGorunum(veli, (g) => !g.hold, 12000);
  await lobidenBaslat('masa:pisti', ali, [veli]);
  const g0 = await ilk;
  assert.ok(g0.hold > g0.now, 'oyun dağıtım beklemesiyle başlar');
  const sock = { Ali: ali, Veli: veli };
  // Dağıtım beklemesinde sırası gelen de oynayamaz
  assert.deepEqual(await ack(sock[g0.turn], 'masa:hamle', { key: 'pisti', id: g0.id, hamle: { type: 'play', i: 0 } }), HATA);
  const hazir = { Ali: await hazirA, Veli: await hazirV };
  const sira = hazir.Ali.turn;
  const oteki = sira === 'Ali' ? 'Veli' : 'Ali';
  const g = hazir[sira];
  assert.equal(g.hands[sira].length, 4);
  assert.ok(g.legal.length > 0);
  const susA = sessiz(ali, 'masa:gorunum', 600);
  const susV = sessiz(veli, 'masa:gorunum', 600);
  assert.deepEqual(await ack(sock[oteki], 'masa:hamle', { key: 'pisti', id: g.id, hamle: { type: 'play', i: 0 } }), HATA);
  for (const i of ['0', -1, 99]) {
    assert.deepEqual(await ack(sock[sira], 'masa:hamle', { key: 'pisti', id: g.id, hamle: { type: 'play', i } }), HATA, `i: ${JSON.stringify(i)}`);
  }
  assert.deepEqual(await ack(sock[sira], 'masa:hamle', { key: 'pisti', id: g.id, hamle: null }), HATA);
  assert.deepEqual(await ack(sock[sira], 'masa:hamle', { key: 'yok', id: g.id, hamle: g.legal[0] }), HATA);
  await Promise.all([susA, susV]);
  const yeni = pistiGorunum(sock[sira], (x) => x.hands[sira].length === 3);
  assert.deepEqual(await ack(sock[sira], 'masa:hamle', { key: 'pisti', id: g.id, hamle: g.legal[0] }), {});
  const sonra = await yeni;
  assert.ok(sonra.hands[sira].every(Boolean));
  assert.notEqual(sonra.turn, sira);
});

test('sunucu: masa:hamle soket başına saniyede en çok 10', async () => {
  const id = await oda();
  const ali = await girdi(id, 'Ali');
  const sonuc = await Promise.all(Array.from({ length: 11 }, () => ack(ali, 'masa:hamle', { key: 'pisti', id: 1, hamle: { type: 'play', i: 0 } })));
  assert.equal(sonuc.filter((r) => r.error === HATA.error).length, 10, JSON.stringify(sonuc));
  assert.deepEqual(sonuc[10], { error: 'Biraz bekle, çok hızlı.' });
});

test('sunucu: oyun sürerken serbest masa işlemi ve ikinci Masa lobisi reddedilir', async () => {
  const id = await oda();
  const ali = await girdi(id, 'Ali');
  const veli = await girdi(id, 'Veli');
  const basladi = pistiGorunum(veli);
  await lobidenBaslat('masa:pisti', ali, [veli]);
  await basladi;
  assert.ok((await ack(veli, 'masa:ac')).durum);
  assert.deepEqual(await ack(veli, 'masa:ekle', { tur: 'zar' }), { error: 'Masada oyun sürüyor; serbest masa oyun bitince geri gelir.' });
  const uyari = until(ali, 'notice', () => true);
  ali.emit('lobby:open', { game: 'masa:batak' });
  assert.equal(await uyari, 'Masada bir oyun sürüyor; bitince yeni lobi kurulabilir.');
  // 2D Pişti bağımsız
  const acildi = until(ali, 'lobbies', (l) => l.pisti);
  ali.emit('lobby:open', { game: 'pisti' });
  const l = await acildi;
  assert.equal(l['masa:batak'], undefined);
});

test('sunucu: oyun başlamadan tutulan serbest parçanın kilidi oyun sürerken bırakılabilir', async () => {
  const id = await oda();
  const ali = await girdi(id, 'Ali');
  const veli = await girdi(id, 'Veli');
  assert.ok((await ack(ali, 'masa:ac')).durum);
  assert.ok((await ack(veli, 'masa:ac')).durum);
  const zar = await ack(veli, 'masa:ekle', { tur: 'zar' });
  assert.ok(zar.id, JSON.stringify(zar));
  const tutuldu = until(ali, 'masa:tutuldu', (m) => m.id === zar.id && m.by === 'Veli');
  assert.deepEqual(await ack(veli, 'masa:tut', { id: zar.id }), {});
  await tutuldu;
  const basladi = pistiGorunum(veli);
  await lobidenBaslat('masa:pisti', ali, [veli]);
  await basladi;
  const birakildi = until(ali, 'masa:tutuldu', (m) => m.id === zar.id && m.by === null);
  const kendiGorunumu = until(veli, 'masa:durum', (d) => d.bilesenler.some((b) => b.id === zar.id));
  assert.deepEqual(await ack(veli, 'masa:birak', { id: zar.id, x: 10, z: 10 }), { error: 'Masada oyun sürüyor; serbest masa oyun bitince geri gelir.' });
  await Promise.all([birakildi, kendiGorunumu]);
  // Başkası tutmuyor: Ali'nin bırakma denemesi kimsenin kilidini düşürmez
  const sus = sessiz(veli, 'masa:tutuldu', 300);
  assert.deepEqual(await ack(ali, 'masa:birak', { id: zar.id }), { error: 'Masada oyun sürüyor; serbest masa oyun bitince geri gelir.' });
  await sus;
});

test('sunucu: yeniden giren oyuncu giriş yükünde kendi görünümünü alır', async () => {
  const id = await oda();
  const ali = await girdi(id, 'Ali');
  const veli = await girdi(id, 'Veli');
  const basladi = pistiGorunum(ali);
  await lobidenBaslat('masa:pisti', ali, [veli]);
  await basladi;
  const cikti = until(ali, 'user-left', () => true);
  veli.close();
  await cikti;
  const yeni = await girdi(id, 'Veli', 'Veli-yeni' + seq);
  const { masaOyun } = yeni.giris;
  assert.equal(masaOyun.key, 'pisti');
  assert.ok(masaOyun.game.hands.Veli.length > 0 && masaOyun.game.hands.Veli.every(Boolean), 'kendi eli açık');
  assert.ok(masaOyun.game.hands.Ali.every((k) => k === null), 'başkasının eli kapalı');
  assert.equal(masaOyun.game.done, false);
});

test('sunucu: ayrılanın yerine bilgisayar; insan kalmazsa oyun biter, kapatınca serbest masa geri gelir', async () => {
  const id = await oda();
  const ali = await girdi(id, 'Ali');
  const veli = await girdi(id, 'Veli');
  const basladi = pistiGorunum(veli);
  await lobidenBaslat('masa:pisti', ali);
  const g = await basladi;
  assert.equal(g.players.length, 2);
  assert.ok(g.players.includes('Ali') && !g.players.includes('Veli'), 'Veli izler');
  const bitti = pistiGorunum(veli, (x) => x.done, 4000);
  ali.close(); // yenileme payı (200 ms) dolunca ayrılır
  const son = await bitti;
  assert.equal(son.done, true);
  assert.equal(son.reason, 'Masada oyuncu kalmadı.');
  const kapandi = until(veli, 'masa:gorunum', (m) => m.key === 'pisti' && m.game === null);
  veli.emit('masa:oyun', { tur: 'kapat', key: 'pisti' });
  await kapandi;
  assert.ok((await ack(veli, 'masa:ac')).durum);
  const r = await ack(veli, 'masa:ekle', { tur: 'zar' });
  assert.equal(r.error, undefined, JSON.stringify(r));
  assert.ok(r.id);
});

test('sunucu: izleyici varken ayrılan oyuncunun yerine bilgisayar oynar; geri gelen sırası gelince hamle yapar', async () => {
  const id = await oda();
  const ali = await girdi(id, 'Ali');
  const veli = await girdi(id, 'Veli');
  const can = await girdi(id, 'Can');
  // Ali sırası geldikçe ilk geçerli hamleyi oynar (oyun Ali'yi beklemesin)
  ali.on('masa:gorunum', (m) => {
    const g = m?.game;
    if (m?.key === 'pisti' && g && !g.done && !g.hold && g.turn === 'Ali' && g.legal.length) {
      ali.emit('masa:hamle', { key: 'pisti', id: g.id, hamle: g.legal[0] });
    }
  });
  const basladi = pistiGorunum(can);
  await lobidenBaslat('masa:pisti', ali, [veli]);
  const g0 = await basladi;
  assert.deepEqual([...g0.players].sort(), ['Ali', 'Veli']);
  assert.deepEqual(g0.legal, [], 'izleyici hamle yapamaz');
  // Veli ayrılır: izleyicinin görünümünde Veli bilgisayar olur
  const botOldu = pistiGorunum(can, (g) => g.bots.includes('Veli'), 4000);
  veli.close();
  const g1 = await botOldu;
  // Oyun sürer: Veli'nin koltuğundaki bilgisayar kart atar
  const kalan = g1.hands.Veli.length + g1.deal * 100;
  const oynandi = pistiGorunum(can, (g) => g.bots.includes('Veli') && g.hands.Veli.length + g.deal * 100 !== kalan, 15000);
  await oynandi;
  // Veli geri gelir: kendi elini görür, sırası gelince oynar
  const yeni = await girdi(id, 'Veli', 'Veli-geri' + seq);
  assert.equal(yeni.giris.masaOyun?.key, 'pisti');
  assert.ok(yeni.giris.masaOyun.game.hands.Veli.every(Boolean), 'kendi eli açık');
  const sonuc = await new Promise((resolve, reject) => {
    const t = setTimeout(() => { yeni.off('masa:gorunum', on); reject(new Error('Veli sırasında oynayamadı')); }, 20000);
    let deniyor = false;
    async function on(m) {
      const g = m?.game;
      if (deniyor || m?.key !== 'pisti' || !g || g.done || g.hold || g.turn !== 'Veli' || !g.legal.length) return;
      deniyor = true;
      const r = await ack(yeni, 'masa:hamle', { key: 'pisti', id: g.id, hamle: g.legal[0] });
      deniyor = false;
      if (r.error) return; // bilgisayar o anda oynamış olabilir: sonraki sırayı bekle
      clearTimeout(t);
      yeni.off('masa:gorunum', on);
      resolve(g);
    }
    yeni.on('masa:gorunum', on);
  });
  assert.equal(sonuc.turn, 'Veli');
  const sonra = await pistiGorunum(can, (g) => !g.bots.includes('Veli'), 3000);
  assert.ok(!sonra.bots.includes('Veli'), 'Veli koltuğunu geri aldı');
});

test('sunucu: Masa lobisinin ayarı motorun izin verdiği anahtar ve değerle değişir', async () => {
  const id = await oda();
  const ali = await girdi(id, 'Ali');
  const acildi = until(ali, 'lobbies', (l) => l['masa:pisti'] && l['masa:batak'] === undefined);
  ali.emit('lobby:open', { game: 'masa:pisti' });
  const l0 = await acildi;
  assert.equal(l0['masa:pisti'].opts.target, 51);
  ali.emit('lobby:opts', { game: 'masa:pisti', target: 999, rounds: 5 }); // izinsiz değer ve başka oyunun anahtarı yok sayılır
  const degisti = until(ali, 'lobbies', (l) => l['masa:pisti']?.opts.target === 101);
  ali.emit('lobby:opts', { game: 'masa:pisti', target: 101 });
  const l1 = await degisti;
  assert.deepEqual(l1['masa:pisti'].opts, { ...l0['masa:pisti'].opts, target: 101 });
});
