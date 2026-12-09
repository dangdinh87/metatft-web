# Nghiên cứu Emblem Lab

Ngày đối chiếu **09/12/2026**, giờ Việt Nam. Emblem Lab dùng danh mục Set 19 Nhạc Hội Muôn Màu và đưa ra nhiều kế hoạch khi người dùng tự nhập Ấn, cấp độ, tướng và trang bị. Điểm thể hiện ưu tiên của thuật toán tìm kiếm. Tỷ lệ Ranked cần mẫu quan sát đúng phạm vi của chính đội hình. [Tổng quan Mùa 19 của Riot](https://teamfighttactics.leagueoflegends.com/en-us/news/media/tft-set-19-prismatic-tour-overview/)

## Phiên bản

| Mốc | Phát hiện |
| --- | --- |
| 19.1 | Riot công bố 01/12 lúc 19:00 UTC, tức 02/12 lúc 02:00 tại Việt Nam. Chỉ mục bản vá chính thức vẫn ghi 19.1 mới nhất trong lần kiểm. [Chỉ mục Riot](https://teamfighttactics.leagueoflegends.com/en-us/news/tags/patch-notes/) |
| 02/12 | Mục Mid-Patch Updates giảm giá trị Collab ở giai đoạn 3–5 và giảm khả năng thưởng tướng 3 vàng ở giai đoạn 3–4. Đây là thay đổi loot của tộc động. [Riot 19.1](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) |
| 07/12 | Riot cập nhật sửa lỗi, gồm điều kiện mở khóa Lee Sin với đội hình bản sao. Các bảng cộng đồng gọi đợt này 19.1C. [Riot 19.1](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) · [LoLCHESS, 19.1c](https://lolchess.gg/guide/patch-notes/7?hl=en) |
| 08/12 | Riot đăng thêm cân bằng Illbeats, Ionic Spark, K/DA, Pentakill, Ấn Phi Thường và ngưỡng nhiệm vụ Heartsteel. Tên hậu tố giữa nguồn cộng đồng khác nhau. Audit dùng tên chính thức theo ngày **19.1 · cập nhật 08/12**. Thời điểm chuyển bản theo từng shard Ranked chưa xác minh. [Riot 19.1](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) · [TFT Flow](https://tftflow.com/change-log/set19) · [HexKey](https://hexkey.app/patches/19.1) |

Engine dùng `patch: 19.1` để so khớp bundle. `rulesVersion: 19.1-2026-12-08-v1` định danh phiên bản luật của lần review. Catalog Riot có phiên bản `16.23.1`. Đây là ba trục khác nhau. Đội hình gợi ý không ước tính sát thương chiến đấu bằng các hệ số của ghi chú bản vá. [Riot Developer Portal, Data Dragon](https://developer.riotgames.com/docs/tft#data-dragon) · [Tài liệu luật](GAME_RULES.md)

## Chính sách Riot

- Riot cho phép đề xuất **tĩnh trước trận** và khuyến khích học, phân tích sau trận. Emblem Lab nhận khai báo thủ công làm tình huống lập kế hoạch, trả nhiều lựa chọn và kiểm tra ràng buộc của kế hoạch. [Chính sách TFT](https://developer.riotgames.com/docs/tft#general-teamfight-tactics-policy)
- Riot cấm các sản phẩm chỉ đạo theo trạng thái hiện tại của trận, thông tin động theo thời gian thực và theo dõi tướng hoặc lối chơi của đối thủ. Thiết kế Emblem Lab dùng dữ liệu tĩnh của web, không có tích hợp client, đọc bộ nhớ, quét trận, trinh sát đối thủ, overlay thời gian thực hoặc điều khiển game. [Chính sách TFT](https://developer.riotgames.com/docs/tft#general-teamfight-tactics-policy)
- Trước khi phát hành ra công chúng, chủ sản phẩm cần xác nhận đăng ký hiện tại và cập nhật tính năng mới để được Riot thẩm định trên Developer Portal. Quy định áp dụng cả với sản phẩm không dùng API. Footer dùng chung đã hiện tuyên bố về Riot Games theo mẫu. Trạng thái đăng ký và thẩm định của Emblem Lab chưa xác minh trong lần rà soát local này. [Đăng ký sản phẩm Riot](https://developer.riotgames.com/policies/general#product-registration) · [Core policies](https://developer.riotgames.com/policies/general#core-policies) · [Footer](../../../src/components/seo/SiteFooter.tsx)

## Phạm vi nghiên cứu

Kết quả chấm điểm dùng tập đội hình hướng dẫn sẵn có, chỉ số cấu trúc đội hình và mức phù hợp trang bị rút từ mô tả. Các giá trị sau bản sửa nóng chỉ dùng làm bằng chứng luật hoặc xu hướng cơ chế được Riot nêu. Xem nguồn cho Ranked, phần còn thiếu giữa bản Live và bộ đính kèm tĩnh, và ranh giới của bộ tính. [Nguồn dữ liệu](DATA_SOURCES.md) · [Luật trò chơi](GAME_RULES.md)

Đối chiếu bảng tộc thứ cấp 19.1c công khai ngày 09/12 cho đủ 47 tộc cho thấy mọi dãy mốc số khớp. Thành viên tĩnh khớp sau khi tách năm lựa chọn Producer của Sona. Bảng bên thứ cấp hiện phản ánh Illbeats 3 ở 16 Decibel, K/DA 3 ở giảm 8% năng lượng và Pentakill 5 ở cộng 35% AD/AP, cùng số ở bản cân bằng Riot 08/12. Các giá trị hiệu ứng này dùng để kiểm nhận diện phiên bản nguồn. [Bảng Live 19.1c, Little Buddy](https://www.littlebuddybot.com/en/set/) · [Riot 19.1](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/)
