/**
 * Sanitise administrator-authored rich text before it is rendered as HTML.
 *
 * Terms sections and product "key features" are stored as HTML and rendered
 * with `dangerouslySetInnerHTML`. DOMPurify strips scripts, event handlers,
 * `javascript:` URLs and other active content, keeping ordinary formatting.
 * Images are kept only when their `src` is a full http(s) or `data:image/` URL,
 * so leftovers such as `<img src="x">` do not show as broken images.
 * The isomorphic build works in server components (jsdom) and in the browser.
 */

import DOMPurify from "isomorphic-dompurify";

/** `src` values an image may keep: a full web URL or an inline image. */
const IMAGE_SRC = /^(https?:\/\/[^\s/]+|data:image\/)/i;

/** HTML safe to pass to `dangerouslySetInnerHTML`; empty for null/undefined. */
export function sanitizeHtml(html: string | null | undefined): string {
  if (!html) {
    return "";
  }
  const clean = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "form", "input", "button", "textarea", "select"],
    RETURN_DOM_FRAGMENT: true,
  });
  clean.querySelectorAll("img").forEach((img) => {
    if (!IMAGE_SRC.test((img.getAttribute("src") ?? "").trim())) {
      img.remove();
    }
  });
  const holder = clean.ownerDocument.createElement("div");
  holder.appendChild(clean);
  return holder.innerHTML;
}
