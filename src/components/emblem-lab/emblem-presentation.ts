import { txViEn } from '../../lib/i18n/tx';
import { EMBLEM_LEVELS } from '../../lib/emblem-lab/types';
import type { EmblemIssue, EmblemPlan, EmblemProgression, EmblemProgressionStep, EmblemStrategy, EmblemUnused } from '../../lib/emblem-lab/types';
import type { BoardUnit } from '../../types/tft';

export const LEVELS = EMBLEM_LEVELS;

export function strategyName(strategy: EmblemStrategy) {
  switch (strategy) {
    case 'overall': return txViEn('Best overall', 'Tổng thể');
    case 'emblem-value': return txViEn('Emblem value', 'Tận dụng ấn');
    case 'stable-top-four': return txViEn('Stable core', 'Khung ổn định');
    case 'high-ceiling': return txViEn('High ceiling', 'Trần sức mạnh');
    case 'budget': return txViEn('Budget friendly', 'Tiết kiệm');
    case 'creative': return txViEn('Creative comp', 'Đội hình sáng tạo');
  }
}

export function provenanceName(kind: EmblemPlan['provenance']['kind']) {
  switch (kind) {
    case 'guide': return txViEn('Editorial guide', 'Đội hình hướng dẫn');
    case 'meta-variant': return txViEn('Variant of a guide core', 'Biến thể từ đội hình mẫu');
    case 'discovered': return txViEn('Algorithmic discovery', 'Đội hình do thuật toán tìm');
    case 'ranked': return txViEn('Exact observed Ranked board', 'Đội hình Ranked được quan sát');
  }
}

export function reasonText(reason: EmblemPlan['reasons'][number]) {
  switch (reason) {
    case 'seed-core': return txViEn('Keeps a guide core', 'Giữ khung đội hình mẫu');
    case 'emblem-breakpoint': return txViEn('Emblems reach new breakpoints', 'Ấn giúp đạt thêm mốc tộc/hệ');
    case 'carry-and-tank': return txViEn('Has a carry and a frontline', 'Có chủ lực và tuyến trước');
    case 'preferred-carry': return txViEn('Uses your carry', 'Dùng chủ lực đã chọn');
    case 'owned-items-fit': return txViEn('Uses compatible owned items', 'Tận dụng trang bị đang có');
    case 'unlock-required': return txViEn('Requires a confirmed unlock', 'Cần mở khóa tướng đã xác nhận');
    case 'partial-board': return txViEn('Some board slots are open', 'Đội hình còn ô trống');
    case 'unused-emblems': return txViEn('Some emblems cannot be assigned', 'Một số ấn chưa gắn được');
  }
}

export function issueText(issue: EmblemIssue, names: string) {
  const detail = { names, level: issue.requiredLevel ?? '' };
  switch (issue.code) {
    case 'invalid-level': return txViEn('Choose a level from 5 to 10.', 'Chọn cấp từ 5 đến 10.');
    case 'no-emblems': return txViEn('Add at least one emblem.', 'Thêm ít nhất một ấn.');
    case 'too-many-emblems': return txViEn('This emblem count exceeds the search limit for your level.', 'Số ấn vượt giới hạn tìm kiếm ở cấp đã chọn.');
    case 'unknown-emblem': return txViEn('Some emblems are outside the verified catalog.', 'Một số ấn nằm ngoài danh mục đã xác minh.');
    case 'unsupported-held-item': return txViEn('Some owned items are outside the supported catalog.', 'Một số trang bị đang có chưa được hỗ trợ.');
    case 'too-many-items': return txViEn('This item count exceeds the search limit for your level.', 'Số trang bị vượt giới hạn tìm kiếm ở cấp đã chọn.');
    case 'invalid-required-unit': return txViEn('A required champion is unavailable. Check their unlock and set.', 'Tướng bắt buộc chưa khả dụng. Kiểm tra điều kiện mở khóa và mùa.');
    case 'required-unit-level': return txViEn('{names} requires level {level}.', '{names} yêu cầu cấp {level}.', detail);
    case 'required-unit-locked': return txViEn('Confirm the unlock for {names}.', 'Cần xác nhận đã mở khóa {names}.', detail);
    case 'required-unit-unavailable': return txViEn('{names} cannot appear in this shop. Confirm ownership if already acquired.', '{names} không xuất hiện ở shop cấp này. Hãy xác nhận nếu bạn đã sở hữu.', detail);
    case 'required-unit-family-conflict': return txViEn('Choose only one form of the same champion ({names}).', 'Chọn một dạng của cùng một tướng ({names}).', detail);
    case 'required-unit-conflict': return txViEn('{names} appears in both required and excluded champions.', '{names} có trong cả danh sách phải giữ và loại trừ.', detail);
    case 'required-units-exceed-level': return txViEn('Required champions exceed board capacity.', 'Tướng bắt buộc vượt sức chứa ở cấp đã chọn.');
    case 'invalid-preferred-carry': return txViEn('Preferred carry {names} is unavailable at this level or with these constraints.', 'Chủ lực đã chọn {names} chưa khả dụng ở cấp này hoặc với ràng buộc hiện tại.', detail);
    case 'preferred-carry-unmet': return txViEn('No valid plan using {names} as carry was found in this search.', 'Chưa tìm được phương án hợp lệ dùng {names} làm chủ lực trong lượt này.', detail);
    case 'no-legal-plan': return txViEn('No legal lineup was found for these constraints.', 'Chưa tìm được đội hình hợp lệ với các ràng buộc này.');
    case 'budget-exhausted': return txViEn('The search reached its candidate limit.', 'Đã chạm giới hạn số đội hình có thể thử.');
    case 'search-reserve-reached': return txViEn('The engine reached the shortlist limit before finding a valid plan.', 'Đã chạm giới hạn danh sách rút gọn trước khi tìm được phương án hợp lệ.');
    case 'search-timeout': return txViEn('The search reached its time limit. Completed results are shown below.', 'Đã chạm giới hạn thời gian. Các phương án đã kiểm tra được hiển thị bên dưới.');
    case 'cancelled': return txViEn('Search cancelled.', 'Đã hủy tìm kiếm.');
    case 'progression-incomplete': return txViEn('A legal progression step could not be found for every level.', 'Chưa tìm được hướng phát triển hợp lệ ở mọi cấp.');
  }
}

