import assert from "node:assert/strict";
import type { Browser, Page } from "playwright-core";

export async function checkKnowledge(
  browser: Browser,
  baseURL: string,
  password: string,
  width: number,
) {
  const context = await browser.newContext({
    baseURL,
    viewport: { width, height: 850 },
    colorScheme: width < 600 ? "dark" : "light",
  });
  const restricted = await browser.newContext({ baseURL });
  const key = `browser-guide-${width}`;
  const title = `Quy trình giả lập ${width}`;
  const original =
    'Bản gốc kiểm thử.\n\n<script id="knowledge-test">neverRun()</script>';
  const revised = "Nội dung bản nháp mới, chỉ sử dụng sau khi xuất bản.";
  const detail = `/knowledge/${key}`;
  const button = (page: Page, name: string) =>
    page.getByRole("button", { name, exact: true });
  const open = async (page: Page, path: string) => {
    await page.goto(path);
    await page.waitForLoadState("load");
  };
  const login = async (page: Page, username: string) => {
    await open(page, "/login");
    await page.locator('[name="username"]').fill(username);
    await page.locator('[name="password"]').fill(password);
    await button(page, "Đăng nhập").click();
    await page.waitForURL(`${baseURL}/`);
  };
  const transition = async (
    page: Page,
    label: string,
    accept: string,
    state: string,
  ) => {
    await button(page, label).click();
    await button(page, accept).click();
    await page.getByText(state, { exact: true }).first().waitFor();
    await button(page, accept).waitFor({ state: "hidden" });
  };
  try {
    const page = await context.newPage();
    const another = await context.newPage();
    const limited = await restricted.newPage();
    for (const path of ["/knowledge", "/knowledge/new", detail]) {
      const anon = await limited.request.get(path, { maxRedirects: 0 });
      assert.equal(anon.status(), 307);
      assert.equal(
        new URL(anon.headers().location, baseURL).pathname,
        "/login",
      );
    }
    await login(page, "owner");
    await open(page, "/knowledge");
    await page.getByRole("link", { name: "Thêm tài liệu" }).click();
    await page.waitForURL(`${baseURL}/knowledge/new`);
    await page.getByLabel("Mã tài liệu").fill(key);
    await page.getByLabel("Tiêu đề").fill(title);
    await page.getByLabel("Mô tả ngắn").fill("Tài liệu kiểm thử cục bộ.");
    await page.getByLabel("Từ khóa").fill("quy trình, giả lập");
    await page.getByLabel("Nội dung", { exact: true }).fill(original);
    await button(page, "Lưu bản nháp").click();
    await page.waitForURL(baseURL + detail);
    await page.getByRole("heading", { name: title }).waitFor();
    await open(another, detail);
    await transition(page, "Xuất bản v1", "Xác nhận xuất bản", "Đang sử dụng");

    await another
      .getByLabel("Nội dung", { exact: true })
      .fill("Nội dung từ tab cũ.");
    await button(another, "Lưu bản nháp").click();
    await another
      .getByText("Tài liệu đã thay đổi.", { exact: false })
      .waitFor();

    await page.getByLabel("Nội dung", { exact: true }).fill(revised);
    await button(page, "Lưu bản nháp").click();
    await button(page, "Xuất bản v2").waitFor();
    await page.getByRole("heading", { name: "Đang sử dụng v1" }).waitFor();
    await page.getByText("Xem trước đoạn trợ lý có thể đọc").click();
    await page.getByRole("heading", { name: "Trích đoạn v2" }).waitFor();
    assert.equal(await page.locator("script#knowledge-test").count(), 0);
    await transition(page, "Tắt tài liệu", "Xác nhận tắt", "Đã tắt");
    await transition(page, "Bật lại", "Xác nhận bật lại", "Đang sử dụng");
    await page.getByRole("link", { name: /^Xem v2,/ }).click();
    await page.getByRole("heading", { name: "Nội dung v2" }).waitFor();
    await transition(
      page,
      "Khôi phục v2",
      "Xác nhận khôi phục",
      "Đang sử dụng",
    );
    await page.getByText("Đang dùng v4", { exact: false }).first().waitFor();
    await page.getByRole("link", { name: /^Xem v1,/ }).click();
    await page.getByRole("heading", { name: "Nội dung v1" }).waitFor();
    const old = page
      .getByRole("heading", { name: "Nội dung v1" })
      .locator("..")
      .locator("pre");
    assert.equal((await old.textContent())?.replaceAll("\r\n", "\n"), original);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await open(page, "/knowledge");
    await page.getByLabel("Tìm tài liệu").fill(title);
    await page.getByLabel("Trạng thái").selectOption("published");
    await button(page, "Lọc").click();
    await page.getByRole("link", { name: title }).waitFor();
    await login(limited, "trial_sample");
    for (const path of ["/knowledge", "/knowledge/new", detail]) {
      const response = await limited.request.get(path, { maxRedirects: 0 });
      assert.equal(response.status(), 307);
      assert.equal(new URL(response.headers().location, baseURL).pathname, "/");
    }
    console.log(
      `${width} Knowledge administration, revision history and restricted access passed`,
    );
  } finally {
    await restricted.close();
    await context.close();
  }
}
