// videoscan.js: what an uploaded video must look like before it can be played.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const videoscan = require('../videoscan');

const fixtures = path.join(__dirname, 'fixtures');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sesli-oda-videoscan-'));
const tiny = fs.readFileSync(path.join(fixtures, 'tiny.mp4'));
const write = (name, buf) => {
  const p = path.join(dir, name);
  fs.writeFileSync(p, buf);
  return p;
};
const box = (type, body) => {
  const b = Buffer.alloc(8 + body.length);
  b.writeUInt32BE(b.length, 0);
  b.write(type, 4, 'latin1');
  body.copy(b, 8);
  return b;
};

after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('a normal mp4 and webm pass', async () => {
  assert.equal(await videoscan.check(path.join(fixtures, 'tiny.mp4'), 'mp4'), null);
  assert.equal(await videoscan.check(path.join(fixtures, 'tiny.webm'), 'ebml'), null);
  // Padding boxes at the end are normal.
  assert.equal(await videoscan.check(write('pad.mp4', Buffer.concat([tiny, box('free', Buffer.alloc(100))])), 'mp4'), null);
});

test('bytes after the video or in unknown boxes are refused', async () => {
  assert.match(await videoscan.check(write('zip.mp4', Buffer.concat([tiny, Buffer.from('PK\x03\x04hello')])), 'mp4'), /bad box type|bad size/);
  // Vendor boxes are fine while small (WhatsApp writes "beam"); a large one, or a large padding box, hides data.
  assert.equal(await videoscan.check(write('beam.mp4', Buffer.concat([tiny, box('beam', Buffer.alloc(16))])), 'mp4'), null);
  assert.match(await videoscan.check(write('odd.mp4', Buffer.concat([tiny, box('evil', Buffer.alloc(1024 * 1024))])), 'mp4'), /not audio\/video/);
  assert.match(await videoscan.check(write('free.mp4', Buffer.concat([tiny, box('free', Buffer.alloc(1024 * 1024))])), 'mp4'), /not audio\/video/);
  assert.match(await videoscan.check(write('ctl.mp4', Buffer.concat([tiny.subarray(0, 32), box('\x00\x01ab', Buffer.alloc(8)), tiny.subarray(32)])), 'mp4'), /bad box type/);
  const webm = fs.readFileSync(path.join(fixtures, 'tiny.webm'));
  assert.match(await videoscan.check(write('tail.webm', Buffer.concat([webm, Buffer.from('MZ\x90\x00 tail')])), 'ebml'), /unknown element|bad/);
  // Cut short: the last box claims more than the file holds.
  assert.match(await videoscan.check(write('cut.mp4', tiny.subarray(0, tiny.length - 100)), 'mp4'), /bad size/);
});

test('the declared container must match', async () => {
  assert.match(await videoscan.check(path.join(fixtures, 'tiny.webm'), 'mp4'), /ftyp/);
  assert.match(await videoscan.check(path.join(fixtures, 'tiny.mp4'), 'ebml'), /EBML|unknown element|bad element/);
});

// MKV with the given files attached (as subtitle fonts are).
function mkvWith(name, ...attached) {
  const out = path.join(dir, name);
  const args = ['-v', 'error', '-y', '-i', path.join(fixtures, 'tiny.webm')];
  for (const f of attached) args.push('-attach', f);
  attached.forEach((_, i) => args.push(`-metadata:s:t:${i}`, 'mimetype=application/x-truetype-font'));
  execFileSync('ffmpeg', [...args, '-c', 'copy', out]);
  return out;
}

test('a Matroska file may carry fonts and cover images, but no other file', async () => {
  const font = Buffer.alloc(300 * 1024, 3);
  Buffer.from([0, 1, 0, 0]).copy(font); // TrueType header
  const otf = Buffer.concat([Buffer.from('OTTO'), Buffer.alloc(1000)]);
  const png = fs.readFileSync(path.join(fixtures, 'yapboz.jpg'));
  const ok = mkvWith('fonts.mkv', write('a.ttf', font), write('b.otf', otf), write('cover.jpg', png));
  assert.equal(await videoscan.check(ok, 'ebml'), null);
  // A program disguised as a font (name and mime type say font, the bytes say otherwise).
  const exe = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(2000)]);
  assert.match(await videoscan.check(mkvWith('exe.mkv', write('a2.ttf', font), write('evil.ttf', exe)), 'ebml'), /not a font or image/);
  assert.match(await videoscan.check(mkvWith('zip.mkv', write('x.ttf', Buffer.from('PK\x03\x04 zip'))), 'ebml'), /not a font or image/);
  // Attachments only in Matroska.
  assert.match(videoscan.streams({ format: { format_name: 'mov,mp4', duration: '2' }, streams: [
    { codec_type: 'video', codec_name: 'h264', width: 64, height: 48 }, { codec_type: 'attachment', index: 1, extradata_size: 10 }] }, 'mp4'), /attachment stream/);
});

test('film audio and picture subtitles are allowed', () => {
  const fmt = { format_name: 'matroska,webm', duration: '5400' };
  const v = { codec_type: 'video', codec_name: 'hevc', width: 3840, height: 1600 };
  const streams = [v, { codec_type: 'audio', codec_name: 'truehd' }, { codec_type: 'audio', codec_name: 'dts' },
    { codec_type: 'subtitle', codec_name: 'hdmv_pgs_subtitle' }, { codec_type: 'subtitle', codec_name: 'ass' }];
  assert.equal(videoscan.streams({ format: fmt, streams }, 'ebml').duration, 5400);
});

test('stream rules', () => {
  const fmt = { format_name: 'mov,mp4,m4a,3gp,3g2,mj2', duration: '2.0' };
  const v = { codec_type: 'video', codec_name: 'h264', width: 1920, height: 1080 };
  assert.deepEqual(videoscan.streams({ format: fmt, streams: [v] }, 'mp4'), { duration: 2, attachments: [] });
  assert.match(videoscan.streams({ format: fmt, streams: [] }, 'mp4'), /no video/);
  assert.match(videoscan.streams({ format: fmt, streams: [{ ...v, codec_name: 'gif' }] }, 'mp4'), /video codec/);
  assert.match(videoscan.streams({ format: fmt, streams: [{ ...v, width: 20000 }] }, 'mp4'), /size/);
  assert.match(videoscan.streams({ format: fmt, streams: [v, { codec_type: 'data', codec_tag_string: 'zzzz' }] }, 'mp4'), /data stream/);
  assert.deepEqual(videoscan.streams({ format: fmt, streams: [v, { codec_type: 'data', codec_tag_string: 'tmcd' }] }, 'mp4'), { duration: 2, attachments: [] });
  assert.match(videoscan.streams({ format: { ...fmt, format_name: 'avi' }, streams: [v] }, 'mp4'), /container/);
  assert.match(videoscan.streams({ format: { ...fmt, duration: 'N/A' }, streams: [v] }, 'mp4'), /duration/);
});
