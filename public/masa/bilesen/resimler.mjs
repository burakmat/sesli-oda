// Tahta resimleri için saf yardımcılar (Node'da test edilir).
// Yalnız sunucunun verdiği 'card-img/<uuid>' yolları yüklenir ('//host' gibi başka adresler yüklenmez).
const RESIM = /^card-img\/[\w-]{36}$/;
export const resimGecerli = (resim) => typeof resim === 'string' && RESIM.test(resim);

// Başvuru sayacı: al() sayıyı artırır; birak() sıfıra inince true döner (doku serbest bırakılabilir).
export function sayac() {
  const m = new Map();
  return {
    al(k) { const n = (m.get(k) || 0) + 1; m.set(k, n); return n; },
    birak(k) {
      const n = m.get(k) || 0;
      if (n <= 1) { m.delete(k); return n === 1; }
      m.set(k, n - 1);
      return false;
    },
    say(k) { return m.get(k) || 0; },
  };
}
