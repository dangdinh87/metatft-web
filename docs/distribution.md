# Phân phối bài viết + lịch sử hạng

Hai tính năng chạy trong cron 15 phút của Worker (`worker/index.ts`, hàm `runCronExtras`). Cả hai đứng riêng khỏi vòng crawl: lỗi ở đây không bao giờ làm hỏng crawl.

## 1. Đăng bài lên Telegram channel + Discord

Mã nguồn: `src/lib/distribution/`. Mỗi kênh chỉ bật khi đủ secret; thiếu thì bỏ qua im lặng, và nếu cả hai đều tắt thì bước này không đụng tới database.

| Biến | Dùng cho | Ghi chú |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | Telegram | Dùng chung bot đang nhận báo lỗi (`telegram-notify.ts`). Bot phải là admin của channel. |
| `TELEGRAM_CHANNEL_ID` | Telegram | `@tenchannel` hoặc id số `-100...`. Khác `TELEGRAM_CHAT_ID` (chat nhận báo lỗi nội bộ). |
| `DISCORD_WEBHOOK_URL` | Discord | `https://discord.com/api/webhooks/{id}/{token}` (tạo ở Channel > Integrations > Webhooks). Chỉ nhận đúng định dạng này. |

Đặt secret: `npx wrangler secret put TELEGRAM_CHANNEL_ID` (tương tự `DISCORD_WEBHOOK_URL`). Không ghi giá trị vào repo (repo public).

Hai loại bài:

- **Bài mới.** Gồm bài trong `articles-index.ts` và bài tự động ở D1 (`auto_articles`, status `published`). Chỉ đăng bài có `publishedAt` trong 3 ngày gần nhất, và nếu có `coversDate` thì phải trong 7 ngày (bài tóm tắt patch cũ viết bù sẽ không bị đăng như bài mới). Tối đa 2 bài mỗi tick, đăng theo thứ tự thời gian.
- **Top 5 đội hình tuần.** Thứ Hai từ 09:00 giờ Việt Nam (Asia/Saigon, UTC+7), lấy từ bảng tier list đã tính (toàn cầu). Bỏ qua đội hình mẫu chưa có dữ liệu thật và đội hình độ tin cậy thấp. Chỉ in bậc, hạng trung bình, tỉ lệ top 4; không in số trận. Nếu tick 09:00 lỗi, các tick sau trong ngày Thứ Hai thử lại.

Chống đăng trùng: bảng `distribution_state` (`post_key` = `article:{slug}` hoặc `weekly:{YYYY-MM-DD}`, cột `channels` ghi kênh đã nhận). Kênh lỗi thì tick sau thử lại đúng kênh đó; kênh đã nhận không nhận lần hai. Bật một kênh muốn đăng lại bài cũ thì xoá dòng tương ứng.

Lần đầu bật kênh không "phát lại kho bài": cửa sổ 3 ngày ở trên chính là mốc.

## 2. Lịch sử hạng / LP

- Bảng `rank_snapshots` (`puuid, region, tier, rank, lp, captured_at`), mỗi người tối đa một dòng mỗi 6 giờ. Không gọi thêm Riot API.
- Nguồn: (a) `crawl_players`, tức bảng xếp hạng Cao Thủ trở lên mà crawler đã tải, chỉ cho người crawler đã quét, chạy mỗi giờ, tối đa 600 dòng mỗi lần; (b) lần tra cứu hồ sơ gần nhất (`players_cache`, có cả bậc phụ I-IV) khi ai đó mở hồ sơ. `captured_at` là lúc dữ liệu được tải, không phải lúc sao chép.
- Hạng dưới Cao Thủ chỉ có điểm từ nguồn (b), vì `crawl_players` không lưu bậc phụ.
- API: `GET /api/tft/rank-history?region=VN2&riotId=Ten%23TAG` trả `{ points: [{ t, tier, rank, lp }] }` (cũ đến mới). Chỉ đọc D1, không tốn Riot key.
- Biểu đồ trên trang hồ sơ ẩn khi có ít hơn 2 điểm.

## Migration

`migrations/0005_rank_snapshots.sql` tạo cả `rank_snapshots` và `distribution_state`. Worker cũng tự tạo hai bảng (`IF NOT EXISTS`) khi khởi động, nhưng vẫn nên áp migration: `npx wrangler d1 migrations apply metatft-db --remote`.
