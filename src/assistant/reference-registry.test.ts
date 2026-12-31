import { describe, expect, it, vi } from "vitest";
import { ReferenceRegistry } from "./reference-registry";

const binding = {
  owner: "synthetic-owner",
  threadId: "9c714e6a-c302-4d48-9153-09beab6fcbf3",
  revision: 3,
  expiresAt: 10_000,
};
const reading = {
  kind: "READING",
  source: "synthetic-meter",
  purpose: "monthly-meter-index",
  version: "version-1",
  value: 12450,
} as const;
const allow = () => true;
const open = () => new ReferenceRegistry(binding, undefined, () => 100);

describe("ReferenceRegistry", () => {
  it("reuses an exact field and separates versions, values and purposes", () => {
    const registry = open();
    const token = registry.issue(reading);
    expect(token).toMatch(/^\[READING_[a-f0-9]{32}\]$/);
    expect(registry.issue({ ...reading })).toBe(token);
    expect(registry.issue({ ...reading, value: 12510 })).not.toBe(token);
    expect(registry.issue({ ...reading, version: "version-2" })).not.toBe(
      token,
    );
    expect(registry.issue({ ...reading, purpose: "prior-index" })).not.toBe(
      token,
    );
  });

  it("restores committed references only within the exact conversation binding", async () => {
    const registry = open();
    const token = registry.issue(reading);
    const saved = JSON.parse(
      JSON.stringify(registry.snapshotForNextRevision()),
    );
    const next = { ...binding, revision: binding.revision + 1 };
    const reload = new ReferenceRegistry(next, saved, () => 100);
    expect(reload.issue(reading)).toBe(token);
    expect(await reload.resolveDisplay(token, allow)).toBe(12450);
    for (const change of [
      { owner: "different-owner" },
      { threadId: "c63ad219-dca4-4116-9c0f-b0a9e08a5b22" },
      { revision: binding.revision },
      { expiresAt: binding.expiresAt + 1 },
    ]) {
      expect(
        () => new ReferenceRegistry({ ...next, ...change }, saved),
      ).toThrow("Invalid reference registry binding");
    }
    const afterDeletion = new ReferenceRegistry(next, undefined, () => 100);
    expect(await afterDeletion.resolveDisplay(token, allow)).toBeUndefined();
  });

  it("checks authorization on each read and refuses stale or wrong-purpose operation input", async () => {
    const registry = open();
    const token = registry.issue(reading);
    const currentVersion = vi.fn(async (): Promise<string> => reading.version);
    expect(
      await registry.resolveOperation(token, reading, allow, currentVersion),
    ).toEqual(reading);
    currentVersion.mockResolvedValueOnce("version-2");
    expect(
      await registry.resolveOperation(token, reading, allow, currentVersion),
    ).toBeUndefined();
    expect(await registry.resolveDisplay(token, allow)).toBe(reading.value);
    expect(await registry.resolveDisplay(token, () => false)).toBeUndefined();
    expect(
      await registry.resolveDisplay(token.slice(1), allow),
    ).toBeUndefined();
    for (const expected of [
      { ...reading, kind: "RATE" as const },
      { ...reading, purpose: "other" },
    ]) {
      expect(
        await registry.resolveOperation(token, expected, allow, currentVersion),
      ).toBeUndefined();
    }
    expect(
      await registry.resolveOperation(
        token,
        reading,
        () => false,
        currentVersion,
      ),
    ).toBeUndefined();
    expect(currentVersion).toHaveBeenCalledTimes(2);
  });

  it("does not restore malformed or duplicate snapshot entries", () => {
    const registry = open();
    registry.issue(reading);
    const saved = registry.snapshotForNextRevision();
    const entry = saved.entries[0];
    expect(
      () =>
        new ReferenceRegistry(saved.binding, {
          ...saved,
          entries: [entry, entry],
        }),
    ).toThrow();
    expect(
      () =>
        new ReferenceRegistry(saved.binding, {
          ...saved,
          entries: [
            { ...entry, token: entry.token.replace("READING", "MONEY") },
          ],
        }),
    ).toThrow();
  });

  it("expires pending resolution, new issuance and persistence", async () => {
    let now = 100;
    const registry = new ReferenceRegistry(binding, undefined, () => now);
    const token = registry.issue(reading);
    expect(
      await registry.resolveDisplay(token, async () => {
        now = binding.expiresAt;
        return true;
      }),
    ).toBeUndefined();
    expect(
      await registry.resolveOperation(
        token,
        reading,
        allow,
        () => reading.version,
      ),
    ).toBeUndefined();
    expect(() => registry.issue(reading)).toThrow(
      "Reference registry has expired",
    );
    expect(() => registry.snapshotForNextRevision()).toThrow(
      "Reference registry has expired",
    );
  });
});
