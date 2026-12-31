import type { AgentResult, Target } from "./llm";

export function privateContactReply(
  text: string,
  targets: Target[],
): AgentResult | undefined {
  const normalized = text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("đ", "d");
  if (
    !/\b(?:cccd|cmnd|can cuoc|chung minh nhan dan|so dien thoai|sdt|dien thoai|dia chi|thuong tru|giay to tuy than)\b/.test(
      normalized,
    )
  )
    return;
  const aliases = new Set(text.match(/@ref_\d{1,2}_\d{1,2}(?!\d)/g));
  const ids = new Set(
    targets.flatMap(({ alias, kind, entityId }) =>
      kind === "tenant" && entityId && aliases.has(alias) ? [entityId] : [],
    ),
  );
  const id = ids.size === 1 ? [...ids][0] : undefined;
  return {
    localContact: true,
    contactTenantId: id,
    answer: id
      ? "Mở hồ sơ khách để xem CCCD và số điện thoại theo quyền của bạn. Hồ sơ hiện chưa có trường địa chỉ."
      : "Chọn một khách bằng @ để mở giấy tờ và thông tin liên hệ.",
  };
}
