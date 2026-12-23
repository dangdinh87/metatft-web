// Evergreen guide: how MetaTFT's tier list is calculated and how to use it. Thresholds mirror
// tierFromAvgPlace() in src/lib/clustering/meta-engine.ts; update both together.
export default `
Tier list nào cũng xếp đội hình theo S, A, B, C. Câu hỏi đáng hỏi hơn là **xếp dựa trên cái gì**. Bài này giải thích bảng [đội hình Meta TFT](/) của MetaTFT.cc được tính ra sao, và cách đọc nó để chọn đội hình cho trận tiếp theo.

## Số liệu đến từ đâu

MetaTFT lấy kết quả trận xếp hạng thật qua **Riot Games API**, từ Sắt đến Thách Đấu. Mỗi bàn cờ cuối trận của người chơi được nhận diện thành một đội hình dựa trên tướng chủ lực và tộc/hệ. Không có số liệu nào được nhập tay hay ước đoán.

Khi đã có đủ trận gần đây, hệ thống chỉ phân tích các trận trong khoảng một tuần gần nhất để bảng phản ánh meta hiện tại. Các trận ở bản cũ hơn sẽ dần rơi ra khỏi phép tính.

## Ba con số trên mỗi đội hình

| Chỉ số | Nghĩa là | Đọc thế nào |
| --- | --- | --- |
| **Hạng trung bình** | Thứ hạng trung bình (1 đến 8) khi chơi đội hình này | Càng thấp càng tốt. Mốc trung tính là 4,5 |
| **Top 4** | Tỉ lệ kết thúc trong top 4, tức là được cộng điểm | Trên 50% là đội hình "ăn điểm" ổn định |
| **Hạng 1** | Tỉ lệ về nhất | Cao nghĩa là trần sức mạnh lớn, nhưng có thể đi kèm rủi ro |

Một đội hình có tỉ lệ Hạng 1 cao nhưng hạng trung bình xoàng thường là kiểu "được ăn cả, ngã về không". Đội hình có Top 4 cao và hạng trung bình tốt mới là lựa chọn an toàn để leo hạng.

## Cách xếp bậc S, A, B, C

Bậc được xếp theo **hạng trung bình đã hiệu chỉnh**. Đội hình ít người chơi sẽ bị kéo về gần mốc trung tính 4,5. Nhờ vậy một đội hình chỉ thắng vài trận may mắn không thể nhảy lên bậc S.

| Bậc | Hạng trung bình (đã hiệu chỉnh) |
| --- | --- |
| S | Từ 4,05 trở xuống |
| A | Từ 4,06 đến 4,35 |
| B | Từ 4,36 đến 4,62 |
| C | Từ 4,63 đến 4,88 |
| D | Trên 4,88 |

Ngưỡng là cố định, nhưng bảng luôn giữ đủ bậc trên cùng. Khi chưa tới 5 đội đạt S, các đội A tốt nhất (từ 100 trận trở lên) được đưa lên S. Khi bậc A còn dưới 4 đội, các đội B tốt nhất có hạng trung bình từ 4,45 trở xuống được đưa lên A. Hay gặp lúc vừa ra bản cập nhật, khi các đội còn bám sát nhau.

Chênh 0,1 hạng trung bình nghe nhỏ, nhưng qua hàng trăm trận là khác biệt rất rõ. Vì vậy đội hình bậc A vẫn là lựa chọn tốt nếu bạn chơi nó thành thạo hơn đội bậc S.

## Lọc theo rank và khu vực

Thanh trên cùng có hai bộ lọc quan trọng:

- **Rank**: mỗi mốc là "từ rank đó trở lên". Chọn Kim Cương nghĩa là chỉ tính trận của người chơi Kim Cương, Cao Thủ, Đại Cao Thủ và Thách Đấu. Meta ở rank cao thường khác hẳn rank thấp, vì người chơi cao rank chia đồ và roll chuẩn hơn.
- **Khu vực**: Việt Nam (VN2), Hàn Quốc, Bắc Mỹ, châu Âu... Mỗi máy chủ có thói quen riêng, nên một đội hình mạnh ở Hàn chưa chắc mạnh ở Việt Nam.

## Dùng tier list cho đúng

1. **Đừng ép đội hình.** Tier list cho biết đội nào mạnh khi chơi đúng. Nếu đầu trận bạn có sẵn trang bị và tướng cho một đội bậc A, đi đội đó thường tốt hơn cố ép đội bậc S.
2. **Mở trang chi tiết đội hình.** Mỗi đội hình có trang riêng với bàn cờ gợi ý, trang bị cho từng tướng chủ lực và hướng dẫn theo giai đoạn. Từ đó có thể mở đội hình trong công cụ [Xếp bài](/team-builder) để chỉnh theo trận của bạn.
3. **Kết hợp với số liệu từng tướng.** Trang [Thống kê](/stats) cho biết tướng, trang bị và nâng cấp nào đang có hạng trung bình tốt, rất hữu ích khi phải quyết định giữa hai món đồ.
4. **Xem lại sau mỗi bản cập nhật.** Mỗi patch đều xáo trộn meta. Đọc [tóm tắt bản cập nhật](/news) rồi quay lại bảng sau vài ngày, khi đã có đủ trận ở bản mới.

## Câu hỏi thường gặp

**Tại sao đội hình tôi hay chơi không có trong bảng?** Đội hình chỉ được liệt kê khi có đủ trận để số liệu đáng tin. Đội hình quá hiếm sẽ chưa xuất hiện.

**Bảng cập nhật bao lâu một lần?** Hệ thống lấy thêm trận mới liên tục và tính lại bảng định kỳ, nên số liệu luôn theo sát meta hiện tại thay vì chờ mỗi patch một lần.

**MetaTFT.cc có liên quan tới Riot Games không?** Không. MetaTFT.cc là trang độc lập, dùng dữ liệu công khai từ Riot Games API và không được Riot Games bảo trợ.
`;
