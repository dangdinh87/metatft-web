// Beginner how-to-play guide for Set 19. Set 19 mechanics from Riot's overview; economy numbers reuse the site's other Riot-sourced guides; class traits come from src/data/tft-set19.json.
export default `
ĐTCL (Đấu Trường Chân Lý) là game xếp đội hình: bạn mua tướng, đặt lên bàn đấu rồi xem họ tự giao tranh với đối thủ. **Mùa 19 Nhạc Hội Muôn Màu** ra mắt ngày **2/12/2026** và là lúc hợp lý để vào chơi, vì mọi người đều làm quen lại với tộc/hệ mới. Bài này tập trung vào cách chơi. Danh sách đầy đủ các ban nhạc nằm ở [tổng quan Mùa 19](/news/dtcl-mua-19-nhac-hoi-muon-mau).

## Một trận ĐTCL diễn ra thế nào

Mỗi trận có 8 người chơi. Mỗi vòng có hai phần: giai đoạn dàn trận, khi bạn mua tướng, đặt vị trí và gắn trang bị, rồi giao tranh diễn ra tự động. Thua giao tranh với người chơi khác thì mất máu, hết máu thì bị loại, và người trụ lại cuối cùng thắng. Xen giữa còn có các vòng đấu quái cho trang bị, cùng các lần chọn Nâng Cấp để đổi hướng đội hình.

## Ba việc phải làm ở mọi vòng

1. **Mua tướng và nâng sao.** Gom 3 bản giống nhau thì chúng tự gộp thành 1 tướng 2 sao. Gom 3 tướng 2 sao thì thành tướng 3 sao, tức cần 9 bản. Bể tướng dùng chung cho cả 8 người, nên tướng bị người khác giữ sẽ rất khó đủ bản (số bản mỗi bậc giá có ở bài [tỉ lệ ra tướng](/news/ti-le-ra-tuong-dtcl)).
2. **Giữ vàng để ăn lợi tức.** Cuối mỗi vòng, cứ 10 vàng giữ lại cho thêm 1 vàng, tối đa 5 vàng khi giữ từ 50. Thắng hoặc thua liên tiếp cũng cho vàng thưởng. Chi tiết ở bài [lợi tức và chuỗi thắng/thua](/news/loi-tuc-va-chuoi-thang-thua-dtcl).
3. **Lên cấp đúng lúc.** Cấp cao cho nhiều tướng ra sân hơn và cửa hàng dễ ra tướng đắt hơn. Cấp tối đa là 10 (riêng tộc Cổ Phong có đường lên Cấp 11), một lần Mua XP tốn 4 vàng và cho 4 XP. Bảng XP từng cấp có ở bài [XP lên cấp](/news/kinh-nghiem-len-cap-dtcl).

## Cơ chế mới của Mùa 19

### Mở khóa tướng

Theo Riot, Mùa 19 có 94 đơn vị, trong đó **32 đơn vị phải mở khóa** bằng nhiệm vụ ngay trong trận. Xong nhiệm vụ, tướng đó xuất hiện ở lần làm mới cửa hàng kế tiếp. Có nhiệm vụ dễ, như mở Tibbers bằng cách đưa một Annie 2 sao có trang bị ra sân, và có nhiệm vụ khó, như Mordekaiser đòi tổng 10 cấp sao từ các tướng Pentakill khác nhau (bài của Riot ghi 10; dữ liệu game trên PBE hiện ghi 9, sẽ chốt theo ghi chú bản 19.1).

Người mới không cần mở mọi thứ. Hãy chọn một tướng mở khóa gắn với đội hình đang chơi, chẳng hạn Tibbers khi bạn đã có Annie trong đội Ionic Spark.

### Nhiệm Vụ Kim Cương

Đây là nhiệm vụ hiếm, riêng cho từng tộc/hệ và nhận qua Nâng Cấp. Hoàn thành thì bạn mở mốc Kim Cương của tộc/hệ đó. Riot chưa công bố nội dung từng nhiệm vụ, nên nếu thấy một nhiệm vụ trong trận, hãy bấm vào xem thử.

### Nhạc nền và Nâng Cấp mới

Nhạc chiến đấu thay đổi theo đội hình, mỗi ban nhạc trên bàn đóng góp một phần vào bản nhạc chung. Riot cũng cho biết mùa này có gần 100 Nâng Cấp mới và các đợt làm mới trang bị.

## Tộc/hệ nên làm quen trước

Mùa 19 có hai loại tộc/hệ: ban nhạc nhiều tướng và nghệ sĩ solo chỉ có một tướng (mốc 1). Dưới đây là vài ban nhạc dễ học, theo mô tả của Riot. Phần "vì sao hợp" là gợi ý của MetaTFT.

| Tộc/Hệ | Mốc | Cách hoạt động | Vì sao hợp người mới |
| --- | --- | --- | --- |
| Ionic Spark | 3/5/7 | Fan gửi quà định kỳ: hồi máu, chỉ số, thưởng vĩnh viễn ở mốc cao | 10 tướng nên dễ gom đủ mốc |
| Heartsteel | 1/3/5/7 | Chọn một Bias ở mốc (3) và mốc (5) để cường hóa kỹ năng | Có tướng rẻ như Kayn, Sett và lựa chọn rõ ràng |
| K/DA | 3/5/7/10/13/15 | Phát bài hát theo tổng cấp sao, mỗi bài làm nhóm mạnh thêm | Nâng sao tướng nào cũng có lợi |
| Jazz | 2/3/4 | Mỗi tộc/hệ đang kích hoạt (trừ tộc/hệ độc nhất) cho thêm Máu và Khuếch Đại Sát Thương | Hợp khi đội hình trộn nhiều tộc/hệ nhỏ |
| Pentakill | 3/5/7 | Tăng SMCK, SMPT; hành quyết kẻ địch thấp Máu rồi biến thành ma sương đồng minh | Có tướng 5 vàng mở khóa (Mordekaiser) làm mục tiêu cuối trận |
| Hyperpop | 2/3/4/5 | Tích Phấn Khích sau giao tranh với người chơi để nhận thưởng | Có tướng 1 và 2 vàng, hợp để tập reroll |

Nghệ sĩ solo như Miss Fortune (8-Bit), Rakan (Boy Band) hay Nunu & Willump (Disco) là phần thưởng thêm, đừng xây cả đội quanh họ. Riêng Baron Nashor chiếm 2 ô trong đội hình và không thể bị cản phá.

Ngoài ban nhạc, Mùa 19 còn có các tộc/hệ theo vai trò như Vệ Sĩ, Pháp Sư, Đồ Tể, Tốc Kích hay Xạ Thuật Sư, thường có mốc 2/4/6. Chúng bổ trợ cho tộc/hệ chính. Ví dụ Vệ Sĩ tăng Giáp và Kháng Phép cho cả đội khi còn tướng Vệ Sĩ sống. Đây là dữ liệu từ máy chủ thử nghiệm (PBE), mốc có thể đổi theo các bản cập nhật sau.

## Xếp vị trí

Theo giải thích của Riot về hệ vai trò, tướng Đỡ Đòn và Đấu Sĩ đứng hàng trước để hứng sát thương, còn Xạ Thủ và Thuật Sư đứng phía sau để gây sát thương liên tục. Mở thông tin tướng (chuột phải trên PC) để xem vai trò của họ, đồng thời vai trò gợi ý nên gắn loại trang bị nào.

## Ba trận đầu nên làm gì

1. Xem các đội hình gợi ý trên [bảng đội hình ĐTCL Mùa 19](/) hoặc trong bài [cách leo rank ĐTCL 19.1](/news/doi-hinh-dtcl-mua-19-manh-nhat), chọn một đội hợp với những tướng bạn có đầu trận.
2. Giữ vàng ở đầu trận để có lợi tức, chỉ tiêu mạnh khi máu bắt đầu tụt.
3. Sau mỗi trận, xem lại vì sao thắng hoặc thua. Có [Team Builder](/team-builder) để thử ghép đội ngoài trận.

## Câu hỏi thường gặp

**Mùa 19 ra mắt khi nào?** Ngày 2/12/2026, theo thông báo của Riot.

**Mùa 19 có bao nhiêu tướng?** 94 đơn vị, trong đó 32 đơn vị cần mở khóa trong trận.

**Người mới nên chơi tộc/hệ nào?** Bắt đầu với ban nhạc có nhiều tướng và cơ chế dễ hiểu như Ionic Spark hoặc Heartsteel, rồi mở rộng dần. Chưa có dữ liệu xếp hạng thật cho mùa này, nên đây chỉ là gợi ý.

**Mùa 19 đã có trên MetaTFT chưa?** Có. Trang [Mùa 19](/set-19) liệt kê điều kiện mở khóa của 32 tướng, còn [bảng đội hình](/) hiện các đội hình gợi ý cho mùa mới.
`;
