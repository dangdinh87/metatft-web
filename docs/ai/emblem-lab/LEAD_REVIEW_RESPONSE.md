# Emblem Lab · Phản hồi review PR #4

Phạm vi góp ý lấy từ bản review người dùng chuyển giao cho commit `a98fea2`. GitHub trả PR #4 đang mở ở trạng thái draft và chưa có review comment qua API. Checkpoint cục bộ `checkpoint/emblem-lab-pr4-a98fea2` giữ nguyên commit đó. Sau khi fetch, nhánh feature đã nhận `origin/main` tại `e55b208` qua merge commit `2b26126`, không có xung đột. Baseline sau khi đồng bộ đạt 19/19 test Emblem Lab và 26/26 test SEO.

Khi chuẩn bị push, nhánh feature đồng bộ tiếp với `main` tại `d9cf5ee`. Bản tích hợp giữ Command Palette có điều khiển bàn phím của Lead, kiểm thử SEO hiện có và quy tắc Academy chạy trên snapshot mới cùng Set. Emblem Lab vẫn yêu cầu snapshot đã đối chiếu và dùng phép chuyển giá vàng sang bậc shop chung. CI dùng `test:all` để chạy cả suite Emblem Lab lẫn SEO. Nội dung SSR có chín locale. Phần tương tác của planner có nhãn phạm vi và dùng VI/EN.

## Tái hiện và bản sửa

