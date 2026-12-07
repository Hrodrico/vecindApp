import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getEnabledFeatures, getEnabledModules, getOwnPhone, getVehicles } from "@/lib/data";
import { FREQUENT_VISITORS_HREF } from "@/lib/navigation";
import { formatPlate } from "@/lib/plate";
import { isUnitHolder, relationLabels } from "@/lib/residents";
import { can, roleLabels } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { NavSideToggle } from "@/components/layout/NavSideToggle";
import { PhoneForm } from "@/components/profile/PhoneForm";
import { VehicleList } from "@/components/residents/VehicleList";
import { ChevronRightIcon } from "@/components/ui/icons";
import { SkeletonForm, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { addOwnPlateAction, deleteOwnPlateAction, updateOwnPhoneAction } from "./actions";

export const metadata: Metadata = {
  title: "Mi perfil",
};

const sectionClass = "space-y-4 rounded-3xl bg-surface p-4 sm:p-6";

/** Mi Perfil: datos de contacto, patentes de la vivienda, visitas frecuentes y preferencias. */
export default function ProfilePage() {
  return (
    <Container className="max-w-3xl space-y-6 py-6 lg:py-10">
      <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Mi perfil</h1>
      <Suspense fallback={<ProfileSkeleton />}>
        <ProfileContent />
      </Suspense>
      <section aria-labelledby="preferencias" className={sectionClass}>
        <h2 id="preferencias" className="text-lg font-semibold">
          Preferencias
        </h2>
        <p className="text-sm text-muted">Se guardan en este dispositivo.</p>
        {site.themeDark && <ThemeToggle />}
        {/* * La barra lateral solo existe en computador: en el celular la navegación va abajo. */}
        <div className="hidden lg:block">
          <NavSideToggle />
        </div>
      </section>
    </Container>
  );
}

async function ProfileContent() {
  const [{ resident, unit }, modules, features] = await Promise.all([
    getSession(),
    getEnabledModules(),
    getEnabledFeatures(),
  ]);
  const [phone, vehicles] = await Promise.all([getOwnPhone(resident.id), unit ? getVehicles() : []]);
  const holder = isUnitHolder(resident.relation);
  const plates = vehicles
    .filter((vehicle) => vehicle.unitId === unit?.id)
    .toSorted((a, b) => a.plate.localeCompare(b.plate))
    .map((vehicle) => ({ value: vehicle.id, label: formatPlate(vehicle.plate) }));
  // * A quién le avisamos (como en notifyChange de actions.ts): nadie se avisa a sí mismo.
  const notified = [
    !can(resident.role, "residents:manage") && "la administración",
    features.contactChangeConcierge && resident.role !== "concierge" && "conserjería",
  ].filter(Boolean);
  const notice = notified.length ? `le avisamos a ${notified.join(" y a ")}` : "";
  const subtitle = unit
    ? [unit.label, resident.relation && relationLabels[resident.relation]].filter(Boolean).join(" · ")
    : roleLabels[resident.role];

  return (
    <>
      <section aria-labelledby="tus-datos" className={sectionClass}>
        <h2 id="tus-datos" className="text-lg font-semibold">
          Tus datos
        </h2>
        <dl className="space-y-2 text-sm">
          <div>
            <dt className="text-muted">Nombre</dt>
            <dd className="font-semibold">{resident.name}</dd>
          </div>
          <div>
            <dt className="text-muted">{unit ? "Vivienda" : "Perfil"}</dt>
            <dd className="font-semibold">{subtitle}</dd>
          </div>
          {resident.email && (
            <div>
              <dt className="text-muted">Correo de ingreso</dt>
              <dd className="font-semibold break-all">{resident.email}</dd>
            </div>
          )}
        </dl>
        <p className="text-sm text-muted">Para cambiar tu nombre o tu correo, escríbele a la administración.</p>
        <PhoneForm
          phone={phone ?? ""}
          action={updateOwnPhoneAction}
          hint={
            notice ? `Conserjería lo usa para avisarte. Al guardarlo, ${notice}.` : "Conserjería lo usa para avisarte."
          }
        />
      </section>

      {unit && (
        <section aria-labelledby="patentes" className={sectionClass}>
          <h2 id="patentes" className="text-lg font-semibold">
            Patentes de {unit.label}
          </h2>
          <p className="text-sm text-muted">
            Conserjería da acceso con estas patentes.
            {holder && notice && ` Al agregar o quitar una, ${notice}.`}
          </p>
          {holder ? (
            <VehicleList
              unitId={unit.id}
              unitLabel={unit.label}
              plates={plates}
              addAction={addOwnPlateAction}
              deleteAction={deleteOwnPlateAction}
            />
          ) : (
            <>
              {plates.length ? (
                <ul aria-label={`Patentes de ${unit.label}`} className="flex flex-wrap gap-2">
                  {plates.map((plate) => (
                    <li
                      key={plate.value}
                      className="rounded-xl border border-border bg-background px-3 py-2 font-mono font-semibold"
                    >
                      {plate.label}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">Sin patentes registradas.</p>
              )}
              <p className="text-sm">Las cambian el propietario, su cónyuge o el arrendatario.</p>
            </>
          )}
        </section>
      )}

      {unit && modules.visitors && features.visitorsFrequent && (
        <Link
          href={FREQUENT_VISITORS_HREF}
          className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-border bg-background p-4 transition hover:border-primary"
        >
          <span>
            <span className="block font-semibold">Visitas frecuentes</span>
            <span className="block text-sm text-muted">Quién entra a {unit.label} sin que conserjería la anuncie.</span>
          </span>
          <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" />
        </Link>
      )}
    </>
  );
}

function ProfileSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection card>
        <SkeletonForm fields={3} />
      </SkeletonSection>
      <SkeletonSection card>
        <SkeletonForm fields={1} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
