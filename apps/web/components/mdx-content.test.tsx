import { expect, test } from "bun:test";
import { render } from "@testing-library/react";
import { MdxContent } from "./mdx-content";

test("renders published Markdown without executing MDX expressions or raw HTML", async () => {
  const source = [
    "# Safe heading",
    "",
    "Body with **bold** text and {process.exit(1)}.",
    "",
    "<script>alert('xss')</script>",
    "",
    "[bad](javascript:alert(1))",
    "",
    "[good](https://example.org/guide)",
  ].join("\n");
  const content = await MdxContent({ source });
  const { container } = render(content);
  expect(container.querySelector("h2")?.textContent).toBe("Safe heading");
  expect(container.textContent).toContain("bold");
  expect(container.textContent).toContain("{process.exit(1)}");
  expect(container.querySelector("script")).toBeNull();
  const links = [...container.querySelectorAll("a")];
  expect(links).toHaveLength(1);
  expect(links[0]?.getAttribute("href")).toBe("https://example.org/guide");
  expect(links[0]?.getAttribute("rel")).toBe("noopener noreferrer");
});
