import { ConfirmButton } from "@/components/form";
import type { listPhotos } from "@/domain/contracts/photos";
import { vietnamDate } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { takeOffPhoto } from "./actions";
import { AddPhotoButton } from "./add-photo-button";

/** The photos of the signed paper. Only the number for read-only accounts. */
export function Photos({
  contractId,
  photos,
  editable,
}: {
  contractId: string;
  photos: Awaited<ReturnType<typeof listPhotos>>;
  editable: boolean;
}) {
  if (!editable) {
    return (
      <p className="text-muted-foreground">
        {photos.length > 0
          ? `Có ${photos.length} ảnh. Tài khoản chỉ xem không mở được vì ảnh có số CCCD.`
          : "Chưa có ảnh."}
      </p>
    );
  }
  return (
    <div className="space-y-4">
      {photos.length === 0 && (
        <p className="text-muted-foreground">
          Chưa có ảnh. Có thể chụp hoặc chọn nhiều ảnh cùng lúc.
        </p>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((photo, index) => {
          const src = `/contracts/${contractId}/photos/${photo.id}`;
          return (
            <li key={photo.id} className="space-y-2">
              <a href={src} target="_blank" rel="noreferrer" className="block">
                {/* biome-ignore lint/performance/noImgElement: private photos must not go through the image cache */}
                <img
                  src={src}
                  alt={`Ảnh hợp đồng ${index + 1}`}
                  loading="lazy"
                  className="aspect-3/4 w-full rounded-xl border bg-muted object-cover"
                />
              </a>
              <p className="text-muted-foreground text-xs">
                Thêm ngày {formatDate(vietnamDate(photo.createdAt))}
              </p>
              <ConfirmButton
                action={takeOffPhoto.bind(null, contractId, photo.id)}
                label="Gỡ ảnh"
                question={`Gỡ ảnh số ${index + 1} khỏi hợp đồng?`}
                confirmLabel="Gỡ ảnh"
                size="sm"
              />
            </li>
          );
        })}
      </ul>
      <AddPhotoButton contractId={contractId} count={photos.length} />
    </div>
  );
}
