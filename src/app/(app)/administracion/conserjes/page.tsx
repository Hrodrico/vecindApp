import { AddDisclosure } from "@/components/ui/AddDisclosure";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  getBoothTerm,
  getConcierges,
  getConciergeSettings,
  getContractedToggles,
  getEnabledFeatures,
  getUnidentifiedConciergeActions,
} from "@/lib/data";
import { BOOTH_TERMS, boothTermLabels, boothText } from "@/lib/booth-terms";
import {
  canManageConcierges,
  CONCIERGE_SETTINGS_PERMISSION,
  morningFirst,
  PIN_LENGTHS,
  SHIFT_COUNTS,
  UNIDENTIFIED_DAYS,
} from "@/lib/concierges";
import { ADMIN_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getNow, getSession } from "@/lib/session";
import { site } from "@/lib/site";
import { Container } from "@/components/layout/Container";
import { ConciergeCard } from "@/components/concierge/ConciergeCard";
import { ConciergeForm } from "@/components/concierge/ConciergeForm";
import { ConciergeSettingsForm } from "@/components/concierge/ConciergeSettingsForm";
import { BoothTermForm } from "@/components/concierge/BoothTermForm";
import { Alert } from "@/components/ui/Alert";
import { BackLink } from "@/components/ui/BackLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { BadgeIcon } from "@/components/ui/icons";
import { Skeleton, SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import {
  removeConciergePasskeyAction,
  removeConciergePhotoAction,
  resetConciergePinAction,
  reviewConciergeAction,
  saveConciergeAction,
  setConciergeActiveAction,
  setBoothTermAction,
  setConciergeSettingsAction,
  uploadConciergePhotoAction,
} from "./actions";
import { conciergeItems } from "./view";

// * Título neutro: la página es estática y el nombre (conserje o guardia) se lee por petición.
export const metadata: Metadata = {
  title: "Personal de la caseta",
};

/**
 * Conserjes de la caseta: quiénes usan la cuenta compartida de conserjería y se identifican con su PIN. La
 * gestión los carga, aprueba a los reemplazos que se registran en la caseta y restablece su PIN.
 */
export default function ConciergesPage() {
  return (
    <Container width="4xl" className="space-y-2 py-6 lg:py-10">
      <header>
        <BackLink href={ADMIN_HREF} to="Administración" />
      </header>
      <Suspense fallback={<ConciergesSkeleton />}>
        <ConciergesContent />
      </Suspense>
    </Container>
  );
}

async function ConciergesContent() {
  const [{ resident }, features, contracted, now] = await Promise.all([
    getSession(),
    getEnabledFeatures(),
    getContractedToggles(),
    getNow(),
  ]);
  if (!contracted.features.conciergeShift || !canManageConcierges(resident)) notFound();
  const [concierges, settings, unidentified, term] = await Promise.all([
    getConcierges(),
    getConciergeSettings(),
    features.conciergeShift ? getUnidentifiedConciergeActions(UNIDENTIFIED_DAYS) : 0,
    getBoothTerm(),
  ]);
  const items = conciergeItems(concierges, now, features.conciergeFingerprint);
  // * Los textos se escriben con "conserje" y se pasan al nombre que usa el condominio.
  const t = (text: string) => boothText(text, term);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{t("Conserjes de la caseta")}</h1>
        <p className="mt-1 text-muted">
          {t(
            features.conciergeFingerprint
              ? "Cada conserje se identifica al empezar el turno con la huella de su celular o, de respaldo, con su PIN: así se sabe quién registró cada visita."
              : "Cada conserje se identifica con su nombre y su PIN al empezar el turno: así se sabe quién registró cada visita.",
          )}
        </p>
      </div>
      {!features.conciergeShift && (
        <Alert severity="info">
          {t(
            "El conserje de turno está apagado: la caseta no pide identificarse y todo queda a nombre de Conserjería. Puedes cargar a los conserjes antes y encenderlo en Administración, sección Conserjes.",
          )}
        </Alert>
      )}
      {unidentified > 0 && (
        <Alert severity="warning">
          {unidentified === 1 ? "1 acción" : `${unidentified} acciones`} {t("de la cuenta de conserjería")}{" "}
          {unidentified === 1 ? "quedó" : "quedaron"} sin identificar en los últimos {UNIDENTIFIED_DAYS} días: alguien
          trabajó sin elegir su nombre en la caseta.
        </Alert>
      )}

      <section aria-labelledby="lista-conserjes" className="space-y-3">
        <h2 id="lista-conserjes" className="text-lg font-semibold">
          {t("Conserjes")}
        </h2>
        {items.length ? (
          <ul aria-label={t("Conserjes")} className="grid gap-3 sm:grid-cols-2">
            {items.map((item) => (
              <li key={item.id}>
                <ConciergeCard
                  concierge={item}
                  saveAction={saveConciergeAction}
                  reviewAction={reviewConciergeAction}
                  setActiveAction={setConciergeActiveAction}
                  resetPinAction={resetConciergePinAction}
                  removePasskeyAction={removeConciergePasskeyAction}
                  uploadPhotoAction={uploadConciergePhotoAction}
                  removePhotoAction={removeConciergePhotoAction}
                  photoRules={site.concierges}
                />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<BadgeIcon />}
            title={t("Aún no hay conserjes")}
            description="Agrégalos aquí abajo. Un reemplazo que no esté en la lista se puede registrar en la caseta."
          />
        )}
      </section>

      <AddDisclosure id="agregar-conserje" label={t("Agregar conserje")} defaultOpen={items.length === 0}>
        <p className="text-sm text-muted">
          {t("No necesita correo ni cuenta: usa la de conserjería. Crea su PIN la primera vez que empieza un turno.")}
        </p>
        <ConciergeForm
          action={saveConciergeAction}
          extra={{ intent: "create" }}
          kind="regular"
          submitLabel={t("Agregar conserje")}
          idPrefix="new-concierge"
        />
      </AddDisclosure>

      {can(resident, CONCIERGE_SETTINGS_PERMISSION) && (
        <section aria-labelledby="nombre-caseta" className="space-y-4">
          <h2 id="nombre-caseta" className="text-lg font-semibold">
            Nombre del personal
          </h2>
          <BoothTermForm
            current={term}
            options={BOOTH_TERMS.map((value) => ({ value, ...boothTermLabels[value] }))}
            action={setBoothTermAction}
          />
        </section>
      )}

      {can(resident, CONCIERGE_SETTINGS_PERMISSION) && (
        <section aria-labelledby="configuracion-turno" className="space-y-4">
          <h2 id="configuracion-turno" className="text-lg font-semibold">
            Configuración del turno
          </h2>
          <ConciergeSettingsForm
            pinLength={settings.pinLength}
            pinLengths={PIN_LENGTHS}
            shiftTimes={morningFirst(settings.shiftTimes)}
            shiftCounts={SHIFT_COUNTS}
            action={setConciergeSettingsAction}
            term={term}
          />
        </section>
      )}
    </div>
  );
}

function ConciergesSkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-6 w-40 rounded-lg" />
      <SkeletonList rows={3} />
      <Skeleton className="h-6 w-48 rounded-lg" />
      <SkeletonList rows={2} />
    </SkeletonPage>
  );
}
