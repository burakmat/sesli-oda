// Masa HTML üst katmanı: araç çubuğu, bileşen menüsü, dağıt penceresi, el istakası.
// Kullanıcıdan gelen hiçbir metin innerHTML'e girmez; hepsi textContent ile yazılır.
import { HAZIR } from './kamera.mjs';
import { atlas, uv } from './bilesen/yuzler.mjs';
import { listeGruplari, zarOzeti } from './kisayollar.mjs';

const RESIM_UZUN_KENAR = 2048;
const RESIM_KALITE = [0.85, 0.7, 0.55]; // ilki istenen; sunucu sınırı (3 MB) aşılırsa sırayla düşer
const RESIM_SINIR = 3 * 1024 * 1024;
const PUL_ADLARI = ['Kırmızı', 'Mavi', 'Yeşil', 'Sarı', 'Siyah', 'Beyaz', 'Mor', 'Turuncu'];
const PUL_RENKLERI = ['#c0392b', '#2f6fdb', '#2e9e5b', '#e0b024', '#23262d', '#eceae2', '#8e4fc4', '#e07b2a'];
const KALITELER = [['dusuk', 'Düşük'], ['orta', 'Orta'], ['yuksek', 'Yüksek'], ['duz', 'Düz']];
const SIMGE = { S: '♠', H: '♥', D: '♦', C: '♣' };
const DEGER = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const ONAY_MS = 4000;

function h(etiket, sinif, metin, oz = {}) {
  const e = document.createElement(etiket);
  if (sinif) e.className = sinif;
  if (metin !== undefined) e.textContent = metin;
  for (const [k, v] of Object.entries(oz)) e.setAttribute(k, v);
  return e;
}
const dugme = (metin, onclick, sinif = 'sm', oz = {}) => {
  const b = h('button', sinif, metin, { type: 'button', ...oz });
  b.onclick = onclick;
  return b;
};

// Kart adı (istaka etiketi): dilden bağımsız simge + değer.
export function kartAdi(kod) {
  if (!kod) return '';
  if (kod.j) return 'Joker';
  return `${SIMGE[kod.s] || '?'}${DEGER[kod.r] || kod.r}`;
}

// El istakasının yeniden kurulup kurulmayacağını belirler: kimlik, kart kodu ve seçili kart aynıysa aynı imza çıkar.
export function elImza(liste, secili = null) {
  return JSON.stringify([secili, (liste || []).map((b) => [b.id, b.kod ? (b.kod.j ? `j${b.kod.j}` : `${b.kod.r}${b.kod.s}`) : null])]);
}

// Dosyayı uzun kenarı en çok 2048 px, JPEG olacak biçimde küçültür; ArrayBuffer döner (olmazsa null).
async function kucult(dosya) {
  const bmp = await createImageBitmap(dosya);
  const k = Math.min(1, RESIM_UZUN_KENAR / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; // saydam PNG JPEG'de siyah olmasın
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  for (const q of RESIM_KALITE) {
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= RESIM_SINIR) return blob.arrayBuffer();
  }
  return null;
}

