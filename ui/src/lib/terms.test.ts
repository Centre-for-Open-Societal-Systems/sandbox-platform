import { describe, expect, it } from "vitest";

import { visibleTerms } from "@/lib/terms";
import type { TermSection } from "@/types/api";

const section = (sidebar_title: string, term_content: string) =>
  ({ table_id: 1, sidebar_title, term_content }) as TermSection;

const titles = (...sections: TermSection[]) => visibleTerms(sections).map((item) => item.sidebar_title);

describe("visibleTerms", () => {
  it("hides sections with nothing to show, as on QA", () => {
    expect(
      titles(
        section("      ", "      "),
        section("img2", `<img src="x" onerror="alert(1)">`),
        section("img", "<p>&nbsp;</p><p><br></p>"),
        section("Introduction", "<p>Welcome</p>"),
      ),
    ).toEqual(["Introduction"]);
  });

  it("hides a section without a title", () => {
    expect(titles(section("  ", "<p>Text</p>"))).toEqual([]);
  });

  it("keeps a section that has only a valid image", () => {
    expect(titles(section("Map", `<img src="https://example.org/a.png">`))).toEqual(["Map"]);
  });

  it("returns sanitised content", () => {
    const [rules] = visibleTerms([section("Rules", "<p>Text</p><script>alert(1)</script>")]);
    expect(rules?.term_content).toBe("<p>Text</p>");
  });
});
