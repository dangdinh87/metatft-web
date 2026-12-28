/** The one-line reason under a comp on an augment's page (src/lib/augment-comps.ts, augment-fit.ts), in the page's language. */
import { champById, itemById, tftData } from '../../data/gameData';
import type { AugmentPick } from '../../lib/augment-comps';
import { tx } from '../../lib/i18n/tx';

type LocName = (entity?: { name: string; nameEn?: string } | null) => string;

export function augmentPickText(pick: Omit<AugmentPick, 'comp'>, locName: LocName, locale: string): string {
  const list = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' });
  const units = list.format(pick.units.map((id) => locName(champById.get(id))));
  const items = list.format((pick.items ?? []).map((id) => locName(itemById.get(id))));
  const n = pick.n ?? 0;
  switch (pick.why) {
    case 'builds':
      return tx('Items made from {component}: {items} on {units}.', '{units} cầm {items}, ghép từ {component}.', { units, items, component: list.format([pick.from ?? []].flat().map((id) => locName(itemById.get(id)))) });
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
    case 'rolls':
      return tx("Needs {units} at 3 stars, and free rolls find the copies.", "Cần 3 sao {units}, có thêm lượt đổi để tìm.", { units });
    case 'levels':
      return tx("This comp goes to level {n} for {units}.", "Đội này lên cấp {n} để tìm {units}.", { n, units });
    case 'fiveCosts':
      return tx("5-costs on the board: {units}.", "Đội có tướng 5 vàng: {units}.", { units });
    case 'unlocks':
      return tx("Unlockable champions on the board: {units}.", "Đội có tướng phải mở khóa: {units}.", { units });
    case 'firstRow':
      return tx("Units in the very front row: {units}.", "Đứng ở hàng đầu tiên: {units}.", { units });
    case 'magic':
      return tx("Damage from Ability Power: {units}.", "{units} gây sát thương bằng Sức Mạnh Phép Thuật.", { units });
    case 'marksmen':
      return tx("Marksmen who hit from range: {units}.", "Có Xạ Thủ đánh từ xa: {units}.", { units });
    case 'fighters':
      return tx("Fighters and Assassins on the board: {units}.", "Đội có nhiều Đấu Sĩ và Sát Thủ: {units}.", { units });
    case 'withEmblem':
      return tx("An emblem players use here: {items} on {units}.", "Người chơi hay dùng {items}, đưa cho {units}.", { units, items });
    case 'withArtifact':
      return tx("An artifact players use here: {items} on {units}.", "Tạo tác hợp đội này: {items}, đưa cho {units}.", { units, items });
    case 'traits':
      return tx("{n} active traits on the board.", "Đội kích hoạt {n} tộc/hệ.", { n });
    case 'bronze':
      return tx("{n} traits at Bronze tier.", "Đội có {n} tộc/hệ ở mốc Đồng.", { n });
    case 'oneTrait':
      return tx("{n} champions share {trait}.", "Đội có {n} tướng cùng tộc/hệ {trait}.", { n, trait: locName(tftData.traits.find((x) => x.apiName === pick.trait)) });
  }
}