// kap: .masa-hud öğesi. Seçenekler: ag, cizim, kamera { al(), koy(k) }, ben, toast(metin), oturanlar(),
// yonetici() -> bool, bul(id) -> sunucu görünümündeki bileşen.
export function kur(kap, { ag, cizim, kamera, ben: benAl, toast = () => {}, oturanlar = () => [], yonetici = () => false, bul = () => null }) {
  kap.replaceChildren();
  const dinleyiciler = [];
  const dinle = (hedef, olay, f, oz) => {
    hedef.addEventListener(olay, f, oz);
    dinleyiciler.push(() => hedef.removeEventListener(olay, f, oz));
  };
  const tuval = () => kap.parentElement?.querySelector('canvas');
  const odak = () => tuval()?.focus({ preventScroll: true });
  const ben = () => (typeof benAl === 'function' ? benAl() : benAl);
  let durumSon = { kilit: false, bilesenler: [] };
  let elSon = [];
  let secili = null;
  let menuAcik = null;
  let onayZaman = 0;
  let atlasUrl = null;
  let yokEdildi = false;

  // Ağ cevabındaki hatayı bildirir; true = hata yok.
  const sonuc = (r) => {
    if (r && r.error) { toast(r.error); return false; }
    return true;
  };
  const islem = (o) => ag.islem(o).then((r) => { sonuc(r); return r; });
  const zarlariAt = () => islem({ tur: 'zarlar' }).then((r) => { if (r && !r.error) toast(zarOzeti(r)); });

  // ---- Araç çubuğu ----
  const arac = h('div', 'masa-arac', undefined, { role: 'toolbar', 'aria-label': 'Masa araçları' });
  const cekmece = dugme('Araçlar', () => {
    const ac = arac.classList.toggle('acik');
    cekmece.setAttribute('aria-expanded', String(ac));
  }, 'sm masa-cekmece', { 'aria-expanded': 'false' });

  const parca = h('div', 'masa-grup');
  parca.append(
    dugme('Deste ekle', () => ag.ekle({ tur: 'deste' }).then(sonuc)),
    dugme('Jokerli deste', () => ag.ekle({ tur: 'deste', joker: true }).then(sonuc)),
  );
  // Zar düğmesi ve adet seçici: seçilen adette zar tek istekle eklenir.
  const zarAdet = h('select', 'masa-zar-adet', undefined, { 'aria-label': 'Zar adedi' });
  for (let n = 1; n <= 6; n++) zarAdet.append(Object.assign(h('option', undefined, String(n)), { value: String(n) }));
  zarAdet.value = '1';
  parca.append(
    dugme('Zar', () => ag.ekle({ tur: 'zar', adet: Number(zarAdet.value) }).then(sonuc)),
    zarAdet,
  );
  const pulDugme = dugme('Pul', () => {
    const ac = pulSecici.hidden;
    pulSecici.hidden = !ac;
    pulDugme.setAttribute('aria-expanded', String(ac));
  }, 'sm', { 'aria-expanded': 'false', 'aria-haspopup': 'true' });
  const pulSecici = h('div', 'masa-pul-secici', undefined, { role: 'group', 'aria-label': 'Pul rengi' });
  pulSecici.hidden = true;
  PUL_ADLARI.forEach((ad, i) => {
    const b = h('button', 'masa-pul', undefined, { type: 'button', 'aria-label': ad, title: ad });
    b.style.background = PUL_RENKLERI[i];
    b.onclick = () => {
      pulSecici.hidden = true;
      pulDugme.setAttribute('aria-expanded', 'false');
      ag.ekle({ tur: 'pul', renk: i }).then(sonuc);
    };
    pulSecici.append(b);
  });
  dinle(document, 'pointerdown', (e) => {
    if (pulSecici.hidden || pulSecici.contains(e.target) || pulDugme.contains(e.target)) return;
    pulSecici.hidden = true;
    pulDugme.setAttribute('aria-expanded', 'false');
  }, true);
  const dosya = h('input', undefined, undefined, { type: 'file', accept: 'image/*', hidden: '' });
  dosya.onchange = async () => {
    const f = dosya.files?.[0];
    dosya.value = '';
    if (!f) return;
    try {
      const data = await kucult(f);
      if (!data) return toast('Bu resim çok büyük.');
      sonuc(await ag.ekle({ tur: 'tahta', data, type: 'image/jpeg' }));
    } catch (e) {
      toast('Bu dosya açılamadı.');
    }
  };
  parca.append(pulDugme, pulSecici, dugme('Tahta resmi', () => dosya.click()), dosya);

  const gorunum = h('div', 'masa-grup');
  const kamDugmeleri = [['ustten', 'Üstten'], ['koltugum', 'Koltuğum'], ['elim', 'Elim']];
  for (const [ad, etiket] of kamDugmeleri) gorunum.append(dugme(etiket, () => kamera.koy({ ...HAZIR[ad] }), 'sm masa-kam'));
  const kaliteSec = h('select', 'masa-kalite', undefined, { 'aria-label': 'Kalite' });
  let kayitli = 'orta';
  try { kayitli = localStorage.getItem('masa-kalite') || 'orta'; } catch (e) { /* yok say */ }
  for (const [d, ad] of KALITELER) kaliteSec.append(Object.assign(h('option', undefined, ad), { value: d }));
  kaliteSec.value = KALITELER.some(([d]) => d === kayitli) ? kayitli : 'orta';
  kaliteSec.onchange = () => cizim.kalite(kaliteSec.value);
  const tamEkran = dugme('Tam ekran', () => {
    const k = kap.parentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else (k.requestFullscreen || k.webkitRequestFullscreen)?.call(k);
  });
  const kisayolDugme = dugme('Kısayollar', () => kisayollar(), 'sm', { 'aria-expanded': 'false', 'aria-haspopup': 'dialog' });
  gorunum.append(kisayolDugme, kaliteSec, tamEkran);

  const yonetim = h('div', 'masa-grup');
  const kilitDugme = dugme('Masayı kilitle', () => ag.yonet({ tur: 'kilit', acik: !durumSon.kilit }).then(sonuc));
  const temizleDugme = dugme('Masayı temizle', () => {
    if (!onayZaman) {
      temizleDugme.textContent = 'Emin misin? Evet, temizle';
      temizleDugme.classList.add('tehlike');
      onayZaman = setTimeout(onayiBirak, ONAY_MS);
      return;
    }
    onayiBirak();
    ag.yonet({ tur: 'temizle' }).then(sonuc);
  });
  function onayiBirak() {
    clearTimeout(onayZaman);
    onayZaman = 0;
    temizleDugme.textContent = 'Masayı temizle';
    temizleDugme.classList.remove('tehlike');
  }
  yonetim.append(kilitDugme, temizleDugme);
  const kilitEtiket = h('span', 'masa-grup masa-kilit-etiket', 'Masa kilitli', { role: 'status' });
  kilitEtiket.hidden = true;
  arac.append(parca, gorunum, yonetim, kilitEtiket);

  // ---- Menü ----
  function menuKapat(odakla = false) {
    if (!menuAcik) return;
    menuAcik.remove();
    menuAcik = null;
    if (odakla) odak();
  }

  function menuOgeleri(id) {
    const elde = elSon.find((b) => b.id === id);
    if (elde) {
      return [
        ['Masaya koy (açık)', () => masayaKoy(id, true)],
        ['Masaya koy (kapalı)', () => masayaKoy(id, false)],
      ];
    }
    const b = durumSon.bilesenler.find((x) => x.id === id) || bul(id);
    if (!b) return [];
    const sil = ['Sil', () => islem({ tur: 'sil', id })];
    switch (b.tur) {
      case 'kart': return [['Çevir', () => islem({ tur: 'cevir', id })], ['Eline al', () => islem({ tur: 'elineAl', id })], sil];
      case 'deste': return [
        ['Çevir', () => islem({ tur: 'cevir', id })],
        ['Karıştır', () => islem({ tur: 'karistir', id })],
        ['Bir kart çek (ele)', () => islem({ tur: 'cek', id, hedef: 'el' })],
        ['Masaya aç', () => islem({ tur: 'cek', id, hedef: { x: (b.x || 0) + 9, z: b.z || 0 } })],
        ['Dağıt…', () => dagitAc(id)],
        sil,
      ];
      case 'zar': return [['At', () => islem({ tur: 'zar', id })], ['Bütün zarları at', zarlariAt], sil];
      case 'pul': case 'tahta': return [sil];
      default: return [];
    }
  }

  function menu(id, x, y) {
    menuKapat();
    dagitKapat();
    const ogeler = menuOgeleri(id);
    if (!ogeler.length) return;
    const m = h('div', 'masa-menu', undefined, { role: 'menu' });
    for (const [etiket, f] of ogeler) {
      const b = h('button', undefined, etiket, { type: 'button', role: 'menuitem' });
      b.onclick = () => { menuKapat(true); f(); };
      m.append(b);
    }
    m.addEventListener('keydown', (e) => {
      const bs = [...m.querySelectorAll('button')];
      const i = bs.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') bs[(i + 1) % bs.length].focus();
      else if (e.key === 'ArrowUp') bs[(i - 1 + bs.length) % bs.length].focus();
      else if (e.key === 'Escape' || e.key === 'Tab') menuKapat(true);
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    kap.append(m);
    menuAcik = m;
    const r = kap.getBoundingClientRect();
    m.style.left = Math.max(4, Math.min(x - r.left, r.width - m.offsetWidth - 4)) + 'px';
    m.style.top = Math.max(4, Math.min(y - r.top, r.height - m.offsetHeight - 4)) + 'px';
    m.querySelector('button').focus();
  }
  dinle(document, 'pointerdown', (e) => { if (menuAcik && !menuAcik.contains(e.target)) menuKapat(); }, true);

  // ---- Dağıt penceresi ----
  let dagitKutu = null;
  function dagitKapat(odakla = false) {
    if (!dagitKutu) return;
    dagitKutu.remove();
    dagitKutu = null;
    if (odakla) odak();
  }
  function dagitAc(id) {
    dagitKapat();
    const adlar = [...new Set([ben(), ...oturanlar()].filter(Boolean))];
    const kutu = h('div', 'masa-dagit', undefined, { role: 'dialog', 'aria-label': 'Kart dağıt' });
    kutu.append(h('strong', undefined, 'Kart dağıt'));
    const liste = h('div', 'masa-dagit-liste');
    const onaylar = [];
    for (const ad of adlar) {
      const et = h('label');
      const c = h('input', undefined, undefined, { type: 'checkbox' });
      c.checked = true;
      et.append(c, h('span', undefined, ad));
      et.querySelector('span').translate = false;
      onaylar.push([ad, c]);
      liste.append(et);
    }
    const sayiEt = h('label', 'masa-dagit-sayi');
    const sayi = h('input', undefined, undefined, { type: 'number', min: '1', max: '13', value: '5', inputmode: 'numeric' });
    sayiEt.append(h('span', undefined, 'Kişi başı kart'), sayi);
    const alt = h('div', 'masa-dagit-alt');
    alt.append(
      dugme('Vazgeç', () => dagitKapat(true), 'sm ghost'),
      dugme('Dağıt', () => {
        const kisiler = onaylar.filter(([, c]) => c.checked).map(([ad]) => ad);
        if (!kisiler.length) return toast('En az bir kişi seç.');
        const n = Number(sayi.value);
        if (!Number.isInteger(n) || n < 1 || n > 13) return toast('Kart sayısı 1 ile 13 arasında olmalı.');
        dagitKapat(true);
        islem({ tur: 'dagit', id, kisiler, n });
      }, 'sm primary'),
    );
    kutu.append(liste, sayiEt, alt);
    kutu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { dagitKapat(true); e.stopPropagation(); } });
    kap.append(kutu);
    dagitKutu = kutu;
    kutu.querySelector('input').focus();
  }

  // ---- Kısayol listesi ----
  // İçerik kisayollar.mjs tablosundan; kontrol.mjs'in kullandığı tabloyla aynı kaynak.
  let kisayolKutu = null;
  function kisayollarKapat(odakla = false) {
    if (!kisayolKutu) return;
    kisayolKutu.remove();
    kisayolKutu = null;
    kisayolDugme.setAttribute('aria-expanded', 'false');
    if (odakla) odak();
  }
  function kisayollar() {
    if (kisayolKutu) return kisayollarKapat(true);
    menuKapat();
    dagitKapat();
    const kutu = h('div', 'masa-kisayol', undefined, { role: 'dialog', 'aria-label': 'Kısayollar' });
    const baslik = h('div', 'masa-kisayol-baslik');
    const kapatDugme = dugme('Kapat', () => kisayollarKapat(true), 'sm ghost');
    baslik.append(h('strong', undefined, 'Kısayollar'), kapatDugme);
    kutu.append(baslik);
    for (const { grup, satirlar } of listeGruplari()) {
      const tablo = h('table', 'masa-kisayol-tablo');
      tablo.append(h('caption', undefined, grup));
      for (const { etiket, ne } of satirlar) {
        const tr = h('tr');
        const th = h('th', undefined, undefined, { scope: 'row' });
        th.append(h('kbd', undefined, etiket));
        tr.append(th, h('td', undefined, ne));
        tablo.append(tr);
      }
      kutu.append(tablo);
    }
    kutu.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' || e.key === '?') { kisayollarKapat(true); e.preventDefault(); e.stopPropagation(); }
      else if (e.key === 'Tab') { // odak panelin içinde kalır
        const bs = [...kutu.querySelectorAll('button')];
        if (bs.length === 1) { bs[0].focus(); e.preventDefault(); }
      }
    });
    kap.append(kutu);
    kisayolKutu = kutu;
    kisayolDugme.setAttribute('aria-expanded', 'true');
    kapatDugme.focus();
  }

  // ---- El istakası ----
  const istaka = h('div', 'masa-el', undefined, { role: 'group', 'aria-label': 'Elim' });
  istaka.hidden = true;
  let hayalet = null;
  let yenile = false; // sürükleme sırasında gelen güncelleme sürükleme bitince çizilir
  let basili = 0;     // istakada basılı işaretçi sayısı (düğme değiştirilmez)
  let imza = null;

  function masayaKoy(id, acik, x, z) {
    if (x === undefined) { x = Math.round((Math.random() * 2 - 1) * 12); z = 24; }
    return islem({ tur: 'masayaKoy', id, x, z, acik });
  }

  function kartDugmesi(b) {
    const d = h('button', 'masa-el-kart', undefined, { type: 'button', 'aria-label': kartAdi(b.kod), 'aria-pressed': String(secili === b.id) });
    d.dataset.id = b.id;
    d.append(h('span', 'masa-gizli', kartAdi(b.kod)));
    const [u0, v0, u1, v1] = uv(b.kod);
    // Yüzde tabanlı: kart boyu CSS'ten gelir (dar ekranda küçülür).
    const fw = u1 - u0, fh = v1 - v0;
    d.style.backgroundSize = `${100 / fw}% ${100 / fh}%`;
    d.style.backgroundPosition = `${(u0 / (1 - fw)) * 100}% ${((1 - v1) / (1 - fh)) * 100}%`;
    d.classList.toggle('secili', secili === b.id);
    let basla = null;
    d.onpointerdown = (e) => {
      if (e.button !== 0) return;
      basla = { x: e.clientX, y: e.clientY, surukleniyor: false };
      basili++;
      try { d.setPointerCapture(e.pointerId); } catch (x) { /* yok say */ }
    };
    d.onpointermove = (e) => {
      if (!basla) return;
      if (!basla.surukleniyor && Math.hypot(e.clientX - basla.x, e.clientY - basla.y) > 8) {
        basla.surukleniyor = true;
        hayalet = d.cloneNode(true);
        hayalet.classList.add('masa-hayalet');
        // Hayalet body'ye eklenir; --atlas istakada tanımlı olduğundan kendi üzerine de yazılır.
        hayalet.style.setProperty('--atlas', istaka.style.getPropertyValue('--atlas'));
        document.body.append(hayalet);
      }
      if (hayalet) { hayalet.style.left = e.clientX + 'px'; hayalet.style.top = e.clientY + 'px'; }
    };
    const bitir = (e) => {
      const b0 = basla;
      basla = null;
      hayalet?.remove();
      hayalet = null;
      if (b0) basili = Math.max(0, basili - 1);
      if (!b0 || e.type === 'pointercancel') {
        if (yenile) { yenile = false; elCiz(); }
        return;
      }
      if (b0.surukleniyor) {
        if (yenile) { yenile = false; elCiz(); }
        // Masanın üstüne bırakıldıysa açık olarak o noktaya konur.
        const t = tuval();
        if (t && document.elementFromPoint(e.clientX, e.clientY) === t) {
          const m = cizim.isin(e.clientX, e.clientY).masa;
          if (m) masayaKoy(b.id, true, m[0], m[1]);
        }
        return;
      }
      if (secili === b.id) { secili = null; masayaKoy(b.id, true); } else { secili = b.id; }
      elCiz();
    };
    d.onpointerup = bitir;
    d.onpointercancel = bitir;
    d.onkeydown = (e) => { // klavye: Enter = seç / ikinci Enter masaya koy; Boşluk (menü)
      if (e.key === 'ContextMenu' || e.key === 'm' || e.key === 'M') { const r = d.getBoundingClientRect(); menu(b.id, r.left, r.top); e.preventDefault(); }
      else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (secili === b.id) { secili = null; masayaKoy(b.id, true); } else secili = b.id;
        elCiz();
        kap.querySelector('.masa-el-kart.secili')?.focus();
      }
    };
    d.oncontextmenu = (e) => { e.preventDefault(); menu(b.id, e.clientX, e.clientY); };
    return d;
  }

  function elCiz() {
    if (secili && !elSon.some((b) => b.id === secili)) secili = null;
    const yeni = elImza(elSon, secili);
    if (yeni === imza) return; // değişen yok: düğmelere dokunulmaz (basılı/odaktaki düğme kaybolmasın)
    if (hayalet || basili) { yenile = true; return; }
    imza = yeni;
    const odakId = istaka.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    istaka.hidden = !elSon.length;
    istaka.replaceChildren(...elSon.map(kartDugmesi));
    if (odakId) [...istaka.children].find((d) => d.dataset.id === odakId)?.focus({ preventScroll: true });
  }
  // Sürükleme izi ve yarım kalmış basış temizlenir (sekme gizlenince, oda/sekme değişince).
  function temizle() {
    hayalet?.remove();
    hayalet = null;
    basili = 0;
    if (yenile) { yenile = false; elCiz(); }
  }
  function sifirla() {
    temizle();
    menuKapat();
    dagitKapat();
    kisayollarKapat();
  }
  dinle(document, 'visibilitychange', () => { if (document.hidden) temizle(); }); // menü ve Dağıt penceresi açık kalır

  // İstaka yüzleri atlas'tan: bir kez çizilir, CSS değişkeniyle bütün kartlara verilir.
  function atlasHazirla() {
    let s = null;
    try { s = getComputedStyle(document.documentElement); } catch (e) { s = null; }
    const oku = (ad, yedek) => ((s && s.getPropertyValue(ad).trim()) || yedek);
    const c = atlas({ accent: oku('--accent', '#8B9CFF'), surface: oku('--surface', '#16181E'), text: oku('--text', '#E8E9ED') });
    c.toBlob((blob) => {
      if (!blob || yokEdildi) return;
      atlasUrl = URL.createObjectURL(blob);
      istaka.style.setProperty('--atlas', `url(${atlasUrl})`);
    }, 'image/png');
  }
  atlasHazirla();

  kap.append(cekmece, arac, istaka);

  const hud = {
    toast,
    menu,
    kisayollar,
    kisayollarKapat: () => kisayollarKapat(true),
    secili: () => secili,
    seciliTemizle() { if (secili) { secili = null; elCiz(); } },
    sifirla,
    el(liste) {
      elSon = Array.isArray(liste) ? liste : [];
      elCiz();
    },
    durum(d) {
      durumSon = d || { kilit: false, bilesenler: [] };
      kilitDugme.textContent = durumSon.kilit ? 'Masayı aç' : 'Masayı kilitle';
      kilitEtiket.hidden = !durumSon.kilit;
      yonetim.hidden = !yonetici();
      if (menuAcik && !menuAcik.isConnected) menuAcik = null;
    },
    coz() {
      yokEdildi = true;
      clearTimeout(onayZaman);
      menuKapat();
      dagitKapat();
      kisayollarKapat();
      hayalet?.remove();
      hayalet = null;
      for (const f of dinleyiciler.splice(0)) f();
      if (atlasUrl) URL.revokeObjectURL(atlasUrl);
      atlasUrl = null;
      kap.replaceChildren();
    },
  };
  yonetim.hidden = !yonetici();
  return hud;
}
