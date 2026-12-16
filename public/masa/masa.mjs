// Masa giriş noktası: Oyunlar sekmesinde Masa açılınca ac(), başka yere geçilince kapat() çağrılır.
// three.js yalnız ilk açılışta (cizim.mjs içinden) yüklenir; ikinci ac() aynı Cizim'i yeniden kullanır.
// kapat() yalnız dinlemeyi bırakır; Cizim yok edilmez (yokEt, tuvali bir daha kullanılamaz yapar).
// Kurallı oyun (oyunGeldi) varken serbest masa gizlenir: sahne public/masa/sahne/<anahtar>.mjs'ten çizilir, HTML
// katmanı kural-hud.mjs'tir, kontroller yalnız kameradır. Oyun kapatılınca (null) serbest masa olduğu gibi geri gelir.
import { baglan } from './ag.mjs';
import { bagla } from './kontrol.mjs';
import { kur as hudKur } from './hud.mjs';
import { kur as kuralHudKur } from './kural-hud.mjs';
import { HAZIR, UZAK, cerceveAra, sinirla } from './kamera.mjs';
import { layout } from './sahne/serbest.mjs';
import { HALKA, cerceveNoktalari } from './sahne/ortak.mjs';

let kurulum = null;   // { kap, cizim, hud, ag, secenek }
let kuruluyor = null; // ilk kurulum sözü
let oturum = 0;       // ac/kapat sayacı: gecikmiş cevaplar eski oturuma uygulanmaz
let acik = false;
let kontrol = null;
let durum = { surum: 0, kilit: false, bilesenler: [] };
const yerelKonum = new Map(); // id -> [x, z] (kendi sürüklediğim parça)
const tutulan = new Map();    // id -> tutan adı
let kam = { ...HAZIR.koltugum };
let cizimIstegi = 0;
let yenidenSayac = 0;
let oyun = null;              // kurallı oyun { key, game, alindi } ya da null
let kuralKip = false;         // kontrol ve hud şu an kurallı kipte mi
const sahneler = new Map();   // anahtar -> yüklenen sahne modülü (yüklenirken null)
const SAHNE_ADI = /^[a-z]+$/;
const alinma = new WeakMap(); // görünüm nesnesi -> ilk geldiği yerel an (aynı görünüm yeniden verilince saat kaymasın)
// Kurallı oyunun kamera çerçevesi: girişte serbest kamera saklanır, bütün koltuklar ve orta görünecek biçimde oturtulur;
// oyun kapanınca serbest kamera geri gelir. Oyun, oyuncu sayısı ya da tuval boyu değişince yeniden oturtulur.
const KURAL_EGIM = 65;         // geniş ekranda çerçeve eğimi (dar ekranda üstten görünüm kilidi: 80)
let serbestKam = null;         // kurallı kipe girerken saklanan serbest kamera
let cerceveKam = null;         // oturtulmuş kamera (C tuşu buna döner)
let cerceveImza = null;        // oturtmanın dayandığı oyun/boy imzası

// Koltuk halkası: oda adları herkeste aynı sıralı listedir; ben'den sonrakiler halka sırasıyla dizilir,
// böylece her istemcide komşuluk aynı kalır (layout ben'i alt kenara koyar, ötekileri bu sırayla dizer).
export function halka(adlar, ben) {
  const liste = [...new Set((adlar || []).filter(Boolean))];
  const i = liste.indexOf(ben);
  if (i < 0) return liste;
  return [...liste.slice(i + 1), ...liste.slice(0, i)];
}

const dar = () => typeof matchMedia === 'function' && matchMedia('(max-width: 600px), (max-height: 500px)').matches;

// Dikey (en < boy) tuvalde koltuk halkası daralır: yan koltuklar ekrana kartlar okunur boyda sığar (ortak.mjs HALKA).
export const halkaSec = (en, boy) => (en > 0 && boy > 0 && en / boy < 1 ? { x: 50, z: HALKA.z } : HALKA);

// Dar ekranda eğim ve yön üstten görünüme kilitli (yalnız kaydır/yaklaştır).
function kameraKoy(k) {
  let s = sinirla(k);
  if (dar()) s = sinirla({ ...s, egim: HAZIR.ustten.egim, yon: HAZIR.ustten.yon });
  kam = s;
  kurulum?.cizim.kamera(kam);
}
const kameraAl = () => kam;

