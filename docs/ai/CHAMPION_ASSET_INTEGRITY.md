# Champion Asset Integrity

Bản cập nhật local bắt đầu ở `90aadd0` trên nhánh `feature/roll-academy`, ngày 30/11/2026 (giờ Việt Nam). Phạm vi ảnh gồm square, portrait, splash cửa hàng và đại diện 2D trên bàn. Số liệu đội hình, tộc/hệ và giao dịch Roll Academy giữ nguyên qua thay đổi hình ảnh.

## ASSET-001 · Truy vết ảnh trước khi sửa

`build-set19-provisional.mjs` đã thử tên skin theo tộc/hệ rồi lấy lần xuất hiện TFT gần nhất theo tên tướng. Khi hai bước đó hụt, nó thử hình tướng LoL mặc định. `build-art-thumbs.mjs` tải lại những URL đó vào `public/art/{tiles,square,splash}` dưới tên API ID. `local-art.json` chỉ ghi tên file tồn tại. Từ đó browser dùng bản WebP cũ và một số trang dùng URL trong dataset hoặc tự nối đường dẫn. SSR/OG có đường đọc riêng. Đây là lỗi chọn nguồn trước khi cache, đồng thời cache che khuất provenance.

| Nguồn cũ của từng cột `squareIcon`, `tileIcon`, `splashIcon` | Số tướng Set 19 | Xử lý |
| --- | ---: | --- |
| Đường dẫn ghi rõ Set trước: TFT13, TFT14, TFT15, TFT16, TFT17, TFT18 | 57 | Gỡ toàn bộ 171 trường có Set khác. |
| Skin LoL từ CommunityDragon LCU | 34 | Gỡ URL suy từ skin. |
| Riot Data Dragon LoL mặc định | 2 | Gỡ URL mặc định. |
| Gói TFT dùng chung cũ | 1 | Gỡ URL thiếu bằng chứng biến thể Set 19. |
| Tên file cache nhận diện theo API ID | 92 cho mỗi cột | Ngắt đường đọc các thumbnail cũ, kể cả khi ảnh trả HTTP 200. |

Trong nhóm 57, Set 18 chiếm 18, Set 17 chiếm 14, Set 16 chiếm 16, Set 15 chiếm 7, Set 14 và 13 mỗi Set một. Tổng cộng loại 282 trường nguồn cũ. Bộ ảnh WebP cũ được giữ để đối chiếu lịch sử trong kho Git. Generator thumbnail cũ chỉ còn xử lý icon trang bị.

## ASSET-002 · Nguồn thay thế

