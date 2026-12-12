// Inspects an uploaded video before anyone can play it. A file is accepted only when:
//  1. its container structure covers the whole file exactly (MP4/MOV: top-level boxes starting with ftyp and holding
//     a moov; WebM/MKV: the EBML header and Segments). Bytes after the last box/element are refused;
//  2. almost every byte is audio/video: the packet sizes ffprobe lists, plus the MP4 index boxes, must account for
//     the file within a small slack. Data hidden inside the file (an appended zip/exe in a padding box, an unused
//     mdat, an unknown box, a Matroska Void element) is refused;
//  3. ffprobe reads it as the declared container, it has a video stream in a codec browsers play, and every other
//     stream is plain audio/subtitle/timecode. Matroska may carry attachments (subtitle fonts, cover art), but
//     each one is extracted and must really be a font or a JPEG/PNG: any other file inside is refused;
//  4. ffmpeg decodes a few seconds from the start and the middle without crashing (a crafted file that breaks
//     the decoder is caught here, on the server, before it reaches viewers' browsers).
// Every check reads the file; none runs or rewrites it. Checks run one at a time and at low priority.
const fsp = require('fs').promises;
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FFPROBE = process.env.FFPROBE || 'ffprobe';
const RUN_TIMEOUT = 5 * 60 * 1000; // reading every packet of a 4 GB Matroska file takes a while

const VIDEO_CODECS = new Set(['h264', 'hevc', 'vp8', 'vp9', 'av1', 'mpeg4']);
// Films in MKV often carry DTS/TrueHD audio and picture subtitles (Blu-ray PGS, DVD). The browser may not play
// such audio, but the 720p copy (videos.js) is re-encoded to AAC.
const AUDIO_CODECS = new Set(['aac', 'mp3', 'mp2', 'opus', 'vorbis', 'ac3', 'eac3', 'flac', 'alac', 'dts', 'truehd']);
const SUBTITLE_CODECS = new Set(['mov_text', 'subrip', 'ass', 'ssa', 'webvtt', 'text', 'hdmv_pgs_subtitle', 'dvd_subtitle', 'dvb_subtitle']);
// Matroska attachments: what their first bytes must be (fonts for styled subtitles, cover images).
const ATTACHMENT_MAGIC = [
  Buffer.from([0x00, 0x01, 0x00, 0x00]), // TrueType
  Buffer.from('true', 'latin1'),
  Buffer.from('OTTO', 'latin1'), // OpenType (CFF)
  Buffer.from('ttcf', 'latin1'), // font collection
  Buffer.from('wOFF', 'latin1'),
  Buffer.from('wOF2', 'latin1'),
  Buffer.from([0xff, 0xd8, 0xff]), // JPEG
  Buffer.from([0x89, 0x50, 0x4e, 0x47]), // PNG
];
const ATTACHMENTS_MAX = 64;
const ATTACHMENT_MAX_BYTES = 32 * 1024 * 1024;
const ATTACHMENTS_TOTAL_BYTES = 128 * 1024 * 1024;
// Data streams phones and cameras write next to the video: timecode and timed metadata.
const DATA_TAGS = new Set(['tmcd', 'mebx', 'rtmd']);
const MAX_SIDE = 8192;
// MP4 boxes that index the media (counted as accounted for); vendors add others ("beam" in WhatsApp videos, "uuid"
// XMP from Adobe), which are allowed as long as they are small (see SLACK).
const MP4_INDEX = new Set(['ftyp', 'moov', 'moof', 'sidx', 'ssix', 'mfra', 'styp']);
const MP4_TYPE_RE = /^[\x20-\x7e]{4}$/;
// Bytes that are neither packets nor index allowed per file: container headers (Matroska blocks have a few bytes
// each), metadata, padding. Real files measured 7-40 KB over the moov; a payload of any size worth hiding is not.
const slack = (size, packets) => 256 * 1024 + size / 1000 + packets * 16;
const MP4_MAX_BOXES = 200000; // fragmented files have a moof+mdat pair per fragment
const FORMATS = { mp4: /(^|,)(mov|mp4)(,|$)/, ebml: /(^|,)(matroska|webm)(,|$)/ };

// Runs a program at low priority with a time limit; resolves { code, signal, out }. code is null when it could not
// start (missing program) or was killed.
function run(cmd, args) {
  return new Promise((resolve) => {
    let out = '';
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => child.kill('SIGKILL'), RUN_TIMEOUT);
    child.stdout.on('data', (d) => (out = out.length < 1e6 ? out + d : out));
    child.stderr.on('data', (d) => (out = out.length < 1e6 ? out + d : out));
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: null, missing: err.code === 'ENOENT', out });
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, out });
    });
    try {
      os.setPriority(child.pid, 15);
    } catch {}
  });
}

async function readAt(fd, pos, len) {
  const buf = Buffer.alloc(len);
  const { bytesRead } = await fd.read(buf, 0, len, pos);
  return buf.subarray(0, bytesRead);
}

