import { S, step, rnd } from './drawing.js';
// Procedural stereo sound. Unlocked by the first gesture.
let paused = true,
  ac,
  mixBus,
  master,
  noiseBuf,
  muted = false,
  songBeat = 0,
  nextBeat = 0,
  windGain;
function soundInit(context, bus) {
  try {
    if (!ac) {
      ac = context;
      master = ac.createGain();
      master.gain.value = 0;
      let comp = ac.createDynamicsCompressor();
      comp.threshold.value = -13;
      comp.ratio.value = 7;
      mixBus = ac.createGain();
      mixBus.connect(comp);
      comp.connect(master);
      master.connect(bus || ac.destination);
      let delay = ac.createDelay();
      delay.delayTime.value = 0.169;
      let decay = ac.createGain();
      decay.gain.value = 0.17;
      let damp = ac.createBiquadFilter();
      damp.frequency.value = 3000;
      mixBus.connect(delay);
      delay.connect(damp);
      damp.connect(decay);
      decay.connect(delay);
      decay.connect(comp);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
      let data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = rnd(-1, 1);
      let wind = ac.createBufferSource(),
        filter = ac.createBiquadFilter();
      windGain = ac.createGain();
      wind.buffer = noiseBuf;
      wind.loop = true;
      filter.type = 'lowpass';
      filter.frequency.value = 365;
      windGain.gain.value = 0.041;
      wind.connect(filter);
      filter.connect(windGain);
      windGain.connect(mixBus);
      wind.start();
      nextBeat = ac.currentTime;
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  } catch {}
}
function amp(node, time, dur, power, up = 0.003) {
  let a = ac.createGain(),
    param = a.gain;
  param.setValueAtTime(0.00005, time);
  param.exponentialRampToValueAtTime(power, time + up);
  param.exponentialRampToValueAtTime(0.00005, time + dur);
  node.connect(a);
  a.connect(mixBus);
}
function tone(f0, f1, dur, power, type = 'sine', delay = 0, up = 0.003) {
  let osc = ac.createOscillator(),
    t = ac.currentTime + delay;
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
  amp(osc, t, dur, power, up);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
function noise(hz, end, dur, power, Q = 1, delay = 0, attack = 0.003) {
  let src = ac.createBufferSource(),
    t = ac.currentTime + delay,
    filter = ac.createBiquadFilter();
  src.buffer = noiseBuf;
  filter.type = 'bandpass';
  filter.Q.value = Q;
  filter.frequency.setValueAtTime(hz, t);
  filter.frequency.exponentialRampToValueAtTime(end, t + dur);
  src.connect(filter);
  amp(filter, t, dur, power, attack);
  src.start(t, rnd(0, 1));
  src.stop(t + dur + 0.02);
}
function chime(base, power, duration, delay = 0) {
  for (let [i, h] of [1, 1.47, 2.01, 2.83, 4.18, 6.21].entries())
    tone(h * base * 1.018, h * base, duration / (1 + i * 0.32), power / (1 + i * 0.65), 'sine', delay);
}
function pluck(hz, v, delay = 0) {
  tone(hz * 1.026, hz, 1.75, v, 'triangle', delay, 0.005);
  tone(hz * 2.008, hz * 2, 1.25, v * 0.28, 'sine', delay, 0.006);
  noise(920, 250, 0.095, 0.057, 1, delay);
  tone(hz * 3, hz * 2.99, 0.48, v * 0.13, 'sine', delay);
}
function drum(p = 0.31) {
  tone(141, 45, 0.4, p);
  noise(420, 105, 0.18, 0.13);
}
function sfx(what) {
  if (!ac || muted) return;
  let pitch = rnd(0.96, 1.08);
  switch (what) {
    case 'tell':
      chime(782, 0.071, 0.325);
      noise(1800, 4800, 0.165, 0.115, 2, 0, 0.063);
      break;
    case 'dash':
      noise(265, 2890, 0.197, 0.36, 0.85, 0, 0.042);
      tone(295, 57, 0.193, 0.18);
      break;
    case 'swing':
      noise(2370, 153, 0.239, 0.4, 0.66, 0, 0.048);
      noise(678, 4821, 0.14, 0.21, 0.83, 0, 0.03);
      break;
    case 'step':
      noise(584, 242, 0.121, 0.14);
      tone(149, 71, 0.078, 0.08);
      break;
    case 'parry':
      noise(559, 3562, 0.174, 0.159, 1, 0, 0.013);
      tone(1174, 1696, 0.14, 0.034, 'sine', 0.03);
      break;
    case 'clash':
      drum(0.2);
      noise(5280, 1400, 0.181, 0.43);
      chime(1116 * pitch, 0.153, 1);
      chime(1656 * pitch, 0.105, 0.46, 0.013);
      break;
    case 'deflect':
      drum(0.41);
      noise(3300, 820, 0.27, 0.42);
      chime(1397, 0.221, 1.66);
      chime(933, 0.121, 1.5, 0.018);
      noise(7901, 2956, 0.18, 0.23, 1.22, 0.032);
      break;
    case 'riposte':
      chime(621, 0.133, 0.82);
      tone(285, 38, 0.61, 0.21, 'triangle');
    case 'cut':
      noise(5200, 228, 0.24, 0.61, 0.68);
      noise(980, 76, 0.194, 0.61, 0.9, 0.025);
      tone(298, 43, 0.315, 0.49);
      tone(172, 51, 0.19, 0.15, 'triangle');
      break;
    case 'end':
      tone(132, 32, 1.38, 0.43);
      noise(632, 161, 0.859, 0.38, 0.5);
      chime(294, 0.165, 2.7);
      break;
    case 'start':
      pluck(587, 0.125);
      break;
    case 'win':
    case 'lost':
      (what === 'win' ? [293.66, 440, 587.3, 880] : [392, 293.66, 220, 146.83]).forEach((h, i) =>
        pluck(h, 0.13, i * 0.153)
      );
      break;
  }
}
function score(phase) {
  if (!ac || ac.state !== 'running' || muted || paused || phase === 'result' || phase === 'finish') return;
  if (ac.currentTime >= nextBeat) {
    let n = songBeat % 32,
      notes = [
        293.66, 0, 440, 0, 523.25, 440, 0, 0, 261.63, 0, 220, 0, 196, 0, 0, 0, 293.66, 0, 392, 440, 0, 587.33, 0, 440,
        392, 0, 293.66, 0, 220, 0, 0, 0,
      ];
    if (notes[n]) pluck(notes[n] * (songBeat % 64 >= 32 ? 0.5 : 1), 0.048);
    if (n % 8 === 0) {
      tone(n % 16 ? 65.41 : 73.41, n % 16 ? 65.41 : 73.41, 3.9, 0.081, 'sine', 0, 0.37);
      drum(0.11);
    }
    if (n % 4 === 3 && phase === 'fight') noise(320, 150, 0.25, 0.071);
    windGain.gain.setTargetAtTime(0.046 + S(n * 0.54) * 0.018, ac.currentTime, 0.6);
    songBeat++;
    nextBeat = ac.currentTime + 0.398;
  }
}
function soundGain() {
  if (master) master.gain.setTargetAtTime(muted || paused ? 0 : 0.41, ac.currentTime, 0.035);
}

export function audio(context, bus, active, enabled) {
  paused = !active;
  muted = !enabled;
  if (context && active && enabled) soundInit(context, bus);
  soundGain();
}
export { sfx, score };
