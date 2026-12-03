import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getCommunityDirectory, getEnabledFeatures } from "@/lib/data";
import { COMMITTEE_GROUP_KEY, directoryAccess } from "@/lib/directory";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { DirectoryEditor } from "@/components/directory/DirectoryEditor";
import { ChevronLeftIcon } from "@/components/ui/icons";
import { SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import {
  deleteContactAction,
  deleteGroupAction,
  deleteLinkAction,
  deleteNoteAction,
  moveContactAction,
  saveBankAccountAction,
  saveContactAction,
  saveGroupAction,
  saveLinkAction,
  saveNoteAction,
} from "./actions";

export const metadata: Metadata = {
  title: "Directorio",
};

/** Editor del directorio que los vecinos ven en Comunidad. */
export default function DirectoryPage() {
  if (!site.modules.community) notFound();

  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <header>
        <Link
          href="/administracion"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary"
        >
          <ChevronLeftIcon className="h-4 w-4" />
          Volver a Administración
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Directorio</h1>
        <p className="mt-1 text-muted">
          Lo que los vecinos ven en {site.labels.community}. Cada cambio queda en la auditoría.
        </p>
      </header>
      <Suspense fallback={<DirectorySkeleton />}>
        <DirectoryContent />
      </Suspense>
    </Container>
  );
}

async function DirectoryContent() {
  const [{ resident }, features, directory] = await Promise.all([
    getSession(),
    getEnabledFeatures(),
    getCommunityDirectory(),
  ]);
  const access = directoryAccess(resident.role, features);
  if (!access) notFound();

  return (
    <div className="space-y-6">
      {access === "basic" && (
        <p role="note" className="rounded-2xl border border-border bg-surface p-4 text-sm">
          La administración te habilitó para cambiar teléfonos, cargos y viviendas de los contactos, su orden y el texto
          de la información útil. Lo demás (correos, enlaces, la cuenta bancaria y quién está en cada grupo) lo cambia
          la administración.
        </p>
      )}
      <DirectoryEditor
        directory={directory}
        access={access}
        committeeKey={COMMITTEE_GROUP_KEY}
        actions={{
          saveGroup: saveGroupAction,
          deleteGroup: deleteGroupAction,
          saveContact: saveContactAction,
          deleteContact: deleteContactAction,
          moveContact: moveContactAction,
          saveLink: saveLinkAction,
          deleteLink: deleteLinkAction,
          saveNote: saveNoteAction,
          deleteNote: deleteNoteAction,
          saveBankAccount: saveBankAccountAction,
        }}
      />
    </div>
  );
}

function DirectorySkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection>
        <SkeletonList rows={4} />
      </SkeletonSection>
      <SkeletonSection>
        <SkeletonList rows={2} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
