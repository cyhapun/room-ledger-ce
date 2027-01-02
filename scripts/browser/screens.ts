import assert from "node:assert/strict";
import type { Browser, Page } from "playwright-core";
import sharp from "sharp";
import { addMonths, periodOf } from "@/domain/billing/period";
import { today } from "@/lib/dates";

function controls(page: Page) {
  const field = (name: string) => page.locator(`[name="${name}"]`);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const see = async (text: string) =>
    page
      .getByText(text, { exact: false })
      .filter({ visible: true })
      .first()
      .waitFor();
  const go = async (path: string) => {
    await page.goto(path);
    await page.waitForLoadState("load");
  };
  const login = async (user: string, password: string) => {
    await go("/login");
    await see("Thử nghiệm · Dữ liệu giả");
    await field("username").fill(user);
    await field("password").fill(password);
    await button("Đăng nhập").click();
    await page.waitForURL("**/");
    await see("Kỳ hạn tháng này");
  };
  return { field, button, see, go, login };
}

export async function checkScreens(
  browser: Browser,
  baseURL: string,
  password: string,
  width: number,
) {
  const phone = width < 600;
  const options = {
    baseURL,
    viewport: { width, height: 850 },
    isMobile: phone,
    hasTouch: phone,
  };
  const context = await browser.newContext({
    ...options,
    colorScheme: phone ? "dark" : "light",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6500);
  const { field, button, see, go, login } = controls(page);
  await go("/backup");
  await see("Sao lưu dữ liệu nhà trọ lên Google Drive");
  for (const path of ["/backup", "/privacy"]) {
    assert.equal(new URL(page.url()).pathname, path);
    assert.equal(await page.locator("script, form").count(), 0);
    assert(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          Array.from(document.images).every((image) => image.naturalWidth > 0),
      ),
    );
    const destination = path === "/backup" ? "/privacy" : "/backup";
    await page.locator(`nav a[href="${destination}"]`).first().click();
    await page.waitForURL(new URL(destination, baseURL).href);
  }
  const room = String(width);
  const signer = `Khách Thử ${width}`;
  const period = addMonths(periodOf(today()), -1);
  const start = `${period}-01`;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`);
  });
  const check = async (label: string) => {
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    assert.ok(overflow <= 1, `${label} overflows by ${overflow}px`);
    assert.deepEqual(errors, []);
    console.log(width, label);
  };
  await go("/login");
  await see("Liên hệ tác giả");
  assert.equal(await button("Trải nghiệm ngay").count(), 0);
  await login("trial_sample", password);
  await go("/rooms/new");
  assert.equal(new URL(page.url()).pathname, "/rooms");
  for (const path of ["/accounts", "/security", "/assistant"]) {
    await go(path);
    assert.equal(new URL(page.url()).pathname, "/");
  }
  await button("Tài khoản trial_sample").click();
  assert.equal(await page.getByText("Bảo mật và thiết bị").count(), 0);
  await page.getByRole("menuitem", { name: "Đăng xuất" }).click();
  await page.waitForURL("**/login");
  await go("/invoices");
  assert.equal(new URL(page.url()).pathname, "/login");
  await check("Read-only demo, account isolation and exit");
  await login("owner", password);
  await see("Thử nghiệm · Dữ liệu giả");
  if (phone) {
    await button("Mở menu").click();
    const menu = page.getByRole("dialog", { name: "Menu", exact: true });
    await menu.waitFor();
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
  }
  await check("Sign in and navigation");
  await go("/assistant");
  await button("Tạo hóa đơn phòng 9").click();
  await see("Chỉ số trước là 12.450");
  await see("Cần chỉ số điện");
  for (const value of ["12111", "tui nhầm á, 12333"]) {
    await field("message").fill(value);
    await button("Gửi").click();
    await see(
      value === "12111" ? "Chỉ số vừa nhập 12.111" : "Chỉ số vừa nhập 12.333",
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Xác nhận mô phỏng", exact: true })
        .count(),
      0,
    );
  }
  await field("message").fill("12.548");
  await button("Gửi").click();
  await see("Bạn muốn ghi chỉ số 12548 đúng không?");
  await see("Chờ xác nhận cách đọc số");
  assert.equal(
    await page
      .getByRole("button", { name: "Xác nhận mô phỏng", exact: true })
      .count(),
    0,
  );
  await button("Đúng, dùng chỉ số này").click();
  await see("Chờ bạn xác nhận");
  await see("2.373.600 đ");
  await check("Assistant preview");
  await page.reload();
  await see("2.373.600 đ");
  await button("Xác nhận mô phỏng").click();
  await see("Đã xác nhận mô phỏng");
  await field("message").waitFor();
  if (phone) await button("Mở lịch sử").click();
  const history = page.getByRole("complementary", {
    name: "Lịch sử trò chuyện",
  });
  await history
    .getByRole("button", { name: "Tạo hóa đơn phòng 9", exact: true })
    .click();
  if (phone) await history.waitFor({ state: "hidden" });
  if (phone) await button("Mở lịch sử").click();
  const trigger = button("Tùy chọn Tạo hóa đơn phòng 9");
  const menu = page.getByRole("menu", { name: "Tùy chọn Tạo hóa đơn phòng 9" });
  await trigger.click();
  await menu.waitFor();
  const anchor = await trigger.boundingBox();
  const popup = await menu.boundingBox();
  assert(anchor && popup);
  assert(
    popup.y >= anchor.y + anchor.height,
    "Conversation menu must open below the first row",
  );
  assert(
    popup.x >= 0 && popup.x + popup.width <= width,
    "Conversation menu must fit the viewport",
  );
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "hidden" });
  await trigger.press("Enter");
  await menu.getByRole("menuitem", { name: "Xóa cuộc trò chuyện" }).click();
  const deletion = page.getByRole("dialog", { name: "Xóa cuộc trò chuyện?" });
  await deletion
    .getByText("Tạo hóa đơn phòng 9", { exact: false })
    .last()
    .waitFor();
  await deletion.getByRole("button", { name: "Giữ lại" }).click();
  await deletion.waitFor({ state: "hidden" });
  await trigger.click();
  await menu.getByRole("menuitem", { name: "Xóa cuộc trò chuyện" }).click();
  await deletion
    .getByRole("button", { name: "Xóa cuộc trò chuyện này" })
    .click();
  await page
    .getByRole("heading", { name: "Hôm nay bạn cần làm gì?" })
    .waitFor();
  await button("Tạo hóa đơn phòng 9").waitFor();
  await check("Isolated assistant rehearsal");
  await go("/security");
  await see("Phiên hiện tại");
  await see("Hoạt động gần nhất lúc");
  await see("Chưa xác định được vị trí");
  await check("Personal session details");
  await go("/rooms/new");
  await field("number").fill(room);
  await field("listPrice").fill("1.5");
  await button("Lưu").click();
  await see("Cần nhập số nguyên");
  assert.equal(await field("number").inputValue(), room);
  await field("listPrice").fill("2000000");
  await button("Lưu").click();
  await page.waitForURL(/rooms\/[a-f0-9-]{36}$/);
  const roomPath = new URL(page.url()).pathname;
  await check("Room creation and invalid price");
  const stalePage = await page.context().newPage();
  stalePage.setDefaultTimeout(6500);
  const stale = controls(stalePage);
  await stale.go(`${roomPath}/edit`);
  await go(`${roomPath}/edit`);
  await field("listPrice").fill("2001000");
  await button("Lưu").click();
  await page.waitForURL(`**${roomPath}`);
  await stale.button("Lưu").click();
  await stale.see("Thông tin đã thay đổi");
  await go(`${roomPath}/edit`);
  assert.equal(await field("listPrice").inputValue(), "2.001.000");
  await field("listPrice").fill("2000000");
  await button("Lưu").click();
  await page.waitForURL(`**${roomPath}`);
  await go(`${roomPath}/edit`);
  await button("Ngừng dùng phòng này").click();
  await button("Thôi").click();
  await button("Ngừng dùng phòng này").click();
  await button("Ngừng dùng").click();
  await page.waitForURL("**/rooms");
  await go(`${roomPath}/edit`);
  await button("Dùng lại phòng này").click();
  await button("Dùng lại").click();
  await page.waitForURL(`**${roomPath}`);
  await check("Archive, cancel and restore");
  await go("/prices");
  await field("roomId").selectOption(roomPath.split("/")[2]);
  await field("period").selectOption(period);
  await field("electricityPrice").fill("3000");
  await field("waterFee").fill("50000");
  await button("Thêm giá").click();
  await see("Đã thêm giá mới");
  const price = page
    .getByRole("listitem")
    .filter({ hasText: `Riêng phòng ${room}` })
    .getByRole("button", { name: "Xóa" });
  await price.click();
  await see(`Xóa giá riêng phòng ${room}`);
  await button("Thôi").click();
  await price.click();
  await price.click();
  await see("Đã xóa giá");
  await field("roomId").selectOption(roomPath.split("/")[2]);
  await field("period").selectOption(period);
  await field("electricityPrice").fill("3000");
  await field("waterFee").fill("50000");
  await button("Thêm giá").click();
  await see("Đã thêm giá mới");
  await check("Room tariff, cancel deletion and replace unused price");
  await go("/tenants/new");
  await field("fullName").fill(signer);
  await field("birthYear").fill("2e3");
  await field("phone").fill("abc");
  await button("Lưu").click();
  await see("Số điện thoại không đúng");
  await field("phone").fill("0900000123");
  await field("birthYear").fill("1995");
  await button("Lưu").click();
  await page.waitForURL(/tenants\/[a-f0-9-]{36}$/);
  const tenantPath = new URL(page.url()).pathname;
  await see("•••123");
  await button("Hiện đầy đủ").click();
  await see("0900000123");
  await button("Che lại số").click();
  assert.equal(await page.locator('a[href^="tel:"]').count(), 0);
  await stale.go(tenantPath);
  await field("phone").fill("0901000123");
  await button("Lưu").click();
  await see("Đã lưu khách thuê");
  await stale.button("Lưu").click();
  await stale.see("Thông tin đã thay đổi");
  await button("Hiện đầy đủ").click();
  await see("0901000123");
  await check("Tenant validation, masked numbers and stale edits");
  await go(`/contracts/new?tenant=${tenantPath.split("/")[2]}`);
  await field("roomId").selectOption(roomPath.split("/")[2]);
  await field("startDate").fill(start);
  await field("agreedDeposit").fill("1000000");
  await field("deposit").fill("1000000");
  await field("startMeterIndex").fill("1000");
  await field("plannedEndDate").fill(start);
  await button("Lưu").click();
  await see("Ngày kết thúc phải sau");
  await field("plannedEndDate").fill(`${addMonths(period, 6)}-01`);
  await button("Lưu").click();
  await page.waitForURL(/contracts\/[a-f0-9-]{36}$/);
  const contract = new URL(page.url()).pathname;
  await check("Contract dates and retry");
  await go("/invoices/new");
  await page.getByRole("link", { name: new RegExp(signer) }).click();
  await page.waitForURL(`**${contract}/bill`);
  await button("Lập hóa đơn").click();
  await page.waitForURL(/invoices\/[a-f0-9-]{36}$/);
  await see("2.050.000 đ");
  await go(`${contract}/bill`);
  await stale.go(`${contract}/bill`);
  await stale.field("currentIndex").fill("1040");
  await field("currentIndex").fill("-1");
  assert.equal(await button("Lập hóa đơn").isDisabled(), true);
  await field("currentIndex").fill("1040.5");
  assert.equal(await button("Lập hóa đơn").isDisabled(), true);
  await field("currentIndex").fill("25");
  await see("nhỏ hơn");
  await field("meterReplaced").check();
  await field("finalIndex").fill("1015");
  await see("2.170.000 đ");
  await field("meterReplaced").uncheck();
  await see("nhỏ hơn");
  await field("currentIndex").fill("1040");
  await button("Lập hóa đơn").click();
  await page.waitForURL(/invoices\/[a-f0-9-]{36}$/);
  const invoice = new URL(page.url()).pathname;
  await see("2.170.000 đ");
  await stale.button("Lập hóa đơn").click();
  await stale.see("Đã có hóa đơn tháng");
  await check("Invoice, meter replacement and repeat billing");
  await go(`${invoice}/send`);
  const image = page.locator('img[alt^="Hóa đơn"]');
  await image.evaluate((node: HTMLImageElement) => node.decode());
  await check("Invoice image");

  await go("/contracts");
  const contractRow = page.getByRole("row").filter({ hasText: signer });
  // The reading just saved belongs to the current billing period.
  // There was no separate monthly reading on the initial invoice.
  for (const label of ["Chỉ số điện tháng trước", "Tiêu thụ tháng trước"]) {
    const section = contractRow.getByRole("cell").filter({ hasText: label });
    if (width < 1280) await section.getByText("—", { exact: true }).waitFor();
  }
  assert.ok((await contractRow.getByText("—", { exact: true }).count()) >= 2);
  const exportButton = page.getByRole("link", { name: "In danh sách (ảnh)" });
  for (const [scheme, background] of [
    ["light", [244, 247, 251]],
    ["dark", [11, 17, 32]],
  ] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await exportButton
      .and(page.locator(`a[href*="scheme=${scheme}"]`))
      .waitFor();
    const exportPath = await exportButton.getAttribute("href");
    assert.ok(exportPath);
    const picture = await page.request.get(exportPath);
    assert.equal(picture.status(), 200);
    assert.match(picture.headers()["content-type"], /^image\/png/);
    assert.match(picture.headers()["cache-control"], /no-store/);
    const bytes = await picture.body();
    assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    const pixel = await sharp(bytes)
      .extract({ left: 0, top: 0, width: 1, height: 1 })
      .removeAlpha()
      .raw()
      .toBuffer();
    assert.deepEqual([...pixel], [...background]);
  }
  await page.emulateMedia({ colorScheme: null });
  assert.equal(await exportButton.getAttribute("target"), "_blank");
  await check("Previous-month electricity and contract list image");

  await go("/prices");
  await price.click();
  await price.click();
  await see("Giá này có thể đã được dùng");
  await go("/invoices");
  const quick = page
    .getByRole("button", { name: new RegExp(`Thu đủ hóa đơn phòng ${room},`) })
    .first();
  await quick.click();
  await button("Thôi").waitFor();
  assert.equal(
    await button("Thôi").evaluate((el) => el === document.activeElement),
    true,
  );
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await check("Protect billed price and dismiss quick payment");
  await stale.go("/invoices");
  await stalePage
    .getByRole("button", { name: new RegExp(`Thu đủ hóa đơn phòng ${room},`) })
    .first()
    .click();
  await go(invoice);
  await field("amount").fill("2200000");
  await button("Ghi thu tiền").click();
  await see("vượt quá");
  await field("amount").fill("1000000");
  await button("Ghi thu tiền").click();
  await see("1.170.000 đ");
  await stale.button("Tiền mặt").click();
  await stale.see("Số tiền còn lại đã thay đổi");
  await stale.button("Thôi").click();
  await go("/");
  const ranking = page.locator('[data-slot="card"]').filter({
    has: page.getByRole("heading", { name: "Doanh thu theo hợp đồng" }),
  });
  assert.equal(
    await ranking
      .getByRole("button", { name: "Tất cả", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  for (const title of [
    "Doanh thu theo hợp đồng",
    "Thời gian thuê theo phòng",
  ]) {
    const card = page
      .locator('[data-slot="card"]')
      .filter({ has: page.getByRole("heading", { name: title }) });
    const row = card.locator("li button").filter({ hasText: signer });
    if (phone) await row.tap();
    else await row.hover();
    const details = page.getByRole("dialog");
    await details.getByText("Ngày bắt đầu").waitFor();
    await details.getByText("Thời gian thuê", { exact: true }).waitFor();
    assert.match(
      (await details
        .getByRole("link", { name: "Xem hợp đồng" })
        .getAttribute("href")) ?? "",
      /^\/contracts\//,
    );
    if (title.startsWith("Doanh"))
      await details.getByText("Thực thu · Tất cả").waitFor();
    if (phone) await button("Đóng chi tiết").tap();
    else await page.keyboard.press("Escape");
    await details.waitFor({ state: "hidden" });
  }
  await ranking.getByRole("button", { name: "30 ngày" }).click();
  const entry = ranking.locator("li button").filter({ hasText: signer });
  await entry.focus();
  await page.keyboard.press("Enter");
  await see("Thực thu · 30 ngày");
  await page.keyboard.press("Escape");
  await check("Contract details on hover, touch and keyboard");
  await go(invoice);
  await button("Hủy hóa đơn này").click();
  await field("reason").fill("Nhầm");
  await button("Hủy hóa đơn").click();
  await see("Cần hoàn tác");
  await button("Thôi").click();
  await button("Hủy hóa đơn này").click();
  assert.equal(await field("reason").inputValue(), "");
  await button("Thôi").click();
  await go(`${invoice}/correct`);
  await field("currentIndex").fill("999");
  await see("nhỏ hơn");
  await field("currentIndex").fill("1050");
  await see("1.200.000 đ");
  await button("Lưu hóa đơn mới").click();
  await page.waitForURL(/invoices\/[a-f0-9-]{36}$/);
  const corrected = new URL(page.url()).pathname;
  assert.notEqual(invoice, corrected);
  assert.equal((await page.request.get(`${invoice}/image`)).status(), 404);
  await button("Hoàn tác").click();
  await field("reason").fill("Nhầm giao dịch");
  await button("Hoàn tác").click();
  await field("reason").waitFor({ state: "hidden" });
  await see("Đã hoàn tác");
  await check("Payment, protected cancellation, correction and reversal");
  await go("/readings");
  await page.getByRole("searchbox").fill(room);
  await page.waitForURL(
    (url) => url.searchParams.get("q")?.startsWith("v1.") === true,
  );
  await see("50 kWh");
  await check("Reading history");
  for (const path of ["/rooms", "/tenants", "/contracts", "/invoices"]) {
    await go(path);
    await page.getByRole("searchbox").fill(`khach thu ${room}`);
    await page.waitForURL((url) => url.searchParams.has("q"));
    assert.ok(!decodeURIComponent(page.url()).includes("khach"));
    await see(signer);
    if (path === "/contracts") {
      const href = await page
        .getByRole("link", { name: "In danh sách (ảnh)" })
        .getAttribute("href");
      assert.ok(href);
      assert.equal(
        new URL(href, page.url()).searchParams.get("q"),
        new URL(page.url()).searchParams.get("q"),
      );
      assert.equal((await page.request.get(href)).status(), 200);
      assert.equal(
        (await page.request.get("/contracts/image?q=invalid")).status(),
        400,
      );
    }
    await check(`Search ${path}`);
  }
  await go(`${roomPath}/edit`);
  await button("Ngừng dùng phòng này").click();
  await button("Ngừng dùng").click();
  await see("Phòng đang có hợp đồng");
  await go(tenantPath);
  await button("Ẩn khách này").click();
  await button("Ẩn").click();
  await see("Khách đang có hợp đồng");
  await check("Occupied room and tenant stay active");
  await go(contract);
  await button("Gia hạn").click();
  await button("Không hẹn ngày").click();
  await button("Xác nhận bỏ ngày").waitFor();
  await button("Thôi").click();
  await button("Gia hạn").click();
  const modal = page.getByRole("dialog");
  await field("plannedEndDate").fill(start);
  await modal.getByRole("button", { name: "Gia hạn" }).click();
  await see("Ngày mới phải sau");
  await field("plannedEndDate").fill(`${addMonths(period, 12)}-01`);
  await modal.getByRole("button", { name: "Gia hạn" }).click();
  await modal.waitFor({ state: "hidden" });
  await check("Renewal and invalid end date");
  await stale.go(`${contract}/edit`);
  await button("Thêm người ở").click();
  await field("fullName").fill("Người ở cùng");
  await button("Thêm").click();
  await see("Người ở (2)");
  await stale.field("rent").fill("1999000");
  await stale.button("Lưu").click();
  await stale.see("Thông tin đã thay đổi");
  await stale.go("/");
  await go(contract);
  await see("Người ở (2)");
  await button("Đã chuyển đi").click();
  await button("Thôi").click();
  await button("Đã chuyển đi").click();
  await button("Đã chuyển đi").click();
  await see("Người ở (1)");
  await check("Add, cancel and remove an occupant");
  const file = page.locator('input[type="file"]');
  const png = await page.locator("h1").first().screenshot();
  const valid = { name: "fixture.png", mimeType: "image/png", buffer: png };
  await file.setInputFiles([
    valid,
    {
      name: "bad.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("invalid"),
    },
  ]);
  await see("Không mở được ảnh");
  await go(contract);
  await see("Chưa có ảnh");
  await file.setInputFiles(valid);
  const photo = page.getByRole("img", { name: "Ảnh hợp đồng 1" });
  await photo.waitFor();
  const photoURL = await photo.getAttribute("src");
  assert.ok(photoURL);
  assert.equal((await page.request.get(photoURL)).status(), 200);
  await check("Reject a broken photo and open a valid one");

  const username = `viewer${width}`;
  await go("/accounts/new");
  await field("username").fill(username);
  await field("password").fill("short");
  await button("Lưu").click();
  await see("Cần ít nhất");
  assert.equal(await field("password").inputValue(), "");
  await field("password").fill(password);
  await button("Lưu").click();
  await page.waitForURL("**/accounts");
  const accountLink = page.getByRole("link", {
    name: `Sửa tài khoản ${username}`,
  });
  const accountPath = await accountLink.getAttribute("href");
  assert.ok(accountPath);
  const viewer = await browser.newPage(options);
  viewer.setDefaultTimeout(6500);
  const other = controls(viewer);
  await other.login(username, password);
  await other.go(contract);
  await other.see("Tài khoản chỉ xem không mở được");
  assert.equal(await other.button("Gia hạn").count(), 0);
  assert.equal((await viewer.request.get(photoURL)).status(), 403);
  await other.go("/accounts");
  await viewer.waitForURL("**/");
  await go(accountPath);
  await stale.go(accountPath);
  await field("role").selectOption("manager");
  await button("Lưu").click();
  await page.waitForURL("**/accounts");
  await other.go(contract);
  await other.button("Gia hạn").waitFor();
  await stale.button("Khóa tài khoản này").click();
  await stale.button("Khóa").click();
  await stale.see("Thông tin đã thay đổi");
  await stalePage.close();
  await other.go("/accounts");
  await viewer.waitForURL("**/");
  await go(accountPath);
  await button("Khóa tài khoản này").click();
  await button("Khóa").click();
  await page.waitForURL("**/accounts");
  await other.go(contract);
  await viewer.waitForURL("**/login");
  await viewer.close();
  await go(accountPath);
  await field("password").fill(password);
  await button("Đặt mật khẩu").click();
  await page.waitForURL("**/accounts");
  await check("Account creation, access, role change, lock and recovery");
  await go(contract);
  await button("Gỡ ảnh").click();
  await button("Thôi").click();
  await photo.waitFor();
  await button("Gỡ ảnh").click();
  await button("Gỡ ảnh").click();
  await see("Chưa có ảnh");
  assert.equal((await page.request.get(photoURL)).status(), 404);
  await go(`${contract}/settle`);

  await field("currentIndex").fill("1049");
  await button("Xem trước").click();
  await see("nhỏ hơn");
  await field("currentIndex").fill("1060");
  await button("Thêm khoản").click();
  await field("chargeDescription-0").fill("Nhập nhầm");
  await button("Xem trước").click();
  await see("Cần nhập ô này");
  await field("chargeAmount-0").fill("25000");
  await button("Xem trước").click();
  await see("Xác nhận thanh lý");
  await button("Bỏ khoản 1").click();
  assert.equal(await button("Xác nhận thanh lý").count(), 0);
  await button("Thêm khoản").click();
  assert.equal(await field("chargeAmount-0").inputValue(), "");
  await button("Xem trước").click();
  await see("Xác nhận thanh lý");
  await field("note").fill("Kiểm tra");
  assert.equal(await button("Xác nhận thanh lý").count(), 0);
  await button("Xem trước").click();
  await field("reviewed").check();
  await button("Xác nhận thanh lý").click();
  await page.waitForURL(/invoices\/[a-f0-9-]{36}$/);
  const settlement = new URL(page.url()).pathname;
  await go(tenantPath);
  await button("Ẩn khách này").click();
  await button("Ẩn").click();
  await page.waitForURL("**/tenants");
  await go(settlement);
  await button("Hủy thanh lý").click();
  await field("reason").fill("Kiểm tra");
  await button("Hủy thanh lý").click();
  await see("hiện lại khách");
  await go(tenantPath);
  await button("Hiện lại khách này").click();
  await button("Hiện lại").click();
  await see("Đã hiện lại khách thuê");
  await go(settlement);
  await button("Hủy thanh lý").click();
  await field("reason").fill("Kiểm tra");
  await button("Hủy thanh lý").click();
  await see("Lý do hủy: Kiểm tra");
  assert.equal(await field("reason").count(), 0);
  await go(corrected);
  await see("2.200.000 đ");
  assert.equal(await field("amount").inputValue(), "2.200.000");
  await check("Photo removal, settlement and restored debt");
  await go("/invoices");
  await quick.click();
  await button("Tiền mặt").click();
  await see("Đã thu 2.200.000 đ");
  await go(corrected);
  assert.equal(await field("amount").count(), 0);
  await check("Collect full balance once and verify after navigation");
  await checkBilling(page, width, check);
  await go("/");
  await page.locator("summary").first().click();
  await button("Tài khoản owner").click();
  await page
    .getByRole("menuitemradio", { name: phone ? "Sáng" : "Tối" })
    .click();
  await page
    .locator(`html[data-theme="${phone ? "light" : "dark"}"]`)
    .waitFor();
  await check("Dashboard chart data and theme");
  if (
    (await button("Tài khoản owner").getAttribute("aria-expanded")) !== "true"
  )
    await button("Tài khoản owner").click();
  await page.getByRole("menuitem", { name: "Đăng xuất" }).click();
  await page.waitForURL("**/login");
  assert.equal((await page.request.get(`${corrected}/image`)).status(), 401);
  assert.equal((await page.request.get("/contracts/image")).status(), 401);
  await check("Sign out and private invoice access");
  await context.close();
}

/** A paid bill becomes a credit. The tenant later leaves after a tariff change. */
async function checkBilling(
  page: Page,
  width: number,
  check: (label: string) => Promise<void>,
) {
  const { field, button, see, go } = controls(page);
  const start = addMonths(periodOf(today()), -4);
  const end = addMonths(start, 3);
  const invoiceURL = /invoices\/[a-f0-9-]{36}$/;
  await go("/rooms/new");
  await field("number").fill(`B${width}`);
  await field("listPrice").fill("2000000");
  await button("Lưu").click();
  await page.waitForURL(/rooms\/[a-f0-9-]{36}$/);
  const roomId = new URL(page.url()).pathname.split("/")[2];
  for (const period of [start, end]) {
    await go("/prices");
    await field("roomId").selectOption(roomId);
    await field("period").selectOption(period);
    await field("electricityPrice").fill(period === start ? "3500" : "4000");
    await field("waterFee").fill(period === start ? "50000" : "60000");
    await button("Thêm giá").click();
    await see("Đã thêm giá mới");
  }
  await go("/contracts/new");
  await field("roomId").selectOption(roomId);
  await button("Khách mới").click();
  await field("newTenants.1.fullName").fill(`Khách B${width}`);
  await field("startDate").fill(`${start}-01`);
  await field("startMeterIndex").fill("1000");
  await field("agreedDeposit").fill("1200000");
  await field("deposit").fill("1300000");
  await button("Lưu").click();
  await see("vượt quá cọc thỏa thuận");
  await field("deposit").fill("1000000");
  await button("Lưu").click();
  await page.waitForURL(/contracts\/[a-f0-9-]{36}$/);
  const contract = new URL(page.url()).pathname;
  await see("Cọc còn thiếu");
  await see("200.000 đ");
  for (const amount of ["2.050.000", "2.400.000"]) {
    await go(`${contract}/bill`);
    await field("note").fill("Đã nhận đủ chìa khóa");
    if (amount === "2.400.000") await field("currentIndex").fill("1100");
    await button("Lập hóa đơn").click();
    await page.waitForURL(invoiceURL);
    assert.equal(await field("amount").inputValue(), amount);
    await button("Ghi thu tiền").click();
    await field("amount").waitFor({ state: "hidden" });
  }
  const paid = new URL(page.url()).pathname;
  await go(`${paid}/correct`);
  await field("currentIndex").fill("1040");
  await see("210.000 đ");
  await button("Lưu hóa đơn mới").click();
  await page.waitForURL(invoiceURL);
  const credit = new URL(page.url()).pathname;
  assert.equal(await field("amount").inputValue(), "210.000");
  await see("Chờ hoàn tiền");
  await see("Đã nhận đủ chìa khóa");
  await see("Xem hóa đơn trước khi sửa");
  await go(`${credit}/send`);
  await page.getByRole("link", { name: "Thêm ghi chú vào ảnh" }).click();
  await page.waitForURL("**/send?note=1");
  await page
    .locator('img[src$="image?note=1"]')
    .evaluate((img: HTMLImageElement) => img.decode());
  await check("Retain payment and recognize a separate credit");
  await go(`${contract}/settle`);
  await page
    .locator('form[aria-busy="false"] [name="endedOn"]')
    .fill(`${end}-15`);
  await field(`water-${addMonths(end, 1)}`).waitFor({ state: "detached" });
  assert.equal(await page.locator('input[name^="water-"]:checked').count(), 2);
  assert.equal(await field("depositRefund").inputValue(), "1.000.000");
  await field("currentIndex").fill("1140");
  await field("electricityMode").selectOption("common");
  await field("commonPrice").fill("3700");
  await button("Xem trước").click();
  await see("520.000 đ");
  await see("Cọc chưa thu");
  await field("depositRefund").fill("1000001");
  await button("Xem trước").click();
  await see("vượt quá cọc đã nhận");
  await field("depositRefund").fill("900000");
  await button("Thêm khoản trả khách").click();
  await field("allowanceDescription-0").fill("Chuyển phòng");
  await field("allowanceAmount-0").fill("85000");
  await field("extraRefund").fill("100000");
  await button("Xem trước").click();
  await see("605.000 đ");
  await field("depositRefund").fill("0");
  await button("Xem trước").click();
  await see("295.000 đ");
  await see("Khách trả thêm");
  await field("depositRefund").fill("1000000");
  await button("Bỏ khoản trả khách 1").click();
  await field("extraRefund").fill("0");
  await button("Xem trước").click();
  await see("520.000 đ");
  await check("Partial deposit, full retention and voluntary support");
  assert.equal(await field("electricityMode").inputValue(), "common");
  await see("210.000 đ");
  await field(`water-${end}`).uncheck();
  await button("Xem trước").click();
  await see("580.000 đ");
  assert.ok(!(await field(`water-${end}`).isChecked()));
  await field(`water-${end}`).check();
  await field("electricityMode").selectOption("monthly");
  const first = field(`index-${addMonths(start, 1)}`);
  await first.fill("1070");
  const second = field(`index-${addMonths(start, 2)}`);
  await second.fill("1060");
  await button("Xem trước").click();
  await see("nhỏ hơn");
  await second.fill("1080");
  await button("Xem trước").click();
  await see("510.000 đ");
  assert.equal(await field("electricityMode").inputValue(), "monthly");
  await see("210.000 đ");
  await check("Compare shared and monthly prices and correct a falling index");
  await field("reviewed").check();
  await button("Xác nhận thanh lý").click();
  await page.waitForURL(invoiceURL);
  const settlement = new URL(page.url()).pathname;
  assert.equal(await field("amount").inputValue(), "510.000");
  await see("210.000 đ");
  await see("Khoản chủ trọ trả khách");
  await see("Chờ hoàn tiền");
  await go(`${settlement}/send`);
  await page
    .locator('img[alt^="Hóa đơn"]')
    .evaluate((img: HTMLImageElement) => img.decode());
  await go(credit);
  await button("Ghi trả tiền").click();
  await field("amount").waitFor({ state: "hidden" });
  await go(settlement);
  assert.equal(await field("amount").inputValue(), "510.000");
  assert.equal(
    await page.getByText("Còn tiền phải trả riêng cho khách").count(),
    0,
  );
  await button("Ghi trả tiền").click();
  await field("amount").waitFor({ state: "hidden" });
  await see("Hoàn tất");
  await check("Pay the old credit and settlement independently");
}

export async function checkAssistantPrivacy(
  browser: Browser,
  baseURL: string,
  password: string,
  width: number,
) {
  const context = await browser.newContext({
    baseURL,
    viewport: { width, height: 800 },
    isMobile: width < 600,
    hasTouch: width < 600,
  });
  try {
    const page = await context.newPage();
    const { field, button, login, go } = controls(page);
    await login("owner", password);
    await go("/assistant");
    const composer = field("message");
    const privacyMode = page.getByRole("combobox", { name: "Quyền riêng tư" });
    const preview = button("Xem trước tin gửi Gemini");
    const dialog = page.getByRole("dialog", {
      name: "Xem trước nội dung tin nhắn",
    });
    assert.equal(await privacyMode.inputValue(), "v1");
    const privacyNote = page.locator("#assistant-privacy-note");
    await privacyNote.waitFor({ state: "visible" });
    assert.match(await privacyNote.innerText(), /có thể được gửi tới Gemini/);
    assert.equal(
      await composer.getAttribute("aria-describedby"),
      "assistant-privacy-note",
    );
    await composer.fill("Tra cứu @Phong 9");
    if (width < 600) await button("Phòng 9").click();
    else await composer.press("Enter");
    assert.match(await composer.inputValue(), /@Phòng 9/);
    await composer.fill(`${(await composer.inputValue()).trimEnd()} x`);
    await composer.evaluate((field: HTMLTextAreaElement) =>
      field.setSelectionRange(field.value.length, field.value.length),
    );
    await composer.press("Shift+ArrowLeft");
    await button("Che đoạn đã chọn").click();
    await button("Bỏ che đoạn văn").waitFor({ timeout: 4000 });
    await preview.click();
    assert.match(await dialog.innerText(), /Tra cứu @ref_0_1\s+\[Đã che\]/);
    await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
    await button("Bỏ che đoạn văn").click();
    const request = page.waitForRequest("**/api/assistant");
    await page.route("**/api/assistant", async (route) => {
      const input = route.request().postDataJSON();
      await route.fulfill({
        contentType: "application/x-ndjson",
        body: `${JSON.stringify({
          result: {
            threads: [
              {
                id: input.id,
                revision: 1,
                privacy: input.privacy,
                state: input.privacy
                  ? {
                      status: "blocked",
                      room: 9,
                      actions: [],
                      message: "",
                      context: {
                        existingInvoiceId: "paid-january",
                        nearby: [
                          {
                            id: "paid-december",
                            period: "2026-12",
                            paid: true,
                          },
                          {
                            id: "paid-january",
                            period: "2027-01",
                            paid: false,
                            status: "partial",
                          },
                        ],
                      },
                    }
                  : { status: "idle", actions: [], message: "" },
                turns: [
                  {
                    sequence: 1,
                    question: input.event.text,
                    answer: "Phản hồi thử",
                    references: input.references,
                  },
                ],
              },
            ],
          },
        })}\n`,
      });
    });
    await button("Gửi").click();
    const protectedInput = (await request).postDataJSON();
    assert.equal(protectedInput.privacy, true);
    assert.equal(protectedInput.event.text, "Tra cứu @ref_0_1 x");
    await page.getByText("Phản hồi thử", { exact: true }).waitFor();
    assert.equal(await privacyMode.isDisabled(), true);
    const invoices = page.getByRole("region", { name: "Hóa đơn phòng 9" });
    const december = invoices.getByRole("link", {
      name: /12\/2026.*Đã thanh toán/,
    });
    const january = invoices.getByRole("link", {
      name: /01\/2027.*Đã thu một phần/,
    });
    assert.equal(
      await december.getAttribute("href"),
      "/invoices/paid-december",
    );
    assert.equal(await january.getAttribute("href"), "/invoices/paid-january");
    assert.equal(
      await page
        .getByText("Hóa đơn · Lập hóa đơn tháng", { exact: true })
        .count(),
      0,
    );
    if (width < 600) await button("Mở lịch sử").click();
    await button("Cuộc trò chuyện mới").click();
    await privacyMode.selectOption("off");
    assert.match(
      await privacyNote.innerText(),
      /được gửi nguyên văn tới Gemini/,
    );
    await composer.fill("Tra cứu phòng 9 theo dữ liệu giả");
    await preview.click();
    await dialog
      .getByText("Tra cứu phòng 9 theo dữ liệu giả", { exact: true })
      .waitFor();
    const comparisonRequest = page.waitForRequest("**/api/assistant");
    await dialog.getByRole("button", { name: "Gửi", exact: true }).click();
    const comparison = (await comparisonRequest).postDataJSON();
    assert.equal(comparison.privacy, false);
    assert.equal(comparison.event.text, "Tra cứu phòng 9 theo dữ liệu giả");
    assert.deepEqual(comparison.references, []);
    assert.notEqual(comparison.id, protectedInput.id);
    await page.getByText("Phản hồi thử", { exact: true }).last().waitFor();
    if (width < 600) await button("Mở lịch sử").click();
    await button("Cuộc trò chuyện mới").click();
    await privacyMode.selectOption("v1.5");
    await composer.fill("Ghi điện @Phong 9");
    await button("Phòng 9").click();
    await composer.fill(`${(await composer.inputValue()).trimEnd()} 12345`);
    await preview.click();
    assert.match(await dialog.innerText(), /Ghi điện @ref_0_1\s+12345/);
    const hybridRequest = page.waitForRequest("**/api/assistant");
    await dialog.getByRole("button", { name: "Gửi", exact: true }).click();
    const hybridInput = (await hybridRequest).postDataJSON();
    assert.equal(hybridInput.privacy, "v1.5");
    assert.match(hybridInput.event.text, /@ref_0_1\s+12345/);
    assert.equal(hybridInput.structured, undefined);
    await page.getByText("Phản hồi thử", { exact: true }).last().waitFor();
    if (width < 600) await button("Mở lịch sử").click();
    await button("Cuộc trò chuyện mới").click();
    await privacyMode.selectOption("v2");
    await composer.fill("Kiểm tra chỉ số");
    await page.getByLabel("Kỳ tính tiền").fill("2027-01");
    await page.getByLabel("Chỉ số điện").fill("12345");
    const privateRequest = page.waitForRequest("**/api/assistant");
    await button("Gửi").click();
    const privateInput = (await privateRequest).postDataJSON();
    assert.equal(privateInput.privacy, "v2");
    assert.equal(privateInput.event.text, "Kiểm tra chỉ số");
    assert.deepEqual(privateInput.structured, {
      period: "2027-01",
      index: "12345",
    });
    console.log(`Assistant privacy passed at ${width}px`);
  } finally {
    await context.close();
  }
}
