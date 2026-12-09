# Sử dụng Emblem Lab

1. Mở `/emblem-lab` hoặc chọn **Xếp bài theo ấn** trong Công cụ hay Team Builder. Trang chi tiết tộc/hệ có thể mở công cụ với ấn tương ứng.
2. Chọn các ấn đang có. Bấm một ấn thêm lần nữa để nhập bản trùng. Bấm ấn đã chọn để bỏ từng bản.
3. Chọn cấp 5–10 và mục tiêu. Tìm nhanh dùng khung mẫu. Chế độ khám phá còn thử thêm, bớt và thay tướng trong ngân sách tìm kiếm.
4. Mở **Tướng, trang bị và mở khóa** nếu có tướng bắt buộc, tướng loại trừ, chủ lực, đồ có sẵn hoặc tướng đã mở khóa. Mở khóa được khai báo theo kế hoạch. Công cụ có thể điền lựa chọn ban đầu từ Unlock Tracker của trình duyệt.
5. Bấm **Tìm đội hình**. Chọn mục tiêu hoặc phương án để xem lại. Dùng **So sánh với** để mở phương án thứ hai. Nếu bật lộ trình, bấm từng cấp để xem tướng thêm/thay và các mốc thay đổi.
6. Kiểm tra người cầm ấn, vị trí, đồ đang có và phần còn dư. Đồ ghi **Gợi ý** cần kiếm thêm. Nút **Mở trong Xếp bài** chuyển cấu hình bàn và các món thực sự đã gắn.

Điểm 0–100 xếp hạng các phương án trong lần tìm. Chữ Ranked chỉ hiện ở đội hình có mẫu đúng cấu hình và phạm vi đã kiểm chứng. Phiên bản local hiện chưa có mẫu đạt điều kiện. [Cách tính điểm](SCORING_MODEL.md) · [Giới hạn](KNOWN_LIMITATIONS.md)

## Chạy thử

```powershell
npm ci
npm run dev -- --host 127.0.0.1 --port 5257 --strictPort
```

Mở `http://127.0.0.1:5257/emblem-lab`. Bản tiếng Anh dùng `/en/emblem-lab`. Optimizer chạy trong trình duyệt và có thể dùng trên máy local với cấu hình Riot API bỏ trống.
