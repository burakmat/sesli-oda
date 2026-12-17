// Uploaded video files: the browser sends the file in chunks over HTTP (Cloudflare accepts at most 100 MB per
// request), the server writes them into VIDEO_DIR, and the room player plays them like X videos (<video> element).
// Completed uploads stay until explicitly deleted. Reject new uploads when the quota is full.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { spawn } = require('child_process');
const videoscan = require('./videoscan');

const DIR = process.env.VIDEO_DIR || path.join(__dirname, 'data', 'videos');
const TOTAL_BYTES = (Number(process.env.VIDEO_TOTAL_GB) || 10) * 1024 ** 3;
const MAX_BYTES = Math.min((Number(process.env.VIDEO_MAX_MB) || 4096) * 1024 * 1024, TOTAL_BYTES);
// The disk is shared with other services: an upload is refused if it would leave less than this free.
const DISK_RESERVE = (Number(process.env.VIDEO_DISK_RESERVE_GB) || 1) * 1024 ** 3;
const CHUNK = 8 * 1024 * 1024;
const STALE_UPLOAD = 10 * 60 * 1000; // an upload with no chunk for this long is dropped
const THUMB_MAX_BYTES = 200 * 1024;
// Text subtitle tracks inside an upload (SRT, ASS, MP4 timed text) are converted to WebVTT next to the video; each
// viewer picks a track (or none) and styles it in the browser. Picture subtitles (Blu-ray PGS, DVD) are not text and
// are left out.
const SUBS_MAX = 8;
const SUB_MAX_BYTES = 2 * 1024 * 1024;
const TEXT_SUBS = new Set(['subrip', 'ass', 'ssa', 'mov_text', 'webvtt', 'text']);
const LANG_CODES = { tur: 'tr', tr: 'tr', turkish: 'tr', eng: 'en', en: 'en', english: 'en' };
const LANG_NAMES = { tr: 'Türkçe', en: 'English' };
const SUB_EXT_RE = /^sub[0-7]$/;
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FFPROBE = process.env.FFPROBE || 'ffprobe';

const isMp4 = (b) => b.subarray(4, 8).toString('latin1') === 'ftyp';
const isEbml = (b) => b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
// Accepted upload types -> [magic check, type the file is served as, container kind for videoscan]. QuickTime and
// Matroska are served under the mp4/webm types, which lets Chromium play the common H.264/VP9 contents.
const TYPES = {
  'video/mp4': [isMp4, 'video/mp4', 'mp4'],
  'video/quicktime': [isMp4, 'video/mp4', 'mp4'],
  'video/x-m4v': [isMp4, 'video/mp4', 'mp4'],
  'video/webm': [isEbml, 'video/webm', 'ebml'],
  'video/x-matroska': [isEbml, 'video/webm', 'ebml'],
};
// VIDEO_SCAN=off skips the inspection (videoscan.js); only for a machine without ffmpeg during development.
const SCAN = process.env.VIDEO_SCAN !== 'off';

const ID_RE = /^[0-9a-f-]{36}$/;
const files = new Map(); // id -> { id, title, size, type, createdAt, thumb, room, by, byKey }
let onChange = () => {}; // (room) => void: a room's uploaded-video list changed
let onTranscoded = () => {}; // (id) => void: a video's sources, thumbnail or subtitles changed (background work)
const uploads = new Map(); // id -> { id, token, owner, size, type, title, received: Set, fd, touched }
// Keep bytes reserved across asynchronous file creation, inspection and metadata writes.
const reservations = new Map(); // id -> size
let unindexedBytes = 0;
let enabled = false;

const filePath = (id, ext) => path.join(DIR, `${id}.${ext}`);
const usedBytes = () =>
  [...files.values()].reduce((sum, f) => sum + f.size + (f.variants || []).reduce((n, v) => n + (v.size || 0), 0), 0) + [...uploads.values()].reduce((sum, u) => sum + u.size, 0) +
  [...reservations.values()].reduce((sum, n) => sum + n, unindexedBytes);
const chunkCount = (size) => Math.ceil(size / CHUNK);

async function removeFile(id) {
  const room = files.get(id)?.room;
  files.delete(id);
  if (room) onChange(room);
  if (job?.id === id) job.child?.kill('SIGKILL');
  const exts = ['vid', 'mp4', 'full', 'jpg', 'json', 'jsonpart', 'low', 'v720', 'v480', 'mp4part', 'fullpart', 'v720part', 'v480part', 'lowpart',
    ...Array.from({ length: SUBS_MAX }, (_, n) => `sub${n}`)];
  await Promise.all(exts.map((ext) => fsp.rm(filePath(id, ext), { force: true })));
}

