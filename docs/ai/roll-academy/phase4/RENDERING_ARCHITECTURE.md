# Phối cảnh và lớp hiển thị

## Hệ tọa độ

Roll Academy giữ hệ tọa độ gameplay Phase 3 rộng 1.000, cao 640 đơn vị. Phép chiếu của Phase 4 diễn ra ở lớp giao diện. Tốc độ, gia tốc, giới hạn di chuyển, tọa độ xuất hiện theo seed, bán kính nhặt và thời gian cầu chạm đất vẫn do engine Phase 3 xử lý.

Phép chiếu chuẩn hóa `u = x / 1000` và `v = y / 640`. Hệ số phối cảnh `k = 0,38` cho tỷ lệ `s = (1 − k) / (1 − k × v)`. Tọa độ vào viewport là `X = 0,5 + (u − 0,5) × 0,98 × s` và `Y = 0,045 + 0,91 × v × s`. Cạnh xa rộng khoảng 61% vùng hiển thị, còn cạnh gần rộng 98%.

Chuột phải dùng cùng kích thước `getBoundingClientRect()` như lớp hiển thị. Từ `t = (Y − 0,045) / 0,91`, phép chiếu ngược tính `v = t / (1 − k + k × t)`, rồi dùng `s` ở trên để tính `u = 0,5 + (X − 0,5) / (0,98 × s)`. Vùng ngoài hình thang để trình duyệt xử lý như bình thường. Đích trong sân tiếp tục qua giới hạn gameplay. Khi đổi kích thước hoặc fullscreen, phép chiếu dùng kích thước mới và giữ tọa độ logic đang chạy.

## Vẽ và tương tác

| Lớp | Cách hiển thị và tương tác |
| --- | --- |
| Nền | SVG tĩnh vẽ mặt sân, đường phân vùng và hai lưới. Bốn hàng phía xa là hình trang trí. Cả 28 ô phía người chơi dùng cùng tập đỉnh đã chiếu cho đường viền SVG và `clip-path` của nút. |
| Ô sân và hàng chờ | 28 nút sân và 9 nút hàng chờ giữ ID và thuộc tính nhận thả hiện có. Viền sáng cho biết hover, focus và khả năng thả. Hàng chờ tạo thành bệ gắn vào mép gần của sân. |
| Chân dung tướng | Chân dung, sao và vật phẩm neo ở tâm đã chiếu của ô. Chiều rộng theo độ sâu, chân tướng quyết định thứ tự vẽ. Vùng pointer riêng trên phần chân dung nhô lên hỗ trợ chọn, nhấc và thả đồ vào đúng tướng. Vùng này không thêm điểm dừng bàn phím và nhường đích thả cho lưới khi kéo tướng. Tooltip và hiệu ứng bay lấy vị trí từ chân dung hoặc ô tương ứng. |
| Linh thú, dấu chỉ điểm và chiến lợi phẩm | Một vòng `requestAnimationFrame` cập nhật trực tiếp transform, độ sâu và trạng thái hiển thị. Cầu bay, nảy và nằm chờ theo thời gian của bài luyện. Bóng bám mặt đất trong khi phần vật phẩm có độ cao riêng. |
| Nhặt trực tiếp | Nút nhận cầu hoặc mở rương nhận pointer khi chế độ nhặt trực tiếp đang bật và đồ đã chạm đất. Trong lúc kéo tướng hoặc vật phẩm, nút nhặt nhường hitbox cho thao tác kéo thả. |

Lớp sân tạo một stacking context. Trong lớp sân, tướng, linh thú và cầu dùng `10 + round(1000 × Y)` theo chân hoặc điểm tiếp đất. Bảng kho, cửa hàng, menu và tooltip giữ lớp riêng. Thao tác nhận thưởng tiếp tục đi qua engine giao dịch, kể cả khi nhiều cầu chạm bán kính nhặt trong một khung hình.

Performance, Balanced và Quality dùng chung phép chiếu, hitbox và thứ tự vẽ. Cấu hình thấp và Reduced Motion giảm hiệu ứng, còn đồng hồ và cơ chế nhận phần thưởng tiếp tục dùng cùng mốc thời gian. Phase 4 dùng React, SVG và CSS có sẵn. Phép chiếu được kiểm thử ở tâm và cạnh hình thang, trên viewport có kích thước lẻ, và với toàn bộ 28 hitbox sân.
