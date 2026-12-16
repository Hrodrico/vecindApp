import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getDowntime, getDowntimeAccessKey } from "@/lib/data";
import { localDate } from "@/lib/datetime";
import {
  DEFAULT_NOTICE_DAYS,
  DEFAULT_REASON,
  downtimeStage,
  downtimeWindow,
  endLabel,
  MAX_REASON_LENGTH,
  NOTICE_DAY_OPTIONS,
  reasonText,
  noticeDaysLabel,
} from "@/lib/downtime";
import { can } from "@/lib/roles";
import { getNow, getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { DowntimeActions } from "@/components/downtime/DowntimeActions";
import { DowntimeConfirm } from "@/components/downtime/DowntimeConfirm";
import { DowntimeScheduleForm } from "@/components/downtime/DowntimeScheduleForm";
import { ActionForm } from "@/components/ui/ActionForm";
import { Alert } from "@/components/ui/Alert";
import { BackLink } from "@/components/ui/BackLink";
import { buttonClass } from "@/components/ui/button-styles";
import { CopyButton } from "@/components/ui/CopyButton";
import { ChevronDownIcon } from "@/components/ui/icons";
import { RichText } from "@/components/ui/RichText";
import { SkeletonForm, SkeletonPage } from "@/components/ui/Skeleton";
import { cancelDowntimeAction, endDowntimeAction, scheduleDowntimeAction, startDowntimeAction } from "./actions";

export const metadata: Metadata = {
  title: "Modo mantención",
};

/** Programar, encender o apagar el modo mantención de la app: solo el super administrador. */
export default function DowntimePage() {
  return (
    <Container width="2xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href="/administracion" to="Administración" />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Modo mantención</h1>
        <p className="mt-1 text-muted">
          Mientras está encendido, solo tú tienes acceso. El resto de la comunidad ve una página que indica hasta
          cuándo.
        </p>
      </header>
      <Suspense fallback={<DowntimeSkeleton />}>
        <DowntimeContent />
      </Suspense>
    </Container>
  );
}

async function DowntimeContent() {
  const [{ resident }, downtime, now] = await Promise.all([getSession(), getDowntime(), getNow()]);
  if (!can(resident, "downtime:manage")) notFound();
  const accessKey = downtime ? await getDowntimeAccessKey() : null;
  const accessLink = accessKey ? (
    <AccessLink href={`${await origin()}/ingresar/mantencion?clave=${accessKey}`} />
  ) : null;
  const format = { locale: site.locale, timeZone: site.timeZone };
  const stage = downtimeStage(downtime, now, site.timeZone);
  const startConfirm = {
    action: startDowntimeAction,
    trigger: "Encender ahora",
    triggerVariant: "primary" as const,
    title: "¿Encender el modo mantención ahora?",
    confirm: "Encender ahora",
    keep: "Cancelar",
  };

  if (downtime && stage === "active") {
    return (
      <section aria-labelledby="mantencion-encendida" className="space-y-4">
        <h2 id="mantencion-encendida" className="text-lg font-semibold">
          Encendido
        </h2>
        <Alert severity="warning">
          <p className="font-semibold">Solo tú tienes acceso.</p>
          <p className="mt-0.5">
            {downtime.endsAt
              ? `Se apaga solo ${endLabel(downtime.endsAt, now, format)}.`
              : "Sigue encendido hasta que lo apagues."}
          </p>
          <RichText text={reasonText(downtime.reason)} className="mt-1" />
        </Alert>
        {accessLink}
        <ActionForm action={endDowntimeAction}>
          <button type="submit" className={buttonClass("primary")}>
            Apagar ahora
          </button>
        </ActionForm>
      </section>
    );
  }

  if (downtime) {
    const window = downtimeWindow(downtime, format);
    return (
      <section aria-labelledby="mantencion-programada" className="space-y-4">
        <h2 id="mantencion-programada" className="text-lg font-semibold">
          Programada
        </h2>
        <dl className="space-y-2 rounded-2xl border border-border bg-background p-4 text-sm">
          <div>
            <dt className="font-semibold">Cuándo</dt>
            <dd>{window.charAt(0).toUpperCase() + window.slice(1)}</dd>
          </div>
          <div>
            <dt className="font-semibold">Aviso fijo a la comunidad</dt>
            <dd>
              {noticeDaysLabel(downtime.noticeDays)}
              {stage === "notice" ? " (ya se ve)" : ""}
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Motivo</dt>
            <dd>{downtime.reason ? <RichText text={downtime.reason} /> : `Sin motivo: se usa "${DEFAULT_REASON}"`}</dd>
          </div>
        </dl>
        {accessLink}
        <Alert severity="info">
          Todos recibieron un aviso en la campana. El día antes, un recordatorio llega a la campana y al celular de
          quienes activaron esos avisos. El modo mantención se enciende y se apaga solo a esas horas.
        </Alert>
        <DowntimeActions
          actions={[
            {
              id: "start",
              ...startConfirm,
              text: "Toda la comunidad pierde el acceso de inmediato, sin esperar la hora programada, y ve la página de mantención hasta que la apagues o llegue la hora de término.",
            },
            {
              id: "cancel",
              action: cancelDowntimeAction,
              trigger: "Cancelar mantención",
              triggerVariant: "danger",
              title: "¿Cancelar la mantención programada?",
              text: "Se quitan el aviso fijo y el de la campana. No se envía un aviso de que se canceló.",
              confirm: "Cancelar mantención",
              keep: "Mantenerla",
            },
          ]}
        />
      </section>
    );
  }

  return (
    <div className="space-y-8">
      <section aria-labelledby="programar" className="space-y-3">
        <div>
          <h2 id="programar" className="text-lg font-semibold">
            Programar
          </h2>
          <p className="text-sm text-muted">
            La comunidad recibe un aviso en la campana al programarla y un recordatorio el día antes, también al
            celular. Desde los días que elijas se muestra además un aviso fijo en todas las pantallas, que cada persona
            puede ocultar hasta el día siguiente (el día de la mantención no se oculta). Dura hasta 24 horas.
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-background p-4">
          <DowntimeScheduleForm
            today={localDate(now, site.timeZone)}
            noticeOptions={NOTICE_DAY_OPTIONS.map((days) => ({ value: days, label: noticeDaysLabel(days) }))}
            defaultNoticeDays={DEFAULT_NOTICE_DAYS}
            maxReasonLength={MAX_REASON_LENGTH}
            action={scheduleDowntimeAction}
          />
        </div>
      </section>
      {/* * Lo ocasional, plegado: una urgencia no se programa, se enciende al tiro. */}
      <details className="group/urgent rounded-2xl border border-border bg-background">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-2 [&::-webkit-details-marker]:hidden">
          <span>
            <h2 className="text-base font-semibold">¿Es una urgencia?</h2>
            <span className="block text-sm text-muted">Enciende el modo mantención ahora, sin aviso previo.</span>
          </span>
          <ChevronDownIcon
            aria-hidden
            className="h-5 w-5 shrink-0 transition-transform duration-200 group-open/urgent:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <div className="space-y-3 px-4 pb-4">
          <p className="text-sm text-muted">Sigue encendido hasta que lo apagues.</p>
          <DowntimeConfirm
            {...startConfirm}
            text="Toda la comunidad pierde el acceso de inmediato y ve la página de mantención hasta que la apagues. Nadie recibe un aviso."
            reason={{ maxLength: MAX_REASON_LENGTH }}
          />
        </div>
      </details>
    </div>
  );
}

/** Dominio con que se abrió la página (Vercel, el .cl o localhost): el enlace sirve en ese mismo. */
async function origin(): Promise<string> {
  const list = await headers();
  return `${list.get("x-forwarded-proto") ?? "https"}://${list.get("host")}`;
}

/** El enlace con clave con que el super administrador inicia sesión mientras dure la mantención. */
function AccessLink({ href }: { href: string }) {
  return (
    <div className="space-y-2 rounded-2xl border border-border bg-background p-4 text-sm">
      <p className="font-semibold">Tu enlace de acceso</p>
      <p className="text-muted">
        Durante la mantención es la única forma de iniciar sesión. Igual pide tu correo o tu passkey. Cambia con cada
        mantención.
      </p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 font-mono break-all select-all">{href}</code>
        <CopyButton value={href} label="Copiar el enlace de acceso" />
      </div>
    </div>
  );
}

function DowntimeSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonForm fields={4} />
    </SkeletonPage>
  );
}
