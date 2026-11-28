# Checklist chất lượng kế hoạch yêu cầu — Backend Foundation

**Mục đích** — Rà yêu cầu và cách chuyển chúng sang thiết kế, nhiệm vụ và tiêu chí nghiệm thu.
**Ngày tạo** — 28/11/2026 · **Tính năng** — [BF-01](../spec.md)

Checklist dành cho người review BF-02. Đánh dấu khi người review xác nhận mục đã đạt về chất lượng yêu cầu. Bằng chứng vận hành có báo cáo riêng.

## Phạm vi và tính nhất quán

- [ ] CHK001 — 16 bảng và 38 route có được phân biệt thành phạm vi nền tảng, phạm vi nghiệp vụ và mức bao phủ ca đại diện? [Tính rõ, BF-FR-02/04, Spec]
- [ ] CHK002 — Bảng routing và các quy ước lỗi/header có dẫn về nguồn chuẩn và mô tả rõ điểm chuyển trách nhiệm ở Web/Expo? [Tính nhất quán, BF-FR-04/05/06, Spec]
- [ ] CHK003 — Quyền sở hữu và mốc đối chiếu thay đổi dùng chung có được định nghĩa đủ để chuẩn bị bàn giao? [Phụ thuộc, OPEN-04, Spec]
- [ ] CHK004 — Trạng thái đã khai báo, mock, handler hoạt động và đã tích hợp có điều kiện phân biệt rõ? [Tính rõ, BF-FR-06/07, Spec]

## Bảo mật và ca ngoại lệ

- [ ] CHK005 — Yêu cầu nêu rõ vị trí lưu và đầu ra nào không được chứa bí mật? [Độ đầy đủ, BF-SR-01, Spec]
- [ ] CHK006 — Ranh giới JWT, quyền theo tài nguyên, trực tiếp qua Data API và quyền DB nội bộ có tiêu chí cho cả cho phép và từ chối? [Bao phủ, BF-SR-02/03, Spec]
- [ ] CHK007 — Yêu cầu cô lập danh tính có điều kiện đo được với ngữ cảnh thiếu/sai và kết nối dùng lại sau commit/rollback? [Khả năng đo, BF-SR-04, BF-AC-04, Spec]
- [ ] CHK008 — Yêu cầu Storage phân biệt hết hạn phiên nghiệp vụ, quyền đối tượng, tệp đến muộn và cache link cũ? [Trường hợp biên, BF-SR-05, BF-AC-06, Spec]
- [ ] CHK009 — Yêu cầu đăng xuất phân biệt phiên cục bộ, thu hồi refresh token và hạn access token, gồm tình huống mất mạng? [Ca ngoại lệ, OPEN-03, BF-FR-03, Spec]

## Nghiệm thu và phụ thuộc

- [ ] CHK010 — Tạo lại và khôi phục có được mô tả bằng hai kết quả có thể kiểm chứng riêng? [Khả năng đo, BF-AC-01, Spec]
- [ ] CHK011 — Yêu cầu bằng chứng phân biệt local, Supabase thật, Web/Android và bản dựng/ca thực chạy iOS? [Độ đầy đủ, BF-FR-07, BF-AC-03/07/08, Spec]
- [ ] CHK012 — Mỗi BF-FR/BF-SR và BF-AC có đường dẫn tới công việc, ca kiểm chứng và điều kiện kiểm tương ứng? [Truy vết, BF-AC-08, Spec]

## Ghi chú

Checklist chuẩn `requirements.md` theo dõi chất lượng đặc tả. Checklist này theo dõi chất lượng ở mốc review BF-02 và để người review đánh dấu. [Plan](../plan.md) · [Tasks](../tasks.md)
