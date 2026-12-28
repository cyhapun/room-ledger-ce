"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="space-y-4">
      <h1 className="font-bold text-2xl">Có lỗi xảy ra</h1>
      <p>
        Thao tác vừa rồi có thể chưa được lưu. Hãy tải lại và kiểm tra trước khi
        làm lại.
      </p>
      <Button onClick={() => retry()}>Tải lại</Button>
    </div>
  );
}