function gorunum() {
  const yerel = yerelKonum.size ? durum.bilesenler.map((b) => (yerelKonum.has(b.id) ? { ...b, x: yerelKonum.get(b.id)[0], z: yerelKonum.get(b.id)[1] } : b)) : durum.bilesenler;
  return { ...durum, bilesenler: yerel };
}

// Sahne modülü önbellekten; ilk istekte yüklenir ve yüklenince yeniden çizilir (null: henüz yok).
// Yüklenemezse SAHNE_DENEME kez artan beklemeyle yeniden denenir (her deneme yeniden çizim ister); hepsi boşa giderse
// kullanıcıya söylenir ve kayıt null kalır (sayfa yenilenene kadar yeniden denenmez).
const SAHNE_DENEME = [1000, 3000, 8000];
const sahneDenemesi = new Map(); // anahtar -> başarısız deneme sayısı
function sahneModulu(key) {
  if (sahneler.has(key)) return sahneler.get(key);
  sahneler.set(key, null);
  // Yeniden denemede adres değişir: başarısız modül yüklemesini önbelleğe alan tarayıcıda da yeniden istenir.
  const n = sahneDenemesi.get(key) || 0;
  sahneYukle(key, import(n ? `./sahne/${key}.mjs?deneme=${n}` : `./sahne/${key}.mjs`));
  return null;
}
const sahneUyar = (m) => { if (acik) kurulum?.secenek.toast(m); };
export function sahneYukle(key, yukleme, { bekle = setTimeout, uyar = sahneUyar } = {}) {
  return yukleme.then((m) => {
    sahneDenemesi.delete(key);
    if (typeof m.layout !== 'function' || typeof m.click !== 'function') return; // sahne değil: null kalır
    sahneler.set(key, m);
    planla();
  }, () => {
    const n = sahneDenemesi.get(key) || 0;
    if (n >= SAHNE_DENEME.length) {
      sahneDenemesi.delete(key);
      uyar('Oyun sahnesi yüklenemedi; sayfayı yenile.');
      return; // null kalır
    }
    sahneDenemesi.set(key, n + 1);
    bekle(() => {
      sahneler.delete(key); // sonraki çizim yeniden yükler
      planla();
    }, SAHNE_DENEME[n]);
  });
}
export const sahneKaydi = (key) => sahneler.get(key);

function kontrolBagla() {
  return bagla(kurulum.canvas, {
    cizim: kurulum.cizim,
    ag: kurulum.ag,
    hud: kurulum.hud,
    kameraAl,
    kameraKoy,
    oturanlar: kurulum.secenek.oturanlar,
    bul: (id) => durum.bilesenler.find((b) => b.id === id) || null,
    yerel(id, x, z) {
      if (x === null || x === undefined) yerelKonum.delete(id); else yerelKonum.set(id, [x, z]);
      planla();
    },
    yalnizKamera: kuralKip,
    hazir: () => (kuralKip ? cerceveKam : null),
  });
}

// Kurallı oyunun kamerasını oturtur (imza değişmediyse dokunmaz: kullanıcının kaydırıp yaklaştırdığı kalır).
// Engeller kural HUD'unun o anki paneli ve istakası (tuvale göre).
function cercevele(o, m, halka) {
  const { canvas, kuralHud } = kurulum;
  const r = canvas.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return;
  const oyuncular = Array.isArray(o.game.players) ? o.game.players : [];
  const n = oyuncular.length || 1;
  const benOyuncu = oyuncular.includes(o.game.me);
  const ince = dar();
  const imza = [o.key, o.game.id, n, benOyuncu, Math.round(r.width), Math.round(r.height), ince].join('|');
  if (imza === cerceveImza) return;
  cerceveImza = imza;
  const egim = ince ? HAZIR.ustten.egim : KURAL_EGIM;
  const noktalar = cerceveNoktalari(n, { halka, elBoyu: Number.isFinite(m.elBoyu) ? m.elBoyu : 13, benOyuncu });
  const engeller = kuralHud.engeller().map((e) => ({ x0: e.left - r.left, y0: e.top - r.top, x1: e.right - r.left, y1: e.bottom - r.top }));
  const { hedef, uzaklik } = cerceveAra(noktalar, { en: r.width, boy: r.height, egim, engeller });
  if (!serbestKam) serbestKam = kam;
  cerceveKam = { hedef, uzaklik, egim, yon: 0, ust: Math.max(UZAK.ust, Math.min(UZAK.enUst, uzaklik * 1.25)) };
  kameraKoy(cerceveKam);
}

