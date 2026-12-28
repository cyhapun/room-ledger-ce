import {
  createCipheriv,
  createHash,
  createHmac,
  pbkdf2Sync,
} from "node:crypto";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BSON, ObjectId } from "bson";
import type { LegacyData } from "./values";

export const legacyKey = Buffer.alloc(32, 7).toString("base64url");

/** A stable ObjectId for a name, created on 2025-01-01. */
export function oid(name: string): ObjectId {
  const suffix = createHash("sha256").update(name).digest("hex").slice(0, 16);
  return new ObjectId(`67748000${suffix}`);
}
export const hex = (name: string) => oid(name).toHexString();

export function encryptFernet(text: string): string {
  const key = Buffer.from(legacyKey, "base64url");
  const header = Buffer.alloc(25, 3);
  header[0] = 0x80;
  header.writeBigInt64BE(BigInt(1_735_689_600), 1);
  const cipher = createCipheriv(
    "aes-128-cbc",
    key.subarray(16),
    header.subarray(9),
  );
  const signed = Buffer.concat([header, cipher.update(text), cipher.final()]);
  const hmac = createHmac("sha256", key.subarray(0, 16)).update(signed);
  // Python keeps the padding.
  return Buffer.concat([signed, hmac.digest()])
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_");
}

export function legacyHash(password: string): string {
  const salt = "0123456789abcdef0123456789abcdef";
  const hash = pbkdf2Sync(password, salt, 100_000, 32, "sha256");
  return `${salt}$${hash.toString("hex")}`;
}

/** One tenant in room 101 since January, as the legacy app stores it. */
export function legacyData(overrides: Partial<LegacyData> = {}): LegacyData {
  return {
    rooms: [
      {
        _id: oid("room101"),
        room_number: 101,
        price: 2_000_000,
        status: "occupied",
        current_electric_index: 1100,
      },
    ],
    tenants: [
      {
        _id: oid("tenant1"),
        full_name: "Người Thuê Một",
        cccd: encryptFernet("000000000001"),
        phone: encryptFernet("0900000001"),
        gender: "Nam",
        birth_year: 1990,
        rental_status: "Đang thuê",
      },
    ],
    contracts: [contract("contract1")],
    bills: [
      bill("bill1", {
        electric_cost: 0,
        water_cost: 0,
        total: 2_000_000,
        prev_index: 1000,
        curr_index: 1000,
        usage: 0,
      }),
      bill("bill2", { month: "2026-02" }),
    ],
    electric_readings: [reading("reading2", { month: "2026-02" })],
    payments: [],
    accounts: [],
    ...overrides,
  };
}

export function contract(name: string, fields: object = {}) {
  return {
    _id: oid(name),
    tenant_id: hex("tenant1"),
    room_id: hex("room101"),
    start_date: "2026-01-10",
    end_date: "2027-01-10",
    contract_type: null,
    deposit: 1_000_000,
    ...fields,
  };
}

export function bill(name: string, fields: object = {}) {
  return {
    _id: oid(name),
    contract_id: hex("contract1"),
    month: "2026-01",
    room_price: 2_000_000,
    electric_cost: 300_000,
    water_cost: 50_000,
    other_cost: 0,
    total: 2_350_000,
    status: "unpaid",
    created_at: new Date("2026-01-10T03:00:00Z"),
    prev_index: 1000,
    curr_index: 1100,
    usage: 100,
    kwh_price: 3000,
    ...fields,
  };
}

export function reading(name: string, fields: object = {}) {
  return {
    _id: oid(name),
    room_id: hex("room101"),
    month: "2026-01",
    old_index: 1000,
    new_index: 1100,
    usage: 100,
    price_per_kwh: 3000,
    total: 300_000,
    created_at: new Date("2026-02-10T03:00:00Z"),
    ...fields,
  };
}

export function payment(name: string, billName: string, fields: object = {}) {
  return {
    _id: oid(name),
    bill_id: hex(billName),
    amount: 500_000,
    method: "Tiền mặt",
    payment_date: new Date("2026-02-11T03:00:00Z"),
    created_at: new Date("2026-02-11T03:00:00Z"),
    ...fields,
  };
}

/** Writes the files `mongodump` would, in a temporary folder. */
export async function writeDump(
  collections: Record<string, object[]>,
): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "legacy-dump-"));
  for (const [name, documents] of Object.entries(collections)) {
    const content = documents.map((document) => BSON.serialize(document));
    await writeFile(join(folder, `${name}.bson`), Buffer.concat(content));
  }
  return folder;
}
