/** Master data and geography administration. */

import { api } from "@/lib/api-client";
import { Permission, type PermissionId } from "@/lib/permissions";
import type {
  AdminArea,
  Country,
  EmailTemplate,
  EmailTemplatePreview,
  Faq,
  FaqType,
  HomeBlock,
  LookupEntry,
  ListQuery,
  Pagination,
  TermSection,
} from "@/types/api";

const OPTIONS = { audience: "admin" as const };

interface PagedRows<T> {
  pagination: Pagination;
  [key: string]: T[] | Pagination;
}

function rows<T>(page: PagedRows<T>, key: string): T[] {
  return (page[key] as T[]) ?? [];
}

/** Lookup tables the generic master endpoints serve, keyed by URL segment. */
export const LOOKUP_KINDS = [
  { kind: "participant-type", label: "Participant Type" },
  { kind: "service-domain", label: "Service Domain" },
  { kind: "operating-area", label: "Operating Area" },
  { kind: "category", label: "Business Category" },
  { kind: "sub-category", label: "Sub-category" },
] as const;

export const mastersApi = {
  listLookup: (kind: string, params?: { country_code?: string; parent_id?: number; search?: string }) =>
    api.get<LookupEntry[]>(`/admin/lookups/${kind}`, { ...OPTIONS, query: params }),

  createLookup: (kind: string, payload: Record<string, unknown>) =>
    api.post<LookupEntry>(`/admin/lookups/${kind}`, payload, OPTIONS),

  updateLookup: (kind: string, payload: Record<string, unknown>) =>
    api.put<LookupEntry>(`/admin/lookups/${kind}`, payload, OPTIONS),

  toggleLookup: (kind: string, id: number, isEnabled?: boolean) =>
    api.post<LookupEntry>(`/admin/lookups/${kind}/toggle`, { id, is_enabled: isEnabled }, OPTIONS),

  deleteLookup: (kind: string, id: number) =>
    api.delete<null>(`/admin/lookups/${kind}/${id}`, OPTIONS),

  // ------------------------------------------------------- countries
  listCountries: () => api.get<Country[]>("/admin/countries", OPTIONS),

  getCountry: (countryCode: string) => api.get<Country>(`/admin/countries/${countryCode}`, OPTIONS),

  createCountry: (payload: Record<string, unknown>) =>
    api.post<Country>("/admin/countries", payload, OPTIONS),

  updateCountry: (countryCode: string, payload: Record<string, unknown>) =>
    api.put<Country>(`/admin/countries/${countryCode}`, payload, OPTIONS),

  // ------------------------------------------------------- geography
  listAreas: (payload: Record<string, unknown>) =>
    api.post<AdminArea[]>("/admin/areas/list", payload, OPTIONS),

  areaTree: (countryCode: string, maxLevel = 2) =>
    api.get<AdminArea[]>("/admin/areas/tree", {
      ...OPTIONS,
      query: { country_code: countryCode, max_level: maxLevel },
    }),

  createArea: (payload: Record<string, unknown>) =>
    api.post<AdminArea>("/admin/areas", payload, OPTIONS),

  updateArea: (payload: Record<string, unknown>) =>
    api.put<AdminArea>("/admin/areas", payload, OPTIONS),

  toggleArea: (id: number, isEnabled?: boolean) =>
    api.post<AdminArea>("/admin/areas/toggle", { id, is_enabled: isEnabled }, OPTIONS),

  toggleAreaApiData: (areaId: number, enabled: boolean) =>
    api.post<AdminArea>(`/admin/areas/${areaId}/api-data`, undefined, {
      ...OPTIONS,
      query: { enabled },
    }),
};