// Kurallı kipten çıkış: oturtma unutulur, saklanan serbest kamera geri gelir.
function serbestKameraGeri() {
  cerceveImza = null;
  cerceveKam = null;
  if (!serbestKam) return;
  const k = serbestKam;
  serbestKam = null;
  kameraKoy(k);
}

// Kip değişimi: tutulan serbest parça yerelde bırakılır (kontrol.coz), yerel sürükleme konumları silinir, kontrol
// yeni kiple yeniden bağlanır; serbest HUD gizlenir/geri gelir.
function kipAyarla(kurali) {
  if (kurali === kuralKip) return;
  kuralKip = kurali;
  const { cizim, hud, kuralHud } = kurulum;
  if (kontrol) kontrol.coz();
  yerelKonum.clear();
  cizim.vurgula(null);
  hud.kip(kurali);
  if (!kurali) { kuralHud.gizle(); serbestKameraGeri(); }
  if (kontrol) kontrol = kontrolBagla();
}

function kuralCiz() {
  const { cizim, kuralHud } = kurulum;
  kipAyarla(true);
  const o = oyun;
  const m = sahneModulu(o.key);
  if (!m) {
    cizim.guncelle({ masa: [] });
    kuralHud.goster(o, { masa: [], el: [], hud: [] }, () => null);
    return;
  }
  const r = kurulum.canvas.getBoundingClientRect();
  const halka = halkaSec(r.width, r.height);
  const s = m.layout(o.game, { halka });
  cizim.guncelle({ masa: s.masa });
  kuralHud.goster(o, { ...s, baslik: typeof m.baslik === 'string' ? m.baslik : '' }, (id) => m.click(o.game, id));
  cercevele(o, m, halka);
}

function ciz() {
  cizimIstegi = 0;
  if (!acik || !kurulum) return;
  if (oyun) return kuralCiz();
  kipAyarla(false);
  const { cizim, hud, secenek } = kurulum;
  const d = gorunum();
  const ben = secenek.ad();
  const s = layout(d, { ben, oturanlar: halka(secenek.oturanlar(), ben) });
  cizim.guncelle({ masa: s.masa });
  for (const [id, by] of tutulan) cizim.kaldir(id, !!by);
  hud.el(s.el);
  hud.durum(d);
}
// Kurallı oyunun görünümü (masa:gorunum ya da giriş yükü; app.js). null: oyun kapatıldı, serbest masa geri gelir.
// Bozuk yük (anahtarı /^[a-z]+$/ olmayan, nesne olmayan) yok sayılır: o anki durum kalır.
export function oyunGeldi(o) {
  const yeni = oyunKaydi(o, alinma, Date.now(), oyun);
  if (yeni === oyun) return;
  oyun = yeni;
  planla();
}

// Saf: gelen { key, game, alindi? } -> { key, game, alindi }; null/undefined ya da { key, game: null } -> null (oyun
// kapandı); bozuk yük -> onceki (değişmez). alindi görünümün geldiği yerel an: app.js görünümü aldığı anda damgalar
// (Masa modülü sonradan yüklenirse de saat doğru kalır); yoksa simdi. Aynı görünüm nesnesi ikinci kez gelirse ilk damga
// korunur (damgalar: görünüm -> an).
export function oyunKaydi(o, damgalar, simdi, onceki = null) {
  if (o === null || o === undefined) return null;
  if (typeof o !== 'object' || typeof o.key !== 'string' || !SAHNE_ADI.test(o.key)) return onceki;
  if (o.game === null || o.game === undefined) return null;
  if (typeof o.game !== 'object') return onceki;
  if (!damgalar.has(o.game)) damgalar.set(o.game, typeof o.alindi === 'number' && Number.isFinite(o.alindi) ? o.alindi : simdi);
  return { key: o.key, game: o.game, alindi: damgalar.get(o.game) };
}

