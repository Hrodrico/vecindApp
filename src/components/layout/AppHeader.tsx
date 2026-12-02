import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Container } from "./Container";

type Props = {
  name: string;
  /** Nombre corto para pantallas angostas, donde el completo no cabe junto a las acciones. */
  shortName?: string;
  logo?: string;
  /** Logo para modo oscuro; se alterna por CSS con la variante dark. */
  logoDark?: string;
  /** Símbolo junto al nombre (PNG con transparencia); se tiñe con el color primario del tema. */
  mark?: string;
  /** Navegación de escritorio (`AppNavigation` variante "bar"); depende del perfil del usuario. */
  navigation: ReactNode;
  themeToggle?: boolean;
  /** Acciones de la derecha que dependen de la sesión (ej: selector de vivienda del modo demo). */
  actions?: ReactNode;
  /** Menú desplegable de celular (`AppNavigation` variante "menu"), al extremo derecho. */
  menu?: ReactNode;
};

export function AppHeader({
  name,
  shortName,
  logo,
  logoDark,
  mark,
  navigation,
  themeToggle = false,
  actions,
  menu,
}: Props) {
  return (
    <header className="material-bar sticky top-0 z-30 border-b border-border bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur">
      <Container className="flex h-14 items-center justify-between gap-4 lg:h-16">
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
        {navigation}
        <div className="flex shrink-0 items-center gap-1">
          {actions}
          {themeToggle && <ThemeToggle />}
          {menu}
        </div>
      </Container>
    </header>
  );
}
