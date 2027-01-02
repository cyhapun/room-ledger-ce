import { BookOpen } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requireAdministrator } from "@/lib/auth/session";
import { addDocument } from "../actions";
import { KnowledgeEditor } from "../editor";

export default async function NewKnowledgePage() {
  await requireAdministrator();
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        icon={BookOpen}
        title="Thêm tài liệu"
        back={{ href: "/knowledge", label: "Kiến thức AI" }}
      />
      <Card>
        <CardContent>
          <KnowledgeEditor action={addDocument} />
        </CardContent>
      </Card>
    </div>
  );
}
