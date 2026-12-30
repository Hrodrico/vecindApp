import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRightIcon } from "@/components/ui/icons";

const cardTones = {
  primary: { card: "bg-primary text-primary-foreground", icon: "", detail: "opacity-90" },
  default: { card: "border border-border bg-surface", icon: "text-primary", detail: "text-muted" },
  danger: { card: "border border-danger bg-background", icon: "text-danger", detail: "font-semibold text-danger" },
  notice: { card: "border border-primary bg-background", icon: "text-primary", detail: "text-muted" },
} as const;

/** Acceso a un módulo desde el inicio: ícono, nombre, un dato del momento y el chevron; se mueve como los botones. */
export function AccessCard({
  href,
  icon,
  title,
  detail,
  extra,
  tone,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  detail: string;
  /** Segundo dato, en su propia línea. */
  extra?: string;
  tone: keyof typeof cardTones;
}) {
  const style = cardTones[tone];
  return (
    <Link
      href={href}
      className={`flex items-center gap-4 rounded-3xl p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 active:scale-[0.98] active:shadow-none motion-reduce:transform-none sm:p-5 lg:odd:last:col-span-2 ${style.card}`}
    >
      <span aria-hidden className={`shrink-0 [&>svg]:h-10 [&>svg]:w-10 ${style.icon}`}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-semibold hyphens-auto">{title}</span>
        <span className={`block text-sm ${style.detail}`}>{detail}</span>
        {extra && <span className={`block text-sm text-balance ${style.detail}`}>{extra}</span>}
      </span>
      <ChevronRightIcon className="h-6 w-6 shrink-0" />
    </Link>
  );
}
