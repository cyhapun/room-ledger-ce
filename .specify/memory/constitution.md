# Hiến chương dự án Quản lý nhà trọ v2

> Bản nháp, chờ chủ dự án duyệt.

## Nguyên tắc cốt lõi

### I. Tiền chỉ được tính ở một nơi

Tiền PHẢI là số nguyên VND. Mọi phép tính tiền PHẢI nằm trong `src/domain/billing`, viết bằng hàm thuần không gọi database. Giao diện, bản in và chatbot KHÔNG được tự tính lại.

*Lý do: bản cũ tính tổng ở 4 nơi với quy tắc khác nhau.*

### II. Database chặn dữ liệu sai

Quy tắc nào biểu diễn được bằng khóa ngoại, `UNIQUE`, `CHECK` hoặc transaction thì PHẢI đặt ở database. Giá trị suy ra được, như "còn nợ" hay "phòng đang thuê", KHÔNG được lưu.

*Lý do: bản cũ có hóa đơn trùng, bản ghi mồ côi và mất lượt thu khi hai người cùng thao tác.*

### III. Không mất dữ liệu

Hóa đơn, phiếu thu, chỉ số điện và hợp đồng KHÔNG được xóa cứng; sửa sai bằng hủy hoặc bút toán đảo. Mọi document từ hệ thống cũ PHẢI được giữ nguyên bản và truy được từ bản ghi mới. Script chuyển dữ liệu chỉ được đọc database cũ.

### IV. Test trước với nghiệp vụ tiền


### V. AI đề xuất, con người xác nhận

Chatbot KHÔNG được tự ghi dữ liệu, chạy SQL hay xóa. Nó tạo bản nháp, người dùng xác nhận, rồi dùng chung service và chung quyền với giao diện.

### VI. Bảo vệ thông tin khách thuê

CCCD và số điện thoại PHẢI được mã hóa khi lưu và che mặc định khi hiển thị. Chúng KHÔNG được xuất hiện trong log, git, dữ liệu test hoặc nội dung gửi cho AI (số điện thoại chỉ gửi dạng che). Mọi thao tác ghi PHẢI kiểm tra quyền ở server.

### VII. Lỗi phải hiện ra

KHÔNG có `catch` rỗng. Thao tác thất bại PHẢI báo cho người dùng là thất bại.

### VIII. Đơn giản trước

Chỉ thêm thư viện, bảng hoặc lớp trừu tượng khi tính năng đang làm cần tới.

## Ràng buộc kỹ thuật

- Công nghệ theo `docs/TECH_STACK.md`. Thay đổi stack phải sửa file đó trong cùng pull request.
- `src/app` và `src/assistant` gọi `src/domain`; `src/domain` không gọi ngược lại.
- Thời điểm lưu UTC, hiển thị giờ Việt Nam. Kỳ thu có dạng `YYYY-MM`.
- Giao diện và thông báo bằng tiếng Việt. Tên trong code bằng tiếng Anh.

## Quy trình

1. Mỗi tính năng đi theo: specify, clarify, plan, tasks, analyze, implement, converge.
2. Chủ dự án duyệt đặc tả, thay đổi schema và pull request.
3. `npm run check` phải qua trước khi merge.
4. Quy tắc nghiệp vụ chưa rõ thì hỏi, không đoán.

## Quản trị

Hiến chương này đứng trên các thói quen khác của dự án. Sửa đổi cần chủ dự án duyệt và tăng phiên bản: MAJOR khi bỏ hoặc đổi nguyên tắc, MINOR khi thêm, PATCH khi làm rõ câu chữ.

**Phiên bản**: 0.1.0 (nháp) | **Phê duyệt**: chưa | **Sửa lần cuối**: 2026-12-28
