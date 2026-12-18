#!/usr/bin/env python3
# Masa: Batık Mağara, Yayla Köyü ve Kervan Yolu setlerini public/masa/setler.json'a yazar (yeniden çalıştırılabilir:
# önce bm-/yk-/kr- kayıtlarını ve bu üç seti siler). Çalıştır: python3 test/tools/masa-oyunlar.py
import json, os

YOL = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'masa', 'setler.json')
veri = json.load(open(YOL, encoding='utf-8'))
ONEKLER = ('bm-', 'yk-', 'kr-')
SETLER = ('magara', 'yayla', 'kervan')
veri['arkalar'] = {k: v for k, v in veri['arkalar'].items() if not k.startswith(ONEKLER)}
veri['kartlar'] = {k: v for k, v in veri['kartlar'].items() if not k.startswith(ONEKLER)}
veri['setler'] = [s for s in veri['setler'] if s['id'] not in SETLER]
class Tekil(dict):
    # Aynı kod iki kez tanımlanırsa üretim durur (bm-kalinti hem karo hem jeton olmuştu: karo sessizce ezilmişti).
    def __setitem__(self, k, v):
        if k in self:
            raise KeyError('kod iki kez tanımlandı: ' + k)
        super().__setitem__(k, v)


A, K = Tekil(veri['arkalar']), Tekil(veri['kartlar'])
veri['arkalar'], veri['kartlar'] = A, K

# ---------------- Batık Mağara (ortak keşif) ----------------
A['bm-karo'] = {'renk': '#2b2622', 'vurgu': '#c9a46a', 'yazi': 'MAĞARA', 'bicim': 'kare', 'boy': 12}
A['bm-tehlike'] = {'renk': '#3a1d1d', 'vurgu': '#e8735a', 'yazi': 'TEHLİKE'}
A['bm-rol'] = {'renk': '#1f2b33', 'vurgu': '#8fc7d9', 'yazi': 'KAŞİF'}
A['bm-jeton'] = {'renk': '#3a3330', 'vurgu': '#c9a46a', 'yazi': '', 'bicim': 'yuvarlak', 'boy': 4}

KARO = '#5d4c3b'
karolar = [  # id, ad, simge, kenar (K D G B: üst, sağ, alt, sol), metin, adet
    ('giris', 'Giriş', '🔦', '1111', 'Başlangıç ve çıkış', 0),
    ('tunel', 'Tünel', '', '1010', '', 3),
    ('donemec', 'Dönemeç', '', '1100', '', 4),
    ('kavsak', 'Kavşak', '', '1110', '', 4),
    ('oda', 'Büyük Oda', '', '1111', '', 2),
    ('dar', 'Dar Geçit', '🪨', '1010', 'Girmek için zar 3+', 2),
    ('su', 'Su Birikintisi', '💧', '1111', 'Girerken zar 1–2: 1 can', 2),
    ('cokuk', 'Çökük Tavan', '⚠️', '1110', 'Göçükte burada 2 can', 2),
    ('kalintioda', 'Kalıntı Odası', '🏺', '1000', 'Açılınca 1 Kalıntı koy', 4),
    ('kamp', 'Kamp Yeri', '🔥', '1111', '1 aksiyon: 1 can', 2),
    ('gol', 'Yeraltı Gölü', '🌊', '1111', 'Geçmek 2 aksiyon', 1),
    ('yarik', 'Yarık', '🕳️', '1010', 'Atlamak için zar 4+', 2),
]
for i, ad, simge, kenar, metin, _ in karolar:
    K['bm-' + i] = {'arka': 'bm-karo', 'ad': ad, 'simge': simge, 'kenar': kenar, 'metin': metin, 'renk': KARO}

