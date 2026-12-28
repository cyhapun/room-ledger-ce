/** What the owner should know about an imported record, in Vietnamese. */
export const ISSUES = {
  duplicate_room: "Trùng số phòng, đã thêm hậu tố để phân biệt",
  duplicate_national_id: "Trùng số CCCD với khách khác",
  status_of_tenant:
    "Trạng thái thuê của khách không khớp với hợp đồng. App mới tính theo hợp đồng",
  unknown_room: "Không tìm thấy phòng, đã gắn vào phòng tạm",
  unknown_tenant: "Không tìm thấy khách thuê của hợp đồng",
  invalid_dates: "Ngày của hợp đồng thiếu hoặc không hợp lệ",
  replaced_contract:
    "Hợp đồng không có ngày kết thúc nhưng phòng đã có hợp đồng mới hơn. Đã lấy ngày bắt đầu của hợp đồng mới làm ngày kết thúc",
  repeated_contract:
    "Hợp đồng bị lưu hai lần. Đã giữ bản tạo sau cùng và bỏ bản này",
  overlapping_contract: "Trùng thời gian với hợp đồng khác của cùng phòng",
  rebuilt_contract:
    "Hợp đồng đã bị xóa ở app cũ, được dựng lại từ hóa đơn để không mất hóa đơn",
  invalid_reading: "Chỉ số điện thiếu hoặc giảm so với chỉ số cũ",
  duplicate_reading: "Phòng có nhiều lần ghi điện trong cùng tháng",
  repeated_reading:
    "Chỉ số điện bị lưu hai lần trong tháng. Đã bỏ lần thừa này",
  reading_without_contract: "Chỉ số điện không thuộc hợp đồng nào",
  reading_without_invoice: "Đã ghi chỉ số điện nhưng chưa có hóa đơn",
  rebuilt_reading:
    "Lần ghi điện của hóa đơn đã bị xóa, được dựng lại từ hóa đơn",
  reading_differs: "Chỉ số trên hóa đơn khác lần ghi điện của tháng đó",
  price_of_room:
    "Giá điện lần ghi cuối của phòng khác giá chung, đã tạo giá riêng cho phòng",
  status_of_room:
    "Trạng thái phòng ở app cũ không khớp với hợp đồng. App mới tính theo hợp đồng",
  meter_differs:
    "Chỉ số hiện tại của phòng ở app cũ khác lần ghi cuối cùng của hợp đồng",
  invalid_period: "Tháng của hóa đơn hoặc chỉ số điện không hợp lệ",
  duplicate_invoice: "Có nhiều hóa đơn cho cùng hợp đồng và tháng",
  repeated_invoice:
    "Hóa đơn bị tạo hai lần trong tháng. Bản trước chưa thu tiền nên đã hủy, bản sau cùng là bản đúng",
  total_differs: "Tổng tiền đã lưu khác tổng các khoản",
  settlement_overwrote_rent:
    "Hóa đơn thanh lý đã ghi đè hóa đơn tiền phòng đã thu",
  overpaid: "Số tiền đã thu lớn hơn tổng hóa đơn",
  payments_differ: "Tổng các lần thu khác số đã trả ghi trên hóa đơn",
  paid_without_record:
    "Hóa đơn đánh dấu đã trả nhưng không có lần thu nào, đã thêm một lần thu",
  status_differs: "Trạng thái hóa đơn không khớp với số tiền đã thu",
  payment_without_invoice: "Lần thu không thuộc hóa đơn nào",
  invalid_amount: "Số tiền của lần thu không hợp lệ",
  unknown_role: "Vai trò không hợp lệ, đã chuyển thành chỉ xem",
  duplicate_account: "Tên đăng nhập đã tồn tại, không nhập tài khoản này",
  default_password:
    "Tài khoản còn dùng mật khẩu mặc định, đã nhập nhưng chưa đăng nhập được",
  unusable_password:
    "Mật khẩu lưu sai định dạng, tài khoản chưa đăng nhập được",
  missing_room_number: "Phòng không có số phòng",
  missing_name: "Khách thuê không có tên",
  usage_differs: "Số kWh đã lưu khác hiệu hai chỉ số",
} as const;

export type Issue = {
  code: keyof typeof ISSUES;
  collection: string;
  legacyId: string;
  room?: string;
  period?: string;
  detail?: string;
};

/**
 * The fields that may differ from the legacy app because of an issue. Any
 * other difference on the same record is a mistake in the import.
 */
export const EXPLAINED_FIELDS: Partial<Record<Issue["code"], string[]>> = {
  duplicate_room: ["number"],
  invalid_dates: ["startDate", "endedOn", "plannedEndDate", "active"],
  // The legacy app shows the contract of a deleted room as ended.
  unknown_room: ["active"],
  replaced_contract: ["endedOn"],
  // Only the verbatim copy is kept.
  repeated_contract: ["record"],
  repeated_reading: ["record"],
  invalid_reading: ["previousIndex", "currentIndex", "usage"],
  invalid_period: ["period"],
  payments_differ: ["paid", "remaining", "status"],
  paid_without_record: ["paid", "remaining"],
  status_differs: ["status"],
  payment_without_invoice: ["record"],
  invalid_amount: ["record"],
  missing_room_number: ["number"],
  missing_name: ["fullName"],
  usage_differs: ["usage"],
};
