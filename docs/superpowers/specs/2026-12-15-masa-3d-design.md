# Masa: 3D masa oyunları ortamı — tasarım

Tarih: 2026-12-15 · Durum: taslak, onay bekliyor

## 1. Amaç ve neden

Odadakiler sesli sohbet ederken, ortadaki bir masanın etrafında oturuyormuş gibi kart ve masa oyunları oynasın.
Tabletop Simulator'daki "masada oturma" hissi istenir, ama onun ağır yanları (fizik, mod sistemi, serbest kamera)
istenmez. Site küçük bir arkadaş grubu için; başarı ölçüsü: 3-8 kişi, sıradan dizüstülerde ve touchpad ile, sesli
sohbet ve müzik açıkken takılmadan bir akşam oynayabilsin.

Bu iş ayrıca **yeni oyun eklemeyi kolaylaştırmalı**: bugün yeni bir oyun server.js, app.js, index.html,
LOBBY_GAMES, enterRoom yükü ve leaveRoom temizliğine ayrı ayrı dokunmayı gerektiriyor. Masa'ya oyun eklemek tek bir
kayıt satırı ve oyunun kendi dosyalarıyla olmalı.

## 2. Hedefler, hedef olmayanlar, kaçınılacaklar

**Hedefler**
- Tek bir 3D masa çalışma ortamı (çizim, kontrol, ağ); oyunlar bunun üstüne eklenti olarak oturur.
- İki kip: **Kurallı** (kuralları sunucu uygular, yalnız geçerli hamle yapılabilir) ve **Serbest** (kural yok,
  deste/zar/pul/tahta resmiyle elle oynanır).
- Touchpad, fare ve dokunmatik ekranla rahat kontrol; klavye kısayolları.
- Gizli bilgi (el kartları, gizli roller, casusbaşı anahtarı) yalnız hakkı olanın tarayıcısına gider.
- Bilgisayar oyuncuları (bot) kurallı oyunlarda eksik koltukları doldurur, ayrılanın yerine geçer.
- Türkçe ve İngilizce (sitenin mevcut i18n düzeni).

**Hedef olmayanlar (ilk sürümde)**
- Gerçek fizik motoru (devrilen kartlar, yuvarlanan zarın çarpışması).
- Oyun içi betik/mod sistemi, 3D model yükleme, Workshop benzeri içerik pazarı.
- Telefonda tam deneyim (telefon desteklenir ama sadeleştirilmiş görünümle; bkz. §8).

**Kaçınılacaklar (çalışsa bile başarısızlık sayılır)**
- Sesli sohbeti bozan, fanı çalıştıran ya da müziği takıltan bir masa.
- Gizli bilginin ağ trafiğinden okunabilmesi.
- Var olan ticari oyunların adını, görselini, karakterlerini taşıyan kopyalar (bkz. §10).
- app.js'i büyüten, odadan çıkınca temizlenmeyen yeni küresel durum.

## 3. Bugünkü durum (yapıya dayanak)

- **three.js r187** zaten `public/vendor/three.module.min.js` içinde; `public/esek.js` onu yalnız gerektiğinde
  `import()` ile yüklüyor. Masa da aynı yolu kullanır; masayı açmayan kimse 730 KB indirmez.
- **Kağıt oyunu motorları** (`games/kart/*.js`) temiz bir arayüze sahip: `meta, dealKey, dealCount, create,
  view(g, ad), legal, act, bot, timeout, waiting, delay, step`. Sunucu tarafı bağlayıcı `games/kart.js` her oyuncuya
  kendi görünümünü yolluyor, bot ve süre dolumunu yönetiyor. Masa'nın kural modülü arayüzü buna çok yakın; altı kağıt
  oyunu (Blackjack, Arasında, Hold'em, Pişti, Batak, Kemal) ince bir sarmalayıcıyla (§5.1) motorlarına dokunmadan
  masada açılabilir. Farklar: `kip` alanı yok, Kemal
  `create`'e `now` alır ve zamanla işleyen bir işaret düzeni var (sarmalayıcı `now`'a dokunmaz; oturum yöneticisi
  `games/kart/oturum.js` `create(koltuklar, botlar, ayarlar)` çağırır, `rnd` ve `now` motorun varsayılanları
  `Math.random` / `Date.now` olur; Kemal'in deterministik testi `now`'u doğrudan motora verir, `test/kart.test.js`).
