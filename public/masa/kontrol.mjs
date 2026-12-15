// Masa kontrolleri: işaretçi, tekerlek, Safari gesture ve klavye olaylarını kamera ve ağ eylemlerine bağlar.
// Seçim durum makinesi girdi.mjs'te (saf); burada yalnız olayları ona verir, eylemleri uygular.
import { HAZIR, dondur, kaydir, sinirla, yaklas } from './kamera.mjs';
import { secimOlay, tekerlek, yeniSecim } from './girdi.mjs';

const UZUN_BASMA_MS = 500;
const UZUN_BASMA_ESIK = 8; // px: bundan çok kıpırdarsa uzun basma sayılmaz
const SURUKLE_PX = 4;      // boş yerde bunun üstü kıpırdama = kaydırma
const ADIM = 40;           // klavye ok adımı (ekran px'i)
const DONDUR_HIZ = 0.3;    // tekerlek ⇧ + kaydırma: px başına derece
const EGIM_HIZ = 0.3;      // orta tuş sürükleme: dikey px başına eğim derecesi

// canvas: tabindex=0 olan tuval.
// Seçenekler: cizim (isin/vurgula/kaldir), ag, hud (toast/menu), kameraAl()/kameraKoy(k), oturanlar() (kullanılmaz,
// ileride koltuk görseli için), bul(id) -> { id, tur, x, z } | null (sunucunun bildiği son konum),
// yerel(id, x, z) yerel yer değiştirme (x === null: kaldır).
export function bagla(canvas, { cizim, ag, hud, kameraAl, kameraKoy, bul = () => null, yerel = () => {} }) {
  const kapat = [];
  const dinle = (hedef, olay, f, secenek) => {
    hedef.addEventListener(olay, f, secenek);
    kapat.push(() => hedef.removeEventListener(olay, f, secenek));
  };

  let secim = yeniSecim();
  let tutus = null;           // elimdeki parça { id, ozgun: {x, z}|null, son: [x, z]|null, tuttu, sozu }; her tutuş ayrı nesne
  let kapali = false;         // coz() sonrası toast ve ağ çağrısı yok
  let ustteki = null;         // imlecin altındaki parça (klavye için)
  let imlec = [0, 0];
  const dokunuslar = new Map(); // pointerId -> { x, y, tur }
  let hareket = null;         // tek işaretçi boş yer kaydırması { id, x, y, sayac }
  let ikili = null;           // iki parmak { cx, cy, uzak, aci }
  let uzunBasma = null;       // { sayac, id, x, y }
  let fare = null;            // orta/sağ tuş sürüklemesi { id, dugme, x, y, bx, by, kaydi, menu }
  let sagKaydi = false;       // sağ tuşla kaydırıldı: ardından gelen contextmenu bastırılır

  const bildir = (m) => { if (!kapali) hud.toast(m); };
  const kamera = (f) => kameraKoy(f(kameraAl()));
  const parcaMi = (id) => typeof id === 'string' && !id.startsWith('el:');

  function bilgi(e) {
    const r = cizim.isin(e.clientX, e.clientY);
    return { id: parcaMi(r.id) ? r.id : null, masa: r.masa };
  }

  function uzunBasmayiIptal() {
    if (uzunBasma) clearTimeout(uzunBasma.sayac);
    uzunBasma = null;
  }

  // Tutulan parçayı bırakmadan yerine döndür: yerel konum silinir, sunucuya özgün yerde bırakılır.
  // Tutma cevabı henüz gelmediyse gelince bırakılır (kapanırken sunucu zaten kilidi düşürür).
  function geriAl(id) {
    const t = tutus;
    if (!t || t.id !== id) return;
    tutus = null;
    yerel(id, null);
    cizim.kaldir(id, false);
    if (!t.ozgun) return;
    if (t.tuttu) ag.birak(id, t.ozgun.x, t.ozgun.z);
    else t.sozu.then((tuttu) => { if (tuttu && !kapali) ag.birak(id, t.ozgun.x, t.ozgun.z); });
  }

  function eylemUygula(eylem) {
    if (!eylem) return;
    if (eylem.tur === 'tut') {
      const p = bul(eylem.id);
      const t = { id: eylem.id, ozgun: p ? { x: p.x, z: p.z } : null, son: null, tuttu: false, sozu: null };
      tutus = t;
      t.sozu = ag.tut(t.id).then((r) => {
        if (kapali) return false;
        if (r && !r.error) {
          t.tuttu = true;
          if (tutus === t) cizim.kaldir(t.id, true);
          return true;
        }
        // Geç gelen hata yalnız bu tutuşa aittir; çoktan bırakılmış/değişmiş tutuşa dokunmaz.
        if (tutus === t) {
          secim = yeniSecim();
          tutus = null;
        }
        // Tutuş bu arada bırakılmış olsa da yerel konum bu parçada kalmamalı.
        yerel(t.id, null);
        cizim.kaldir(t.id, false);
        bildir((r && r.error) || 'Bağlantı yok, tekrar dene.');
        return false;
      });
    } else if (eylem.tur === 'tasi') {
      if (tutus && tutus.id === eylem.id) tutus.son = [eylem.x, eylem.z];
      yerel(eylem.id, eylem.x, eylem.z);
      ag.tasi(eylem.id, eylem.x, eylem.z);
    } else if (eylem.tur === 'birak') {
      const { id, x, z } = eylem;
      const t = tutus;
      tutus = null;
      cizim.kaldir(id, false);
      Promise.resolve(t && t.sozu).then(async (tuttu) => {
        if (t && !tuttu) { yerel(id, null); return; } // tutma reddedildi: yerel bırakma konumu silinir, parça sunucudaki yerine döner
        if (kapali) return;
        yerel(id, x, z);
        const r = await ag.birak(id, x, z);
        yerel(id, null); // sunucu görünümü (ya da geri alınmış hâli) geçerli
        if (r && r.error) bildir(r.error);
      });
    } else if (eylem.tur === 'geriAl') {
      geriAl(eylem.id);
    }
  }

  function olay(o) {
    const r = secimOlay(secim, o);
    secim = r.secim;
    eylemUygula(r.eylem);
  }

  function iptal() {
    uzunBasmayiIptal();
    hareket = null;
    olay({ tur: 'iptal' });
  }

  function ikiliBaslat() {
    const [a, b] = [...dokunuslar.values()];
    ikili = { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, uzak: Math.hypot(a.x - b.x, a.y - b.y) || 1, aci: Math.atan2(b.y - a.y, b.x - a.x) };
  }

  // ---- Tekerlek (touchpad iki parmak / kıstırma / fare) ----
  dinle(canvas, 'wheel', (e) => {
    e.preventDefault();
    const t = tekerlek(e);
    if (t.tur === 'yakinlastir') kamera((k) => yaklas(k, t.oran));
    else if (t.tur === 'dondur') kamera((k) => dondur(k, t.d * DONDUR_HIZ));
    else kamera((k) => kaydir(k, t.dx, t.dy));
  }, { passive: false });

  // ---- Safari kıstırma (gesture olayları) ----
  let gestureOlcek = 1;
  dinle(canvas, 'gesturestart', (e) => { e.preventDefault(); gestureOlcek = e.scale || 1; });
  dinle(canvas, 'gesturechange', (e) => {
    e.preventDefault();
    if (dokunuslar.size >= 2) return; // dokunmatikte kıstırmayı işaretçi olayları yönetir
    const s = e.scale || 1;
    kamera((k) => yaklas(k, s / gestureOlcek));
    gestureOlcek = s;
  });
  dinle(canvas, 'gestureend', (e) => e.preventDefault());

  // ---- İşaretçi ----
  dinle(canvas, 'pointerdown', (e) => {
    sagKaydi = false;
    if (e.pointerType === 'mouse' && (e.button === 1 || e.button === 2)) {
      // Orta tuş: döndür + eğ. Sağ tuş: 4 px'ten çok kıpırdarsa kaydır, kıpırdamazsa menü (pointerup'ta).
      if (fare) return;
      e.preventDefault();
      canvas.focus({ preventScroll: true });
      try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* yok say */ }
      fare = { id: e.pointerId, dugme: e.button, x: e.clientX, y: e.clientY, bx: e.clientX, by: e.clientY, kaydi: false, menu: null };
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (e.pointerType === 'mouse' && e.ctrlKey) return; // Mac: ctrl + tık = bağlam menüsü
    canvas.focus({ preventScroll: true });
    try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* yok say */ }
    dokunuslar.set(e.pointerId, { x: e.clientX, y: e.clientY, tur: e.pointerType });
    if (dokunuslar.size === 2 && e.pointerType !== 'mouse') {
      iptal();
      ikiliBaslat();
      return;
    }
    if (dokunuslar.size > 1) return;
    const b = bilgi(e);
    if (secim.durum === 'tasiyor') {
      if (b.masa) olay({ tur: 'bas', x: b.masa[0], z: b.masa[1] }); // bırakmayı bekler
      return;
    }
    if (b.id && b.masa) {
      olay({ tur: 'bas', id: b.id, x: b.masa[0], z: b.masa[1] });
      if (e.pointerType !== 'mouse') {
        uzunBasma = { id: b.id, x: e.clientX, y: e.clientY, sayac: setTimeout(() => {
          const u = uzunBasma;
          uzunBasma = null;
          if (!u) return;
          iptal();
          hud.menu(u.id, u.x, u.y);
        }, UZUN_BASMA_MS) };
      }
    } else {
      hareket = { id: e.pointerId, x: e.clientX, y: e.clientY, kaydi: false };
    }
  });

  dinle(canvas, 'pointermove', (e) => {
    imlec = [e.clientX, e.clientY];
    if (fare && e.pointerId === fare.id) {
      const dx = e.clientX - fare.x, dy = e.clientY - fare.y;
      if (fare.dugme === 2) {
        if (!fare.kaydi && Math.hypot(e.clientX - fare.bx, e.clientY - fare.by) <= SURUKLE_PX) return;
        fare.kaydi = true;
        kamera((k) => kaydir(k, -dx, -dy));
      } else {
        kamera((k) => sinirla({ ...dondur(k, dx * DONDUR_HIZ), egim: k.egim + dy * EGIM_HIZ }));
      }
      fare.x = e.clientX; fare.y = e.clientY;
      return;
    }
    const d = dokunuslar.get(e.pointerId);
    if (d) { d.x = e.clientX; d.y = e.clientY; }
    if (ikili && dokunuslar.size >= 2) {
      const [a, b] = [...dokunuslar.values()];
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const uzak = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const aci = Math.atan2(b.y - a.y, b.x - a.x);
      let da = aci - ikili.aci;
      if (da > Math.PI) da -= 2 * Math.PI;
      if (da < -Math.PI) da += 2 * Math.PI;
      kamera((k) => dondur(yaklas(kaydir(k, -(cx - ikili.cx), -(cy - ikili.cy)), uzak / ikili.uzak), (-da * 180) / Math.PI));
      ikili = { cx, cy, uzak, aci };
      return;
    }
    if (uzunBasma && Math.hypot(e.clientX - uzunBasma.x, e.clientY - uzunBasma.y) > UZUN_BASMA_ESIK) uzunBasmayiIptal();
    if (hareket && e.pointerId === hareket.id) {
      const dx = e.clientX - hareket.x, dy = e.clientY - hareket.y;
      if (!hareket.kaydi && Math.hypot(dx, dy) < SURUKLE_PX) return;
      hareket.kaydi = true;
      hareket.x = e.clientX; hareket.y = e.clientY;
      kamera((k) => kaydir(k, -dx, -dy));
      return;
    }
    if (dokunuslar.size > 1) return;
    const b = bilgi(e);
    if (secim.durum === 'bos') {
      if (b.id !== ustteki) cizim.vurgula(b.id);
      ustteki = b.id;
      return;
    }
    if (b.masa) olay({ tur: 'hareket', x: b.masa[0], z: b.masa[1] });
  });

  function fareBitti(e) {
    const f = fare;
    fare = null;
    try { canvas.releasePointerCapture(e.pointerId); } catch (x) { /* yok say */ }
    if (f.dugme !== 2) return;
    if (f.kaydi) sagKaydi = true; // (Windows: contextmenu bırakınca gelir; kaydırma sonrası menü açılmaz)
    else if (f.menu && e.type !== 'pointercancel') hud.menu(f.menu.id, f.menu.x, f.menu.y);
  }

  function kaldirildi(e) {
    if (fare && e.pointerId === fare.id) return fareBitti(e);
    const vardi = dokunuslar.delete(e.pointerId);
    try { canvas.releasePointerCapture(e.pointerId); } catch (x) { /* yok say */ }
    if (!vardi) return;
    if (ikili) {
      if (dokunuslar.size < 2) ikili = null;
      return;
    }
    uzunBasmayiIptal();
    if (hareket && hareket.id === e.pointerId) { hareket = null; return; }
    if (dokunuslar.size) return;
    if (e.type === 'pointercancel') return iptal();
    if (secim.durum === 'bos') return;
    const b = bilgi(e);
    // Masanın dışında bırakılırsa son bilinen konumda bırakılır.
    const yer = b.masa || (tutus && (tutus.son || (tutus.ozgun && [tutus.ozgun.x, tutus.ozgun.z]))) || [0, 0];
    olay({ tur: 'birak', x: yer[0], z: yer[1] });
  }
  dinle(canvas, 'pointerup', kaldirildi);
  dinle(canvas, 'pointercancel', kaldirildi);
  dinle(canvas, 'pointerleave', () => { if (secim.durum === 'bos') { ustteki = null; cizim.vurgula(null); } });

  // Sağ tık / iki parmak tık: bileşen menüsü.
  dinle(canvas, 'contextmenu', (e) => {
    e.preventDefault();
    if (sagKaydi) { sagKaydi = false; return; }
    if (secim.durum !== 'bos') iptal();
    const b = bilgi(e);
    // Sağ tuş basılıyken (Mac: basınca gelir) menü, kıpırdamadan bırakılınca açılır.
    if (fare && fare.dugme === 2) { fare.menu = b.id ? { id: b.id, x: e.clientX, y: e.clientY } : null; return; }
    if (b.id) hud.menu(b.id, e.clientX, e.clientY);
  });

  // ---- Klavye ----
  dinle(canvas, 'keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const hedef = () => secim.id || ustteki;
    let ele = true;
    switch (e.key) {
      case 'ArrowLeft': kamera((k) => kaydir(k, -ADIM, 0)); break;
      case 'ArrowRight': kamera((k) => kaydir(k, ADIM, 0)); break;
      case 'ArrowUp': kamera((k) => kaydir(k, 0, -ADIM)); break;
      case 'ArrowDown': kamera((k) => kaydir(k, 0, ADIM)); break;
      case '+': case '=': kamera((k) => yaklas(k, 1.2)); break;
      case '-': case '_': kamera((k) => yaklas(k, 1 / 1.2)); break;
      case 'q': case 'Q': kamera((k) => dondur(k, -15)); break;
      case 'e': case 'E': kamera((k) => dondur(k, 15)); break;
      case '1': kameraKoy({ ...HAZIR.ustten }); break;
      case '2': kameraKoy({ ...HAZIR.koltugum }); break;
      case '3': kameraKoy({ ...HAZIR.elim }); break;
      case 'f': case 'F': {
        const id = hedef();
        if (id) ag.islem({ tur: 'cevir', id }).then((r) => { if (r && r.error) bildir(r.error); });
        break;
      }
      case 'm': case 'M': {
        const id = hedef();
        if (id) hud.menu(id, imlec[0], imlec[1]);
        break;
      }
      case 'Escape': iptal(); break;
      default: ele = false;
    }
    if (ele) e.preventDefault();
  });

  return {
    coz() {
      uzunBasmayiIptal();
      for (const f of kapat.splice(0)) f();
      dokunuslar.clear();
      fare = null;
      // Bırakma ağa masa:kapat'tan önce gider (masa.mjs kapat sırası); sonra toast ve ağ çağrısı kalmaz.
      if (tutus) geriAl(tutus.id);
      kapali = true;
      secim = yeniSecim();
    },
  };
}
