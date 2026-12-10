# Đối chiếu chất lượng đề xuất sau review PR #4

Mỗi lượt dùng một ấn của catalog Set 19, cấp 8, V2, ngân sách chuẩn và tắt lộ trình. Đọc phương án chiến lược **Tổng thể** từ `strategies.overall`. Bản trước là `a98fea2`. Bản sau dùng ruleset đã xác minh 19.1 và cùng đầu vào. Gain là số mốc tộc/hệ mới sau khi gắn ấn, đo lại từ mốc trước và sau khi phân bổ.

| Ấn | Gain trước | Gain sau | Người cầm trước | Người cầm sau |
| --- | ---: | ---: | --- | --- |
| Arcanist | 1 | 1 | Gnar | Gnar |
| Bodyguard | 1 | 1 | Gnar | Gnar |
| Choreographer | 1 | 1 | Gnar | Gnar |
| Rock | 1 | 1 | Karthus | Karthus |
| Frontman | 1 | 1 | Gnar | Gnar |
| Heartsteel | 1 | 1 | Galio | Galio |
| Hitmaker | 1 | 1 | Galio | Galio |
| IllBeats | 1 | 1 | Galio | Galio |
| Ionic Spark | 1 | 1 | Mel | Galio |
| Jazz | 1 | 1 | Jhin | Jhin |
| Juggernaut | 1 | 1 | Gnar | Gnar |
| K/DA | 1 | 1 | Malzahar | Malzahar |
| Manager | 1 | 1 | Malzahar | Malzahar |
| Slayer | 1 | 1 | Gnar | Gnar |
| **Beach Pop** | **0** | **1** | Galio | Mel |
| Pentakill | 1 | 1 | Camille | Camille |
| Prodigy | 1 | 1 | Leona | Leona |
| **Renegade** | **0** | **1** | Galio | Illaoi |
| Swiftstriker | 1 | 1 | Gnar | Gnar |
| True Damage | 1 | 1 | Leona | Leona |
| Classical | 1 | 1 | Gnar | Gnar |

Số ấn có gain trong phương án đầu tăng từ **19/21 lên 21/21**. Số roster khác nhau tăng từ **13 lên 15**. Roster khác nhau được đếm theo ID tướng, không tính khác biệt người cầm ấn trên cùng một đội hình. Điểm tổng trước và sau dùng trọng số hiệu quả ấn khác nhau nên không dùng để suy ra sức mạnh giao tranh.

## Phân đồ nhiều ô và xác nhận carry

| Ca | Trước | Sau |
| --- | --- | --- |
| Hitmaker cấp 5 với Găng Đạo Tặc Ánh Sáng, 3 Zhonya, 2 Gold Collector, 2 Death's Defiance và Void Gauntlet | Gắn 8/9 đồ. Găng Ánh Sáng nằm kho. | Gắn 9/9 đồ và ấn. Lucian cầm Găng Ánh Sáng và giữ trọn ba ô. |
| Hitmaker cấp 9 | Tổng thể chọn tám tướng với 71,8 điểm. Phương án chín tướng đạt 71,7. | Tổng thể chọn chín tướng hợp lệ. |
| Rock cấp 8 với Jax giữ vai trò chủ lực | Tổng thể chọn Karthus, Jax hiện diện nhưng thiếu ưu tiên vai trò. | Tổng thể chọn Jax làm chủ lực ở V1 và V2. |
| Rock cấp 6, V2 chuẩn với Briar giữ vai trò chủ lực | Briar vắng mặt trong toàn bộ phương án trả về. | Tổng thể chọn Briar làm chủ lực. |

Cả hai loại Găng Đạo Tặc chiếm ba ô, theo mô tả catalog Set 19. Data Dragon 16.23.1 xác nhận các ID nguồn `DA_ThiefsGloves` và `DA_ThiefsGlovesRadiant`. Repo dùng alias `TFT_Item_ThiefsGloves` cho bản thường. Bốn fixture nhỏ đối chiếu bộ giải vét cạn độc lập, gồm nhiều bản Găng, đồ duy nhất, đồ giới hạn người cầm và đồ hai ô tổng hợp. Kết quả trùng nhau về số ấn được gắn, số đồ được gắn và điểm phù hợp vai trò. Quy trình trên catalog đầy đủ giới hạn số lần chạy flow nên đây là kết quả đo trên fixture, không suy rộng tính tối ưu toàn cục. [Data Dragon](https://ddragon.leagueoflegends.com/cdn/16.23.1/data/en_US/tft-item.json) · [Găng thường](https://lum.gg/tft/items/set19/thiefs-gloves) · [Găng Ánh Sáng](https://lum.gg/tft/items/set19/radiant-thiefs-gloves)

Các ca trong bảng có kiểm thử hồi quy tại `scripts/test-emblem-lab-quality.ts`. Ca trực tiếp dùng fixture tổng hợp để kiểm việc công nhận hiệu ứng đã xác minh khi không có mốc mới. Catalog thật ghi hiệu ứng năng lượng của Phi Thường theo Riot. [Riot 19.1](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/)
