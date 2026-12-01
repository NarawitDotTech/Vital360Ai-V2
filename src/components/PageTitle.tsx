import type { ReactNode } from "react";

export function PageTitle({ children }: { children: ReactNode }) {
  return (
    <h1 className="text-2xl leading-normal font-semibold text-balance sm:text-3xl">
      {children}
      <svg
        key={typeof children === "string" ? children : undefined}
        className="title-trace no-print mt-1 block text-primary"
        width="96" height="16" viewBox="0 0 96 16"
        fill="none" aria-hidden="true" focusable="false"
      >
        <path className="title-trace-line" pathLength="1"
          d="M2 9 H20 Q22 9 24 6 L26 4 L30 14 L35 2 L39 10 L43 7 L46 9 H88"
          stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <circle className="title-trace-halo" cx="90" cy="9" r="3" fill="var(--brand)" />
        <circle cx="90" cy="9" r="2.5" fill="var(--brand)" />
      </svg>
    </h1>
  );
}
