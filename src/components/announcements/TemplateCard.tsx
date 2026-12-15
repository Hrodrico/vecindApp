"use client";

import { announcementKindLabels, templateDaysLabel } from "@/lib/announcements";
import { stripRichText } from "@/lib/rich-text";
import type { AnnouncementTemplate } from "@/types/content";
import type { ResultAction } from "@/components/ui/action-result";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { ConfirmForm } from "@/components/residents/ConfirmForm";
import { KindIcon } from "./KindIcon";
import { TemplateForm } from "./TemplateForm";
import type { TemplateFormState } from "./types";

type Props = {
  template: AnnouncementTemplate;
  canPush: boolean;
  saveAction: (state: TemplateFormState, formData: FormData) => Promise<TemplateFormState>;
  /** Recibe `id`. */
  deleteAction: ResultAction;
};

/** Un aviso rápido en su mantenedor: qué es, cuánto se ve y, en el menú ⋮, editarlo o borrarlo. */
export function TemplateCard({ template, canPush, saveAction, deleteAction }: Props) {
  const details = [announcementKindLabels[template.kind], templateDaysLabel(template.visibleDays)];
  if (canPush && template.push) details.push("Avisa al celular");

  return (
    <article
      aria-label={template.title}
      className="relative space-y-1 rounded-2xl border border-border bg-background p-4"
    >
      <p className="flex items-center gap-2 pr-12 font-semibold">
        <KindIcon kind={template.kind} className="h-5 w-5 shrink-0 text-primary" />
        {template.title}
      </p>
      {template.body && <p className="line-clamp-2 text-sm">{stripRichText(template.body)}</p>}
      <p className="text-sm text-muted">{details.join(" · ")}</p>
      <ActionMenu
        label={`Opciones de "${template.title}"`}
        actions={[
          {
            id: "edit",
            label: "Editar",
            panel: (
              <TemplateForm
                action={saveAction}
                id={template.id}
                initial={template}
                canPush={canPush}
                submitLabel="Guardar cambios"
              />
            ),
          },
          {
            id: "delete",
            label: "Borrar",
            destructive: true,
            panel: (
              <ConfirmForm
                action={deleteAction}
                fields={{ id: template.id }}
                title={`¿Borrar "${template.title}"?`}
                text="Deja de estar entre los avisos rápidos. Los avisos ya publicados con él no cambian."
                button="Sí, borrar"
              />
            ),
          },
        ]}
      />
    </article>
  );
}
