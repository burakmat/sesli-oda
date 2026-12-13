// Dinozor koşusu. Resimler yalnızca ilk çizimde üretilir. Katmanlar ve kareler oyun
// saatinden, fizik adımından ve engel üreten ortak rastgele sayı dizisinden bağımsız.
const DinoArt = (() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ink = '#201936';
  let layers;

  function paint(width, height, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext('2d');
    const rect = (color, x, y, w, h) => {
      c.fillStyle = color;
      c.fillRect(Math.floor(x), Math.floor(y), w, h);
    };
    draw(rect, c);
    return canvas;
  }

  // İki pikselde bir örneklenen manzara. Her kayan katmanın iki ucu birleşir.
  function landscape() {
    let seed = 678;
    const rand = (max) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor(seed * max / 4294967296);
    };
    const sky = paint(550, 125, (r, c) => {
      const light = c.createLinearGradient(0, 0, 0, 90);
      light.addColorStop(0, '#3e3983');
      light.addColorStop(.34, '#bd628c');
      light.addColorStop(.68, '#f59672');
      light.addColorStop(1, '#ffd583');
      r(light, 0, 0, 550, 125);
      for (let i = 0; i < 52; i++) {
        const x = rand(550), y = rand(35);
        r('#ffe6d9ac', x, y, 1, 1);
        if (i % 9 === 0) {
          r('#ffd9bd88', x - 1, y, 3, 1);
          r('#ffd9bd88', x, y - 1, 1, 3);
        }
      }
      const glow = c.createRadialGradient(393, 58, 16, 393, 58, 84);
      glow.addColorStop(0, '#ffdd81b8');
      glow.addColorStop(1, '#ff914800');
      r(glow, 303, 0, 180, 120);
      for (let y = -22; y <= 22; y++) {
        const w = Math.round(Math.sqrt(500 - y * y));
        if (y < 2 || y % 4 !== 0) r(y > 5 ? '#ffdf8e' : '#fff4b5', 393 - w, 58 + y, 2 * w, 1);
      }
    });
    const clouds = paint(550, 125, (r) => {
      for (const [x, y, width] of [[13, 26, 84], [95, 47, 38], [146, 39, 110], [264, 17, 74], [366, 52, 60], [426, 27, 112]]) {
        for (let i = 0; i < width; i++) {
          const wave = Math.sin(i * Math.PI / width);
          const h = Math.floor(wave * wave * (8 + Math.sin(i * .16) * 3 + Math.cos(i * .38)) + rand(2));
          r('#ef8e94', x + i, y - h, 1, h);
          r('#ffb48d', x + i, y - h, 1, 1);
          if (h > 3) r('#d87493', x + i, y - Math.floor(h / 2), 1, Math.floor(h / 2));
        }
        r('#ffb19a', x - 5, y, width + 12, 1);
        r('#ffbc8f', x + 16, y + 3, Math.floor(width * .55), 1);
      }
    });
    const mesas = paint(550, 125, (r) => {
      for (let x = 0; x < 550; x++) {
        const a = 2 * Math.PI * x / 550;
        const y = Math.round(78 - 9 * Math.sin(4 * a) - 4 * Math.cos(9 * a) - 2 * Math.sin(22 * a) - rand(2));
        r('#d56e74', x, y, 1, 110 - y);
      }
      // Dikey bazalt yüzeyler ve gün ışığı alan basamaklar.
      for (const [x, y, w] of [[22, 49, 19], [52, 34, 36], [87, 54, 12], [158, 62, 34], [274, 46, 14], [294, 39, 32], [335, 57, 9], [467, 48, 41], [513, 41, 11]]) {
        r('#aa5370', x - 5, y + 20, w + 10, 82 - y);
        r('#aa5370', x, y, w, 98 - y);
        for (let i = 0; i < w; i += 3) {
          const lit = i > w * .65;
          const top = y + rand(3);
          r(lit ? '#ec8070' : '#b85870', x + i, top, 3, 84 - top);
          r(lit ? '#ffac7b' : '#de6967', x + i, top, 3, 2 + rand(4));
          r('#893f7059', x + i, top + 8, 1 + rand(2), 10 + rand(12));
        }
        r('#ec8070', x + w, y + 13, 3, 68 - y);
        for (let j = 0; j < 6; j++) r('#a74b66', x - 4 - j * 3, y + 19 + 4 * j, w + 9 + j * 6, 18);
      }
      for (let y = 60; y < 109; y++) r('#ffb675' + Math.floor((y - 60) * 3).toString(16).padStart(2, '0'), 0, y, 550, 1);
    });
    const hills = paint(550, 125, (r) => {
      for (let x = 0; x < 550; x++) {
        const a = 2 * Math.PI * x / 550;
        const ridge = 86 + 7 * Math.sin(a * 3) + 4 * Math.cos(a * 6) + 2 * Math.sin(a * 17) - rand(2);
        r('#8e4a70', x, ridge, 1, 50);
        const near = 99 + 4 * Math.sin(a * 4) + 2 * Math.cos(a * 7) - rand(3);
        r('#623c64', x, near, 1, 30);
        if (!rand(8)) r('#653e67', x, near - rand(4), 2, 5);
      }
    });
    const sand = paint(550, 18, (r) => {
      r('#452642', 0, 0, 550, 18);
      r('#ffda86', 0, 0, 550, 2);
      r('#ed895a', 0, 2, 550, 3);
      for (let x = 0; x < 550; x += 3) {
        const h = rand(5);
        r('#a44c50', x, 5, 3, h + 1);
        if (!rand(3)) r('#ffb15e', x, 2, 3, 2);
        if (!rand(4)) r('#743549', x, 9 + rand(7), 3 + rand(4), 2);
      }
    });
    return { sky, clouds, mesas, hills, sand };
  }

  function stage(ctx, left, ground) {
    layers ??= landscape();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(layers.sky, 0, 0, 1100, 250);
    function scroll(layer, speed, y = 0) {
      const offset = reduced.matches ? 0 : Math.floor(left * speed) % 1100;
      const x = offset > 0 ? -offset : -offset - 1100;
      ctx.drawImage(layer, x, y, 1100, layer.height * 2);
      ctx.drawImage(layer, x + 1100, y, 1100, layer.height * 2);
    }
    scroll(layers.clouds, .035);
    scroll(layers.mesas, .11);
    scroll(layers.hills, .24);
    scroll(layers.sand, 1, ground);
  }

  // Her harf iki oyun birimlik bir piksel. Gövde, koşu adımı ve kafa ayrı çizilir.
  const head = [
    '..########..',
    '.#llllllmm#.',
    '#llmmmmmmmm#',
    '#lmmwwwmmmm#',
    '#lmmw##mmm##',
    '#mmmw##mmmm#',
    '#mmmwwwmmmm#',
    '#dmmmmm#####',
    '#dmmbbbbw#..',
    '.#dbbbbb#...',
  ];
  const body = [
    '.......##...',
    '...##.#ll#..',
    '..#ll#lmmm##',
    '..#llmmmmmmm',
    '##.#mmmrrrro',
    '#l#mmllmrrrr',
    '#mmmmmmmmbbm',
    '.#mmmmdmbbbb',
    '..#mmmdmbbbb',
    '...#mmmdbbb#',
    '....#dddbb#.',
    '.....#####..',
  ];
  const stride = [
    ['..#dd###mmm#...', '.#dd#...#mm###.', '.####...#mmmm#.', '........######.'],
    ['....#mm##dd#...', '....#mm#..#dd#.', '....#mmm##.###.', '....######.....'],
    ['..#dd####mm#...', '..#dd#...#mmm#.', '..####...#####.'],
  ];
  const duck = [
    '........##..##.....',
    '.....###ll##ll##...',
    '..###llmmmmmmmmm##.',
    '##lllmmmmmmmmmmmmm#',
    '#mmmmmmmlmmmmmmrrro',
    '.##dmmmmddddmmrrrrr',
    '...#ddddmmmmbbbbbbb',
    '....##dddddbbbbbbb#',
    '......############.',
  ];
  const cactus = [
    '...rr....', '..ror....', '...##....', '..#ll#...', '..#lm#...',
    '..#lm#.#.', '..#lm##l#', '#.#lm##m#', '###lm##m#', '#l#lmmmd#',
    '#m#lmdd#.', '#m#lm##..', '#mlmm#...', '#ddlm#...', '.##lm#...',
    '..#lm#...', '..#lm#...', '..#md#...', '..####...',
  ];
  const frames = new Map();
  function frame(key, w, h, color, draw) {
    if (!frames.has(key)) {
      const palette = { '#': ink, m: color, l: color, d: color, r: '#ef4f46', o: '#ffc251', w: '#fffdf0', b: '#ffdf93' };
      const sprite = paint(w, h, (r) => {
        const pixels = (rows, x, y) => rows.forEach((row, j) => {
          for (let i = 0; i < row.length; i++) {
            const p = row[i];
            if (!palette[p]) continue;
            r(palette[p], x + i, y + j, 1, 1);
            if (p === 'l') r('#fff9cc80', x + i, y + j, 1, 1);
            if (p === 'd') r('#150e3966', x + i, y + j, 1, 1);
          }
        });
        draw(pixels, r);
      });
      frames.set(key, sprite);
    }
    return frames.get(key);
  }

  function runner(ctx, color, x, y, w, h, low, jump, step, ground) {
    const pose = jump ? 2 : Number(step);
    const image = frame(color + (low ? '-low' : '') + pose, low ? 27 : 20, low ? 13 : 22, color, (pixels, r) => {
      pixels(stride[pose], low ? 6 : 1, low ? 9 : 18);
      if (low) {
        pixels(duck, 0, 1);
        pixels(head, 15, 0);
      } else {
        pixels(body, 0, 7);
        pixels(head, 8, 0);
        r(ink, 12, 10, 2, 6);
        r(color, 10, 10, 3, 5);
        r('#ef4f46', 7, 10, 6, 2);
        r('#ffc251', 7, 10, 6, 1);
        pixels(['#mm##', '.##m#', '...##'], 11, 13);
      }
    });
    ctx.fillStyle = '#29173777';
    ctx.fillRect(Math.round(x + (jump ? w * .25 : 0)), ground, jump ? w * .5 : w, 3);
    ctx.drawImage(image, Math.round(x), Math.round(y), w, h);
  }

  function obstacle(ctx, ob, x, y, flap) {
    if (ob.kind === 'cactus') {
      const image = frame('cactus', 9, 19, '#37bc80', pixels => pixels(cactus, 0, 0));
      const count = ob.group || 1;
      for (let i = 0; i < count; i++) {
        ctx.drawImage(image, Math.round(x + i * ob.w / count), y, ob.w / count, ob.h);
      }
      return;
    }
    const bird = frame('bird-' + !!ob.top + flap, 21, 12, ob.top ? '#ff8521' : '#90b3e4', (pixels) => {
      pixels([
        '....####....#.......#',
        '...#llll####m#....##m',
        '.##mw#mmmlmmmm####mm#',
        '#o#mmmmmmlmmmmmmmmm#.',
        '###bbbbbbmmmmmmdd##..',
        '...##bbbbbbddd##.....',
        '.....#########.......',
      ], 0, 3);
      const wing = ['.......####', '......#mlm#', '.....#mlm#.', '..###mlm#..', '.#mmmmm#...', '#mmmdd#....'];
      pixels(flap ? wing : wing.reverse(), 7, flap ? 0 : 6);
    });
    for (let by = y + ob.h - 24; by >= y - 1; by -= 34) {
      ctx.drawImage(bird, Math.round(x), by, ob.w, 24);
    }
  }

  return { stage, runner, obstacle };
})();
