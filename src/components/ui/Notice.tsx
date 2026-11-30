import type { ReactNode } from "react";

type Props = {
  title: string;
  children: ReactNode;
  /** Ícono decorativo a la izquierda (ej: `<CardIcon className="h-5 w-5" />`). */
  icon?: ReactNode;
};

/** Aviso destacado que el vecino debe leer antes de actuar (ej: devolver la tarjeta de estacionamiento). */
export function Notice({ title, children, icon }: Props) {
  return (
    <aside aria-label={title} className="flex gap-3 rounded-2xl border border-accent bg-accent/15 p-4">
      {icon && (
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          {icon}
        </span>
      )}
      <div className="min-w-0 text-sm">
        <p className="font-semibold">{title}</p>
        <div className="mt-0.5 text-foreground/85">{children}</div>
      </div>
    </aside>
  );
}
