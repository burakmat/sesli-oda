# Masa — Aşama 2a (kurallı oyun altyapısı + Pişti + Batak) Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Masa'da lobiden başlayan kurallı oyunlar oynanabilsin; ilk ikisi var olan motorlarla Pişti ve Batak. Bundan sonra kağıt oyunu motoru olan bir oyunu eklemek yalnız bir kayıt satırı, bir sahne dosyası, dil metinleri ve testler olsun.

**Architecture:** `games/kart.js`'teki oturum yöneticisi (lobi → başlat, kişiye özel görünüm, bilgisayar, süre, dağıtım beklemesi, ayrılanın yerine bilgisayar) parametreli hâle getirilip `games/kart/oturum.js`'e taşınır; 2D kağıt oyunları ve Masa aynı yöneticinin iki örneğini kullanır. Masa örneği `games/masa/kural.js`'te: motorları `sarmala()` ile kayda alır, odada tek kurallı oyun kuralını uygular, `masa:hamle` / `masa:oyun` olaylarını bağlar. İstemcide `public/masa/sahne/<anahtar>.mjs` görünümü sahne tanımına çevirir (saf, Node'da test edilir); `kural-hud.mjs` HTML üst katmanı (istaka, sıra/süre, skor, ihale/koz seçimi, sonuç) çizer; `masa.mjs` kurallı oyun varken serbest masayı gizleyip kurallı sahneyi çizer.

**Tech Stack:** Node ≥20, Express 5, Socket.IO 4, three.js r187 (var olan çizim katmanı), `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-15-masa-3d-design.md` (§5.1, §5.2, §5.2.1, §5.4, §9, §11, §12). Önceki plan: `docs/superpowers/plans/2026-12-15-masa-asama-0-1.md`. Devir notu: `docs/superpowers/notes/2026-12-16-masa-devir-notu.md`.

**Kapsam dışı (Aşama 2b, ayrı plan):** Rengârenk. Kural taslağının (eylem kartları, ceza, "Rengârenk!" yakalama süresi) kullanıcı onayı ve kendi kart yüzü atlası gerekiyor.

## Global Constraints

- Motor dosyaları (`games/kart/*.js`) değişmez; 2D sürümleri aynı motorlarla çalışmayı sürdürür. `test/kart.test.js` değişmeden geçer.
- Yeni npm bağımlılığı yok. Masa'nın istemci kodu `public/masa/` altında `.mjs`; app.js'e yalnız bağlantı (bir kerelik).
- Bir odada aynı anda **tek** kurallı Masa oyunu. Kurallı oyun sürerken serbest masa görünmez ve değiştirilemez; oyun kapatılınca olduğu gibi geri gelir.
- Gizlilik: başkasının elindeki kartlar ve destenin içeriği hiçbir görünümde, olayda ya da ack'te başkasına gitmez (izleyiciler dahil).
- Süreler 2D ile aynı: sıra süresi Pişti **30 sn**, Batak **45 sn**; dağıtım beklemesi `INTRO_MS = 1800`, `dealMs(n) = 900 + min(n·130, 4200)`; bilgisayar gecikmesi **900–1700 ms**.
- Hız sınırı (spec §5.4): hamle soket başına **10/sn**.
- Kaynak metinler Türkçe; İngilizcesi `public/lang/en-games.js`. Kullanıcı adı ve metinler DOM'a yalnız `textContent` ile.
- Kod üslubu projeninki: 2 boşluk, tek tırnak, noktalı virgül, Türkçe ad ve yorum.
- Sunucu yalnız `PORT=4100 node -r ./test/preload.js server.js` ile çalıştırılır (`npm start` canlı veritabanına bağlanır).
- Testler `npm test`; yeni dosyalar `test/masa-kural.test.js`, `test/masa-sahne.test.js`.

## Review Focus

