# Kết quả kiểm thử Phase 3

## Đối chiếu sau khi tích hợp với `main` tại `52692d4`

| Kiểm tra | Kết quả sau tích hợp |
| --- | --- |
| `npm run check` | **PASS** typecheck, lint và build. ESLint ghi bốn cảnh báo ở file ngoài Roll Academy. |
| `npm run test:roll-academy` | **FAIL** với 97 ca đạt và 2 ca bị hủy. Ca chuyển sang Set 18 đợi dữ liệu mùa đã bị gỡ khỏi `main`. Ca SSR kế tiếp đạt khi chạy riêng. Tổng cộng có 98 ca đạt qua các lượt chạy. `main` nguyên bản tái hiện cùng hai ca bị hủy. |
| `npm run test:champion-assets` | **FAIL**, 4/5 đạt. Ca cần dữ liệu tướng Set 18 lỗi trên cả `main` và bản tích hợp. |
| `npm run verify-set` | **FAIL** khi dọn SQLite tạm trên Windows với lỗi `EBUSY`, sau khi các assertion đã chạy đều đạt. Cùng lỗi xảy ra trên `main` nguyên bản. |
| `npm run validate-set19` | **PASS** khi chạy công cụ, với 15 sai biệt Wiki trên cả hai bản. |
| `npm run test:seo-pages`, `test:article-markdown`, `test:article-translator` | **PASS** 5/5, 11/11 và 6/6. |
| Item Lab và Featured Comps | Hai bộ riêng đạt 33/33 và 13/13 trên checkpoint trước tích hợp. `main` không có hai lệnh này. Phần giao diện Featured hiện có được giữ theo `main`. |

Ba ca bổ sung trong tổng 102 trên checkpoint đến từ nhánh tích hợp Set 19 trước Phase 1, gồm hợp đồng cấu hình shop và hai ca suy ra mốc nhiệm vụ. Bản PR giữ dữ liệu và các mốc của `main`. So sánh tập dữ liệu dùng trong Academy xác nhận cùng 62 tướng, cùng 148 định nghĩa vật phẩm, cùng tỷ lệ shop và kết quả mốc K/DA trên catalog hiện tại.

## Bộ kiểm thử và hồi quy trước tích hợp

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run test:roll-academy` | **PASS 102/102**, tăng từ 94/94 ở checkpoint. Có ca mô phỏng nhiều tốc độ khung hình, quét bán kính theo đường đi, seed, cửa sổ đáp, thời điểm mở rương, kho đầy và giao dịch chỉ cấp một lần. |
| `npm run test:item-lab` | **PASS 33/33**. |
| `npm run test:featured-comps` | **PASS 13/13**. |
| `npm run test:champion-assets` | **PASS 7/7**. |
| `npm run test:article-markdown` / `npm run test:article-translator` | **PASS 11/11** và **PASS 5/5**. |
| `npm run verify-set` | **PASS**. |
| `npm run validate-set19` | **PASS với ghi chú dữ liệu**. Script hoàn thành, đối chiếu 94 tướng và 47 tộc/hệ. Vẫn có 15 khác biệt với Wiki, gồm tốc đánh, mana mở đầu, mức giá, trạng thái mở khóa, tầm đánh, máu và phân loại vai trò. Phase 3 dùng catalog từ checkpoint. |
| `npm run check` | **PASS** typecheck, ESLint và build trên Windows. Không gặp `EBUSY` ở lượt kiểm này. |
| SSR, sitemap và điều hướng | **PASS** các ca SSR/sitemap VI và EN trong bộ tích hợp Academy. Smoke Chromium tải được Trang chủ Set 19/18, Item Lab, Team Builder và Thống kê. |
| API Ranked | **PASS** smoke bốn tổ hợp `comps`/`stats` và `patch`/`set` trên Miniflare với D1 trống tạm thời. API local trả schema hiện có. Riot Live và D1 production **NOT TESTED**. |

## Gameplay tự động trên Chromium

- **PASS** chuột trái không di chuyển/nhặt mặc định, chuột phải đổi đích, kéo giữ để đổi hướng, thả bên ngoài, điểm đích bị chặn trong biên, mất focus, `pointercancel` và menu chuột phải chỉ chặn trong sân đang chơi.
- **PASS** VI 1920×1080, fullscreen qua Fullscreen API và giữ tọa độ khi resize xuống 1366×768. Video ghi nhận đủ 7 chiến lợi phẩm, phím D khi đang chạy, mua tướng, ghép/gắn trang bị, chuyển tướng lên sân, chọn đồ rương và kết thúc lượt. Kiểm thêm E bán tướng, F mua XP và W triển khai/thu hồi Jhin trong khi linh thú vẫn chạy.
- **PASS** EN 1366×768 và 2560×1440, đủ 37 vị trí tướng thao tác được, kho và phần điều khiển không đè nhau. Bật nhặt trực tiếp, focus và nhấn Space mở rương, sau đó focus chuyển tới lựa chọn đầu tiên. Reduced Motion vẫn chạy liên tục và nhặt được cầu.
- **PASS** kho 20/20 giữ cầu trên sân. Gắn một món để giải phóng chỗ và nhận cầu một lần, kho trở về đúng 20/20.
- **PASS** sau khi hết giờ hoặc thoát bằng menu, số listener arena ở `window` trở lại mức trước lượt. Chơi lại khởi tạo lại vị trí và có thể nhặt lại phần thưởng của lượt mới.

## Thử trên máy người dùng

**NOT TESTED** với phiên Chrome có GPU vật lý Intel UHD hoặc RTX 2050 Laptop. [Kịch bản chơi thử](MANUAL_TEST_CHECKLIST.md) · [Số liệu hiệu năng](PERFORMANCE_REPORT.md)
