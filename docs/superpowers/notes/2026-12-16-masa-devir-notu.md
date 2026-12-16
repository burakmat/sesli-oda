# Masa — devir notu (2026-12-16)

Başka bir yerde/oturumda devam edebilmek için: ne bitti, ne bekliyor, hangi kararlar verildi.
Tasarım: `docs/superpowers/specs/2026-12-15-masa-3d-design.md` · Plan (Aşama 0-1): `docs/superpowers/plans/2026-12-15-masa-asama-0-1.md`

## Durum
- **Aşama 1 (çekirdek + Serbest masa) bitti.** Sunucu: `games/masa/serbest.js` (saf model), `games/masa.js` (bağlayıcı), server.js kancaları. İstemci: `public/masa/*.mjs`. Oyunlar sekmesinde "Masa".
- **Aşama 2a (kurallı oyun altyapısı + Pişti + Batak) bitti.** Sunucu: `games/kart/oturum.js` (ortak oturum yöneticisi; 2D `games/kart.js` ve Masa aynı yöneticiyi kullanır), `games/masa/kural.js` (`OYUNLAR`, `SURE`, olaylar `masa:hamle` / `masa:oyun` / `masa:gorunum`). İstemci: `public/masa/sahne/{pisti,batak,ortak}.mjs`, `public/masa/kural-hud.mjs`. Yeni kağıt oyunu eklemek: spec §11.
- Sonradan eklenenler: kısayollar (`public/masa/kisayollar.mjs` tek tablo, `?` ile liste), çoklu kart çekme, desteye ekleme, çoklu zar; el istakası UX'i (`public/masa/el-secim.mjs`).
- Testler: `npm test` → 463 testin hepsi geçer (`.t3` gibi noktalı bir yolda da: `sendFile` artık `root` ile çağrılıyor). `test/subtitles.test.js` tam yükte ara sıra düşebilir (tek başına geçer).

