import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createInterface } from "node:readline";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { chromium } from "playwright-core";
import { rooms } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { createAccount } from "@/domain/accounts/service";
import { checkAssistantPrivacy, checkScreens } from "./screens";

const secret = () => randomBytes(32).toString("base64");

// Isolated ports and random credentials. Never connect to a configured database.
async function run() {
  const guest = process.env.ASSISTANT_GUEST_BROWSER === "1";
  const privacy = process.env.ASSISTANT_PRIVACY_BROWSER === "1";
  const db = await createTestDatabase();
  if (guest)
    await db.$client.exec(readFileSync("scripts/cloud/guest.sql", "utf8"));
  if (privacy)
    await db
      .insert(rooms)
      .values({ number: "9", listPrice: 2000000 })
      .onConflictDoNothing();
  const password = secret();
  await createAccount(
    db,
    { id: null, source: "cli" },
    { username: "owner", role: "admin", password },
  );
  const host = "127.0.0.1";
  const socket = new PGLiteSocketServer({
    db: db.$client,
    host,
    port: 0,
    maxConnections: 40,
  });
  await socket.start();
  const server = createServer();
  server.listen(0, host);
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Missing test port");
  const { port } = address;
  const baseURL = `http://${host}:${port}`;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  const app = spawn(
    process.execPath,
    [
      require.resolve("next/dist/bin/next"),
      "start",
      "--hostname",
      host,
      "--port",
      String(port),
    ],
    {
      stdio: ["ignore", "pipe", "inherit"],
      env: {
        PATH: process.env.PATH,
        NODE_ENV: "production",
        DATABASE_URL: `postgresql://postgres:postgres@${socket.getServerConn()}/postgres`,
        BETTER_AUTH_URL: baseURL,
        DEMO_BROWSER_TEST: "1",
        ASSISTANT_GUEST: guest ? "1" : "0",
        GEMINI_API_KEY: guest ? "dummy" : "",
        ASSISTANT_GEMINI: guest || privacy ? "1" : "0",
        ASSISTANT_LEDGER: guest || privacy ? "1" : "0",
        VERCEL_PROJECT_PRODUCTION_URL: "room-ledger-demo.vercel.app",
        BETTER_AUTH_SECRET: secret(),
        DATA_ENCRYPTION_KEY: secret(),
        NEXT_TELEMETRY_DISABLED: "1",
        BANK_CODE: "000000",
        BANK_NAME: "Test",
        BANK_ACCOUNT_NUMBER: "000000",
        BANK_ACCOUNT_HOLDER: "TEST",
      },
    },
  );
  const exit = once(app, "exit");
  try {
    for await (const line of createInterface({ input: app.stdout })) {
      if (line.includes("Ready in")) break;
    }
    if (app.exitCode !== null)
      throw new Error("Failed to start the local build");
    const probe = await fetch(`${baseURL}/login`);
    if (!probe.ok) throw new Error("Sign-in page failed");

    for (const path of [
      "/",
      "/accounts",
      "/rooms",
      "/tenants",
      "/contracts",
      "/invoices",
      "/readings",
      "/prices",
      "/security",
      "/contracts/test/settle",
      "/invoices/test",
    ]) {
      const response = await fetch(baseURL + path, { redirect: "manual" });
      if (
        response.status !== 307 ||
        response.headers.get("location") !== "/login"
      )
        throw new Error(
          `Expected login redirect for ${path}, received ${response.status}`,
        );
    }
    for (const path of [
      "/contracts/test/photos/test",
      "/invoices/test/image",
    ]) {
      const response = await fetch(baseURL + path, { redirect: "manual" });
      if (response.status !== 401)
        throw new Error(`Expected private image at ${path}`);
    }
    const activity = await fetch(`${baseURL}/api/activity`, {
      method: "POST",
      headers: { origin: baseURL, "x-room-activity": "1" },
    });
    if (activity.status !== 401 && activity.status !== 403)
      throw new Error(`Expected private activity endpoint: ${activity.status}`);
    const registration = await fetch(`${baseURL}/api/auth/sign-up/email`, {
      method: "POST",
    });
    if (registration.status !== 404)
      throw new Error("Unexpected registration endpoint");

    const browser = await chromium.launch({ channel: "chrome" });
    try {
      for (const width of [375, 1280]) {
        if (guest) {
          const page = await browser.newPage({
            viewport: { width, height: 800 },
          });
          await page.goto(`${baseURL}/login`);
          await page.getByRole("button", { name: "Trải nghiệm ngay" }).click();
          await page.waitForURL(`${baseURL}/assistant`);
          await page.getByText("Bản thử riêng · Còn 10/10 tin nhắn").waitFor();
          if (
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            )
          )
            throw new Error("Guest overflow");
          const forged = await page.request.post(`${baseURL}/api/demo`, {
            headers: { origin: "https://external.example", "x-room-demo": "1" },
          });
          if (forged.status() !== 403 || forged.headers()["set-cookie"])
            throw new Error("Demo session accepted an external origin");
          const account = await page.request.get(`${baseURL}/accounts`, {
            maxRedirects: 0,
          });
          if (account.status() !== 307 || account.headers().location !== "/")
            throw new Error("Demo guest reached administrative accounts");
          await page.close();
          console.log("Guest onboarding passed", width);
        } else if (privacy)
          await checkAssistantPrivacy(browser, baseURL, password, width);
        else await checkScreens(browser, baseURL, password, width);
      }
    } finally {
      await browser.close();
    }
  } finally {
    app.kill();
    await exit;
    await socket.stop();
    await db.$client.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