// Sık gelen taşıma olayları tek kareye toplanır.
function planla() {
  if (cizimIstegi || !acik) return;
  cizimIstegi = requestAnimationFrame(ciz);
}

function durumGeldi(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.bilesenler)) return;
  durum = d; // surum sunucu yeniden başlayınca sıfırlanabilir: yalnızca en son gelen geçerli
  planla();
}
function tutuldu(m) {
  if (!m || typeof m.id !== 'string') return;
  if (m.by) tutulan.set(m.id, m.by); else { tutulan.delete(m.id); kurulum?.cizim.kaldir(m.id, false); }
  planla();
}
function tasindi(m) {
  if (!m || typeof m.id !== 'string' || yerelKonum.has(m.id)) return;
  const i = durum.bilesenler.findIndex((b) => b.id === m.id);
  if (i < 0) return;
  const bilesenler = durum.bilesenler.slice();
  bilesenler[i] = { ...bilesenler[i], x: m.x, z: m.z };
  durum = { ...durum, bilesenler };
  planla();
}

// Oturum açma: sunucuya masa:ac; cevaptaki görünüm ve tutulanlar uygulanır.
async function sunucuAc(bu) {
  const r = await kurulum.ag.ac();
  if (bu !== oturum || !acik) return false;
  if (!r || r.error) {
    kurulum.secenek.toast((r && r.error) || 'Bağlantı yok, tekrar dene.');
    return false;
  }
  tutulan.clear();
  for (const [id, ad] of Object.entries(r.tutulan || {})) tutulan.set(id, ad);
  durumGeldi(r.durum);
  return true;
}

// Uygulamanın odaya yeniden girişi tamamlanınca (app.js) çağrılır: Masa açıksa masa yeniden eşitlenir.
export function yenidenEsitle() {
  if (acik && kurulum) yenidenBaglandi();
}

// Bağlantı koptuktan sonra yeniden girişi (odaya) beklemek için birkaç kez dener.
function yenidenBaglandi() {
  const bu = oturum;
  const dene = async () => {
    if (bu !== oturum || !acik) return;
    const r = await kurulum.ag.ac();
    if (bu !== oturum || !acik) return;
    if (r && !r.error) {
      tutulan.clear();
      for (const [id, ad] of Object.entries(r.tutulan || {})) tutulan.set(id, ad);
      durumGeldi(r.durum);
    } else if (++yenidenSayac < 8) setTimeout(dene, 1000);
  };
  yenidenSayac = 0;
  setTimeout(dene, 500);
}

async function kurulumYap(kap, secenek) {
  const canvas = kap.querySelector('canvas');
  const hudKap = kap.querySelector('.masa-hud');
  const { kur } = await import('./cizim.mjs');
  let cizim = await kur(canvas, {});
  if (cizim.yavas) {
    // Yazılım WebGL: kullanıcıya düz görünüm önerilir; kabul ederse yavaşlığı bilerek, düz kaliteyle açılır.
    await new Promise((bitti) => {
      const not = document.createElement('div');
      const p = document.createElement('p');
      p.textContent = 'Bu bilgisayarda 3D masa yavaş çalışabilir. Düz görünümle açmayı dene.';
      const dugme = document.createElement('button');
      dugme.type = 'button';
      dugme.className = 'btn';
      dugme.textContent = 'Düz görünüm';
      dugme.addEventListener('click', bitti, { once: true });
      not.append(p, dugme);
      hudKap.replaceChildren(not);
      hudKap.classList.add('hata');
    });
    hudKap.replaceChildren();
    cizim = await kur(canvas, { kalite: 'duz', yavasKabul: true });
  }
  if (cizim.error) {
    hudKap.textContent = cizim.error;
    hudKap.classList.add('hata');
    return null;
  }
  hudKap.classList.remove('hata');
  const ag = baglan(secenek.socket, { durum: durumGeldi, tutuldu, tasindi });
  const toast = (m) => { if (acik) (kurulum ? kurulum.secenek : secenek).toast(m); };
  const hud = hudKur(hudKap, {
    ag, cizim, kamera: { al: kameraAl, koy: kameraKoy }, ben: () => (kurulum ? kurulum.secenek : secenek).ad(),
    toast, oturanlar: secenek.oturanlar,
    yonetici: secenek.yonetici || (() => false),
    bul: (id) => durum.bilesenler.find((b) => b.id === id) || null,
  });
  const kuralHud = kuralHudKur(hudKap, { ag, toast }); // serbest hud'dan sonra (hud kurulurken kabı boşaltır)
  return { kap, canvas, cizim, hud, kuralHud, ag, secenek };
}

