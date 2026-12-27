# Tech stack

Chốt ngày 28/12/2026. Các phiên bản dưới đây đã được cài chung và build thử thành công với TypeScript 7 và Node 26. Đăng nhập, database và AI mới chỉ thử ở mức biên dịch, chưa kết nối dịch vụ thật.

| Lớp              | Lựa chọn                               | Phiên bản       | Trạng thái                   |
| ---------------- | -------------------------------------- | --------------- | ---------------------------- |
| Runtime          | Node.js LTS                            | 26.x            | Đã có                        |
| Ngôn ngữ         | TypeScript, chế độ strict              | 7.1.2           | Đã có                        |
| Web              | Next.js App Router, React              | 16.5.3, 19.3.1  | Đã có                        |
| Giao diện        | Tailwind CSS                           | 4.3.5           | Đã có                        |
| Lint, format     | Biome                                  | 2.6.12          | Đã có                        |
| Unit test        | Vitest                                 | 5.1.2           | Đã có                        |
| Quy trình        | Spec Kit                               | 1.5.1           | Đã có                        |
| Component        | shadcn/ui                              | 4.24.1          | Thêm ở màn hình đầu tiên     |
| Kiểm tra dữ liệu | Zod                                    | 4.6.7           | Thêm ở `001-auth`            |
| Database         | PostgreSQL trên Neon, Singapore        |                 | Thêm ở `001-auth`            |
| ORM, migration   | Drizzle ORM, drizzle-kit               | 0.45.4, 0.31.11 | Thêm ở `001-auth`            |
| Đăng nhập        | Better Auth                            | 1.7.32          | Thêm ở `001-auth`            |
| Test giao diện   | Playwright                             | 1.66.1          | Thêm ở `001-auth`            |
| Chatbot          | `@anthropic-ai/sdk`, `claude-opus-5-6` | 1.25.0          | Thêm ở `010-assistant-query` |
| Hosting          | Vercel, Singapore                      |                 | Thêm khi triển khai          |

Thư viện chỉ được cài khi có tính năng dùng tới, để không lặp lại tình trạng khai báo mà không dùng của bản cũ.

## Lưu ý

- **npm** là trình quản lý gói duy nhất. Không thêm lockfile khác.
- **Next.js** phải từ 16.5.2 trở lên vì bản vá bảo mật tháng 12/2026.
- **Drizzle** dùng nhánh 0.45 ổn định. Chỉ lên 1.0 khi có bản chính thức.
- **drizzle-kit** kéo theo một bản esbuild cũ có cảnh báo mức trung bình trong `npm audit`. Đây là công cụ lúc phát triển, không nằm trong app chạy thật.
- **Vercel Hobby** chỉ cho mục đích phi thương mại. Khi chạy thật cho việc thu tiền trọ, dự trù gói Pro $20 mỗi tháng.

## Đã loại

| Lựa chọn        | Lý do                                                                 |
| --------------- | --------------------------------------------------------------------- |
| Rust            | Mạnh về hiệu năng, trong khi app chủ yếu là form và tính tiền         |
| Ruby on Rails   | Phù hợp loại app này, nhưng thêm một ngôn ngữ mới bên cạnh JavaScript |
| FastAPI + React | Hai ứng dụng và hai bộ kiểu dữ liệu phải bảo trì                      |
| MongoDB         | Dữ liệu là quan hệ, cần khóa ngoại, unique và transaction             |
