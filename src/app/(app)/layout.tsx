import { cookies } from "next/headers";
import { Suspense, type ReactNode } from "react";
import { localTime } from "@/lib/datetime";
import { compactName } from "@/lib/site-name";
import { site } from "@/lib/site";
import {
  getBoothTerm,
  getConciergeRoster,
  getConciergeShift,
  getDowntime,
  getEnabledFeatures,
  getNotifications,
  getUnits,
} from "@/lib/data";
import { bellLabel, NOTIFICATIONS_HREF, unreadBadge } from "@/lib/app-notifications";
import {
  buildNavigation,
  CONCIERGE_FINGERPRINT_HREF,
  CONCIERGE_SHIFT_HREF,
  navAudience,
  PARKING_OCCUPANCY_HREF,
  PROFILE_HREF,
} from "@/lib/navigation";
import { can, isStaff, roles } from "@/lib/roles";
import { boothText, roleLabel, type BoothTerm } from "@/lib/booth-terms";
import { demoMode, getNow, getSession, getVisibleModules } from "@/lib/session";
import { shortName } from "@/lib/wall";
import { AppHeader } from "@/components/layout/AppHeader";
import { AppNavigation } from "@/components/layout/AppNavigation";
import { HiddenOnPaths } from "@/components/layout/HiddenOnPaths";
import { NavCollapseToggle } from "@/components/layout/NavCollapseToggle";
import { GUIDE_PATH } from "@/lib/guide";
import { AccountMenu, type BoothShift } from "@/components/layout/AccountMenu";
import { DemoProfileSwitcher } from "@/components/layout/DemoProfileSwitcher";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { TouchActiveStates } from "@/components/layout/TouchActiveStates";
import { ShiftNotice } from "@/components/concierge/ShiftNotice";
import { DowntimeNotice } from "@/components/downtime/DowntimeNotice";
import { Container } from "@/components/layout/Container";
import {
  canDismissNotice,
  reasonText,
  DISMISSED_DOWNTIME_COOKIE,
  DOWNTIME_ADMIN_HREF,
  downtimeStage,
  downtimeWindow,
  endLabel,
  noticeDismissed,
} from "@/lib/downtime";
import { dismissDowntimeNoticeAction, setActiveUnitAction, setDemoProfileAction, signOutAction } from "./actions";
import { markAllNotificationsReadAction, openNotificationAction } from "./notificaciones/actions";
import { finishShiftAction } from "./turno/actions";
import { notificationContext, notificationItems } from "./notificaciones/view";

/** Cuántas no leídas muestra la ventana de la campana; el resto, en "Ver todas". */
const BELL_PREVIEW = 5;

type Variant = "side" | "bottom";

const SIDEBAR_ID = "navegacion-lateral";

/**
 * * Pantallas enfocadas, sin menú, campana ni botón de la cuenta: el turno de la caseta. Ahí el botón diría
 * * "Sin identificar" justo mientras se identifica; al empezar el turno vuelve con su nombre y su menú.
 */
const FOCUS_PATHS = [CONCIERGE_SHIFT_HREF, CONCIERGE_FINGERPRINT_HREF];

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
            {/* * En el turno sobra: lo único que importa es identificarse. */}
            <WithoutFocus>
              <Suspense fallback={<span className="h-9 w-9" />}>
                <Bell />
              </Suspense>
            </WithoutFocus>
            <WithoutFocus>
              <Suspense fallback={<span className="h-9 w-24" />}>{demoMode ? <DemoSwitcher /> : <Account />}</Suspense>
            </WithoutFocus>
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
            className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-60 shrink-0 overflow-x-hidden overflow-y-auto bg-surface px-3 py-6 transition-[width] duration-200 in-data-[nav-collapsed=true]:w-18 in-data-[nav-side=right]:order-last motion-reduce:transition-none lg:block print:hidden"
          >
            <Navigation variant="side" />
          </aside>
        </WithoutFocus>
        {/* * En celular, espacio al final para que la barra inferior no tape el contenido. */}
        <main id="contenido" className="min-w-0 flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-12 print:pb-0">
          <Suspense fallback={null}>
            <DowntimeReminder />
          </Suspense>
          <Suspense fallback={null}>
            <ShiftReminder />
          </Suspense>
          {children}
        </main>
      </div>
      <WithoutFocus>
        <div className="lg:hidden print:hidden">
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
  const [{ resident, unit }, modules] = await Promise.all([getSession(), getVisibleModules()]);
  const items = buildNavigation(
    { ...site, modules },
    {
      admin: can(resident, "admin:open"),
      audience: navAudience(resident.role),
      // * Quien no reserva (sin vivienda) pero ve las de todos, entra directo a la ocupación.
      hrefs: !unit && can(resident, "parking:view-all") ? { parking: PARKING_OCCUPANCY_HREF } : undefined,
    },
  );
  return <AppNavigation items={items} variant={variant} />;
}

/**
 * * Modo mantención: unos días antes, el aviso de la programada a todos (con la X hasta mañana, salvo ese día) y, al
 * * super administrador, que está encendida (el resto no llega aquí: getSession() lo lleva a la página de mantención).
 */
