// ---------- Masa: kurallı oyun kaydı ----------
// Kağıt oyunu motorlarını Masa'ya kaydeder. Motor dosyaları değişmez; sarmala() kopya döndürür.
// create(): oturum yöneticisinin Masa örneği (room.masaOyun, 'masa:gorunum'); odada aynı anda tek kurallı oyun.
const pisti = require('../kart/pisti');
const batak = require('../kart/batak');
const oturumYoneticisi = require('../kart/oturum');

function sarmala(motor, { aciklama, ayar = null }) {
  return { ...motor, meta: { ...motor.meta, kip: 'kurallı', aciklama, ayar } };
}

const OYUNLAR = {
  pisti: sarmala(pisti, {
    aciklama: 'Ortadaki kartla aynı sayıyı ya da Valeyi atan yığını alır; tek karta pişti 10 puan. 2-4 kişi; tek başına başlatırsan bilgisayar oturur.',
    ayar: { anahtar: 'target', etiket: 'Hedef:' },
  }),
  batak: sarmala(batak, {
    aciklama: 'İhaleyi alan kozu seçer; rengi takip etmek ve geçebiliyorsan geçmek zorunlu. Eksik koltuklara bilgisayar oturur.',
    ayar: { anahtar: 'rounds', etiket: 'El:' },
  }),
};

// Sıra süresi (ms)
const SURE = { pisti: 30000, batak: 45000 };

function liste() {
  return Object.entries(OYUNLAR).map(([key, o]) => {
    const m = o.meta;
    return {
      key, title: m.title, min: m.min, max: m.max, aciklama: m.aciklama,
      ayar: m.ayar ? { anahtar: m.ayar.anahtar, etiket: m.ayar.etiket, degerler: m.optsSpec[m.ayar.anahtar] } : null,
    };
  });
}

const HATA = { error: 'Bu hamle şu an yapılamaz.' };
const HIZLI = { error: 'Biraz bekle, çok hızlı.' };
const RATE = { adet: 10, pencere: 1000 }; // masa:hamle, soket başına

function create({ io, rooms, getRoom, postSystem, rand, BOT }) {
  const oturum = oturumYoneticisi.create({
    io, rooms, postSystem, rand, BOT, motorlar: OYUNLAR, yuva: 'masaOyun', olay: 'masa:gorunum', sure: SURE,
    lobiOnek: 'masa:', etiket: (m) => `Masa: ${m.title}`,
  });
  const { KEYS } = oturum;

  // Odada bitmemiş herhangi bir Masa oyunu (oda yoksa false)
  const suruyor = (room) => Boolean(room) && KEYS.some((k) => oturum.running(room, k));
  // Tek oyun kuralı: hangi anahtar sorulursa sorulsun odadaki herhangi bir Masa oyunu sayılır
  const running = (room) => suruyor(room);

  // Giriş yükü için odadaki oyun (bitmiş olsa da kapatılmamış); sürenin önceliği var
  function gorunum(room, name) {
    const key = KEYS.find((k) => oturum.running(room, k)) || KEYS.find((k) => room?.masaOyun?.[k]);
    return key ? { key, game: oturum.viewFor(room.masaOyun[key], name) } : null;
  }

  // Yeni oyun lobiden başlarken kapatılmamış (bitmiş) öteki Masa oyunları kalkar: room.masaOyun'da en çok bir oyun durur
  function oncekileriKaldir(room, key, by) {
    for (const k of KEYS) if (k !== key && room.masaOyun?.[k]?.done) oturum.close(room, by, { key: k });
  }

  const lobbyGames = (MAX) => Object.fromEntries(Object.entries(oturum.lobbyGames(MAX)).map(([oyun, d]) => [oyun, {
    ...d,
    start: (room, by, ps, opts) => {
      oncekileriKaldir(room, oyun.slice('masa:'.length), by);
      d.start(room, by, ps, opts);
    },
  }]));

  function bind(socket, codeOf) {
    const stamps = [];
    const hizli = () => {
      const now = Date.now();
      while (stamps.length && now - stamps[0] >= RATE.pencere) stamps.shift();
      if (stamps.length >= RATE.adet) return true;
      stamps.push(now);
      return false;
    };
    const ctx = () => {
      const code = codeOf();
      if (!code) return null;
      const room = getRoom(code);
      const user = room?.users.get(socket.id);
      return user ? { room, ad: user.name } : null;
    };
    const obj = (m) => !!m && typeof m === 'object' && !Array.isArray(m);

    socket.on('masa:hamle', (msg, ack) => {
      const reply = (v) => typeof ack === 'function' && ack(v);
      const c = ctx();
      if (!c) return reply(HATA);
      if (hizli()) return reply(HIZLI);
      if (!obj(msg) || !KEYS.includes(msg.key)) return reply(HATA);
      reply(oturum.act(c.room, c.ad, { key: msg.key, id: msg.id, a: msg.hamle }));
    });

    socket.on('masa:oyun', (msg) => {
      const c = ctx();
      if (!c || !obj(msg) || !KEYS.includes(msg.key)) return;
      const arg = { key: msg.key };
      if (msg.tur === 'bitir') oturum.end(c.room, c.ad, arg);
      else if (msg.tur === 'kapat') oturum.close(c.room, c.ad, arg);
      else if (msg.tur === 'tekrar' && !suruyor(c.room)) oturum.again(c.room, c.ad, arg);
    });
  }

  return { ...oturum, running, lobbyGames, liste, suruyor, gorunum, bind };
}

module.exports = { sarmala, OYUNLAR, SURE, liste, create };
