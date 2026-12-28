import { sql } from "drizzle-orm";
import { BusinessRuleError } from "./errors";

// PostgreSQL replaces xmin on each update. Use it only across a form's lifetime.
// This detects edits to encrypted fields without sending their values to the client.
export const rowVersion = sql<string>`xmin::text`;

export function checkVersion(
  current: string | null,
  expected: string | null | undefined,
) {
  if (expected !== undefined && current !== expected) {
    throw new BusinessRuleError(
      "Thông tin đã thay đổi. Hãy tải lại trang và kiểm tra trước khi lưu.",
    );
  }
}
