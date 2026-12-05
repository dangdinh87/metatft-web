# Hiệu năng Phase 4

## Điều kiện đo

Máy Windows báo Intel Core i5-12450H, 15,7 GiB RAM, Intel UHD Graphics và NVIDIA GeForce RTX 2050. Trình đo dùng Chrome 158 headless qua CDP với trình duyệt riêng, bản build local và viewport 1366×768 ở DPR 1. Hai GPU có mặt trên máy, hiệu năng GPU vật lý và độ trễ từ thiết bị tay đến màn hình vẫn cần đo trực tiếp.

Tính độ trễ từ `keydown` của D đến khi vàng authoritative đổi trong DOM. Đo callback `requestAnimationFrame` để quan sát nhịp trình duyệt, cùng heap JavaScript sau khi CDP yêu cầu thu gom rác. Các phép đo này chỉ bao gồm lớp phần mềm. Mục đối chiếu ngắn dùng thao tác và điều kiện giống nhau trên base `a67e6c4` và Phase 4.

## Lượt 5 phút trước tinh chỉnh vùng bấm chân dung

Phiên Chromium có 301,817 giây đang chơi và 304,866 giây tính cả các lần chơi lại. Bài 4-2 dùng vòng 90 giây và 92 vàng theo lựa chọn có sẵn. Ba vòng đầy đủ nhặt 7/7 phần thưởng mỗi vòng. Vòng thứ tư chạy thêm khoảng 32 giây. Người chơi dùng chuột phải đi qua sân và bấm D trong lúc chạy hoặc nhặt.

Trong 163 mẫu roll, trung vị là **16,8 ms**, p95 **26,7 ms**. Có 41.581 khoảng callback `requestAnimationFrame`, p95 **7,1 ms** và 27 khoảng trên 50 ms. Heap sau GC tăng từ 8,40 MB lên 11,06 MB và gần như ngang ở hai mẫu cuối. Có một lượt kiểm tra Chrome thường ngắn trên cùng máy trong phút đầu. Dữ liệu local giữ trong `.cache/roll-academy-phase4/stress-pre-portrait-DFhUyj_7.json`.

## Lượt 5 phút trên bản bàn giao

Bản build có vùng bấm chân dung chạy **301,636 giây đang chơi**, **305,338 giây** tính cả chuyển vòng. Hình thức gồm ba vòng 90 giây và 31,636 giây ở vòng thứ tư. Mỗi vòng đầy đủ nhặt 7/7 phần thưởng. Cùng máy có kiểm thử viewport và ghi hình gameplay trong phần đầu phép đo.

| Phép đo | Kết quả |
| --- | --- |
| Roll với phím D | 163 mẫu, p50 **15,5 ms**, p95 **28,9 ms**. |
| Khoảng callback `requestAnimationFrame` | 42.462 mẫu, p95 **7,1 ms**. 32 khoảng trên 50 ms. |
| Heap JS sau GC | **8,17 MB** đầu lượt, đỉnh mẫu **10,85 MB**, cuối **10,85 MB**. |
| Lỗi JavaScript ghi nhận | 0. |

Đạt mục tiêu dưới 50 ms cho phép đo từ D đến DOM ở lần chạy này. Dữ liệu local lưu tại `.cache/roll-academy-phase4/final-performance/stress.json`.

## Đối chiếu trước/sau bằng cùng thao tác

Hai bản build đều chạy ở 1366×768, seed `realistic:v1:arena-loot`, cấu hình mặc định, bốn lần làm nóng và 30 lần bấm D khi linh thú di chuyển. Chạy hai lượt riêng sau phép đo 5 phút.

| Phép đo | Base `a67e6c4` | Phase 4 |
| --- | ---: | ---: |
| Roll đến DOM p50 | 14,9 ms | 15,3 ms |
| Roll đến DOM p95 | 24,1 ms | 19,3 ms |
| Khoảng callback rAF p95 | 7,2 ms | 13,8 ms |

Lượt ngắn ghi nhận khoảng callback tăng trên Phase 4 dù độ trễ thao tác p95 giảm. Mức 13,8 ms thấp hơn khoảng 16,7 ms của nhịp 60 Hz, và phép đo 5 phút có p95 callback 7,1 ms. Một cặp mẫu headless ngắn chưa đủ để kết luận nhịp dựng ổn định trên GPU vật lý. Dữ liệu thô nằm trong `before/quick.json` và `after/quick.json` của thư mục QA.

## Tải tài nguyên

| Tài nguyên | Base `a67e6c4` | Phase 4 |
| --- | ---: | ---: |
| JavaScript route Academy trước nén | 255.264 byte | 258.917 byte |
| CSS route Academy trước nén | 93.285 byte | 107.388 byte |
| Ảnh nền mặc định khi vào lượt | 137.618 byte WebP | 70.870 byte WebP |

Performance bỏ ảnh nền và giảm bóng lẫn hoạt họa trang trí. Mặt sân tính hình đa giác một lần và dùng lại ở cả ba cấu hình. Linh thú, điểm đến và chiến lợi phẩm cập nhật transform qua vòng `requestAnimationFrame` của Phase 3. Tọa độ logic và giao dịch shop, vật phẩm tiếp tục dùng engine sẵn có. [Kiến trúc dựng hình](RENDERING_ARCHITECTURE.md)
