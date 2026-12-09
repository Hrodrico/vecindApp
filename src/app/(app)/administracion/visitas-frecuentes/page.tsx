import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import {
  getEnabledFeatures,
  getEnabledModules,
  getFrequentVisitorLimit,
  getFrequentVisitors,
  getUnits,
  getBoothTerm,
} from "@/lib/data";
import { awaitsReview, MAX_FREQUENT_PLATES, MAX_REVIEW_NOTE } from "@/lib/frequent-visitors";
import { ADMIN_HREF, FREQUENT_VISITORS_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { FrequentLimitForm } from "@/components/visitors/FrequentLimitForm";
import { FrequentVisitorCard } from "@/components/visitors/FrequentVisitorCard";
import { FrequentVisitorForm } from "@/components/visitors/FrequentVisitorForm";
import { SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import {
  requestFrequentVisitorAction,
  reviewFrequentVisitorAction,
  setFrequentLimitAction,
} from "../../visitas/frecuentes/actions";
import { frequentRelationOptions, frequentVisitorItem } from "../../visitas/frecuentes/view";
import { BackLink } from "@/components/ui/BackLink";
import { Alert } from "@/components/ui/Alert";
import { EmptyState } from "@/components/ui/EmptyState";
import { CheckCircleIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Visitas frecuentes por aprobar",
};

/** Bandeja de la administración: aprobar o rechazar, cargar visitas directo y fijar el límite por vivienda. */
export default function FrequentReviewPage() {
  if (!site.modules.visitors || !site.features.visitorsFrequent) notFound();

  return (
    <Container className="max-w-3xl space-y-6 py-6 lg:py-10">
      <BackLink href={ADMIN_HREF} to="Administración" />
      <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Visitas frecuentes</h1>
      <Suspense fallback={<ReviewSkeleton />}>
        <ReviewContent />
      </Suspense>
    </Container>
  );
}

async function ReviewContent() {
  const [{ resident }, modules, features] = await Promise.all([
    getSession(),
    getEnabledModules(),
    getEnabledFeatures(),
  ]);
  if (!can(resident.role, "frequent-visitors:review")) notFound();
  if (!modules.visitors || !features.visitorsFrequent) {
    return (
      <Alert severity="info" role="status">
        Las visitas frecuentes están apagadas. Se encienden en Administración, dentro de {site.labels.visitors}.
      </Alert>
    );
  }
  const [visitors, units, limit, term] = await Promise.all([
    getFrequentVisitors({ statuses: ["pending", "approved"] }),
    getUnits(),
    getFrequentVisitorLimit(),
    getBoothTerm(),
  ]);
  const toReview = visitors.filter(awaitsReview);

  return (
    <>
      <section aria-labelledby="por-aprobar" className="space-y-3">
        <h2 id="por-aprobar" className="text-lg font-semibold">
          Por aprobar <span className="font-normal text-muted">({toReview.length})</span>
        </h2>
        {toReview.length ? (
          toReview.map((visitor) => (
            <FrequentVisitorCard
              term={term}
              key={visitor.id}
              item={frequentVisitorItem(visitor, units, { withUnit: true })}
              reviewAction={reviewFrequentVisitorAction}
              maxPlates={MAX_FREQUENT_PLATES}
              maxNoteLength={MAX_REVIEW_NOTE}
            />
          ))
        ) : (
          <EmptyState
            size="compact"
            icon={<CheckCircleIcon />}
            title="No hay solicitudes pendientes"
            description="Cuando una vivienda pida una visita frecuente, aparecerá aquí para aprobarla."
          />
        )}
        <Link
          href={FREQUENT_VISITORS_HREF}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline"
        >
          Ver el libro de visitas frecuentes
        </Link>
      </section>

      <section aria-labelledby="cargar-frecuente" className="space-y-3 rounded-3xl bg-surface p-4 sm:p-6">
        <h2 id="cargar-frecuente" className="text-lg font-semibold">
          Agregar al libro
        </h2>
        <FrequentVisitorForm
          term={term}
          action={requestFrequentVisitorAction}
          unit={{ options: units.map((unit) => ({ value: unit.id, label: unit.label })) }}
          relationOptions={frequentRelationOptions}
          hint="Lo que agrega la administración queda aprobado de inmediato."
          submitLabel="Agregar al libro"
          idPrefix="admin-frequent"
        />
      </section>

      <section aria-labelledby="limite-frecuentes" className="space-y-3">
        <h2 id="limite-frecuentes" className="text-lg font-semibold">
          Límite por vivienda
        </h2>
        <p className="text-sm text-muted">
          Cuenta las pendientes y las aprobadas. Bajarlo no da de baja las que ya hay.
        </p>
        <FrequentLimitForm limit={limit} action={setFrequentLimitAction} />
      </section>
    </>
  );
}

function ReviewSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection>
        <SkeletonList rows={2} />
      </SkeletonSection>
      <SkeletonSection card>
        <SkeletonForm fields={4} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
