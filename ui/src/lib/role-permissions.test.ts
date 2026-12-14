import { describe, expect, it } from "vitest";

import { sectionState, toggleGrant } from "@/lib/role-permissions";
import type { PermissionNode } from "@/types/api";

const screen = (id: number): PermissionNode => ({
  permission_id: id,
  menu_name: `Screen ${id}`,
  parent_id: 1,
  has_submenu: false,
  is_allowed: false,
  children: [],
});
const section: PermissionNode = {
  permission_id: 1,
  menu_name: "Participant Management",
  parent_id: null,
  has_submenu: true,
  is_allowed: false,
  children: [screen(2), screen(3)],
};

describe("toggleGrant", () => {
  it("ticking a section ticks its screens", () => {
    expect([...toggleGrant(new Set(), section)].sort()).toEqual([1, 2, 3]);
  });

  it("ticking a screen ticks its section as part-ticked", () => {
    const granted = toggleGrant(new Set(), section.children[0]!, section);
    expect([...granted].sort()).toEqual([1, 2]);
    expect(sectionState(granted, section)).toBe("some");
  });

  it("unticking the last screen unticks the section", () => {
    const granted = toggleGrant(new Set([1, 2]), section.children[0]!, section);
    expect(granted.size).toBe(0);
  });

  it("a part-ticked section ticks all on click; a full one unticks all", () => {
    expect([...toggleGrant(new Set([1, 2]), section)].sort()).toEqual([1, 2, 3]);
    expect(toggleGrant(new Set([1, 2, 3]), section).size).toBe(0);
  });
});
