# Kiến trúc kho đồ Roll Academy

| Lớp | Trách nhiệm |
| --- | --- |
| Catalog | `getAcademyItemCatalog` đọc bundle Set 19/19.1 đã duyệt, kiểm bản CDN `16.23.1`, lấy tên, công thức, mô tả và icon theo ID. Adapter bổ sung định nghĩa của các vật phẩm tiêu hao có ID Riot và điều kiện trang bị của bài luyện. [Adapter](../../../../src/data/roll-academy-items.ts) |
| Bài luyện | Setup thực chiến chuyển preset và lựa chọn người dùng thành `TrainingScenario`, có `itemSetup` chứa catalog, tướng và đồ đầu lượt, phần thưởng và mục tiêu trang bị. Các mode trước đó dùng cùng engine với `itemSetup` tùy chọn. [Kịch bản](../../../../src/data/roll-academy-realistic.ts) · [Kiểu dữ liệu](../../../../src/lib/roll-academy/types.ts) |
| Phiên | `AcademyItemInstance` có ID phiên, ID catalog, nhóm, Set, patch và nguồn. Món đồ nằm trong mảng kho, hoặc trong mảng trang bị theo ID thực thể tướng. Vị trí tướng nằm trên sân hoặc hàng chờ. Di chuyển tướng giữ ID thực thể, nên đồ vẫn thuộc đúng tướng. [Kiểu dữ liệu](../../../../src/lib/roll-academy/types.ts) · [Item engine](../../../../src/lib/roll-academy/item-system.ts) |
| Giao dịch | `applyAction` nhận thao tác và thời gian đã trôi, xử lý lịch đối thủ và thời điểm kết thúc rồi chuyển tiếp yêu cầu của người chơi. Các hàm lập kế hoạch kiểm đủ chỗ, công thức, điều kiện đích và chủ sở hữu trước khi cập nhật đồ hoặc vàng. Luồng mua và bán dùng cùng bể chung. [Session engine](../../../../src/lib/roll-academy/engine.ts) · [Item engine](../../../../src/lib/roll-academy/item-system.ts) |
| Giao diện | `RealisticSetup` cấu hình bài. `ImmersiveRound` và `AcademyItems` hiển thị kho, cầu, đích thả, tooltip và đồ đang mang. Cùng bộ kiểm tra phục vụ xem trước và giao dịch. Bộ tính tộc/hệ nhận danh sách ID đồ của tướng đang trên sân. [Setup](../../../../src/components/roll-academy/RealisticSetup.tsx) · [Kho và input](../../../../src/components/roll-academy/AcademyItems.tsx) · [Phòng luyện](../../../../src/components/roll-academy/ImmersiveRound.tsx) |

## Vòng đời phiên

1. Engine giữ chỗ cho tướng đầu lượt từ bể chung, dựng shop và đối thủ theo cấu hình, sau đó cấp trang bị hợp lệ cho tướng và kho. Khóa công thức dùng cặp ID không theo thứ tự. Các công thức trùng đầu vào có kết quả mơ hồ bị loại.
2. UI chuyển gắn, dùng, ghép và nhặt thành `equipItem`, `useItem`, `combineItems` và `collectLoot`. ID instance ngăn dùng cùng bản sao hai lần. Kiểm tra thực thể đích tại thời điểm thao tác giúp chặn thao tác nhắm vào ô vừa đổi tướng.
3. Mua để nâng sao hoặc bán dùng kế hoạch chuyển đồ trước khi chốt thay đổi. Điều kiện tràn kho chặn giao dịch từ đầu. Khi nhặt cầu, cả vàng, đồ và trạng thái đã nhặt được cập nhật trong cùng lượt. Các phần thưởng ngẫu nhiên của bài luyện dùng seed riêng, độc lập với số lần roll.
4. Roll, bán, mua XP, đổi vị trí và thao tác vật phẩm tiếp tục đi qua một hàm giao dịch. Số liệu phiên được lấy từ trạng thái để hiển thị kết quả. Fullscreen, âm thanh, di chuyển con trỏ và hiệu ứng ảnh được điều khiển từ UI. Khi browser từ chối fullscreen, cùng phiên dùng khung toàn tab. [Luật vật phẩm](ITEM_RULES.md) · [Luật phần thưởng](LOOT_RULES.md)

Các route dùng trên desktop là `/roll-academy` và `/en/roll-academy`. Phiên luyện chạy trong trình duyệt, dùng route lazy-load và lịch sử cục bộ của Academy. Luồng này dùng catalog trong ứng dụng và giữ fetch ảnh qua registry/CDN. [Kiến trúc nền](../ARCHITECTURE.md) · [Route](../../../../src/lib/seo/site-routes.ts)
