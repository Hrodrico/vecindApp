import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getEnabledFeatures, getEnabledModules } from "@/lib/data";
import { featureParents } from "@/lib/features";
import { can, roleLabels } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { ModuleToggleList } from "@/components/admin/ModuleToggleList";
import type { FeatureKey, ModuleKey } from "@/types/site";
import { setModuleEnabledAction } from "../actions";
import { SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";

export const metadata: Metadata = {
  title: "Administración",
};

/** Qué pasa al apagar cada módulo, para que quien lo apaga sepa el efecto. */
const moduleDescriptions: Record<ModuleKey, string> = {
  parking: "Apagado, desaparece del menú y nadie puede reservar. Las reservas hechas se conservan.",
  wall: "Publicaciones de la comunidad con fotos, me gusta y comentarios, y el aviso del próximo evento. Apagado, se conservan.",
  visitors:
    "Conserjería registra quién entra, a qué vivienda y dónde estaciona; cada vivienda ve sus visitas. Apagado, se conserva el registro.",
  community:
    "Contactos del comité, la administración y conserjería, y datos para pagos. Apagado, también se apagan sus secciones.",
};

/** Nombre y efecto de cada sección; se muestran bajo su módulo. */
const features: Record<FeatureKey, { label: string; description: string }> = {
  communityDocuments: {
    label: "Documentos y formularios",
    description: "Enlaces al reglamento, censos y formularios.",
  },
  communityInfo: {
    label: "Información útil",
    description: "Trámites y avisos prácticos, como el certificado de residencia.",
  },
  visitorsIdScan: {
    label: "Escanear cédula",
    description: "Al registrar una visita, conserjería escanea el QR de la cédula con la cámara y el RUT se llena solo.",
  },
};

export default function AdminPage() {
  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Administración</h1>
        <p className="mt-1 text-muted">Enciende o apaga las secciones de la app para toda la comunidad.</p>
      </header>
      <Suspense fallback={<AdminSkeleton />}>
        <AdminContent />
      </Suspense>
    </Container>
  );
}

async function AdminContent() {
  const [{ resident }, enabled, enabledFeatures] = await Promise.all([
    getSession(),
    getEnabledModules(),
    getEnabledFeatures(),
  ]);
  if (!can(resident.role, "modules:manage")) notFound();

  // * Solo los módulos contratados: los demás los activa quien mantiene la app, en la config.
  const keys = (Object.keys(site.modules) as ModuleKey[]).filter((key) => site.modules[key]);
  const featureKeys = (Object.keys(site.features) as FeatureKey[]).filter((key) => site.features[key]);

  return (
    <section aria-labelledby="modulos" className="space-y-3">
      <h2 id="modulos" className="text-lg font-semibold">
        Módulos
      </h2>
      <p className="text-sm text-muted">Ingresaste como {roleLabels[resident.role]}.</p>
      <ModuleToggleList
        items={keys.flatMap((key) => [
          {
            key,
            label: site.labels[key],
            description: moduleDescriptions[key],
            enabled: enabled[key],
          },
          ...featureKeys
            .filter((feature) => featureParents[feature] === key)
            .map((feature) => ({
              key: feature,
              ...features[feature],
              enabled: enabledFeatures[feature],
              parentLabel: site.labels[key],
              locked: !enabled[key],
            })),
        ])}
        toggleAction={setModuleEnabledAction}
      />
    </section>
  );
}

function AdminSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection>
        <SkeletonList rows={4} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
