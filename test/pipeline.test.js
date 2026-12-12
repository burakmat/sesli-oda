// Background work on uploads (videos.js): a film browsers cannot play (HEVC 10-bit + E-AC3 in MKV) becomes an MP4
// with AAC sound, gets a thumbnail and an H.264 480p copy (no 720p: the original is under 2.2 Mbps); a plain small
// MP4 is left alone; a high bit rate video gets both 720p and 480p copies.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { startServer, client, ack } = require('./helpers');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sesli-oda-pipe-'));
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'sesli-oda-pipe-src-'));
const mkvPath = path.join(work, 'film.mkv');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=24', '-f', 'lavfi', '-i', 'sine=frequency=440',
  '-t', '3', '-c:v', 'libx265', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p10le', '-x265-params', 'log-level=error',
  '-c:a', 'eac3', '-ac', '6', '-b:a', '384k', mkvPath]);
const mkv = fs.readFileSync(mkvPath);
const plain = fs.readFileSync(path.join(__dirname, 'fixtures', 'tiny.mp4'));
const probe = (file) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,height,pix_fmt', '-of', 'json', file])).streams;

const env = { VIDEO_DIR: dir };
let srv;
const sockets = [];
before(async () => { srv = await startServer({ env }); });
after(async () => {
  for (const s of sockets) s.close();
  await srv?.stop();
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(work, { recursive: true, force: true });
});

async function joined(name) {
  const s = await client(srv.url, name);
  sockets.push(s);
  s.media = null;
  s.on('media', (m) => (s.media = m));
  assert.equal((await ack(s, 'join', { token: s.token, clientId: `p-${name}`, room: 'genel' })).error, undefined);
  return s;
}

async function upload(s, buf, name, type) {
  const b = await ack(s, 'video:begin', { name, size: buf.length, type });
  assert.equal(b.error, undefined);
  assert.equal((await fetch(`${srv.url}/video-upload/${b.id}/0`, { method: 'PUT', headers: { 'x-upload-token': b.token }, body: buf })).status, 204);
  assert.equal((await ack(s, 'video:finish', { id: b.id, token: b.token }, 30000)).error, undefined);
  return b.id;
}

async function until(fn, ms = 60000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('timed out');
}
const find = (s, id) => [s.media?.current, ...(s.media?.queue || [])].find((i) => i?.videoId === `f:${id}`);

test('an HEVC 10-bit + E-AC3 MKV becomes H.264 for everyone, with a 480p copy and a thumbnail', async () => {
  const ali = await joined('Ali');
  const id = await upload(ali, mkv, 'film.mkv', 'video/x-matroska');
  const item = await until(() => find(ali, id)?.sources?.some((s) => s.url.endsWith('.full')) && find(ali, id));
  // Low to high bit rate (a short HEVC clip can be smaller than its H.264 720p copy, so the order is by bit rate).
  const rates = item.sources.map((s) => s.bitrate);
  assert.deepEqual(rates, [...rates].sort((a, b) => a - b));
  const by = (ext) => item.sources.find((s) => s.url === `/video-file/${id}.${ext}`);
  const [low, main] = [by('v480'), by('full')];
  assert.ok(low && main && !by('v720') && item.sources.length === 2, JSON.stringify(item.sources));
  assert.equal(item.sources[0], low);
  assert.deepEqual([main.codec, main.height, low.codec, low.height], ['h264', 720, 'h264', 480]);
  assert.equal(item.thumb, `/video-file/${id}.jpg`);
  // The main file is H.264 8-bit with AAC stereo (replaced files are removed after a grace time, see the restart test).
  const mainStreams = probe(path.join(dir, `${id}.full`));
  assert.deepEqual(mainStreams.map((st) => st.codec_name), ['h264', 'aac']);
  assert.equal(mainStreams[0].pix_fmt, 'yuv420p');
  const res = await fetch(srv.url + main.url, { headers: { range: 'bytes=0-15' } });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-type'), 'video/mp4');
  // The replaced HEVC MP4 is still served for a while (players that have not switched yet); the bare address too.
  assert.equal((await fetch(`${srv.url}/video-file/${id}.mp4`, { headers: { range: 'bytes=0-15' } })).status, 206);
  assert.equal((await fetch(`${srv.url}/video-file/${id}`, { headers: { range: 'bytes=0-15' } })).status, 206);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), 'utf8')).main, 'full');
  for (const [name, height] of [['v480', 480]]) {
    const streams = probe(path.join(dir, `${id}.${name}`));
    assert.deepEqual(streams.map((st) => st.codec_name), ['h264', 'aac']);
    assert.equal(streams[0].height, height);
    assert.equal(streams[0].pix_fmt, 'yuv420p');
  }
  assert.equal((await fetch(srv.url + item.thumb)).headers.get('content-type'), 'image/jpeg');
});

test('a small H.264/AAC MP4 is left as it is', async () => {
  const veli = await joined('Veli');
  const id = await upload(veli, plain, 'kisa.mp4', 'video/mp4');
  await until(() => {
    try {
      const meta = JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), 'utf8'));
      return meta.ladder && meta.norm && meta.full;
    } catch {
      return false; // henüz yazılmadı
    }
  });
  const item = find(veli, id);
  assert.deepEqual(item.sources.map((s) => s.url), [`/video-file/${id}`]);
  assert.ok(fs.existsSync(path.join(dir, `${id}.vid`)));
});

test('a high bit rate video gets both 720p and 480p copies', async () => {
  const src = path.join(work, 'yuksek.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=24', '-f', 'lavfi', '-i', 'sine=frequency=500',
    '-t', '3', '-c:v', 'libx264', '-preset', 'ultrafast', '-b:v', '6M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', src]);
  const zeynep = await joined('Zeynep');
  const id = await upload(zeynep, fs.readFileSync(src), 'yuksek.mp4', 'video/mp4');
  const item = await until(() => find(zeynep, id)?.sources?.length === 3 && find(zeynep, id));
  // Low to high; an H.264/AAC MP4 original stays as it is (no rewrite).
  assert.deepEqual(item.sources.map((s) => s.url), [`/video-file/${id}.v480`, `/video-file/${id}.v720`, `/video-file/${id}`]);
});

test('after a restart the processed film is served the same way and not processed again', async () => {
  await srv.stop();
  srv = await startServer({ env });
  const ayse = await joined('Ayse');
  const id = fs.readdirSync(dir).find((n) => n.endsWith('.full')).split('.')[0];
  ayse.emit('media:add', `f:${id}`);
  const item = await until(() => find(ayse, id));
  assert.equal(item.sources.length, 2);
  // The replaced file left by the restart is cleaned up; the old address is no longer served.
  assert.ok(!fs.existsSync(path.join(dir, `${id}.mp4`)) && !fs.existsSync(path.join(dir, `${id}.vid`)));
  assert.equal((await fetch(`${srv.url}/video-file/${id}.mp4`)).status, 404);
  assert.equal((await fetch(srv.url + item.sources.find((s) => s.url.endsWith('.full')).url, { headers: { range: 'bytes=0-15' } })).status, 206);
});
