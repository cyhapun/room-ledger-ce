import { BookOpen, Plus } from "lucide-react";
import Link from "next/link";
import { listKnowledge } from "@/assistant/knowledge/admin";
import { LinkButton } from "@/components/link-button";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import { requireAdministrator } from "@/lib/auth/session";
import { getVault } from "@/lib/vault";
import { knowledgeDate, knowledgeKinds, knowledgeStatuses } from "./labels";

export default async function KnowledgePage({
  searchParams,
}: PageProps<"/knowledge">) {
  const actor = await requireAdministrator();
  const params = await searchParams;
  const query =
    typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const state =
    typeof params.status === "string" &&
    Object.hasOwn(knowledgeStatuses, params.status)
      ? params.status
      : "";
  const documents = await listKnowledge(getDatabase(), getVault(), actor);
  const visible = documents.filter(
    (doc) =>
      (!state || doc.status === state) &&
      (!query ||
        [doc.key, doc.title, doc.summary]
          .join(" ")
          .toLocaleLowerCase("vi")
          .includes(query.toLocaleLowerCase("vi"))),
  );
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        icon={BookOpen}
        title="Kiến thức AI"
        description="Quản lý tài liệu nghiệp vụ mà trợ lý có thể tra cứu."
      >
        <LinkButton href="/knowledge/new">
          <Plus aria-hidden />
          Thêm tài liệu
        </LinkButton>
      </PageHeader>
      <Card>
        <CardContent>
          <form
            action="/knowledge"
            className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end"
          >
            <label className="grid gap-1 font-medium text-sm">
              Tìm tài liệu
              <input
                name="q"
                defaultValue={query}
                maxLength={100}
                type="search"
                className="h-10 w-full rounded-lg border bg-background px-3"
                placeholder="Tên hoặc mã tài liệu"
              />
            </label>
            <label className="grid gap-1 font-medium text-sm">
              Trạng thái
              <select
                name="status"
                defaultValue={state}
                className="h-10 rounded-lg border bg-background px-3"
              >
                <option value="">Tất cả</option>
                {Object.entries(knowledgeStatuses).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" variant="outline">
              Lọc
            </Button>
          </form>
        </CardContent>
      </Card>
      {!visible.length ? (
        <p className="rounded-xl border bg-card p-5 text-muted-foreground text-sm">
          {documents.length
            ? "Không tìm thấy tài liệu phù hợp."
            : "Chưa có tài liệu. Bạn có thể tạo bản nháp đầu tiên."}
        </p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {visible.map((doc) => (
            <li
              key={doc.key}
              className="grid min-w-0 gap-2 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto]"
            >
              <div className="min-w-0">
                <Link
                  className="block wrap-break-word font-semibold hover:text-primary hover:underline"
                  href={`/knowledge/${doc.key}`}
                >
                  {doc.title ?? doc.key}
                </Link>
                <p className="mt-1 wrap-anywhere text-muted-foreground text-sm">
                  {doc.key} · {knowledgeKinds[doc.kind]}
                </p>
                {doc.summary && (
                  <p className="mt-1 wrap-anywhere text-sm">{doc.summary}</p>
                )}
              </div>
              <div className="space-y-1 sm:text-right">
                <Badge
                  variant={doc.status === "published" ? "default" : "secondary"}
                >
                  {knowledgeStatuses[doc.status]}
                </Badge>
                <p className="text-muted-foreground text-xs">
                  {doc.activeRevision
                    ? `Đang dùng v${doc.activeRevision} · `
                    : ""}
                  Mới nhất v{doc.revision} · {knowledgeDate(doc.updatedAt)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
