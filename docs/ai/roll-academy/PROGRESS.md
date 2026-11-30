# Tiến độ Roll Academy V1

Ngày khảo sát 30/11/2026, giờ Việt Nam. Nhánh local `feature/roll-academy` từ `976b39c4082bb30feac090636bdbb85c9ee587c3`.

## Nghiệm thu theo task

| Task | Điều kiện chấp nhận và tệp | Kết quả và rủi ro |
| --- | --- | --- |
| RA-001 · Nghiên cứu | Ghi bằng chứng Riot, nguồn PBE, benchmark Việt Nam/quốc tế, luật hiện hành và lịch sử. [RESEARCH.md](RESEARCH.md) · [SIMULATION_RULES.md](SIMULATION_RULES.md) | **PASS.** Luật và art ranked 19.1 chưa xác minh. Cấu hình V1 được đánh dấu thử nghiệm. |
| RA-002 · Dataset | Roster đúng set, patch và unit thường. Loại unlock, cost ngoài dải và sai set. [Adapter](../../../src/data/roll-academy.ts) · [Integration test](../../../scripts/test-roll-academy-integration.ts) | **PASS.** 62 tướng, tier 1–5 gồm 14/13/14/13/8. Browser Set 18 không vào bài. Nghệ thuật chân dung chưa có nguồn đúng mùa. |
| RA-003 · Bể chung | Bảo toàn stock qua available, sở hữu, shop và copy rút theo kịch bản. [Engine](../../../src/lib/roll-academy/engine.ts) · [Inventory](../../../src/lib/roll-academy/inventory.ts) | **PASS.** Test bảo toàn, nâng 2/3 sao và stress. Chỉ mô phỏng đơn vị thường. |
| RA-004 · Shop | Tier odds, trọng số copy, mua/bán/refresh, khóa, vàng, XP, bench đầy. [Shop](../../../src/lib/roll-academy/shop.ts) · [Transactions](../../../src/lib/roll-academy/transactions.ts) | **PASS.** Test unit và phân phối. Quy tắc ô rỗng/đổi tier là giả định mô phỏng. |
| RA-005 · Đối thủ | Có 7 đối thủ và ảnh hưởng thực tới bể. Seed, lịch mua/bán và trạng thái riêng. [Opponents](../../../src/lib/roll-academy/opponents.ts) | **PASS.** Fixture kiểm mua/bán và hoàn trả. Tài nguyên và quyết định bot là kịch bản. |
| RA-006 · Bài tập | Năm lobby, năm bài tập, thời gian từ kịch bản, Daily cố định theo UTC. [Scenarios](../../../src/lib/roll-academy/scenarios.ts) · [Setup](../../../src/components/roll-academy/AcademySetup.tsx) | **PASS.** Browser mở và kết thúc từng bài. Cùng seed/thao tác/thời gian tái lập, Daily client-side. |
| RA-007 · UI | UI MetaTFT desktop-first, mobile responsive, shop, sân, bench, timer, nhãn rules. [Page](../../../src/components/roll-academy/RollAcademyPage.tsx) · [CSS](../../../src/components/roll-academy/roll-academy.css) | **PASS.** Chrome desktop/mobile, thao tác touch và không tràn ngang. Thẻ tên dùng tới khi có ảnh đúng mùa. |
| RA-008 · Điều khiển | Mua click, kéo thả, bán, khóa, mua XP, phím tùy chỉnh, audio tùy chọn và fullscreen. [Round](../../../src/components/roll-academy/AcademyRound.tsx) · [Preferences](../../../src/components/roll-academy/AcademyPreferences.tsx) | **PASS** với thao tác và remap. Unit test chặn click tới ô shop đã đổi. **Chưa xác nhận** vào fullscreen thành công vì Chrome headless báo không khả dụng. |
| RA-009 · Báo cáo | Tách thao tác, tài nguyên, lựa chọn và RNG. Lưu lịch sử giới hạn. [Report engine](../../../src/lib/roll-academy/report.ts) · [Report UI](../../../src/components/roll-academy/AcademyReport.tsx) · [Storage](../../../src/components/roll-academy/academy-storage.ts) | **PASS.** Test classification, median, không có mục tiêu. Browser kiểm báo cáo và lịch sử qua reload. |
| RA-010 · Tích hợp | Route VI/EN, nav, preset comp, canonical và sitemap. [Router](../../../src/lib/seo/site-routes.ts) · [App](../../../src/App.tsx) · [Comp detail](../../../src/components/details/CompDetailPage.tsx) | **PASS.** Unit, browser và HTTP kiểm route mới, route cũ, query và archive. |
| RA-011 · Regression | Node test, `npm run check`, set verifier, Vite và Worker local. [Test plan](TEST_PLAN.md) | 25/25 test Roll Academy, 39/39 ca HTTP/SSR. `verify-set` giữ lỗi cleanup nền trên Windows, chi tiết bên dưới. |
| RA-012 · Review | Diff nhánh tính năng, hướng dẫn chạy, checkpoint Git local. [Giới hạn](KNOWN_LIMITATIONS.md) · [Roadmap](ROADMAP.md) | Bàn giao V1 thử nghiệm. Cấu hình 19.1 chính thức và phát hành nằm sau bước xác minh dữ liệu và duyệt. |

