"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SlidersHorizontal, ClipboardList, ShieldCheck, ChevronRight, RotateCcw, type LucideIcon } from "lucide-react";
import { format, type Locale } from "@/i18n";
import { INTERVALS } from "@/storage/spots";
import { useI18n } from "./I18nProvider";
import { defaults, updatePreferences, usePreferences, type Preferences } from "./preferences";
import { PageTitle } from "./PageTitle";
import { RANGES } from "./report";
import { SelectField } from "./spots/SelectField";
import { Button } from "./ui/button";

function Group({icon: Icon, title, children}: {icon: LucideIcon; title: string; children: ReactNode}) {
  return <section className="grid min-w-0 grid-cols-1 gap-4 rounded-3xl border bg-card dark:rounded-2xl dark:border-transparent p-4 sm:p-6">
    <h2 className="flex items-center gap-2 text-lg font-semibold text-primary dark:text-foreground">
      <Icon aria-hidden="true" className="size-5 shrink-0 dark:text-muted-foreground" />{title}
    </h2>
    {children}
  </section>;
}

export function SettingsView() {
  const {locale, t} = useI18n();
  const s = t.settings;
  const p = usePreferences();
  const router = useRouter();
  const [message, setMessage] = useState("");
  function save(changes: Partial<Preferences>) {
    const ok = updatePreferences(changes);
    setMessage(ok ? s.saved : s.error);
    if (ok && changes.language && changes.language !== locale)
      router.replace(`/${changes.language}/settings/`);
  }
  function toggle(key: "dark" | "motion" | "banner" | "large" | "install" | "pulse" | "reminders") {
    const disabled = key === "banner" && !p.motion;
    return <label className="grid min-h-14 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t py-3 has-disabled:cursor-default has-disabled:opacity-60">
      <span className="leading-snug">{s[key]}</span>
      <input aria-label={s[key]} type="checkbox" role="switch" checked={!disabled && p[key]} disabled={disabled}
        onChange={e => save({[key]: e.target.checked})}
        className="settings-switch" />
    </label>;
  }
  return <div className="grid min-w-0 grid-cols-1 gap-5">
    <div className="grid gap-1">
      <PageTitle>{s.title}</PageTitle>
      <p className="text-sm text-muted-foreground">{s.intro}</p>
      <p className={message === s.error ? "text-sm text-destructive" : "sr-only"} role="status">{message}</p>
    </div>
    <Group title={s.display} icon={SlidersHorizontal}>
      <SelectField<Locale> label={s.language} value={p.language} onChange={language => save({language})}
        options={[{value:"th",label:"ไทย"},{value:"en",label:"English"}]} />
      <SelectField label={s.speed} value={p.rate} onChange={rate => save({rate})}
        options={[{value:0.75,label:s.slow},{value:0.9,label:s.normal},{value:1.1,label:s.fast}]} />
      <div>
        {toggle("dark")}
        {toggle("large")}
        {toggle("motion")}
        {toggle("banner")}
      </div>
      <p className="text-sm text-muted-foreground">{s.reduce}</p>
    </Group>
    <Group title={s.checks} icon={ClipboardList}>
      <SelectField label={s.range} value={p.range} onChange={range => save({range})}
        options={RANGES.map(value => ({value, label:t.report.ranges[value]}))} />
      <SelectField label={s.interval} value={p.weeks} onChange={weeks => save({weeks})}
        options={INTERVALS.map(value => ({value, label:format(t.spots.intervalOption,{n:value})}))} />
      <div>
        {toggle("reminders")}
        {toggle("pulse")}
      </div>
      <Link href={`/${locale}/report/`} className="flex min-h-12 items-center justify-between gap-3 text-primary">
        <span>{t.report.homeLink}</span>
        <ChevronRight className="size-5 shrink-0" aria-hidden="true" />
      </Link>
    </Group>
    <Group title={s.device} icon={ShieldCheck}>
      {toggle("install")}
      <Button variant="outline" className="h-auto min-h-12 whitespace-normal" onClick={() => save(defaults)}>
        <RotateCcw aria-hidden="true" />{s.reset}
      </Button>
      <p className="text-sm text-muted-foreground">{s.resetHint}</p>
      <Link className="py-2 font-medium text-destructive underline" href={`/${locale}/delete/`}>{t.home.deleteData}</Link>
    </Group>
  </div>;
}
