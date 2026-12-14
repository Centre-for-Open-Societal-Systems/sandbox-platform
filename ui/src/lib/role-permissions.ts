import type { PermissionNode } from "@/types/api";

/**
 * Tick or untick one permission, keeping a section and its screens in step:
 * a section ticks/unticks all its screens; a screen ticks its section too (a
 * screen is only reachable through it), and the last screen unticked unticks it.
 */
export function toggleGrant(current: Set<number>, node: PermissionNode, parent?: PermissionNode): Set<number> {
  const next = new Set(current);
  const ids = [node.permission_id, ...node.children.map((child) => child.permission_id)];
  const enabling = node.children.length > 0 ? sectionState(current, node) !== "all" : !next.has(node.permission_id);
  ids.forEach((id) => (enabling ? next.add(id) : next.delete(id)));
  if (parent) {
    if (enabling) next.add(parent.permission_id);
    else if (!parent.children.some((child) => next.has(child.permission_id))) next.delete(parent.permission_id);
  }
  return next;
}

/** "all" / "some" / "none" of a section ticked (a section with no screens: itself). */
export function sectionState(granted: Set<number>, node: PermissionNode): "all" | "some" | "none" {
  if (node.children.length === 0) return granted.has(node.permission_id) ? "all" : "none";
  const ticked = node.children.filter((child) => granted.has(child.permission_id)).length;
  if (ticked === node.children.length && granted.has(node.permission_id)) return "all";
  return ticked > 0 || granted.has(node.permission_id) ? "some" : "none";
}
