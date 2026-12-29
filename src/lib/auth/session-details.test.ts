import { describe, expect, it } from "vitest";
import { session, user } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import {
  approximateLocation,
  deviceName,
  recordActivity,
  sessionTime,
} from "./session-details";

describe("session details", () => {
  it.each([
    ["Macintosh Safari/605", "Máy Mac · Safari"],
    ["Macintosh Chrome/130 Safari/537", "Máy Mac · Google Chrome"],
    ["Windows NT Chrome/130 Safari/537 Edg/123", "Windows · Microsoft Edge"],
    ["iPhone CriOS/120 Safari/605", "iPhone · Google Chrome"],
    ["iPad FxiOS/100 Safari/605", "iPad · Firefox"],
    [
      "Linux Android Chrome/120 SamsungBrowser/21",
      "Android · Samsung Internet",
    ],
    ["Linux Android Chrome/121 OPR/33", "Android · Opera"],
    ["Linux Android Chrome/120 EdgA/130", "Android · Microsoft Edge"],
    [null, "Thiết bị chưa rõ · Trình duyệt chưa rõ"],
  ])("labels %s", (agent, name) => expect(deviceName(agent)).toBe(name));
  it("uses only coarse geographic hints from the deployment", () => {
    const h = new Headers({
      "x-vercel-ip-city": "H%E1%BB%93%20Ch%C3%AD%20Minh",
      "x-vercel-ip-country": "VN",
    });
    expect(approximateLocation(h, false)).toBeNull();
    expect(approximateLocation(h, true)).toBe("TP. Hồ Chí Minh, Việt Nam");
    h.set("x-vercel-ip-city", "Ho%20Chi%20Minh%20City");
    expect(approximateLocation(h, true)).toBe("TP. Hồ Chí Minh, Việt Nam");
    for (const input of ["%GG", "%3Cscript%3E", "%0A", "a".repeat(100)]) {
      h.set("x-vercel-ip-city", input);
      expect(approximateLocation(h, true)).toBe("Việt Nam");
    }
    expect(approximateLocation(new Headers(), true)).toBeNull();
    expect(sessionTime(new Date("2026-12-29T18:42:00Z"))).toBe(
      "01:42, 30/12/2026",
    );
  });
  it("limits writes to the active owner's session without renewing it", async () => {
    const db = await createTestDatabase();
    const now = new Date("2026-12-29T12:00Z"),
      expiresAt = new Date(now.getTime() + 3600000);
    await db.insert(user).values({
      id: "a",
      name: "Example",
      username: "a",
      email: "a@example.invalid",
    });
    await db
      .insert(session)
      .values({ id: "s", token: "test", userId: "a", expiresAt });
    const actor = { id: "a", sessionId: "s" };
    await recordActivity(db, { ...actor, id: "b" }, "X", now);
    await recordActivity(db, actor, "Y", now);
    await recordActivity(db, actor, "Z", new Date(now.getTime() + 59000));
    expect((await db.select().from(session))[0]).toMatchObject({
      lastLocation: "Y",
      lastActiveAt: now,
      expiresAt,
    });
    await recordActivity(db, actor, null, new Date(now.getTime() + 60000));
    await recordActivity(db, actor, "expired", expiresAt);
    expect((await db.select().from(session))[0]).toMatchObject({
      lastLocation: null,
      lastActiveAt: new Date(now.getTime() + 60000),
      expiresAt,
    });
  });
});
