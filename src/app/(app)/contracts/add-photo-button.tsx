"use client";

import { ImagePlus } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { FormError } from "@/components/form";
import { Button } from "@/components/ui/button";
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

export function AddPhotoButton({ contractId }: { contractId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();

  async function upload(file: File): Promise<FormState> {
    // The browser throws when it cannot read the file as an image.
    const photo = await shrink(file).catch(() => null);
    if (!photo) {
      return { error: `Không mở được ảnh "${file.name}". Hãy chọn ảnh khác.` };
    }
    const formData = new FormData();
    formData.set("photo", photo, "photo.jpg");
    return uploadPhoto(contractId, formData);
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
          startTransition(async () => {
            setState({});
            for (const file of files) {
              const result = await upload(file);
              if (result.error) {
                setState(result);
                return;
              }
            }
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
