// Official localized templates filled with the numbers of our own English text (scripts/lib/riot-template-align.mjs).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localizeText, templateLines } from './lib/riot-template-align.mjs';

const ko = (rawEn: string, rawLoc: string, ours: string, memory: Record<string, string> = {}) =>
  localizeText({ rawEn, rawLoc, ours, lang: 'ko', memory });

test('numbers come from our English text, the stat label goes before the number', () => {
  const r = ko(
    'Deal @Dmg@ (%i:scaleAP%) <magicDamage>magic damage</magicDamage> for @Dur@ seconds.',
    '@Dur@초 동안 @Dmg@ (%i:scaleAP%)의 <magicDamage>마법 피해</magicDamage>를 입힙니다.',
    'Deal (AP) 27/40/400 magic damage for 1.5 seconds.'
  );
  assert.equal(r.text, '1.5초 동안 (주문력) 27/40/400의 마법 피해를 입힙니다.');
  assert.deepEqual(r.missing, []);
});

test('each trait row takes its own values and keeps the "(n)" prefix', () => {
  const row = (n: number) => `<row>(${n}) @A*100@%&nbsp;%i:scaleAD%%i:scaleAP%</row>`;
  const r = ko(`Gain stats.<br><br>${row(3)}<br>${row(5)}`, `능력치를 얻습니다.<br><br>${row(3)}<br>${row(5)}`, 'Gain stats.\n\n(3) (AD + AP) 12%\n(5) (AD + AP) 25%');
  assert.equal(r.text, '능력치를 얻습니다.\n\n(3) (공격력 + 주문력) 12%\n(5) (공격력 + 주문력) 25%');
});

test('in-game counters our text leaves out are dropped', () => {
  const r = ko(
    'Every @N@ hits, gain a copy. (@Stack@/@N@)<br><br><rules>Gold gained:</rules> <rules>@Stack2@</rules>',
    '@N@회 적중할 때마다 복사본을 얻습니다. (@Stack@/@N@)<br><br><rules>획득한 골드:</rules> <rules>@Stack2@</rules>',
    'Every 7 hits, gain a copy.'
  );
  assert.equal(r.text, '7회 적중할 때마다 복사본을 얻습니다.');
});

test('a unique trait keeps its "(1)" row and the line Riot does not have comes from the translation memory', () => {
  const raw = 'At @H*100@% Health, gain a Shield.';
  const loc = '체력이 @H*100@%일 때 보호막을 얻습니다.';
  const ours = 'At low health, she gains a Shield.\n\n(1) At 35% Health, gain a Shield.';
  assert.deepEqual(ko(raw, loc, ours).missing, ['At low health, she gains a Shield.']);
  assert.equal(ko(raw, loc, ours).text, null);
  const r = ko(raw, loc, ours, { 'At low health, she gains a Shield.': '체력이 낮으면 보호막을 얻습니다.' });
  assert.equal(r.text, '체력이 낮으면 보호막을 얻습니다.\n\n(1) 체력이 35%일 때 보호막을 얻습니다.');
});

test('star values written with their own % signs do not double the %', () => {
  const r = ko('Steal @S*100@% Armor.', '방어력을 @S*100@% 훔칩니다.', 'Steal 5%/30%/30% Armor.');
  assert.equal(r.text, '방어력을 5%/30%/30% 훔칩니다.');
});

test('different wording or a corrected number in the sentence is never passed off as the official line', () => {
  assert.deepEqual(ko('Gain 21 gold.', '골드를 21 얻습니다.', 'Gain 30 XP.').missing, ['Gain 30 XP.']);
  assert.deepEqual(ko('Gain 21 gold.', '골드를 21 얻습니다.', 'Gain 30 gold.').missing, ['Gain 30 gold.']);
});

test('the same variable used twice, and in another order in the other language', () => {
  const r = ko('Heal @A@ then @B@.', '@B@, 그 전에 @A@ 회복.', 'Heal 100 then 200.');
  assert.equal(r.text, '200, 그 전에 100 회복.');
});

test('a template Riot left in English counts as missing', () => {
  const raw = 'Gain @X@ gold.';
  assert.deepEqual(ko(raw, raw, 'Gain 3 gold.').missing, ['Gain 3 gold.']);
});

test('stat labels inside translated memory lines are localized too', () => {
  const r = ko('Nothing alike here.', '전혀 다릅니다.', 'Deal (AD + AP) 10 damage.', { 'Deal (AD + AP) 10 damage.': '(AD + AP) 10의 피해를 입힙니다.' });
  assert.equal(r.text, '(공격력 + 주문력) 10의 피해를 입힙니다.');
});

test('a label our English text writes after the number stays after it', () => {
  const raw = '<row>(2) @S@% %i:scaleAD%%i:scaleAP% and @S@ %i:scaleArmor%%i:scaleMR% per level.</row>';
  const loc = '<row>(2) 레벨당 @S@% %i:scaleAD%%i:scaleAP% 및 @S@ %i:scaleArmor%%i:scaleMR%</row>';
  assert.equal(ko(raw, loc, '(2) 2% (AD + AP) and 2 (Armor + MR) per level.').text, '(2) 레벨당 2% (공격력 + 주문력) 및 2 (방어력 + 마법 저항력)');
});

test('icons of a stat our text only names in words are left out, and a label only we write is added', () => {
  assert.equal(ko('She gains @C@% Critical Strike Chance (%i:scaleCrit%).', '치명타 확률(%i:scaleCrit%)을 @C@% 얻습니다.', 'She gains 3% Critical Strike Chance.').text, '치명타 확률을 3% 얻습니다.');
  assert.equal(ko('+@C@% Critical Strike Chance', '치명타 확률 +@C@%', '(Crit Chance) +20% Critical Strike Chance').text, '(치명타 확률) 치명타 확률 +20%');
});

test('an official line can be refused', () => {
  const r = localizeText({ rawEn: 'With 7 Heartsteel active!', rawLoc: 'HEARTSTEEL을 활성화하세요!', ours: 'With 7 Heartsteel active!', lang: 'ko', memory: {}, accept: (_: string, loc: string) => loc.includes('7') });
  assert.deepEqual(r.missing, ['With 7 Heartsteel active!']);
});

test('template lines skip empty ones', () => {
  assert.equal(templateLines('A<br><br><row>(2) B</row><br><row> </row>').length, 2);
});
