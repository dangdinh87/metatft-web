# Bàn giao Roll Academy Phase 2

Nhánh `feature/roll-academy-item-system` tiếp tục từ checkpoint `0e7459d`. So sánh với upstream `fae3065` bằng mô phỏng ba chiều cho thấy xung đột ở 17 đường dẫn, gồm giao diện tổng, catalog Set 19, pipeline Ranked và cấu hình gói. Worktree feature giữ nền tích hợp. Bản sẵn sàng để nghiệm thu local. Việc chuẩn bị PR cần xử lý xung đột và xác nhận phạm vi với chủ repo.

- **RA-101.** Ghi bằng chứng tới 19.1B và ghim Data Dragon 19.1. Tài liệu phân biệt phần xác minh, ước tính và mô phỏng. [Audit](GAMEPLAY_ACCURACY_AUDIT.md)
- **RA-102/103/107.** Bổ sung kiểm giao dịch, phản hồi nhẹ, resize, fullscreen, giảm hiệu ứng và số đo 5 phút. [Kiểm thử](TEST_RESULTS.md) · [Hiệu năng](PERFORMANCE_REPORT.md)
- **RA-104/105/106.** Có bốn loại rương luyện, Búa Rèn theo danh sách đầu ra của kịch bản và Nam Châm Hoàng Kim tái sử dụng. Bảng xác suất Live và nhóm Hỗ Trợ/đặc biệt chưa có đủ bằng chứng. [Luật vật phẩm](ITEM_MECHANICS.md) · [Loot](LOOT_SYSTEM.md)
- **RA-108.** Tùy chọn linh thú CSS đi tới cầu. Bấm trực tiếp vẫn là cách nhặt mặc định. [Prototype](TACTICIAN_PROTOTYPE.md)
- **RA-109.** Giữ Portrait Mode. Chưa có bộ hình toàn thân Set 19 với nguồn và quyền phù hợp để thử 2.5D hoặc 3D. [Đánh giá](CHAMPION_VISUAL_FEASIBILITY.md)
- **RA-110.** Kiểm engine, trình duyệt, SQLite/D1 và tuyến cũ. Lưu 19 ảnh và demo 64 giây từ bản chạy local trong `.cache/roll-academy-phase2/`. [Ma trận](TEST_RESULTS.md)

Trên desktop, vào **Roll thực chiến** ở đầu trang, thử **Quản lý chiến lợi phẩm** để mở rương và **Chuẩn bị toàn diện** để dùng Búa Rèn và Nam Châm Hoàng Kim. Kho nằm dưới tộc/hệ ở cạnh trái. [Preview](http://127.0.0.1:5217/roll-academy) · [Checklist chơi thử](MANUAL_TEST_CHECKLIST.md) · [Mô tả PR nháp](PR_DESCRIPTION.md)