## Kết quả kiểm thử

| Lệnh hoặc môi trường | Kết quả |
| --- | --- |
| `npm run test:roll-academy` | **PASS 25/25.** 19 ca engine và 6 ca tích hợp. Có kiểm click khi shop vừa đổi, phân phối, bảo toàn bể và lỗi tài nguyên. |
| `npm run check` | **PASS.** Typecheck app/Worker và build. ESLint 0 lỗi, 2 cảnh báo không dùng biến/hàm đã có trong `build-set19-provisional.mjs`. |
| Chrome desktop/mobile | **PASS.** Vào từ navigation và comp, thử cả năm bài, mua/di chuyển/kéo thả/bán, phím tắt, timeout, tái lập Daily, reload history và rút hết Ahri trong lobby tùy chỉnh. Reaction khó giấu gợi ý. Tạo được âm phản hồi, chưa kiểm nghe trên máy thật. Chrome headless hiện thông báo khi fullscreen không khả dụng. |
| Stress | **PASS.** 495 refresh engine với bot định thời, 10.000 tick rảnh chia sẻ trạng thái bất biến. Chrome giả lập CPU chậm 4× xử lý 120 roll trong khoảng 80 ms trên máy kiểm. Sau 21 lượt start/finish, không còn timer đang chạy, lịch sử tối đa 20, mức heap sau GC tăng khoảng 0,20 MB so với mốc sau lượt 6. Số này chỉ mô tả phép đo cục bộ. |
| Hồi quy Vite | **PASS.** 20 route desktop, 15 route mobile và 6 tương tác cũ, gồm lọc/sắp xếp đội hình, builder, tools và tra kỳ thủ mẫu. Không thấy lỗi console/network hoặc tràn ngang trong lượt kiểm. |
| Vite và Worker+D1 local | **PASS 39/39.** Route VI/EN, locale JA noindex, canonical sạch khi có query preset, sitemap, JS/CSS lazy và các API đọc giữ hành vi baseline. |
| `npm run verify-set` | **FAIL như baseline.** 20 assertion đạt, lệnh gốc thoát mã 1 với `EBUSY` khi xóa SQLite đang mở trên Windows. Chẩn đoán trên bản sao đóng DB trước cleanup trả exit 0. Hai cảnh báo ID item giữ nguyên. |
| `npm run validate-set19` | **PASS chạy lệnh.** Wiki bao phủ 60/94 tướng, 47/47 tộc/hệ và báo 10 khác biệt, khớp lần kiểm baseline. |

## Phạm vi thay đổi

- Tích hợp qua [App](../../../src/App.tsx), [Navbar](../../../src/components/Navbar.tsx), [chi tiết comp](../../../src/components/details/CompDetailPage.tsx), [route](../../../src/lib/seo/site-routes.ts), [SSR](../../../src/lib/seo/page-seo.ts), [SEO copy](../../../src/lib/seo/seo-copy.ts) và [preset URL](../../../src/lib/seo/roll-academy-link.ts).
- Roster và logic mới trong [adapter](../../../src/data/roll-academy.ts), [engine](../../../src/lib/roll-academy/) và [giao diện](../../../src/components/roll-academy/).
- Lệnh test ở [package.json](../../../package.json), cùng [test engine](../../../scripts/test-roll-academy.ts) và [test tích hợp](../../../scripts/test-roll-academy-integration.ts). Tài liệu V1 nằm trong thư mục này. `git show --stat HEAD` trên nhánh bàn giao liệt kê từng tệp trong checkpoint.