## Bekleyenler
1. **Aşama 0 ölçümü (kullanıcı):** `test/tools/masa-spike.html` (atılacak deneme sayfası). `python3 -m http.server 4200` → `http://localhost:4200/test/tools/masa-spike.html`; Safari/Chrome/Firefox'ta touchpad ile: boşta kare sayısı (0 olmalı), kaydır/kıstır/⇧+kaydır doğru mu, hızlı harekette kare süresi (≤33 ms), fan/ısınma. Sonuç spec'e "§15 Aşama 0 sonuçları" olarak yazılıp sayfa silinecek.
2. **Gerçek tarayıcıda elle kontrol:** touchpad/Safari hareketleri, döndürme yönü, uzun basma, klavye kısayolları, elden masaya sürükleme, sahip kilidi/temizleme, sayfa yenileme, ayrılanın eli, dar ekran, gerçek Alt/Option tık.
3. **Açık risk:** fare tekerleği/touchpad ayrımı (`public/masa/girdi.mjs` `tekerlek`) Mac touchpad'de hızlı dikey kaydırmayı yakınlaştırma sanabilir. Doğrulanırsa çözüm: kaydırma/yakınlaştırma kararını her tekerlek akışının ilk olayında bir kez ver ya da `wheelDeltaY` kullan.
4. **Aşama 2b: Rengârenk.** Kural taslağının (eylem kartları, ceza, "Rengârenk!" yakalama süresi) kullanıcı onayı ve kendi kart yüzü atlası gerekiyor; onaydan sonra ayrı plan.
5. **Aşama 2a'dan tarayıcıda bulunanlar son düzeltme turunda kapandı** (denetleyici gerçek uygulamada 1280×800, 1024×640, 390×844 ve 844×390 yatayda doğruladı): kurallı kipte kamera bütün koltukları ve ortayı çerçeveler (`kamera.mjs` `cerceve`/`cerceveAra`, dikey ekranda dar koltuk halkası; çıkınca serbest kamera geri gelir); dar ekranda kural HUD'u yalnız üst satır + Skor düğmesi, ihale/koz seçimi istakanın üstünde şerit; `.masa` yüksekliği `--dock-h`'yi düşer (istaka alt çubuğun altında kalmaz). Aynı turda: oyun sürerken kendi serbest kilidini bırakma, bozuk `masa:gorunum` yükünün yok sayılması, sahne modülü yüklenemezse yeniden deneme, Masa lobi ayarının genel geçmesi, sonuç listesinde beraberlik vurgusu, `masa:gorunum` başına lobi yeniden çizimi, çeviri eksikleri. Ardından: geniş ekranda `.masa` sayfaya sığar (1280×800'de sayfa kaymaz, istaka kesilmez); yükseklik ≤500px (yatay telefon) da dar ekran sayılır (CSS sorguları ve `masa.mjs` `dar()` birlikte), masa üst ve alt çubuk arasına sığar. Yatay telefonda masa alanı küçük (~180px); rahat oyun için Tam ekran. Hâlâ açık: "Bilgisayar N" adları sohbetteki başlatma iletisinde çevrilmiyor; "Düz" kalitede (ortografik kamera) çerçeve perspektif hesabıyla yaklaşık.
6. **Bilinen davranış:** 2D ve 3D aynı oyun aynı odada aynı anda açılabilir (spec §5.2.1 gereği; `room.kart` Masa'dan bağımsız).
7. Erteleme: masadaki parçaları klavyeyle seçme (Tab/Enter), değişiklik başına yalnız farkı gönderme.

## Yerelde deneme
- Sunucu yalnız test önyüklemesiyle: `PORT=4100 node -r ./test/preload.js server.js` (`npm start` canlı veritabanına bağlanır, kullanma).
- Kayıtsız giriş: test sunucusu `test:<ad>` belirteçlerini kabul eder. `http://localhost:4100` açıkken konsolda `localStorage.setItem('token', 'test:Ali')` → `/oda/genel/oyunlar/masa`. `osyalcin` adı yönetici (kilit/temizle düğmeleri). İkinci kişi için gizli pencere.
- Odaya girmeden araçlar (`python3 -m http.server 4200`, depo kökünden): `test/tools/masa.html` (çizim katmanı), `test/tools/masa-el.html` (gerçek masa arayüzü + sahte soket; el istakası ve kontroller).

## Verilen kararlar (bedeli yanında)
- Kapalı kart/deste açık destenin yakınına bırakılınca birleşmez, yalnız konur (gizlilik; spec, planın harfiyen metninden önce). Bedel: oyuncu önce çevirir.
- Başkasının eli tek bileşen `{ id:'el:'+sahip, tur:'el', sahip, adet }`; elden masaya konan kart yeni id alır ve listenin sonuna gider. Bedel: küçük yerleşim değişikliği.
- Gizlilik testleri anlık görüntüye ek olarak bilgi akışını da sınar (`test/masa-serbest.test.js`).
- Masa durumu `room.masa` yerine bağlayıcının kendi `oda → masa` haritasında (oda boşalınca da kalır). Davranış aynı.
- El istakası 3D değil HTML; oyun adları için `{tr,en}` yok, mevcut I18N sözlüğü kullanılır.
- "Yüksek" kalitede gerçek gölge haritası yerine ucuz sahte gölge katmanı; antialias bağlam kurulurken sabit. Bedel: gerekirse gölge haritasına geçilir.
- Aşama 0 ölçümü beklenmeden ilerlendi; kalite otomatik seçiliyor. Bedel: ölçümden sonra varsayılan yeniden ayarlanır.
- Fare: tekerlek yakınlaştırır (sezgisel ayrım), orta tuş sürükle döndürür, sağ tuş sürükle kaydırır (kıpırdamazsa menü). Bedel: bazı aygıtlar yanlış sınıflanabilir (bkz. açık risk).
- Kısayollar: rakamlar destenin üstünde o kadar kart çeker (kamera açıları `C`'ye taşındı); `K` karıştır, `H` ele al/çek, `A` desteye ekle, `R`/`Shift+R` zar(lar), `?` liste. Desteye bilerek eklenen kart destenin yüzünü alır (açık desteye eklenen herkese görünür). Shift+rakam da çeker (AZERTY).
- El istakası: tık yalnız seçer/kaldırır; oynamak sürükle, seçiliyken masaya tık (Alt: kapalı), desteye tık, Enter/Shift+Enter. Seçiliyken masadaki başka bir parçaya tık kartı oraya koyar (parçayı almaz).

## Ertelenen küçük konular
- Model: `aci` elden geçerken sıfırlanmıyor (döndürme işlemi yokken zararsız); 1e9 kimlik sınırında elle bozulmuş kayıt.
- Sunucu: `tasi` konumu bırakılmadan kaydedilmez; `masa:ac`/`yonet` hız sınırsız; kapanan odanın boş satırı kalır; `surum` yeniden başlatmada sıfırlanır (istemci güvenmiyor); masa resimleri bellekte (oda başına en kötü ~60 MB); yenileme payında sunucu yeniden başlarsa el sahibinde kalır.
- Testler: kilit süpürmesi test edilmiyor; birkaç zayıf sıralama/koltuk testi.
- Çizim: başarısız doku yeniden denenmez; atlas hücre oranı; zar başlangıç pozu; kenarlarda üstüne gelme titremesi; tema rengi bir kez okunur (istaka atlası da); açık temada kart arkası kontrastı; `cizim.mjs` büyük; otomatik kalite tek ölçümle kaydedilir; kabul edilen "Düz görünüm" kaydedilmez; Firefox yakınlaştırma adımı ~3×; Windows orta tuş otomatik kaydırma.
- Kontroller: taşınan parça menüden silinince taşıma durumu temizlenmez; reddedilen koyma sonrası seçim kalkar; seçim yokken odaktaki el kartında Esc tuvale ulaşmaz; Android'de uzun bas + contextmenu çift menü.
