# Giới hạn Roll Academy V1

- **Bộ luật thử nghiệm 19.1.** Roster dựa trên dữ liệu provisional của MetaTFT, lọc về tướng thường. Odds, pool, XP và một số hành vi theo nguồn lịch sử hoặc thiết kế mô phỏng. Ranked VN2 19.1 còn chờ xác minh. [Nguồn](RESEARCH.md) · [Luật](SIMULATION_RULES.md)
- **Hình tướng.** Tệp provisional có ảnh fallback từ các mùa cũ và skin LoL. Export PBE CommunityDragon đã đọc thiếu Set 19. V1 dùng tên, monogram và bậc vàng. Luyện nhận diện chân dung trong game còn chờ art đúng mùa. [Adapter](../../../src/data/roll-academy.ts)
- **Cơ chế đặc biệt.** Quest mở tướng và ô đảm bảo, unit giá đặc thù, dụng cụ Composer, biến thể có điều kiện, nguồn tướng ngoài shop, giao tranh và kỹ năng đặt vị trí nằm ngoài mô hình. Tướng ngoài tập hỗ trợ bị loại khỏi preset comp.
- **Hành vi đối thủ.** Rule-based và dùng cùng bể. Tỷ lệ gặp một bài, kiểu roll và thời điểm thời gian chỉ là kịch bản luyện.
- **Lưu trữ và locale.** Lịch sử và phím tắt theo trình duyệt. Xóa site data sẽ mất lịch sử. Locale thiếu bản dịch dùng tiếng Anh.
- **Daily Challenge.** Seed và trạng thái đầu tái lập trong cùng version. Kết quả client-side dùng để tự luyện. Xác thực kết quả và leaderboard toàn cầu thuộc phạm vi sau V1.

## V2 Preview

Đợt kiểm ảnh tiếp theo đã bổ sung 62/62 ảnh PBE cho roster Academy local. Mốc V2 dưới đây ghi trạng thái trước khi nhập. Coverage Live 19.1 và nguồn ảnh nằm trong [Champion Asset Integrity](../CHAMPION_ASSET_INTEGRITY.md).

- Asset chính thức, splash và portrait Set 19.1 chưa có coverage đã xác minh. Quân dùng biểu tượng minh họa, nền dùng một ảnh WebP nguyên bản và hai biến thể màu. Art sẽ cần một lần nhập và kiểm tra mới khi nguồn phát hành. [Nguồn và pipeline](V2_RESEARCH.md)
- W chọn ô trống đầu tiên khi đổi giữa bench và sân. Bán bằng vùng Bán riêng của Academy. Chưa đối chiếu thứ tự chọn ô, thao tác khi hàng chờ đầy, tỷ lệ giao diện và hiệu ứng với client 19.1 đang chạy.
- Stage, HP và vị trí đối thủ là dữ liệu kịch bản. Scouting xem bàn và bench của bot, kèm cấp, tộc/hệ và trạng thái mô phỏng. Bài luyện chỉ mô phỏng chuẩn bị và roll.
- Kiểm thử Web Audio xác nhận trình duyệt khởi chạy oscillator và chọn đúng tùy chọn âm lượng/mute. **MANUAL VERIFICATION REQUIRED** để nghe mức âm, cân bằng âm thanh và chất lượng loa/tai nghe. Các số hiệu năng đo trên một máy Windows và Chrome, với session ngắn từ requestAnimationFrame.
