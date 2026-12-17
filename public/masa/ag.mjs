// Masa ağ katmanı: soket olaylarının sarmalayıcısı. Ack'li çağrılar 5 sn'de zaman aşımına uğrar;
// taşıma 50 ms'de bir gider ama aralık içindeki son konum kaçmaz.
const ZAMAN_ASIMI = 5000;
const TASI_ARALIK = 50;
const BAGLANTI_YOK = 'Bağlantı yok, tekrar dene.';

export function baglan(socket, { durum, tutuldu, tasindi, dokundu, isaret, tutulanlar } = {}) {
  const dinleyiciler = [
    ['masa:durum', (d) => durum && durum(d)],
    ['masa:tutuldu', (m) => tutuldu && tutuldu(m)],
    ['masa:tasindi', (m) => tasindi && tasindi(m)],
    ['masa:dokundu', (m) => dokundu && dokundu(m)],
    ['masa:isaret', (m) => isaret && isaret(m)],
    ['masa:tutulanlar', (m) => tutulanlar && tutulanlar(m)],
  ];
  let dinliyor = false;
  let son = 0;
  let bekleyen = null;
  let zamanlayici = null;

  function ackli(olay, veri) {
    return new Promise((coz) => {
      let bitti = false;
      const sayac = setTimeout(() => {
        if (bitti) return;
        bitti = true;
        coz({ error: BAGLANTI_YOK });
      }, ZAMAN_ASIMI);
      socket.emit(olay, veri, (cevap) => {
        if (bitti) return;
        bitti = true;
        clearTimeout(sayac);
        coz(cevap && typeof cevap === 'object' ? cevap : { error: BAGLANTI_YOK });
      });
    });
  }

  function dinle() {
    if (dinliyor) return;
    dinliyor = true;
    for (const [olay, f] of dinleyiciler) socket.on(olay, f);
  }

  function bekleyeniTemizle() {
    clearTimeout(zamanlayici);
    zamanlayici = null;
    bekleyen = null;
  }

  function bekleyeniYolla() {
    zamanlayici = null;
    if (!bekleyen) return;
    const m = bekleyen;
    bekleyen = null;
    son = Date.now();
    socket.emit('masa:tasi', m);
  }

  return {
    // Dinleyiciler burada kurulur; yeniden bağlanınca da (yeniden girişte) çağrılabilir.
    ac() {
      dinle();
      return ackli('masa:ac', {});
    },
    kapat() {
      bekleyeniTemizle();
      if (dinliyor) {
        dinliyor = false;
        for (const [olay, f] of dinleyiciler) socket.off(olay, f);
      }
      socket.emit('masa:kapat');
    },
    tut: (id) => ackli('masa:tut', { id }),
    tasi(id, x, z) {
      const simdi = Date.now();
      const m = { id, x, z };
      if (!zamanlayici && simdi - son >= TASI_ARALIK) {
        son = simdi;
        socket.emit('masa:tasi', m);
        return;
      }
      bekleyen = m;
      if (!zamanlayici) zamanlayici = setTimeout(bekleyeniYolla, Math.max(0, TASI_ARALIK - (simdi - son)));
    },
    birak(id, x, z) {
      bekleyeniTemizle();
      return ackli('masa:birak', { id, x, z });
    },
    // Vazgeçme: sunucu parçayı tutulduğu yere koyar (desteye girmez, komşu karoya yapışmaz).
    geriAl(id) {
      bekleyeniTemizle();
      return ackli('masa:birak', { id, iptal: true });
    },
    islem: (o) => ackli('masa:islem', o),
    ekle: (o) => ackli('masa:ekle', o),
    yonet: (o) => ackli('masa:yonet', o),
    isaret: (x, z) => ackli('masa:isaret', { x, z }),
    // Perde: { acik: true, uyanik: [ad...], mesaj } indirir/günceller; { acik: false } kaldırır.
    perde: (o) => ackli('masa:perde', o),
  };
}
