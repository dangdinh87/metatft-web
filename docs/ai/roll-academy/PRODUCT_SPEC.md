# Roll Academy V1

Roll Academy giúp người chơi luyện đọc cửa hàng, mua đúng tướng và quản lý vàng, hàng chờ dưới áp lực thời gian. Bài tập nằm trong MetaTFT với một người chơi và bảy đối thủ mô phỏng. Người chơi tự chọn mục tiêu và quyết định thao tác. Trạng thái bài tập độc lập với dữ liệu trận đang chơi.

## Luồng chính

1. Mở **Công cụ → Luyện roll** hoặc **Luyện roll đội hình này** từ chi tiết đội hình. Link comp điền tướng hợp lệ và gợi ý cấp theo playstyle, tăng cấp gợi ý nếu cần để tier của mọi mục tiêu có thể xuất hiện. Người chơi vẫn sửa được cấp, mục tiêu, vàng và mức tranh bài.
2. Chọn bài tập và lobby, xem luật thử nghiệm và thời gian. Cùng phiên bản luật, seed, cấu hình và thời điểm thao tác phải tái hiện kết quả.
3. Mua tướng từ shop, refresh, khóa shop, di chuyển giữa sân và hàng chờ, bán và mua XP khi bài tập cho phép. Shop và vàng cập nhật ngay. Bài tính giờ kết thúc khi hết giờ hoặc khi người chơi chọn dừng.
4. Xem số lần roll, vàng, tướng xuất hiện và đã mua, bỏ lỡ, mua nhầm, thời gian phản ứng, tài nguyên, tiến độ và tranh bài. Lịch sử trình duyệt hỗ trợ so sánh qua các lượt.

| Bài tập | Mục tiêu |
| --- | --- |
| Roll down | Dùng ngân sách và thời gian do kịch bản đặt để xây carry/tank, thường ở cấp 6–9. |
| Tranh bài | So các lượt có 0, 1, 2 hoặc nhiều đối thủ theo cùng bài. Xem mức độ bể thu hẹp sau lượt. |
| Phản xạ | Mua nhóm tướng đã chọn theo lần shop xuất hiện. Có thể bật gợi ý khi mới tập. |
| Reroll | Quản lý copy và lên ba sao cho mục tiêu, có thể bắt đầu từ copy đã sở hữu. |
| Daily | Một bài tập dùng ngày, version và seed cố định để so sánh trong phạm vi cục bộ. |

Lobby có các preset ít tranh bài, thực tế, tranh bài, động và tùy chỉnh. Lobby thực tế/động giấu số lượng bể chính xác khi đang chơi. Dùng tên và hình hiệu MetaTFT để nhận diện tướng ở V1. Mức độ mô phỏng được ghi trong [luật](SIMULATION_RULES.md).

## Tiêu chí nghiệm thu

- Một bể hữu hạn giữ tổng copy qua refresh, mua/bán, nâng sao và hành động đối thủ. Vàng, sân và hàng chờ nhất quán ở cả nhánh thành công và thất bại.
- Ghép đúng Set 19 và patch cấu hình. Đổi sang mùa chưa hỗ trợ hiện trạng thái chờ. Luồng luyện không thay đổi nội dung trang công cụ hoặc đội hình cũ.
- Hoàn thành được luồng bằng chuột, touch và phím tắt đã chỉnh. Có nhãn thử nghiệm, phản hồi lỗi, timer và báo cáo. Bài nâng cao giấu gợi ý mục tiêu ở shop.
- Điểm kỹ năng dựa trên cơ hội xử lý quan sát được. Mục tiêu không xuất hiện và tác động tranh bài có giải thích riêng. Median và trung bình dựa trên lần mua đã đo được.
- Kiểm engine, phân phối, browser desktop/mobile, SSR/route và regression. Ghi giới hạn trong [tiến độ](PROGRESS.md).
