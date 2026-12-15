const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

test('startup and periodic cleanup preserve old videos even with a legacy TTL or missing metadata', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'video-retention-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  process.env.VIDEO_DIR = dir;
  process.env.VIDEO_TOTAL_GB = String(24 / 1024 ** 3);
  process.env.VIDEO_TTL_HOURS = '1';
  process.env.VIDEO_SCAN = 'off';
  const videos = require('../videos');
  const ids = [randomUUID(), randomUUID(), randomUUID()];
  for (const id of ids) fs.writeFileSync(path.join(dir, id + '.vid'), Buffer.alloc(8, 1));
  fs.writeFileSync(path.join(dir, ids[0] + '.json'), JSON.stringify({
    size: 8, createdAt: 1, subs: [], norm: true, thumbTried: true, ladder: true, full: true,
  }));
  fs.writeFileSync(path.join(dir, ids[1] + '.json'), '{');
  const partial = path.join(dir, randomUUID() + '.part');
  fs.writeFileSync(partial, 'unfinished');
  await videos.init();
  await videos.sweep();
  assert.equal(fs.existsSync(partial), false);
  assert.deepEqual(videos.list('genel').map((v) => v.id), [ids[0]]);
  for (const id of ids) assert.deepEqual(fs.readFileSync(path.join(dir, id + '.vid')), Buffer.alloc(8, 1));
  const result = await videos.begin({ owner: 'test', name: 'new.mp4', type: 'video/mp4', size: 1 });
  assert.match(result.error, /Video kotasında/);
});
