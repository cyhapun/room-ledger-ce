import { BookOpen, History } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getKnowledge } from "@/assistant/knowledge/admin";
import { knowledgeExcerpt } from "@/assistant/knowledge/retrieve";
import { ConfirmButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import { requireAdministrator } from "@/lib/auth/session";
import { getVault } from "@/lib/vault";
import { editDocument, transitionDocument } from "../actions";
import { KnowledgeEditor } from "../editor";
import { knowledgeDate, knowledgeKinds, knowledgeStatuses } from "../labels";

function Passage({ heading, text }: { heading: string; text: string }) {
  return (
    <div className="min-w-0 space-y-2">
      <h3 className="font-semibold text-sm">{heading}</h3>
      <pre className="max-h-96 min-h-18 overflow-auto whitespace-pre-wrap wrap-anywhere rounded-lg border bg-muted/40 p-3 font-sans text-sm leading-relaxed">
        {text}
      </pre>
    </div>
  );
}

export default async function KnowledgeDetailPage({
  params,
  searchParams,
}: PageProps<"/knowledge/[key]">) {
  const actor = await requireAdministrator();
  const { key } = await params;
  const { version } = await searchParams;
  const item = await getKnowledge(getDatabase(), getVault(), actor, key);
  if (!item) notFound();
  const { document, versions } = item;
  const latest = versions[0];
  const selected =
    versions.find(({ revision }) => String(revision) === version) ?? latest;
  const active = versions.find(
    ({ revision }) => revision === document.activeRevision,
  );
  const comparison =
    active ??
    versions.find(
      ({ revision }) => revision === document.lastPublishedRevision,
    );
  const evaluation = document.kind === "evaluation";
  const archived = document.status === "archived";
  const excerpt = knowledgeExcerpt(key, selected.payload.text);
  const change = (op: Parameters<typeof transitionDocument>[2], revision = 0) =>
    transitionDocument.bind(null, key, document.editVersion, op, revision);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        icon={BookOpen}
        title={latest.payload.title ?? key}
        back={{ href: "/knowledge", label: "Kiến thức AI" }}
        status={
          <Badge variant={active ? "default" : "secondary"}>
            {knowledgeStatuses[document.status]}
          </Badge>
        }
        description={`${key} · ${knowledgeKinds[document.kind]} · Mới nhất v${latest.revision}${active ? ` · Đang dùng v${active.revision}` : ""}`}
      />
      {!evaluation && (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Xuất bản và sử dụng</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3" key={document.editVersion}>
            <p className="text-muted-foreground text-sm">
              {archived
                ? "Chọn một phiên bản trong lịch sử để khôi phục tài liệu."
                : active && active.revision !== latest.revision
                  ? `Trợ lý dùng v${active.revision}. Bản nháp v${latest.revision} đang chờ xuất bản.`
                  : "Thay đổi có hiệu lực ở lượt tra cứu tiếp theo."}
            </p>
            <div className="flex flex-wrap items-start gap-2">
              {!archived && active?.revision !== latest.revision && (
                <ConfirmButton
                  size="sm"
                  action={change("publish", latest.revision)}
                  label={`Xuất bản v${latest.revision}`}
                  confirmLabel="Xác nhận xuất bản"
                  question={`Đưa v${latest.revision} vào bộ tài liệu mà trợ lý được phép tra cứu?`}
                />
              )}
              {active && (
                <ConfirmButton
                  size="sm"
                  action={change("disable")}
                  label="Tắt tài liệu"
                  confirmLabel="Xác nhận tắt"
                  question={`Ngừng dùng v${active.revision} trong các lượt tra cứu mới?`}
                />
              )}
              {document.status === "disabled" &&
                document.lastPublishedRevision && (
                  <ConfirmButton
                    size="sm"
                    action={change("enable")}
                    label="Bật lại"
                    confirmLabel="Xác nhận bật lại"
                    question={`Bật lại bằng nội dung đã xuất bản ở v${document.lastPublishedRevision}?`}
                  />
                )}
              {!archived && (
                <ConfirmButton
                  size="sm"
                  action={change("archive")}
                  label="Lưu trữ"
                  confirmLabel="Xác nhận lưu trữ"
                  question="Đưa tài liệu vào kho lưu trữ và giữ lại lịch sử phiên bản?"
                />
              )}
            </div>
          </CardContent>
        </Card>
      )}
      {!evaluation && !archived && (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Chỉnh sửa tài liệu</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <KnowledgeEditor
              key={document.editVersion}
              action={editDocument.bind(null, key, document.editVersion)}
              initial={{
                title: latest.payload.title ?? key,
                summary: latest.payload.summary ?? "",
                text: latest.payload.text,
                terms: latest.payload.terms?.join(", ") ?? "",
              }}
            />
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>
            <History aria-hidden />
            <h2>Lịch sử phiên bản</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <nav
            aria-label="Phiên bản tài liệu"
            className="flex max-h-48 flex-wrap gap-2 overflow-auto"
          >
            {versions.map(({ revision, createdAt }) => (
              <Link
                key={revision}
                href={`/knowledge/${key}?version=${revision}#version`}
                aria-current={
                  selected.revision === revision ? "page" : undefined
                }
                aria-label={`Xem v${revision}, ${knowledgeDate(createdAt)}`}
                className="inline-flex min-h-9 items-center rounded-lg border px-3 text-sm hover:bg-accent aria-[current=page]:bg-accent aria-[current=page]:text-primary"
              >
                v{revision}
                {active?.revision === revision ? " · Đang dùng" : ""}
              </Link>
            ))}
          </nav>
          <div id="version" className="scroll-mt-24 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Passage
                heading={`Nội dung v${selected.revision}`}
                text={selected.payload.text}
              />
              {comparison && comparison.revision !== selected.revision && (
                <Passage
                  heading={`${active ? "Đang sử dụng" : "Xuất bản gần nhất"} v${comparison.revision}`}
                  text={comparison.payload.text}
                />
              )}
            </div>
            {!evaluation && (
              <details className="rounded-lg border p-3">
                <summary className="cursor-pointer font-medium text-sm">
                  Xem trước đoạn trợ lý có thể đọc
                </summary>
                <div className="mt-3 space-y-2">
                  <Passage
                    heading={`Trích đoạn v${selected.revision}`}
                    text={
                      excerpt.text ||
                      "Không có đoạn hoàn chỉnh vừa giới hạn tra cứu."
                    }
                  />
                  {excerpt.truncated && (
                    <p className="text-muted-foreground text-xs">
                      Một phần nội dung vượt giới hạn. Lượt tra cứu nhiều tài
                      liệu có thể lấy đoạn ngắn hơn.
                    </p>
                  )}
                </div>
              </details>
            )}
            {!evaluation && active?.revision !== selected.revision && (
              <ConfirmButton
                key={`${document.editVersion}-${selected.revision}`}
                size="sm"
                action={change("restore", selected.revision)}
                label={`Khôi phục v${selected.revision}`}
                confirmLabel="Xác nhận khôi phục"
                question={`Sao chép nội dung v${selected.revision} thành một phiên bản mới và đưa vào sử dụng?`}
              />
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