- **Kod Adı** (`games/kodadi.js`) zaten var ama kural modülü biçiminde değil: `create({ io, rooms, … })` ile odaya
  bağlı, `setTimeout` botları ve `Math.random` kullanıyor. Tahta kurma, ipucu doğrulama, koltuk seçimi saf
  yardımcılar olarak dışa açık; kural akışı Masa arayüzüne taşınmak zorunda (§9).
- **Ortak sürükleme kalıbı**: `games/yapboz.js` grab/move/drop, tutana kilit, hareketsizlikte kilit düşmesi,
  istemci 50 ms'de bir hareket yollar, sunucu 30 ms'den sık geleni atlar (`MOVE_GAP`), yalnız o yapbozu açanlara yayın, sunucu otoriter. Serbest kip bunu 3D'ye taşır.
- **Lobi**: `LOBBY_GAMES` (`server.js:2415`) `{ label, min, max, opts, start }` ile oyunları tanıyor.
- **Pinch**: `public/yapboz.js:637` Mac touchpad kıstırmasını (`wheel` + `ctrlKey`) zaten yakalıyor.

## 4. Yaklaşımlar

| | A. Saf sandbox (TTS gibi) | B. Her oyun kendi 3D sahnesi | **C. Ortak masa + kural eklentileri (seçilen)** |
|---|---|---|---|
| Fikir | Sadece serbest masa; kuralları oyuncular yürütür | Her oyun kendi three.js sahnesini, kontrolünü yazar | Tek masa çalışma ortamı; oyun = kural modülü + sahne yerleşimi |
| Artı | En az kod | Her oyuna özel görsel | Kontrol, ağ, performans bir kez çözülür; oyun eklemek ucuz |
| Eksi | Gizli rol, Kod Adı, Uno türü oyunlar kuralsız kötü oynanır; gizli bilgi korunamaz | Her oyunda kontrol ve performans yeniden çözülür, tutarsız | Yerleşim dilinin (sahne tanımı) iyi tasarlanması gerekir |

C seçildi (kullanıcı ayrıntıyı bize bıraktı; gerekçe: istenen oyunların hepsi gizli bilgi ve kural ister, ve
"yeni oyun nasıl eklenir" sorusu ancak ortak bir çalışma ortamıyla ucuz olur). Serbest kip, C'nin kural modülü
olmayan bir "oyunu" olarak gelir; A'nın değeri de kaybolmaz.

Ayrıca: 3D yerine 2.5D (eğik 2D canvas) seçeneği konuşuldu; kullanıcı 3D istedi. Kamera sabit açılı tutularak
3D'nin maliyeti 2.5D'ye yaklaştırılır (§7).

## 5. Mimari

```
Tarayıcı                                             Sunucu
┌──────────────────────────────┐                     ┌─────────────────────────────┐
│ public/masa/masa.js (ES mod.)│  masa:* soket olay. │ games/masa.js (bağlayıcı)   │
│  ├ cizim.js  three.js sahne  │◄──────────────────► │  ├ oturum: oyun, koltuklar  │
│  ├ kontrol.js  girdi/kamera  │  görünüm (kişiye    │  ├ bot, süre, ayrılan       │
│  ├ ag.js  olaylar, tahmin    │  özel), hamle,      │  ├ serbest kip: kilit/konum │
│  ├ bilesen/ kart, taş, zar…  │  sürükleme          │  └ kayıt (room_state)       │
│  ├ hud.js  HTML üst katman   │                     │                             │
│  └ sahne/<oyun>.js yerleşim  │                     │ games/masa/oyunlar/<oyun>.js │
└──────────────────────────────┘                     │  (saf kural, yalnız sunucu)  │
                                                     └─────────────────────────────┘
```

### 5.1 Oyun = iki dosya