tehlikeler = [
    ('sessiz', 'Sessizlik', '🤫', 'Bir şey olmaz… şimdilik.', 6),
    ('gocuk', 'Göçük', '🪨', 'Çökük Tavan’dakiler 2 can kaybeder. Sırası olan zar atar: 1–2 ise 1 can kaybeder.', 4),
    ('su', 'Su Yükseliyor', '🌊', 'Su karolarındakiler 1 can kaybeder. Açıktaki 4. Su Yükseliyor’sa mağarayı su bastı: kaybettiniz.', 4),
    ('uyanis', 'Yaratık Uyanır', '👁️', 'Bir yaratığı sırası olandan en uzak açık karoya koy. Yaratık kalmadıysa hepsi 1 karo yaklaşır.', 4),
    ('av', 'Av Vakti', '🐾', 'Her yaratık en yakın kaşife 1 karo yaklaşır. Kaşifle aynı karodaki yaratık 1 can alır.', 3),
    ('fener', 'Fener Titrer', '🕯️', 'Sırası olan oyuncu bir sonraki turunda 2 aksiyon yapar.', 2),
    ('yanki', 'Yankı', '🦇', 'Karo destesinin üstündeki karoya bak; istersen desteyi karıştır.', 2),
]
for i, ad, simge, metin, _ in tehlikeler:
    K['bm-t-' + i] = {'arka': 'bm-tehlike', 'ad': ad, 'alt': 'Tehlike', 'simge': simge, 'metin': metin, 'renk': '#5a2a24'}

roller = [
    ('rehber', 'Rehber', '🧭', 'Hareket aksiyonunda 2 karo ilerleyebilirsin.'),
    ('hekim', 'Hekim', '🩹', '1 aksiyon: aynı karodaki bir kaşife (sana da) 1 can ver.'),
    ('dalgic', 'Dalgıç', '🤿', 'Su Birikintisi, Yeraltı Gölü ve Su Yükseliyor seni etkilemez.'),
    ('kazici', 'Kazıcı', '⛏️', 'Dar Geçit ve Yarık zarlarına 2 eklersin.'),
    ('isikci', 'Işıkçı', '🏮', 'Keşfederken 2 karo çek, birini koy, ötekini destenin üstüne geri koy.'),
    ('avci', 'Avcı', '🏹', 'Kovma zarına 2 eklersin; kovduğun yaratık 2 karo uzaklaşır.'),
]
for i, ad, simge, metin in roller:
    K['bm-r-' + i] = {'arka': 'bm-rol', 'ad': ad, 'alt': 'Kaşif', 'simge': simge, 'metin': metin, 'renk': '#24445a'}
K['bm-can'] = {'arka': 'bm-jeton', 'ad': 'Can', 'simge': '❤️', 'renk': '#7a1f2b'}
K['bm-kalinti'] = {'arka': 'bm-jeton', 'ad': 'Kalıntı', 'simge': '🏺', 'renk': '#b08a3e'}

magara = {
    'id': 'magara', 'ad': 'Batık Mağara', 'kisi': [1, 5],
    'aciklama': 'Ortak oyun: mağarayı karo karo keşfedin, 3 kalıntıyı bulun ve su basmadan Giriş’e dönün.',
    'oyuncuYerleri': [[-3, -3], [3, -3], [-3, 3], [3, 3], [0, 0]],
    'kurallar': [
        'Amaç (hep birlikte): 3 Kalıntı’yı bulup ayakta kalan bütün kaşiflerle Giriş’e dönmek.',
        'Kurulum: Herkes bir Kaşif kartı seçer ve önüne 4 Can jetonu alır. Piyonlar Giriş’te başlar.',
        'Turunda 3 aksiyon yaparsın: Hareket (açık geçitle bağlı komşu karoya), Keşif, Kalıntı al/ver (aynı karoda), Dinlen (Kamp Yeri’nde 1 can), Kov (aynı ya da komşu karodaki yaratık: zar 4+ ise 1 karo uzaklaşır), Kaldır (aynı karodaki baygın kaşif 1 canla kalkar).',
        'Keşif: Bulunduğun karonun boş bir kenarında açık geçit varsa desteden karo çek ve geçitleri birleşecek biçimde döndürüp (Q/E) oraya koy. Karolar yanındaki karoya kendiliğinden oturur.',
        'Kalıntı Odası açılınca üstüne 1 Kalıntı jetonu koyun. Kalıntıyı taşıyan, jetonu önünde tutar.',
        'Her oyuncunun turu bitince: Tehlike destesinden 1 kart aç ve uygula. Açılan kartlar destenin yanında açık durur.',
        'Canın 0 olursa baygınsın: aksiyon yapamazsın, biri seni Kaldırana kadar.',
        'Kaybedersiniz: 4. Su Yükseliyor açılınca ya da herkes baygınsa.',
        'Kolaylaştırmak için Kamp Yeri’nde Dinlen 2 can versin; zorlaştırmak için Tehlike destesinden 2 Sessizlik çıkarın.',
    ],
    'parcalar': [
        {'kart': 'bm-giris', 'x': 0, 'z': 0, 'acik': True},
        {'ad': 'Karolar', 'x': -30, 'z': -11, 'kartlar': [['bm-' + i, n] for i, *_, n in karolar if n]},
        {'ad': 'Tehlike', 'x': -30, 'z': 4, 'kartlar': [['bm-t-' + i, n] for i, _, _, _, n in tehlikeler]},
        *[{'kart': 'bm-r-' + i, 'x': -20 + j * 8, 'z': -25, 'acik': True} for j, (i, *_) in enumerate(roller)],
        {'ad': 'Can', 'x': 30, 'z': -10, 'acik': True, 'kartlar': [['bm-can', 22]]},
        {'ad': 'Kalıntı', 'x': 30, 'z': 0, 'acik': True, 'kartlar': [['bm-kalinti', 4]]},
        {'figur': 'canavar', 'renk': 10, 'adet': 3, 'x': 25.5, 'z': 12, 'ara': 4.5},
        {'figur': 'piyon', 'oyuncu': True, 'x': 0, 'z': 0},
        {'zar': 2, 'x': -32, 'z': 15},
    ],
}

