# Thuật toán Emblem Lab

## Đầu vào và phạm vi

Worker nhận bản chụp dữ liệu Set/patch dạng thuần, danh sách ấn giữ nguyên số bản sao, cấp đích 5–10, các tướng bắt buộc hoặc bị loại, các tướng đã mở khóa, đồ đang có và chủ lực ưu tiên. Mỗi yêu cầu có tối đa ba ấn nhân với cấp đích và 30 trang bị nhập. Một đội có thể còn ấn chưa dùng nếu ràng buộc chỗ hoặc người cầm khiến số ấn hợp lệ thấp hơn số đã nhập. Kết quả nêu lý do theo từng bản sao. [Kiểu dữ liệu](../../../src/lib/emblem-lab/types.ts) · [Quy tắc](GAME_RULES.md).

## Gợi ý V1

1. Loại tướng ngoài phạm vi cấp, tướng chưa mở khóa và tướng người dùng loại. Kiểm tra tướng bắt buộc, nhóm danh tính dùng chung và số ô đội hình.
2. Ưu tiên các đội mẫu có tướng mang tộc/hệ của ấn, chủ lực mong muốn hoặc tướng bắt buộc. Giữ một chủ lực và một tanker của mẫu khi có thể, rồi chỉnh số ô theo cấp. Bổ sung từ ứng viên liên quan nếu còn chỗ. Nếu thiếu mẫu dùng được, đưa vào các phương án khởi tạo từ roster đã lọc.
3. Phân bổ trang bị, tính lại mốc, chấm điểm và kiểm tra ở biên trả kết quả. Danh sách xếp hạng trả tối đa tám đội đầu cùng các lựa chọn riêng của từng chiến lược nếu có.

## Tối ưu V2

V2 kết hợp các phương án V1 với các khởi tạo theo tộc/hệ, vai trò và quan hệ với đội mẫu. Mỗi bước xét thêm, bỏ hoặc đổi một tướng, giữ các khóa người dùng và sức chứa. Số đếm tộc/hệ được sao chép từ trạng thái cha rồi cộng hoặc trừ đóng góp của các tướng thay đổi. Khóa gồm danh sách ID chuẩn đã sắp xếp nên cùng một roster chỉ được duyệt một lần. Điểm ước lượng xếp các hàng đợi và dùng ID làm thứ tự phụ ổn định. Nó ưu tiên ô đã dùng, mốc có thể chạm, ứng viên nhận ấn, tuyến trước và chủ lực. [Tìm kiếm](../../../src/lib/emblem-lab/search.ts).

Chế độ thường giữ tối đa 22 trạng thái mỗi lớp, 11 ứng viên bổ sung mỗi trạng thái và sáu lớp. Chế độ nhẹ dùng các giới hạn 12, 7 và 4. Cả hai dừng sau ba lớp liên tiếp thiếu cải thiện hoặc hết phần ngân sách dành cho mở rộng. Trần lượt thăm lần lượt là 2.250 và 720, gồm phần chừa cho kiểm tra và tiến trình cấp. V2 giữ toàn bộ shortlist V1 và chấm thêm shortlist biến thể. Khi hoàn thành hai lượt với cùng đầu vào và mức ngân sách, điểm tốt nhất V2 có thể giữ điểm tốt nhất V1. Deadline có thể rút ngắn lượng công việc đã làm. Kết quả là xấp xỉ theo tập ứng viên đã khảo sát.

## Phân bổ và kiểm tra

Luồng chi phí thấp nối các yêu cầu ấn và đồ một ô đến tướng đủ điều kiện. Mỗi kết nối kiểm hạn chế tướng sở hữu. Nhánh trung gian cho mỗi cặp tướng/tộc giới hạn một bản sao tộc từ ấn, nhánh riêng giới hạn trang bị duy nhất trên một tướng. Nút tướng giới hạn số ô, còn đường bỏ qua ghi nhận yêu cầu chưa được phân bổ. Ưu tiên lần lượt số ấn đặt được, số đồ một ô đặt được rồi tương thích có nguồn. Đồ nhiều ô được đặt sau nếu đủ chỗ. Trang bị gợi ý điền vào chỗ còn lại theo dữ liệu tương thích hoặc đội mẫu và được tách khỏi đồ người dùng đang có. [Phân bổ](../../../src/lib/emblem-lab/placement.ts).

Bộ kiểm tra độc lập đối chiếu danh tính và cấp tướng, tổng ô quân, số ô trang bị, tính duy nhất, ấn tộc gốc, số lượng đồ và ấn dùng/chưa dùng, mốc tộc/hệ và provenance. Bảng tiến trình đi xuống rồi lên từ đội được chọn tại cấp đích, giữ khung đội theo các tướng còn hợp lệ và ghi tướng thêm, tướng bỏ, thay đổi mốc, người cầm ấn và hai vai trò chính. Các cấp vi phạm đầu vào hoặc hết ngân sách sẽ được bỏ qua với trạng thái tiến trình chưa đầy đủ. [Điểm vào và bộ kiểm tra](../../../src/lib/emblem-lab/engine.ts).
