import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getTotpFactorId, listPasskeys, passkeysNeedTotp } from "@/lib/auth";
import {
  getEnabledFeatures,
  getEnabledModules,
  getOwnPhone,
  getVehicles,
  getWallNotifications,
  getBoothTerm,
} from "@/lib/data";
import { formatMoment } from "@/lib/datetime";
import { demoMode } from "@/lib/demo-mode";
import { FREQUENT_VISITORS_HREF } from "@/lib/navigation";
import { formatPlate } from "@/lib/plate";
import { isUnitHolder, relationLabels } from "@/lib/residents";
import { can, canUseTotp } from "@/lib/roles";
import { getNow, getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { NavSideToggle } from "@/components/layout/NavSideToggle";
import { ModuleToggleList } from "@/components/admin/ModuleToggleList";
import { PhoneForm } from "@/components/profile/PhoneForm";
import { PasskeyManager } from "@/components/security/PasskeyManager";
import { TotpManager } from "@/components/security/TotpManager";
import { VehicleList } from "@/components/residents/VehicleList";
import { ChevronRightIcon, ClockIcon, FingerprintIcon } from "@/components/ui/icons";
import { SkeletonForm, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { addOwnPlateAction, deleteOwnPlateAction, setWallNotificationsAction, updateOwnPhoneAction } from "./actions";
import {
  confirmTotpAction,
  deletePasskeyAction,
  disableTotpAction,
  finishPasskeyRegistrationAction,
  startPasskeyRegistrationAction,
  startTotpAction,
  confirmTotpForPasskeysAction,
} from "./security-actions";
import { boothText, roleLabel } from "@/lib/booth-terms";

export const metadata: Metadata = {
  title: "Mi perfil",
};

const sectionClass = "space-y-4 rounded-3xl bg-surface p-4 sm:p-6";

/** Mi Perfil: datos de contacto, patentes de la vivienda, visitas frecuentes, seguridad del ingreso y preferencias. */
export default function ProfilePage() {
  return (
    <Container className="max-w-3xl space-y-6 py-6 lg:py-10">
      <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Mi perfil</h1>
      <Suspense fallback={<ProfileSkeleton />}>
        <ProfileContent />
      </Suspense>
      {/**
       * * Solo en computador: la barra lateral no existe en el celular (la navegación va abajo). El modo
       * * oscuro no va aquí: ya está en el menú de la cuenta.
       */}
      <section aria-labelledby="preferencias" className={`${sectionClass} hidden lg:block`}>
        <h2 id="preferencias" className="text-lg font-semibold">
          Preferencias
        </h2>
        <p className="text-sm text-muted">Se guardan en este dispositivo.</p>
        <NavSideToggle />
      </section>
    </Container>
  );
}

async function ProfileContent() {
  const [{ resident, unit }, modules, features, term] = await Promise.all([
    getSession(),
    getEnabledModules(),
    getEnabledFeatures(),
    getBoothTerm(),
  ]);
  const t = (text: string) => boothText(text, term);
  const [phone, vehicles, wallNotices] = await Promise.all([
    getOwnPhone(resident.id),
    unit ? getVehicles() : [],
    modules.wall ? getWallNotifications(resident.id) : false,
  ]);
  const holder = isUnitHolder(resident.relation);
  const plates = vehicles
    .filter((vehicle) => vehicle.unitId === unit?.id)
    .toSorted((a, b) => a.plate.localeCompare(b.plate))
    .map((vehicle) => ({ value: vehicle.id, label: formatPlate(vehicle.plate) }));
  // * A quién le avisamos (como en notifyChange de actions.ts): nadie se avisa a sí mismo.
  const notified = [
    !can(resident.role, "residents:manage") && "la administración",
    features.contactChangeConcierge && resident.role !== "concierge" && t("la conserjería"),
  ].filter(Boolean);
  const notice = notified.length ? `le avisamos a ${notified.join(" y a ")}` : "";
  const subtitle = unit
    ? [unit.label, resident.relation && relationLabels[resident.relation]].filter(Boolean).join(" · ")
    : roleLabel(resident.role, term);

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
        <PhoneForm
          phone={phone ?? ""}
          action={updateOwnPhoneAction}
          hint={t(
            notice ? `Conserjería lo usa para avisarte. Al guardarlo, ${notice}.` : "Conserjería lo usa para avisarte.",
          )}
        />
        <p className="text-sm text-muted">Para cambiar tu nombre o tu correo, escríbele a la administración.</p>
      </section>

      {unit && (
        <section aria-labelledby="patentes" className={sectionClass}>
          <h2 id="patentes" className="text-lg font-semibold">
            Patentes de {unit.label}
          </h2>
          <p className="text-sm text-muted">
            {t("Conserjería da acceso con estas patentes.")}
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
            <span className="block text-sm text-muted">
              {t(`Quién entra a ${unit.label} sin que la conserjería la anuncie.`)}
            </span>
          </span>
          <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" />
        </Link>
      )}

      {modules.wall && (
        <section aria-labelledby="notificaciones" className={sectionClass}>
          <h2 id="notificaciones" className="text-lg font-semibold">
            Notificaciones
          </h2>
          <p className="text-sm text-muted">
            Los avisos de tus solicitudes, reservas y visitas frecuentes siempre llegan a la campana.
          </p>
          <ModuleToggleList
            items={[
              {
                key: "wall-notices",
                label: "Publicaciones nuevas del muro",
                description: "Te avisamos en la campana cuando se publica algo nuevo en el muro.",
                enabled: wallNotices,
              },
            ]}
            toggleAction={setWallNotificationsAction}
          />
        </section>
      )}

      {(features.loginPasskey || (features.loginTotp && canUseTotp(resident.role))) && (
        <section aria-labelledby="seguridad" className={sectionClass}>
          <h2 id="seguridad" className="text-lg font-semibold">
            Seguridad del ingreso
          </h2>
          <p className="text-sm text-muted">
            El código al correo siempre sirve. Estas opciones son tuyas: las activas en cada dispositivo.
            {features.loginPasskey &&
              features.loginTotp &&
              canUseTotp(resident.role) &&
              " Puedes usar ambas: la huella para entrar rápido y la app de códigos para proteger el ingreso con el correo."}
          </p>
          {demoMode ? (
            <p className="text-sm">En el modo demo no hay cuentas: se prueban con la base real.</p>
          ) : (
            <SecurityOptions passkey={features.loginPasskey} totp={features.loginTotp && canUseTotp(resident.role)} />
          )}
        </section>
      )}
    </>
  );
}

/** Passkeys y app de códigos de quien inició sesión (Supabase Auth, con su sesión). */
async function SecurityOptions({ passkey, totp }: { passkey: boolean; totp: boolean }) {
  const [passkeys, totpFactorId, needsTotp, now] = await Promise.all([
    passkey ? listPasskeys() : [],
    totp ? getTotpFactorId() : undefined,
    passkey ? passkeysNeedTotp() : false,
    getNow(),
  ]);
  const moment = (iso: string) => formatMoment(new Date(iso), now, site.locale, site.timeZone);
  // * Cada opción en su tarjeta: son dos formas distintas de proteger el ingreso.
  const card = "space-y-2 rounded-2xl border border-border bg-background p-4";

  return (
    <>
      {passkey && (
        <section aria-labelledby="seguridad-passkey" className={card}>
          <h3 id="seguridad-passkey" className="flex items-center gap-2 font-semibold">
            <FingerprintIcon className="h-5 w-5 shrink-0 text-primary" />
            Entrar con huella o Face ID (passkey)
          </h3>
          <p className="text-sm text-muted">
            En la pantalla de ingreso, &quot;Entrar con huella o Face ID&quot; y listo: sin esperar el correo.
          </p>
          <PasskeyManager
            passkeys={passkeys.map((item) => ({
              id: item.id,
              detail: [
                `Agregada: ${moment(item.createdAt)}`,
                item.lastUsedAt ? `Último uso: ${moment(item.lastUsedAt)}` : "Aún sin usar",
              ].join(" · "),
            }))}
            start={startPasskeyRegistrationAction}
            finish={finishPasskeyRegistrationAction}
            deleteAction={deletePasskeyAction}
            confirmAction={needsTotp ? confirmTotpForPasskeysAction : undefined}
          />
        </section>
      )}
      {totp && (
        <section aria-labelledby="seguridad-totp" className={card}>
          <h3 id="seguridad-totp" className="flex items-center gap-2 font-semibold">
            <ClockIcon className="h-5 w-5 shrink-0 text-primary" />
            App de códigos (segundo factor)
          </h3>
          <TotpManager
            active={Boolean(totpFactorId)}
            startAction={startTotpAction}
            confirmAction={confirmTotpAction}
            disableAction={disableTotpAction}
          />
        </section>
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
