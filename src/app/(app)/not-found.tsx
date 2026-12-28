import { SearchX } from "lucide-react";
import { LinkButton } from "@/components/link-button";
import { MessageScreen } from "@/components/message-screen";

export default function NotFound() {
  return (
    <MessageScreen
      icon={SearchX}
      title="Không tìm thấy trang này"
      text="Địa chỉ không đúng, hoặc mục này không còn nữa."
    >
      <LinkButton href="/">Về trang chính</LinkButton>
    </MessageScreen>
  );
}
