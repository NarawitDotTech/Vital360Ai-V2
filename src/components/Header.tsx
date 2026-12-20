import { BrandLogo } from "./BrandLogo";
import { LanguageSwitch } from "./LanguageSwitch";

export function Header() {
  return (
    <header className="border-b bg-card dark:bg-background dark:border-transparent">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-2">
        <BrandLogo />
        <LanguageSwitch />
      </div>
    </header>
  );
}
