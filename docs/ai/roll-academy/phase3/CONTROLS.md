# Điều khiển Roll Academy Phase 3

Mở Roll Academy trên máy tính, chọn Set 19 rồi vào bài trong **Roll thực chiến** có cầu, hộp hoặc rương. Chú thích **Chuột phải để di chuyển** xuất hiện ở bàn luyện khi có hệ thống loot arena.

Để thử chiến lợi phẩm theo đợt, chọn **Roll và nhặt cầu 4-2** (**4-2 roll & loot**). Bài bắt đầu ở cấp 8 với 72 vàng, 75 giây và hai đối thủ mô phỏng. Mục tiêu gồm Jhin và Leona 2★, cùng Vô Cực Kiếm cho Jhin. Có năm phần thưởng trực tiếp và hai rương lựa chọn. [Preset](../../../../src/data/roll-academy-realistic.ts)

| Thao tác | Kết quả |
| --- | --- |
| Bấm chuột phải trên sân | Linh thú chạy tới điểm chỉ định. Đích nằm trong vùng sân có thể di chuyển, kể cả khoảng giữa các ô. |
| Bấm chuột phải ở điểm mới khi đang chạy | Lệnh mới đổi hướng ngay từ vị trí hiện tại. |
| Giữ chuột phải và rê con trỏ trong sân | Đích liên tục theo vị trí chuột trong vùng có thể di chuyển. Thả nút ngừng cập nhật đích, linh thú hoàn tất lệnh di chuyển đã nhận. |
| Bấm chuột trái | Mua tướng, chọn món, chọn đích và kéo/thả. Một lần bấm trên sân không di chuyển linh thú. |
| **D / F / E / W** | Roll / mua XP / thử bán tướng / đưa tướng lên sân hoặc về hàng chờ theo chỉ định. Những phím này dùng được trong khi linh thú chạy hoặc cầu đang xuất hiện. |
| Đưa linh thú đến gần cầu hay hộp đã rơi xong | Thu phần thưởng. Với rương chọn, mở danh sách để người chơi chọn bằng nút hoặc bàn phím. Nếu kho chưa đủ chỗ, dọn chỗ rồi nhặt hoặc chọn lại. |
| **Nhặt trực tiếp** (**Direct pickup**) | Bật để bấm vào phần thưởng đã rơi xong hoặc dùng Tab và Enter/Space. Mặc định tắt. Các thao tác chuột phải vẫn có thể sử dụng. |

Menu ngữ cảnh của trình duyệt chỉ bị chặn trên vùng gameplay nhận lệnh di chuyển. Shop, menu và tooltip giữ thao tác riêng. Khi nhả nút ngoài bàn, trình luyện bỏ trạng thái giữ chuột. Khi mất focus hoặc có `pointercancel`, linh thú dừng. Có thể tiếp tục bằng lệnh mới khi quay lại sân. Resize và fullscreen quy đổi từ cùng tọa độ logic của phiên.

Chuột phải và nhặt theo khoảng cách dựa trên thao tác TFT PC và trường hợp đi qua cầu đã công bố. Giữ chuột phải để bám con trỏ, vòng biên arena, nhặt trực tiếp bằng bàn phím và hành vi browser là quy tắc của Academy. [Nghiên cứu gameplay](GAMEPLAY_RESEARCH.md) · [Hướng dẫn thao tác Phase 2](../phase2/USER_GUIDE.md)
