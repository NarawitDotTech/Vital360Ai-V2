import { bcp47, type Locale } from "@/i18n";

export function fmtDate(locale: Locale, iso: string | Date, time = false): string {
  return new Intl.DateTimeFormat(bcp47[locale], time ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(
    typeof iso === "string" ? new Date(iso) : iso,
  );
}

/** Current `?id=` of the page (static export: no dynamic route segments). */
export function readQueryId(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("id") ?? "";
}