// MP4/MOV: the top-level boxes must follow each other exactly to the end of the file.
// Resolves { index } (bytes in index boxes) or { error }.
async function mp4Structure(fd, size) {
  let pos = 0;
  let boxes = 0;
  let moov = false;
  let index = 0;
  while (pos < size) {
    if (++boxes > MP4_MAX_BOXES) return { error: 'too many boxes' };
    const head = await readAt(fd, pos, 16);
    if (head.length < 8) return { error: 'truncated box header' };
    let len = head.readUInt32BE(0);
    const type = head.toString('latin1', 4, 8);
    if (boxes === 1 && type !== 'ftyp') return { error: 'no ftyp' };
    if (!MP4_TYPE_RE.test(type)) return { error: `bad box type at ${pos}` };
    let headLen = 8;
    if (len === 1) {
      if (head.length < 16) return { error: 'truncated large box' };
      len = Number(head.readBigUInt64BE(8));
      headLen = 16;
    } else if (len === 0) {
      len = size - pos; // runs to the end of the file
    }
    if (len < headLen || pos + len > size) return { error: `bad size for ${type}` };
    if (type === 'moov') moov = true;
    if (MP4_INDEX.has(type)) index += len;
    pos += len;
  }
  return moov ? { index } : { error: 'no moov' };
}

// EBML variable-size integer at buf[off]: { len, value } (value keeps the marker bit for ids).
function vint(buf, off, keepMarker) {
  const first = buf[off];
  if (first === undefined || first === 0) return null;
  const len = Math.clz32(first) - 23;
  if (off + len > buf.length) return null;
  let value = BigInt(keepMarker ? first : first & (0xff >> len));
  let allOnes = (first & (0xff >> len)) === 0xff >> len;
  for (let i = 1; i < len; i++) {
    value = (value << 8n) | BigInt(buf[off + i]);
    if (buf[off + i] !== 0xff) allOnes = false;
  }
  return { len, value, unknown: !keepMarker && allOnes };
}

// WebM/MKV: an EBML header, then Segment(s); Void padding is allowed between them (it counts against SLACK). A Segment of unknown size (live
// recordings) runs to the end of the file. Nothing may follow the last element.
async function ebmlStructure(fd, size) {
  let pos = 0;
  let segments = 0;
  for (let n = 0; pos < size; n++) {
    if (n > 64) return { error: 'too many top-level elements' };
    const head = await readAt(fd, pos, 12);
    const id = vint(head, 0, true);
    const len = id && vint(head, id.len, false);
    if (!id || !len) return { error: 'bad element header' };
    const name = { 0x1a45dfa3n: 'EBML', 0x18538067n: 'Segment', 0xecn: 'Void' }[id.value];
    if (!name) return { error: `unknown element 0x${id.value.toString(16)}` };
    if (n === 0 && name !== 'EBML') return { error: 'no EBML header' };
    const headLen = id.len + len.len;
    if (len.unknown) {
      if (name !== 'Segment') return { error: `unknown size for ${name}` };
      return { index: 0 }; // runs to the end of the file
    }
    const end = pos + headLen + Number(len.value);
    if (end > size) return { error: `bad size for ${name}` };
    if (name === 'Segment') segments++;
    pos = end;
  }
  return segments ? { index: 0 } : { error: 'no Segment' };
}

async function structure(file, kind) {
  const fd = await fsp.open(file, 'r');
  try {
    const { size } = await fd.stat();
    return { size, ...(await (kind === 'mp4' ? mp4Structure : ebmlStructure)(fd, size)) };
  } finally {
    await fd.close();
  }
}

function streams(j, kind) {
  const format = j.format?.format_name || '';
  if (!FORMATS[kind].test(format)) return `container is ${format || 'unknown'}`;
  const duration = Number(j.format.duration);
  if (!(duration > 0)) return 'no duration';
  let video = null;
  const attachments = [];
  for (const s of j.streams || []) {
    if (s.codec_type === 'video') {
      if (!VIDEO_CODECS.has(s.codec_name)) {
        // Cover art (a still image marked as attached picture) is harmless; anything else is not allowed.
        if (s.disposition?.attached_pic && ['mjpeg', 'png'].includes(s.codec_name)) continue;
        return `video codec ${s.codec_name}`;
      }
      if (!(s.width > 0 && s.height > 0 && s.width <= MAX_SIDE && s.height <= MAX_SIDE)) return `size ${s.width}x${s.height}`;
      video ??= s;
    } else if (s.codec_type === 'audio') {
      if (!AUDIO_CODECS.has(s.codec_name) && !/^pcm_/.test(s.codec_name)) return `audio codec ${s.codec_name}`;
    } else if (s.codec_type === 'subtitle') {
      if (!SUBTITLE_CODECS.has(s.codec_name)) return `subtitle codec ${s.codec_name}`;
    } else if (s.codec_type === 'data') {
      if (!DATA_TAGS.has(s.codec_tag_string)) return `data stream ${s.codec_tag_string || s.codec_name}`;
    } else if (s.codec_type === 'attachment' && kind === 'ebml') {
      const size = Number(s.extradata_size) || 0;
      if (!Number.isInteger(s.index) || size <= 0 || size > ATTACHMENT_MAX_BYTES) return `attachment size ${size}`;
      attachments.push({ index: s.index, size });
    } else {
      return `${s.codec_type || 'unknown'} stream`;
    }
  }
  if (!video) return 'no video stream';
  if (attachments.length > ATTACHMENTS_MAX) return `${attachments.length} attachments`;
  if (attachments.reduce((sum, a) => sum + a.size, 0) > ATTACHMENTS_TOTAL_BYTES) return 'attachments too large';
  return { duration, attachments };
}

