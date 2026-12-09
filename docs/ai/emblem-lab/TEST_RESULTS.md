# Kiểm thử Emblem Lab

Baseline sạch `eea4c81` từ `origin/main`. Bản baseline và ứng viên chạy cùng Node.js 22.19.0 trên Windows.

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run check` | PASS. TypeScript cho app và Worker, ESLint và Vite build. 4 cảnh báo ESLint có từ baseline. |
| Emblem Lab | PASS 19/19. Kiểm tra catalog, phân ấn, trang bị, khóa tướng, mốc tộc/hệ, provenance và ngắt tìm kiếm. |
| Router, SEO và sitemap | PASS 16/16. Emblem Lab trả SSR 200 ở VI/EN, canonical chính xác, không index bản locale ngoài VI/EN. |
| Composition và Ranked fixture | PASS. Headline picks 4/4, observed lineup 9/9, comp signals 4/4, archetype merge 6/6, S+ 8/8, role items 4/4, performance panel 5/5, phân cấp 1/1, comp guide 8/8 và comp naming 14/14. Đây là fixture của repo. |
| Roll Academy | 103/105 trong lần chạy chung, 0 fail và 2 cancelled. SSR chạy riêng PASS, xác minh 104/105. Ca archive Set 18 lặp lại đúng baseline. |
| Champion Assets | 5/6. Ca archive Set 18 thất bại như baseline. |
| `npm run verify-set`, SQLite local | PASS 21 kiểm tra, gồm ingest fixture và lọc theo set. Lệnh dừng ở lỗi Windows `EBUSY` khi xóa SQLite tạm, giống baseline. |
| Item Lab | PASS 30/30 trên worktree riêng `feature/item-lab` tại `583197b`. NOT TESTED tích hợp trực tiếp do Item Lab chưa có trên baseline main. |
| D1 và Ranked thật | NOT TESTED. Engine dùng dữ liệu tĩnh và không cần D1 hoặc khóa API trên bản local. |
| Set archive/PBE | Registry chỉ có Set 19. Test engine và catalog xác nhận bỏ qua Set 18 và bằng chứng từ set hoặc patch khác. Browser xác nhận liên kết cũ `?set=18` chuyển về phạm vi Set 19 và báo khi ấn đi kèm nằm ngoài danh mục. |

Browser headless dùng local preview ở desktop 1440×1000 và mobile viewport 390×844. Kiểm tra chọn ba ấn với icon Riot đã tải, nhập hai ấn Rock, so sánh hai đội hình, chọn bước đầu/cuối, hủy tính toán và kiểm tra trang không tràn ngang trên mobile. Giải mã liên kết chia sẻ của Team Builder xác nhận bàn chuyển sang vẫn có đủ tám tướng và hai ấn Rock. Không ghi nhận lỗi JavaScript. Browser chỉ tải ứng dụng từ loopback và ảnh từ CDN được kiểm tra. Kết quả JSON, hình chụp và video nằm trong `.cache/emblem-lab/browser/`.

[Độ chính xác](ACCURACY_REPORT.md) · [Hiệu năng](PERFORMANCE_REPORT.md) · [Tập kiểm thử](BENCHMARK_DATASET.md)
