# Thiết kế Phase 4

Tài liệu lưu thiết kế Phase 4 tại `231f50e`. Sân luyện của mốc này đặt trong một đài quan sát trên núi với nền đá xanh xám, ánh cyan ở viền sân và điểm nhấn đồng mờ. Tâm ảnh tĩnh giữ ít chi tiết để đọc được quân, đường viền ô và chiến lợi phẩm. Nền mặc định hiện tại là Basalt Foundry. [Đối chiếu nguồn trực quan Phase 4](VISUAL_AUDIT.md) · [Thiết kế Basalt Foundry](../layout-review/FIDELITY_CORRECTION.md)

| Vị trí | Thiết kế |
| --- | --- |
| Giữa | Một mặt sàn phối cảnh gồm 28 ô của người chơi, vùng đối phương phía xa và hàng chờ 9 ô gắn sát cạnh gần. Lưới mỏng, màu nhẹ trên sân. Trạng thái hover, ô hợp lệ và ô đang nhận thả có độ tương phản tăng dần. |
| Cạnh trái | Mục tiêu và tộc hệ nằm trên, kho trang bị sát cạnh hàng chờ. Kho kẹp vào khung riêng trong cột trái để không chiếm đất thao tác. Dùng biểu tượng vuông, viền phân nhóm và tooltip VI/EN hiện có. |
| Cạnh phải | Danh sách tám người chơi giữ avatar, máu và nút xem sân. Hàng đang quan sát có điểm nhấn cyan. |
| Phía trên | Nhóm stage và timer. Đồng hồ dùng số tabular, thay đổi màu khi gần hết giờ. Menu và fullscreen giữ vị trí góc và hitbox riêng. |
| Phía dưới | Thanh kinh tế gồm cấp, XP, tỷ lệ, vàng và lãi. Năm thẻ shop mang viền theo giá tướng, nút XP và roll cạnh nhau trong cùng cột. Khóa shop, bán và đổi vị trí giữ lối bấm bên phải. |

## Phối cảnh và phản hồi

Mặt sàn, ô bấm, chân tướng và bóng dùng cùng một phép chiếu theo vị trí. Chuột phải qua phép chiếu ngược để giữ tọa độ engine và bán kính nhặt của Phase 3. Vùng ô giữ chính xác 28 nút bàn cờ và 9 nút hàng chờ hiện có. Hình tướng theo Portrait Mode có viền giá, sao, vật phẩm và điểm sáng khi chọn. Hiệu ứng trang trí không bắt pointer.

| Cấu hình | Chi tiết |
| --- | --- |
| Performance | Mặt sân phối cảnh với nền màu, Portrait Mode, bóng đơn giản và phản hồi nhặt gọn. |
| Balanced | Nền minh họa, chân dung theo độ sâu, đổ bóng nhẹ và hiệu ứng rơi, nhận đồ. |
| Quality | Chiều sâu nổi bật hơn qua vật liệu, ánh sáng và hiệu ứng linh thú, kể cả khi không có nguồn hình thể tướng phù hợp. |

Chuyển cấu hình trong cùng lượt giữ vàng, thời gian, bàn, vị trí linh thú và phần thưởng. Tắt hiệu ứng và tùy chọn Reduced Motion đều giảm chuyển động trang trí. Chạy, nhặt theo khoảng cách và kéo thả dùng cùng cách tính ở cả ba cấu hình. Bố cục được kiểm tại 1366×768, 1920×1080 và 2560×1440.

## Nền Đài quan sát

Ảnh được tạo từ prompt văn bản bằng ImageGen tích hợp và tối ưu WebP 1672×941 cho bản bàn giao Phase 4. Bản gốc nằm trong lịch sử Git ở `231f50e`. [Nguồn tài sản](ASSET_LICENSE_REGISTRY.md)

> Use case: stylized-concept. Original environment plate for a desktop tactical training game called Roll Academy. Panoramic 16:9 of a modern open-air mountain observatory used as a training arena, rendered as premium painted 2.5D game environment with realistic material lighting, from a raised near-side centered camera looking down towards the far end. Wide expansive uninterrupted flat dark cool slate floor area centered, made from a single seamless satin material, broad low-contrast teal skylight, dark foreground at lower edge for overlay. Stone terraces, long dark metal rails, fluted pillars with tiny warm amber lamps and a pale cyan mountain horizon only occupy the upper quarter and sides. Blue-grey fog provides separation. Serious restrained palette with deep inky navy shadows, teal accents and small worn brass details. Symmetrical structural composition. Keep most of middle (x 14–86%, y 32–85%) free of objects, markings and textures so our actual CSS board can be drawn there. Environment only. No characters, no entities, no icons, no launcher, no lettering, no text, no watermark, no UI, no lines forming a game grid. Create a distinct original observatory, no references to any existing video game assets.
