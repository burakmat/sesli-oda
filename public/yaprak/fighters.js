import { layer, floor, clamp, ease, R, TAU } from './drawing.js';

export const ink = '#100e20',
  gold = '#e69847',
  sun = '#ffda83';
// The Martial Hero sheets are 200px square per frame. Both characters face right.
const cell = 200;
export const sx = 60,
  sy = 88,
  SCALE = 3;
export function sheet() {
  return layer(160, 92);
}

// Assemble a forward guard from LuizMelo's original poses. The packs have no block animation.
function guardPose(assets, masked) {
  const pose = layer(cell, cell);
  const blade = assets['kitsune-attack1'];
  if (masked) {
    // Keep the head and feet facing the opponent. Bring the two-handed grip to the leading side.
    pose.drawImage(blade, 91, 70, 20, 15, 91, 70, 20, 15);
    pose.drawImage(blade, 64, 98, 62, 30, 64, 98, 62, 30);
    pose.save();
    pose.translate(196, 0);
    pose.scale(-1, 1);
    pose.drawImage(blade, 82, 85, 24, 14, 82, 85, 24, 14);
    pose.drawImage(blade, 87, 63, 3, 22, 87, 63, 3, 22);
    pose.restore();
  } else {
    pose.drawImage(assets['ronin-attack1'], 600, 0, cell, cell, 0, 0, cell, cell);
    // Use the sheathed waist and the extended arm, then lay the blade into the grip.
    pose.clearRect(65, 94, 64, 32);
    pose.drawImage(assets['ronin-idle'], 65, 94, 64, 32, 65, 94, 64, 32);
    pose.drawImage(blade, 87, 63, 3, 22, 110, 58, 3, 22);
    pose.drawImage(blade, 87, 76, 3, 9, 110, 80, 3, 9);
    pose.drawImage(blade, 86, 93, 5, 5, 109, 88, 5, 5);
  }
  return pose.canvas;
}

// Preserve the original silhouette and shorten only the part of the arc beyond the hands.
// In the source sheets, the full-length white swipe would cross both fighters.
function swingPose(image, index, masked, reach) {
  const frame = layer(cell, cell);
  const split = 124,
    end = masked ? 184 : 191;
  const width = 112 + R(reach / SCALE) - split;
  frame.drawImage(image, index * cell, 0, split, cell, 0, 0, split, cell);
  frame.drawImage(image, index * cell + split, 0, end - split + 4, cell, split, 0, width + 2, cell);
  const pixels = frame.getImageData(0, 0, cell, cell);
  const data = pixels.data;
  const tints = masked
    ? [
        [111, 205, 255],
        [169, 246, 255],
        [232, 255, 255],
      ]
    : [
        [255, 123, 55],
        [255, 200, 96],
        [255, 252, 205],
      ];
  for (let y = 0; y < cell; y++) {
    let edge = cell;
    for (let x = cell - 1; x >= 0; x--) {
      const i = (y * cell + x) * 4;
      if (data[i] !== 255 || data[i + 1] !== 255 || data[i + 2] !== 255) continue;
      if (edge === cell) edge = x;
      const inset = edge - x;
      if (inset <= 2) continue;
      const tone = inset < 5 ? 2 : inset < 9 ? 1 : 0;
      data.set(tints[tone], i);
      data[i + 3] = tone === 0 ? 158 : 230;
    }
  }
  frame.putImageData(pixels, 0, 0);
  return frame.canvas;
}

export function prepareFighters(assets) {
  for (const name of ['ronin', 'kitsune']) {
    const masked = name === 'kitsune';
    assets[name + '-guard'] = guardPose(assets, masked);
    for (const move of ['attack1', 'attack2']) {
      const key = name + '-' + move;
      for (const index of masked ? [2] : [4, 5]) {
        const arcs = (assets[key + index] = {});
        arcs.normal = swingPose(assets[key], index, masked, move === 'attack1' ? 121 : 119);
        arcs.stopped = swingPose(assets[key], index, masked, 78);
        if (move === 'attack1') arcs.long = swingPose(assets[key], index, masked, 133);
      }
    }
  }
}

