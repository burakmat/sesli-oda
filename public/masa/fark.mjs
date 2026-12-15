// İki sahne listesinin farkı (saf): id ile eklenen, silinen ve değişen bileşenler.
function esit(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => esit(v, b[i]));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => k in b && esit(a[k], b[k]));
  }
  return false;
}

export function fark(onceki, sonraki) {
  const eski = new Map(onceki.map((b) => [b.id, b]));
  const yeni = new Set();
  const eklenen = [], degisen = [];
  for (const b of sonraki) {
    yeni.add(b.id);
    const e = eski.get(b.id);
    if (!e) eklenen.push(b);
    else if (!esit(e, b)) degisen.push(b);
  }
  const silinen = onceki.filter((b) => !yeni.has(b.id)).map((b) => b.id);
  return { eklenen, silinen, degisen };
}
