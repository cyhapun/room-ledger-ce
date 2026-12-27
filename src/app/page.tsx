import { requireUser } from "@/lib/auth/session";
import { SignOutButton } from "./sign-out-button";

export default async function Home() {
  const user = await requireUser();
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-6">
      <h1 className="font-semibold text-2xl">Quản lý nhà trọ</h1>
      <p>Xin chào, {user.name}.</p>
      <SignOutButton />
    </main>
  );
}