function attack(f, elapsed) {
  const move = f.style === 1 ? 'attack2' : 'attack1';
  const draw = f.enemy ? 2 : 4;
  if (elapsed < 0) {
    const frame = Math.min(draw - 1, floor(clamp(f.age / f.wind) * draw));
    return [move, frame];
  }
  if (elapsed < 0.145) return [move, draw + (!f.enemy && elapsed >= 0.067 ? 1 : 0)];
  if (elapsed < 0.245) return [move, 3];
  if (elapsed < 0.32 && !f.enemy) return ['attack1', 2];
  return ['idle', 0];
}

function poseFor(f, t) {
  const age = f.age,
    masked = f.enemy;
  switch (f.state) {
    case 'strike':
      return attack(f, age - f.wind);
    case 'deflect':
    case 'guard':
    case 'block':
    case 'success':
      return ['guard', 0];
    case 'lower':
      return age < 0.075 ? ['guard', 0] : ['idle', 0];
    case 'recoil':
      if (age < 0.062) return attack(f, 0);
      return ['hit', age < 0.21 ? 1 : 2];
    case 'hurt':
      return ['hit', Math.min(masked ? 2 : 3, floor(age * 11) + (masked ? 0 : 1))];
    case 'down':
      return ['death', Math.min(masked ? 6 : 5, floor(age * 8.7))];
    case 'win':
      if (f.knockout && age < 0.26 && f.wind) return attack(f, age);
      if (age < 0.55) return ['guard', 0];
      break;
    case 'idle':
      if (f.walk > 0.35) return ['run', floor((f.gait * 8) / TAU) & 7];
      break;
  }
  return ['idle', floor(t * (masked ? 5 : 9)) % (masked ? 4 : 8)];
}

// Sheet-space anchors for the glint, attack warning and the timed guard.
function bladePoints(masked, pose, index) {
  if (pose === 'guard') return masked ? [107, 95, 107, 63] : [111, 90, 112, 58];
  if (pose === 'attack2') return masked ? [113, 80, 81, 81] : [105, 77, 84, 59];
  if (pose === 'attack1') {
    if (masked) return index ? [88, 95, 86, 63] : [89, 95, 89, 63];
    return index === 3 ? [108, 91, 96, 99] : [92, 104, 103, 97];
  }
  return masked ? [102, 100, 81, 111] : [100, 100, 76, 115];
}

export function fighter(f, t, assets) {
  const [pose, index] = poseFor(f, t);
  const key = (f.enemy ? 'kitsune-' : 'ronin-') + pose;
  const ctx = f.pic;
  // These are the feet in the source cells, independent of the length of the scarf or slash.
  let origin = f.enemy ? 100 : 99;
  const feet = f.enemy ? 128 : 122;
  if (pose === 'attack1' || pose === 'attack2') {
    if (f.enemy) origin += index >= 2 ? 12 : pose === 'attack2' ? 11 : -3;
    else if (pose === 'attack2' || index >= 4) origin += 12;
  }
  if (pose === 'death' && f.enemy) origin += R(31 * ease(0.12, 0.67, f.age));
  if (pose === 'guard') origin -= f.enemy ? 3 : 0;
  const push = f.state === 'hurt' || f.state === 'block' || f.state === 'recoil';
  const offset = push ? R(4 * (1 - ease(0.02, 0.2, f.age))) : 0;
  origin += offset;
  if (f.state === 'deflect') origin -= f.sign * f.direction * R(4 * ease(0, 0.09, f.age));
  const x = sx - origin,
    y = sy - feet;
  const [hx, hy, tx, ty] = bladePoints(f.enemy, pose, index);
  f.hand = [(hx - origin) * SCALE, (hy - feet) * SCALE];
  f.tip = [(tx - origin) * SCALE, (ty - feet) * SCALE];
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const arcs = assets[key + index];
  if (arcs) {
    const swing = f.state === 'recoil' ? arcs.stopped : f.style === 2 ? arcs.long : arcs.normal;
    ctx.drawImage(swing, x, y);
  } else ctx.drawImage(assets[key], index * cell, 0, cell, cell, x, y, cell, cell);
  if (f.flash > 0 || f.state === 'success' || f.state === 'deflect') {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = f.flash > 0 ? f.flash * 4 : 0.38 * (1 - ease(0, 0.32, f.age));
    ctx.fillStyle = f.flash > 0 ? '#fff4dc' : '#76ffff';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
  }
}
