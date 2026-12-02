// Evergreen guide: XP needed per level in TFT, buying XP and when to level (numbers from Riot patch notes 14.15, 14.23, 16.1, 16.3, 16.4, 18.2, 19.1).
export default `
Lên cấp là khoản chi lớn nhất trong một trận ĐTCL, lớn hơn cả tiền làm mới cửa hàng. Cấp càng cao thì bàn đấu càng có nhiều chỗ và cửa hàng càng dễ ra tướng đắt tiền. Bài này gom các con số Riot đã công bố về **Kinh Nghiệm (XP) lên cấp**, giải thích nút Mua XP và đưa ra vài nguyên tắc để chọn lúc lên cấp.

## Bảng XP cần để lên từng cấp

Riot không đăng lại bảng XP đầy đủ ở mỗi bản cập nhật, chỉ ghi phần thay đổi. Ghép các ghi chú gần nhất lại thì mức hiện tại như sau:

| Lên cấp | XP cần | Thay đổi gần nhất |
| --- | --- | --- |
| Cấp 2 | 2 | Không đổi từ 14.15 |
| Cấp 3 | 2 | Không đổi từ 14.15 |
| Cấp 4 | 6 | Không đổi từ 14.15 |
| Cấp 5 | 10 | Không đổi từ 14.15 |
| Cấp 6 | 20 | Không đổi từ 14.15 |
| Cấp 7 | 36 | Không đổi từ 14.15 |
| Cấp 8 | 60 | 60 ⇒ 56 ở bản 18.2, trả về 60 ở bản 19.1 |
| Cấp 9 | 68 | 68 ⇒ 64 ở bản 18.2, trả về 68 ở bản giữa phiên bản 14/9 |
| Cấp 10 | 68 | 68 ⇒ 64 ở bản 18.2, trả về 68 ở bản giữa phiên bản 14/9 |

Cộng lại, đi từ cấp 1 tới cấp 10 cần **272 XP**. Hơn nửa số đó nằm ở ba mốc cuối: chỉ riêng cấp 8, 9 và 10 đã chiếm 196 XP. Vì vậy chuyện "lên 9 hay ở lại 8" luôn là quyết định kinh tế lớn nhất của cuối trận.

## Mua XP tốn bao nhiêu?

Khi giải thích đợt giảm XP ở bản 18.2, Riot nói mỗi mốc giảm 4 XP tương đương được "trả lại" 4 vàng. Nói cách khác, một lần bấm **Mua XP** đổi 4 vàng lấy 4 XP. Từ đó có thể ước lượng nhanh:

- Từ cấp 7 lên 8: 60 XP, tức tối đa 15 lần bấm (60 vàng) nếu bạn không có XP sẵn.
- Từ cấp 8 lên 9 hoặc từ 9 lên 10: 68 XP, tức tối đa 17 lần bấm (68 vàng).

Thực tế bạn tốn ít hơn vì mỗi vòng đấu vẫn được cộng XP tự động, và thanh XP thường còn dư từ trước. Mẹo đơn giản: nhìn số XP còn thiếu, chia cho 4 và làm tròn lên để biết cần bấm mấy lần.

### Nâng Cấp làm thay đổi phép tính

Dữ liệu Mùa 18 có vài Nâng Cấp đụng thẳng vào nút Mua XP:

- **Khuyến Mãi Kinh Nghiệm** và **Thăng Cấp!**: mỗi lần mua XP được thêm 2 XP, kèm một lượng XP nhận ngay.
- **Đẩy Nhanh Tiến Độ**: mỗi lần mua XP rẻ hơn 1 vàng.
- **Tiêu Dùng Thông Minh**: khóa luôn nút Mua XP, đổi lại mỗi lần bỏ vàng làm mới cửa hàng được 2 XP. Nâng Cấp này đẩy bạn vào lối chơi vừa roll vừa lên cấp.

Khi cầm một trong các Nâng Cấp này, các mốc ở bảng trên vẫn giữ nguyên, chỉ có giá mỗi lần bấm thay đổi.

## Lên cấp nào để tìm tướng nào

Theo Riot, mỗi cấp được thiết kế để phục vụ một mục tiêu riêng: cấp 6 hợp để tìm tướng 2 vàng, cấp 7 cho tướng 3 vàng, cấp 8 là nơi tướng 4 vàng ra nhiều nhất, cấp 9 để săn tướng 5 vàng, còn cấp 10 dành cho giấc mơ tướng 5 vàng 3 sao. Ý tưởng này có từ khi ĐTCL nâng cấp tối đa lên 10 và đến giờ vẫn là khung chung. Tỉ lệ cụ thể từng cấp có trong bài [Tỉ lệ ra tướng ĐTCL](/news/ti-le-ra-tuong-dtcl).

Từ đó có hai hướng cơ bản:

1. **Reroll**: dừng ở cấp phù hợp với giá tướng chủ lực (cấp 6 với tướng 2 vàng, cấp 7 với tướng 3 vàng) rồi dồn vàng làm mới cửa hàng tới khi đủ 3 sao. Lên cấp quá sớm làm loãng tỉ lệ ra đúng bậc tướng bạn cần.
2. **Lên cấp nhanh (fast 8/9)**: giữ lợi tức, mua XP đều đặn và chỉ roll mạnh khi đã chạm cấp 8 hoặc 9, nơi tướng 4 và 5 vàng ra dễ hơn.

Không có một "lộ trình chuẩn" dùng được cho mọi trận. Đội hình, máu còn lại, Nâng Cấp và Tinh Linh đã mua đều làm thay đổi thời điểm tốt nhất để bấm nút.

## Vài nguyên tắc khi quyết định lên cấp

- **Lên cấp khi còn đủ vàng để dùng cấp đó.** Chạm cấp 8 mà không còn vàng để làm mới thì tỉ lệ tướng 4 vàng tốt hơn cũng không giúp được gì. Riot từng nhắc thẳng điều này khi chỉnh tỉ lệ cấp 8 và 9 ở bản 16.1: nhớ giữ lại một ít vàng khi chạm mốc.
- **Một ô bàn đấu là một tướng.** Thêm một tướng thường tăng sức mạnh nhiều hơn vài lần roll, nhất là khi tướng đó kích hoạt thêm một mốc tộc/hệ.
- **Đang thắng thì giữ nhịp, đang thua thì cân nhắc.** Khi đang có chuỗi thắng, lên cấp sớm giúp giữ chuỗi lâu hơn. Khi máu thấp, ưu tiên ổn định bàn đấu ở cấp hiện tại trước. Cách vàng chuỗi và lợi tức vận hành có trong bài [Lợi tức và chuỗi thắng/thua](/news/loi-tuc-va-chuoi-thang-thua-dtcl).
- **Mùa 19 đắt lại ở cấp 8.** Từ bản 19.1, lên cấp 8 cần 60 XP như trước Mùa 18, còn cấp 9 và 10 vẫn 68 XP mỗi cấp. Riot giải thích Mùa 18 giảm giá cấp 8 vì Tinh Linh ăn vàng của người chơi; Tinh Linh không còn nên mức cũ trở lại. Lên 8 sớm vì vậy tốn thêm một lần Mua XP so với Mùa 18.

## Mốc XP đã thay đổi thế nào

Các mốc cuối trận được Riot chỉnh khá thường xuyên:

- **14.15**: cấp 9 và 10 giảm từ 80 xuống 76 XP, để người chơi thấy cấp 9 và 10 nhiều hơn.
- **14.23**: cấp 10 tăng lại 76 ⇒ 84 XP, vì cuối trận người chơi có thêm vàng.
- **16.1**: cấp 8 khó hơn (48 ⇒ 60), cấp 9 và 10 dễ hơn (76 ⇒ 68 và 84 ⇒ 68). Mục tiêu là thưởng cho người đã dựng được đội mạnh ở cấp 8.
- **16.3 và 16.4**: cấp 9 bị nâng lên 76 rồi trả về 68 ngay bản sau, vì chiến thuật ở lại cấp 8 săn tướng 4 vàng 3 sao trở nên quá lợi.
- **18.2**: cả ba mốc cuối giảm 4 XP (60 ⇒ 56, 68 ⇒ 64, 68 ⇒ 64), vì Mùa 18 không có nhiều nguồn vàng "lạm phát" như mùa trước. Tới bản cập nhật giữa phiên bản ngày 14/9, Riot trả cấp 9 và 10 về 68 XP vì các đội hình nhiều tướng 5 vàng lên quá mạnh; chỉ mốc cấp 8 giữ mức 56.
- **19.1**: cấp 7 lên 8 trở lại 60 XP (56 ⇒ 60), vì Tinh Linh của Mùa 18 đã bị bỏ.

Xu hướng chung là Riot muốn cấp 9 và 10 là lựa chọn thật, không chỉ dành cho trận có kinh tế đặc biệt tốt.

## Mùa 19 có đổi gì không?

Có. Ghi chú bản 19.1 của Riot đưa mốc cấp 7 lên 8 từ 56 trở lại **60 XP**; các mốc khác giữ nguyên. Bảng ở đầu bài đã cập nhật theo bản 19.1. Xem toàn bộ thay đổi khác của bản ra mắt trong bài [bản cập nhật ĐTCL 19.1](/news/ban-cap-nhat-dtcl-19-1), thử ghép đội ở [Team Builder](/team-builder) hoặc xem trang [Mùa 19](/set-19).
`;
