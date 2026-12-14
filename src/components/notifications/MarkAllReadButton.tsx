import { ActionForm } from "@/components/ui/ActionForm";
import type { ResultAction } from "@/components/ui/action-result";
import { CheckCheckIcon } from "@/components/ui/icons";
import { Tooltip } from "@/components/ui/Tooltip";

/**
 * "Marcar todas como leídas" como un botón chico con el doble check (el "leído" de las apps de mensajería). El
 * texto queda como nombre accesible y en el globo (`Tooltip`) al pasar el mouse.
 */
export function MarkAllReadButton({ action }: { action: ResultAction }) {
  return (
    <ActionForm action={action}>
      {/* * A la izquierda, en el espacio libre de su fila: abajo taparía la primera notificación. */}
      <Tooltip label="Marcar todas como leídas" side="left">
        <button
          type="submit"
          aria-label="Marcar todas como leídas"
          className="flex h-11 w-11 items-center justify-center rounded-full text-primary transition hover:bg-primary/12 disabled:opacity-50"
        >
          <CheckCheckIcon className="h-5 w-5" />
        </button>
      </Tooltip>
    </ActionForm>
  );
}