# ---------------- Yayla Köyü (işçi yerleştirme + köy kurma) ----------------
A['yk-eylem'] = {'renk': '#3b4a2a', 'vurgu': '#e8d48a', 'yazi': 'EYLEM', 'bicim': 'kare', 'boy': 11}
A['yk-mevsim'] = {'renk': '#2a3a4a', 'vurgu': '#cfe3f0', 'yazi': 'MEVSİM', 'bicim': 'kare', 'boy': 8}
A['yk-koy'] = {'renk': '#2f4a3a', 'vurgu': '#f0c75e', 'yazi': 'YAYLA'}
A['yk-jeton'] = {'renk': '#4a3b2a', 'vurgu': '#f0c75e', 'yazi': '', 'bicim': 'yuvarlak', 'boy': 3.6}

eylemler = [
    ('orman', 'Orman', '🌲', '#2f6b3a', '2 Odun al.', 'Tek işçi'),
    ('ocak', 'Taş Ocağı', '🪨', '#5d6168', '1 Taş al.', 'Tek işçi'),
    ('tarla', 'Tarla', '🌾', '#9a7b22', '2 Buğday al.', 'Tek işçi'),
    ('kovan', 'Arı Kovanları', '🐝', '#a8721a', '1 Bal al.', 'Tek işçi'),
    ('muhtar', 'Muhtarlık', '🏛️', '#5a4a6b', 'İlk oyuncu ol, 1 kart çek ve 1 Buğday al.', 'Tek işçi'),
    ('dere', 'Dere Kenarı', '💧', '#2e6f8e', '1 Odun ve 1 Buğday al.', 'Herkese açık'),
    ('kahve', 'Kahvehane', '☕', '#6b4a32', '2 kart çek.', 'Herkese açık'),
    ('pazar', 'Pazar', '⚖️', '#8e3b2e', '2 kaynak ver, 1 Taş ya da 1 Bal al. İki kez yapabilirsin.', 'Herkese açık'),
    ('senlik', 'Şenlik', '🎉', '#8e2f5e', '3 kaynak ver, 3 puan al.', 'Tek işçi'),
    ('usta', 'Usta Atölyesi', '🔨', '#4a5a6b', 'Bir kart kur, bedelinden 1 kaynak eksik öde.', 'Tek işçi'),
]
for i, ad, simge, renk, metin, alt in eylemler:
    K['yk-e-' + i] = {'arka': 'yk-eylem', 'ad': ad, 'alt': alt, 'simge': simge, 'metin': metin, 'renk': renk}
