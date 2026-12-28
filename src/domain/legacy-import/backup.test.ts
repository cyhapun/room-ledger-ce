import { access, mkdtemp, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BSON, Double, Int32, Long } from "bson";
import { beforeEach, expect, it } from "vitest";
import { writeBackup } from "./backup";
import { readDump } from "./dump";
import { legacyData } from "./testing";

let folder: string;
beforeEach(async () => {
  folder = join(await mkdtemp(join(tmpdir(), "legacy-backup-")), "a", "dump");
});

async function* raw(documents: object[]) {
  for (const document of documents) {
    yield BSON.serialize(document);
  }
}
const sources = (collections: Record<string, object[]>) =>
  Object.entries(collections).map(([name, documents]) => ({
    name,
    documents: raw(documents),
  }));

it("writes a backup the import can read, without sessions", async () => {
  const data = legacyData();
  const counts = await writeBackup(
    sources({ ...data, sessions: [{ _id: "secret" }] }),
    folder,
  );

  const dump = await readDump(folder);
  expect(dump.data).toEqual(data);
  expect(dump.copies.some(({ collection }) => collection === "sessions")).toBe(
    false,
  );
  expect(counts).toContainEqual({ collection: "bills", documents: 2 });
  expect(counts.map(({ collection }) => collection)).not.toContain("sessions");
  expect((await stat(folder)).mode & 0o077).toBe(0);
  expect((await stat(join(folder, "tenants.bson"))).mode & 0o077).toBe(0);
});

it("keeps the exact type of every number", async () => {
  const room = {
    _id: "room",
    small: new Int32(1),
    big: Long.fromNumber(2),
    fraction: new Double(3),
  };
  const data = { ...legacyData(), rooms: [room] };
  await writeBackup(sources(data), folder);

  const copy = (await readDump(folder)).copies.find(
    ({ collection }) => collection === "rooms",
  );
  expect(JSON.parse(copy?.content ?? "")).toEqual({
    _id: "room",
    small: { $numberInt: "1" },
    big: { $numberLong: "2" },
    fraction: { $numberDouble: "3.0" },
  });
});

it("does not leave an incomplete backup under the final name", async () => {
  async function* broken() {
    yield BSON.serialize({ _id: "room" });
    throw new Error("connection lost");
  }
  await expect(
    writeBackup([{ name: "rooms", documents: broken() }], folder),
  ).rejects.toThrow("connection lost");
  await expect(access(folder)).rejects.toThrow();
});
