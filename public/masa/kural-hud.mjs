// Masa kurallı oyun HTML üst katmanı: üst satır (oyun adı, sıra, kalan süre, dar ekranda Skor düğmesi), sahnenin HUD
// öğeleri (skor, bilgi), seçim şeridi (ihale/koz; istakanın hemen üstünde), el istakası, "Oyunu bitir" ve sonuç.
// Dar ekranda (≤600px) skor ve bilgiler Skor düğmesiyle açılır, başta kapalı. Kullanıcı adları ve metinler DOM'a yalnız
// textContent ile yazılır.
// Saat: sunucunun saati = yerel saat - yerelFark; yerelFark görünüm geldiğinde (istemci saati - game.now).
import { atlas, uv } from './bilesen/yuzler.mjs';
import { kartAdi } from './hud.mjs';

const ONAY_MS = 3000; // "Oyunu bitir" ikinci basışı bekleme süresi
const SAAT_MS = 500;  // üst satır (kalan süre, dağıtım bitişi) yenileme aralığı
const PANEL_PAY = 40; // geniş ekranda panelin oyun içinde uzayabileceği pay (bir bilgi satırı: koz; kamera çerçevesi)

const sunucuSaati = (simdi, yerelFark) => simdi - (Number(yerelFark) || 0);

// Kendi kalan sürem (saniye, yukarı yuvarlanır); game.deadlines[game.me] yoksa null, süre geçtiyse 0.
export function sureKaldi(game, simdi, yerelFark) {
  const son = game?.deadlines?.[game.me];
  if (typeof son !== 'number' || !Number.isFinite(son)) return null;
  return Math.max(0, Math.ceil((son - sunucuSaati(simdi, yerelFark)) / 1000));
}

// Kartlar dağıtılıyor mu (sunucu bu sırada hamleyi reddeder; legal yine de gelir).
export function dagitiliyor(game, simdi, yerelFark) {
  return Boolean(game) && !game.done && typeof game.hold === 'number' && game.hold > sunucuSaati(simdi, yerelFark);
}

// Sıranın kimin olduğunu ya da dağıtımı anlatan metin; oyun bittiyse ya da sıra yoksa ''.
export function siraMetni(game, simdi, yerelFark) {
  if (!game || game.done) return '';
  if (dagitiliyor(game, simdi, yerelFark)) return 'Kartlar dağıtılıyor…';
  const t = game.turn;
  if (Array.isArray(t)) return t.includes(game.me) ? 'Sıra sende' : t.length ? `Sıra: ${t.join(', ')}` : '';
  if (!t) return '';
  return t === game.me ? 'Sıra sende' : `Sıra: ${t}`;
}

const benimSiram = (game) => (Array.isArray(game.turn) ? game.turn.includes(game.me) : Boolean(game.turn) && game.turn === game.me);

// Sıralama satırı bakanın kendisinin ya da takımının mı (takım adı "A & B" biçiminde).
const benimSatirim = (ad, ben) => ad === ben || String(ad).split(' & ').includes(ben);
const berabere = (s) => Boolean(s[0] && s[1] && s[1].score === s[0].score);

// Sonuç başlığı: berabere, kazandın ya da kazananın adı.
export function sonucBasligi(game) {
  const s = game?.standings || [];
  const ilk = s[0];
  if (!ilk) return '';
  if (berabere(s)) return 'Berabere';
  if (benimSatirim(ilk.name, game.me)) return 'Kazandın!';
  return `${ilk.name} kazandı`;
}

// Sonuç listesinin satır sınıfları: 'ben' kendi (takım) satırım; 'kazanan' yalnız berabere değilse birinci satır.
export function siralamaSiniflari(game) {
  const s = game?.standings || [];
  const esit = berabere(s);
  return s.map((r, i) => [benimSatirim(r?.name, game.me) ? 'ben' : '', i === 0 && !esit ? 'kazanan' : ''].filter(Boolean).join(' '));
}

function h(etiket, sinif, metin, oz = {}) {
  const e = document.createElement(etiket);
  if (sinif) e.className = sinif;
  if (metin !== undefined) e.textContent = metin;
  for (const [k, v] of Object.entries(oz)) e.setAttribute(k, v);
  return e;
}
function dugme(metin, onclick, sinif = 'sm', odak = '') {
  const b = h('button', sinif, metin, { type: 'button' });
  if (odak) b.dataset.odak = odak;
  b.onclick = onclick;
  return b;
}