export function missingStepText(reason: EmblemProgression['missing'][number]['reason']) {
  switch (reason) {
    case 'constraints': return txViEn('Required champions are unavailable or exceed capacity at this level.', 'Cấp này thiếu tướng phải giữ hoặc không đủ ô đội hình.');
    case 'progression-budget': return txViEn('Reached the limit for this progression step.', 'Đã chạm giới hạn tìm kiếm cho bước này.');
    case 'timeout': return txViEn('The progression search ran out of time.', 'Đã hết thời gian tìm lộ trình.');
    case 'cancelled': return txViEn('The progression search was cancelled.', 'Đã hủy tìm lộ trình.');
    case 'no-legal-plan': return txViEn('No valid transition was found while preserving equipment on retained champions.',
      'Chưa tìm được bước hợp lệ giữ nguyên trang bị của tướng còn trên sân.');
  }
}

export function roleChangeText(reason: NonNullable<EmblemProgressionStep['carryChange']>['reason']) {
  switch (reason) {
    case 'ineligible': return txViEn('the previous holder is unavailable', 'tướng đảm nhiệm trước đó không còn khả dụng');
    case 'target-lineup': return txViEn('the previous holder is sold for this lineup', 'bán tướng đảm nhiệm trước đó để lên đội hình này');
    case 'role-reassigned': return txViEn('the previous holder keeps their equipment on the board', 'tướng đảm nhiệm trước đó vẫn trên sân và giữ trang bị');
  }
}

export function unusedText(reason: EmblemUnused['reason']) {
  switch (reason) {
    case 'native-or-duplicate': return txViEn('Native trait or duplicate grant', 'Đã có tộc/hệ này hoặc trùng ấn trên cùng tướng');
    case 'no-eligible-holder': return txViEn('No eligible holder', 'Thiếu tướng cầm ấn hợp lệ');
    case 'no-item-slots': return txViEn('No free item slots', 'Thiếu ô trang bị trống');
    case 'unknown-emblem': return txViEn('Unverified emblem', 'Ấn chưa được xác minh');
  }
}

export function planBoard(plan: EmblemPlan): BoardUnit[] {
  const columns = [3, 2, 4, 1, 5, 0, 6];
  const front = plan.units.filter((unit) => unit.position === 'front');
  const back = plan.units.filter((unit) => unit.position === 'back');
  return [
    ...front.map((unit, index) => ({ unit, row: index < 7 ? 0 : 1, col: columns[index % 7] })),
    ...back.map((unit, index) => ({ unit, row: index < 7 ? 3 : 2, col: columns[index % 7] })),
  ].map(({ unit, row, col }) => ({
    champId: unit.unitId, row, col, stars: 1, items: [...unit.emblemIds, ...unit.itemIds],
  }));
}
