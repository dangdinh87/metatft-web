# Bài viết (/news) — cách đăng bài

Bài viết là file trong repo, deploy cùng site. Không có trang quản trị.

## Đăng một bài mới

1. Tạo `src/content/articles/posts/{slug}.ts`:

   ```ts
   export default `
   Đoạn mở đầu...

   ## Tiêu đề mục
   Nội dung, **in đậm**, [link nội bộ](/champions/kobuko), [link ngoài](https://...).
   `;
   ```

   Không dùng dấu backtick (`) trong nội dung vì file là template string.

2. Thêm metadata vào `ENTRIES` và loader vào `BODY_LOADERS` trong `src/content/articles/articles-index.ts`.
3. Dịch sang 8 ngôn ngữ còn lại: `npm run translate-articles` (xem mục "Bản dịch" bên dưới).
4. `npm run check`, rồi deploy như bình thường.

## Metadata

| Trường | Ghi chú |
| --- | --- |
| `slug` | URL `/news/{slug}`, chữ thường không dấu. **Không đổi sau khi đăng** (mất SEO). |
| `title` | Tiêu đề và thẻ `<title>`, nên có từ khoá "ĐTCL". |
| `description` | Khoảng 150 ký tự, dùng cho meta description và đoạn trích trên thẻ bài. |
| `category` | `patch` (Cập nhật), `set` (Mùa mới), `guide` (Hướng dẫn), `news` (Tin tức). |
| `publishedAt` / `updatedAt` | `YYYY-MM-DD`, ngày mình đăng/sửa thật. Sửa nội dung đáng kể thì cập nhật `updatedAt` (dùng cho sitemap lastmod). |
| `coversDate` | Ngày Riot đăng bài gốc. Danh sách sắp theo ngày này nên tóm tắt viết muộn vẫn đúng thứ tự patch. |
| `cover` | `/art/news/{slug}.webp` (ảnh bìa bài gốc của Riot, rộng 1280px: `curl "$URL&w=1280"` rồi `cwebp -q 70`), hoặc `/art/splash/*.webp`. Dùng làm ảnh OG. |
| `coverLabel` | Chữ in hoa trên dải đen của ảnh bìa, ngắn (≤ 22 ký tự). |
| `sources` | Link bài gốc của Riot khi bài là bản tóm tắt. |

## Markdown hỗ trợ

`##`, `###`, đoạn văn, `**đậm**`, `*nghiêng*`, `` `code` ``, danh sách `-` / `1.`, `>` trích dẫn, `---`, bảng `| a | b |`, ảnh `![alt](src "chú thích")`, link `/đường-dẫn` (điều hướng trong app) hoặc `https://` (mở tab mới). Mọi thứ khác hiển thị như chữ thường. Bộ render nằm ở `src/lib/articles/article-markdown.ts`, dùng chung cho SSR và trình duyệt.

### Dạng ghi chú bản cập nhật (tự nhận, không cần cú pháp riêng)

- `55% ⇒ 60%` ở bất kỳ đâu: số cũ gạch mờ, số mới sáng. Hai bên phải là số (`1,5/2,5/4`, `22`, `30%`).
- Bảng có cột thứ 2 tên **Thay đổi** (2 hoặc 3 cột) thành danh sách thay đổi: icon (trang bị, Nâng Cấp, tướng của mùa hiện tại, tra theo tên trong cột 1), tên, mỗi phần cách nhau bằng `;` là một nhãn. Phần bắt đầu bằng "Bỏ" nhãn đỏ, "Thêm" nhãn xanh. Cột 3 (lý do) hiện mờ bên dưới, `—` thì bỏ qua. Tộc/hệ không có icon (site luôn vẽ tộc/hệ bằng huy hiệu lục giác).
- Danh sách `1.` ngay dưới `## Điểm chính` (hoặc "Ba điểm cần nhớ", "Tóm tắt nhanh") thành các ô. Mỗi mục viết `**Tiêu đề**: mô tả` hoặc `**Tiêu đề.** Mô tả`. Nếu mô tả có một `A ⇒ B` ngắn (kèm đơn vị XP/vàng/Máu/giây nếu có) thì nó thành số lớn màu vàng.
- Danh sách `-` tối đa 8 mục mà mục nào cũng là `**Nhãn**: nội dung` thành các thẻ có nhãn.
- Trang chi tiết lấy ảnh bìa làm đầu bài, tiêu đề dạng `Phần chính: phần phụ` thì phần trước dấu `:` in hoa cỡ lớn (Oswald), phần sau là dòng phụ.

### Nhúng video YouTube

Một dòng riêng, ID video 11 ký tự (phần sau `v=` trong link YouTube), tiêu đề trong ngoặc kép là tùy chọn:

```
@[youtube](dQw4w9WgXcQ "Tiêu đề video")
```

- Trang chỉ tải ảnh bìa `i.ytimg.com` (nhẹ, không cookie). Bấm vào thì thay bằng player `youtube-nocookie.com` và tự phát. Khi chưa có JS hoặc bấm giữa/Ctrl+click thì mở video trên YouTube.
- Tiêu đề hiện dưới video và là `name` của node `VideoObject` trong JSON-LD (bỏ trống thì dùng tiêu đề bài). Mỗi video khác nhau thêm một `VideoObject` với `thumbnailUrl`, `embedUrl`, `uploadDate` lấy theo ngày đăng bài viết (không biết ngày upload thật). Không có `contentUrl` vì Google yêu cầu đó là file media, không phải trang YouTube.
- Sai ID (không đủ 11 ký tự `A-Za-z0-9_-`) hoặc tiêu đề có dấu `"` bên trong thì không thành video, dòng đó chỉ còn là chữ thường. Cùng một ID dùng hai lần thì chỉ có một `VideoObject`.
- CSP của site không giới hạn `img-src`/`frame-src` nên ảnh `i.ytimg.com` và iframe `youtube-nocookie.com` không bị chặn (`worker/index.ts`, `public/_headers`).

## Viết lại từ bài của Riot

Danh sách bài chính thức (tiếng Việt): `https://content.publishing.riotgames.com/publishing-content/v2.0/public/channel/teamfight_tactics_website/list/tft_news?locale=vi_VN&from=0&limit=200`. Nội dung từng bài nằm trong `__NEXT_DATA__` của trang bài. Mỗi patch hoặc mùa mới thì viết một bài tóm tắt. Không back-fill hàng loạt patch của các mùa cũ: nội dung cũ viết lại đại trà có rủi ro bị Google phạt "scaled content".

## Nguyên tắc nội dung

- Viết bằng lời của mình. Không chép nguyên văn bài của Riot hay site khác: Google coi là nội dung trùng lặp, và nó vi phạm bản quyền.
- Con số lấy từ nguồn chính thức (ghi trong `sources`). Không bịa số liệu.
- Không ghi số trận hay cỡ mẫu (site không công khai sample size).
- Link nội bộ tới tướng, tộc/hệ, đội hình giúp SEO. Kiểm tra link bằng cách mở bài trên dev server.

## Kỹ thuật

- Route: `/news`, `/news/{slug}` (`site-routes.ts`). Các alias `/bai-viet`, `/tin-tuc`, `/blog`, `/articles` redirect 301 về `/news`.
- SSR: `page-seo.ts` render `NewsArticle`/`Article` JSON-LD, `og:type=article`, ảnh bìa làm ảnh OG. Chỉ bản tiếng Việt được index.
- Nội dung bài là chunk riêng trong trình duyệt, còn trong Worker thì được inline.
- "Tin chính thức từ Riot" trên `/news` lấy từ `GET /api/news/official` (chỉ có tiêu đề, ngày, ảnh bìa và link ra trang Riot).

## Bài tự động khi Riot đăng tin mới

Cron 15 phút của Worker gọi `runAutoNewsPipeline` (`src/lib/articles/auto-news-pipeline.ts`):

1. Đọc 20 tin mới nhất của Riot (vi-vn). Chỉ xét bài trên trang ĐTCL, đăng trong **14 ngày**, thuộc `game-updates`, `dev` hoặc `media`, và chưa có bài viết tay nào trỏ tới nó trong `sources`.
2. Mỗi lần chạy xử lý tối đa 1 bài: tải nội dung, nhờ Gemini (`GEMINI_API_KEY`) viết lại theo đúng văn phong của bài 18.7 (giữ làm mẫu ở `src/lib/articles/auto-article-style-example.ts`; site không còn đăng bài Mùa 18).
3. Kiểm tra trước khi đăng (`auto-article-writer.ts`): ít nhất 250 từ; ≤ 6% chuỗi 10 từ trùng nguyên văn Riot; ≥ 90% con số (> 31 hoặc có dấu phân cách) phải có trong bài gốc; link sai thì bỏ link giữ chữ; bài về mùa khác mùa đang chạy thì không link tướng/tộc hệ.
4. Đạt thì lưu vào D1 (`auto_articles`) và hiện ngay trên `/news`, trang chủ, sitemap. Trượt thì thử lại ở các lần cron sau, tối đa 3 lần. Mỗi lần đăng hoặc trượt đều báo qua Telegram.

Slug theo key của Riot (`teamfight-tactics-patch-19-1` → `ban-cap-nhat-dtcl-19-1`). Ảnh bìa dùng ảnh của Riot (`cmsassets…&w=1280`).

Bài tự động cũng được dịch: sau mỗi lần chạy, cron dịch thêm 2 bản (ngôn ngữ × bài, các bài mới nhất trước) vào bảng D1 `auto_article_translations` (migration 0007). Bản dịch làm lại khi bài tiếng Việt thay đổi; một ngôn ngữ trượt kiểm tra 3 lần với cùng phiên bản thì thôi.

Thao tác tay:

- Dịch ngay vài bản: `curl -X POST -H "Authorization: Bearer $ADMIN_SYNC_TOKEN" "https://metatft.cc/api/news/sync?translate=1&jobs=4"`.
- Chạy ngay: `curl -X POST -H "Authorization: Bearer $ADMIN_SYNC_TOKEN" https://metatft.cc/api/news/sync`
- Ép một bài cụ thể: thêm `?key=<riot-key>`.
- Gỡ một bài tự động: `npx wrangler d1 execute metatft-db --remote --command "UPDATE auto_articles SET status='failed', attempts=9 WHERE slug='<slug>'"`.
- Muốn sửa tay một bài tự động: chép nội dung sang `posts/{slug}.ts` cùng slug. Bài viết tay luôn được ưu tiên hơn bài tự động trùng slug.

## Bản dịch (en, ko, ja, zh-tw, th, id, pt-br, es)

Bài viết tay được dịch bằng **Claude Code gói Max** (`claude -p`, model `sonnet`, không tốn tiền API, chỉ ăn hạn mức gói) qua `npm run translate-articles`; Claude lỗi thì sang Gemini (`GEMINI_API_KEY` trong `.env.local`). Workers AI DeepSeek (trả tiền) chỉ được gọi khi thêm `--paid-fallback`. Tuỳ chọn: `--claude-model=opus`, `--no-claude`, `--concurrency=2` (mặc định 2: mỗi lượt Claude là một tiến trình ~400 MB). Dòng `models: …` đầu lượt chạy in thứ tự model sẽ dùng. Script chỉ làm bản còn thiếu hoặc đã cũ (bài tiếng Việt đổi thì mã băm đổi), ghi vào `src/content/articles/i18n/{lang}/` và sinh lại `i18n/index.ts`. Không sửa tay các file đó: sửa bài tiếng Việt rồi chạy lại.

- Tuỳ chọn: `--lang=en,ko`, `--slug=<slug>`, `--concurrency=4` (cao hơn dễ dính giới hạn mỗi phút của Gemini), `--force`, `--index-only`.
- Mỗi bản dịch phải qua kiểm tra máy (`src/lib/articles/article-translator.ts`, test: `npm run test:article-translator`): đúng chữ viết của ngôn ngữ đích, giữ nguyên số đo đếm (trừ ngày giờ), link, mũi tên `⇒`, số tiêu đề, mục danh sách, dòng bảng. Không qua thì thử lại tối đa 4 lần, sau đó bỏ: trang đó hiện bản tiếng Việt, kèm dòng "bài viết bằng tiếng Việt", và để noindex ở ngôn ngữ đó.
- Tên tướng, trang bị, tộc/hệ, Nâng Cấp lấy từ bảng tên chính thức của Riot (`src/data/i18n`), tên mùa lấy theo bảng `OFFICIAL` trong translator.
- Các từ cố định của bố cục (`Thay đổi`, `Điểm chính`, `Bỏ`, `Thêm`) có bản tương ứng cho từng ngôn ngữ trong `src/lib/articles/article-vocab.ts`; bản dịch phải dùng đúng các từ đó.
- Bài có bản dịch thì được index ở ngôn ngữ đó, có `hreflang` và nằm trong sitemap của ngôn ngữ đó.
