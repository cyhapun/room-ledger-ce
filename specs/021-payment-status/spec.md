# Feature Specification: Payment Status of Each Contract

**Feature Branch**: `feat/021-payment-status`
**Created**: 2026-12-28
**Status**: Done
**Input**: "Drop the 'Còn nợ' column of the contracts. The status should read as in the old app: not due yet, due soon, due, overdue, unpaid. Do not show 'Còn hiệu lực', since every contract in the list is active."

## User Scenarios & Testing

### User Story 1 - Read one status per contract (Priority: P1)

The first line that applies is shown:

| Status                  | When                                             |
| ----------------------- | ------------------------------------------------ |
| Chưa đóng tháng trước   | an invoice of an earlier month is not fully paid |
| Chưa đóng, Chưa đóng đủ | the invoice of this month is not paid, or partly |
| Phải trả khách          | money has to be given back                       |
| Quá kỳ hạn              | the due day has passed and there is no invoice   |
| Đã đến kỳ hạn           | the due day is today and there is no invoice     |
| Sắp đến kỳ hạn          | the next due day is at most 3 days away          |
| Đã đóng                 | the invoice of this month is paid                |
| Chưa đến kỳ hạn         | everything else                                  |

## Requirements

- **FR-001**: A debt of an earlier month MUST show even when this month is paid. The old app hid it.
- **FR-002**: The status is calculated when the page is shown. It MUST NOT be stored.

## Assumptions

- An ended contract shows "Đã kết thúc", unless money is still open on either side.
- 3 days is what the calendar on the first page already uses. The old app used 2 in this list.
