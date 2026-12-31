import type { Metadata } from "next";
import type { OwnDirectorySettings } from "@/types/content";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { site } from "@/lib/site";
import { PRIVACY_PATH } from "@/lib/privacy";
import { GUIDE_PATH } from "@/lib/guide";
import { committeeFormOptions, committeePositionLabel } from "@/lib/committee";
import { getTotpFactorId, listPasskeys, passkeysNeedTotp } from "@/lib/auth";
import {
  getEnabledFeatures,
  getOwnDirectorySettings,
  getOwnPhone,
  getPetNotifications,
  getVehicles,
  getWallNotifications,
  getBoothTerm,
} from "@/lib/data";
import { formatMoment } from "@/lib/datetime";
import { demoMode } from "@/lib/demo-mode";
import { FREQUENT_VISITORS_HREF } from "@/lib/navigation";
import { formatPlate } from "@/lib/plate";
import { isUnitHolder, relationLabels } from "@/lib/residents";
import { can, canUsePasskey, canUseTotp } from "@/lib/roles";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { NavSideToggle } from "@/components/layout/NavSideToggle";
import { ModuleToggleList } from "@/components/admin/ModuleToggleList";
import { PhoneForm } from "@/components/profile/PhoneForm";
import { CommitteeFormChoice } from "@/components/profile/CommitteeFormChoice";
import { PasskeyManager } from "@/components/security/PasskeyManager";
import { qrLogo } from "@/app/qr-logo";
import { TotpManager } from "@/components/security/TotpManager";
import { VehicleList } from "@/components/residents/VehicleList";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ClockIcon,
  FingerprintIcon,
  LockIcon,
  QuestionCircleFillIcon,
} from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/button-styles";
import { Tooltip } from "@/components/ui/Tooltip";
import { ClosingDetails } from "@/components/ui/CloseOnSuccess";
import { PushDeviceManager } from "@/components/push/PushDeviceManager";
import { SkeletonForm, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import {
  addOwnPlateAction,
  deleteOwnPlateAction,
  setCommitteeFormAction,
  setDirectoryPhoneAction,
  setNoticeSettingAction,
  updateOwnPhoneAction,
} from "./actions";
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
import { pushDeviceProps } from "./push-view";

export const metadata: Metadata = {
  title: "Mi perfil",
};

const sectionClass = "space-y-4 rounded-3xl bg-surface p-4 sm:p-6";

/** Mi Perfil: datos de contacto, patentes de la vivienda, visitas frecuentes, seguridad del ingreso y preferencias. */
export default function ProfilePage() {
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Mi perfil</h1>
        {/* * En el celular no hay globo: el botón dice "Ayuda". En computador, solo el ícono. */}
        <Tooltip label="Ayuda: cómo usar la app, paso a paso" describes>
          <Link href={GUIDE_PATH} className={`${buttonClass("secondary", "sm")} lg:w-11 lg:px-0`}>
            <QuestionCircleFillIcon aria-hidden className="h-5 w-5 shrink-0 text-primary" />
            <span className="lg:sr-only">Ayuda</span>
          </Link>
        </Tooltip>
      </div>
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
    getVisibleModules(),
    getEnabledFeatures(),
    getBoothTerm(),
  ]);
  const t = (text: string) => boothText(text, term);
  const committee = resident.role === "committee";
  const [phone, vehicles, wallNotices, petNotices, push, directory] = await Promise.all([
    getOwnPhone(resident.id),
    unit ? getVehicles({ unitId: unit.id }) : [],
    modules.wall ? getWallNotifications(resident.id) : false,
    modules.pets ? getPetNotifications(resident.id) : false,
    pushDeviceProps(),
    committee ? getOwnDirectorySettings(resident.id) : Promise.resolve<OwnDirectorySettings>({ showPhone: false }),
  ]);
  const directoryPhone = directory.showPhone;
  // * Sin cargo, o con uno sin formas, no hay nada que elegir.
  const formOptions = committee ? committeeFormOptions(directory.position, site.committee.positions) : [];
  const holder = isUnitHolder(resident.relation);
  // * Ingreso seguro: la cuenta compartida de la caseta no usa ninguno de los dos (ver canUsePasskey).
  const passkey = features.loginPasskey && canUsePasskey(resident.role);
  const totp = features.loginTotp && canUseTotp(resident.role);
  const plates = vehicles
    .filter((vehicle) => vehicle.unitId === unit?.id)
    .toSorted((a, b) => a.plate.localeCompare(b.plate))
    .map((vehicle) => ({ value: vehicle.id, label: formatPlate(vehicle.plate) }));
  // * A quién le avisamos (como en notifyChange de actions.ts): nadie se avisa a sí mismo.
  const notified = [
    !can(resident, "residents:manage") && "la administración",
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
            <dt className="font-semibold">Nombre</dt>
            <dd>{resident.name}</dd>
          </div>
          <div>
            <dt className="font-semibold">{unit ? "Vivienda" : "Perfil"}</dt>
            <dd>{subtitle}</dd>
          </div>
          {resident.email && (
            <div>
              <dt className="font-semibold">Correo de ingreso</dt>
              <dd className="break-all">{resident.email}</dd>
            </div>
          )}
        </dl>
        {/* * La caseta no tiene celular propio: su teléfono es el de Conserjería en el directorio. */}
        {resident.role !== "concierge" && (
          <PhoneForm phone={phone ?? ""} action={updateOwnPhoneAction} hint={t(phoneHint(unit !== null, notice))} />
        )}
        {/**
         * * El comité sale en el directorio de Comunidad con su nombre, cargo y vivienda; el celular, si lo elige. Se
         * * configura una vez: plegado, dice cómo sale, y al abrirlo están las dos cosas juntas.
         */}
        {committee && (
          <ClosingDetails className="group/directory rounded-2xl border border-border bg-background">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl p-4 [&::-webkit-details-marker]:hidden">
              <span className="text-sm">
                <span className="block font-semibold">Tu ficha en el directorio</span>
                <span className="block text-muted">
                  {[
                    directory.position &&
                      committeePositionLabel(directory.position, site.committee.positions, directory.form),
                    directoryPhone ? "celular visible" : "celular oculto",
                  ]
                    .filter(Boolean)
                    .join(" · ")
                    .replace(/^./, (first) => first.toUpperCase())}
                </span>
              </span>
              <ChevronDownIcon
                aria-hidden
                className="h-5 w-5 shrink-0 text-muted transition-transform duration-200 group-open/directory:rotate-180 motion-reduce:transition-none"
              />
            </summary>
            <div className="space-y-4 px-4 pb-4">
              {formOptions.length > 0 && (
                <CommitteeFormChoice
                  current={directory.form ?? ""}
                  options={formOptions}
                  action={setCommitteeFormAction}
                />
              )}
              <ModuleToggleList
                items={[
                  {
                    key: "directory-phone",
                    label: "Mostrar mi celular",
                    description: phone ? "En el directorio de Comunidad." : "Primero guarda tu celular arriba.",
                    help: "Sale junto a tu nombre y tu cargo del comité en Comunidad, para que los vecinos te llamen o te escriban. Oculto, te contactan por el correo del comité.",
                    enabled: directoryPhone,
                    stateText: directoryPhone ? "Visible para el condominio" : "Oculto",
                  },
                ]}
                toggleAction={setDirectoryPhoneAction}
              />
            </div>
          </ClosingDetails>
        )}
        <div className="space-y-2 text-sm text-muted">
          <p>Para cambiar tu nombre o tu correo, escríbele a la administración.</p>
          {/* * Igual que en el ingreso: el candado y el enlace al aviso, que dice cómo se usan y cuánto se guardan. */}
          <p className="flex items-center gap-1.5">
            <LockIcon aria-hidden className="h-4 w-4 shrink-0 text-primary" />
            <Link href={PRIVACY_PATH} className="font-semibold text-primary underline" target="_blank" rel="noopener">
              Conoce nuestro aviso de privacidad
              <span className="sr-only"> (se abre en otra pestaña)</span>
            </Link>
          </p>
        </div>
      </section>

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

      {push && (
        <section aria-labelledby="avisos-celular" className={sectionClass}>
          <h2 id="avisos-celular" className="text-lg font-semibold">
            Avisos en este dispositivo
          </h2>
          <p className="text-sm text-muted">{push.description} El aviso no dice el detalle: se ve al abrir la app.</p>
          <PushDeviceManager {...push} />
        </section>
      )}

      {(modules.wall || modules.pets) && (
        <section aria-labelledby="notificaciones" className={sectionClass}>
          <h2 id="notificaciones" className="text-lg font-semibold">
            Notificaciones
          </h2>
          <p className="text-sm text-muted">
            Los avisos de tus solicitudes, reservas y visitas frecuentes siempre llegan a la campana.
          </p>
          <ModuleToggleList
            items={[
              ...(modules.wall
                ? [
                    {
                      key: "wall-notices",
                      label: "Publicaciones nuevas del muro",
                      description: "Te avisamos en la campana cuando se publica algo nuevo en el muro.",
                      enabled: wallNotices,
                    },
                  ]
                : []),
              ...(modules.pets
                ? [
                    {
                      key: "pet-notices",
                      label: "Mascotas perdidas",
                      description:
                        "Te avisamos en la campana cuando se pierde una mascota del condominio y cuando aparece.",
                      enabled: petNotices,
                    },
                  ]
                : []),
            ]}
            toggleAction={setNoticeSettingAction}
          />
        </section>
      )}

      {(passkey || totp) && (
        <section aria-labelledby="seguridad" className={sectionClass}>
          <h2 id="seguridad" className="text-lg font-semibold">
            Seguridad del ingreso
          </h2>
          <p className="text-sm text-muted">
            El código al correo siempre sirve. Estas opciones son tuyas: las activas en cada dispositivo.
            {passkey &&
              totp &&
              " Puedes usar ambas: la huella para entrar rápido y la app de códigos para proteger el ingreso con el correo."}
          </p>
          {demoMode ? (
            <p className="text-sm">En el modo demo no hay cuentas: se prueban con la base real.</p>
          ) : (
            <SecurityOptions passkey={passkey} totp={totp} />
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
          <OptionTitle id="seguridad-passkey" icon={<FingerprintIcon className="h-7 w-7" />} subtitle="Passkey">
            Entrar con huella o Face ID
          </OptionTitle>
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
          <OptionTitle id="seguridad-totp" icon={<ClockIcon className="h-6 w-6" />} subtitle="Segundo factor">
            App de códigos
          </OptionTitle>
          <TotpManager
            active={Boolean(totpFactorId)}
            startAction={startTotpAction}
            confirmAction={confirmTotpAction}
            disableAction={disableTotpAction}
            logo={qrLogo}
          />
        </section>
      )}
    </>
  );
}

/**
 * * Título de una opción de seguridad: lo que hace, grande, y su nombre técnico debajo, más chico (como el
 * * botón de la caseta: el nombre del conserje y "Conserjería"). La región se nombra solo con el título.
 */
function OptionTitle({
  id,
  icon,
  subtitle,
  children,
}: {
  id: string;
  icon: ReactNode;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <h3 className="flex items-center gap-3">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
        {icon}
      </span>
      <span className="min-w-0">
        <span id={id} className="block leading-tight font-semibold">
          {children}
        </span>
        <span className="block text-xs text-muted">{subtitle}</span>
      </span>
    </h3>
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

/** Para qué sirve el celular: al vecino lo avisa la conserjería; al equipo lo ubican la conserjería y el comité. */
function phoneHint(hasUnit: boolean, notice: string): string {
  const use = hasUnit ? "Conserjería lo usa para avisarte." : "La conserjería y el comité lo usan para ubicarte.";
  return notice ? `${use} Al guardarlo, ${notice}.` : use;
}
