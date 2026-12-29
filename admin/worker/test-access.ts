/** `npm --prefix admin test`: the second lock (needs admin's own packages, so it is not part of the site's test:all) */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createApp } from '../server/app';
import { refuse } from './access';

const cfg = { team: 'team.example.com', audience: 'aud-1', owner: 'Owner@Example.com' };
const { privateKey, publicKey } = await generateKeyPair('RS256');
const other = await generateKeyPair('RS256');
const keySet = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'k', alg: 'RS256' }] });
const token = (o: { email?: string; aud?: string; iss?: string; exp?: string; key?: CryptoKey } = {}) =>
  new SignJWT({ email: o.email ?? 'owner@example.com' })
    .setProtectedHeader({ alg: 'RS256', kid: 'k' })
    .setIssuedAt()
    .setAudience(o.aud ?? 'aud-1')
    .setIssuer(o.iss ?? 'https://team.example.com')
    .setExpirationTime(o.exp ?? '5m')
    .sign(o.key ?? privateKey);
const req = (jwt?: string) => new Request('https://admin.example.com/api/today', { headers: jwt ? { 'cf-access-jwt-assertion': jwt } : {} });

test('the owner gets in, whatever the case of the address', async () => assert.equal(await refuse(req(await token()), cfg, keySet), null));

test('no settings, no token: closed', async () => {
  assert.ok(await refuse(req(await token()), {}, keySet));
  assert.ok(await refuse(req(await token()), { ...cfg, owner: '' }, keySet));
  assert.ok(await refuse(req(), cfg, keySet));
});

test('another address, app, team, key or an old token: closed', async () => {
  const wrong = [{ email: 'x@example.com' }, { aud: 'aud-2' }, { iss: 'https://other.example.com' }, { key: other.privateKey }, { exp: '-1m' }];
  for (const [i, o] of wrong.entries()) assert.ok(await refuse(req(await token(o)), cfg, keySet), `case ${i}`);
  assert.ok(await refuse(req('not.a.token'), cfg, keySet));
});

test('every address of the admin asks, the page itself too', async () => {
  const app = createApp({ db: () => ({ all: async () => [], batch: async () => {} }), allow: async () => 'Cần đăng nhập.' });
  app.get('*', (c) => c.text('page'));
  for (const path of ['/', '/tinh-trang', '/api/today', '/api/chats', '/assets/index.js']) {
    const res = await app.request(path);
    assert.ok(res.status === 401 || res.status === 403, `${path} ${res.status}`);
    assert.notEqual(await res.text(), 'page');
  }
});
