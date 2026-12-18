import { getDict } from "@/i18n";
import { SettingsView } from "@/components/SettingsView";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict((await params).locale).settings.title };
}

export default function SettingsPage() {
  return <SettingsView />;
}
