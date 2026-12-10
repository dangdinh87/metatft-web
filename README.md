# MetaTFT

Thống kê meta, đội hình và team builder cho Đấu Trường Chân Lý (TFT). Bản đang chạy: https://metatft.cc

React + Vite ở frontend; production chạy trên Cloudflare Workers với D1. Khi chạy local, API do một plugin của Vite phục vụ (`server/apiPlugin.ts`) với SQLite tích hợp sẵn trong Node, nên không cần Cloudflare.

## Chạy local

Cần **Node 22.5 trở lên** (dùng `node:sqlite`).

```bash
git clone https://github.com/dangdinh87/metatft-web
cd metatft-web
npm install
cp .env.example .env.local
npm run dev
```

Mở địa chỉ Vite in ra (mặc định http://localhost:5173).

### Roll Academy Preview

Mở `/roll-academy` trên địa chỉ Vite, chọn **Roll Down**, cấp 8, 60 vàng và bấm **Bắt đầu luyện**. D đổi shop, F mua XP, W đưa tướng lên sân hoặc về hàng chờ, E bán và Esc mở menu. Bài luyện chạy trong trình duyệt với bảy đối thủ mô phỏng và không cần API key.

Bộ luật Set 19.1 đang ở mức thử nghiệm. Nếu trình duyệt từ chối fullscreen, bài luyện dùng toàn bộ tab. Xem cách dùng, cách nhập ảnh Preview và các giới hạn trong [hướng dẫn Roll Academy](docs/ai/roll-academy/USAGE.md).

### Biến môi trường

Sửa trong `.env.local`. Mọi biến đều không bắt buộc:

| Biến | Dùng cho | Nếu để trống |
|---|---|---|
| `RIOT_API_KEY` | Tra người chơi, bảng xếp hạng, thu thập trận để thống kê | Tướng, trang bị, lõi và team builder vẫn chạy (dữ liệu có sẵn trong `src/data`). Thống kê trận và tra cứu người chơi sẽ trống |
| `GEMINI_API_KEY`, `CF_AIG_*` | Chatbot trợ lý, phân tích AI | Tắt các tính năng AI |
| `TELEGRAM_*` | Nhận báo lỗi từ nút 🚩 | Không gửi báo lỗi |
| `VIETAPI_KEY` (`VIETAPI_CHAT_MODEL` tuỳ chọn) | Dự phòng của Choncc sau Workers AI, và của cron tin tức | Choncc dự phòng bằng Gemini như trước |
| `CHATLOG_SALT` | Muối băm mã cuộc chat Choncc và lượt thích /bai-di. Trên Worker: `npx wrangler secret put CHATLOG_SALT` | Dùng `ADMIN_SYNC_TOKEN` như trước |

Key Riot dành cho dev lấy miễn phí tại https://developer.riotgames.com và **hết hạn sau 24 giờ**.

Database local `data/metatft.db` tự tạo đủ bảng ở lần chạy đầu.

## Lệnh

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy local |
| `npm run check` | Typecheck (app + Worker), ESLint, build. Chạy trước khi mở PR |
| `npm run test:all` | Mọi bộ `test:*`. CI chạy lệnh này trước khi deploy: một bộ đỏ là main không lên production |
| `node scripts/extract-tx-phrases.mjs --missing <ko\|ja\|zh-tw\|th\|id\|pt-br\|es>` | Câu `tx()` chưa có bản dịch. Thêm bằng `--build <thư mục {locale}.json>`; thiếu là `test:phrasebook` đỏ và CI chặn deploy |
| `npm run sync-data` | Lấy lại dữ liệu game từ CommunityDragon |

## Cấu trúc

- `src/`: ứng dụng React, dữ liệu game (`src/data`), logic thống kê và SEO (`src/lib`)
- `server/`: API cho môi trường local (Vite plugin)
- `worker/`: Cloudflare Worker cho production (SSR cho SEO, API, cron thu thập trận)
- `migrations/`: schema D1/SQLite
- `scripts/`: script dữ liệu và deploy

## Lưu ý

- Không commit `.env*` (trừ `.env.example`), `data/` hay `profile/`: chứa key, token và dữ liệu người chơi.
- Deploy production (`npm run deploy`) cần quyền vào tài khoản Cloudflare của chủ dự án.
