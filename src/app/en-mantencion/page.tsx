import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getDowntime } from "@/lib/data";
import { backAt, isDowntimeActive, reasonText } from "@/lib/downtime";
import { getNow } from "@/lib/session";
import { buttonClass } from "@/components/ui/button-styles";
import { RichText } from "@/components/ui/RichText";
import { WrenchIcon } from "@/components/ui/icons";
import { Skeleton, SkeletonPage } from "@/components/ui/Skeleton";

export const metadata: Metadata = {
  title: "En mantención",
};

/**
 * Lo que ve todo el resto mientras la app está en mantención (getSession() los trae aquí). No lee la sesión: la
 * sesión los volvería a traer. Terminada, vuelve al inicio.
 */
export default function DowntimePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-5 px-4 py-24 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/12 text-primary">
        <WrenchIcon aria-hidden="true" className="h-8 w-8" />
      </span>
      <p className="text-sm font-semibold tracking-wider text-accent-text uppercase">{site.shortName}</p>
      <h1 className="text-3xl font-bold tracking-tight">Estamos en mantención</h1>
      <Suspense
        fallback={
          <SkeletonPage>
            <Skeleton className="h-12 w-72" />
          </SkeletonPage>
        }
      >
        <DowntimeContent />
      </Suspense>
    </main>
  );
}

async function DowntimeContent() {
  const [downtime, now] = await Promise.all([getDowntime(), getNow()]);
  if (!isDowntimeActive(downtime, now, site.timeZone) || !downtime) redirect("/");
  return (
    <>
      <div className="max-w-md space-y-1 text-muted">
        {/* * Una lista (viñetas) se lee alineada a la izquierda, centrada como bloque. */}
        <RichText text={reasonText(downtime.reason)} className="mx-auto w-fit text-left" />
        <p className="font-semibold text-foreground">
          {backAt(downtime, now, { locale: site.locale, timeZone: site.timeZone })}
        </p>
      </div>
      {/* * Sin prefetch: al tocarlo se pide el inicio y, si ya terminó, entra a la app. */}
      <Link href="/" prefetch={false} className={buttonClass("primary", "md")}>
        Reintentar
      </Link>
    </>
  );
}
