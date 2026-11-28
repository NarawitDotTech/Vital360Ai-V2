import type { Metadata } from "next";
import { ReportView } from "@/components/report/ReportView";
import { getDict } from "@/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDict((await params).locale).report.title };
}

export default function Page() {
  return <ReportView />;
}
