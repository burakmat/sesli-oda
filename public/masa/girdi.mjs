// Girdi eşlemesi (saf): tekerlek/kıstırma -> kamera eylemi; tıkla-al/sürükle durum makinesi.
export function tekerlek({ deltaX = 0, deltaY = 0, deltaMode = 0, ctrlKey = false, shiftKey = false }) {
  const k = deltaMode === 1 ? 16 : 1;
  const dx = deltaX * k, dy = deltaY * k;
  if (ctrlKey) return { tur: 'yakinlastir', oran: Math.exp(-dy * 0.01) };
  if (shiftKey) return { tur: 'dondur', d: dx || dy };
  return { tur: 'kaydir', dx, dy };
}

const SURUKLE_ESIK = 4; // masa birimi: bundan az kıpırdama tık sayılır

export function yeniSecim() {
  return { durum: 'bos' };
}

const bos = () => ({ durum: 'bos' });

// secim: bos | basili{id,x,z} | surukluyor{id} | tasiyor{id}
export function secimOlay(secim, olay) {
  const s = secim || bos();
  if (olay.tur === 'iptal') {
    return { secim: bos(), eylem: s.id ? { tur: 'geriAl', id: s.id } : null };
  }
  switch (s.durum) {
    case 'bos':
      if (olay.tur === 'bas' && olay.id != null) {
        return { secim: { durum: 'basili', id: olay.id, x: olay.x, z: olay.z }, eylem: { tur: 'tut', id: olay.id } };
      }
      return { secim: s, eylem: null };
    case 'basili':
      if (olay.tur === 'hareket') {
        if (Math.hypot(olay.x - s.x, olay.z - s.z) > SURUKLE_ESIK) {
          return { secim: { durum: 'surukluyor', id: s.id }, eylem: { tur: 'tasi', id: s.id, x: olay.x, z: olay.z } };
        }
        return { secim: s, eylem: null };
      }
      if (olay.tur === 'birak') return { secim: { durum: 'tasiyor', id: s.id }, eylem: null };
      return { secim: s, eylem: null };
    case 'surukluyor':
      if (olay.tur === 'hareket') return { secim: s, eylem: { tur: 'tasi', id: s.id, x: olay.x, z: olay.z } };
      if (olay.tur === 'birak') return { secim: bos(), eylem: { tur: 'birak', id: s.id, x: olay.x, z: olay.z } };
      return { secim: s, eylem: null };
    case 'tasiyor':
      if (olay.tur === 'hareket') return { secim: s, eylem: { tur: 'tasi', id: s.id, x: olay.x, z: olay.z } };
      if (olay.tur === 'birak') return { secim: bos(), eylem: { tur: 'birak', id: s.id, x: olay.x, z: olay.z } };
      return { secim: s, eylem: null }; // bas: bırakmayı bekle
    default:
      return { secim: bos(), eylem: null };
  }
}
