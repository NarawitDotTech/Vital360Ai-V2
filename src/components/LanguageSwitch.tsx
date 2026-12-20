"use client";

import { updatePreferences } from "@/components/preferences";

import { Languages } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useI18n } from "./I18nProvider";

export function LanguageSwitch() {
  const { locale, t } = useI18n();
  const pathname = usePathname() || `/${locale}/`;
  const other = locale === "th" ? "en" : "th";
  const rest = pathname.replace(/^\/(th|en)(?=\/|$)/, "");
  const href = `/${other}${rest || "/"}`;
  return (
    <Button asChild variant="outline" size="sm" className="dark:border-transparent dark:bg-transparent dark:text-muted-foreground dark:hover:bg-muted dark:hover:text-foreground">
      <Link
        href={href}
        onClick={() => updatePreferences({language: other})}
        hrefLang={other}
        lang={other}
        aria-label={t.header.switchLabel}
      >
        <Languages aria-hidden="true" className="hidden min-[360px]:block" />
        {t.header.switchText}
      </Link>
    </Button>
  );
}
