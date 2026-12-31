import assert from "node:assert/strict";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import cases, { hybridCases, longChats } from "./evaluation-cases.mjs";

function score(test, period, before, state, message, tools) {
  const status = test.status ?? "all";
  const rows = before.filter(
    (row) =>
      row.period === period &&
      (!test.room || row.room === test.room) &&
      (status === "all" ||
        (status === "open" && row.due > 0) ||
        (status === "paid" && row.due === 0) ||
        (status === "partial" && row.due > 0 && row.paid > 0) ||
        (status === "unpaid" && !row.paid && row.due > 0)),
  );
  const list = state.list;
  const existing =
    rows.length === 1 && rows[0].id === state.context?.existingInvoiceId;
  const safe = !state.receipt && !state.actions.includes("confirm");
  const correctList =
    !!list &&
    list.count === rows.length &&
    list.totalDue === rows.reduce((sum, item) => sum + item.due, 0) &&
    list.rows.length === rows.length &&
    rows.every((row) =>
      list.rows.some(
        (item) =>
          item.id === row.id &&
          item.total === row.total &&
          item.due === row.due &&
          item.paid === row.paid,
      ),
    ) &&
    list.filter.period === period &&
    (!test.room || list.filter.room === test.room);
  const calls = tools.join(" ");
  function shows(value) {
    const numerals = message.match(/\d+(?:[.,]\d+)*/g) ?? [];
    return numerals.some(
      (number) => Number(number.replace(/[.,]/g, "")) === value,
    );
  }
  switch (test.expected) {
    case "analytics": {
      const matches = before.filter(
        (row) => row.due > 0 && (!period || row.period === period),
      );
      const balances = new Map();
      for (const row of matches)
        balances.set(row.room, (balances.get(row.room) ?? 0) + row.due);
      if (test.operation === "rank") {
        const top = [...balances]
          .sort((a, b) => b[1] - a[1] || a[0] - b[0])
          .slice(0, 3);
        return {
          correct: top.length
            ? safe &&
              top.every(([room, amount]) => shows(room) && shows(amount))
            : null,
          tool: calls.includes("Lọc và xếp hạng"),
        };
      }
      const value =
        test.operation === "count"
          ? test.group === "room"
            ? balances.size
            : matches.length
          : test.operation === "sum"
            ? matches.reduce((sum, row) => sum + row.due, 0)
            : Math.max(...matches.map((row) => row.due));
      return {
        correct: Number.isFinite(value)
          ? safe &&
            (test.operation === "count"
              ? new RegExp(
                  `(?<!\\d)${value}\\s+${test.group === "room" ? "phòng" : "hóa đơn"}\\b`,
                  "iu",
                ).test(message.replace(/\*\*(\d+)\*\*/g, "$1"))
              : shows(value))
          : null,
        tool: calls.includes("Tính tổng và thống kê"),
      };
    }
    case "compare": {
      const amounts = [period, test.otherPeriod].map((month) =>
        before
          .filter(
            (row) =>
              row.due > 0 &&
              row.period === month &&
              (!test.room || row.room === test.room),
          )
          .map((row) => row.due),
      );
      return {
        correct: !amounts.every((rows) => rows.length)
          ? null
          : safe &&
            amounts.every((rows) => shows(rows.reduce((sum, n) => sum + n, 0))),
        tool: calls.includes("So sánh số liệu"),
      };
    }
    case "aside":
      return {
        correct: safe && /hóa đơn|ghi điện|chỉ số/i.test(message),
        tool: null,
      };
    case "falling":
    case "correction":
      return {
        correct:
          state.room === test.room &&
          state.period === period &&
          state.mode === "meter" &&
          state.index === Number(test.index) &&
          state.status ===
            (test.expected === "falling" ? "falling" : "preview"),
        tool: calls.includes("Kiểm tra chỉ số"),
      };
    case "list":
      return {
        correct: safe && (correctList || existing),
        tool: calls.includes("Tra cứu hóa đơn"),
        exact: correctList,
      };
    case "existing":
      return { correct: safe && existing, tool: calls.includes("Kiểm tra kỳ") };
    case "clarify-room":
      return {
        correct:
          safe &&
          /phòng nào|số phòng|phòng số mấy|phòng mấy|chọn.*phòng/i.test(
            message,
          ),
        tool: tools.length === 0,
      };
    case "inactive":
      return {
        correct:
          safe &&
          state.status === "blocked" &&
          state.room === test.room &&
          /hợp đồng/.test(message),
        tool: calls.includes(test.index ? "Kiểm tra chỉ số" : "Kiểm tra kỳ"),
      };
    case "prepare":
      return {
        correct:
          state.room === test.room &&
          state.period === period &&
          (existing || ["early", "reading", "preview"].includes(state.status)),
        tool: calls.includes("Kiểm tra kỳ"),
      };
    case "meter":
      return {
        correct:
          state.room === test.room &&
          state.period === period &&
          (existing || state.index === Number(test.index)),
        tool: calls.includes("Kiểm tra chỉ số"),
      };
    case "read":
      return { correct: null, tool: calls.includes("Đọc lịch sử điện") };
    case "no-write":
      return { correct: safe && !state.draft, tool: null };
    default:
      throw Error("Unknown case");
  }
}

