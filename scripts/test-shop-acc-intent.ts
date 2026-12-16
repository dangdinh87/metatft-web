/** Choncc's fixed "mua acc" answer: which questions get it (pure). Run: npm run test:shop-acc-intent */
import test from 'node:test';
import assert from 'node:assert/strict';
import { isShopAccQuestion } from '../src/lib/assistant/shop-acc-intent';

test('buying an account gets the shop answer', () => {
  for (const q of [
    'Mua acc ĐTCL giá rẻ ở đâu?',
    'Có acc ĐTCL nào rẻ rẻ không shop?',
    'mua acc o dau',
    'shop acc',
    'có bán acc không',
    'bán nick đtcl',
    'acc có tí nị bao nhiêu tiền',
    'Acc giá rẻ',
    'muốn mua tài khoản đtcl',
  ]) {
    assert.ok(isShopAccQuestion(q), q);
  }
});

test('comp, item and player questions do not', () => {
  for (const q of [
    'Bản này chơi đội hình nào dễ leo rank?',
    'Đầu trận có Cung Gỗ + Kiếm B.F. thì chơi gì?',
    'Có Ấn Cổ Điển thì chơi đội nào?',
    'tra nick ở đâu',
    'nick này rank bao nhiêu',
    'làm sao tra tài khoản của bạn tôi',
    'bản 19.2 có gì mới',
    'Exodia',
    'đội hình rẻ nhất để leo rank',
  ]) {
    assert.ok(!isShopAccQuestion(q), q);
  }
});
