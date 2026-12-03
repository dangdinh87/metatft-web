# Hàng đợi Roll Academy Phase 2

Checkpoint đầu việc là `0e7459db14b606014551a2b8dafae92cf75b3ee8`. Các mốc dưới đây ghi phạm vi và đường kiểm. Dùng `TEST_RESULTS.md`, `PERFORMANCE_REPORT.md` và `FINAL_REPORT.md` để đối chiếu bằng chứng thực thi và mức sẵn sàng bàn giao.

| Mã | Thay đổi hoặc quyết định | Kiểm tra và giới hạn |
| --- | --- | --- |
| RA-101 | Kiểm gameplay **19.1B**, ghim catalog **19.1**, ghi sáu loại bằng chứng. | Đối chiếu patch notes, receipt CDN và kênh PBE theo từng trường. Shop, unlock, item và loot chưa có đủ thông số Live cho mọi trường hợp. [Audit](GAMEPLAY_ACCURACY_AUDIT.md) · [Nguồn](SOURCE_REGISTRY.md) |
| RA-102 | Giao dịch chung cho roll, mua/bán, xếp tướng, nâng sao, gắn đồ, ghép và vật phẩm tiêu hao. Kho, bể và vàng qua kiểm trước khi cập nhật. | Kiểm riêng thao tác nhanh, đích cũ, sức chứa, ngưỡng đồng hồ và tộc từ ấn. [Engine](../../../../src/lib/roll-academy/engine.ts) · [Checklist](MANUAL_TEST_CHECKLIST.md) |
| RA-103 | Xử lý đổi viewport và fullscreen ngay trong phiên. Bố trí kho và rương, hiệu ứng có thể giảm, Web Audio chỉnh được. | Đo ba độ phân giải, chuỗi 5 phút, đầu vào đến hiển thị và mức bộ nhớ theo máy đã kiểm. Hai loại GPU chỉ báo cáo nếu có phép đo thích hợp. [Phòng luyện](../../../../src/components/roll-academy/ImmersiveRound.tsx) |
| RA-104 | Rương luyện cho nhóm linh kiện, hoàn chỉnh, Ánh Sáng, Tạo Tác. Seed chọn danh sách và mỗi rương nhận một món. | Kiểm kho đầy, mở đồng thời, roll khi đang xem, ID lặp và hết giờ. Điều kiện và bảng Live chi tiết còn thiếu. [Loot System](LOOT_SYSTEM.md) |
| RA-105 | Búa Rèn có danh sách đầu ra tường minh theo ID và nhóm, seed riêng và lịch sử tránh lặp. | Kiểm mọi nhóm đã hỗ trợ, đích không hợp lệ, kho đầy, kết quả quay lại và giữ nguyên đồ khi một kết quả không khả dụng. [Cơ chế](ITEM_MECHANICS.md) · [Fixture](../../../../scripts/test-roll-academy-phase2.ts) |
| RA-106 | Nam Châm Hoàng Kim dùng lại trong bài chuẩn bị và có chuyển đổi Nam Châm thường theo cấu hình. | Kiểm nhiều lần tháo, kho đầy và chuyển công cụ nhận trước/sau. Hạn chế chuẩn bị, sức chứa và thứ tự chuyển là luật bài luyện. [Cơ chế](ITEM_MECHANICS.md) · [Fixture](../../../../scripts/test-roll-academy-phase2.ts) |
| RA-107 | Phản hồi nhận vật phẩm, ghép, gắn, nâng sao và thay đổi vàng bằng CSS/Web Audio. Bài luyện dùng giao dịch để quyết định kết quả. | Kiểm mua/roll trong lúc hiệu ứng chạy và Reduced Motion. [Phòng luyện](../../../../src/components/roll-academy/ImmersiveRound.tsx) · [CSS kho](../../../../src/components/roll-academy/academy-items.css) |
| RA-108 | Linh thú CSS theo lựa chọn, có đi tới ô trống và nhặt cầu qua giao dịch dùng chung. | Kiểm bật/tắt lúc chờ, drag/drop, hết giờ, resize và tương tác với scout. [Prototype](TACTICIAN_PROTOTYPE.md) |
| RA-109 | Giữ Portrait Mode. Dừng đánh giá 2.5D/3D do thiếu nguồn hình thể Set 19 đã xác minh. | Số đo hình thể 2.5D/3D là **NOT TESTED**. [Đánh giá](CHAMPION_VISUAL_FEASIBILITY.md) |
| RA-110 | Fixture giao dịch, kiểm trình duyệt và kiểm hồi quy website ở local. | Ghi từng mục PASS/FAIL/BLOCKED/NOT TESTED, cung cấp ảnh và video theo phạm vi có thể ghi. [Checklist](MANUAL_TEST_CHECKLIST.md) · [Fixture Phase 2](../../../../scripts/test-roll-academy-phase2.ts) |

Bộ bài luyện gồm bảy preset thực chiến và nhóm bài hiện có như roll thuần, phản xạ và thử thách ngày. Báo cáo kết thúc tổng hợp thao tác và mục tiêu riêng của từng bài. [Hướng dẫn](USER_GUIDE.md)
