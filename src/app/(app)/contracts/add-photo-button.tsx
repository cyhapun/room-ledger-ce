"use client";

import { ImagePlus } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { FormError } from "@/components/form";
import { Button } from "@/components/ui/button";
import { MAX_BYTES, MAX_PHOTOS } from "@/domain/contracts/photo-limits";
import type { FormState } from "@/lib/forms";
import { uploadPhoto } from "./actions";

/** Large enough to read the small print of a page. */
const MAX_SIDE = 2000;
const QUALITY = 0.8;

/** A smaller JPEG without what the phone adds, such as the location. */
async function shrink(file: File): Promise<Blob | null> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d");
  if (!context) {
    image.close();
    return null;
  }
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", QUALITY),
  );
}

export function AddPhotoButton({
  contractId,
  count,
}: {
  contractId: string;
  count: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();

  async function upload(files: File[]): Promise<FormState> {
    if (files.length + count > MAX_PHOTOS) {
      return {
        error: `Tối đa ${MAX_PHOTOS} ảnh một hợp đồng. Có thể thêm ${MAX_PHOTOS - count} ảnh.`,
      };
    }
    // Check the whole selection before the first write. Decode one image at a time.
    const photos: Blob[] = [];
    for (const file of files) {
      const photo = await shrink(file).catch(() => null);
      if (!photo)
        return {
          error: `Không mở được ảnh "${file.name}". Chưa thêm ảnh nào.`,
        };
      if (photo.size > MAX_BYTES)
        return { error: `Ảnh "${file.name}" quá lớn. Chưa thêm ảnh nào.` };
      photos.push(photo);
    }
    for (const [index, photo] of photos.entries()) {
      const formData = new FormData();
      formData.set("photo", photo, "photo.jpg");
      const result = await uploadPhoto(contractId, formData).catch(() => ({
        error: "Chưa xác nhận được ảnh vừa gửi. Hãy tải lại trang để kiểm tra.",
      }));
      if (result.error)
        return {
          error: `Đã xác nhận ${index}/${photos.length} ảnh. ${result.error}`,
        };
    }
    return {};
  }

  return (
    <div className="space-y-3">
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Chọn ảnh hợp đồng"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          setState({});
          startTransition(async () => {
            setState(await upload(files));
          });
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => input.current?.click()}
      >
        <ImagePlus aria-hidden /> {pending ? "Đang tải lên…" : "Thêm ảnh"}
      </Button>
      <FormError state={state} />
    </div>
  );
}
