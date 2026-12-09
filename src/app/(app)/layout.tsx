import { Suspense, type ReactNode } from "react";
import { localTime } from "@/lib/datetime";
import { compactName } from "@/lib/site-name";
import { site } from "@/lib/site";
import {
  getBoothTerm,
  getConciergeShift,
  getEnabledFeatures,
  getEnabledModules,
  getNotifications,
  getUnits,
} from "@/lib/data";
import { bellLabel, NOTIFICATIONS_HREF, unreadBadge } from "@/lib/app-notifications";
import { buildNavigation, CONCIERGE_SHIFT_HREF, PARKING_OCCUPANCY_HREF, PROFILE_HREF } from "@/lib/navigation";
import { can, isStaff, roles } from "@/lib/roles";
import { boothText, roleLabel } from "@/lib/booth-terms";
import { demoMode, getNow, getSession } from "@/lib/session";
import { AppHeader } from "@/components/layout/AppHeader";
import { AppNavigation } from "@/components/layout/AppNavigation";
import { HiddenOnPaths } from "@/components/layout/HiddenOnPaths";
import { NavCollapseToggle } from "@/components/layout/NavCollapseToggle";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { DemoProfileSwitcher } from "@/components/layout/DemoProfileSwitcher";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { TouchActiveStates } from "@/components/layout/TouchActiveStates";
import { ShiftChip } from "@/components/concierge/ShiftChip";
import { ShiftNotice } from "@/components/concierge/ShiftNotice";
import { setActiveUnitAction, setDemoProfileAction, signOutAction } from "./actions";
import { markAllNotificationsReadAction, openNotificationAction } from "./notificaciones/actions";
import { finishShiftAction } from "./turno/actions";
import { notificationContext, notificationItems } from "./notificaciones/view";

/** Cuántas no leídas muestra la ventana de la campana; el resto, en "Ver todas". */
const BELL_PREVIEW = 5;

type Variant = "side" | "bottom";

const SIDEBAR_ID = "navegacion-lateral";

/** Pantallas enfocadas, sin menú, campana ni indicador del turno: el turno de la caseta. */
const FOCUS_PATHS = [CONCIERGE_SHIFT_HREF];

/**
 * * Sin menú en las pantallas enfocadas. Lee la URL: va en su propio Suspense (ver Navigation), con el menú de
 * * respaldo mientras tanto.
 */
function WithoutFocus({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={children}>
      <HiddenOnPaths paths={FOCUS_PATHS}>{children}</HiddenOnPaths>
    </Suspense>
  );
}

/**
 * Layout de la app de vecinos: header con la cuenta, barra lateral en computador (al lado que elija cada
 * uno en Mi Perfil) y barra inferior en celular.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-background focus:px-4 focus:py-2"
      >
        Saltar al contenido
      </a>
      <TouchActiveStates />
      <AppHeader
        name={site.name}
        shortName={site.shortName}
        compactName={compactName(site.shortName)}
        logo={site.branding.logo}
        logoDark={site.themeDark ? site.branding.logoDark : undefined}
        mark={site.branding.mark}
        navToggle={
          <WithoutFocus>
            <NavCollapseToggle controls={SIDEBAR_ID} />
          </WithoutFocus>
        }
        actions={
          // * Leen la sesión: cada uno en su propio Suspense para no frenar el resto.
          <>
            {/* * En el turno sobran: la pantalla ya dice quién está y lo único que importa es identificarse. */}
            <WithoutFocus>
              <Suspense fallback={null}>
                <Shift slot="chip" />
              </Suspense>
              <Suspense fallback={<span className="h-9 w-9" />}>
                <Bell />
              </Suspense>
            </WithoutFocus>
            <Suspense fallback={<span className="h-9 w-24" />}>{demoMode ? <DemoSwitcher /> : <Account />}</Suspense>
          </>
        }
      />
      <div className="flex flex-1 items-start">
        {/**
         * * La barra va a la derecha si la persona lo eligió (`data-nav-side` en <html>, ver NavSideToggle) y
         * * queda en solo íconos si la comprimió (`data-nav-collapsed`, ver NavCollapseToggle). Es un panel con
         * * el color de superficie, sin borde: el del header aparece solo con scroll y la línea se veía cortada.
         */}
        <WithoutFocus>
          <aside
            id={SIDEBAR_ID}
            className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-60 shrink-0 overflow-x-hidden overflow-y-auto bg-surface px-3 py-6 transition-[width] duration-200 in-data-[nav-collapsed=true]:w-18 in-data-[nav-side=right]:order-last motion-reduce:transition-none lg:block"
          >
            <Navigation variant="side" />
          </aside>
        </WithoutFocus>
        {/* * En celular, espacio al final para que la barra inferior no tape el contenido. */}
        <main id="contenido" className="min-w-0 flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-12">
          <Suspense fallback={null}>
            <Shift slot="notice" />
          </Suspense>
          {children}
        </main>
      </div>
      <WithoutFocus>
        <div className="lg:hidden">
          <Navigation variant="bottom" />
        </div>
      </WithoutFocus>
    </>
  );
}

