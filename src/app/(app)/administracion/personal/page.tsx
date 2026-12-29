import { AddDisclosure } from "@/components/ui/AddDisclosure";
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
import { InactivePeople } from "@/components/admin/InactivePeople";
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
    <Container width="4xl" className="space-y-6 py-6 lg:py-10">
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
  if (!can(resident, "staff:manage")) notFound();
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

      <AddDisclosure id="agregar-personal" label="Agregar cuenta del equipo">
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
      </AddDisclosure>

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

      <InactivePeople headingId="personal-de-baja" people={inactive} action={setStaffActiveAction} />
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