1. **Sırası değilken, dağıtım beklemesinde ya da bozuk hamleyle (`i: '0'`, `-1`, `99`, `null`) `masa:hamle`** → `{ error: 'Bu hamle şu an yapılamaz.' }`, durum ve sıra değişmez, kimseye yayın gitmez. (Görev 3'te test.)
2. **Kurallı oyun sürerken serbest masaya işlem ya da başka bir Masa oyununun lobisi** → serbest işlem `{ error: 'Masada oyun sürüyor; serbest masa oyun bitince geri gelir.' }`; lobi açma `notice: 'Masada bir oyun sürüyor; bitince yeni lobi kurulabilir.'`. (Görev 3'te test.)
3. **Oyun sırasında sayfayı yenileyen ya da Masa sekmesine sonradan gelen oyuncu** → giriş yükündeki `masaOyun` ile kendi elini görür, sırası geldiyse oynayabilir. (Görev 3'te test.)
4. **İzleyici (odada, oyunda değil)** → hiçbir eli açık görmez, istakası boş, hamle yollayamaz; masada `players[0]` alt kenarda. (Görev 2 gizlilik, Görev 5 sahne testi.)
5. **Oyuncu ayrılır** → yerine bilgisayar oynar; masada insan kalmazsa oyun biter; "Kapat" sonrası serbest masa geri gelir. (Görev 3'te test.)

---

## Dosya yapısı

**Sunucu**
- Create `games/kart/oturum.js` — parametreli oturum yöneticisi (games/kart.js'ten taşınır).
- Modify `games/kart.js` — yöneticinin 2D örneği + `kart:*` soket olayları; dışa açtığı API aynı.
- Create `games/masa/kural.js` — `sarmala`, `OYUNLAR`, yöneticinin Masa örneği, `masa:hamle` / `masa:oyun` olayları.
- Modify `games/masa.js` — `oyunVar(code)` seçeneği: kurallı oyun sürerken serbest işlemleri reddeder.
- Modify `server.js` — oda başlangıcı, lobi, ayrılma, kapanma, giriş yükü bağlantıları.

**İstemci (`public/masa/`)**
- Create `sahne/ortak.mjs` — koltuk sırası ve yeri, kapalı el yelpazesi (serbest ve kurallı sahneler ortak).
- Modify `sahne/serbest.mjs` — ortak yardımcıları kullanır (davranış aynı).
- Create `sahne/pisti.mjs`, `sahne/batak.mjs` — `layout(view)`, `click(view, id)`.
- Create `kural-hud.mjs` — kurallı oyun HTML katmanı.
- Modify `ag.mjs` (`hamle`, `oyun`), `kontrol.mjs` (`yalnizKamera`), `hud.mjs` (`kip`), `masa.mjs` (kip geçişi, `oyunGeldi`).

**Bağlantı ve belgeler**
- Modify `public/app.js`, `public/index.html`, `public/css/games.css`, `public/lang/en-games.js`, `README.md`, `README.en.md`.
- Create `test/tools/masa-kural.html` — sahte görünümlerle kurallı sahne aracı.
- Modify spec (§5.1, §5.2, §11) ve devir notu.

---

### Task 1: Oturum yöneticisini parametreli yap

**Files:**
- Create: `games/kart/oturum.js`
- Modify: `games/kart.js`
- Test: `test/kart.test.js`

**Interfaces:**
- Produces:
  ```js
  // games/kart/oturum.js
  create({ io, rooms, postSystem, rand, BOT,
           motorlar,          // { anahtar: motor }
           yuva,              // oda nesnesindeki alan: 'kart' | 'masaOyun'
           olay,              // yayın olayı: 'kart' | 'masa:gorunum'; yük { key, game }
           sure,              // { anahtar: ms } sıra süresi
           lobiOnek = '',     // lobi anahtarı öneki: '' | 'masa:'
           etiket = (m) => m.title }) // sistem iletilerinde ve lobide oyun adı
  -> { KEYS, start(room, key, by, players, opts), act(room, name, { key, id, a }) -> { error? },
       end(room, name, { key }), close(room, name, { key }), again(room, name, { key }),
       left(room, name), clear(code), running(room, key), players(room, key), views(room, name),
       lobbyGames(MAX), lobbyOpts(lobby, game, value), send(room, key), viewFor(g, name) }
  ```
  `lobbyGames` anahtarları `lobiOnek + key`; `lobbyOpts(lobby, game, value)` `game`'den öneki atarak motoru bulur. `viewFor` önceki alanlara ek olarak `legal: g.players.includes(name) && !g.done ? motor.legal(g, name) : []` verir. `act` başarısızsa `{ error: 'Bu hamle şu an yapılamaz.' }`, başarılıysa `{}` döner (dağıtım beklemesi, bilgisayar koltuğu, yanlış `id` dahil).
- `games/kart.js` dışa açtığı `{ create, ENGINES, KEYS }` ve `create()` dönüşü (`KEYS, start, act, left, clear, bind, running, players, views, lobbyGames, lobbyOpts, send`) değişmez.

- [ ] **Step 1: Failing test** — `test/kart.test.js` sonuna:

  ```js
  test('oturum: görünüm sırası gelene legal verir, geçersiz hamle hata döner, iki örnek ayrı yuvada', () => {
    const { create } = require('../games/kart/oturum');
    const pisti = require('../games/kart/pisti');
    const giden = [];
    const io = { to: (id) => ({ emit: (olay, yuk) => giden.push({ id, olay, yuk }) }) };
    const room = { code: 'r1', users: new Map([['s1', { name: 'Ali' }]]) };
    const rooms = new Map([['r1', room]]);
    const ortak = { io, rooms, postSystem() {}, rand: () => 1000, BOT: 'Bot 🤖' };
    const a = create({ ...ortak, motorlar: { pisti }, yuva: 'kart', olay: 'kart', sure: { pisti: 30000 } });
    const b = create({ ...ortak, motorlar: { pisti }, yuva: 'masaOyun', olay: 'masa:gorunum', sure: { pisti: 30000 }, lobiOnek: 'masa:', etiket: (m) => `Masa: ${m.title}` });
    b.start(room, 'pisti', 'Ali', ['Ali'], {});
    assert.equal(room.kart?.pisti ?? null, null);
    const g = room.masaOyun.pisti;
    assert.deepEqual(Object.keys(b.lobbyGames(10)), ['masa:pisti']);
    assert.equal(b.lobbyGames(10)['masa:pisti'].label, 'Masa: Pişti');
    assert.equal(giden.at(-1).olay, 'masa:gorunum');
    g.hold = null; // dağıtım beklemesini atla
    const sira = g.players[g.turn];
    const v = b.viewFor(g, sira);
    if (sira === 'Ali') assert.equal(v.legal.length, 4);
    assert.deepEqual(b.viewFor(g, 'Veli').legal, []);
    assert.deepEqual(b.act(room, 'Ali', { key: 'pisti', id: g.id, a: { type: 'play', i: 99 } }), { error: 'Bu hamle şu an yapılamaz.' });
    assert.deepEqual(b.act(room, 'Ali', { key: 'pisti', id: g.id + 1, a: { type: 'play', i: 0 } }), { error: 'Bu hamle şu an yapılamaz.' });
    b.clear('r1');
    a.clear('r1');
  });
  ```

- [ ] **Step 2:** `node --test test/kart.test.js` → yeni test FAIL (`Cannot find module '../games/kart/oturum'`).
- [ ] **Step 3:** `games/kart.js`'teki `create` gövdesini (zamanlayıcılar, `viewFor`, `send`, `changed`, `start`, `act`, `end`, `left`, `close`, `again`, `clear`, `running`, `players`, `views`, `lobbyGames`, `lobbyOpts`) `games/kart/oturum.js`'e taşı; `ENGINES` → `motorlar`, `room.kart` → `room[yuva]`, `'kart'` olayı → `olay`, `TURN_MS[key]` → `sure[key]`, başlık → `etiket(meta)`. `games/kart.js` = `oturum.create({ ..., motorlar: ENGINES, yuva: 'kart', olay: 'kart', sure: TURN_MS })` + mevcut `bind` (`kart:act/end/close/again`). `create` imzasındaki `getRoom` `bind` için `kart.js`'te kalır.
- [ ] **Step 4:** `node --test test/kart.test.js test/lobby.test.js` → hepsi PASS.
- [ ] **Step 5:** Commit: `Kağıt oyunları: oturum yöneticisi parametreli (games/kart/oturum.js); görünüme legal`

---

### Task 2: Masa kural kaydı ve gizlilik

**Files:**
- Create: `games/masa/kural.js` (bu görevde yalnız saf kısım: `sarmala`, `OYUNLAR`, `liste`)
- Test: `test/masa-kural.test.js`

**Interfaces:**
- Produces:
  ```js
  sarmala(motor, { aciklama, ayar = null }) -> motor'un kopyası; meta'ya { kip: 'kurallı', aciklama, ayar } eklenir
  OYUNLAR = {
    pisti: sarmala(require('../kart/pisti'), { aciklama: 'Ortadaki kartla aynı sayıyı ya da Valeyi atan yığını alır; tek karta pişti 10 puan. 2-4 kişi; tek başına başlatırsan bilgisayar oturur.', ayar: { anahtar: 'target', etiket: 'Hedef:' } }),
    batak: sarmala(require('../kart/batak'), { aciklama: 'İhaleyi alan kozu seçer; rengi takip etmek ve geçebiliyorsan geçmek zorunlu. Eksik koltuklara bilgisayar oturur.', ayar: { anahtar: 'rounds', etiket: 'El:' } }),
  }
  SURE = { pisti: 30000, batak: 45000 }
  liste() -> [{ key, title, min, max, aciklama, ayar: { anahtar, etiket, degerler } | null }]  // degerler = meta.optsSpec[anahtar]
  ```

- [ ] **Step 1: Failing tests** — `test/masa-kural.test.js`:
  - `'kural: liste Pişti ve Batak\'ı ayar değerleriyle verir; motor nesneleri değişmez'` — `liste()` sırası `['pisti', 'batak']`; Pişti `ayar.degerler` `[51, 101, 151]`, Batak `[3, 5, 8]`; `require('../games/kart/pisti').meta.kip === undefined`.
  - `'kural: gizlilik — bilgisayarlarla oynanan Pişti ve Batak\'ta hiçbir görünüm başkasının elini ya da desteyi vermez'` — yardımcı `gizliSizmaz(motor, oyuncular, adim = 2000)`: `rnd` sabit tohumlu (ör. `let t = 7; () => ((t = (t * 9301 + 49297) % 233280) / 233280)`), `create(oyuncular, oyuncular, motor.meta.opts, rnd)`; her adımda bekleyen için `act(g, ad, bot(g, ad))`, kimse beklemiyorsa `step(g)`; her adımdan sonra her `p ∈ oyuncular ∪ {'izleyici'}` için `v = view(g, p)`: her `q ≠ p` için `v.hands[q].every((c) => c === null)`, `!('deck' in v)`, `JSON.stringify(v)` içinde destede kalan hiçbir kart `{"r":..,"s":..}` olarak geçmez (Pişti'de `g.deck`, Batak'ta yok). Oyun `done` olana ya da `adim` dolana kadar; Pişti 2 ve 4 kişi, Batak 4 kişi.
- [ ] **Step 2:** `node --test test/masa-kural.test.js` → FAIL (modül yok).
- [ ] **Step 3:** `games/masa/kural.js`'te `sarmala`, `OYUNLAR`, `SURE`, `liste` (yalnız bunlar; `create` Görev 3'te).
- [ ] **Step 4:** `node --test test/masa-kural.test.js` → PASS.
- [ ] **Step 5:** Commit: `Masa: kurallı oyun kaydı (sarmala, Pişti, Batak) ve gizlilik testi`

---

### Task 3: Masa kurallı oyun sunucusu ve bağlantısı

**Files:**
- Modify: `games/masa/kural.js` (`create`)
- Modify: `games/masa.js`, `server.js`
- Test: `test/masa-kural.test.js`

**Interfaces:**
- Consumes: Görev 1 `oturum.create`, Görev 2 `OYUNLAR`, `SURE`, `liste`.
- Produces:
  ```js
  // games/masa/kural.js
  create({ io, rooms, getRoom, postSystem, rand, BOT })
  -> { ...oturum (lobiOnek 'masa:', yuva 'masaOyun', olay 'masa:gorunum', etiket m => `Masa: ${m.title}`),
       liste, suruyor(room) -> bool,                 // odada bitmemiş herhangi bir Masa oyunu
       gorunum(room, name) -> { key, game } | null,  // giriş yükü için: odadaki (bitmiş olsa da kapatılmamış) oyun
       bind(socket, codeOf) }
  ```
  Soket olayları:
  - `masa:hamle { key, id, hamle }` (ack) → `oturum.act(room, ad, { key, id, a: hamle })` sonucu; hız sınırı 10/sn (`{ error: 'Biraz bekle, çok hızlı.' }`); bilinmeyen `key` → `{ error: 'Bu hamle şu an yapılamaz.' }`.
  - `masa:oyun { tur: 'bitir' | 'kapat' | 'tekrar', key }` (ack yok) → `end` / `close` / `again`.
  - `running(room, key)` Masa anahtarları için `suruyor(room)` döner (tek oyun kuralı).
  - `games/masa.js` `create`'e `oyunVar = () => false` seçeneği; `masa:tut`, `masa:birak`, `masa:islem`, `masa:ekle`, `masa:yonet` başta `oyunVar(code)` ise `{ error: 'Masada oyun sürüyor; serbest masa oyun bitince geri gelir.' }`.

  `server.js` bağlantıları:
  - Oda başlangıcı (`kart: {}` satırının yanına) `masaOyun: {}`.
  - `const masaKural = require('./games/masa/kural').create({ io, rooms, getRoom, postSystem, rand, BOT })`; `masa` oluşturulurken `oyunVar: (code) => masaKural.suruyor(getRoom(code))` (oda yoksa `false`); `Object.assign(LOBBY_GAMES, masaKural.lobbyGames(MAX_USERS + 1))`; soket bağlanınca `masaKural.bind(socket, () => code)`.
  - `gameRunning`: `if (masaKural.KEYS.some((k) => 'masa:' + k === game)) return masaKural.suruyor(room);`
  - `lastPlayers`: `masa:<key>` için `masaKural.players(room, key)`.
  - `lobby:open`: oyun sürüyorsa Masa anahtarlarında ileti `'Masada bir oyun sürüyor; bitince yeni lobi kurulabilir.'`.
  - `lobby:opts`: kurucu ise `masaKural.lobbyOpts(lobby, game, { rounds, target })`.
  - `leaveRoom` (`kartGames.left` yanında) `masaKural.left(current, user.name)`; oda kapanınca (`kartGames.clear` yanında) `masaKural.clear(roomCode)`.
  - Giriş yükü: `masaOyunlar: masaKural.liste()`, `masaOyun: masaKural.gorunum(room, name)`.

- [ ] **Step 1: Failing tests** — `test/masa-kural.test.js`'e soket testleri (`startServer`, `client`, `ack`, `http` `test/helpers.js`'ten; oda/giriş yardımcıları `test/masa.test.js`'teki `oda`/`girdi` kalıbıyla):
  - `'sunucu: masa:pisti lobiden başlar; herkes kendi elini görür, başkasınınkini görmez, izleyici hiçbirini'` — Ali lobi açar (`lobby:open { game: 'masa:pisti' }`), Veli katılır, Ali başlatır; Ali, Veli ve izleyici Can `masa:gorunum { key: 'pisti', game }` alır; `game.hands.Ali` Ali'de açık, Veli'de ve Can'da hepsi `null`; giriş yükünde `masaOyunlar.map((o) => o.key)` = `['pisti', 'batak']`.
  - `'sunucu: geçersiz hamleler hata döner, durum değişmez'` — dağıtım beklemesinde (`game.hold > game.now`) hamle → `{ error: 'Bu hamle şu an yapılamaz.' }`; beklemeden sonra sırası olmayanın hamlesi, `i: '0'`, `i: -1`, `i: 99`, `hamle: null` → aynı hata; ardından 300 ms içinde `masa:gorunum` gelmez (`sessiz` yardımcısı); sırası gelen `legal[0]` ile oynar → `{}` ve yeni görünümde elinde 3 kart.
  - `'sunucu: oyun sürerken serbest masa işlemi ve ikinci Masa lobisi reddedilir'` — `masa:ac` sonra `masa:ekle { tur: 'zar' }` → `{ error: 'Masada oyun sürüyor; serbest masa oyun bitince geri gelir.' }`; `lobby:open { game: 'masa:batak' }` → `notice` `'Masada bir oyun sürüyor; bitince yeni lobi kurulabilir.'`; 2D `lobby:open { game: 'pisti' }` açılır (bağımsız).
  - `'sunucu: yeniden giren oyuncu giriş yükünde kendi görünümünü alır'` — oyun sürerken Veli'nin soketi kapanır, `REJOIN_GRACE_MS` içinde yeni soketle `join` → yanıtın `masaOyun.key === 'pisti'`, `masaOyun.game.hands.Veli` açık.
  - `'sunucu: ayrılanın yerine bilgisayar; insan kalmazsa oyun biter, kapatınca serbest masa geri gelir'` — Ali tek başına `masa:pisti` başlatır (Bilgisayar 1 oturur); Veli izler; Ali odadan çıkar (yenileme payı dolar) → Veli `game.done === true`, `game.reason === 'Masada oyuncu kalmadı.'` görür; Veli `masa:oyun { tur: 'kapat', key: 'pisti' }` → `game: null`; Veli `masa:ekle { tur: 'zar' }` başarılı.
- [ ] **Step 2:** `node --test test/masa-kural.test.js` → yeni testler FAIL.
- [ ] **Step 3:** `games/masa/kural.js` `create` + `bind`; `games/masa.js` `oyunVar`; `server.js` bağlantıları (yukarıdaki liste).
- [ ] **Step 4:** `npm test` → hepsi PASS (özellikle `kart`, `lobby`, `masa`, `masa-kural`).
- [ ] **Step 5:** Commit: `Masa: kurallı oyunlar sunucuda (lobi, hamle, tek oyun kuralı, giriş yükü)`

---

### Task 4: Ortak sahne yardımcıları

**Files:**
- Create: `public/masa/sahne/ortak.mjs`
- Modify: `public/masa/sahne/serbest.mjs`
- Test: `test/masa-sahne.test.js`

**Interfaces:**
- Produces:
  ```js
  KART_Y = 0.05
  koltukYeri(i, n) -> { x, z, aci }   // serbest.mjs'teki ile aynı: i=0 alt kenar [0, MASA.z + 8], açı derece
  oturmaSirasi(oyuncular, ben) -> string[]   // ben oyuncuysa ben başta, sonra oyun sırası dönerek; değilse oyuncular olduğu gibi
  kapaliEl(ad, adet, yer) -> SahneBilesen[]  // id `el:<ad>:<i>`, kod null, acik false, koltuk doğrultusunda ARALIK=3 yelpaze
  ```
- [ ] **Step 1: Failing tests:** `'ortak: oturmaSirasi ben\'i başa alır, oyun sırasını korur; izleyicide sıra aynı'` (`['A','B','C','D']`, `'C'` → `['C','D','A','B']`; `'X'` → aynı liste); `'ortak: kapaliEl adet kadar tekil kimlik, yelpaze ortası koltukta'`.
- [ ] **Step 2:** `node --test test/masa-sahne.test.js` → FAIL.
- [ ] **Step 3:** `ortak.mjs`'i yaz; `serbest.mjs` `koltukYeri` ve kapalı el döngüsü yerine bunları kullanır.
- [ ] **Step 4:** `node --test test/masa-sahne.test.js test/masa-istemci.test.js` → PASS (serbest layout testleri değişmeden).
- [ ] **Step 5:** Commit: `Masa: ortak sahne yardımcıları (koltuk, oturma sırası, kapalı el)`

---

### Task 5: Pişti sahnesi

**Files:**
- Create: `public/masa/sahne/pisti.mjs`
- Test: `test/masa-sahne.test.js`

**Interfaces:**
- Consumes: Görev 4 `ortak.mjs`; görünüm = `oturum.viewFor` çıktısı (`me`, `players`, `hands`, `pile`, `pileCount`, `deckCount`, `taken`, `pistis`, `scores`, `turn`, `flash`, `legal`, `done`, `hold`, `now`).
- Produces (her kurallı sahne için ortak sözleşme; `kural-hud.mjs` ve `masa.mjs` buna dayanır):
  ```js
  layout(view) -> {
    masa: SahneBilesen[],   // cizim.guncelle({ masa }) ile çizilir; serbest sahneyle aynı alanlar
    el: [{ id, tur: 'kart', kod: { r, s }, acik: true, oynanir: bool }],  // benim elim (istaka); izleyicide []
    hud: HudOge[],
  }
  HudOge = { tur: 'skor', satirlar: [{ ad, puan, ek?: string, sira: bool }] }
         | { tur: 'secim', baslik: string, secenekler: [{ etiket: string, hamle }] }
         | { tur: 'bilgi', metin: string }
  click(view, id) -> hamle | null
  ```
  Kart kimliği `k:<r><s>` (ör. `k:14S`; tek destede tekil). Pişti yerleşimi: kalan deste `{ id: 'deste', tur: 'deste', adet: deckCount }` `[-30, *, 0]`'da (deckCount 0 ise yok); ortada üst kart açık `k:..` `[0, *, 0]`, altında `pileCount - 1` adet kapalı `{ id: 'yigin', tur: 'deste' }`; her oyuncunun aldığı kartlar `{ id: 'alinan:<ad>', tur: 'deste', adet: taken[ad] }` kendi koltuğuyla merkez arasının yarısında (0 ise yok); başkalarının eli `kapaliEl`. `hud`: skor satırları (`ek`: `'2 pişti'` gibi, 0 ise yok; `sira: ad === turn`), `flash` varsa `bilgi` (`'Ali: Pişti! +10'`, `'Ali: Valeyle pişti! +20'`, `'Ali yığını aldı (5 kart)'`).
  `click`: `id` benim elimde ve `legal` içinde `{ type: 'play', i }` ise o hamle; değilse `null`.

- [ ] **Step 1: Failing tests** (görünümler `games/kart/pisti.js` + `oturum` olmadan elle: `create` + `view` + `legal` ile `{ ...view(g, ad), me: ad, legal: legal(g, ad) }`):
  - `'pisti sahnesi: kimlikler tekil; elim açık ve sırası gelince oynanır; başkasının eli kapalı'`
  - `'pisti sahnesi: masa üstündeki parçalar masa sınırında (|x| ≤ MASA.x, |z| ≤ MASA.z); el yelpazeleri koltukta'`
  - `'pisti sahnesi: izleyicide el boş, players[0] alt koltukta, click null'`
  - `'pisti sahnesi: click elimdeki legal karta play hamlesi, başkasına/desteye null'`
  - `'pisti sahnesi: flash bilgi satırı, pişti sayısı skorda'`
- [ ] **Step 2:** `node --test test/masa-sahne.test.js` → FAIL.
- [ ] **Step 3:** `sahne/pisti.mjs`.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit: `Masa: Pişti sahnesi`

---

### Task 6: Batak sahnesi

**Files:**
- Create: `public/masa/sahne/batak.mjs`
- Test: `test/masa-sahne.test.js`

**Interfaces:**
- Consumes: Görev 4-5 sözleşmesi; Batak görünümü (`phase`, `bids`, `high`, `bidder`, `trump`, `trick`, `lastTrick`, `tricks`, `playable`, `scores`, `handNo`, `rounds`).
- Produces: Görev 5'teki `layout` / `click` sözleşmesi. Yerleşim: yerdeki el (`trick`) her kart atanın koltuk yönünde merkezden `koltukYeri(i, n)`'nin 0.2 katı, açısı koltuğunki; `trickEnd`'de kartlar yerinde kalır (bir sonraki görünümde kalkar). Başkalarının eli `kapaliEl`. `hud`:
  - `phase === 'bid'` ve `legal` doluysa `{ tur: 'secim', baslik: 'İhale', secenekler }`: `pass` → `'Pas'`, `bid` → `String(n)`.
  - `phase === 'trump'` ve `legal` doluysa `{ tur: 'secim', baslik: 'Koz seç', secenekler }`: `'♠ Maça'`, `'♥ Kupa'`, `'♦ Karo'`, `'♣ Sinek'`.
  - Skor satırları: `puan = scores[ad]`, `ek = 'söz 7 · 3 el'` (ihaleyi alan) ya da `'3 el'`; ihale sürerken `ek = 'pas'` ya da `'7 dedi'`.
  - Koz seçildiyse `bilgi`: `'Koz: ♥ Kupa'`; `'El 2 / 5'`.
  `click`: elimdeki kart `playable` içindeyse `{ type: 'play', i }`.
- [ ] **Step 1: Failing tests:** `'batak sahnesi: ihalede seçenekler legal ile aynı, sırası olmayanda secim yok'`, `'batak sahnesi: koz seçiminde dört seçenek'`, `'batak sahnesi: yerdeki kartlar atanın tarafında, açık; yalnız playable kartlar oynanır'`, `'batak sahnesi: kimlikler tekil, izleyicide el boş'`.
- [ ] **Step 2:** FAIL. **Step 3:** `sahne/batak.mjs`. **Step 4:** PASS.
- [ ] **Step 5:** Commit: `Masa: Batak sahnesi`

---

### Task 7: İstemcide kurallı kip

**Files:**
- Create: `public/masa/kural-hud.mjs`
- Modify: `public/masa/ag.mjs`, `public/masa/kontrol.mjs`, `public/masa/hud.mjs`, `public/masa/masa.mjs`
- Test: `test/masa-istemci.test.js`

**Interfaces:**
- Consumes: Görev 5 sahne sözleşmesi; sunucu olayları Görev 3.
- Produces:
  ```js
  // ag.mjs (baglan dönüşüne)
  hamle(key, id, hamle) -> Promise<{ error? }>   // ackli('masa:hamle', { key, id, hamle })
  oyun(tur, key)                                 // socket.emit('masa:oyun', { tur, key })
  // kontrol.mjs
  bagla(canvas, { ..., yalnizKamera = false })   // true: parçalar tutulmaz/taşınmaz, parçanın üstünden sürükleme kamerayı kaydırır,
                                                 // hedef kısayolları ve '?' listesi kapalı; kamera tuşları ve hareketleri aynen
  // hud.mjs (kur dönüşüne)
  kip(kurali: boolean)                           // true: serbest araç çubuğu, menüler ve istaka gizli (açık menüler kapanır)
  // kural-hud.mjs
  sureKaldi(game, simdi, yerelFark) -> number | null   // saniye; game.deadlines[game.me] yoksa null; yerelFark = istemci saati - game.now (görünüm geldiğinde)
  kur(kap, { ag, toast }) -> { goster(oyun: { key, game }, s: layout çıktısı, tikla: (id) => hamle | null), gizle(), coz() }
  // masa.mjs
  export function oyunGeldi(oyun: { key, game } | null)
  ```
  `kural-hud` çizer: üst satır (oyun adı, `'Sıra sende'` / `'Sıra: <ad>'` / `'Kartlar dağıtılıyor…'` (`hold > now`), kalan süre); `hud` öğeleri (skor tablosu, `secim` düğmeleri → `ag.hamle`, `bilgi`); istaka (`el`, her kart bir `<button>`, `oynanir` değilse `disabled`; tık → `tikla(id)` boş değilse `ag.hamle(key, game.id, hamle)`); bir hamle gönderilince yeni görünüm gelene kadar düğmeler kilitli, hata gelirse kilit açılır ve `toast`; oyun sürerken oyuncu için `'Oyunu bitir'` (iki basışlı: `'Emin misin? Tekrar bas'`) → `ag.oyun('bitir', key)`; `done` iken sıralama + `'Kapat'` → `ag.oyun('kapat', key)` + `'Aynı ekiple'` → `ag.oyun('tekrar', key)` (yalnız `game.humans` içindekine). Sıra bana gelince istaka kabı `sira` sınıfı alır.
  `masa.mjs`: `oyunGeldi` durumu saklar ve `planla()`; `ciz()` oyun varken sahneyi `import(\`./sahne/${key}.mjs\`)` ile yükler (anahtar `/^[a-z]+$/` değilse yok sayar; modül önbellekte), `cizim.guncelle({ masa: s.masa })`, `hud.kip(true)`, `kuralHud.goster(oyun, s, (id) => modul.click(oyun.game, id))`; oyun `null` olunca serbest çizime döner, `hud.kip(false)`, `kuralHud.gizle()`. Kip değişince `kontrol.coz()` ve `bagla(..., { yalnizKamera })` yeniden. `ac()` seçeneklerine `oyun: () => ({ key, game } | null)` eklenir; açılışta `oyunGeldi(secenek.oyun?.())`.

- [ ] **Step 1: Failing tests** (`test/masa-istemci.test.js`):
  - `'ag: hamle masa:hamle ack\'li yollar; oyun ack\'siz'` — sahte soket `emit` kayıtları.
  - `'kontrol: yalnizKamera parça tutmaz, parçanın üstünden sürükleme kamerayı kaydırır, hedef kısayolu çalışmaz'` — mevcut `kisayolDuzeni` kalıbıyla: `d.yer = { id: 'k1', masa: [3, 4] }`, pointerdown/move/up → `d.tutlar` boş, `d.kameralar` arttı; imleç `k1` üstündeyken `'k'` ve `'1'` → `d.islemler` boş.
  - `'kural-hud: sureKaldi kendi süremi yerel saat farkıyla verir, süre yoksa null'` — `game = { me: 'Ali', now: 1000, deadlines: { Ali: 31000 } }`, `sureKaldi(game, 6000, 5000)` → `25`; `deadlines: {}` → `null`; süre geçtiyse `0`.
- [ ] **Step 2:** FAIL. **Step 3:** Yukarıdaki değişiklikler. **Step 4:** `node --test test/masa-istemci.test.js test/masa-sahne.test.js` → PASS.
- [ ] **Step 5:** Commit: `Masa: istemcide kurallı kip (kural HUD, yalnız kamera kontrolü, sahne yükleme)`

---

### Task 8: Uygulama bağlantısı, lobiler ve metinler

**Files:**
- Modify: `public/app.js`, `public/index.html`, `public/css/games.css`, `public/lang/en-games.js`, `README.md`, `README.en.md`
- Create: `test/tools/masa-kural.html`

**Interfaces:**
- Consumes: giriş yükü `masaOyunlar`, `masaOyun`; olay `masa:gorunum { key, game }`; `masa.mjs` `oyunGeldi`, `ac(..., { oyun })`.
- Produces (app.js):
  - `let masaOyun = null` (`{ key, game } | null`); `socket.on('masa:gorunum', ({ key, game } = {}) => { ... })`: `game` varsa `masaOyun = { key, game }`, `null` ve `masaOyun?.key === key` ise `null`; ardından `renderLobbies()` ve `masaModule?.then((m) => m.oyunGeldi(masaOyun))`. Giriş yükünde `masaOyun = res.masaOyun || null`; odadan çıkışta (`kart` sıfırlamalarının yanında) `null`.
  - Giriş yükündeki her `masaOyunlar` öğesi için bir kez `LOBBY['masa:' + key] = { title: 'Masa: ' + title, tab: 'masa', running: () => Boolean(masaOyun), last: () => (masaOyun?.key === key ? masaOyun.game : null), hint: aciklama, opts: ayar && (...kart.js'teki düğme satırı kalıbı, lobby:opts { [ayar.anahtar]: v }), anyOpen: () => Object.keys(lobbies).some((k) => k.startsWith('masa:')) }` ve `#masa-lobiler` içine `<div id="lobby-masa:<key>" class="lobby">`.
  - `renderLobby`: sekme sınıfı `lobby-open` için `def.anyOpen ? def.anyOpen() : Boolean(lobby)`.
  - `loadMasa().then((m) => m.ac($('game-masa'), { ..., oyun: () => masaOyun }))`.
  - `index.html` `#game-masa` içine `<details id="masa-lobiler-kap" class="masa-lobiler"><summary>Oyun başlat</summary><div id="masa-lobiler"></div></details>`; Masa'da lobi açıkken `open`, kurallı oyun varken gizli.
- [ ] **Step 1:** Bağlantıları yaz. `test/tools/masa-kural.html`: `test/tools/masa-el.html` kalıbıyla, odaya girmeden sahte soketle `masa.mjs` açar; Pişti 2 ve 4 kişi, Batak ihale / koz / oyun / sonuç anları için elle yazılmış görünümler arasında düğmeyle geçer; hamle düğmeleri konsola yazar.
- [ ] **Step 2:** `public/lang/en-games.js`'e bu aşamada eklenen bütün Türkçe metinler (Görev 2 açıklamaları, Görev 5-7 HUD metinleri, `'Oyun başlat'`, hata iletileri `public/lang/en-server.js`'e). README'lere Masa satırına bir cümle: Masa'da Pişti ve Batak lobiden başlar.
- [ ] **Step 3:** `npm test` → hepsi PASS. `PORT=4100 node -r ./test/preload.js server.js`, iki pencere (`test:Ali`, gizli pencerede `test:Veli`): `/oda/genel/oyunlar/masa` → "Oyun başlat" → Masa: Pişti lobisi → başlat; iki tarafta kendi eli, sıra, oynama, el sonu, oyunu bitir, Kapat → serbest masa geri. Aynısını Batak (ihale, koz) için. `python3 -m http.server 4200` → `test/tools/masa-kural.html` dar ekran ve açık tema.
- [ ] **Step 4:** Commit: `Masa: kurallı oyun lobileri ve uygulama bağlantısı; metinler`

---

### Task 9: Belgeler

**Files:**
- Modify: `docs/superpowers/specs/2026-12-15-masa-3d-design.md`, `docs/superpowers/notes/2026-12-16-masa-devir-notu.md`

- [ ] **Step 1:** Spec §5.1: sahne imzası `layout(view)` (koltuk `view.me`/`view.players`'tan), `drop` kağıt oyunlarında gerekmedi (ilk ihtiyaç duyan oyunla eklenir). §5.2 ve §11 adım 3: kayıt `games/masa/kural.js` `OYUNLAR`'da; olaylar `masa:hamle`, `masa:oyun`, `masa:gorunum`. §11'e: kağıt oyunu motoru olan bir oyun = `OYUNLAR`'a satır + `SURE` + `sahne/<anahtar>.mjs` + dil + `test/masa-sahne.test.js` testleri.
- [ ] **Step 2:** Devir notu: Aşama 2a bitti; bekleyenlerde Aşama 2b (Rengârenk kural taslağı onayı) ve 2D/3D aynı oyunun aynı odada aynı anda açılabildiği (spec §5.2.1 gereği) not.
- [ ] **Step 3:** Commit: `Masa: aşama 2a belgeleri`
