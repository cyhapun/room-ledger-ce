"use client";

import { Download, Printer, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";

export function SendButtons({
  image,
  fileName,
}: {
  image: string;
  fileName: string;
}) {
  const [file, setFile] = useState<File>();
  const [error, setError] = useState<string>();

  // Phones only open the share sheet right after a tap, so the picture has to
  // be there before it.
  useEffect(() => {
    if (!navigator.canShare) {
      return;
    }
    const request = new AbortController();
    fetch(image, { signal: request.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`The image failed with status ${response.status}`);
        }
        const loaded = new File([await response.blob()], fileName, {
          type: "image/png",
        });
        if (navigator.canShare({ files: [loaded] })) {
          setFile(loaded);
        }
      })
      .catch((reason) => {
        if (!request.signal.aborted) {
          console.error(reason);
          setError("Không tải được ảnh hóa đơn. Hãy tải lại trang.");
        }
      });
    return () => request.abort();
  }, [image, fileName]);

  async function share() {
    try {
      await navigator.share({ files: [file as File] });
    } catch (reason) {
      // Closing the share sheet is not a failure.
      if (!(reason instanceof DOMException && reason.name === "AbortError")) {
        setError("Không chia sẻ được. Hãy lưu ảnh rồi gửi.");
      }
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2 *:flex-1 *:px-3">
        {file && (
          <Button onClick={share}>
            <Share2 aria-hidden /> Chia sẻ
          </Button>
        )}
        <a
          href={image}
          download={fileName}
          className={buttonVariants({
            variant: file ? "outline" : "default",
          })}
        >
          <Download aria-hidden /> Lưu ảnh
        </a>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer aria-hidden /> In
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