## Monte Carlo

40.000 lượt rút ô đầu tại cấp 8, mỗi trạng thái 8.000 seed. Tier 4 quan sát 29,78%, cấu hình 30%. Tỷ lệ của một tướng mẫu trong số lượt đã rút tier 4 được so với trọng số số copy thực:

| Bể | Quan sát | Kỳ vọng |
| --- | ---: | ---: |
| Đầy | 12,93% | 12,50% |
| Bị lấy bớt | 5,12% | 4,11% |
| Một đối thủ tranh | 10,79% | 10,20% |
| Hai đối thủ tranh | 8,52% | 7,61% |
| Hết bản sao | 0% | 0% |

Test cũng đối chiếu từng ID trong fixture với trọng số còn lại và kiểm conservation. Tỷ lệ trên kiểm mô hình, chưa phải số đo từ Riot ranked. [Monte Carlo test](../../../scripts/test-roll-academy.ts)

## Chạy local

```powershell
npm ci
npm run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

Mở [Roll Academy local](http://127.0.0.1:5174/roll-academy). Chọn **Công cụ → Luyện roll** hoặc mở chi tiết comp và bấm **Luyện roll đội hình này**.

| Bài | Cách thử |
| --- | --- |
| Roll Down | Chọn cấp 8, ngân sách, 45 giây và hai mục tiêu. Roll, mua, di chuyển giữa sân/bench, thử khóa và xem báo cáo. |
| Tranh bài | Chọn 0 rồi 1 hoặc 2 đối thủ với cùng seed. So số copy đối thủ và offer sau lượt. |
| Phản xạ | Chọn đích, đợi shop tự đổi. So bài độ khó Khó và bài có gợi ý cho người mới. |
| Reroll 3 sao | Chọn một tướng, cấp phù hợp và số copy khởi đầu. Theo dõi ghép sao và bench. |
| Thử thách ngày | Bắt đầu, xem seed, kết thúc và bấm luyện lại. Shop mở đầu phải giống nhau trong cùng ngày/version. |

Phím mặc định D roll, E bán theo ô rê/chọn, F mua XP. Có thể đổi trong **Phím tắt và âm thanh**. Tiêu chí so sánh và giới hạn V1 nằm trong [luật](SIMULATION_RULES.md) và [giới hạn](KNOWN_LIMITATIONS.md).

## Roll Academy V2 Preview · 30/11/2026

Nhánh `feature/roll-academy`. Baseline V1 `b9b2ddb`, checkpoint triển khai V2 `7792c05`. [Mở local](http://127.0.0.1:5174/roll-academy)

| Task | Trạng thái và bằng chứng |
| --- | --- |
| RA-013 · Audit và tham chiếu | **PASS.** Baseline 25/25 test. Đã chụp lobby và gameplay V1 ở 1920×1080 và 1366×768. Nguồn gameplay, phím và giới hạn đối chiếu client ghi trong [nghiên cứu V2](V2_RESEARCH.md). |
| RA-014 · Immersive shell | **PASS trên Chrome 158 có giao diện.** Xác nhận `document.fullscreenElement` là shell, thoát rồi vào lại giữ vàng và shop. Khi yêu cầu fullscreen bị từ chối, shell dùng toàn tab. ESC mở menu, bài có giờ vẫn đếm, luyện tự do vô hạn tạm dừng. Restart giữ seed và mở shop giống lần đầu. |
| RA-015 · Sân đấu | **PASS.** 4 hàng so le, 28 tâm ô nhận hit và góc bị cắt không nhận hit của ô đó. Ô ngoài sân người chơi chỉ trang trí. Nền nguyên bản WebP 62,6 kB. |
| RA-016 · Bench và input | **PASS.** Kéo qua cả 9 ô chờ, kéo từ bench lên sân, thu về, hoán đổi, thả sai vị trí, W/E/D/F, vùng bán, bench đầy và mua ghép khi bench đầy. Giao dịch kéo đã cũ không di chuyển hay bán quân vừa nâng sao. |
| RA-017 · Asset registry | **PASS pipeline, BLOCKED art.** Importer chạy fixture dry run và cache được kiểm thử cho lỗi tải. Splash, square, board và portrait có 0/62 đã xác minh cho từng loại. Trait 0/47, item 0/145. Set 19.1 ở mức Preview với các token minh họa. [Nguồn và lệnh nhập](V2_RESEARCH.md) |
| RA-018 · HUD và shop | **PASS.** Năm vị trí luôn giữ kích thước trong chuỗi roll. Có màu giá, tộc/hệ, trạng thái mua, XP, odds, khóa, stage, timer và lobby 8 người. Hard Mode giữ quy tắc ẩn highlight. |
| RA-019 · Hiệu ứng | **PASS.** QA quan sát ghost, highlight, vàng, mua, bán, phản hồi hai/ba sao. Reduced Motion được bật qua giả lập media của trình duyệt để kiểm tra. |
| RA-020 · Âm thanh | **PASS Web Audio và tùy chọn.** Chrome chạy oscillator với AudioContext `running`; kiểm âm lượng tổng, SFX, mute. **MANUAL VERIFICATION REQUIRED** cho mức âm và chất lượng nghe trên thiết bị. |
| RA-021 · Scouting | **PASS.** Bàn bot và bench chỉ đọc, có thể quay lại bàn mình, đồng hồ vẫn chạy. Bể đầy đủ xuất hiện trong báo cáo. Menu luyện tự do giữ số bản khả dụng của tướng mục tiêu từ V1. HP và vị trí bot được mô phỏng. |
| RA-022 · Scaling và FPS | **PASS phạm vi QA.** 1920×1080, 2560×1440 ở DPR 2, 1366×768, 1600×900, 1280×720, 1680×1050, 2560×1080 và touch 390×844. Kiểm thêm zoom Chrome 125% ở fullscreen, viewport CSS 1229×691, DPR 1,5625. |
| RA-023 · Gameplay và visual QA | **PASS phạm vi Preview.** Bài 60 vàng/cấp 8, roll liên tiếp, mua, XP, kéo, bán, ghép 2/3 sao, scouting, kết thúc và đối chiếu conservation cho cả 62 dòng bể. Đã kiểm kích thước của 24 ảnh desktop và giải mã toàn bộ video gameplay 37,5 giây, 1280×720. |
| RA-024 · Regression và bàn giao | **PASS Preview.** 28/28 test Academy và 13/13 kiểm tra Chrome. Typecheck/lint/build thành công, với hai cảnh báo lint từ baseline. Smoke test trên Chrome cho Công cụ, Team Builder, Dữ liệu, Academy VI và EN. `verify-set` vượt 20 assertion rồi gặp lỗi dọn SQLite `EBUSY` giống baseline. |

### Đo trên trình duyệt

Lấy 323 khoảng `requestAnimationFrame` trong lượt đo khoảng 2,5 giây tại 1920×1080/Medium, có chín lần roll rồi chờ ngắn. Chrome 158 trên Windows ở 144 Hz dùng ANGLE/D3D11 trên Intel UHD. Máy cũng có RTX 2050. Lượt bàn giao đạt **128,6 FPS trung bình**, **7,0 ms p50**, **13,8 ms p95** và **38,8 ms ở mẫu chậm nhất**.

### Chạy lại

Mở trang local, chọn Roll Down, cấp 8, 60 vàng và bấm Bắt đầu luyện. D đổi shop, F mua XP, W đưa quân đang rê/chọn lên hoặc thu về, E bán. Kéo tới một ô sân, ô chờ hoặc vùng Bán. Dùng danh sách lobby để xem bàn bot, sau đó mở menu để xem báo cáo.

Để chạy suite Chrome, dùng một profile kiểm thử riêng và mở Chrome có giao diện với `--remote-debugging-port=PORT`, `--disable-backgrounding-occluded-windows` và `--disable-features=CalculateNativeWinOcclusion`. Đặt `ROLL_ACADEMY_CDP_PORT` theo cổng và gọi `node scripts/test-roll-academy-browser.mjs` từ thư mục repo. Có thể đặt `ROLL_ACADEMY_ORIGIN` nếu Vite chạy cổng khác. Suite lưu ảnh trong `.cache/roll-academy-v2-qa/`, cạnh `QA_INDEX.md`, video và log của lượt bàn giao.
