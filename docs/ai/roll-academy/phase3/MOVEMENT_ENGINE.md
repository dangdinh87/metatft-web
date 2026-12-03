# Engine di chuyển linh thú

Linh thú có vị trí X/Y, đích, hướng, tốc độ và trạng thái chuyển động riêng. Sân logic 1000 × 640 giới hạn vị trí trong X 40–960 và Y 35–600. Chuyển đổi tọa độ từ hình chữ nhật đang hiển thị sang sân logic giúp giữ đúng đích khi resize hoặc fullscreen. Tọa độ logic chạy liên tục, gồm cả điểm giữa các ô. Engine di chuyển không đặt, giữ chỗ hay di chuyển tướng. [Engine](../../../../src/lib/roll-academy/arena-movement.ts)

Mỗi bước tính quãng đường dựa vào thời gian trôi và tích phân các đoạn tăng tốc, chạy đều, giảm tốc. Tiếp nhận đích mới ngay cả giữa đường. Đổi hướng giữ vị trí hiện tại, tránh nhảy đến đích. Tốc độ tối đa, giảm tốc và ranh giới là điều chỉnh của Academy.

Giao diện cập nhật CSS transform từ `requestAnimationFrame`. Cùng một bước dùng đoạn đường từ vị trí cũ tới vị trí mới để phát hiện mọi cầu chạm tới sau khi đáp đất. Kết quả được xử lý theo thứ tự tiếp xúc. Thời điểm đáp, bán kính và thứ tự hòa đều có quy ước tái lập. [Khoảng cách và layout](../../../../src/lib/roll-academy/arena-loot.ts) · [Điều khiển](CONTROLS.md)

Các giao dịch shop, tướng và đồ vẫn đi qua `applyAction` với đồng hồ phiên. Reduced Motion bỏ chuyển động trang trí và giữ thời gian chạy thật của linh thú. Mở menu hoặc đổi góc nhìn dừng input arena. Việc thoát lượt hủy vòng hoạt họa và listener liên quan. [Lớp hiển thị](../../../../src/components/roll-academy/AcademyTactician.tsx)
