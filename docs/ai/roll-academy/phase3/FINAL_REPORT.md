# Bàn giao Roll Academy Phase 3

**READY_FOR_MANUAL_GAMEPLAY_REVIEW**

- Nhánh local `feature/roll-academy-item-system`. Checkpoint `checkpoint/roll-academy-phase3` giữ commit Phase 2 `1b8df91e38779b9a7e52f4d0f6f19611d3d57c02`. Lấy SHA bàn giao bằng `git log -1 --format=%H -- docs/ai/roll-academy/phase3/FINAL_REPORT.md`.
- Mở [bản VI](http://127.0.0.1:5217/roll-academy) hoặc [bản EN](http://127.0.0.1:5217/en/roll-academy). Chọn **Roll và nhặt cầu 4-2** / **4-2 roll & loot**.
- Quay một lượt chơi liên tục 68 giây ở 1920×1080. Lượt ghi hình nhặt 7/7 chiến lợi phẩm, mua tướng, ghép và gắn Vô Cực Kiếm, đặt tướng lên sân, chọn đồ ở cả hai rương và mở báo cáo. [Video MP4 local](../../../../.cache/roll-academy-phase3/roll-academy-phase3-demo.mp4) · [16 ảnh QA local](../../../../.cache/roll-academy-phase3/phase3-screenshots.zip)

| Yêu cầu | Bàn giao |
| --- | --- |
| RA-111 | Căn cứ từ Set 19.1/19.1B, cách đọc nguồn Riot và phạm vi cần thử thêm trên client Live. [Nghiên cứu gameplay](GAMEPLAY_RESEARCH.md) |
| RA-112–114 | Tọa độ X/Y độc lập với hex, chuyển hướng giữa đường, chuột phải giữ để đổi đích, linh thú CSS nhẹ có bóng và các trạng thái theo thao tác. [Engine di chuyển](MOVEMENT_ENGINE.md) · [Điều khiển](CONTROLS.md) |
| RA-115–118 | Cầu và rương bay, đáp, nảy rồi nhặt khi tiếp cận. Giao dịch dùng engine hiện có, xử lý kho đầy và lượt nhặt trùng. Preset 4-2 chạy song song cùng shop và báo cáo số lượt nhặt, thời gian, trang bị và mục tiêu. [Chiến lợi phẩm](LOOT_SYSTEM.md) |
| RA-119–120 | Benchmark 5 phút, kiểm tra browser VI/EN và hồi quy ứng dụng. [Kết quả kiểm thử](TEST_RESULTS.md) · [Hiệu năng](PERFORMANCE_REPORT.md) · [Checklist chơi thử](MANUAL_TEST_CHECKLIST.md) |

Các thông số di chuyển và lịch chiến lợi phẩm là điều chỉnh của bài luyện. Kết quả Chromium headless dùng để kiểm tra nhịp dựng và độ trễ phần mềm. Việc xác nhận cảm giác chơi và hiệu năng trên máy mục tiêu thuộc bước review thủ công. [Các giới hạn đã biết](KNOWN_LIMITATIONS.md)
