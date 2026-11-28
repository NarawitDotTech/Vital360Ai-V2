import type { Metadata } from "next";
import { ConsentGate } from "@/components/ConsentGate";
import { HrCaptureLoader } from "@/components/capture/Loaders";
import { getDict } from "@/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDict((await params).locale).hr.title };
}

export default function HrPage() {
  return (
    <ConsentGate>
      <HrCaptureLoader />
    </ConsentGate>
  );
}
