import { AddDisclosure } from "@/components/ui/AddDisclosure";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ModuleOff } from "@/app/(app)/ModuleOff";
import { site } from "@/lib/site";
import { getEnabledFeatures, getFrequentVisitorLimit, getFrequentVisitors, getUnits, getBoothTerm } from "@/lib/data";
import {
  awaitsReview,
  canManageFrequentVisitors,
  frequentCount,
  MAX_FREQUENT_PLATES,
  MAX_REVIEW_NOTE,
} from "@/lib/frequent-visitors";
import { FREQUENT_REVIEW_HREF, moduleHrefs } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getSession, type Session, getVisibleModules } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { FrequentVisitorBook } from "@/components/visitors/FrequentVisitorBook";
import { FrequentVisitorCard } from "@/components/visitors/FrequentVisitorCard";
import { FrequentVisitorForm } from "@/components/visitors/FrequentVisitorForm";
import { SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import {
  addFrequentPlateAction,
  removeFrequentPlateAction,
  removeFrequentVisitorAction,
  requestFrequentVisitorAction,
} from "./actions";
import { frequentRelationOptions, frequentVisitorItem } from "./view";
import { BackLink } from "@/components/ui/BackLink";
import { Alert } from "@/components/ui/Alert";
import { BoothText } from "../../booth-text";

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
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href={moduleHrefs.visitors} to={site.labels.visitors} />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Visitas frecuentes</h1>
        <p className="mt-1 text-muted">
          <BoothText>
            Personas que entran sin que la conserjería las anuncie: familia, trabajadora de casa particular o amistades.
          </BoothText>
        </p>
      </header>
      <Suspense fallback={<FrequentSkeleton />}>
        <FrequentContent />
      </Suspense>
    </Container>
  );
}

async function FrequentContent() {
  const [session, modules, features] = await Promise.all([getSession(), getVisibleModules(), getEnabledFeatures()]);
  if (!modules.visitors || !features.visitorsFrequent) {
    return (
      <ModuleOff resident={session.resident}>
        Las visitas frecuentes están desactivadas por la administración.
      </ModuleOff>
    );
  }
  if (can(session.resident, "visitors:manage")) return <BookView session={session} />;
  if (!session.unit) notFound();
  return <UnitView session={session} unitId={session.unit.id} unitLabel={session.unit.label} />;
}

/** Libro de todo el condominio: conserjería solo lee las aprobadas; la administración también quita. */
async function BookView({ session }: { session: Session }) {
  const admin = can(session.resident, "frequent-visitors:review");
  const [visitors, units] = await Promise.all([
    getFrequentVisitors({ statuses: admin ? ["pending", "approved"] : ["approved"] }),
    getUnits(),
  ]);
  const approved = visitors.filter((visitor) => visitor.status === "approved");
  const toReview = visitors.filter(awaitsReview).length;

  return (
    <section aria-labelledby="libro" className="space-y-3">
      {/* * Solo para el lector de pantalla: a la vista repetía el título de la página. */}
      <h2 id="libro" className="sr-only">
        Libro de visitas frecuentes
      </h2>
      <p className="text-sm text-muted">
        Si quien llega está aquí, regístrala sin llamar a la vivienda: el ingreso queda marcado como frecuente.
      </p>
      {admin && toReview > 0 && (
        <Alert severity="info" role="status">
          {toReview === 1 ? "Hay 1 solicitud" : `Hay ${toReview} solicitudes`} por aprobar.{" "}
          <Link href={FREQUENT_REVIEW_HREF} className="font-semibold text-primary underline">
            Revisarlas
          </Link>
        </Alert>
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
  const [visitors, units, limit, term] = await Promise.all([
    getFrequentVisitors({ unitId, statuses: ["pending", "approved"] }),
    getUnits(),
    getFrequentVisitorLimit(),
    getBoothTerm(),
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
              term={term}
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
        <AddDisclosure id="agregar-frecuente" label="Agregar visita frecuente">
          {used < limit ? (
            <FrequentVisitorForm
              term={term}
              action={requestFrequentVisitorAction}
              unit={{ id: unitId }}
              relationOptions={frequentRelationOptions}
              hint="Queda pendiente hasta que la administración la apruebe; te avisamos por correo. Dar de baja una visita o quitar una patente rige de inmediato."
              submitLabel="Pedir visita frecuente"
              idPrefix="frequent"
            />
          ) : (
            <Alert severity="warning">
              Tu vivienda llegó al máximo de {limit} visitas frecuentes. Da de baja alguna para agregar otra.
            </Alert>
          )}
        </AddDisclosure>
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
