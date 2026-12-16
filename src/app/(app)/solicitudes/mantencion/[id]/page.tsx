import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getEnabledFeatures, getMaintenanceRequest, getUnits } from "@/lib/data";
import { isPending, MAX_COMMENT } from "@/lib/maintenance";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { MaintenanceComments } from "@/components/maintenance/MaintenanceComments";
import { MaintenanceConfirmation } from "@/components/maintenance/MaintenanceConfirmation";
import { MaintenanceDetailsForm } from "@/components/maintenance/MaintenanceDetailsForm";
import { MaintenanceEditForm } from "@/components/maintenance/MaintenanceEditForm";
import { MaintenanceHistory } from "@/components/maintenance/MaintenanceHistory";
import { MaintenanceStatusForm } from "@/components/maintenance/MaintenanceStatusForm";
import { MaintenanceSupportButton } from "@/components/maintenance/MaintenanceSupportButton";
import { StatusBadge } from "@/components/maintenance/StatusBadge";
import { ActionForm } from "@/components/ui/ActionForm";
import { ActionMenu, type MenuAction } from "@/components/ui/ActionMenu";
import { AddPhotosForm } from "@/components/ui/AddPhotosForm";
import { ImageGallery } from "@/components/ui/ImageGallery";
import { Skeleton, SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import {
  changeMaintenanceStatusAction,
  commentMaintenanceAction,
  confirmMaintenanceAction,
  editOwnMaintenanceAction,
  supportMaintenanceAction,
  updateMaintenanceDetailsAction,
  uploadMaintenancePhotoAction,
  withdrawOwnMaintenanceAction,
} from "../actions";
import {
  categoryOptions,
  MAINTENANCE_HREF,
  MAINTENANCE_TITLE,
  maintenanceDetail,
  maintenanceViewer,
  statusOptions,
} from "../view";
import { BackLink } from "@/components/ui/BackLink";
import { RichText } from "@/components/ui/RichText";

// * Sin el título de la solicitud: el metadato se genera sin sesión (puede ser de una vivienda).
export const metadata: Metadata = {
  title: MAINTENANCE_TITLE,
};

/**
 * ! Con Cache Components, una ruta dinámica necesita al menos un parámetro conocido para prerenderizar
 * ! su esqueleto. Las solicitudes se leen con la sesión: este id de marcador no existe y responde "no encontrada".
 */
export function generateStaticParams() {
  return [{ id: "_" }];
}

/** Una solicitud: qué pasa, dónde, sus fotos, su avance y, para la gestión, el menú para gestionarla. */
export default function MaintenanceRequestPage({ params }: PageProps<"/solicitudes/mantencion/[id]">) {
  if (!site.modules.maintenance) notFound();
  return (
    <Container width="3xl" className="space-y-4 py-6 lg:py-10">
      <BackLink href={MAINTENANCE_HREF} to={MAINTENANCE_TITLE} />
      <Suspense fallback={<RequestSkeleton />}>
        <RequestContent params={params} />
      </Suspense>
    </Container>
  );
}

async function RequestContent({ params }: Pick<PageProps<"/solicitudes/mantencion/[id]">, "params">) {
  const [{ id }, session, modules, features, now] = await Promise.all([
    params,
    getSession(),
    getVisibleModules(),
    getEnabledFeatures(),
    getNow(),
  ]);
  if (!modules.maintenance) notFound();
  const viewer = maintenanceViewer(session);
  const [request, units] = await Promise.all([getMaintenanceRequest(id, viewer), getUnits()]);
  if (!request) notFound();
  const detail = maintenanceDetail(request, units, now, viewer);
  const reporter = request.reporterId === viewer.id;
  const rules = site.maintenance;
  const resolutionRemaining = rules.maxPhotosPerRequest - detail.resolutionPhotos.length;
  // * Una cuenta bloqueada por el super administrador lee, pero no pregunta ni apoya.
  const blocked = Boolean(session.resident.blocked);
  // * "A mí también me pasa": vecinos que no la reportaron, en una común pendiente.
  const canSupport =
    features.maintenanceSupport && request.scope === "common" && isPending(request.status) && !reporter && !blocked;
  const canComment = detail.canComment && !blocked;

  const ownActions: MenuAction[] =
    reporter && request.status === "open"
      ? [
          {
            id: "edit",
            label: "Editar",
            panel: (
              <MaintenanceEditForm
                key={`${request.title}-${request.category}-${request.priority}`}
                requestId={request.id}
                categories={categoryOptions}
                current={request}
                action={editOwnMaintenanceAction}
              />
            ),
          },
          {
            id: "withdraw",
            label: "Retirar",
            panel: (
              <ActionForm action={withdrawOwnMaintenanceAction} className="flex flex-col items-start gap-3">
                <input type="hidden" name="id" value={request.id} />
                <p>¿Ya no hace falta? Quedará descartada y se conserva en el historial.</p>
                <button
                  type="submit"
                  className="min-h-11 w-full rounded-full border border-danger px-6 font-semibold text-danger transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-danger not-disabled:hover:text-danger-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none sm:w-auto"
                >
                  Retirar la solicitud
                </button>
              </ActionForm>
            ),
          },
        ]
      : [];

  const managerActions: MenuAction[] = viewer.manager
    ? [
        {
          id: "status",
          label: "Cambiar estado",
          panel: (
            // * Al cambiar el estado cambian las opciones: el formulario parte de nuevo.
            <MaintenanceStatusForm
              key={request.status}
              requestId={request.id}
              statusOptions={statusOptions(request)}
              assignee={request.assignee}
              action={changeMaintenanceStatusAction}
            />
          ),
        },
        {
          id: "details",
          label: "Corregir datos",
          panel: (
            <MaintenanceDetailsForm
              requestId={request.id}
              categories={categoryOptions}
              units={units.map((unit) => ({ value: unit.id, label: unit.label }))}
              current={request}
              action={updateMaintenanceDetailsAction}
            />
          ),
        },
        ...(resolutionRemaining > 0 && request.status !== "discarded"
          ? [
              {
                id: "resolution-photos",
                label: "Fotos del trabajo hecho",
                panel: (
                  <AddPhotosForm
                    fields={{ requestId: request.id, kind: "resolution" }}
                    remaining={resolutionRemaining}
                    rules={rules}
                    target="esta solicitud"
                    action={uploadMaintenancePhotoAction}
                  />
                ),
              },
            ]
          : []),
        ...(detail.confirmation.close
          ? [
              {
                id: "close",
                label: "Cerrar definitivamente",
                panel: (
                  <ActionForm action={confirmMaintenanceAction} className="flex flex-col items-start gap-3">
                    <input type="hidden" name="id" value={request.id} />
                    <input type="hidden" name="ok" value="true" />
                    <p>Queda resuelta sin esperar la confirmación de quien la reportó.</p>
                    <button
                      type="submit"
                      className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none sm:w-auto"
                    >
                      Cerrar definitivamente
                    </button>
                  </ActionForm>
                ),
              },
            ]
          : []),
      ]
    : [];
  const actions = [...ownActions, ...managerActions];

  return (
    <div className="space-y-6">
      <article
        aria-labelledby="solicitud"
        className="relative space-y-4 rounded-3xl border border-border bg-background p-4 sm:p-5"
      >
        <header className="space-y-2 pr-12">
          <p className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={request.status} label={detail.statusLabel} />
            {request.priority === "urgent" && (
              <span className="rounded-full border border-danger px-2 py-0.5 text-xs font-semibold text-danger">
                Urgente
              </span>
            )}
            <span className="text-xs text-muted">{detail.categoryLabel}</span>
          </p>
          <h1 id="solicitud" className="text-2xl font-bold tracking-tight">
            {request.title}
          </h1>
          {/* * Dónde, cuándo, quién y el plazo en una línea (salta sola si no cabe). */}
          <p className="text-sm text-muted">
            {detail.placeLabel} · {detail.createdLabel}
            {detail.reporterLabel && ` · Reportó: ${detail.reporterLabel}`}
            {detail.dueLabel && (
              <>
                {" · "}
                <span className={detail.overdue ? "font-semibold text-danger" : undefined}>{detail.dueLabel}</span>
              </>
            )}
          </p>
        </header>
        <ActionMenu
          label={viewer.manager ? `Gestionar "${request.title}"` : `Opciones de "${request.title}"`}
          actions={actions}
        />
        {request.description && <RichText text={request.description} className="max-w-prose" />}
        {request.photosPurgedAt && (
          <p className="text-sm text-muted">Sus fotos se borraron al cumplirse el plazo de conservación.</p>
        )}
        {detail.photos.length > 0 && (
          <div className="space-y-2">
            {detail.resolutionPhotos.length > 0 && <h2 className="text-sm font-semibold">Antes</h2>}
            <ImageGallery images={detail.photos} label={request.title} className="max-w-3xl" />
          </div>
        )}
        {detail.resolutionPhotos.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-sm font-semibold">{detail.photos.length > 0 ? "Después" : "Trabajo hecho"}</h2>
            <ImageGallery
              images={detail.resolutionPhotos}
              label={`Trabajo hecho: ${request.title}`}
              className="max-w-3xl"
            />
          </div>
        )}
        {canSupport ? (
          <MaintenanceSupportButton
            requestId={request.id}
            supported={request.supportedByMe}
            countLabel={detail.supportLabel}
            action={supportMaintenanceAction}
          />
        ) : (
          detail.supportLabel && <p className="text-sm text-muted">{detail.supportLabel}</p>
        )}
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          {request.assignee && (
            <div>
              <dt className="font-semibold">Responsable</dt>
              <dd>{request.assignee}</dd>
            </div>
          )}
          {detail.costLabel && (
            <div>
              <dt className="font-semibold">Proveedor y costo (solo gestión)</dt>
              <dd>{detail.costLabel}</dd>
            </div>
          )}
        </dl>
      </article>

      {detail.confirmation.ask && (
        <MaintenanceConfirmation
          requestId={request.id}
          days={rules.confirmAfterDays}
          action={confirmMaintenanceAction}
        />
      )}

      <section aria-labelledby="avance" className="space-y-3">
        <h2 id="avance" className="text-lg font-semibold">
          Avance
        </h2>
        <MaintenanceHistory items={detail.history} status={request.status} />
        {detail.confirmation.label && <p className="text-sm text-muted">{detail.confirmation.label}</p>}
      </section>

      {(canComment || detail.comments.length > 0) && (
        <section aria-labelledby="preguntas" className="space-y-3">
          <h2 id="preguntas" className="text-lg font-semibold">
            Preguntas y respuestas
          </h2>
          <MaintenanceComments
            requestId={request.id}
            items={detail.comments}
            maxLength={MAX_COMMENT}
            action={canComment ? commentMaintenanceAction : undefined}
          />
        </section>
      )}
    </div>
  );
}

function RequestSkeleton() {
  return (
    <SkeletonPage>
      <div className="space-y-3 rounded-3xl border border-border p-4 sm:p-5">
        <Skeleton className="h-5 w-40 rounded" />
        <Skeleton className="h-8 w-3/4 rounded-lg" />
        <Skeleton className="h-4 rounded" />
        <Skeleton className="aspect-video rounded-2xl" />
      </div>
      <SkeletonList rows={2} />
    </SkeletonPage>
  );
}
