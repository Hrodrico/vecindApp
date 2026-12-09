import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getLastSignIns, getPeople, getSecureLogins, getUnits, getBoothTerm } from "@/lib/data";
import { canResetSecureLogin, secureLoginText } from "@/lib/residents";
import { ADMIN_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getNow, getSession } from "@/lib/session";
import { activeStaff, committeeMembers, inactiveStaff } from "@/lib/staff";
import { Container } from "@/components/layout/Container";
import { PersonForm } from "@/components/residents/PersonForm";
import { SignInList } from "@/components/staff/SignInList";
import { StaffCard } from "@/components/staff/StaffCard";
import { ActionForm } from "@/components/ui/ActionForm";
import { Skeleton, SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import { resetSecureLoginAction } from "../secure-login-actions";
import { saveStaffAction, setStaffActiveAction } from "./actions";
import { committeeItems, staffItem, staffRoleOptions } from "./view";
import { BackLink } from "@/components/ui/BackLink";
import { boothText } from "@/lib/booth-terms";
import { BoothText } from "../../booth-text";

export const metadata: Metadata = {
  title: "Equipo",
};

/** Equipo: cuentas de conserjería y administración, y si el personal y el comité ya ingresan. Solo el super administrador. */
export default function StaffPage() {
  return (
    <Container className="max-w-4xl space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href={ADMIN_HREF} to="Administración" />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Equipo del condominio</h1>
        <p className="mt-1 text-muted">
          <BoothText>Cuentas de conserjería y administración, y quiénes ya ingresan a la app.</BoothText>
        </p>
      </header>
      <Suspense fallback={<StaffSkeleton />}>
        <StaffContent />
      </Suspense>
    </Container>
  );
}

async function StaffContent() {
  const [{ resident }, now] = await Promise.all([getSession(), getNow()]);
  if (!can(resident.role, "staff:manage")) notFound();
  const [people, units, lastSignIns, secureLogins, term] = await Promise.all([
    getPeople(),
    getUnits(),
    getLastSignIns(),
    getSecureLogins(),
    getBoothTerm(),
  ]);
  const staff = activeStaff(people);
  const committee = committeeMembers(people);
  const inactive = inactiveStaff(people);

  return (
    <div className="space-y-8">
      <section aria-labelledby="personal" className="space-y-3">
        <h2 id="personal" className="text-lg font-semibold">
          Cuentas del equipo
        </h2>
        <ul aria-label="Cuentas del equipo" className="grid gap-3 sm:grid-cols-2">
          {staff.map((person) => (
            <li key={person.id}>
              <StaffCard
                person={{
                  ...staffItem(person, resident, lastSignIns, now, term),
                  secureLogin: secureLogins[person.id] && secureLoginText(secureLogins[person.id]),
                }}
                roleOptions={staffRoleOptions(resident, person, term)}
                saveAction={saveStaffAction}
                setActiveAction={setStaffActiveAction}
                resetLoginAction={canResetSecureLogin(resident, person) ? resetSecureLoginAction : undefined}
              />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="agregar-personal" className="space-y-4 rounded-3xl bg-surface p-4 sm:p-6">
        <h2 id="agregar-personal" className="text-lg font-semibold">
          Agregar cuenta del equipo
        </h2>
        <p className="text-sm text-muted">
          {boothText(
            "Conserjería o administración. No vive en el condominio: no se le asigna vivienda. Ingresa con el código que le llega al correo.",
            term,
          )}
        </p>
        <PersonForm
          action={saveStaffAction}
          extra={{ intent: "create" }}
          initial={{ name: "", email: "", phone: "", rut: "", foreignDocument: "", role: "concierge", relation: "" }}
          roleOptions={staffRoleOptions(resident, undefined, term)}
          submitLabel="Agregar cuenta"
          idPrefix="new-staff"
        />
      </section>

      <section aria-labelledby="comite" className="space-y-3">
        <h2 id="comite" className="text-lg font-semibold">
          Comité
        </h2>
        <p className="text-sm text-muted">
          Si ya ingresan a la app. Sus datos y su perfil se cambian en Vecinos, desde su vivienda.
        </p>
        {committee.length ? (
          <SignInList label="Comité" items={committeeItems(committee, units, lastSignIns, now, term)} />
        ) : (
          <p className="rounded-2xl border border-border p-4 text-muted">Nadie tiene el perfil de comité.</p>
        )}
      </section>

      {inactive.length > 0 && (
        <section aria-labelledby="personal-de-baja" className="space-y-3">
          <h2 id="personal-de-baja" className="text-lg font-semibold">
            Dados de baja
          </h2>
          <p className="text-sm text-muted">No pueden ingresar. Se conserva su historial; si vuelven, reactívalos.</p>
          <ul className="divide-y divide-border rounded-2xl border border-border">
            {inactive.map((person) => (
              <li key={person.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-semibold">{person.name}</p>
                  <p className="text-sm break-all text-muted">{person.email ?? "Sin correo"}</p>
                </div>
                <ActionForm action={setStaffActiveAction}>
                  <input type="hidden" name="personId" value={person.id} />
                  <input type="hidden" name="active" value="true" />
                  <button
                    type="submit"
                    aria-label={`Reactivar a ${person.name}`}
                    className="min-h-11 rounded-full border border-border px-4 text-sm font-semibold transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:border-accent not-disabled:hover:bg-accent/15 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none"
                  >
                    Reactivar
                  </button>
                </ActionForm>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function StaffSkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-6 w-48 rounded-lg" />
      <SkeletonList rows={3} />
      <Skeleton className="h-6 w-32 rounded-lg" />
      <SkeletonList rows={4} />
    </SkeletonPage>
  );
}
