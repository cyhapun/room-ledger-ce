import { LinkButton } from "@/components/link-button";

export default function NotFound() {
  return (
    <div className="space-y-4">
      <h1 className="font-bold text-2xl">Không tìm thấy trang này</h1>
      <LinkButton href="/">Về trang chính</LinkButton>
    </div>
  );
}
