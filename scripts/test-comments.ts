/** Reader comments: patch label, Riot ID tokens, post/rate-limit/reply/hide flow on a temp SQLite DB. Run: npm run test:comments */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { NodeSqliteAdapter } from '../src/lib/db/nodeSqlite';
import { patchLabelFromWatch } from '../src/lib/comments/comment-patch-label';
import { parseRiotId, pickChallengeIcon, signToken, verifyToken } from '../src/lib/comments/riot-id-proof';
import { handleHideComment, handleListComments, handlePostComment, type CommentsEnv } from '../src/lib/comments/comments-handlers';

const SECRET = 'test-secret';

function env(): CommentsEnv {
  const db = new NodeSqliteAdapter(path.join(mkdtempSync(path.join(tmpdir(), 'comments-')), 'db.sqlite'));
  return { db, adminToken: SECRET, riot: () => null, telegram: {}, patchFallback: 'Bản 19.1', siteOrigin: 'http://x' };
}
const post = (e: CommentsEnv, body: Record<string, unknown>, ip = '1.1.1.1', auth?: string) =>
  handlePostComment({ thread: 'tier-list', elapsedMs: 5000, ...body }, { ip, authorization: auth ?? null }, e).then(async (r) => ({ status: r.status, json: (await r.json()) as any }));

test('patch label: newest en-us article plus one letter per dated mid-patch', () => {
  assert.equal(patchLabelFromWatch(null), null);
  const state = {
    articles: { 'en-us/teamfight-tactics-patch-18-7': 'x', 'en-us/teamfight-tactics-patch-19-1': 'x', 'vi-vn/teamfight-tactics-patch-19-2': 'x' },
    midpatch: { 'en-us/teamfight-tactics-patch-19-1': { 'DECEMBER 2ND': 'a', '(undated)': 'b' } },
  };
  assert.equal(patchLabelFromWatch(state), '19.1b');
  assert.equal(patchLabelFromWatch({ ...state, midpatch: {} }), '19.1');
});

test('Riot ID tokens: signed, typed, expiring; parse and icon pick', async () => {
  const proof = { kind: 'proof' as const, puuid: 'p', riotId: 'A#VN2', region: 'VN2' as const, exp: Date.now() + 1000 };
  const tok = await signToken(SECRET, proof);
  assert.equal((await verifyToken(SECRET, tok, 'proof'))?.riotId, 'A#VN2');
  assert.equal(await verifyToken(SECRET, tok, 'challenge'), null);
  assert.equal(await verifyToken('other', tok, 'proof'), null);
  assert.equal(await verifyToken(SECRET, tok.slice(0, -2) + 'xx', 'proof'), null);
  assert.equal(await verifyToken(SECRET, await signToken(SECRET, { ...proof, exp: 1 }), 'proof'), null);
  assert.deepEqual(parseRiotId(' Levyn # Lev '), { gameName: 'Levyn', tagLine: 'Lev' });
  assert.equal(parseRiotId('ab#VN2'), null);
  assert.equal(pickChallengeIcon(5, () => 4 / 28), 6);
  for (let i = 0; i < 50; i++) {
    const icon = pickChallengeIcon(7);
    assert.ok(icon >= 1 && icon <= 28 && icon !== 7);
  }
});

test('post, reply under the root, list, owner badge, hide', async () => {
  const e = env();
  const a = await post(e, { name: 'Định', body: 'Comp Zeri đang mạnh quá' });
  assert.equal(a.status, 200);
  assert.equal(a.json.comment.patch, '19.1');
  const r1 = await post(e, { name: 'Bot', body: 'đồng ý', parentId: a.json.comment.id }, '2.2.2.2');
  const r2 = await post(e, { name: 'Ba', body: 'trả lời reply', parentId: r1.json.comment.id }, '3.3.3.3');
  assert.equal(r2.json.comment.parentId, a.json.comment.id);
  const owner = await post(e, { name: 'ignored', body: 'Cảm ơn góp ý!', parentId: a.json.comment.id }, '9.9.9.9', `Bearer ${SECRET}`);
  assert.equal(owner.json.comment.owner, true);
  assert.equal(owner.json.comment.name, 'MetaTFT');

  const list = (await (await handleListComments(new URL('http://x/api/comments?thread=tier-list'), e)).json()) as any;
  assert.equal(list.comments.length, 4);
  assert.equal(list.comments[0].id, a.json.comment.id);
  assert.ok(!('ipHash' in list.comments[0]) && !('ip_hash' in list.comments[0]));

  assert.equal((await handleHideComment(a.json.comment.id, { ip: '1', authorization: null }, e)).status, 403);
  assert.equal((await handleHideComment(a.json.comment.id, { ip: '1', authorization: `Bearer ${SECRET}` }, e)).status, 200);
  const after = (await (await handleListComments(new URL('http://x/api/comments?thread=tier-list'), e)).json()) as any;
  assert.equal(after.comments.length, 0);
});

test('a verified Riot ID names the comment and skips the typed-name checks', async () => {
  const e = env();
  const proof = await signToken(SECRET, { kind: 'proof', puuid: 'p1', riotId: 'Levyn#Lev', region: 'VN2', exp: Date.now() + 60_000 });
  const r = await post(e, { name: '', body: 'Azir đang mạnh', riotProof: proof });
  assert.equal(r.status, 200);
  assert.equal(r.json.comment.name, 'Levyn');
  assert.equal(r.json.comment.riotId, 'Levyn#Lev');
  // A forged proof is ignored: back to the typed-name rules
  assert.equal((await post(e, { name: '', body: 'giả mạo', riotProof: proof.slice(0, -3) + 'abc' })).json.error, 'name_too_short');
});

test('spam guards: honeypot, instant submit, links, reserved names, duplicates, rate limit', async () => {
  const e = env();
  assert.equal((await post(e, { name: 'Bot', body: 'hello', website: 'x' })).json.comment, null);
  assert.equal((await post(e, { name: 'Bot', body: 'hello', elapsedMs: 300 })).json.comment, null);
  assert.equal((await post(e, { name: 'Ann', body: 'xem http://a.com và www.b.net' })).json.error, 'too_many_links');
  assert.equal((await post(e, { name: 'MetaTFT Admin', body: 'xin chào' })).json.error, 'name_reserved');
  assert.equal((await post(e, { name: 'A', body: 'xin chào' })).json.error, 'name_too_short');
  assert.equal((await post(e, { name: 'Ann', body: 'một' })).status, 200);
  assert.equal((await post(e, { name: 'Ann', body: 'một' })).json.error, 'duplicate');
  assert.equal((await post(e, { name: 'Ann', body: 'hai' })).status, 200);
  assert.equal((await post(e, { name: 'Ann', body: 'ba' })).status, 200);
  const limited = await post(e, { name: 'Ann', body: 'bốn' });
  assert.equal(limited.status, 429);
  // Another writer is unaffected
  assert.equal((await post(e, { name: 'Bee', body: 'bốn' }, '5.5.5.5')).status, 200);
});
