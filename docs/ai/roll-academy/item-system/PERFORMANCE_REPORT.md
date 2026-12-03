# Hiệu năng

Máy thử Windows với Intel Core i5-12450H. Các phép đo dưới đây dùng Chromium headless và Node 22.19.0 trên localhost.

| Phép đo | Kết quả |
| --- | --- |
| Browser bản build, viewport 1366×768, preset Áp lực cao | 12 lượt roll, đủ 12 lần cập nhật DOM vàng. Trung vị 11,4 ms và p95 22 ms từ click tới mutation DOM |
| Nhịp callback trên cùng bài đo 6,5 giây | p95 khoảng cách callback 8,3 ms. Một khoảng cách trên 50 ms trong 801 khoảng được lấy mẫu |
| Browser Vite dev sau khi bật tải trước icon | Trung vị 20,5 ms, p95 48,2 ms. Đo ban đầu khi chạy chung nhiều tác vụ cho p95 105,2 ms |
| Engine, ba seed với 5 phút giả lập mỗi lượt | 1.201 thao tác mỗi seed. `applyAction` p95 0,008–0,016 ms, lần cao nhất khoảng 0,99 ms |
| Heap Node giữ lại sau GC qua ba lượt engine | Tăng khoảng 22 KB trong phép đo ngắn. Kho tối đa 5 món trong kịch bản đo |

Tài nguyên đồ có URL ghim theo catalog, tải trước theo đồ khởi đầu, phần thưởng, mục tiêu và công thức khả dụng của bài. Kho dùng cache tải và giải mã ảnh của Academy. React memo hóa hình tướng để giữ phần nội dung chưa đổi khi trang bị một tướng. Animation chạy độc lập với giao dịch và tuân theo reduced motion. Âm thanh thiết lập sẵn của Academy áp dụng cả cho cầu và ghép đồ.

Mốc p95 50 ms đạt trong lượt build local này. Callback headless và độ trễ tới DOM chỉ đo trình duyệt thử nghiệm. FPS trên màn hình thật, độ trễ thiết bị nhập, phiên trình duyệt 5–10 phút và cấu hình Intel UHD hay RTX 2050 4 GB vẫn cần đo trên thiết bị tương ứng.
