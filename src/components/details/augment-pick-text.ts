/** The one-line reason under a comp on an augment's page (src/lib/augment-comps.ts), in the page's language. */
import { champById, itemById } from '../../data/gameData';
import type { AugmentPick } from '../../lib/augment-comps';
import { tx } from '../../lib/i18n/tx';

type LocName = (entity?: { name: string; nameEn?: string } | null) => string;

export function augmentPickText(pick: AugmentPick, locName: LocName, locale: string): string {
  const list = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' });
  const units = list.format(pick.units.map((id) => locName(champById.get(id))));
  const items = list.format((pick.items ?? []).map((id) => locName(itemById.get(id))));
  switch (pick.why) {
    case 'builds':
      return tx('Items made from {component}: {items} on {units}.', '{units} cầm {items}, ghép từ {component}.', { units, items, component: locName(itemById.get(pick.from!)) });
    case 'stars':
      return tx('Needs {units} at 3 stars, so extra gold goes far.', 'Cần 3 sao {units}, nên rất cần vàng.', { units });
    case 'copies':
      return tx('Needs {units} at 3 stars: each copy is one less to find.', 'Cần 3 sao {units}, mỗi bản sao bớt được một lần tìm.', { units });
    case 'level8':
      return tx('Extra gold gets you to level 8 sooner to find {units}.', 'Vàng thêm giúp lên cấp 8 sớm để tìm {units}.', { units });
    case 'roll8':
      return tx('Free rolls at level 8 to find {units}.', 'Lên cấp 8 là có lượt đổi để tìm {units}.', { units });
    case 'fourCosts':
      return tx('Many 4-costs to find: {units}.', 'Cần tìm nhiều tướng 4 vàng: {units}.', { units });
    case 'threeCosts':
      return tx('Many 3-costs on the board: {units}.', 'Đội có nhiều tướng 3 vàng: {units}.', { units });
    case 'front':
      return tx('{units} hold the front longer, which gives {carry} more time to attack.', '{units} trụ lâu hơn ở hàng đầu, {carry} có thêm thời gian đánh.', { units, carry: locName(champById.get(pick.carry!)) });
    case 'frontRows':
      return tx('Many units in the front two rows: {units}.', 'Nhiều tướng đứng ở hai hàng đầu: {units}.', { units });
    case 'back':
      return tx('{units} stand in the back and get the full damage bonus.', '{units} đứng hàng sau, nhận trọn phần tăng sát thương.', { units });
    case 'alone':
      return tx('{units} already holds {items}. Keep this unit alone in its row.', '{units} cầm sẵn {items}. Nhớ để tướng này đứng một mình một hàng.', { units, items });
    case 'attack':
      return tx('Damage from Attack Damage: {units}.', '{units} gây sát thương bằng Sức Mạnh Công Kích.', { units });
    case 'long':
      return tx('{units} holds {items} and gets stronger the longer the fight goes.', '{units} cầm {items}, trận càng dài càng mạnh.', { units, items });
    case 'needItems':
      return tx('Many units that want items: {units}.', 'Nhiều tướng cần đồ: {units}.', { units });
    case 'holds':
      return tx('The {items} from this augment goes to {units}.', '{items} của Lõi đưa cho {units}.', { units, items });
    case 'fits':
      return tx('{units} from this augment already have a place in the comp.', '{units} của Lõi có sẵn chỗ trong đội.', { units });
  }
}
