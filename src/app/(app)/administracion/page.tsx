import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import {
  getCloudUsage,
  getCommitteeEmail,
  getEnabledFeatures,
  getEnabledModules,
  getSecureLoginUsage,
} from "@/lib/data";
import { cloudMeters, formatCloudBytes } from "@/lib/cloud-usage";
import { directoryAccess } from "@/lib/directory";
import { featureParents, togglePermission } from "@/lib/features";
import { secureLoginOffNotice } from "@/lib/residents";
import { FREQUENT_REVIEW_HREF } from "@/lib/navigation";
import { can, roleLabels } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { CloudUsageMeters } from "@/components/admin/CloudUsageMeters";
import { CommitteeEmailForm } from "@/components/admin/CommitteeEmailForm";
import { ModuleToggleList } from "@/components/admin/ModuleToggleList";
import { DismissibleNotice } from "@/components/ui/DismissibleNotice";
import { ChevronRightIcon } from "@/components/ui/icons";
import type { FeatureKey, ModuleKey } from "@/types/site";
import { setModuleEnabledAction } from "../actions";
import { setCommitteeEmailAction } from "./actions";
import { AUDIT_HREF } from "./auditoria/view";
import { STAFF_HREF } from "./personal/view";
import { DIRECTORY_HREF } from "./directorio/view";
import { NEIGHBORS_HREF } from "./vecinos/view";
import { PLATES_HREF } from "./patentes/view";
import { RETENTION_HREF } from "./plazos/view";
import { features } from "./toggles";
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
  maintenance:
    "Solicitudes: vecinos y personal reportan problemas de mantención (luminarias, portones, aseo…) que el comité y la administración siguen, y piden certificados. Apagado, se conservan.",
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
  const [{ resident }, enabled, enabledFeatures, committeeEmail] = await Promise.all([
    getSession(),
    getEnabledModules(),
    getEnabledFeatures(),
    getCommitteeEmail(),
  ]);
  if (!can(resident.role, "modules:manage")) notFound();
  const cloudUsage = can(resident.role, "cloud:view") ? await getCloudUsage() : null;

  // * Solo los módulos contratados: los demás los activa quien mantiene la app, en la config.
  const keys = (Object.keys(site.modules) as ModuleKey[]).filter((key) => site.modules[key]);
  // * Lo que este perfil puede encender (ej: "El comité edita el directorio" solo la administración).
  const featureKeys = (Object.keys(site.features) as FeatureKey[]).filter(
    (key) => site.features[key] && can(resident.role, togglePermission(key)),
  );
  const directory = site.modules.community ? directoryAccess(resident.role, enabledFeatures) : null;
  // * Interruptores sin módulo: van junto a Vecinos, solo para quien puede encenderlos (la administración).
  const neighborToggles = (["committeeVehicles", "contactChangeConcierge"] as const)
    .filter((key) => site.features[key] && can(resident.role, togglePermission(key)))
    .map((key) => ({ key, ...features[key], enabled: enabledFeatures[key] }));
  // * Ingreso seguro: solo el super administrador.
  const securityKeys = (["loginPasskey", "loginTotp"] as const).filter(
    (key) => site.features[key] && can(resident.role, togglePermission(key)),
  );
  // * Antes de apagarla, cuántas personas la usan: dejan de pedírsela hasta que se vuelva a encender.
  const usage = securityKeys.length > 0 ? await getSecureLoginUsage() : null;
  const securityToggles = securityKeys.map((key) => ({
    key,
    ...features[key],
    enabled: enabledFeatures[key],
    confirmOff: usage ? secureLoginOffNotice(key, usage) : undefined,
  }));
  // * "Copia al comité" encendida sin correo: las solicitudes llegan solo a la administración.
  const missingCommitteeEmail = enabledFeatures.requestsCommitteeCopy && !committeeEmail;

  return (
    <div className="space-y-8">
      {missingCommitteeEmail && (
        <DismissibleNotice storageKey="copia-comite-sin-correo" dismissLabel="Ocultar aviso del correo del comité">
          <p className="font-semibold text-danger">El comité no tiene correo: no se le puede dejar en copia.</p>
          <p className="mt-1">
            &quot;Copia al comité&quot; está encendida, así que las solicitudes llegan solo a la administración.{" "}
            <a href="#committee-email" className="font-semibold text-primary underline">
              Agrega el correo del comité
            </a>
            .
          </p>
        </DismissibleNotice>
      )}
      {can(resident.role, "audit:view") && (
        <section aria-labelledby="auditoria" className="space-y-3">
          <h2 id="auditoria" className="text-lg font-semibold">
            Auditoría
          </h2>
          <Link
            href={AUDIT_HREF}
            className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-border bg-background p-4 transition hover:border-primary"
          >
            <span>
              <span className="block font-semibold">Quién cambió o borró qué</span>
              <span className="block text-sm text-muted">
                Cada cambio con su autor, la fecha y el antes y el después. Solo tú la ves.
              </span>
            </span>
            <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" />
          </Link>
        </section>
      )}
      {can(resident.role, "retention:manage") && (
        <section aria-labelledby="plazos" className="space-y-3">
          <h2 id="plazos" className="text-lg font-semibold">
            Datos personales
          </h2>
          <Link
            href={RETENTION_HREF}
            className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-border bg-background p-4 transition hover:border-primary"
          >
            <span>
              <span className="block font-semibold">Plazos de conservación</span>
              <span className="block text-sm text-muted">
                Cuánto se guardan las visitas, las reservas y la auditoría antes de borrarse solas.
              </span>
            </span>
            <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" />
          </Link>
        </section>
      )}
      {cloudUsage && (
        <section aria-labelledby="espacio" className="space-y-3">
          <h2 id="espacio" className="text-lg font-semibold">
            Espacio en la nube
          </h2>
          <p className="text-sm text-muted">
            Lo usado frente al plan gratis de Supabase. La transferencia mensual se ve en su panel (Usage).
          </p>
          <CloudUsageMeters
            items={cloudMeters(cloudUsage).map((meter) => ({
              label: meter.label,
              used: formatCloudBytes(meter.usedBytes),
              limit: formatCloudBytes(meter.limitBytes),
              percent: meter.percent,
              warning: meter.warning,
              detail: meter.detail,
            }))}
          />
        </section>
      )}
      {can(resident.role, "staff:manage") && (
        <section aria-labelledby="personal" className="space-y-3">
          <h2 id="personal" className="text-lg font-semibold">
            Personal
          </h2>
          <Link
            href={STAFF_HREF}
            className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-border bg-background p-4 transition hover:border-primary"
          >
            <span>
              <span className="block font-semibold">Conserjería, administración y comité</span>
              <span className="block text-sm text-muted">
                Agrega o da de baja cuentas de personal y ve quiénes ya ingresan a la app.
              </span>
            </span>
            <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" />
          </Link>
        </section>
      )}
      {securityToggles.length > 0 && (
        <section aria-labelledby="ingreso" className="space-y-3">
          <h2 id="ingreso" className="text-lg font-semibold">
            Ingreso
          </h2>
          <p className="text-sm text-muted">
            El código al correo siempre está. Estas opciones suman rapidez o seguridad; cada persona decide si las usa.
          </p>
          <ModuleToggleList items={securityToggles} toggleAction={setModuleEnabledAction} />
        </section>
      )}
      {can(resident.role, "residents:manage") && (
        <section aria-labelledby="vecinos" className="space-y-3">
          <h2 id="vecinos" className="text-lg font-semibold">
            Vecinos
          </h2>
          <Link
            href={NEIGHBORS_HREF}
            className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-border bg-background p-4 transition hover:border-primary"
          >
            <span>
              <span className="block font-semibold">Personas, viviendas y patentes</span>
              <span className="block text-sm text-muted">
                Agrega, edita, muda o da de baja a vecinos; ve las casas arrendadas.
              </span>
            </span>
            <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" />
          </Link>
          {neighborToggles.length > 0 && (
            <ModuleToggleList items={neighborToggles} toggleAction={setModuleEnabledAction} />
          )}
        </section>
      )}
      {can(resident.role, "frequent-visitors:review") && enabledFeatures.visitorsFrequent && (
        <section aria-labelledby="visitas-frecuentes" className="space-y-3">
          <h2 id="visitas-frecuentes" className="text-lg font-semibold">
            Visitas frecuentes
          </h2>
          <Link
            href={FREQUENT_REVIEW_HREF}
            className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-border bg-background p-4 transition hover:border-primary"
          >
            <span>
              <span className="block font-semibold">Aprobar, agregar y límite por vivienda</span>
              <span className="block text-sm text-muted">
                Las que piden las viviendas esperan tu visto bueno antes de llegar al libro de conserjería.
              </span>
            </span>
            <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" />
          </Link>
        </section>
      )}
      {resident.role === "committee" && enabledFeatures.committeeVehicles && (
        <section aria-labelledby="patentes" className="space-y-3">
          <h2 id="patentes" className="text-lg font-semibold">
            Patentes
          </h2>
          <Link
            href={PLATES_HREF}
            className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-border bg-background p-4 transition hover:border-primary"
          >
            <span>
              <span className="block font-semibold">Patentes de cada vivienda</span>
              <span className="block text-sm text-muted">
                La administración te habilitó para agregar o quitar patentes de cualquier vivienda.
              </span>
            </span>
            <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" />
          </Link>
        </section>
      )}
      {directory && (
        <section aria-labelledby="directorio" className="space-y-3">
          <h2 id="directorio" className="text-lg font-semibold">
            Directorio
          </h2>
          <Link
            href={DIRECTORY_HREF}
            className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-border bg-background p-4 transition hover:border-primary"
          >
            <span>
              <span className="block font-semibold">Contactos, cuenta y documentos de {site.labels.community}</span>
              <span className="block text-sm text-muted">
                {directory === "full"
                  ? "Edita contactos, la cuenta del condominio, documentos e información útil."
                  : "Cambia teléfonos, cargos, el orden de los contactos y el texto de la información útil."}
              </span>
            </span>
            <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" />
          </Link>
        </section>
      )}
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
            // * El desplegable parte abierto si tiene algo pendiente (hoy, el correo del comité).
            open: key === featureParents.requestsCommitteeCopy && missingCommitteeEmail,
            sections: featureKeys
              .filter((feature) => featureParents[feature] === key)
              .map((feature) => ({
                key: feature,
                ...features[feature],
                enabled: enabledFeatures[feature],
                parentLabel: site.labels[key],
                locked: !enabled[key],
                // * El correo va con su interruptor; se puede dejar listo aunque la copia esté apagada.
                children:
                  feature === "requestsCommitteeCopy" ? (
                    <CommitteeEmailForm
                      email={committeeEmail}
                      copyEnabled={enabledFeatures.requestsCommitteeCopy}
                      action={setCommitteeEmailAction}
                    />
                  ) : undefined,
              })),
          }))}
          toggleAction={setModuleEnabledAction}
        />
      </section>
    </div>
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
