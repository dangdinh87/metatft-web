import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Champion, ChampionAbility, RegionCode } from '../../types/tft';
import { LOCALES, isSiteLang, langFromPathname, swapLocalePrefix, type SiteLang } from '../seo/site-config';
import { EXTRA_DICTIONARIES, EXTRA_DICTIONARIES_SET, SET_SPECIFIC_KEYS } from './dictionaries';
import { setActiveLocale } from './tx';
import { ACTIVE_SET, onActiveSetChange } from '../../data/set-registry';

export type Language = 'vi' | 'en';

const STORAGE_KEY = 'metatft_lang';

/** UI strings. Set labels follow the active set (live or PBE), never a hardcoded number. */
function buildUiDictionary() {
  const SN = ACTIVE_SET.setNumber;
  const PBE_VI = ACTIVE_SET.status === 'pbe' ? ' (PBE, tạm)' : '';
  const PBE_EN = ACTIVE_SET.status === 'pbe' ? ' (PBE, provisional)' : '';
  const ARCHIVED = ACTIVE_SET.status === 'archive';

  return {
    vi: {
      // Brand & Navbar (5 Tabs)
      'nav.comps': 'Đội hình Meta',
      'nav.builder': 'Xếp bài',
      'nav.tools': 'Thống kê & Công cụ',
      'nav.database': `Dữ liệu Mùa ${SN}`,
      'nav.players': 'Hồ sơ kỳ thủ',
      'nav.quickSearch': 'Tìm nhanh',
      'nav.searchPlaceholder': 'Riot ID, ví dụ Tên#TAG',
      'nav.langSwitchTitle': 'Chọn ngôn ngữ',
      'footer.tagline': `METATFT · MÙA ${SN}: ${ACTIVE_SET.nameVi.toUpperCase()} · ${ACTIVE_SET.status === 'pbe' ? 'DỮ LIỆU PBE TẠM THỜI' : ARCHIVED ? 'DỮ LIỆU LƯU TRỮ' : 'DỮ LIỆU XẾP HẠNG TRỰC TIẾP'}`,
      'set18.name': ACTIVE_SET.nameVi,
      'set18.fullTitle': `Mùa ${SN}: ${ACTIVE_SET.nameVi}`,

      // Sync & Status
      'sync.live': 'Đồng bộ trực tiếp',
      'sync.bootstrap': `Dữ liệu chuẩn Mùa ${SN}${PBE_VI}`,
      'sync.syncing': 'Đang đồng bộ...',
      'sync.matchesSampled': '{count} trận Cao Thủ+',
      'sync.participantsSampled': '{count} nhà phân tích',
      'sync.updatedAt': 'Cập nhật {time}',

      // Command Palette
      'cmd.placeholder': 'Tìm tướng, đội hình, trang bị, tộc/hệ hoặc công cụ...',
      'cmd.quickNav': 'Điều hướng nhanh',
      'cmd.sectionComps': `Đội hình Meta Mùa ${SN}`,
      'cmd.sectionChamps': `Tướng Mùa ${SN}`,
      'cmd.sectionItems': 'Trang bị & Ấn',
      'cmd.sectionWisps': SN === 19 ? 'Nhạc Cụ Mùa 19' : `Bùa Rừng Mùa ${SN}`,
      'cmd.noResults': 'Không tìm thấy kết quả phù hợp.',

      // Meta Comps Tab
      'comps.title': `Bảng xếp hạng Đội hình Meta Mùa ${SN}`,
      'comps.searchPlaceholder': 'Tìm đội hình, tướng chủ lực, tộc/hệ...',
      'comps.filter.all': 'Tất cả',
      'comps.filter.fast': 'Fast 8 / 9',
      'comps.filter.reroll': 'Reroll',
      'comps.filter.emblem': 'Cần ấn',
      'comps.filter.easy': 'Dễ chơi',
      'comps.sort.tier': 'Bậc',
      'comps.sort.avgPlace': 'Hạng TB',
      'comps.sort.top4Rate': 'Tỉ lệ Top 4',
      'comps.sort.winRate': 'Tỉ lệ Top 1',
      'comps.sort.pickRate': 'Tỉ lệ chọn',
      'comps.metric.avgPlace': 'Hạng TB',
      'comps.metric.top4': 'Top 4%',
      'comps.metric.win': 'Top 1%',
      'comps.metric.pick': 'Tỉ lệ chọn',
      'comps.metric.games': 'Số trận',
      'comps.action.openBuilder': 'Xếp bài',
      'comps.action.copyCode': 'Chép mã game',
      'comps.action.copied': 'Đã chép!',
      'comps.action.compare': 'So sánh',
      'comps.action.expand': 'Chi tiết',
      'comps.action.collapse': 'Thu gọn',
      'comps.drawer.board': 'Bàn cờ chuẩn 4×7',
      'comps.drawer.early': 'Khởi đầu & Giữ máu',
      'comps.drawer.carousel': 'Ưu tiên Đi chợ',
      'comps.drawer.augments': 'Lõi nên chọn',
      'comps.drawer.bis': 'Bộ 3 đồ tốt nhất',
      'comps.drawer.starRates': 'Tỉ lệ nâng sao & Hạng TB',
      'comps.drawer.heatmap': 'Bản đồ nhiệt vị trí (Hex Heatmap)',
      'comps.drawer.lv9Cap': 'Tướng kẹp thêm Cấp 9',
      'comps.drawer.guide': 'Lộ trình vận hành theo Vòng',
      'comps.drawer.whenToPlay': 'Điều kiện chốt bài',
      'comps.difficulty.easy': 'Dễ',
      'comps.difficulty.medium': 'Trung bình',
      'comps.difficulty.hard': 'Khó',
      'comps.contested.high': 'Tranh bài Cao',
      'comps.contested.medium': 'Tranh bài Vừa',
      'comps.contested.low': 'Ít tranh bài',

      // Team Builder Tab
      'builder.title': 'Xếp bài 4×7',
      'builder.compNamePlaceholder': 'Đặt tên đội hình...',
      'builder.targetLevel': 'Cấp độ',
      'builder.slotsUsed': 'Ô trên sân',
      'builder.totalGold': 'Tổng vàng',
      'builder.shopOdds': 'Tỉ lệ Cửa hàng',
      'builder.mirrorBoard': 'Đảo chiều',
      'builder.clearBoard': 'Xóa sân',
      'builder.saveComp': 'Lưu bài',
      'builder.savedComps': 'Đã lưu',
      'builder.importCode': 'Nhập mã',
      'builder.copyShareLink': 'Link chia sẻ',
      'builder.copyRiotCode': 'Mã Team Planner',
      'builder.exportPoster': 'Tải ảnh 1200×630',
      'builder.synergies': 'Tộc / Hệ kích hoạt',
      'builder.noSynergies': 'Đặt tướng lên sân 4×7 để tính mốc Tộc / Hệ.',
      'builder.diagnostics': 'Chẩn đoán đội hình',
      'builder.diag.frontline': 'Chống chịu',
      'builder.diag.frontlineTip': 'Ít nhất 2 đồ thủ trên tuyến đầu',
      'builder.diag.carry': 'Chủ lực (BiS)',
      'builder.diag.carryTip': 'Lắp 3 đồ chuẩn cho chủ lực',
      'builder.diag.antiHeal': 'Giảm hồi máu',
      'builder.diag.antiHealTip': 'Áo Choàng Lửa / Quỷ Thư / Bùa Đỏ',
      'builder.diag.shred': 'Xuyên Giáp / KP',
      'builder.diag.shredTip': 'Cung Xanh / Nỏ Sét / Trượng Hư Vô',
      'builder.luxElement': 'Nguyên tố Lux Thế Thần',
      'builder.champSearch': 'Tìm tướng hoặc tộc/hệ...',
      'builder.itemSearch': 'Tìm trang bị...',

      // Stats Explorer & Rank Tools Tab
      'tools.sub.explorer': 'Thống kê Meta',
      'tools.sub.spot': 'AI Phân tích thế trận',
      'tools.sub.augmentPicker': 'Cố vấn chọn lõi',
      'tools.sub.slam': 'Cố vấn ghép đồ',
      'tools.sub.odds': 'Xác suất Roll tướng',
      'stats.entity.units': 'Tướng',
      'stats.entity.items': 'Trang bị',
      'stats.entity.traits': 'Tộc / Hệ',
      'stats.entity.augments': 'Lõi công nghệ',
      'stats.col.rank': '#',
      'stats.col.tier': 'Bậc',
      'stats.col.name': 'Tên',
      'stats.col.cost': 'Giá',
      'stats.col.games': 'Số trận',
      'stats.col.avgPlace': 'Hạng TB',
      'stats.col.placeDelta': 'Chênh lệch',
      'stats.col.top4Rate': 'Top 4%',
      'stats.col.winRate': 'Top 1%',
      'stats.col.pickRate': 'Tỉ lệ chọn',
      'stats.col.placeHist': 'Phân bố #1→#8',
      'stats.col.topPairings': 'Kết hợp tốt nhất',
      'stats.searchPlaceholder': 'Lọc theo tên...',

      // Database Tab
      'db.sub.champions': 'Tướng',
      'db.sub.traits': 'Tộc / Hệ',
      'db.sub.items': 'Trang bị & Bảng ghép',
      'db.sub.wisps': SN === 19 ? 'Nhạc Cụ Mùa 19' : `Bùa Rừng Mùa ${SN}`,
      'db.sub.augments': 'Lõi công nghệ',
      'db.sub.universe': 'Vũ Trụ ĐTCL',
      'db.champSearch': 'Tìm tên tướng, tộc/hệ, kỹ năng...',
      'db.traitAll': 'Tộc/Hệ: Tất cả',
      'db.traitOrigin': 'Tộc',
      'db.traitClass': 'Hệ',
      'db.traitUnique': 'Độc nhất',
      'db.recipeMatrix': 'Bảng ghép đồ 10×10',

      // Player Profile & Leaderboard Tab
      'players.mode.profile': 'Tra cứu Hồ sơ',
      'players.mode.leaderboard': 'BXH Thách Đấu {region}',
      'players.searchPlaceholder': 'Nhập Riot ID, ví dụ Tên#TAG',
      'players.searchBtn': 'Tra cứu',
      'players.searching': 'Đang tải...',
      'players.featured': 'Cao thủ nổi bật:',
      'players.regionRank': 'Hạng #{rank} {region}',
      'players.topPercent': 'Top {pct}%',
      'players.gamesPlayed': 'Tổng số trận',
      'players.recent20': 'Phân bố 20 trận gần nhất',
      'players.lpTrend': 'Biểu đồ xu hướng ĐNG (LP)',
      'players.signatures': 'Tướng & Tộc/Hệ thuận tay',
      'players.leakFinder': 'Phân tích điểm nghẽn leo rank (AI Coach)',
      'players.radar.economy': 'Kinh tế',
      'players.radar.itemization': 'Lên đồ',
      'players.radar.flexibility': 'Xoay bài',
      'players.radar.tempo': 'Nhịp độ',
      'players.radar.endgame': 'Cuối trận',
      'players.matchHistory': 'Lịch sử đấu xếp hạng',
      'players.view8Lobby': 'Xem 8 nhà',
      'players.hide8Lobby': 'Thu gọn',
      'players.emptySearch': 'Nhập đúng Tên#Tag và máy chủ để tra cứu lịch sử đấu.',
      'players.errorNotFound':
        'Không tìm thấy kỳ thủ này trên máy chủ đã chọn. Vui lòng kiểm tra lại đúng Tên#Tag và khu vực.',
      'players.errorRateLimit': 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít giây.',

      // Tooltips & Shared Labels
      'tooltip.cost': '{cost} Vàng',
      'tooltip.mana': 'Năng lượng',
      'tooltip.range': 'Tầm đánh',
      'tooltip.hp': 'Máu',
      'tooltip.ad': 'SMCK',
      'tooltip.armor': 'Giáp',
      'tooltip.mr': 'Kháng phép',
      'tooltip.as': 'Tốc đánh',
      'tooltip.bisItems': 'Trang bị khuyên dùng',
      'tooltip.recipe': 'Công thức ghép',
      'tooltip.emblem': 'Ấn tộc / hệ',
      'tooltip.championsInTrait': 'Tướng thuộc Tộc / Hệ',
      'tooltip.stages': 'Vòng xuất hiện',
      'item.cat.component': 'Mảnh trang bị',
      'item.cat.craftable': 'Trang bị ghép',
      'item.cat.emblem': 'Ấn tộc hệ',
      'item.cat.artifact': 'Tạo tác',
      'item.cat.radiant': 'Ánh sáng',
      'aug.level.1': 'Bạc',
      'aug.level.2': 'Vàng',
      'aug.level.3': 'Kim Cương',
      'trait.style.6': 'Kim Cương',
      'trait.style.5': 'Vàng',
      'trait.style.4': 'Độc nhất',
      'trait.style.3': 'Bạc',
      'trait.style.1': 'Đồng',
      'trait.style.0': 'Chưa kích',

      // Regions
      'region.GLOBAL': 'Toàn cầu',
      'region.VN2': 'Việt Nam (VN2)',
      'region.KR': 'Hàn Quốc (KR)',
      'region.NA1': 'Bắc Mỹ (NA1)',
      'region.EUW1': 'Tây Âu (EUW1)',
      'region.OC1': 'Châu Đại Dương (OC1)',
      'region.JP1': 'Nhật Bản (JP1)',

      // Rank Tiers
      'rank.CHALLENGER': 'Thách Đấu',
      'rank.GRANDMASTER': 'Đại Cao Thủ',
      'rank.MASTER': 'Cao Thủ',
      'rank.DIAMOND': 'Kim Cương',
      'rank.EMERALD': 'Lục Bảo',
      'rank.ALL': 'Mọi rank',
      'rank.PLATINUM': 'Bạch Kim',
      'rank.GOLD': 'Vàng',
      'rank.SILVER': 'Bạc',
      'rank.BRONZE': 'Đồng',
      'rank.IRON': 'Sắt',
      'rank.UNRANKED': 'Chưa xếp hạng',
    },
    en: {
      // Brand & Navbar (5 Tabs)
      'nav.comps': 'Meta comps',
      'nav.builder': 'Team builder',
      'nav.tools': 'Stats & Tools',
      'nav.database': `Set ${SN} Database`,
      'nav.players': 'Player lookup',
      'nav.quickSearch': 'Quick search',
      'nav.searchPlaceholder': 'Riot ID, e.g. Name#TAG',
      'nav.langSwitchTitle': 'Choose language',
      'footer.tagline': `METATFT · SET ${SN}: ${ACTIVE_SET.nameEn.toUpperCase()} · ${ACTIVE_SET.status === 'pbe' ? 'PROVISIONAL PBE DATA' : ARCHIVED ? 'ARCHIVED DATA' : 'LIVE RANKED TELEMETRY'}`,
      'set18.name': ACTIVE_SET.nameEn,
      'set18.fullTitle': `Set ${SN}: ${ACTIVE_SET.nameEn}`,

      // Sync & Status
      'sync.live': 'Ranked data sync',
      'sync.bootstrap': `Set ${SN} baseline${PBE_EN}`,
      'sync.syncing': 'Syncing...',
      'sync.matchesSampled': '{count} Master+ Matches',
      'sync.participantsSampled': '{count} Boards Analyzed',
      'sync.updatedAt': 'Updated {time}',

      // Command Palette
      'cmd.placeholder': 'Search champions, meta comps, items, traits, or tools...',
      'cmd.quickNav': 'Quick navigation',
      'cmd.sectionComps': `Set ${SN} meta comps`,
      'cmd.sectionChamps': `Set ${SN} Champions`,
      'cmd.sectionItems': 'Items & Emblems',
      'cmd.sectionWisps': SN === 19 ? 'Set 19 instruments' : `Set ${SN} forest wisps`,
      'cmd.noResults': 'No matching results found.',

      // Meta Comps Tab
      'comps.title': `Set ${SN} meta team compositions`,
      'comps.searchPlaceholder': 'Search comps, carry champions, traits...',
      'comps.filter.all': 'All',
      'comps.filter.fast': 'Fast 8 / 9',
      'comps.filter.reroll': 'Reroll',
      'comps.filter.emblem': 'Emblem req',
      'comps.filter.easy': 'Easy to Play',
      'comps.sort.tier': 'Tier',
      'comps.sort.avgPlace': 'Avg place',
      'comps.sort.top4Rate': 'Top 4 Rate',
      'comps.sort.winRate': 'Win rate',
      'comps.sort.pickRate': 'Pick rate',
      'comps.metric.avgPlace': 'Avg place',
      'comps.metric.top4': 'Top 4%',
      'comps.metric.win': 'Win%',
      'comps.metric.pick': 'Pick rate',
      'comps.metric.games': 'Games',
      'comps.action.openBuilder': 'Open builder',
      'comps.action.copyCode': 'Copy team code',
      'comps.action.copied': 'Copied!',
      'comps.action.compare': 'Compare',
      'comps.action.expand': 'Comp details',
      'comps.action.collapse': 'Collapse',
      'comps.drawer.board': '4×7 positioning',
      'comps.drawer.early': 'Early opener & tempo',
      'comps.drawer.carousel': 'Carousel priority',
      'comps.drawer.augments': 'Best augments',
      'comps.drawer.bis': 'Best 3-item builds',
      'comps.drawer.starRates': 'Star-up rates & avg place',
      'comps.drawer.heatmap': 'Hex positioning heatmap',
      'comps.drawer.lv9Cap': 'Level 9 cap units',
      'comps.drawer.guide': 'Stage-by-Stage gameplan',
      'comps.drawer.whenToPlay': 'Commit conditions',
      'comps.difficulty.easy': 'Easy',
      'comps.difficulty.medium': 'Medium',
      'comps.difficulty.hard': 'Hard',
      'comps.contested.high': 'High contested',
      'comps.contested.medium': 'Med contested',
      'comps.contested.low': 'Uncontested',

      // Team Builder Tab
      'builder.title': '4×7 team builder',
      'builder.compNamePlaceholder': 'Enter team composition name...',
      'builder.targetLevel': 'Level',
      'builder.slotsUsed': 'Board slots',
      'builder.totalGold': 'Total gold',
      'builder.shopOdds': 'Shop odds',
      'builder.mirrorBoard': 'Mirror',
      'builder.clearBoard': 'Clear',
      'builder.saveComp': 'Save',
      'builder.savedComps': 'Saved',
      'builder.importCode': 'Import code',
      'builder.copyShareLink': 'Share URL',
      'builder.copyRiotCode': 'Team Planner code',
      'builder.exportPoster': 'Export 1200×630 PNG',
      'builder.synergies': 'Active synergies',
      'builder.noSynergies': 'Place champions on the 4×7 hex grid to calculate trait breakpoints.',
      'builder.diagnostics': 'Board diagnostics',
      'builder.diag.frontline': 'Frontline',
      'builder.diag.frontlineTip': 'At least 2 tank items on frontline',
      'builder.diag.carry': 'Carry BiS',
      'builder.diag.carryTip': '3 completed items on primary carry',
      'builder.diag.antiHeal': 'Anti-Heal (Burn)',
      'builder.diag.antiHealTip': 'Sunfire Cape / Morellonomicon / Red Buff',
      'builder.diag.shred': 'Sunder / Shred',
      'builder.diag.shredTip': 'Last Whisper / Ionic Spark / Evenshroud',
      'builder.luxElement': 'Avatar Lux element',
      'builder.champSearch': 'Search champions or traits...',
      'builder.itemSearch': 'Search items...',

      // Stats Explorer & Rank Tools Tab
      'tools.sub.explorer': 'Stats explorer',
      'tools.sub.spot': 'AI spot analyzer',
      'tools.sub.augmentPicker': 'Augment advisor',
      'tools.sub.slam': 'Item slam advisor',
      'tools.sub.odds': 'Rolldown calculator',
      'stats.entity.units': 'Units',
      'stats.entity.items': 'Items',
      'stats.entity.traits': 'Traits',
      'stats.entity.augments': 'Augments',
      'stats.col.rank': '#',
      'stats.col.tier': 'Tier',
      'stats.col.name': 'Name',
      'stats.col.cost': 'Cost',
      'stats.col.games': 'Games',
      'stats.col.avgPlace': 'Avg place',
      'stats.col.placeDelta': 'Place ±',
      'stats.col.top4Rate': 'Top 4%',
      'stats.col.winRate': 'Win%',
      'stats.col.pickRate': 'Pick rate',
      'stats.col.placeHist': 'Place #1→#8',
      'stats.col.topPairings': 'Best pairings',
      'stats.searchPlaceholder': 'Filter by name...',

      // Database Tab
      'db.sub.champions': 'Champions',
      'db.sub.traits': 'Traits',
      'db.sub.items': 'Items & recipe matrix',
      'db.sub.wisps': SN === 19 ? 'Set 19 instruments' : `Set ${SN} forest wisps`,
      'db.sub.augments': 'Augments',
      'db.sub.universe': 'TFT universe',
      'db.champSearch': 'Search champion, trait, or ability...',
      'db.traitAll': 'Trait: all',
      'db.traitOrigin': 'Origin',
      'db.traitClass': 'Class',
      'db.traitUnique': 'Unique',
      'db.recipeMatrix': '10×10 recipe table',

      // Player Profile & Leaderboard Tab
      'players.mode.profile': 'Player profile',
      'players.mode.leaderboard': '{region} Challenger Ladder',
      'players.searchPlaceholder': 'Riot ID, e.g. Name#TAG',
      'players.searchBtn': 'Search',
      'players.searching': 'Loading...',
      'players.featured': 'Featured Challengers:',
      'players.regionRank': 'Rank #{rank} {region}',
      'players.topPercent': 'Top {pct}%',
      'players.gamesPlayed': 'Games played',
      'players.recent20': 'Recent placement distribution',
      'players.lpTrend': 'LP progression trend',
      'players.signatures': 'Signature units & traits',
      'players.leakFinder': 'Ranked leak finder (AI coach)',
      'players.radar.economy': 'Economy',
      'players.radar.itemization': 'Itemization',
      'players.radar.flexibility': 'Flexibility',
      'players.radar.tempo': 'Tempo',
      'players.radar.endgame': 'Endgame cap',
      'players.matchHistory': 'Ranked match ledger',
      'players.view8Lobby': '8-Player Lobby',
      'players.hide8Lobby': 'Collapse',
      'players.emptySearch': 'Enter a valid Riot Name#Tag and region to inspect ranked match history.',
      'players.errorNotFound':
        'Summoner not found on the selected server. Please verify Name#Tag and region.',
      'players.errorRateLimit': 'Too many requests. Please try again in a few seconds.',

      // Tooltips & Shared Labels
      'tooltip.cost': '{cost} Gold',
      'tooltip.mana': 'Mana',
      'tooltip.range': 'Range',
      'tooltip.hp': 'Health',
      'tooltip.ad': 'Attack damage',
      'tooltip.armor': 'Armor',
      'tooltip.mr': 'Magic resist',
      'tooltip.as': 'Attack speed',
      'tooltip.bisItems': 'Recommended BiS',
      'tooltip.recipe': 'Recipe',
      'tooltip.emblem': 'Trait emblem',
      'tooltip.championsInTrait': 'Trait champions',
      'tooltip.stages': 'Offered Stages',
      'item.cat.component': 'Component',
      'item.cat.craftable': 'Craftable item',
      'item.cat.emblem': 'Trait emblem',
      'item.cat.artifact': 'Artifact',
      'item.cat.radiant': 'Radiant Item',
      'aug.level.1': 'Silver',
      'aug.level.2': 'Gold',
      'aug.level.3': 'Prismatic',
      'trait.style.6': 'Prismatic',
      'trait.style.5': 'Gold',
      'trait.style.4': 'Unique',
      'trait.style.3': 'Silver',
      'trait.style.1': 'Bronze',
      'trait.style.0': 'Inactive',

      // Regions
      'region.GLOBAL': 'Global',
      'region.VN2': 'Vietnam (VN2)',
      'region.KR': 'Korea (KR)',
      'region.NA1': 'North America (NA1)',
      'region.EUW1': 'EU West (EUW1)',
      'region.OC1': 'Oceania (OC1)',
      'region.JP1': 'Japan (JP1)',

      // Rank Tiers
      'rank.CHALLENGER': 'Challenger',
      'rank.GRANDMASTER': 'Grandmaster',
      'rank.MASTER': 'Master',
      'rank.DIAMOND': 'Diamond',
      'rank.EMERALD': 'Emerald',
      'rank.ALL': 'All ranks',
      'rank.PLATINUM': 'Platinum',
      'rank.GOLD': 'Gold',
      'rank.SILVER': 'Silver',
      'rank.BRONZE': 'Bronze',
      'rank.IRON': 'Iron',
      'rank.UNRANKED': 'Unranked',
    },
  } as const;
}

