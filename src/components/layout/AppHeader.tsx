import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { HeaderName } from "./HeaderName";

type Props = {
  name: string;
  /** Nombre corto para pantallas angostas, donde el completo no cabe junto a las acciones. */
  shortName?: string;
  /** El más corto, para cuando ni el corto cabe (ej: "SH IV"). */
  compactName?: string;
  logo?: string;
  /** Logo para modo oscuro; se alterna por CSS con la variante dark. */
  logoDark?: string;
  /** Símbolo junto al nombre (PNG con transparencia); se tiñe con el color primario del tema. */
  mark?: string;
  /** Botón para comprimir la barra lateral del computador; va antes del logo (o al final si la barra va a la derecha). */
  navToggle?: ReactNode;
  /** Acciones de la derecha que dependen de la sesión (menú de la cuenta o, en modo demo, el panel "Demo"). */
  actions?: ReactNode;
};

export function AppHeader({ name, shortName, compactName, logo, logoDark, mark, navToggle, actions }: Props) {
  // * Del más largo al más corto, sin repetidos: se muestra el primero que cabe (ver HeaderName).
  const names = [...new Set([name, shortName, compactName].filter((value): value is string => Boolean(value)))];
  return (
    <header className="material-bar sticky top-0 z-30 border-b border-border bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur print:hidden">
      {/* * A todo el ancho (no en Container): el logo queda alineado con la barra lateral del computador. */}
      {/* * En computador, px-4: el botón ☰ queda centrado sobre los íconos de la barra comprimida. */}
      <div className="flex h-14 items-center gap-3 px-4 sm:px-6 lg:h-16 lg:px-4">
        {navToggle}
        {/* * El bloque ocupa el espacio libre del header: HeaderName lo mide para elegir el nombre que cabe. */}
        <div data-brand className="flex min-w-0 flex-1">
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
                <HeaderName names={names} />
              </>
            )}
          </Link>
        </div>
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      </div>
    </header>
  );
}
