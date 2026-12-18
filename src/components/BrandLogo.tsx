import Image from "next/image";

export function BrandLogo() {
  return (
    <Image
      src="/prism-p-transparent.svg"
      alt=""
      width={32}
      height={32}
      className="shrink-0"
      unoptimized
      loading="eager"
    />
  );
}
