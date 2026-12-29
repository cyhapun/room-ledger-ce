import { and, asc, eq, isNull } from "drizzle-orm";
import sharp from "sharp";
import { z } from "zod";
import type { Database } from "@/db/client";
import { contractPhotos } from "@/db/schema";
import { type Actor, recordAudit } from "@/domain/audit/log";
import { lockContract } from "@/domain/billing/queries";
import { BusinessRuleError } from "@/domain/errors";
import type { Vault } from "@/lib/vault";

import { MAX_BYTES, MAX_PHOTOS } from "./photo-limits";

export { MAX_PHOTOS } from "./photo-limits";

const JPEG_START = Buffer.from([0xff, 0xd8, 0xff]);

const shown = (contractId: string) =>
  and(
    eq(contractPhotos.contractId, contractId),
    isNull(contractPhotos.removedAt),
  );

/** The photos of a contract without the images, oldest first. */
export async function listPhotos(db: Database, contractId: string) {
  return db
    .select({ id: contractPhotos.id, createdAt: contractPhotos.createdAt })
    .from(contractPhotos)
    .where(shown(contractId))
    .orderBy(asc(contractPhotos.createdAt));
}

/** Also for ended contracts: the paper may be photographed later. */
export async function addPhoto(
  db: Database,
  vault: Vault,
  actor: Actor,
  contractId: string,
  image: Uint8Array,
): Promise<{ id: string }> {
  if (image.length > MAX_BYTES) {
    throw new BusinessRuleError("Ảnh quá lớn");
  }
  if (!JPEG_START.equals(image.subarray(0, JPEG_START.length))) {
    throw new BusinessRuleError("Tệp này không phải là ảnh");
  }
  // Decode and re-encode before opening a transaction. Strip EXIF and GPS.
  let normalized: Buffer;
  try {
    normalized = await sharp(image, {
      limitInputPixels: 16_000_000,
      failOn: "warning",
    })
      .autoOrient()
      .resize({
        width: 2560,
        height: 2560,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 90 })
      .toBuffer();
  } catch {
    throw new BusinessRuleError("Không đọc được ảnh JPEG. Hãy chọn ảnh khác.");
  }
  if (normalized.length > MAX_BYTES) throw new BusinessRuleError("Ảnh quá lớn");
  return db.transaction(async (tx) => {
    await lockContract(tx, contractId);
    if ((await listPhotos(tx, contractId)).length >= MAX_PHOTOS) {
      throw new BusinessRuleError(`Tối đa ${MAX_PHOTOS} ảnh một hợp đồng`);
    }
    const [photo] = await tx
      .insert(contractPhotos)
      .values({ contractId, encryptedImage: vault.encryptBytes(normalized) })
      .returning({ id: contractPhotos.id });
    await recordAudit(tx, actor, "contract.photo_added", contractId, {
      photoId: photo.id,
    });
    return photo;
  });
}

/** Takes a photo off the contract. The image is kept. */
export async function removePhoto(
  db: Database,
  actor: Actor,
  contractId: string,
  photoId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const removed = await tx
      .update(contractPhotos)
      .set({ removedAt: new Date() })
      .where(and(eq(contractPhotos.id, photoId), shown(contractId)))
      .returning({ id: contractPhotos.id });
    if (removed.length === 0) {
      throw new BusinessRuleError("Ảnh này đã được gỡ");
    }
    await recordAudit(tx, actor, "contract.photo_removed", contractId, {
      photoId,
    });
  });
}

/** The JPEG itself, or nothing when it does not belong to the contract. */
export async function readPhoto(
  db: Database,
  vault: Vault,
  contractId: string,
  photoId: string,
): Promise<Buffer | undefined> {
  if (!z.array(z.uuid()).safeParse([contractId, photoId]).success) {
    return undefined;
  }
  const [photo] = await db
    .select({ encryptedImage: contractPhotos.encryptedImage })
    .from(contractPhotos)
    .where(and(eq(contractPhotos.id, photoId), shown(contractId)));
  return photo && vault.decryptBytes(photo.encryptedImage);
}
