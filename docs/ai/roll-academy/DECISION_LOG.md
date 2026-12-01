# Quyết định Roll Academy

| ID | Quyết định | Bằng chứng và hệ quả |
| --- | --- | --- |
| RA-001 | Dùng luật thử nghiệm có version cho Set 19 19.1. | Riot đã công bố cơ chế. Toàn bộ luật 19.1 còn chờ xác minh. [Nghiên cứu](RESEARCH.md) |
| RA-002 | Chiếu roster thường từ dataset hiện có và dùng tên tướng. | 62 tướng đủ điều kiện. Path ảnh snapshot có TFT14–18 hoặc nguồn skin chung. CommunityDragon PBE đã đọc chưa có Set 19. [Adapter](../../../src/data/roll-academy.ts) |
| RA-003–005 | Bể chung, seed và elapsed đi qua engine. | Dùng để bảo toàn copy và tái lập hành động người chơi, đối thủ. [Engine](../../../src/lib/roll-academy/engine.ts) |
| RA-006–009 | Luyện trong trình duyệt, giao diện MetaTFT, tách mất cơ hội và RNG. | Giữ phản hồi nhanh và giới hạn thông tin khi đang luyện. [Đặc tả](PRODUCT_SPEC.md) |
| RA-010 | Dùng route shared, lazy page, preset từ comp và canonical sạch. | Giữ deep link locale, reload và luồng hiện có. [Kiến trúc](ARCHITECTURE.md) |
| RA-011 | Dùng `node:test` và esbuild. | Dùng công cụ đã có cho fixture định lượng và nghiệp vụ. [Test plan](TEST_PLAN.md) |
| RA-012 | Một nhánh local cho release candidate. | Xem kết quả theo task và rủi ro trước bước phát hành. [Tiến độ](PROGRESS.md) |
