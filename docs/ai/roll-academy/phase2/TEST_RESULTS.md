# Kiểm thử Phase 2

Thực hiện trên Windows ngày 03/12/2026 với Node 22.19.0. Checkpoint `0e7459d` qua 81/81 kiểm thử trước khi thay đổi.

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run check` | **PASS**. TypeScript, ESLint và build ứng dụng. |
| `npm run test:roll-academy` | **PASS**, 94/94. Gồm 13 ca Phase 2 về tính nguyên tử, thao tác liên tiếp, lựa chọn, thời hạn, giữ đồ, sức chứa và seed. |
| Item Lab, Featured, Champion Assets | **PASS** lần lượt 33/33, 13/13, 7/7. |
| `npm run verify-set` | **PASS**, 35 kiểm tra. SQLite fixture kiểm cohort Ranked, hotfix, Set 19 và archive. |
| `npm run validate-set19` | **PASS** về khả năng chạy. So sánh 94 tướng và 47 tộc/hệ, ghi nhận 15 khác biệt của catalog nền so với Wiki. |
| D1 Miniflare tạm | **PASS**. Bốn endpoint comps/stats ở scope mùa và patch trả 200. Scope trùng trả 400, sync chưa cấp quyền trả 403. |
| SSR, route, sitemap | **PASS** qua các ca tích hợp Academy và Featured. Trang chủ, Item Lab, Team Builder, Thống kê và Set 18 tải trên Chromium. Script riêng `test:seo-pages` **BLOCKED** vì baseline này chưa có script đó. |
| Kích thước desktop | **PASS** ở viewport 1920×1080 VI, 1366×768 EN và 2560×1440 EN. Các tâm ô vẫn thao tác được. Resize giữ kho và lựa chọn rương. |
| Fullscreen và Reduced Motion | **PASS** Fullscreen API ở kích thước native của phiên Chromium headless, gồm kiểm kho sau khi thoát. Reduced Motion bỏ hiệu ứng bay và di chuyển tức thời. |
| Tương tác trình duyệt | **PASS** mở rương trong lúc roll, nhận một món, ghép, trang bị, nâng sao, kéo di chuyển, Nam Châm Hoàng Kim và Búa Rèn. Hết giờ, bốn phiên Chơi lại và cổng mobile cũ qua kiểm tra. |
| Thiết bị riêng và chất lượng âm thanh | **NOT TESTED** Intel UHD, RTX 2050 4 GB, FPS trên màn hình thật và nghe cân bằng âm thanh. |

Các thao tác D/F/E/W và bể tám người có coverage từ lần kiểm nền và test phiên. Các thử nghiệm bể đầy và kho đầy không dùng dữ liệu production. Cơ chế 2.5D/3D không có phép đo vì chưa có mô hình được xác minh quyền sử dụng.

[Fixture Phase 2](../../../../scripts/test-roll-academy-phase2.ts) · [Checklist chơi thử](MANUAL_TEST_CHECKLIST.md) · [Hiệu năng](PERFORMANCE_REPORT.md)
