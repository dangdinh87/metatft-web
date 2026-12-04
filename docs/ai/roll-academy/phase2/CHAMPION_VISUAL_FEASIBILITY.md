# RA-109 · Khả thi của hình thể tướng

**Giữ Portrait Mode** cho Phase 2. Export Riot Set 19.1 có splash và icon vuông theo từng bản ghi tướng. Audit repo trước Phase 2 đã xác minh hiểu đúng danh tính và biến thể của 94/94 tướng cho hai dạng ảnh này. Media hiển thị trên sân lấy từ registry dùng chung. Khi ảnh sai phạm vi hoặc lỗi tải, thành phần dùng hình trung tính. Chưa xác minh được bộ ảnh toàn thân, sprite có animation hoặc model Set 19 Live với bằng chứng sử dụng phù hợp. Artifact CommunityDragon 19.1.0 hiện có là PBE. [Registry ảnh dùng chung](../../../../src/lib/champion-assets/registry.ts) · [Hợp đồng Data Dragon](https://developer.riotgames.com/docs/tft#data-dragon) · [Pin CommunityDragon](https://explore.communitydragon.org/tft/19.1.0/cdragon/export.json) · [Điều khoản Riot](https://www.riotgames.com/en/legal)

| Phương án | Khả thi và giới hạn |
| --- | --- |
| A · Portrait | Giữ ảnh 2D đúng API ID trên ô, báo sao và các món đã gắn. Hình được vẽ trong DOM và hitbox bám lục giác. Đây là lựa chọn đang dùng. |
| B · Nhân vật 2D/2.5D | Cần ảnh toàn thân đúng biến thể, nguồn có căn cứ sử dụng, điểm neo chân và góc nhất quán. Có thể đặt lớp hình và bóng riêng ngoài hitbox, giữ sao/đồ ở phần ô cố định. Sprite động tăng dữ liệu giải mã và cần phương án tĩnh khi giảm hiệu ứng. Chưa có asset đáp ứng cho nhóm mẫu. |
| C · 3D nhẹ | Cần model, material, rig và điều kiện sử dụng rõ cho từng tướng. Camera cố định và chuyển động rảnh có thể thử độc lập, nhưng cần đồng bộ hitbox, occlusion, biểu tượng sao/trang bị. Chi phí tải, VRAM và render cần đo thực tế. Phương án chưa có tài nguyên mẫu đã xác minh. |

Nếu có nguồn phù hợp để mở lại thử nghiệm, chọn 3–5 tướng, ví dụ Ahri, Jhin, Producer Sona, Viego và một biến thể xác định của Akali. Tải theo tướng được xem, giới hạn khung hình để quân liền kề luôn có thể chọn và giữ Portrait trong menu. Thử cùng một chuỗi kéo thả, bố trí ba món, xem nhãn và chọn ở mép ô trên 1366×768, 1920×1080 và 2560×1440. Đo thời gian tải, bộ nhớ, FPS và độ trễ kéo thả trước khi cân nhắc mở rộng.

Phase 2 dừng ở đánh giá tính khả thi hình thể. Chất lượng 2.5D và 3D, FPS, RAM, VRAM, thời gian tải và độ trễ của chúng là **NOT TESTED**. Các số đo của giao diện 2D, nếu có, chỉ áp dụng cấu hình đã kiểm trong báo cáo hiệu năng. [Renderer hiện tại](../../../../src/components/roll-academy/AcademyArtwork.tsx) · [Registry và cache](../../../../src/lib/roll-academy/academy-assets.ts)
