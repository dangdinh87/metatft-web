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
3. `npm run check`, rồi deploy như bình thường.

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
