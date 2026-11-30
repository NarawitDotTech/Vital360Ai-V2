import type { Metadata } from "next";
import { ConsentGate } from "@/components/ConsentGate";
import { FacePulse } from "@/components/capture/FacePulse";
import { getDict } from "@/i18n";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  return { title: getDict((await params).locale).facePulse.title };
}

export default function FacePulsePage() {
  return (
    <ConsentGate>
      <FacePulse />
    </ConsentGate>
  );
}
