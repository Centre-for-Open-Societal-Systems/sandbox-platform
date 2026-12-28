/** Which Terms & Conditions sections the public page shows. */

import { sanitizeHtml } from "@/lib/sanitize";
import type { TermSection } from "@/types/api";

/** A section ready to render: its content is already sanitised. */
export type VisibleTerm = TermSection & { term_content: string };

/** True when sanitised HTML has text or media in it, not only empty tags and spaces. */
function hasContent(html: string): boolean {
  if (/<(img|video|audio)\b/i.test(html)) return true;
  return html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim() !== "";
}

/**
 * Sections with sanitised content, without those that have no title or nothing left to show
 * (for example a section whose only content was a broken image).
 */
export function visibleTerms(sections: TermSection[]): VisibleTerm[] {
  return sections
    .map((section) => ({ ...section, term_content: sanitizeHtml(section.term_content) }))
    .filter((section) => section.sidebar_title.trim() !== "" && hasContent(section.term_content));
}
