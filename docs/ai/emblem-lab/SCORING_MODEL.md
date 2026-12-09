# Mô hình chấm điểm Emblem Lab

Điểm nằm trong khoảng 0–100 và phản ánh các tiêu chí lập kế hoạch. Các trọng số dưới đây là giá trị thử nghiệm. Chấm điểm dùng dữ liệu Set/patch đã chọn và cùng một bộ quy tắc cho đội mẫu, đội biến thể và đội khám phá. [Mã chấm điểm](../../../src/lib/emblem-lab/scoring.ts).

| Thành phần | Trọng số | Cách chấm hiện tại |
| --- | ---: | --- |
| Sức mạnh meta | 30% | Điểm theo mức giữ được bộ khung đội mẫu và tín hiệu guide/Ranked đủ điều kiện. Đội tự khám phá dùng mức nền thận trọng và giá chủ lực/tanker như chỉ báo đơn giản. |
| Giá trị mốc tộc/hệ | 25% | Mốc cao nhận trọng số lớn hơn. Tộc tự kích hoạt chỉ dành một điểm nhỏ. Chỉ tính mốc có thể kích trong mô hình một sao. |
| Hiệu quả ấn | 20% | Tỷ lệ ấn dùng hợp lệ, số bậc mốc tăng sau khi phân bổ, tương thích với tướng hoặc vai trò khi có nguồn. Khoản tương thích để trống sẽ cho giá trị trung tính trong lựa chọn người cầm. |
| Cân bằng carry/tank | 15% | Vai trò được xác định, tuyến trước, nguồn sát thương có dữ liệu, tiện ích đã ghi nhận, chủ lực ưu tiên và độ phù hợp của đồ đang có. |
| Khả năng hoàn thiện | 10% | Điểm giảm khi đội phụ thuộc nhiều vào tướng đắt, tướng đắt ở cấp thấp, tướng có điều kiện mở khóa hoặc đội còn thiếu ô. |

Nhãn `ranked` cần dữ liệu của đúng Set, patch, khu vực, tập rank và ngưỡng mẫu đã cấu hình. Phải chứng minh quan sát đúng đội hình lẫn đồ đã gắn cho từng tướng. Bằng chứng của bộ khung có thể được dùng để xét chiến lược ổn định. Một đội biến thể giữ nhãn riêng và không kế thừa kết quả xếp hạng của đội mẫu. Khi nguồn Ranked đủ điều kiện chưa có, nhóm **Ưu tiên ổn định Top 4** được ẩn. [Nguồn dữ liệu](DATA_SOURCES.md) · [Kiểm chứng Ranked](../../../src/lib/emblem-lab/engine.ts).

Các nhóm dùng cùng điểm gốc rồi ưu tiên các tiêu chí riêng. Hiệu quả ấn ưu tiên số ấn đặt được và giá trị mốc. Cuối trận ưu tiên mốc cao và sức mạnh theo vai trò của hai vị trí chính. Tiết kiệm ưu tiên tổng giá thấp ở đội đủ ô và cân bằng. Khám phá chỉ nhận đội đủ ô không gắn với bộ khung mẫu. Có thể dùng cùng một đội cho nhiều nhóm. [Chiến lược](../../../src/lib/emblem-lab/engine.ts).

Khả năng roll được ước lượng từ cấp đích và mức phụ thuộc tướng đắt. Những kỹ năng, hệ số vật phẩm, khống chế, hồi phục và xuyên kháng chỉ ảnh hưởng điểm khi bản chụp có trường đã xác minh. Các giá trị chưa có trong dữ liệu được bỏ qua. Mô hình chưa định lượng xác suất hoàn thành đội theo lượng vàng, lượt roll, tướng bị giữ trong lobby hay điều kiện trận đấu.