/**
 * * La navegación depende del perfil y de los módulos encendidos, que se leen por petición.
 * * Mientras llegan, se muestra la de la config (el caso habitual) para no dejar el hueco vacío.
 * ! El fallback va en su propio Suspense: AppNavigation lee la URL (usePathname) y un fallback queda
 * ! fuera de su Suspense. Sin esto, al regenerar el esqueleto de una ruta con parámetros (ej: /muro/[id]
 * ! tras encender un módulo, que revalida el layout) Next se detiene con error y la página no carga.
 */
function Navigation({ variant }: { variant: Variant }) {
  return (
    <Suspense
      fallback={
        <Suspense fallback={null}>
          <AppNavigation items={buildNavigation(site)} variant={variant} />
        </Suspense>
      }
    >
      <SessionNavigation variant={variant} />
    </Suspense>
  );
}

async function SessionNavigation({ variant }: { variant: Variant }) {
  const [{ resident, unit }, modules] = await Promise.all([getSession(), getEnabledModules()]);
  const items = buildNavigation(
    { ...site, modules },
    {
      admin: can(resident.role, "modules:manage"),
      // * Quien no reserva (sin vivienda) pero ve las de todos, entra directo a la ocupación.
      hrefs: !unit && can(resident.role, "parking:view-all") ? { parking: PARKING_OCCUPANCY_HREF } : undefined,
    },
  );
  return <AppNavigation items={items} variant={variant} />;
}

/**
 * * Conserje de turno, solo para la cuenta de conserjería con el interruptor encendido: en el header, quién está de
 * * turno (o que nadie se identificó) y, sin nadie, un aviso sobre el contenido.
 */
async function Shift({ slot }: { slot: "chip" | "notice" }) {
  const [{ resident }, features] = await Promise.all([getSession(), getEnabledFeatures()]);
  if (resident.role !== "concierge" || !features.conciergeShift) return null;
  const [shift, term] = await Promise.all([getConciergeShift(), getBoothTerm()]);
  if (slot === "chip")
    return (
      <ShiftChip
        href={CONCIERGE_SHIFT_HREF}
        name={shift?.name ?? null}
        endsAt={shift?.endsAt}
        endsLabel={shift ? localTime(new Date(shift.endsAt), site.timeZone) : undefined}
        term={term}
      />
    );
  // * ShiftNotice lee la URL (usePathname): va en su propio Suspense, como la navegación.
  return shift ? null : (
    <Suspense fallback={null}>
      <ShiftNotice href={CONCIERGE_SHIFT_HREF} />
    </Suspense>
  );
}

async function Bell() {
  const [{ resident }, now] = await Promise.all([getSession(), getNow()]);
  const unread = notificationItems(
    await getNotifications(resident.id),
    "unread",
    notificationContext(resident.role, now),
    await getBoothTerm(),
  );
  return (
    <NotificationBell
      href={NOTIFICATIONS_HREF}
      badge={unreadBadge(unread.length)}
      label={bellLabel(unread.length)}
      items={unread.slice(0, BELL_PREVIEW)}
      openAction={openNotificationAction}
      markAllAction={markAllNotificationsReadAction}
    />
  );
}

async function DemoSwitcher() {
  const [{ resident, unit }, units, term] = await Promise.all([getSession(), getUnits(), getBoothTerm()]);
  return (
    <DemoProfileSwitcher
      units={units.map(({ id, label }) => ({ value: id, label }))}
      roles={roles.map((role) => ({ value: role, label: roleLabel(role, term) }))}
      currentUnitId={unit?.id}
      rolesWithoutUnit={roles.filter(isStaff)}
      currentRole={resident.role}
      action={setDemoProfileAction}
      profileHref={PROFILE_HREF}
      themeToggle={Boolean(site.themeDark)}
    />
  );
}

async function Account() {
  const [{ resident, unit, units }, features, term] = await Promise.all([
    getSession(),
    getEnabledFeatures(),
    getBoothTerm(),
  ]);
  const booth = resident.role === "concierge";
  const shift = booth && features.conciergeShift ? await getConciergeShift() : null;
  return (
    <AccountMenu
      name={resident.name}
      subtitle={unit?.label ?? roleLabel(resident.role, term)}
      units={units.map(({ id, label }) => ({ value: id, label }))}
      currentUnitId={unit?.id}
      unitAction={setActiveUnitAction}
      signOutAction={signOutAction}
      finishShiftAction={shift ? finishShiftAction : undefined}
      signOutWarning={
        booth
          ? boothText(
              `Es la cuenta de la caseta: el siguiente conserje necesitará el código del correo para entrar.${
                shift ? " Para irte, usa “Terminar mi turno”." : ""
              }`,
              term,
            )
          : undefined
      }
      profileHref={PROFILE_HREF}
      themeToggle={Boolean(site.themeDark)}
    />
  );
}
