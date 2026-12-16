// node test/tools/agalar-brand.js — uygulama simgeleri için dwebp ve rsvg-convert gerekir.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../../public');
const head = execFileSync('dwebp', [path.join(root, 'art/listening/head.webp'), '-quiet', '-o', '-'], { maxBuffer: 4 * 1024 * 1024 });

function svg(png, radius, scale = 1) {
  const bg = radius == null ? '' : `<rect width="128" height="128" rx="${radius}" fill="#ffda59"/>`;
  const inset = 64 * (1 - scale);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 128 128" width="128" height="128" role="img" aria-label="agalar.app">
  ${bg}<image x="${inset}" y="${inset}" width="${128 * scale}" height="${128 * scale}" xlink:href="data:image/png;base64,${png.toString('base64')}"/>
</svg>\n`;
}

function render(size, radius, scale) {
  return execFileSync('rsvg-convert', ['-w', String(size), '-h', String(size)], { input: svg(head, radius, scale) });
}

// Sekme simgesi başka bir dosya yüklemeden de çizilebilmeli.
fs.writeFileSync(path.join(root, 'agalar.svg'), svg(render(160)));
fs.writeFileSync(path.join(root, 'favicon.svg'), svg(render(64)));
fs.writeFileSync(path.join(root, 'apple-touch-icon.png'), render(180, 0, .87));
for (const size of [192, 512]) {
  fs.writeFileSync(path.join(root, `pwa/icon-${size}.png`), render(size, 27, .88));
  fs.writeFileSync(path.join(root, `pwa/maskable-${size}.png`), render(size, 0, .72));
}
