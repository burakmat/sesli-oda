// Kenney's CC0 foley and original tonal layers. Positions in duel.wav are in seconds.
const clips = {
  step1: [0.0, 0.2],
  step2: [0.22, 0.21],
  guard: [0.45, 0.25],
  turn: [0.72, 0.18],
  draw: [0.92, 0.32],
  swing: [1.26, 0.265],
  dash: [1.545, 0.29],
  cut: [1.855, 0.53],
  riposte: [2.405, 0.81],
  block: [3.235, 0.455],
  clash: [3.71, 0.77],
  deflect: [4.5, 1.32],
  end: [5.84, 1.65],
  drum: [7.51, 0.58],
  pluck: [8.11, 1.56],
};
let bank,
  ac,
  master,
  dry,
  room,
  active = false,
  beat = 0,
  next = 0;

export async function loadSounds() {
  try {
    const response = await fetch(new URL('./duel.wav', import.meta.url));
    if (!response.ok) throw new Error('Audio ' + response.status);
    const decoder = new OfflineAudioContext(1, 1, 24000);
    bank = await decoder.decodeAudioData(await response.arrayBuffer());
  } catch (err) {
    // Keep the duel playable if media is blocked or this browser lacks Web Audio.
    console.warn('Kızıl Yaprak', err);
  }
}

function connect(context, bus) {
  ac = context;
  master = ac.createGain();
  master.gain.value = 0;
  const limiter = ac.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.ratio.value = 6;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.16;
  dry = ac.createGain();
  dry
    .connect(limiter)
    .connect(master)
    .connect(bus || ac.destination);
  // Short, dark reflections on the bridge. Leave the room's voice bus alone.
  room = ac.createDelay(0.3);
  room.delayTime.value = 0.109;
  const damp = ac.createBiquadFilter(),
    send = ac.createGain();
  damp.frequency.value = 2850;
  send.gain.value = 0.19;
  room.connect(damp).connect(send);
  send.connect(room);
  send.connect(dry);
}
export function audio(context, bus, running, enabled) {
  if (context && running && enabled && context !== ac) connect(context, bus);
  const on = !!ac && running && enabled;
  if (on && ac.state === 'suspended') ac.resume().catch(() => {});
  if (on === active) return;
  active = on;
  if (!master) return;
  master.gain.setTargetAtTime(on ? 0.63 : 0, ac.currentTime, 0.012);
  if (on) next = ac.currentTime;
}
function play(name, level, rate, pan, delay = 0) {
  if (!bank) return;
  const [start, duration] = clips[name];
  const sample = ac.createBufferSource(),
    volume = ac.createGain();
  sample.buffer = bank;
  sample.playbackRate.value = rate;
  volume.gain.value = level;
  sample.connect(volume);
  let out = volume;
  if (pan && ac.createStereoPanner) {
    out = ac.createStereoPanner();
    out.pan.value = pan;
    volume.connect(out);
  }
  out.connect(dry);
  if (name !== 'step1' && name !== 'step2') out.connect(room);
  sample.start(ac.currentTime + delay, start, duration);
}
const levels = {
  guard: 0.33,
  turn: 0.4,
  swing: 0.51,
  dash: 0.57,
  block: 0.67,
  clash: 0.71,
  deflect: 0.78,
  cut: 0.84,
  riposte: 0.86,
  end: 0.49,
  step1: 0.15,
  step2: 0.15,
};
export function sfx(name, pan = 0, direction = 0) {
  if (!active || ac.state !== 'running') return;
  if (name === 'tell') {
    // A low/high pair matches the left/right glyph even on a mono speaker.
    play('draw', 0.35, direction < 0 ? 0.91 : 1.13, pan);
    play('pluck', 0.19, direction < 0 ? 1.5 : 2.25, 0.38 * direction);
    return;
  }
  if (name === 'miss') {
    play('cut', 0.79, 0.95, pan);
    play('guard', 0.43, 0.58, pan, 0.028);
    return;
  }
  if (name === 'start') {
    play('drum', 0.42, 1, 0);
    play('pluck', 0.14, 2, 0, 0.09);
    return;
  }
  play(name, levels[name], 0.966 + Math.random() * 0.068, pan);
}
const melody = [
  1, 0, 1.5, 2, 0, 0, 1.125, 0, 0.75, 0, 0, 1, 1.2, 0, 0, 0, 1.5, 0, 1.2, 0, 1, 0, 0.75, 0, 0.667, 0, 1, 0, 0.75, 0,
  0, 0,
];
export function score() {
  if (!active || ac.state !== 'running' || ac.currentTime < next) return;
  const n = beat++ % melody.length;
  if (melody[n]) play('pluck', 0.082, melody[n], n < 16 ? -0.25 : 0.25);
  if (n % 4 === 0) play('drum', n % 8 ? 0.088 : 0.135, n % 8 ? 1.18 : 0.88, 0.08);
  next = ac.currentTime + 0.365;
}