// Sum of all packet sizes, streamed (a long film lists hundreds of thousands of packets).
function packetBytes(file) {
  return new Promise((resolve) => {
    const child = spawn(FFPROBE, ['-v', 'error', '-show_entries', 'packet=size', '-of', 'csv=p=0', file], { stdio: ['ignore', 'pipe', 'ignore'] });
    const timer = setTimeout(() => child.kill('SIGKILL'), RUN_TIMEOUT);
    let bytes = 0;
    let count = 0;
    let rest = '';
    child.stdout.on('data', (d) => {
      const lines = (rest + d).split('\n');
      rest = lines.pop();
      for (const line of lines) {
        const n = parseInt(line, 10);
        if (n > 0) {
          bytes += n;
          count++;
        }
      }
    });
    child.on('error', () => {
      clearTimeout(timer);
      resolve(null);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve(code === 0 ? { bytes, count } : null);
    });
    try {
      os.setPriority(child.pid, 15);
    } catch {}
  });
}

// Extracts every attachment into a temporary folder (names chosen here, never the file's own) and checks each one's
// first bytes. Resolves null or the reason.
async function checkAttachments(file, attachments) {
  if (!attachments.length) return null;
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'videoscan-'));
  try {
    const args = ['-nostdin', '-v', 'error'];
    for (const a of attachments) args.push(`-dump_attachment:${a.index}`, path.join(dir, `${a.index}.bin`));
    // Attachments are written while the input opens; no frames need to be read.
    args.push('-i', file, '-map', '0:v:0', '-frames:v', '1', '-f', 'null', '-');
    const res = await run(FFMPEG, args);
    if (res.code !== 0) return 'attachment extract failed';
    for (const a of attachments) {
      const fd = await fsp.open(path.join(dir, `${a.index}.bin`), 'r').catch(() => null);
      if (!fd) return `attachment ${a.index} missing`;
      const head = await readAt(fd, 0, 4);
      await fd.close();
      if (!ATTACHMENT_MAGIC.some((m) => head.subarray(0, m.length).equals(m))) return `attachment ${a.index} is not a font or image`;
    }
    return null;
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
}

async function decodes(file, start) {
  const res = await run(FFMPEG, ['-nostdin', '-v', 'error', '-threads', '2', '-ss', String(start), '-i', file,
    '-t', '3', '-map', '0:v:0', '-map', '0:a:0?', '-f', 'null', '-']);
  if (res.code === 0) return null;
  return res.signal ? `decoder killed (${res.signal})` : `decoder exit ${res.code}`;
}

// Resolves null when the file is accepted, otherwise the reason (for the log). kind: 'mp4' or 'ebml'.
async function inspect(file, kind) {
  const st = await structure(file, kind).catch((err) => ({ error: `read ${err.code || err.message}` }));
  if (st.error) return st.error;
  const res = await run(FFPROBE, ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file]);
  if (res.code !== 0) return res.missing ? 'ffprobe missing' : 'ffprobe failed';
  let j;
  try {
    j = JSON.parse(res.out);
  } catch {
    return 'ffprobe output';
  }
  const info = streams(j, kind);
  if (typeof info === 'string') return info;
  const packets = await packetBytes(file);
  if (!packets) return 'packet list failed';
  const attached = info.attachments.reduce((sum, a) => sum + a.size, 0);
  const extra = st.size - packets.bytes - st.index - attached;
  if (extra > slack(st.size, packets.count)) return `${extra} bytes are not audio/video`;
  const badAttachment = await checkAttachments(file, info.attachments);
  if (badAttachment) return badAttachment;
  return (await decodes(file, 0)) || (info.duration > 10 ? await decodes(file, Math.floor(info.duration / 2)) : null);
}

// One inspection at a time: a large file reads gigabytes and decodes video.
let chain = Promise.resolve();
function check(file, kind) {
  const job = chain.then(() => inspect(file, kind));
  chain = job.catch(() => {});
  return job.catch((err) => `inspect ${err.message}`);
}

// Whether ffprobe and ffmpeg can run here (without them uploads stay off).
async function available() {
  const [a, b] = await Promise.all([run(FFPROBE, ['-version']), run(FFMPEG, ['-version'])]);
  return a.code === 0 && b.code === 0;
}

module.exports = { check, available, structure, streams };
