import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

type Props = {
  name: string;
  /** Nombre corto para pantallas angostas, donde el completo no cabe junto a las acciones. */
  shortName?: string;
  logo?: string;
  /** Logo para modo oscuro; se alterna por CSS con la variante dark. */
  logoDark?: string;
  /** Símbolo junto al nombre (PNG con transparencia); se tiñe con el color primario del tema. */
  mark?: string;
  /** Acciones de la derecha que dependen de la sesión (menú de la cuenta o, en modo demo, el panel "Demo"). */
  actions?: ReactNode;
};

export function AppHeader({ name, shortName, logo, logoDark, mark, actions }: Props) {
  return (
    <header className="material-bar sticky top-0 z-30 border-b border-border bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur">
      {/* * A todo el ancho (no en Container): el logo queda alineado con la barra lateral del computador. */}
      <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6 lg:h-16">
        <Link href="/" className="flex min-w-0 items-center gap-2 font-bold tracking-tight">
          {logo ? (
            <>
              <Image
                src={logo}
                alt={name}
                width={0}
                height={0}
                sizes="200px"
                className={`h-9 w-auto ${logoDark ? "dark:hidden" : ""}`}
                loading="eager"
              />
              {logoDark && (
                <Image
                  src={logoDark}
                  alt={name}
                  width={0}
                  height={0}
                  sizes="200px"
                  className="hidden h-9 w-auto dark:block"
                  loading="eager"
                />
              )}
            </>
          ) : (
            <>
              {mark && (
                // * Máscara: la forma sale del PNG y el color del tema, así se ve en modo claro y oscuro.
                <span
                  aria-hidden
                  className="h-8 w-8 shrink-0 bg-primary"
                  style={{
                    maskImage: `url(${mark})`,
                    maskSize: "contain",
                    maskRepeat: "no-repeat",
                    maskPosition: "center",
                  }}
                />
              )}
              <span className={`truncate ${shortName ? "hidden sm:inline" : ""}`}>{name}</span>
              {shortName && <span className="truncate sm:hidden">{shortName}</span>}
            </>
          )}
        </Link>
        <div className="flex shrink-0 items-center gap-1">{actions}</div>
      </div>
    </header>
  );
}
