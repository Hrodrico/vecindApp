import type { Metadata } from "next";
import { Suspense } from "react";
import { roleLabel } from "@/lib/booth-terms";
import { AdminSearch } from "@/components/admin/AdminSearch";
import { Container } from "@/components/layout/Container";
import { DismissibleNotice } from "@/components/ui/DismissibleNotice";
import { SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { loadAdminAccess } from "./access";
import { AppCarePanel } from "./AppCarePanel";
import { DailyPanel } from "./DailyPanel";
import { adminSearchEntries } from "./search-entries";
import { SettingsPanel } from "./SettingsPanel";

export const metadata: Metadata = {
  title: "Administración",
};

export default function AdminPage() {
  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Administración</h1>
        <p className="mt-1 text-muted">Gestiona vecinos y visitas, y configura la app para la comunidad.</p>
      </header>
      <Suspense fallback={<AdminSkeleton />}>
        <AdminContent />
      </Suspense>
    </Container>
  );
}

async function AdminContent() {
  const access = await loadAdminAccess();
  const { resident, term, missingCommitteeEmail } = access;

  /**
   * * Orden por uso: primero lo del día a día (lo que espera respuesta, como las visitas frecuentes por
   * * aprobar, va arriba) y al final la configuración, que se toca una vez y se olvida.
   */
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">Ingresaste como {roleLabel(resident.role, term)}.</p>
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
      <AdminSearch entries={adminSearchEntries(access)}>
        <DailyPanel access={access} />
        <SettingsPanel access={access} />
        {/**
         * * Lo de quien mantiene la app, al final y aparte: no es configuración del condominio. La mantención se usa
         * * más veces; los módulos se tocan una vez, al comienzo, y el almacenamiento solo se mira.
         */}
        <AppCarePanel access={access} />
      </AdminSearch>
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