| Task | Ưu tiên | Phản hồi và nguyên nhân | Bản sửa và file | Kiểm chứng |
| --- | --- | --- | --- | --- |
| EMB-FIX-000 | Git | Nhánh PR cần checkpoint và cập nhật từ main. | Giữ checkpoint `a98fea2`, merge main tại `2b26126`. | PASS · Đúng nhánh PR, baseline sau merge 19/19 và 26/26, hai đầu nhánh không có xung đột. |
| EMB-FIX-001 | P0 | Sau `adoptObservedPatch('19.2')`, planner trả `null` và Roll Academy trả roster trống vì cùng dùng nhãn patch có thể đổi làm điều kiện. | `gameData.ts`, `set19-verified-rules.ts`, `catalog.ts` tách patch quan sát, version luật và version tài nguyên. Roll Academy giữ bài luyện và danh mục đồ đã duyệt theo Set, đồng thời cảnh báo khi Live mới hơn bộ luật. | PASS · Ca test riêng thất bại trên baseline, qua sau sửa. Planner dừng nếu snapshot chưa xác minh. Academy vẫn khởi động khi container tài nguyên đổi trong cùng Set, theo quy tắc mới trên main. |
| EMB-FIX-002 | P0 | Beach Pop và Renegade đứng đầu với 0 mốc mới. Điểm cũ tính phần lớn giá trị chỉ vì ấn được gắn. | `scoring.ts`, `search.ts`, `engine.ts`, `EmblemLabResults.tsx` tách gắn hợp lệ, mốc tăng và hiệu ứng riêng có nguồn. Tổng thể lấy phương án có lợi ích của ấn khi tìm được. | PASS · 19/21 → 21/21 ca L8 đạt mốc. Beach Pop, Renegade 0 → 1. [Bảng 21 ấn và ca biên](LEAD_QUALITY_BENCHMARK.md) |
| EMB-FIX-003 | P0 | Heartsteel + Renegade ở L6 ngân sách thấp có Miss Fortune, kể cả bước L5. Engine chỉ lọc khóa và điều kiện cấp. | `availability.ts`, `search.ts`, `engine.ts` dùng shop odds chung, bậc 7 vàng xử lý theo tier Legendary. Đòi khai báo sở hữu để vượt odds, vẫn kiểm cấp tối thiểu và mở khóa. | PASS · Quét 21 ấn × 6 cấp và ca sở hữu Miss Fortune trong `test-emblem-lab.ts`. |
| EMB-FIX-004 | P0 | Hai ấn Rock đổi người cầm qua các bước dù tướng cũ còn trên sân. Lộ trình của đội hình đầu được dùng chung và ngân sách thấp có thể mất cấp 9–10. | `progression.ts`, `placement.ts`, `engine.ts`, `EmblemLabResults.tsx` dựng theo plan ID với ngân sách riêng. Giữ trang bị khi giữ tướng, trả về kho nếu bán. Ưu tiên giữ chủ lực, tuyến trước và mốc. | PASS · Ma trận Rock cấp 8/9, V1/V2, chuẩn/thấp. Kiểm lỗi dữ liệu chuyển trạng thái, Karthus/Pentakill và timeout. |
| EMB-FIX-005 | P1 | Đồ một ô được ưu tiên hơn Găng Đạo Tặc chiếm ba ô. | `placement.ts` so các cách giữ chỗ cho đồ nhiều ô rồi chạy min-cost flow cho số còn lại. | PASS · Hitmaker L5 8/9 → 9/9 đồ gắn. Bộ giải độc lập khớp cả 4 fixture nhỏ. [Kết quả](LEAD_QUALITY_BENCHMARK.md) |
| EMB-FIX-006 | P1 | Jax bị thay bằng Karthus và Briar vắng trong một ca. Picker có thể giữ lựa chọn đã mất điều kiện. | `search.ts`, `scoring.ts`, `engine.ts`, `EmblemLabPage.tsx` ưu tiên carry hợp lệ, gồm fighter. Báo khi không đáp ứng, xóa lựa chọn mất điều kiện khi đổi ràng buộc. | PASS · Jax và Briar trong test V1/V2. Trình duyệt xác nhận khi hạ cấp 7 → 6, Jinx được bỏ khỏi picker và URL, có giải thích. |
| EMB-FIX-007 | P1 | Tab cũ gặp lỗi tải Worker nhưng hiện lỗi thuật toán. | `worker.ts`, `use-emblem-search.ts`, `EmblemLabPage.tsx` phân biệt lỗi khởi động, probe asset chỉ khi lỗi, dùng chặn vòng lặp reload hiện có, lưu input vào URL trước khi tạo Worker. | PASS · Chặn module hash bằng 404 tại local, reload tự động đúng một lần, lần lỗi tiếp theo hiện nút reload. Hai ấn Rock và tier DIAMOND còn nguyên. |
| EMB-FIX-008 | P1 | Chiến lược thiếu dữ liệu xuất hiện và có thể cùng active. Hết thời gian bị trình bày như không có đội hình. | `engine.ts`, `search.ts`, `url-state.ts`, `EmblemLabResults.tsx` đồng bộ mục tiêu, báo riêng timeout, ngưỡng shortlist, giới hạn tìm và điều kiện bất khả thi. | PASS · Ca deadline, reserve và hủy ở engine. Chrome kiểm đúng một chiến lược active và select khớp với chip. |
| EMB-FIX-009 | P1 | Hai Akali khó phân biệt và lỗi required bị gộp. | `catalog.ts`, `engine.ts`, `availability.ts`, `EmblemLabControls.tsx` định danh dạng bằng trait, icon đúng danh mục và trạng thái riêng cho cấp, khóa, shop, dạng trùng và xung đột loại trừ. | PASS phần engine · Sona, Akali, điều kiện mở khóa và cấp tối thiểu có fixture. |
| EMB-FIX-010 | P1 | Hyperpop dẫn vào một ấn ngoài catalog. Trạng thái Set/tier dễ bị rơi khi mở trang. | `entry.ts`, `emblem-lab-link.ts`, `Navbar.tsx`, `TraitDetailPage.tsx`, `TeamBuilderPage.tsx` kiểm snapshot và canonical ID trước khi dựng liên kết. | PASS · Test link alias, Hyperpop, Set và tier. Xem kiểm thử browser cho đường vào từ trang khác. |
| EMB-FIX-011 | P1 | Bảy locale kế thừa English, main SSR chỉ lặp description, CI thiếu suite. | `emblem-lab-seo.ts`, `page-seo.ts`, `test-seo-thin-pages.ts`, `ci-cd.yml` thêm metadata, nội dung hướng dẫn và breadcrumb chín ngôn ngữ. Bảy locale chưa dịch hết UI giữ noindex và có ghi rõ phạm vi. | PASS · 27/27 test SEO và HTTP SSR 9/9 có nội dung thực trong main. GitHub CI của bản sửa chờ push. |
| EMB-FIX-012 | P1 | Native select, focus màu riêng, empty state và select mobile lệch chuẩn. | `EmblemLabControls.tsx`, `EmblemLabResults.tsx`, `EmblemLabPage.tsx`, `emblem-lab.css` dùng TftSelect, TftSearchInput, TacticalStateView và surface/focus token dự án. | PASS · VI/EN ở 390/768/1280/1440/1920 px. Không tràn ngang. Điều hướng TftSelect bằng phím và trả focus về trigger sau khi chọn. |
| EMB-FIX-013 | P1 | Chỉ prefill ấn đơn. Reload và đổi locale mất thao tác. | `url-state.ts`, `App.tsx`, `EmblemLabPage.tsx` đọc và ghi cấu hình có giới hạn, tương thích URL cũ, giữ bản trùng và phiên bản luật. Điều chỉnh dùng replaceState, còn điều hướng giữ lịch sử. | PASS · Round-trip bắt đủ trường. Chrome giữ hai ấn Rock khi reload, Back/Forward, đổi locale và phục hồi 404. |
| EMB-FIX-014 | P2 | Nhãn, asset, aria và mốc chưa thống nhất. Hitmaker cấp 9 thiếu một tướng. | `catalog.ts`, `scoring.ts`, `EmblemLabControls.tsx`, `EmblemLabResults.tsx`, `EmblemLabPage.tsx` dùng Prodigy local, tìm K/DA bằng kda, đọc số bản ấn và dùng TraitBadge như Team Builder. | PASS sửa planner và fixture Hitmaker 8 → 9. DEFERRED đối chiếu số liệu Thresh trên main. |

