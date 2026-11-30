# Roll Academy V2 · Giao diện tham chiếu và nguồn art

Kiểm tra ngày 30/11/2026 (giờ Việt Nam). So sánh V1 bằng Chrome có giao diện ở 1920×1080 và 1366×768. Ảnh gốc nằm trong `.cache/roll-academy-v2-qa/screenshots/v1-*`. V1 có đủ đường đi mua, roll và xem kết quả. Shop nằm dưới nhiều khối thông tin, ô sân hình chữ nhật và bước chọn rồi bấm khiến việc đổi vị trí khó thực hiện trong một lượt roll nhanh.

| Nguồn và phạm vi đối chiếu | Quyết định của MetaTFT |
| --- | --- |
| Ảnh gameplay TFT trong bài trình bày của nhóm Riot tại re:Invent cho thấy bàn nhìn từ trên, quân có thanh máu và hàng shop nằm ở đáy cạnh nút XP/refresh. Ảnh là tham chiếu bố cục lịch sử. [Riot/AWS, GAM307](https://d1.awsstatic.com/onedam/marketing-channels/website/aws/en_US/events/approved/reinvent-2025/reinvent/2024/slides/gam/GAM307_Effortless-game-launches-How-League-of-Legends-runs-at-scale-on-AWS.pdf) | Bàn lục giác so le phía trên hàng chờ và năm thẻ shop ở đáy. Giá và tộc/hệ nằm trên mỗi thẻ. Vị trí thẻ cố định khi roll. |
| Riot công bố client PC độc lập ở 18.6. Ghi chú 18.7 đề cập arena, cập nhật HP đối thủ, ESC và tuỳ chọn chất lượng. Riot công bố video PBE Rundown và Dev Drop Set 19. Trang video bị giới hạn khi tải trong phiên kiểm tra. [Client PC](https://teamfighttactics.leagueoflegends.com/en-us/news/dev/new-client-set-19-tease-and-compensation-rewards/) · [18.7](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-18-7/) · [PBE Rundown](https://www.youtube.com/watch?v=JSRii3spmB8) · [Dev Drop](https://www.youtube.com/watch?v=AKxg7sdHtKA) | Timer/stage ở trên, tộc/hệ và lobby ở hai bên, ba mức đồ họa. HP, stage, hiệu ứng và thời lượng đều do kịch bản MetaTFT quy định. |
| Hướng dẫn phím PC liệt kê W đưa lên/về, D roll, E bán và F mua XP. [OP.GG](https://op.gg/tft/game-guide/hotkeys) · [LoLChess](https://lolchess.gg/guide/hotkeys?hl=en) | Giữ bốn phím đó theo mặc định và cho đổi phím. W của Academy chọn ô trống đầu tiên theo thứ tự hiển thị. Thứ tự chọn ô và hành vi đầy sân/bench của client 19.1 cần xác minh trực tiếp. |
| TFT Rolldown Simulator công bố luồng luyện nhanh với phím, chọn arena, chế độ fullscreen và planner. Trang công cụ PrismaTactics trả 403 khi kiểm lại; lưu quan sát V1 về lựa chọn WebGL và setting của sản phẩm trong nghiên cứu gốc. [TFT Rolldown Simulator](https://www.tftrolldownsimulator.com/) · [PrismaTactics](https://prismatactics.com/) · [Nghiên cứu V1](RESEARCH.md) | Khởi động từ cấu hình hoặc preset đội hình sẵn. Rê chọn, kéo và thả bám giao dịch engine. Arena, quân minh họa, âm thanh và thiết kế bảng điều khiển do MetaTFT tạo. |

## Nguồn Set 19.1

- Riot ghi ngày chuyển Data Dragon TFT Unreal là 01/12/2026. Probe GET `.../cdn/19.1.0/data/en_US/tft-champion.json` ngày 30/11 trả 403. Danh mục Riot mô tả ID Unreal và `image.full`/`image.icon`. Quyền dùng trong sản phẩm phải được chủ dự án đối chiếu với điều khoản có hiệu lực trước khi nhập. [TFT Data Dragon](https://developer.riotgames.com/docs/tft#data-dragon) · [Chính sách sản phẩm](https://developer.riotgames.com/docs/tft)
- CommunityDragon PBE trả HTTP 200 cho metadata và dữ liệu TFT tiếng Anh. Build `16.24.8420984+branch.main.content.beta` có các khóa Set `1, 3, 7, 13, 14, 15, 16, 17, 18` và 0 dòng Set 19 trong `setData`. [Metadata PBE](https://raw.communitydragon.org/pbe/content-metadata.json) · [JSON PBE](https://raw.communitydragon.org/pbe/cdragon/tft/en_us.json)
- Coverage hiện tại là **0/62** splash shop và **0/62** cho từng loại square, board và portrait. Manifest cũng chưa có biểu tượng tộc/hệ hay trang bị. Tên và dữ liệu tộc/hệ trong Preview vẫn đến từ roster thử nghiệm hiện có. Renderer dùng token nguyên bản cho tướng mỗi khi thiếu ảnh hoặc giải mã ảnh thất bại.

## Nhập dữ liệu khi nguồn phát hành

Sau khi đối chiếu các ID chính thức và quyền sử dụng, tạo một tệp duyệt JSON local với các trường `setNumber`, `patch`, `version`, `rightsEvidence` (URL), `signedOffBy` và `mappings`. Mỗi mapping có `apiId` của roster Academy, `riotId` của artifact Riot cùng phiên bản và `type` (`shop`, `square`, `board`, `portrait`, `trait`, `item`). Khai báo cả các loại `board`/`portrait` nếu đã duyệt dùng chính ảnh vuông Riot làm hình đại diện 2D. Mỗi lần nhập cung cấp danh sách mapping đầy đủ cho set/patch đó.

```powershell
node scripts/import-roll-academy-art.mjs C:/path/asset-review.json
node scripts/import-roll-academy-art.mjs C:/path/asset-review.json --apply
```

Lệnh đầu xác minh đúng set/patch/version, cả hai ID, trường ảnh của bản ghi, nguồn CDN, định dạng, và in coverage. Lệnh `--apply` ghi ảnh theo SHA-256 vào `public/art/roll-academy/verified/` và cập nhật manifest sau khi tải xong. Khi Riot chuyển cấu trúc hay đường dẫn CDN, kiểm lại schema và cập nhật adapter. [Tập lệnh](../../../scripts/import-roll-academy-art.mjs) · [Manifest](../../../src/lib/roll-academy/asset-manifest.json)
