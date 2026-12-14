import { describe, expect, it } from "vitest";

import { trimTerm, validateTerm } from "@/lib/term-form";

const base = { sidebar_title: "Privacy", term_content: "<p>Text</p>", sort_order: 0 };

describe("Terms section form (SANDBOX-194)", () => {
  it("treats a title of only spaces as missing", () => {
    expect(validateTerm(trimTerm({ ...base, sidebar_title: "    " }))).toEqual({
      sidebar_title: "Enter a section title (at least 2 characters).",
    });
  });

  it("asks for content that is not only spaces", () => {
    expect(validateTerm(trimTerm({ ...base, term_content: "  \n " }))).toEqual({
      term_content: "Enter the section content.",
    });
  });

  it("saves the title without surrounding spaces", () => {
    const values = trimTerm({ ...base, table_id: 4, sidebar_title: "  Data use " });
    expect(values).toEqual({ ...base, table_id: 4, sidebar_title: "Data use" });
    expect(validateTerm(values)).toEqual({});
  });
});
