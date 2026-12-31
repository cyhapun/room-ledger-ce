// Run from the project root with a fresh, private results directory outside Git.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, realpathSync } from "node:fs";
import { resolve, sep } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { chromium } from "playwright-core";
import { evaluate } from "./evaluate-staging.mjs";

const root = process.argv[2];
assert(root, "Supply an output directory for synthetic results");
mkdirSync(root, { recursive: true, mode: 0o700 });
assert(
  !realpathSync(root).startsWith(resolve(".") + sep) &&
    realpathSync(root) !== resolve("."),
);
const batch = process.argv.find((argument) => argument.startsWith("--cases="));
const caseIds = batch?.slice("--cases=".length).split(",").map(Number);
if (caseIds)
  assert(
    caseIds.every((id) => Number.isInteger(id) && id > 0),
    "Invalid hosted case",
  );
const mode = process.argv.find((argument) => argument.startsWith("--mode="));
if (mode)
  assert.equal(mode, "--mode=v1.5", "The focused release test supports V1.5");
const base = "https://room-ledger-demo.vercel.app";
const viewport = { width: 1280, height: 880 };
const options = { channel: "chrome", headless: false };
const browser = process.argv.includes("--keep-test-session")
  ? undefined
  : await chromium.launch(options);
const context = browser
  ? await browser.newContext({ viewport })
  : await chromium.launchPersistentContext(resolve(root, "test-chrome"), {
      ...options,
      viewport,
    });
try {
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(`${base}/assistant`);
  await page.waitForFunction(
    () =>
      location.origin === "https://room-ledger-demo.vercel.app" &&
      (location.pathname === "/" ||
        !!document.querySelector('textarea[name="message"]')),
    null,
    { timeout: 720000 },
  );
  await page.goto(`${base}/assistant`);
  await page.getByRole("combobox", { name: "Quyền riêng tư" }).waitFor();
  if (process.argv.includes("--wait-for-deployment")) {
    // The operator creates this marker only after verifying the target commit.
    const deploymentDeadline = Date.now() + 720000;
    while (!existsSync(resolve(root, "deployment-ready"))) {
      assert(Date.now() < deploymentDeadline, "Staging verification timed out");
      await pause(5000);
    }
    await page.reload();
  }
  const hybridOption = page.locator(
    'select[aria-label="Quyền riêng tư"] option[value="v1.5"]',
  );
  const deadline = Date.now() + 600000;
  while (!(await hybridOption.count())) {
    assert(
      Date.now() < deadline,
      "The active Staging deployment did not expose V1.5",
    );
    await pause(10000);
    await page.reload();
  }
  const button = (name) => page.getByRole("button", { name, exact: true });
  const composer = page.getByRole("textbox", { name: "Tin nhắn", exact: true });
  const readInvoices = async () => {
    const reference = await context.newPage();
    try {
      await reference.goto(`${base}/invoices?status=all&kind=monthly`);
      await reference
        .getByRole("heading", { name: "Quản lý hóa đơn", exact: true })
        .waitFor();
      const snapshot = await reference
        .locator("table tbody tr")
        .evaluateAll((rows) =>
          rows.flatMap((row) => {
            const cells = [...row.querySelectorAll("td")];
            const room = Number(
              cells[0]?.textContent.match(/Phòng\s+(\d+)/)?.[1],
            );
            const date = cells[1]?.textContent.match(
              /(?<!\d)(0[1-9]|1[0-2])\/(\d{4})(?!\d)/,
            );
            const period = date ? `${date[2]}-${date[1]}` : undefined;
            const id = row
              .querySelector('a[href^="/invoices/"]:not([href*="/send"])')
              ?.getAttribute("href")
              ?.split("/")[2];
            const amount = (text) => Number(text?.replace(/[^0-9]/g, "") || 0);
            const due = cells[4]?.textContent.includes("Thu ")
              ? amount(cells[4].textContent)
              : 0;
            return room && period && id
              ? [
                  {
                    room,
                    period,
                    id,
                    due,
                    total: amount(cells[2]?.textContent),
                    paid: amount(cells[3]?.textContent),
                  },
                ]
              : [];
          }),
        );
      assert(
        snapshot.length,
        "The synthetic invoice baseline is empty or unreadable",
      );
      return snapshot;
    } finally {
      await reference.close();
    }
  };
  const before = await readInvoices();
  assert(before.length > 1, "No monthly invoice reference rows on Staging.");

  const canonical = (rows) =>
    JSON.stringify([...rows].sort((a, b) => a.id.localeCompare(b.id)));
  await evaluate({
    page,
    button,
    composer,
    base,
    root,
    pause,
    before,
    readInvoices,
    canonical,
    caseIds,
    modes: mode ? ["v1.5"] : undefined,
  });
} finally {
  if (browser) await browser.close();
  else await context.close();
}
