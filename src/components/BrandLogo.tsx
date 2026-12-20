"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useI18n } from "./I18nProvider";

export function BrandLogo() {
  const { locale, t } = useI18n();
  const [pass, setPass] = useState(0);

  return (
    <Link
      href={`/${locale}/`}
      aria-label={t.common.brandHome}
      className="flex min-h-12 items-center gap-2.5 rounded-lg text-foreground no-underline"
      onPointerEnter={event => {
        if (event.pointerType === "mouse") setPass(n => n + 1);
      }}
      onPointerDown={event => {
        if (event.isPrimary && event.pointerType !== "mouse") setPass(n => n + 1);
      }}
    >
      <span className="relative shrink-0" aria-hidden="true">
        <Image src="/prism-p-transparent.svg" alt="" width={32} height={32} unoptimized loading="eager" />
        {pass > 0 && (
          <span key={pass} className="logo-shine pointer-events-none absolute inset-0">
            <svg viewBox="21 19 92 92" fill="white" className="absolute inset-0 size-full">
              <path d="M69 28Q71 52 95 54Q71 56 69 80Q67 56 43 54Q67 52 69 28Z" />
            </svg>
          </span>
        )}
      </span>
      <span className="whitespace-nowrap text-base min-[360px]:text-lg leading-tight font-semibold">
        {t.meta.appName}
      </span>
    </Link>
  );
}
