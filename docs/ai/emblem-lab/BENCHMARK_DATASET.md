# Tập ca kiểm thử Emblem Lab

Tập ca chạy qua `recommendEmblemTeams` với ruleset do `makeEmblemRules(19)` tạo từ dữ liệu Live 19.1 trong repository. Test và benchmark dùng chung [fixture](../../../scripts/emblem-lab-fixtures.ts). Mỗi ấn được tham chiếu theo ID trong catalog. Không có đội hình đầu ra gắn cứng trong fixture.

## Ca catalog Live

| Ca | Cấp | Ấn hoặc điều kiện |
|---|---:|---|
| `one-heartsteel` | 5 | Heartsteel |
| `two-distinct` | 6 | K/DA và Pháp Sư |
| `two-rock` | 7 | Hai ấn Rock, ID `DA_DemonVision19_Emblem` |
| `heartsteel-illbeats-prodigy` | 8 | Heartsteel, IllBeats và Phi Thường |
| `kda-arcanist-classical` | 8 | K/DA, Pháp Sư và Cổ Điển |
| `three-rock` | 8 | Ba ấn Rock |
| `four-with-anchors` | 8 | Pentakill, Rock, Vệ Sĩ và Hitmaker. Giữ Jhin và Leona, loại dạng Akali K/DA, ưu tiên carry Jhin, cung cấp Vô Cực Kiếm và Giáp Máu Warmog |
| `five-progression` | 9 | K/DA, Cổ Điển, Jazz và hai Rock. Tạo lộ trình cấp 5–10 |
| `six-set19` | 10 | IllBeats, Phi Thường, True Damage, Tốc Kích, Jazz và Vệ Sĩ |
| `twelve-mixed` | 9 | Heartsteel, IllBeats, Phi Thường, K/DA, Pháp Sư, Cổ Điển, ba Rock, Vệ Sĩ, Pentakill và Jazz |
| `twenty-seven-rock` | 9 | 27 Rock, đúng giới hạn đầu vào của cấp 9. Các ấn không thể dùng nằm trong danh sách chưa dùng |

Hai tổ hợp ba ấn dùng các ID `DA_Heartsteel19_Emblem`, `DA_IllBeats19_Emblem`, `DA_Prodigy19_Emblem` và `DA_KDA19_Emblem`, `DA_Arcanist19_Emblem`, `DA_Virtuosos19_Emblem`. Alias chính thức `TFT_Emblem_CHANGEME` về Phi Thường chỉ trong Set 19.

## Ca giới hạn và đối chiếu

- Fixture rút gọn gồm tám tướng, ba tộc/hệ, hai dạng chung một danh tính, tướng hai ô, tướng có điều kiện mở khóa và tướng không có ô đồ. Chín ấn không dùng được kiểm tra ba lý do riêng. Có thêm đồ hai ô, đồ duy nhất, hạn chế người cầm và mốc tộc/hệ theo nhiệm vụ.
- Các ca âm chạy qua API công khai và sửa có chủ đích bản sao kết quả để thử validator. Chúng bao gồm gắn ấn cho tướng có sẵn hệ, hai phiên bản cùng danh tính, vượt ô đội hình, thiếu ô đồ, đồ riêng tướng, Rank sai Set/patch/region/bậc hoặc dưới ngưỡng mẫu.
- Ca Ranked tổng hợp chỉ thuộc fixture `setNumber: 0` và `patch: synthetic`. Mẫu giả lập này dùng để thử điều kiện nguồn và không nằm trong catalog Live.
- Ca Set switching yêu cầu ruleset ngoài Set 19 trả `null` và ID ấn ngoài bộ đã xác minh chỉ xuất hiện ở phần ấn chưa dùng khi còn ấn hợp lệ khác.

[Chạy kiểm thử](../../../scripts/test-emblem-lab.ts) · [Chạy benchmark](../../../scripts/benchmark-emblem-lab.ts)
