import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { roleLabel } from "@/lib/booth-terms";
import {
  getBoothTerm,
  getConciergeNames,
  getConciergeSettings,
  getConciergeShift,
  getEnabledFeatures,
  getLogbookEntry,
  getUnits,
} from "@/lib/data";
import { formatMoment } from "@/lib/datetime";
import { canAnswerLogbook, canCorrectLogbook, logbookKindLabels, logbookStatusLabels } from "@/lib/logbook";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { LogbookAnswerForm } from "@/components/logbook/LogbookAnswerForm";
import { LogbookCorrectForm } from "@/components/logbook/LogbookCorrectForm";
import { ActionMenu, type MenuAction } from "@/components/ui/ActionMenu";
import { BackLink } from "@/components/ui/BackLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { BookIcon } from "@/components/ui/icons";
import { RichText } from "@/components/ui/RichText";
import { ImageGallery } from "@/components/ui/ImageGallery";
import { Skeleton, SkeletonPage } from "@/components/ui/Skeleton";
import { answerLogbookAction, correctLogbookAction } from "../actions";
import { LOGBOOK_HREF, logbookAuthorLabel, logbookPhotos, unitLabel } from "../view";

// * Sin la actividad: el metadato se genera sin sesión y el libro es privado.
export const metadata: Metadata = {
  title: site.labels.logbook,
};

/** ! Un id de marcador para prerenderizar el esqueleto con Cache Components (ver /muro/[id]). */
export function generateStaticParams() {
  return [{ id: "_" }];
}

/** Un registro del libro: lo anotado, sus fotos, lo que decía antes de corregirlo y, en un reclamo, la respuesta. */
export default function LogbookEntryPage({ params }: PageProps<"/libro/[id]">) {
  if (!site.modules.logbook) notFound();
  return (
    <Container width="3xl" className="space-y-4 py-6 lg:py-10">
      <BackLink href={LOGBOOK_HREF} to={site.labels.logbook} />
      <Suspense fallback={<EntrySkeleton />}>
        <EntryContent params={params} />
      </Suspense>
    </Container>
  );
}

async function EntryContent({ params }: Pick<PageProps<"/libro/[id]">, "params">) {
  const [{ id }, { resident }, now, modules] = await Promise.all([params, getSession(), getNow(), getVisibleModules()]);
  if (!modules.logbook) notFound();
  const entry = await getLogbookEntry(id);
  if (!entry)
    return (
      <EmptyState
        icon={<BookIcon />}
        title="Este registro ya no está disponible"
        description="Puede que haya pasado su plazo de conservación."
      />
    );

  const [term, features, units, settings, shift] = await Promise.all([
    getBoothTerm(),
    getEnabledFeatures(),
    getUnits(),
    getConciergeSettings(),
    getConciergeShift(),
  ]);
  const conciergeNames = features.conciergeShift ? await getConciergeNames() : undefined;
  const moment = (iso: string) => formatMoment(new Date(iso), now, site.locale, site.timeZone);
  const complaint = entry.kind === "complaint";
  const unit = unitLabel(entry.unitId, units);
  const unitOptions = units.map((option) => ({ value: option.id, label: option.label }));
  const correctable = canCorrectLogbook(resident, entry, {
    now,
    conciergeId: shift?.conciergeId ?? null,
    shiftTimes: settings.shiftTimes,
    timeZone: site.timeZone,
  });
  const answers = canAnswerLogbook(resident, entry);

  const actions: MenuAction[] = correctable
    ? [
        {
          id: "corregir",
          label: "Corregir",
          panel: (
            <LogbookCorrectForm
              action={correctLogbookAction}
              id={entry.id}
              kind={entry.kind}
              initial={{ activity: entry.activity, notes: entry.notes, unitId: entry.unitId ?? "" }}
              units={unitOptions}
            />
          ),
        },
      ]
    : [];

  const details = [
    { label: "Hora", value: moment(entry.occurredAt) },
    { label: "Anotó", value: logbookAuthorLabel(entry, term, conciergeNames) },
    ...(unit ? [{ label: "Vivienda", value: unit }] : []),
    ...(entry.editedAt ? [{ label: "Corregido", value: moment(entry.editedAt) }] : []),
  ];

  return (
    <article aria-labelledby="registro" className="relative space-y-5">
      <header className="space-y-1 pr-12">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-muted">
          {logbookKindLabels[entry.kind]}
          {entry.status && (
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                entry.status === "open" ? "bg-accent/30 text-accent-text" : "border border-border text-foreground"
              }`}
            >
              {logbookStatusLabels[entry.status]}
            </span>
          )}
        </p>
        <h1 id="registro" className="text-2xl font-bold tracking-tight break-words lg:text-3xl">
          {entry.activity}
        </h1>
      </header>
      <ActionMenu label={`Opciones de "${entry.activity}"`} actions={actions} className="absolute top-0 right-0" />

      {entry.notes && <RichText text={entry.notes} className="max-w-prose" />}

      {entry.photos.length > 0 && <ImageGallery images={logbookPhotos(entry)} label={`Fotos de ${entry.activity}`} />}

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-2xl border border-border p-4">
        {details.map((detail) => (
          <div key={detail.label} className="min-w-0 break-words">
            <dt className="text-sm font-semibold">{detail.label}</dt>
            <dd>{detail.value}</dd>
          </div>
        ))}
      </dl>

      {entry.versions.length > 0 && (
        <section aria-labelledby="versiones" className="space-y-2">
          <h2 id="versiones" className="font-semibold">
            Antes decía
          </h2>
          <ol className="space-y-2">
            {entry.versions.map((version) => (
              <li key={version.replacedAt} className="rounded-2xl bg-surface p-3 text-sm">
                <p className="font-semibold break-words">{version.activity}</p>
                {version.notes && <RichText text={version.notes} className="text-muted" />}
                {complaint && version.unitId !== entry.unitId && (
                  <p className="text-muted">Vivienda: {unitLabel(version.unitId, units) ?? "sin vivienda"}</p>
                )}
                <p className="mt-1 text-xs text-muted">Corregido {moment(version.replacedAt)}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {complaint && (
        <section aria-labelledby="respuesta" className="space-y-3 rounded-2xl bg-surface p-4">
          <h2 id="respuesta" className="font-semibold">
            Respuesta
          </h2>
          {/* * Quien responde la corrige en el campo; el resto (y un reclamo cerrado) la lee aquí. */}
          {entry.response && (!answers || entry.status === "closed") ? (
            <div className="space-y-1">
              <p className="max-w-prose whitespace-pre-line">{entry.response}</p>
              {entry.respondedAt && entry.responderRole && (
                <p className="text-xs text-muted">
                  {roleLabel(entry.responderRole, term)} · {moment(entry.respondedAt)}
                </p>
              )}
            </div>
          ) : (
            !answers && !entry.response && <p className="text-sm text-muted">Aún sin respuesta de la administración.</p>
          )}
          {answers && (
            <LogbookAnswerForm
              action={answerLogbookAction}
              id={entry.id}
              closed={entry.status === "closed"}
              response={entry.response}
            />
          )}
        </section>
      )}
    </article>
  );
}

function EntrySkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-4 w-40 rounded" />
      <Skeleton className="h-9 w-3/4 rounded-lg" />
      <Skeleton className="h-20 w-full rounded-2xl" />
      <Skeleton className="h-28 w-full rounded-2xl" />
    </SkeletonPage>
  );
}
