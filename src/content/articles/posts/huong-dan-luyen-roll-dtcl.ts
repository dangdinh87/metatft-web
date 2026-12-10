// Guide to Roll Academy (Luyện roll). Every number below is read from src/lib/roll-academy (rules.ts, scoring in report.ts)
// and src/components/roll-academy/challenge-catalog.ts; the Roll thực chiến section from src/data/roll-academy-realistic.ts
// and src/lib/roll-academy/item-system.ts. Roll odds in the trainer are the latest published ones until Riot posts Set 19's.
export default `
**Luyện roll** là trình mô phỏng shop ĐTCL ngay trên MetaTFT: 5 ô shop, bể tướng chung với 7 bot, nút roll và mua XP như trong game, nhưng mỗi lượt chỉ 30 đến 60 giây và cuối lượt có bảng chấm điểm. Trang có hai nhóm bài: **Bài luyện chỉ roll** (5 thử thách và Thử thách ngày) và **Roll thực chiến** (8 kịch bản vừa roll vừa nhặt cầu, ghép và lắp đồ). Bài này chỉ cách dùng, giải thích từng bài bằng một ví dụ có số, và cách đọc hạng từ S đến D.

[Vào Luyện roll](/roll-academy) và chơi song song với bài này sẽ dễ hiểu hơn.

## Tập roll để làm gì

Phần lớn lần roll hỏng không phải do xui mà do tay: quên quét hết 5 ô, bấm roll khi tướng cần đang nằm sẵn trong shop, mua nhầm tướng, để hàng chờ đầy đúng lúc ra bản thứ 3, hoặc tụt vài vàng lãi mà chẳng được gì. Mấy lỗi đó chỉ hết khi tay đã quen, tức là phải lặp lại nhiều lần. Một ván xếp hạng chỉ có vài lần roll down, còn Luyện roll nén hàng chục lần vào vài phút và chấm đúng các lỗi trên.

> Lưu ý: tỉ lệ shop và kích thước bể tướng trong bài tập đang dùng bảng gần nhất Riot đã công bố (xem [tỉ lệ ra tướng ĐTCL](/news/ti-le-ra-tuong-dtcl)). Khi Riot đưa số chính thức của Mùa 19, MetaTFT sẽ cập nhật. Coi đây là bài tập cho tay, không phải máy tính xác suất ván thật. Muốn tính xác suất cho một tình huống cụ thể, dùng [công cụ tính tỉ lệ roll](/tools).

## Điều khiển

| Thao tác | Cách làm |
| --- | --- |
| Roll shop | Phím **D**, tốn 2 vàng |
| Mua XP | Phím **F**, tốn 4 vàng, được 4 XP |
| Mua tướng | Bấm vào thẻ tướng trong shop |
| Bán tướng | Đưa chuột lên tướng rồi bấm **E**, hoặc kéo tướng thả vào vùng "Thả để bán" hiện ra khi bạn đang kéo |
| Lên sân / về hàng chờ | Đưa chuột lên tướng rồi bấm **W** |
| Xếp tướng | Kéo thả giữa ô sân và hàng chờ. Đủ 3 bản cùng sao thì tự ghép lên sao cao hơn |
| Bỏ qua một thẻ | Nút nhỏ trên thẻ shop: báo rằng bạn cố ý không mua tướng này, nên không bị tính là để trôi |
| Khóa shop | Chỉ có tác dụng ở thử thách Phản xạ: giữ shop khỏi bị tự đổi. Roll bằng tay sẽ mở khóa |
| Menu | **Esc**. Thử thách có đồng hồ thì đồng hồ vẫn chạy; chỉ khi không giới hạn giờ mới tạm dừng |
| Chơi lại (ở màn kết quả) | **R** hoặc **Enter** |

Phím D, F, E, W đổi được trong Cài đặt, mục Phím tắt. Vào bài là trang tự chuyển sang toàn màn hình nếu trình duyệt cho phép. Một vài quy tắc nhỏ cần nhớ: hàng chờ có 9 ô, sân đặt được số tướng bằng cấp của bạn, tướng 2 vàng trở lên đã lên sao thì bán được ít hơn tổng giá mua 1 vàng. Tướng đang nằm trong shop của bạn hoặc của bot tạm thời không còn trong bể, nên bể tướng thay đổi liên tục trong lúc chơi.

## Sáu thử thách trong một bảng

Bấm một thẻ trên trang Luyện roll để mở bảng thiết lập: đổi tướng mục tiêu, cấp, vàng và thời gian. Mục Nâng cao có lobby, độ khó, số sao cần đạt và seed.

| Thử thách | Cấp | Vàng | Thời gian | Mục tiêu mặc định | Độ khó |
| --- | --- | --- | --- | --- | --- |
| Roll Down 4-1 | 8 | 50 | 45 giây | 2 tướng 4 vàng, mỗi tướng 2 sao | Vừa |
| Reroll 3★ | 5 | 160 | 60 giây | 1 tướng 1 vàng, 3 sao | Dễ |
| Lên 9 tìm 5 vàng | 9 | 60 | 45 giây | 2 tướng 5 vàng, 1 sao | Khó |
| Tranh bài | 8 | 50 | 45 giây | 1 tướng 4 vàng, 2 sao, 2 bot cùng săn | Vừa |
| Phản xạ | 5 | 50 | 30 giây | 2 tướng 1 vàng, 1 sao, shop tự đổi | Vừa |
| Thử thách ngày | 8 | 50 | 45 giây | 3 tướng 4 vàng, mỗi tướng 1 bản | Vừa |

Ba số cần nhớ trước khi đọc các ví dụ: một tướng 2 sao cần **3 bản**, 3 sao cần **9 bản**, và bể tướng có 30 bản mỗi tướng 1 vàng, 25 tướng 2 vàng, 18 tướng 3 vàng, 10 tướng 4 vàng, 9 tướng 5 vàng. Danh sách tập hiện có 62 tướng: 14 tướng 1 vàng, 13 tướng 2 vàng, 14 tướng 3 vàng, 13 tướng 4 vàng và 8 tướng 5 vàng.

## Roll Down 4-1

Bạn vào với 50 vàng ở cấp 8 và phải dồn vàng roll trong một lượt để gom tướng mục tiêu. Bảy bot ngồi yên nhưng đã giữ sẵn một số tướng, nên bể không còn đầy như đầu ván.

### Ví dụ: cấp 8, 50 vàng, tìm Ahri và Jhin 2★

Gom đủ cả hai là 6 bản tướng 4 vàng, tức 24 vàng mua, còn 26 vàng cho khoảng 13 lần roll. Ở cấp 8 mỗi ô shop có 30% ra tướng 4 vàng. Với 13 tướng 4 vàng, một ô ra đúng Ahri chỉ khoảng 30% ÷ 13 ≈ 2,3%, và một trong hai tướng ra ở mỗi lần roll khoảng 21%. Tính ra 13 lần roll cho bạn trung bình khoảng 3 bản, tức một nửa mục tiêu. Vì vậy **hoàn thành 100% là chuyện hiếm**, và điểm số không đòi hỏi điều đó: phần còn thiếu chỉ trừ tối đa 15 điểm. Phần lớn điểm hỏi: những bản đã hiện ra và mua được, bạn có mua không?

Cách chơi một lượt:

1. Vừa vào bài, quét 5 ô trước khi làm gì khác. Có Ahri hay Jhin thì mua luôn, rồi mới roll.
2. Sau mỗi roll: quét đủ 5 ô, mua, mới roll tiếp. Bỏ ngang một ô có mục tiêu để roll là lỗi "để trôi" nặng nhất.
3. Nhìn số vàng trước khi roll: roll tốn 2, mua một bản 4 vàng tốn 4, nên muốn mua được bản vừa ra thì roll khi còn ít nhất 6 vàng. Còn 5 vàng mà shop ra Ahri thì bạn chỉ nhìn.
4. Theo dõi mốc lãi. 50 vàng đang là 5 vàng lãi, đúng trần. Cứ xuống dưới mỗi mốc 10 vàng tròn (40, 30, 20, 10) là mất thêm 1 vàng lãi mỗi vòng. Roll down chính là đổi lãi lấy tướng, nên khi chạm 30 hay 20 mà shop liên tục xấu, thử hỏi mình đã có tướng nào lên 2 sao chưa trước khi đổ thêm.
5. Đủ 6 bản thì dừng: bấm Esc, chọn "Kết thúc, xem kết quả". Roll thêm chỉ phí vàng.

Một lượt tốt: mua 5 trên 6 lần mục tiêu hiện ra và không mua nhầm thì được **92 điểm, hạng S**. Mua 4 trên 6 là 83 điểm, hạng A. Mua 3 trên 6 còn 75, hạng B. Cách tính nằm ở phần Cách chấm điểm bên dưới.

## Reroll 3★

Cấp 5, 160 vàng, 60 giây, chỉ một tướng 1 vàng cần lên 3 sao. Đây là thử thách dễ nhất: shop tự tô vàng tướng mục tiêu, vàng dư dả, bạn chỉ phải nhanh tay.

### Ví dụ: cấp 5, 160 vàng, tìm Katarina 3★

Ở cấp 5, mỗi ô có 45% ra tướng 1 vàng. Với 14 tướng 1 vàng, một ô ra Katarina khoảng 45% ÷ 14 ≈ 3,2%, vậy mỗi lần roll trung bình ra 0,16 bản. Cần 9 bản thì cần khoảng **56 lần roll**, tức khoảng 112 vàng roll cộng 9 vàng mua, tổng chừng 121 vàng. 160 vàng là đủ, nhưng 56 lần roll trong 60 giây nghĩa là gần **một roll mỗi giây**. Thử thách này thật ra là bài tập tốc độ: giữ ngón tay trên phím D, mắt quét shop, chỉ nhấc tay ra để mua.

Điểm cần chú ý:

- Hàng chờ chỉ có 9 ô. Bản mua vào mà ghép được (bản thứ 3 cùng sao) thì không cần ô trống, còn bản lẻ thì cần. Hàng chờ đầy là bị chặn và trừ 5 điểm.
- Mua nhầm tướng 1 vàng khác mất 10 điểm mỗi lần, dù chỉ tốn 1 vàng. Thử thách này phạt lỗi tay, không phạt vàng.
- 160 vàng là 5 lãi (trần 5 vàng, tính từ 50 vàng). Tiêu khoảng 121 thì còn khoảng 39 vàng, tức 3 lãi: mất 2 lãi là bình thường. Muốn không mất lãi nào thì phải xong khi còn từ 50 vàng trở lên, và việc đó cần may mắn.
- Đủ 9 bản thì dừng ngay. Đồng hồ không tự dừng khi bạn hoàn thành.

Để hiểu vì sao reroll hợp với tướng rẻ, đọc thêm [lợi tức và chuỗi thắng/thua](/news/loi-tuc-va-chuoi-thang-thua-dtcl) và [tỉ lệ ra tướng theo cấp](/news/ti-le-ra-tuong-dtcl).

## Lên 9 tìm 5 vàng

Cấp 9, 60 vàng, 45 giây, hai tướng 5 vàng chỉ cần 1 sao mỗi tướng. Độ khó Khó nên **shop không tô vàng tướng mục tiêu**: bạn phải nhận ra chân dung tướng 5 vàng bằng mắt.

### Ví dụ: cấp 9, 60 vàng, tìm Zeri và Miss Fortune

Ở cấp 9, mỗi ô có 15% ra tướng 5 vàng. Có 8 tướng 5 vàng nên một ô ra đúng Zeri khoảng 15% ÷ 8 ≈ 1,9%, và mỗi lần roll có khoảng 9% thấy Zeri. Mua xong hai tướng (10 vàng) bạn còn 50 vàng, tương đương 25 lần roll. Trong 25 lần roll, xác suất thấy ít nhất một bản Zeri khoảng **90%**, và thấy cả hai tướng khoảng 82%. Kết quả tốt khá thường gặp, nên thử thách này thưởng cho bạn ở sự chuẩn xác chứ không phải ở may rủi.

Vì mục tiêu chỉ có 2 lần mua, **mỗi lần để trôi rất đắt**. Bỏ lỡ một trong hai là 75 điểm (hạng B), bỏ lỡ cả hai còn 50 (hạng C). Một lần mua đủ là xong với tướng đó, các bản sau của cùng tướng không bị tính là để trôi.

Cách chơi:

1. Mỗi lần roll, quét 5 ô tìm chân dung 5 vàng. Không có đèn vàng báo hộ.
2. Roll khi còn ít nhất 7 vàng (roll 2 cộng mua 5). Còn 6 vàng mà bấm mua bản 5 vàng chỉ nhận một lần hụt, bị trừ 5 điểm.
3. Mua đủ hai tướng (10 vàng) thì bạn nằm đúng mốc 50 vàng, vẫn giữ 5 lãi. Càng roll sâu dưới 50 càng mất lãi mỗi vòng. Cái giá đó đáng trả khi chưa thấy tướng nào, không đáng khi đã có đủ.

## Tranh bài

Cấp 8, 50 vàng, 45 giây, một tướng 4 vàng cần 2 sao, và **2 bot cùng săn đúng tướng đó**. Các bot không đứng yên mà roll và mua theo thời gian, vài giây một lượt.

### Ví dụ: cấp 8, 50 vàng, tìm Yone 2★ khi 2 bot cùng tranh

Tướng 4 vàng chỉ có 10 bản. Ở độ khó Vừa, mỗi bot bắt đầu với 2 bản Yone và nhắm tới 3 bản (2 sao), nên bể chỉ còn khoảng 6 bản lúc bạn bắt đầu: 4 bản đã nằm trên sân bot. Bạn cần 3, mỗi bot cần thêm 1: tổng 4 + 3 + 2 = 9 trên 10 bản. Nghĩa là vẫn đủ cho mọi người, nhưng **không còn bản dư**: bot nào mua được bản của mình trước bạn thì bạn càng phải mua nhanh phần còn lại.

Cách chơi:

- Thấy Yone là mua ngay. Không dừng lại để đếm hay chờ roll thêm cho "đủ chắc".
- Bên phải màn hình, hàng bot nào đang tranh sẽ hiện thêm ảnh tướng bạn đang tìm. Bấm vào hàng bot để xem sân của họ (chỉ xem, đồng hồ vẫn chạy). Chỉ xem khi cần biết họ giữ mấy bản, vì mỗi giây xem là một giây không roll.
- Xác suất ra Yone thấp hơn ví dụ Ahri ở trên vì bể đã mỏng. Đừng tính cả lượt roll theo bể đầy.

Khi bot đủ 3 bản thì họ dừng lại, và phần còn lại của bể thuộc về bạn.

## Phản xạ

Cấp 5, 50 vàng, 30 giây, hai tướng 1 vàng, **shop tự đổi mỗi 3 giây** và không tốn vàng. Độ khó Dễ đổi sau 4,2 giây, Khó sau 2,1 giây. Lobby tự do: bot không giữ tướng nào, bể còn nguyên.

### Ví dụ: shop tự đổi mỗi 3 giây, tìm hai tướng 1 vàng

Trong 30 giây shop đổi khoảng 10 lần, và vàng không phải vấn đề (mỗi lần mua chỉ 1 vàng, bạn có 50). Thứ duy nhất được đo là **bạn mất bao lâu từ lúc tướng hiện ra đến lúc bấm mua**. Ở chế độ này mọi lần mục tiêu hiện ra đều tính: kể cả khi bạn đã lên 2 sao hay 3 sao, bản tiếp theo vẫn phải mua, vì đây là bài luyện mắt, không phải luyện gom.

Cách chơi:

- Đặt tay trên chuột, mắt quét 5 ô từ trái sang phải, bấm vào thẻ đúng thay vì nhớ vị trí.
- Chỉ mua mục tiêu. Mua tướng khác bị trừ 10 điểm mỗi lần.
- Ô Phản xạ ở màn kết quả là số **trung vị** (lần điển hình, không bị một lần chậm kéo lệch). Mua lần đầu từ 1,5 giây trở lên thì có dòng góp ý về tốc độ.
- Bật "Shop đổi nhanh dần" trong Nâng cao khi đã quen: khoảng cách giữa hai lần đổi giảm dần, tối đa 40% ở cuối lượt.

## Thử thách ngày

Mỗi ngày có **một đề chung cho mọi người**, đổi lúc 00:00 giờ Việt Nam. Banner đầu trang Luyện roll hiện đề, đồng hồ đếm ngược tới đề mới và điểm cao nhất của bạn hôm nay. Bạn chơi lại bao nhiêu lần tùy ý.

### Ví dụ: cấp 8, 50 vàng, mỗi tướng trong 3 tướng 4 vàng 1 bản

Đề ngày cho 3 tướng 4 vàng khác nhau, mỗi tướng cần **1 bản**. Mua đủ ba bản tốn 12 vàng, còn 38 vàng cho khoảng 19 lần roll. Ở cấp 8, một ô shop ra đúng một tướng 4 vàng cho trước chỉ khoảng 2,3%, nên mỗi lần roll có chừng 30% thấy ít nhất một trong ba tướng. Lobby ở chế độ này là lobby động: cả bảy bot đều roll theo thời gian, và một bot cố tình săn tướng của bạn. Một người chơi không bỏ sót bản nào vẫn chỉ xong đề khoảng 2 ngày trong 3, vì có ngày shop không ra đủ.

Vậy đề ngày đo gì? Vẫn là điều đo ở các thử thách khác: bạn có bắt hết những bản mua được không, trong lúc bể bị bot rút dần. Thấy tướng nào thì mua ngay, rồi roll tiếp tới khi đủ ba hoặc hết vàng: hết giờ khi còn vàng mà chưa xong là bị trừ điểm. Vì ai cũng chơi cùng một đề, bạn dễ so điểm với bạn bè, và mỗi ngày một lượt là cách đều đặn nhất để giữ tay.

## Roll thực chiến: roll, nhặt cầu và lắp đồ

Nhóm bài thứ hai nằm ngay dưới Bài luyện chỉ roll. Shop, bể tướng và cách chấm điểm vẫn như trên, nhưng giờ bạn còn có **kho đồ**, **linh thú** chạy trên sân và **cầu, hộp, rương** rơi xuống trong lúc roll. Nói gọn: đây là giai đoạn chuẩn bị của một vòng đấu thật, khi bạn phải roll, nhặt đồ, ghép đồ và xếp sân cùng một lúc.

Bấm một thẻ để mở bảng thiết lập. Bảng cho biết bạn bắt đầu với tướng và đồ gì, những gì sẽ rơi trong lượt, và món nào cần lắp cho ai. Cấp, vàng và thời gian chọn nhanh ở đó. Mục Nâng cao cho đổi lobby, độ khó, seed, sân khởi đầu, đồ trong kho, cầu và rương. Để trống seed thì mỗi lần chơi là một chuỗi shop mới.

| Kịch bản | Cấp | Vàng | Thời gian | Mục tiêu | Rơi trong lượt | Độ khó |
| --- | --- | --- | --- | --- | --- | --- |
| Fast 8 · Roll và gắn đồ | 8 | 55 | 50 giây | Jhin 2★, lắp Vô Cực Kiếm | Cầu linh kiện, hộp đồ chống chịu | Vừa |
| Reroll 3 sao | 5 | 38 | 50 giây | Katarina 3★, lắp Huyết Kiếm và Quyền Năng Khổng Lồ | Cầu vàng, hộp đồ chống chịu | Dễ |
| Tranh bài | 8 | 60 | 55 giây | Yone 2★, lắp Huyết Kiếm, 3 đối thủ cùng săn | Cầu vàng, cầu đổi bài | Khó |
| Chuyển bài | 8 | 52 | 55 giây | Jhin 2★, chuyển Vô Cực Kiếm từ Gnar sang | Hộp chuyển bài, cầu vàng | Vừa |
| Roll khẩn cấp | 8 | 40 | 25 giây | Jhin và Leona 2★, lắp Vô Cực Kiếm | Cầu linh kiện, cầu vàng, hộp đồ chống chịu | Khó |
| Quản lý chiến lợi phẩm | 8 | 25 | 60 giây | Jhin và Leona 2★, lắp Vô Cực Kiếm | Cầu vàng, hộp tiêu hao, 4 rương chọn đồ | Dễ |
| Chuẩn bị toàn diện | 5 | 65 | 75 giây | Katarina 3★, lắp Huyết Kiếm và Quyền Năng Khổng Lồ, 2 đối thủ tranh | Cầu vàng, hộp tiêu hao, 2 rương chọn đồ | Vừa |
| Roll và nhặt cầu 4-2 | 8 | 72 | 75 giây | Jhin và Leona 2★, lắp Vô Cực Kiếm | 5 cầu và hộp rơi theo đợt, 2 rương chọn đồ | Vừa |

### Điều khiển thêm

| Thao tác | Cách làm |
| --- | --- |
| Di chuyển linh thú | **Chuột phải** lên sân. Giữ chuột phải và rê thì linh thú chạy theo con trỏ |
| Nhặt cầu, hộp | Cho linh thú chạy qua khi cầu đã chạm đất. Hoặc bật **Nhặt trực tiếp** để bấm thẳng vào cầu (dùng được cả Tab và Enter) |
| Mở rương chọn đồ | Nhặt rương rồi chọn **1 trong 3** món. Rương mở rồi vẫn roll được |
| Lắp đồ | Kéo món từ kho thả lên tướng, hoặc bấm món rồi bấm tướng |
| Ghép đồ | Kéo một linh kiện thả lên linh kiện kia trong kho, hoặc lên tướng đang cầm linh kiện ghép được |
| Xem đồ | Rê chuột lên món để xem chỉ số và món ghép ra |

Phím D, F, E, W vẫn dùng như cũ trong lúc linh thú đang chạy. Khi đang cầm một món đồ, E và W tạm không có tác dụng để bạn không lỡ tay bán tướng; bấm **Esc** để bỏ món đang cầm.

### Kho đồ và vật phẩm

- Mỗi tướng có **3 ô đồ**. Kho chứa tối đa 20 món: đây là luật của bài luyện. Kho đầy thì cầu và rương vẫn nằm đó chờ bạn dọn chỗ.
- **Nam Châm Ma Thuật**: dùng lên tướng để trả toàn bộ đồ về kho, mất sau một lần dùng.
- **Nam Châm Hoàng Kim**: như trên nhưng giữ lại để dùng tiếp. Có nó trong kho thì Nam Châm thường nhặt được sẽ đổi thành Búa Rèn.
- **Búa Rèn**: đổi toàn bộ đồ trên tướng sang món khác cùng nhóm (linh kiện ra linh kiện, đồ hoàn chỉnh ra đồ hoàn chỉnh). Đồ mới về kho.
- **Cầu vàng** cho thêm 6 vàng, tính vào lãi như vàng thường.

> Nội dung cầu, hộp và rương trong bài là luật luyện tập do MetaTFT đặt, không phải tỉ lệ rơi đồ của ván xếp hạng. Tỉ lệ shop và bể tướng thì vẫn theo bảng ở trên.

### Ví dụ: Fast 8 · Roll và gắn đồ

Bạn vào cấp 8 với 55 vàng, Neeko trên sân, một Jhin ở hàng chờ, và Cung Gỗ, Giáp Lưới trong kho. Cầu linh kiện sẽ rơi ra Kiếm B.F. và Găng Đấu Tập, đúng công thức Vô Cực Kiếm.

Jhin 2★ cần thêm 2 bản, tức 8 vàng mua, còn khoảng 47 vàng cho chừng 23 lần roll. Ở cấp 8, mỗi lần roll có khoảng 11% thấy Jhin, nên trung bình cứ 9 lần roll ra một bản: 23 lần roll là dư cho 2 bản nếu bạn không để trôi. Thứ tự hợp lý:

1. Chuột phải cho linh thú chạy ra chỗ cầu sắp rơi, rồi quay về roll luôn. Đừng đứng chờ cầu.
2. Cầu chạm đất thì chạy qua nhặt. Kéo Kiếm B.F. thả lên Găng Đấu Tập trong kho để ghép Vô Cực Kiếm trước, rồi mới lắp cả món lên Jhin.
3. Roll tiếp cho tới khi đủ 3 bản Jhin. Ghép xong 2★ thì Jhin giữ nguyên đồ.

Bảng kết quả của Roll thực chiến có thêm một phần riêng cho trang bị và chiến lợi phẩm: số cầu và hộp đã nhặt, vàng từ phần thưởng, thời gian nhặt sau khi rơi, đồ đã ghép và đã lắp, lần lắp bị từ chối, lượt dùng Búa Rèn và Nam Châm.

## Cách chấm điểm và hạng

Mỗi lượt bắt đầu từ 100 điểm, rồi trừ ba thứ:

| Lỗi | Trừ bao nhiêu |
| --- | --- |
| Để trôi tướng mục tiêu mua được | Tối đa 50 điểm, theo tỉ lệ: số lần để trôi ÷ số lần mục tiêu mua được |
| Mua nhầm tướng ngoài mục tiêu | 10 điểm mỗi lần, tối đa 30 |
| Mua hụt: hết vàng hoặc hàng chờ đầy | 5 điểm mỗi lần, tối đa 20 |

"Mua được" nghĩa là lúc đó bạn đủ vàng và còn chỗ. Tướng bạn đã đủ sao cần thì không tính là để trôi (trừ thử thách Phản xạ), và tướng bạn bấm "bỏ qua" cũng vậy. Lượt chưa có thao tác nào đáng chấm thì không có điểm.

| Hạng | Điểm |
| --- | --- |
| S | 90 trở lên |
| A | 80 trở lên |
| B | 65 trở lên |
| C | 50 trở lên |
| D | dưới 50 |

Điểm chấm **chủ yếu là quyết định của bạn**, ít phụ thuộc may rủi. Có hai khoản trừ theo kết quả, trừ thử thách Phản xạ:

- **Chưa đủ mục tiêu**: trừ tối đa 15 điểm, theo phần còn thiếu (thiếu hết thì trừ đủ 15).
- **Hết lượt khi chưa xong mà vẫn còn vàng đủ roll**: trừ tối đa 30 điểm, theo tỉ lệ vàng còn lại so với vàng lúc bắt đầu. Mua 1 tướng rồi đứng im không thể ra hạng S.

Một lượt roll gọn, tiêu hết vàng mà vẫn hụt do shop xấu thì vẫn có thể đạt S.

### Sáu ô thống kê

- **Tỷ lệ bắt tướng**: trong các lần mục tiêu mua được, bạn mua bao nhiêu phần trăm.
- **Phản xạ**: trung vị thời gian từ lúc mục tiêu hiện ra đến lúc bạn mua.
- **Lượt roll** (chỉ tính lần bạn tự bấm roll; ở Phản xạ, lần shop tự đổi không tính) và **Vàng đã tiêu**.
- **Lãi mất**: số vàng lãi mỗi vòng bạn mất so với lúc bắt đầu. Bắt đầu 50 vàng (5 lãi), kết thúc 24 vàng (2 lãi) thì mất 3.
- **Để trôi**: số lần mục tiêu mua được mà bạn không mua.

### Dòng "Cần sửa"

Màn kết quả chọn tối đa 3 dòng nặng nhất, mỗi dòng kèm một cách sửa:

| Dòng góp ý | Khi nào xuất hiện | Cách sửa |
| --- | --- | --- |
| Để trôi một tướng | Mục tiêu hiện ra, bạn mua được nhưng roll tiếp hoặc hết giờ | Quét đủ 5 ô trước khi roll |
| Mua lần đầu chậm | Mua mục tiêu đầu tiên sau từ 1,5 giây trở lên | Dán mắt vào shop, thấy là mua |
| Mua nhầm | Có mua tướng ngoài mục tiêu | Chỉ bấm mua tướng mục tiêu |
| Hàng chờ đầy | Bấm mua khi hàng chờ không còn chỗ | Dọn chỗ trước khi roll tiếp |
| Hết vàng đúng lúc mua | Bấm mua khi không đủ vàng | Chừa vàng để mua trước khi roll |
| Tụt mốc lãi | Vàng tụt dưới mốc lãi lúc bắt đầu mà mục tiêu vẫn chưa đủ | Shop xấu thì dừng roll ở mốc lãi |
| Hết giờ còn vàng | Hết giờ khi chưa xong mà còn ít nhất 2 vàng | Còn vàng thì cứ roll tiếp |

Sau mỗi lượt, kết quả được so với điểm cao nhất trước đó của **cùng thử thách và cùng thiết lập**: lần đầu, ngang kỷ lục, hoặc kỷ lục mới. Kỷ lục được lưu riêng cho từng thử thách, nên không mất khi lịch sử 20 lượt gần nhất trôi đi. Cả hai nằm ngay trên thiết bị của bạn, MetaTFT không gửi đi đâu.

## Mẹo tập cho nhanh tiến bộ

- Chọn một thử thách và chơi 5 đến 10 lượt liền. Mỗi lượt sửa **một** dòng "Cần sửa", đừng cố sửa hết.
- Mở một đội hình trong mục Đội Hình và bấm "Luyện roll đội hình này": trang mở sẵn đúng tướng và cấp của đội hình đó.
- Dùng cùng một seed (Nâng cao) để có shop đầu tiên giống hệt, rồi thử cách roll khác và so điểm.
- Khi mới tập, bật "Tô vàng tướng mục tiêu trong shop" ở mục Nâng cao (Reroll 3★ mở sẵn, độ khó Khó thì không có). Quen tay rồi thì tắt đi.
- Muốn tập từng thao tác mà không bị đếm giờ, chọn lobby "Luyện tự do" trong Nâng cao: không bot, không giờ, Esc tạm dừng và menu cho biết số bản mục tiêu còn trong bể.
- Sau khi tập xong, đọc lại [bảng XP lên cấp](/news/kinh-nghiem-len-cap-dtcl): biết khi nào nên lên cấp quan trọng ngang biết roll thế nào.

- Quen tay với shop rồi thì chuyển sang Roll thực chiến, bắt đầu từ **Fast 8 · Roll và gắn đồ** (độ khó Vừa, ít thứ phải lo) trước khi thử Roll và nhặt cầu 4-2.

Chúc bạn roll trúng. [Vào Luyện roll](/roll-academy) và thử Roll Down 4-1 trước.
`;
