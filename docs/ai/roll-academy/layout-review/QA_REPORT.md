# Bàn giao bố cục Roll Academy

Báo cáo lưu lần kiểm tra bố cục Đài quan sát, trước thay đổi nền mặc định sang Basalt Foundry. [Thiết kế và tài nguyên hiện tại](FIDELITY_CORRECTION.md)

## Chạy thử

Mở [preview local VI](http://127.0.0.1:5232/roll-academy) hoặc [EN](http://127.0.0.1:5232/en/roll-academy). Nếu preview đã tắt, chạy `npm run build` rồi `npm run preview -- --host 127.0.0.1 --port 5232 --strictPort` từ worktree visual overhaul. Chọn một bài Roll thực chiến để thử đủ kho đồ, rương, linh thú và cầu rơi. [Hướng dẫn sử dụng](../USAGE.md)

## Bố cục và quyền sử dụng tài nguyên

- Thực chiến dùng nền Đài quan sát hiện có, lưới hiện khi chọn, kéo thả, trang bị hoặc điều hướng bằng bàn phím, bộ đếm ở sân và chín bệ chờ riêng. Kho đồ dọc dùng 20 ô từ sức chứa đang được cấu hình trong Academy. Shop gồm năm thẻ, hai nút mua XP/roll và các nút thao tác gọn. Chế độ Luyện tập hiện thêm mục tiêu, lưới và thông tin bot.
- Hai chế độ dùng chung phiên luyện và các hành động hiện có. Tùy chọn hiển thị được lưu cùng cài đặt, có thể đổi từ thanh đầu lượt hoặc Settings. Mọi thay đổi nằm trong lớp giao diện. Giao diện sử dụng CSS/SVG 2D, ảnh có sẵn và bộ icon Solar đã có trong dự án.
- Từ một khung stream, bề mặt sân và các vùng HUD chỉ đối chiếu được ở mức tổng thể. Tâm ô thật khi lưới hiện, tỷ lệ nhân vật, điều khiển dưới webcam, vùng dưới thanh phát và HUD của đúng phiên bản/mức scale còn chưa xác minh. Bản Academy giữ nhận diện Đài quan sát và không áp dụng ngưỡng sao chép 5 px/2%. [Kiểm định ảnh](REFERENCE_AUDIT.md) · [Nguồn tài sản](../phase4/ASSET_LICENSE_REGISTRY.md)

## Kiểm thử

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run check` | **PASS**. Typecheck, lint và build thành công. Lint có 4 cảnh báo cũ ngoài phần sửa; Vite ghi cảnh báo vòng phụ thuộc giữa chunk. |
| `npm run test:roll-academy` | **FAIL** theo mã thoát của cả lệnh. 100 đạt, 2 hủy. Ca đường dẫn tướng lưu trữ Set 18 bị treo promise và ca SSR tiếp theo bị hủy theo. SSR/sitemap **PASS** khi chạy riêng. Cùng kết quả với baseline `231f50e`. |
| `npm run test:champion-assets` | **FAIL** với 5/6. Ca danh tính Set 19 khi chuyển sang archive truy cập `champions` trên dữ liệu Set 18 rỗng. Cùng kết quả với baseline. |
| Article Markdown, translator, S+ và SEO | **PASS** lần lượt 11/11, 6/6, 7/7 và 5/5. |
| `npm run verify-set` | **FAIL** theo mã thoát. Các kiểm tra dữ liệu đã chạy đều đạt. Bước dọn file SQLite trên Windows kết thúc với `EBUSY`. |
| `npm run validate-set19` | **PASS** theo mã thoát và đối chiếu 94 tướng, 47 tộc/hệ. Catalog còn **14 sai biệt** với dữ liệu Wiki. Kết quả chỉ phản ánh đối chiếu nguồn và không xác nhận chính xác gameplay Live. |
| Chrome, 1366×768, 1920×1080, 2560×1440 | **PASS**. 28 ô sân và 9 ô hàng chờ nhận thao tác đúng tâm, năm thẻ shop, tám chỗ lobby. Mua, roll khi đang chạy, kéo thả, ghép/gắn đồ, nhặt theo khoảng cách và tooltip VI/EN đều chạy qua giao diện. Nút Bán/Lên xuống và phím E/W được kiểm ở 1366×768. |
| Chuyển giao diện trong lượt | **PASS** trên cả ba cỡ desktop. Vàng, shop, vị trí tướng, vật phẩm, lựa chọn, bộ đếm thời gian và chuyển động được duy trì. Các tâm ô không đổi khi chuyển chế độ ở cùng kích thước cửa sổ. |
| Fullscreen và resize | **PASS** với fullscreen API của Chrome khi dùng viewport thật của cửa sổ headless và chế độ phủ tab khi dùng viewport giả lập. Thoát fullscreen giữ trạng thái và phím D dùng được. |
| Điện thoại 390×844 | **PASS** cho màn hình thông báo hỗ trợ máy tính ở VI và EN. Chơi trên điện thoại **NOT TESTED** vì Academy hiện chỉ mở phiên luyện trên máy tính. |

## Hiệu năng

Chrome headless ở 1366×768, 30 lần nhấn D sau khởi động cho mỗi bản. Số đo từ sự kiện phím đã tới Chrome đến khi DOM cập nhật số vàng thật. Thử trong bài có linh thú di chuyển định kỳ, với cùng seed và kích thước cửa sổ.

| Chỉ số | Before | After |
| --- | --- | --- |
| Input p50 | 15,3 ms | 13,4 ms |
| Input p95 | 20,7 ms | **15,7 ms** |
| Khoảng cách giữa callback `requestAnimationFrame`, p95 | 13,7 ms | 13,8 ms |

Mục tiêu p95 dưới 50 ms **PASS** trong phép đo này. Mốc 60 FPS trên màn hình và GPU vật lý **NOT TESTED**. Độ trễ trên không bao gồm thời gian xuất hình ra màn hình.

## Bằng chứng

QA dùng Chrome qua DevTools và build local, cùng sân Đài quan sát, seed và bài luyện giữa Before và After. Before lấy từ bundle `RollAcademyPage-CIAGeJs4.js` ở commit `231f50e`. After dùng `RollAcademyPage-Boc7gsEa.js`. Kết nối ngoài localhost bị chặn trong buổi QA. Điều này làm ảnh đồ dùng dấu `?` ở cả hai bản; tên đồ, tooltip và thao tác vẫn được kiểm qua dữ liệu local.

Ảnh, log, video, số đo vùng và tọa độ từng ô nằm trong `.cache/roll-academy-hud/` của worktree. Overlay chỉ chứa các vùng chức năng ước lượng của ảnh tham chiếu vẽ trên ảnh mới của Academy. Thư mục này được Git bỏ qua.

Video Chrome dài 68,92 giây ở 1920×1080, ghi từ thao tác trên giao diện. Báo cáo cuối lượt ghi 7 cầu/hộp, đủ 2 lựa chọn rương, 1 món được ghép và 1 món được gắn.
