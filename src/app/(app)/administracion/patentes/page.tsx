import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getEnabledFeatures, getUnitShortNames, getUnits, getVehicles } from "@/lib/data";
import { canManagePlates, plateUnits } from "@/lib/residents";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { PlateDirectory } from "@/components/residents/PlateDirectory";
import { ChevronLeftIcon } from "@/components/ui/icons";
import { Skeleton, SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import { addPlateAction, deletePlateAction } from "./actions";
import { plateUnitItems } from "./view";

export const metadata: Metadata = {
  title: "Patentes",
};

/** Patentes de cada vivienda, para el comité habilitado (y la administración). */
export default function PlatesPage() {
  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <header>
        <Link
          href="/administracion"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary"
        >
          <ChevronLeftIcon className="h-4 w-4" />
          Volver a Administración
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Patentes</h1>
        <p className="mt-1 text-muted">
          Agrega o quita patentes de cada vivienda. Cada cambio queda registrado con quién lo hizo.
        </p>
      </header>
      <Suspense fallback={<PlatesSkeleton />}>
        <PlatesContent />
      </Suspense>
    </Container>
  );
}

async function PlatesContent() {
  const [{ resident }, features] = await Promise.all([getSession(), getEnabledFeatures()]);
  if (!canManagePlates(resident.role, features)) notFound();
  const [units, names, vehicles] = await Promise.all([getUnits(), getUnitShortNames(), getVehicles()]);

  return (
    <PlateDirectory
      items={plateUnitItems(plateUnits(units, names, vehicles))}
      addAction={addPlateAction}
      deleteAction={deletePlateAction}
    />
  );
}

function PlatesSkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-12 rounded-xl" />
      <SkeletonList rows={4} />
    </SkeletonPage>
  );
}
