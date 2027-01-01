/**
 * The tips on a player's profile in the page's language. The server finds the weakness and writes it in Vietnamese or
 * English (leak-heuristic.ts); these are the same sentences as phrases, so the other languages have them too.
 */
import { tx } from '../../../lib/i18n/tx';
import type { LeakFinderResult } from '../../../types/tft';

type Leak = LeakFinderResult['leaks'][number];

export function leakText(leak: Leak): { title: string; evidence: string; fix: string } {
  const n = leak.numbers ?? {};
  switch (leak.kind) {
    case 'gold':
      return {
        title: tx('Dying with unspent gold in bottom-4 games', 'Chết ôm vàng ở các trận Out Top'),
        evidence: tx('Averaged {gold}g left unspent across {games} bottom-4 (5th–8th) finishes.', 'Trung bình còn thừa {gold} vàng khi bị loại trong {games} trận hạng 5–8.', n),
        fix: tx('Below 35 HP or by Stage 4-5, roll down to 0–10g for 2★ upgrades instead of saving for interest.', 'Khi máu dưới 35 hoặc vòng 4-5, hãy roll xuống 0–10 vàng tìm nâng cấp 2★ thay vì cố giữ lãi.'),
      };
    case 'utility':
      return {
        title: tx('Low anti-heal or armor/MR shred coverage', 'Thiếu đồ giảm hồi máu / xuyên kháng'),
        evidence: tx('Anti-heal in {heal}% of games, armor/MR shred in {shred}%.', 'Chỉ {heal}% trận có đồ Vết Thương Sâu và {shred}% trận có đồ Phân Tách/Cào Xé.', n),
        fix: tx('Build Red Buff, Morellonomicon or Sunfire Cape, plus Last Whisper, Void Staff or Ionic Spark, so frontlines do not outlast your carry.', 'Ưu tiên một món Bùa Đỏ / Quỷ Thư Morello / Áo Choàng Lửa và một món Cung Xanh / Trượng Hư Vô / Nỏ Sét để không kẹt trước tuyến đầu.'),
      };
    case 'pool':
      return {
        title: tx('Narrow comp pool', 'Ít đội hình, dễ bị tranh bài'),
        evidence: tx('Only {comps} distinct comps across your last {games} games.', 'Chỉ chơi {comps} đội hình trong {games} trận gần nhất.', n),
        fix: tx('Learn one AD line and one AP line so you can pivot off whatever items you open with.', 'Luyện thêm một bài sát thương vật lý và một bài sát thương phép để đổi hướng theo mảnh đồ.'),
      };
    default:
      return { title: leak.title, evidence: leak.evidence, fix: leak.fix };
  }
}