1. **Kural modülü** `games/masa/oyunlar/<anahtar>.js` — saf, deterministik (rastgelelik `rnd`, zaman `now`
   parametresiyle), yalnız sunucuda çalışır (gizli bilgili oyunlarda tarayıcıya `g` gönderilemez; tarayıcının
   ihtiyacı olan her şey `view` içinde gelir). Kağıt oyunu motorlarıyla aynı arayüz:
   ```js
   meta = { key, title, min, max, fill, opts, optsSpec, kip: 'kurallı' }   // title Türkçe; İngilizcesi I18N sözlüğünde
   create(players, bots, opts, rnd) -> g
   view(g, ad) -> kişiye özel görünüm (gizli olan null / gizli)
   legal(g, ad) -> [hamle]           // bağlayıcı bunu view'a `legal` alanı olarak ekler
   act(g, ad, hamle) -> { error? }   // geçersizse g değişmez
   bot(g, ad) -> hamle
   timeout(g, ad) -> hamle | null    // süre dolunca yerine yapılacak
   waiting(g) -> [ad]                // sırası gelenler (süre göstergesi)
   step(g) -> bool                   // otomatik adım (dağıtım, tur sonu)
   delay(g) -> ms
   ```
   Var olan `games/kart/*.js` motorları `sarmala(motor, { aciklama, ayar })` ile kayda girer: motoru kopyalar ve `meta`'ya `kip: 'kurallı'`, `aciklama`, `ayar` ekler (başka bir şey değiştirmez). Dağıtım beklemesi (`dealKey/dealCount`), süre ve bot gecikmesi `games/kart/oturum.js` oturum yöneticisinde işlenir.
   Motor dosyaları değişmez; 2D sürümleri aynı motorlarla çalışmayı sürdürür.
2. **Sahne yerleşimi** `public/masa/sahne/<anahtar>.mjs` — yalnız tarayıcıda. Görünümü bildirimsel bir sahne
   tanımına çevirir ve masadaki etkileşimi hamleye çevirir:
   ```js
   layout(view) -> { masa, el, hud }                  // koltuk view.me / view.players'tan çıkar
   click(view, id) -> hamle | null                    // tek tıkla oynanan hamleler
   ```
   `drop(view, bilesenId, bolgeId)` (sürükle-bırak) kağıt oyunlarında gerekmedi; ilk ihtiyaç duyan oyunla eklenir.
   Sahne tanımı örneği:
   ```js
   { id: 'el:ali:3', tur: 'kart', yuz: { r: 12, s: 'H' } | null, bolge: 'el:ali', sira: 3, vurgu: true }
   { id: 'yigin', tur: 'bolge', sekil: 'yigin', konum: [0, 0], etiket: 'Orta' }
   ```
   Çizim katmanı önceki tanımla yenisini karşılaştırır (id ile), değişen bileşenleri animasyonla taşır. Oyun yazan
   kişi three.js bilmez; yalnız bileşen türleri ve bölgelerle konuşur.

### 5.2 Kayıt: oyun başına tek satır

`games/masa/kural.js` içinde:
```js
const OYUNLAR = {
  pisti: sarmala(require('../kart/pisti'), { aciklama: '...', ayar: { anahtar: 'target', etiket: 'Hedef:' } }),
  batak: sarmala(require('../kart/batak'), { aciklama: '...', ayar: { anahtar: 'rounds', etiket: 'El:' } }),
  // ...
};
```
Kurallı oyunun ağ olayları: istemciden sunucuya `masa:hamle` (hamle, ack ile) ve `masa:oyun`
(`{ tur: 'bitir' | 'kapat' | 'tekrar', key }`); sunucudan istemciye `masa:gorunum` (`{ key, game }`, kişiye özel görünüm).
Bu liste otomatik olarak lobiye (`LOBBY_GAMES`) `masa:<anahtar>` girdileri üretir, oyun seçici kartlarını ve
`enterRoom` yükünü besler, odadan çıkışta temizliği yapar.

Bunun için **bir kerelik** bağlantı işi gerekir (aşama 1-2), kağıt oyunlarının bugünkü bağlantısıyla aynı
noktalar: server.js'te oda başlangıç durumu (`room.masa`), `enterRoom` yükü, `leaveRoom` içinde `left()`, oda
kapanınca `clear()`, soket `bind` ve `LOBBY_GAMES`'e katılma; app.js'te oyun listesine (`GAMES`, `GAME_PATHS`, oyun
kartı bilgileri) tek bir "Masa" girdisi ve yükleyici. Bundan sonra eklenen oyunlar server.js'e, app.js'e ve
index.html'e dokunmaz; sunucu kayıt listesini (anahtar, ad, min/max, seçenekler) `enterRoom` yükünde istemciye
gönderir, Masa'nın oyun seçicisi oradan çizilir.

### 5.2.1 Odadaki masa durumu (karar)

- Bir odada aynı anda **tek Masa oturumu** vardır. Durum, yapbozdaki gibi bağlayıcının kendi `oda kodu → masa`
  haritasında tutulur (oda nesnesi boşalınca silinse de masa kalır ve kayıttan geri gelir).
