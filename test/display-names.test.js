// Takma görünen adlar (accounts.js DISPLAY_NAMES): kayıttaki hesap "yunus", sitede herkes "lavuk" görür.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const crypto = require('node:crypto');
const YUNUS_AVATAR = `avatars/${crypto.createHash('sha256').update('yunus').digest('hex').slice(0, 32)}`;

// accounts.js'in kullandığı store yerine kayıtları hafızadan veren sahte bir store
const storePath = require.resolve(path.join(__dirname, '..', 'store.js'));
require.cache[storePath] = {
  id: storePath, filename: storePath, loaded: true,
  exports: {
    enabled: true,
    select: async (table) => (table === 'accounts'
      ? [{ id: 'yunus', name: 'Yunus', pass_hash: 'x', avatar: 3, created_at: '2026-10-27T00:00:00Z', last_seen: null },
        { id: 'ali', name: 'Ali', pass_hash: 'x', avatar: null, created_at: '2026-10-27T00:00:00Z', last_seen: null }]
      : []),
    insert: async () => {}, update: async () => {},
    getFile: async (rel) => (rel === YUNUS_AVATAR ? { buf: Buffer.from([0xff, 0xd8, 0xff]), type: 'image/jpeg' } : null),
  },
};
const accounts = require('../accounts');

test('takma ad: hesap anahtarı aynı kalır, görünen ad her yerde takma ad', async () => {
  await accounts.load();
  assert.deepEqual(accounts.byKey('yunus'), { key: 'yunus', name: 'lavuk' });
  assert.deepEqual(accounts.byKey('ali'), { key: 'ali', name: 'Ali' });
  assert.ok(accounts.names().includes('lavuk') && !accounts.names().includes('Yunus'));
  assert.equal(accounts.profiles().lavuk, 3, 'profil resmi takma adla');
});

test('takma ad: başkası o adla kayıt olamaz, takma adın profil resmi asıl hesaptan gelir', async () => {
  const express = require('express');
  const app = express();
  accounts.setup(app, { imageTypes: { 'image/jpeg': 'jpg' }, onProfile() {}, online: () => [] });
  const srv = app.listen(0);
  const url = `http://127.0.0.1:${srv.address().port}`;
  try {
    const reg = await fetch(`${url}/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Lavuk', password: 'deneme123' }) });
    assert.equal(reg.status, 409);
    assert.equal((await fetch(`${url}/avatar/lavuk`)).status, 200);
    assert.equal((await fetch(`${url}/avatar/ali`)).status, 404); // resmi yok
  } finally {
    srv.close();
  }
});