/** Live binding: rebuilt when the active set switches in place. */
export let UI_DICTIONARY = buildUiDictionary();
onActiveSetChange(() => {
  UI_DICTIONARY = buildUiDictionary();
});

export type TranslationKey = keyof ReturnType<typeof buildUiDictionary>['vi'];

const ROLE_EN_FALLBACK: Record<string, string> = {
  Tank: 'Tank',
  ADCarry: 'AD marksman',
  ADFighter: 'AD fighter',
  APFighter: 'Magic fighter',
  APCaster: 'Magic caster',
  'Chống chịu': 'Tank',
  'Xạ thủ STVL': 'AD marksman',
  'Đấu sĩ STVL': 'AD fighter',
  'Đấu sĩ Phép': 'Magic fighter',
  'Pháp sư SMPT': 'Magic caster',
};

const ROLE_VI_FALLBACK: Record<string, string> = {
  Tank: 'Chống chịu',
  ADCarry: 'Xạ thủ STVL',
  ADFighter: 'Đấu sĩ STVL',
  APFighter: 'Đấu sĩ Phép',
  APCaster: 'Pháp sư SMPT',
};

/**
 * The URL is the source of truth for the locale so server-rendered HTML and the client always agree:
 * "/ko/..." → Korean, "/en/..." → English, unprefixed → Vietnamese. Legacy "?lang=" links are still
 * honoured (App rewrites them to the matching path on first render).
 */
