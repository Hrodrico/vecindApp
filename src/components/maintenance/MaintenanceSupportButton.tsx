import { ActionForm } from "@/components/ui/ActionForm";
import type { ResultAction } from "@/components/ui/action-result";

type Props = {
  requestId: string;
  supported: boolean;
  /** Ej: "A 3 vecinos más les pasa". */
  countLabel?: string;
  /** Recibe `id` y `supported` ("true" o "false"). */
  action: ResultAction;
};

/** "A mí también me pasa": en vez de reportar de nuevo un problema común, se suma a la solicitud. */
export function MaintenanceSupportButton({ requestId, supported, countLabel, action }: Props) {
  return (
    <ActionForm action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="id" value={requestId} />
      <input type="hidden" name="supported" value={String(!supported)} />
      <button
        type="submit"
        aria-pressed={supported}
        className={`min-h-11 rounded-full border px-4 text-sm font-semibold transition active:scale-95 motion-reduce:active:scale-100 ${
          supported ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary"
        }`}
      >
        A mí también me pasa
      </button>
      {countLabel && <span className="text-sm text-muted">{countLabel}</span>}
    </ActionForm>
  );
}
