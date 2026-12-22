import { describe, expect, it } from "vitest";

import { visibleSections } from "@/components/layout/admin-sidebar";

function menu(...granted: number[]) {
  return visibleSections((id) => granted.includes(id)).flatMap((section) =>
    section.items.map((item) =>
      item.children ? `${item.label}: ${item.children.map((child) => child.label).join(", ")}` : item.label,
    ),
  );
}

describe("visibleSections", () => {
  it("shows a group when only its screens are granted (the QA Regional Head role)", () => {
    expect(menu(7, 8, 15, 16, 18, 20, 24)).toEqual([
      "Dashboard",
      "Manage Participant: All Participants, UAT Participants",
      "Content Management",
      "Master Entry",
      "Geography",
      "Audit Logs: API History, User Tracking",
    ]);
  });

  it("shows Master Entry to a Content Editor, who holds FAQ Types but not Categories", () => {
    expect(menu(17, 21, 23, 24, 25, 26)).toEqual(["Dashboard", "Content Management", "Master Entry"]);
  });

  it("hides a group with no granted screen", () => {
    expect(menu(6, 14, 17, 23)).toEqual(["Dashboard"]);
  });
});
