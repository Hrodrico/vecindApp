import { Skeleton } from "@/components/ui/Skeleton";
import { BOTTOM_TABS } from "@/lib/navigation";
import { bottomBarClass } from "./nav-styles";

type Props = {
  /** Cuántos destinos tendrá el menú, contando el inicio (aproximado: depende del perfil). */
  items: number;
  variant: "side" | "bottom";
};

const pulseClass = "animate-pulse motion-reduce:animate-none";
const labelWidths = ["w-20", "w-32", "w-24", "w-28"];

/**
 * El menú mientras se sabe el perfil: la misma forma de `AppNavigation`, sin nombres ni enlaces, para no mostrar
 * destinos que después cambian. Oculto al lector de pantalla: la página ya anuncia que está cargando.
 */
export function NavigationSkeleton({ items, variant }: Props) {
  if (variant === "bottom") {
    // * Sin el inicio, como la barra real.
    const tabs = Math.min(items - 1, BOTTOM_TABS);
    return (
      <div aria-hidden data-nav-skeleton={variant} className={bottomBarClass}>
        <div className={`flex ${pulseClass}`}>
          {Array.from({ length: tabs }, (_, i) => (
            <div key={i} className="flex min-h-14 flex-1 flex-col items-center justify-center gap-1.5">
              <Skeleton className="h-6 w-6 rounded-lg" />
              <Skeleton className="h-2.5 w-10 rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div aria-hidden data-nav-skeleton={variant} className={`space-y-1 ${pulseClass}`}>
      {Array.from({ length: items }, (_, i) => (
        <div
          key={i}
          className="flex min-h-11 items-center gap-3 px-3 in-data-[nav-collapsed=true]:justify-center in-data-[nav-collapsed=true]:px-0"
        >
          <Skeleton tone="background" className="h-5 w-5 shrink-0 rounded-md" />
          <Skeleton
            tone="background"
            className={`h-4 rounded in-data-[nav-collapsed=true]:hidden ${labelWidths[i % labelWidths.length]}`}
          />
        </div>
      ))}
    </div>
  );
}
