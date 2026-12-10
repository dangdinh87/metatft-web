# Kết quả kiểm thử độ chính xác

## Sau review PR #4 · 10/12/2026

Chạy 3.000 yêu cầu với seed `0x0e4b19` trên hai phiên bản. Bộ yêu cầu đi qua cả sáu cấp, V1/V2, ngân sách nhẹ/chuẩn, 1–6 ấn, bản trùng, đồ đang có, tướng bắt buộc, tướng loại trừ, chủ lực ưu tiên và xác nhận sở hữu ngoài tỷ lệ shop. Các ca cưỡng bức có 29 timeout và 30 lần hủy ở mỗi bản. Phép đo tách ca có và không có lộ trình. Hàng dưới đếm mỗi lần một đội hình hoặc bước được trả về, kể cả cấu hình lặp qua lượt tìm khác. [Mã đối chiếu](../../../scripts/benchmark-emblem-lab-lead.ts)

| Chỉ số | `a98fea2` | Sau sửa |
| --- | ---: | ---: |
| Phương án chính đã kiểm | 29.227 | 27.665 |
| Bước lộ trình đã kiểm | 1.247 | 12.666 |
| Vi phạm điều kiện shop | 1.859 | 0 |
| Chuyển tiếp tháo đồ từ tướng còn trên sân | 538/1.021 | 0/10.552 |
| Sai toàn vẹn ấn hoặc trang bị | 0 | 0 |
| Timeout bị báo là không có đội hình hợp lệ | 29 | 0 |
| Lộ trình có đủ sáu cấp | 171/226 | 2.105/2.114 |
| Tổng thể chọn đúng chủ lực ưu tiên trong ca có kết quả và đủ điều kiện | 126/303 | 301/301 |
| Ấn được gắn trong phương án Tổng thể | 10.176/10.183 | 10.118/10.121 |
| Tổng mốc tăng do ấn trong phương án Tổng thể | 6.628 | 7.555 |

19 yêu cầu trong bản sau có tướng bắt buộc không đủ điều kiện. Những yêu cầu này giải thích chênh lệch số mẫu chủ lực và tổng số phương án. Bản trước dựng một lộ trình mỗi lượt tìm. Bản sau dựng theo từng phương án và hiển thị nguyên nhân cho cấp chưa dựng được. Bộ kiểm thử kiểm kê ấn và trang bị theo số bản, kiểm lại mốc tộc/hệ, và kiểm cả bước bán tướng để trả đồ về kho lẫn bước giữ nguyên đồ trên tướng còn ở sân.

Quét riêng 21 ấn ở cấp 5–10 cho thấy 34/215 phương án cấp 5 và 43/218 phương án cấp 6 ở bản trước vi phạm tỷ lệ shop. Bản sau có **0/1.298** phương án vi phạm trong toàn bộ 126 lượt quét. Ca Heartsteel + Renegade cấp 6 với ngân sách nhẹ loại Miss Fortune khỏi cấp 5–6 theo mặc định và cho phép xuất hiện khi khai báo đã sở hữu. Ca hai ấn Rock có đủ cấp 5–10 ở cả hai mức ngân sách và hai đích cấp 8/9. Test Karthus xác nhận giữ chủ lực và mốc Pentakill từ cấp 8 đến 10. [Đối chiếu theo từng ấn và đồ nhiều ô](LEAD_QUALITY_BENCHMARK.md) · [Riot 19.1 và bậc Legendary](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/)

## Mốc triển khai ban đầu · 09/12/2026

`npm run test:emblem-lab` đạt **19/19 nhóm kiểm thử**. 11 yêu cầu catalog Live chạy với cả V1 và V2, gồm một đến sáu ấn, bản sao Rock, 12 ấn hỗn hợp và 27 Rock. Các kết quả lộ trình của ca năm ấn được kiểm tra qua cả sáu cấp.

Mỗi đội hình trả về phải qua `validateEmblemPlan`. Phép thử còn đếm lại tộc/hệ từ danh sách tướng và ấn được gắn, đối chiếu mốc hiện tại, mốc kế tiếp, mốc khi chưa gắn ấn, và cân đối số ấn theo từng ID. Bản sao kế hoạch cố ý làm sai phải bị từ chối ở phần kiểm tra tương ứng. Các ca xác minh không phát hiện kế hoạch trả về sai ruleset.

## Đối chiếu roster nhỏ

Bộ kiểm thử duyệt mọi tập con hợp lệ của roster gồm tám tướng. Phép duyệt riêng kiểm tra tướng bắt buộc, tướng loại trừ, danh tính chung, mở khóa và số ô đội hình. Mỗi roster hợp lệ được chấm bằng cùng mô hình điểm và bộ phân đồ của engine. Phép so sánh đo khả năng chọn roster của tìm kiếm giới hạn. Phạm vi đối chiếu giữ nguyên cách bộ phân đồ chọn người cầm trong từng roster.

| Cấp và ca tổng hợp | Roster hợp lệ | Điểm cao nhất khi duyệt toàn bộ | V1 | V2 |
|---|---:|---:|---:|---:|
| 5, Amber + Blue | 84 | 61,7 | 61,2 | 61,7 |
| 5, hai Amber, giữ a và loại d | 22 | 61,9 | 61,9 | 61,9 |
| 6, Blue + Green + Amber, bắt buộc tướng hai ô | 46 | 65,1 | 65,1 | 65,1 |
| 5, Green + Amber và hai món đồ, ngân sách thấp | 84 | 65,6 | 65,6 | 65,6 |

V2 đạt điểm của phép duyệt toàn bộ trong 4/4 fixture, qua **236 roster**. Mức chênh lớn nhất của V1 là 0,5 điểm. Kết luận giới hạn ở fixture rút gọn và mô hình điểm hiện tại.

## Điều kiện nguồn và tính ổn định

- Catalog Live thiếu Ranked cấp đội hình chính xác. Cả hai chế độ bỏ nhóm Stable Top 4 khi không có nguồn phù hợp. Fixture riêng thử xác nhận một đội hình khớp cả nguồn và đồ đang giữ, rồi thử bác bỏ nguồn sai patch, Set, region, bậc, mẫu dưới ngưỡng và metadata bị sửa.
- Chế độ tìm kiếm giữ đầu ra hợp lệ khi hết ngân sách đã cấu hình. Ca kiểm thử riêng xác nhận hủy ngay, deadline trước khi có kết quả và trả một kết quả hợp lệ nếu deadline đến sau khi tìm thấy phương án. Tìm lại cùng đầu vào trong cùng ruleset trả cùng đầu ra ở ca kiểm thử tính ổn định.
- Khoá Sona, giới hạn cấp tối thiểu, hai dạng Akali và số ô của Baron Nashor được kiểm tra trực tiếp trên catalog đã nạp. Kiểm thử chỉ yêu cầu trạng thái đã mở khóa do người dùng khai báo trong ca đủ điều kiện.

[Tập fixture](BENCHMARK_DATASET.md) · [Mã kiểm thử](../../../scripts/test-emblem-lab.ts)
