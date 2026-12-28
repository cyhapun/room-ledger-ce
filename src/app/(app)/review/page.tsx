import { ClipboardCheck, TriangleAlert } from "lucide-react";
import { FilterLinks } from "@/components/filter-links";
import { LinkButton } from "@/components/link-button";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import { formatPeriod } from "@/domain/billing/period";
import { listLegacyIssues } from "@/domain/legacy-review/service";
import { canWrite, requireUser } from "@/lib/auth/session";
import { checkIssues } from "./actions";
import { CheckButton } from "./check-button";

const FILTERS = [
  { value: "open", label: "Chưa kiểm tra" },
  { value: "done", label: "Đã kiểm tra" },
] as const;

const RECORDS: Record<string, string> = {
  rooms: "Phòng",
  tenants: "Khách thuê",
  contracts: "Hợp đồng",
  bills: "Hóa đơn",
  electric_readings: "Lần ghi điện",
  payments: "Lần thu tiền",
  accounts: "Tài khoản",
};

type Issue = Awaited<ReturnType<typeof listLegacyIssues>>[number];

function describe(issue: Issue): string {
  return [
    RECORDS[issue.collection] ?? issue.collection,
    issue.room && `phòng ${issue.room}`,
    issue.period && `tháng ${formatPeriod(issue.period)}`,
  ]
    .filter(Boolean)
    .join(" ");
}

export default async function ReviewPage({
  searchParams,
}: PageProps<"/review">) {
  const editable = canWrite(await requireUser());
  const { status } = await searchParams;
  const resolved = status === "done";
  const issues = await listLegacyIssues(getDatabase(), { resolved });
  const groups = Map.groupBy(issues, (issue) => issue.title);

  return (
    <>
      <PageHeader
        icon={ClipboardCheck}
        title="Kiểm tra dữ liệu cũ"
        description="Các chỗ sai hoặc thiếu có sẵn trong app cũ. Dữ liệu được giữ nguyên như cũ để bạn xem lại."
      />
      <FilterLinks
        path="/review"
        filters={FILTERS}
        current={resolved ? "done" : "open"}
      />
      {groups.size === 0 && (
        <p className="text-muted-foreground">
          {resolved
            ? "Chưa có mục nào được kiểm tra."
            : "Không còn mục nào cần kiểm tra."}
        </p>
      )}
      {[...groups].map(([title, rows]) => (
        <Card key={title}>
          <CardHeader>
            <CardTitle>
              <TriangleAlert aria-hidden />
              <h2>
                {title} ({rows.length})
              </h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <ul className="divide-y">
              {rows.map((issue) => (
                <li
                  key={issue.id}
                  className="flex flex-col justify-between gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">{describe(issue)}</p>
                    {issue.detail && (
                      <p className="break-words text-muted-foreground text-sm">
                        {issue.detail}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-start gap-2">
                    {issue.href && (
                      <LinkButton
                        href={issue.href}
                        aria-label={`Xem ${describe(issue)}`}
                        variant="outline"
                        size="sm"
                      >
                        Xem
                      </LinkButton>
                    )}
                    {editable && !resolved && (
                      <CheckButton
                        action={checkIssues.bind(null, [issue.id])}
                        label="Đã kiểm tra"
                        description={describe(issue)}
                      />
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {editable && !resolved && rows.length > 1 && (
              <CheckButton
                action={checkIssues.bind(
                  null,
                  rows.map((issue) => issue.id),
                )}
                label={`Đã kiểm tra cả ${rows.length} mục`}
                description={title}
              />
            )}
          </CardContent>
        </Card>
      ))}
    </>
  );
}
