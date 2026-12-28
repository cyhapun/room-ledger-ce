import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-4">
      <h1 className="font-bold text-2xl">Không tìm thấy trang này</h1>
      <Link href="/" className="text-primary underline">
        Về trang chính
      </Link>
    </div>
  );
}