async function DowntimeReminder() {
  const [{ resident }, downtime, now] = await Promise.all([getSession(), getDowntime(), getNow()]);
  const stage = downtimeStage(downtime, now, site.timeZone);
  if (!downtime || (stage !== "notice" && stage !== "active")) return null;
  const format = { locale: site.locale, timeZone: site.timeZone };
  const manage = can(resident, "downtime:manage");
  if (stage === "active") {
    return (
      <Container className="pt-4">
        <DowntimeNotice
          title="Modo mantención encendido"
          text={`Solo tú tienes acceso. ${downtime.endsAt ? `Se apaga solo ${endLabel(downtime.endsAt, now, format)}.` : "Sigue hasta que lo apagues."}`}
          link={manage ? { href: DOWNTIME_ADMIN_HREF, label: "Ver detalle" } : undefined}
        />
      </Container>
    );
  }
  const dismissed = (await cookies()).get(DISMISSED_DOWNTIME_COOKIE)?.value;
  if (noticeDismissed(dismissed, downtime, now, site.timeZone)) return null;
  const today = !canDismissNotice(downtime, now, site.timeZone);
  const window = downtimeWindow(downtime, format);
  return (
    <Container className="pt-4">
      <DowntimeNotice
        title={today ? "Hoy hay mantención programada" : "Mantención programada"}
        text={`${window.charAt(0).toUpperCase()}${window.slice(1)}, el servicio no estará disponible.`}
        reason={reasonText(downtime.reason)}
        link={manage ? { href: DOWNTIME_ADMIN_HREF, label: "Ver detalle" } : undefined}
        dismissAction={today ? undefined : dismissDowntimeNoticeAction}
      />
    </Container>
  );
}

/**
 * * Conserje de turno, solo para la cuenta de conserjería con el interruptor encendido: sin nadie identificado, un
 * * aviso sobre el contenido (quién está de turno lo dice el botón de la cuenta).
 */
async function ShiftReminder() {
  const [{ resident }, features] = await Promise.all([getSession(), getEnabledFeatures()]);
  if (resident.role !== "concierge" || !features.conciergeShift) return null;
  const shift = await getConciergeShift();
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
    notificationContext(resident, now),
    await getBoothTerm(),
  );
  return (
    <NotificationBell
      href={NOTIFICATIONS_HREF}
      unread={unread.length}
      badge={unreadBadge(unread.length)}
      label={bellLabel(unread.length)}
      items={unread.slice(0, BELL_PREVIEW)}
      openAction={openNotificationAction}
      markAllAction={markAllNotificationsReadAction}
    />
  );
}

/** Quién está de turno, para el botón de la cuenta de la caseta (solo con el conserje de turno encendido). */
async function boothShift(role: string, term: BoothTerm): Promise<BoothShift | undefined> {
  if (role !== "concierge") return undefined;
  const features = await getEnabledFeatures();
  if (!features.conciergeShift) return undefined;
  const shift = await getConciergeShift();
  // * Con la huella encendida, a quien está de turno y aún no la registra se le ofrece en el menú.
  const withoutFingerprint =
    shift && features.conciergeFingerprint
      ? !(await getConciergeRoster()).find((item) => item.id === shift.conciergeId)?.hasPasskey
      : false;
  return {
    fingerprintHref: withoutFingerprint ? CONCIERGE_FINGERPRINT_HREF : undefined,
    name: shift?.name ?? null,
    endsAt: shift?.endsAt,
    endsLabel: shift ? localTime(new Date(shift.endsAt), site.timeZone) : undefined,
    href: CONCIERGE_SHIFT_HREF,
    unidentifiedText: boothText("Lo que registres quedará como “Conserjería”, sin tu nombre.", term),
  };
}

async function DemoSwitcher() {
  const [{ resident, unit }, units, term] = await Promise.all([getSession(), getUnits(), getBoothTerm()]);
  const shift = await boothShift(resident.role, term);
  return (
    <DemoProfileSwitcher
      units={units.map(({ id, label }) => ({ value: id, label }))}
      roles={roles.map((role) => ({ value: role, label: roleLabel(role, term) }))}
      currentUnitId={unit?.id}
      rolesWithoutUnit={roles.filter(isStaff)}
      currentRole={resident.role}
      action={setDemoProfileAction}
      profileHref={PROFILE_HREF}
      helpHref={GUIDE_PATH}
      themeToggle={Boolean(site.themeDark)}
      shift={shift}
      finishShiftAction={finishShiftAction}
    />
  );
}

async function Account() {
  const [{ resident, unit, units }, term] = await Promise.all([getSession(), getBoothTerm()]);
  const booth = resident.role === "concierge";
  const shift = await boothShift(resident.role, term);
  return (
    <AccountMenu
      name={shortName(resident.name)}
      subtitle={unit?.label ?? roleLabel(resident.role, term)}
      units={units.map(({ id, label }) => ({ value: id, label }))}
      currentUnitId={unit?.id}
      unitAction={setActiveUnitAction}
      signOutAction={signOutAction}
      finishShiftAction={shift?.name ? finishShiftAction : undefined}
      shift={shift}
      signOutWarning={
        booth
          ? {
              title: "¿Cerrar sesión?",
              text: boothText(
                `El siguiente conserje necesitará el código del correo de la caseta para entrar.${
                  shift?.name ? " Si solo te vas, usa “Terminar mi turno”." : ""
                }`,
                term,
              ),
            }
          : undefined
      }
      profileHref={PROFILE_HREF}
      helpHref={GUIDE_PATH}
      themeToggle={Boolean(site.themeDark)}
    />
  );
}