## Kiểm thử cuối

| Hạng mục | Kết quả |
| --- | --- |
| TypeScript, ESLint và Vite build | PASS · `npm run check` exit 0 với bốn cảnh báo ESLint có từ trước. |
| Emblem Lab, SEO/SSR | PASS · 34/34 và 27/27. Lệnh SEO dùng chung `scripts/test-seo-thin-pages.ts`. HTTP SSR 200 và nội dung main đã kiểm đủ chín locale. |
| SQLite và D1 local | PASS · `verify-set` hoàn thành với Node 22.20.0 trên Ubuntu qua WSL. Trên Windows, 21 kiểm tra qua rồi gặp lỗi cleanup `EBUSY`, cùng lỗi ở baseline `2b26126`. D1 schema gate 4/4 và Worker routes 14/14. |
| Roll Academy và Champion Assets | Roll Academy 103/105 khi chạy cùng, ca SSR chạy riêng PASS, tổng 104/105 xác minh. Champion Assets 5/6. Ca archive Set 18 có cùng kết quả ở baseline. |
| Featured, Ranked, API và robots | PASS · Headline 4/4, observed lineup 9/9, API client 8/8, robots 4/4. Ranked dùng fixture local. |
| Item Lab | PASS 30/30 trên worktree `feature/item-lab` tại `583197b`. Module này ở nhánh riêng. |
| Randomized và đối chiếu đồ | PASS · 3.000 yêu cầu seed tái lập, 27.665 đội hình, 10.552 chuyển tiếp. Không có vi phạm shop, thất thoát, trao đổi đồ trái luật hay nhầm trạng thái. [Độ chính xác](ACCURACY_REPORT.md) · [Hiệu năng](PERFORMANCE_REPORT.md) |

## Preview và bằng chứng trình duyệt

Bản build local dùng `http://127.0.0.1:5257/emblem-lab` và `/en/emblem-lab`. Fixture Meta Comps báo 19.2 vẫn mở đủ 21 ấn và báo dùng bộ luật 19.1. Locale switch giữ tier và cấu hình. Set 18 mở trực tiếp hiển thị lý do thiếu luật, còn link Hyperpop được ẩn vì chưa xác minh ID.

Sau cùng tín hiệu 19.2, mở Roll Academy qua menu và vào Realistic → Advanced item bench. Bản build cuối có 141 tùy chọn trong bộ chọn trang bị và hiện phạm vi luyện 19.1. Bằng chứng trong `review-academy.json` và `en-academy-item-catalog.png`.

