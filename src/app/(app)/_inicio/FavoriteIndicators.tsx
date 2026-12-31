import Link from "next/link";
import { getIndicatorFavorites } from "@/lib/data";
import { FavoriteTile } from "@/components/indicators/FavoriteTile";
import { ChevronRightIcon } from "@/components/ui/icons";
import { loadIndicators } from "../indicadores/load";
import { favoriteViews, INDICATORS_HREF, indicatorSections } from "../indicadores/view";

/** Los indicadores favoritos de la persona (hasta 4), con enlace a cada gráfico. */
export async function FavoriteIndicators({ personId }: { personId: string }) {
  const keys = await getIndicatorFavorites(personId);
  if (keys.length === 0) return null;
  const { loaded } = await loadIndicators();
  if (!loaded) return null;
  const favorites = favoriteViews(indicatorSections(loaded.data, loaded.ctx), keys);
  if (favorites.length === 0) return null;
  return (
    <section aria-labelledby="tus-indicadores" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="tus-indicadores" className="font-semibold">
          Tus indicadores
        </h2>
        <Link
          href={INDICATORS_HREF}
          className="-my-2 flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline"
        >
          Ver todos
          <span className="sr-only"> los indicadores</span>
          <ChevronRightIcon aria-hidden className="h-4 w-4" />
        </Link>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {favorites.map((item) => (
          <li key={item.key}>
            <FavoriteTile
              href={item.href}
              area={item.area}
              title={item.title}
              value={item.value}
              detail={item.detail}
              bars={item.bars}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
