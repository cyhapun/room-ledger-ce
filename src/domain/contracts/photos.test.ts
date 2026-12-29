import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import { auditLog, contractPhotos } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { actor, addContract } from "@/domain/billing/testing";
import { createVault } from "@/lib/vault";
import {
  addPhoto,
  listPhotos,
  MAX_PHOTOS,
  readPhoto,
  removePhoto,
} from "./photos";

const vault = createVault(Buffer.alloc(32, 1).toString("base64"));
const jpeg = await sharp({
  create: { width: 24, height: 32, channels: 3, background: "white" },
})
  .withExif({ IFD0: { Artist: "fixture" } })
  .jpeg()
  .toBuffer();
let db: Database;
let contractId: string;
beforeEach(async () => {
  db = await createTestDatabase();
  contractId = (await addContract(db)).id;
});

describe("photos of a contract", () => {
  it("encrypts normalized photos without camera metadata", async () => {
    const { id } = await addPhoto(db, vault, actor, contractId, jpeg);
    const [stored] = await db.select().from(contractPhotos);
    expect(Buffer.from(stored.encryptedImage).includes(jpeg)).toBe(false);
    const saved = await readPhoto(db, vault, contractId, id);
    expect(saved).toBeDefined();
    const meta = await sharp(saved).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.width).toBe(24);
    expect(meta.height).toBe(32);
    expect(Buffer.from(stored.encryptedImage).equals(saved as Buffer)).toBe(
      false,
    );
    expect((await listPhotos(db, contractId)).map((p) => p.id)).toEqual([id]);
  });

  it("finds a photo only on its own contract", async () => {
    const { id } = await addPhoto(db, vault, actor, contractId, jpeg);
    expect(await readPhoto(db, vault, id, id)).toBeUndefined();
    expect(await readPhoto(db, vault, contractId, "abc")).toBeUndefined();
    await expect(removePhoto(db, actor, id, id)).rejects.toThrow("đã được gỡ");
  });

  it("hides a removed photo without deleting it", async () => {
    const { id } = await addPhoto(db, vault, actor, contractId, jpeg);
    await removePhoto(db, actor, contractId, id);
    expect(await listPhotos(db, contractId)).toEqual([]);
    expect(await readPhoto(db, vault, contractId, id)).toBeUndefined();
    expect(await db.select().from(contractPhotos)).toHaveLength(1);
    const actions = (await db.select().from(auditLog)).map((l) => l.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        "contract.photo_added",
        "contract.photo_removed",
      ]),
    );
  });

  it("refuses other files, large ones and too many", async () => {
    const add = (image: Uint8Array) =>
      addPhoto(db, vault, actor, contractId, image);
    await expect(add(jpeg.subarray(0, 12))).rejects.toThrow("Không đọc");
    await expect(add(Buffer.from("<svg/>"))).rejects.toThrow("không phải");
    await expect(
      add(Buffer.concat([jpeg, Buffer.alloc(2_500_000)])),
    ).rejects.toThrow("quá lớn");
    for (let i = 0; i < MAX_PHOTOS; i++) {
      await add(jpeg);
    }
    await expect(add(jpeg)).rejects.toThrow("Tối đa");
  });
});
