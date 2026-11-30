// How to use MetaTFT.cc: one page per feature, written from the live UI labels.
export default `
MetaTFT.cc gom số liệu từ các trận xếp hạng ĐTCL thật để bạn chọn đội hình, lên đồ và chọn Lõi nhanh hơn. Trang này chỉ cách dùng từng phần của site, theo đúng thứ tự trên thanh menu.

## Bắt đầu nhanh

1. Mở [Đội hình Meta](/) và chọn **khu vực** (Toàn cầu, Việt Nam...) cùng **rank** ở thanh trên cùng.
2. Bấm vào một đội hình để xem bàn cờ, trang bị cho chủ lực và cách chơi theo giai đoạn.
3. Trong trận, mở [Công cụ](/tools) để tính xác suất roll hoặc nhờ phân tích thế trận và chọn Lõi.

Phím tắt: **⌘K** (Ctrl+K trên Windows) mở ô tìm nhanh tướng, tộc/hệ, trang bị và đội hình. Gõ một câu hỏi rồi chọn "Hỏi trợ lý MetaTFT" để hỏi trợ lý AI.

## Thanh trên cùng: khu vực, rank, mùa, ngôn ngữ

- **Khu vực**: số liệu lấy theo máy chủ. "Toàn cầu" gộp mọi máy chủ; chọn Việt Nam để xem meta riêng của server VN.
- **Rank**: mỗi mốc là "từ rank đó trở lên". Chọn Kim Cương nghĩa là chỉ tính trận của Kim Cương, Cao Thủ, Đại Cao Thủ và Thách Đấu.
- **Mùa**: chuyển giữa mùa đang chơi và mùa mới trên PBE (số liệu PBE là tạm tính).
- **Ngôn ngữ**: site có 9 ngôn ngữ; bài viết hiện chỉ có tiếng Việt.

Lựa chọn khu vực và rank áp dụng cho mọi trang dùng số liệu: tier list, thống kê, trang tướng và trang đội hình.

## Đội hình Meta (tier list)

Đây là trang chủ. Mỗi dòng là một đội hình, xếp bậc S đến D theo hạng trung bình đã hiệu chỉnh. Cách tính được giải thích trong bài [Cách đọc tier list](/news/cach-doc-tier-list-doi-hinh-dtcl).

- **Ô tìm đội hình**: gõ tên tướng, tộc/hệ hoặc trang bị để lọc.
- **Xếp theo** và **Bậc**: đổi thứ tự (hạng trung bình, top 4...) hoặc chỉ xem một bậc.
- **Túi mảnh đồ**: chọn những mảnh trang bị bạn đang có, bảng sẽ ưu tiên đội hình hợp túi đồ của bạn.
- **Lối chơi** (Fast 8/9, Slow Roll, Cần ấn...): lọc theo cách lên cấp hoặc reroll.

Bấm vào một đội hình để mở rộng: bàn cờ gợi ý, tướng cốt lõi và linh hoạt, trang bị cho chủ lực, đồ ghép tình thế, cách chơi theo giai đoạn. Nút **Chia sẻ đội hình** tạo đường dẫn và ảnh để gửi qua Discord, Facebook.

## Thống kê

[Thống kê](/stats) cho biết từng tướng, trang bị và Lõi đang có hạng trung bình, tỉ lệ top 4 và tỉ lệ chọn ra sao. Dùng khi phải chọn giữa hai món đồ hoặc hai Lõi. Bấm tiêu đề cột để sắp xếp và dùng ô tìm để lọc.

## Xếp bài (team builder)

[Xếp bài](/team-builder) là bàn cờ để bạn tự dựng đội hình:

- Kéo tướng từ danh sách vào ô trên bàn cờ, gắn trang bị cho từng tướng.
- Tộc/hệ đang kích hoạt và tổng tiền đội hình cập nhật ngay khi bạn thêm tướng.
- **Đường dẫn chia sẻ** lưu cả bàn cờ, ai mở link cũng thấy y hệt.

Từ trang đội hình, nút mở trong Xếp bài sẽ đưa nguyên bàn cờ gợi ý sang để bạn chỉnh tiếp.

## Hồ sơ kỳ thủ

Vào [Hồ sơ kỳ thủ](/players), gõ Riot ID dạng **Tên#TAG**, chọn máy chủ rồi nhấn Enter.

- **Lịch sử trận**: các trận gần đây, đội hình, Lõi và thứ hạng từng trận.
- **Điểm cần cải thiện**: nhận xét rút ra từ các trận của chính bạn.
- **Lịch sử rank**: biểu đồ rank và LP theo thời gian (khi đã có từ hai lần ghi nhận trở lên).
- **So sánh**: bấm "So sánh" rồi nhập hai Riot ID để đặt hai kỳ thủ cạnh nhau. Đường dẫn trên thanh địa chỉ có thể gửi cho bạn bè.

Bảng xếp hạng Thách Đấu nằm ở chân trang, mục "Bảng xếp hạng Thách Đấu".

## Dữ liệu

[Dữ liệu](/database) là bách khoa của mùa: [tướng](/champions), [trang bị](/items) (có bảng ghép đồ 10×10), [tộc/hệ](/traits) và [Lõi](/augments). Mỗi mục có trang riêng với mô tả, chỉ số và số liệu trận đấu khi đã đủ dữ liệu. Trang tướng có thêm trang bị tốt nhất và combo 3 món tính từ trận thật.

## Công cụ

[Công cụ](/tools) gồm:

- **Xác suất roll**: chọn cấp, giá tướng, số bản bạn và đối thủ đang giữ, số vàng định roll; công cụ vẽ đường xác suất ra 1, 2 và 3 sao.
- **Chọn lõi**: chọn vòng và đội hình mục tiêu, nhập các Lõi đang được đưa ra; công cụ đánh dấu Nên chọn, Tạm được hoặc Nên đổi cho từng Lõi.
- **Phân tích thế trận**: nhập tình huống của bạn (vòng, máu, vàng, cấp) để nhận gợi ý Nên roll, Nên lên cấp hay Nên giữ vàng. Có sẵn tình huống mẫu như 3-2 hoặc 4-1 ít máu.
- **Mùa 19** (số liệu PBE, tạm tính): tính bài hát K/DA theo tổng số sao, chỉ số Cổ Phong theo cấp (tới Cấp 11), và chuỗi mở khóa xem tướng nào cần tướng hay tộc/hệ nào để mở.

## Mùa mới (Mùa 19)

Tab [Mùa mới](/set-19) là trang giới thiệu Mùa 19, có đếm ngược ngày ra mắt và **bảng theo dõi mở khóa** 32 tướng: tìm theo tên, tộc/hệ hoặc nhiệm vụ, lọc theo giá, tích "Đã mở" khi bạn mở được tướng. Danh sách đánh dấu lưu ngay trên trình duyệt, không cần đăng nhập. Tier list sớm của mùa mới nằm ở [Đội hình PBE](/pbe). Còn ô chọn mùa ở thanh trên cùng là để đổi bộ số liệu cả site sang Mùa 19 (PBE) hoặc quay về mùa đang chơi.

## Bài viết

[Bài viết](/news) có tóm tắt từng bản cập nhật, tổng quan mùa mới và hướng dẫn. Bài tóm tắt viết lại từ thông báo chính thức của Riot, có link nguồn ở cuối. Bài về bản cập nhật có khối "Tác động của bản cập nhật" khi đã đủ trận ở bản mới.

## Câu hỏi thường gặp

**Số liệu cập nhật khi nào?** Hệ thống lấy thêm trận mới liên tục và tính lại bảng định kỳ trong ngày.

**Vì sao đội hình hoặc tướng không có số liệu?** Chỉ những gì có đủ trận mới hiện số. Đổi sang "Toàn cầu" hoặc hạ mốc rank sẽ có nhiều dữ liệu hơn.

**Có cần đăng nhập không?** Không. Mọi tính năng đều dùng miễn phí, không cần tài khoản.

**Báo lỗi hoặc góp ý ở đâu?** Ở chân trang có mục "Báo lỗi / góp ý" và kênh Telegram.
`;
