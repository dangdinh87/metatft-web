# Bàn giao Roll Academy Phase 4

**READY_FOR_VISUAL_REVIEW**

Báo cáo lưu bản bàn giao Phase 4 `231f50e` với nền Đài quan sát. Nhánh `feature/roll-academy-visual-overhaul` xuất phát từ upstream `a67e6c4`, đã chứa [PR Phase 3](https://github.com/dangdinh87/metatft-web/pull/2) và cải tiến giao diện thiết lập của Lead. Commit Phase 3 trước tích hợp `1962046` là mốc hồi quy. Nền mặc định hiện tại là Basalt Foundry. [Thiết kế Basalt Foundry](../layout-review/FIDELITY_CORRECTION.md)

[Preview tiếng Việt](http://127.0.0.1:5229/roll-academy) · [Preview tiếng Anh](http://127.0.0.1:5229/en/roll-academy). Chọn **Roll và nhặt cầu 4-2**. Trong **Menu → Cài đặt → Hiển thị**, đổi Hiệu năng, Cân bằng và Chất lượng để so sánh ngay trong lượt.

| Phần | Bàn giao |
| --- | --- |
| RA-121 | So sánh hướng camera, sàn, HUD, kho và shop với tư liệu Set 19 đã liên kết. [Kiểm định hình ảnh](VISUAL_AUDIT.md) |
| RA-122–124 | 28 ô người chơi, vùng đối phương, hàng chờ 9 ô sát mép sàn, kho bên trái và HUD mới theo chất liệu Đài quan sát. [Thiết kế](DESIGN_SPEC.md) |
| RA-125–127 | Cùng một phép chiếu cho ô, chân dung, linh thú và chiến lợi phẩm. Phản hồi chân dung, bóng, hướng, điểm đến và vòng nhận cầu dùng lớp hiển thị mới qua engine sẵn có. [Kiến trúc](RENDERING_ARCHITECTURE.md) |
| RA-126 và RA-128 | Portrait Mode ở cả ba cấu hình. Chưa có nguồn đạt yêu cầu để triển khai hình thể tướng. [Đánh giá hình thể](CHAMPION_VISUAL_FEASIBILITY.md) · [Nguồn tài sản](ASSET_LICENSE_REGISTRY.md) |
| RA-129–130 | Kết quả desktop, bản quay gameplay, cặp ảnh trước/sau và giới hạn phép đo. [Kiểm thử](TEST_RESULTS.md) · [Hiệu năng](PERFORMANCE_REPORT.md) · [Giới hạn](KNOWN_LIMITATIONS.md) |

## Đánh giá hình ảnh và thao tác

16 cặp ảnh cùng viewport và trạng thái tương đương gồm ba độ phân giải, bấm kéo tướng, chiến lợi phẩm, trang bị, ba cấu hình đồ họa và Reduced Motion. Ảnh toàn cảnh 1920×1080 cho thấy chân dung và cầu tách khỏi nền rõ hơn, hàng chờ nối với sàn và các cụm shop, vàng, XP tập trung vào một dải. Hồ sơ local `phase4-before-after.zip` có 36 hình, gồm ảnh cặp, ảnh bổ sung và ảnh tổng quan. [Ma trận kiểm thử](TEST_RESULTS.md)

Video gameplay `after/roll-academy-phase4-demo.mp4` dài 69 giây, quay ở 1920×1080. Báo cáo trong video có đủ 7 chiến lợi phẩm, hai lựa chọn rương, một lần ghép và gắn đồ cùng một lần chuyển tướng. Cả bộ ảnh và video lưu trong `.cache/roll-academy-phase4/` của worktree Phase 4.

Bản bàn giao chạy 301,636 giây chơi qua bốn vòng, ghi 163 lần roll với p95 28,9 ms từ phím D đến cập nhật vàng. Trong lượt so sánh ngắn, nhịp callback p95 tăng từ 7,2 lên 13,8 ms. Đây là số đo Chrome headless. FPS và độ trễ trên từng GPU Intel UHD hoặc RTX 2050 thuộc lượt kiểm tra thiết bị thật. [Hiệu năng](PERFORMANCE_REPORT.md)
