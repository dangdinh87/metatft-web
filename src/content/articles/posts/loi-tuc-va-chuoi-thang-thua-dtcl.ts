// Evergreen guide: interest and win/loss streak gold in TFT (numbers from Riot patch notes 14.1, 14.8, 16.1, 18.7 and Set 18 game text).
export default `
Trong ĐTCL, vàng không chỉ đến từ việc thắng. Hai nguồn thu "ngầm" quyết định phần lớn kinh tế của bạn là **lợi tức** (tiền lãi khi giữ vàng) và **vàng chuỗi** (thưởng khi thắng hoặc thua liên tiếp). Hiểu hai cơ chế này giúp bạn biết lúc nào nên giữ tiền, lúc nào nên tiêu, và khi nào cố tình thua là có lý.

## Lợi tức hoạt động thế nào

Mô tả trong game của Riot nói gọn: lợi tức là vàng bạn nhận thêm từ **mỗi 10 vàng giữ lại** khi kết thúc vòng. Giữ 10 vàng được 1 vàng lãi, giữ 20 vàng được 2, cứ thế tăng dần.

Lợi tức có mức trần. Các Nâng Cấp của Mùa 18 cho thấy mức mặc định: **Chiến Thuật Đầu Tư II** được mô tả vừa là "tăng thêm 2" vừa là "tăng lên thành 7", tức trần bình thường là **5 vàng**, chạm được khi giữ từ 50 vàng trở lên. Giữ hơn 50 vàng không sinh thêm lãi, trừ khi bạn có Nâng Cấp nâng trần.

| Vàng giữ lại | Lợi tức mỗi vòng |
| --- | --- |
| 0–9 | 0 |
| 10–19 | 1 |
| 20–29 | 2 |
| 30–39 | 3 |
| 40–49 | 4 |
| 50 trở lên | 5 (trần) |

### Cách tận dụng mốc lợi tức

- **Tiêu phần lẻ, giữ phần chẵn.** Có 34 vàng thì tiêu 4 vàng vẫn giữ nguyên 3 vàng lãi. Đây là cách roll hoặc mua XP "miễn phí" về mặt lợi tức.
- **Chạm 50 càng sớm càng tốt** nếu bàn đấu đủ sức giữ máu. Mỗi vòng ở mức 50 là 5 vàng lãi đều đặn, cộng dồn rất nhanh qua các vòng giữa trận.
- **Đừng giữ tiền khi sắp bị loại.** Lợi tức chỉ có giá trị nếu bạn còn sống để tiêu. Khi máu thấp, tiêu hết để ổn định bàn đấu thường đúng hơn.

## Vàng chuỗi thắng và chuỗi thua

Thắng hoặc thua nhiều vòng giao tranh người chơi liên tiếp sẽ được cộng vàng thưởng. Thắng hay thua đều được thưởng như nhau. Theo hai lần chỉnh gần nhất Riot công bố:

| Độ dài chuỗi | Vàng thưởng mỗi vòng |
| --- | --- |
| 2–4 trận | 1 vàng |
| 5 trận | 2 vàng |
| Từ 6 trận | 3 vàng |

Ở bản 14.1, Riot nâng ngưỡng nhận thưởng (1 vàng từ chuỗi 3–4, 2 vàng ở chuỗi 5, 3 vàng ở chuỗi 6) để giảm giá trị của việc cố tình thua ngay từ đầu trận. Tới bản 14.8, chuỗi 2 trận được cộng lại 1 vàng.

Cách tính này thưởng cho sự **nhất quán**: xen kẽ thắng–thua–thắng không được đồng nào, còn đi một mạch thắng hoặc một mạch thua thì có. Riot từng lấy chính ví dụ này khi giải thích bản 14.1.

## Chuỗi thắng hay chuỗi thua?

### Giữ chuỗi thắng

Bạn nhận vàng chuỗi và giữ được máu, nên về cuối trận có nhiều thời gian hơn để hoàn thiện đội hình. Đổi lại, bạn phải liên tục tiêu vàng để bàn đấu đủ mạnh, nên lợi tức thường thấp hơn. Chuỗi thắng hợp khi bạn có khởi đầu tốt: tướng 2 sao sớm, trang bị đúng, hoặc Nâng Cấp giao tranh mạnh.

### Đánh chuỗi thua

Bạn tiết kiệm tối đa, nhận cả vàng chuỗi lẫn lợi tức đầy, rồi tiêu một lần để vượt lên. Cái giá là máu. Sát thương lên người chơi gồm một phần cố định theo giai đoạn cộng thêm 1 cho mỗi tướng địch còn sống. Ở bản 16.1, phần cố định của Giai Đoạn 3 tăng từ 5 lên 6, Giai Đoạn 4 giảm từ 8 xuống 7, để Giai Đoạn 3 "đau" hơn. Nghĩa là chuỗi thua kéo quá sâu vào Giai Đoạn 3 tốn máu hơn trước.

Chuỗi thua chỉ đáng khi bạn có kế hoạch tiêu tiền rõ ràng: đội hình reroll cần nhiều vàng một lúc, hoặc một tộc/hệ thưởng thêm khi thua. Ví dụ ở Mùa 18, [Tiên Hắc Ám](/traits/coven) cho Tinh Hoa mỗi trận thua, và bản 18.7 tăng mốc cao nhất từ 60 lên 70.

### Đừng đứng giữa

Tệ nhất là thắng một, thua một. Bạn vừa mất máu, vừa không có vàng chuỗi, lại thường không kịp giữ lợi tức. Nếu bàn đấu không đủ mạnh để thắng liên tiếp, đôi khi bán bớt để giữ chuỗi thua và lãi lại có lợi hơn.

## Nâng Cấp thay đổi luật kinh tế

Một số Nâng Cấp trong dữ liệu Mùa 18 bẻ cong các con số trên:

- **Tài Khoản Tiết Kiệm**: trần lợi tức lên 7; sau khi nhận đủ 50 vàng lợi tức thì được thêm 25 vàng.
- **Quỹ Phòng Hộ**: nhận 22 vàng ngay và trần lợi tức lên 10. Đây là Nâng Cấp dành cho người muốn giữ cả trăm vàng.
- **Chiến Thuật Đầu Tư I/II**: tướng nhận Máu vĩnh viễn theo mỗi vàng lợi tức. Bản 18.7 giảm lượng Máu này (I: 9 ⇒ 8, II: 12 ⇒ 10).
- **Sống Vội**: mất toàn bộ lợi tức, đổi lại nhận 3 vàng đầu mỗi vòng giao tranh người chơi. Hợp với lối chơi tiêu sạch tiền mỗi vòng.
- **Đòn Quyết Định**: đặt ngay chuỗi thắng về 4 và cho 4 vàng.

Khi đã cầm Nâng Cấp loại "không còn lợi tức", việc giữ 50 vàng mất hết ý nghĩa. Lúc đó cứ tiêu để lên cấp hoặc roll.

## Kinh tế trong Mùa 18 và Mùa 19

Ở Mùa 18, vàng còn phải chia cho **Tinh Linh** trong cửa hàng. Riot đã giảm giá phần lớn Tinh Linh ở bản 18.2 để người chơi có thêm vàng cho tướng và XP. Khi tính mốc lợi tức, hãy coi Tinh Linh như một khoản chi giống như roll.

Bài tổng quan Mùa 19 chưa nói gì về thay đổi lợi tức hay vàng chuỗi. Luật cơ bản vẫn giữ cho tới khi Riot công bố khác.

## Áp dụng vào trận

Kinh tế tốt nhất là kinh tế phục vụ đội hình. Muốn biết nên dồn vàng vào đâu, xem [đội hình mạnh nhất](/) hiện tại và [thống kê](/stats) tướng, trang bị. Khi đã quyết lên cấp, bài [XP lên cấp trong ĐTCL](/news/kinh-nghiem-len-cap-dtcl) cho biết mỗi mốc tốn bao nhiêu vàng.
`;
