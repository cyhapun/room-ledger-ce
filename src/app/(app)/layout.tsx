import { requireUser } from "@/lib/auth/session";
import { MobileNav, SideNav } from "./nav";
import { loadNavItems } from "./nav-items";
import { SignOutButton } from "./sign-out-button";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const items = await loadNavItems();
  return (
    <div className="md:flex">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-card p-4 md:flex print:hidden">
        <p className="mb-6 px-3 font-bold text-lg">Quản lý nhà trọ</p>
        <SideNav items={items} />
        <div className="mt-auto flex items-center justify-between gap-2 px-3 text-sm">
          <span className="truncate">{user.name}</span>
          <SignOutButton />
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex items-center justify-between gap-2 border-b bg-card px-4 py-3 md:hidden print:hidden">
          <p className="font-bold">Quản lý nhà trọ</p>
          <SignOutButton />
        </header>
        <main className="mx-auto max-w-5xl space-y-5 p-4 pb-28 md:p-8">
          {children}
        </main>
      </div>
      <MobileNav items={items} />
    </div>
  );
}