// Önce geçici dosyaya yazılıp yerine taşınır: okuyan (ya da yarıda kesilen yazma) hiçbir zaman yarım JSON görmez.
async function saveMeta(meta) {
  const tmp = filePath(meta.id, 'jsonpart');
  await fsp.writeFile(tmp, JSON.stringify({ ...meta, prevMain: undefined }));
  await fsp.rename(tmp, filePath(meta.id, 'json'));
}

// Runs a program; resolves { code, out }. code is null when it could not start (e.g. ffmpeg missing).
function run(cmd, args, onSpawn) {
  return new Promise((resolve) => {
    let out = '';
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out = (out + d).slice(-4000)));
    child.on('error', () => resolve({ code: null, out }));
    child.on('close', (code) => resolve({ code, out }));
    onSpawn?.(child);
  });
}

// ---------- Background work on each upload (one file at a time) ----------
// 1. subtitles: text tracks -> WebVTT (meta.subs);
// 2. playable main file (meta.norm): browsers cannot play E-AC3/AC3/DTS/TrueHD audio and play H.264/HEVC only from
//    MP4, so such files are rewritten as MP4 with the video copied as is and the audio converted to AAC stereo. The
//    original is then removed (meta.main = 'mp4');
// 3. thumbnail from a frame when the browser could not draw one (meta.thumb);
// 5. one format for everyone (meta.full): video that not every device decodes (HEVC, AV1, 10-bit H.264, MPEG-4) is
//    re-encoded as H.264 8-bit at most 1080p (CRF 21, at most 4.5 Mbps) and replaces the main file. Measured on a
//    1080p HEVC 10-bit film: 1.76x real time on the server, 1.26 Mbps, smaller than the 1.7 Mbps HEVC original. Some
//    browsers claim HEVC support and then never play a frame; after this step nobody depends on it.
// 4. smaller copies for slow connections and devices that cannot decode the original (meta.ladder): H.264/AAC
//    480p (at most 0.8 Mbps) for any video above ~1 Mbps or in a codec not every device plays (HEVC, AV1, VP9,
//    10-bit), and 720p (at most 1.8 Mbps) only when the original is well above that (> 2.2 Mbps): for a film that is
//    already ~1.7 Mbps a 720p copy would cost as much as the original (disk, hours of CPU) and save nothing. Made in
//    one ffmpeg pass; the player picks by its quality setting and its connection.
const PLAYABLE_AUDIO = new Set(['aac', 'mp3', 'opus', 'vorbis', 'flac']);
const RUNGS = [
  { name: 'v720', height: 720, maxrate: 1800000, crf: 23, audio: 128 },
  { name: 'v480', height: 480, maxrate: 800000, crf: 24, audio: 96 },
];
const VARIANT_RE = /^(v720|v480|low)$/; // "low": the single 720p copy of earlier versions
const NATIVE_VIDEO = new Set(['h264', 'vp8', 'vp9']); // every current browser decodes these (8-bit)
const FULL = { height: 1080, crf: 21, maxrate: 4500000 };
const workQueue = [];
let job = null; // { id, child }

const mainPath = (meta) => filePath(meta.id, meta.main || 'vid');
const MAIN_EXTS = ['vid', 'mp4', 'full'];
// When the main file is replaced, the old one is still served for a while: players switch to the new address on the
// next update, but a request may already be on its way.
const RETIRE_AFTER = 10 * 60 * 1000;
function retireMain(meta, old) {
  if (old === meta.main) return;
  meta.prevMain = { ext: old, until: Date.now() + RETIRE_AFTER };
  setTimeout(() => {
    if (meta.prevMain?.ext === old) delete meta.prevMain;
    if (files.get(meta.id) !== meta || meta.main !== old) fsp.rm(filePath(meta.id, old), { force: true }).catch(() => {});
  }, RETIRE_AFTER).unref();
}

// ffmpeg at low priority (other services on the machine come first); the running one is killed if its file is removed.
// At most ~3 cores of the machine (decoder 2 threads, filters 1, each encoder 1): the site, the tunnel and other
// services stay responsive while a film is processed (measured: load 10 on 4 cores with ffmpeg's defaults).
function ff(args) {
  return run(FFMPEG, ['-nostdin', '-v', 'error', '-y', '-threads', '2', '-filter_threads', '1', ...args], (child) => {
    if (job) job.child = child;
    try {
      os.setPriority(child.pid, 19);
    } catch {}
  });
}

