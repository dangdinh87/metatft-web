# Quy tắc cầu vật phẩm và hộp đồ

## Phần thưởng được Riot xác nhận

| Nguồn thưởng trong trận | Điều kiện hoặc loại phần thưởng có bằng chứng |
| --- | --- |
| Lính PvE đầu trận | Riot gỡ nhóm khởi đầu chỉ có một linh kiện từ lính giai đoạn 1. Ghi chú không liệt kê đủ các nhóm phần thưởng còn lại. [Riot 19.1, PvE](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) |
| Lucky Treasure | Mỗi người chơi được một Radiant Lucky Item Chest ở 3-5 khi encounter này xuất hiện. Bằng chứng xác nhận vật phẩm cấp, mốc và số lượng. [Riot 19.1, Opening Encounters](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) |
| Item Forge | Encounter cấp hai đồ hoàn chỉnh ngẫu nhiên và hai Búa Rèn ở 3-3. Pool và trọng số của hai món không được nêu. [Riot 19.1, Adjusted Encounters](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) |
| Quà của Gwen | Ghi chú gắn phần thưởng một linh kiện và kéo đặc biệt với hai vòng chọn chung đầu tiên. [Riot 19.1, Returning Encounters](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) |
| Beat Drop và Scuttle Party | Beat Drop cấp một cầu đồ khi người chơi còn 40 Máu. Scuttle Party thay vòng PvE bằng Cua Kỳ Cục rơi thêm loot. Ghi chú chưa định lượng phần thưởng bên trong các cầu. [Riot 19.1, Encounters](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) |
| Bonus Gifts và Nesting Anvils | Riot tăng tỷ lệ kích hoạt của riêng nâng cấp Bonus Gifts lên 35%, với cầu ngoài PvE có xác suất thấp hơn và chưa có con số. Cầu Bonus Gifts xuất hiện ở giai đoạn 2 hoặc sinh tiếp từ cầu giai đoạn 2 dùng phần thưởng của giai đoạn 2. Sửa lỗi Nesting Anvils khi đi qua cầu trong lúc kho đầy xác nhận có tương tác nhặt kiểu di chuyển trong client ở trường hợp này. [Riot 19.1, Augments và Bug Fixes](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) |
| Collab | 19.1B giảm giá trị phần thưởng ở giai đoạn 3, 4 và 5, đồng thời giảm cơ hội nhận tướng 3 vàng ở giai đoạn 3 và 4. Riot chưa nêu bảng hoặc tỷ lệ mới. [Riot, bản sửa nóng ngày 02/12/2026](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) |

Tên trong Data Dragon cho phép nhận diện item, hộp và encounter, ví dụ `DA_RadiantLuckyItemChest`. Tên và icon không mô tả pool, bảng trọng số, các chuỗi rơi đồ hoặc quy tắc bù tài nguyên. [Data Dragon item](https://ddragon.leagueoflegends.com/cdn/16.23.1/data/en_US/tft-item.json) · [Data Dragon encounter](https://ddragon.leagueoflegends.com/cdn/16.23.1/data/en_US/tft-encounters.json) · [Tài liệu TFT](https://developer.riotgames.com/docs/tft#data-dragon)

## Phần thưởng trong Roll Academy

- Cầu và hộp thuộc kịch bản luyện có nội dung xác định, gồm vàng và các vật phẩm có ID được catalog chấp nhận. Có thể dùng linh kiện, đồ hoàn chỉnh hoặc vật phẩm tiêu hao đã hỗ trợ trong bài luyện. Bài tập ghi nhãn mô phỏng và dùng thao tác bấm để nhặt.
- Kịch bản có thể khai báo một phần thưởng cố định hoặc một danh sách lựa chọn mô phỏng. Với danh sách, engine chọn từ cấu hình bài luyện bằng seed và ID phần thưởng, cùng scope Set và patch của bài luyện. Cùng phiên bản bài luyện và seed cho cùng kết quả. Các lựa chọn có trọng số đều trong bài luyện. Đây là tham số của kịch bản.
- Khi nhận, engine kiểm dung lượng kho và xác thực phần thưởng trước khi cộng vàng, nhập đồ và đánh dấu cầu hoặc hộp đã mở. Nếu kho tràn, vật phẩm và vàng của phần thưởng được giữ để thử lại. Mỗi ID chỉ nhận một lần, và kết thúc bài luyện khóa giao dịch nhận.
- Resize, fullscreen và hiệu ứng mở chỉ thay đổi cách hiển thị. Trạng thái nhận thuộc phiên luyện. Hoạt ảnh không quyết định thời điểm cập nhật vàng và kho, đồng thời người chơi vẫn có thể dùng nút roll.