// secenek: { socket, ad: () => string, oturanlar: () => string[], toast, yonetici?: () => boolean,
//   oyun?: () => ({ key, game } | null) (süren kurallı oyun) }
export async function ac(kap, secenek) {
  const bu = ++oturum;
  acik = true;
  if (!kurulum) {
    kuruluyor ||= kurulumYap(kap, secenek).finally(() => { kuruluyor = null; });
    const k = await kuruluyor;
    if (k) kurulum = k; // kapatılmış olsa da kurulan Cizim saklanır (tuval ikinci kez kurulamaz)
    if (bu !== oturum) return; // bu arada kapatıldı ya da yeniden açıldı
    if (!k) { acik = false; return; }
  }
  kurulum.secenek = secenek;
  kameraKoy(dar() ? HAZIR.ustten : kam);
  oyunGeldi(secenek.oyun?.());
  kontrol?.coz();
  kuralKip = !!oyun;
  kurulum.hud.kip(kuralKip);
  if (!kuralKip) kurulum.kuralHud.gizle();
  kontrol = kontrolBagla();
  secenek.socket.io?.off?.('reconnect', yenidenBaglandi);
  secenek.socket.io?.on?.('reconnect', yenidenBaglandi);
  window.addEventListener('resize', boyutDegisti);
  window.addEventListener('orientationchange', boyutDegisti);
  const tamam = await sunucuAc(bu);
  if (tamam && bu === oturum && acik) { ciz(); kurulum.canvas.focus({ preventScroll: true }); }
}

// Dar ekranda yön değişince/yeniden boyutlanınca kamera üstten görünüme geri kilitlenir; kurallı oyunda tuval boyu
// değiştiyse çerçeve yeniden oturtulur (çizimde imza karşılaştırılır).
function boyutDegisti() {
  if (!acik) return;
  if (dar()) kameraKoy(kam);
  if (oyun) planla();
}

// Sekmeden çıkınca: dinleme ve çizim durur, Cizim ve HUD yerinde kalır.
export function kapat() {
  oturum++;
  if (!acik) return; // zaten kapalı: ağ çağrısı ve kare yok
  const k = kurulum;
  acik = false;
  if (cizimIstegi) { cancelAnimationFrame(cizimIstegi); cizimIstegi = 0; }
  kontrol?.coz(); // tutulan parçanın bırakılışı masa:kapat'tan önce gider
  kontrol = null;
  yerelKonum.clear();
  tutulan.clear();
  durum = { surum: 0, kilit: false, bilesenler: [] }; // eski odanın masası/eli bir daha görünmesin
  window.removeEventListener('resize', boyutDegisti);
  window.removeEventListener('orientationchange', boyutDegisti);
  oyun = null; // açılışta secenek.oyun() yeniden okunur
  if (serbestKam) kam = serbestKam; // açılışta serbest kamerayla başlanır; oyun sürüyorsa yeniden oturtulur
  serbestKam = null;
  cerceveKam = null;
  cerceveImza = null;
  if (k) {
    k.kuralHud.gizle();
    k.hud.sifirla();
    k.cizim.guncelle({ masa: [] });
    k.hud.el([]);
    k.hud.durum(durum);
    k.secenek.socket.io?.off?.('reconnect', yenidenBaglandi);
    k.ag.kapat();
  }
}

// Süren kurallı oyun kaydı ({ key, game, alindi } ya da null); testler ve geliştirici konsolu için.
export const surenOyun = () => oyun;

// Geliştirici konsolu için: await (await import('/masa/masa.mjs')).olcum()
export function olcum() {
  return kurulum ? kurulum.cizim.olcum() : null;
}
