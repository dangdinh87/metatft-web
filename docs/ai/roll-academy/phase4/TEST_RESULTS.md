# Kết quả kiểm thử Phase 4

Kết quả thuộc bản bàn giao `231f50e`, lúc Đài quan sát còn là nền mặc định. Kiểm thử hiện tại dùng Basalt Foundry với cùng ID lưu `season`. [Nguồn tài sản](ASSET_LICENSE_REGISTRY.md)

## Engine và hồi quy repository

| Lệnh | Kết quả |
| --- | --- |
| `npm run test:roll-academy` trên checkpoint Phase 3 `1962046` | **PASS 102/102**. |
| `npm run test:roll-academy` trên base trước đổi giao diện `a67e6c4` | **97 đạt**, 2 ca bị hủy. Ca chuyển Set 18 đợi dữ liệu mùa đã bị gỡ khỏi `main` và làm ca SSR sau đó bị hủy. |
| `npm run test:roll-academy` trên Phase 4 | **100 đạt**, 2 ca bị hủy giống base. Ca SSR đạt khi chạy riêng, tính tổng 101 ca đã xác nhận. Có 3 ca mới về phép chiếu, tọa độ click sau resize, hitbox và vùng đối phương. |
| `npm run check` | **PASS** typecheck, ESLint và build. ESLint báo bốn cảnh báo có sẵn ở mã ngoài Academy. |
| SEO, Markdown, Article Translator, S+ | **PASS** lần lượt 5/5, 11/11, 6/6, 7/7. |
| Champion Assets | **FAIL** 5/6. Ca muốn mở catalog Set 18 lỗi vì base không còn tải Set 18. |
| `npm run verify-set` | **FAIL** trên Windows lúc xóa SQLite tạm với `EBUSY`, sau các assertion đã chạy. |
| `npm run validate-set19` | **PASS** khi chạy công cụ. Đối chiếu 94 tướng, 47 tộc/hệ, còn 14 sai biệt với Wiki của base hiện tại. |

Logic sinh shop, tốc độ linh thú, bán kính nhặt, kết quả roll, kho và vật phẩm tiêu hao dùng engine hiện có. Test ảnh mặc định được cập nhật để kiểm đường dẫn Đài quan sát mới và giữ nguyên ID đã lưu `season`, cùng 12 tùy chọn sân sẵn có.

## Fullscreen trong Chrome có cửa sổ

**PASS trước khi bổ sung vùng bấm chân dung.** Bắt đầu bài 4-2 qua nút **Bắt đầu** và Chrome hiện thông báo fullscreen của trình duyệt. Chuột phải chạy tới cầu linh kiện, kho tăng từ 4/20 lên 6/20 và ảnh trang bị tải được. Bấm nút Roll giảm 72 còn 70 vàng. Khi thoát fullscreen qua nút trong Academy, lượt giữ nguyên vàng và kho trang bị.

## Nghiệm thu Chromium trên build có sửa vùng bấm chân dung

| Viewport | Ngôn ngữ | Ô sân / hàng chờ | Shop / người chơi | Kết quả |
| --- | --- | ---: | ---: | --- |
| 1366×768 | EN | 28 / 9 | 5 / 8 | Đủ 37 tâm vùng bấm. Kéo Giáp Lưới thả trên phần đầu chân dung ô 21, chọn rồi kéo cùng tướng sang ô 22. Đích lưới vẫn nhận đúng khi giữ tướng, trang bị đi theo tướng. |
| 1920×1080 | VI | 28 / 9 | 5 / 8 | Đủ 37 tâm vùng bấm. Đổi ba cấu hình giữa lượt giữ nguyên vàng và đồ đã gắn. Resize giữ vị trí logic của linh thú. |
| 2560×1440 | VI | 28 / 9 | 5 / 8 | Đủ 37 tâm vùng bấm. Reduced Motion giảm hiệu ứng và vẫn đi để nhặt cầu. |

Ở cả ba viewport, kéo thả, ghép, gắn, bấm D khi linh thú đang chạy và nhặt từ khoảng cách đều đạt. Tooltip hoàn chỉnh bằng VI và EN nằm trong màn hình. Kiểm thử tự động chặn CDN để không phụ thuộc mạng, vì vậy ảnh offline có thể dùng icon dự phòng. Bản Chrome có cửa sổ đã tải biểu tượng Data Dragon trực tiếp. Native fullscreen không hoạt động trong phiên headless, còn kiểm tra ở đoạn trên dùng Chrome có cửa sổ.

Video 69 giây ghi từ một lượt luyện liên tục ở 1920×1080. Báo cáo cuối lượt xác nhận nhặt 7/7 phần thưởng, chọn đồ từ cả hai rương, ghép và gắn một món, chuyển một tướng lên sân và kết thúc lượt. MP4 đã kiểm tra giải mã được ở đầu và cuối.
