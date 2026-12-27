# Quy tắc làm việc

Áp dụng cho cả người và AI agent.

## Nhánh

- Không commit thẳng vào `main`. Mỗi tính năng hoặc bản sửa có nhánh riêng, tách từ `main` mới nhất.
- Tên nhánh bằng tiếng Anh, chữ thường, nối bằng dấu gạch ngang: `<type>/<short-description>`.
- Tính năng có đặc tả Spec Kit thì thêm số của đặc tả: `feat/001-auth`.

| Loại       | Dùng khi                              | Ví dụ                          |
| ---------- | ------------------------------------- | ------------------------------ |
| `feat`     | Thêm tính năng                        | `feat/001-auth`                |
| `fix`      | Sửa lỗi                               | `fix/duplicate-invoice`        |
| `refactor` | Đổi cấu trúc code, giữ nguyên hành vi | `refactor/billing-service`     |
| `docs`     | Chỉ sửa tài liệu                      | `docs/contribution-guidelines` |
| `test`     | Chỉ thêm hoặc sửa test                | `test/settlement-cases`        |
| `chore`    | Cấu hình, công cụ, thư viện           | `chore/upgrade-next`           |

## Commit

Theo [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), viết bằng tiếng Anh:

```
<type>(<scope>): <description>

<body: why the change is needed>
```

- `type` lấy từ bảng trên, thêm `perf`, `build`, `ci`, `style`, `revert` khi cần.
- `scope` là module, có thể bỏ trống: `auth`, `rooms`, `tenants`, `contracts`, `meters`, `billing`, `payments`, `assistant`, `db`, `migration`.
- Mô tả dùng thể mệnh lệnh, chữ thường, không có dấu chấm cuối, cả dòng đầu tối đa 72 ký tự.
- Thay đổi không tương thích thì thêm `!` sau type và ghi `BREAKING CHANGE:` ở cuối.

Mỗi commit chỉ chứa **một thay đổi có ý nghĩa**, đủ nhỏ để đọc và hoàn tác riêng. Không trộn các loại: schema, nghiệp vụ, giao diện, tài liệu và nâng cấp thư viện là các commit khác nhau. Test đi cùng code mà nó kiểm tra.

```
feat(db): add invoices table with unique period constraint
feat(billing): calculate electricity cost from tariff
fix(payments): prevent lost update on concurrent payments
```

## Pull request

- Mọi thay đổi vào `main` đều qua pull request, mỗi PR một tính năng hoặc một bản sửa.
- Tiêu đề theo định dạng commit, bằng tiếng Anh. Mô tả gồm: thay đổi gì, vì sao, đã kiểm tra thế nào.
- `npm run check` phải qua trước khi mở PR.
- Chủ dự án duyệt và merge. AI agent không tự merge.
