/**
 * "Mua acc ĐTCL giá rẻ ở đâu?" (owner 17/12/2026: "nhớ có câu liên hệ mua acc giá rẻ thì show zalo tôi và nhóm
 * tôi"). Asking to buy an account gets a fixed answer with the shop's Zalo and the community Zalo group, answered
 * in the widget without the AI model: the model cannot render outside links (AssistantMarkdown only links site
 * routes), and a contact must never be made up. Vietnamese site only, like the shop banner.
 */
import { foldVi } from './official-news-intent';

/**
 * "acc" with a buying word anywhere, or "mua/bán/shop" right before an account word. "nick" and "tài khoản" alone
 * are player lookups ("tra nick ở đâu", "nick này rank bao nhiêu"), and folded "ban" is also "bạn"/"bản", so those
 * only count side by side with the verb.
 */
const NEAR = /\b(?:mua|ban|shop)\s+(?:acc|nick|tai khoan)\b/;
const ACC = /\b(?:acc|accs|account)\b/;
const BUYING = /\b(?:mua|shop|re|gia|bao nhieu|o dau|ti ni|tini)\b/;

export function isShopAccQuestion(question: string): boolean {
  const q = foldVi(question);
  return NEAR.test(q) || (ACC.test(q) && BUYING.test(q));
}

/** The fixed answer text; the widget puts the shop and Zalo buttons under it (ShopAccChatLinks). */
export const SHOP_ACC_ANSWER =
  'Bên mình có bán acc ĐTCL giá rẻ, có sẵn Tí Nị, sân đấu và linh thú. Vào **Shop Acc** để xem ảnh và giá từng acc, ưng acc nào thì nhắn Zalo admin **0977 963 775**, hoặc vào group ae cờ thủ để hỏi thêm.';
