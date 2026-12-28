"use client";

import { TriangleAlert } from "lucide-react";
import { MessageScreen } from "@/components/message-screen";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <div role="alert">
      <MessageScreen
        icon={TriangleAlert}
        title="Có lỗi xảy ra"
        text="Thao tác vừa rồi có thể chưa được lưu. Hãy tải lại và kiểm tra trước khi làm lại."
      >
        <Button onClick={() => retry()}>Tải lại</Button>
      </MessageScreen>
    </div>
  );
}
