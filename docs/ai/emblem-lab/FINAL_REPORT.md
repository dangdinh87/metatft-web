# Bàn giao Emblem Lab

Trạng thái `READY_FOR_EMBLEM_LAB_REVIEW`. Nhánh `feature/emblem-lab` tách từ `eea4c81`. GitHub xác nhận Roll Academy #3 đã merge trước mốc này. Tính năng chỉ xử lý tương tác do người dùng nhập để lập kế hoạch trước trận.

## Kết quả

- Set 19, registry 19.1, cơ chế tham chiếu thông báo Riot ngày 08/12/2026. Snapshot chuẩn 16.23.1, 94 tướng, 21 ấn có thể chọn, 46 tộc/hệ được mô hình hóa, 118 món đồ và 58 đội hình hướng dẫn. Chưa có mẫu Ranked đúng cấu hình và phạm vi.
- V1 sửa đội hình mẫu và phân đồ hợp lệ. V2 mở rộng bằng beam search có cắt ứng viên, đếm tộc/hệ tăng dần, khử trùng và giới hạn tìm kiếm cố định. Mỗi kết quả đều được kiểm độc lập trước khi hiển thị. Bộ phân ấn ưu tiên số bản gắn hợp lệ và có giải thích khi còn dư.
- Người dùng có thể nhập bản trùng, chọn cấp 5–10, giữ/loại tướng, chọn chủ lực, khai báo trang bị đang có và xác nhận đã mở khóa. Trình duyệt có hủy Worker, tiến độ và cache kết quả theo phiên bản. Có so sánh phương án và lộ trình theo cấp.
- Tích hợp Team Builder hai chiều và đường dẫn khởi tạo sẵn ấn từ trang chi tiết tộc/hệ. [Hướng dẫn](USER_GUIDE.md)

## Đội hình mẫu từ V2

Các hàng dưới lấy từ đầu ra fixture Set 19 thật của engine. Điểm chỉ dùng để xếp phương án theo mô hình thử nghiệm. [Tập đầu vào và điều kiện](BENCHMARK_DATASET.md)

| Ấn | Cấp | Tướng | Phân ấn |
| --- | ---: | --- | --- |
| 1 | 5 | Camille, Locke, Olaf, Swain, Varus | Heartsteel cho Swain |
| 2 | 7 | Gnar, Karthus, Locke, Olaf, Swain, Viego, Yorick | Hai Rock chia Karthus và Yorick |
| 3 | 8 | Braum, Dr. Mundo, Ekko, Leona, Lux, Malzahar, Neeko, Yuumi | Heartsteel, IllBeats và Phi Thường cho Leona |
| 4 | 8 | Ezreal, Galio, Jhin, K’Sante, Leona, Lucian, Nasus, Sett | Vệ Sĩ, Rock và Hitmaker cho Galio. Pentakill cho Jhin. |
| 5 | 9 | Galio, Gnar, Karthus, Locke, Olaf, Renata Glasc, Swain, Viego, Yorick | Rock, Jazz và K/DA cho Karthus. Rock và Cổ Điển cho Yorick. |
| 6 | 10 | Bard, Braum, Ekko, Leona, Lucian, Lux, Malzahar, Neeko, Senna, Zeri | IllBeats, Jazz và Phi Thường cho Leona. Vệ Sĩ, Tốc Kích và True Damage cho Malzahar. |

## Kiểm thử, hiệu năng và chi phí

Emblem Lab đạt 19/19 nhóm kiểm thử. V2 đạt điểm của phép vét cạn trong cả bốn ca roster rút gọn qua 236 đội hình hợp lệ. Benchmark engine gồm 693 lượt đo. p95 cao nhất theo ca là 18,26 ms cho V1, 148,59 ms cho V2 chuẩn và 31,29 ms cho V2 nhẹ. Đây là kết quả Node.js. Browser headless cũng đã chạy luồng UI ở hai viewport. [Kiểm thử](TEST_RESULTS.md) · [Benchmark](PERFORMANCE_REPORT.md)

Mỗi lần tìm kiếm chạy trong trình duyệt, phát sinh 0 lượt gọi AI, Riot API hoặc truy vấn D1 từ optimizer. Tải ban đầu dùng bundle hiện có và một Worker. Ảnh danh mục dùng CDN đã xác minh và có thêm băng thông tùy cache của trình duyệt. Không có dependency trả phí.

Bản local sẵn sàng để review. Phát hành cần owner xác nhận quy trình duyệt tính năng của Riot và xác định nguồn Ranked đúng phạm vi nếu muốn bật thống kê hoặc nhóm Stable Top 4. [Giới hạn](KNOWN_LIMITATIONS.md) · [Chính sách Riot](https://developer.riotgames.com/policies/general#product-registration)
