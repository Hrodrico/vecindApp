import { Alert } from "@/components/ui/Alert";

type Props = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Es de noche: avisar al celular puede despertar a la gente. */
  night: boolean;
};

/** Avisar también al celular, con una advertencia si es de noche. */
export function PushField({ checked, onChange, night }: Props) {
  return (
    <div className="space-y-2">
      <label className="flex min-h-11 w-fit cursor-pointer items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="push"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
        />
        <span>
          <span className="font-semibold">Avisar también al celular</span>
          <span className="block text-muted">Para lo que no puede esperar. A la campana de la app llega siempre.</span>
        </span>
      </label>
      {checked && night && (
        <Alert severity="warning">
          <span className="font-semibold">Es de noche:</span> el aviso puede despertar a la gente. Si puede esperar,
          desmarca la casilla.
        </Alert>
      )}
    </div>
  );
}
