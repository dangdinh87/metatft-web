# RA-126 · Khả thi của hình thể tướng

**Quyết định Phase 4.** Dùng Portrait Mode nâng cấp trong sàn 2.5D. Nguồn chính thức Riot Set 19.1 có hai dạng ảnh tướng được công bố là splash và icon vuông. Hợp đồng này không xuất sprite toàn thân, chuỗi idle, model hoặc rig. Các ảnh trên bài giới thiệu của Riot giúp đối chiếu danh tính và khả năng đọc, với phạm vi tham chiếu. CommunityDragon `19.1.0` mang pin PBE. Chưa có bộ 3–5 hình thể Set 19 Live có đủ nguồn và quyền sử dụng cho bản thử nghiệm. [Data Dragon TFT Unreal](https://developer.riotgames.com/docs/tft#data-dragon) · [Tổng quan của Riot](https://teamfighttactics.leagueoflegends.com/en-us/news/media/tft-set-19-prismatic-tour-overview/) · [Pin CommunityDragon](https://explore.communitydragon.org/tft/19.1.0/cdragon/export.json) · [Sổ tài sản](ASSET_LICENSE_REGISTRY.md)

| Phương án | Yêu cầu kỹ thuật | Trạng thái |
| --- | --- | --- |
| Chân dung nổi 2.5D | Dùng đúng bản ghi Set/patch/API ID/variant. Neo chân theo tâm ô chiếu, thêm bóng đơn giản, sao, tối đa số ô đồ theo phiên và phản hồi chọn/hover. Thứ tự vẽ theo vị trí chân. Hình nhận diện tách khỏi nút chịu focus và drag/drop. | **Khả thi**, giữ ở mọi cấu hình. Dùng hình trung tính khi nguồn thiếu hoặc lỗi. [Renderer chân dung](../../../../src/components/roll-academy/AcademyArtwork.tsx) |
| Sprite toàn thân hoặc lớp 2.5D | Cần PNG trong suốt đúng biến thể, góc thân và chân nhất quán, kích thước hiển thị vừa ô gần/xa. Với idle, thêm atlas gọn và một frame tĩnh cho Reduced Motion. Tách bóng, badge và vùng bấm của ô. | **Chưa triển khai**, thiếu bộ asset đủ căn cứ. |
| Model 3D nhẹ | Cần nguồn model, texture, rig, quyền dùng và benchmark trên máy mục tiêu. Sau đó mới thử camera cố định, quy chiếu chân, kiểm draw call, bộ nhớ và phản hồi thao tác với 3–5 tướng. | **Chưa triển khai**, tăng độ phức tạp renderer và chưa có tài sản đã xác minh. |

Ở checkout Phase 4, `manifest.json` chưa có bản ghi **Live** Set 19. `pbe-manifest.json` ghi 94 ID Set 19 ở các dạng ảnh cho bản xem trước. Registry điều phối ảnh theo phạm vi; `AcademyArtwork` ghi kênh/thuộc tính ảnh, thay ảnh thiếu bằng token trung tính. Kiểm tra chất lượng thumbnail PBE chỉ xác nhận dùng đúng ảnh trong phạm vi đó. [Manifest Live](../../../../src/lib/champion-assets/manifest.json) · [Manifest PBE](../../../../src/lib/champion-assets/pbe-manifest.json) · [Registry](../../../../src/lib/champion-assets/registry.ts)

## Nếu có nguồn đủ để mở lại thử nghiệm

Tập mẫu đề xuất gồm Jhin `DA_Jhin19`, Leona `DA_Leona19`, Neeko `DA_Neeko19`, Akali K/DA `DA_AkaliKDA19` và Akali True Damage `DA_Akali_TrueDamage19`. Ba tướng đầu có trong các preset thường dùng. Hai Akali dùng để đối chiếu cùng tên nhưng khác identity. Mỗi mẫu cần một ảnh khớp ID và hồ sơ quyền trước khi đưa vào prototype.

Thử ở ba viewport bắt buộc với tướng ở hàng gần và xa. Đánh giá đọc được sao và ba ô đồ, focus/drag, vùng không bị che, bóng không cản ô cạnh, và trở về Portrait ngay trong phiên. Đo riêng dung lượng tải, thời gian giải mã, FPS, bộ nhớ và độ trễ kéo thả trước khi cân nhắc toàn roster. Hiệu năng sprite và 3D ở đợt này là **NOT TESTED**.
