// Explainer in our own words. Sources: Set 19 dataset trait text (numbers) and Riot's dev video "Lịch Trình Phát Triển ĐTCL: Nhạc Hội Muôn Màu".
export default `
Phần lớn tộc/hệ Mùa 19 hoạt động quen thuộc: đủ số tướng thì nhận chỉ số. Nhưng có một nhóm tộc/hệ có cơ chế riêng, thậm chí giao diện riêng trên màn hình: K/DA, True Damage, Illbeats, Hyperpop, Ionic Spark, Cổ Phong và cặp Nhạc Sĩ/Baron Nashor. Bài này giải thích từng cơ chế, cách chúng tính điểm và nên chơi thế nào.

**Lưu ý:** số liệu trong bảng lấy từ dữ liệu máy chủ thử nghiệm (PBE) mà MetaTFT đang dùng, chưa phải ghi chú chính thức của bản 19.1. Chỗ nào video [Lịch Trình Phát Triển](/news/lich-trinh-phat-trien-dtcl-mua-19) nói khác, bài ghi cả hai. Số chính thức có thể đổi theo các bản cập nhật; mùa ra mắt ngày 2/12/2026. Danh sách đầy đủ tộc/hệ có trong bài [tổng quan Mùa 19](/news/dtcl-mua-19-nhac-hoi-muon-mau).

## K/DA: mốc tính bằng cấp sao

K/DA không đếm số tướng mà đếm **tổng cấp sao** của các tướng K/DA khác nhau. Một tướng 2 sao tính 2, 3 sao tính 3. Mỗi mốc "phát hành" một bài hát, và hiệu ứng của các bài kích hoạt khi bắt đầu giao tranh rồi thêm một lần nữa giữa trận.

| Cấp sao (PBE) | Bài hát | Hiệu ứng |
| --- | --- | --- |
| 3 | POP/STARS | Kỹ năng tốn ít hơn 10% Năng Lượng |
| 5 | DRUM GO DUM | Lá chắn 12% Máu trong 8 giây |
| 7 | VILLAIN | +45% Tốc Độ Đánh, giảm dần trong 8 giây |
| 10 | I'LL SHOW YOU | Mọi hiệu ứng trước mạnh thêm 1,25 lần |
| 13 | WATCH ME | Làm Choáng toàn bộ kẻ địch 0,8 giây |
| 15 | FIRESTARTER | Kẻ địch chịu sát thương phép bằng 10% Máu tối đa trong 8 giây |

**Chỗ lệch:** video nói FIRESTARTER mở ở **16 sao**, và mốc Kim Cương ở **22 sao**, đạt được khi nâng 3 sao gần hết nhóm, cả fan lẫn quản lý. Dữ liệu PBE ghi FIRESTARTER ở 15 và có thêm mốc **21: GIRLS**, đưa các thành viên K/DA lên 4 sao. Bài tổng quan của Riot chỉ liệt kê tới mốc 15 và cho biết mốc Kim Cương mở qua Nhiệm Vụ Kim Cương, nên mốc cuối này nhiều khả năng cũng vậy.

Vì tính bằng sao, K/DA thưởng cho việc nâng cấp tướng hơn là nhét thêm người. Một đội 6 tướng K/DA đều 2 sao đã chạm mốc 10.

## True Damage: Mặt A và Mặt B

True Damage là "hai tộc/hệ trong một". Trong vòng chuẩn bị, bạn lật đĩa sang một mặt. Cả hai mặt đều tích **Hào Nhoáng**, và định kỳ (theo video là mỗi 4 vòng) bạn chọn đổi Hào Nhoáng lấy chiến lợi phẩm hoặc giữ lại để tích tiếp.

| Mốc | Mặt A: Thắng (PBE) |
| --- | --- |
| 3 | +18% sát thương chuẩn; 2 Hào Nhoáng mỗi lần hạ gục, +15 nếu thắng giao tranh |
| 5 | +30% sát thương chuẩn; 4 Hào Nhoáng mỗi lần hạ gục, +20 nếu thắng giao tranh |

**Mặt B** tích Hào Nhoáng theo chuỗi thua, nhưng thắng một trận sẽ mất phần lớn số đã tích. Dữ liệu PBE chưa ghi số cụ thể cho Mặt B. Mẹo từ chính đội phát triển: đổi thưởng trước khi chuỗi thua bị đứt.

Akali True Damage có thêm tộc/hệ riêng **Freestyle**: ở Mặt A cô sinh vàng, ở Mặt B cô hồi Máu người chơi. Akali này mở khi kiếm đủ 320 Hào Nhoáng, với điều kiện chưa mở Akali K/DA.

## Illbeats: bàn phối Decibel

Illbeats cho bạn một **bàn phối** để chia điểm Decibel vào các kênh. Theo video, có bốn kênh: Máu, SMCK, SMPT và tỉ lệ rơi vàng khi hạ gục, mỗi kênh 10 nấc. Tướng Illbeats nhận chỉ số theo bản phối, phần còn lại của đội nhận một phần.

| Mốc | Decibel (PBE) |
| --- | --- |
| 2 | 10 |
| 3 | 15 |
| 4 | 18, bản phối mạnh hơn 65% |

Cách chơi hay nhất là chỉnh lại mỗi vòng: dồn vào vàng khi sắp gặp đối thủ yếu, chuyển sang chỉ số chiến đấu khi cần giữ chuỗi thắng hoặc tránh mất máu.

## Hyperpop: Phấn Khích

Tướng Hyperpop nhận Máu và Tốc Độ Đánh. Sau mỗi giao tranh với người chơi, họ tạo **Phấn Khích** dựa trên cấp sao và số lần tham gia hạ gục. Đạt mốc Phấn Khích mới thì nhận thưởng, và 900 Phấn Khích sẽ mở Teemo.

| Mốc | Máu | Tốc Độ Đánh | Hệ số Phấn Khích |
| --- | --- | --- | --- |
| 2 | 100 | 10% | – |
| 3 | 150 | 15% | 1,5x |
| 4 | 200 | 20% | 2,5x |
| 5 | 350 | 33% | 3x |

Teemo mang tộc/hệ **Khuấy Động**: mỗi khi một tướng Hyperpop gây hoặc nhận 2.500 sát thương, bạn tích thêm một Phấn Khích. Cách mở các thành viên Hyperpop có trong [hướng dẫn mở khóa tướng Mùa 19](/news/cach-mo-khoa-tuong-dtcl-mua-19).

## Ionic Spark: fan gửi quà

Ionic Spark là tộc/hệ đông nhất mùa (10 tướng). Fan đứng cạnh bàn gửi quà cho thành viên sau mỗi vài giây, và các thành viên được cộng Máu.

| Mốc | Hiệu ứng (PBE) |
| --- | --- |
| 3 | +100 Máu; thư hồi 2% Máu và cho 7% Tốc Độ Đánh |
| 5 | +225 Máu; quà cá nhân cho 22% SMCK hoặc 22% SMPT |
| 7 | +400 Máu; cứ 2 giao tranh người chơi nhận vàng và 1 vật phẩm tiêu thụ |
| 10 (Kim Cương) | Fan tràn lên sân khấu; chỉ mở qua Nhiệm Vụ Kim Cương |

Mốc 7 là mốc kinh tế, nên đáng giữ khi bạn có Jinx, Aurora hoặc Shyvana. Gwen 5 vàng mở khi fan cổ vũ 250 lần. Mốc 10 là mốc Kim Cương: theo Riot, mốc Kim Cương của các ban nhạc lớn chỉ mở qua Nhiệm Vụ Kim Cương nhận từ Nâng Cấp, gom đủ 10 tướng thôi là chưa đủ.

## Cổ Phong: chỉ số theo cấp và Cuộn

Tướng Cổ Phong mạnh lên theo **cấp người chơi**, nên tộc/hệ này hợp lối lên cấp nhanh.

| Mốc | Hiệu ứng (PBE) |
| --- | --- |
| 2 | Mỗi cấp: +2% SMCK và SMPT, +2 Giáp và Kháng Phép |
| 3 | Thêm 2% Máu mỗi cấp |
| 4 | Chọn 1 trong 2 Cuộn để trang bị |

Theo video, một Cuộn biến thành trang bị gợi ý ngẫu nhiên và lên Ánh Sáng ở Cấp 10. Cuộn còn lại cho nhiều SMCK, SMPT, hồi Năng Lượng, nhưng gọi một con quái thú; thua hai giao tranh người chơi liên tiếp là bạn về hạng 8. Lên Cấp 10 có thể xoa dịu nó và mở **Cấp 11**. Ở Cấp 10, mốc (2) đã cho +20% SMCK và SMPT, nên Cổ Phong rất mạnh nếu bạn sống được tới cuối.

## Nhạc Sĩ và Baron Nashor

Malzahar (3 vàng) mang tộc/hệ **Nhạc Sĩ**: nhạc cụ có thể xuất hiện trong cửa hàng, mỗi bậc độ hiếm một món. Mỗi nhạc cụ cho cả đội +3% SMPT, Malzahar nhận gấp đôi. Đủ 5 nhạc cụ và Malzahar đã gây 60.000 sát thương thì mở **Baron Nashor**.

Baron là tướng 7 vàng thuộc **Quái Vật Solo**: chiếm 2 ô đội hình và không thể bị cản phá. Sau lần tung chiêu đầu, hắn lấy 5% SMCK, SMPT, Tốc Độ Đánh và Tỉ Lệ Chí Mạng của mọi kẻ địch. Video còn cho biết Baron gọi cả dàn nhạc và Sứ Giả Khe Nứt.

## Nên thử cơ chế nào trước?

- **Ionic Spark** và **Hyperpop** dễ làm quen nhất: chỉ cần đặt đủ tướng, phần thưởng tự đến.
- **Illbeats** và **True Damage** đòi bạn quyết định mỗi vòng; nên thử ở trận thường trước khi leo hạng.
- **K/DA** cần nâng sao, hợp khi cửa hàng ra nhiều tướng K/DA.
- **Cổ Phong** và **Baron** là mục tiêu dài hơi, đẹp khi thành công nhưng rủi ro cao.

Xem các đội hình gợi ý trên [tier list Mùa 19](/), và theo dõi tiến độ mở khóa trên [trang Mùa 19](/set-19).
`;
