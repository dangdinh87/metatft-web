# Checklist kiểm thử thủ công Phase 2

Dùng preview local và một cửa sổ riêng để giữ lịch sử trình duyệt hiện có. Mỗi ca ghi viewport, trình duyệt, locale, preset, seed và kết quả PASS/FAIL/BLOCKED/NOT TESTED. Ghi timestamp hoặc ảnh khi có khác biệt. Cổng mặc định của phiên preview là **5217**.

## Phiên luyện và giao dịch

- [ ] **Roll thuần và thử thách ngày.** Mở Set 19, vào thử thách thường rồi chơi Daily. So shop lượt đầu khi chơi lại cùng seed và ghi nhận lịch sử/điều khiển cũ.
- [ ] **D/F/E/W và chuột.** Roll nhanh bằng D và nút, mua bằng chuột, mua XP bằng F, bán bằng E, chuyển với W, kéo giữa sân/hàng chờ và hoán đổi ô có tướng. Khóa shop, dùng thao tác hợp lệ hoặc hết chỗ và quan sát phản hồi.
- [ ] **Ghép/gắn/bán/nhập sao.** Với Fast 8, nhận cầu, ghép Vô Cực Kiếm trong kho rồi gắn. Lặp lại bằng cách đặt nguyên liệu thứ nhất lên tướng rồi kéo nguyên liệu thứ hai vào. Dùng Reroll 3 sao hoặc Chuẩn bị toàn diện để nhập các bản sao có đồ. Thử bán, chuyển vị trí hoặc tháo đồ trên cả sân và hàng chờ.
- [ ] **Biên sức chứa.** Tùy chỉnh với 20 đồ và gần đầy hàng chờ. Mở cùng rương/cầu, thử nhận phần thưởng và trả đồ khi bán hoặc tháo. Làm trống kho để thử lại. Với đủ 3 ô, thử gắn món thứ tư, đồ Unique lặp hoặc Găng Đạo Tặc kèm đồ khác. Đối chiếu vàng, số bản tướng và số món sau từng thao tác.
- [ ] **Ấn.** Thử gắn ấn hợp lệ, đưa tướng từ hàng chờ lên sân rồi chuyển về. Xem số tộc/hệ thay đổi theo bàn đang triển khai. Thử ô là tướng đã có tộc tương ứng.
- [ ] **Rương.** Trong Quản lý chiến lợi phẩm, mở bốn nhóm rương, đọc tooltip, bỏ rương mở để thử roll, chọn một lần và bấm lặp mục vừa lấy. Lặp với kho đầy, đồng hồ sắp hết và cùng seed để đối chiếu danh sách.
- [ ] **Búa Rèn.** Trong Chuẩn bị toàn diện, dùng lên Neeko có Cung. Kiểm đồ mới nằm trong kho và Búa giảm một. Gắn kết quả lên tướng, rèn tiếp và kiểm kết quả không quay về Cung trong chuỗi này. Thử tướng không đồ, món thiếu pool, kho đầy và hai thao tác sát nhau.
- [ ] **Nam Châm Hoàng Kim.** Trong Chuẩn bị toàn diện, dùng lên Gnar, gắn lại rồi dùng lần nữa. Kiểm Nam Châm còn trong kho, trang bị quay về và hộp vật phẩm thêm Búa Rèn khi điều kiện chuyển đã bật. Thử kho đầy và tướng không có món tháo được.
- [ ] **Thời hạn và reset.** Mở cầu/rương sát mốc 0, thao tác lặp sau hết giờ, kết thúc sớm từ Esc, chơi lại nhiều lần và đổi seed. Kiểm kết quả lượt cũ và phần thưởng trong phiên mới.

## Hiển thị, khả năng truy cập và tuyến khác

- [ ] **Fullscreen và resize.** Thử ở **1366×768**, **1920×1080** và **2560×1440**, đổi kích thước khi đang kéo, có rương đang mở hoặc trước lúc nhận cầu. Kiểm vị trí shop, sân, kho, hàng chờ, tooltip, thanh cuộn và phiên còn theo cùng seed/timer.
- [ ] **Hiệu ứng.** Bật và tắt Hiệu ứng, mô phỏng `prefers-reduced-motion`, chọn chất lượng Thấp và tắt âm thanh. Dùng nút/Tab kiểm focus, thả đồ, roll liên tiếp và đọc tooltip ở VI/EN. Kiểm ảnh thiếu/lỗi dùng hình trung tính đúng vị trí.
- [ ] **Linh thú.** Bật/tắt khi có cầu, bấm ô trống, bấm nhận rồi roll và kéo tướng trong lúc marker di chuyển. Kiểm nhặt một lần. Trong lượt khác, tắt, mở menu, scout hoặc để hết giờ giữa lúc marker di chuyển. Xác nhận bấm nhận trực tiếp vẫn hoạt động.
- [ ] **Hồi quy website.** Mở trang chủ, Item Lab, Ranked Statistics, Team Builder và Set 18 archive. Kiểm đường dẫn VI/EN, empty state hợp lệ, ảnh đúng Set và có thể quay về Academy. Tách lỗi baseline ra khỏi lỗi mới trong `TEST_RESULTS.md`.

Để chơi thử theo video, dùng **Chuẩn bị toàn diện**. Nhặt cầu vàng và hộp, mở rương, chọn đồ, rèn, tháo đồ, roll lấy bản nâng sao, ghép/gắn và đưa tướng lên sân. Kết thúc để hiện báo cáo. Các phép đo 5 phút và ghi hình thuộc hai lượt kiểm riêng để tránh nhầm số liệu runtime với thao tác đang quay.
