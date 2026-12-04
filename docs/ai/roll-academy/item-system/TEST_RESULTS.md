# Kết quả kiểm thử

Chạy ngày 03/12/2026 trên Windows và Node 22.19.0. Các kiểm thử tính năng sử dụng dữ liệu catalog đã ghim và SQLite local.

| Kiểm thử | Kết quả |
| --- | --- |
| Roll Academy tại checkpoint `82cf67d` | PASS, 65/65 trước khi sửa |
| `npm run test:roll-academy` | PASS, 81/81, gồm 16 ca mới về hệ thống đồ, catalog, preset và báo cáo |
| `npm run check` | PASS, cả TypeScript, ESLint và build |
| `npm run test:item-lab` | PASS |
| `npm run test:featured-comps` | PASS, 13/13 |
| `npm run test:champion-assets` | PASS, 7/7 |
| `npm run verify-set` | PASS, 35 kiểm tra gồm scope Ranked, hotfix và archive |
| `npm run validate-set19` | WARN, exit 0 với 15 khác biệt từ catalog nền so với Wiki ở 94 tướng và 47 tộc/hệ |
| Trình duyệt VI 1920×1080 và EN 1366×768 | PASS, kho và tooltip, nhận thưởng một lần, kéo thả, thao tác bàn phím, D/F/E/W, ép đủ ba món, từ chối món thứ tư, giữ đồ khi di chuyển |
| Mobile | PASS, cổng điều hướng sang desktop |
| Đồng hồ và Chơi lại | PASS, tự kết thúc khi hết giờ và tạo phiên mới với cầu, hộp được reset |
| Fullscreen | PASS cho bố cục phủ viewport ở hai kích thước. BLOCKED cho fullscreen hệ điều hành trong Chrome headless |
| Hồi quy tuyến | PASS cho trang chủ, Item Lab, Team Builder, Thống kê và Set 18. API thống kê VN2 local trả HTTP 200 |

Engine test kiểm ID duy nhất, bảo toàn bể tướng, vàng sau thao tác hợp lệ, chống dùng lại vật phẩm hoặc phần thưởng, công thức không rõ đầu ra, lỗi kho đầy, chuyển đồ khi bán và nâng sao, đồ Unique, Găng ba ô, Nam Châm và khóa gắn/nhặt đồ khi hết giờ. Demo xác nhận mở hai phần thưởng, roll, mua Katarina lên 3★, ghép đồ, gắn ba món, chuyển ô và xem báo cáo.

[Test engine](../../../../scripts/test-roll-academy-items.ts) · [Test catalog và preset](../../../../scripts/test-roll-academy-item-scenarios.ts) · [Báo cáo hiệu năng](PERFORMANCE_REPORT.md)
