import { tx } from '../../lib/i18n/tx';
import type { EmblemIssueCode, EmblemPlan, EmblemStrategy, EmblemUnused } from '../../lib/emblem-lab/types';
import type { BoardUnit } from '../../types/tft';

export const LEVELS = [5, 6, 7, 8, 9, 10] as const;
export const STRATEGIES = ['overall', 'emblem-value', 'stable-top-four', 'high-ceiling', 'budget', 'creative'] as const;

export function strategyName(strategy: EmblemStrategy) {
  switch (strategy) {
    case 'overall': return tx('Best overall', 'Tổng thể');
    case 'emblem-value': return tx('Emblem value', 'Tận dụng ấn');
    case 'stable-top-four': return tx('Stable core', 'Khung ổn định');
    case 'high-ceiling': return tx('High ceiling', 'Trần sức mạnh');
    case 'budget': return tx('Budget friendly', 'Tiết kiệm');
    case 'creative': return tx('Creative comp', 'Đội hình sáng tạo');
  }
}

export function provenanceName(kind: EmblemPlan['provenance']['kind']) {
  switch (kind) {
    case 'guide': return tx('Editorial guide', 'Đội hình hướng dẫn');
    case 'meta-variant': return tx('Variant of a guide core', 'Biến thể từ đội hình mẫu');
    case 'discovered': return tx('Algorithmic discovery', 'Đội hình do thuật toán tìm');
    case 'ranked': return tx('Exact observed Ranked board', 'Đội hình Ranked được quan sát');
  }
}

export function reasonText(reason: EmblemPlan['reasons'][number]) {
  switch (reason) {
    case 'seed-core': return tx('Keeps a guide core', 'Giữ khung đội hình mẫu');
    case 'emblem-breakpoint': return tx('Emblems reach new breakpoints', 'Ấn giúp đạt thêm mốc tộc/hệ');
    case 'carry-and-tank': return tx('Has a carry and a frontline', 'Có chủ lực và tuyến trước');
    case 'preferred-carry': return tx('Uses your carry', 'Dùng chủ lực đã chọn');
    case 'owned-items-fit': return tx('Uses compatible owned items', 'Tận dụng trang bị đang có');
    case 'unlock-required': return tx('Requires a confirmed unlock', 'Cần mở khóa tướng đã xác nhận');
    case 'partial-board': return tx('Some board slots are open', 'Đội hình còn ô trống');
    case 'unused-emblems': return tx('Some emblems cannot be assigned', 'Một số ấn chưa gắn được');
  }
}

export function issueText(issue: EmblemIssueCode) {
  switch (issue) {
    case 'invalid-level': return tx('Choose a level from 5 to 10.', 'Chọn cấp từ 5 đến 10.');
    case 'no-emblems': return tx('Add at least one emblem.', 'Thêm ít nhất một ấn.');
    case 'too-many-emblems': return tx('This emblem count exceeds the search limit for your level.', 'Số ấn vượt giới hạn tìm kiếm ở cấp đã chọn.');
    case 'unknown-emblem': return tx('Some emblems are outside the verified catalog.', 'Một số ấn nằm ngoài danh mục đã xác minh.');
    case 'unsupported-held-item': return tx('Some owned items are outside the supported catalog.', 'Một số trang bị đang có chưa được hỗ trợ.');
    case 'too-many-items': return tx('This item count exceeds the search limit for your level.', 'Số trang bị vượt giới hạn tìm kiếm ở cấp đã chọn.');
    case 'invalid-required-unit': return tx('A required champion is unavailable. Check their unlock and set.', 'Tướng bắt buộc chưa khả dụng. Kiểm tra điều kiện mở khóa và mùa.');
    case 'required-unit-conflict': return tx('Required and excluded champions conflict.', 'Danh sách tướng phải giữ và tướng loại trừ bị trùng.');
    case 'required-units-exceed-level': return tx('Required champions exceed board capacity.', 'Tướng bắt buộc vượt sức chứa ở cấp đã chọn.');
    case 'invalid-preferred-carry': return tx('The requested carry is unavailable.', 'Chủ lực đã chọn chưa khả dụng.');
    case 'no-legal-plan': return tx('No legal lineup was found for these constraints.', 'Chưa tìm được đội hình hợp lệ với các ràng buộc này.');
    case 'budget-exhausted': return tx('Search limit reached. Showing the best valid plans found.', 'Đã hết ngân sách tìm kiếm. Đây là các phương án hợp lệ tốt nhất đã tìm được.');
    case 'cancelled': return tx('Search cancelled.', 'Đã hủy tìm kiếm.');
    case 'progression-incomplete': return tx('A legal progression step could not be found for every level.', 'Chưa tìm được hướng phát triển hợp lệ ở mọi cấp.');
  }
}

export function unusedText(reason: EmblemUnused['reason']) {
  switch (reason) {
    case 'native-or-duplicate': return tx('Native trait or duplicate grant', 'Đã có tộc/hệ này hoặc trùng ấn trên cùng tướng');
    case 'no-eligible-holder': return tx('No eligible holder', 'Thiếu tướng cầm ấn hợp lệ');
    case 'no-item-slots': return tx('No free item slots', 'Thiếu ô trang bị trống');
    case 'unknown-emblem': return tx('Unverified emblem', 'Ấn chưa được xác minh');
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
