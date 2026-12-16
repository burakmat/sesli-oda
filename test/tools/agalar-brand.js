// node test/tools/agalar-brand.js — SVG ve kurulu uygulama simgelerini aynı çizimden üretir.
// PNG çıktıları için librsvg'nin rsvg-convert komutu gerekir.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../../public');

const ink = '#241c28';
const gold = '#ffbf29';
const cream = '#fff3d4';
const coral = '#ff8266';
const star = '<path d="M64 34Q66 45 77 47Q66 50 64 60Q61 50 51 47Q61 45 64 34Z" fill="' + cream + '"/>';

function pair(shape) {
  return shape + '\n    <g transform="translate(128 0) scale(-1 1)">' + shape + '</g>';
}

// Küçük sekme simgesinde bıyıkları ve ince parlamaları kaldırıp yüzü büyüt.
function cat(small = false) {
  return `<g stroke-linejoin="round" stroke-linecap="round">
    <path d="M12 75C12 -8 116 -8 116 75" fill="none" stroke="${ink}" stroke-width="16"/>
    <path d="M12 75C12 -8 116 -8 116 75" fill="none" stroke="${gold}" stroke-width="8"/>
    <path fill="${ink}" d="M14 72Q14 57 19 47L19 17Q19 6 29 11L52 27Q64 24 76 27L99 11Q109 6 109 17L109 47Q114 57 114 72C119 106 94 119 64 119S9 106 14 72Z"/>
    ${pair(`<path fill="${coral}" d="M27 41L27 22 43 32Q34 35 27 41Z"/>`)}
    ${pair(`<path d="M19 53C8 53 3 60 3 75S8 97 19 97Q25 97 25 90V60Q25 53 19 53Z" fill="${gold}" stroke="${ink}" stroke-width="5"/>`)}
    ${small ? '' : pair('<path fill="#ff8e24" d="M6 76Q8 88 22 86V91Q22 95 18 94Q6 94 6 76Z"/><path d="M10 67Q11 62 16 61" fill="none" stroke="#fff3be" stroke-width="4"/>')}
    ${star}
    <ellipse cx="45" cy="70" rx="${small ? 9 : 8}" ry="11" fill="${cream}"/>
    ${small ? '' : `<circle cx="47" cy="73" r="5" fill="${ink}"/><circle cx="49" cy="71" r="1.8" fill="white"/>`}
    <path d="M74 71Q82 61 92 70" stroke="${cream}" stroke-width="${small ? 8 : 6}" fill="none"/>
    <path d="M64 86C62 94 54 94 51 88M64 86C66 94 74 94 77 88" fill="none" stroke="${cream}" stroke-width="${small ? 6 : 4.5}"/>
    <path fill="${coral}" d="M57 81Q57 77 64 77T71 81L66 86Q64 88 62 86Z"/>
    ${small ? '' : pair('<path d="M30 81L39 83M31 90L40 89" stroke="#ffdda8" stroke-width="3" fill="none"/>')}
  </g>`;
}

function svg(content) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" role="img" aria-label="agalar.app">\n  ${content.replace(/^ +\n/gm, '')}\n</svg>\n`;
}

fs.writeFileSync(path.join(root, 'agalar.svg'), svg(cat()));
fs.writeFileSync(path.join(root, 'favicon.svg'), svg(cat(true)));

// Maskeli uygulama simgesinin ana çizimi, ortadaki %80'lik güvenli daire içinde kalır.
function tile(file, size, radius, scale) {
  const tileArt = svg(`<rect width="128" height="128" rx="${radius}" fill="#ffda59"/>
  <g transform="translate(64 64) scale(${scale}) translate(-64 -64)">${cat()}</g>`);
  const png = execFileSync('rsvg-convert', ['-w', String(size), '-h', String(size)], { input: tileArt });
  fs.writeFileSync(path.join(root, file), png);
}
tile('apple-touch-icon.png', 180, 0, .87);
for (const size of [192, 512]) {
  tile(`pwa/icon-${size}.png`, size, 27, .88);
  tile(`pwa/maskable-${size}.png`, size, 0, .72);
}
