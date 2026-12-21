import { describe, expect, it } from "vitest";

import { sanitizeHtml } from "./sanitize";

describe("sanitizeHtml", () => {
  it("removes scripts, event handlers and the broken image from the QA payload", () => {
    const html = sanitizeHtml(
      `<p>Terms</p><script>console.log('qa-xss-script')</script><img src="x" onerror="console.log('qa-xss-img')">`,
    );
    expect(html).toBe("<p>Terms</p>");
  });

  it("drops images without a full URL", () => {
    expect(sanitizeHtml(`<img src="">`)).toBe("");
    expect(sanitizeHtml(`<img>`)).toBe("");
    expect(sanitizeHtml(`<img src="/logo.png">`)).toBe("");
    expect(sanitizeHtml(`<img src="javascript:alert(1)">`)).toBe("");
  });

  it("keeps images with an http(s) or data:image URL", () => {
    expect(sanitizeHtml(`<img src="https://example.org/a.png" alt="A">`)).toBe(
      `<img src="https://example.org/a.png" alt="A">`,
    );
    expect(sanitizeHtml(`<img src="data:image/png;base64,AAAA">`)).toBe(
      `<img src="data:image/png;base64,AAAA">`,
    );
  });

  it("keeps ordinary formatting and returns empty for no content", () => {
    expect(sanitizeHtml("<p><strong>Bold</strong> <a href=\"https://x.org\">link</a></p>")).toBe(
      "<p><strong>Bold</strong> <a href=\"https://x.org\">link</a></p>",
    );
    expect(sanitizeHtml(null)).toBe("");
  });
});
