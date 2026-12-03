import { Suspense } from "react";
import { site } from "@/lib/site";
import { getEnabledModules, getUnits } from "@/lib/data";
import { buildNavigation, PARKING_OCCUPANCY_HREF } from "@/lib/navigation";
import { can, isStaff, roleLabels, roles } from "@/lib/roles";
import { demoMode, getSession } from "@/lib/session";
import { AppHeader } from "@/components/layout/AppHeader";
import { AppNavigation } from "@/components/layout/AppNavigation";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { DemoProfileSwitcher } from "@/components/layout/DemoProfileSwitcher";
import { TouchActiveStates } from "@/components/layout/TouchActiveStates";
import { setActiveUnitAction, setDemoProfileAction, signOutAction } from "./actions";

type Variant = "bar" | "menu";

/** Layout de la app de vecinos: header con la navegación (en celular, un menú desplegable). */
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
        logo={site.branding.logo}
        logoDark={site.themeDark ? site.branding.logoDark : undefined}
        mark={site.branding.mark}
        navigation={<Navigation variant="bar" />}
        menu={<Navigation variant="menu" />}
        actions={
          // * Lee la sesión: va en su propio Suspense para no frenar el resto.
          <Suspense fallback={<span className="h-9 w-24" />}>{demoMode ? <DemoSwitcher /> : <Account />}</Suspense>
        }
      />
      <main id="contenido" className="flex-1 pb-[calc(3rem+env(safe-area-inset-bottom))]">
        {children}
      </main>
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

async function DemoSwitcher() {
  const [{ resident, unit }, units] = await Promise.all([getSession(), getUnits()]);
  return (
    <DemoProfileSwitcher
      units={units.map(({ id, label }) => ({ value: id, label }))}
      roles={roles.map((role) => ({ value: role, label: roleLabels[role] }))}
      currentUnitId={unit?.id}
      rolesWithoutUnit={roles.filter(isStaff)}
      currentRole={resident.role}
      action={setDemoProfileAction}
      themeToggle={Boolean(site.themeDark)}
    />
  );
}

async function Account() {
  const { resident, unit, units } = await getSession();
  return (
    <AccountMenu
      name={resident.name}
      subtitle={unit?.label ?? roleLabels[resident.role]}
      units={units.map(({ id, label }) => ({ value: id, label }))}
      currentUnitId={unit?.id}
      unitAction={setActiveUnitAction}
      signOutAction={signOutAction}
      themeToggle={Boolean(site.themeDark)}
    />
  );
}
