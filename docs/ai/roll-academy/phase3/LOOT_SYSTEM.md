# Chiến lợi phẩm trên sân

Trong Roll thực chiến, cầu và rương có vị trí hạ cánh theo seed riêng với RNG shop. Layout phân tán điểm rơi và giữ mỗi phần thưởng một ID. Bài **Roll và nhặt cầu 4-2** thả hai phần thưởng đầu lượt, rồi thả thêm một phần thưởng mỗi 6 giây đến giây 30 theo thời lượng mặc định. Các preset có đồ cũ giữ cấu hình phần thưởng và bắt đầu thả ngay khi vào lượt. [Kịch bản](../../../../src/data/roll-academy-realistic.ts)

1. Sự kiện bài luyện khai báo lúc spawn. Vật phẩm bay ra, đáp và nảy nhẹ. Thời gian từ spawn đến có thể nhặt là 560 ms trong Academy.
2. Linh thú chạy vào bán kính 44 đơn vị logic. Một bước có thể đi qua nhiều phần thưởng.
3. Cầu hoặc hộp gọi giao dịch cấp đồ/vàng đang có. Rương chuyển sang trạng thái mở lựa chọn. Nhận đồ từ rương chỉ áp dụng khi chọn đúng món và kho còn chỗ.
4. Khi kho đầy, giao dịch thất bại giữ nguyên phần thưởng và vàng. Phần thưởng chờ cho tới khi kho có chỗ hoặc có lần tiếp xúc mới. Cầu đã nhận và rương đã mở không cấp lại.

Sân không sinh đồ do giao tranh, nên vị trí, tốc độ bay, loại thưởng và số lượng đều do preset quy định. Bằng chứng Riot hiện có xác nhận những trường hợp đi qua cầu và giữ phần thưởng khi kho đầy. [Nghiên cứu](GAMEPLAY_RESEARCH.md) · [Engine chiến lợi phẩm](../../../../src/lib/roll-academy/arena-loot.ts)

Báo cáo cộng cầu, hộp và lượt nhặt mở rương. Số phần thưởng chưa xử lý gồm rương đã mở nhưng chưa chọn. Thời gian nhặt thông thường là trung vị thời gian từ khi đáp đến giao dịch thành công.
