# Xây web thống kê Đấu Trường Chân Lý bằng Riot API và Cloudflare Workers

> Bản nháp để đăng Viblo (và dịch sang Dev.to). Tag gợi ý: `cloudflare`, `react`, `typescript`, `seo`, `game`.

Mình chơi Đấu Trường Chân Lý (TFT) khá lâu và luôn thấy thiếu một trang thống kê viết cho người Việt: tier list bằng tiếng Việt, đúng tên tướng và tộc hệ trong client VN, và số liệu lấy từ trận xếp hạng thật chứ không phải ý kiến cá nhân. Nên mình tự làm [MetaTFT.cc](https://metatft.cc). Bài này ghi lại kiến trúc và vài bài học khi làm web dữ liệu game chạy gần như miễn phí trên Cloudflare.

## Kiến trúc tổng quan

- **Frontend:** React 19 + Vite, một SPA chia chunk theo trang và theo ngôn ngữ.
- **Backend:** một Cloudflare Worker viết bằng Hono, vừa phục vụ API vừa render HTML cho SEO.
- **Dữ liệu:** Cloudflare D1 (SQLite) lưu trận đấu, người chơi và các bài viết tự động.
- **Nguồn:** Riot Games API (match, league, account) và dữ liệu game công khai của Riot cho tướng, trang bị, tộc hệ.

Mọi thứ nằm trong một repo, một lệnh deploy.

## 1. Đồng bộ dữ liệu bằng cron 15 phút

Riot API giới hạn số request theo key, nên không thể để người dùng gọi thẳng. Worker có một cron chạy mỗi 15 phút:

1. Lấy danh sách người chơi Thách Đấu / Đại Cao Thủ theo server.
2. Lấy các trận mới của họ, bỏ trận đã có.
3. Ghi người chơi, đội hình, trang bị, lõi vào D1.

Mỗi tick chỉ được tiêu một số request cố định, đủ an toàn dưới giới hạn của key. Endpoint đồng bộ công khai bị đóng hẳn: chỉ cron mới được tiêu key, crawler hay người lạ không thể làm cạn rate limit.

## 2. Gom đội hình bằng clustering

Một trận TFT có 8 bảng đội hình, mỗi bảng 8–10 tướng. Gần như không có hai bảng giống hệt nhau, nên phải gom chúng thành "đội hình" có nghĩa. Cách mình làm:

1. Mỗi đội hình mẫu có một "chữ ký": trọng số cho từng tướng (tướng chủ lực nặng hơn) và các tộc hệ kích hoạt.
2. Mỗi bảng trong trận được chấm điểm giống nhau với từng chữ ký: cộng điểm cho tướng trùng, thêm điểm nếu tướng chủ lực cầm đủ đồ hoặc lên 3 sao, cộng điểm cho tộc hệ trùng. Bảng trùng ít hơn 3 tướng thì bỏ qua chữ ký đó.
3. Điểm vượt ngưỡng thì bảng thuộc đội hình đó. Không khớp đội hình nào thì tạo cụm mới, đặt theo tộc hệ mạnh nhất và tướng chủ lực (tướng cầm nhiều đồ, nhiều sao, giá cao nhất).

Từ mỗi cụm tính hạng trung bình, tỉ lệ top 4, tỉ lệ thắng, đồ chuẩn cho tướng chủ lực và lõi nâng cấp hay chọn.

Bài học: hạng trung bình rất nhiễu khi đội hình có ít trận. Đội hình chưa đủ dữ liệu được đánh dấu và luôn xếp sau các đội hình đã đủ tin cậy, dù con số thô có đẹp đến đâu.

## 3. SEO cho một SPA mà không cần framework SSR

SPA thuần thì Google vẫn render được, nhưng chậm và không chắc. Mình không chuyển sang Next.js mà làm cách đơn giản hơn:

- Worker nhận request, lấy `index.html` đã build, rồi **chèn** vào đó `<title>`, meta description, canonical, hreflang, JSON-LD và một khối HTML nội dung thật (danh sách đội hình, bảng ghép đồ, thông tin tướng…).
- Trình duyệt tải JS như bình thường và thay khối đó bằng giao diện React.
- Một hàm `parseSitePath` / `buildSitePath` dùng chung cho Worker, dev server và trình duyệt, nên URL ở ba nơi luôn khớp nhau.

Thêm mấy chi tiết nhỏ mà hiệu quả:

- Đường dẫn cũ hoặc sai dạng (`/units/ahri`, `/bang-xep-hang`) trả **301** về URL chuẩn thay vì 404.
- Tướng và lõi bị loại khi sang mùa mới thì 301 về trang danh sách, để giữ lại link từ nơi khác.
- HTML đã render được cache ở edge, khoá theo build hiện tại, nên deploy xong không bao giờ phục vụ HTML trỏ vào file JS đã bị xoá.
- Sitemap tách theo ngôn ngữ, `lastmod` lấy theo lần đồng bộ trận gần nhất.

## 4. Chín ngôn ngữ mà bundle vẫn nhẹ

Tên tướng, trang bị, tộc hệ lấy từ dữ liệu bản địa hoá của Riot cho từng ngôn ngữ. Mỗi ngôn ngữ là một chunk riêng, chỉ tải khi cần. Dữ liệu của mùa đang thử nghiệm trên PBE cũng là chunk riêng, nên người vào trang chính không phải tải thêm khoảng 0,75 MB JS.

## 5. Chi phí

Phần lớn chạy trong gói miễn phí của Cloudflare Workers và D1. Giới hạn thật sự không phải tiền mà là số request Riot API cho phép, nên mọi thứ được thiết kế quanh việc tiêu key thật tiết kiệm và cache ở edge thật nhiều.

## Kết

Nếu bạn chơi ĐTCL, cứ thử [MetaTFT.cc](https://metatft.cc) và góp ý giúp mình. Nếu bạn định làm web dữ liệu từ API của một hãng game, mấy điều mình rút ra:

1. Đừng bao giờ để client tiêu API key.
2. Chèn SEO vào HTML ở edge là đủ tốt, không cần đổi framework.
3. Gom dữ liệu thô thành thứ người chơi hiểu được mới là phần khó nhất.

*MetaTFT.cc không do Riot Games chứng thực.*
