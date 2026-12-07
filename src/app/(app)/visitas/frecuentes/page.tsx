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
} from "@/lib/data";
import {
  awaitsReview,
  canManageFrequentVisitors,
  frequentCount,
  MAX_FREQUENT_PLATES,
  MAX_REVIEW_NOTE,
} from "@/lib/frequent-visitors";
import { FREQUENT_REVIEW_HREF, moduleHrefs } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getSession, type Session } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { FrequentVisitorBook } from "@/components/visitors/FrequentVisitorBook";
import { FrequentVisitorCard } from "@/components/visitors/FrequentVisitorCard";
import { FrequentVisitorForm } from "@/components/visitors/FrequentVisitorForm";
import { ChevronLeftIcon } from "@/components/ui/icons";
import { SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import {
  addFrequentPlateAction,
  removeFrequentPlateAction,
  removeFrequentVisitorAction,
  requestFrequentVisitorAction,
} from "./actions";
import { frequentRelationOptions, frequentVisitorItem } from "./view";

export const metadata: Metadata = {
  title: "Visitas frecuentes",
};

/**
 * Visitas frecuentes: la vivienda ve y pide las suyas; conserjería y administración ven el libro de
 * todo el condominio (conserjería, solo las aprobadas).
 */
export default function FrequentVisitorsPage() {
  if (!site.modules.visitors || !site.features.visitorsFrequent) notFound();

  return (
    <Container className="max-w-3xl space-y-6 py-6 lg:py-10">
      <Link
        href={moduleHrefs.visitors}
        className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary"
      >
        <ChevronLeftIcon className="h-4 w-4" />
        Volver a {site.labels.visitors}
      </Link>
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Visitas frecuentes</h1>
        <p className="mt-1 text-muted">
          Personas que entran sin que conserjería las anuncie: familia, trabajadora de casa particular o amistades.
        </p>
      </header>
      <Suspense fallback={<FrequentSkeleton />}>
        <FrequentContent />
      </Suspense>
    </Container>
  );
}

async function FrequentContent() {
  const [session, modules, features] = await Promise.all([getSession(), getEnabledModules(), getEnabledFeatures()]);
  if (!modules.visitors || !features.visitorsFrequent) {
    return (
      <p role="status" className="rounded-2xl border border-border bg-surface p-4">
        Las visitas frecuentes están desactivadas por la administración.
      </p>
    );
  }
  if (can(session.resident.role, "visitors:manage")) return <BookView session={session} />;
  if (!session.unit) notFound();
  return <UnitView session={session} unitId={session.unit.id} unitLabel={session.unit.label} />;
}

/** Libro de todo el condominio: conserjería solo lee las aprobadas; la administración también quita. */
async function BookView({ session }: { session: Session }) {
  const admin = can(session.resident.role, "frequent-visitors:review");
  const [visitors, units] = await Promise.all([
    getFrequentVisitors({ statuses: admin ? ["pending", "approved"] : ["approved"] }),
    getUnits(),
  ]);
  const approved = visitors.filter((visitor) => visitor.status === "approved");
  const toReview = visitors.filter(awaitsReview).length;

  return (
    <section aria-labelledby="libro" className="space-y-3">
      <h2 id="libro" className="text-lg font-semibold">
        Libro de visitas frecuentes
      </h2>
      <p className="text-sm text-muted">
        Si quien llega está aquí, regístrala sin llamar a la vivienda: el ingreso queda marcado como frecuente.
      </p>
      {admin && toReview > 0 && (
        <p role="status" className="rounded-2xl border border-primary p-3 text-sm">
          {toReview === 1 ? "Hay 1 solicitud" : `Hay ${toReview} solicitudes`} por aprobar.{" "}
          <Link href={FREQUENT_REVIEW_HREF} className="font-semibold text-primary underline">
            Revisarlas
          </Link>
        </p>
      )}
      <FrequentVisitorBook
        items={approved.map((visitor) =>
          frequentVisitorItem(visitor, units, { withUnit: true, onlyApprovedPlates: !admin }),
        )}
        emptyText="Aún no hay visitas frecuentes aprobadas."
        removeAction={admin ? removeFrequentVisitorAction : undefined}
        removePlateAction={admin ? removeFrequentPlateAction : undefined}
        maxPlates={MAX_FREQUENT_PLATES}
        maxNoteLength={MAX_REVIEW_NOTE}
      />
    </section>
  );
}

/** Las de la vivienda: el propietario, su cónyuge o el arrendatario las piden y dan de baja. */
async function UnitView({ session, unitId, unitLabel }: { session: Session; unitId: string; unitLabel: string }) {
  const [visitors, units, limit] = await Promise.all([
    getFrequentVisitors({ unitId, statuses: ["pending", "approved"] }),
    getUnits(),
    getFrequentVisitorLimit(),
  ]);
  const holder = canManageFrequentVisitors(session.resident.relation);
  const used = frequentCount(visitors, unitId);

  return (
    <>
      <section aria-labelledby="frecuentes-vivienda" className="space-y-3">
        <h2 id="frecuentes-vivienda" className="text-lg font-semibold">
          De {unitLabel}{" "}
          <span className="font-normal text-muted">
            ({used} de {limit})
          </span>
        </h2>
        {visitors.length ? (
          visitors.map((visitor) => (
            <FrequentVisitorCard
              key={visitor.id}
              item={frequentVisitorItem(visitor, units)}
              addPlateAction={holder ? addFrequentPlateAction : undefined}
              removePlateAction={holder ? removeFrequentPlateAction : undefined}
              removeAction={holder ? removeFrequentVisitorAction : undefined}
              maxPlates={MAX_FREQUENT_PLATES}
              maxNoteLength={MAX_REVIEW_NOTE}
            />
          ))
        ) : (
          <p className="text-sm text-muted">Tu vivienda aún no tiene visitas frecuentes.</p>
        )}
      </section>

      {holder ? (
        <section aria-labelledby="agregar-frecuente" className="space-y-3 rounded-3xl bg-surface p-4 sm:p-6">
          <h2 id="agregar-frecuente" className="text-lg font-semibold">
            Agregar visita frecuente
          </h2>
          {used < limit ? (
            <FrequentVisitorForm
              action={requestFrequentVisitorAction}
              unit={{ id: unitId }}
              relationOptions={frequentRelationOptions}
              hint="Queda pendiente hasta que la administración la apruebe; te avisamos por correo. Dar de baja una visita o quitar una patente rige al tiro."
              submitLabel="Pedir visita frecuente"
              idPrefix="frequent"
            />
          ) : (
            <p className="text-sm">
              Tu vivienda llegó al máximo de {limit} visitas frecuentes. Da de baja alguna para agregar otra.
            </p>
          )}
        </section>
      ) : (
        <p className="text-sm text-muted">
          Las visitas frecuentes las piden o dan de baja el propietario, su cónyuge o el arrendatario.
        </p>
      )}
    </>
  );
}

function FrequentSkeleton() {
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