mevsimler = [
    ('ilk', 'İlkbahar', '🌸', '#4a7a4a', 'Herkes 2 işçiyle oynar. Bitince Hasat.'),
    ('yaz', 'Yaz', '☀️', '#b8862a', 'Herkes 1 işçi daha alır. Bitince Hasat.'),
    ('son', 'Sonbahar', '🍂', '#9a4a24', 'Herkes 1 işçi daha alır. Bitince Hasat.'),
    ('kis', 'Kış', '❄️', '#3a5a7a', 'Hasat yok. Bitince puanları sayın.'),
]
for i, ad, simge, renk, metin in mevsimler:
    K['yk-m-' + i] = {'arka': 'yk-mevsim', 'ad': ad, 'simge': simge, 'metin': metin, 'renk': renk}
jetonlar = [
    ('odun', 'Odun', '🪵', '#7a4a24', None, 30), ('bugday', 'Buğday', '🌾', '#b08d2a', None, 30),
    ('tas', 'Taş', '🪨', '#6d727a', None, 20), ('bal', 'Bal', '🍯', '#c27c14', None, 16),
    ('puan1', 'Puan', '', '#2a6b8e', 1, 40), ('puan5', 'Puan', '', '#8e2a5a', 5, 12),
]
for i, ad, simge, renk, deger, _ in jetonlar:
    K['yk-' + i] = {'arka': 'yk-jeton', 'ad': ad, 'simge': simge, 'renk': renk, **({'deger': deger} if deger else {})}

YAPI, KOYLU = '#7a5a2e', '#33557a'
koy = [  # id, ad, tür, simge, bedel, puan, metin
    ('degirmen', 'Değirmen', 'Yapı', '⚙️', '2🪵 1🪨', 2, 'Hasat: 1 Buğday al.'),
    ('hizar', 'Hızar', 'Yapı', '🪚', '2🪵 1🌾', 1, 'Hasat: 1 Odun al.'),
    ('arilik', 'Arılık', 'Yapı', '🐝', '1🪵 1🌾', 1, 'Hasat: 1 Bal al.'),
    ('firin', 'Fırın', 'Yapı', '🍞', '1🪨 2🌾', 2, 'Hasat: 2 Buğday verip 2 puan alabilirsin.'),
    ('ambar', 'Ambar', 'Yapı', '🏚️', '3🪵', 2, 'Kurunca: 3 kaynak al (Bal hariç).'),
    ('cesme', 'Çeşme', 'Yapı', '⛲', '2🪨', 2, 'Dere Kenarı’nda 1 Buğday fazla al.'),
    ('kopru', 'Köprü', 'Yapı', '🌉', '2🪵 2🪨', 4, 'Yalnız puan.'),
    ('kule', 'Saat Kulesi', 'Yapı', '🕰️', '3🪨 1🍯', 5, 'Yalnız puan.'),
    ('han', 'Han', 'Yapı', '🏨', '2🪵 1🪨 1🍯', 3, 'Kahvehane’de 1 kart fazla çek.'),
    ('bagevi', 'Bağ Evi', 'Yapı', '🍇', '1🪵 2🌾', 2, 'Hasat: 1 kart çek.'),
    ('okul', 'Okul', 'Yapı', '🏫', '2🪵 2🌾', 2, 'Oyun sonu: her Köylü kartın 1 puan.'),
    ('konak', 'Konak', 'Yapı', '🏡', '3🪵 2🪨', 4, 'Oyun sonu: elindeki her 3 kaynak 1 puan.'),
    ('oduncu', 'Oduncu', 'Köylü', '🪓', '1🌾', 1, 'Orman’da 1 Odun fazla al.'),
    ('tasci', 'Taşçı', 'Köylü', '⛏️', '1🪵 1🌾', 1, 'Taş Ocağı’nda 1 Taş fazla al.'),
    ('arici', 'Arıcı', 'Köylü', '👒', '1🌾', 1, 'Arı Kovanları’nda 1 Bal fazla al.'),
    ('coban', 'Çoban', 'Köylü', '🐑', '2🌾', 2, 'Hasat: 1 Buğday ya da 1 Odun al.'),
    ('tuccar', 'Tüccar', 'Köylü', '💰', '1🍯', 1, 'Pazar’da 2 yerine 1 kaynak ver.'),
    ('asci', 'Aşçı', 'Köylü', '🍲', '2🌾', 1, 'Kurunca: 2 Bal verip 5 puan alabilirsin.'),
    ('ozan', 'Ozan', 'Köylü', '🪕', '1🍯', 2, 'Oyun sonu: her Yapı kartın 1 puan.'),
    ('kahya', 'Kâhya', 'Köylü', '📜', '2🌾 1🍯', 3, 'Kurunca: 2 puan al.'),
    ('gezgin', 'Gezgin', 'Köylü', '🎒', '1🪵 1🌾', 1, 'Kurunca: 2 kart çek.'),
    ('usta', 'Usta', 'Köylü', '🧰', '1🪵 1🪨', 2, 'Kurduğun her Yapı 1 kaynak ucuz.'),
    ('degirmenci', 'Değirmenci', 'Köylü', '🥖', '2🌾', 2, 'Değirmen’in varsa Hasat’ta 1 Buğday daha al.'),
    ('bekci', 'Bekçi', 'Köylü', '🔔', '1🪵', 1, 'Her mevsim bir kez, dolu bir Tek işçi yerine sen de işçi koyabilirsin.'),
]
for i, ad, tur, simge, bedel, puan, metin in koy:
    K['yk-k-' + i] = {'arka': 'yk-koy', 'ad': ad, 'alt': tur, 'simge': simge, 'ust': bedel, 'puan': puan, 'metin': metin,
                      'renk': YAPI if tur == 'Yapı' else KOYLU}

