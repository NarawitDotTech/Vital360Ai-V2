import { BannerMotion, InteractiveBanner } from "@/components/BannerMotion";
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
      <InteractiveBanner>
        <div aria-hidden="true" className="prism-art pointer-events-none absolute inset-0 -z-10">
          <svg viewBox="0 0 200 200" fill="none"
            className="prism-lines absolute -right-12 -top-12 size-52 sm:-right-10 sm:size-72">
            <defs>
              <linearGradient id="prism-rim" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="currentColor" stopOpacity=".18" />
                <stop offset=".38" stopColor="currentColor" />
                <stop offset=".65" stopColor="currentColor" stopOpacity=".4" />
                <stop offset="1" stopColor="currentColor" stopOpacity=".8" />
              </linearGradient>
            </defs>
            {Array.from({ length: 14 }, (_, i) => {
              const radius = 78 - i * 3.5;
              return (
                <g key={i} transform={`rotate(${i * 6} 100 100)`}>
                  <rect className="prism-contour" stroke="url(#prism-rim)" strokeWidth="1.15"
                    x={100 - radius} y={100 - radius} width={2 * radius} height={2 * radius}
                    rx={radius * .63} style={{ animationDelay: `${-i * .21}s` }} />
                </g>
              );
            })}
          </svg>
        </div>
        <div className="-my-2 flex items-center gap-2 text-sm font-medium text-primary dark:text-muted-foreground">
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
      </InteractiveBanner>
      <DueSpotsBanner />
      <div className="flex items-center justify-center gap-2 px-2 text-sm text-muted-foreground">
        <Lock className="size-4 shrink-0 text-primary" aria-hidden="true" />{t.home.privacy}
      </div>
      <nav aria-label={t.home.moreTitle} className="v-enter" style={{ "--i": 3 } as React.CSSProperties}>
        <Card className="gap-0 overflow-hidden rounded-3xl py-1 dark:rounded-2xl dark:border-transparent">
          <ul>
            {more.map(({ href, label, Icon }, i) => (
              <li key={href}>
                {i > 0 && <Separator />}
                <Button asChild variant="ghost" className="h-auto min-h-16 dark:min-h-14 w-full justify-start gap-3 whitespace-normal rounded-none px-4">
                  <Link href={href}>
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-primary dark:bg-transparent dark:text-muted-foreground dark:size-6"><Icon aria-hidden="true" /></span>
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