async function probe(file) {
  const { code, out } = await run(FFPROBE, ['-v', 'error', '-show_entries',
    'format=bit_rate,duration:stream=index,codec_type,codec_name,width,height,pix_fmt:stream_disposition=default,attached_pic', '-of', 'json', file]);
  if (code === null) return { missing: true };
  try {
    const j = JSON.parse(out);
    const streams = j.streams || [];
    const video = streams.find((st) => st.codec_type === 'video' && !st.disposition?.attached_pic);
    const audios = streams.filter((st) => st.codec_type === 'audio');
    const audio = audios.find((st) => st.disposition?.default) || audios[0] || null;
    return {
      bitrate: Number(j.format.bit_rate) || 0,
      duration: Number(j.format.duration) || 0,
      width: video?.width || 0,
      height: video?.height || 0,
      // "-10": 10-bit (no browser plays 10-bit H.264; 10-bit HEVC needs Main10 support)
      codec: video ? video.codec_name + (/10/.test(video.pix_fmt || '') ? '-10' : '') : '',
      audio,
    };
  } catch {
    return null;
  }
}

async function freeBytes() {
  const st = await fsp.statfs(DIR).catch(() => null);
  return st ? st.bavail * st.bsize : Infinity;
}
const roomFor = async (bytes) => usedBytes() + bytes <= TOTAL_BYTES && (await freeBytes()) - bytes >= DISK_RESERVE;

function ensureWork(id) {
  const meta = files.get(id);
  if (!meta || (meta.subs && meta.norm && meta.thumbTried && meta.ladder && meta.full)) return;
  if (workQueue.includes(id) || job?.id === id) return;
  workQueue.push(id);
  pumpWork();
}

async function pumpWork() {
  if (job || !workQueue.length) return;
  const id = workQueue.shift();
  const meta = files.get(id);
  if (!meta) return pumpWork();
  job = { id, child: null };
  const alive = () => files.get(id) === meta;
  try {
    if (!meta.subs) await extractSubs(id, meta);
    if (alive() && !meta.norm) await normalize(id, meta);
    if (alive() && !meta.thumbTried) await makeThumb(id, meta);
    if (alive() && !meta.ladder) await ladder(id, meta);
    if (alive() && !meta.full) await convert(id, meta);
  } catch (err) {
    console.warn('video işleme', id, err.message);
  } finally {
    job = null;
    pumpWork();
  }
}

