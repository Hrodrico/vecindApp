import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getEnabledModules } from "@/lib/data";
import { can, roleLabels } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { ModuleToggleList } from "@/components/admin/ModuleToggleList";
import type { ModuleKey } from "@/types/site";
import { setModuleEnabledAction } from "../actions";

export const metadata: Metadata = {
  title: "Administración",
};

/** Qué pasa al apagar cada módulo, para que quien lo apaga sepa el efecto. */
const moduleDescriptions: Record<ModuleKey, string> = {
  parking: "Apagado, desaparece del menú y nadie puede reservar. Las reservas hechas se conservan.",
  community: "Contactos del comité, la administración y conserjería, datos para pagos y documentos.",
};

export default function AdminPage() {
  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Administración</h1>
        <p className="mt-1 text-muted">Enciende o apaga las secciones de la app para toda la comunidad.</p>
      </header>
      <Suspense fallback={<div aria-hidden className="h-24 rounded-2xl bg-surface" />}>
        <AdminContent />
      </Suspense>
    </Container>
  );
}

async function AdminContent() {
  const [{ resident }, enabled] = await Promise.all([getSession(), getEnabledModules()]);
  if (!can(resident.role, "modules:manage")) notFound();

  // * Solo los módulos contratados: los demás los activa quien mantiene la app, en la config.
  const keys = (Object.keys(site.modules) as ModuleKey[]).filter((key) => site.modules[key]);

  return (
    <section aria-labelledby="modulos" className="space-y-3">
      <h2 id="modulos" className="text-lg font-semibold">
        Módulos
      </h2>
      <p className="text-sm text-muted">Ingresaste como {roleLabels[resident.role]}.</p>
      <ModuleToggleList
        items={keys.map((key) => ({
          key,
          label: site.labels[key],
          description: moduleDescriptions[key],
          enabled: enabled[key],
        }))}
        toggleAction={setModuleEnabledAction}
      />
    </section>
  );
}
