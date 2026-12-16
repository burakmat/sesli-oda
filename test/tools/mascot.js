// node test/tools/mascot.js — kapak ve maskotların üstüne gelen şeffaf hareket katmanları.
// Konumlar, eşleşen WebP'nin kendi koordinatlarında. Tarayıcıda zamanlayıcı gerekmez.
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, '../../public/art/listening');

function layer(name, content, w = 1672, h = 941) {
  fs.writeFileSync(path.join(dir, name + '.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<!-- node test/tools/mascot.js -->
${content}
</svg>\n`);
}

// Göz kırparken göz bebeği sabit kalır. Sadece göz kapakları hareket eder.
function eyes({ left, right, angle = 11, fur, sleeping = false, pixel = false }) {
  function eye([x, y, radius], i) {
    const transform = `translate(${x} ${y}) rotate(${angle}) scale(${radius / 32})`;
    const lid = 'M-33 4Q0 -18 33 4';
    if (sleeping) {
      // Önce tek gözle bakar, kısa bir kırpıştan sonra yeniden uykuya dalar.
      const closed = lid + 'Q0 -18 -33 4Z';
      const open = 'M-33 4Q0 -125 33 4Q0 125 -33 4Z';
      return `<g transform="${transform}" opacity="0">
  <animate attributeName="opacity" calcMode="discrete" dur="7.2s" repeatCount="indefinite"
    keyTimes="0;.18;.45;1" values="0;1;0;0"/>
  <path d="${lid}" fill="none" stroke="${fur}" stroke-width="16" stroke-linecap="round"/>
  <clipPath id="lid"><path d="${closed}">
    <animate attributeName="d" dur="7.2s" repeatCount="indefinite" keyTimes="0;.18;.214;.336;.355;.377;.41;.45;1"
      values="${[closed,closed,open,open,closed,open,open,closed,closed].join(';')}"/>
  </path></clipPath>
  <g clip-path="url(#lid)">
    <circle r="31" fill="#fff0c8"/>
    <circle cx="-7" cy="3" r="22.5" fill="#1d1419"/>
    <circle cx="1" cy="-8" r="6" fill="#fff9e9"/>
  </g>
  <path d="${lid}" fill="none" stroke="#ffe3af" stroke-width="6" stroke-linecap="round">
    <animate attributeName="opacity" dur="7.2s" repeatCount="indefinite" keyTimes="0;.18;.187;.35;.355;.36;.444;.45;1" values="1;1;0;0;1;0;0;1;1"/>
  </path>
</g>`;
    }

    // İki kısa kırpıştan sonra yalnız sol gözü kapat.
    const times = i ? '0;.19;.205;.222;.24;.274;.287;.301;.32;1' :
      '0;.19;.205;.222;.24;.274;.287;.301;.32;.72;.741;.791;.815;1';
    const poses = i ? '0011001100' : '00110011001100';
    function motion(attr, a, b) {
      const values = [...poses].map(p => p === '1' ? b : a);
      return `<animate attributeName="${attr}" dur="6.4s" calcMode="${pixel ? 'discrete' : 'linear'}" repeatCount="indefinite" keyTimes="${times}" values="${values.join(';')}"/>`;
    }
    const upper = 'M-37 -38H37V4Q0 -18 -37 4Z';
    const lower = 'M-37 38H37V3Q0 -19 -37 3Z';
    return `<g transform="${transform}">
  <clipPath id="lid${i}"><ellipse rx="36" ry="35"/></clipPath>
  <g clip-path="url(#lid${i})" fill="${fur}">
    <path d="${upper}">${motion('d','M-37 -38H37V-38Q0 -38 -37 -38Z',upper)}</path>
    <path d="${lower}">${motion('d','M-37 38H37V38Q0 38 -37 38Z',lower)}</path>
  </g>
  <path d="${pixel ? 'M-32 4h8v-6h12v-5h24v5h12v6h8' : lid}" fill="none" stroke="#ffe3af" stroke-width="${pixel ? 7 : 6}" stroke-linecap="${pixel ? 'square' : 'round'}">${motion('opacity',0,1)}</path>
</g>`;
  }
  return eye(left, 0) + (sleeping ? '' : '\n' + eye(right, 1));
}

// Kuyruğun kökü hep aynı yerde. Uç, kökte başlayan hareketi gecikmeyle izler.
// Aynı eğriyi paylaşan ince çizgiler tüyün ışığa bakan kenarını oluşturur.
function tail(width, poses, duration) {
  const values = [...poses, poses[0]];
  const ease = poses.map(() => '.42 0 .58 1').join(';');
  return `<defs>
  <linearGradient id="fur" x1="0" x2="1" y1=".15" y2=".8">
    <stop stop-color="#3a3032"/><stop offset=".57" stop-color="#2c272e"/><stop offset="1" stop-color="#251f27"/>
  </linearGradient>
  <pattern id="grain" patternUnits="userSpaceOnUse" width="37" height="39" patternTransform="scale(.58) rotate(12)">
    <path stroke="#ffddb3" opacity=".075" d="M0 7l2-3M8 29l3-4m4-4 3-5M8 15l2-4M16 33l2-2m6-5 4-5M31 15l3-6M8 3l1-2M27 36l4-4M23 7l2-2M2 37l2-2"/>
    <path stroke="#08020b" opacity=".11" stroke-width="2" d="M4 23l3-4M11 36l2-3M16 8l4-6M19 28l2-3M29 16l3-3M30 27l4-6M3 11l4-5M35 37l1-3M11 19l2-1"/>
  </pattern>
  <path id="curve" fill="none" d="${poses[0]}">
    <animate attributeName="d" values="${values.join(';')}" calcMode="spline" keySplines="${ease}" dur="${duration}s" repeatCount="indefinite"/>
  </path>
</defs>
<g stroke-linecap="round">
  <use href="#curve" stroke="url(#fur)" stroke-width="${width}"/>
  <use href="#curve" stroke="#b96d35" opacity=".52" stroke-width="${width-1}" transform="translate(-2 -2)"/>
  <use href="#curve" stroke="#603e32" stroke-width="${width-2}"/>
  <use href="#curve" stroke="url(#fur)" stroke-width="${width}" transform="translate(2 3)"/>
  <use href="#curve" stroke="url(#grain)" stroke-width="${width+3}"/>
</g>`;
}

layer('night', `<defs>
  <linearGradient id="cloud" x2=".4" y2="1">
    <stop stop-color="#4b406a"/><stop offset="1" stop-color="#72649f"/>
  </linearGradient>
  <linearGradient id="moon" x2=".45" y2="1">
    <stop stop-color="#ffd158"/><stop offset="1" stop-color="#fdb729"/>
  </linearGradient>
</defs>
<path fill="url(#cloud)" d="M846 787L1022 825 1044 873Q1026 908 980 907Q893 921 860 852Z"/>
<path fill="url(#moon)" d="M836 788Q927 850 1045 870Q1042 785 985 783L961 706Q865 702 836 788Z"/>
<path opacity=".28" fill="url(#grain)" d="M850 780Q905 720 968 717L977 810 1030 825 1033 879 990 908 923 906 863 866Z"/>
` + tail(103, [
  'M965 725C898 734 879 839 948 855Q965 860 983 854',
  'M965 725C892 747 904 837 989 830Q1013 828 1030 808',
  'M965 725C898 734 871 826 936 856Q962 868 993 853',
  'M965 725C894 732 843 814 905 848Q928 868 949 849',
], 4.8) + eyes({left:[1161,358,36], sleeping:true, fur:'#322d31'}));

layer('day', `<path fill="#98dbda" d="M1417 543Q1469 399 1545 422L1595 483 1443 553Z"/>
<path fill="#fff0c8" d="M1416 519Q1450 455 1494 455Q1539 417 1589 428Q1630 542 1530 544L1437 567Z"/>
` + tail(88, [
  'M1441 555C1468 471 1524 451 1545 490',
  'M1441 555C1459 484 1512 386 1552 423',
  'M1441 555C1461 490 1518 449 1543 482',
  'M1441 555C1480 484 1553 484 1580 534',
], 3.7) + eyes({left:[1102,303,29],right:[1239,332,30],fur:'#363438'}));

// Kaset sahnesinde kuyruk, altı piksellik ızgarada poz poz çizilir.
function pixelTail() {
  const poses = [0,1,2,1,0,-1,-2,-1];
  const frames = [-2,-1,0,1,2].map((bend, frame) => {
    const rows = [];
    for (let y = -5; y <= 45; y++) {
      const row = [];
      for (let x = -12; x <= 38; x++) {
        const u = x - 6 + bend * (y - 44) / 7;
        const v = y - 21;
        // Yayın ucunu yuvarla, gövdeyle birleşen eğik kenarı sabit tut.
        const distance = u < 0 ? Math.hypot(u, v + 18) : Math.abs(Math.hypot(u, v) - 18);
        if (distance > 7 || y > 30 + x) continue;
        row.push(x);
      }
      if (!row.length) continue;
      rows.push(`M${row[0]} ${y}h${row.length}v1h-${row.length}Z`);
    }
    return `<defs><path id="step${frame}" d="${rows.join('')}"/></defs>
    <g opacity="0">
      <animate attributeName="opacity" dur="2.8s" calcMode="discrete" repeatCount="indefinite" values="${poses.map(p => +(bend === p)).join(';')}"/>
      <use href="#step${frame}" y="-1" fill="#81449d"/><use href="#step${frame}" fill="#271e3c"/>
    </g>`;
  });
  return `<path fill="#390f76" d="M1431 138H1590V361L1498 409 1443 356 1490 276 1431 225Z"/>
  <path fill="#271e3c" d="M1441 358h33v-9h42v-4h8v41h-11v14h-14v12h-7v-11h-13v-14h-12v-12h-13v-9h-13Z"/>
  <g transform="translate(1431 171) scale(6)" shape-rendering="crispEdges">
    ${frames.join('\n')}
  </g>`;
}
layer('pixel', pixelTail() + eyes({left:[1042,303,34],right:[1206,327,35],angle:9,fur:'#2c2242',pixel:true}));

layer('winter', eyes({left:[1122,347,37], sleeping:true, fur:'#322e30'}));
layer('neon', eyes({left:[1109,383,44], sleeping:true, fur:'#2b232e'}));

layer('cat-games', tail(68, [
  'M396 418C398 314 434 281 460 316',
  'M396 418C400 313 432 290 456 260',
  'M396 418C392 336 431 275 460 316',
  'M396 418C403 351 450 298 477 349',
], 3.4) + eyes({left:[158,187,27],right:[274,200,28],angle:6,fur:'#302b2f'}), 512, 512);

layer('cat-radio', tail(53, [
  'M421 331C433 261 438 209 474 248',
  'M421 331C435 266 429 221 466 200',
  'M421 331C437 249 443 218 474 248',
  'M421 331C426 269 467 233 480 269',
], 3.9) + eyes({left:[188,145,25], sleeping:true, fur:'#30272c'}), 512, 512);

// Hareketli ucun arkasında görünen pikap köşesi ve pati.
layer('cat-music', `<path fill="#f27a4d" d="M232 753L281 728 350 732 376 759 391 803 230 800Z"/>
<path fill="url(#grain)" d="M235 754L281 728 350 732 378 760 391 803 230 800Z"/>
<path fill="#30262c" d="M202 706Q267 792 216 838Q191 866 161 856Q206 802 202 706ZM440 870Q503 818 600 817L574 882 520 916Z"/>
` + tail(113, [
  'M522 856C450 912 279 911 281 846Q281 793 335 797',
  'M522 856C441 910 284 904 258 845Q243 785 292 754',
  'M522 856C450 912 279 911 281 846Q281 793 335 797',
  'M522 856C471 903 330 907 315 863Q309 802 361 800',
], 5.6) + eyes({left:[381,252,49], sleeping:true, fur:'#30262c'}), 960, 960);
