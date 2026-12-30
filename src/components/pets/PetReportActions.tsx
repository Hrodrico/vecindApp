"use client";

import { useRouter } from "next/navigation";
import { saveLogbookDraft, type LogbookDraft } from "@/lib/logbook-draft";
import { idle, type ActionResult, type ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { useResultAction } from "@/components/ui/useNotifyResult";

type Props = {
  id: string;
  /** Con lo que parte la novedad en el libro. */
  draft: LogbookDraft;
  logbookHref?: string;
  /** Recibe `id` y `outcome`. */
  action: ResultAction;
};

/** Cerrar el aviso de un vecino: pasa al libro, con su foto, o ya no está. */
export function PetReportActions({ id, draft, logbookHref, action }: Props) {
  const router = useRouter();
  const [, formAction, pending] = useResultAction(
    async (previous: ActionResult, formData: FormData) => {
      const result = await action(previous, formData);
      if (result.status === "success" && formData.get("outcome") === "logbook" && logbookHref) {
        saveLogbookDraft(draft);
        router.push(logbookHref);
      }
      return result;
    },
    idle,
    { errors: true },
  );
  return (
    <form action={formAction} className="contents" aria-busy={pending || undefined}>
      <input type="hidden" name="id" value={id} />
      <fieldset disabled={pending} className="contents">
        {logbookHref && (
          <button type="submit" name="outcome" value="logbook" className={buttonClass("secondary", "sm")}>
            No está: anotar en el libro
          </button>
        )}
        <button type="submit" name="outcome" value="gone" className={buttonClass("secondary", "sm")}>
          Ya no está ahí
        </button>
      </fieldset>
    </form>
  );
}
