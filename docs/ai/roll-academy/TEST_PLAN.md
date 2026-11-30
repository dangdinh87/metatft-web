# Kiểm thử Roll Academy

Chạy `npm run test:roll-academy`, `npm run check` và `npm run verify-set`. Runner mới dùng Node test và esbuild có sẵn. Dùng fixture cục bộ và khởi động Vite trên loopback với service keys rỗng. Kết quả ghi trong [tiến độ](PROGRESS.md).

| Ca bắt buộc | Kỳ vọng |
| --- | --- |
| Bể chung | Mỗi ID có tổng copy nhất quán giữa available, sân, bench và shop. Không âm, sai set hoặc hiện tướng đã hết copy. |
| Shop và thao tác | Roll trả lại copy chưa mua rồi lấy mẫu theo odds và số copy. Mua, bán, nâng hai/ba sao và đổi ô bảo toàn copy. Bench đầy xử lý mua có thể ghép. Từ chối mua khi thiếu vàng hoặc ô. |
| Đối thủ | Bảy đối thủ có tài nguyên và mục tiêu. Mua, giữ, bán thay đổi bể. Tác động xuất hiện khi người chơi roll lại. |
| Seed và timer | Cùng luật, seed và thao tác có timestamp tái tạo phiên. Timer dừng ở deadline. Thao tác liên tục và lượt đối thủ trùng thời điểm có thứ tự nhất quán. |
| Điểm | Tách bỏ qua, lỡ cơ hội có thể mua, lỗi tiền/bench, may rủi và tranh bài. Mục tiêu chưa xuất hiện không trừ điểm mua đúng. |
| Monte Carlo | Kiểm odds theo tier, tỷ lệ từng tướng theo số copy, và tướng đích khi bể đầy, bị lấy bớt, 1 đối thủ, 2 đối thủ hoặc hết copy. |
| Route và data | URL VI/EN, link comp, query invalid, version, đổi set, SSR title/canonical/hreflang, sitemap, `/tools` và detail cũ. |
| UI | Desktop và mobile. Vào từ nav/comp, bắt đầu, mua, kéo/thả hoặc chọn ô, roll, đổi phím, lock, hết giờ, báo cáo và reload history. Kiểm ẩn thông tin trong lobby thực tế. |
| Hiệu năng | Kiểm chuỗi roll lớn và nhiều lần bắt đầu/kết thúc. Kiểm cleanup timer, sự kiện và giới hạn lịch sử. Đo trên trình duyệt khi có thể. |

Kiểm regression route, SSR, chuyển set, comp và tools theo [hướng dẫn cutover](../../set-cutover-runbook.md) và bảng trên. Worker giả lập dùng D1 local. Kiểm Riot ranked hoặc thiết bị thật cần môi trường tương ứng.
