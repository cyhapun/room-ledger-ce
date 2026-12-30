import { Crown, Eye } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { NoticeToast } from "@/components/notice-toast";
import { StagingLabel } from "@/components/staging-label";
import { Badge } from "@/components/ui/badge";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { NOTICE_COOKIE, readNotice } from "@/lib/notice";
import { readTheme } from "@/lib/theme";
import { MobileNav, SideNav } from "./nav";
import { loadNavGroups } from "./nav-items";
import { SessionActivity } from "./session-activity";
import { UserMenu } from "./user-menu";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const groups = await loadNavGroups();
  const roleLabel = ROLE_LABELS[user.role];
  const RoleIcon = user.role === "admin" ? Crown : Eye;
  return (
    <>
      <header className="sticky top-0 z-40 flex h-17.5 items-center justify-between gap-2 border-foreground/5 border-b bg-card/85 px-4 backdrop-blur-lg print:hidden">
        <MobileNav groups={groups} userName={user.name} roleLabel={roleLabel} />
        <Link href="/" className="flex items-center gap-2">
          <Logo className="size-11 md:size-15" />
          <span className="whitespace-nowrap font-extrabold text-lg tracking-tight md:text-xl">
            Quản lý nhà trọ
            <StagingLabel />
          </span>
        </Link>
        <div className="flex items-center gap-4 md:ml-auto">
          <Badge variant="secondary" className="h-8 px-3.5 max-md:hidden">
            <RoleIcon aria-hidden /> {roleLabel}
          </Badge>
          <UserMenu
            guest={user.guest}
            userName={user.name}
            roleLabel={roleLabel}
            theme={await readTheme()}
          />
        </div>
      </header>
      {!user.guest && <SessionActivity />}
      <SideNav groups={groups} />
      <main className="mx-auto max-w-400 space-y-5 p-4 pb-12 md:pr-6 md:pl-26 md:py-6 print:p-0">
        {children}
      </main>
      <NoticeToast notice={await readNotice()} cookie={NOTICE_COOKIE} />
    </>
  );
}