Trong ngân sách nhẹ, chọn phương án thứ hai tại cấp 8 rồi xem cấp 9 và 10. ID lộ trình giữ đúng phương án đã chọn. So sánh mở hai bàn. Chuyển bước cấp 10 sang Team Builder giữ đủ mười tướng và hai ấn Rock theo nội dung giải mã từ share link. Nhãn phương án ở viewport 390 px hiển thị hết chữ.

Kết quả QA nằm trong `.cache/emblem-lab/review-browser/` ở `review-qa.json` và `review-followup.json`. Ảnh gồm `vi-results-1440.png`, `en-results-390.png`, `en-progression-alt-390.png`, `vi-observed-patch.png` và `en-worker-recovery.png`. Browser chỉ dùng loopback và asset công khai cần cho hiển thị.

Baseline build trên localhost tái hiện việc 19.2 vô hiệu hóa planner và roster Academy. Chặn Worker hash cũ bằng 404 cho thông báo lỗi tìm kiếm chung và không tải lại. Bằng chứng trong `review-baseline.json`, `baseline-emblem-19-2.png`, `baseline-roll-academy-19-2.png` và `baseline-worker-404.png`.

## Tệp và phạm vi

- Engine và dữ liệu ở `src/lib/emblem-lab/` và `src/data/{gameData,roll-academy,roll-academy-items,set19-verified-rules}.ts`. `RollAcademyPage.tsx` hiển thị cảnh báo phiên bản trên màn hình chuẩn bị.
- Giao diện planner ở `src/components/emblem-lab/`. Điều hướng dùng `src/App.tsx`, `Navbar.tsx`, `CommandPalette.tsx`, `TeamBuilderPage.tsx` và `TraitDetailPage.tsx`.
- SEO ở `src/lib/seo/{emblem-lab-link,emblem-lab-seo,page-seo}.ts`. Regression ở `scripts/test-emblem-lab*.ts`, `scripts/test-seo-thin-pages.ts`, `scripts/benchmark-emblem-lab-lead.ts`, `package.json` và `.github/workflows/ci-cd.yml`.
- Danh sách path chính xác của phần sửa có thể xem bằng `git diff --name-only 2b26126..HEAD`.

## Đối chiếu Thresh

Catalog trên main ghi hồi máu `300/400/2000 AP`, hút `80/100/1000 AP` Máu tối đa và `15%` Chống Chịu. Data Dragon Riot xác nhận ID và bậc giá. Ghi chú Riot 19.1 xác nhận sửa Captivate ngày 02/12, thiếu hệ số và đơn vị chi tiết. Các nguồn hiển thị hai bộ số khác nhau. Giữ nguyên catalog. Việc thay số cần đối chiếu tooltip hoặc dữ liệu build Live tương ứng và nằm ngoài sửa chữa planner. [Riot 19.1](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) · [Data Dragon](https://ddragon.leagueoflegends.com/cdn/16.23.1/data/en_US/tft-champion.json) · [OP.GG 19.1b](https://op.gg/tft/meta-trends/champion/DA_Thresh19?version=19.1b) · [TFT Ninja](https://tft.ninja/sets/19/units/thresh)

## Phạm vi hoãn

- Ranked exact-board và chiến lược Stable Top 4 chờ bộ dữ liệu được phép sử dụng đúng patch, region, rank và cỡ mẫu. Các mẫu synthetic trong kiểm thử chỉ xác minh gate. Tập đối chiếu 4.344 bàn do Lead báo cáo chưa được chuyển giao dưới dạng dữ liệu có thể chạy lại.
- Vật phẩm tăng sức chứa, combat simulator, bài luyện Roll Academy mới và dịch đủ UI ngoài VI/EN thuộc phạm vi sau.
- GitHub CI đã PASS cho head công khai `a98fea2`. Các commit khắc phục hiện chỉ ở local.

## Nội dung phản hồi Lead

> The local candidate addresses patch compatibility, emblem usefulness, shop availability, and equipment continuity. Emblem Lab passes 34 tests, and the seeded 3,000-request audit found zero invalid boards or transitions. The review report includes before/after cases, browser evidence, and performance measurements. The Thresh catalog discrepancy is tracked separately pending an authoritative in-game value. GitHub CI for the fixes awaits the branch update.
