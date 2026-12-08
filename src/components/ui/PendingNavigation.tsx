"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useState,
  useTransition,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";

/**
 * Filtros y paginadores que cambian solo la URL de la misma página (ej: /muro?etiqueta=…): Next deja
 * el contenido anterior en pantalla hasta que llegan los datos y el `<Suspense>` no vuelve a mostrar su
 * esqueleto, así que por un momento no pasa nada. Con esto, mientras carga, el contenido muestra su
 * esqueleto y el filtro tocado se marca de inmediato.
 * * Los enlaces siguen siendo enlaces: sin JavaScript, o con Ctrl/Cmd-clic, navegan normal.
 */

type Navigation = { pending: boolean; target: string | null; navigate: (href: string) => void };

const NavigationContext = createContext<Navigation | null>(null);

/** Envuelve los enlaces (`PendingLink`) y el contenido (`PendingContent`) que cambian juntos. */
export function PendingNavigation({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState<string | null>(null);

  const navigate = (href: string) => {
    setTarget(href);
    startTransition(() => router.push(href));
  };

  return (
    <NavigationContext value={{ pending, target: pending ? target : null, navigate }}>{children}</NavigationContext>
  );
}

/** Destino que se está cargando (para marcarlo activo antes de que llegue), o null. */
export function usePendingTarget(): string | null {
  return useContext(NavigationContext)?.target ?? null;
}

/** Enlace que, dentro de `PendingNavigation`, avisa que está cargando. Fuera de él es un `Link` común. */
export function PendingLink({ href, onClick, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const navigation = useContext(NavigationContext);

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    // * Abrir en otra pestaña (Ctrl/Cmd/Shift-clic o clic del medio) sigue siendo del navegador.
    if (
      !navigation ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    navigation.navigate(href);
  }

  return <Link href={href} onClick={handleClick} {...props} />;
}

/** El contenido que cambia con la navegación: mientras carga, muestra `fallback` (su esqueleto). */
export function PendingContent({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return useContext(NavigationContext)?.pending ? fallback : children;
}