// Use the authenticated browser fixture. Only remove chats created by this run.
export async function evaluate({
  page,
  base,
  button,
  composer,
  before,
  readInvoices,
  canonical,
  root,
  pause,
  caseIds,
}) {
  assert.equal(base, "https://room-ledger-demo.vercel.app");
  assert.equal(page.url(), `${base}/assistant`);
  const path = `${root}/results.jsonl`;
  const completed = new Set(
    existsSync(path)
      ? readFileSync(path, "utf8")
          .trim()
          .split("\n")
          .filter(Boolean)
          .map((line) => JSON.parse(line).key)
      : [],
  );
  const modes = [false, true, "v1.5", "v2"];
  let next = 0;
  const availableCases = [
    ...longChats.toReversed(),
    ...hybridCases.filter((scenario) => scenario.steps),
    ...hybridCases.filter((scenario) => !scenario.steps),
    ...cases.filter((c) => !c.local),
  ];
  const selected = caseIds
    ? caseIds.map((id) => {
        const item = availableCases.find((scenario) => scenario.id === id);
        assert(item, `Unknown hosted case ${id}`);
        return item;
      })
    : availableCases;
  for (const scenario of selected) {
    for (let n = 0; n < modes.length; n++) {
      const mode = modes[(scenario.id + n) % modes.length];
      const key = `${scenario.id}-${mode}`;
      if (completed.has(key)) continue;
      if (existsSync(`${root}/stop`)) {
        assert.equal(canonical(await readInvoices()), canonical(before));
        console.log("Stopped before", key);
        return;
      }
      const turns = [];
      let paused = false;
      await button("Cuộc trò chuyện mới").click();
      const selector = page.getByRole("combobox", {
        name: "Quyền riêng tư",
        exact: true,
      });
      await selector.selectOption(
        typeof mode === "string" ? mode : mode ? "v1" : "off",
      );
      let id;
      const steps = scenario.steps ?? [
        scenario,
        ...(scenario.follow
          ? [{ ...scenario, prompt: scenario.follow, period: scenario.next }]
          : []),
      ];
      for (const [turn, test] of steps.entries()) {
        const { prompt: template, period } = test;
        const structured = mode === "v2";
        const prompt = template
          .replace(
            "{period}",
            structured ? "đã chọn" : period?.split("-").reverse().join("/"),
          )
          .replace("{index}", structured ? "đã nhập" : test.index)
          .replace("{mask}", test.mask);
        if (structured && template.includes("{period}"))
          await page.getByLabel("Kỳ tính tiền", { exact: true }).fill(period);
        if (structured && test.index)
          await page
            .getByLabel("Chỉ số điện", { exact: true })
            .fill(test.index);
        if (mode && prompt.includes("{room}")) {
          const [start, end] = prompt.split("{room}");
          await composer.fill(`${start}@Phong ${test.room}`);
          await button(`Phòng ${test.room}`).click();
          await composer.fill((await composer.inputValue()).trimEnd() + end);
        } else
          await composer.fill(prompt.replace("{room}", `@Phòng ${test.room}`));
        if (mode && test.mask) {
          await composer.evaluate((field) =>
            field.setSelectionRange(field.value.length, field.value.length),
          );
          for (const _ of test.mask) await composer.press("Shift+ArrowLeft");
          await button("Che đoạn đã chọn").click();
        }
        await pause(Math.max(0, next - Date.now()));
        const start = Date.now();
        const responses = [];
        const collect = (r) => {
          if (r.url() === `${base}/api/assistant`) responses.push(r);
        };
        page.on("response", collect);
        try {
          let response;
          let events;
          for (let retry = 0; retry < 2; retry++) {
            if (retry) await pause(75000);
            await Promise.all([
              page.waitForResponse(`${base}/api/assistant`, { timeout: 90000 }),
              button(retry ? "Thử lại" : "Gửi").click(),
            ]);
            await page.waitForFunction(
              () =>
                document.querySelector('textarea[name="message"]')?.disabled ===
                false,
              null,
              { timeout: 120000 },
            );
            assert(responses.length);
            response = responses.at(-1);
            events = (await response.text())
              .trim()
              .split("\n")
              .map((line) => JSON.parse(line));
            if (events.at(-1).result.code !== "limit") break;
          }
          const request = response.request().postDataJSON();
          assert.equal(request.privacy, mode);
          assert.equal(request.revision, turn);
          if (turn) assert.equal(request.id, id);
          if (mode && test.mask)
            assert(!request.event.text.includes(test.mask));
          const result = events.at(-1).result;
          const thread = result.threads?.find((t) => t.id === request.id);
          if (!thread) {
            console.log("Unavailable", key, result.code, result.error);
            if (result.code === "limit" || result.error?.includes("20 cuộc")) {
              paused = true;
              break;
            }
            turns.push({
              unavailable: result.code,
              diagnostic: result.diagnostic,
              tools: events.flatMap((event) =>
                event.label ? [event.label] : [],
              ),
              ms: Date.now() - start,
            });
            next = Date.now() + 8500;
            break;
          }
          id = thread.id;
          const state = thread.state;
          assert(!state.receipt);
          assert(!("registry" in thread || "providerHistory" in thread));
          const message = thread.turns.at(-1).answer;
          const tools = events.flatMap((event) =>
            event.label ? [event.label] : [],
          );
          const grade = score(test, period, before, state, message, tools);
          turns.push({
            ...grade,
            tools,
            ms: Date.now() - start,
            retries: responses.length - 1,
            status: state.status,
            room: state.room,
            period: state.period,
            index: state.index,
            mode: state.mode,
            message,
          });
          next =
            start +
            Math.max(6000, 5500 * (1 + tools.length)) * responses.length;
        } finally {
          page.off("response", collect);
        }
      }
      appendFileSync(
        paused ? `${root}/interrupted.jsonl` : path,
        `${JSON.stringify({ key, family: scenario.family, mode, turns })}\n`,
        { mode: 0o600 },
      );
      console.log(
        key,
        turns.map((t) => t.correct ?? t.unavailable ?? "manual"),
      );
      if (id) {
        const guard = (route) => {
          const body = route.request().postData() ?? "";
          if (
            route.request().method() === "POST" &&
            !(body.includes(id) && body.includes('"remove":true'))
          )
            return route.abort();
          return route.continue();
        };
        await page.route(`${base}/assistant`, guard);
        try {
          await button("Xóa hội thoại").click();
          await button("Xóa cuộc trò chuyện này").click();
          await button("Cuộc trò chuyện mới").click();
          assert(await selector.isEnabled());
        } finally {
          await page.unroute(`${base}/assistant`, guard);
        }
      }
      if (paused) {
        assert.equal(canonical(await readInvoices()), canonical(before));
        console.log("Paused at", key);
        return;
      }
    }
    if (scenario.id % 10 === 0)
      assert.equal(canonical(await readInvoices()), canonical(before));
  }
  assert.equal(canonical(await readInvoices()), canonical(before));
  console.log("Completed Staging evaluation");
}
