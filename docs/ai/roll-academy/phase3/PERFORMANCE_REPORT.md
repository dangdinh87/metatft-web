# Hiệu năng Phase 3

## Lượt benchmark trong trình duyệt

Các lượt dưới đây chạy trên checkpoint Phase 3 `1962046` trước khi đưa tính năng lên `main` mới. Dữ liệu thô lưu local trong `.cache/roll-academy-phase3/`.

Chạy **4-2 roll & loot** với timer 300 giây, 900 vàng và 7 chiến lợi phẩm. Chrome 158 headless trên Windows dùng viewport 1366×768 và tỉ lệ điểm ảnh 1. Máy chạy kiểm thử dùng Intel Core i5-12450H và hệ điều hành báo 15,7 GiB RAM. Script dùng chuột phải để đổi đích qua sân, tiếp cận chiến lợi phẩm và kích hoạt roll liên tục. Phép đo `requestAnimationFrame` chạy đến khi hết giờ và mở báo cáo.

| Môi trường | Thời gian | Số lần roll và nhặt | Roll tới DOM p50 / p95 | Khoảng callback rAF p95 | Khoảng trên 50 ms |
| --- | ---: | --- | ---: | ---: | ---: |
| Vite dev, có QA khác cùng máy | 300,079 s | 239 roll, 7/7 phần thưởng | 57,8 / 91,7 ms | 8,3 ms | 264 / 34.139 |
| Bản build local | 300,049 s | 255 roll, 7/7 phần thưởng | 10,2 / 21,3 ms | 8,2 ms | 16 / 37.867 |

Bản build đạt mục tiêu p95 dưới 50 ms theo phép đo roll tới DOM. p95 theo từng phút nằm trong khoảng 14,9–26,9 ms. Heap sau GC là 8,23 MB lúc bắt đầu, đạt đỉnh mẫu 10,81 MB và còn 9,95 MB ở màn hình báo cáo.

Lượt ở Vite dev vượt mục tiêu p95 50 ms. Heap sau GC là 12,10 MB lúc bắt đầu, đạt đỉnh mẫu 16,13 MB và còn 14,48 MB ở màn hình báo cáo. Điều kiện chạy khác nhau giữa hai lượt.

Độ trễ roll đo từ lệnh `.click()` đến khi giá trị vàng đổi trong DOM, xác nhận update trạng thái và React commit trong lượt tương tác đó. Khoảng giữa hai callback `requestAnimationFrame` là nhịp gọi lại của trình duyệt. Hai phép đo này chưa bao gồm độ trễ thiết bị nhập, GPU vật lý hoặc màn hình. Heap được đo sau khi yêu cầu garbage collection, gồm bộ ghi nhịp khung và dữ liệu dev runtime.

## Đối chứng engine

Ba lượt 300 giây theo đồng hồ mô phỏng chạy 18.000 bước/lượt ở 60 Hz logic. Mỗi lượt có 1.059 lần đổi đích, 382 roll, 5 phần thưởng trực tiếp và 2 rương được mở rồi chọn. Các bước kiểm tra bảo toàn bể tướng và quyền sở hữu duy nhất của vật phẩm. p95 phần engine đo được 0,0019–0,0039 ms. Kết quả này đo logic Node trên phiên local, chưa bao gồm DOM hay dựng hình.

## Thiết bị mục tiêu

**NOT TESTED** cho Intel UHD, RTX 2050 Laptop 4 GB và RAM 16 GB ở chế độ hiển thị thường. Cần chơi lại preset trên máy mục tiêu và đo FPS, frame pacing cùng độ trễ khi đang roll và nhặt. [Checklist](MANUAL_TEST_CHECKLIST.md)
