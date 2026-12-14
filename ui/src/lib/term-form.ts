/** The Terms & Conditions section form of the content console. */

export interface TermForm {
  table_id?: number;
  sidebar_title: string;
  term_content: string;
  sort_order: number;
}

export type TermErrors = Partial<Record<"sidebar_title" | "term_content", string>>;

/** What is saved: no surrounding spaces, so a title of only spaces is empty (SANDBOX-194). */
export function trimTerm(form: TermForm): TermForm {
  return { ...form, sidebar_title: form.sidebar_title.trim(), term_content: form.term_content.trim() };
}

/** Same rules as the API: a title of at least 2 characters and some content. */
export function validateTerm(form: TermForm): TermErrors {
  const errors: TermErrors = {};
  if (form.sidebar_title.length < 2) errors.sidebar_title = "Enter a section title (at least 2 characters).";
  if (!form.term_content) errors.term_content = "Enter the section content.";
  return errors;
}