// kap: .masa-hud öğesi (serbest hud kurulduktan sonra). Seçenekler: ag { hamle(key, id, hamle), oyun(tur, key) }, toast(metin).
// Yapı: .masa-kural (kök; konumlanmaz) > .masa-kural-panel (üst satır, öğeler, sonuç, bitir) + .masa-kural-serit (seçim
// şeridi) + .masa-el.masa-kural-el (istaka).
export function kur(kap, { ag, toast = () => {} }) {
  const kok = h('div', 'masa-kural');
  kok.hidden = true;
  const panel = h('div', 'masa-kural-panel ozet', undefined, { role: 'region', 'aria-label': 'Masa oyunu' });
  const ust = h('div', 'masa-kural-ust');
  const baslikEt = h('strong', 'masa-kural-baslik');
  const siraEt = h('span', 'masa-kural-sira', undefined, { role: 'status' });
  const sureEt = h('span', 'masa-kural-sure');
  sureEt.hidden = true;
  // Dar ekranda skor ve bilgileri açıp kapatan düğme (geniş ekranda CSS gizler; öğeler hep açık).
  const acEt = dugme('Skor', () => {
    const acik = !panel.classList.toggle('ozet');
    acEt.setAttribute('aria-expanded', String(acik));
  }, 'sm ghost masa-kural-ac');
  acEt.setAttribute('aria-expanded', 'false');
  acEt.setAttribute('aria-controls', 'masa-kural-ogeler');
  ust.append(baslikEt, siraEt, sureEt, acEt);
  const ogeler = h('div', 'masa-kural-ogeler', undefined, { id: 'masa-kural-ogeler' });
  const sonucEt = h('div', 'masa-kural-sonuc', undefined, { role: 'status' });
  sonucEt.hidden = true;
  const altEt = h('div', 'masa-kural-alt');
  // "Oyunu bitir" bir kez kurulur; görünüm gelince yalnız metni ve sınıfı değişir (tıklama arada kaybolmaz).
  const bitirEt = dugme('Oyunu bitir', () => {
    if (!oyun || oyun.game.done) return;
    if (!bitirOnay) {
      bitirOnay = setTimeout(() => { bitirOnay = 0; ciz(); }, ONAY_MS);
    } else {
      bitirOnayBirak();
      ag.oyun('bitir', oyun.key);
    }
    ciz();
  }, 'sm ghost', 'bitir');
  altEt.append(bitirEt);
  panel.append(ust, ogeler, sonucEt, altEt);
  const serit = h('div', 'masa-kural-serit');
  serit.hidden = true;
  const istaka = h('div', 'masa-el masa-kural-el', undefined, { role: 'group', 'aria-label': 'Elim', tabindex: '-1' });
  istaka.dataset.odak = 'istaka';
  istaka.hidden = true;
  kok.append(panel, serit, istaka);
  kap.append(kok);

  const tuval = () => kap.parentElement?.querySelector('canvas');
  let oyun = null;      // { key, game, alindi? }
  let sahne = null;     // layout çıktısı + baslik
  let tikla = () => null;
  let sonGame = null;   // son görülen görünüm nesnesi: yenisi gelince kilit açılır
  let yerelFark = 0;
  let kilit = false;    // hamle gönderildi, yeni görünüm bekleniyor
  let bitirOnay = 0;
  let saat = 0;
  let imza = null;
  let atlasUrl = null;
  let atlasIstendi = false;
  let yokEdildi = false;

  function atlasHazirla() {
    if (atlasIstendi) return;
    atlasIstendi = true;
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

  const dag = () => dagitiliyor(oyun.game, Date.now(), yerelFark);

  async function gonder(hamle) {
    if (!hamle || kilit || !oyun) return;
    const { key, game } = oyun;
    if (game.done || dag()) return;
    kilit = true;
    ciz();
    const r = await ag.hamle(key, game.id, hamle);
    if (!r || !r.error) return; // kilit yeni görünümle açılır
    if (sonGame === game) { kilit = false; ciz(); }
    if (!kok.hidden) toast(r.error);
  }

  function bitirOnayBirak() {
    clearTimeout(bitirOnay);
    bitirOnay = 0;
  }

  function ogeCiz(o, kapali) {
    const game = oyun.game;
    if (o.tur === 'skor') {
      const tablo = h('table', 'masa-kural-skor');
      for (const r of o.satirlar || []) {
        const tr = h('tr');
        if (r.sira) tr.classList.add('sira');
        if (r.ad === game.me) tr.classList.add('ben');
        tr.append(h('th', undefined, String(r.ad ?? ''), { scope: 'row' }), h('td', 'masa-kural-puan', String(r.puan ?? '')), h('td', 'masa-kural-ek', r.ek ?? ''));
        tablo.append(tr);
      }
      return tablo;
    }
    if (o.tur === 'secim') {
      const kutu = h('div', 'masa-kural-secim', undefined, { role: 'group', 'aria-label': String(o.baslik ?? '') });
      kutu.append(h('strong', undefined, String(o.baslik ?? '')));
      (o.secenekler || []).forEach((sec, i) => {
        const b = dugme(String(sec.etiket ?? ''), () => gonder(sec.hamle), 'sm', `s:${i}`);
        b.disabled = kapali;
        kutu.append(b);
      });
      return kutu;
    }
    if (o.tur === 'bilgi') return h('p', 'masa-kural-bilgi', String(o.metin ?? ''));
    return null;
  }

  function sonucCiz(game, key) {
    const kutu = [h('strong', 'masa-kural-sonuc-baslik', sonucBasligi(game))];
    if (game.reason) kutu.push(h('span', 'masa-kural-neden', String(game.reason)));
    const liste = h('ol', 'masa-kural-siralama');
    const siniflar = siralamaSiniflari(game);
    for (const [i, s] of (game.standings || []).entries()) {
      const li = h('li', siniflar[i] || undefined);
      li.append(h('span', undefined, String(s.name ?? '')), h('b', undefined, `${s.score ?? 0} puan`));
      liste.append(li);
    }
    const eylem = h('div', 'masa-kural-eylem');
    if ((game.humans || []).includes(game.me)) eylem.append(dugme('Aynı ekiple', () => ag.oyun('tekrar', key), 'sm primary', 'tekrar'));
    eylem.append(dugme('Kapat', () => ag.oyun('kapat', key), 'sm ghost', 'kapat'));
    kutu.push(liste, eylem);
    return kutu;
  }

  function kartDugmesi(b, kapali) {
    const d = h('button', 'masa-el-kart', undefined, { type: 'button', 'aria-label': kartAdi(b.kod) });
    d.dataset.id = b.id;
    d.dataset.odak = `k:${b.id}`;
    d.disabled = kapali || !b.oynanir;
    const yuz = h('span', 'masa-el-yuz', undefined, { 'aria-hidden': 'true' });
    const [u0, v0, u1, v1] = uv(b.kod);
    const fw = u1 - u0, fh = v1 - v0;
    yuz.style.backgroundSize = `${100 / fw}% ${100 / fh}%`;
    yuz.style.backgroundPosition = `${(u0 / (1 - fw)) * 100}% ${((1 - v1) / (1 - fh)) * 100}%`;
    d.append(yuz, h('span', 'masa-gizli', kartAdi(b.kod)));
    d.onmousedown = (e) => e.preventDefault(); // fareyle odak tuvalde kalır (kamera tuşları çalışır)
    d.onclick = () => gonder(tikla(b.id));
    return d;
  }

  // Yalnız üst satır: sıra metni ve kalan süre (saat her yarım saniyede çağırır).
  function ustGuncelle() {
    const game = oyun.game;
    const simdi = Date.now();
    baslikEt.textContent = sahne.baslik || '';
    const sira = siraMetni(game, simdi, yerelFark);
    if (siraEt.textContent !== sira) siraEt.textContent = sira;
    const n = game.done ? null : sureKaldi(game, simdi, yerelFark);
    sureEt.hidden = n === null;
    sureEt.textContent = n === null ? '' : `${n} sn`;
  }

  // Görünüm değiştiyse düğmeler yeniden kurulur; odak aynı düğmeye (yoksa istakada en yakın karta) döner.
  function ciz() {
    if (!oyun || kok.hidden) return;
    ustGuncelle();
    const { key, game } = oyun;
    const dagit = dag();
    const kapali = kilit || dagit || Boolean(game.done);
    const el = Array.isArray(sahne.el) ? sahne.el : [];
    const hud = Array.isArray(sahne.hud) ? sahne.hud : [];
    const oyuncu = !game.done && (game.humans || []).includes(game.me);
    const yeni = JSON.stringify([key, game.id, hud, el.map((b) => [b.id, b.kod, !!b.oynanir]), kapali, benimSiram(game), game.done,
      game.standings || null, game.reason || null, game.humans || null, oyuncu, bitirOnay > 0]);
    if (yeni === imza) return;
    imza = yeni;

    const aktif = document.activeElement;
    const odak = aktif && kok.contains(aktif) ? aktif.dataset.odak || null : null;
    const odakSira = odak ? [...istaka.querySelectorAll('.masa-el-kart')].indexOf(aktif) : -1;

    ogeler.replaceChildren(...hud.filter((o) => o?.tur !== 'secim').map((o) => ogeCiz(o, kapali)).filter(Boolean));
    serit.replaceChildren(...hud.filter((o) => o?.tur === 'secim').map((o) => ogeCiz(o, kapali)).filter(Boolean));
    serit.hidden = !serit.childElementCount;
    panel.classList.toggle('bitti', Boolean(game.done));
    sonucEt.hidden = !game.done;
    sonucEt.replaceChildren(...(game.done ? sonucCiz(game, key) : []));
    const bitirMetni = bitirOnay ? 'Emin misin? Tekrar bas' : 'Oyunu bitir';
    if (bitirEt.textContent !== bitirMetni) bitirEt.textContent = bitirMetni;
    bitirEt.className = bitirOnay ? 'sm danger' : 'sm ghost';
    altEt.hidden = !oyuncu;
    istaka.classList.toggle('sira', benimSiram(game) && !dagit && !game.done);
    istaka.replaceChildren(...el.map((b) => kartDugmesi(b, kapali)));
    istaka.hidden = !el.length;
    if (odak) odakGeri(odak, Math.max(0, odakSira));
  }

  function odakGeri(anahtar, sira) {
    const secenek = { preventScroll: true };
    const hedef = anahtar === 'istaka' ? null : [...kok.querySelectorAll('[data-odak]')].find((e) => e.dataset.odak === anahtar && !e.disabled && !e.hidden);
    if (hedef) return hedef.focus(secenek);
    if (anahtar === 'istaka' || anahtar.startsWith('k:')) {
      const kartlar = [...istaka.querySelectorAll('.masa-el-kart:not(:disabled)')];
      const k = kartlar[Math.min(sira, kartlar.length - 1)];
      if (k) return k.focus(secenek);
      if (!istaka.hidden) return istaka.focus(secenek); // kartlar kilitliyken odak istakada bekler
    }
    tuval()?.focus(secenek);
  }

  function gizle() {
    const odakta = kok.contains(document.activeElement);
    kok.hidden = true;
    clearInterval(saat);
    saat = 0;
    bitirOnayBirak();
    oyun = null;
    sahne = null;
    sonGame = null;
    kilit = false;
    imza = null;
    ogeler.replaceChildren();
    serit.replaceChildren();
    serit.hidden = true;
    panel.classList.add('ozet');
    acEt.setAttribute('aria-expanded', 'false');
    sonucEt.replaceChildren();
    istaka.replaceChildren();
    if (odakta) tuval()?.focus({ preventScroll: true });
  }

  return {
    // oyun: { key, game, alindi? } (alindi: görünümün geldiği yerel an), s: sahne layout çıktısı (+ baslik),
    // tikla(id): istaka kartı için hamle ya da null.
    goster(o, s, tik) {
      if (yokEdildi) return;
      if (!o || !o.game) return gizle();
      if (o.game !== sonGame) {
        if (sonGame && sonGame.id !== o.game.id) bitirOnayBirak();
        sonGame = o.game;
        kilit = false;
        const now = Number(o.game.now);
        yerelFark = Number.isFinite(now) ? (typeof o.alindi === 'number' ? o.alindi : Date.now()) - now : 0;
      }
      oyun = o;
      sahne = s && typeof s === 'object' ? s : { el: [], hud: [] };
      tikla = typeof tik === 'function' ? tik : () => null;
      kok.hidden = false;
      atlasHazirla();
      if (!saat) saat = setInterval(ciz, SAAT_MS);
      ciz();
    },
    gizle,
    // Sahneyi örten katmanlar (kamera çerçevesi için; masa.mjs): panel ve istakanın ekran dikdörtgenleri { left, top,
    // right, bottom }. Dar ekranda panel üst satırı kadar sayılır (skor kapalıyken; açan kullanıcı örtmeyi seçmiştir);
    // geniş ekranda oyun sürdükçe uzar (koz, el bilgisi): PANEL_PAY kadar pay bırakılır.
    engeller() {
      if (kok.hidden) return [];
      const liste = [];
      const p = panel.getBoundingClientRect();
      if (p.width > 0 && p.height > 0) {
        let alt = p.bottom;
        const dar = typeof getComputedStyle === 'function' && getComputedStyle(acEt).display !== 'none';
        if (dar) alt = Math.min(p.bottom, ust.getBoundingClientRect().bottom + 8);
        else if (!oyun?.game.done) alt = p.bottom + PANEL_PAY;
        liste.push({ left: p.left, top: p.top, right: p.right, bottom: alt });
      }
      if (!istaka.hidden) {
        const r = istaka.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) liste.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
      }
      return liste;
    },
    coz() {
      gizle();
      yokEdildi = true;
      kok.remove();
      if (atlasUrl) URL.revokeObjectURL(atlasUrl);
      atlasUrl = null;
    },
  };
}
