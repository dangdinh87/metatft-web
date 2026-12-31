/** What every counted action is called on screen. test-admin.ts fails when the site counts one that has no name here. */
import type { CountedEvent } from '../../src/lib/track-beacon';

export const ACTION_GROUPS = ['Đội hình', 'Tìm và lọc', 'Công cụ', 'Người chơi', 'Choncc', 'Icon trên điện thoại', 'Liên hệ và cộng đồng'] as const;
export type ActionGroup = (typeof ACTION_GROUPS)[number];

type Named = Exclude<CountedEvent, 'visit' | 'page_error'>;
const names: Record<ActionGroup, Partial<Record<Named, string>>> = {
  'Đội hình': {
    comp_open: 'Mở đội hình', comp_copy_code: 'Chép mã đội hình', comp_share: 'Chia sẻ đội hình', share_image: 'Lấy ảnh chia sẻ', comp_pin: 'Ghim hoặc bỏ ghim đội',
    comp_recent_open: 'Mở lại đội vừa xem', comp_patch_notes: 'Xem đội thay đổi gì ở bản mới', offbeat_like: 'Thích bài dị',
  },
  'Tìm và lọc': {
    comp_search: 'Tìm đội hình', comp_search_empty: 'Tìm mà không ra đội nào', site_search: 'Tìm ở ô trên cùng', site_search_empty: 'Ô trên cùng không ra gì', site_search_pick: 'Mở kết quả từ ô trên cùng', filter_rank: 'Lọc theo rank', filter_trait: 'Lọc theo tộc, hệ',
    filter_item: 'Lọc theo trang bị', filter_playstyle: 'Lọc theo lối chơi', filter_region: 'Lọc theo máy chủ',
  },
  'Công cụ': {
    builder_copy_code: 'Chép mã đội tự xếp', builder_share: 'Chia sẻ đội tự xếp', builder_near_open: 'Mở đội gần giống', builder_near_load: 'Xếp theo đội gần giống',
    emblem_share: 'Chia sẻ đội ghép Ấn', roll_start: 'Bắt đầu luyện roll', smeech_board_open: 'Mở đội có Smeech', cheat_sheet_image: 'Tải ảnh Sổ Tay',
  },
  'Người chơi': {
    player_search: 'Tra người chơi', player_recent_open: 'Mở lại người vừa tra', player_refresh: 'Cập nhật hồ sơ', player_match_filter: 'Lọc trận đấu', player_compare_share: 'Chia sẻ so sánh',
  },
  Choncc: { choncc_open: 'Mở Choncc', choncc_ask: 'Hỏi Choncc' },
  'Icon trên điện thoại': {
    a2hs_show: 'Thấy lời mời thêm icon', a2hs_click_strip: 'Bấm thêm từ lời mời', a2hs_click_menu: 'Bấm thêm từ menu', a2hs_installed: 'Thêm xong',
    a2hs_declined: 'Từ chối thêm', a2hs_close: 'Đóng lời mời', a2hs_launch: 'Mở web từ icon',
  },
  'Liên hệ và cộng đồng': {
    shop_open: 'Mở Shop Acc', shop_popup_show: 'Thấy popup Shop Acc', shop_popup_close: 'Tắt popup Shop Acc', shop_click_zalo: 'Hỏi mua acc qua Zalo', shop_click_telegram: 'Hỏi mua acc qua Telegram', community_zalo: 'Vào nhóm Zalo', community_discord: 'Vào Discord',
    community_facebook: 'Vào Facebook', community_tiktok: 'Vào TikTok', community_youtube: 'Vào YouTube', support_coffee: 'Mời cà phê', support_momo: 'Ủng hộ qua MoMo',
  },
};

export const ACTION_NOTES: Partial<Record<Named, string>> = {
  a2hs_installed: 'iPhone không báo khi thêm xong. Muốn biết bao nhiêu người thật sự dùng, xem "Mở web từ icon".',
  site_search_empty: 'Người ta gõ vào ô tìm ở thanh trên cùng mà không có trang, đội, tướng hay trang bị nào khớp.',
  comp_search_empty: 'Người ta gõ vào ô tìm mà danh sách không còn đội nào.',
};

export interface ActionInfo {
  id: string;
  name: string;
  group: ActionGroup;
  note?: string;
}
export const ACTIONS: ActionInfo[] = ACTION_GROUPS.flatMap((group) =>
  Object.entries(names[group]).map(([id, name]) => ({ id, name: name!, group, note: ACTION_NOTES[id as Named] }))
);
