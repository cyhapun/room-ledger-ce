import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { AssistantAnswer } from "./answer";

it("renders lists, emphasis, code and simple arithmetic", () => {
  const html = renderToStaticMarkup(
    <AssistantAnswer
      text={"1. **Phòng `8`**\n   - Điện: $120 - 100 = 20$ kWh"}
    />,
  );
  expect(html).toContain("<ol>");
  expect(html).toContain("<strong>Phòng <code>8</code></strong>");
  expect(html).toContain("120 - 100 = 20 kWh");
});

it("does not render HTML, links or remotely loaded media", () => {
  const html = renderToStaticMarkup(
    <AssistantAnswer
      text={
        "<script>alert(1)</script>\n\n[Xem](https://example.org) ![Ảnh](https://example.org/x.png)"
      }
    />,
  );
  expect(html).not.toMatch(/<script|<img|<a |https:\/\/example/);
  expect(html).toContain("Xem");
});