export const contentApi = {
  listFaqTypes: async (query: ListQuery) => {
    const page = await api.post<PagedRows<FaqType>>("/admin/faq-types/list", query, OPTIONS);
    return { types: rows<FaqType>(page, "types"), pagination: page.pagination };
  },

  faqTypeDropdown: () =>
    api.get<Array<{ label: string; value: number }>>("/admin/faq-types/dropdown", OPTIONS),

  createFaqType: (payload: Record<string, unknown>) =>
    api.post<FaqType>("/admin/faq-types", payload, OPTIONS),

  updateFaqType: (payload: Record<string, unknown>) =>
    api.put<FaqType>("/admin/faq-types", payload, OPTIONS),

  toggleFaqType: (typeId: number) =>
    api.post<FaqType>("/admin/faq-types/toggle", { id: typeId }, OPTIONS),

  deleteFaqType: (typeId: number) => api.delete<null>(`/admin/faq-types/${typeId}`, OPTIONS),

  listFaqs: async (query: ListQuery, typeId?: number) => {
    const page = await api.post<PagedRows<Faq>>("/admin/faqs/list", query, {
      ...OPTIONS,
      query: { type_id: typeId },
    });
    return { faqs: rows<Faq>(page, "faqs"), pagination: page.pagination };
  },

  createFaq: (payload: Record<string, unknown>) => api.post<Faq>("/admin/faqs", payload, OPTIONS),

  updateFaq: (payload: Record<string, unknown>) => api.put<Faq>("/admin/faqs", payload, OPTIONS),

  toggleFaq: (id: number, isEnabled?: boolean) =>
    api.post<Faq>("/admin/faqs/toggle", { id, is_enabled: isEnabled }, OPTIONS),

  deleteFaq: (faqId: number) => api.delete<null>(`/admin/faqs/${faqId}`, OPTIONS),

  listTerms: async (query: ListQuery) => {
    const page = await api.post<PagedRows<TermSection>>("/admin/terms/list", query, OPTIONS);
    return { terms: rows<TermSection>(page, "terms"), pagination: page.pagination };
  },

  createTerm: (payload: Record<string, unknown>) =>
    api.post<TermSection>("/admin/terms", payload, OPTIONS),

  updateTerm: (payload: Record<string, unknown>) =>
    api.put<TermSection>("/admin/terms", payload, OPTIONS),

  deleteTerm: (tableId: number) => api.delete<null>(`/admin/terms/${tableId}`, OPTIONS),

  listEmailTemplates: async (query: ListQuery) => {
    const page = await api.post<PagedRows<EmailTemplate>>("/admin/email-templates/list", query, OPTIONS);
    return {
      templates: rows<EmailTemplate>(page, "templates"),
      pagination: page.pagination,
    };
  },

  saveEmailTemplate: (payload: Record<string, unknown>) =>
    api.post<Record<string, unknown>>("/admin/email-templates", payload, OPTIONS),

  sendTestMail: (payload: Record<string, unknown>) =>
    api.post<{ sent: boolean }>("/admin/email-templates/test", payload, OPTIONS),

  /** Subject and body as the recipient sees them, filled with sample values (works on unsaved text). */
  previewEmailTemplate: (payload: { subject: string; body_text: string }) =>
    api.post<EmailTemplatePreview>("/admin/email-templates/preview", payload, OPTIONS),

  listHomeBlocks: (locale = "en") =>
    api.get<HomeBlock[]>("/admin/home-blocks", { ...OPTIONS, query: { locale } }),
};

/** The FAQ Type list of Master Entry; its rows come from their own endpoints. */
export const FAQ_TYPE_KIND = "faq-type";

/** Every list Master Entry can edit, with the permission that opens it. */
export const MASTER_LISTS: Array<{ kind: string; label: string; permission: PermissionId }> = [
  ...LOOKUP_KINDS.map((item) => ({ ...item, permission: Permission.CATEGORY })),
  { kind: FAQ_TYPE_KIND, label: "FAQ Type", permission: Permission.FAQ_TYPE },
];

function faqTypeToEntry(row: FaqType): LookupEntry {
  return {
    id: row.type_id,
    name: row.faq_type,
    sort_order: row.sort_order,
    country_code: row.country_code,
    parent_id: null,
    code: null,
    is_enabled: row.is_enabled,
    added_date: null,
  };
}

/** One set of calls for the Master Entry screen, whichever list is open. */
export const masterEntryApi = {
  list: async (kind: string): Promise<LookupEntry[]> => {
    if (kind !== FAQ_TYPE_KIND) return mastersApi.listLookup(kind);
    const page = await contentApi.listFaqTypes({ page: 1, limit: 200, sort_by: "sort_order", sort_dir: "asc" });
    return page.types.map(faqTypeToEntry);
  },

  save: async (kind: string, values: { id?: number; name: string; sort_order: number; code?: string; parent_id?: number }) => {
    const { id, name, ...rest } = values;
    if (kind === FAQ_TYPE_KIND) {
      const payload = { faq_type: name, sort_order: rest.sort_order };
      return id ? contentApi.updateFaqType({ ...payload, type_id: id }) : contentApi.createFaqType(payload);
    }
    const payload = { name, ...rest };
    return id ? mastersApi.updateLookup(kind, { ...payload, id }) : mastersApi.createLookup(kind, payload);
  },

  toggle: (kind: string, id: number): Promise<unknown> =>
    kind === FAQ_TYPE_KIND ? contentApi.toggleFaqType(id) : mastersApi.toggleLookup(kind, id),

  remove: (kind: string, id: number) =>
    kind === FAQ_TYPE_KIND ? contentApi.deleteFaqType(id) : mastersApi.deleteLookup(kind, id),
};
