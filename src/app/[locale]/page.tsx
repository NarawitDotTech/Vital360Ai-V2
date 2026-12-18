import { BannerMotion } from "@/components/BannerMotion";
import { ArrowRight, ChevronRight, Clock3, FileText, History, LineChart, Lock, MapPin, Settings, Trash2 } from "lucide-react";
import Link from "next/link";
import { PageTitle } from "@/components/PageTitle";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { DueSpotsBanner } from "@/components/spots/DueSpotsBanner";
import { getDict } from "@/i18n";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = getDict(locale);
  const more = [
    { href: `/${locale}/spots/`, label: t.spots.homeLink, Icon: MapPin },
    { href: `/${locale}/history/`, label: t.home.history, Icon: History },
    { href: `/${locale}/report/`, label: t.report.homeLink, Icon: FileText },
    { href: `/${locale}/dashboard/`, label: t.home.dashboard, Icon: LineChart },
    { href: `/${locale}/settings/`, label: t.settings.title, Icon: Settings },
    { href: `/${locale}/delete/`, label: t.home.deleteData, Icon: Trash2 },
  ];
  return (
    <div className="flex flex-col gap-5">
      <section className="prism-hero v-enter relative isolate grid gap-4 overflow-hidden rounded-3xl border border-teal-100 bg-linear-to-br from-[#e1faf3] via-[#e3f6f6] to-[#f6fffd] p-5 sm:p-7">
        <svg aria-hidden="true" viewBox="0 0 160 160" className="prism-lines pointer-events-none absolute -right-10 -top-10 -z-10 size-48 text-teal-600/25 sm:size-64" fill="none" stroke="currentColor">
          {Array.from({length: 11}, (_, i) => <rect key={i} x="27" y="27" width="106" height="106" rx="32" transform={`rotate(${i * 7} 80 80) scale(${1-i*.035})`} />)}
        </svg>
        <div className="-my-2 flex items-center gap-2 text-sm font-medium text-primary">
          <Clock3 className="size-4 shrink-0" aria-hidden="true" /><span className="flex-1">{t.home.startHint}</span>
          <BannerMotion />
        </div>
        <div className="max-w-[24rem]"><PageTitle>{t.home.title}</PageTitle></div>
        <p className="max-w-lg leading-relaxed text-muted-foreground">{t.home.intro}</p>
        <Button asChild size="lg" className="group h-14 w-full rounded-2xl shadow-sm">
          <Link href={`/${locale}/capture/`}>
            {t.home.start}
            <ArrowRight aria-hidden="true" className="motion-safe:transition-transform group-hover:translate-x-1" />
          </Link>
        </Button>
      </section>
      <DueSpotsBanner />
      <div className="flex items-center justify-center gap-2 px-2 text-sm text-muted-foreground">
        <Lock className="size-4 shrink-0 text-primary" aria-hidden="true" />{t.home.privacy}
      </div>
      <nav aria-label={t.home.moreTitle} className="v-enter" style={{ "--i": 3 } as React.CSSProperties}>
        <Card className="gap-0 overflow-hidden rounded-3xl py-1">
          <ul>
            {more.map(({ href, label, Icon }, i) => (
              <li key={href}>
                {i > 0 && <Separator />}
                <Button asChild variant="ghost" className="h-auto min-h-16 w-full justify-start gap-3 whitespace-normal rounded-none px-4">
                  <Link href={href}>
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-primary"><Icon aria-hidden="true" /></span>
                    <span className="flex-1 text-left">{label}</span>
                    <ChevronRight aria-hidden="true" className="text-muted-foreground" />
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      </nav>
    </div>
  );
}
