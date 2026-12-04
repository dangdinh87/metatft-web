# Hiệu năng Phase 2

Thử trên Windows với CPU Intel Core i5-12450H, Node 22.19.0 và Chromium headless. Bài 5 phút dùng bản build local ở viewport 1366×768, preset Fast 8 cấu hình 300 giây và 950 vàng để đo lặp thao tác roll. Các đo lường dưới đây phản ánh phần mềm trong môi trường thử.

| Phép đo | Kết quả |
| --- | --- |
| Roll liên tục | 300,071 giây. 140 lượt roll có thay đổi số vàng trên DOM, trung vị **13,5 ms**, p95 **29,4 ms** từ click lập trình đến DOM. |
| Khoảng giữa callback render | p95 **7,1 ms** trong 1.561 mẫu `requestAnimationFrame`. Không có khoảng trên 50 ms trong các đoạn lấy mẫu. |
| Heap JavaScript sau GC | Đầu lượt **8,06 MB**, đỉnh lấy mẫu **9,92 MB**, cuối lượt **9,10 MB**. Các mốc theo phút có cả tăng và giảm. |
| Bốn lượt Chơi lại liên tiếp | Heap sau GC ở màn báo cáo lần lượt **12,51 / 12,92 / 13,16 / 13,27 MB**. Cả bốn lượt hết giờ và reset cầu đúng. Cần mẫu dài hơn để đánh giá bộ nhớ qua nhiều lượt. |
| Engine giao dịch hỗn hợp | Ba lượt seed mô phỏng 300 giây, 1.201 chuyển trạng thái mỗi lượt. `applyAction` p95 **0,014–0,025 ms**. Kiểm bảo toàn bể và ID duy nhất ở từng bước. |

Đồng hồ engine tiếp tục cập nhật theo nhịp lập lịch. Tick chỉ thay đổi thời gian không render lại toàn bộ phòng trước khi số giây hiển thị đổi. Icon được tải trước theo đồ khởi đầu, phần thưởng, rương và công thức khả dụng. Hiệu ứng bay dùng CSS, không nhận pointer và bỏ qua khi người dùng yêu cầu giảm chuyển động.

**NOT TESTED** FPS trên GPU Intel UHD và RTX 2050 Laptop 4 GB, thời gian từ chuột vật lý đến màn hình và VRAM. Kết quả headless dùng callback của trình duyệt, còn Node đo riêng engine.