yayla = {
    'id': 'yayla', 'ad': 'Yayla Köyü', 'kisi': [2, 4],
    'aciklama': 'İşçi yerleştirme: dört mevsim boyunca kaynak topla, yapılar ve köylülerle kendi köyünü kur.',
    'oyuncuYerleri': [[-40, 19], [36, 19], [24, 19], [-28, 19]],
    'kurallar': [
        'Amaç: Kış bitince en çok puanı toplamak (köyündeki kartların puanı + puan jetonları + oyun sonu kartları).',
        'Kurulum: Köy destesini karıştırıp 5 kartı ortaya (Meydan) açın. Herkes 3 kart çeker ve 1 Odun, 1 Buğday alır. İşçilerinden ön sıradaki 2’si kullanılır; arkadaki 2’si Yaz ve Sonbahar’da gelir. Küp İlkbahar’da durur; krem piyon ilk oyuncunun önündedir.',
        'Sıran gelince ikisinden birini yap: (a) Bir işçini boş bir eylem karosuna koy ve eylemi yap (“Tek işçi” karoda yalnız bir işçi olabilir, “Herkese açık” karoya herkes koyabilir); (b) Elinden ya da Meydan’dan bir kart kur: bedelini yığınlara öde, kartı önüne açık koy (Meydan’dan alınanın yerine desteden yenisi açılır).',
        'İşçisi kalmayan ve kurmak istemeyen pas der. Herkes pas deyince mevsim biter: Hasat (köyündeki “Hasat:” kartlarını uygula), işçiler geri alınır, küp sonraki mevsime geçer. Yaz ve Sonbahar başında herkes bir işçi daha alır. Krem piyon soldaki oyuncuya geçer (Muhtarlık’a giden olduysa ona).',
        'Köyünde en çok 12 kart olabilir. Elde en çok 8 kart tutulur.',
        'Kış bitince oyun sona erer; eşitlikte köyünde daha çok kart olan kazanır.',
    ],
    'parcalar': [
        *[{'kart': 'yk-e-' + i, 'x': -25 + (j % 5) * 12.5, 'z': -10 + (j // 5) * 12.5, 'acik': True} for j, (i, *_) in enumerate(eylemler)],
        *[{'kart': 'yk-m-' + i, 'x': -38, 'z': -16 + j * 9.5, 'acik': True} for j, (i, *_) in enumerate(mevsimler)],
        {'figur': 'kup', 'renk': 13, 'x': -38, 'z': -16},
        {'figur': 'piyon', 'renk': 11, 'x': 38, 'z': -4},
        *[{'ad': ad, 'x': -20 + j * 8, 'z': -21, 'acik': True, 'kartlar': [['yk-' + i, n]]} for j, (i, ad, _, _, _, n) in enumerate(jetonlar)],
        {'ad': 'Köy', 'x': 38, 'z': 7, 'kartlar': [['yk-k-' + i, 2] for i, *_ in koy]},
        {'figur': 'isci', 'oyuncu': True, 'adet': 2, 'x': 0, 'z': 0, 'ara': 3.6},
        {'figur': 'isci', 'oyuncu': True, 'adet': 2, 'x': 0, 'z': 5, 'ara': 3.6},
    ],
}

# ---------------- Kervan Yolu (keşif + üretim + teslimat) ----------------
A['kr-arazi'] = {'renk': '#3a3226', 'vurgu': '#e0c27a', 'yazi': 'ARAZİ', 'bicim': 'altigen', 'boy': 12}
A['kr-sayi'] = {'renk': '#2a2420', 'vurgu': '#e0c27a', 'yazi': '?', 'bicim': 'yuvarlak', 'boy': 3.6}
A['kr-jeton'] = {'renk': '#3a3226', 'vurgu': '#e0c27a', 'yazi': '', 'bicim': 'yuvarlak', 'boy': 3.6}
A['kr-siparis'] = {'renk': '#4a2f22', 'vurgu': '#f0c75e', 'yazi': 'SİPARİŞ'}

araziler = [  # id, ad, simge, renk, alt (ürün), adet
    ('orman', 'Ormanlık', '🌲', '#2f6b3a', 'Kereste', 5),
    ('bag', 'Bağlar', '🍇', '#6b3a7a', 'Üzüm', 5),
    ('ocak', 'Taş Ocağı', '🪨', '#6d727a', 'Taş', 5),
    ('ova', 'Buğday Ovası', '🌾', '#b08d2a', 'Buğday', 5),
    ('tuzla', 'Tuzla', '🧂', '#9aa4a8', 'Tuz', 5),
    ('vaha', 'Vaha', '🌴', '#2e8a7a', '+1 hareket', 2),
    ('pazar', 'Pazar Kasabası', '🏘️', '#8e5a3a', 'Takas 2:1', 3),
    ('baskent', 'Başkent', '🏰', '#8e2f2f', 'Takas 2:1', 0),
]
for i, ad, simge, renk, alt, _ in araziler:
    K['kr-' + i] = {'arka': 'kr-arazi', 'ad': ad, 'alt': alt, 'simge': simge, 'renk': renk}
for n in range(1, 7):
    K['kr-s%d' % n] = {'arka': 'kr-sayi', 'ad': 'Sayı', 'deger': n, 'renk': '#efe6cf', 'yazi': '#2a2420'}
urunler = [('kereste', 'Kereste', '🪵', '#7a4a24'), ('uzum', 'Üzüm', '🍇', '#6b3a7a'), ('tas', 'Taş', '🪨', '#6d727a'),
           ('bugday', 'Buğday', '🌾', '#b08d2a'), ('tuz', 'Tuz', '🧂', '#8a949a')]
for i, ad, simge, renk in urunler:
    K['kr-' + i] = {'arka': 'kr-jeton', 'ad': ad, 'simge': simge, 'renk': renk}
siparisler = [  # hedef, bedel, puan
    ('Başkent', '2🍇 1🧂', 3), ('Başkent', '2🪵 2🪨', 3), ('Başkent', '3🌾 1🍇', 3), ('Başkent', '1🪵 1🍇 1🪨 1🌾 1🧂', 5),
    ('Başkent', '3🧂', 4), ('Başkent', '4🪨', 3), ('Başkent', '2🍇 2🧂 1🪵', 5),
    ('Pazar Kasabası', '2🌾', 1), ('Pazar Kasabası', '2🪵 1🌾', 2), ('Pazar Kasabası', '2🪨 1🧂', 2),
    ('Pazar Kasabası', '2🍇 1🪵', 2), ('Pazar Kasabası', '1🧂 1🍇 1🌾', 2),
    ('Vaha', '2🌾 1🍇', 3), ('Vaha', '1🪵 1🪨 1🧂', 3), ('Vaha', '3🍇', 3),
    ('Tuzla', '2🌾 2🪵', 3), ('Taş Ocağı', '2🌾 1🍇', 2), ('Ormanlık', '2🧂 1🌾', 2), ('Bağlar', '2🪨 1🪵', 2),
    ('Buğday Ovası', '1🧂 2🪵', 2),
]
for j, (hedef, bedel, puan) in enumerate(siparisler):
    K['kr-o%02d' % (j + 1)] = {'arka': 'kr-siparis', 'ad': hedef, 'alt': 'Sipariş', 'simge': '📦', 'ust': bedel, 'puan': puan,
                               'metin': 'Kervanın bir ' + hedef + ' karosundayken teslim et.' if hedef not in ('Başkent',) else 'Kervanın Başkent’teyken teslim et.',
                               'renk': '#6b4a2e'}

kervan = {
    'id': 'kervan', 'ad': 'Kervan Yolu', 'kisi': [2, 4],
    'aciklama': 'Haritayı altıgen karolarla keşfet, hanlarından ürün topla, kervanınla siparişleri teslim et.',
    'oyuncuYerleri': [[-42, 20], [26, 20], [26, -27], [-42, -27]],
    'kurallar': [
        'Amaç: 12 puana ilk ulaşan kazanır. Han 1, Kervansaray 2 puan; teslim edilen siparişler kartındaki kadar.',
        'Kurulum: Sipariş destesinden 4 kart açın. Herkesin kervanı Başkent’te başlar; herkes Başkent’e komşu bir yere (keşfederek) bir Han koyar ve 1 Kereste, 1 Buğday alır.',
        'Turun: 1) İki zar at. Sayı jetonu zarlardan birine eşit olan her karo, üstündeki her Han için sahibine 1 ürün verir (Kervansaray 2). Çift atarsan aynı sayıdaki karolar iki kat verir ve Eşkıya’yı istediğin karoya taşırsın; Eşkıya’nın karosu üretmez.',
        '2) 3 hareket puanın var: komşu karoya geçmek 1 puan. Haritanın kenarına çıkmak Keşif’tir (1 puan): arazi destesinden karo çekip oraya koy; ürün veren karoya sayı destesinden bir jeton açıp koy. Vaha’dan geçerken 1 hareket kazanırsın.',
        '3) Kervanının olduğu karoda: Han kur (1🪵 1🪨 1🌾; karoda en çok 2 Han), Han’ını Kervansaray yap (2🪨 1🧂 1🍇), Pazar Kasabası ya da Başkent’teysen yığınla 2 aynı ürünü 1 ürüne takas et, hedefi tutan açık bir siparişi teslim et (kartı önüne al, yerine yenisini aç).',
        'Turundayken herkesle istediğin gibi takas yapabilirsin (konuşarak anlaşın).',
        'Eşkıya’nın bulunduğu karoya giren kervan 1 ürününü yığına bırakır.',
    ],
    'parcalar': [
        {'kart': 'kr-baskent', 'x': 0, 'z': 0, 'acik': True},
        {'ad': 'Arazi', 'x': -36, 'z': -8, 'kartlar': [['kr-' + i, n] for i, *_, n in araziler if n]},
        {'ad': 'Sayılar', 'x': -36, 'z': 4, 'kartlar': [['kr-s%d' % n, 5] for n in range(1, 7)]},
        {'ad': 'Siparişler', 'x': 36, 'z': -8, 'kartlar': [['kr-o%02d' % (j + 1), 1] for j in range(len(siparisler))]},
        *[{'ad': ad, 'x': -16 + j * 8, 'z': -27, 'acik': True, 'kartlar': [['kr-' + i, 20]]} for j, (i, ad, _, _) in enumerate(urunler)],
        {'figur': 'canavar', 'renk': 10, 'x': 36, 'z': 6},
        {'zar': 2, 'x': -38.25, 'z': 12},
        {'figur': 'piyon', 'oyuncu': True, 'x': 0, 'z': 0},
        {'figur': 'ev', 'oyuncu': True, 'adet': 5, 'x': 4, 'z': 0, 'ara': 4, 'sutun': 3},
        {'figur': 'kale', 'oyuncu': True, 'adet': 2, 'x': 12, 'z': 4, 'ara': 4},
    ],
}

veri['setler'][0:0] = [kervan, yayla, magara]
with open(YOL, 'w', encoding='utf-8') as f:
    json.dump(veri, f, ensure_ascii=False, indent=1)
    f.write('\n')
print('setler:', [s['id'] for s in veri['setler']], 'arka:', len(A), 'kart:', len(K))
