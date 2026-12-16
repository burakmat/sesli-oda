// ---------- Kağıt oyunları: sunucu ----------
// Blackjack, Arasında, Texas Hold'em, Pişti, Batak, Kemal. Kurallar games/kart/<oyun>.js motorlarında; burası odaya
// bağlar: lobiden başlatma, herkese kendi görünümünü (kendi kartları açık, başkalarınınki kapalı) gönderme, bilgisayar
// hamleleri, otomatik adımlar (kurpiyer, el sonu), süre dolunca oyuncunun yerine hamle, ayrılanın yerine bilgisayar.
// Durum room.kart[oyun] altında tutulur.
const oturumYoneticisi = require('./kart/oturum');

const ENGINES = {
  blackjack: require('./kart/blackjack'),
  arasinda: require('./kart/arasinda'),
  poker: require('./kart/poker'),
  pisti: require('./kart/pisti'),
  batak: require('./kart/batak'),
  kemal: require('./kart/kemal'),
};
const KEYS = Object.keys(ENGINES);
const TURN_MS = { blackjack: 30000, arasinda: 30000, poker: 45000, pisti: 30000, batak: 45000, kemal: 40000 };

function create({ io, rooms, getRoom, postSystem, rand, BOT }) {
  const oturum = oturumYoneticisi.create({ io, rooms, postSystem, rand, BOT, motorlar: ENGINES, yuva: 'kart', olay: 'kart', sure: TURN_MS });
  const { act, end, close, again } = oturum;

  function bind(socket, code) {
    const on = (event, fn) => socket.on(event, (arg) => {
      const c = code();
      if (!c || !arg || typeof arg !== 'object' || !KEYS.includes(arg.key)) return;
      const room = getRoom(c);
      const user = room.users.get(socket.id);
      if (user) fn(room, user.name, arg);
    });
    on('kart:act', act);
    on('kart:end', end);
    on('kart:close', close);
    on('kart:again', again);
  }

  const { start, left, clear, running, players, views, lobbyGames, lobbyOpts, send } = oturum;
  return { KEYS, start, act, left, clear, bind, running, players, views, lobbyGames, lobbyOpts, send };
}

module.exports = { create, ENGINES, KEYS };
