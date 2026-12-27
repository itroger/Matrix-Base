import { afterEach, expect, test } from "bun:test";
import { cleanup, render, waitFor } from "@testing-library/react";
import { AssistantMarkdown } from "./assistant-markdown";

afterEach(cleanup);

test("renders CJK emphasis and inline and display math", () => {
  const { container } = render(
    <AssistantMarkdown>
      {"中文**「加粗」**测试 $x^2$\n\n$$\n\\frac{1}{2}\n$$"}
    </AssistantMarkdown>,
  );
  expect(
    container.querySelector('[data-streamdown="strong"]')?.textContent,
  ).toBe("「加粗」");
  expect(container.querySelectorAll(".katex")).toHaveLength(2);
  expect(container.querySelector(".katex-display .mfrac")).toBeTruthy();
});

test("routes Mermaid fences to the diagram block after streaming completes", async () => {
  const { container, rerender } = render(
    <AssistantMarkdown isStreaming>
      {"```mermaid\ngraph TD\nA-->"}
    </AssistantMarkdown>,
  );
  // While streaming an incomplete Mermaid fence, Streamdown shows a placeholder instead of a diagram/error block.
  expect(
    container.querySelector('[data-streamdown="mermaid-block"]'),
  ).toBeNull();
  expect(container.querySelector(".animate-spin")).toBeTruthy();

  rerender(
    <AssistantMarkdown isStreaming={false}>
      {"```mermaid\ngraph TD\nA-->B\n```"}
    </AssistantMarkdown>,
  );
  await waitFor(() =>
    expect(
      container.querySelector('[data-streamdown="mermaid-block"]'),
    ).toBeTruthy(),
  );
});

test("renders incomplete emphasis and updates it as more text arrives", () => {
  const { container, rerender } = render(
    <AssistantMarkdown isStreaming>{"推荐 **RTX"}</AssistantMarkdown>,
  );
  const emphasis = () =>
    container.querySelector('[data-streamdown="strong"]')?.textContent;
  expect(emphasis()).toBe("RTX");

  rerender(
    <AssistantMarkdown isStreaming={false}>
      {"推荐 **RTX 5080**。"}
    </AssistantMarkdown>,
  );
  expect(emphasis()).toBe("RTX 5080");
  expect(container.textContent).toBe("推荐 RTX 5080。");
});