- **Serbest masa** lobi oyunu değildir; Masa açılınca doğrudan görünür, odadaki **herkes** dokunabilir. Oda sahibi
  ve yönetici "Masayı kilitle" ile yalnız kendilerine açabilir, "Masayı temizle" ile sıfırlayabilir.
- **Kurallı oyun** lobiden başlar; başlayınca serbest düzen kaydedilmiş olarak kenara çekilir (görünmez), oyun
  bitince ya da iptal edilince geri gelir. Aynı anda ikinci bir kurallı Masa oyunu başlatılamaz (lobi bunu söyler).
- 2D kağıt oyunları (`room.kart`) Masa'dan bağımsızdır; 2D Pişti ile 3D Pişti aynı odada aynı anda olabilir.
- Serbest masaya yüklenen tahta/kart resimleri tier list kart resmi deposunu (`cards/<uuid>`, `/card-img/`)
  kullanır; resim başına en çok 3 MB, istemci uzun kenarı 2048 px'e küçültür; masa başına en çok 20 resim.

### 5.3 Bileşen takımı (çizim katmanı sağlar)

| Bileşen | Kullanım | Not |
|---|---|---|
| kart | iskambil, renk kartları, yasa kartları, rol kartları, kelime kartları | yüz/arka dokuları canvas'ta çizilir, tek doku atlası |
| taş | okey taşı, Kod Adı kelime kartı (kalın) | istaka üstünde dizilir |
| pul | tavla pulu, kızma birader piyonu, sayaçlar | instancing |
| zar | d6 | sonucu sunucu belirler, istemci o yüze giden kısa animasyon oynatır |
| tahta | tavla, kızma birader, iz pistleri (yasa/seçim sayacı) | prosedürel ya da yüklenen resim |
| bölge | yığın, el, sıra, ızgara, koltuk önü | görünmez ya da hafif çizgili alan, bırakma hedefi |
| paravan | kişiye özel alan (kendi elin, gizli rolün) | yalnız sahibine açık yüzle çizilir |
| hud | oylama, ipucu yazma, seçim pencereleri, skor | HTML üst katman; 3D'de yazı girişi yapılmaz |

Yeni bileşen türü eklemek çizim katmanına iş çıkarır; oyunlar mümkün olduğunca var olan türlerle yazılır.

### 5.4 Ağ ve eşitleme

