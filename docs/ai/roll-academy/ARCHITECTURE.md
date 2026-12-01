# Kiến trúc Roll Academy

| Lớp | Trách nhiệm |
| --- | --- |
| [Game data adapter](../../../src/data/roll-academy.ts) | Đọc Set và patch đang hoạt động, lọc tướng thường 1–5 vàng, truyền ID/cost vào engine và đề xuất preset từ comp. |
| [Simulation](../../../src/lib/roll-academy/) | Luật có version, RNG, bể chung, shop, tài nguyên, đối thủ, thời gian và báo cáo. Engine nhận elapsed từ caller. |
| [Academy UI](../../../src/components/roll-academy/) | Setup, trạng thái bài, đồng hồ trình duyệt, thao tác chuột/phím, báo cáo và lịch sử local. |
| [Router](../../../src/lib/seo/site-routes.ts) và [query preset](../../../src/lib/seo/roll-academy-link.ts) | Route theo locale, giới hạn input query, URL dùng khi reload/back. Query chứa đích, cấp, tên và số tướng bị bỏ qua. |
| [SSR](../../../src/lib/seo/page-seo.ts) và [App](../../../src/App.tsx) | Vite và Worker chia router và HTML SEO. Academy là lazy chunk. `ActiveSetScope` remount khi đổi Set. |

```mermaid
flowchart LR
  Comp[Comp detail] --> Setup[Setup]
  Nav[Công cụ] --> Setup
  Roster[Set và patch đang chọn] --> Setup
  Rules[Luật có version] --> Session[Phiên mô phỏng]
  Setup --> Session
  Input[Thao tác và elapsed] --> Session
  Session --> Pool[Shop, sân, bench, bể chung]
  Session --> Review[Báo cáo]
  Review --> History[Lịch sử trình duyệt]
```

Engine giữ RNG và lịch đối thủ trong phiên. UI áp dụng quy tắc hiển thị lobby và gọi browser APIs cho audio, fullscreen và localStorage. Luồng Academy dùng client bundle và không có API route, secret, migration hay binding riêng. Canonical dùng pathname, độc lập với query preset. Nội dung V1 có VI/EN và dùng fallback MetaTFT ở locale khác.

## Phát hành và rollback

Tạo luật mới theo khóa Set, patch và version khi nguồn được xác minh. Các lượt cũ giữ version của luật đã chạy. Khi cần rollback sau phát hành được duyệt, revert commit tính năng qua Git. Lịch sử local có namespace riêng.

## V2 Preview

- `RollAcademyPage` xử lý vòng đời, thời gian thực, cấu hình và Fullscreen API. Trang đặt shell vào portal độc lập và dùng viewport toàn tab khi request bị từ chối.
- `ImmersiveRound` có các vùng HUD, shop, sân và hàng chờ. Quy tắc giao dịch vẫn qua `applyAction`. `useAcademyInput` nối phím và con trỏ với transaction, lấy target từ `elementFromPoint` trên hitbox CSS đã clip. Di chuyển ghost dùng `translate3d` ngay khi nhận sự kiện và cập nhật React khi đổi đích thả.
- `academy-assets` index theo set, patch, API ID và loại. Ảnh được tải/giải mã trước khi mở bài. Kết quả lỗi được nhớ theo URL trong tab. `academy-audio` tổng hợp âm thanh Web Audio sau tương tác. CSS quản lý phản hồi thị giác độc lập với tốc độ transaction và tôn trọng `prefers-reduced-motion`.
- Chọn React + CSS cho số lượng vùng bấm hữu hạn và khả năng focus, tooltip, hỗ trợ công cụ trợ năng. Canvas 2D sẽ cần tự triển khai hit test/focus, PixiJS/WebGL thêm runtime và quản lý texture, Three.js thêm model/camera và chi phí GPU. Nền WebP 2.5D phác phối cảnh và giữ tương tác DOM/CSS. V2 không thêm dependency runtime.
