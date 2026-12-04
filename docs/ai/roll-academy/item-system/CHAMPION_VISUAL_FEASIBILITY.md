# Khả thi của hình thể tướng trên sân

RA-044 giữ hình đại diện 2D trên ô lục giác. Audit của repo kiểm đủ 94 mục ảnh Live 19.1 cho splash và ảnh vuông, cùng đầy đủ API ID và biến thể. Data Dragon tài liệu hóa `image.full` cho splash và `image.icon` cho icon vuông. Chưa có nguồn hình toàn thân hoặc mô hình Set 19 Live đã kiểm định kèm căn cứ sử dụng cho prototype. Chỉ mục TFT standalone CommunityDragon `19.1.0` đang trỏ bản PBE. [Đánh giá nguồn ảnh Phase 2](../phase2/CHAMPION_VISUAL_FEASIBILITY.md) · [Tài liệu Riot](https://developer.riotgames.com/docs/tft#data-dragon) · [Pin CommunityDragon](https://explore.communitydragon.org/tft/19.1.0/cdragon/export.json) · [Điều khoản tài nguyên Riot](https://www.riotgames.com/en/legal)

| Phương án | Điều kiện và ảnh hưởng kỹ thuật |
| --- | --- |
| A · Ảnh toàn thân nền trong | Cần ảnh của đúng biến thể và nguồn có bằng chứng sử dụng. Có thể thêm vào lớp hình ảnh hiện tại, giữ hitbox theo lục giác, giới hạn kích thước để thấy sao, đồ và các ô liền kề. Đây là hướng ít thay đổi nhất nếu tìm được nguồn. |
| B · Sprite hoặc hình 2.5D có idle | Cần chuỗi ảnh, tọa độ neo và hướng thống nhất. Tăng byte giải mã và mức cập nhật giao diện. Cần khung tĩnh cho chế độ giảm chuyển động và kích cỡ nhỏ. |
| C · Mô hình 3D | Cần model, texture, rig, quyền sử dụng và renderer phù hợp. Chi phí bộ nhớ, tải asset và xử lý con trỏ cao hơn. Tốn thêm công để giữ nhãn sao, trang bị và vùng thả đồng bộ với lớp 3D. |

Có thể xem xét lại nếu có 3–5 ảnh đúng Set và biến thể có căn cứ sử dụng, ví dụ Ahri, Jhin và Producer Sona. Giữ engine và hitbox tách khỏi lớp hình, đặt phương án chân dung trong cài đặt và chỉ tải ảnh mẫu được đưa ra sân. Trước khi cân nhắc mở rộng, kiểm độ đọc ở 1366×768 và fullscreen, thao tác thả ở cạnh ô, sao và ba ô trang bị, cùng thời gian tải và phản hồi trên máy có thể kiểm thử.

Đợt này dừng ở đánh giá nguồn và phương án. Chưa có prototype, phép đo FPS hoặc bằng chứng hiệu năng cho sprite hay 3D. [Hiển thị hiện tại](../../../../src/components/roll-academy/AcademyArtwork.tsx) · [Chọn tài nguyên](../../../../src/lib/roll-academy/academy-assets.ts)