**Kurallı kip** (olay güdümlü, düşük trafik):
- İstemci `masa:hamle { oyun, hamle }` (ack'li) yollar; sunucu `act` çalıştırır, başarılıysa her oyuncuya
  `masa:gorunum` ile **kendi** `view` sonucunu yollar (kart.js'teki `viewFor` gibi). İzleyiciler (oyunda olmayan
  odadakiler) gizli bilgisi olmayan izleyici görünümünü alır.
- Kişinin elindeki kartı tutup gezdirmesi diğerlerine `masa:imlec { bilesen, konum }` ile `volatile` olarak,
  en çok 10 Hz gider (yalnız konum; kartın yüzü değil). Bu sosyal his içindir, durumu değiştirmez.
- İstemci, görünümle gelen `legal` listesiyle geçersiz bırakmayı yerel olarak engeller (anında geri sekme) ve
  geçerli hedefleri vurgular; son karar sunucuda.

**Serbest kip** (yapboz kalıbı):
- `masa:tut / masa:tasi / masa:birak / masa:cevir / masa:karistir / masa:dagit / masa:zar` olayları.
- Tutulan bileşen tutana kilitli; 30 sn hareketsizlikte ya da kopunca kilit düşer.
- `tasi` en sık 50 ms'de bir; sunucu daha sıkı geleni atlar (yapbozdaki `MOVE_GAP`).
- Destedeki kartların sırası ve yüzü kapalı kartların değeri sunucuda; kapalı kart istemciye `yuz: null` gider.
  "Elime al" ile paravana alınan kart yalnız sahibine açılır.
- Masa düzeni `room_state` içinde `masa` satırına, 2 sn gecikmeyle toplu yazılır; oda boşalıp dolunca geri gelir.

**Ortak**
- Her olay `guardHandlers` altında; girdi doğrulaması sunucuda (id biçimi, sayısal sınırlar, oyuncu sırası).
- Hız sınırı: hamle 10/sn, imleç 10 Hz, zar 1/sn kişi başına.
- Birleşik odalarda (merge) masa ev sahibi odanın masasıdır, diğer oyunlardaki kuralla aynı.

## 6. Kontroller

Varsayılan alma biçimi **tıkla al, tıkla bırak**; basılı tutup sürükleme de çalışır (ikisi aynı kodla:
"tutuluyor" durumu imleci izler, bir sonraki tıklama ya da bırakma yerleştirir).

| Eylem | Touchpad | Fare | Dokunmatik | Klavye |
|---|---|---|---|---|
| Kamerayı kaydır | iki parmakla kaydır (`wheel` deltaX/Y) | sağ tuş sürükle | iki parmakla sürükle | ok tuşları |
| Yakınlaştır | kıstır (`wheel`+`ctrlKey`; Safari `gesturechange`) | tekerlek | kıstır | + / − |
| Döndür / eğ | ⇧ + iki parmak | orta tuş sürükle | iki parmakla döndür | Q / E |
| Hazır açılar | — | — | alttaki düğmeler | 1 üstten, 2 koltuğum, 3 elim |
| Al / bırak | tıkla, tıkla | tıkla ya da sürükle | dokun, dokun | Tab ile seç, Enter |
| Çevir | F | F | uzun bas → menü | F |
| Bileşen menüsü | sağ tık (iki parmak tık) | sağ tık | uzun bas | M |
| Bırakmayı iptal | Esc | Esc | boşluğa dokun | Esc |

Kurallar:
- Kamera serbest yörünge değildir: yakınlaştırma ve eğim sınırlı, masa dışına çıkılamaz; hazır açılara yumuşak geçiş.
- Masa alanındaki `wheel` olayları sayfanın kaymasını ve tarayıcı yakınlaştırmasını engeller (`passive: false`,
  `preventDefault`); masa dışında normal davranış.
- Fareyle üstüne gelince bileşen hafifçe kalkar; geçerli bırakma hedefleri tutulurken parlar (görünümdeki `legal`'dan).
- Kendi elin her zaman ekranın altında, kameradan bağımsız bir "istaka" olarak durur (HTML üst katman; kart
  yüzleri aynı doku atlasından); kart seçmek için masayı çevirmek gerekmez.

## 7. Performans

Hedef: 2019 sonrası bir dizüstünün tümleşik GPU'sunda, sesli sohbet + YouTube açıkken masa boştayken ~0 GPU işi,
etkileşimde 60 fps, en kötü durumda 30 fps.

- **İstek üzerine çizim**: sürekli döngü yok. Kamera hareketi, animasyon, imleç ya da durum değişince
  `requestAnimationFrame` istenir; hepsi bitince durur.
- Sekme gizliyken, oyun sekmesi kapalıyken ya da masa ekranda değilken çizim tamamen durur.
- Piksel oranı en çok 1.5 (ayarla 1 / 2); gölge yalnız "yüksek" kalitede ve tek yönlü, statik gölge haritası.
- Kartlar ve pullar `InstancedMesh`; tüm kart yüzleri tek doku atlasında (canvas ile çizilir, dosya indirilmez).
- En çok ~300 bileşen; serbest kipte üst sınır sunucuda uygulanır.
- WebGL bağlamı kaybolursa sahne yeniden kurulur; WebGL yoksa ya da `failIfMajorPerformanceCaveat` ile açılamıyorsa
  "Düz görünüm" (aynı çizim, ortografik kamera, gölgesiz, antialias'sız) önerilir; o da yoksa bilgilendirme notu.
- Kalite ayarı (düşük / orta / yüksek) yerel olarak saklanır; ilk açılışta kısa bir kare süresi ölçümüyle seçilir.
- three.js yalnız Masa ilk açıldığında `import()` edilir; Masa modülleri de öyle.

## 8. Ekranlar ve cihazlar

- Masa, oyunlar sekmesinde "Masa" bölümü olarak açılır; lobi akışı mevcut lobiyle aynı ("Lobi oluştur" → oyun
  seç → oyuncular katılır → başlat). Oyun seçicide Masa oyunları kendi grubunda görünür.
- Tam ekran düğmesi (Fullscreen API) masayı tüm pencereye yayar; sesli sohbet şeridi küçük kalır.
- Tablet ve dizüstü birinci sınıf. Telefonda (dar ekran): kamera "üstten" açıya kilitli, el istakası iki sıra,
  HUD alttan çekmece. (Kararımız: telefonu dışlamıyoruz, ama ona göre tasarlamıyoruz.)

```
┌─────────────────────────────────────────────┐
│  [Masa: Pişti]           ⏱ 0:24   ⚙  ⛶      │
│                                             │
│           (Veli)    ▭▭▭▭     (Ayşe)          │
│                                             │
│                  ┌──────┐                   │
│                  │ 7♥ ▓▓│  ← orta yığın      │
│                  └──────┘                   │
│   (Bot)                                     │
│                                             │
│   ┌──┐┌──┐┌──┐┌──┐   ← kendi elin (istaka)  │
│   │J♠││7♣││K♦││2♥│                          │
│  [1 Üstten] [2 Koltuğum] [3 Elim]           │
└─────────────────────────────────────────────┘
```

## 9. Oyunlar

İlk liste kullanıcıdan; adlar ve temalar §10'daki kurala göre.

| # | Oyun | Kip | Kaynak | Not |
|---|---|---|---|---|
| 1 | **Serbest masa** | serbest | yeni | 52+2 deste, zarlar, pullar, tahta resmi yükleme. Çalışma ortamını kanıtlar. |
| 2 | **İskambil oyunları** (Pişti, Batak, Kemal, Hold'em, Blackjack, Arasında) | kurallı | `games/kart/*` | Motorlar aynen; yalnız sahne yerleşimleri yazılır. 2D sürümleri yerinde kalır. Önce Pişti ve Batak. |
| 3 | **Rengârenk** (Uno türü) | kurallı | yeni | Renk/sayı eşleştirmeli, el bitirmeli oyun (Crazy Eights ailesi). Kendi adı, kart tasarımı ve eylem kartları. |
| 4 | **Kod Adı** | kurallı | `games/kodadi.js` | 5×5 kelime taşları masada; ipucu HUD'dan yazılır. Kural akışı `games/masa/oyunlar/kodadi.js` olarak arayüze taşınır; tahta kurma, ipucu doğrulama, koltuk seçimi gibi saf yardımcılar `games/kodadi.js`'ten alınır. Karar: 2D Kod Adı ilk aşamada olduğu gibi kalır; yeni modül kararlı olunca 2D de ona geçirilir (ayrı iş). |
| 5 | **Gölge Meclis** (gizli rol / meclis türü) | kurallı | yeni | Gizli takımlar, seçilen başkan + vekil, yasa kartları, oylama. Kendi teması, adları, görselleri ve kural farkları (§10). 5-10 kişi; botsuz (sosyal çıkarım botla anlamsız), en az 5 insan. |
| 6 | **Okey** (öneri) | kurallı | yeni | Türkiye'de en çok oynanan masa oyunu; istaka ve taşlar 3D'de en çok değer katan örnek. 4 kişi, botla tamamlanır. Karar: klasik Okey (101 değil); 106 taş, gösterge ve okey taşı, sahte okeyler, çift bitirme ve okeyle bitirme çift puan; 20'den düşen puan sayacı. 101 sonra ayrı oyun olabilir. |
| 7 | **Tavla** (öneri) | kurallı | yeni | Zar + pul; 2 kişi, bot. Zar animasyonu masanın vitrin anı. Karar: Türk usulü tavla (portes), mars 2 puan, katlama zarı yok, maç uzunluğu lobide 1 / 3 / 5. |
| 8 | **Kızma Birader** (öneri) | kurallı | yeni | Herkesin bildiği, 2-4 kişi + bot, öğrenmesi sıfır. Karar: çıkış için 6, 6 atan yeniden atar, rakibi kırmak zorunlu değil, eve tam sayıyla girilir. |
| — | Sonra | | | Takımada, Yedi Kapı, Yörünge'ye 3D sahne yerleşimi; satranç/dama. |

Öneri gerekçesi: Okey, Tavla ve Kızma Birader geleneksel (telifsiz), grubun zaten bildiği oyunlar ve 3D'nin
(istaka, zar, tahta) en çok fark yarattığı türden.

### 9.1 Gölge Meclis — çerçeve (kural ayrıntısı oyun tasarımında netleşir)
- Oyuncular gizlice iki takıma ayrılır: **Muhafızlar** (çoğunluk) ve **Gölgeler** (azınlık, birbirini bilir);
  Gölgelerin gizli lideri **Gölge Efendi**.
- Her tur sıradaki başkan bir vekil aday gösterir, herkes açık oy verir; geçerse başkan 3 yasa kartından birini
  atar, vekil kalan ikiden birini yürürlüğe koyar. Kart bilgisi yalnız ilgili kişilerin tarayıcısına gider.
- Kazanma: Muhafızlar 5 yasa ya da Gölge Efendi'yi sürgün; Gölgeler 6 yasa ya da belirli eşikten sonra
  Gölge Efendi'nin vekil seçilmesi.
- Özgün dokunuşlar (oyunu kendi oyunumuz yapan kısım; aşama 3 başında sayı eşikleri ve kişi sayısına göre takım
  dağılımı tablosuyla birlikte kural taslağı olarak yazılıp kullanıcının onayına sunulur; en az ikisi seçilir): başkanın tek
  seferlik "mühür" yetkisi yerine kart açtırma pazarlığı, sürgün edilen oyuncunun hayalet oyla devam etmesi,
  meclis olay kartları (her 3 turda bir rastgele kural değişikliği), takım sayısının 9-10 kişide üç olması.
- Oylama ve seçimler HUD'dan; masada başkan tokmağı, vekil kartı, iki yasa pisti, seçim sayacı.

### 9.2 Rengârenk — çerçeve
- 4 renk × 0-9 sayı kartları, eylem kartları ve renk seçtiren joker kartlar; ilk elini bitiren eli kazanır.
- Eylem kartları kendi tasarımımız (ör. "Pas", "Yön değiştir", "+2", "Takas: elini biriyle değiş", "Renk seç").
- Kart yüzleri kendi çizimimiz (canvas atlasında), kendi renk paletimiz; bilinen ticari oyunun logosu,
  kart düzeni ya da adı kullanılmaz.
- Son kartta "Rengârenk!" demek bir düğme (HUD); diyemeyen yakalanırsa ceza kartı.

## 10. Adlar, temalar ve telif kuralı

- Masa'ya gelen oyunlar **ya geleneksel ve telifsiz** (iskambil oyunları, Okey, Tavla, Kızma Birader), **ya da
  bilinen bir türün özgün bir örneği** olur: kendi adı, teması, görselleri ve en az birkaç kural farkı vardır.
- Ticari oyunların adı, logosu, karakterleri, kart görselleri, kural kitabı metni kopyalanmaz. Secret Hitler'in
  CC BY-NC-SA lisansı ticari olmayan kullanıma izin verse de, gerçek tarihî figürleri oyun teması yapmamak ve
  oyunu kendimizin kılmak için Gölge Meclis kendi temasıyla yapılır.
- Kod Adı sitede zaten var; Masa onun mevcut kurallarını yeniden kullanır.
- Serbest masada kullanıcıların yüklediği tahta/kart resimleri yükleyenin sorumluluğundadır; site hazır içerik
  olarak ticari oyun içeriği sunmaz.

## 11. Yeni oyun nasıl eklenir (geliştirici rehberi)

1. **Kural modülü**: `games/masa/oyunlar/<anahtar>.js` — §5.1 arayüzü. Saf; `Math.random` değil `g.rnd`,
   `Date.now` değil `now` kullanır; ağ ve DOM bilmez. Gizli bilgiyi `view` dışında hiçbir yoldan dışarı vermez.
2. **Sahne yerleşimi**: `public/masa/sahne/<anahtar>.mjs` — `layout`, `click`, `baslik` (`drop` yalnız oyun gerektirirse); HUD pencereleri (oylama,
   seçim, ipucu) için `hud` tanımları. Yalnız var olan bileşen türleri.
3. **Kayıt**: `games/masa/kural.js` içindeki `OYUNLAR`'a bir satır (süre için `SURE`'ye de). Lobi, seçici kartı, giriş yükü, temizlik otomatik; olaylar `masa:hamle`, `masa:oyun`, `masa:gorunum`.
4. **Dil**: `public/lang/en-games.js` içine İngilizce metinler (oyun adı ve HUD metinleri).
5. **Testler** (`test/masa-<anahtar>.test.js`, mevcut `node:test` + `test/helpers.js`):
   - Kurallar: sabit `rnd` ile tam bir oyun; geçersiz hamle reddi; `legal` ile `act`'in tutarlılığı.
   - **Gizlilik testi**: her oyuncunun `view` çıktısında başkasının gizli bilgisi yok (ortak yardımcı:
     `gizliSizmaz(oyun, kurulum)` her adımda bütün görünümleri tarar).
   - Botlarla (insansız) oyun sonuna kadar gider, takılmaz.
   - Soket entegrasyonu: lobi → başlat → birkaç hamle → ayrılan oyuncunun yerine bot.
   - Sahne: `layout` her görünüm için geçerli tanım üretir (id tekil, bölgeler var) — Node'da çalışır, three.js gerekmez.
6. **Gözle deneme**: `test/tools/` altındaki bileşen sayfası gibi bir `masa.html` aracı, oyunu sahte görünümlerle
   tek tarayıcıda dört koltuktan açar.

Kağıt oyunu motoru olan bir oyun için kısa yol: `OYUNLAR`'a bir satır + `SURE` + `public/masa/sahne/<anahtar>.mjs`
(`layout`, `click`, `baslik`) + dil metinleri + `test/masa-sahne.test.js` içine sahne testleri.

Tahmini büyüklük: kağıt oyunu motoru olan bir oyun için yalnız sahne yerleşimi ~150-300 satır; sıfırdan bir kurallı
oyun (Rengârenk) ~400-700 satır kural + ~250 satır sahne + testler.

## 12. Aşamalar

| Aşama | İçerik | Biter sayılır |
|---|---|---|
| 0. Deneme (spike) | Boş masa + 100 kart, istek üzerine çizim, touchpad hareketleri | Mac (Safari, Chrome, Firefox) touchpad'de kıstırma/kaydırma/döndürme çalışıyor; sesli sohbet + YouTube açıkken boşta GPU ~0, etkileşimde ≥30 fps (tümleşik GPU'lu bir dizüstü) |
| 1. Çekirdek + Serbest masa | çizim, kontrol, ağ, bileşen takımı, serbest kip, kayıt | 4 kişi aynı masada deste karıştırıp dağıtıyor, zar atıyor; kapalı kart ağda görünmüyor |
| 2. Kural eklentileri | `games/masa/kural.js`, kart motoru sarmalayıcı, Pişti + Batak sahneleri, Rengârenk | Yeni oyun eklemek §11 dışında dosyaya dokunmuyor |
| 3. Sosyal oyunlar | Kod Adı sahnesi, Gölge Meclis | 7 kişilik Gölge Meclis oynanıyor, gizlilik testleri geçiyor |
| 4. Geleneksel | Okey, Tavla, Kızma Birader | — |

Her aşama ayrı PR; aşama 0 atılacak koddur, sonuçları aşama 1'in tasarımına geri beslenir.

**Aşama 0 başarısız olursa (karar):**
- Bir tarayıcıda touchpad hareketleri güvenilir yakalanamıyorsa: o tarayıcıda kamera ekrandaki düğmelerle ve
  klavyeyle sürülür, alma/bırakma (tıkla-tıkla) aynen çalışır; iş durmaz.
- Performans hedefi tutmuyorsa: varsayılan "Düz görünüm" (ortografik, gölgesiz) olur ve 3D "yüksek kalite" seçeneği
  olarak kalır; bu da tutmuyorsa durulup kullanıcıyla 2.5D'ye dönmek konuşulur.

## 13. Riskler

- **Performans ses/videoyla çakışır** → istek üzerine çizim, kalite ayarı, aşama 0 ölçümü kapı.
- **Safari touchpad olayları** farklı (`gesture*`) → aşama 0'da üç tarayıcıda doğrulanır.
- **Sahne tanımı dili yetersiz kalır** → ilk üç oyun (serbest, Pişti, Rengârenk) farklı ihtiyaçlarla dili
  zorlar; Gölge Meclis'ten önce gözden geçirilir.
- **Kapsam büyümesi** (fizik, mod) → §2'deki hedef olmayanlar; yeni bileşen türü ancak bir oyun gerektirdiğinde.
- **app.js şişmesi** → Masa'nın tüm istemci kodu `public/masa/` altında ES modülü; app.js'e yalnız yükleyici ve
  sekme bağlantısı.

## 14. Kurucuya bırakılanlar

- Dosya içi modül bölümlenmesi, animasyon eğrileri ve süreleri, doku atlası düzeni.
- Sahne tanımındaki alan adlarının son hali (yukarıdakiler örnek).
- Bot zorluk seviyeleri (her oyunda en az bir "makul" bot yeterli).
- Masa kumaşı / ışık görünümü; sitenin tema sistemine (`public/themes/`) uyumlu renkler.