| Nguồn | Bằng chứng và phạm vi |
| --- | --- |
| Riot Data Dragon Unreal 19.1 | Tài liệu Riot ghi mốc export 01/12/2026, thêm ảnh square và schema Riot mới. GET ứng viên `19.1.0` trả 403 khi thử ngày 30/11. Live Set 19 vẫn chờ nguồn. [Riot TFT Developer Portal](https://developer.riotgames.com/docs/tft#data-dragon) |
| CommunityDragon LoL PBE cũ | Build `16.24.8420984` từ nhánh beta, không có Set 19 trong payload TFT đó. Nguồn này phục vụ client LoL. [Metadata nhánh LoL PBE](https://raw.communitydragon.org/pbe/content-metadata.json) |
| CommunityDragon TFT standalone PBE | Export TFT `19.1.0` ngày 28/11 có pin `tft-pbe-windows-rls-19.1.0-6045507-339ECD6561FD00ED`. Kiểm tên gói chính xác trong Unreal asset registry, namespace, các PNG giải mã được và ảnh tham chiếu theo tướng cùng mùa. Akali K/DA và True Damage được kiểm riêng. Dữ liệu ảnh này có trạng thái **Provisional**, hiển thị trên dev với nhãn PBE. [Export PBE](https://explore.communitydragon.org/tft/19.1.0/cdragon/export.json) · [Asset registry](https://explore.communitydragon.org/tft/19.1.0/tft/assetregistry.bin) · [Riot Set 19](https://teamfighttactics.leagueoflegends.com/en-us/news/media/tft-set-19-prismatic-tour-overview/) |
| Riot Data Dragon Set 18.7 và CommunityDragon | Data Dragon `16.23.1` có 65/65 bản ghi roster theo đúng ID trong khóa `TFTSet18`. 63 splash rộng được nhập từ Riot. Hai bản Gnar và Xayah trong export legacy có màu hoặc kiểu khác texture shop Live 18.7 nên ảnh splash lấy từ TFT standalone Live `6007566`. Ảnh vuông lấy từ `tileIcon` của bản ghi Set 18 từ CommunityDragon `16.23.8418428`, đã xác nhận là texture 128×128 của client. Cùng texture square dùng làm portrait và đại diện 2D. [Data Dragon 16.23.1](https://ddragon.leagueoflegends.com/cdn/16.23.1/data/en_US/tft-champion.json) · [Gói CommunityDragon 16.23](https://raw.communitydragon.org/16.23/cdragon/tft/en_us.json) · [TFT standalone 18.7](https://explore.communitydragon.org/tft/18.7.0/cdragon/export.json) |

Riot sở hữu tài nguyên. Phiên này dùng nguồn công khai để xác minh và xem PBE local, theo phạm vi Preview mà dự án đang kiểm. Điều khoản của Riot có điều kiện đối với dự án cộng đồng, đăng ký sản phẩm và quyền sử dụng thương mại. Quyền phát hành PBE cần được đối chiếu riêng. [Riot Legal Jibber Jabber](https://www.riotgames.com/en/legal) · [Riot Developer Policy](https://developer.riotgames.com/policies/general)

## ASSET-003 đến ASSET-007 · Dùng registry và cập nhật patch

`src/lib/champion-assets/registry.ts` dùng khóa Set, patch, kênh, API ID, variant và loại ảnh. Mỗi mục giữ version, thời điểm kiểm, bằng chứng và SHA-256. Chọn Live đúng patch trước, tiếp theo là patch cùng Set đã được ghi tương thích, rồi PBE được phép trong Preview. Nếu không có mục phù hợp, thành phần giữ kích thước và dùng hình trung tính. Website và Roll Academy cùng đọc registry. SSR và OG chọn art Live.

Manifest Live và PBE tách riêng. Vite dev phục vụ PNG PBE từ `.cache/champion-assets/preview` qua đường dẫn chứa hash và kiểm lại byte với manifest. Thư mục này nằm ngoài `public`. Nhánh bàn giao tham chiếu URL nguồn Set 18 đã kiểm cùng SHA-256 và giữ các bản WebP mirror ngoài lịch sử PR trong khi chờ chủ repo xác nhận quyền phân phối. Nhãn PBE xuất hiện trong navbar khi trang dùng ảnh PBE, và trên ô ảnh trong bài luyện. Mở liên kết tướng archive hay biến thể thứ hai dùng API ID đầy đủ để giữ đúng lựa chọn khi tải lại.

Trang [Asset Gallery local](http://127.0.0.1:5174/__dev/asset-gallery) chứa đủ 94 bản ghi Set 19 và bốn loại ảnh. Có lọc sáu trạng thái, tìm tên/API ID và kiểm lỗi tải. Route chỉ được Vite dev phục vụ và mang `noindex`.

### Lệnh kiểm tra

```powershell
npm run assets:audit -- --report .cache/champion-assets-qa/coverage.json
npm run assets:validate -- --cached
npm run test:champion-assets
```

`--cached` đối chiếu byte nguồn đã tải bởi lượt sync. Có thể dùng `--online` để tải lại và so SHA. `assets:validate` mặc định kiểm manifest, roster, trùng lặp và file local. Coverage thiếu được báo riêng với lỗi cấu trúc. `scripts/champion-art-sources/` giữ cấu hình đã đối chiếu từ từng nguồn.

### Nhập khi có patch mới

1. Đối chiếu roster và phiên bản chính thức, sau đó tạo review JSON từ mẫu trong `scripts/champion-art-sources/`. Dùng `riot-unreal` khi nguồn TFT có trường `image.full` và `image.icon`. Ánh xạ ID hiện hành sang ID Riot bằng trường `mappings`, theo bằng chứng của từng unit/variant. Patch tương thích phải được ghi rõ sau khi kiểm, và chỉ có hiệu lực trong cùng Set.
2. Dùng `npm run assets:sync -- --review <review.json>` để dry-run và xem số lượng thiếu. Với nguồn Unreal PBE đã duyệt, thêm `--binding-index <assetregistry.bin>` tải từ URL trong review. Importer yêu cầu tên gói khớp API ID chính xác trước khi lấy ảnh.
3. Sau dry-run thành công, chạy cùng lệnh với `--offline --apply` để dùng lại byte đã kiểm. Thêm `--mirror` nếu cần WebP local và đã cài Python + Pillow. Dùng `--mirror` ở cả hai lần để kiểm bản nén trước khi áp dụng. Ảnh được ghi theo digest trước khi thay manifest. Trên máy mới, chạy lại import PBE để điền cache dev. Nếu pin không còn khớp, cần đối chiếu nguồn mới trước khi nhập.
4. Chạy audit, validate và xem ảnh sau khi chuyển Set, patch và variant trên trình duyệt. Mở gallery để rà bất kỳ status Missing, Invalid, Wrong Set hoặc Wrong Variant nào còn lại.

## Coverage bàn giao

| Loại | Set 18 Live | Set 19 Live | Set 19 PBE Preview | Roll Academy PBE |
| --- | ---: | ---: | ---: | ---: |
| Square | 65/65 | 0/94 | 93/94 | 62/62 |
| Portrait | 65/65 | 0/94 | 93/94 | 62/62 |
| Splash | 65/65 | 0/94 | 93/94 | 62/62 |
| Board 2D | 65/65 | 0/94 | 93/94 | 62/62 |

Set 19 có 372 mapping Provisional từ 186 ảnh gốc. Cả 18 tướng ưu tiên trong yêu cầu và hai biến thể Akali đã qua đối chiếu. `DA_Sona19` thiếu cả bốn loại. Gói chứa nhiều biến thể Sona, ảnh tham chiếu có nhãn thể hiện Ionic Spark, còn bản ghi đang kiểm là Producer. Hình trung tính giữ đúng vị trí trong giao diện cho đến khi xác minh được Producer.

## ASSET-008 và ASSET-009 · Bằng chứng bàn giao

| Kiểm tra | Kết quả |
| --- | --- |
| Kiểm manifest và cache nguồn | **PASS.** `assets:audit` liệt kê đủ roster cho cả hai Set. `assets:validate --cached` khớp đường dẫn, digest và biên dạng file, 0 lỗi. Một tướng Set 19 còn thiếu trong Preview. |
| Typecheck, lint, build | **PASS.** Hai cảnh báo lint đã có trong generator provisional. Build bỏ manifest PBE khỏi bundle frontend và preview build không phục vụ Gallery hay PNG PBE. |
| Test mã nguồn | **PASS.** 5/5 test registry và 30/30 test Academy. Bao gồm Set, patch, kênh, biến thể, cache lỗi, placeholder và link tải lại. Đối chiếu JSON xác nhận ngoài ba trường ảnh mỗi tướng, dữ liệu Set 19 giữ nguyên. |
| Chrome có giao diện | **PASS.** 41/41 kiểm tra MetaTFT desktop/mobile trên local built preview, 13/13 lượt kiểm Academy trên dev, 5/5 lượt kiểm ảnh thực tế. Gallery giải mã đủ 372/372 mục và bốn placeholder Sona. Reroll, sao, bench, fullscreen, scouting và chuyển Set vẫn chạy. |
| `validate-set19` | **PASS lệnh**. Wiki có 60/94 tướng, 47/47 tộc/hệ và 10 sai khác dữ liệu gameplay giống baseline. Các số này ngoài phạm vi đổi ảnh. |
| `verify-set` | **FAIL ở cleanup**. 20 assertion đạt trước khi xử lý file SQLite tạm gặp `EBUSY` trên Windows, giống baseline. |
| Art Live 19.1 | **BLOCKED**. Riot Data Dragon 19.1 còn chờ artifact. Bản PBE giao dưới trạng thái **Preview**. |

Ảnh chụp trước–sau, bảng đối chiếu và log local nằm ở `.cache/champion-assets-qa/QA_INDEX.md`. Ảnh gồm trang đội hình, chi tiết đội hình, thống kê, Team Builder, Gallery và cả shop lẫn sân/hàng chờ Roll Academy. Trang thống kê local thiếu mẫu ranked, nên có thêm ảnh mở bộ lọc tướng để kiểm icon. Ảnh đối chiếu PNG theo variant nguồn nằm trong `.cache/champion-sources/review-19*/`.
