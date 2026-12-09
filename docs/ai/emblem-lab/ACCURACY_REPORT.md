# Kết quả kiểm thử độ chính xác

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
