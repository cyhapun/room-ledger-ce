import { randomBytes } from "node:crypto";
import { z } from "zod";

const referenceKinds = [
  "PERSON",
  "ROOM",
  "CONTRACT",
  "INVOICE",
  "PERIOD",
  "DATE",
  "MONEY",
  "RATE",
  "READING",
] as const;
type ReferenceKind = (typeof referenceKinds)[number];

const fieldSchema = z.strictObject({
  kind: z.enum(referenceKinds),
  source: z.string().min(1),
  purpose: z.string().min(1),
  version: z.string().min(1),
  value: z.union([z.string(), z.number()]),
  displayLabel: z.string().min(1).max(120).optional(),
});
type ReferenceField = Readonly<z.infer<typeof fieldSchema>>;

const bindingSchema = z.strictObject({
  owner: z.string().min(1),
  threadId: z.uuid(),
  revision: z.int().nonnegative(),
  expiresAt: z.int().positive(),
});
type Binding = z.infer<typeof bindingSchema>;
const snapshotSchema = z.strictObject({
  binding: bindingSchema,
  entries: z.array(
    z.strictObject({
      token: z.string(),
      field: fieldSchema,
    }),
  ),
});
type Snapshot = z.infer<typeof snapshotSchema>;

type Authorization = (field: ReferenceField) => boolean | Promise<boolean>;
type CurrentVersion = (
  field: ReferenceField,
) => string | undefined | Promise<string | undefined>;

function fieldKey(field: ReferenceField) {
  return JSON.stringify([
    field.kind,
    field.source,
    field.purpose,
    field.version,
    field.value,
    field.displayLabel,
  ]);
}

/**
 * Server-only, request-local registry. Persist its snapshot inside the encrypted
 * conversation envelope, in the same revision-checked write as the turn.
 */
export class ReferenceRegistry {
  private readonly binding: Binding;
  private readonly fields = new Map<string, ReferenceField>();
  private readonly tokens = new Map<string, string>();

  constructor(
    binding: Binding,
    snapshot?: unknown,
    private readonly now = Date.now,
  ) {
    this.binding = bindingSchema.parse(binding);
    if (snapshot === undefined) return;
    const saved = snapshotSchema.parse(snapshot);
    if (
      saved.binding.owner !== binding.owner ||
      saved.binding.threadId !== binding.threadId ||
      saved.binding.revision !== binding.revision ||
      saved.binding.expiresAt !== binding.expiresAt
    )
      throw new Error("Invalid reference registry binding");

    for (const { token, field } of saved.entries) {
      const key = fieldKey(field);
      const prefix = `[${field.kind}_`;
      if (
        !token.startsWith(prefix) ||
        token.length !== prefix.length + 33 ||
        !/^[a-f0-9]{32}\]$/.test(token.slice(prefix.length)) ||
        this.fields.has(token) ||
        this.tokens.has(key)
      )
        throw new Error("Invalid reference registry entry");
      this.fields.set(token, Object.freeze(field));
      this.tokens.set(key, token);
    }
  }

  issue(field: ReferenceField): string {
    this.requireActive();
    const entry = Object.freeze(fieldSchema.parse(field));
    const key = fieldKey(entry);
    const existing = this.tokens.get(key);
    if (existing) return existing;

    let token: string;
    do {
      token = `[${entry.kind}_${randomBytes(16).toString("hex")}]`;
    } while (this.fields.has(token));
    this.fields.set(token, entry);
    this.tokens.set(key, token);
    return token;
  }

  findToken(kind: ReferenceKind, source: string) {
    const matches = [...this.fields].filter(
      ([, field]) => field.kind === kind && field.source === source,
    );
    return matches.length === 1 ? matches[0][0] : undefined;
  }

  isScalar(token: string) {
    const kind = this.fields.get(token)?.kind;
    return (
      kind !== undefined &&
      ["PERIOD", "DATE", "MONEY", "RATE", "READING"].includes(kind)
    );
  }

  async resolveDisplay(token: string, authorize: Authorization) {
    const field = this.fields.get(token);
    if (!field || !this.active() || !(await authorize(field)) || !this.active())
      return undefined;
    return field.displayLabel ?? field.value;
  }

  async resolveOperation(
    token: string,
    expected: { kind: ReferenceKind; purpose: string },
    authorize: Authorization,
    currentVersion: CurrentVersion,
  ) {
    const field = this.fields.get(token);
    if (
      !field ||
      field.kind !== expected.kind ||
      field.purpose !== expected.purpose ||
      !this.active() ||
      !(await authorize(field)) ||
      (await currentVersion(field)) !== field.version ||
      !this.active()
    )
      return undefined;
    return field;
  }

  snapshotForNextRevision(): Snapshot {
    this.requireActive();
    return {
      binding: { ...this.binding, revision: this.binding.revision + 1 },
      entries: Array.from(this.fields, ([token, field]) => ({
        token,
        field: { ...field },
      })),
    };
  }

  private active() {
    return this.now() < this.binding.expiresAt;
  }

  private requireActive() {
    if (!this.active()) throw new Error("Reference registry has expired");
  }
}
