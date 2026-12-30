import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getLogbookPhrases } from "@/lib/data";
import { MAX_LOGBOOK_PHRASES } from "@/lib/logbook";
import { can } from "@/lib/roles";
import { getSession, getVisibleModules } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { PhraseCard } from "@/components/logbook/PhraseCard";
import { PhraseForm } from "@/components/logbook/PhraseForm";
import { AddDisclosure } from "@/components/ui/AddDisclosure";
import { Alert } from "@/components/ui/Alert";
import { BackLink } from "@/components/ui/BackLink";
import { SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { deleteLogbookPhraseAction, saveLogbookPhraseAction } from "../actions";
import { LOGBOOK_HREF } from "../view";

export const metadata: Metadata = {
  title: `Frases rápidas · ${site.labels.logbook}`,
};

/** Mantenedor de las frases rápidas del libro: la conserjería, la administración y el super administrador. */
export default function LogbookPhrasesPage() {
  if (!site.modules.logbook) notFound();
  return (
    <Container width="2xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href={LOGBOOK_HREF} to={`el ${site.labels.logbook.toLowerCase()}`} />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Frases rápidas</h1>
        <p className="mt-1 text-muted">
          Lo que se anota en cada turno, ya escrito. Al anotar, se toca la frase y queda con la hora de ese momento.
        </p>
      </header>
      <Suspense fallback={<PhrasesSkeleton />}>
        <PhrasesContent />
      </Suspense>
    </Container>
  );
}

async function PhrasesContent() {
  const [{ resident }, modules] = await Promise.all([getSession(), getVisibleModules()]);
  if (!modules.logbook || !can(resident, "logbook:phrases")) notFound();
  const phrases = await getLogbookPhrases();

  return (
    <>
      {phrases.length > 0 && (
        <ul aria-label="Frases rápidas" className="space-y-3">
          {phrases.map((phrase) => (
            <li key={phrase.id}>
              <PhraseCard
                phrase={phrase}
                saveAction={saveLogbookPhraseAction}
                deleteAction={deleteLogbookPhraseAction}
              />
            </li>
          ))}
        </ul>
      )}
      {phrases.length < MAX_LOGBOOK_PHRASES ? (
        <AddDisclosure id="add-phrase" label="Agregar frase" defaultOpen={phrases.length === 0}>
          <PhraseForm action={saveLogbookPhraseAction} submitLabel="Agregar frase" />
        </AddDisclosure>
      ) : (
        <Alert severity="info">
          Llegaste a las {MAX_LOGBOOK_PHRASES} frases rápidas. Para agregar otra, borra una que ya no uses.
        </Alert>
      )}
    </>
  );
}

function PhrasesSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonList rows={3} />
      <SkeletonSection card>
        <SkeletonForm fields={1} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
