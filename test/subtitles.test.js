// Subtitle tracks inside an uploaded video: converted to WebVTT, listed on the room item, served, kept on restart.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { startServer, client, ack } = require('./helpers');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sesli-oda-subs-'));
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'sesli-oda-subs-src-'));
const srt = (name, text) => {
  const p = path.join(work, name);
  fs.writeFileSync(p, `1\n00:00:00,200 --> 00:00:01,500\n${text}\n\n2\n00:00:01,600 --> 00:00:01,900\n<i>ikinci</i> & son\n`);
  return p;
};
// MKV: video + Turkish and English SRT tracks + one untagged track.
const mkvPath = path.join(work, 'film.mkv');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(__dirname, 'fixtures', 'tiny.webm'),
  '-i', srt('tr.srt', 'Merhaba dünya'), '-i', srt('en.srt', 'Hello world'), '-i', srt('x.srt', 'Başka'),
  '-map', '0:v', '-map', '1', '-map', '2', '-map', '3', '-c:v', 'copy', '-c:s', 'srt',
  '-metadata:s:s:0', 'language=tur', '-metadata:s:s:1', 'language=eng', '-metadata:s:s:1', 'title=English (Full)', mkvPath]);
const mkv = fs.readFileSync(mkvPath);
// MP4 with a timed-text track.
const mp4Path = path.join(work, 'film.mp4');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(__dirname, 'fixtures', 'tiny.mp4'), '-i', srt('tr2.srt', 'Selam'),
  '-map', '0', '-map', '1', '-c:v', 'copy', '-c:a', 'copy', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=tur', mp4Path]);
const mp4 = fs.readFileSync(mp4Path);
fs.rmSync(work, { recursive: true, force: true });

const env = { VIDEO_DIR: dir };
let srv;
const sockets = [];
before(async () => { srv = await startServer({ env }); });
after(async () => {
  for (const s of sockets) s.close();
  await srv?.stop();
  fs.rmSync(dir, { recursive: true, force: true });
});

async function joined(name) {
  const s = await client(srv.url, name);
  sockets.push(s);
  s.media = null;
  s.on('media', (m) => (s.media = m));
  const res = await ack(s, 'join', { token: s.token, clientId: `s-${name}`, room: 'genel' });
  assert.equal(res.error, undefined);
  return s;
}

async function upload(s, buf, name, type) {
  const b = await ack(s, 'video:begin', { name, size: buf.length, type });
  assert.equal(b.error, undefined);
  const res = await fetch(`${srv.url}/video-upload/${b.id}/0`, { method: 'PUT', headers: { 'x-upload-token': b.token }, body: buf });
  assert.equal(res.status, 204);
  const fin = await ack(s, 'video:finish', { id: b.id, token: b.token }, 20000);
  assert.equal(fin.error, undefined);
  return b.id;
}

async function until(fn, ms = 10000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('timed out');
}

const find = (s, id) => [s.media?.current, ...(s.media?.queue || [])].find((i) => i?.videoId === `f:${id}`);

test('MKV subtitle tracks become WebVTT tracks with language and label', async () => {
  const ali = await joined('Ali');
  const id = await upload(ali, mkv, 'film.mkv', 'video/x-matroska');
  const subs = await until(() => find(ali, id)?.subtitles?.length && find(ali, id).subtitles);
  assert.deepEqual(subs.map((t) => [t.lang, t.label]), [['tr', 'Türkçe'], ['en', 'English (Full)'], ['', 'Altyazı 3']]);
  const res = await fetch(srv.url + subs[0].url);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^text\/vtt/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  const body = await res.text();
  assert.match(body, /^WEBVTT/);
  assert.match(body, /Merhaba dünya/);
  assert.match(await (await fetch(srv.url + subs[1].url)).text(), /Hello world/);
  // Only listed tracks are served.
  assert.equal((await fetch(`${srv.url}/video-file/${id}.sub7`)).status, 404);
  assert.equal((await fetch(`${srv.url}/video-file/${id}.subx`)).status, 404);
});

test('MP4 timed text is converted too', async () => {
  const veli = await joined('Veli');
  const id = await upload(veli, mp4, 'film.mp4', 'video/mp4');
  const subs = await until(() => find(veli, id)?.subtitles?.length && find(veli, id).subtitles);
  assert.deepEqual(subs.map((t) => t.lang), ['tr']);
  assert.match(await (await fetch(srv.url + subs[0].url)).text(), /Selam/);
});

test('tracks survive a restart and come back when the video is added again', async () => {
  await srv.stop();
  srv = await startServer({ env });
  const ayse = await joined('Ayse');
  const id = fs.readdirSync(dir).filter((n) => n.endsWith('.sub2'))[0].split('.')[0];
  ayse.emit('media:add', `f:${id}`);
  const subs = await until(() => find(ayse, id)?.subtitles);
  assert.equal(subs.length, 3);
  assert.equal((await fetch(srv.url + subs[2].url)).status, 200);
});
