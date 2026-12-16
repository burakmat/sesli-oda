// ---------- Masa: kurallı oyun kaydı ----------
// Kağıt oyunu motorlarını Masa'ya kaydeder. Motor dosyaları değişmez; sarmala() kopya döndürür.
const pisti = require('../kart/pisti');
const batak = require('../kart/batak');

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

module.exports = { sarmala, OYUNLAR, SURE, liste };