async function normalize(id, meta) {
  const info = await probe(mainPath(meta));
  if (!info || info.missing) return; // no ffprobe here: left as it is, tried again on the next start
  Object.assign(meta, { bitrate: info.bitrate, vcodec: info.codec, height: Math.min(info.width, info.height) || 0 });
  const audioOk = !info.audio || PLAYABLE_AUDIO.has(info.audio.codec_name);
  const mkvH26x = meta.type === 'video/webm' && /^(h264|hevc|mpeg4)/.test(info.codec);
  if (audioOk && !mkvH26x) {
    meta.norm = true;
    return saveMeta(meta);
  }
  if (!(await roomFor(meta.size))) return; // tried again on the next start
  const started = Date.now();
  const res = await ff(['-i', mainPath(meta), '-map', '0:v:0', ...(info.audio ? ['-map', `0:${info.audio.index}`] : []),
    '-c:v', 'copy', ...(info.codec.startsWith('hevc') ? ['-tag:v', 'hvc1'] : []),
    ...(audioOk ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k', '-ac', '2']),
    '-sn', '-dn', '-map_chapters', '-1', '-movflags', '+faststart', '-f', 'mp4', filePath(id, 'mp4part')]);
  if (files.get(id) !== meta) return fsp.rm(filePath(id, 'mp4part'), { force: true });
  if (res.code !== 0) {
    console.warn('video dönüştürme', id, res.code, res.out.slice(-300));
    await fsp.rm(filePath(id, 'mp4part'), { force: true });
    meta.norm = true; // the original stays; not tried again
    return saveMeta(meta);
  }
  await fsp.rename(filePath(id, 'mp4part'), filePath(id, 'mp4'));
  const old = meta.main || 'vid';
  const { size } = await fsp.stat(filePath(id, 'mp4'));
  Object.assign(meta, { main: 'mp4', type: 'video/mp4', size, norm: true, bitrate: Math.round((size * 8) / Math.max(info.duration, 1)) });
  await saveMeta(meta);
  retireMain(meta, old);
  console.log('video oynatılabilir yapıldı', id, `ses=${info.audio?.codec_name}`, `${Math.round((Date.now() - started) / 1000)} sn`);
  onTranscoded(id);
}

async function makeThumb(id, meta) {
  meta.thumbTried = true;
  if (!meta.thumb) {
    const info = await probe(mainPath(meta));
    const at = info?.duration > 20 ? Math.min(info.duration * 0.1, 300) : 1;
    const res = await ff(['-ss', String(at), '-i', mainPath(meta), '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '6', '-f', 'mjpeg', filePath(id, 'jpg')]);
    const size = res.code === 0 ? await fsp.stat(filePath(id, 'jpg')).then((x) => x.size, () => 0) : 0;
    if (size > 0 && size <= THUMB_MAX_BYTES) meta.thumb = true;
    else await fsp.rm(filePath(id, 'jpg'), { force: true });
  }
  await saveMeta(meta);
  if (meta.thumb) {
    if (meta.room) onChange(meta.room);
    onTranscoded(id);
  }
}

async function convert(id, meta) {
  const info = await probe(mainPath(meta));
  if (!info || info.missing) return;
  if (NATIVE_VIDEO.has(info.codec)) {
    meta.full = true;
    return saveMeta(meta);
  }
  // H.264 needs roughly 1.5x the bit rate of HEVC/AV1 for the same picture (measured film: 1.71 -> 1.26 Mbps, so this
  // is generous); the cap is the worst case. A watchdog stops the job if the disk still runs low.
  const estimate = Math.ceil((info.duration * (Math.min(FULL.maxrate, (info.bitrate || FULL.maxrate) * 1.5) + 192000)) / 8);
  if (!(await roomFor(estimate))) return; // tried again on the next start
  const audioOk = !info.audio || PLAYABLE_AUDIO.has(info.audio.codec_name);
  const started = Date.now();
  let lowDisk = false;
  const watch = setInterval(async () => {
    if ((await freeBytes()) < DISK_RESERVE / 2 && job?.child) {
      lowDisk = true;
      job.child.kill('SIGKILL');
    }
  }, 30000);
  const res = await ff(['-i', mainPath(meta), '-map', '0:v:0', ...(info.audio ? ['-map', `0:${info.audio.index}`] : []),
    '-vf', `${scaleTo(FULL.height)},format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(FULL.crf),
    '-maxrate', `${FULL.maxrate / 1000}k`, '-bufsize', `${(2 * FULL.maxrate) / 1000}k`, '-threads', '2',
    ...(audioOk ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k', '-ac', '2']),
    '-sn', '-dn', '-map_chapters', '-1', '-movflags', '+faststart', '-f', 'mp4', filePath(id, 'fullpart')]);
  clearInterval(watch);
  if (files.get(id) !== meta) return fsp.rm(filePath(id, 'fullpart'), { force: true });
  if (res.code !== 0) {
    console.warn('video H.264 çevirme', id, lowDisk ? 'disk doldu, durduruldu' : res.code, res.out.slice(-300));
    await fsp.rm(filePath(id, 'fullpart'), { force: true });
    meta.full = true; // the original stays; not tried again
    return saveMeta(meta);
  }
  await fsp.rename(filePath(id, 'fullpart'), filePath(id, 'full'));
  const old = meta.main || 'vid';
  const { size } = await fsp.stat(filePath(id, 'full'));
  const short = Math.min(info.width, info.height);
  Object.assign(meta, { main: 'full', type: 'video/mp4', size, vcodec: 'h264', full: true,
    height: Math.min(short, FULL.height), bitrate: Math.round((size * 8) / Math.max(info.duration, 1)) });
  await saveMeta(meta);
  retireMain(meta, old);
  console.log('video H.264 yapıldı', id, `eski=${info.codec}`, `${Math.round(meta.bitrate / 1000)}k`, `${Math.round((Date.now() - started) / 60000)} dk`);
  onTranscoded(id);
}

// Landscape: height at most h; portrait: width at most h. Never upscaled; even sizes for x264.
const scaleTo = (h) =>
  `scale='trunc(if(gt(iw,ih),iw*min(1,${h}/ih),min(iw,${h}))/2)*2':'trunc(if(gt(iw,ih),min(ih,${h}),ih*min(1,${h}/iw))/2)*2'`;

async function ladder(id, meta) {
  const info = await probe(mainPath(meta));
  if (!info || info.missing) return;
  const short = Math.min(info.width, info.height);
  const compat = info.codec !== 'h264'; // HEVC/AV1/VP9/10-bit: an H.264 copy plays everywhere
  let rungs = RUNGS.filter((r) =>
    r.height === 720 ? short > 480 && info.bitrate > 2200000 : short > 480 || info.bitrate > 1100000 || compat);
  const estimate = (list) => Math.ceil((info.duration * list.reduce((sum, r) => sum + r.maxrate + r.audio * 1000, 0)) / 8);
  if (rungs.length > 1 && !(await roomFor(estimate(rungs)))) rungs = rungs.slice(-1); // only 480p fits
  if (!rungs.length) {
    meta.ladder = true;
    return saveMeta(meta);
  }
  if (!(await roomFor(estimate(rungs)))) return; // tried again on the next start
  const started = Date.now();
  const split = rungs.length > 1 ? `[0:v:0]split=${rungs.length}${rungs.map((_, i) => `[s${i}]`).join('')};` : '';
  const graph = split + rungs.map((r, i) => `${rungs.length > 1 ? `[s${i}]` : '[0:v:0]'}${scaleTo(r.height)},format=yuv420p[o${i}]`).join(';');
  const args = ['-i', mainPath(meta), '-filter_complex', graph];
  const audioMap = info.audio ? ['-map', `0:${info.audio.index}`] : [];
  rungs.forEach((r, i) => args.push('-map', `[o${i}]`, ...audioMap, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(r.crf),
    '-maxrate', `${r.maxrate / 1000}k`, '-bufsize', `${(2 * r.maxrate) / 1000}k`, '-threads', '1',
    '-c:a', 'aac', '-b:a', `${r.audio}k`, '-ac', '2', '-sn', '-dn', '-map_chapters', '-1', '-movflags', '+faststart', '-f', 'mp4', filePath(id, `${r.name}part`)));
  const res = await ff(args);
  const cleanup = () => Promise.all(rungs.map((r) => fsp.rm(filePath(id, `${r.name}part`), { force: true })));
  if (files.get(id) !== meta) return cleanup();
  if (res.code !== 0) {
    console.warn('video küçültme', id, res.code, res.out.slice(-300));
    await cleanup();
    meta.ladder = true;
    return saveMeta(meta);
  }
  const variants = [];
  for (const r of rungs) {
    await fsp.rename(filePath(id, `${r.name}part`), filePath(id, r.name));
    const { size } = await fsp.stat(filePath(id, r.name));
    variants.push({ name: r.name, height: Math.min(r.height, short), size, bitrate: Math.round((size * 8) / Math.max(info.duration, 1)) });
  }
  Object.assign(meta, { variants, ladder: true });
  await saveMeta(meta);
  console.log('video kopyaları hazır', id, variants.map((v) => `${v.name}:${Math.round(v.bitrate / 1000)}k`).join(' '), `${Math.round((Date.now() - started) / 60000)} dk`);
  onTranscoded(id);
}

// "tur"/"eng" tags -> tr/en; other ISO codes are kept as they are; anything else is dropped.
function subLang(tag) {
  const t = String(tag || '').toLowerCase();
  return LANG_CODES[t] || (/^[a-z]{2,3}$/.test(t) && t !== 'und' ? t : '');
}

function subLabel(stream, lang, n) {
  const title = String(stream.tags?.title || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (title) return title;
  return LANG_NAMES[lang] || (lang ? lang.toUpperCase() : `Altyazı ${n + 1}`);
}

async function extractSubs(id, meta) {
  const src = mainPath(meta);
  const { code, out } = await run(FFPROBE, ['-v', 'error', '-select_streams', 's', '-show_entries',
    'stream=index,codec_name:stream_tags=language,title', '-of', 'json', src]);
  if (code === null) return; // no ffprobe here
  let streams = [];
  try {
    streams = JSON.parse(out).streams || [];
  } catch {}
  const text = streams.filter((st) => TEXT_SUBS.has(st.codec_name) && Number.isInteger(st.index)).slice(0, SUBS_MAX);
  const subs = [];
  if (text.length) {
    const args = ['-i', src];
    text.forEach((st, n) => args.push('-map', `0:${st.index}`, '-c:s', 'webvtt', '-f', 'webvtt', filePath(id, `sub${n}`)));
    const res = await ff(args);
    if (files.get(id) !== meta) return;
    if (res.code !== 0) console.warn('altyazı', id, res.code, res.out.slice(-300));
    else {
      for (const [n, st] of text.entries()) {
        const size = await fsp.stat(filePath(id, `sub${n}`)).then((x) => x.size, () => 0);
        if (size > 10 && size <= SUB_MAX_BYTES) {
          const lang = subLang(st.tags?.language);
          subs.push({ n, lang, label: subLabel(st, lang, n) });
        } else {
          await fsp.rm(filePath(id, `sub${n}`), { force: true });
        }
      }
    }
  }
  if (files.get(id) !== meta) return;
  meta.subs = subs;
  await saveMeta(meta);
  if (subs.length) onTranscoded(id);
}


async function init() {
  try {
    await fsp.mkdir(DIR, { recursive: true });
    const probe = filePath('probe', 'tmp');
    await fsp.writeFile(probe, '');
    await fsp.rm(probe);
  } catch (err) {
    console.warn('video yükleme kapalı:', DIR, err.code || err.message);
    return;
  }
  // Uploads are inspected with ffprobe/ffmpeg before anyone can play them; without those tools uploads stay off.
  if (SCAN && !(await videoscan.available())) {
    console.warn('video yükleme kapalı: ffmpeg/ffprobe yok (inceleme yapılamaz)');
    return;
  }
  enabled = true;
  for (const name of await fsp.readdir(DIR)) {
    const [id, ext] = name.split('.');
    if (!ID_RE.test(id)) continue;
    if (/part$/.test(ext || '')) {
      await fsp.rm(path.join(DIR, name), { force: true });
      continue;
    }
    if (ext !== 'json') continue;
    try {
      const meta = JSON.parse(await fsp.readFile(path.join(DIR, name), 'utf8'));
      meta.id = id;
      const { size } = await fsp.stat(mainPath(meta));
      if (size !== meta.size) throw new Error('size');
      // Earlier versions: one 720p copy ("low"), or a note that none was needed under the old rule.
      if (meta.low) Object.assign(meta, { ladder: true, variants: [{ name: 'low', height: 720, size: meta.lowSize || 0, bitrate: meta.lowBitrate || 2500000 }] });
      for (const k of ['low', 'lowSkip', 'lowSize', 'lowBitrate', 'prevMain']) delete meta[k];
      // A replaced main file left behind by a restart during its grace time.
      for (const ext of MAIN_EXTS) if (ext !== (meta.main || 'vid')) await fsp.rm(filePath(id, ext), { force: true });
      if (Array.isArray(meta.variants)) {
        const ok = await Promise.all(meta.variants.map((v) => fsp.stat(filePath(id, v.name)).then(() => true, () => false)));
        meta.variants = meta.variants.filter((v, i) => ok[i] && VARIANT_RE.test(v.name));
      }
      if (Array.isArray(meta.subs)) {
        const ok = await Promise.all(meta.subs.map((sub) => fsp.stat(filePath(id, `sub${sub.n}`)).then(() => true, () => false)));
        meta.subs = meta.subs.filter((_, i) => ok[i]);
      } else delete meta.subs;
      files.set(id, { ...meta, id });
    } catch {
      console.warn('Video bilgisi okunamadı, dosyalar korundu', id);
    }
  }
  // Missing/corrupt metadata must not destroy a completed upload on restart.
  unindexedBytes = 0;
  for (const name of await fsp.readdir(DIR)) {
    const id = name.split('.')[0];
    if (!files.has(id)) unindexedBytes += (await fsp.stat(path.join(DIR, name))).size;
  }
  console.log(`Video klasörü: ${DIR} (${files.size} dosya)`);
  for (const id of files.keys()) ensureWork(id);
}

// Only abandoned partial uploads expire.
async function sweep() {
  const now = Date.now();
  for (const u of [...uploads.values()]) if (now - u.touched > STALE_UPLOAD) await abort(u.id);
}

async function begin({ owner, name, size, type }) {
  if (!enabled) return { error: 'Sunucuda video yükleme açık değil.' };
  if (!TYPES[type]) return { error: 'Bu dosya türü desteklenmiyor (mp4, mov, webm, mkv).' };
  if (!Number.isInteger(size) || size <= 0) return { error: 'Dosya okunamadı.' };
  if (size > MAX_BYTES) return { error: `Dosya çok büyük; en fazla ${Math.round(MAX_BYTES / 1024 ** 3 * 10) / 10} GB.` };
  if ([...uploads.values()].some((u) => u.owner === owner)) return { error: 'Önceki yüklemen hâlâ sürüyor.' };
  if (usedBytes() + size > TOTAL_BYTES) return { error: 'Video kotasında bu dosya için yeterli yer yok. Mevcut videolar korundu.' };
  const id = crypto.randomUUID();
  reservations.set(id, size);
  try {
    if ((await freeBytes()) - size < DISK_RESERVE) return { error: 'Sunucuda yer kalmadı; biraz sonra tekrar dene.' };
    return await openUpload(id, owner, name, size, type);
  } finally {
    reservations.delete(id);
  }
}

async function openUpload(id, owner, name, size, type) {
  const token = crypto.randomBytes(24).toString('hex');
  const title = String(name || '').replace(/\.[^.]{1,5}$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Video';
  let fd;
  try {
    fd = await fsp.open(filePath(id, 'part'), 'w+');
    await fd.truncate(size);
  } catch (err) {
    await fd?.close().catch(() => {});
    await fsp.rm(filePath(id, 'part'), { force: true });
    console.warn('video', err.message);
    return { error: 'Sunucuda yer kalmadı; biraz sonra tekrar dene.' };
  }
  uploads.set(id, { id, token, owner, size, type, title, received: new Set(), fd, touched: Date.now() });
  return { id, token, chunk: CHUNK };
}

// Express handler: PUT /video-upload/:id/:index, header x-upload-token, body = raw chunk bytes.
function chunkHandler(req, res) {
  const up = uploads.get(req.params.id);
  const index = Number(req.params.index);
  if (!up || req.get('x-upload-token') !== up.token) return res.status(404).end();
  if (!Number.isInteger(index) || index < 0 || index >= chunkCount(up.size)) return res.status(400).end();
  const expected = Math.min(CHUNK, up.size - index * CHUNK);
  const parts = [];
  let length = 0;
  let failed = false;
  req.on('data', (data) => {
    if (failed) return;
    length += data.length;
    if (length > expected) {
      failed = true;
      res.status(413).end();
      req.destroy();
      return;
    }
    parts.push(data);
  });
  req.on('end', async () => {
    if (failed) return;
    if (length !== expected || uploads.get(up.id) !== up) return res.status(400).end();
    try {
      await up.fd.write(Buffer.concat(parts, length), 0, length, index * CHUNK);
      up.received.add(index);
      up.touched = Date.now();
      res.status(204).end();
    } catch (err) {
      console.warn('video parça', err.message);
      res.status(500).end();
    }
  });
}

// thumb: small JPEG (Buffer) the browser drew from a frame; optional. room/by/byKey: where and by whom it was
// uploaded (the room keeps a list of its uploads).
async function finish({ id, token, owner, thumb, room, by, byKey }) {
  const up = uploads.get(id);
  if (!up || up.token !== token || up.owner !== owner) return { error: 'Yükleme bulunamadı.' };
  if (up.received.size !== chunkCount(up.size)) return { error: 'Dosyanın bir kısmı eksik geldi, tekrar dene.' };
  uploads.delete(id);
  reservations.set(id, up.size);
  try {
    return await saveUpload(up, thumb, room, by, byKey);
  } finally {
    reservations.delete(id);
  }
}

async function saveUpload(up, thumb, room, by, byKey) {
  const { id, owner } = up;
  const head = Buffer.alloc(16);
  try {
    await up.fd.read(head, 0, 16, 0);
    await up.fd.close();
  } catch {
    await fsp.rm(filePath(id, 'part'), { force: true });
    return { error: 'Dosya kaydedilemedi.' };
  }
  const [check, servedType, kind] = TYPES[up.type];
  if (!check(head)) {
    await fsp.rm(filePath(id, 'part'), { force: true });
    return { error: 'Bu dosya bir video gibi görünmüyor.' };
  }
  if (SCAN) {
    const reason = await videoscan.check(filePath(id, 'part'), kind);
    if (reason) {
      console.warn('video reddedildi', id, `owner=${owner}`, `room=${room}`, `by=${by}`, `size=${up.size}`, reason);
      await fsp.rm(filePath(id, 'part'), { force: true });
      return { error: 'Dosya güvenlik denetiminden geçmedi; bozuk ya da içine başka veri eklenmiş olabilir.' };
    }
  }
  const hasThumb = Buffer.isBuffer(thumb) && thumb.length <= THUMB_MAX_BYTES && thumb[0] === 0xff && thumb[1] === 0xd8;
  const meta = { id, title: up.title, size: up.size, type: servedType, createdAt: Date.now(), thumb: hasThumb, room, by, byKey };
  try {
    await fsp.rename(filePath(id, 'part'), filePath(id, 'vid'));
    if (hasThumb) await fsp.writeFile(filePath(id, 'jpg'), thumb);
    await fsp.writeFile(filePath(id, 'json'), JSON.stringify(meta));
  } catch (err) {
    console.warn('video', err.message);
    await removeFile(id);
    await fsp.rm(filePath(id, 'part'), { force: true });
    return { error: 'Dosya kaydedilemedi.' };
  }
  reservations.delete(id);
  files.set(id, meta);
  if (room) onChange(room);
  ensureWork(id);
  return { meta };
}

// owner: when given, only that socket's upload is dropped.
async function abort(id, owner) {
  const up = uploads.get(id);
  if (!up || (owner && up.owner !== owner)) return;
  uploads.delete(id);
  await up.fd.close().catch(() => {});
  await fsp.rm(filePath(id, 'part'), { force: true });
}

const abortOwner = (owner) => Promise.all([...uploads.values()].filter((u) => u.owner === owner).map((u) => abort(u.id)));

// Express handler: GET /video-file/:name where name is "<id>" (video) or "<id>.jpg" (thumbnail). Range requests
// are handled by sendFile so the player can seek.
function serveHandler(req, res) {
  const [id, ext] = req.params.name.split('.');
  const meta = files.get(id);
  const sub = ext && SUB_EXT_RE.test(ext) && meta?.subs?.some((x) => `sub${x.n}` === ext);
  const variant = ext && VARIANT_RE.test(ext) && meta?.variants?.some((v) => v.name === ext);
  const retired = meta?.prevMain && ext === meta.prevMain.ext && Date.now() < meta.prevMain.until;
  const main = !ext || (ext !== 'vid' && ext === meta?.main) || retired;
  if (!meta || !(main || (ext === 'jpg' && meta.thumb) || variant || sub)) return res.status(404).end();
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=86400' });
  res.type(ext === 'jpg' ? 'image/jpeg' : variant ? 'video/mp4' : sub ? 'text/vtt; charset=utf-8' : meta.type);
  // Relative to root: an absolute path with a dotted folder (e.g. ~/.t3/...) would be refused as a dotfile.
  const file = path.basename(retired ? filePath(id, ext) : main ? mainPath(meta) : filePath(id, ext));
  res.sendFile(file, { root: DIR, cacheControl: false, lastModified: false }, (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
}

// Fields the room item needs.
function item(id) {
  const meta = files.get(id);
  if (!meta) return null;
  return {
    title: meta.title,
    thumb: meta.thumb ? `/video-file/${id}.jpg` : null,
    // Low to high; the player picks by its quality setting, its connection and what it can decode (codec).
    // The main file's URL changes when it is rewritten as MP4, so players switch to it.
    sources: [
      ...(meta.variants || []).map((v) => ({ url: `/video-file/${id}.${v.name}`, bitrate: v.bitrate, height: v.height, codec: 'h264' })),
      {
        url: meta.main && meta.main !== 'vid' ? `/video-file/${id}.${meta.main}` : `/video-file/${id}`,
        bitrate: meta.variants?.length ? meta.bitrate || 1e9 : 0,
        height: meta.height || 0,
        codec: meta.vcodec || '',
        main: true, // the uploaded video itself (or its playable conversion); the others are smaller copies
      },
    ].sort((a, b) => a.bitrate - b.bitrate),
    // Text subtitle tracks (WebVTT); each viewer picks one in the browser.
    subtitles: (meta.subs || []).map((x) => ({ url: `/video-file/${id}.sub${x.n}`, lang: x.lang, label: x.label })),
  };
}

// A room's uploads, newest first.
function list(room) {
  return [...files.values()]
    .filter((f) => f.room === room || !f.room) // without a room: uploaded before rooms were recorded
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((f) => ({
      id: f.id,
      title: f.title,
      thumb: f.thumb ? `/video-file/${f.id}.jpg` : null,
      by: f.by || null,
      size: f.size,
      createdAt: f.createdAt,
      expiresAt: null, // compatibility with earlier clients
    }));
}

// The uploader or an admin may delete an upload; inUse files cannot be deleted.
async function remove(id, { key, admin }, inUse) {
  const meta = files.get(id);
  if (!meta) return { error: 'Video bulunamadı.' };
  if (!admin && (!meta.byKey || meta.byKey !== key)) return { error: 'Bu videoyu yalnız yükleyen silebilir.' };
  if (inUse.has(id)) return { error: 'Çalan ya da sıradaki video silinemez.' };
  await removeFile(id);
  return {};
}

module.exports = {
  list,
  remove,
  setOnChange: (fn) => (onChange = fn),
  setOnTranscoded: (fn) => (onTranscoded = fn),
  init,
  sweep,
  begin,
  chunkHandler,
  finish,
  abort,
  abortOwner,
  serveHandler,
  item,
  enabled: () => enabled,
  maxBytes: MAX_BYTES,
  ID_RE,
};
