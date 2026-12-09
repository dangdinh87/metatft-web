# Benchmark Emblem Lab

Ngày đo 09/12/2026. Ruleset Set 19 Live 19.1, `19.1-2026-12-08-v1`, thuật toán `emblem-beam-v1`. Catalog có 94 tướng, 46 tộc/hệ, 21 ấn, 118 trang bị và 58 đội hình mẫu từ guide. Không có mẫu Ranked tại phạm vi này.

## Cách đo

Chạy `npm run benchmark:emblem-lab` từ thư mục repository. Mặc định có 3 lượt khởi động và 21 lượt tính thời gian cho từng cặp ca và cấu hình. Có thể dùng `npm run benchmark:emblem-lab -- 30` để đổi số lượt đo. Lệnh lưu mẫu thô, mã SHA-256 của mã nguồn engine và đội hình thực tế vào `.cache/emblem-lab/benchmark-results.json`.

Môi trường đo dùng Node.js 22.19.0 trên Windows 10.0.26300, Intel Core i5-12450H, 12 luồng logic và 16,87 GB RAM. Từng mẫu bắt đầu trước lời gọi `recommendEmblemTeams` và kết thúc sau khi nhận kết quả. Validator chạy ngoài khoảng tính giờ để kiểm chứng đầu ra. Mô phỏng deadline của Web Worker ở 480 ms cho V1 và 2.750 ms cho V2. p95 lấy theo hạng gần nhất của từng nhóm 21 mẫu.

## Kết quả

| Ca kiểm thử | V1 / chuẩn p95 | V2 / chuẩn p95 | V2 / thấp p95 |
|---|---:|---:|---:|
| Một ấn Heartsteel | 7,06 ms | 31,93 ms | 18,40 ms |
| Hai ấn khác nhau | 9,16 ms | 36,07 ms | 14,29 ms |
| Hai ấn Rock | 6,68 ms | 56,68 ms | 20,12 ms |
| Heartsteel + IllBeats + Phi Thường | 18,26 ms | 148,59 ms | 23,64 ms |
| K/DA + Pháp Sư + Cổ Điển | 13,34 ms | 38,87 ms | 14,26 ms |
| Ba ấn Rock | 8,99 ms | 30,30 ms | 12,78 ms |
| Bốn ấn, hai tướng bắt buộc và hai món đồ | 9,73 ms | 28,46 ms | 11,10 ms |
| Năm ấn và lộ trình cấp 5–10 | 17,49 ms | 41,72 ms | 31,29 ms |
| Sáu ấn Set 19 | 9,95 ms | 50,97 ms | 21,42 ms |
| 12 ấn hỗn hợp | 8,87 ms | 47,93 ms | 20,55 ms |
| 27 bản sao Rock | 10,61 ms | 30,67 ms | 14,73 ms |

V1 đạt mục tiêu dưới 500 ms trong benchmark engine, với mẫu chậm nhất 19,00 ms. V2 đạt ngân sách 3 giây, với mẫu chậm nhất 227,71 ms ở cấu hình chuẩn và 32,52 ms ở cấu hình thấp. Tổng cộng có **693 lượt đo**, **7.119 đội hình** và **336 bước lộ trình** được kiểm tra hợp lệ. Không lượt nào quá deadline. V2 chuẩn chạm giới hạn theo số trạng thái ở 189/231 lượt, V2 thấp ở 231/231 lượt. Mỗi cặp ca và cấu hình cho cùng ID kết quả, chiến lược và bước lộ trình ở cả 21 lần chạy.

Snapshot ruleset JSON có 130.844 byte. Probe `structuredClone` riêng có p50 1,12 ms và p95 1,84 ms. Heap tiến trình sau GC khoảng 11,82 MB trước đo và 12,37 MB sau đo, bao gồm các hàng kết quả được giữ để ghi báo cáo. Mức heap quan sát cao nhất trong các lượt là 88,95 MB. Đây là các mẫu heap Node và có thể bỏ sót đỉnh cấp phát giữa hai lần đọc.

Phép đo này ghi thời gian tính toán của engine và một probe sao chép dữ liệu. Thời gian khởi động Worker trong browser, render kết quả, tương tác người dùng và thiết bị cấu hình thấp cần bằng chứng browser riêng. Kết quả benchmark đo khả năng đáp ứng trên máy đã ghi và không xác nhận hiệu năng thiết bị khác. [Mã benchmark](../../../scripts/benchmark-emblem-lab.ts) · [Bộ fixture](BENCHMARK_DATASET.md) · [Kết quả độ chính xác](ACCURACY_REPORT.md)
