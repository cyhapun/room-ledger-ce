import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { BSON, EJSON } from "bson";
import { SKIPPED } from "./backup";
import { type Finding, survey } from "./survey";
import { type LegacyData, type LegacyDocument, toText } from "./values";

const REQUIRED = ["rooms", "tenants", "contracts", "bills"] as const;
const EXTENSION = /\.bson(\.gz)?$/;

export type Dump = {
  data: LegacyData;
  /** Every document as canonical Extended JSON, which keeps exact types. */
  copies: { collection: string; legacyId: string; content: string }[];
  findings: Finding[];
};

/** Reads the folder `mongodump` writes for one database. */
export async function readDump(folder: string): Promise<Dump> {
  const collections: Record<string, LegacyDocument[]> = {};
  const copies: Dump["copies"] = [];

  for (const file of (await readdir(folder)).sort()) {
    const collection = file.replace(EXTENSION, "");
    if (!EXTENSION.test(file) || SKIPPED.test(collection)) {
      continue;
    }
    const content = await readFile(join(folder, file));
    const bytes = file.endsWith(".gz") ? gunzipSync(content) : content;
    collections[collection] = [];
    for (const raw of splitDocuments(bytes, file)) {
      const document = BSON.deserialize(raw) as LegacyDocument;
      collections[collection].push(document);
      copies.push({
        collection,
        legacyId: toText(document._id),
        content: EJSON.stringify(
          BSON.deserialize(raw, { promoteValues: false }),
          { relaxed: false },
        ),
      });
    }
  }

  const missing = REQUIRED.filter((name) => !collections[name]);
  if (missing.length > 0) {
    throw new Error(
      `${folder} is not a backup of the legacy database: no ${missing.join(", ")}`,
    );
  }
  return {
    data: {
      rooms: collections.rooms,
      tenants: collections.tenants,
      contracts: collections.contracts,
      bills: collections.bills,
      electric_readings: collections.electric_readings ?? [],
      payments: collections.payments ?? [],
      accounts: collections.accounts ?? [],
    },
    copies,
    findings: survey(collections),
  };
}

/** Documents follow each other, each starting with its own length. */
function* splitDocuments(bytes: Buffer, file: string) {
  let offset = 0;
  while (offset < bytes.length) {
    const size = bytes.length - offset < 4 ? 0 : bytes.readInt32LE(offset);
    if (size < 5 || offset + size > bytes.length) {
      throw new Error(`${file} is incomplete`);
    }
    yield bytes.subarray(offset, offset + size);
    offset += size;
  }
}
