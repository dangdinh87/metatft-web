# Roll thực chiến

**Roll thực chiến** (**Realistic Roll Down**) thêm kho đồ, tướng đầu lượt và phần thưởng mô phỏng vào bài roll có thời gian. Mở từ trang Luyện roll khi đang chọn Set 19 và catalog 19.1 hợp lệ. Các thử thách cũ vẫn truy cập được từ cùng màn hình. [Setup](../../../../src/components/roll-academy/RealisticSetup.tsx)

| Kịch bản | Thiết lập mặc định | Bài tập |
| --- | --- | --- |
| Fast 8 | Cấp 8, 55 vàng, 50 giây, 1 đối thủ kiểu đa dạng | Tìm Jhin 2★, ghép Vô Cực Kiếm và gắn cho Jhin. Có cầu linh kiện và hộp đồ chống chịu. |
| Reroll 3 sao | Cấp 5, 38 vàng, 50 giây, chơi một mình | Dùng số bản Katarina có sẵn để lên 3★. Mục tiêu trang bị là Huyết Kiếm và Quyền Năng Khổng Lồ. |
| Tranh bài | Cấp 8, 60 vàng, 55 giây, 3 đối thủ tranh mục tiêu | Tìm Yone 2★ trong bể chung đang bị cạnh tranh, chuẩn bị Huyết Kiếm và xử lý một cầu theo seed. |
| Chuyển bài | Cấp 8, 52 vàng, 55 giây, 2 đối thủ roll theo thời gian | Chuyển Vô Cực Kiếm từ Gnar sang Jhin 2★ qua Nam Châm Ma Thuật hoặc giao dịch bán hợp lệ. Hộp chuyển bài cấp Nam Châm và Áo Choàng Bạc. |
| Áp lực cao | Cấp 8, 40 vàng, 25 giây, 2 đối thủ roll theo thời gian | Nhặt cầu, tạo Vô Cực Kiếm cho Jhin, tìm Jhin và Leona 2★, rồi đưa tướng lên sân trong thời gian ngắn. |

Bảng lấy từ các preset mặc định. **Tùy chỉnh kịch bản** cho phép đổi cấp, vàng, thời gian từ 1 đến 300 giây, độ khó, seed, số đối thủ và kiểu bể chung. Đặt riêng tướng, sao, khu vực sân/hàng chờ và một món đang mang cho mỗi dòng tướng đầu lượt. Có thể đổi đồ trong kho, các cầu/hộp, tướng mục tiêu, số sao mục tiêu và đồ yêu cầu trên từng tướng. [Preset và bộ chuyển kịch bản](../../../../src/data/roll-academy-realistic.ts)

Các bản sao đầu lượt được trừ vào bể chung của bài luyện. Đối thủ không giữ bản sao trong chế độ một mình. Các chế độ khác có lịch mua và roll mô phỏng. Cùng preset, seed và phiên bản luật tái lập thiết lập và kết quả ngẫu nhiên ban đầu. Để tái lập cả quá trình, dùng cùng thao tác ở cùng mốc thời gian, bởi lịch đối thủ tiếp tục chạy trong bài có đồng hồ. Chọn **Chơi lại** để mở phiên mới với cấu hình hiện tại. [Kiến trúc](ARCHITECTURE.md) · [Phần thưởng](LOOT_RULES.md)
