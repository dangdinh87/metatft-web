// Evergreen guide: TFT shop odds per level and champion pool sizes (numbers from Riot patch notes 13.23, 14.15, 14.24, 16.1, 17.1).
export default `
Mỗi lần làm mới cửa hàng, ĐTCL quay hai lớp xác suất: trước hết chọn **bậc giá** của từng ô theo cấp của bạn, sau đó chọn **một tướng cụ thể** trong bậc đó dựa trên số bản sao còn lại trong bể tướng chung. Bài này tổng hợp các con số Riot đã công bố cho cả hai lớp và cách dùng chúng khi quyết định roll.

## Tỉ lệ cửa hàng theo cấp

Bảng dưới ghi xác suất một ô cửa hàng ra tướng 1/2/3/4/5 vàng. Riot thường chỉ ghi phần thay đổi trong bản cập nhật, nên cột cuối cho biết con số được xác nhận lần gần nhất ở đâu.

| Cấp | 1 vàng | 2 vàng | 3 vàng | 4 vàng | 5 vàng | Nguồn gần nhất |
| --- | --- | --- | --- | --- | --- | --- |
| 6 | 30% | 40% | 25% | 5% | 0% | 14.24 (bản B) |
| 7 | 19% | 30% | 40% | 10% | 1% | 17.1 |
| 8 | 15% | 20% | 32% | 30% | 3% | 16.1 |
| 9 | 10% | 17% | 25% | 33% | 15% | 16.1 |
| 10 | 5% | 10% | 20% | 40% | 25% | 13.23 |

Ở các cấp từ 5 trở xuống, các ghi chú tiếng Việt gần đây của Riot không ghi lại con số, nên bài này không liệt kê. Điểm chắc chắn từ bảng: ở cấp 6 tướng 4 vàng mới chiếm 5%, còn tướng 5 vàng chỉ bắt đầu xuất hiện từ cấp 7 (1%).

### Đọc bảng thế nào

- **Cấp 7 là cấp của tướng 3 vàng**: 40%, cao nhất trong mọi cấp. Riot từng thử tăng lên 43% ở bản 16.4 để giúp đội hình reroll 3 vàng, rồi trả về 40% khi sang Mùa 17.
- **Cấp 8 là cấp của tướng 4 vàng**: bản 16.1 tăng từ 24% lên 30%, đổi lại tướng 1 và 2 vàng ra ít hơn. Đây là lý do cấp 8 là điểm roll phổ biến nhất cuối trận.
- **Cấp 9 nhích lên với tướng 5 vàng**: 15% sau bản 16.1 (trước đó 12%), trong khi tướng 4 vàng vẫn giữ 33%.
- **Cấp 10** chủ yếu phục vụ việc lên 3 sao tướng 5 vàng, với 25% mỗi ô.

## Kích thước bể tướng

Mỗi tướng có một số bản sao giới hạn dùng chung cho cả 8 người chơi. Con số theo từng bậc giá, lần cuối Riot thay đổi ở bản 14.15:

| Bậc giá | Bản sao mỗi tướng |
| --- | --- |
| 1 vàng | 30 |
| 2 vàng | 25 |
| 3 vàng | 18 |
| 4 vàng | 10 |
| 5 vàng | 9 |

Lý do Riot đưa ra khi chỉnh: bể tướng 1 và 2 vàng lớn hơn để đội hình reroll lên 3 sao sớm hơn. Tướng 3 vàng được thêm một bản (17 ⇒ 18) để **hai người cùng theo đuổi một tướng 3 vàng vẫn có thể cùng lên 3 sao**, vì 2 × 9 = 18. Bể tướng 4 và 5 vàng được giữ nguyên. Về sau Riot vẫn nhắc lại các mức này, chẳng hạn bản 15.1 gọi tướng 3 vàng là "18 bản sao", còn bản 16.1 xác nhận tướng 5 vàng có 9 bản.

### Vì sao bể tướng quan trọng

Một tướng 3 sao cần 9 bản sao. Với tướng 4 vàng chỉ có 10 bản, chỉ cần một đối thủ giữ 2 bản là bạn gần như hết cửa. Với tướng 1 vàng có 30 bản, hai ba người cùng chơi vẫn có thể cùng lên 3 sao.

Lớp xác suất thứ hai cũng phụ thuộc bể tướng: khi một ô đã ra bậc 4 vàng, tướng nào xuất hiện tỉ lệ thuận với số bản sao còn lại của tướng đó so với tổng bản sao 4 vàng còn lại. Nghĩa là:

- Tướng bạn cần bị người khác giữ nhiều thì xác suất giảm.
- Các tướng **khác** cùng bậc bị người khác giữ nhiều thì xác suất ra tướng bạn cần lại **tăng** nhẹ.

## Một ví dụ tính nhanh

Dữ liệu Mùa 19 trên MetaTFT có 22 tướng 4 vàng, nhưng 9 tướng phải mở khóa, nên đầu trận bể 4 vàng chỉ có 13 tướng. Ở cấp 8, khi bể tướng còn nguyên:

- Mỗi ô có 30% ra tướng 4 vàng.
- Trong đó, tướng bạn cần chiếm 10 trên 130 bản sao 4 vàng, tức khoảng 1/13.
- Vậy mỗi ô có khoảng 30% × 1/13 ≈ 2,3% ra đúng tướng đó.

Cửa hàng có 5 ô, nên mỗi lần làm mới có khoảng 11% thấy ít nhất một bản. Mỗi tướng 4 vàng được mở khóa thêm làm bể lớn ra và tỉ lệ này giảm nhẹ. Con số thực tế còn đổi theo việc ai đang giữ tướng gì, nên đừng coi đây là con số cố định. Muốn tính cho tình huống cụ thể (cấp, số vàng, số bản sao đã mất), hãy dùng [công cụ tính tỉ lệ roll](/tools) của MetaTFT.

## Các cơ chế làm lệch tỉ lệ

Một số cơ chế mùa giải không đi theo bảng trên:

- **Tướng Mở Khóa** (theo luật Riot công bố ở Mùa 16; cơ chế này trở lại ở Mùa 19): sau khi mở khóa, tướng xuất hiện ở ô ngoài cùng bên phải của lần làm mới kế tiếp và có cùng số bản sao như tướng khác cùng bậc. Nếu bạn bỏ qua tướng đã mở khóa nhiều lần, tỉ lệ thấy nó giảm dần, thấp nhất còn 20% mức bình thường. Nếu chỉ một người mở khóa một tướng 4 hoặc 5 vàng, việc mua tới bản thứ 9 khó hơn hẳn.
- **Hàng Chờ Pandora** (Mùa 18): từ bản 18.1, kết quả đổi tướng có tính tới số bản sao còn lại trong bể, thay vì quay độc lập như trước.
- **Nâng Cấp và Tinh Linh** có thể thêm lượt làm mới hoặc tướng ngẫu nhiên, nhưng không đổi tỉ lệ gốc theo cấp.

## Mùa 19

Mùa 19 Nhạc Hội Muôn Màu có 94 đơn vị, trong đó 32 đơn vị phải mở khóa trong trận. Riot chưa công bố thay đổi nào cho tỉ lệ cửa hàng hay kích thước bể tướng của mùa mới. Nếu bản 19.1 có chỉnh, bài này sẽ được cập nhật.

## Dùng tỉ lệ để ra quyết định

1. Chọn cấp roll theo **giá tướng chủ lực**, không theo cảm giác.
2. Trước khi roll, **đếm xem đối thủ đang giữ bao nhiêu bản** tướng bạn cần.
3. Nếu tướng bị tranh nhiều, đổi hướng sớm thay vì đốt vàng.

Bạn có thể xem đội hình đang mạnh ở [tier list](/), thử ghép đội ở [Team Builder](/team-builder), và đọc thêm cách tính XP lên từng cấp trong bài [XP lên cấp ĐTCL](/news/kinh-nghiem-len-cap-dtcl).
`;
