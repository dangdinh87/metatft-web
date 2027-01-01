// Set 19 game text in the 7 extra languages: everything our English text says, with the same numbers.
// A failure after a data patch means: `npm run i18n:set19`, then `npm run i18n:set19:translate` for the lines Riot lacks.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import dataset from '../src/data/tft-set19.json';
import es from '../src/data/i18n/set19/es.json';
import id from '../src/data/i18n/set19/id.json';
import ja from '../src/data/i18n/set19/ja.json';
import ko from '../src/data/i18n/set19/ko.json';
import ptBr from '../src/data/i18n/set19/pt-br.json';
import th from '../src/data/i18n/set19/th.json';
import zhTw from '../src/data/i18n/set19/zh-tw.json';
import labels from '../src/data/i18n/stat-labels.json';
import { LEVEL_PREFIX } from '../src/lib/set19/set19-data';
import { numberProblem, stillEnglish, textProblem } from './lib/localized-text-check.mjs';

type Entry = { name?: string; desc?: string; abilityName?: string; abilityDesc?: string; unlock?: string };
type Kind = 'champions' | 'traits' | 'items' | 'augments';
const TABLES = { ko, ja, 'zh-tw': zhTw, th, id, 'pt-br': ptBr, es } as unknown as Record<string, Record<Kind, Record<string, Entry>> & { comps: Record<string, string> }>;
const KINDS: Kind[] = ['champions', 'traits', 'items', 'augments'];

/** [apiName, English text, localized entry, localized text] of everything that has a text */
function* texts(locale: string) {
  for (const kind of KINDS) {
    for (const e of dataset[kind] as Array<{ apiName: string; nameEn: string; descEn?: string; ability?: { descEn?: string; nameEn?: string } }>) {
      const entry = TABLES[locale][kind][e.apiName];
      const en = kind === 'champions' ? e.ability?.descEn : e.descEn;
      yield { kind, api: e.apiName, e, en: en ?? '', entry, text: (kind === 'champions' ? entry?.abilityDesc : entry?.desc) ?? '' };
    }
  }
}

const list = (bad: string[]) => `${bad.length}: ${bad.slice(0, 12).join('\n')}`;

test('number check: same numbers pass, a changed or lost one does not, counted words may become digits', () => {
  assert.equal(numberProblem('Gain 21 gold for 1.5 seconds.', '1.5초 동안 21골드'), '');
  assert.equal(numberProblem('Takes up two slots.', '2칸을 차지합니다.'), '');
  assert.equal(numberProblem('Deal 1,000 damage.', '1000의 피해'), '');
  assert.match(numberProblem('Gain 21 gold.', '골드 12'), /21/);
  assert.match(numberProblem('Gain gold.', '골드 37'), /37/);
  assert.equal(numberProblem('Every 3rd cast, 2 stars.', 'Cada tercer lanzamiento, dos estrellas.', 'es'), '');
  assert.match(numberProblem('With 7 Heartsteel active', 'HEARTSTEEL을 활성화한 상태에서', 'ko'), /7/);
  assert.equal(numberProblem('per 1,000 max Health', 'a cada 1.000 de Vida', 'pt-br'), '');
  assert.equal(numberProblem('One shot for 2,300 HP', 'Um tiro de 2.300 de Vida', 'pt-br'), '');
  assert.equal(numberProblem('One shot for 2,300 HP', 'Um tiro de 2,300 de Vida', 'pt-br'), '');
  assert.match(numberProblem('One shot for 2,300 HP', 'Um tiro de 2.400 de Vida', 'pt-br'), /2300/);
  assert.match(numberProblem('(2) 10%\n(4) 20%', '(2) 20%'), /4/);
});

for (const locale of Object.keys(TABLES)) {
  test(`${locale}: every champion, trait, item and augment has a name and its text`, () => {
    const bad: string[] = [];
    for (const { kind, api, e, en, entry, text } of texts(locale)) {
      if (!entry?.name) bad.push(`${api}: no name`);
      if (kind === 'champions' && e.ability?.nameEn && !entry?.abilityName) bad.push(`${api}: no ability name`);
      if (en && !text) bad.push(`${api}: no text`);
      else if (en && stillEnglish(en, text)) bad.push(`${api}: still English`);
    }
    assert.equal(bad.length, 0, list(bad));
  });

  test(`${locale}: the numbers are those of our English text`, () => {
    const bad: string[] = [];
    for (const { api, en, text } of texts(locale)) {
      const why = text && numberProblem(en, text, locale);
      if (why) bad.push(`${api}: ${why}\n   ${en.slice(0, 200)}\n   ${text.slice(0, 200)}`);
    }
    assert.equal(bad.length, 0, list(bad));
  });

  test(`${locale}: unlock conditions and hand-written comp lines keep their numbers`, () => {
    const bad: string[] = [];
    for (const c of dataset.champions as Array<{ apiName: string; unlockConditionEn?: string }>) {
      if (!c.unlockConditionEn) continue;
      const unlock = TABLES[locale].champions[c.apiName]?.unlock;
      const why = unlock ? numberProblem(c.unlockConditionEn, unlock, locale) : 'no translation';
      if (why) bad.push(`${c.apiName}: ${why}: ${unlock ?? c.unlockConditionEn}`);
      const level = /^Req\. Lvl (\d+)/.exec(c.unlockConditionEn)?.[1];
      if (unlock && (LEVEL_PREFIX.exec(unlock)?.[1] ?? '') !== (level ?? '')) bad.push(`${c.apiName}: level not read from "${unlock}"`);
    }
    // A comp may be newer than its translation (it shows in English until then); a wrong number may not be there
    for (const [en, text] of Object.entries(TABLES[locale].comps)) {
      const why = numberProblem(en, text, locale);
      if (why) bad.push(`${why}: ${en.slice(0, 120)} → ${text.slice(0, 120)}`);
    }
    assert.ok(Object.keys(TABLES[locale].comps).length > 200, 'comp lines are in the table');
    assert.equal(bad.length, 0, list(bad));
  });

  test(`${locale}: no template leftovers, the same stat labels and trait rows`, () => {
    const bad: string[] = [];
    for (const { api, en, text } of texts(locale)) {
      const why = text && textProblem(en, text, (labels as Record<string, Record<string, string>>)[locale]);
      if (why) bad.push(`${api}: ${why}\n   ${text.slice(0, 200)}`);
    }
    assert.equal(bad.length, 0, list(bad));
  });
}
