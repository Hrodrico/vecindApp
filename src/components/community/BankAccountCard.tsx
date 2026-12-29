import type { BankAccount } from "@/types/content";
import { CopyButton } from "@/components/ui/CopyButton";

type Props = {
  account: BankAccount;
};

/** Datos para transferir a la comunidad, con botones para copiar el RUT y el número de cuenta. */
export function BankAccountCard({ account }: Props) {
  const rows = [
    { label: "Titular", value: account.holder },
    { label: "RUT", value: account.taxId, copy: "Copiar RUT" },
    { label: "Banco", value: account.bank },
    { label: "Tipo", value: account.accountType },
    { label: "N° de cuenta", value: account.accountNumber, copy: "Copiar número de cuenta" },
  ];

  return (
    <dl className="divide-y divide-border rounded-2xl border border-border bg-background">
      {rows.map((row) => (
        <div
          key={row.label}
          className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto] content-center items-center gap-x-3 px-4 py-2"
        >
          <dt className="text-sm font-semibold">{row.label}</dt>
          <dd className="col-start-1 wrap-anywhere">{row.value}</dd>
          {/* * También un <dd>: dentro de un <dl> no puede haber otra cosa, o el lector no une el dato con su nombre. */}
          {row.copy && (
            <dd className="col-start-2 row-span-2 row-start-1">
              <CopyButton value={row.value} label={row.copy} />
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}
