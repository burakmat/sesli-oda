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