function localeFromLocation(): SiteLang | null {
  if (typeof window === 'undefined') return null;
  const { pathname, search } = window.location;
  const fromPath = langFromPathname(pathname);
  if (fromPath !== 'vi') return fromPath;
  const urlLang = new URLSearchParams(search).get('lang')?.toLowerCase();
  if (isSiteLang(urlLang)) return urlLang;
  return null;
}

function readInitialLocale(): SiteLang {
  return localeFromLocation() ?? 'vi';
}

function sanitizeCDragonText(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/,\s*(?<!\d)%\s*\(/g, ' (+')
    .replace(/,\s*(?<!\d)%(?=\s|$|[.,;])/g, '')
    .replace(/(^|[\s(])(?<!\d)%\s+/g, '$1')
    .replace(/\(\s*\)/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function formatTemplate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    params[key] !== undefined ? String(params[key]) : `{${key}}`
  );
}

export interface LanguageContextValue {
  /**
   * Content language ('vi' | 'en') — drives entity names and the inline `lang === 'en'` copy in
   * components. Locales without their own dataset (ko, ja, …) render English content.
   */
  lang: Language;
  /** Full site locale (URL prefix, UI dictionary, SEO). */
  locale: SiteLang;
  setLocale: (locale: SiteLang) => void;
  /** A language switch is navigating to the new locale's URL (pickers show a spinner meanwhile). */
  switchingLocale: boolean;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: (key: TranslationKey | (string & {}), params?: Record<string, string | number>) => string;
  locName: (entity?: { name: string; nameEn?: string } | null) => string;
  locDesc: (entity?: { desc: string; descEn?: string } | null) => string;
  locAbilityName: (
    champOrAbility?:
      | Pick<Champion, 'ability'>
      | Pick<ChampionAbility, 'name' | 'nameEn'>
      | null
  ) => string;
  locAbilityDesc: (
    champOrAbility?:
      | Pick<Champion, 'ability'>
      | Pick<ChampionAbility, 'desc' | 'descEn'>
      | null
  ) => string;
  locRole: (
    champOrRole?: Pick<Champion, 'role' | 'roleLabel' | 'roleLabelEn'> | string | null
  ) => string;
  locRegion: (region: RegionCode) => string;
  locTierName: (tierNameOrKey: string) => string;
}

function buildContextHelpers(
  locale: SiteLang,
  setLocale: (next: SiteLang) => void,
  setLang: (next: Language) => void,
  toggleLang: () => void
): Omit<LanguageContextValue, 'switchingLocale'> {
  const lang: Language = LOCALES[locale].contentLang;
  const localeDict = (EXTRA_DICTIONARIES[locale] ?? {}) as Record<string, string>;
  const dict = UI_DICTIONARY[lang] as Record<string, string>;
  const fallbackDict = UI_DICTIONARY.vi as Record<string, string>;

  const t = (
    key: TranslationKey | (string & {}),
    params?: Record<string, string | number>
  ): string => {
    const setMatches = ACTIVE_SET.setNumber === EXTRA_DICTIONARIES_SET && ACTIVE_SET.status === 'live';
    const localized = !setMatches && SET_SPECIFIC_KEYS.has(key) ? undefined : localeDict[key];
    const raw = localized ?? dict[key] ?? fallbackDict[key] ?? key;
    return formatTemplate(raw, params);
  };

  const locName = (entity?: { name: string; nameEn?: string } | null): string => {
    if (!entity) return '';
    return lang === 'en' ? entity.nameEn || entity.name : entity.name;
  };

  const locDesc = (entity?: { desc: string; descEn?: string } | null): string => {
    if (!entity) return '';
    const text = lang === 'en' ? entity.descEn || entity.desc : entity.desc;
    return sanitizeCDragonText(text);
  };

  const locAbilityName = (
    champOrAbility?:
      | Pick<Champion, 'ability'>
      | Pick<ChampionAbility, 'name' | 'nameEn'>
      | null
  ): string => {
    if (!champOrAbility) return '';
    const ability = 'ability' in champOrAbility ? champOrAbility.ability : champOrAbility;
    if (!ability) return '';
    return lang === 'en' ? ability.nameEn || ability.name : ability.name;
  };

  const locAbilityDesc = (
    champOrAbility?:
      | Pick<Champion, 'ability'>
      | Pick<ChampionAbility, 'desc' | 'descEn'>
      | null
  ): string => {
    if (!champOrAbility) return '';
    const ability = 'ability' in champOrAbility ? champOrAbility.ability : champOrAbility;
    if (!ability) return '';
    const text = lang === 'en' ? ability.descEn || ability.desc : ability.desc;
    return sanitizeCDragonText(text);
  };

  const locRole = (
    champOrRole?: Pick<Champion, 'role' | 'roleLabel' | 'roleLabelEn'> | string | null
  ): string => {
    if (!champOrRole) return '';
    if (typeof champOrRole === 'string') {
      return lang === 'en'
        ? ROLE_EN_FALLBACK[champOrRole] || champOrRole
        : ROLE_VI_FALLBACK[champOrRole] || champOrRole;
    }
    if (lang === 'en') {
      return (
        champOrRole.roleLabelEn ||
        ROLE_EN_FALLBACK[champOrRole.role] ||
        champOrRole.roleLabel ||
        champOrRole.role
      );
    }
    return (
      champOrRole.roleLabel ||
      ROLE_VI_FALLBACK[champOrRole.role] ||
      champOrRole.role
    );
  };

  const locRegion = (region: RegionCode): string => {
    return t(`region.${region}` as TranslationKey);
  };

  const locTierName = (tierNameOrKey: string): string => {
    if (!tierNameOrKey) return t('rank.UNRANKED');
    if (lang === 'vi') return tierNameOrKey;
    const upper = tierNameOrKey.toUpperCase();
    const divMatch = tierNameOrKey.match(/\b(IV|III|II|I)\b/);
    const divSuffix = divMatch ? ` ${divMatch[1]}` : '';
    // Riot tier → dictionary key; every locale's dictionary carries its official rank names
    const rankKey = (key: string) => t(`rank.${key}` as TranslationKey);
    if (upper.includes('CHALLENGER') || upper.includes('THÁCH ĐẤU')) return rankKey('CHALLENGER');
    if (upper.includes('GRANDMASTER') || upper.includes('ĐẠI CAO THỦ')) return rankKey('GRANDMASTER');
    if (upper.includes('MASTER') || upper.includes('CAO THỦ')) return rankKey('MASTER');
    if (upper.includes('DIAMOND') || upper.includes('KIM CƯƠNG')) return `${rankKey('DIAMOND')}${divSuffix}`;
    if (upper.includes('EMERALD') || upper.includes('LỤC BẢO')) return `${rankKey('EMERALD')}${divSuffix}`;
    if (upper.includes('PLATINUM') || upper.includes('BẠCH KIM')) return `${rankKey('PLATINUM')}${divSuffix}`;
    if (upper.includes('GOLD') || upper.includes('VÀNG')) return `${rankKey('GOLD')}${divSuffix}`;
    if (upper.includes('SILVER') || upper.includes('BẠC')) return `${rankKey('SILVER')}${divSuffix}`;
    if (upper.includes('BRONZE') || upper.includes('ĐỒNG')) return `${rankKey('BRONZE')}${divSuffix}`;
    if (upper.includes('IRON') || upper.includes('SẮT')) return `${rankKey('IRON')}${divSuffix}`;
    if (upper.includes('CHƯA XẾP HẠNG') || upper.includes('UNRANKED') || upper.includes('PROVISIONAL')) {
      return rankKey('UNRANKED');
    }
    return tierNameOrKey;
  };

  return {
    lang,
    locale,
    setLocale,
    setLang,
    toggleLang,
    t,
    locName,
    locDesc,
    locAbilityName,
    locAbilityDesc,
    locRole,
    locRegion,
    locTierName,
  };
}

const DEFAULT_CONTEXT: LanguageContextValue = {
  ...buildContextHelpers('vi', () => undefined, () => undefined, () => undefined),
  switchingLocale: false,
};

export const LanguageContext = createContext<LanguageContextValue>(DEFAULT_CONTEXT);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // The locale is fixed for the life of a document: switching languages is a full navigation to the
  // same page under the new prefix (like op.gg / Blitz). That way the server-rendered HTML, <head>
  // and every memoized string are in the right language, with no in-place re-translation.
  const [locale] = useState<SiteLang>(() => readInitialLocale());
  const [switchingLocale, setSwitchingLocale] = useState(false);
  // tx() reads a module-level locale; keep it in sync before any child renders
  setActiveLocale(locale);

  const setLocale = useCallback(
    (next: SiteLang) => {
      if (typeof window === 'undefined' || next === locale) return;
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore storage quota errors
      }
      const url = new URL(window.location.href);
      url.searchParams.delete('lang');
      url.pathname = swapLocalePrefix(url.pathname, next);
      setSwitchingLocale(true);
      window.location.assign(url.toString());
    },
    [locale]
  );

  // Back-compat for callers that only know VI/EN
  const setLang = useCallback((next: Language) => setLocale(next), [setLocale]);

  const toggleLang = useCallback(() => {
    setLocale(locale === 'vi' ? 'en' : 'vi');
  }, [locale, setLocale]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = LOCALES[locale].htmlLang;
    }
  }, [locale]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    // History entries inside one document share its locale; if one ever differs (legacy ?lang= URLs),
    // reload so the page is rendered and translated for that locale from the start.
    const handlePopState = () => {
      const next = localeFromLocation() ?? 'vi';
      if (next !== locale) window.location.reload();
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [locale]);

  // Back from the new language restores this page from the back/forward cache: stop the spinner
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setSwitchingLocale(false);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  const value = useMemo(
    () => ({ ...buildContextHelpers(locale, setLocale, setLang, toggleLang), switchingLocale }),
    [locale, setLocale, setLang, toggleLang, switchingLocale]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
