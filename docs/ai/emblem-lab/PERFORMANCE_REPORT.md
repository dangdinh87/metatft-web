# Benchmark Emblem Lab

## Sau review PR #4 · 10/12/2026

`npm run benchmark:emblem-lab:lead` chạy 3.000 yêu cầu theo seed `0x0e4b19`. Bảng đo engine với cùng workload trên `a98fea2` và bản sửa. Số đo tách 2.715 ca tìm phương án và 226 ca có lộ trình, bỏ 59 ca hủy/timeout chủ động khỏi phân vị. Phép kiểm hợp lệ chạy ngoài khoảng đo. Máy Windows dùng Node 22.19.0 và Intel i5-12450H. Phiên đo có tác vụ Vite chạy cùng máy. Kết quả có nhiễu từ tải đồng thời và workload khác số p95 khoảng 36 ms do Lead cung cấp.

| Chế độ | Phiên bản | p50 | p95 | p99 | Chậm nhất |
| --- | --- | ---: | ---: | ---: | ---: |
| Tìm phương án | Trước | 18,30 ms | 67,10 ms | 94,48 ms | 143,59 ms |
| Tìm phương án | Sau | 24,19 ms | 161,34 ms | 428,10 ms | 2.709,38 ms |
| Kèm lộ trình | Trước | 24,53 ms | 79,23 ms | 107,97 ms | 121,58 ms |
| Kèm lộ trình | Sau | 71,60 ms | 365,95 ms | 1.600,69 ms | 2.645,87 ms |

Chi phí lộ trình tăng khi số lộ trình được chứng nhận tăng từ 226 lên 2.114 và mỗi bước kiểm chuyển tiếp giữa hai trạng thái. Chi phí tìm phương án còn gồm thêm luồng phân đồ sau khi giữ chỗ cho trang bị nhiều ô. Heap tiến trình lấy mẫu đạt 77,0 MiB trước và 82,5 MiB sau. Đây là heap Node lấy mẫu, mức cấp phát cực đại có thể cao hơn giữa các lần đọc.

Đo riêng V2 chuẩn cấp 9 với sáu ấn, Giáp Máu và Kiếm Tử Thần. Qua năm lượt mỗi biến thể, median chỉ tìm phương án với 0/1/3 Găng Đạo Tặc lần lượt là 62,88/123,95/201,03 ms. Median của các lượt kèm lộ trình là 111,01/154,94/312,82 ms. Pha dựng lộ trình riêng có median 53,64–64,69 ms. Mẫu nhỏ cho thấy phân đồ nhiều ô là một điểm chi phí lớn trong pha tìm phương án.

Số lượt chạm phần dự trữ cho chứng nhận phương án ở bản sau là 1.145. Không lượt nào dùng hết ngân sách tìm phương án theo số lượt duyệt. Bản trước gộp phần dự trữ và timeout vào 1.179 lượt báo hết ngân sách. Bộ đo bỏ deadline trình duyệt trong các ca thông thường để quan sát phần đuôi độ trễ. Worker vẫn đặt deadline trong ứng dụng. [Mã benchmark](../../../scripts/benchmark-emblem-lab-lead.ts) · [Kiểm tra tính hợp lệ](ACCURACY_REPORT.md)

### Bundle và trình duyệt

Hai Vite build dưới đây cùng base upstream. So `2b26126` sau khi đồng bộ main với bản sửa, dùng kích thước kB do Vite báo.

| Chunk | Baseline | Sửa review |
| --- | ---: | ---: |
| Main JS | 830,25 kB · gzip 205,74 kB | 834,59 kB · gzip 207,43 kB |
| Emblem Lab route JS | 30,42 kB · gzip 11,00 kB | 35,68 kB · gzip 12,06 kB |
| Worker JS | 22,26 kB | 29,88 kB |

Chunk chính tăng 4,34 kB, khoảng 0,52% raw. Worker vẫn tải theo lượt tìm từ route. Chrome headless trên bản build local ghi nhận 33 ms và 36 ms từ tạo Worker đến sẵn sàng, với một mẫu VI và một mẫu EN. Từ click đến card đầu tương ứng 293 ms và 1.094 ms. Một lần chạy sau phục hồi 404 đạt 1.546 ms. Các mẫu này gồm thời gian khởi tạo và render, lấy từ QA chức năng dưới tải máy cục bộ.

## Mốc triển khai ban đầu · 09/12/2026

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
