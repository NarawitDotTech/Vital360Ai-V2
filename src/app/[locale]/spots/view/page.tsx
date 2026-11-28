import type { Metadata } from "next";
import { SpotDetailView } from "@/components/spots/SpotDetailView";
import { getDict } from "@/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDict((await params).locale).spots.title };
}

export default function Page() {
  return <SpotDetailView />;
}
